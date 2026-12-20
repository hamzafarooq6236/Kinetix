import { describe, expect, it } from "vitest";
import {
  ACTIVATION_CREDIT_GRANT,
  CREDIT_CAP,
  VERIFIED_PROFILE_BONUS,
  buildCreditEventKey,
  computeCappedCreditGrant,
} from "@/server/rules/credits";
import {
  assertCanCreateOrPublishPrd,
  assertEligibleForMatching,
  computeClientOnboardingProgress,
  computeFreelancerOnboardingProgress,
  normalizeTagList,
  validateOptionalPortfolioUrl,
} from "@/server/rules/onboarding";

describe("credits pure rules (Section 3 — Earn-to-Bid Credits)", () => {
  it("locks canonical credit constants (cap 20, activation +10, verified bonus +2)", () => {
    expect(CREDIT_CAP).toBe(20);
    expect(ACTIVATION_CREDIT_GRANT).toBe(10);
    expect(VERIFIED_PROFILE_BONUS).toBe(2);
  });

  it("clamps credit grants so balance never exceeds CREDIT_CAP (20)", () => {
    expect(computeCappedCreditGrant(0, 10)).toEqual({
      grantedAmount: 10,
      nextBalance: 10,
      capped: false,
    });

    expect(computeCappedCreditGrant(15, 10)).toEqual({
      grantedAmount: 5,
      nextBalance: 20,
      capped: true,
    });

    expect(computeCappedCreditGrant(20, 2)).toEqual({
      grantedAmount: 0,
      nextBalance: 20,
      capped: true,
    });

    expect(computeCappedCreditGrant(18, 2)).toEqual({
      grantedAmount: 2,
      nextBalance: 20,
      capped: false,
    });

    expect(computeCappedCreditGrant(10, 0)).toEqual({
      grantedAmount: 0,
      nextBalance: 10,
      capped: false,
    });

    expect(computeCappedCreditGrant(10, -5)).toEqual({
      grantedAmount: 0,
      nextBalance: 10,
      capped: false,
    });
  });

  it("builds deterministic idempotent credit event keys", () => {
    expect(buildCreditEventKey("freelancer-activation", "acc_01")).toBe(
      "freelancer-activation:acc_01",
    );
    expect(buildCreditEventKey("verified-profile-bonus", "acc_01")).toBe(
      "verified-profile-bonus:acc_01",
    );
    expect(() => buildCreditEventKey("", "acc_01")).toThrow();
    expect(() => buildCreditEventKey("freelancer-activation", "   ")).toThrow();
  });
});

describe("client onboarding progress rules (Ticket #7)", () => {
  const baseAccount = {
    displayName: "Hira Saeed",
    emailVerified: false,
    avatarUrl: null as string | null,
    identityStatus: "None" as const,
    status: "Active" as const,
    isAdmin: false,
  };

  it("returns exact 4 Gate Spine steps and tracks Individual vs Organization required fields", () => {
    const initial = computeClientOnboardingProgress(baseAccount, {
      status: "Incomplete",
      classification: "Individual",
      organizationName: null,
      contactName: null,
      contactPhone: null,
      organizationBio: null,
      onboardingStep: 1,
    });

    expect(initial.totalSteps).toBe(4);
    expect(initial.steps.map((s) => s.label)).toEqual([
      "Account & Organization",
      "Contact & Avatar",
      "Verify Email / Optional Identity",
      "Ready to Scope",
    ]);
    expect(initial.completedSteps).toBe(1);
    expect(initial.canActivate).toBe(false);
    expect(initial.missingFields).toContain("contactName");

    // Organization without organizationName fails Step 1 and cannot activate
    const orgIncomplete = computeClientOnboardingProgress(baseAccount, {
      status: "Incomplete",
      classification: "Organization",
      organizationName: "   ",
      contactName: "Hira Saeed",
      contactPhone: null,
      organizationBio: null,
      onboardingStep: 2,
    });
    expect(orgIncomplete.steps[0]?.done).toBe(false);
    expect(orgIncomplete.steps[1]?.done).toBe(true);
    expect(orgIncomplete.canActivate).toBe(false);
    expect(orgIncomplete.missingFields).toContain("organizationName");

    // Organization with required fields complete can activate even before email confirmation (soft gate)
    const orgReady = computeClientOnboardingProgress(baseAccount, {
      status: "Incomplete",
      classification: "Organization",
      organizationName: "Indus Retail Labs",
      contactName: "Hira Saeed",
      contactPhone: "+92-300-5551212",
      organizationBio: "Retail software team in Lahore",
      onboardingStep: 3,
    });
    expect(orgReady.completedSteps).toBe(2);
    expect(orgReady.canActivate).toBe(true);
    expect(orgReady.missingFields).toEqual([]);

    // Active profile + unconfirmed email => 3/4 (step 3 still open)
    const activeUnconfirmed = computeClientOnboardingProgress(baseAccount, {
      status: "Active",
      classification: "Organization",
      organizationName: "Indus Retail Labs",
      contactName: "Hira Saeed",
      contactPhone: null,
      organizationBio: null,
      onboardingStep: 4,
    });
    expect(activeUnconfirmed.completedSteps).toBe(3);
    expect(activeUnconfirmed.steps[2]?.done).toBe(false);
    expect(activeUnconfirmed.steps[3]?.done).toBe(true);

    // Active profile + confirmed email => 4/4
    const fullyComplete = computeClientOnboardingProgress(
      { ...baseAccount, emailVerified: true },
      {
        status: "Active",
        classification: "Organization",
        organizationName: "Indus Retail Labs",
        contactName: "Hira Saeed",
        contactPhone: null,
        organizationBio: null,
        onboardingStep: 4,
      },
    );
    expect(fullyComplete.completedSteps).toBe(4);
    expect(fullyComplete.canActivate).toBe(true);
  });
});

