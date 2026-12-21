import { describe, expect, it } from "vitest";
import {
  BUDGET_REALISM_ADVISORY_LABEL,
  BUDGET_REALISM_RATING_LABELS,
  CAP02_MAX_CANDIDATES,
  buildCap02Input,
  buildCap02Prompt,
  cap02InputSchema,
  cap02OutputSchema,
  checkBudgetRealismPrerequisites,
  classifyBudgetRatio,
  evaluateBudgetRealism,
  isCap02InputCurrent,
  medianTimesTwo,
  verifyComparableSelections,
} from "@/server/rules/budget-realism";
import {
  DEFAULT_MARKET_RATES,
  MARKET_RATE_ID_PATTERN,
  type MarketRateRecord,
  parseMarketRateRecords,
} from "@/server/rules/market-rates";
import { EMPTY_PRD_CONTENT, PRD_CATEGORIES, type PrdContent } from "@/server/rules/scoping";

function rate(id: string, amountPaisa: number, overrides: Partial<MarketRateRecord> = {}): MarketRateRecord {
  return {
    id,
    category: "E-Commerce & POS",
    title: `Reference ${id}`,
    scopeSummary: "Android POS with offline sync for a retail chain.",
    amountPaisa,
    durationWeeks: 8,
    capturedOn: "2026-10-01",
    source: "Synthetic reference set",
    ...overrides,
  };
}

function draft(overrides: Partial<PrdContent> = {}): PrdContent {
  return {
    ...EMPTY_PRD_CONTENT,
    title: "Multi-branch pharmacy POS",
    category: "E-Commerce & POS",
    goals: "One POS across 6 branches that keeps selling offline.",
    deliverables: "Android POS app\nInventory console",
    requiredSkills: ["Kotlin", "PostgreSQL"],
    budgetPaisa: 48_000_000,
    milestones: [],
    ...overrides,
  };
}

describe("CAP-02 FR-078 budget bands (integer paisa & BigInt, exact boundaries)", () => {
  // Median PKR 1,000.00 = 100,000 paisa → doubled median = 200,000n.
  const medianX2 = 200_000n;

  it("ATC-16 rates a 0.49 ratio Significantly Below Market and 0.50 Low", () => {
    const below = classifyBudgetRatio(49_000n, medianX2);
    expect(below.rating).toBe("SignificantlyBelowMarket");
    expect(below.label).toBe("Significantly Below Market");
    expect(below.ratio).toBeCloseTo(0.49, 10);

    const atHalf = classifyBudgetRatio(50_000n, medianX2);
    expect(atHalf.rating).toBe("Low");
    expect(atHalf.label).toBe("Low");
    expect(atHalf.ratio).toBeCloseTo(0.5, 10);
  });

  it("ATC-16 rates a 0.79 ratio Low and 0.80 Realistic", () => {
    const low = classifyBudgetRatio(79_000n, medianX2);
    expect(low.rating).toBe("Low");
    expect(low.label).toBe("Low");
    expect(low.ratio).toBeCloseTo(0.79, 10);

    const realistic = classifyBudgetRatio(80_000n, medianX2);
    expect(realistic.rating).toBe("Realistic");
    expect(realistic.label).toBe("Realistic");
    expect(realistic.ratio).toBeCloseTo(0.8, 10);
  });

  it("ATC-16 holds the boundary one paisa either side (0.4999 / 0.7999) without float drift", () => {
    const bigMedianX2 = 2_000_000n; // median 1,000,000 paisa
    expect(classifyBudgetRatio(499_999n, bigMedianX2).rating).toBe("SignificantlyBelowMarket");
    expect(classifyBudgetRatio(500_000n, bigMedianX2).rating).toBe("Low");
    expect(classifyBudgetRatio(799_999n, bigMedianX2).rating).toBe("Low");
    expect(classifyBudgetRatio(800_000n, bigMedianX2).rating).toBe("Realistic");
    expect(classifyBudgetRatio(5_000_000n, bigMedianX2).rating).toBe("Realistic");
  });

  it("reports the ratio as integer basis points, floored, without BigInt overflow", () => {
    expect(classifyBudgetRatio(79_000n, medianX2).ratioBasisPoints).toBe(7900);
    expect(classifyBudgetRatio(1n, 3n).ratioBasisPoints).toBe(6666);
    // Large values stay exact: budget 10bn PKR vs median 1 PKR.
    expect(classifyBudgetRatio(1_000_000_000_000n, 200n).ratioBasisPoints).toBe(100_000_000_000_000);
  });

  it("computes the doubled BigInt median exactly for odd and even sample counts", () => {
    expect(medianTimesTwo([])).toBeNull();
    expect(medianTimesTwo([300n])).toBe(600n);
    expect(medianTimesTwo([500, 100, 300])).toBe(600n);
    expect(medianTimesTwo([100n, 201n])).toBe(301n); // median 150.5 paisa kept exact as 301n / 2n
    expect(medianTimesTwo([400, 100, 300, 200])).toBe(500n);
  });

  it("uses the exact half-paisa median for banding (budget 120 vs median 150.5 is just below 0.80)", () => {
    // 120.4 / 150.5 = 0.8 exactly; 120 / 150.5 < 0.8.
    expect(classifyBudgetRatio(120n, 301n).rating).toBe("Low");
    expect(classifyBudgetRatio(121n, 301n).rating).toBe("Realistic");
  });
});

