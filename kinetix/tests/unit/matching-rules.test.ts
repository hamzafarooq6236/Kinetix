import { describe, expect, it } from "vitest";
import { AI_FUNCTION_DEFINITIONS } from "@/server/rules/ai-functions";
import {
  DEFAULT_BUDGET_FIT_SCORE,
  DEFAULT_REPUTATION_SCORE,
  MATCH_EXPLANATION_LIMIT,
  MIN_MATCH_TOTAL,
  PRIORITY_INVITATION_LIMIT,
  R14_WEIGHTS,
  SKILL_SIMILARITY_GATE,
  buildCap03Prompt,
  cap03InputSchema,
  cap03OutputSchema,
  checkFreelancerEligibility,
  clampSimilarity,
  computeAvailabilityScore,
  computeBudgetFitScore,
  computeMatchTotal,
  computeRelevance,
  computeVerificationScore,
  evaluateRequiredSkills,
  hasRelevantCredential,
  mapCap03Explanations,
  rankMatchCandidates,
  selectPriorityInvitees,
  type Cap03Input,
  type FreelancerEligibilityInput,
} from "@/server/rules/matching";

function factors(relevance: number, overrides: Partial<Record<keyof typeof R14_WEIGHTS, number>> = {}) {
  return {
    relevance,
    verification: 50,
    reputation: DEFAULT_REPUTATION_SCORE,
    availability: 100,
    budgetFit: DEFAULT_BUDGET_FIT_SCORE,
    ...overrides,
  };
}

const ELIGIBLE: FreelancerEligibilityInput = {
  accountId: "fl-1",
  ownerAccountId: "client-1",
  isAdmin: false,
  accountStatus: "Active",
  emailVerified: true,
  identityStatus: "Approved",
  profileStatus: "Active",
  availability: "Available",
  minBudgetPaisa: null,
  projectBudgetPaisa: 48_000_000,
};

describe("R14 weights and constants", () => {
  it("locks the exact R14 formula 50/15/15/10/10 and its thresholds", () => {
    expect(R14_WEIGHTS).toEqual({
      relevance: 0.5,
      verification: 0.15,
      reputation: 0.15,
      availability: 0.1,
      budgetFit: 0.1,
    });
    const sum = Object.values(R14_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 10);
    expect(SKILL_SIMILARITY_GATE).toBe(0.5);
    expect(MIN_MATCH_TOTAL).toBe(50);
    expect(PRIORITY_INVITATION_LIMIT).toBe(5);
    expect(DEFAULT_REPUTATION_SCORE).toBe(50);
    expect(DEFAULT_BUDGET_FIT_SCORE).toBe(100);
  });

  it("computes the weighted total exactly", () => {
    expect(computeMatchTotal(factors(92, { verification: 100 }))).toBe(
      0.5 * 92 + 0.15 * 100 + 0.15 * 50 + 0.1 * 100 + 0.1 * 100,
    );
    expect(computeMatchTotal(factors(100, { verification: 100, reputation: 100 }))).toBe(100);
    expect(computeMatchTotal(factors(0, { verification: 0, reputation: 0, availability: 0, budgetFit: 0 }))).toBe(0);
    // Each factor moves the total by exactly its weight.
    expect(computeMatchTotal(factors(80, { availability: 50 }))).toBe(computeMatchTotal(factors(80)) - 5);
    expect(computeMatchTotal(factors(80, { verification: 100 }))).toBe(computeMatchTotal(factors(80)) + 7.5);
  });
});

