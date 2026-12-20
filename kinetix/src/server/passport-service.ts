import "server-only";
import type {
  Availability,
  IdentityStatus,
  RoleProfileStatus,
} from "@/generated/prisma/client";
import { db } from "@/server/infra/db";
import type { MarketplaceRole } from "@/server/rules/onboarding";
import {
  type BadgeTier,
  canStartSecondRole,
  computeCompetencySummary,
  filterApprovedUnexpiredCertificates,
  getAvailableActiveRoles,
  resolveInactiveSecondRole,
} from "@/server/rules/passport";
import { isEvidenceExpired } from "@/server/rules/verification";

export type PassportServiceErrorCode =
  | "ACCOUNT_NOT_FOUND"
  | "ACCOUNT_RESTRICTED"
  | "ADMIN_NOT_ALLOWED"
  | "INVALID_ROLE"
  | "ROLE_NOT_ACTIVE";

export class PassportServiceError extends Error {
  readonly code: PassportServiceErrorCode;
  readonly status: number;

  constructor(
    code: PassportServiceErrorCode,
    status: number,
    message: string,
  ) {
    super(message);
    this.name = "PassportServiceError";
    this.code = code;
    this.status = status;
  }
}

export interface AccountRoleState {
  accountId: string;
  isAdmin: boolean;
  activeRole: MarketplaceRole | null;
  activeRoles: MarketplaceRole[];
  clientProfileStatus: RoleProfileStatus | null;
  freelancerProfileStatus: RoleProfileStatus | null;
  inactiveSecondRole: MarketplaceRole | null;
  canStartSecondRole: boolean;
}

export interface SwitchActiveRoleResult extends AccountRoleState {
  switched: boolean;
}

export interface PublicPassportCertificateDto {
  id: string;
  title: string;
  issuer: string;
  skills: string[];
  issueDate: string;
  expiryDate: string | null;
}

export interface PublicPassportDto {
  accountId: string;
  displayName: string;
  avatarUrl: string | null;
  identityVerified: boolean;
  headline: string;
  description: string;
  skills: string[];
  categories: string[];
  availability: Availability;
  portfolioUrl: string | null;
  badgeTier: BadgeTier;
  competencyPoints: number;
  projectPoints: number;
  certificatePoints: number;
  scoredCertificateCount: number;
  completedProjects: number;
  reputationScore: number;
  reputationIsDefault: boolean;
  approvedCertificates: PublicPassportCertificateDto[];
}

export interface OwnerPassportOverview {
  accountId: string;
  displayName: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  identityStatus: IdentityStatus;
  activeRole: MarketplaceRole | null;
  activeRoles: MarketplaceRole[];
  clientProfileStatus: RoleProfileStatus | null;
  freelancerProfileStatus: RoleProfileStatus | null;
  inactiveSecondRole: MarketplaceRole | null;
  publicPath: string;
  publicPassport: PublicPassportDto | null;
  evidenceCounts: {
    approvedActive: number;
    pending: number;
    rejected: number;
    revoked: number;
    expired: number;
  };
}

function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function assertMarketplaceRoleInput(roleInput: string): MarketplaceRole {
  if (roleInput === "Client" || roleInput === "Freelancer") {
    return roleInput;
  }
  throw new PassportServiceError(
    "INVALID_ROLE",
    400,
    "Target role must be Client or Freelancer.",
  );
}

function buildRoleStateFromAccount(account: {
  id: string;
  isAdmin: boolean;
  status: string;
  activeRole: string | null;
  clientProfile: { status: RoleProfileStatus } | null;
  freelancerProfile: { status: RoleProfileStatus } | null;
}): AccountRoleState {
  if (account.isAdmin) {
    return {
      accountId: account.id,
      isAdmin: true,
      activeRole: null,
      activeRoles: [],
      clientProfileStatus: null,
      freelancerProfileStatus: null,
      inactiveSecondRole: null,
      canStartSecondRole: false,
    };
  }

  const activeRoles = getAvailableActiveRoles(
    account,
    account.clientProfile,
    account.freelancerProfile,
  );
  const inactiveSecondRole = resolveInactiveSecondRole(
    account,
    account.clientProfile,
    account.freelancerProfile,
  );

  const activeRole: MarketplaceRole | null =
    account.activeRole === "Client" || account.activeRole === "Freelancer"
      ? account.activeRole
      : null;

  return {
    accountId: account.id,
    isAdmin: false,
    activeRole,
    activeRoles,
    clientProfileStatus: account.clientProfile?.status ?? null,
    freelancerProfileStatus: account.freelancerProfile?.status ?? null,
    inactiveSecondRole,
    canStartSecondRole:
      inactiveSecondRole !== null &&
      canStartSecondRole(account, inactiveSecondRole),
  };
}

