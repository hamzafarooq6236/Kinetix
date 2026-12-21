import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type {
  AccountStatus,
  Availability,
  IdentityStatus,
  Role,
  RoleProfileStatus,
} from "@/generated/prisma/client";
import { AUDIT_ACTIONS, recordAuditEvent } from "@/server/audit-service";
import {
  getCreditBalance,
  grantCreditsIdempotent,
  listCreditEvents,
} from "@/server/credit-service";
import { requestProfileEmbeddingRefresh } from "@/server/embedding-service";
import { db } from "@/server/infra/db";
import { AuthRuleError, validateDisplayName } from "@/server/rules/auth";
import {
  ACTIVATION_CREDIT_GRANT,
  VERIFIED_PROFILE_BONUS,
  buildCreditEventKey,
} from "@/server/rules/credits";
import {
  canStartSecondRole,
  getAvailableActiveRoles,
  resolveInactiveSecondRole,
} from "@/server/rules/passport";
import {
  type AvailabilityValue,
  type ClientClassification,
  type GateCheckResult,
  type GateReasonItem,
  MAX_CATEGORIES,
  MAX_SKILLS,
  type MarketplaceRole,
  type MatchingGateFailureCode,
  type OnboardingProgress,
  OnboardingRuleError,
  type PrdGateFailureCode,
  assertCanCreateOrPublishPrd,
  assertEligibleForMatching,
  computeClientOnboardingProgress,
  computeFreelancerOnboardingProgress,
  getMatchingGateReasons,
  getPrdGateReasons,
  isValidAvailability,
  isValidClientClassification,
  normalizeTagList,
  parsePositiveAmount,
  validateOptionalPortfolioUrl,
} from "@/server/rules/onboarding";

export type OnboardingServiceErrorCode =
  | "ACCOUNT_NOT_FOUND"
  | "ACCOUNT_RESTRICTED"
  | "ADMIN_NOT_ALLOWED"
  | "INVALID_ROLE"
  | "INVALID_INPUT"
  | "ONBOARDING_INCOMPLETE";

export class OnboardingServiceError extends Error {
  readonly code: OnboardingServiceErrorCode;
  readonly status: number;
  readonly missingFields?: string[];

  constructor(
    code: OnboardingServiceErrorCode,
    status: number,
    message: string,
    opts?: { missingFields?: string[] },
  ) {
    super(message);
    this.name = "OnboardingServiceError";
    this.code = code;
    this.status = status;
    this.missingFields = opts?.missingFields;
  }
}

export interface ClientDraftInput {
  displayName?: string;
  timezone?: string;
  classification?: ClientClassification | string;
  organizationName?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  organizationBio?: string | null;
  onboardingStep?: number;
}

export interface FreelancerDraftInput {
  displayName?: string;
  timezone?: string;
  headline?: string;
  description?: string;
  skills?: string[];
  categories?: string[];
  availability?: AvailabilityValue | string;
  minBudget?: number | string | null;
  portfolioUrl?: string | null;
  onboardingStep?: number;
}

export type OnboardingDraftInput = ClientDraftInput | FreelancerDraftInput;

export interface ClientProfileDto {
  status: RoleProfileStatus;
  activatedAt: string | null;
  classification: string;
  organizationName: string | null;
  contactName: string | null;
  contactPhone: string | null;
  organizationBio: string | null;
  onboardingStep: number;
  updatedAt: string;
}

export interface FreelancerProfileDto {
  status: RoleProfileStatus;
  activatedAt: string | null;
  headline: string;
  description: string;
  skills: string[];
  categories: string[];
  availability: Availability;
  minBudget: number | null;
  portfolioUrl: string | null;
  onboardingStep: number;
  updatedAt: string;
}

export interface OnboardingStateResult {
  role: MarketplaceRole;
  profileStatus: RoleProfileStatus;
  isSecondRoleOnboarding: boolean;
  account: {
    id: string;
    email: string;
    displayName: string;
    avatarUrl: string | null;
    timezone: string;
    emailVerified: boolean;
    identityStatus: IdentityStatus;
    status: AccountStatus;
    activeRole: Role | null;
  };
  clientProfile: ClientProfileDto | null;
  freelancerProfile: FreelancerProfileDto | null;
  progress: OnboardingProgress;
  creditBalance: number;
  prdGate: GateCheckResult<PrdGateFailureCode>;
  matchingGate: GateCheckResult<MatchingGateFailureCode>;
}

