import { createHash } from "node:crypto";

/**
 * Pure AI runtime rules (Module 10 / Ticket #10): the fixed 12-function registry, retry policy,
 * deadline math, token budget evaluation, `.env` seed derivation and idempotency keys.
 */

export const AI_FUNCTION_IDS = [
  "AG-01",
  "AG-02",
  "AG-03",
  "CAP-01",
  "CAP-02",
  "CAP-03",
  "CAP-04",
  "CAP-05",
  "CAP-06",
  "CAP-07",
  "CAP-08",
  "CAP-09",
] as const;

export type AiFunctionId = (typeof AI_FUNCTION_IDS)[number];
export type AiModelTier = "primary" | "fast" | "embedding";

export interface AiFunctionMeta {
  id: AiFunctionId;
  name: string;
  tier: AiModelTier;
  defaultThreshold: number;
  increment: 1 | 2;
  defaultInstructions: string;
}

function meta(
  id: AiFunctionId,
  name: string,
  tier: AiModelTier,
  defaultThreshold: number,
  increment: 1 | 2,
  defaultInstructions: string,
): AiFunctionMeta {
  return { id, name, tier, defaultThreshold, increment, defaultInstructions };
}

export const AI_FUNCTION_REGISTRY: Record<AiFunctionId, AiFunctionMeta> = {
  "AG-01": meta("AG-01", "PRD Generation", "primary", 0.8, 1,
    "You are ScopeScribe, helping a Client turn a rough brief into a structured PRD. Ask focused clarifying questions and never invent facts the Client did not state."),
  "AG-02": meta("AG-02", "Semantic Match", "embedding", 0.8, 1,
    "Embed skills, profiles and PRDs for semantic matching."),
  "AG-03": meta("AG-03", "QA Evaluation", "primary", 0.85, 2,
    "Evaluate a milestone submission against its acceptance criteria."),
  "CAP-01": meta("CAP-01", "Scope Clarity", "fast", 0.75, 1,
    "Judge each of the 20 PRD checklist items as clear, ambiguous or missing, quoting the PRD exactly."),
  "CAP-02": meta("CAP-02", "Budget Realism", "fast", 0.75, 1,
    "Select comparable market-rate records by ID with reasons and write budget advice."),
  "CAP-03": meta("CAP-03", "Match Explanation", "fast", 0.75, 1,
    "Explain a candidate's computed match factors in plain language without changing any score."),
  "CAP-04": meta("CAP-04", "Proposal Scorer", "fast", 0.8, 2,
    "Score a proposal against the published PRD."),
  "CAP-05": meta("CAP-05", "Contract Draft", "primary", 0.85, 2,
    "Draft a contract from an accepted proposal and PRD."),
  "CAP-06": meta("CAP-06", "QA Gap Writer", "fast", 0.8, 2,
    "Describe gaps between a submission and its acceptance criteria."),
  "CAP-07": meta("CAP-07", "Fraud Risk", "fast", 0.85, 1,
    "Score the fraud and policy risk of a PRD version with a confidence value."),
  "CAP-08": meta("CAP-08", "Ticket Triage", "fast", 0.75, 2,
    "Classify a support ticket by category and urgency."),
  "CAP-09": meta("CAP-09", "Conversation Summarizer", "fast", 0.75, 2,
    "Summarise a project conversation."),
};

export function isAiFunctionId(value: unknown): value is AiFunctionId {
  return typeof value === "string" && (AI_FUNCTION_IDS as readonly string[]).includes(value);
}

export function isLiveAiFunction(id: AiFunctionId): boolean {
  return AI_FUNCTION_REGISTRY[id].increment === 1;
}

export const AI_RUNTIME = {
  concurrency: 2,
  attempts: 3,
  backoffBaseMs: 2000,
  attemptTimeoutMs: 30_000,
  deadlineMs: 120_000,
  schemaRetryLimit: 1,
  rateLimit: { max: 10, windowMs: 15 * 60 * 1000 },
  budgetAlertRatio: 0.8,
} as const;

/** BullMQ exponential backoff: 2^(attemptsMade-1) × 2000 ms → 2 s, then 4 s. */
export function computeAiBackoffMs(
  attemptsMade: number,
  baseMs: number = AI_RUNTIME.backoffBaseMs,
): number {
  return baseMs * 2 ** Math.max(0, attemptsMade - 1);
}

export function computeAttemptTimeoutMs(
  nowMs: number,
  deadlineAtMs: number,
  attemptTimeoutMs: number = AI_RUNTIME.attemptTimeoutMs,
): number {
  return Math.max(0, Math.min(attemptTimeoutMs, deadlineAtMs - nowMs));
}

export type AiFailureKind =
  | "rate_limited"
  | "server_error"
  | "timeout"
  | "schema_invalid"
  | "safety_blocked"
  | "fatal";

export interface ProviderFailureShape {
  statusCode?: number;
  isRetryable?: boolean;
  aborted?: boolean;
  noObject?: boolean;
  finishReason?: string;
}

export function classifyProviderFailure(shape: ProviderFailureShape): AiFailureKind {
  if (shape.finishReason === "content-filter") return "safety_blocked";
  if (shape.aborted) return "timeout";
  if (shape.noObject) return "schema_invalid";
  if (shape.statusCode === 429) return "rate_limited";
  if (shape.statusCode !== undefined && shape.statusCode >= 500) return "server_error";
  if (shape.statusCode !== undefined) return "fatal";
  if (shape.isRetryable) return "server_error";
  return "fatal";
}

