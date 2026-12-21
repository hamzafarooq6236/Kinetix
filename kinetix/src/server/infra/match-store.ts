import { randomUUID } from "node:crypto";
import type { MatchRun, MatchRunTrigger, Prisma } from "../../generated/prisma/client";
import {
  AI_RUNTIME,
  buildAiIdempotencyKey,
  evaluateTokenBudget,
  utcMonthKey,
} from "../rules/ai";
import {
  type Cap03Input,
  MATCH_EXPLANATION_LIMIT,
  MATCH_FORMULA_VERSION,
  type SkillMatch,
  cap03InputSchema,
  cap03OutputSchema,
  mapCap03Explanations,
} from "../rules/matching";
import { coerceStoredPrdContent } from "../rules/scoping";
import { enqueueAiJob, enqueueMatchRun } from "./ai-queue";
import { db } from "./db";
import { getEnv } from "./env";
import { logWarn } from "./logger";

/**
 * Worker-safe MatchRun persistence (Ticket #18). No `server-only`: used by the BullMQ worker
 * (matching runtime, CAP-03 settlement), by `screening-store` on publication, and by
 * `matching-service` for Client re-runs.
 *
 * Every MatchRun write that allocates a run number or invitations takes the per-project
 * transaction advisory lock `match:<projectId>`.
 */

type Tx = Prisma.TransactionClient;

