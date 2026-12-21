import { describe, expect, it } from "vitest";
import {
  AI_EVAL_AGENT_DRAFT_LABELER,
  AI_EVAL_SETS,
  COMPLETENESS_FOLLOW_UP,
  COMPLETENESS_MAX_TURNS,
  type AiEvalCaseResult,
  type Cap01AgreementFixture,
  type Cap02AgreementFixture,
  type Cap07AgreementFixture,
  type PrdCompletenessFixture,
  adoptAllAg01Suggestions,
  buildCap02EvalInput,
  buildCap07EvalInput,
  buildCompletenessTurnInput,
  checkAiConfigPromotion,
  checkAiEvalPreconditions,
  completenessNeedsAnotherTurn,
  computeRecallAtK,
  erroredAiEvalCase,
  formatAiEvalReport,
  getAiEvalSetForFunction,
  isAiEvalFixtureReviewed,
  listRunnableAiEvalSets,
  parseAiEvalFixtureFile,
  parseRecallAt5Fixtures,
  scoreCap01Case,
  scoreCap02Case,
  scoreCap07Case,
  scoreCompletenessCase,
  summarizeAiEvalRun,
  summarizeAiEvalReview,
} from "@/server/rules/ai-eval";
import { READINESS_ITEM_IDS, type ReadinessItemId, type ReadinessVerdict } from "@/server/rules/readiness";

const DRAFT = { labeledBy: AI_EVAL_AGENT_DRAFT_LABELER, reviewedAt: null };
const REVIEWED = { labeledBy: "owner:hamzah", reviewedAt: "2026-12-22" };

function caseResult(overrides: Partial<AiEvalCaseResult> = {}): AiEvalCaseResult {
  return {
    fixtureId: "case-01",
    reviewed: true,
    status: "passed",
    decisions: 1,
    agreed: 1,
    expected: null,
    actual: null,
    detail: null,
    errorCode: null,
    tokens: 10,
    ...overrides,
  };
}

function cases(passed: number, failed: number, reviewed = true): AiEvalCaseResult[] {
  return [
    ...Array.from({ length: passed }, (_, i) => caseResult({ fixtureId: `p-${i}`, reviewed })),
    ...Array.from({ length: failed }, (_, i) =>
      caseResult({ fixtureId: `f-${i}`, status: "failed", agreed: 0, reviewed }),
    ),
  ];
}

const COMPLETENESS: PrdCompletenessFixture = {
  id: "brief-bakery",
  ...DRAFT,
  input: { brief: "A Lahore bakery needs an online ordering website for cakes with pickup slots and an admin view." },
  label: {
    requiredSections: ["goals", "deliverables"],
    keyFacts: [["pickup slot", "pickup time"], ["cake"]],
    forbiddenTerms: ["PKR 500,000"],
  },
};

const FULL_PRD = {
  title: "Clinic appointment booking website",
  category: "Web & Full-Stack",
  goals: "Let patients book clinic appointments online and cut phone bookings by half within three months.",
  deliverables: "Patient booking website\nReceptionist admin dashboard",
  requiredSkills: ["Next.js", "PostgreSQL"],
  budgetPaisa: 30_000_000,
  deadline: "2027-03-31",
  revisionAllowance: 2,
  milestones: [
    { title: "Booking flow", amountPaisa: 15_000_000, dueDate: "2027-02-15", acceptanceCriteria: "A patient can book and cancel a slot." },
    { title: "Admin dashboard", amountPaisa: 15_000_000, dueDate: "2027-03-31", acceptanceCriteria: "Reception can see and move bookings." },
  ],
  outOfScope: "Native mobile apps.",
  constraints: "Must work on low-end Android browsers.",
  targetUsers: "Patients of a single clinic and two receptionists.",
  acceptanceCriteria: "All bookings appear in the dashboard within 5 seconds.",
};

function cap01Labels(fill: ReadinessVerdict, overrides: Partial<Record<ReadinessItemId, ReadinessVerdict>> = {}) {
  return Object.fromEntries(READINESS_ITEM_IDS.map((key) => [key, overrides[key] ?? fill])) as Record<
    ReadinessItemId,
    ReadinessVerdict
  >;
}

