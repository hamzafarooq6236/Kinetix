import "server-only";
import { randomUUID } from "node:crypto";
import type { AiConfigVersion, Prisma } from "@/generated/prisma/client";
import { alertAdminsOfAiBudget } from "@/server/ai-budget-alert-service";
import { recordAuditEvent } from "@/server/audit-service";
import {
  type AiJobEvent,
  type AiJobEventPayload,
  isTerminalAiJobEvent,
  publishAiJobEvent,
  readAiJobEventLog,
  subscribeAiJobEvents,
} from "@/server/infra/ai-events";
import { enqueueAiJob } from "@/server/infra/ai-queue";
import { consumeAiRateLimit, releaseAiRateLimit } from "@/server/infra/ai-rate-limit";
import { db } from "@/server/infra/db";
import { getEnv } from "@/server/infra/env";
import { getCommandConnection, getRedisPrefix } from "@/server/infra/redis";
import {
  AI_RUNTIME,
  type AiConfigDrift,
  type AiFunctionId,
  type TokenBudgetStatus,
  buildAiIdempotencyKey,
  buildEnvSeedConfigs,
  diffEnvAgainstActiveConfigs,
  evaluateTokenBudget,
  isAiFunctionId,
  isLiveAiFunction,
  utcMonthKey,
} from "@/server/rules/ai";
import { getAiFunctionDefinition } from "@/server/rules/ai-functions";

/**
 * AiService (Module 10 / Ticket #10): the single entry point for submitting AI work.
 * Submissions are validated, de-duplicated, budget-checked and rate-limited, persisted as an
 * `AiJob` pinned to the active `AiConfigVersion`, and handed to the BullMQ worker. Acknowledged
 * in well under a second; progress streams back over Redis pub/sub → SSE.
 */

export const AI_AUDIT_ACTIONS = {
  AI_CONFIG_SEEDED: "AI_CONFIG_SEEDED",
} as const;

export const AI_SESSION_RECHECK_MS = 15_000;
export const AI_STREAM_HEARTBEAT_MS = 15_000;

export type AiServiceErrorCode =
  | "INVALID_FUNCTION"
  | "FUNCTION_NOT_RUNNABLE"
  | "INVALID_INPUT"
  | "RATE_LIMITED"
  | "AI_JOB_NOT_FOUND"
  | "AI_QUEUE_UNAVAILABLE";

export class AiServiceError extends Error {
  readonly code: AiServiceErrorCode;
  readonly status: number;
  readonly retryAfterMs?: number;