export async function lockMatching(tx: Tx, projectId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`match:${projectId}`}))`;
}

export interface CreateMatchRunInput {
  projectId: string;
  prdVersionId: string;
  prdVersionNumber: number;
  trigger: MatchRunTrigger;
  requestedById?: string | null;
}

export interface CreateMatchRunResult {
  run: MatchRun;
  created: boolean;
}

/**
 * Creates a versioned MatchRun (`runNumber` = previous + 1). Idempotent: a PrdVersion gets at most
 * one publication-triggered run, and an explicit re-run returns the project's run that is still
 * queued or running instead of stacking another one.
 */
export async function createMatchRun(input: CreateMatchRunInput): Promise<CreateMatchRunResult> {
  return db.$transaction(async (tx) => {
    await lockMatching(tx, input.projectId);

    if (input.trigger === "Publication") {
      const existing = await tx.matchRun.findFirst({
        where: { prdVersionId: input.prdVersionId, trigger: "Publication" },
      });
      if (existing) return { run: existing, created: false };
    } else {
      const active = await tx.matchRun.findFirst({
        where: { projectId: input.projectId, status: { in: ["Queued", "Running"] } },
        orderBy: { runNumber: "desc" },
      });
      if (active) return { run: active, created: false };
    }

    const last = await tx.matchRun.findFirst({
      where: { projectId: input.projectId },
      orderBy: { runNumber: "desc" },
      select: { runNumber: true },
    });
    const run = await tx.matchRun.create({
      data: {
        projectId: input.projectId,
        prdVersionId: input.prdVersionId,
        prdVersionNumber: input.prdVersionNumber,
        runNumber: (last?.runNumber ?? 0) + 1,
        trigger: input.trigger,
        requestedById: input.requestedById ?? null,
        formulaVersion: MATCH_FORMULA_VERSION,
      },
    });
    const owner = await tx.project.findUnique({
      where: { id: input.projectId },
      select: { ownerId: true },
    });
    await tx.auditEvent.create({
      data: {
        actorId: input.requestedById ?? owner?.ownerId ?? null,
        action: "MATCH_RUN_REQUESTED",
        targetType: "MatchRun",
        targetId: run.id,
        detail: {
          projectId: input.projectId,
          prdVersionNumber: input.prdVersionNumber,
          runNumber: run.runNumber,
          trigger: input.trigger,
        },
      },
    });
    return { run, created: true };
  });
}

const ENQUEUE_TIMEOUT_MS = 2_000;

async function withTimeout(work: Promise<void>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Match run enqueue timed out.")), ENQUEUE_TIMEOUT_MS);
  });
  try {
    await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Marks a queued run Failed when it could not be handed to the queue (honest, re-runnable). */
async function failUnqueuedRun(runId: string, message: string): Promise<MatchRun> {
  return db.matchRun.update({
    where: { id: runId },
    data: {
      status: "Failed",
      errorCode: "MATCHING_QUEUE_UNAVAILABLE",
      errorMessage: message,
      completedAt: new Date(),
    },
  });
}

export interface QueueMatchRunResult {
  run: MatchRun;
  created: boolean;
  queued: boolean;
}

/** Creates (or reuses) the run and hands it to the AI queue. Never throws for queue outages. */
export async function createAndQueueMatchRun(input: CreateMatchRunInput): Promise<QueueMatchRunResult> {
  const { run, created } = await createMatchRun(input);
  if (!created) return { run, created, queued: run.status === "Queued" || run.status === "Running" };
  try {
    await withTimeout(enqueueMatchRun(run.id));
    return { run, created, queued: true };
  } catch (error) {
    logWarn("matching.enqueue_failed", {
      projectId: input.projectId,
      matchRunId: run.id,
      error: error instanceof Error ? error.message : String(error),
    });
    const failed = await failUnqueuedRun(run.id, "The matching queue was unavailable. Re-run matching to try again.");
    return { run: failed, created, queued: false };
  }
}

/** Publication hook (Q16): every newly Published PrdVersion queues AG-02 matching automatically. */
export async function queueMatchRunForPublication(payload: {
  projectId: string;
  prdVersionId: string;
  prdVersionNumber: number;
}): Promise<QueueMatchRunResult | null> {
  try {
    return await createAndQueueMatchRun({ ...payload, trigger: "Publication" });
  } catch (error) {
    logWarn("matching.publication_queue_failed", {
      projectId: payload.projectId,
      prdVersionId: payload.prdVersionId,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

// ── CAP-03 explanation ──────────────────────────────────────────────────────

/** Deterministic CAP-03 input for a completed run: top candidates by rank, refs `C<rank>`. */
export async function buildCap03InputForRun(runId: string): Promise<Cap03Input | null> {
  const run = await db.matchRun.findUnique({
    where: { id: runId },
    include: {
      candidates: { orderBy: { rank: "asc" }, take: MATCH_EXPLANATION_LIMIT },
    },
  });
  if (!run || run.candidates.length === 0) return null;
  const [version, project, accounts] = await Promise.all([
    db.prdVersion.findUnique({ where: { id: run.prdVersionId }, select: { content: true } }),
    db.project.findUnique({ where: { id: run.projectId }, select: { title: true } }),
    db.account.findMany({
      where: { id: { in: run.candidates.map((c) => c.accountId) } },
      select: {
        id: true,
        identityStatus: true,
        freelancerProfile: { select: { availability: true } },
      },
    }),
  ]);
  const content = coerceStoredPrdContent(version?.content ?? {});
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const input = {
    projectTitle: (content.title || project?.title || "").slice(0, 200),
    requiredSkills: content.requiredSkills.slice(0, 50),
    candidates: run.candidates.map((c) => {
      const account = byId.get(c.accountId);
      const availability = account?.freelancerProfile?.availability === "Limited" ? "Limited" : "Available";
      return {
        ref: `C${c.rank}`,
        rank: c.rank,
        total: c.total,
        factors: {
          relevance: c.relevance,
          verification: c.verification,
          reputation: c.reputation,
          availability: c.availability,
          budgetFit: c.budgetFit,
        },
        reputationIsDefault: c.reputationIsDefault,
        budgetFitIsDefault: c.budgetFitIsDefault,
        availability,
        identityVerified: account?.identityStatus === "Approved",
        relevantCredentialCount: c.relevantCredentialCount,
        skillMatches: coerceSkillMatches(c.skillMatches),
      };
    }),
  };
  const parsed = cap03InputSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

export function coerceSkillMatches(raw: Prisma.JsonValue): SkillMatch[] {
  if (!Array.isArray(raw)) return [];
  const out: SkillMatch[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const r = item as Record<string, unknown>;
    if (typeof r.requiredSkill !== "string" || typeof r.similarity !== "number") continue;
    const via = r.via === "exact" || r.via === "semantic" ? r.via : "none";
    out.push({
      requiredSkill: r.requiredSkill,
      matchedSkill: typeof r.matchedSkill === "string" ? r.matchedSkill : null,
      similarity: Math.min(1, Math.max(0, r.similarity)),
      via,
    });
  }
  return out;
}

/**
 * System-initiated CAP-03 submission from the worker once a run completes: persists an AiJob
 * pinned to the active CAP-03 config and enqueues it (the per-account rate limit applies to
 * user-initiated submissions; this is one job per MatchRun). Explanation failures never fail the
 * MatchRun — the Dossier shows the scores and offers a retry.
 */
export async function queueMatchExplanation(runId: string, now: () => Date = () => new Date()): Promise<void> {
  const run = await db.matchRun.findUnique({ where: { id: runId } });
  // Pending with a job id = already requested; Completed = nothing to do.
  if (!run || run.status !== "Completed" || run.explanationJobId || run.explanationStatus === "Completed") return;
  const owner = await db.project.findUnique({ where: { id: run.projectId }, select: { ownerId: true } });
  const input = await buildCap03InputForRun(runId);
  if (!owner || !input) {
    await db.matchRun.update({
      where: { id: runId },
      data: { explanationStatus: "Failed", explanationErrorCode: "INVALID_INPUT" },
    });
    return;
  }

  const config = await db.aiConfigVersion.findFirst({
    where: { functionId: "CAP-03" },
    orderBy: { version: "desc" },
  });
  if (!config) {
    await db.matchRun.update({
      where: { id: runId },
      data: { explanationStatus: "Failed", explanationErrorCode: "AI_CONFIG_MISSING" },
    });
    return;
  }

  const usage = await db.aiTokenUsage.aggregate({
    where: { periodMonth: utcMonthKey(now()) },
    _sum: { totalTokens: true },
  });
  const exhausted =
    evaluateTokenBudget(usage._sum.totalTokens ?? 0, getEnv().AI_MONTHLY_TOKEN_BUDGET).state === "exhausted";

  const jobId = randomUUID();
  await db.$transaction(async (tx) => {
    await tx.aiJob.create({
      data: {
        id: jobId,
        accountId: owner.ownerId,
        functionId: "CAP-03",
        idempotencyKey: buildAiIdempotencyKey(owner.ownerId, "CAP-03", input),
        input: input as unknown as Prisma.InputJsonValue,
        configVersionId: config.id,
        model: config.model,
        deadlineAt: new Date(now().getTime() + AI_RUNTIME.deadlineMs),
        ...(exhausted
          ? {
              status: "BudgetExhausted" as const,
              errorCode: "AI_BUDGET_EXHAUSTED",
              errorMessage: "The monthly AI token budget is exhausted.",
              finishedAt: now(),
            }
          : { status: "Queued" as const }),
      },
    });
    await tx.matchRun.update({
      where: { id: runId },
      data: exhausted
        ? { explanationJobId: jobId, explanationStatus: "Failed", explanationErrorCode: "AI_BUDGET_EXHAUSTED" }
        : { explanationJobId: jobId, explanationStatus: "Pending", explanationErrorCode: null },
    });
  });
  if (exhausted) return;

  try {
    await withTimeout(enqueueAiJob(jobId));
  } catch {
    await db.aiJob.update({
      where: { id: jobId },
      data: {
        status: "Failed",
        errorCode: "AI_QUEUE_UNAVAILABLE",
        errorMessage: "The AI job queue is unavailable.",
        finishedAt: now(),
      },
    });
    await finalizeMatchExplanationForJob(jobId);
  }
}

/**
 * Idempotently settles a run's CAP-03 explanation once its AiJob is terminal. Rationales are
 * written only for refs the run asked about; scores are never touched.
 */
export async function finalizeMatchExplanationForJob(jobId: string): Promise<MatchRun | null> {
  const run = await db.matchRun.findUnique({ where: { explanationJobId: jobId } });
  if (!run) return null;
  if (run.explanationStatus !== "Pending") return run;

  const job = await db.aiJob.findUnique({ where: { id: jobId } });
  if (!job || job.status === "Queued" || job.status === "Running" || job.status === "Retrying") return run;

  const fail = (code: string) =>
    db.matchRun.update({
      where: { id: run.id },
      data: { explanationStatus: "Failed", explanationErrorCode: code },
    });

  if (job.status !== "Completed") {
    return fail(job.errorCode ?? (job.status === "BudgetExhausted" ? "AI_BUDGET_EXHAUSTED" : "PROVIDER_ERROR"));
  }
  const input = cap03InputSchema.safeParse(job.input);
  const output = cap03OutputSchema.safeParse(job.result);
  if (!input.success || !output.success) return fail("SCHEMA_INVALID");

  const rationales = mapCap03Explanations(input.data, output.data);
  return db.$transaction(async (tx) => {
    for (const [ref, rationale] of rationales) {
      const rank = Number(ref.slice(1));
      await tx.matchCandidate.updateMany({
        where: { matchRunId: run.id, rank },
        data: { explanation: rationale },
      });
    }
    return tx.matchRun.update({
      where: { id: run.id },
      data: {
        explanationStatus: "Completed",
        explanationConfidence: output.data.confidence,
        explanationNeedsReview: job.needsHumanReview,
        explanationErrorCode: null,
      },
    });
  });
}