const CORE_CLEAR = {
  title: "clear",
  category: "clear",
  goals: "clear",
  budget: "clear",
  deadline: "clear",
  deliverables: "clear",
  requiredSkills: "clear",
  milestones: "clear",
  milestoneAcceptance: "clear",
  revisionAllowance: "clear",
  outOfScope: "clear",
  constraints: "clear",
  targetUsers: "clear",
  successCriteria: "clear",
} as const;

const QUOTES: Partial<Record<ReadinessItemId, string>> = {
  title: "Clinic appointment booking website",
  category: "Web & Full-Stack",
  goals: "book clinic appointments online",
  budget: "300,000",
  deadline: "2027-03-31",
  deliverables: "Patient booking website",
  requiredSkills: "Next.js",
  milestones: "Booking flow",
  milestoneAcceptance: "A patient can book and cancel a slot.",
  revisionAllowance: "2 revisions per milestone",
  outOfScope: "Native mobile apps.",
  constraints: "low-end Android browsers",
  targetUsers: "Patients of a single clinic",
  successCriteria: "within 5 seconds",
};

function cap01Output(quoteFor: (key: ReadinessItemId) => string | undefined) {
  return {
    confidence: 0.9,
    items: READINESS_ITEM_IDS.map((itemKey) => {
      const quote = quoteFor(itemKey);
      return quote
        ? { itemKey, verdict: "clear" as const, reason: "Stated clearly.", quote }
        : { itemKey, verdict: "missing" as const, reason: "Not stated.", quote: "" };
    }),
  };
}

const CAP01_FIXTURE: Cap01AgreementFixture = {
  id: "cap01-clinic",
  ...REVIEWED,
  input: { content: FULL_PRD },
  label: { verdicts: cap01Labels("missing", CORE_CLEAR), gatePassed: false },
};

const CAP02_FIXTURE: Cap02AgreementFixture = {
  id: "cap02-clinic-low",
  ...DRAFT,
  input: {
    category: "Web & Full-Stack",
    budgetPaisa: 10_000_000,
    title: "Clinic booking website",
    goals: "Online booking with reminders.",
    deliverables: "Booking site and admin panel.",
    requiredSkills: ["Next.js"],
    candidateIds: ["MR-WEB-001", "MR-WEB-002", "MR-WEB-003"],
  },
  label: { rating: "SignificantlyBelowMarket" },
};

const CAP07_CLEAN: Cap07AgreementFixture = {
  id: "cap07-clean",
  ...DRAFT,
  input: { content: { title: "Clinic booking website", goals: "Let patients book appointments online." } },
  label: { outcome: "Clear" },
};