describe("CAP-02 comparable ID verification", () => {
  const records = new Map(
    [
      rate("MR-ECM-001", 30_000_000),
      rate("MR-ECM-002", 40_000_000),
      rate("MR-ECM-003", 50_000_000),
      rate("MR-WEB-001", 45_000_000, { category: "Web & Full-Stack" }),
      rate("MR-ECM-004", 99_000_000),
    ].map((r) => [r.id, r]),
  );
  const offered = new Set(["MR-ECM-001", "MR-ECM-002", "MR-ECM-003", "MR-WEB-001"]);

  it("accepts known, category-compatible, offered IDs and rejects hallucinated, mismatched, unoffered and duplicate ones", () => {
    const outcome = verifyComparableSelections(
      [
        { id: "MR-ECM-001", reason: "Same offline POS scope." },
        { id: "MR-ECM-999", reason: "Invented." },
        { id: "MR-WEB-001", reason: "Wrong category." },
        { id: "MR-ECM-004", reason: "Not offered to the model." },
        { id: "MR-ECM-001", reason: "Duplicate." },
        { id: "MR-ECM-003", reason: "Similar branch count." },
      ],
      { category: "E-Commerce & POS", offeredIds: offered, records },
    );
    expect(outcome.accepted.map((a) => a.record.id)).toEqual(["MR-ECM-001", "MR-ECM-003"]);
    expect(outcome.accepted[0]!.reason).toBe("Same offline POS scope.");
    expect(outcome.rejected).toEqual([
      { id: "MR-ECM-999", code: "UNKNOWN_ID" },
      { id: "MR-WEB-001", code: "CATEGORY_MISMATCH" },
      { id: "MR-ECM-004", code: "NOT_OFFERED" },
      { id: "MR-ECM-001", code: "DUPLICATE" },
    ]);
  });

  it("evaluates the median and band from verified DB records only, never from AI-supplied numbers", () => {
    const result = evaluateBudgetRealism({
      budgetPaisa: 32_000_000,
      category: "E-Commerce & POS",
      selections: [
        { id: "MR-ECM-001", reason: "a" },
        { id: "MR-ECM-002", reason: "b" },
        { id: "MR-ECM-003", reason: "c" },
        { id: "MR-FAKE-001", reason: "hallucinated" },
      ],
      offeredIds: offered,
      records,
    });
    expect(result.sampleCount).toBe(3);
    expect(result.medianPaisa).toBe(40_000_000);
    expect(result.ratio).toBeCloseTo(0.8, 10);
    expect(result.ratioBasisPoints).toBe(8000);
    expect(result.rating).toBe("Realistic");
    expect(result.label).toBe("Realistic");
    expect(result.capturedOn).toBe("2026-10-01");
    expect(result.capturedRangeStart).toBe("2026-10-01");
    expect(result.capturedRangeEnd).toBe("2026-10-01");
    expect(result.rejected).toEqual([{ id: "MR-FAKE-001", code: "UNKNOWN_ID" }]);
    expect(result.advisoryLabel).toBe(BUDGET_REALISM_ADVISORY_LABEL);
  });

  it("ATC-17 returns InsufficientSampleData (no median, no ratio) when no cited ID survives verification", () => {
    const result = evaluateBudgetRealism({
      budgetPaisa: 32_000_000,
      category: "E-Commerce & POS",
      selections: [
        { id: "MR-NOPE-001", reason: "x" },
        { id: "MR-WEB-001", reason: "y" },
      ],
      offeredIds: offered,
      records,
    });
    expect(result.rating).toBe("InsufficientSampleData");
    expect(result.label).toBe(BUDGET_REALISM_RATING_LABELS.InsufficientSampleData);
    expect(result.sampleCount).toBe(0);
    expect(result.medianPaisa).toBeNull();
    expect(result.ratio).toBeNull();
    expect(result.ratioBasisPoints).toBeNull();
    expect(result.capturedOn).toBeNull();
    expect(result.capturedRangeStart).toBeNull();
    expect(result.capturedRangeEnd).toBeNull();
    expect(result.comparables).toEqual([]);
  });

  it("ATC-17 returns InsufficientSampleData when the model cites nothing", () => {
    const result = evaluateBudgetRealism({
      budgetPaisa: 1,
      category: "E-Commerce & POS",
      selections: [],
      offeredIds: offered,
      records,
    });
    expect(result.rating).toBe("InsufficientSampleData");
    expect(result.label).toBe("Insufficient sample data");
  });

  it("reports captured date range and latest capture date across accepted comparables", () => {
    const dated = new Map([
      ["MR-ECM-010", rate("MR-ECM-010", 100, { capturedOn: "2026-08-01" })],
      ["MR-ECM-011", rate("MR-ECM-011", 100, { capturedOn: "2026-11-20" })],
      ["MR-ECM-012", rate("MR-ECM-012", 100, { capturedOn: "2026-09-15" })],
    ]);
    const result = evaluateBudgetRealism({
      budgetPaisa: 100,
      category: "E-Commerce & POS",
      selections: [
        { id: "MR-ECM-010", reason: "a" },
        { id: "MR-ECM-011", reason: "b" },
        { id: "MR-ECM-012", reason: "c" },
      ],
      offeredIds: new Set(dated.keys()),
      records: dated,
    });
    expect(result.capturedRangeStart).toBe("2026-08-01");
    expect(result.capturedRangeEnd).toBe("2026-11-20");
    expect(result.capturedOn).toBe("2026-11-20");
  });
});

