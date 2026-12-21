import "server-only";
import { randomUUID } from "node:crypto";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { fileTypeFromBuffer } from "file-type";
import type {
  EvidenceStatus,
  IdentityStatus,
  Role,
  RoleProfileStatus,
} from "@/generated/prisma/client";
import { AUDIT_ACTIONS, recordAuditEvent } from "@/server/audit-service";
import {
  getCreditBalance,
  grantCreditsIdempotent,
} from "@/server/credit-service";
import { requestProfileEmbeddingRefresh } from "@/server/embedding-service";
import { db } from "@/server/infra/db";
import { sendVerificationDecisionEmail } from "@/server/infra/email";
import {
  type EmailTransport,
  getEmailTransport,
} from "@/server/infra/email/transport";
import { getEnv } from "@/server/infra/env";
import { ensureBuckets, getS3Client } from "@/server/infra/storage";
import { createNotification } from "@/server/notification-service";
import {
  VERIFIED_PROFILE_BONUS,
  buildCreditEventKey,
} from "@/server/rules/credits";
import {
  type AllowedEvidenceMime,
  EVIDENCE_MIME_TO_EXT,
  VerificationRuleError,
  getUtcStartOfDay,
  normalizeDeclaredEvidenceMime,
  sanitizeDownloadFilename,
  validateDecisionReason,
  validateEvidenceFileSize,
  validateEvidenceMetadata,
  validateMockIdentitySubmission,
} from "@/server/rules/verification";

export type VerificationServiceErrorCode =
  | "ACCOUNT_NOT_FOUND"
  | "ACCOUNT_RESTRICTED"
  | "ADMIN_NOT_ALLOWED"
  | "ADMIN_REQUIRED"
  | "FREELANCER_PROFILE_REQUIRED"
  | "DUPLICATE_PENDING_IDENTITY"
  | "IDENTITY_ALREADY_APPROVED"
  | "IDENTITY_REQUEST_NOT_FOUND"
  | "IDENTITY_REQUEST_ALREADY_DECIDED"
  | "EVIDENCE_NOT_FOUND"
  | "INVALID_EVIDENCE_TRANSITION"
  | "INVALID_DECISION"
  | "INVALID_IDENTITY_REFERENCE"
  | "SYNTHETIC_DECLARATION_REQUIRED"
  | "INVALID_DECISION_REASON"
  | "INVALID_EVIDENCE_METADATA"
  | "INVALID_EVIDENCE_DATE"
  | "EVIDENCE_EMPTY"
  | "EVIDENCE_TOO_LARGE"
  | "INVALID_EVIDENCE_TYPE"
  | "EVIDENCE_MIME_MISMATCH"
  | "FORBIDDEN"
  | "STORAGE_ERROR";

export class VerificationServiceError extends Error {
  readonly code: VerificationServiceErrorCode;
  readonly status: number;

  constructor(
    code: VerificationServiceErrorCode,
    status: number,
    message: string,
  ) {
    super(message);
    this.name = "VerificationServiceError";
    this.code = code;
    this.status = status;
  }
}

export interface SubmitIdentityRequestInput {
  reference: string;
  syntheticDeclared: boolean;
}

