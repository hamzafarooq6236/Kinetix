import { describe, expect, it } from "vitest";
import {
  EMPTY_PRD_CONTENT,
  MAX_BUDGET_PAISA,
  type PrdContent,
  type PrdMilestone,
  ScopingRuleError,
  checkMilestonePlan,
  diffLines,
  diffPrdContent,
  formatPaisa,
  isValidIsoDate,
  parsePkrToPaisa,
  parsePrdContent,
  prdContentEquals,
  sumMilestonesPaisa,
  summarizeCanvasSections,
} from "@/server/rules/scoping";

function milestone(overrides: Partial<PrdMilestone> = {}): PrdMilestone {
  return {
    title: "Discovery & data model",
    amountPaisa: 9_600_000,
    dueDate: "2027-01-05",
    acceptanceCriteria: "Signed-off ERD and sync contract.",
    ...overrides,
  };
}

function content(overrides: Partial<PrdContent> = {}): PrdContent {
  return {
    ...EMPTY_PRD_CONTENT,
    title: "Multi-branch pharmacy POS",
    budgetPaisa: 48_000_000,
    deadline: "2027-02-15",
    milestones: [
      milestone(),
      milestone({ title: "POS terminal & offline sync", amountPaisa: 16_800_000, dueDate: "2027-01-22" }),
      milestone({ title: "Inventory transfers", amountPaisa: 14_400_000, dueDate: "2027-02-05" }),
      milestone({ title: "UAT & handover", amountPaisa: 7_200_000, dueDate: "2027-02-14" }),
    ],
    ...overrides,
  };
}

describe("PKR paisa parsing and formatting (integer paisa, no floats)", () => {
  it("parses whole rupees, grouped rupees and up to two decimal places into exact integer paisa", () => {
    expect(parsePkrToPaisa("480000")).toEqual({ ok: true, paisa: 48_000_000 });
    expect(parsePkrToPaisa("480,000")).toEqual({ ok: true, paisa: 48_000_000 });
    expect(parsePkrToPaisa(" 1,234.5 ")).toEqual({ ok: true, paisa: 123_450 });
    expect(parsePkrToPaisa("0.01")).toEqual({ ok: true, paisa: 1 });
    expect(parsePkrToPaisa("0.29")).toEqual({ ok: true, paisa: 29 });
    expect(parsePkrToPaisa("1.10")).toEqual({ ok: true, paisa: 110 });
    expect(parsePkrToPaisa("0")).toEqual({ ok: true, paisa: 0 });
  });

  it("avoids binary floating point drift that Math.round(x * 100) would introduce", () => {
    expect(parsePkrToPaisa("4.35")).toEqual({ ok: true, paisa: 435 });
    expect(parsePkrToPaisa("1.15")).toEqual({ ok: true, paisa: 115 });
    expect(parsePkrToPaisa("8.29")).toEqual({ ok: true, paisa: 829 });
  });

  it("rejects sub-paisa precision, negatives, exponent notation, malformed grouping and over-cap values", () => {
    expect(parsePkrToPaisa("1.005").ok).toBe(false);
    expect(parsePkrToPaisa("-5").ok).toBe(false);
    expect(parsePkrToPaisa("1e5").ok).toBe(false);
    expect(parsePkrToPaisa("12,34").ok).toBe(false);
    expect(parsePkrToPaisa("").ok).toBe(false);
    expect(parsePkrToPaisa("abc").ok).toBe(false);
    expect(parsePkrToPaisa("100000000000").ok).toBe(false);
    const atCap = formatPaisa(MAX_BUDGET_PAISA, { grouping: false });
    expect(parsePkrToPaisa(atCap)).toEqual({ ok: true, paisa: MAX_BUDGET_PAISA });
  });

  it("formats integer paisa as grouped PKR with exactly two decimals", () => {
    expect(formatPaisa(48_000_000)).toBe("480,000.00");
    expect(formatPaisa(123_450)).toBe("1,234.50");
    expect(formatPaisa(1)).toBe("0.01");
    expect(formatPaisa(0)).toBe("0.00");
    expect(formatPaisa(-250)).toBe("-2.50");
    expect(formatPaisa(48_000_000, { grouping: false })).toBe("480000.00");
  });

  it("round-trips every formatted value back to the same paisa", () => {
    for (const paisa of [0, 1, 99, 100, 101, 123_456_789, MAX_BUDGET_PAISA]) {
      expect(parsePkrToPaisa(formatPaisa(paisa))).toEqual({ ok: true, paisa });
    }
  });
});

