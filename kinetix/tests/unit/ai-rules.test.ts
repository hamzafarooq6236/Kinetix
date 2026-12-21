import { describe, expect, it } from "vitest";
import {
  AI_FUNCTION_IDS,
  AI_FUNCTION_REGISTRY,
  AI_RUNTIME,
  buildAiIdempotencyKey,
  buildEnvSeedConfigs,
  classifyProviderFailure,
  computeAiBackoffMs,
  computeAttemptTimeoutMs,
  decideAfterAiFailure,
  diffEnvAgainstActiveConfigs,
  evaluateTokenBudget,
  isLiveAiFunction,
  needsHumanReview,
  totalTokensFromUsage,
  utcMonthKey,
} from "@/server/rules/ai";
import { AI_FUNCTION_DEFINITIONS } from "@/server/rules/ai-functions";

const ENV = {
  AI_MODEL_PRIMARY: "gemini-3.8-flash",
  AI_MODEL_FAST: "gemini-3.5-flash-lite",
  AI_EMBEDDING_MODEL: "gemini-embedding-001",
};

describe("AI registry & runtime constants (Module 10)", () => {
  it("registers exactly the 12 fixed functions with 6 live in Increment 1", () => {
    expect(AI_FUNCTION_IDS).toHaveLength(12);
    const live = AI_FUNCTION_IDS.filter(isLiveAiFunction);
    expect(live).toEqual(["AG-01", "AG-02", "CAP-01", "CAP-02", "CAP-03", "CAP-07"]);
    expect(AI_FUNCTION_REGISTRY["CAP-07"].defaultThreshold).toBe(0.85);
    expect(AI_FUNCTION_REGISTRY["AG-01"].defaultThreshold).toBe(0.8);
  });

  it("fixes the runtime policy: concurrency 2, 3 attempts, 2s/4s, 30s per attempt, 120s deadline, 10 per 15 minutes", () => {
    expect(AI_RUNTIME.concurrency).toBe(2);
    expect(AI_RUNTIME.attempts).toBe(3);
    expect(AI_RUNTIME.attemptTimeoutMs).toBe(30_000);
    expect(AI_RUNTIME.deadlineMs).toBe(120_000);
    expect(AI_RUNTIME.rateLimit).toEqual({ max: 10, windowMs: 15 * 60 * 1000 });
    expect(computeAiBackoffMs(1)).toBe(2000);
    expect(computeAiBackoffMs(2)).toBe(4000);
  });
});

describe("AI failure classification", () => {
  it("maps 429, 5xx and timeouts to retryable kinds", () => {
    expect(classifyProviderFailure({ statusCode: 429 })).toBe("rate_limited");
    expect(classifyProviderFailure({ statusCode: 500 })).toBe("server_error");
    expect(classifyProviderFailure({ statusCode: 503 })).toBe("server_error");
    expect(classifyProviderFailure({ aborted: true })).toBe("timeout");
  });

  it("maps content-filter finishes to safety and other parse failures to schema", () => {
    expect(
      classifyProviderFailure({ noObject: true, finishReason: "content-filter" }),
    ).toBe("safety_blocked");
    expect(classifyProviderFailure({ noObject: true, finishReason: "stop" })).toBe(
      "schema_invalid",
    );
  });

  it("treats 4xx other than 429 as fatal and retryable transport errors as server errors", () => {
    expect(classifyProviderFailure({ statusCode: 400 })).toBe("fatal");
    expect(classifyProviderFailure({ statusCode: 403 })).toBe("fatal");
    expect(classifyProviderFailure({ isRetryable: true })).toBe("server_error");
    expect(classifyProviderFailure({})).toBe("fatal");
  });
});

describe("AI retry decisions", () => {
  const base = { nowMs: 0, deadlineAtMs: 120_000, maxAttempts: 3 };

  it("retries rate limits, server errors and timeouts with 2s then 4s, failing after the 3rd attempt", () => {
    expect(
      decideAfterAiFailure({ ...base, kind: "rate_limited", attemptsMade: 1, schemaFailures: 0 }),
    ).toEqual({ action: "retry", delayMs: 2000 });
    expect(
      decideAfterAiFailure({ ...base, kind: "timeout", attemptsMade: 2, schemaFailures: 0 }),
    ).toEqual({ action: "retry", delayMs: 4000 });
    expect(
      decideAfterAiFailure({ ...base, kind: "server_error", attemptsMade: 3, schemaFailures: 0 }),
    ).toEqual({ action: "fail", code: "PROVIDER_UNAVAILABLE" });
  });

  it("retries schema-invalid output exactly once", () => {
    expect(
      decideAfterAiFailure({ ...base, kind: "schema_invalid", attemptsMade: 1, schemaFailures: 1 }),
    ).toEqual({ action: "retry", delayMs: 2000 });
    expect(
      decideAfterAiFailure({ ...base, kind: "schema_invalid", attemptsMade: 2, schemaFailures: 2 }),
    ).toEqual({ action: "fail", code: "SCHEMA_INVALID" });
  });

  it("never retries safety blocks or fatal errors", () => {
    expect(
      decideAfterAiFailure({ ...base, kind: "safety_blocked", attemptsMade: 1, schemaFailures: 0 }),
    ).toEqual({ action: "fail", code: "SAFETY_BLOCKED" });
    expect(
      decideAfterAiFailure({ ...base, kind: "fatal", attemptsMade: 1, schemaFailures: 0 }),
    ).toEqual({ action: "fail", code: "PROVIDER_ERROR" });
  });

  it("fails with DEADLINE_EXCEEDED when the next attempt could not start before the 120s deadline", () => {
    expect(
      decideAfterAiFailure({
        ...base,
        nowMs: 118_500,
        kind: "timeout",
        attemptsMade: 1,
        schemaFailures: 0,
      }),
    ).toEqual({ action: "fail", code: "DEADLINE_EXCEEDED" });
  });

  it("caps each attempt at 30s or the remaining deadline, whichever is smaller", () => {
    expect(computeAttemptTimeoutMs(0, 120_000, 30_000)).toBe(30_000);
    expect(computeAttemptTimeoutMs(110_000, 120_000, 30_000)).toBe(10_000);
    expect(computeAttemptTimeoutMs(121_000, 120_000, 30_000)).toBe(0);
  });
});

