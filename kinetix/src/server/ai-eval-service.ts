import "server-only";
import type { AiConfigVersion, AiEvalRun, Prisma } from "@/generated/prisma/client";
import { ensureAiConfigSeeded } from "@/server/ai-service";
import { recordAuditEvent } from "@/server/audit-service";
import { findLatestAiConfig } from "@/server/infra/ai-config-store";
import { type LoadedAiEvalFixtureSet, loadAiEvalFixtureSet } from "@/server/infra/ai-eval-fixtures";
import { type AiProvider, AiProviderError, resolveAiProvider } from "@/server/infra/ai-provider";
import { db } from "@/server/infra/db";
import { AI_RUNTIME, type AiFailureKind, decideAfterAiFailure } from "@/server/rules/ai";
import {
  type AiEvalCaseResult,
  type AiEvalRunSummary,
  type AiEvalSetDefinition,
  type AiEvalVerdict,
  type AnyAiEvalFixture,
  type Cap01AgreementFixture,
  type Cap02AgreementFixture,
  type Cap07AgreementFixture,
  type CompletenessTurn,
  type DraftSections,
  type PrdCompletenessFixture,
  type RunnableAiEvalSetId,
  adoptAllAg01Suggestions,
  buildCap01EvalInput,
  buildCap02EvalInput,
  buildCap07EvalInput,
  buildCompletenessTurnInput,
  completenessNeedsAnotherTurn,
  erroredAiEvalCase,
  getAiEvalSet,
  isRunnableAiEvalSetId,
  scoreCap01Case,
  scoreCap02Case,
  scoreCap07Case,
  scoreCompletenessCase,
  summarizeAiEvalRun,
} from "@/server/rules/ai-eval";
import {
  type AiFunctionDefinition,
  ag01TurnDefinition,
  cap01ClarityDefinition,
} from "@/server/rules/ai-functions";
import { cap02Definition } from "@/server/rules/budget-realism";
import { cap07ScreeningDefinition } from "@/server/rules/screening";

/**
 * AI evaluation suite service (Module 10 / Ticket #21 / NFR-REL-09).
 * Runs one frozen fixture set against one AiConfigVersion (by default the newest version, i.e. the
 * candidate awaiting promotion), scores it with the pure rules, and stores an `AiEvalRun`.
 *
 * Evaluation calls go through the same `AiProvider` boundary, function definitions (strict Zod
 * input/output, prompt builders) and config (model, instructions, threshold) as production jobs.
 * They bypass the per-account rate limit and job queue on purpose: an offline batch of ~60 calls is
 * not a user request. Token totals are stored on the run.
 */

export const AI_EVAL_AUDIT_ACTIONS = {
  AI_EVAL_RUN_RECORDED: "AI_EVAL_RUN_RECORDED",
} as const;

export type AiEvalServiceErrorCode =
  | "EVAL_SET_UNKNOWN"
  | "EVAL_SET_PENDING"
  | "AI_UNAVAILABLE"
  | "CONFIG_NOT_FOUND"
  | "CONFIG_FUNCTION_MISMATCH";

export class AiEvalServiceError extends Error {
  readonly code: AiEvalServiceErrorCode;
  readonly status: number;

  constructor(code: AiEvalServiceErrorCode, status: number, message: string) {
    super(message);
    this.name = "AiEvalServiceError";
    this.code = code;
    this.status = status;
  }
}

export interface AiEvalRunView {
  id: string;
  functionId: string;
  evalSet: string;
  configVersionId: string;
  configVersion: number;
  model: string;
  provider: string;
  verdict: AiEvalVerdict;
  metric: string;
  metricLabel: string;
  metricValue: number | null;
  target: number;
  caseCount: number;
  passedCount: number;
  failedCount: number;
  erroredCount: number;
  decisionCount: number;
  agreedCount: number;
  unreviewedCount: number;
  totalTokens: number;
  fixtureSetHash: string;
  triggeredBy: string;
  startedAt: string;
  finishedAt: string;
}

export function toAiEvalRunView(row: AiEvalRun): AiEvalRunView {
  return {
    id: row.id,
    functionId: row.functionId,
    evalSet: row.evalSet,
    configVersionId: row.configVersionId,
    configVersion: row.configVersion,
    model: row.model,
    provider: row.provider,
    verdict: row.verdict,
    metric: row.metric,
    metricLabel: getAiEvalSet(row.evalSet)?.metricLabel ?? row.metric,
    metricValue: row.metricValue,
    target: row.target,
    caseCount: row.caseCount,
    passedCount: row.passedCount,
    failedCount: row.failedCount,
    erroredCount: row.erroredCount,
    decisionCount: row.decisionCount,
    agreedCount: row.agreedCount,
    unreviewedCount: row.unreviewedCount,
    totalTokens: row.totalTokens,
    fixtureSetHash: row.fixtureSetHash,
    triggeredBy: row.triggeredBy,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt.toISOString(),
  };
}

// ── Provider calls ──────────────────────────────────────────────────────────

class EvalCallError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly tokens: number,
  ) {
    super(message);
  }
}