describe("milestone paisa sum rule", () => {
  it("sums only present integer milestone amounts", () => {
    expect(sumMilestonesPaisa(content().milestones)).toBe(48_000_000);
    expect(
      sumMilestonesPaisa([milestone({ amountPaisa: null }), milestone({ amountPaisa: 5 })]),
    ).toBe(5);
    expect(sumMilestonesPaisa([])).toBe(0);
  });

  it("passes when milestones sum exactly to the budget and every date is on or before the deadline", () => {
    const check = checkMilestonePlan(content());
    expect(check.ok).toBe(true);
    expect(check.issues).toEqual([]);
    expect(check.sumPaisa).toBe(48_000_000);
    expect(check.budgetPaisa).toBe(48_000_000);
    expect(check.differencePaisa).toBe(0);
  });

  it("fails on a single paisa short of the budget and reports the exact remaining difference", () => {
    const plan = content();
    plan.milestones[3] = milestone({ amountPaisa: 7_199_999, dueDate: "2027-02-14" });
    const check = checkMilestonePlan(plan);
    expect(check.ok).toBe(false);
    expect(check.differencePaisa).toBe(1);
    expect(check.issues.map((issue) => issue.code)).toEqual(["SUM_MISMATCH"]);
  });

  it("fails on a single paisa over the budget with a negative difference", () => {
    const plan = content();
    plan.milestones[3] = milestone({ amountPaisa: 7_200_001, dueDate: "2027-02-14" });
    const check = checkMilestonePlan(plan);
    expect(check.ok).toBe(false);
    expect(check.differencePaisa).toBe(-1);
    expect(check.issues[0]?.code).toBe("SUM_MISMATCH");
  });

  it("is exact where float arithmetic is not (0.10 + 0.20 PKR)", () => {
    const plan = content({
      budgetPaisa: 30,
      milestones: [
        milestone({ amountPaisa: 10, dueDate: "2027-01-01" }),
        milestone({ amountPaisa: 20, dueDate: "2027-01-02" }),
      ],
    });
    expect(checkMilestonePlan(plan).ok).toBe(true);
  });

  it("requires a budget, at least one milestone, and positive amounts", () => {
    expect(
      checkMilestonePlan(content({ budgetPaisa: null })).issues.map((i) => i.code),
    ).toContain("BUDGET_MISSING");
    expect(
      checkMilestonePlan(content({ budgetPaisa: 0 })).issues.map((i) => i.code),
    ).toContain("BUDGET_MISSING");
    expect(
      checkMilestonePlan(content({ milestones: [] })).issues.map((i) => i.code),
    ).toEqual(["NO_MILESTONES"]);

    const zeroAmount = content();
    zeroAmount.milestones[0] = milestone({ amountPaisa: 0 });
    expect(checkMilestonePlan(zeroAmount).issues).toContainEqual(
      expect.objectContaining({ code: "MILESTONE_AMOUNT_NOT_POSITIVE", milestoneIndex: 0 }),
    );

    const missingAmount = content();
    missingAmount.milestones[1] = milestone({ amountPaisa: null });
    expect(checkMilestonePlan(missingAmount).issues).toContainEqual(
      expect.objectContaining({ code: "MILESTONE_AMOUNT_MISSING", milestoneIndex: 1 }),
    );
  });

  it("requires every milestone to have a title", () => {
    const plan = content();
    plan.milestones[2] = milestone({ title: "   ", amountPaisa: 14_400_000 });
    expect(checkMilestonePlan(plan).issues).toContainEqual(
      expect.objectContaining({ code: "MILESTONE_TITLE_MISSING", milestoneIndex: 2 }),
    );
  });
});

