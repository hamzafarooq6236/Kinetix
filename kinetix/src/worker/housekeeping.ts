import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import type { Queue } from "bullmq";
import { enqueueProfileEmbeddingRefresh } from "../server/infra/ai-queue";
import { db } from "../server/infra/db";
import { getS3Client } from "../server/infra/storage";
import { getUtcStartOfDay } from "../server/rules/verification";

export const MAINTENANCE_QUEUE_NAME = "maintenance";

export const HOUSEKEEPING_SCHEDULERS = {
  CREDENTIAL_EXPIRY: "credential-expiry",
  TEMP_UPLOAD_CLEANUP: "tmp-upload-cleanup",
} as const;

export const TEMP_UPLOAD_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface CredentialExpirySweepResult {
  expiredCount: number;
  expiredIds: string[];
  checkedAt: string;
}

export interface TempUploadCleanupResult {
  cleanedCount: number;
  cleanedKeys: string[];
  failedKeys: string[];
  checkedAt: string;
}

function isS3MissingObjectError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    err.name === "NoSuchKey" ||
    err.name === "NotFound" ||
    err.Code === "NoSuchKey" ||
    err.$metadata?.httpStatusCode === 404
  );
}

/**
 * Daily sweep (UTC): marks `Approved` competence evidence whose `expiryDate < UTC today`
 * as `Expired`, appends an `EVIDENCE_EXPIRED` AuditEvent, and creates an owner Notification.
 */
export async function runCredentialExpirySweep(
  now: Date = new Date(),
): Promise<CredentialExpirySweepResult> {
  const utcToday = getUtcStartOfDay(now);

  const candidates = await db.competenceEvidence.findMany({
    where: {
      status: "Approved",
      expiryDate: {
        not: null,
        lt: utcToday,
      },
    },
    select: {
      id: true,
      accountId: true,
      title: true,
      issuer: true,
      expiryDate: true,
    },
    orderBy: [{ expiryDate: "asc" }, { id: "asc" }],
  });

  const expiredIds: string[] = [];

  for (const item of candidates) {
    const expiryIso = item.expiryDate
      ? item.expiryDate.toISOString().slice(0, 10)
      : "unknown";
    const expiryReason = `Credential expired on ${expiryIso} (UTC).`;

    const transitioned = await db.$transaction(async (tx) => {
      const updated = await tx.competenceEvidence.updateMany({
        where: {
          id: item.id,
          status: "Approved",
        },
        data: {
          status: "Expired",
          reason: expiryReason,
        },
      });

      if (updated.count === 0) {
        return false;
      }

      await tx.auditEvent.create({
        data: {
          actorId: null,
          action: "EVIDENCE_EXPIRED",
          targetType: "CompetenceEvidence",
          targetId: item.id,
          outcome: "Success",
          reason: expiryReason,
          detail: {
            accountId: item.accountId,
            title: item.title,
            issuer: item.issuer,
            expiryDate: expiryIso,
            sweptAt: now.toISOString(),
          },
        },
      });

      await tx.notification.create({
        data: {
          accountId: item.accountId,
          title: "Competence credential expired",
          body: `Your credential "${item.title}" (${item.issuer}) expired on ${expiryIso} and no longer contributes to competency points.`,
          link: "/verification",
        },
      });

      return true;
    });

    if (transitioned) {
      expiredIds.push(item.id);
      // Ticket #17: expired certificates leave the holistic profile text → asynchronous refresh.
      await enqueueProfileEmbeddingRefresh(item.accountId).catch(() => {});
    }
  }

  return {
    expiredCount: expiredIds.length,
    expiredIds,
    checkedAt: now.toISOString(),
  };
}

/**
 * Hourly sweep: deletes SeaweedFS objects and `TempUpload` rows that are either
 * explicitly `Failed` or stuck `Pending` for more than 24 hours.
 */
export async function runTempUploadCleanup(
  now: Date = new Date(),
): Promise<TempUploadCleanupResult> {
  const cutoff = new Date(now.getTime() - TEMP_UPLOAD_MAX_AGE_MS);

  const candidates = await db.tempUpload.findMany({
    where: {
      OR: [
        { status: "Failed" },
        {
          status: "Pending",
          createdAt: { lt: cutoff },
        },
      ],
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  const cleanedKeys: string[] = [];
  const failedKeys: string[] = [];

  if (candidates.length === 0) {
    return {
      cleanedCount: 0,
      cleanedKeys,
      failedKeys,
      checkedAt: now.toISOString(),
    };
  }

  const s3 = getS3Client();

  for (const row of candidates) {
    try {
      try {
        await s3.send(
          new DeleteObjectCommand({
            Bucket: row.bucket,
            Key: row.storageKey,
          }),
        );
      } catch (s3Error) {
        if (!isS3MissingObjectError(s3Error)) {
          throw s3Error;
        }
      }

      await db.tempUpload.delete({
        where: { id: row.id },
      });

      cleanedKeys.push(row.storageKey);
    } catch {
      failedKeys.push(row.storageKey);
    }
  }

  return {
    cleanedCount: cleanedKeys.length,
    cleanedKeys,
    failedKeys,
    checkedAt: now.toISOString(),
  };
}

/**
 * Registers BullMQ 6 repeatable housekeeping schedulers idempotently via `upsertJobScheduler`.
 */
export async function registerHousekeepingSchedulers(
  maintenanceQueue: Queue,
): Promise<void> {
  await maintenanceQueue.upsertJobScheduler(
    HOUSEKEEPING_SCHEDULERS.CREDENTIAL_EXPIRY,
    { pattern: "15 0 * * *", tz: "UTC" },
    {
      name: HOUSEKEEPING_SCHEDULERS.CREDENTIAL_EXPIRY,
      data: {},
      opts: {
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: { age: 7 * 86400, count: 200 },
        removeOnFail: { age: 30 * 86400 },
      },
    },
  );

  await maintenanceQueue.upsertJobScheduler(
    HOUSEKEEPING_SCHEDULERS.TEMP_UPLOAD_CLEANUP,
    { pattern: "0 * * * *", tz: "UTC" },
    {
      name: HOUSEKEEPING_SCHEDULERS.TEMP_UPLOAD_CLEANUP,
      data: {},
      opts: {
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: { age: 7 * 86400, count: 200 },
        removeOnFail: { age: 30 * 86400 },
      },
    },
  );
}

/**
 * Dispatches a maintenance queue job to the appropriate housekeeping sweep.
 */
export async function processHousekeepingJob(
  jobName: string,
  now: Date = new Date(),
): Promise<
  | CredentialExpirySweepResult
  | TempUploadCleanupResult
  | { ok: true; ignored: true; jobName: string }
> {
  if (jobName === HOUSEKEEPING_SCHEDULERS.CREDENTIAL_EXPIRY) {
    return runCredentialExpirySweep(now);
  }
  if (jobName === HOUSEKEEPING_SCHEDULERS.TEMP_UPLOAD_CLEANUP) {
    return runTempUploadCleanup(now);
  }
  return { ok: true, ignored: true, jobName };
}