describe("FR-079 eligibility", () => {
  it("admits an active, confirmed, identity-approved, complete, available Freelancer", () => {
    expect(checkFreelancerEligibility(ELIGIBLE)).toEqual({ eligible: true });
    expect(checkFreelancerEligibility({ ...ELIGIBLE, availability: "Limited" })).toEqual({ eligible: true });
  });

  it.each([
    [{ accountId: "client-1" }, "OWNER"],
    [{ isAdmin: true }, "ADMIN"],
    [{ accountStatus: "Suspended" }, "ACCOUNT_INACTIVE"],
    [{ emailVerified: false }, "EMAIL_UNCONFIRMED"],
    [{ identityStatus: "Pending" }, "IDENTITY_NOT_APPROVED"],
    [{ identityStatus: "None" }, "IDENTITY_NOT_APPROVED"],
    [{ profileStatus: "Incomplete" }, "PROFILE_INCOMPLETE"],
    [{ profileStatus: null }, "PROFILE_INCOMPLETE"],
    [{ availability: "Unavailable" }, "UNAVAILABLE"],
    [{ minBudgetPaisa: 48_000_001 }, "MIN_BUDGET_ABOVE_PROJECT"],
  ] as const)("excludes %o as %s", (override, reason) => {
    expect(checkFreelancerEligibility({ ...ELIGIBLE, ...override })).toEqual({ eligible: false, reason });
  });

  it("keeps a declared minimum equal to the project budget", () => {
    expect(checkFreelancerEligibility({ ...ELIGIBLE, minBudgetPaisa: 48_000_000 })).toEqual({ eligible: true });
  });
});

describe("Per-skill gate (exact normalised match or cosine >= 0.50)", () => {
  it("passes exact normalised matches at similarity 1 regardless of case and spacing", () => {
    const result = evaluateRequiredSkills({
      requiredSkills: ["  PostgreSQL ", "Kotlin"],
      declaredSkills: ["postgresql", "KOTLIN"],
      semanticBest: new Map(),
    });
    expect(result.passed).toBe(true);
    expect(result.matches).toEqual([
      { requiredSkill: "postgresql", matchedSkill: "postgresql", similarity: 1, via: "exact" },
      { requiredSkill: "kotlin", matchedSkill: "kotlin", similarity: 1, via: "exact" },
    ]);
  });

  it("passes at exactly 0.50 and fails just below it", () => {
    const at = evaluateRequiredSkills({
      requiredSkills: ["React Native"],
      declaredSkills: ["React"],
      semanticBest: new Map([["react native", { skill: "react", similarity: 0.5 }]]),
    });
    expect(at.passed).toBe(true);
    expect(at.matches[0]).toEqual({ requiredSkill: "react native", matchedSkill: "react", similarity: 0.5, via: "semantic" });

    const below = evaluateRequiredSkills({
      requiredSkills: ["React Native"],
      declaredSkills: ["React"],
      semanticBest: new Map([["react native", { skill: "react", similarity: 0.4999 }]]),
    });
    expect(below.passed).toBe(false);
    expect(below.matches[0]?.via).toBe("none");
  });

  it("fails when any one required skill is unmatched", () => {
    const result = evaluateRequiredSkills({
      requiredSkills: ["Kotlin", "Rust"],
      declaredSkills: ["Kotlin"],
      semanticBest: new Map(),
    });
    expect(result.passed).toBe(false);
    expect(result.matches.map((m) => m.via)).toEqual(["exact", "none"]);
  });

  it("fails with no required skills (relevance cannot be established)", () => {
    expect(evaluateRequiredSkills({ requiredSkills: [], declaredSkills: ["Kotlin"], semanticBest: new Map() }).passed).toBe(false);
  });
});

describe("Relevance = mean best per-skill cosine (clamped) x 100", () => {
  it("clamps cosine into 0..1", () => {
    expect(clampSimilarity(-0.3)).toBe(0);
    expect(clampSimilarity(1.0000001)).toBe(1);
    expect(clampSimilarity(Number.NaN)).toBe(0);
    expect(clampSimilarity(0.73)).toBe(0.73);
  });

  it("averages the per-skill similarities", () => {
    expect(
      computeRelevance([
        { requiredSkill: "a", matchedSkill: "a", similarity: 1, via: "exact" },
        { requiredSkill: "b", matchedSkill: "c", similarity: 0.6, via: "semantic" },
      ]),
    ).toBe(80);
    expect(computeRelevance([])).toBe(0);
  });
});