const EXHAUSTED_LABEL: Record<AiFailureKind, string> = {
  rate_limited: "RATE_LIMITED",
  server_error: "PROVIDER_UNAVAILABLE",
  timeout: "TIMEOUT",
  schema_invalid: "SCHEMA_INVALID",
  safety_blocked: "SAFETY_BLOCKED",
  fatal: "PROVIDER_ERROR",
};

interface EvalCallContext {
  provider: AiProvider;
  config: AiConfigVersion;
  attemptTimeoutMs: number;
  sleep: (ms: number) => Promise<void>;
}

/** One structured call with the production retry policy (3 attempts, 2 s / 4 s backoff, one schema retry). */
async function callModel<I, O>(
  ctx: EvalCallContext,
  definition: AiFunctionDefinition<I, O>,
  rawInput: unknown,
): Promise<{ output: O; tokens: number }> {
  const input = definition.inputSchema.parse(rawInput);
  let tokens = 0;
  let schemaFailures = 0;
  for (let attempt = 1; ; attempt += 1) {
    try {
      const result = await ctx.provider.generate({
        model: ctx.config.model,
        instructions: ctx.config.instructions,
        prompt: definition.buildPrompt(input),
        schema: definition.outputSchema,
        abortSignal: AbortSignal.timeout(ctx.attemptTimeoutMs),
      });
      tokens += result.usage.totalTokens;
      return { output: result.output, tokens };
    } catch (error) {
      const failure =
        error instanceof AiProviderError
          ? error
          : new AiProviderError("fatal", error instanceof Error ? error.message : "Unknown AI error");
      tokens += failure.usage?.totalTokens ?? 0;
      if (failure.kind === "schema_invalid") schemaFailures += 1;
      const decision = decideAfterAiFailure({
        kind: failure.kind,
        attemptsMade: attempt,
        schemaFailures,
        maxAttempts: AI_RUNTIME.attempts,
        nowMs: 0,
        deadlineAtMs: Number.MAX_SAFE_INTEGER,
      });
      if (decision.action === "fail") throw new EvalCallError(EXHAUSTED_LABEL[failure.kind], failure.message, tokens);
      await ctx.sleep(decision.delayMs);
    }
  }
}

async function evaluateCase(
  setId: RunnableAiEvalSetId,
  fixture: AnyAiEvalFixture,
  ctx: EvalCallContext,
): Promise<AiEvalCaseResult> {
  let tokens = 0;
  try {
    switch (setId) {
      case "prd-completeness": {
        const brief = fixture as PrdCompletenessFixture;
        let sections: DraftSections = {};
        const history: CompletenessTurn[] = [];
        while (completenessNeedsAnotherTurn(brief, sections, history.length)) {
          const turnInput = buildCompletenessTurnInput(brief, sections, history);
          const { output, tokens: used } = await callModel(ctx, ag01TurnDefinition, turnInput);
          tokens += used;
          sections = adoptAllAg01Suggestions(sections, output);
          history.push({ client: turnInput.message, scopescribe: output.reply });
        }
        return scoreCompletenessCase(brief, sections, tokens);
      }
      case "cap01-agreement": {
        const item = fixture as Cap01AgreementFixture;
        const { output, tokens: used } = await callModel(ctx, cap01ClarityDefinition, buildCap01EvalInput(item));
        return scoreCap01Case(item, output, used);
      }
      case "cap02-agreement": {
        const item = fixture as Cap02AgreementFixture;
        const { output, tokens: used } = await callModel(ctx, cap02Definition, buildCap02EvalInput(item));
        return scoreCap02Case(item, output, used);
      }
      case "cap07-agreement": {
        const item = fixture as Cap07AgreementFixture;
        const { output, tokens: used } = await callModel(ctx, cap07ScreeningDefinition, buildCap07EvalInput(item));
        return scoreCap07Case(item, output, ctx.config.threshold, used);
      }
    }
  } catch (error) {
    if (error instanceof EvalCallError) {
      return erroredAiEvalCase(setId, fixture, error.code, error.message, tokens + error.tokens);
    }
    return erroredAiEvalCase(setId, fixture, "EVAL_ERROR", error instanceof Error ? error.message : "Unknown error", tokens);
  }
}

// ── Runs ────────────────────────────────────────────────────────────────────

export interface RunAiEvalSetInput {
  setId: string;
  /** Defaults to the newest version of the set's function (the candidate awaiting promotion, if any). */
  configVersionId?: string;
  triggeredBy: string;
  actorId?: string | null;
}

export interface RunAiEvalSetDeps {
  /** Defaults to `resolveAiProvider()` (Gemini). Tests inject the mock provider. */
  provider?: AiProvider | null;
  fixtures?: LoadedAiEvalFixtureSet;
  fixtureDir?: string;
  attemptTimeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
  onCase?: (result: AiEvalCaseResult, index: number, total: number) => void;
}

export interface AiEvalRunOutcome {
  run: AiEvalRunView;
  summary: AiEvalRunSummary;
  cases: AiEvalCaseResult[];
  set: AiEvalSetDefinition;
}