export interface CompleteOnboardingResult {
  activated: true;
  alreadyActive: boolean;
  role: MarketplaceRole;
  profileStatus: RoleProfileStatus;
  creditsGranted: number;
  creditBalance: number;
  progress: OnboardingProgress;
}

export interface DashboardActivityItem {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
}

export interface DashboardGateState {
  account: {
    id: string;
    email: string;
    displayName: string;
    avatarUrl: string | null;
    timezone: string;
    emailVerified: boolean;
    emailConfirmedAt: string | null;
    status: AccountStatus;
    identityStatus: IdentityStatus;
    isAdmin: boolean;
    activeRole: Role | null;
  };
  activeMarketplaceRole: MarketplaceRole | null;
  activeRoles: MarketplaceRole[];
  clientProfileStatus: RoleProfileStatus | null;
  freelancerProfileStatus: RoleProfileStatus | null;
  inactiveSecondRole: MarketplaceRole | null;
  roleStatus: RoleProfileStatus | null;
  progress: OnboardingProgress;
  creditBalance: number;
  prdGate: GateCheckResult<PrdGateFailureCode>;
  matchingGate: GateCheckResult<MatchingGateFailureCode>;
  lockedReasons: GateReasonItem[];
  activity: DashboardActivityItem[];
}

function clampStep(step: number | undefined): number | undefined {
  if (step === undefined || !Number.isFinite(step)) return undefined;
  return Math.max(1, Math.min(4, Math.floor(step)));
}