describe("AI token budget", () => {
  it("is ok below 80%, alerts from 80% and is exhausted at 100%", () => {
    expect(evaluateTokenBudget(799_999, 1_000_000).state).toBe("ok");
    expect(evaluateTokenBudget(800_000, 1_000_000).state).toBe("alert");
    expect(evaluateTokenBudget(999_999, 1_000_000).state).toBe("alert");
    expect(evaluateTokenBudget(1_000_000, 1_000_000)).toMatchObject({
      state: "exhausted",
      ratio: 1,
      remaining: 0,
    });
  });

  it("derives total tokens from usage figures and keys months in UTC", () => {
    expect(totalTokensFromUsage({ inputTokens: 10, outputTokens: 5, totalTokens: 18 })).toBe(18);
    expect(totalTokensFromUsage({ inputTokens: 10, outputTokens: 5 })).toBe(15);
    expect(totalTokensFromUsage({})).toBe(0);
    expect(utcMonthKey(new Date("2026-12-31T23:59:59Z"))).toBe("2026-12");
    expect(utcMonthKey(new Date("2027-01-01T00:00:00Z"))).toBe("2027-01");
  });

  it("flags results below the confidence threshold for human review", () => {
    expect(needsHumanReview(0.79, 0.8)).toBe(true);
    expect(needsHumanReview(0.8, 0.8)).toBe(false);
    expect(needsHumanReview(null, 0.8)).toBe(false);
  });
});

describe("AI config seeding & idempotency", () => {
  it("seeds one v1 config per function from .env with tiered Gemini models (A2)", () => {
    const seeds = buildEnvSeedConfigs(ENV);
    expect(seeds).toHaveLength(12);
    const byId = Object.fromEntries(seeds.map((s) => [s.functionId, s]));
    expect(byId["AG-01"]?.model).toBe("gemini-3.8-flash");
    expect(byId["CAP-01"]?.model).toBe("gemini-3.5-flash-lite");
    expect(byId["AG-02"]?.model).toBe("gemini-embedding-001");
    expect(byId["CAP-07"]?.threshold).toBe(0.85);
    expect(seeds.every((s) => s.instructions.length > 0)).toBe(true);
  });

  it("reports functions whose active model differs from .env", () => {
    const seeds = buildEnvSeedConfigs(ENV);
    const active = seeds.map((s) =>
      s.functionId === "CAP-02" ? { ...s, model: "gemini-3.6-flash" } : s,
    );
    expect(diffEnvAgainstActiveConfigs(ENV, active)).toEqual([
      { functionId: "CAP-02", envModel: "gemini-3.5-flash-lite", activeModel: "gemini-3.6-flash" },
    ]);
  });

  it("keys idempotency on account, function and canonical input", () => {
    const a = buildAiIdempotencyKey("acc1", "AG-01", { b: 2, a: 1 });
    expect(a).toBe(buildAiIdempotencyKey("acc1", "AG-01", { a: 1, b: 2 }));
    expect(a).not.toBe(buildAiIdempotencyKey("acc2", "AG-01", { a: 1, b: 2 }));
    expect(a).not.toBe(buildAiIdempotencyKey("acc1", "CAP-01", { a: 1, b: 2 }));
    expect(a).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe("AI function definitions", () => {
  it("defines the AG-01 conversational turn with strict input and output schemas", () => {
    const def = AI_FUNCTION_DEFINITIONS["AG-01"];
    expect(def).toBeDefined();
    const input = { projectId: "prj_1", message: "Build me a bakery website" };
    expect(def?.inputSchema.safeParse(input).success).toBe(true);
    expect(def?.inputSchema.safeParse({ ...input, extra: 1 }).success).toBe(false);
    expect(
      def?.outputSchema.safeParse({ reply: "r", questions: ["q?"], suggestions: [], confidence: 0.9 })
        .success,
    ).toBe(true);
    expect(def?.outputSchema.safeParse({ summary: "s", questions: [] }).success).toBe(false);
  });
});
