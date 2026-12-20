export const CLIENT_CLASSIFICATIONS = ["Individual", "Organization"] as const;
export type ClientClassification = (typeof CLIENT_CLASSIFICATIONS)[number];

export const AVAILABILITY_OPTIONS = [
  "Available",
  "Limited",
  "Unavailable",
] as const;
export type AvailabilityValue = (typeof AVAILABILITY_OPTIONS)[number];

export type RoleProfileStatusValue = "Incomplete" | "Active";
export type AccountStatusValue = "Active" | "Suspended";
export type IdentityStatusValue = "None" | "Pending" | "Approved" | "Rejected";
export type MarketplaceRole = "Client" | "Freelancer";

export const FREELANCER_HEADLINE_MIN_LENGTH = 10;
export const FREELANCER_HEADLINE_MAX_LENGTH = 140;
export const FREELANCER_DESCRIPTION_MIN_LENGTH = 30;
export const FREELANCER_DESCRIPTION_MAX_LENGTH = 2000;
export const MAX_SKILLS = 20;
export const MAX_CATEGORIES = 6;

export interface OnboardingCategoryOption {
  id: string;
  label: string;
  medianHint: string;
}

export const ONBOARDING_CATEGORIES: readonly OnboardingCategoryOption[] = [
  { id: "Web & Full-Stack", label: "Web & Full-Stack", medianHint: "PKR 450k median" },
  { id: "Mobile Apps", label: "Mobile Apps", medianHint: "PKR 520k median" },
  { id: "AI & Data", label: "AI & Data", medianHint: "PKR 580k median" },
  { id: "Design & Product", label: "Design & Product", medianHint: "PKR 320k median" },
  { id: "E-Commerce & POS", label: "E-Commerce & POS", medianHint: "PKR 410k median" },
  { id: "FinTech & Payments", label: "FinTech & Payments", medianHint: "PKR 640k median" },
  { id: "Cloud & DevOps", label: "Cloud & DevOps", medianHint: "PKR 390k median" },
  { id: "QA & Security", label: "QA & Security", medianHint: "PKR 280k median" },
] as const;

export const SUGGESTED_SKILLS: readonly string[] = [
  "TypeScript",
  "React",
  "Next.js",
  "Node.js",
  "PostgreSQL",
  "Python",
  "Kotlin",
  "Flutter",
  "Tailwind CSS",
  "Figma",
  "GraphQL",
  "REST APIs",
  "Docker",
  "AWS",
  "Redis",
  "Machine Learning",
  "LLM Integration",
  "Payment Gateways",
  "Offline-first Sync",
  "Automated Testing",
  "Cybersecurity",
  "UI Systems",
] as const;

export interface OnboardingAccountSnapshot {
  displayName: string;
  emailVerified: boolean;
  avatarUrl?: string | null;
  identityStatus?: IdentityStatusValue;
  status?: AccountStatusValue;
  isAdmin?: boolean;
}

export interface ClientProfileSnapshot {
  status: RoleProfileStatusValue;
  classification: string;
  organizationName: string | null;
  contactName: string | null;
  contactPhone?: string | null;
  organizationBio?: string | null;
  onboardingStep?: number;
}

export type DecimalLike = number | string | { toString(): string } | null | undefined;

export interface FreelancerProfileSnapshot {
  status: RoleProfileStatusValue;
  headline: string;
  description: string;
  skills: readonly string[];
  categories: readonly string[];
  availability: AvailabilityValue;
  minBudget: DecimalLike;
  portfolioUrl?: string | null;
  onboardingStep?: number;
}

export interface OnboardingStepState {
  stepNumber: 1 | 2 | 3 | 4;
  id: string;
  label: string;
  detail: string;
  done: boolean;
  optional?: boolean;
}

export interface OnboardingProgress {
  completedSteps: number;
  totalSteps: 4;
  steps: [
    OnboardingStepState,
    OnboardingStepState,
    OnboardingStepState,
    OnboardingStepState,
  ];
  canActivate: boolean;
  missingFields: string[];
}

export type OnboardingRuleErrorCode =
  | "INVALID_CLASSIFICATION"
  | "INVALID_AVAILABILITY"
  | "INVALID_PORTFOLIO_URL"
  | "INVALID_MIN_BUDGET";

export class OnboardingRuleError extends Error {
  readonly code: OnboardingRuleErrorCode;

  constructor(code: OnboardingRuleErrorCode, message: string) {
    super(message);
    this.name = "OnboardingRuleError";
    this.code = code;
  }
}

