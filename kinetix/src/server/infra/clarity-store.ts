import { createHash } from "node:crypto";
import { Prisma, type PrdClarityAssessment } from "../../generated/prisma/client";
import {
  cap01InputSchema,
  cap01OutputSchema,
  pendingReadinessItems,
  verifyCap01QuotesAndScore,
} from "../rules/readiness";
import { PRD_FIELD_ORDER, type PrdContent } from "../rules/scoping";
import { db } from "./db";

/**
 * Shared CAP-01 persistence & reconciliation boundary (no `server-only`: imported by both
 * the BullMQ worker `src/worker/ai-runtime.ts` and `src/server/clarity-service.ts`).
 */

export type ClarityDbClient = Pick<
  Prisma.TransactionClient,
  "aiJob" | "prdClarityAssessment"
>;

/** Deterministic SHA-256 hash of canonical adopted PRD content. */
export function computePrdContentHash(content: PrdContent): string {
  const canonical = JSON.stringify(
    PRD_FIELD_ORDER.map((key) => {
      if (key === "milestones") {
        return content.milestones.map((m) => [
          m.title,
          m.amountPaisa,
          m.dueDate,
          m.acceptanceCriteria,
        ]);
      }
      return content[key];
    }),
  );
  return createHash("sha256").update(canonical).digest("hex");
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
  );
}

/**
 * Idempotently syncs a `CAP-01` `AiJob` into `PrdClarityAssessment`:
 * - active job (`Queued`/`Running`/`Retrying`) -> ensures a `Pending` assessment row exists without
 *   overwriting an already-finalized row;
 * - `Completed` job -> re-verifies every quote against the exact adopted PRD snapshot in `job.input`
 *   through `verifyCap01QuotesAndScore`, then persists verified scores, gate status, items & creepFlags;
 * - `Failed` / `BudgetExhausted` -> marks `Failed` with `clarityScore: null` and `gatePassed: false`.
 */
export async function finalizeClarityAssessmentForJob(
  jobId: string,
  client: ClarityDbClient = db,
): Promise<PrdClarityAssessment | null> {
  const job = await client.aiJob.findUnique({
    where: { id: jobId },
    include: { configVersion: true },
  });
  if (!job || job.functionId !== "CAP-01") return null;

  const parsedInput = cap01InputSchema.safeParse(job.input);
  if (!parsedInput.success) return null;

  const { projectId, draftRevision, prdVersionId, content } = parsedInput.data;
  const contentHash = computePrdContentHash(content);
  const configMeta = {
    configVersionId: job.configVersionId,
    configVersion: job.configVersion.version,
    model: job.model ?? job.configVersion.model,
  };

  if (job.status === "Completed") {
    const parsedOutput = cap01OutputSchema.safeParse(job.result);
    const terminalData = parsedOutput.success
      ? (() => {
          const verified = verifyCap01QuotesAndScore(content, parsedOutput.data.items);
          return {
            ...configMeta,
            status: "Completed" as const,
            clarityScore: verified.clarityScore,
            clearCount: verified.clearCount,
            coreClearCount: verified.coreClearCount,
            gatePassed: verified.gatePassed,
            creepRiskScore: verified.creepRiskScore,
            confidence: job.confidence,
            needsHumanReview: job.needsHumanReview,
            errorCode: null,
            errorMessage: null,
            items: verified.items as unknown as Prisma.InputJsonValue,
            creepFlags: verified.creepFlags as unknown as Prisma.InputJsonValue,
          };
        })()
      : {
          ...configMeta,
          status: "Failed" as const,
          clarityScore: null,
          clearCount: 0,
          coreClearCount: 0,
          gatePassed: false,
          creepRiskScore: null,
          confidence: null,
          needsHumanReview: false,
          errorCode: "SCHEMA_INVALID",
          errorMessage: "CAP-01 returned output that failed verification.",
          items: pendingReadinessItems(content) as unknown as Prisma.InputJsonValue,
          creepFlags: [] as unknown as Prisma.InputJsonValue,
        };

    try {
      return await client.prdClarityAssessment.upsert({
        where: { aiJobId: job.id },
        create: {
          projectId,
          draftRevision,
          contentHash,
          prdVersionId: prdVersionId ?? null,
          aiJobId: job.id,
          ...terminalData,
        },
        update: terminalData,
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        return client.prdClarityAssessment.update({
          where: { aiJobId: job.id },
          data: terminalData,
        });
      }
      throw error;
    }
  }

  if (job.status === "Failed" || job.status === "BudgetExhausted") {
    const failedData = {
      ...configMeta,
      status: "Failed" as const,
      clarityScore: null,
      clearCount: 0,
      coreClearCount: 0,
      gatePassed: false,
      creepRiskScore: null,
      confidence: null,
      needsHumanReview: false,
      errorCode:
        job.errorCode ??
        (job.status === "BudgetExhausted" ? "AI_BUDGET_EXHAUSTED" : "PROVIDER_ERROR"),
      errorMessage:
        job.errorMessage ?? "The CAP-01 clarity check could not complete.",
      items: pendingReadinessItems(content) as unknown as Prisma.InputJsonValue,
      creepFlags: [] as unknown as Prisma.InputJsonValue,
    };

    try {
      return await client.prdClarityAssessment.upsert({
        where: { aiJobId: job.id },
        create: {
          projectId,
          draftRevision,
          contentHash,
          prdVersionId: prdVersionId ?? null,
          aiJobId: job.id,
          ...failedData,
        },
        update: failedData,
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        return client.prdClarityAssessment.update({
          where: { aiJobId: job.id },
          data: failedData,
        });
      }
      throw error;
    }
  }

  // Active job (Queued / Running / Retrying): create Pending row if absent, never overwrite terminal state.
  try {
    return await client.prdClarityAssessment.upsert({
      where: { aiJobId: job.id },
      create: {
        projectId,
        draftRevision,
        contentHash,
        prdVersionId: prdVersionId ?? null,
        aiJobId: job.id,
        ...configMeta,
        status: "Pending",
        clarityScore: null,
        clearCount: 0,
        coreClearCount: 0,
        gatePassed: false,
        creepRiskScore: null,
        confidence: null,
        needsHumanReview: false,
        errorCode: null,
        errorMessage: null,
        items: pendingReadinessItems(content) as unknown as Prisma.InputJsonValue,
        creepFlags: [] as unknown as Prisma.InputJsonValue,
      },
      update: {},
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return client.prdClarityAssessment.findUnique({ where: { aiJobId: job.id } });
    }
    throw error;
  }
}