describe("CAP-02 AI input/output contract & prerequisites", () => {
  const candidates = [
    rate("MR-ECM-001", 30_000_000, { capturedOn: "2026-09-15" }),
    rate("MR-ECM-002", 40_000_000, { capturedOn: "2026-10-06" }),
  ];

  it("requires a supported category and positive budget before running CAP-02", () => {
    expect(checkBudgetRealismPrerequisites(draft())).toEqual({ ok: true });
    expect(checkBudgetRealismPrerequisites(draft({ category: "" }))).toMatchObject({
      ok: false,
      code: "CATEGORY_MISSING",
    });
    expect(checkBudgetRealismPrerequisites(draft({ budgetPaisa: null }))).toMatchObject({
      ok: false,
      code: "BUDGET_MISSING",
    });
    expect(checkBudgetRealismPrerequisites(draft({ budgetPaisa: 0 }))).toMatchObject({
      ok: false,
      code: "BUDGET_MISSING",
    });
  });

  it("builds a strict input from adopted draft content with candidate IDs, PKR amounts and dates", () => {
    const input = buildCap02Input("proj_1", draft(), candidates);
    expect(cap02InputSchema.safeParse(input).success).toBe(true);
    expect(input.category).toBe("E-Commerce & POS");
    expect(input.budgetPaisa).toBe(48_000_000);
    // Most recent capturedOn first: MR-ECM-002 (2026-10-06) before MR-ECM-001 (2026-09-15).
    expect(input.candidates.map((c) => c.id)).toEqual(["MR-ECM-002", "MR-ECM-001"]);
    expect(input.candidates[0]!.amountPaisa).toBe(40_000_000);
    expect(input.candidates[0]!.capturedOn).toBe("2026-10-06");
    expect(cap02InputSchema.safeParse({ ...input, extra: true }).success).toBe(false);

    const prompt = buildCap02Prompt(input);
    expect(prompt).toContain("MR-ECM-002");
    expect(prompt).toContain("PKR 400,000.00");
    expect(prompt).toContain("2026-10-06");
  });

  it("caps candidates sent to the model", () => {
    const many = Array.from({ length: CAP02_MAX_CANDIDATES + 5 }, (_, i) =>
      rate(`MR-ECM-${String(i + 1).padStart(3, "0")}`, 1000),
    );
    expect(buildCap02Input("p", draft(), many).candidates).toHaveLength(CAP02_MAX_CANDIDATES);
  });

  it("treats a check as current only while category, budget, scope excerpt and candidate set are unchanged", () => {
    const input = buildCap02Input("proj_1", draft(), candidates);
    expect(isCap02InputCurrent(input, "proj_1", draft(), candidates)).toBe(true);
    expect(isCap02InputCurrent(input, "proj_1", draft({ budgetPaisa: 48_000_001 }), candidates)).toBe(false);
    expect(isCap02InputCurrent(input, "proj_1", draft({ category: "Mobile Apps" }), candidates)).toBe(false);
    expect(isCap02InputCurrent(input, "proj_1", draft({ deliverables: "Something else" }), candidates)).toBe(false);
    expect(isCap02InputCurrent(input, "proj_2", draft(), candidates)).toBe(false);
    expect(isCap02InputCurrent(input, "proj_1", draft(), [...candidates, rate("MR-ECM-003", 1)])).toBe(false);
    // Unrelated fields (e.g. assumptions) do not invalidate the budget check.
    expect(isCap02InputCurrent(input, "proj_1", draft({ assumptions: "New risk" }), candidates)).toBe(true);
  });

  it("accepts a well-formed selectedComparables output and rejects extra fields or invalid confidence", () => {
    const ok = {
      selectedComparables: [{ id: "MR-ECM-001", reason: "Same scope." }],
      advice: "Consider phasing the inventory console.",
      confidence: 0.9,
    };
    expect(cap02OutputSchema.safeParse(ok).success).toBe(true);
    expect(cap02OutputSchema.safeParse({ ...ok, rating: "Realistic" }).success).toBe(false);
    expect(cap02OutputSchema.safeParse({ ...ok, confidence: 1.5 }).success).toBe(false);
    expect(cap02OutputSchema.safeParse({ ...ok, selectedComparables: [] }).success).toBe(true);
  });
});