async function resolveConfig(set: AiEvalSetDefinition, configVersionId?: string): Promise<AiConfigVersion> {
  await ensureAiConfigSeeded();
  const config = configVersionId
    ? await db.aiConfigVersion.findUnique({ where: { id: configVersionId } })
    : await findLatestAiConfig(set.functionId);
  if (!config) throw new AiEvalServiceError("CONFIG_NOT_FOUND", 404, "AI configuration version not found.");
  if (config.functionId !== set.functionId) {
    throw new AiEvalServiceError(
      "CONFIG_FUNCTION_MISMATCH",
      400,
      `The ${set.label} set evaluates ${set.functionId}, not ${config.functionId}.`,
    );
  }
  return config;
}

export async function runAiEvalSet(input: RunAiEvalSetInput, deps: RunAiEvalSetDeps = {}): Promise<AiEvalRunOutcome> {
  const set = getAiEvalSet(input.setId);
  if (!set) throw new AiEvalServiceError("EVAL_SET_UNKNOWN", 404, `Unknown evaluation set "${input.setId}".`);
  if (set.status !== "ready" || !isRunnableAiEvalSetId(set.id)) {
    throw new AiEvalServiceError("EVAL_SET_PENDING", 409, `${set.label} cannot run yet: ${set.pendingReason ?? "pending"}`);
  }
  const setId: RunnableAiEvalSetId = set.id;
  const provider = deps.provider === undefined ? resolveAiProvider() : deps.provider;
  if (!provider) {
    throw new AiEvalServiceError("AI_UNAVAILABLE", 503, "No AI provider is configured (GEMINI_API_KEY is empty).");
  }
  const now = deps.now ?? (() => new Date());
  const config = await resolveConfig(set, input.configVersionId);
  const fixtures = deps.fixtures ?? (await loadAiEvalFixtureSet(setId, deps.fixtureDir));
  if (fixtures.setId !== setId) throw new Error(`Fixture set ${fixtures.setId} does not match ${setId}.`);

  const ctx: EvalCallContext = {
    provider,
    config,
    attemptTimeoutMs: deps.attemptTimeoutMs ?? AI_RUNTIME.attemptTimeoutMs,
    sleep: deps.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms))),
  };

  const startedAt = now();
  const cases: AiEvalCaseResult[] = [];
  const list = fixtures.file.fixtures as AnyAiEvalFixture[];
  for (const [index, fixture] of list.entries()) {
    const result = await evaluateCase(setId, fixture, ctx);
    cases.push(result);
    deps.onCase?.(result, index, list.length);
  }
  const summary = summarizeAiEvalRun(set, cases);
  const finishedAt = now();

  const row = await db.$transaction(async (tx) => {
    const created = await tx.aiEvalRun.create({
      data: {
        functionId: set.functionId,
        evalSet: set.id,
        configVersionId: config.id,
        configVersion: config.version,
        model: config.model,
        provider: provider.name,
        verdict: summary.verdict,
        metric: summary.metric,
        metricValue: summary.metricValue,
        target: summary.target,
        caseCount: summary.caseCount,
        passedCount: summary.passedCount,
        failedCount: summary.failedCount,
        erroredCount: summary.erroredCount,
        decisionCount: summary.decisionCount,
        agreedCount: summary.agreedCount,
        unreviewedCount: summary.unreviewedCount,
        totalTokens: summary.totalTokens,
        fixtureSetHash: fixtures.sha256,
        cases: cases as unknown as Prisma.InputJsonValue,
        triggeredBy: input.triggeredBy.slice(0, 100),
        actorId: input.actorId ?? null,
        startedAt,
        finishedAt,
      },
    });
    await recordAuditEvent(
      {
        actorId: input.actorId ?? null,
        action: AI_EVAL_AUDIT_ACTIONS.AI_EVAL_RUN_RECORDED,
        targetType: "AiEvalRun",
        targetId: created.id,
        reason: summary.verdictReason,
        detail: {
          evalSet: set.id,
          functionId: set.functionId,
          configVersion: config.version,
          verdict: summary.verdict,
          metricValue: summary.metricValue,
          unreviewedCount: summary.unreviewedCount,
          fixtureSetHash: fixtures.sha256,
        },
      },
      tx,
    );
    return created;
  });

  return { run: toAiEvalRunView(row), summary, cases, set };
}

export async function getAiEvalRunRow(id: string): Promise<AiEvalRun | null> {
  return typeof id === "string" && id.trim() ? db.aiEvalRun.findUnique({ where: { id } }) : null;
}

/** Latest run per config version (newest first within each), for the Admin registry. */
export async function getLatestAiEvalRunsByConfig(configVersionIds: readonly string[]): Promise<Map<string, AiEvalRunView>> {
  const ids = [...new Set(configVersionIds)];
  if (ids.length === 0) return new Map();
  const rows = await db.aiEvalRun.findMany({
    where: { configVersionId: { in: ids } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const latest = new Map<string, AiEvalRunView>();
  for (const row of rows) if (!latest.has(row.configVersionId)) latest.set(row.configVersionId, toAiEvalRunView(row));
  return latest;
}