/**
 * Returns the authenticated account's activated marketplace roles and inactive second role.
 */
export async function getAccountRoleState(
  accountId: string,
): Promise<AccountRoleState> {
  const account = await db.account.findUnique({
    where: { id: accountId },
    select: {
      id: true,
      isAdmin: true,
      status: true,
      activeRole: true,
      clientProfile: { select: { status: true } },
      freelancerProfile: { select: { status: true } },
    },
  });

  if (!account) {
    throw new PassportServiceError(
      "ACCOUNT_NOT_FOUND",
      404,
      "Account not found.",
    );
  }
  if (account.status !== "Active") {
    throw new PassportServiceError(
      "ACCOUNT_RESTRICTED",
      403,
      "Suspended accounts cannot access marketplace role settings.",
    );
  }

  return buildRoleStateFromAccount(account);
}

/**
 * Switches `Account.activeRole` strictly among `Active` marketplace roles (R01/R03).
 * Refuses Admins (`403 ADMIN_NOT_ALLOWED`) and missing or `Incomplete` target roles (`400 ROLE_NOT_ACTIVE`).
 */
export async function switchActiveRole(
  accountId: string,
  targetRoleInput: string,
): Promise<SwitchActiveRoleResult> {
  const targetRole = assertMarketplaceRoleInput(targetRoleInput);

  const account = await db.account.findUnique({
    where: { id: accountId },
    select: {
      id: true,
      isAdmin: true,
      status: true,
      activeRole: true,
      clientProfile: { select: { status: true } },
      freelancerProfile: { select: { status: true } },
    },
  });

  if (!account) {
    throw new PassportServiceError(
      "ACCOUNT_NOT_FOUND",
      404,
      "Account not found.",
    );
  }
  if (account.isAdmin) {
    throw new PassportServiceError(
      "ADMIN_NOT_ALLOWED",
      403,
      "Administrator accounts cannot switch to marketplace roles.",
    );
  }
  if (account.status !== "Active") {
    throw new PassportServiceError(
      "ACCOUNT_RESTRICTED",
      403,
      "Suspended accounts cannot switch marketplace roles.",
    );
  }

  const activeRoles = getAvailableActiveRoles(
    account,
    account.clientProfile,
    account.freelancerProfile,
  );

  if (!activeRoles.includes(targetRole)) {
    throw new PassportServiceError(
      "ROLE_NOT_ACTIVE",
      400,
      `Complete and activate your ${targetRole} profile before switching to ${targetRole}.`,
    );
  }

  const switched = account.activeRole !== targetRole;
  if (switched) {
    await db.account.update({
      where: { id: accountId },
      data: { activeRole: targetRole },
    });
  }

  return {
    ...buildRoleStateFromAccount({
      ...account,
      activeRole: targetRole,
    }),
    switched,
  };
}

/**
 * Returns the strictly sanitized public Reputation Passport DTO without requiring authentication (R05/R06/Decision 18).
 * Returns `null` for non-existent, Suspended, Admin, or accounts without an `Active` FreelancerProfile.
 * Never selects or exposes email, phone, storage keys, private file routes, MOCK-* references, decision reasons,
 * or Pending/Rejected/Revoked/Expired evidence.
 */
