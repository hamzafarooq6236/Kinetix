import "server-only";
import type { AiConfigVersion, Prisma } from "@/generated/prisma/client";
import { alertAdminsOfAiBudget, type AiBudgetAlertDeps } from "@/server/ai-budget-alert-service";
import {
  ensureAiConfigSeeded,
  getActiveAiConfig,
  getAiTokenBudgetStatus,
  listActiveAiConfigs,
} from "@/server/ai-service";
import { recordAuditEvent } from "@/server/audit-service";
import { type AiJobEvent, subscribeAiMonitorEvents } from "@/server/infra/ai-events";
import { db } from "@/server/infra/db";
import { getEnv } from "@/server/infra/env";
import { getRedisPrefix } from "@/server/infra/redis";
import {
  AI_FUNCTION_REGISTRY,
  type AiConfigDrift,
  type AiFunctionId,
  type TokenBudgetStatus,
  diffEnvAgainstActiveConfigs,
  isAiFunctionId,
  isLiveAiFunction,
  modelForTier,
  utcMonthKey,
} from "@/server/rules/ai";
import {
  AI_BUDGET_ALERT_PERCENT,
  AI_MONITOR_STATUSES,
  AiAdminRuleError,
  type AiFunctionMetricCounts,
  type AiFunctionMetrics,
  type AiMonitorStatus,
  type AiRegistryEntry,
  buildAiRegistryEntries,
  diffAiConfig,
  summarizeAiFunctionMetrics,
  validateAiConfigEdit,
} from "@/server/rules/ai-admin";

/**
 * Admin AI registry & job monitor (Module 10 / Ticket #11 / FR-052, FR-053).
 * Every entry point re-checks that the actor is an active, verified, role-free Admin.
 * Configuration is never edited in place: each change appends an `AiConfigVersion` (version + 1,
 * mandatory reason, source "admin", createdById) and an `AI_CONFIG_VERSIONED` audit event.
 */

export const AI_ADMIN_AUDIT_ACTIONS = {
  AI_CONFIG_VERSIONED: "AI_CONFIG_VERSIONED",
} as const;

export const AI_MONITOR_RECENT_LIMIT = 25;
export const AI_MONITOR_SESSION_RECHECK_MS = 15_000;
export const AI_MONITOR_HEARTBEAT_MS = 15_000;

export type AiAdminServiceErrorCode =
  | "ADMIN_REQUIRED"
  | "INVALID_FUNCTION"
  | "FUNCTION_NOT_EDITABLE"
  | "CONFIG_VERSION_CONFLICT"
  | "INVALID_CONFIG"
  | "NO_CONFIG_CHANGE";

export class AiAdminServiceError extends Error {
  readonly code: AiAdminServiceErrorCode;
  readonly status: number;

  constructor(code: AiAdminServiceErrorCode, status: number, message: string) {
    super(message);
    this.name = "AiAdminServiceError";
    this.code = code;
    this.status = status;
  }
}

async function assertAdminActor(adminId: string): Promise<void> {
  const actor =
    typeof adminId === "string" && adminId.trim()
      ? await db.account.findUnique({
          where: { id: adminId },
          select: { isAdmin: true, status: true, emailVerified: true, activeRole: true },
        })
      : null;
  if (!actor || !actor.isAdmin || actor.status !== "Active" || !actor.emailVerified || actor.activeRole !== null) {
    throw new AiAdminServiceError("ADMIN_REQUIRED", 403, "Administrator access is required.");
  }
}

function parseFunctionId(functionId: string): AiFunctionId {
  if (!isAiFunctionId(functionId)) {
    throw new AiAdminServiceError("INVALID_FUNCTION", 404, "Unknown AI function.");
  }
  return functionId;
}

// ── Views ───────────────────────────────────────────────────────────────────

export interface AiConfigView {
  id: string;
  functionId: string;
  version: number;
  model: string;
  instructions: string;
  threshold: number;
  reason: string;
  source: string;
  createdBy: { id: string; displayName: string } | null;
  createdAt: string;
}

