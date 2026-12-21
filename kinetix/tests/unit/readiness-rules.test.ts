import { describe, expect, it } from "vitest";
import { getAiFunctionDefinition } from "@/server/rules/ai-functions";
import {
  READINESS_CORE_COUNT,
  READINESS_GATE_MIN_CLEAR,
  READINESS_ITEMS,
  READINESS_ITEM_COUNT,
  READINESS_ITEM_IDS,
  type Cap01Finding,
  type ReadinessItemId,
  cap01InputSchema,
  cap01OutputSchema,
  computeClarityScore,
  computeCreepRiskScore,
  evaluateReadinessGate,
  pendingReadinessItems,
  quoteAppearsIn,
  readinessItemText,
  serializeAdoptedPrdText,
  verifyCap01QuotesAndScore,
} from "@/server/rules/readiness";
import { EMPTY_PRD_CONTENT, type PrdContent } from "@/server/rules/scoping";

function fullAdoptedPrd(overrides: Partial<PrdContent> = {}): PrdContent {
  return {
    ...EMPTY_PRD_CONTENT,
    title: "Multi-branch pharmacy POS",
    category: "E-Commerce & POS",
    goals: "Give 6 branches one POS that keeps selling offline and reconciles stock within 5 minutes.",
    budgetPaisa: 48_000_000,
    deadline: "2027-02-15",
    deliverables: "Android POS app\nBranch inventory web console\nHead-office sync API",
    requiredSkills: ["Kotlin", "PostgreSQL", "REST APIs"],
    milestones: [
      {
        title: "Discovery & data model",
        amountPaisa: 9_600_000,
        dueDate: "2027-01-05",
        acceptanceCriteria: "Signed-off ERD and offline conflict log schema.",
      },
      {
        title: "POS terminal & offline sync",
        amountPaisa: 16_800_000,
        dueDate: "2027-01-22",
        acceptanceCriteria: "Queued offline sales sync within 5 minutes of reconnect.",
      },
      {
        title: "Inventory transfers",
        amountPaisa: 14_400_000,
        dueDate: "2027-02-05",
        acceptanceCriteria: "Inter-branch stock transfers reconcile to exact unit counts.",
      },
      {
        title: "UAT & handover",
        amountPaisa: 7_200_000,
        dueDate: "2027-02-14",
        acceptanceCriteria: "All 6 branch managers sign off on UAT checklist.",
      },
    ],
    revisionAllowance: 2,
    outOfScope: "Payroll, tax filing, and supplier accounting are excluded.",
    constraints: "Must run on Android 11 tablets with intermittent 4G.",
    targetUsers: "Pharmacy cashiers and branch managers across 6 Lahore locations.",
    acceptanceCriteria: "Zero blocked checkout sales during a 4-hour offline outage test.",
    technicalEnvironment: "Kotlin Android client with PostgreSQL backend.",
    references: "Current CSV inventory exports and receipt layout PDF.",
    dependencies: "Staging VPN credentials supplied by Shifa IT on day one.",
    assumptions: "Existing barcode scanners support USB-OTG HID input.",
    communication: "Weekly Friday demo call plus written milestone sign-off.",
    startWindow: "First week of December 2026.",
    ...overrides,
  };
}

function buildFindings(
  content: PrdContent,
  overrides: Partial<Record<ReadinessItemId, Partial<Cap01Finding>>> = {},
): Cap01Finding[] {
  return READINESS_ITEMS.map((def) => {
    const text = readinessItemText(def.itemKey, content).trim();
    const base: Cap01Finding = text
      ? {
          itemKey: def.itemKey,
          verdict: "clear",
          reason: `${def.label} is clearly specified.`,
          quote: text.split("\n")[0]!,
          suggestedRewrite: null,
        }
      : {
          itemKey: def.itemKey,
          verdict: "missing",
          reason: `${def.label} is not present in the draft.`,
          quote: "",
          suggestedRewrite: null,
        };
    return { ...base, ...overrides[def.itemKey], itemKey: def.itemKey };
  });
}

describe("CAP-01 20-item checklist definition", () => {
  it("defines exactly 20 items with 14 core items first and 6 optional items after", () => {
    expect(READINESS_ITEM_COUNT).toBe(20);
    expect(READINESS_CORE_COUNT).toBe(14);
    expect(READINESS_GATE_MIN_CLEAR).toBe(16);
    expect(READINESS_ITEMS).toHaveLength(20);
    expect(READINESS_ITEM_IDS).toHaveLength(20);

    const core = READINESS_ITEMS.slice(0, 14);
    const optional = READINESS_ITEMS.slice(14);
    expect(core.every((item) => item.core)).toBe(true);
    expect(optional.every((item) => !item.core)).toBe(true);
    expect(READINESS_ITEMS.map((item) => item.number)).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
  });
});