export async function getPublicPassport(
  accountId: string,
  now: Date = new Date(),
): Promise<PublicPassportDto | null> {
  const cleanedId = typeof accountId === "string" ? accountId.trim() : "";
  if (!cleanedId) {
    return null;
  }

  const account = await db.account.findUnique({
    where: { id: cleanedId },
    select: {
      id: true,
      displayName: true,
      avatarUrl: true,
      status: true,
      isAdmin: true,
      identityStatus: true,
      freelancerProfile: {
        select: {
          status: true,
          headline: true,
          description: true,
          skills: true,
          categories: true,
          availability: true,
          portfolioUrl: true,
        },
      },
      competenceEvidences: {
        where: { status: "Approved" },
        orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          title: true,
          issuer: true,
          skills: true,
          issueDate: true,
          expiryDate: true,
          status: true,
        },
      },
    },
  });

  if (
    !account ||
    account.status !== "Active" ||
    account.isAdmin ||
    !account.freelancerProfile ||
    account.freelancerProfile.status !== "Active"
  ) {
    return null;
  }

  const unexpiredApproved = filterApprovedUnexpiredCertificates(
    account.competenceEvidences,
    now,
  );

  const competency = computeCompetencySummary({
    completedProjects: 0,
    qaBonusPoints: 0,
    approvedCertificates: unexpiredApproved,
    now,
  });

  const approvedCertificates: PublicPassportCertificateDto[] =
    unexpiredApproved.map((ev) => ({
      id: ev.id,
      title: ev.title,
      issuer: ev.issuer,
      skills: [...ev.skills],
      issueDate: formatDateOnly(ev.issueDate),
      expiryDate: ev.expiryDate ? formatDateOnly(ev.expiryDate) : null,
    }));

  return {
    accountId: account.id,
    displayName: account.displayName,
    avatarUrl: account.avatarUrl,
    identityVerified: account.identityStatus === "Approved",
    headline: account.freelancerProfile.headline,
    description: account.freelancerProfile.description,
    skills: [...account.freelancerProfile.skills],
    categories: [...account.freelancerProfile.categories],
    availability: account.freelancerProfile.availability,
    portfolioUrl: account.freelancerProfile.portfolioUrl,
    badgeTier: competency.badgeTier,
    competencyPoints: competency.totalPoints,
    projectPoints: competency.projectPoints,
    certificatePoints: competency.certificatePoints,
    scoredCertificateCount: competency.scoredCertificateCount,
    completedProjects: competency.completedProjects,
    reputationScore: competency.reputationScore,
    reputationIsDefault: competency.reputationIsDefault,
    approvedCertificates,
  };
}

/**
 * Loads the authenticated owner's Passport workspace state, including their shareable public link,
 * live sanitized preview (when Freelancer profile is Active), and owner-only evidence status counts.
 */
export async function getOwnerPassportOverview(
  accountId: string,
  now: Date = new Date(),
): Promise<OwnerPassportOverview> {
  const account = await db.account.findUnique({
    where: { id: accountId },
    select: {
      id: true,
      displayName: true,
      avatarUrl: true,
      emailVerified: true,
      identityStatus: true,
      status: true,
      isAdmin: true,
      activeRole: true,
      clientProfile: { select: { status: true } },
      freelancerProfile: { select: { status: true } },
      competenceEvidences: {
        select: {
          status: true,
          expiryDate: true,
        },
      },
    },
  });

  if (!account) {
    throw new PassportServiceError(
      "ACCOUNT_NOT_FOUND",
      404,
      "Account not found.",
    );
  }
  if (account.isAdmin) {
    throw new PassportServiceError(
      "ADMIN_NOT_ALLOWED",
      403,
      "Administrator accounts do not hold a public Reputation Passport.",
    );
  }
  if (account.status !== "Active") {
    throw new PassportServiceError(
      "ACCOUNT_RESTRICTED",
      403,
      "This account is currently suspended.",
    );
  }

  const roleState = buildRoleStateFromAccount(account);
  const publicPassport =
    account.freelancerProfile?.status === "Active"
      ? await getPublicPassport(account.id, now)
      : null;

  const evidenceCounts = {
    approvedActive: 0,
    pending: 0,
    rejected: 0,
    revoked: 0,
    expired: 0,
  };

  for (const ev of account.competenceEvidences) {
    if (ev.status === "Approved") {
      if (isEvidenceExpired(ev.expiryDate, now)) {
        evidenceCounts.expired += 1;
      } else {
        evidenceCounts.approvedActive += 1;
      }
    } else if (ev.status === "Pending") {
      evidenceCounts.pending += 1;
    } else if (ev.status === "Rejected") {
      evidenceCounts.rejected += 1;
    } else if (ev.status === "Revoked") {
      evidenceCounts.revoked += 1;
    } else if (ev.status === "Expired") {
      evidenceCounts.expired += 1;
    }
  }

  return {
    accountId: account.id,
    displayName: account.displayName,
    avatarUrl: account.avatarUrl,
    emailVerified: account.emailVerified,
    identityStatus: account.identityStatus,
    activeRole: roleState.activeRole,
    activeRoles: roleState.activeRoles,
    clientProfileStatus: roleState.clientProfileStatus,
    freelancerProfileStatus: roleState.freelancerProfileStatus,
    inactiveSecondRole: roleState.inactiveSecondRole,
    publicPath: `/passport/${account.id}`,
    publicPassport,
    evidenceCounts,
  };
}