export interface AiRegistryFunctionView extends AiRegistryEntry {
  envModel: string;
  config: AiConfigView;
  drift: AiConfigDrift | null;
  metrics: AiFunctionMetrics;
}

export interface AiBudgetView extends TokenBudgetStatus {
  periodMonth: string;
  alertPercent: number;
}

export interface AiRegistryView {
  functions: AiRegistryFunctionView[];
  drift: AiConfigDrift[];
  budget: AiBudgetView;
  liveCount: number;
  metricsPeriod: string;
}

export interface AiMonitorJobView {
  id: string;
  functionId: string;
  functionName: string;
  status: AiMonitorStatus;
  attempts: number;
  model: string | null;
  configVersion: number;
  confidence: number | null;
  needsHumanReview: boolean;
  errorCode: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  updatedAt: string;
}

export interface AiMonitorSnapshot {
  jobs: AiMonitorJobView[];
  counts: Record<AiMonitorStatus, number>;
}

async function loadCreators(rows: AiConfigVersion[]): Promise<Map<string, { id: string; displayName: string }>> {
  const ids = [...new Set(rows.map((r) => r.createdById).filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return new Map();
  const accounts = await db.account.findMany({
    where: { id: { in: ids } },
    select: { id: true, displayName: true },
  });
  return new Map(accounts.map((a) => [a.id, a]));
}

function toConfigView(
  row: AiConfigVersion,
  creators: Map<string, { id: string; displayName: string }>,
): AiConfigView {
  return {
    id: row.id,
    functionId: row.functionId,
    version: row.version,
    model: row.model,
    instructions: row.instructions,
    threshold: row.threshold,
    reason: row.reason,
    source: row.source,
    createdBy: row.createdById ? (creators.get(row.createdById) ?? null) : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function startOfUtcMonth(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

interface MetricRow {
  functionId: string;
  total: number;
  queued: number;
  running: number;
  retrying: number;
  completed: number;
  failed: number;
  budgetExhausted: number;
  needsReview: number;
  avgConfidence: number | null;
  avgLatencyMs: number | null;
}

async function loadFunctionMetrics(now: Date): Promise<Map<string, AiFunctionMetrics>> {
  const since = startOfUtcMonth(now);
  const rows = await db.$queryRaw<MetricRow[]>`
    SELECT "functionId",
      count(*)::int AS "total",
      (count(*) FILTER (WHERE "status" = 'Queued'))::int AS "queued",
      (count(*) FILTER (WHERE "status" = 'Running'))::int AS "running",
      (count(*) FILTER (WHERE "status" = 'Retrying'))::int AS "retrying",
      (count(*) FILTER (WHERE "status" = 'Completed'))::int AS "completed",
      (count(*) FILTER (WHERE "status" = 'Failed'))::int AS "failed",
      (count(*) FILTER (WHERE "status" = 'BudgetExhausted'))::int AS "budgetExhausted",
      (count(*) FILTER (WHERE "status" = 'Completed' AND "needsHumanReview"))::int AS "needsReview",
      (avg("confidence") FILTER (WHERE "status" = 'Completed' AND "confidence" IS NOT NULL))::float8 AS "avgConfidence",
      (avg(EXTRACT(EPOCH FROM ("finishedAt" - "startedAt")) * 1000)
        FILTER (WHERE "status" = 'Completed' AND "startedAt" IS NOT NULL AND "finishedAt" IS NOT NULL))::float8 AS "avgLatencyMs"
    FROM "AiJob"
    WHERE "createdAt" >= ${since}
    GROUP BY "functionId"
  `;
  const tokens = await db.$queryRaw<{ functionId: string; tokens: number }[]>`
    SELECT j."functionId", COALESCE(sum(u."totalTokens"), 0)::int AS "tokens"
    FROM "AiTokenUsage" u
    JOIN "AiJob" j ON j."id" = u."jobId"
    WHERE u."periodMonth" = ${utcMonthKey(now)}
    GROUP BY j."functionId"
  `;
  const tokensBy = new Map(tokens.map((t) => [t.functionId, t.tokens]));
  const out = new Map<string, AiFunctionMetrics>();
  for (const row of rows) {
    const counts: AiFunctionMetricCounts = {
      total: row.total,
      queued: row.queued,
      running: row.running,
      retrying: row.retrying,
      completed: row.completed,
      failed: row.failed,
      budgetExhausted: row.budgetExhausted,
      needsReview: row.needsReview,
      avgConfidence: row.avgConfidence,
      avgLatencyMs: row.avgLatencyMs,
      tokens: tokensBy.get(row.functionId) ?? 0,
    };
    out.set(row.functionId, summarizeAiFunctionMetrics(counts));
  }
  for (const [functionId, total] of tokensBy) {
    if (!out.has(functionId)) out.set(functionId, summarizeAiFunctionMetrics({ ...EMPTY_COUNTS, tokens: total }));
  }
  return out;
}

const EMPTY_COUNTS: AiFunctionMetricCounts = {
  total: 0,
  queued: 0,
  running: 0,
  retrying: 0,
  completed: 0,
  failed: 0,
  budgetExhausted: 0,
  needsReview: 0,
  avgConfidence: null,
  avgLatencyMs: null,
  tokens: 0,
};

export interface GetAiRegistryDeps extends AiBudgetAlertDeps {
  now?: () => Date;
}

/**
 * The 12-function registry with each function's active configuration, `.env` drift, this month's
 * metrics and the global budget. Opening it also sends the (idempotent) 80% budget alert.
 */
export async function getAiRegistry(adminId: string, deps: GetAiRegistryDeps = {}): Promise<AiRegistryView> {
  await assertAdminActor(adminId);
  const now = (deps.now ?? (() => new Date()))();
  const env = getEnv();

  const active = await listActiveAiConfigs();
  const [creators, metrics, budget] = await Promise.all([
    loadCreators(active),
    loadFunctionMetrics(now),
    getAiTokenBudgetStatus(now),
  ]);
  const drift = diffEnvAgainstActiveConfigs(env, active);
  const configBy = new Map(active.map((c) => [c.functionId, c]));

  if (budget.state !== "ok") {
    await alertAdminsOfAiBudget(budget, { ...deps, now: () => now }).catch(() => {});
  }

  const functions = buildAiRegistryEntries().map((entry) => {
    const config = configBy.get(entry.id);
    if (!config) throw new Error(`No AiConfigVersion for ${entry.id}`);
    return {
      ...entry,
      envModel: modelForTier(env, AI_FUNCTION_REGISTRY[entry.id].tier),
      config: toConfigView(config, creators),
      drift: drift.find((d) => d.functionId === entry.id) ?? null,
      metrics: metrics.get(entry.id) ?? summarizeAiFunctionMetrics(EMPTY_COUNTS),
    };
  });

  return {
    functions,
    drift,
    budget: { ...budget, periodMonth: utcMonthKey(now), alertPercent: AI_BUDGET_ALERT_PERCENT },
    liveCount: functions.filter((f) => f.live).length,
    metricsPeriod: utcMonthKey(now),
  };
}

export async function listAiConfigHistory(
  adminId: string,
  functionId: string,
  limit = 10,
): Promise<AiConfigView[]> {
  await assertAdminActor(adminId);
  const id = parseFunctionId(functionId);
  await ensureAiConfigSeeded();
  const rows = await db.aiConfigVersion.findMany({
    where: { functionId: id },
    orderBy: { version: "desc" },
    take: Math.max(1, Math.min(50, Math.floor(limit))),
  });
  const creators = await loadCreators(rows);
  return rows.map((row) => toConfigView(row, creators));
}

// ── Versioned edits ─────────────────────────────────────────────────────────

export interface CreateAiConfigVersionInput {
  adminId: string;
  functionId: string;
  model?: string;
  instructions?: string;
  threshold?: number;
  reason: string;
  /** Optimistic concurrency: the version the Admin edited from. */
  expectedVersion?: number;
}

export interface CreateAiConfigVersionResult {
  config: AiConfigView;
  previousVersion: number;
  auditEventId: string;
}

export async function createAiConfigVersion(
  input: CreateAiConfigVersionInput,
): Promise<CreateAiConfigVersionResult> {
  await assertAdminActor(input.adminId);
  const functionId = parseFunctionId(input.functionId);
  if (!isLiveAiFunction(functionId)) {
    throw new AiAdminServiceError(
      "FUNCTION_NOT_EDITABLE",
      409,
      `${functionId} ships in Increment 2 and cannot be configured yet.`,
    );
  }
  await ensureAiConfigSeeded();

  const result = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ai-config:${functionId}`}))`;
    const active = await getActiveAiConfig(functionId, tx);
    if (!active) throw new Error(`No AiConfigVersion for ${functionId}`);
    if (input.expectedVersion !== undefined && input.expectedVersion !== active.version) {
      throw new AiAdminServiceError(
        "CONFIG_VERSION_CONFLICT",
        409,
        `${functionId} is now at version ${active.version}. Reload before saving.`,
      );
    }

    let next: ReturnType<typeof validateAiConfigEdit>;
    try {
      next = validateAiConfigEdit(active, {
        model: input.model,
        instructions: input.instructions,
        threshold: input.threshold,
        reason: input.reason,
      });
    } catch (error) {
      if (error instanceof AiAdminRuleError) {
        throw new AiAdminServiceError(
          error.code === "NO_CONFIG_CHANGE" ? "NO_CONFIG_CHANGE" : "INVALID_CONFIG",
          400,
          error.message,
        );
      }
      throw error;
    }

    const created = await tx.aiConfigVersion.create({
      data: {
        functionId,
        version: active.version + 1,
        model: next.model,
        instructions: next.instructions,
        threshold: next.threshold,
        settings: (active.settings ?? undefined) as Prisma.InputJsonValue | undefined,
        reason: next.reason,
        source: "admin",
        createdById: input.adminId,
      },
    });
    const audit = await recordAuditEvent(
      {
        actorId: input.adminId,
        action: AI_ADMIN_AUDIT_ACTIONS.AI_CONFIG_VERSIONED,
        targetType: "AiConfigVersion",
        targetId: created.id,
        reason: next.reason,
        detail: {
          functionId,
          fromVersion: active.version,
          toVersion: created.version,
          changes: diffAiConfig(active, next),
        } as unknown as Prisma.InputJsonValue,
      },
      tx,
    );
    return { created, previousVersion: active.version, auditEventId: audit.id };
  });

  const creators = await loadCreators([result.created]);
  return {
    config: toConfigView(result.created, creators),
    previousVersion: result.previousVersion,
    auditEventId: result.auditEventId,
  };
}

// ── Live job monitor ────────────────────────────────────────────────────────

const monitorSelect = {
  id: true,
  functionId: true,
  status: true,
  attempts: true,
  model: true,
  confidence: true,
  needsHumanReview: true,
  errorCode: true,
  createdAt: true,
  startedAt: true,
  finishedAt: true,
  updatedAt: true,
  configVersion: { select: { version: true } },
} satisfies Prisma.AiJobSelect;

type MonitorRow = Prisma.AiJobGetPayload<{ select: typeof monitorSelect }>;

function toMonitorJob(row: MonitorRow): AiMonitorJobView {
  return {
    id: row.id,
    functionId: row.functionId,
    functionName: isAiFunctionId(row.functionId) ? AI_FUNCTION_REGISTRY[row.functionId].name : row.functionId,
    status: row.status as AiMonitorStatus,
    attempts: row.attempts,
    model: row.model,
    configVersion: row.configVersion.version,
    confidence: row.confidence,
    needsHumanReview: row.needsHumanReview,
    errorCode: row.errorCode,
    createdAt: row.createdAt.toISOString(),
    startedAt: row.startedAt?.toISOString() ?? null,
    finishedAt: row.finishedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getAiMonitorSnapshot(
  adminId: string,
  deps: { now?: () => Date; limit?: number } = {},
): Promise<AiMonitorSnapshot> {
  await assertAdminActor(adminId);
  const now = (deps.now ?? (() => new Date()))();
  const [rows, grouped] = await Promise.all([
    db.aiJob.findMany({
      select: monitorSelect,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: Math.max(1, Math.min(100, deps.limit ?? AI_MONITOR_RECENT_LIMIT)),
    }),
    db.aiJob.groupBy({
      by: ["status"],
      where: { createdAt: { gte: startOfUtcMonth(now) } },
      _count: { _all: true },
    }),
  ]);
  const counts = Object.fromEntries(AI_MONITOR_STATUSES.map((s) => [s, 0])) as Record<AiMonitorStatus, number>;
  for (const group of grouped) counts[group.status as AiMonitorStatus] = group._count._all;
  return { jobs: rows.map(toMonitorJob), counts };
}

export interface OpenAiMonitorStreamInput {
  adminId: string;
  isSessionActive: () => Promise<boolean>;
  signal?: AbortSignal;
  sessionRecheckMs?: number;
  heartbeatMs?: number;
}

function sseFrame(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

/**
 * Admin SSE monitor: a `snapshot` of recent jobs + this month's status counts, then one `job` frame
 * (the job's current row) for every lifecycle event any worker publishes. Ends when the Admin
 * session stops being valid or the client disconnects.
 */
export async function openAiMonitorStream(input: OpenAiMonitorStreamInput): Promise<ReadableStream<Uint8Array>> {
  await assertAdminActor(input.adminId);
  const prefix = getRedisPrefix();
  const encoder = new TextEncoder();
  const sessionRecheckMs = input.sessionRecheckMs ?? AI_MONITOR_SESSION_RECHECK_MS;
  const heartbeatMs = input.heartbeatMs ?? AI_MONITOR_HEARTBEAT_MS;

  let closed = false;
  let cleanup: () => Promise<void> = async () => {};

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const timers: ReturnType<typeof setInterval>[] = [];
      let subscription: { close(): Promise<void> } | null = null;

      const write = (chunk: string) => {
        if (!closed) controller.enqueue(encoder.encode(chunk));
      };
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
      const onAbort = () => void close();
      cleanup = close;

      // Serialise lookups so frames leave in the order events arrived; events received while the
      // snapshot loads wait behind it (subscribing first means no lifecycle event is missed).
      let releaseSnapshotGate: () => void = () => {};
      let chain = new Promise<void>((resolve) => {
        releaseSnapshotGate = resolve;
      });
      const onEvent = (event: AiJobEvent) => {
        chain = chain.then(async () => {
          if (closed) return;
          const row = await db.aiJob.findUnique({ where: { id: event.jobId }, select: monitorSelect });
          if (!row) return;
          const base = toMonitorJob(row);
          const job: AiMonitorJobView =
            event.type === "status" && (AI_MONITOR_STATUSES as readonly string[]).includes(event.status)
              ? { ...base, status: event.status as AiMonitorStatus, updatedAt: event.at }
              : base;
          write(sseFrame("job", { event: event.type, job }));
        }).catch(() => {});
      };

      subscription = await subscribeAiMonitorEvents(prefix, onEvent);
      input.signal?.addEventListener("abort", onAbort);
      if (input.signal?.aborted) {
        await close();
        return;
      }
      try {
        write(sseFrame("snapshot", await getAiMonitorSnapshot(input.adminId)));
      } finally {
        releaseSnapshotGate();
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
