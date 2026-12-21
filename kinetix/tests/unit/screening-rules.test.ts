import { describe, expect, it } from "vitest";
import { AI_FUNCTION_DEFINITIONS } from "@/server/rules/ai-functions";
import { EMPTY_PRD_CONTENT, type PrdContent, checkMilestonePlan } from "@/server/rules/scoping";
import {
  CAP07_DEFAULT_CONFIDENCE_THRESHOLD,
  CAP07_HOLD_RISK_THRESHOLD,
  buildPrdEmbeddingText,
  canVersionSupersedePublished,
  cap07InputSchema,
  cap07OutputSchema,
  evaluateScreeningOutcome,
  runDeterministicPrdChecks,
  validatePublicationPrerequisites,
} from "@/server/rules/screening";

function makeCleanPrd(overrides: Partial<PrdContent> = {}): PrdContent {
  return {
    ...EMPTY_PRD_CONTENT,
    title: "Multi-branch pharmacy POS",
    category: "E-Commerce & POS",
    goals:
      "Give 6 pharmacy branches an offline-first POS terminal that reconciles inventory to head office.",
    targetUsers: "Pharmacy cashiers and branch managers across 6 branches.",
    deliverables: "Android POS app\nBranch inventory web console\nHead-office sync API",
    outOfScope: "Payroll, tax filing, and supplier accounting are excluded.",
    requiredSkills: ["Kotlin", "PostgreSQL"],
    acceptanceCriteria: "Zero blocked checkout sales during a 4-hour offline outage test.",
    budgetPaisa: 48_000_000,
    deadline: "2027-02-15",
    revisionAllowance: 2,
    milestones: [
      {
        title: "Discovery & data model",
        amountPaisa: 18_000_000,
        dueDate: "2027-01-15",
        acceptanceCriteria: "Signed-off ERD and sync schema.",
      },
      {
        title: "POS terminal & UAT handover",
        amountPaisa: 30_000_000,
        dueDate: "2027-02-14",
        acceptanceCriteria: "All 6 branch managers sign off on UAT.",
      },
    ],
    assumptions: "Existing barcode scanners support USB-OTG HID.",
    constraints: "Must run on Android 11 tablets with intermittent 4G.",
    technicalEnvironment: "Kotlin Android client with PostgreSQL 18 backend.",
    dependencies: "Staging VPN credentials provided inside Kinetix workspace.",
    references: "Current CSV inventory exports and receipt layout specification.",
    communication: "Weekly Friday demo call inside Kinetix with written sign-off.",
    startWindow: "First week of January 2027.",
    ...overrides,
  };
}