describe("CAP-01 quote verification and code-enforced downgrades", () => {
  it("accepts verbatim quotes modulo whitespace, case, and typographic punctuation", () => {
    expect(
      quoteAppearsIn(
        "  “zero   blocked checkout\nsales”  ",
        "Zero blocked checkout sales during a 4-hour offline outage test.",
      ),
    ).toBe(true);
    expect(quoteAppearsIn("a", "Android POS app")).toBe(false);
    expect(quoteAppearsIn("", "Android POS app")).toBe(false);
  });

  it("downgrades clear or ambiguous verdicts to missing when the quote is fabricated or empty", () => {
    const prd = fullAdoptedPrd();
    const findings = buildFindings(prd, {
      goals: {
        verdict: "clear",
        quote: "Increase online subscription revenue by 300%",
        reason: "Clear revenue goal.",
      },
      outOfScope: {
        verdict: "ambiguous",
        quote: "   ",
        reason: "Could be more specific.",
        suggestedRewrite: "List every excluded integration explicitly.",
      },
      deliverables: {
        verdict: "clear",
        // Unadopted AG-01 chat suggestion that was never saved into the draft (R08).
        quote: "iOS customer loyalty app with push notifications",
        reason: "Mentions mobile apps.",
      },
    });

    const result = verifyCap01QuotesAndScore(prd, findings);
    const byKey = Object.fromEntries(result.items.map((item) => [item.itemKey, item]));

    expect(byKey.goals).toMatchObject({
      status: "missing",
      decidedBy: "rule",
      quote: null,
      rejectedQuote: "Increase online subscription revenue by 300%",
    });
    expect(byKey.outOfScope).toMatchObject({
      status: "missing",
      decidedBy: "rule",
      quote: null,
      rejectedQuote: null,
    });
    expect(byKey.deliverables).toMatchObject({
      status: "missing",
      decidedBy: "rule",
      quote: null,
      rejectedQuote: "iOS customer loyalty app with push notifications",
    });
    expect(result.clearCount).toBe(17);
    expect(result.coreClearCount).toBe(11);
    expect(result.gatePassed).toBe(false);
    expect(result.clarityScore).toBe(85);
  });

  it("rejects quotes copied from another field when evaluating structured PrdContent", () => {
    const prd = fullAdoptedPrd();
    const findings = buildFindings(prd, {
      outOfScope: {
        verdict: "clear",
        // Exact text from `title`, NOT from `outOfScope`.
        quote: "Multi-branch pharmacy POS",
        reason: "Looks clear.",
      },
    });

    const result = verifyCap01QuotesAndScore(prd, findings);
    const outOfScope = result.items.find((item) => item.itemKey === "outOfScope")!;
    expect(outOfScope.status).toBe("missing");
    expect(outOfScope.decidedBy).toBe("rule");
    expect(outOfScope.rejectedQuote).toBe("Multi-branch pharmacy POS");
    expect(result.gatePassed).toBe(false);
  });

  it("supports verifying model findings directly against an adoptedPrdText snapshot string", () => {
    const prd = fullAdoptedPrd();
    const adoptedText = serializeAdoptedPrdText(prd);
    const findings = buildFindings(prd, {
      references: {
        verdict: "clear",
        quote: "Figma prototype at figma.com/unadopted-suggestion",
        reason: "Has Figma link.",
      },
    });

    const result = verifyCap01QuotesAndScore(adoptedText, findings);
    const refs = result.items.find((item) => item.itemKey === "references")!;
    expect(refs.status).toBe("missing");
    expect(refs.decidedBy).toBe("rule");
    expect(result.clearCount).toBe(19);
    expect(result.clarityScore).toBe(95);
    expect(result.gatePassed).toBe(true);
  });

  it("caps milestones at ambiguous when the paisa plan does not balance or a date passes the deadline", () => {
    const prd = fullAdoptedPrd();
    prd.milestones = prd.milestones.map((m, idx) =>
      idx === 3 ? { ...m, amountPaisa: m.amountPaisa! - 100, dueDate: "2027-02-16" } : m,
    );
    const findings = buildFindings(prd);

    const result = verifyCap01QuotesAndScore(prd, findings);
    const milestones = result.items.find((item) => item.itemKey === "milestones")!;
    expect(milestones.status).toBe("ambiguous");
    expect(milestones.decidedBy).toBe("rule");
    expect(milestones.suggestedRewrite).toBeTruthy();
    expect(result.coreClearCount).toBe(13);
    expect(result.gatePassed).toBe(false);
  });
});