describe("freelancer onboarding progress rules (Ticket #7)", () => {
  const baseAccount = {
    displayName: "Bilal Ahmed",
    emailVerified: false,
    avatarUrl: null as string | null,
    identityStatus: "None" as const,
    status: "Active" as const,
    isAdmin: false,
  };

  it("enforces required lengths/counts/PKR minBudget and computes 4-step Gate Spine progress", () => {
    const empty = computeFreelancerOnboardingProgress(baseAccount, {
      status: "Incomplete",
      headline: "Too short",
      description: "Also way too short",
      skills: [],
      categories: [],
      availability: "Available",
      minBudget: null,
      portfolioUrl: null,
      onboardingStep: 1,
    });

    expect(empty.totalSteps).toBe(4);
    expect(empty.steps.map((s) => s.label)).toEqual([
      "Headline & Bio",
      "Skills, Categories & PKR Rate",
      "Avatar & Availability",
      "Activation & +10 Credits",
    ]);
    expect(empty.completedSteps).toBe(0);
    expect(empty.canActivate).toBe(false);
    expect(empty.missingFields).toEqual(
      expect.arrayContaining([
        "headline",
        "description",
        "skills",
        "categories",
        "minBudget",
      ]),
    );

    // Step 1 satisfied (headline >= 10 chars, description >= 30 chars)
    const step1Done = computeFreelancerOnboardingProgress(baseAccount, {
      status: "Incomplete",
      headline: "Senior Next.js & PostgreSQL Engineer",
      description:
        "I design and ship full-stack TypeScript web platforms, REST APIs, and PostgreSQL data layers.",
      skills: [],
      categories: [],
      availability: "Available",
      minBudget: 0,
      portfolioUrl: null,
      onboardingStep: 2,
    });
    expect(step1Done.completedSteps).toBe(1);
    expect(step1Done.steps[0]?.done).toBe(true);
    expect(step1Done.steps[1]?.done).toBe(false);
    expect(step1Done.canActivate).toBe(false);

    // Step 2 satisfied with Decimal-like minBudget object
    const readyToActivate = computeFreelancerOnboardingProgress(baseAccount, {
      status: "Incomplete",
      headline: "Senior Next.js & PostgreSQL Engineer",
      description:
        "I design and ship full-stack TypeScript web platforms, REST APIs, and PostgreSQL data layers.",
      skills: ["TypeScript", "Next.js", "PostgreSQL"],
      categories: ["Web & Full-Stack"],
      availability: "Limited",
      minBudget: { toString: () => "150000.00" },
      portfolioUrl: "https://bilal.dev",
      onboardingStep: 4,
    });
    expect(readyToActivate.steps[0]?.done).toBe(true);
    expect(readyToActivate.steps[1]?.done).toBe(true);
    expect(readyToActivate.steps[2]?.done).toBe(true);
    expect(readyToActivate.steps[3]?.done).toBe(false);
    expect(readyToActivate.completedSteps).toBe(3);
    expect(readyToActivate.canActivate).toBe(true);

    // Activated freelancer => 4/4
    const active = computeFreelancerOnboardingProgress(
      { ...baseAccount, avatarUrl: "/api/avatars/acc_1" },
      {
        status: "Active",
        headline: "Senior Next.js & PostgreSQL Engineer",
        description:
          "I design and ship full-stack TypeScript web platforms, REST APIs, and PostgreSQL data layers.",
        skills: ["TypeScript", "Next.js"],
        categories: ["Web & Full-Stack"],
        availability: "Available",
        minBudget: "150000.00",
        portfolioUrl: null,
        onboardingStep: 4,
      },
    );
    expect(active.completedSteps).toBe(4);
    expect(active.steps[3]?.done).toBe(true);
  });
});