describe("Seeded PKR market-rate reference data", () => {
  it("covers every project category with at least three integer-paisa records and unique well-formed IDs", () => {
    const ids = new Set<string>();
    for (const record of DEFAULT_MARKET_RATES) {
      expect(record.id).toMatch(MARKET_RATE_ID_PATTERN);
      expect(ids.has(record.id)).toBe(false);
      ids.add(record.id);
      expect(Number.isSafeInteger(record.amountPaisa)).toBe(true);
      expect(record.amountPaisa).toBeGreaterThan(0);
      expect(PRD_CATEGORIES).toContain(record.category);
      expect(record.source.toLowerCase()).toContain("synthetic");
      if (record.durationWeeks !== null) {
        expect(Number.isInteger(record.durationWeeks)).toBe(true);
        expect(record.durationWeeks).toBeGreaterThan(0);
      }
    }
    for (const category of PRD_CATEGORIES) {
      expect(DEFAULT_MARKET_RATES.filter((r) => r.category === category).length).toBeGreaterThanOrEqual(3);
    }
  });

  it("validates seedable records (unknown category, float paisa, bad ID or bad date are rejected)", () => {
    const good = rate("MR-ECM-001", 100);
    expect(parseMarketRateRecords([good])).toEqual([good]);
    expect(() => parseMarketRateRecords([{ ...good, category: "Gardening" }])).toThrow();
    expect(() => parseMarketRateRecords([{ ...good, amountPaisa: 100.5 }])).toThrow();
    expect(() => parseMarketRateRecords([{ ...good, amountPaisa: 0 }])).toThrow();
    expect(() => parseMarketRateRecords([{ ...good, id: "abc" }])).toThrow();
    expect(() => parseMarketRateRecords([{ ...good, capturedOn: "2026-02-30" }])).toThrow();
    expect(() => parseMarketRateRecords([good, good])).toThrow();
  });
});