describe("Verification, availability and budget fit factors", () => {
  it("scores 50 for approved identity plus 50 for a relevant approved credential", () => {
    expect(computeVerificationScore({ identityApproved: true, hasRelevantCredential: true })).toBe(100);
    expect(computeVerificationScore({ identityApproved: true, hasRelevantCredential: false })).toBe(50);
    expect(computeVerificationScore({ identityApproved: false, hasRelevantCredential: true })).toBe(50);
  });

  it("detects a relevant credential by normalised skill overlap", () => {
    expect(hasRelevantCredential([{ skills: ["  postgreSQL"] }], ["PostgreSQL"])).toBe(true);
    expect(hasRelevantCredential([{ skills: ["Figma"] }], ["PostgreSQL"])).toBe(false);
    expect(hasRelevantCredential([], ["PostgreSQL"])).toBe(false);
  });

  it("maps availability Available 100, Limited 50, Unavailable excluded", () => {
    expect(computeAvailabilityScore("Available")).toBe(100);
    expect(computeAvailabilityScore("Limited")).toBe(50);
    expect(computeAvailabilityScore("Unavailable")).toBeNull();
  });

  it("gives budget fit 100 within budget, otherwise excludes", () => {
    expect(computeBudgetFitScore({ minBudgetPaisa: null, projectBudgetPaisa: 100 })).toBe(100);
    expect(computeBudgetFitScore({ minBudgetPaisa: 100, projectBudgetPaisa: 100 })).toBe(100);
    expect(computeBudgetFitScore({ minBudgetPaisa: 101, projectBudgetPaisa: 100 })).toBeNull();
    expect(computeBudgetFitScore({ minBudgetPaisa: 1, projectBudgetPaisa: null })).toBeNull();
  });
});

describe("Ranking, the 50-point floor and tie-breaks", () => {
  function cand(accountId: string, relevance: number, extra: Partial<Record<keyof typeof R14_WEIGHTS, number>> = {}) {
    const f = factors(relevance, extra);
    return { accountId, factors: f, total: computeMatchTotal(f) };
  }

  it("excludes totals below 50 and keeps exactly 50", () => {
    const above = cand("b", 40); // 20 + 7.5 + 7.5 + 10 + 10 = 55
    const f50 = factors(40, { verification: 50, reputation: 50, availability: 50, budgetFit: 100 });
    const at50 = { accountId: "at50", factors: f50, total: computeMatchTotal(f50) };
    expect(at50.total).toBe(50);
    const f49 = factors(38, { verification: 50, reputation: 50, availability: 50, budgetFit: 100 });
    const below = { accountId: "below", factors: f49, total: computeMatchTotal(f49) };
    expect(below.total).toBe(49);
    const { ranked, belowThreshold } = rankMatchCandidates([below, at50, above]);
    expect(ranked.map((c) => c.accountId)).toEqual(["b", "at50"]);
    expect(belowThreshold.map((c) => c.accountId)).toEqual(["below"]);
  });

  it("orders by total, then relevance, then account reference", () => {
    // Same total (70): higher relevance wins over higher verification.
    const highRelevance = cand("zeta", 70, { verification: 50 }); // 35+7.5+7.5+10+10 = 70
    const lowRelevance = cand("alpha", 55, { verification: 100 }); // 27.5+15+7.5+10+10 = 70
    expect(highRelevance.total).toBe(lowRelevance.total);
    // Identical scores: account id ascending.
    const twinB = cand("bravo", 90);
    const twinA = cand("alpha-2", 90);
    const top = cand("top", 100, { verification: 100 });
    const { ranked } = rankMatchCandidates([lowRelevance, twinB, highRelevance, top, twinA]);
    expect(ranked.map((c) => [c.accountId, c.rank])).toEqual([
      ["top", 1],
      ["alpha-2", 2],
      ["bravo", 3],
      ["zeta", 4],
      ["alpha", 5],
    ]);
  });

  it("is stable under input permutation", () => {
    const list = [cand("c", 80), cand("a", 80), cand("b", 80), cand("d", 95)];
    const first = rankMatchCandidates(list).ranked.map((c) => c.accountId);
    const second = rankMatchCandidates([...list].reverse()).ranked.map((c) => c.accountId);
    expect(first).toEqual(["d", "a", "b", "c"]);
    expect(second).toEqual(first);
  });
});