function normalizeOptionalString(
  value: string | null | undefined,
  maxLength: number,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

function normalizeRequiredString(
  value: string | undefined,
  maxLength: number,
): string | undefined {
  if (value === undefined) return undefined;
  return value.trim().slice(0, maxLength);
}

function assertMarketplaceRole(role: string): MarketplaceRole {
  if (role === "Client" || role === "Freelancer") {
    return role;
  }
  throw new OnboardingServiceError(
    "INVALID_ROLE",
    400,
    "Onboarding role must be Client or Freelancer.",
  );
}

function toClientDto(row: {
  status: RoleProfileStatus;
  activatedAt: Date | null;
  classification: string;
  organizationName: string | null;
  contactName: string | null;
  contactPhone: string | null;
  organizationBio: string | null;
  onboardingStep: number;
  updatedAt: Date;
}): ClientProfileDto {
  return {
    status: row.status,
    activatedAt: row.activatedAt ? row.activatedAt.toISOString() : null,
    classification: row.classification,
    organizationName: row.organizationName,
    contactName: row.contactName,
    contactPhone: row.contactPhone,
    organizationBio: row.organizationBio,
    onboardingStep: row.onboardingStep,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toFreelancerDto(row: {
  status: RoleProfileStatus;
  activatedAt: Date | null;
  headline: string;
  description: string;
  skills: string[];
  categories: string[];
  availability: Availability;
  minBudget: Prisma.Decimal | null;
  portfolioUrl: string | null;
  onboardingStep: number;
  updatedAt: Date;
}): FreelancerProfileDto {
  return {
    status: row.status,
    activatedAt: row.activatedAt ? row.activatedAt.toISOString() : null,
    headline: row.headline,
    description: row.description,
    skills: row.skills,
    categories: row.categories,
    availability: row.availability,
    minBudget: row.minBudget !== null ? Number(row.minBudget.toString()) : null,
    portfolioUrl: row.portfolioUrl,
    onboardingStep: row.onboardingStep,
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function applyDraftUpdateInTx(
  tx: Prisma.TransactionClient,
  accountId: string,
  role: MarketplaceRole,
  rawStepData: OnboardingDraftInput,
): Promise<void> {
  const accountUpdates: Prisma.AccountUpdateInput = {};

  if (
    typeof rawStepData.displayName === "string" &&
    rawStepData.displayName.trim().length > 0
  ) {
    try {
      accountUpdates.displayName = validateDisplayName(rawStepData.displayName);
    } catch (error) {
      if (error instanceof AuthRuleError) {
        throw new OnboardingServiceError("INVALID_INPUT", 400, error.message);
      }
      throw error;
    }
  }

  if (
    typeof rawStepData.timezone === "string" &&
    rawStepData.timezone.trim().length > 0
  ) {
    const tz = rawStepData.timezone.trim();
    if (tz.length < 2 || tz.length > 64) {
      throw new OnboardingServiceError(
        "INVALID_INPUT",
        400,
        "Timezone must be between 2 and 64 characters.",
      );
    }
    accountUpdates.timezone = tz;
  }

  if (Object.keys(accountUpdates).length > 0) {
    await tx.account.update({
      where: { id: accountId },
      data: accountUpdates,
    });
  }

  if (role === "Client") {
    const data = rawStepData as ClientDraftInput;
    const step = clampStep(data.onboardingStep);

    let classification: string | undefined;
    if (data.classification !== undefined) {
      if (!isValidClientClassification(data.classification)) {
        throw new OnboardingServiceError(
          "INVALID_INPUT",
          400,
          "Client classification must be Individual or Organization.",
        );
      }
      classification = data.classification;
    }

    const organizationName = normalizeOptionalString(data.organizationName, 120);
    const contactName = normalizeOptionalString(data.contactName, 80);
    const contactPhone = normalizeOptionalString(data.contactPhone, 40);
    const organizationBio = normalizeOptionalString(data.organizationBio, 1000);

    await tx.clientProfile.upsert({
      where: { accountId },
      create: {
        accountId,
        status: "Incomplete",
        classification: classification ?? "Individual",
        organizationName: organizationName ?? null,
        contactName: contactName ?? null,
        contactPhone: contactPhone ?? null,
        organizationBio: organizationBio ?? null,
        onboardingStep: step ?? 1,
      },
      update: {
        ...(classification !== undefined ? { classification } : {}),
        ...(organizationName !== undefined ? { organizationName } : {}),
        ...(contactName !== undefined ? { contactName } : {}),
        ...(contactPhone !== undefined ? { contactPhone } : {}),
        ...(organizationBio !== undefined ? { organizationBio } : {}),
        ...(step !== undefined ? { onboardingStep: step } : {}),
      },
    });
    return;
  }

  // Freelancer
  const data = rawStepData as FreelancerDraftInput;
  const step = clampStep(data.onboardingStep);

  let availability: Availability | undefined;
  if (data.availability !== undefined) {
    if (!isValidAvailability(data.availability)) {
      throw new OnboardingServiceError(
        "INVALID_INPUT",
        400,
        "Availability must be Available, Limited, or Unavailable.",
      );
    }
    availability = data.availability;
  }

  let minBudgetDecimal: Prisma.Decimal | null | undefined;
  if (data.minBudget !== undefined) {
    if (
      data.minBudget === null ||
      (typeof data.minBudget === "string" && data.minBudget.trim() === "")
    ) {
      minBudgetDecimal = null;
    } else {
      const parsed = parsePositiveAmount(data.minBudget);
      if (parsed === null || parsed > 999_999_999.99) {
        throw new OnboardingServiceError(
          "INVALID_INPUT",
          400,
          "Minimum project budget must be a positive PKR amount.",
        );
      }
      minBudgetDecimal = new Prisma.Decimal(parsed.toFixed(2));
    }
  }

  let portfolioUrl: string | null | undefined;
  if (data.portfolioUrl !== undefined) {
    try {
      portfolioUrl = validateOptionalPortfolioUrl(data.portfolioUrl);
    } catch (error) {
      if (error instanceof OnboardingRuleError) {
        throw new OnboardingServiceError("INVALID_INPUT", 400, error.message);
      }
      throw error;
    }
  }

  const headline = normalizeRequiredString(data.headline, 140);
  const description = normalizeRequiredString(data.description, 2000);
  const skills =
    data.skills !== undefined
      ? normalizeTagList(data.skills, MAX_SKILLS)
      : undefined;
  const categories =
    data.categories !== undefined
      ? normalizeTagList(data.categories, MAX_CATEGORIES)
      : undefined;

  await tx.freelancerProfile.upsert({
    where: { accountId },
    create: {
      accountId,
      status: "Incomplete",
      headline: headline ?? "",
      description: description ?? "",
      skills: skills ?? [],
      categories: categories ?? [],
      availability: availability ?? "Available",
      minBudget: minBudgetDecimal ?? null,
      portfolioUrl: portfolioUrl ?? null,
      onboardingStep: step ?? 1,
    },
    update: {
      ...(headline !== undefined ? { headline } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(skills !== undefined ? { skills } : {}),
      ...(categories !== undefined ? { categories } : {}),
      ...(availability !== undefined ? { availability } : {}),
      ...(minBudgetDecimal !== undefined ? { minBudget: minBudgetDecimal } : {}),
      ...(portfolioUrl !== undefined ? { portfolioUrl } : {}),
      ...(step !== undefined ? { onboardingStep: step } : {}),
    },
  });
}

function buildOnboardingStateFromRow(
  row: {
    id: string;
    email: string;
    displayName: string;
    avatarUrl: string | null;
    timezone: string;
    emailVerified: boolean;
    identityStatus: IdentityStatus;
    status: AccountStatus;
    isAdmin: boolean;
    activeRole: Role | null;
    clientProfile: {
      status: RoleProfileStatus;
      activatedAt: Date | null;
      classification: string;
      organizationName: string | null;
      contactName: string | null;
      contactPhone: string | null;
      organizationBio: string | null;
      onboardingStep: number;
      updatedAt: Date;
    } | null;
    freelancerProfile: {
      status: RoleProfileStatus;
      activatedAt: Date | null;
      headline: string;
      description: string;
      skills: string[];
      categories: string[];
      availability: Availability;
      minBudget: Prisma.Decimal | null;
      portfolioUrl: string | null;
      onboardingStep: number;
      updatedAt: Date;
    } | null;
  },
  role: MarketplaceRole,
  creditBalance: number,
): OnboardingStateResult {
  const progress =
    role === "Client"
      ? computeClientOnboardingProgress(row, row.clientProfile)
      : computeFreelancerOnboardingProgress(row, row.freelancerProfile);

  const profileStatus: RoleProfileStatus =
    role === "Client"
      ? (row.clientProfile?.status ?? "Incomplete")
      : (row.freelancerProfile?.status ?? "Incomplete");

  const otherRoleActive =
    role === "Client"
      ? row.freelancerProfile?.status === "Active"
      : row.clientProfile?.status === "Active";
  const isSecondRoleOnboarding =
    profileStatus !== "Active" &&
    (otherRoleActive || (row.activeRole !== null && row.activeRole !== role));

  return {
    role,
    profileStatus,
    isSecondRoleOnboarding,
    account: {
      id: row.id,
      email: row.email,
      displayName: row.displayName,
      avatarUrl: row.avatarUrl,
      timezone: row.timezone,
      emailVerified: row.emailVerified,
      identityStatus: row.identityStatus,
      status: row.status,
      activeRole: row.activeRole,
    },
    clientProfile: row.clientProfile ? toClientDto(row.clientProfile) : null,
    freelancerProfile: row.freelancerProfile
      ? toFreelancerDto(row.freelancerProfile)
      : null,
    progress,
    creditBalance,
    prdGate: assertCanCreateOrPublishPrd(row, row.clientProfile),
    matchingGate: assertEligibleForMatching(row, row.freelancerProfile),
  };
}

/**
 * Loads the account's live onboarding draft state and 4-step Gate Spine progress.
 * When targeting a second marketplace role whose profile row does not yet exist, lazily creates
 * an `Incomplete` RoleProfile row WITHOUT disturbing `Account.activeRole`.
 */
export async function getOnboardingState(
  accountId: string,
  requestedRole?: string,
): Promise<OnboardingStateResult> {
  const account = await db.account.findUnique({
    where: { id: accountId },
    include: {
      clientProfile: true,
      freelancerProfile: true,
    },
  });

  if (!account) {
    throw new OnboardingServiceError(
      "ACCOUNT_NOT_FOUND",
      404,
      "Account not found.",
    );
  }
  if (account.isAdmin) {
    throw new OnboardingServiceError(
      "ADMIN_NOT_ALLOWED",
      403,
      "Admin accounts do not participate in marketplace onboarding.",
    );
  }
  if (account.status !== "Active") {
    throw new OnboardingServiceError(
      "ACCOUNT_RESTRICTED",
      403,
      "This account is currently suspended.",
    );
  }

  const role: MarketplaceRole = requestedRole
    ? assertMarketplaceRole(requestedRole)
    : account.activeRole === "Freelancer"
      ? "Freelancer"
      : "Client";

  if (!canStartSecondRole(account, role)) {
    throw new OnboardingServiceError(
      "ADMIN_NOT_ALLOWED",
      403,
      "This account cannot initiate marketplace onboarding.",
    );
  }

  let hydratedAccount = account;
  if (role === "Client" && !account.clientProfile) {
    const createdClient = await db.clientProfile.upsert({
      where: { accountId: account.id },
      create: { accountId: account.id, status: "Incomplete" },
      update: {},
    });
    hydratedAccount = { ...account, clientProfile: createdClient };
  } else if (role === "Freelancer" && !account.freelancerProfile) {
    const createdFreelancer = await db.freelancerProfile.upsert({
      where: { accountId: account.id },
      create: { accountId: account.id, status: "Incomplete" },
      update: {},
    });
    hydratedAccount = { ...account, freelancerProfile: createdFreelancer };
  }

  const creditBalance = await getCreditBalance(account.id);
  return buildOnboardingStateFromRow(hydratedAccount, role, creditBalance);
}

/**
 * Initiates onboarding for a participant's second marketplace role without changing `Account.activeRole`.
 */
export async function initiateSecondRoleOnboarding(
  accountId: string,
  targetRole: string,
): Promise<OnboardingStateResult> {
  return getOnboardingState(accountId, assertMarketplaceRole(targetRole));
}

/**
 * Saves partial Client or Freelancer step progress ("Save & finish later").
 * Leaves role status unchanged (Incomplete remains Incomplete until completeOnboardingRole).
 */
export async function saveOnboardingDraft(
  accountId: string,
  roleInput: string,
  stepData: OnboardingDraftInput,
): Promise<OnboardingStateResult> {
  const role = assertMarketplaceRole(roleInput);

  const updated = await db.$transaction(async (tx) => {
    const existing = await tx.account.findUnique({
      where: { id: accountId },
      select: { id: true, status: true, isAdmin: true },
    });

    if (!existing) {
      throw new OnboardingServiceError(
        "ACCOUNT_NOT_FOUND",
        404,
        "Account not found.",
      );
    }
    if (existing.isAdmin) {
      throw new OnboardingServiceError(
        "ADMIN_NOT_ALLOWED",
        403,
        "Admin accounts cannot save marketplace onboarding drafts.",
      );
    }
    if (existing.status !== "Active") {
      throw new OnboardingServiceError(
        "ACCOUNT_RESTRICTED",
        403,
        "Suspended accounts cannot update onboarding profiles.",
      );
    }

    await applyDraftUpdateInTx(tx, accountId, role, stepData);

    const refreshed = await tx.account.findUniqueOrThrow({
      where: { id: accountId },
      include: {
        clientProfile: true,
        freelancerProfile: true,
      },
    });
    const creditBalance = await getCreditBalance(accountId, tx);
    return { refreshed, creditBalance };
  });

  // Ticket #17: profile text may have changed → asynchronous embedding refresh (never blocks the save).
  if (role === "Freelancer") await requestProfileEmbeddingRefresh(accountId);

  return buildOnboardingStateFromRow(
    updated.refreshed,
    role,
    updated.creditBalance,
  );
}

/**
 * Validates required fields, flips RoleProfile.status from Incomplete -> Active (setting activatedAt),
 * and grants +10 credits exactly once on first Freelancer activation via grantCreditsIdempotent.
 */
export async function completeOnboardingRole(
  accountId: string,
  roleInput: string,
  finalData?: OnboardingDraftInput,
): Promise<CompleteOnboardingResult> {
  const role = assertMarketplaceRole(roleInput);

  const result = await db.$transaction(async (tx): Promise<CompleteOnboardingResult> => {
    const existing = await tx.account.findUnique({
      where: { id: accountId },
      select: { id: true, status: true, isAdmin: true, activeRole: true },
    });

    if (!existing) {
      throw new OnboardingServiceError(
        "ACCOUNT_NOT_FOUND",
        404,
        "Account not found.",
      );
    }
    if (existing.isAdmin) {
      throw new OnboardingServiceError(
        "ADMIN_NOT_ALLOWED",
        403,
        "Admin accounts cannot activate marketplace roles.",
      );
    }
    if (existing.status !== "Active") {
      throw new OnboardingServiceError(
        "ACCOUNT_RESTRICTED",
        403,
        "Suspended accounts cannot activate marketplace roles.",
      );
    }

    if (finalData && Object.keys(finalData).length > 0) {
      await applyDraftUpdateInTx(tx, accountId, role, finalData);
    }

    const account = await tx.account.findUniqueOrThrow({
      where: { id: accountId },
      include: {
        clientProfile: true,
        freelancerProfile: true,
      },
    });

    const preProgress =
      role === "Client"
        ? computeClientOnboardingProgress(account, account.clientProfile)
        : computeFreelancerOnboardingProgress(
            account,
            account.freelancerProfile,
          );

    if (!preProgress.canActivate) {
      throw new OnboardingServiceError(
        "ONBOARDING_INCOMPLETE",
        400,
        `Complete all required ${role} onboarding fields before activating: ${preProgress.missingFields.join(", ")}.`,
        { missingFields: preProgress.missingFields },
      );
    }

    const now = new Date();
    const alreadyActive =
      role === "Client"
        ? account.clientProfile?.status === "Active"
        : account.freelancerProfile?.status === "Active";

    if (role === "Client") {
      if (!alreadyActive) {
        await tx.clientProfile.update({
          where: { accountId },
          data: {
            status: "Active",
            activatedAt: now,
            onboardingStep: 4,
          },
        });
      }
      if (account.activeRole !== "Client") {
        await tx.account.update({
          where: { id: accountId },
          data: { activeRole: "Client" },
        });
      }

      if (!alreadyActive) {
        await recordAuditEvent(
          {
            actorId: accountId,
            action: AUDIT_ACTIONS.ROLE_ACTIVATED,
            targetType: "ClientProfile",
            targetId: accountId,
            outcome: "Success",
            detail: {
              role: "Client",
              previousActiveRole: account.activeRole,
              isSecondRole: account.freelancerProfile?.status === "Active",
              creditsGranted: 0,
            },
          },
          tx,
        );
      }

      const refreshed = await tx.account.findUniqueOrThrow({
        where: { id: accountId },
        include: { clientProfile: true },
      });
      const creditBalance = await getCreditBalance(accountId, tx);

      return {
        activated: true,
        alreadyActive,
        role: "Client",
        profileStatus: "Active",
        creditsGranted: 0,
        creditBalance,
        progress: computeClientOnboardingProgress(
          refreshed,
          refreshed.clientProfile,
        ),
      };
    }

    // Freelancer activation + idempotent +10 credits grant (+2 when identity already Approved)
    if (!alreadyActive) {
      await tx.freelancerProfile.update({
        where: { accountId },
        data: {
          status: "Active",
          activatedAt: now,
          onboardingStep: 4,
        },
      });
    }
    if (account.activeRole !== "Freelancer") {
      await tx.account.update({
        where: { id: accountId },
        data: { activeRole: "Freelancer" },
      });
    }

    const creditGrant = await grantCreditsIdempotent(
      {
        accountId,
        kind: "freelancer-activation",
        amount: ACTIVATION_CREDIT_GRANT,
        eventKey: buildCreditEventKey("freelancer-activation", accountId),
      },
      tx,
    );

    let totalCreditsGranted = creditGrant.amountGranted;
    let finalBalance = creditGrant.balance;

    if (account.identityStatus === "Approved") {
      const verifiedBonus = await grantCreditsIdempotent(
        {
          accountId,
          kind: "verified-profile-bonus",
          amount: VERIFIED_PROFILE_BONUS,
          eventKey: buildCreditEventKey("verified-profile-bonus", accountId),
        },
        tx,
      );
      totalCreditsGranted += verifiedBonus.amountGranted;
      finalBalance = verifiedBonus.balance;
    }

    if (!alreadyActive) {
      await recordAuditEvent(
        {
          actorId: accountId,
          action: AUDIT_ACTIONS.ROLE_ACTIVATED,
          targetType: "FreelancerProfile",
          targetId: accountId,
          outcome: "Success",
          detail: {
            role: "Freelancer",
            previousActiveRole: account.activeRole,
            isSecondRole: account.clientProfile?.status === "Active",
            creditsGranted: totalCreditsGranted,
          },
        },
        tx,
      );
    }

    const refreshed = await tx.account.findUniqueOrThrow({
      where: { id: accountId },
      include: { freelancerProfile: true },
    });

    return {
      activated: true,
      alreadyActive,
      role: "Freelancer",
      profileStatus: "Active",
      creditsGranted: totalCreditsGranted,
      creditBalance: finalBalance,
      progress: computeFreelancerOnboardingProgress(
        refreshed,
        refreshed.freelancerProfile,
      ),
    };
  });

  // Ticket #17: activation may carry final profile edits → asynchronous embedding refresh.
  if (result.role === "Freelancer") await requestProfileEmbeddingRefresh(accountId);
  return result;
}

/**
 * Service-layer DB-backed PRD creation/publication eligibility gate.
 */
export async function verifyCanCreateOrPublishPrd(
  accountId: string,
): Promise<GateCheckResult<PrdGateFailureCode>> {
  const account = await db.account.findUnique({
    where: { id: accountId },
    select: {
      status: true,
      isAdmin: true,
      emailVerified: true,
      clientProfile: { select: { status: true } },
    },
  });

  if (!account) {
    throw new OnboardingServiceError(
      "ACCOUNT_NOT_FOUND",
      404,
      "Account not found.",
    );
  }

  return assertCanCreateOrPublishPrd(account, account.clientProfile);
}

/**
 * Service-layer DB-backed Freelancer talent matching eligibility gate.
 */
export async function verifyEligibleForMatching(
  accountId: string,
): Promise<GateCheckResult<MatchingGateFailureCode>> {
  const account = await db.account.findUnique({
    where: { id: accountId },
    select: {
      status: true,
      isAdmin: true,
      emailVerified: true,
      freelancerProfile: { select: { status: true, availability: true } },
    },
  });

  if (!account) {
    throw new OnboardingServiceError(
      "ACCOUNT_NOT_FOUND",
      404,
      "Account not found.",
    );
  }

  return assertEligibleForMatching(account, account.freelancerProfile);
}

/**
 * Aggregates Setup Progress (X/4), RoleProfile status, email verification, credit balance,
 * and exact locked-action reasons for `/dashboard`.
 */
export async function getDashboardGateState(
  accountId: string,
): Promise<DashboardGateState> {
  const account = await db.account.findUnique({
    where: { id: accountId },
    include: {
      clientProfile: true,
      freelancerProfile: true,
    },
  });

  if (!account) {
    throw new OnboardingServiceError(
      "ACCOUNT_NOT_FOUND",
      404,
      "Account not found.",
    );
  }

  const [creditBalance, recentCreditEvents] = await Promise.all([
    getCreditBalance(accountId),
    listCreditEvents(accountId, 5),
  ]);

  const activeMarketplaceRole: MarketplaceRole | null = account.isAdmin
    ? null
    : account.activeRole === "Freelancer"
      ? "Freelancer"
      : "Client";

  const roleStatus: RoleProfileStatus | null =
    activeMarketplaceRole === "Client"
      ? (account.clientProfile?.status ?? "Incomplete")
      : activeMarketplaceRole === "Freelancer"
        ? (account.freelancerProfile?.status ?? "Incomplete")
        : null;

  const progress: OnboardingProgress =
    activeMarketplaceRole === "Freelancer"
      ? computeFreelancerOnboardingProgress(account, account.freelancerProfile)
      : computeClientOnboardingProgress(account, account.clientProfile);

  const prdGate = assertCanCreateOrPublishPrd(account, account.clientProfile);
  const matchingGate = assertEligibleForMatching(
    account,
    account.freelancerProfile,
  );

  const lockedReasons: GateReasonItem[] =
    activeMarketplaceRole === "Freelancer"
      ? getMatchingGateReasons(account, account.freelancerProfile)
      : activeMarketplaceRole === "Client"
        ? getPrdGateReasons(account, account.clientProfile)
        : [];

  const activity: DashboardActivityItem[] = [];

  for (const evt of recentCreditEvents) {
    activity.push({
      id: `credit-${evt.id}`,
      title:
        evt.kind === "freelancer-activation"
          ? `Activation bonus: +${evt.amount} credits`
          : evt.kind === "verified-profile-bonus"
            ? `Verified profile bonus: +${evt.amount} credits`
            : `Credit adjustment: ${evt.amount > 0 ? `+${evt.amount}` : evt.amount} credits`,
      detail: `Balance updated (${evt.kind})`,
      timestamp: evt.createdAt.toISOString(),
    });
  }

  if (account.clientProfile?.activatedAt) {
    activity.push({
      id: "client-activated",
      title: "Client profile activated",
      detail: "Role status switched to Active",
      timestamp: account.clientProfile.activatedAt.toISOString(),
    });
  } else if (account.clientProfile) {
    activity.push({
      id: "client-draft",
      title: "Client profile draft saved",
      detail: `Step ${account.clientProfile.onboardingStep} of 4`,
      timestamp: account.clientProfile.updatedAt.toISOString(),
    });
  }

  if (account.freelancerProfile?.activatedAt) {
    activity.push({
      id: "freelancer-activated",
      title: "Freelancer profile activated",
      detail: "Role status switched to Active",
      timestamp: account.freelancerProfile.activatedAt.toISOString(),
    });
  } else if (account.freelancerProfile) {
    activity.push({
      id: "freelancer-draft",
      title: "Freelancer profile draft saved",
      detail: `Step ${account.freelancerProfile.onboardingStep} of 4`,
      timestamp: account.freelancerProfile.updatedAt.toISOString(),
    });
  }

  if (account.emailConfirmedAt) {
    activity.push({
      id: "email-confirmed",
      title: "Email address confirmed",
      detail: account.email,
      timestamp: account.emailConfirmedAt.toISOString(),
    });
  }

  activity.push({
    id: "account-created",
    title: "Account registered",
    detail: `${account.isAdmin ? "Admin" : (account.activeRole ?? "Member")} workspace created`,
    timestamp: account.createdAt.toISOString(),
  });

  activity.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );

  const activeRoles = getAvailableActiveRoles(
    account,
    account.clientProfile,
    account.freelancerProfile,
  );
  const clientProfileStatus = account.clientProfile?.status ?? null;
  const freelancerProfileStatus = account.freelancerProfile?.status ?? null;
  const inactiveSecondRole = resolveInactiveSecondRole(
    account,
    account.clientProfile,
    account.freelancerProfile,
  );

  return {
    account: {
      id: account.id,
      email: account.email,
      displayName: account.displayName,
      avatarUrl: account.avatarUrl,
      timezone: account.timezone,
      emailVerified: account.emailVerified,
      emailConfirmedAt: account.emailConfirmedAt
        ? account.emailConfirmedAt.toISOString()
        : null,
      status: account.status,
      identityStatus: account.identityStatus,
      isAdmin: account.isAdmin,
      activeRole: account.activeRole,
    },
    activeMarketplaceRole,
    activeRoles,
    clientProfileStatus,
    freelancerProfileStatus,
    inactiveSecondRole,
    roleStatus,
    progress,
    creditBalance,
    prdGate,
    matchingGate,
    lockedReasons,
    activity: activity.slice(0, 6),
  };
}
