import type { PrdScreening, Prisma } from "../../generated/prisma/client";
import { coerceStoredPrdContent } from "../rules/scoping";
import {
  type DeterministicFlagCode,
  type DeterministicScreeningFlag,
  SCREENING_AUDIT_ACTIONS,
  type ScreeningReasonCategory,
  buildPrdEmbeddingText,
  canVersionSupersedePublished,
  cap07OutputSchema,
  evaluateScreeningOutcome,
} from "../rules/screening";
import { enqueuePrdEmbeddingRefresh } from "./ai-queue";
import { db } from "./db";
import { logWarn } from "./logger";
import { queueMatchRunForPublication } from "./match-store";

/**
 * Worker-safe CAP-07 screening settlement & publication boundary (Ticket #16, R09–R12).
 * No `server-only`: imported by both `src/worker/ai-runtime.ts` and `src/server/publication-service.ts`.
 *
 * Uses per-project PostgreSQL transaction advisory locks (`prd:<projectId>`) matching
 * `savePrdVersion` so publication settlement, version creation, and Admin decisions never race
 * against `PrdVersion_one_published` or `canVersionSupersedePublished`.
 */

export interface PublishedPrdEmbeddingPayload {
  projectId: string;
  prdVersionId: string;
  prdVersionNumber: number;
  ownerAccountId: string;
  text: string;
  skills: string[];
}

export interface FinalizeScreeningOptions {
  now?: () => Date;
  onPublished?: (payload: PublishedPrdEmbeddingPayload) => Promise<void>;
}

const VALID_FLAG_CODES = new Set<string>([
  "OFF_PLATFORM_EMAIL",
  "OFF_PLATFORM_PHONE",
  "OFF_PLATFORM_MESSENGER",
  "PAYMENT_EVASION",
  "PROHIBITED_CONTENT",
  "DUPLICATE_ACTIVE_POSTING",
]);

const VALID_CATEGORIES = new Set<string>([
  "OFF_PLATFORM_CONTACT",
  "PAYMENT_EVASION",
  "PROHIBITED_CONTENT",
  "DUPLICATE_POSTING",
  "HIGH_FRAUD_RISK",
  "LOW_CONFIDENCE",
  "POLICY_CONCERN",
]);

export function coerceStoredDeterministicFlags(
  raw: Prisma.JsonValue,
): DeterministicScreeningFlag[] {
  if (!Array.isArray(raw)) return [];
  const flags: DeterministicScreeningFlag[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec.code === "string" &&
      VALID_FLAG_CODES.has(rec.code) &&
      typeof rec.category === "string" &&
      VALID_CATEGORIES.has(rec.category) &&
      typeof rec.field === "string" &&
      typeof rec.message === "string"
    ) {
      flags.push({
        code: rec.code as DeterministicFlagCode,
        category: rec.category as ScreeningReasonCategory,
        field: rec.field,
        message: rec.message,
        ...(typeof rec.excerpt === "string" ? { excerpt: rec.excerpt } : {}),
      });
    }
  }
  return flags;
}

const EMBEDDING_ENQUEUE_TIMEOUT_MS = 2_000;