describe("milestone deadline rule", () => {
  it("accepts a milestone due exactly on the deadline (on or before)", () => {
    const plan = content();
    plan.milestones[3] = milestone({ amountPaisa: 7_200_000, dueDate: "2027-02-15" });
    expect(checkMilestonePlan(plan).ok).toBe(true);
  });

  it("rejects a milestone due one day after the deadline", () => {
    const plan = content();
    plan.milestones[3] = milestone({ amountPaisa: 7_200_000, dueDate: "2027-02-16" });
    const check = checkMilestonePlan(plan);
    expect(check.ok).toBe(false);
    expect(check.issues).toEqual([
      expect.objectContaining({ code: "MILESTONE_DATE_AFTER_DEADLINE", milestoneIndex: 3 }),
    ]);
  });

  it("compares calendar dates across month and year boundaries", () => {
    const plan = content({ deadline: "2026-12-31" });
    plan.milestones = [
      milestone({ amountPaisa: 24_000_000, dueDate: "2026-12-31" }),
      milestone({ amountPaisa: 24_000_000, dueDate: "2027-01-01" }),
    ];
    const check = checkMilestonePlan(plan);
    expect(check.issues.map((i) => [i.code, i.milestoneIndex])).toEqual([
      ["MILESTONE_DATE_AFTER_DEADLINE", 1],
    ]);
  });

  it("requires a deadline and a due date on each milestone", () => {
    expect(
      checkMilestonePlan(content({ deadline: null })).issues.map((i) => i.code),
    ).toContain("DEADLINE_MISSING");
    const plan = content();
    plan.milestones[0] = milestone({ dueDate: null });
    expect(checkMilestonePlan(plan).issues).toContainEqual(
      expect.objectContaining({ code: "MILESTONE_DATE_MISSING", milestoneIndex: 0 }),
    );
  });

  it("validates real calendar dates in YYYY-MM-DD form", () => {
    expect(isValidIsoDate("2027-02-28")).toBe(true);
    expect(isValidIsoDate("2028-02-29")).toBe(true);
    expect(isValidIsoDate("2027-02-29")).toBe(false);
    expect(isValidIsoDate("2027-13-01")).toBe(false);
    expect(isValidIsoDate("27-02-01")).toBe(false);
    expect(isValidIsoDate("2027-2-1")).toBe(false);
  });
});

describe("PRD content parsing", () => {
  it("accepts an empty draft and normalises the title, skills and line endings", () => {
    const parsed = parsePrdContent({
      ...EMPTY_PRD_CONTENT,
      title: "  Pharmacy   POS  ",
      requiredSkills: ["React", " react ", "Kotlin"],
      goals: "Line one\r\nLine two  ",
    });
    expect(parsed.title).toBe("Pharmacy POS");
    expect(parsed.requiredSkills).toEqual(["React", "Kotlin"]);
    expect(parsed.goals).toBe("Line one\nLine two");
    expect(parsePrdContent(EMPTY_PRD_CONTENT)).toEqual(EMPTY_PRD_CONTENT);
  });

  it("rejects floats as paisa, unknown keys, unsupported categories and impossible dates", () => {
    expect(() => parsePrdContent({ ...EMPTY_PRD_CONTENT, budgetPaisa: 100.5 })).toThrow(ScopingRuleError);
    expect(() => parsePrdContent({ ...EMPTY_PRD_CONTENT, budgetPaisa: -1 })).toThrow(ScopingRuleError);
    expect(() => parsePrdContent({ ...EMPTY_PRD_CONTENT, budgetPaisa: MAX_BUDGET_PAISA + 1 })).toThrow(ScopingRuleError);
    expect(() => parsePrdContent({ ...EMPTY_PRD_CONTENT, ownerId: "spoof" })).toThrow(ScopingRuleError);
    expect(() => parsePrdContent({ ...EMPTY_PRD_CONTENT, category: "Crypto mining" })).toThrow(ScopingRuleError);
    expect(() => parsePrdContent({ ...EMPTY_PRD_CONTENT, deadline: "2027-02-30" })).toThrow(ScopingRuleError);
    expect(() =>
      parsePrdContent({
        ...EMPTY_PRD_CONTENT,
        milestones: [{ ...milestone(), amountPaisa: 12.5 }],
      }),
    ).toThrow(ScopingRuleError);
  });

  it("compares content by value regardless of key order", () => {
    const a = content();
    const { milestones, ...rest } = a;
    const b = JSON.parse(JSON.stringify({ milestones, ...rest })) as PrdContent;
    expect(prdContentEquals(a, b)).toBe(true);
    expect(prdContentEquals(a, { ...a, goals: "changed" })).toBe(false);
  });
});