describe("Priority invitations (top 5 per MatchRun)", () => {
  const ranked = ["a", "b", "c", "d", "e", "f", "g"];

  it("selects the top 5 ranks", () => {
    expect(selectPriorityInvitees({ rankedAccountIds: ranked, alreadyInvited: new Set(), rejected: new Set() })).toEqual([
      "a",
      "b",
      "c",
      "d",
      "e",
    ]);
  });

  it("never re-invites invited or rejected candidates and never backfills beyond rank 5", () => {
    expect(
      selectPriorityInvitees({
        rankedAccountIds: ranked,
        alreadyInvited: new Set(["b"]),
        rejected: new Set(["d"]),
      }),
    ).toEqual(["a", "c", "e"]);
  });

  it("never pads with fewer than 5 eligible candidates", () => {
    expect(selectPriorityInvitees({ rankedAccountIds: ["a", "b"], alreadyInvited: new Set(), rejected: new Set() })).toEqual([
      "a",
      "b",
    ]);
  });
});

describe("CAP-03 match explanation definition", () => {
  const input: Cap03Input = {
    projectTitle: "Multi-branch pharmacy POS",
    requiredSkills: ["kotlin", "postgresql"],
    candidates: [
      {
        ref: "C1",
        rank: 1,
        total: 88.5,
        factors: { relevance: 92, verification: 100, reputation: 50, availability: 100, budgetFit: 100 },
        reputationIsDefault: true,
        budgetFitIsDefault: true,
        availability: "Available",
        identityVerified: true,
        relevantCredentialCount: 1,
        skillMatches: [
          { requiredSkill: "kotlin", matchedSkill: "kotlin", similarity: 1, via: "exact" },
          { requiredSkill: "postgresql", matchedSkill: "postgres", similarity: 0.84, via: "semantic" },
        ],
      },
    ],
  };

  it("is registered as a runnable AI function with strict schemas", () => {
    const def = AI_FUNCTION_DEFINITIONS["CAP-03"];
    expect(def?.id).toBe("CAP-03");
    expect(cap03InputSchema.safeParse(input).success).toBe(true);
    expect(cap03InputSchema.safeParse({ ...input, email: "x@example.com" }).success).toBe(false);
    expect(
      cap03InputSchema.safeParse({
        ...input,
        candidates: Array.from({ length: MATCH_EXPLANATION_LIMIT + 1 }, (_, i) => ({
          ...input.candidates[0],
          ref: `C${i + 1}`,
        })),
      }).success,
    ).toBe(false);
    expect(cap03OutputSchema.safeParse({ explanations: [], confidence: 0.9, extra: 1 }).success).toBe(false);
    expect(def?.confidenceOf({ explanations: [], confidence: 0.42 })).toBe(0.42);
  });

  it("builds a prompt with factor scores and default labels but no identity data", () => {
    const prompt = buildCap03Prompt(input);
    expect(prompt).toContain("C1");
    expect(prompt).toContain("88.5");
    expect(prompt).toContain("default");
    expect(prompt).toContain("postgres");
    expect(prompt).not.toMatch(/@/);
  });

  it("keeps only rationales for requested refs and never takes scores from the model", () => {
    const mapped = mapCap03Explanations(input, {
      explanations: [
        { ref: "C1", rationale: "  Strong Kotlin match.  " },
        { ref: "C1", rationale: "duplicate ignored" },
        { ref: "C9", rationale: "unknown ref ignored" },
      ],
      confidence: 0.9,
    });
    expect([...mapped.entries()]).toEqual([["C1", "Strong Kotlin match."]]);
  });
});