async function enqueuePublishedPrdEmbeddingDefault(
  payload: PublishedPrdEmbeddingPayload,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error("Published PRD embedding enqueue timed out.")),
      EMBEDDING_ENQUEUE_TIMEOUT_MS,
    );
  });
  try {
    await Promise.race([enqueuePrdEmbeddingRefresh(payload), timeout]);
  } catch (error) {
    logWarn("screening.prd_embedding_enqueue_failed", {
      projectId: payload.projectId,
      prdVersionId: payload.prdVersionId,
      error: error instanceof Error ? error.message : String(error),
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Idempotently settles a `Pending` `PrdScreening` once its linked `CAP-07` `AiJob` reaches a
 * terminal state (`Completed`, `Failed`, or `BudgetExhausted`).
 *
 * - Failed / BudgetExhausted / invalid output -> `PendingRetry` (NEVER publishes!).
 * - Risk >= 70, confidence < config.threshold, or any deterministic flag -> `Held` + `PRD_HELD` audit.
 * - Otherwise -> promotes `PrdVersion` to `Published` under advisory lock (demoting any older
 *   `Published` version to `Saved` iff `canVersionSupersedePublished`), records `PRD_PUBLISHED`
 *   audit event, and triggers non-blocking published-PRD embedding refresh.
 */
export async function finalizeScreeningForAiJob(
  aiJobId: string,
  opts: FinalizeScreeningOptions = {},
): Promise<PrdScreening | null> {
  const lookup = await db.prdScreening.findUnique({
    where: { aiJobId },
    select: { id: true, projectId: true, outcome: true },
  });
  if (!lookup) return null;

  const now = (opts.now ?? (() => new Date()))();

  const settled = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`prd:${lookup.projectId}`}))`;

    const screening = await tx.prdScreening.findUnique({
      where: { aiJobId },
    });
    if (!screening || screening.outcome !== "Pending") {
      return { screening, embeddingPayload: null as PublishedPrdEmbeddingPayload | null };
    }

    const job = await tx.aiJob.findUnique({
      where: { id: aiJobId },
      include: { configVersion: true },
    });
    if (
      !job ||
      job.functionId !== "CAP-07" ||
      job.status === "Queued" ||
      job.status === "Running" ||
      job.status === "Retrying"
    ) {
      return { screening, embeddingPayload: null as PublishedPrdEmbeddingPayload | null };
    }

    const [prdVersion, project] = await Promise.all([
      tx.prdVersion.findUnique({
        where: { id: screening.prdVersionId },
      }),
      tx.project.findUnique({
        where: { id: screening.projectId },
        select: { id: true, ownerId: true },
      }),
    ]);
    if (!prdVersion || !project) {
      return { screening, embeddingPayload: null as PublishedPrdEmbeddingPayload | null };
    }

    const markPendingRetry = async (errorCode: string, errorMessage: string) => {
      if (prdVersion.status !== "Published" && prdVersion.status !== "Held") {
        await tx.prdVersion.update({
          where: { id: prdVersion.id },
          data: { status: "PendingRetry" },
        });
      }
      const updated = await tx.prdScreening.update({
        where: { id: screening.id },
        data: {
          outcome: "PendingRetry",
          configVersionId: job.configVersionId,
          errorCode,
          errorMessage,
        },
      });
      await tx.auditEvent.create({
        data: {
          actorId: project.ownerId,
          action: SCREENING_AUDIT_ACTIONS.PRD_SCREENING_RETRY_PENDING,
          targetType: "PrdVersion",
          targetId: prdVersion.id,
          outcome: "Failure",
          detail: {
            projectId: project.id,
            prdVersionNumber: prdVersion.number,
            screeningId: screening.id,
            aiJobId: job.id,
            errorCode,
          },
        },
      });
      return { screening: updated, embeddingPayload: null as PublishedPrdEmbeddingPayload | null };
    };

    if (job.status === "Failed" || job.status === "BudgetExhausted") {
      const errorCode =
        job.errorCode ??
        (job.status === "BudgetExhausted" ? "AI_BUDGET_EXHAUSTED" : "PROVIDER_ERROR");
      const errorMessage =
        job.errorMessage ??
        "CAP-07 screening could not complete. Retry screening when AI is available.";
      return markPendingRetry(errorCode, errorMessage);
    }

    const parsedOutput = cap07OutputSchema.safeParse(job.result);
    if (!parsedOutput.success) {
      return markPendingRetry(
        "SCHEMA_INVALID",
        "CAP-07 returned screening output that failed verification.",
      );
    }

    const output = parsedOutput.data;
    const deterministicFlags = coerceStoredDeterministicFlags(screening.deterministicFlags);
    const evaluation = evaluateScreeningOutcome({
      riskScore: output.riskScore,
      confidence: output.confidence,
      confidenceThreshold: job.configVersion.threshold,
      deterministicFlags,
      modelCategories: output.reasonCategories,
    });

    if (evaluation.outcome === "Held") {
      if (prdVersion.status !== "Published") {
        await tx.prdVersion.update({
          where: { id: prdVersion.id },
          data: { status: "Held" },
        });
      }
      const updated = await tx.prdScreening.update({
        where: { id: screening.id },
        data: {
          outcome: "Held",
          configVersionId: job.configVersionId,
          riskScore: output.riskScore,
          confidence: output.confidence,
          reasonCategories: evaluation.reasonCategories,
          summary: output.summary,
          errorCode: null,
          errorMessage: null,
        },
      });
      await tx.auditEvent.create({
        data: {
          actorId: project.ownerId,
          action: SCREENING_AUDIT_ACTIONS.PRD_HELD,
          targetType: "PrdVersion",
          targetId: prdVersion.id,
          outcome: "Held",
          detail: {
            projectId: project.id,
            prdVersionNumber: prdVersion.number,
            screeningId: screening.id,
            aiJobId: job.id,
            riskScore: output.riskScore,
            confidence: output.confidence,
            threshold: job.configVersion.threshold,
            reasonCategories: evaluation.reasonCategories,
            heldByRisk: evaluation.heldByRisk,
            heldByConfidence: evaluation.heldByConfidence,
            heldByDeterministic: evaluation.heldByDeterministic,
            deterministicFlagCount: deterministicFlags.length,
          },
        },
      });
      return { screening: updated, embeddingPayload: null as PublishedPrdEmbeddingPayload | null };
    }

    // Outcome is Clear: check R12 supersession guard under the per-project advisory lock.
    const currentPublished = await tx.prdVersion.findFirst({
      where: { projectId: screening.projectId, status: "Published" },
      select: { id: true, number: true },
    });

    if (
      !canVersionSupersedePublished({
        candidateVersion: prdVersion.number,
        currentPublishedVersion: currentPublished?.number ?? null,
      })
    ) {
      if (prdVersion.status === "PendingRetry") {
        await tx.prdVersion.update({
          where: { id: prdVersion.id },
          data: { status: "Saved" },
        });
      }
      const updated = await tx.prdScreening.update({
        where: { id: screening.id },
        data: {
          outcome: "Clear",
          configVersionId: job.configVersionId,
          riskScore: output.riskScore,
          confidence: output.confidence,
          reasonCategories: [],
          summary: output.summary,
          publishedAt: null,
          errorCode: "STALE_VERSION",
          errorMessage: `Version v${prdVersion.number} cleared screening, but newer v${currentPublished?.number} is already published.`,
        },
      });
      return { screening: updated, embeddingPayload: null as PublishedPrdEmbeddingPayload | null };
    }

    if (currentPublished) {
      await tx.prdVersion.update({
        where: { id: currentPublished.id },
        data: { status: "Saved" },
      });
    }

    await tx.prdVersion.update({
      where: { id: prdVersion.id },
      data: { status: "Published" },
    });

    await tx.project.update({
      where: { id: project.id },
      data: { updatedAt: now },
    });

    const updated = await tx.prdScreening.update({
      where: { id: screening.id },
      data: {
        outcome: "Clear",
        configVersionId: job.configVersionId,
        riskScore: output.riskScore,
        confidence: output.confidence,
        reasonCategories: [],
        summary: output.summary,
        publishedAt: now,
        errorCode: null,
        errorMessage: null,
      },
    });

    await tx.auditEvent.create({
      data: {
        actorId: project.ownerId,
        action: SCREENING_AUDIT_ACTIONS.PRD_PUBLISHED,
        targetType: "PrdVersion",
        targetId: prdVersion.id,
        outcome: "Success",
        detail: {
          projectId: project.id,
          prdVersionNumber: prdVersion.number,
          screeningId: screening.id,
          aiJobId: job.id,
          supersededVersionNumber: currentPublished?.number ?? null,
          riskScore: output.riskScore,
          confidence: output.confidence,
        },
      },
    });

    const content = coerceStoredPrdContent(prdVersion.content);
    const embeddingPayload: PublishedPrdEmbeddingPayload = {
      projectId: project.id,
      prdVersionId: prdVersion.id,
      prdVersionNumber: prdVersion.number,
      ownerAccountId: project.ownerId,
      text: buildPrdEmbeddingText(content),
      skills: content.requiredSkills,
    };

    return { screening: updated, embeddingPayload };
  });

  if (settled.embeddingPayload) {
    if (opts.onPublished) {
      await opts.onPublished(settled.embeddingPayload).catch((error) => {
        logWarn("screening.prd_embedding_callback_failed", {
          projectId: settled.embeddingPayload!.projectId,
          error: error instanceof Error ? error.message : String(error),
        });
      });
    } else {
      await enqueuePublishedPrdEmbeddingDefault(settled.embeddingPayload);
    }
    // Ticket #18 (Q16): publication queues AG-02 matching automatically (never blocks publication).
    await queueMatchRunForPublication(settled.embeddingPayload);
  }

  return settled.screening;
}