export interface IdentityRequestDto {
  id: string;
  accountId: string;
  reference: string;
  syntheticDeclared: boolean;
  status: IdentityStatus;
  reason: string | null;
  decidedById: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface UploadCompetenceEvidenceInput {
  title: string;
  issuer: string;
  skills?: readonly string[];
  issueDate: string | Date;
  expiryDate?: string | Date | null;
  reference?: string | null;
  issuerScore?: string | null;
  buffer: Buffer | Uint8Array;
  fileName: string;
  declaredMime?: string | null;
}

export interface CompetenceEvidenceDto {
  id: string;
  accountId: string;
  title: string;
  issuer: string;
  skills: string[];
  issueDate: string;
  expiryDate: string | null;
  reference: string | null;
  issuerScore: string | null;
  fileName: string;
  fileMime: string;
  fileSize: number;
  status: EvidenceStatus;
  reason: string | null;
  decidedById: string | null;
  decidedAt: string | null;
  createdAt: string;
  fileUrl: string;
}

export interface OwnerVerificationState {
  accountId: string;
  displayName: string;
  email: string;
  activeRole: Role | null;
  identityStatus: IdentityStatus;
  hasFreelancerProfile: boolean;
  freelancerProfileStatus: RoleProfileStatus | null;
  canSubmitIdentity: boolean;
  creditBalance: number;
  verifiedBonusGranted: boolean;
  identityRequests: IdentityRequestDto[];
  competenceEvidences: CompetenceEvidenceDto[];
}

export interface QueueApplicantSummary {
  id: string;
  displayName: string;
  email: string;
  activeRole: Role | null;
  identityStatus: IdentityStatus;
  clientProfileStatus: RoleProfileStatus | null;
  freelancerProfileStatus: RoleProfileStatus | null;
  createdAt: string;
}

export interface AdminQueueIdentityItem extends IdentityRequestDto {
  applicant: QueueApplicantSummary;
}

export interface AdminQueueEvidenceItem extends CompetenceEvidenceDto {
  applicant: QueueApplicantSummary;
  approvedUnexpiredCount: number;
}

export interface AdminVerificationQueueResult {
  identityRequests: AdminQueueIdentityItem[];
  competenceEvidences: AdminQueueEvidenceItem[];
  approvedEvidences: AdminQueueEvidenceItem[];
  counts: {
    pendingIdentity: number;
    pendingEvidence: number;
    totalPending: number;
  };
}

export interface AuthorizeEvidenceStreamInput {
  viewerAccountId: string;
  evidenceId: string;
  abortSignal?: AbortSignal;
}

export interface AuthorizedEvidenceStreamResult {
  stream: ReadableStream<Uint8Array>;
  fileMime: AllowedEvidenceMime;
  fileName: string;
  contentLength: number | null;
  auditEventId: string;
}

export interface DecisionDeps {
  emailTransport?: EmailTransport;
  appUrl?: string;
  now?: () => Date;
}

export interface DecideIdentityInput {
  adminId: string;
  requestId: string;
  decision: "Approved" | "Rejected";
  reason: string;
}

export interface DecideIdentityResult {
  request: IdentityRequestDto;
  accountIdentityStatus: IdentityStatus;
  auditEventId: string;
  notificationId: string;
  bonusCreditsGranted: number;
  creditBalance: number;
  emailMessageId: string;
}

export interface DecideEvidenceInput {
  adminId: string;
  evidenceId: string;
  decision: "Approved" | "Rejected" | "Revoked";
  reason: string;
}

export interface DecideEvidenceResult {
  evidence: CompetenceEvidenceDto;
  auditEventId: string;
  notificationId: string;
  emailMessageId: string;
}

function mapRuleError(error: unknown): never {
  if (error instanceof VerificationRuleError) {
    const status = error.code === "EVIDENCE_TOO_LARGE" ? 413 : 400;
    throw new VerificationServiceError(error.code, status, error.message);
  }
  throw error;
}

function isS3NotFoundError(error: unknown): boolean {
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

function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function toIdentityDto(row: {
  id: string;
  accountId: string;
  reference: string;
  syntheticDeclared: boolean;
  status: IdentityStatus;
  reason: string | null;
  decidedById: string | null;
  decidedAt: Date | null;
  createdAt: Date;
}): IdentityRequestDto {
  return {
    id: row.id,
    accountId: row.accountId,
    reference: row.reference,
    syntheticDeclared: row.syntheticDeclared,
    status: row.status,
    reason: row.reason,
    decidedById: row.decidedById,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function toEvidenceDto(row: {
  id: string;
  accountId: string;
  title: string;
  issuer: string;
  skills: string[];
  issueDate: Date;
  expiryDate: Date | null;
  reference: string | null;
  issuerScore: string | null;
  fileName: string;
  fileMime: string;
  fileSize: number;
  status: EvidenceStatus;
  reason: string | null;
  decidedById: string | null;
  decidedAt: Date | null;
  createdAt: Date;
}): CompetenceEvidenceDto {
  return {
    id: row.id,
    accountId: row.accountId,
    title: row.title,
    issuer: row.issuer,
    skills: row.skills,
    issueDate: formatDateOnly(row.issueDate),
    expiryDate: row.expiryDate ? formatDateOnly(row.expiryDate) : null,
    reference: row.reference,
    issuerScore: row.issuerScore,
    fileName: row.fileName,
    fileMime: row.fileMime,
    fileSize: row.fileSize,
    status: row.status,
    reason: row.reason,
    decidedById: row.decidedById,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    fileUrl: `/api/evidence/${row.id}/file`,
  };
}

async function assertActiveIsolatedAdmin(adminId: string): Promise<void> {
  if (typeof adminId !== "string" || adminId.trim().length === 0) {
    throw new VerificationServiceError(
      "ADMIN_REQUIRED",
      403,
      "Administrator privileges are required.",
    );
  }

  const actor = await db.account.findUnique({
    where: { id: adminId },
    select: {
      id: true,
      isAdmin: true,
      status: true,
      emailVerified: true,
      activeRole: true,
      clientProfile: { select: { accountId: true } },
      freelancerProfile: { select: { accountId: true } },
    },
  });

  if (
    !actor ||
    !actor.isAdmin ||
    actor.status !== "Active" ||
    !actor.emailVerified ||
    actor.activeRole !== null ||
    actor.clientProfile !== null ||
    actor.freelancerProfile !== null
  ) {
    throw new VerificationServiceError(
      "ADMIN_REQUIRED",
      403,
      "Active isolated Administrator access is required.",
    );
  }
}

/**
 * Submits a synthetic MOCK-* identity declaration for a Client or Freelancer (R04).
 * Rejects Admins, blocks duplicate Pending requests, updates Account.identityStatus,
 * and records an append-only IDENTITY_SUBMITTED audit event.
 */
export async function submitIdentityRequest(
  accountId: string,
  input: SubmitIdentityRequestInput,
): Promise<IdentityRequestDto> {
  let validated: { reference: string; syntheticDeclared: true };
  try {
    validated = validateMockIdentitySubmission(input);
  } catch (error) {
    mapRuleError(error);
  }

  const created = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`identity:${accountId}`}))`;

    const account = await tx.account.findUnique({
      where: { id: accountId },
      select: {
        id: true,
        status: true,
        isAdmin: true,
        identityStatus: true,
      },
    });

    if (!account) {
      throw new VerificationServiceError(
        "ACCOUNT_NOT_FOUND",
        404,
        "Account not found.",
      );
    }
    if (account.isAdmin) {
      throw new VerificationServiceError(
        "ADMIN_NOT_ALLOWED",
        403,
        "Administrator accounts cannot submit marketplace identity declarations.",
      );
    }
    if (account.status !== "Active") {
      throw new VerificationServiceError(
        "ACCOUNT_RESTRICTED",
        403,
        "Suspended accounts cannot submit identity declarations.",
      );
    }
    if (account.identityStatus === "Approved") {
      throw new VerificationServiceError(
        "IDENTITY_ALREADY_APPROVED",
        409,
        "This account already has an approved synthetic identity declaration.",
      );
    }

    const existingPending = await tx.identityRequest.findFirst({
      where: { accountId, status: "Pending" },
      select: { id: true },
    });

    if (existingPending) {
      throw new VerificationServiceError(
        "DUPLICATE_PENDING_IDENTITY",
        409,
        "You already have an identity verification request pending Admin review.",
      );
    }

    const request = await tx.identityRequest.create({
      data: {
        accountId,
        reference: validated.reference,
        syntheticDeclared: validated.syntheticDeclared,
        status: "Pending",
      },
    });

    await tx.account.update({
      where: { id: accountId },
      data: { identityStatus: "Pending" },
    });

    await recordAuditEvent(
      {
        actorId: accountId,
        action: AUDIT_ACTIONS.IDENTITY_SUBMITTED,
        targetType: "IdentityRequest",
        targetId: request.id,
        outcome: "Success",
        detail: {
          reference: request.reference,
          syntheticDeclared: request.syntheticDeclared,
        },
      },
      tx,
    );

    return request;
  });

  return toIdentityDto(created);
}

/**
 * Validates competence evidence metadata + <= 10 MB PDF/PNG/JPEG magic bytes (file-type@22.4.0),
 * tracks TempUpload for 24h orphan cleanup, stores privately in SeaweedFS `kinetix-evidence`,
 * creates CompetenceEvidence (Pending), and logs EVIDENCE_SUBMITTED.
 */
export async function uploadCompetenceEvidence(
  accountId: string,
  input: UploadCompetenceEvidenceInput,
): Promise<CompetenceEvidenceDto> {
  const account = await db.account.findUnique({
    where: { id: accountId },
    select: {
      id: true,
      status: true,
      isAdmin: true,
      freelancerProfile: { select: { accountId: true } },
    },
  });

  if (!account) {
    throw new VerificationServiceError(
      "ACCOUNT_NOT_FOUND",
      404,
      "Account not found.",
    );
  }
  if (account.isAdmin) {
    throw new VerificationServiceError(
      "ADMIN_NOT_ALLOWED",
      403,
      "Administrator accounts cannot upload competence evidence.",
    );
  }
  if (account.status !== "Active") {
    throw new VerificationServiceError(
      "ACCOUNT_RESTRICTED",
      403,
      "Suspended accounts cannot upload competence evidence.",
    );
  }
  if (!account.freelancerProfile) {
    throw new VerificationServiceError(
      "FREELANCER_PROFILE_REQUIRED",
      403,
      "A Freelancer profile is required to submit competence evidence.",
    );
  }

  let metadata;
  const buf = Buffer.isBuffer(input.buffer)
    ? input.buffer
    : Buffer.from(input.buffer);

  try {
    metadata = validateEvidenceMetadata({
      title: input.title,
      issuer: input.issuer,
      skills: input.skills,
      issueDate: input.issueDate,
      expiryDate: input.expiryDate,
      reference: input.reference,
      issuerScore: input.issuerScore,
    });
    validateEvidenceFileSize(buf.byteLength);
  } catch (error) {
    mapRuleError(error);
  }

  const detected = await fileTypeFromBuffer(buf);
  const ext = detected ? EVIDENCE_MIME_TO_EXT.get(detected.mime) : undefined;
  if (!detected || !ext) {
    throw new VerificationServiceError(
      "INVALID_EVIDENCE_TYPE",
      400,
      "Only valid PDF, PNG, or JPEG competence evidence files are allowed.",
    );
  }

  const declared = normalizeDeclaredEvidenceMime(input.declaredMime);
  if (declared && declared !== detected.mime) {
    throw new VerificationServiceError(
      "EVIDENCE_MIME_MISMATCH",
      400,
      "Uploaded file contents do not match the declared file type.",
    );
  }

  const detectedMime = detected.mime as AllowedEvidenceMime;
  const safeFileName = sanitizeDownloadFilename(input.fileName, ext);
  const storageKey = `evidence/${accountId}/${randomUUID()}.${ext}`;
  const bucket = getEnv().S3_BUCKET_EVIDENCE;

  // Record TempUpload BEFORE writing to S3 so failed/orphaned uploads are always tracked for cleanup.
  const tempUpload = await db.tempUpload.create({
    data: {
      accountId,
      bucket,
      storageKey,
      status: "Pending",
    },
  });

  await ensureBuckets();
  const s3 = getS3Client();

  try {
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: storageKey,
        Body: buf,
        ContentType: detectedMime,
        ContentLength: buf.byteLength,
      }),
    );
  } catch (error) {
    await db.tempUpload
      .update({
        where: { id: tempUpload.id },
        data: { status: "Failed" },
      })
      .catch(() => {});

    throw new VerificationServiceError(
      "STORAGE_ERROR",
      502,
      error instanceof Error
        ? `Failed to store competence evidence: ${error.message}`
        : "Failed to store competence evidence in object storage.",
    );
  }

  try {
    const created = await db.$transaction(async (tx) => {
      const evidence = await tx.competenceEvidence.create({
        data: {
          accountId,
          title: metadata.title,
          issuer: metadata.issuer,
          skills: metadata.skills,
          issueDate: metadata.issueDate,
          expiryDate: metadata.expiryDate,
          reference: metadata.reference,
          issuerScore: metadata.issuerScore,
          fileName: safeFileName,
          fileMime: detectedMime,
          fileSize: buf.byteLength,
          storageKey,
          status: "Pending",
        },
      });

      await tx.tempUpload.update({
        where: { id: tempUpload.id },
        data: { status: "Attached" },
      });

      await recordAuditEvent(
        {
          actorId: accountId,
          action: AUDIT_ACTIONS.EVIDENCE_SUBMITTED,
          targetType: "CompetenceEvidence",
          targetId: evidence.id,
          outcome: "Success",
          detail: {
            title: evidence.title,
            issuer: evidence.issuer,
            fileMime: evidence.fileMime,
            fileSize: evidence.fileSize,
            storageKey: evidence.storageKey,
          },
        },
        tx,
      );

      return evidence;
    });

    return toEvidenceDto(created);
  } catch (error) {
    await db.tempUpload
      .update({
        where: { id: tempUpload.id },
        data: { status: "Failed" },
      })
      .catch(() => {});
    throw error;
  }
}

/**
 * Returns the owner's full identity and competence evidence verification history
 * across all statuses (Pending, Approved, Rejected, Revoked, Expired) with decision reasons.
 */
export async function listOwnerVerificationState(
  accountId: string,
): Promise<OwnerVerificationState> {
  const account = await db.account.findUnique({
    where: { id: accountId },
    select: {
      id: true,
      displayName: true,
      email: true,
      status: true,
      isAdmin: true,
      activeRole: true,
      identityStatus: true,
      freelancerProfile: { select: { status: true } },
    },
  });

  if (!account) {
    throw new VerificationServiceError(
      "ACCOUNT_NOT_FOUND",
      404,
      "Account not found.",
    );
  }
  if (account.isAdmin) {
    throw new VerificationServiceError(
      "ADMIN_NOT_ALLOWED",
      403,
      "Administrator accounts do not have participant verification profiles.",
    );
  }
  if (account.status !== "Active") {
    throw new VerificationServiceError(
      "ACCOUNT_RESTRICTED",
      403,
      "This account is currently suspended.",
    );
  }

  const bonusEventKey = buildCreditEventKey("verified-profile-bonus", accountId);

  const [identityRequests, competenceEvidences, creditBalance, bonusEvent] =
    await Promise.all([
      db.identityRequest.findMany({
        where: { accountId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
      db.competenceEvidence.findMany({
        where: { accountId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
      getCreditBalance(accountId),
      db.creditEvent.findUnique({
        where: { eventKey: bonusEventKey },
        select: { id: true },
      }),
    ]);

  const hasPendingIdentity = identityRequests.some(
    (req) => req.status === "Pending",
  );

  return {
    accountId: account.id,
    displayName: account.displayName,
    email: account.email,
    activeRole: account.activeRole,
    identityStatus: account.identityStatus,
    hasFreelancerProfile: account.freelancerProfile !== null,
    freelancerProfileStatus: account.freelancerProfile?.status ?? null,
    canSubmitIdentity:
      !hasPendingIdentity && account.identityStatus !== "Approved",
    creditBalance,
    verifiedBonusGranted: Boolean(bonusEvent),
    identityRequests: identityRequests.map(toIdentityDto),
    competenceEvidences: competenceEvidences.map(toEvidenceDto),
  };
}

/**
 * Authorizes ONLY the evidence owner or an active isolated Admin to view a private evidence file,
 * records an append-only `EVIDENCE_VIEWED` AuditEvent BEFORE streaming, and streams the object
 * from SeaweedFS using the stored sniffed MIME type (never client-supplied).
 */
export async function authorizeAndStreamEvidence(
  input: AuthorizeEvidenceStreamInput,
): Promise<AuthorizedEvidenceStreamResult> {
  const [viewer, evidence] = await Promise.all([
    db.account.findUnique({
      where: { id: input.viewerAccountId },
      select: {
        id: true,
        status: true,
        isAdmin: true,
        emailVerified: true,
        activeRole: true,
        clientProfile: { select: { accountId: true } },
        freelancerProfile: { select: { accountId: true } },
      },
    }),
    db.competenceEvidence.findUnique({
      where: { id: input.evidenceId },
    }),
  ]);

  if (!viewer || viewer.status !== "Active") {
    throw new VerificationServiceError(
      "FORBIDDEN",
      403,
      "An active authenticated account is required to view evidence files.",
    );
  }

  if (!evidence) {
    throw new VerificationServiceError(
      "EVIDENCE_NOT_FOUND",
      404,
      "Competence evidence not found.",
    );
  }

  const isOwner = viewer.id === evidence.accountId;
  const isActiveAdmin =
    viewer.isAdmin &&
    viewer.emailVerified &&
    viewer.activeRole === null &&
    viewer.clientProfile === null &&
    viewer.freelancerProfile === null;

  if (!isOwner && !isActiveAdmin) {
    throw new VerificationServiceError(
      "FORBIDDEN",
      403,
      "Only the evidence owner or an active Administrator may access this file.",
    );
  }

  // Record append-only EVIDENCE_VIEWED audit event BEFORE opening the S3 stream.
  const auditEvent = await recordAuditEvent({
    actorId: viewer.id,
    action: AUDIT_ACTIONS.EVIDENCE_VIEWED,
    targetType: "CompetenceEvidence",
    targetId: evidence.id,
    outcome: "Success",
    detail: {
      role: isActiveAdmin ? "Admin" : "Owner",
      storageKey: evidence.storageKey,
    },
  });

  const s3 = getS3Client();
  const bucket = getEnv().S3_BUCKET_EVIDENCE;

  let obj;
  try {
    obj = await s3.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: evidence.storageKey,
      }),
      input.abortSignal ? { abortSignal: input.abortSignal } : undefined,
    );
  } catch (error) {
    if (isS3NotFoundError(error)) {
      throw new VerificationServiceError(
        "EVIDENCE_NOT_FOUND",
        404,
        "Evidence file could not be located in private storage.",
      );
    }
    throw new VerificationServiceError(
      "STORAGE_ERROR",
      502,
      "Unable to stream competence evidence from object storage.",
    );
  }

  if (!obj.Body) {
    throw new VerificationServiceError(
      "EVIDENCE_NOT_FOUND",
      404,
      "Evidence file stream is empty.",
    );
  }

  return {
    stream: obj.Body.transformToWebStream(),
    fileMime: evidence.fileMime as AllowedEvidenceMime,
    fileName: sanitizeDownloadFilename(evidence.fileName),
    contentLength:
      typeof obj.ContentLength === "number"
        ? obj.ContentLength
        : evidence.fileSize,
    auditEventId: auditEvent.id,
  };
}

/**
 * Lists pending identity declarations, pending competence evidence, and currently approved
 * evidence (available for revocation) for an active isolated Admin.
 */
export async function listAdminVerificationQueue(
  adminId: string,
): Promise<AdminVerificationQueueResult> {
  await assertActiveIsolatedAdmin(adminId);

  const utcToday = getUtcStartOfDay();

  const [pendingIdentities, pendingEvidences, approvedEvidences] =
    await Promise.all([
      db.identityRequest.findMany({
        where: { status: "Pending" },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        include: {
          account: {
            select: {
              id: true,
              displayName: true,
              email: true,
              activeRole: true,
              identityStatus: true,
              createdAt: true,
              clientProfile: { select: { status: true } },
              freelancerProfile: { select: { status: true } },
            },
          },
        },
      }),
      db.competenceEvidence.findMany({
        where: { status: "Pending" },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        include: {
          account: {
            select: {
              id: true,
              displayName: true,
              email: true,
              activeRole: true,
              identityStatus: true,
              createdAt: true,
              clientProfile: { select: { status: true } },
              freelancerProfile: { select: { status: true } },
            },
          },
        },
      }),
      db.competenceEvidence.findMany({
        where: { status: "Approved" },
        orderBy: [{ decidedAt: "desc" }, { createdAt: "desc" }],
        take: 30,
        include: {
          account: {
            select: {
              id: true,
              displayName: true,
              email: true,
              activeRole: true,
              identityStatus: true,
              createdAt: true,
              clientProfile: { select: { status: true } },
              freelancerProfile: { select: { status: true } },
            },
          },
        },
      }),
    ]);

  const evidenceOwnerIds = Array.from(
    new Set([
      ...pendingEvidences.map((item) => item.accountId),
      ...approvedEvidences.map((item) => item.accountId),
    ]),
  );

  const approvedCountByAccount = new Map<string, number>();
  if (evidenceOwnerIds.length > 0) {
    const grouped = await db.competenceEvidence.groupBy({
      by: ["accountId"],
      where: {
        accountId: { in: evidenceOwnerIds },
        status: "Approved",
        OR: [{ expiryDate: null }, { expiryDate: { gte: utcToday } }],
      },
      _count: { _all: true },
    });
    for (const row of grouped) {
      approvedCountByAccount.set(row.accountId, row._count._all);
    }
  }

  const mapApplicant = (acc: {
    id: string;
    displayName: string;
    email: string;
    activeRole: Role | null;
    identityStatus: IdentityStatus;
    createdAt: Date;
    clientProfile: { status: RoleProfileStatus } | null;
    freelancerProfile: { status: RoleProfileStatus } | null;
  }): QueueApplicantSummary => ({
    id: acc.id,
    displayName: acc.displayName,
    email: acc.email,
    activeRole: acc.activeRole,
    identityStatus: acc.identityStatus,
    clientProfileStatus: acc.clientProfile?.status ?? null,
    freelancerProfileStatus: acc.freelancerProfile?.status ?? null,
    createdAt: acc.createdAt.toISOString(),
  });

  return {
    identityRequests: pendingIdentities.map((row) => ({
      ...toIdentityDto(row),
      applicant: mapApplicant(row.account),
    })),
    competenceEvidences: pendingEvidences.map((row) => ({
      ...toEvidenceDto(row),
      applicant: mapApplicant(row.account),
      approvedUnexpiredCount: approvedCountByAccount.get(row.accountId) ?? 0,
    })),
    approvedEvidences: approvedEvidences.map((row) => ({
      ...toEvidenceDto(row),
      applicant: mapApplicant(row.account),
      approvedUnexpiredCount: approvedCountByAccount.get(row.accountId) ?? 0,
    })),
    counts: {
      pendingIdentity: pendingIdentities.length,
      pendingEvidence: pendingEvidences.length,
      totalPending: pendingIdentities.length + pendingEvidences.length,
    },
  };
}

/**
 * Admin approval/rejection of a synthetic identity declaration (R04).
 * Requires active Admin + mandatory reason; records IDENTITY_DECIDED audit event,
 * creates an in-app Notification, sends branded email, and idempotently grants +2 credits
 * when Approved and the Freelancer profile is already Active.
 */
export async function decideIdentityRequest(
  input: DecideIdentityInput,
  deps?: DecisionDeps,
): Promise<DecideIdentityResult> {
  await assertActiveIsolatedAdmin(input.adminId);

  if (input.decision !== "Approved" && input.decision !== "Rejected") {
    throw new VerificationServiceError(
      "INVALID_DECISION",
      400,
      "Identity decision must be Approved or Rejected.",
    );
  }

  let reason: string;
  try {
    reason = validateDecisionReason(input.reason);
  } catch (error) {
    mapRuleError(error);
  }

  const now = (deps?.now ?? (() => new Date()))();

  const txResult = await db.$transaction(async (tx) => {
    const existing = await tx.identityRequest.findUnique({
      where: { id: input.requestId },
      include: {
        account: {
          select: {
            id: true,
            email: true,
            displayName: true,
            freelancerProfile: { select: { status: true } },
          },
        },
      },
    });

    if (!existing) {
      throw new VerificationServiceError(
        "IDENTITY_REQUEST_NOT_FOUND",
        404,
        "Identity verification request not found.",
      );
    }

    if (existing.status !== "Pending") {
      throw new VerificationServiceError(
        "IDENTITY_REQUEST_ALREADY_DECIDED",
        409,
        `Identity request has already been decided (${existing.status}).`,
      );
    }

    const updatedRequest = await tx.identityRequest.update({
      where: { id: existing.id },
      data: {
        status: input.decision,
        reason,
        decidedById: input.adminId,
        decidedAt: now,
      },
    });

    await tx.account.update({
      where: { id: existing.accountId },
      data: { identityStatus: input.decision },
    });

    let bonusCreditsGranted = 0;
    let creditBalance = await getCreditBalance(existing.accountId, tx);

    if (
      input.decision === "Approved" &&
      existing.account.freelancerProfile?.status === "Active"
    ) {
      const bonus = await grantCreditsIdempotent(
        {
          accountId: existing.accountId,
          kind: "verified-profile-bonus",
          amount: VERIFIED_PROFILE_BONUS,
          eventKey: buildCreditEventKey(
            "verified-profile-bonus",
            existing.accountId,
          ),
        },
        tx,
      );
      bonusCreditsGranted = bonus.amountGranted;
      creditBalance = bonus.balance;
    }

    const audit = await recordAuditEvent(
      {
        actorId: input.adminId,
        action: AUDIT_ACTIONS.IDENTITY_DECIDED,
        targetType: "IdentityRequest",
        targetId: existing.id,
        outcome: "Success",
        reason,
        detail: {
          accountId: existing.accountId,
          reference: existing.reference,
          decision: input.decision,
          bonusCreditsGranted,
        },
      },
      tx,
    );

    const notificationBody =
      input.decision === "Approved"
        ? bonusCreditsGranted > 0
          ? `Your synthetic identity reference ${existing.reference} was approved (+${bonusCreditsGranted} Earn-to-Bid credits granted). Reason: ${reason}`
          : `Your synthetic identity reference ${existing.reference} was approved. Reason: ${reason}`
        : `Your synthetic identity reference ${existing.reference} was rejected. Reason: ${reason}`;

    const notification = await createNotification(
      {
        accountId: existing.accountId,
        title:
          input.decision === "Approved"
            ? "Synthetic identity approved"
            : "Synthetic identity rejected",
        body: notificationBody,
        link: "/verification",
      },
      tx,
    );

    return {
      updatedRequest,
      account: existing.account,
      auditEventId: audit.id,
      notificationId: notification.id,
      bonusCreditsGranted,
      creditBalance,
    };
  });

  const appUrl = (deps?.appUrl ?? getEnv().APP_URL).replace(/\/+$/, "");
  const emailResult = await sendVerificationDecisionEmail(
    {
      to: txResult.account.email,
      displayName: txResult.account.displayName,
      subjectKind: "identity",
      itemId: txResult.updatedRequest.id,
      itemLabel: txResult.updatedRequest.reference,
      decision: input.decision,
      reason,
      bonusCreditsGranted: txResult.bonusCreditsGranted,
      actionUrl: `${appUrl}/verification`,
    },
    deps?.emailTransport ?? getEmailTransport(),
  );

  return {
    request: toIdentityDto(txResult.updatedRequest),
    accountIdentityStatus: input.decision,
    auditEventId: txResult.auditEventId,
    notificationId: txResult.notificationId,
    bonusCreditsGranted: txResult.bonusCreditsGranted,
    creditBalance: txResult.creditBalance,
    emailMessageId: emailResult.messageId,
  };
}

/**
 * Admin approval, rejection, or revocation of competence evidence (R05).
 * Requires active Admin + mandatory reason; records EVIDENCE_DECIDED audit event,
 * creates an in-app Notification, and sends branded verification decision email.
 */
export async function decideCompetenceEvidence(
  input: DecideEvidenceInput,
  deps?: DecisionDeps,
): Promise<DecideEvidenceResult> {
  await assertActiveIsolatedAdmin(input.adminId);

  if (
    input.decision !== "Approved" &&
    input.decision !== "Rejected" &&
    input.decision !== "Revoked"
  ) {
    throw new VerificationServiceError(
      "INVALID_DECISION",
      400,
      "Evidence decision must be Approved, Rejected, or Revoked.",
    );
  }

  let reason: string;
  try {
    reason = validateDecisionReason(input.reason);
  } catch (error) {
    mapRuleError(error);
  }

  const now = (deps?.now ?? (() => new Date()))();

  const txResult = await db.$transaction(async (tx) => {
    const existing = await tx.competenceEvidence.findUnique({
      where: { id: input.evidenceId },
      include: {
        account: {
          select: {
            id: true,
            email: true,
            displayName: true,
          },
        },
      },
    });

    if (!existing) {
      throw new VerificationServiceError(
        "EVIDENCE_NOT_FOUND",
        404,
        "Competence evidence submission not found.",
      );
    }

    const validTransition =
      (existing.status === "Pending" &&
        (input.decision === "Approved" || input.decision === "Rejected")) ||
      (existing.status === "Approved" && input.decision === "Revoked");

    if (!validTransition) {
      throw new VerificationServiceError(
        "INVALID_EVIDENCE_TRANSITION",
        409,
        `Cannot transition competence evidence from ${existing.status} to ${input.decision}.`,
      );
    }

    const updated = await tx.competenceEvidence.update({
      where: { id: existing.id },
      data: {
        status: input.decision,
        reason,
        decidedById: input.adminId,
        decidedAt: now,
      },
    });

    const audit = await recordAuditEvent(
      {
        actorId: input.adminId,
        action: AUDIT_ACTIONS.EVIDENCE_DECIDED,
        targetType: "CompetenceEvidence",
        targetId: existing.id,
        outcome: "Success",
        reason,
        detail: {
          accountId: existing.accountId,
          title: existing.title,
          issuer: existing.issuer,
          previousStatus: existing.status,
          decision: input.decision,
        },
      },
      tx,
    );

    const titleMap: Record<DecideEvidenceInput["decision"], string> = {
      Approved: "Competence evidence approved",
      Rejected: "Competence evidence rejected",
      Revoked: "Competence evidence revoked",
    };

    const notification = await createNotification(
      {
        accountId: existing.accountId,
        title: titleMap[input.decision],
        body: `Your competence evidence "${existing.title}" (${existing.issuer}) was marked ${input.decision}. Reason: ${reason}`,
        link: "/verification",
      },
      tx,
    );

    return {
      updated,
      account: existing.account,
      auditEventId: audit.id,
      notificationId: notification.id,
    };
  });

  // Ticket #17: approved certificates feed the holistic profile vector → asynchronous refresh.
  if (input.decision === "Approved" || input.decision === "Revoked") {
    await requestProfileEmbeddingRefresh(txResult.updated.accountId);
  }

  const appUrl = (deps?.appUrl ?? getEnv().APP_URL).replace(/\/+$/, "");
  const emailResult = await sendVerificationDecisionEmail(
    {
      to: txResult.account.email,
      displayName: txResult.account.displayName,
      subjectKind: "evidence",
      itemId: txResult.updated.id,
      itemLabel: txResult.updated.title,
      decision: input.decision,
      reason,
      actionUrl: `${appUrl}/verification`,
    },
    deps?.emailTransport ?? getEmailTransport(),
  );

  return {
    evidence: toEvidenceDto(txResult.updated),
    auditEventId: txResult.auditEventId,
    notificationId: txResult.notificationId,
    emailMessageId: emailResult.messageId,
  };
}