  constructor(code: AiServiceErrorCode, status: number, message: string, retryAfterMs?: number) {
    super(message);
    this.name = "AiServiceError";
    this.code = code;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

const ACTIVE_STATUSES = ["Queued", "Running", "Retrying"] as const;
const TERMINAL_STATUSES = new Set(["Completed", "Failed", "BudgetExhausted"]);

export interface AiJobView {
  id: string;
  functionId: string;
  status: string;
  attempts: number;
  result: unknown;
  confidence: number | null;
  needsHumanReview: boolean;
  errorCode: string | null;
  errorMessage: string | null;
  provider: string | null;
  model: string | null;
  configVersion: { id: string; version: number; model: string };
  deadlineAt: string;
  createdAt: string;
  finishedAt: string | null;
}

export interface AiJobSubmission {
  jobId: string;
  status: string;
  deduplicated: boolean;
  budget: TokenBudgetStatus;
}

export interface SubmitAiJobInput {
  accountId: string;
  functionId: string;
  input: unknown;
}

export interface SubmitAiJobDeps {
  now?: () => Date;
  /** Overrides the 120 s submission deadline (tests only). */
  deadlineMs?: number;
}

type JobWithConfig = Prisma.AiJobGetPayload<{ include: { configVersion: true } }>;

function toJobView(row: JobWithConfig): AiJobView {
  return {
    id: row.id,
    functionId: row.functionId,
    status: row.status,
    attempts: row.attempts,
    result: row.result ?? null,
    confidence: row.confidence,
    needsHumanReview: row.needsHumanReview,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    provider: row.provider,
    model: row.model,
    configVersion: {
      id: row.configVersion.id,
      version: row.configVersion.version,
      model: row.configVersion.model,
    },
    deadlineAt: row.deadlineAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
  };
}

// ── Configuration ───────────────────────────────────────────────────────────

/** Seeds AiConfigVersion v1 for all 12 functions from `.env` only when the table is empty (Q15). */
export async function ensureAiConfigSeeded(): Promise<{ seeded: boolean }> {
  if ((await db.aiConfigVersion.count()) > 0) return { seeded: false };

  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"ai-config-seed"}))`;
    if ((await tx.aiConfigVersion.count()) > 0) return { seeded: false };

    const seeds = buildEnvSeedConfigs(getEnv());
    await tx.aiConfigVersion.createMany({
      data: seeds.map((seed) => ({
        functionId: seed.functionId,
        version: 1,
        model: seed.model,
        instructions: seed.instructions,
        threshold: seed.threshold,
        reason: "Seeded from .env defaults (v1)",
        source: "env-seed",
      })),
    });
    await recordAuditEvent(
      {
        action: AI_AUDIT_ACTIONS.AI_CONFIG_SEEDED,
        targetType: "AiConfigVersion",
        targetId: "all",
        reason: "Seeded from .env defaults (v1)",
        detail: { functions: seeds.map((s) => ({ id: s.functionId, model: s.model })) },
      },
      tx,
    );
    return { seeded: true };
  });
}

export async function getActiveAiConfig(
  functionId: AiFunctionId,
  tx: Prisma.TransactionClient = db,
): Promise<AiConfigVersion | null> {
  return tx.aiConfigVersion.findFirst({
    where: { functionId },
    orderBy: { version: "desc" },
  });
}

/** Latest (database-wins) configuration per function. */
export async function listActiveAiConfigs(): Promise<AiConfigVersion[]> {
  await ensureAiConfigSeeded();
  const rows = await db.aiConfigVersion.findMany({
    orderBy: [{ functionId: "asc" }, { version: "desc" }],
  });
  const latest = new Map<string, AiConfigVersion>();
  for (const row of rows) if (!latest.has(row.functionId)) latest.set(row.functionId, row);
  return [...latest.values()];
}

/** Functions whose active model differs from `.env` (admin warning only; the database still wins). */
export async function getAiConfigDrift(): Promise<AiConfigDrift[]> {
  return diffEnvAgainstActiveConfigs(getEnv(), await listActiveAiConfigs());
}

// ── Budget ──────────────────────────────────────────────────────────────────

export async function getAiTokenBudgetStatus(
  now: Date = new Date(),
  tx: Prisma.TransactionClient = db,
): Promise<TokenBudgetStatus> {
  const aggregate = await tx.aiTokenUsage.aggregate({
    where: { periodMonth: utcMonthKey(now) },
    _sum: { totalTokens: true },
  });
  return evaluateTokenBudget(aggregate._sum.totalTokens ?? 0, getEnv().AI_MONTHLY_TOKEN_BUDGET);
}

// ── Submission ──────────────────────────────────────────────────────────────

async function publish(jobId: string, payload: AiJobEventPayload) {
  await publishAiJobEvent(getCommandConnection(), getRedisPrefix(), jobId, payload);
}

/** Best-effort 80% budget alert (idempotent per month); never fails a submission. */
async function alertBudgetQuietly(budget: TokenBudgetStatus, now: () => Date) {
  if (budget.state === "ok") return;
  await alertAdminsOfAiBudget(budget, { now }).catch(() => {});
}

export async function submitAiJob(
  input: SubmitAiJobInput,
  deps: SubmitAiJobDeps = {},
): Promise<AiJobSubmission> {
  const now = deps.now ?? (() => new Date());
  const accountId = input.accountId.trim();

  if (!isAiFunctionId(input.functionId)) {
    throw new AiServiceError("INVALID_FUNCTION", 400, "Unknown AI function.");
  }
  const functionId = input.functionId;
  const definition = getAiFunctionDefinition(functionId);
  if (!isLiveAiFunction(functionId) || !definition) {
    throw new AiServiceError(
      "FUNCTION_NOT_RUNNABLE",
      409,
      `${functionId} is not runnable in this increment.`,
    );
  }

  const parsed = definition.inputSchema.safeParse(input.input);
  if (!parsed.success || !accountId) {
    throw new AiServiceError("INVALID_INPUT", 400, "AI input failed validation.");
  }

  await ensureAiConfigSeeded();
  const idempotencyKey = buildAiIdempotencyKey(accountId, functionId, parsed.data);
  const newJobId = randomUUID();
  const redis = getCommandConnection();
  const prefix = getRedisPrefix();
  let consumedRateSlot = false;

  const outcome = await db
    .$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ai-job:${accountId}:${functionId}`}))`;

      const budget = await getAiTokenBudgetStatus(now(), tx);
      const existing = await tx.aiJob.findFirst({
        where: {
          accountId,
          functionId,
          idempotencyKey,
          status: { in: [...ACTIVE_STATUSES] },
        },
        select: { id: true, status: true },
      });
      if (existing) {
        return { kind: "deduplicated" as const, jobId: existing.id, status: existing.status, budget };
      }

      const config = await getActiveAiConfig(functionId, tx);
      if (!config) throw new Error(`No AiConfigVersion for ${functionId}`);

      const base = {
        id: newJobId,
        accountId,
        functionId,
        idempotencyKey,
        input: parsed.data as Prisma.InputJsonValue,
        configVersionId: config.id,
        model: config.model,
        deadlineAt: new Date(now().getTime() + (deps.deadlineMs ?? AI_RUNTIME.deadlineMs)),
      };

      if (budget.state === "exhausted") {
        await tx.aiJob.create({
          data: {
            ...base,
            status: "BudgetExhausted",
            errorCode: "AI_BUDGET_EXHAUSTED",
            errorMessage: "The monthly AI token budget is exhausted.",
            finishedAt: now(),
          },
        });
        return { kind: "budget_exhausted" as const, jobId: newJobId, status: "BudgetExhausted", budget };
      }

      const rate = await consumeAiRateLimit(redis, prefix, accountId, newJobId, now().getTime());
      if (!rate.allowed) {
        throw new AiServiceError(
          "RATE_LIMITED",
          429,
          "AI job limit reached: 10 jobs per 15 minutes.",
          rate.retryAfterMs,
        );
      }
      consumedRateSlot = true;

      await tx.aiJob.create({ data: { ...base, status: "Queued" } });
      return { kind: "queued" as const, jobId: newJobId, status: "Queued", budget };
    })
    .catch(async (error) => {
      if (consumedRateSlot) await releaseAiRateLimit(redis, prefix, accountId, newJobId);
      throw error;
    });

  await alertBudgetQuietly(outcome.budget, now);

  if (outcome.kind === "deduplicated") {
    return { jobId: outcome.jobId, status: outcome.status, deduplicated: true, budget: outcome.budget };
  }

  if (outcome.kind === "budget_exhausted") {
    await publish(outcome.jobId, { type: "status", status: "BudgetExhausted" });
    await publish(outcome.jobId, { type: "budget_exhausted" });
    return { jobId: outcome.jobId, status: outcome.status, deduplicated: false, budget: outcome.budget };
  }

  try {
    await publish(outcome.jobId, { type: "status", status: "Queued" });
    await enqueueAiJob(outcome.jobId);
  } catch {
    await releaseAiRateLimit(redis, prefix, accountId, outcome.jobId).catch(() => {});
    await db.aiJob.update({
      where: { id: outcome.jobId },
      data: {
        status: "Failed",
        errorCode: "AI_QUEUE_UNAVAILABLE",
        errorMessage: "The AI job queue is unavailable.",
        finishedAt: now(),
      },
    });
    throw new AiServiceError("AI_QUEUE_UNAVAILABLE", 503, "The AI job queue is unavailable.");
  }

  return { jobId: outcome.jobId, status: "Queued", deduplicated: false, budget: outcome.budget };
}

export async function getAiJob(accountId: string, jobId: string): Promise<AiJobView> {
  const row = await db.aiJob.findFirst({
    where: { id: jobId, accountId },
    include: { configVersion: true },
  });
  if (!row) throw new AiServiceError("AI_JOB_NOT_FOUND", 404, "AI job not found.");
  return toJobView(row);
}

// ── SSE stream ──────────────────────────────────────────────────────────────

export interface OpenAiJobEventStreamInput {
  accountId: string;
  jobId: string;
  /** Re-checked periodically; returning false ends the stream (revoked sessions end open streams). */
  isSessionActive: () => Promise<boolean>;
  signal?: AbortSignal;
  sessionRecheckMs?: number;
  heartbeatMs?: number;
}

function sseFrame(event: string, data: unknown, id?: number): string {
  return `${id !== undefined ? `id: ${id}\n` : ""}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