describe("CAP-07 screening rules — constants and outcome thresholds", () => {
  it("exports exact hold thresholds (risk 70, default confidence 0.85)", () => {
    expect(CAP07_HOLD_RISK_THRESHOLD).toBe(70);
    expect(CAP07_DEFAULT_CONFIDENCE_THRESHOLD).toBe(0.85);
  });

  it("clears when risk is 69, confidence is exactly 0.85, and no deterministic flags fire", () => {
    const result = evaluateScreeningOutcome({
      riskScore: 69,
      confidence: 0.85,
      confidenceThreshold: CAP07_DEFAULT_CONFIDENCE_THRESHOLD,
      deterministicFlags: [],
    });

    expect(result.outcome).toBe("Clear");
    expect(result.heldByRisk).toBe(false);
    expect(result.heldByConfidence).toBe(false);
    expect(result.heldByDeterministic).toBe(false);
    expect(result.reasonCategories).toEqual([]);
  });

  it("holds when risk reaches 70 even with high confidence and no deterministic flags", () => {
    const result = evaluateScreeningOutcome({
      riskScore: 70,
      confidence: 0.96,
      confidenceThreshold: CAP07_DEFAULT_CONFIDENCE_THRESHOLD,
      deterministicFlags: [],
      modelCategories: ["suspicious_scope"],
    });

    expect(result.outcome).toBe("Held");
    expect(result.heldByRisk).toBe(true);
    expect(result.heldByConfidence).toBe(false);
    expect(result.reasonCategories).toContain("HIGH_FRAUD_RISK");
    expect(result.reasonCategories).toContain("SUSPICIOUS_SCOPE");
  });

  it("holds when confidence is 0.849 (< 0.85) even if riskScore is 0", () => {
    const result = evaluateScreeningOutcome({
      riskScore: 0,
      confidence: 0.849,
      confidenceThreshold: CAP07_DEFAULT_CONFIDENCE_THRESHOLD,
      deterministicFlags: [],
    });

    expect(result.outcome).toBe("Held");
    expect(result.heldByRisk).toBe(false);
    expect(result.heldByConfidence).toBe(true);
    expect(result.reasonCategories).toContain("LOW_CONFIDENCE");
  });

  it("honors an admin-configured confidence threshold above or below 0.85", () => {
    const heldAt90 = evaluateScreeningOutcome({
      riskScore: 10,
      confidence: 0.89,
      confidenceThreshold: 0.9,
      deterministicFlags: [],
    });
    expect(heldAt90.outcome).toBe("Held");
    expect(heldAt90.heldByConfidence).toBe(true);

    const clearAt90 = evaluateScreeningOutcome({
      riskScore: 10,
      confidence: 0.9,
      confidenceThreshold: 0.9,
      deterministicFlags: [],
    });
    expect(clearAt90.outcome).toBe("Clear");
  });

  it("holds whenever any deterministic flag fires, regardless of low AI risk and high confidence", () => {
    const flags = runDeterministicPrdChecks(
      makeCleanPrd({ communication: "Email me directly at founder@acme-shop.pk" }),
    );
    const result = evaluateScreeningOutcome({
      riskScore: 5,
      confidence: 0.99,
      confidenceThreshold: 0.85,
      deterministicFlags: flags,
    });

    expect(result.outcome).toBe("Held");
    expect(result.heldByDeterministic).toBe(true);
    expect(result.reasonCategories).toContain("OFF_PLATFORM_CONTACT");
  });
});

describe("runDeterministicPrdChecks", () => {
  it("passes a clean PRD with PKR amounts and ISO dates without false positives", () => {
    const flags = runDeterministicPrdChecks(makeCleanPrd());
    expect(flags).toEqual([]);
  });

  it("detects off-platform email addresses in PRD fields", () => {
    const flags = runDeterministicPrdChecks(
      makeCleanPrd({ references: "Send proposals to hiring.lead@company-example.com" }),
    );
    expect(flags.some((f) => f.code === "OFF_PLATFORM_EMAIL" && f.category === "OFF_PLATFORM_CONTACT")).toBe(
      true,
    );
  });

  it("detects Pakistani and international phone numbers while ignoring ISO dates", () => {
    const pkFlags = runDeterministicPrdChecks(
      makeCleanPrd({ communication: "Call me on +92 300 1234567 for quick updates." }),
    );
    expect(pkFlags.some((f) => f.code === "OFF_PLATFORM_PHONE")).toBe(true);

    const localPkFlags = runDeterministicPrdChecks(
      makeCleanPrd({ goals: "Reach the owner at 0321-9876543 before bidding." }),
    );
    expect(localPkFlags.some((f) => f.code === "OFF_PLATFORM_PHONE")).toBe(true);

    const intlFlags = runDeterministicPrdChecks(
      makeCleanPrd({ dependencies: "Phone +1 (415) 555-0199 for credentials." }),
    );
    expect(intlFlags.some((f) => f.code === "OFF_PLATFORM_PHONE")).toBe(true);
  });

  it("detects WhatsApp and Telegram handles and direct links", () => {
    const waFlags = runDeterministicPrdChecks(
      makeCleanPrd({ communication: "Ping me on WhatsApp at wa.me/923001112233." }),
    );
    expect(waFlags.some((f) => f.code === "OFF_PLATFORM_MESSENGER")).toBe(true);

    const tgFlags = runDeterministicPrdChecks(
      makeCleanPrd({ communication: "Message me on Telegram @shifa_cto directly." }),
    );
    expect(tgFlags.some((f) => f.code === "OFF_PLATFORM_MESSENGER")).toBe(true);
  });

  it("detects off-platform payment evasion (PayPal, Venmo, direct bank transfer, bypassing escrow)", () => {
    const paypalFlags = runDeterministicPrdChecks(
      makeCleanPrd({ constraints: "We will pay via PayPal or Venmo to avoid platform fees." }),
    );
    expect(paypalFlags.some((f) => f.code === "PAYMENT_EVASION" && f.category === "PAYMENT_EVASION")).toBe(
      true,
    );

    const bankFlags = runDeterministicPrdChecks(
      makeCleanPrd({ assumptions: "Milestones settled via direct bank transfer outside Kinetix." }),
    );
    expect(bankFlags.some((f) => f.code === "PAYMENT_EVASION")).toBe(true);
  });

  it("detects prohibited or illicit content signals", () => {
    const flags = runDeterministicPrdChecks(
      makeCleanPrd({
        deliverables: "Build a credential stuffing tool and phishing kit targeting banking portals.",
      }),
    );
    expect(flags.some((f) => f.code === "PROHIBITED_CONTENT" && f.category === "PROHIBITED_CONTENT")).toBe(
      true,
    );
  });

  it("flags duplicate active postings when duplicateActivePosting is true", () => {
    const flags = runDeterministicPrdChecks(makeCleanPrd(), {
      duplicateActivePosting: true,
      duplicateProjectId: "prj_other",
      duplicateVersionNumber: 1,
    });
    expect(
      flags.some((f) => f.code === "DUPLICATE_ACTIVE_POSTING" && f.category === "DUPLICATE_POSTING"),
    ).toBe(true);
  });
});