describe("CAP-01 clarity score aggregation and publication gate boundary", () => {
  it("computes Math.round(sum(clear: 1, ambiguous: 0.5, missing: 0) * 5) and returns null while pending", () => {
    const prd = fullAdoptedPrd();
    expect(computeClarityScore(pendingReadinessItems(prd))).toBeNull();

    // 15 clear + 1 ambiguous + 4 missing = 15.5 * 5 = 77.5 -> 78
    const oddAmbiguous = buildFindings(prd, {
      technicalEnvironment: {
        verdict: "ambiguous",
        quote: "Kotlin Android client",
        reason: "No minimum OS or database version.",
        suggestedRewrite: "Kotlin 2.0 Android client targeting API 30+ with PostgreSQL 18 backend.",
      },
      references: { verdict: "missing", quote: "", reason: "Missing." },
      dependencies: { verdict: "missing", quote: "", reason: "Missing." },
      assumptions: { verdict: "missing", quote: "", reason: "Missing." },
      communication: { verdict: "missing", quote: "", reason: "Missing." },
    });
    const resOdd = verifyCap01QuotesAndScore(prd, oddAmbiguous);
    expect(resOdd.clearCount).toBe(15);
    expect(resOdd.clarityScore).toBe(78);

    // 16 clear + 4 missing = 16 * 5 = 80
    const sixteenClear = buildFindings(prd, {
      dependencies: { verdict: "missing", quote: "", reason: "Missing." },
      assumptions: { verdict: "missing", quote: "", reason: "Missing." },
      communication: { verdict: "missing", quote: "", reason: "Missing." },
      startWindow: { verdict: "missing", quote: "", reason: "Missing." },
    });
    const res16 = verifyCap01QuotesAndScore(prd, sixteenClear);
    expect(res16.clearCount).toBe(16);
    expect(res16.clarityScore).toBe(80);
  });

  it("enforces the exact gate boundary: 15 clear fails, 16 clear with 14 core passes, 16 clear missing/ambiguous 1 core fails", () => {
    const prd = fullAdoptedPrd();

    // 15 clear (14 core + 1 optional) -> FAILS
    const fifteenClear = verifyCap01QuotesAndScore(
      prd,
      buildFindings(prd, {
        references: { verdict: "missing", quote: "", reason: "Missing." },
        dependencies: { verdict: "missing", quote: "", reason: "Missing." },
        assumptions: { verdict: "missing", quote: "", reason: "Missing." },
        communication: { verdict: "missing", quote: "", reason: "Missing." },
        startWindow: { verdict: "missing", quote: "", reason: "Missing." },
      }),
    );
    expect(fifteenClear.clearCount).toBe(15);
    expect(fifteenClear.coreClearCount).toBe(14);
    expect(fifteenClear.gatePassed).toBe(false);
    expect(fifteenClear.gate.blockers).toContain("TOO_FEW_CLEAR");

    // 16 clear (14 core + 2 optional) -> PASSES
    const sixteenClearAllCore = verifyCap01QuotesAndScore(
      prd,
      buildFindings(prd, {
        dependencies: { verdict: "missing", quote: "", reason: "Missing." },
        assumptions: { verdict: "missing", quote: "", reason: "Missing." },
        communication: { verdict: "missing", quote: "", reason: "Missing." },
        startWindow: { verdict: "missing", quote: "", reason: "Missing." },
      }),
    );
    expect(sixteenClearAllCore.clearCount).toBe(16);
    expect(sixteenClearAllCore.coreClearCount).toBe(14);
    expect(sixteenClearAllCore.gatePassed).toBe(true);
    expect(sixteenClearAllCore.failingCoreItems).toEqual([]);

    // 16 clear (13 core + 3 optional, 1 core missing) -> FAILS
    const sixteenMissingCore = verifyCap01QuotesAndScore(
      prd,
      buildFindings(prd, {
        outOfScope: { verdict: "missing", quote: "", reason: "Missing." },
        assumptions: { verdict: "missing", quote: "", reason: "Missing." },
        communication: { verdict: "missing", quote: "", reason: "Missing." },
        startWindow: { verdict: "missing", quote: "", reason: "Missing." },
      }),
    );
    expect(sixteenMissingCore.clearCount).toBe(16);
    expect(sixteenMissingCore.coreClearCount).toBe(13);
    expect(sixteenMissingCore.gatePassed).toBe(false);
    expect(sixteenMissingCore.failingCoreItems.map((i) => i.itemKey)).toEqual(["outOfScope"]);

    // 16 clear (13 core + 3 optional, 1 core ambiguous) -> FAILS
    const sixteenAmbiguousCore = verifyCap01QuotesAndScore(
      prd,
      buildFindings(prd, {
        successCriteria: {
          verdict: "ambiguous",
          quote: "Zero blocked checkout sales",
          reason: "Needs measurable verification method.",
          suggestedRewrite: "Run a 4-hour airplane-mode test recording 100 checkout sales with 0 errors.",
        },
        assumptions: { verdict: "missing", quote: "", reason: "Missing." },
        communication: { verdict: "missing", quote: "", reason: "Missing." },
        startWindow: { verdict: "missing", quote: "", reason: "Missing." },
      }),
    );
    expect(sixteenAmbiguousCore.clearCount).toBe(16);
    expect(sixteenAmbiguousCore.coreClearCount).toBe(13);
    expect(sixteenAmbiguousCore.gatePassed).toBe(false);
    expect(sixteenAmbiguousCore.failingCoreItems.map((i) => i.itemKey)).toEqual(["successCriteria"]);

    // Pending items -> gate always blocked
    const pendingGate = evaluateReadinessGate(pendingReadinessItems(prd));
    expect(pendingGate.gatePassed).toBe(false);
    expect(pendingGate.blockers).toContain("CHECK_PENDING");
  });
});