export type AiJobErrorCode =
  | "RATE_LIMITED"
  | "PROVIDER_UNAVAILABLE"
  | "TIMEOUT"
  | "SCHEMA_INVALID"
  | "SAFETY_BLOCKED"
  | "PROVIDER_ERROR"
  | "DEADLINE_EXCEEDED"
  | "AI_UNAVAILABLE";

const EXHAUSTED_CODE: Record<AiFailureKind, AiJobErrorCode> = {
  rate_limited: "RATE_LIMITED",
  server_error: "PROVIDER_UNAVAILABLE",
  timeout: "TIMEOUT",
  schema_invalid: "SCHEMA_INVALID",
  safety_blocked: "SAFETY_BLOCKED",
  fatal: "PROVIDER_ERROR",
};

export interface AiFailureDecisionInput {
  kind: AiFailureKind;
  /** Attempts made including the one that just failed. */
  attemptsMade: number;
  /** Schema-invalid failures so far including this one. */
  schemaFailures: number;
  maxAttempts: number;
  nowMs: number;
  deadlineAtMs: number;
}

export type AiFailureDecision =
  | { action: "retry"; delayMs: number }
  | { action: "fail"; code: AiJobErrorCode };

export function decideAfterAiFailure(input: AiFailureDecisionInput): AiFailureDecision {
  if (input.kind === "safety_blocked" || input.kind === "fatal") {
    return { action: "fail", code: EXHAUSTED_CODE[input.kind] };
  }
  if (
    input.kind === "schema_invalid" &&
    input.schemaFailures > AI_RUNTIME.schemaRetryLimit
  ) {
    return { action: "fail", code: "SCHEMA_INVALID" };
  }
  if (input.attemptsMade >= input.maxAttempts) {
    return { action: "fail", code: EXHAUSTED_CODE[input.kind] };
  }
  const delayMs = computeAiBackoffMs(input.attemptsMade);
  if (input.nowMs + delayMs >= input.deadlineAtMs) {
    return { action: "fail", code: "DEADLINE_EXCEEDED" };
  }
  return { action: "retry", delayMs };
}

export interface UsageFigures {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export function totalTokensFromUsage(usage: UsageFigures): number {
  if (typeof usage.totalTokens === "number") return usage.totalTokens;
  return (usage.inputTokens ?? 0) + (usage.outputTokens ?? 0);
}

export function utcMonthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export type TokenBudgetState = "ok" | "alert" | "exhausted";

export interface TokenBudgetStatus {
  used: number;
  budget: number;
  remaining: number;
  ratio: number;
  state: TokenBudgetState;
}

export function evaluateTokenBudget(used: number, budget: number): TokenBudgetStatus {
  const ratio = budget > 0 ? used / budget : 1;
  const state: TokenBudgetState =
    ratio >= 1 ? "exhausted" : ratio >= AI_RUNTIME.budgetAlertRatio ? "alert" : "ok";
  return { used, budget, remaining: Math.max(0, budget - used), ratio, state };
}

export function needsHumanReview(confidence: number | null, threshold: number): boolean {
  return confidence !== null && confidence < threshold;
}

export interface AiModelEnv {
  AI_MODEL_PRIMARY: string;
  AI_MODEL_FAST: string;
  AI_EMBEDDING_MODEL: string;
}

export interface AiConfigSeed {
  functionId: AiFunctionId;
  model: string;
  instructions: string;
  threshold: number;
}

export function modelForTier(env: AiModelEnv, tier: AiModelTier): string {
  if (tier === "primary") return env.AI_MODEL_PRIMARY;
  if (tier === "embedding") return env.AI_EMBEDDING_MODEL;
  return env.AI_MODEL_FAST;
}

export function buildEnvSeedConfigs(env: AiModelEnv): AiConfigSeed[] {
  return AI_FUNCTION_IDS.map((functionId) => {
    const m = AI_FUNCTION_REGISTRY[functionId];
    return {
      functionId,
      model: modelForTier(env, m.tier),
      instructions: m.defaultInstructions,
      threshold: m.defaultThreshold,
    };
  });
}

export interface AiConfigDrift {
  functionId: string;
  envModel: string;
  activeModel: string;
}

export function diffEnvAgainstActiveConfigs(
  env: AiModelEnv,
  active: ReadonlyArray<{ functionId: string; model: string }>,
): AiConfigDrift[] {
  const drift: AiConfigDrift[] = [];
  for (const config of active) {
    if (!isAiFunctionId(config.functionId)) continue;
    const envModel = modelForTier(env, AI_FUNCTION_REGISTRY[config.functionId].tier);
    if (envModel !== config.model) {
      drift.push({ functionId: config.functionId, envModel, activeModel: config.model });
    }
  }
  return drift;
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** Idempotency key scoped to account + function (+ canonical input so distinct requests stay distinct). */
export function buildAiIdempotencyKey(
  accountId: string,
  functionId: AiFunctionId,
  input: unknown,
): string {
  return createHash("sha256")
    .update(`${accountId}|${functionId}|${canonicalJson(input)}`)
    .digest("hex");
}

export function computeRateLimitRetryAfterMs(
  oldestMs: number,
  nowMs: number,
  windowMs: number = AI_RUNTIME.rateLimit.windowMs,
): number {
  return Math.max(1, oldestMs + windowMs - nowMs);
}