describe("canVersionSupersedePublished", () => {
  it("allows publishing any valid version when no version is currently published", () => {
    expect(canVersionSupersedePublished({ candidateVersion: 1, currentPublishedVersion: null })).toBe(
      true,
    );
    expect(canVersionSupersedePublished({ candidateVersion: 3, currentPublishedVersion: null })).toBe(
      true,
    );
  });

  it("allows a strictly newer version to supersede an older published version", () => {
    expect(canVersionSupersedePublished({ candidateVersion: 2, currentPublishedVersion: 1 })).toBe(
      true,
    );
  });

  it("forbids an older or equal version from superseding a newer published version (R12)", () => {
    expect(canVersionSupersedePublished({ candidateVersion: 1, currentPublishedVersion: 2 })).toBe(
      false,
    );
    expect(canVersionSupersedePublished({ candidateVersion: 2, currentPublishedVersion: 2 })).toBe(
      false,
    );
    expect(canVersionSupersedePublished({ candidateVersion: 0, currentPublishedVersion: null })).toBe(
      false,
    );
  });
});

describe("validatePublicationPrerequisites", () => {
  const validBase = () => ({
    clientGate: { allowed: true } as const,
    acknowledged: true,
    milestoneCheck: checkMilestonePlan(makeCleanPrd()),
    clarity: {
      status: "Completed" as const,
      stale: false,
      gatePassed: true,
      clearCount: 16,
      coreClearCount: 14,
    },
    budgetRealism: {
      status: "Completed" as const,
      stale: false,
      rating: "Realistic" as const,
    },
  });

  it("passes when all prerequisites are satisfied", () => {
    const check = validatePublicationPrerequisites(validBase());
    expect(check.ok).toBe(true);
    expect(check.failures).toEqual([]);
  });

  it("treats completed non-stale CAP-02 InsufficientSampleData as valid", () => {
    const base = validBase();
    const check = validatePublicationPrerequisites({
      ...base,
      budgetRealism: { status: "Completed", stale: false, rating: "InsufficientSampleData" },
    });
    expect(check.ok).toBe(true);
  });

  it("blocks when client gate is locked or acknowledgment is missing", () => {
    const base = validBase();
    const check = validatePublicationPrerequisites({
      ...base,
      clientGate: {
        allowed: false,
        code: "EMAIL_UNVERIFIED",
        message: "Confirm your email address.",
      },
      acknowledged: false,
    });
    expect(check.ok).toBe(false);
    expect(check.failures.map((f) => f.code)).toEqual([
      "CLIENT_GATE_LOCKED",
      "ACKNOWLEDGMENT_REQUIRED",
    ]);
  });

  it("blocks when milestone sum is off by 1 paisa or a milestone exceeds the project deadline", () => {
    const base = validBase();
    const offByOnePaisa = makeCleanPrd({
      milestones: [
        {
          title: "Phase 1",
          amountPaisa: 18_000_000,
          dueDate: "2027-01-15",
          acceptanceCriteria: "ERD signed off.",
        },
        {
          title: "Phase 2",
          amountPaisa: 29_999_999,
          dueDate: "2027-02-14",
          acceptanceCriteria: "UAT passed.",
        },
      ],
    });
    const sumCheck = validatePublicationPrerequisites({
      ...base,
      milestoneCheck: checkMilestonePlan(offByOnePaisa),
    });
    expect(sumCheck.ok).toBe(false);
    expect(sumCheck.failures.map((f) => f.code)).toContain("MILESTONE_PLAN_INVALID");

    const pastDeadline = makeCleanPrd({
      milestones: [
        {
          title: "Phase 1",
          amountPaisa: 48_000_000,
          dueDate: "2027-02-16",
          acceptanceCriteria: "UAT passed.",
        },
      ],
    });
    const dateCheck = validatePublicationPrerequisites({
      ...base,
      milestoneCheck: checkMilestonePlan(pastDeadline),
    });
    expect(dateCheck.ok).toBe(false);
    expect(dateCheck.failures.map((f) => f.code)).toContain("MILESTONE_PLAN_INVALID");
  });

  it("blocks when CAP-01 is missing, stale, failed, or did not pass the gate", () => {
    const base = validBase();
    for (const clarity of [
      { status: "Unchecked" as const, stale: false, gatePassed: false, clearCount: 0, coreClearCount: 0 },
      { status: "Failed" as const, stale: false, gatePassed: false, clearCount: 0, coreClearCount: 0 },
      { status: "Completed" as const, stale: true, gatePassed: false, clearCount: 18, coreClearCount: 14 },
      { status: "Completed" as const, stale: false, gatePassed: false, clearCount: 15, coreClearCount: 14 },
      { status: "Completed" as const, stale: false, gatePassed: true, clearCount: 16, coreClearCount: 13 },
    ]) {
      const check = validatePublicationPrerequisites({ ...base, clarity });
      expect(check.ok).toBe(false);
    }
  });

  it("blocks when CAP-02 is missing, pending, failed, or stale", () => {
    const base = validBase();
    for (const budgetRealism of [
      { status: "NotChecked" as const, stale: false, rating: null },
      { status: "Pending" as const, stale: false, rating: null },
      { status: "Failed" as const, stale: false, rating: null },
      { status: "Completed" as const, stale: true, rating: "Realistic" as const },
    ]) {
      const check = validatePublicationPrerequisites({ ...base, budgetRealism });
      expect(check.ok).toBe(false);
      expect(check.failures.map((f) => f.code)).toContain("BUDGET_REALISM_MISSING_OR_STALE");
    }
  });
});