/**
 * Builds an SSE stream for one owned job: a `snapshot`, then replayed + live step/token events in
 * sequence order, closing on a terminal event or when the session stops being valid.
 */
export async function openAiJobEventStream(
  input: OpenAiJobEventStreamInput,
): Promise<ReadableStream<Uint8Array>> {
  const snapshot = await getAiJob(input.accountId, input.jobId);
  const prefix = getRedisPrefix();
  const encoder = new TextEncoder();
  const sessionRecheckMs = input.sessionRecheckMs ?? AI_SESSION_RECHECK_MS;
  const heartbeatMs = input.heartbeatMs ?? AI_STREAM_HEARTBEAT_MS;

  let closed = false;
  let cleanup: () => Promise<void> = async () => {};

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let lastSeq = 0;
      let replaying = true;
      const pending: AiJobEvent[] = [];
      const timers: ReturnType<typeof setInterval>[] = [];
      let subscription: { close(): Promise<void> } | null = null;

      const close = async () => {
        if (closed) return;
        closed = true;
        for (const timer of timers) clearInterval(timer);
        input.signal?.removeEventListener("abort", onAbort);
        await subscription?.close();
        try {
          controller.close();
        } catch {
          // Already closed by the consumer.
        }
      };
      cleanup = close;
      const onAbort = () => void close();

      const write = (chunk: string) => {
        if (!closed) controller.enqueue(encoder.encode(chunk));
      };

      const deliver = (event: AiJobEvent) => {
        if (closed || event.seq <= lastSeq) return;
        lastSeq = event.seq;
        write(sseFrame(event.type, event, event.seq));
        if (isTerminalAiJobEvent(event)) void close();
      };

      subscription = await subscribeAiJobEvents(prefix, input.jobId, (event) => {
        if (replaying) pending.push(event);
        else deliver(event);
      });
      input.signal?.addEventListener("abort", onAbort);

      write(sseFrame("snapshot", snapshot));
      const log = await readAiJobEventLog(getCommandConnection(), prefix, input.jobId);
      for (const event of [...log, ...pending].sort((a, b) => a.seq - b.seq)) deliver(event);
      replaying = false;
      for (const event of pending.splice(0)) deliver(event);

      if (closed) return;
      if (TERMINAL_STATUSES.has(snapshot.status) && log.length === 0) {
        await close();
        return;
      }

      timers.push(
        setInterval(() => {
          void input
            .isSessionActive()
            .catch(() => false)
            .then(async (active) => {
              if (!active && !closed) {
                write(sseFrame("session_ended", { reason: "Session is no longer valid." }));
                await close();
              }
            });
        }, sessionRecheckMs),
      );
      timers.push(setInterval(() => write(": ping\n\n"), heartbeatMs));
    },
    async cancel() {
      await cleanup();
    },
  });
}