describe("PRD version diff", () => {
  it("produces a line-level diff with added, removed and unchanged lines", () => {
    expect(diffLines("a\nb\nc", "a\nc\nd")).toEqual([
      { kind: "same", text: "a" },
      { kind: "removed", text: "b" },
      { kind: "same", text: "c" },
      { kind: "added", text: "d" },
    ]);
    expect(diffLines("", "x")).toEqual([{ kind: "added", text: "x" }]);
  });

  it("reports only changed fields between v1 and v2, including budget and milestones", () => {
    const v1 = content({ goals: "Sell offline.\nSync stock." });
    const v2 = content({
      goals: "Sell offline.\nSync stock within 5 minutes.",
      budgetPaisa: 50_000_000,
    });
    v2.milestones = [
      ...v2.milestones,
      milestone({ title: "Hypercare", amountPaisa: 2_000_000, dueDate: "2027-02-15" }),
    ];

    const diff = diffPrdContent(v1, v2);
    expect(diff.unchanged).toBe(false);
    expect(diff.changes.map((change) => change.field)).toEqual([
      "goals",
      "budgetPaisa",
      "milestones",
    ]);

    const goals = diff.changes.find((change) => change.field === "goals");
    expect(goals?.kind).toBe("lines");
    if (goals?.kind === "lines") {
      expect(goals.ops).toEqual([
        { kind: "same", text: "Sell offline." },
        { kind: "removed", text: "Sync stock." },
        { kind: "added", text: "Sync stock within 5 minutes." },
      ]);
    }

    const budget = diff.changes.find((change) => change.field === "budgetPaisa");
    expect(budget).toMatchObject({
      kind: "value",
      before: "PKR 480,000.00",
      after: "PKR 500,000.00",
    });

    const milestones = diff.changes.find((change) => change.field === "milestones");
    expect(milestones?.kind).toBe("lines");
    if (milestones?.kind === "lines") {
      expect(milestones.ops.filter((op) => op.kind === "added")).toHaveLength(1);
      expect(milestones.ops.filter((op) => op.kind === "removed")).toHaveLength(0);
    }
  });

  it("reports no changes for identical versions", () => {
    const diff = diffPrdContent(content(), content());
    expect(diff.unchanged).toBe(true);
    expect(diff.changes).toEqual([]);
  });
});

describe("canvas section summary (spine)", () => {
  it("marks each canvas section done only when all of its fields are filled and the milestone plan checks out", () => {
    const empty = summarizeCanvasSections(EMPTY_PRD_CONTENT);
    expect(empty.map((section) => section.done)).toEqual([false, false, false, false, false]);

    const full = summarizeCanvasSections(
      content({
        category: "E-Commerce & POS",
        goals: "g",
        targetUsers: "t",
        deliverables: "d",
        outOfScope: "o",
        requiredSkills: ["Kotlin"],
        acceptanceCriteria: "a",
        revisionAllowance: 2,
        assumptions: "x",
        constraints: "x",
        technicalEnvironment: "x",
        dependencies: "x",
        references: "x",
        communication: "x",
        startWindow: "x",
      }),
    );
    expect(full.map((section) => section.done)).toEqual([true, true, true, true, true]);

    const brokenPlan = content({ budgetPaisa: 1, revisionAllowance: 2 });
    const budgetSection = summarizeCanvasSections(brokenPlan).find((s) => s.id === "budget");
    expect(budgetSection?.done).toBe(false);
  });
});
