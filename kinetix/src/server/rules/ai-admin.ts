import {
  AI_FUNCTION_IDS,
  AI_FUNCTION_REGISTRY,
  AI_RUNTIME,
  type AiFunctionId,
  type AiModelTier,
  type TokenBudgetStatus,
  isLiveAiFunction,
} from "./ai";

/**
 * Pure Admin AI registry rules (Module 10 / Ticket #11): registry listing, versioned config edit
 * validation, the once-per-month 80% budget alert key, and per-function metric derivation.
 */

export const AI_CONFIG_REASON_MIN_LENGTH = 10;
export const AI_CONFIG_REASON_MAX_LENGTH = 500;
export const AI_CONFIG_INSTRUCTIONS_MAX_LENGTH = 8000;
export const AI_CONFIG_MODEL_MAX_LENGTH = 100;
export const AI_BUDGET_ALERT_PERCENT = Math.round(AI_RUNTIME.budgetAlertRatio * 100);

export const AI_MONITOR_STATUSES = [
  "Queued",
  "Running",
  "Retrying",
  "Failed",
  "Completed",
  "BudgetExhausted",
] as const;
export type AiMonitorStatus = (typeof AI_MONITOR_STATUSES)[number];

export type AiAdminRuleErrorCode =
  | "INVALID_CONFIG_REASON"
  | "INVALID_CONFIG_MODEL"
  | "INVALID_CONFIG_INSTRUCTIONS"
  | "INVALID_CONFIG_THRESHOLD"
  | "NO_CONFIG_CHANGE";

export class AiAdminRuleError extends Error {
  readonly code: AiAdminRuleErrorCode;

  constructor(code: AiAdminRuleErrorCode, message: string) {
    super(message);
    this.name = "AiAdminRuleError";
    this.code = code;
  }
}

// ── Registry ────────────────────────────────────────────────────────────────

export interface AiRegistryEntry {
  id: AiFunctionId;
  name: string;
  tier: AiModelTier;
  live: boolean;
  availability: "Live" | "Increment 2";
}

export function buildAiRegistryEntries(): AiRegistryEntry[] {
  const entries = AI_FUNCTION_IDS.map((id) => {
    const meta = AI_FUNCTION_REGISTRY[id];
    const live = isLiveAiFunction(id);
    return {
      id,
      name: meta.name,
      tier: meta.tier,
      live,
      availability: live ? ("Live" as const) : ("Increment 2" as const),
    };
  });
  // Live functions first, each group in registry order.
  return [...entries.filter((e) => e.live), ...entries.filter((e) => !e.live)];
}

// ── Config edits ────────────────────────────────────────────────────────────

export interface AiConfigValues {
  model: string;
  instructions: string;
  threshold: number;
}

export interface AiConfigEditInput {
  model?: string;
  instructions?: string;
  threshold?: number;
  reason: string;
}

export function normalizeAiConfigReason(reason: unknown): string {
  const normalized = typeof reason === "string" ? reason.trim().replace(/\s+/g, " ") : "";
  if (normalized.length < AI_CONFIG_REASON_MIN_LENGTH) {
    throw new AiAdminRuleError(
      "INVALID_CONFIG_REASON",
      `A reason of at least ${AI_CONFIG_REASON_MIN_LENGTH} characters is required.`,
    );
  }
  if (normalized.length > AI_CONFIG_REASON_MAX_LENGTH) {
    throw new AiAdminRuleError(
      "INVALID_CONFIG_REASON",
      `The reason must be at most ${AI_CONFIG_REASON_MAX_LENGTH} characters.`,
    );
  }
  return normalized;
}

const MODEL_PATTERN = /^[a-z0-9][a-z0-9._-]*$/i;

function normalizeModel(model: unknown): string {
  const value = typeof model === "string" ? model.trim() : "";
  if (!value || value.length > AI_CONFIG_MODEL_MAX_LENGTH || !MODEL_PATTERN.test(value)) {
    throw new AiAdminRuleError(
      "INVALID_CONFIG_MODEL",
      "The model must be a provider model ID such as gemini-3.5-flash-lite.",
    );
  }
  return value;
}

