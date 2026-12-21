import { describe, expect, it } from "vitest";
import {
  AI_BUDGET_ALERT_PERCENT,
  AI_CONFIG_REASON_MAX_LENGTH,
  AI_CONFIG_REASON_MIN_LENGTH,
  AI_MONITOR_STATUSES,
  AiAdminRuleError,
  buildAiBudgetAlertKey,
  buildAiRegistryEntries,
  diffAiConfig,
  isAiBudgetAlertDue,
  normalizeAiConfigReason,
  summarizeAiFunctionMetrics,
  validateAiConfigEdit,
} from "@/server/rules/ai-admin";
import { evaluateTokenBudget } from "@/server/rules/ai";

const ACTIVE = { model: "gemini-3.5-flash-lite", instructions: "Judge each item.", threshold: 0.75 };

const ZERO = {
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

describe("AI registry rules (Ticket #11 / FR-052, FR-053)", () => {
  it("lists all 12 functions with exactly AG-01, AG-02, CAP-01, CAP-02, CAP-03 and CAP-07 live", () => {
    const entries = buildAiRegistryEntries();
    expect(entries).toHaveLength(12);
    expect(entries.filter((e) => e.live).map((e) => e.id)).toEqual([
      "AG-01",
      "AG-02",
      "CAP-01",
      "CAP-02",
      "CAP-03",
      "CAP-07",
    ]);
    const later = entries.filter((e) => !e.live);
    expect(later.map((e) => e.id)).toEqual(["AG-03", "CAP-04", "CAP-05", "CAP-06", "CAP-08", "CAP-09"]);
    expect(later.every((e) => e.availability === "Increment 2")).toBe(true);
    expect(entries.filter((e) => e.live).every((e) => e.availability === "Live")).toBe(true);
  });

  it("fixes the live monitor statuses to queued, running, retrying, failed and completed (plus budget-exhausted)", () => {
    expect(AI_MONITOR_STATUSES).toEqual(["Queued", "Running", "Retrying", "Failed", "Completed", "BudgetExhausted"]);
  });
});

describe("AI config edit rules (Ticket #11 / ATC-54)", () => {
  it("ATC-54 requires a reason between the minimum and maximum length, collapsing whitespace", () => {
    expect(() => normalizeAiConfigReason("")).toThrow(AiAdminRuleError);
    expect(() => normalizeAiConfigReason("x".repeat(AI_CONFIG_REASON_MIN_LENGTH - 1))).toThrow(/reason/i);
    expect(normalizeAiConfigReason("  Raise   the bar  for fraud ")).toBe("Raise the bar for fraud");
    expect(normalizeAiConfigReason("x".repeat(AI_CONFIG_REASON_MIN_LENGTH))).toHaveLength(AI_CONFIG_REASON_MIN_LENGTH);
    expect(() => normalizeAiConfigReason("x".repeat(AI_CONFIG_REASON_MAX_LENGTH + 1))).toThrow(AiAdminRuleError);
  });

  it("ATC-54 refuses thresholds outside 0..1, invalid model names and empty instructions", () => {
    expect(() => validateAiConfigEdit(ACTIVE, { threshold: 1.1, reason: "Raising the threshold" })).toThrow(
      /threshold/i,
    );
    expect(() => validateAiConfigEdit(ACTIVE, { threshold: -0.01, reason: "Lowering the threshold" })).toThrow(
      /threshold/i,
    );
    expect(() => validateAiConfigEdit(ACTIVE, { threshold: Number.NaN, reason: "Broken threshold" })).toThrow(
      /threshold/i,
    );
    expect(() => validateAiConfigEdit(ACTIVE, { model: "bad model!", reason: "Switching models" })).toThrow(/model/i);
    expect(() => validateAiConfigEdit(ACTIVE, { instructions: "   ", reason: "Clearing prompt" })).toThrow(
      /instructions/i,
    );
  });

  it("ATC-54 merges a partial edit over the active config and refuses an edit that changes nothing", () => {
    const next = validateAiConfigEdit(ACTIVE, { threshold: 0.95, reason: "Hold more postings for review" });
    expect(next).toEqual({ ...ACTIVE, threshold: 0.95, reason: "Hold more postings for review" });
    expect(() =>
      validateAiConfigEdit(ACTIVE, { model: ACTIVE.model, threshold: 0.75, reason: "No real change here" }),
    ).toThrow(expect.objectContaining({ code: "NO_CONFIG_CHANGE" }));
  });

  it("diffs model, prompt and threshold changes without leaking full prompts", () => {
    const diff = diffAiConfig(ACTIVE, { model: "gemini-3.6-flash", instructions: "New prompt text", threshold: 0.75 });
    expect(diff).toEqual({
      model: { from: "gemini-3.5-flash-lite", to: "gemini-3.6-flash" },
      instructions: { fromLength: 16, toLength: 15 },
    });
    expect(diffAiConfig(ACTIVE, { ...ACTIVE, threshold: 0.9 })).toEqual({ threshold: { from: 0.75, to: 0.9 } });
    expect(diffAiConfig(ACTIVE, ACTIVE)).toEqual({});
  });
});

describe("AI budget alert rules (Ticket #11 / FR-109)", () => {
  it("is due at exactly 80% of the monthly budget and not one token before", () => {
    expect(AI_BUDGET_ALERT_PERCENT).toBe(80);
    expect(isAiBudgetAlertDue(evaluateTokenBudget(799, 1000))).toBe(false);
    expect(isAiBudgetAlertDue(evaluateTokenBudget(800, 1000))).toBe(true);
    expect(isAiBudgetAlertDue(evaluateTokenBudget(1200, 1000))).toBe(true);
  });

  it("keys the alert once per UTC month and threshold", () => {
    expect(buildAiBudgetAlertKey("2026-12")).toBe("2026-12:80");
    expect(buildAiBudgetAlertKey("2027-01")).not.toBe(buildAiBudgetAlertKey("2026-12"));
  });
});

describe("AI per-function metrics (Ticket #11 / FR-053)", () => {
  it("derives success, failure and intervention rates", () => {
    expect(
      summarizeAiFunctionMetrics({
        ...ZERO,
        total: 10,
        queued: 1,
        running: 1,
        completed: 6,
        failed: 2,
        needsReview: 3,
        avgConfidence: 0.8123,
        avgLatencyMs: 1234.6,
        tokens: 900,
      }),
    ).toEqual({
      total: 10,
      active: 2,
      completed: 6,
      failed: 2,
      budgetExhausted: 0,
      needsReview: 3,
      successRate: 0.75,
      failureRate: 0.25,
      interventionRate: 0.5,
      avgConfidence: 0.8123,
      avgLatencyMs: 1235,
      tokens: 900,
    });
  });

  it("reports null rates when nothing has finished", () => {
    expect(summarizeAiFunctionMetrics(ZERO)).toMatchObject({
      successRate: null,
      failureRate: null,
      interventionRate: null,
      avgLatencyMs: null,
    });
  });

  it("counts budget-exhausted refusals as failures for the failure rate", () => {
    const m = summarizeAiFunctionMetrics({ ...ZERO, total: 4, completed: 2, failed: 1, budgetExhausted: 1 });
    expect(m.successRate).toBe(0.5);
    expect(m.failureRate).toBe(0.5);
  });
});