describe("CAP-01 scope creep flags, rewrites, and strict Zod schemas", () => {
  it("builds scope creep flags with suggested rewrites for ambiguous items and missing scope boundaries, capping risk at 10", () => {
    const prd = fullAdoptedPrd({ outOfScope: "", revisionAllowance: null });
    const findings = buildFindings(prd, {
      deliverables: {
        verdict: "ambiguous",
        quote: "Android POS app",
        reason: "Does not enumerate core POS screens.",
        suggestedRewrite: "Android POS app covering barcode scan, cash/card receipt print, and offline queue.",
      },
      references: { verdict: "missing", quote: "", reason: "Optional." },
      startWindow: { verdict: "missing", quote: "", reason: "Optional." },
    });

    const result = verifyCap01QuotesAndScore(prd, findings);
    // Deliverables (ambiguous) + outOfScope (missing core boundary) + revisionAllowance (missing core boundary) = 3 flags.
    // Optional references/startWindow do NOT trigger creep flags.
    expect(result.creepFlags.map((flag) => flag.itemKey)).toEqual([
      "deliverables",
      "revisionAllowance",
      "outOfScope",
    ]);
    expect(result.creepFlags.every((flag) => flag.suggestedRewrite.trim().length > 0)).toBe(true);
    expect(result.creepRiskScore).toBe(7.5);
    expect(computeCreepRiskScore(5)).toBe(10);
  });

  it("validates strict flat CAP-01 input/output schemas and rejects duplicates or ambiguous items without rewrites", () => {
    const prd = fullAdoptedPrd();
    const validFindings = buildFindings(prd);
    expect(
      cap01OutputSchema.safeParse({ items: validFindings, confidence: 0.9 }).success,
    ).toBe(true);

    // Extra property rejected
    expect(
      cap01OutputSchema.safeParse({ items: validFindings, confidence: 0.9, extra: true }).success,
    ).toBe(false);

    // Ambiguous without suggestedRewrite rejected
    const missingRewrite = buildFindings(prd, {
      goals: { verdict: "ambiguous", quote: "Give 6 branches", reason: "Vague.", suggestedRewrite: null },
    });
    expect(
      cap01OutputSchema.safeParse({ items: missingRewrite, confidence: 0.85 }).success,
    ).toBe(false);

    // Duplicate itemKey rejected
    const duplicateKey = validFindings.map((item, i) =>
      i === 1 ? { ...item, itemKey: "title" as const } : item,
    );
    expect(
      cap01OutputSchema.safeParse({ items: duplicateKey, confidence: 0.85 }).success,
    ).toBe(false);

    // Input schema accepts valid adopted snapshot and rejects extra keys
    expect(
      cap01InputSchema.safeParse({
        projectId: "proj-1",
        draftRevision: 2,
        prdVersionId: null,
        content: prd,
      }).success,
    ).toBe(true);
    expect(
      cap01InputSchema.safeParse({
        projectId: "proj-1",
        draftRevision: 2,
        content: prd,
        unadoptedSuggestions: ["should be rejected"],
      }).success,
    ).toBe(false);

    const def = getAiFunctionDefinition("CAP-01");
    expect(def).toBeDefined();
    expect(def!.id).toBe("CAP-01");
    const prompt = def!.buildPrompt({ projectId: "proj-1", draftRevision: 0, content: prd });
    expect(prompt).toContain("Multi-branch pharmacy POS");
    expect(prompt).toContain("outOfScope");
    expect(def!.confidenceOf({ items: validFindings, confidence: 0.88 })).toBe(0.88);
  });
});