export type PrdGateFailureCode =
  | "EMAIL_UNVERIFIED"
  | "CLIENT_ONBOARDING_INCOMPLETE"
  | "ACCOUNT_RESTRICTED"
  | "ADMIN_NOT_ALLOWED";

export type MatchingGateFailureCode =
  | "EMAIL_UNVERIFIED"
  | "FREELANCER_ONBOARDING_INCOMPLETE"
  | "FREELANCER_UNAVAILABLE"
  | "ACCOUNT_RESTRICTED"
  | "ADMIN_NOT_ALLOWED";

export type GateCheckResult<TCode extends string> =
  | { allowed: true }
  | { allowed: false; code: TCode; message: string };

export interface GateReasonItem<TCode extends string = string> {
  code: TCode;
  message: string;
}

function cleanText(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ");
}

export function parsePositiveAmount(value: DecimalLike): number | null {
  if (value === null || value === undefined) return null;
  const raw =
    typeof value === "number"
      ? value
      : Number(typeof value === "string" ? value.trim() : value.toString());
  if (!Number.isFinite(raw) || raw <= 0) {
    return null;
  }
  return Math.round(raw * 100) / 100;
}

export function isValidClientClassification(
  value: string,
): value is ClientClassification {
  return (CLIENT_CLASSIFICATIONS as readonly string[]).includes(value);
}

export function isValidAvailability(
  value: string,
): value is AvailabilityValue {
  return (AVAILABILITY_OPTIONS as readonly string[]).includes(value);
}

export function normalizeTagList(
  items: readonly string[],
  maxItems: number = MAX_SKILLS,
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const rawItem of items) {
    const cleaned = cleanText(rawItem);
    if (!cleaned || cleaned.length > 60) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= maxItems) break;
  }

  return result;
}

export function validateOptionalPortfolioUrl(
  raw: string | null | undefined,
): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new OnboardingRuleError(
      "INVALID_PORTFOLIO_URL",
      "Portfolio link must be a valid http or https URL.",
    );
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new OnboardingRuleError(
      "INVALID_PORTFOLIO_URL",
      "Portfolio link must start with http:// or https://.",
    );
  }

  return parsed.toString();
}

/**
 * Computes exact 4-step Gate Spine progress for a Client account.
 * Unconfirmed users may still activate their Client profile (soft gate);
 * Step 3 remains open until email is verified.
 */
export function computeClientOnboardingProgress(
  account: OnboardingAccountSnapshot,
  clientProfile: ClientProfileSnapshot | null | undefined,
): OnboardingProgress {
  const displayName = cleanText(account.displayName);
  const classification = clientProfile?.classification ?? "Individual";
  const organizationName = cleanText(clientProfile?.organizationName);
  const contactName = cleanText(clientProfile?.contactName);
  const isOrganization = classification === "Organization";
  const isActive = clientProfile?.status === "Active";

  const missingFields: string[] = [];

  if (displayName.length < 2 || displayName.length > 80) {
    missingFields.push("displayName");
  }
  if (!isValidClientClassification(classification)) {
    missingFields.push("classification");
  }
  if (isOrganization && organizationName.length < 2) {
    missingFields.push("organizationName");
  }
  if (contactName.length < 2) {
    missingFields.push("contactName");
  }

  const step1Done =
    displayName.length >= 2 &&
    displayName.length <= 80 &&
    isValidClientClassification(classification) &&
    (!isOrganization || organizationName.length >= 2);

  const step2Done = contactName.length >= 2;
  const step3Done = account.emailVerified === true;
  const step4Done = isActive;

  const identityNote =
    account.identityStatus === "Approved"
      ? "Identity approved"
      : account.identityStatus === "Pending"
        ? "Identity pending review"
        : "Identity optional";

  const steps: OnboardingProgress["steps"] = [
    {
      stepNumber: 1,
      id: "account-organization",
      label: "Account & Organization",
      detail: step1Done
        ? isOrganization
          ? organizationName
          : "Individual account"
        : isOrganization
          ? "Add organization name"
          : "Confirm display name & type",
      done: step1Done,
    },
    {
      stepNumber: 2,
      id: "contact-avatar",
      label: "Contact & Avatar",
      detail: step2Done
        ? account.avatarUrl
          ? `${contactName} · Avatar uploaded`
          : contactName
        : "Add primary contact name",
      done: step2Done,
    },
    {
      stepNumber: 3,
      id: "verify-email-identity",
      label: "Verify Email / Optional Identity",
      detail: step3Done
        ? `Email verified · ${identityNote}`
        : `Confirm email · ${identityNote}`,
      done: step3Done,
    },
    {
      stepNumber: 4,
      id: "ready-to-scope",
      label: "Ready to Scope",
      detail: step4Done
        ? account.emailVerified
          ? "Active · Ready for ScopeScribe"
          : "Active · Confirm email to publish"
        : missingFields.length === 0
          ? "Ready to activate Client profile"
          : "Finish required profile fields",
      done: step4Done,
    },
  ];

  const completedSteps = steps.filter((step) => step.done).length;

  return {
    completedSteps,
    totalSteps: 4,
    steps,
    canActivate: missingFields.length === 0,
    missingFields,
  };
}