function normalizeInstructions(instructions: unknown): string {
  const value = typeof instructions === "string" ? instructions.trim() : "";
  if (!value || value.length > AI_CONFIG_INSTRUCTIONS_MAX_LENGTH) {
    throw new AiAdminRuleError(
      "INVALID_CONFIG_INSTRUCTIONS",
      `The instructions must be 1 to ${AI_CONFIG_INSTRUCTIONS_MAX_LENGTH} characters.`,
    );
  }
  return value;
}

function normalizeThreshold(threshold: unknown): number {
  if (typeof threshold !== "number" || !Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new AiAdminRuleError("INVALID_CONFIG_THRESHOLD", "The threshold must be between 0 and 1.");
  }
  return Math.round(threshold * 1000) / 1000;
}

/** Validates a (partial) edit, merges it over the active config, and refuses no-op edits. */
export function validateAiConfigEdit(
  active: AiConfigValues,
  edit: AiConfigEditInput,
): AiConfigValues & { reason: string } {
  const reason = normalizeAiConfigReason(edit.reason);
  const next: AiConfigValues = {
    model: edit.model === undefined ? active.model : normalizeModel(edit.model),
    instructions:
      edit.instructions === undefined ? active.instructions : normalizeInstructions(edit.instructions),
    threshold: edit.threshold === undefined ? active.threshold : normalizeThreshold(edit.threshold),
  };
  if (Object.keys(diffAiConfig(active, next)).length === 0) {
    throw new AiAdminRuleError(
      "NO_CONFIG_CHANGE",
      "Change the model, instructions or threshold before saving a new version.",
    );
  }
  return { ...next, reason };
}

export interface AiConfigDiff {
  model?: { from: string; to: string };
  instructions?: { fromLength: number; toLength: number };
  threshold?: { from: number; to: number };
}

/** Field-level diff for the audit trail (instructions recorded by length, never verbatim). */
export function diffAiConfig(before: AiConfigValues, after: AiConfigValues): AiConfigDiff {
  const diff: AiConfigDiff = {};
  if (before.model !== after.model) diff.model = { from: before.model, to: after.model };
  if (before.instructions !== after.instructions) {
    diff.instructions = { fromLength: before.instructions.length, toLength: after.instructions.length };
  }
  if (before.threshold !== after.threshold) diff.threshold = { from: before.threshold, to: after.threshold };
  return diff;
}

// ── Budget alert ────────────────────────────────────────────────────────────

export function isAiBudgetAlertDue(status: TokenBudgetStatus): boolean {
  return status.state !== "ok";
}

/** One alert per UTC month per threshold. */
export function buildAiBudgetAlertKey(periodMonth: string): string {
  return `${periodMonth}:${AI_BUDGET_ALERT_PERCENT}`;
}

// ── Metrics ─────────────────────────────────────────────────────────────────

export interface AiFunctionMetricCounts {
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
  tokens: number;
}

export interface AiFunctionMetrics {
  total: number;
  active: number;
  completed: number;
  failed: number;
  budgetExhausted: number;
  needsReview: number;
  /** completed / finished, or null when nothing finished. */
  successRate: number | null;
  /** (failed + budget-exhausted) / finished. */
  failureRate: number | null;
  /** Share of completed results flagged NeedsHumanReview (confidence below threshold). */
  interventionRate: number | null;
  avgConfidence: number | null;
  avgLatencyMs: number | null;
  tokens: number;
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator > 0 ? numerator / denominator : null;
}

export function summarizeAiFunctionMetrics(counts: AiFunctionMetricCounts): AiFunctionMetrics {
  const unsuccessful = counts.failed + counts.budgetExhausted;
  const finished = counts.completed + unsuccessful;
  return {
    total: counts.total,
    active: counts.queued + counts.running + counts.retrying,
    completed: counts.completed,
    failed: counts.failed,
    budgetExhausted: counts.budgetExhausted,
    needsReview: counts.needsReview,
    successRate: ratio(counts.completed, finished),
    failureRate: ratio(unsuccessful, finished),
    interventionRate: ratio(counts.needsReview, counts.completed),
    avgConfidence: counts.avgConfidence,
    avgLatencyMs: counts.avgLatencyMs === null ? null : Math.round(counts.avgLatencyMs),
    tokens: counts.tokens,
  };
}