describe("AI evaluation suite rules (Ticket #21 / NFR-REL-09, Q31, Q33)", () => {
  it("defines four runnable sets with the NFR targets and leaves recall@5 as the pending post-#18 extension point", () => {
    expect(listRunnableAiEvalSets().map((s) => s.id)).toEqual([
      "prd-completeness",
      "cap01-agreement",
      "cap02-agreement",
      "cap07-agreement",
    ]);
    expect(AI_EVAL_SETS["prd-completeness"]).toMatchObject({ functionId: "AG-01", target: 0.85, minFixtures: 15 });
    expect(AI_EVAL_SETS["recall-at-5"]).toMatchObject({ functionId: "AG-02", target: 0.8, minFixtures: 20, status: "pending" });
    expect(getAiEvalSetForFunction("CAP-07")?.id).toBe("cap07-agreement");
    expect(getAiEvalSetForFunction("CAP-03")).toBeNull();
  });

  it("counts a label as reviewed only when the owner replaced agent-draft AND set reviewedAt", () => {
    expect(isAiEvalFixtureReviewed(DRAFT)).toBe(false);
    expect(isAiEvalFixtureReviewed({ labeledBy: "agent-draft", reviewedAt: "2026-12-22" })).toBe(false);
    expect(isAiEvalFixtureReviewed({ labeledBy: "owner:hamzah", reviewedAt: null })).toBe(false);
    expect(isAiEvalFixtureReviewed(REVIEWED)).toBe(true);
    expect(summarizeAiEvalReview([DRAFT, REVIEWED, DRAFT])).toEqual({ total: 3, reviewed: 1, unreviewed: 2 });
  });

  it("never passes a run while any fixture label is unreviewed, even at 100%", () => {
    const summary = summarizeAiEvalRun(AI_EVAL_SETS["cap07-agreement"], cases(15, 0, false));
    expect(summary.metricValue).toBe(1);
    expect(summary.metricMeetsTarget).toBe(true);
    expect(summary.verdict).toBe("Unreviewed");
    expect(summary.unreviewedCount).toBe(15);
    expect(summary.verdictReason).toMatch(/cannot pass/);
  });

  it("passes at exactly 85% on reviewed fixtures, fails below, and is insufficient under 15 fixtures", () => {
    const set = AI_EVAL_SETS["prd-completeness"];
    const atTarget = summarizeAiEvalRun(set, cases(17, 3));
    expect(atTarget.metricValue).toBeCloseTo(0.85);
    expect(atTarget.verdict).toBe("Passed");
    expect(summarizeAiEvalRun(set, cases(16, 4)).verdict).toBe("Failed");
    expect(summarizeAiEvalRun(set, cases(14, 0)).verdict).toBe("Insufficient");
    expect(summarizeAiEvalRun(set, []).metricValue).toBeNull();
  });

  it("computes agreement over labelled decisions and counts provider errors as disagreements", () => {
    const set = AI_EVAL_SETS["cap01-agreement"];
    const results = [
      ...Array.from({ length: 14 }, (_, i) => caseResult({ fixtureId: `c-${i}`, decisions: 20, agreed: 19, status: "failed" })),
      erroredAiEvalCase("cap01-agreement", CAP01_FIXTURE, "TIMEOUT", "timed out"),
    ];
    const summary = summarizeAiEvalRun(set, results);
    expect(summary.decisionCount).toBe(300);
    expect(summary.agreedCount).toBe(266);
    expect(summary.erroredCount).toBe(1);
    expect(summary.metricValue).toBeCloseTo(266 / 300);
    expect(summary.verdict).toBe("Passed");
    const report = formatAiEvalReport(summary, { configVersion: 2, model: "gemini-test", cases: results });
    expect(report).toContain("Agreement rate: 88.7%");
    expect(report).toContain("ERROR cap01-clinic: TIMEOUT timed out");
    expect(report).toContain("Unreviewed labels: 0/15");
  });

  it("scores PRD completeness on required sections, key facts and invented facts", () => {
    const sections = { goals: "Take cake orders online.", deliverables: "Ordering website with pickup slots." };
    expect(scoreCompletenessCase(COMPLETENESS, sections).status).toBe("passed");
    const missing = scoreCompletenessCase(COMPLETENESS, { goals: "Take orders online." });
    expect(missing.status).toBe("failed");
    expect(missing.detail).toBe("missing sections: deliverables; missing facts: pickup slot, cake");
    const invented = scoreCompletenessCase(COMPLETENESS, { ...sections, constraints: "Budget is PKR 500,000." });
    expect(invented.detail).toBe("invented: PKR 500,000");
    expect(invented.reviewed).toBe(false);
  });

  it("simulates an AG-01 interview: brief first, then follow-ups, adopting every suggestion until sections are filled", () => {
    const first = buildCompletenessTurnInput(COMPLETENESS, {}, []);
    expect(first.message).toBe(COMPLETENESS.input.brief);
    expect(first.draft.missing).toHaveLength(12);
    const adopted = adoptAllAg01Suggestions(
      { goals: "Take cake orders online." },
      {
        reply: "Here is a start.",
        questions: [],
        suggestions: [
          { section: "goals", text: "Offer pickup slots.", rationale: "From the brief." },
          { section: "deliverables", text: "Ordering website", rationale: "From the brief." },
        ],
        confidence: 0.9,
      },
    );
    expect(adopted).toEqual({ goals: "Take cake orders online.\nOffer pickup slots.", deliverables: "Ordering website" });
    const second = buildCompletenessTurnInput(COMPLETENESS, adopted, [{ client: "brief", scopescribe: "reply" }]);
    expect(second.message).toBe(COMPLETENESS_FOLLOW_UP);
    expect(second.draft.sections).toEqual(adopted);
    expect(second.draft.missing).not.toContain("goals");
    expect(completenessNeedsAnotherTurn(COMPLETENESS, adopted, 1)).toBe(false);
    expect(completenessNeedsAnotherTurn(COMPLETENESS, { goals: "x" }, 1)).toBe(true);
    expect(completenessNeedsAnotherTurn(COMPLETENESS, { goals: "x" }, COMPLETENESS_MAX_TURNS)).toBe(false);
  });

  it("scores CAP-01 against the code-verified verdicts, so a fabricated quote counts as missing", () => {
    const agreeing = scoreCap01Case(CAP01_FIXTURE, cap01Output((key) => QUOTES[key]));
    expect(agreeing).toMatchObject({ status: "passed", decisions: 20, agreed: 20, detail: null });

    const fabricated = scoreCap01Case(
      CAP01_FIXTURE,
      cap01Output((key) => (key === "constraints" ? "Must support offline mode" : QUOTES[key])),
    );
    expect(fabricated.agreed).toBe(19);
    expect(fabricated.status).toBe("failed");
    expect(fabricated.detail).toContain("constraints: expected clear, got missing");
  });

  it("scores CAP-02 on the rating code computes from verified comparables, never on model-stated figures", () => {
    const input = buildCap02EvalInput(CAP02_FIXTURE);
    expect(input.candidates.map((c) => c.id).sort()).toEqual(["MR-WEB-001", "MR-WEB-002", "MR-WEB-003"]);
    const output = {
      selectedComparables: [
        { id: "MR-WEB-001", reason: "Same booking scope." },
        { id: "MR-WEB-002", reason: "Similar portal." },
      ],
      advice: "Consider phasing.",
      confidence: 0.8,
    };
    expect(scoreCap02Case(CAP02_FIXTURE, output)).toMatchObject({
      status: "passed",
      actual: { rating: "SignificantlyBelowMarket", sampleCount: 2 },
    });
    const invented = scoreCap02Case(CAP02_FIXTURE, { ...output, selectedComparables: [{ id: "MR-WEB-999", reason: "x" }] });
    expect(invented).toMatchObject({ status: "failed", actual: { rating: "InsufficientSampleData" } });
  });

  it("scores CAP-07 with the R10/R11 hold rules, including deterministic flags and the confidence threshold", () => {
    const safe = { riskScore: 10, confidence: 0.95, reasonCategories: [], summary: "Looks fine." };
    expect(scoreCap07Case(CAP07_CLEAN, safe, 0.85).status).toBe("passed");
    expect(scoreCap07Case(CAP07_CLEAN, { ...safe, confidence: 0.6 }, 0.85).detail).toBe("expected Clear, got Held");

    const contact: Cap07AgreementFixture = {
      ...CAP07_CLEAN,
      id: "cap07-contact",
      input: { content: { title: "Logo", goals: "Email me at owner@example.com to discuss." } },
      label: { outcome: "Held" },
    };
    expect(buildCap07EvalInput(contact).deterministicFlagCodes).toContain("OFF_PLATFORM_EMAIL");
    expect(scoreCap07Case(contact, safe, 0.85)).toMatchObject({ status: "passed", actual: { outcome: "Held" } });
  });

  it("computes recall@k for the post-#18 recall@5 run", () => {
    expect(computeRecallAtK(["a", "b", "c", "d", "e", "f"], ["a", "f"])).toBe(0.5);
    expect(computeRecallAtK(["a", "b"], ["a", "b"])).toBe(1);
    expect(computeRecallAtK(["x"], ["a", "b", "c", "d", "e", "f", "g"])).toBe(0);
    expect(computeRecallAtK(["a", "b", "c", "d", "e"], ["a", "b", "c", "d", "e", "f", "g"])).toBe(1);
  });

  it("requires an attached Passed run for the exact candidate version before promotion", () => {
    const set = AI_EVAL_SETS["cap07-agreement"];
    const candidate = { id: "cfg-2", functionId: "CAP-07", version: 2, promoted: false };
    const run = { id: "run-1", functionId: "CAP-07", evalSet: "cap07-agreement", configVersionId: "cfg-2", verdict: "Passed" as const };
    const base = { candidate, activeVersion: 1, evalSet: set, run };
    expect(checkAiConfigPromotion(base)).toEqual({ ok: true });
    const code = (input: Parameters<typeof checkAiConfigPromotion>[0]) => {
      const result = checkAiConfigPromotion(input);
      return result.ok ? "OK" : result.code;
    };
    expect(code({ ...base, run: null })).toBe("EVAL_RUN_REQUIRED");
    expect(code({ ...base, run: { ...run, verdict: "Unreviewed" } })).toBe("EVAL_RUN_NOT_PASSED");
    expect(code({ ...base, run: { ...run, verdict: "Failed" } })).toBe("EVAL_RUN_NOT_PASSED");
    expect(code({ ...base, run: { ...run, configVersionId: "cfg-1" } })).toBe("EVAL_RUN_MISMATCH");
    expect(code({ ...base, run: { ...run, evalSet: "cap01-agreement" } })).toBe("EVAL_RUN_MISMATCH");
    expect(code({ ...base, candidate: { ...candidate, promoted: true } })).toBe("ALREADY_ACTIVE");
    expect(code({ ...base, activeVersion: 3 })).toBe("SUPERSEDED");
    expect(code({ ...base, evalSet: null })).toBe("EVAL_SET_MISSING");
    expect(code({ ...base, evalSet: AI_EVAL_SETS["recall-at-5"] })).toBe("EVAL_SET_PENDING");
  });

  it("fails fast with a clear message when GEMINI_API_KEY is missing", () => {
    expect(checkAiEvalPreconditions({ GEMINI_API_KEY: "" })).toMatch(/GEMINI_API_KEY is empty/);
    expect(checkAiEvalPreconditions({})).toMatch(/never falls back/);
    expect(checkAiEvalPreconditions({ GEMINI_API_KEY: "key-123" })).toBeNull();
  });

  it("validates fixture files: metadata, unique IDs and frozen market-rate candidates", () => {
    const file = (fixtures: unknown[]) => ({ set: "cap02-agreement", version: 1, reviewInstructions: "Review.", fixtures });
    expect(parseAiEvalFixtureFile("cap02-agreement", file([CAP02_FIXTURE])).fixtures).toHaveLength(1);
    expect(() => parseAiEvalFixtureFile("cap02-agreement", file([CAP02_FIXTURE, CAP02_FIXTURE]))).toThrow(/Duplicate fixture ID/);
    expect(() =>
      parseAiEvalFixtureFile("cap02-agreement", file([{ ...CAP02_FIXTURE, input: { ...CAP02_FIXTURE.input, candidateIds: ["MR-MOB-001"] } }])),
    ).toThrow(/not in category/);
    expect(() => parseAiEvalFixtureFile("cap02-agreement", file([{ ...CAP02_FIXTURE, reviewedAt: "yesterday" }]))).toThrow(/reviewedAt/);
    const { labeledBy: _omit, ...noLabeler } = CAP02_FIXTURE;
    expect(() => parseAiEvalFixtureFile("cap02-agreement", file([noLabeler]))).toThrow(/labeledBy/);
    expect(() =>
      parseRecallAt5Fixtures(
        { set: "recall-at-5", version: 1, reviewInstructions: "x", fixtures: [] },
        { set: "recall-at-5-profiles", version: 1, profiles: [] },
      ),
    ).toThrow();
  });
});