/**
 * Computes exact 4-step Gate Spine progress for a Freelancer account.
 */
export function computeFreelancerOnboardingProgress(
  account: OnboardingAccountSnapshot,
  freelancerProfile: FreelancerProfileSnapshot | null | undefined,
): OnboardingProgress {
  const headline = cleanText(freelancerProfile?.headline);
  const description = cleanText(freelancerProfile?.description);
  const skills = normalizeTagList(freelancerProfile?.skills ?? [], MAX_SKILLS);
  const categories = normalizeTagList(
    freelancerProfile?.categories ?? [],
    MAX_CATEGORIES,
  );
  const minBudget = parsePositiveAmount(freelancerProfile?.minBudget);
  const availability = freelancerProfile?.availability ?? "Available";
  const onboardingStep = freelancerProfile?.onboardingStep ?? 1;
  const isActive = freelancerProfile?.status === "Active";

  const missingFields: string[] = [];

  if (headline.length < FREELANCER_HEADLINE_MIN_LENGTH) {
    missingFields.push("headline");
  }
  if (description.length < FREELANCER_DESCRIPTION_MIN_LENGTH) {
    missingFields.push("description");
  }
  if (skills.length < 1) {
    missingFields.push("skills");
  }
  if (categories.length < 1) {
    missingFields.push("categories");
  }
  if (minBudget === null) {
    missingFields.push("minBudget");
  }

  const step1Done =
    headline.length >= FREELANCER_HEADLINE_MIN_LENGTH &&
    description.length >= FREELANCER_DESCRIPTION_MIN_LENGTH;

  const step2Done =
    skills.length >= 1 && categories.length >= 1 && minBudget !== null;

  const step3Done =
    isActive ||
    (isValidAvailability(availability) &&
      (onboardingStep >= 4 || Boolean(account.avatarUrl)));

  const step4Done = isActive;

  const steps: OnboardingProgress["steps"] = [
    {
      stepNumber: 1,
      id: "headline-bio",
      label: "Headline & Bio",
      detail: step1Done
        ? "Headline & bio ready"
        : "10+ char headline, 30+ char bio",
      done: step1Done,
    },
    {
      stepNumber: 2,
      id: "skills-categories-rate",
      label: "Skills, Categories & PKR Rate",
      detail: step2Done
        ? `${skills.length} skill${skills.length === 1 ? "" : "s"} · PKR ${minBudget.toLocaleString("en-PK")}+`
        : "Select skills, category & min PKR budget",
      done: step2Done,
    },
    {
      stepNumber: 3,
      id: "avatar-availability",
      label: "Avatar & Availability",
      detail: step3Done
        ? `${availability}${account.avatarUrl ? " · Avatar uploaded" : ""}`
        : `Availability: ${availability} · Avatar optional`,
      done: step3Done,
    },
    {
      stepNumber: 4,
      id: "activation-credits",
      label: "Activation & +10 Credits",
      detail: step4Done
        ? "Active · +10 starting credits granted"
        : missingFields.length === 0
          ? "Ready to activate & claim +10 credits"
          : "Complete steps 1–2 to unlock activation",
      done: step4Done,
    },
  ];

  const completedSteps = steps.filter((step) => step.done).length;

  return {
    completedSteps,
    totalSteps: 4,
    steps,
    canActivate: missingFields.length === 0,
    missingFields,
  };
}

export interface EligibilityAccountInput {
  status: AccountStatusValue;
  isAdmin: boolean;
  emailVerified: boolean;
}

/**
 * Service-layer gate for creating or publishing a PRD (R02 & R03).
 */