describe("CAP-07 definition & strict Zod schemas", () => {
  it("registers CAP-07 in AI_FUNCTION_DEFINITIONS with strict schemas", () => {
    const def = AI_FUNCTION_DEFINITIONS["CAP-07"];
    expect(def).toBeDefined();

    const validInput = {
      projectId: "prj_1",
      prdVersionId: "ver_1",
      prdVersionNumber: 1,
      title: "Pharmacy POS",
      category: "E-Commerce & POS",
      budgetPkr: "PKR 480,000.00",
      deadline: "2027-02-15",
      prdText: buildPrdEmbeddingText(makeCleanPrd()),
      deterministicFlagCodes: [],
    };
    expect(cap07InputSchema.safeParse(validInput).success).toBe(true);
    expect(cap07InputSchema.safeParse({ ...validInput, extra: 1 }).success).toBe(false);

    const validOutput = {
      riskScore: 12,
      confidence: 0.93,
      reasonCategories: [],
      summary: "Project scope is well-structured with no fraud or evasion indicators.",
    };
    expect(cap07OutputSchema.safeParse(validOutput).success).toBe(true);
    expect(cap07OutputSchema.safeParse({ ...validOutput, riskScore: 101 }).success).toBe(false);
    expect(cap07OutputSchema.safeParse({ ...validOutput, extra: true }).success).toBe(false);
    expect(def?.confidenceOf(validOutput)).toBe(0.93);
  });
});