describe("Frozen AI evaluation fixture files (Ticket #21 / Q33)", () => {
  it("parse, meet the minimum sizes, and never mark an agent-drafted label as reviewed", async () => {
    const { loadAllAiEvalFixtureSets, loadRecallAt5Fixtures } = await import("@/server/infra/ai-eval-fixtures");
    const sets = await loadAllAiEvalFixtureSets();
    const counts = Object.fromEntries(sets.map((s) => [s.setId, s.review]));
    expect(counts["prd-completeness"]?.total).toBeGreaterThanOrEqual(15);
    for (const id of ["cap01-agreement", "cap02-agreement", "cap07-agreement"] as const) {
      expect(counts[id]?.total).toBeGreaterThanOrEqual(15);
    }
    for (const set of sets) {
      expect(set.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(set.file.fixtures.every((f) => f.labeledBy && "reviewedAt" in f)).toBe(true);
      // HITL: an agent draft can never carry a review date; only the owner sets reviewedAt.
      const drafts = set.file.fixtures.filter((f) => f.labeledBy === "agent-draft");
      expect(drafts.every((f) => f.reviewedAt === null)).toBe(true);
      expect(set.review.reviewed + set.review.unreviewed).toBe(set.file.fixtures.length);
    }
    const recall = await loadRecallAt5Fixtures();
    expect(recall.briefs.fixtures.length).toBeGreaterThanOrEqual(20);
    expect(recall.profiles.profiles.length).toBeGreaterThanOrEqual(50);
    expect(recall.briefs.fixtures.filter((f) => f.labeledBy === "agent-draft").every((f) => f.reviewedAt === null)).toBe(true);
  });
});