export function assertCanCreateOrPublishPrd(
  account: EligibilityAccountInput,
  clientProfile: { status: RoleProfileStatusValue } | null | undefined,
): GateCheckResult<PrdGateFailureCode> {
  if (account.isAdmin) {
    return {
      allowed: false,
      code: "ADMIN_NOT_ALLOWED",
      message: "Admin accounts cannot create or publish marketplace projects.",
    };
  }
  if (account.status !== "Active") {
    return {
      allowed: false,
      code: "ACCOUNT_RESTRICTED",
      message: "Your account is restricted and cannot create or publish PRDs.",
    };
  }
  if (!account.emailVerified) {
    return {
      allowed: false,
      code: "EMAIL_UNVERIFIED",
      message: "Confirm your email address to unlock PRD drafting and publication.",
    };
  }
  if (!clientProfile || clientProfile.status !== "Active") {
    return {
      allowed: false,
      code: "CLIENT_ONBOARDING_INCOMPLETE",
      message: "Complete Client profile setup to unlock PRD drafting and publication.",
    };
  }
  return { allowed: true };
}

/**
 * Returns every currently unmet PRD gate condition (useful for dashboard guidance).
 */
export function getPrdGateReasons(
  account: EligibilityAccountInput,
  clientProfile: { status: RoleProfileStatusValue } | null | undefined,
): GateReasonItem<PrdGateFailureCode>[] {
  const reasons: GateReasonItem<PrdGateFailureCode>[] = [];
  if (account.isAdmin) {
    reasons.push({
      code: "ADMIN_NOT_ALLOWED",
      message: "Admin accounts cannot create or publish marketplace projects.",
    });
    return reasons;
  }
  if (account.status !== "Active") {
    reasons.push({
      code: "ACCOUNT_RESTRICTED",
      message: "Account is suspended or restricted.",
    });
  }
  if (!account.emailVerified) {
    reasons.push({
      code: "EMAIL_UNVERIFIED",
      message: "Confirm your email address via the verification link.",
    });
  }
  if (!clientProfile || clientProfile.status !== "Active") {
    reasons.push({
      code: "CLIENT_ONBOARDING_INCOMPLETE",
      message: "Complete and activate your Client profile setup.",
    });
  }
  return reasons;
}

/**
 * Service-layer gate for Freelancer talent matching eligibility (Section 3 invariants).
 */
export function assertEligibleForMatching(
  account: EligibilityAccountInput,
  freelancerProfile:
    | { status: RoleProfileStatusValue; availability: AvailabilityValue }
    | null
    | undefined,
): GateCheckResult<MatchingGateFailureCode> {
  if (account.isAdmin) {
    return {
      allowed: false,
      code: "ADMIN_NOT_ALLOWED",
      message: "Admin accounts cannot participate in talent matching.",
    };
  }
  if (account.status !== "Active") {
    return {
      allowed: false,
      code: "ACCOUNT_RESTRICTED",
      message: "Your account is restricted and excluded from talent matching.",
    };
  }
  if (!account.emailVerified) {
    return {
      allowed: false,
      code: "EMAIL_UNVERIFIED",
      message: "Confirm your email address to appear in talent matching.",
    };
  }
  if (!freelancerProfile || freelancerProfile.status !== "Active") {
    return {
      allowed: false,
      code: "FREELANCER_ONBOARDING_INCOMPLETE",
      message: "Complete and activate your Freelancer profile to appear in matching.",
    };
  }
  if (freelancerProfile.availability === "Unavailable") {
    return {
      allowed: false,
      code: "FREELANCER_UNAVAILABLE",
      message: "Availability is set to Unavailable. Switch to Available or Limited to appear in matching.",
    };
  }
  return { allowed: true };
}

/**
 * Returns every currently unmet Freelancer matching gate condition.
 */
export function getMatchingGateReasons(
  account: EligibilityAccountInput,
  freelancerProfile:
    | { status: RoleProfileStatusValue; availability: AvailabilityValue }
    | null
    | undefined,
): GateReasonItem<MatchingGateFailureCode>[] {
  const reasons: GateReasonItem<MatchingGateFailureCode>[] = [];
  if (account.isAdmin) {
    reasons.push({
      code: "ADMIN_NOT_ALLOWED",
      message: "Admin accounts cannot participate in talent matching.",
    });
    return reasons;
  }
  if (account.status !== "Active") {
    reasons.push({
      code: "ACCOUNT_RESTRICTED",
      message: "Account is suspended or restricted.",
    });
  }
  if (!account.emailVerified) {
    reasons.push({
      code: "EMAIL_UNVERIFIED",
      message: "Confirm your email address via the verification link.",
    });
  }
  if (!freelancerProfile || freelancerProfile.status !== "Active") {
    reasons.push({
      code: "FREELANCER_ONBOARDING_INCOMPLETE",
      message: "Complete and activate your Freelancer profile setup.",
    });
  }
  if (freelancerProfile?.availability === "Unavailable") {
    reasons.push({
      code: "FREELANCER_UNAVAILABLE",
      message: "Availability is currently paused (Unavailable).",
    });
  }
  return reasons;
}