describe("service-layer eligibility gates (PRD & Matching)", () => {
  it("assertCanCreateOrPublishPrd returns structured failure codes and passes only for Active confirmed Clients", () => {
    expect(
      assertCanCreateOrPublishPrd(
        { status: "Active", isAdmin: true, emailVerified: true },
        { status: "Active" },
      ),
    ).toMatchObject({ allowed: false, code: "ADMIN_NOT_ALLOWED" });

    expect(
      assertCanCreateOrPublishPrd(
        { status: "Suspended", isAdmin: false, emailVerified: true },
        { status: "Active" },
      ),
    ).toMatchObject({ allowed: false, code: "ACCOUNT_RESTRICTED" });

    expect(
      assertCanCreateOrPublishPrd(
        { status: "Active", isAdmin: false, emailVerified: false },
        { status: "Active" },
      ),
    ).toMatchObject({ allowed: false, code: "EMAIL_UNVERIFIED" });

    expect(
      assertCanCreateOrPublishPrd(
        { status: "Active", isAdmin: false, emailVerified: true },
        { status: "Incomplete" },
      ),
    ).toMatchObject({ allowed: false, code: "CLIENT_ONBOARDING_INCOMPLETE" });

    expect(
      assertCanCreateOrPublishPrd(
        { status: "Active", isAdmin: false, emailVerified: true },
        null,
      ),
    ).toMatchObject({ allowed: false, code: "CLIENT_ONBOARDING_INCOMPLETE" });

    expect(
      assertCanCreateOrPublishPrd(
        { status: "Active", isAdmin: false, emailVerified: true },
        { status: "Active" },
      ),
    ).toEqual({ allowed: true });
  });

  it("assertEligibleForMatching enforces Active account, !isAdmin, confirmed email, Active profile, and non-Unavailable status", () => {
    expect(
      assertEligibleForMatching(
        { status: "Active", isAdmin: true, emailVerified: true },
        { status: "Active", availability: "Available" },
      ),
    ).toMatchObject({ allowed: false, code: "ADMIN_NOT_ALLOWED" });

    expect(
      assertEligibleForMatching(
        { status: "Suspended", isAdmin: false, emailVerified: true },
        { status: "Active", availability: "Available" },
      ),
    ).toMatchObject({ allowed: false, code: "ACCOUNT_RESTRICTED" });

    expect(
      assertEligibleForMatching(
        { status: "Active", isAdmin: false, emailVerified: false },
        { status: "Active", availability: "Available" },
      ),
    ).toMatchObject({ allowed: false, code: "EMAIL_UNVERIFIED" });

    expect(
      assertEligibleForMatching(
        { status: "Active", isAdmin: false, emailVerified: true },
        { status: "Incomplete", availability: "Available" },
      ),
    ).toMatchObject({
      allowed: false,
      code: "FREELANCER_ONBOARDING_INCOMPLETE",
    });

    expect(
      assertEligibleForMatching(
        { status: "Active", isAdmin: false, emailVerified: true },
        { status: "Active", availability: "Unavailable" },
      ),
    ).toMatchObject({ allowed: false, code: "FREELANCER_UNAVAILABLE" });

    expect(
      assertEligibleForMatching(
        { status: "Active", isAdmin: false, emailVerified: true },
        { status: "Active", availability: "Limited" },
      ),
    ).toEqual({ allowed: true });

    expect(
      assertEligibleForMatching(
        { status: "Active", isAdmin: false, emailVerified: true },
        { status: "Active", availability: "Available" },
      ),
    ).toEqual({ allowed: true });
  });
});

describe("onboarding input sanitization helpers", () => {
  it("normalizes and deduplicates skill/category lists case-insensitively", () => {
    expect(
      normalizeTagList(["  React ", "react", "Next.js", "", "  Next.js  ", "Node.js"]),
    ).toEqual(["React", "Next.js", "Node.js"]);
  });

  it("validates optional portfolio URLs strictly to http/https", () => {
    expect(validateOptionalPortfolioUrl("")).toBeNull();
    expect(validateOptionalPortfolioUrl(null)).toBeNull();
    expect(validateOptionalPortfolioUrl("https://portfolio.example.pk/work")).toBe(
      "https://portfolio.example.pk/work",
    );
    expect(() => validateOptionalPortfolioUrl("javascript:alert(1)")).toThrow();
    expect(() => validateOptionalPortfolioUrl("not-a-url")).toThrow();
  });
});
