import type { MarketplaceRole } from "@/server/rules/onboarding";
import { isEvidenceExpired } from "@/server/rules/verification";

export const PROJECT_POINTS = 10;
export const CERT_POINTS = 5;
export const MAX_SCORED_CERTS = 4;
export const MAX_CERT_POINTS = CERT_POINTS * MAX_SCORED_CERTS;
export const NEUTRAL_REPUTATION = 50;

export type BadgeTier = "None" | "Bronze" | "Silver" | "Gold" | "Platinum";

export interface PassportCertificateInput {
  id?: string;
  title: string;
  issuer: string;
  status?: string;
  expiryDate?: Date | string | null;
}

export interface CompetencySummaryInput {
  completedProjects: number;
  qaBonusPoints?: number;
  approvedCertificates: readonly PassportCertificateInput[];
  observedReputationScore?: number | null;
  now?: Date;
}

export interface CompetencySummary {
  completedProjects: number;
  projectPoints: number;
  qaBonusPoints: number;
  certificatePoints: number;
  totalPoints: number;
  distinctApprovedCertificateCount: number;
  scoredCertificateCount: number;
  badgeTier: BadgeTier;
  reputationScore: number;
  reputationIsDefault: boolean;
}

export interface RoleActivationAccountSnapshot {
  isAdmin: boolean;
  status?: string;
}

export interface RoleProfileStatusSnapshot {
  status: string;
}

function normalizeDedupSegment(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Pure SRS R06 badge tier determination.
 * Certificates alone NEVER unlock a badge tier when `completedProjects <= 0`.
 */
export function computeBadgeTier(
  completedProjects: number,
  totalPoints: number,
): BadgeTier {
  const safeProjects = Number.isFinite(completedProjects)
    ? Math.max(0, Math.floor(completedProjects))
    : 0;
  const safePoints = Number.isFinite(totalPoints) ? Math.max(0, totalPoints) : 0;

  if (safeProjects <= 0) {
    return "None";
  }
  if (safeProjects >= 10 && safePoints >= 180) {
    return "Platinum";
  }
  if (safeProjects >= 5 && safePoints >= 90) {
    return "Gold";
  }
  if (safeProjects >= 3 && safePoints >= 45) {
    return "Silver";
  }
  if (safeProjects >= 1 && safePoints >= 10) {
    return "Bronze";
  }
  return "None";
}

/**
 * Filters certificates to strictly Approved and unexpired entries as of `now` (UTC date boundary).
 */
export function filterApprovedUnexpiredCertificates<
  T extends PassportCertificateInput,
>(certificates: readonly T[], now: Date = new Date()): T[] {
  return certificates.filter((cert) => {
    if (cert.status !== undefined && cert.status !== "Approved") {
      return false;
    }
    return !isEvidenceExpired(cert.expiryDate, now);
  });
}

/**
 * Counts distinct approved unexpired certificates deduplicated by both `id` and normalized `title + issuer`.
 */
export function countDistinctApprovedUnexpiredCertificates(
  certificates: readonly PassportCertificateInput[],
  now: Date = new Date(),
): number {
  const eligible = filterApprovedUnexpiredCertificates(certificates, now);
  const seenIds = new Set<string>();
  const seenPairs = new Set<string>();
  let count = 0;

  for (const cert of eligible) {
    const cleanId = typeof cert.id === "string" ? cert.id.trim() : "";
    if (cleanId && seenIds.has(cleanId)) {
      continue;
    }

    const normTitle = normalizeDedupSegment(cert.title);
    const normIssuer = normalizeDedupSegment(cert.issuer);
    const pairKey =
      normTitle && normIssuer ? `${normTitle}::${normIssuer}` : "";

    if (pairKey && seenPairs.has(pairKey)) {
      continue;
    }

    if (cleanId) {
      seenIds.add(cleanId);
    }
    if (pairKey) {
      seenPairs.add(pairKey);
    }
    count += 1;
  }

  return count;
}

/**
 * Computes SRS R05/R06 competency points, 4-certificate cap (20 pts), badge tier,
 * and neutral baseline reputation score (50 when no delivery observations exist).
 */
export function computeCompetencySummary(
  input: CompetencySummaryInput,
): CompetencySummary {
  const now = input.now ?? new Date();
  const completedProjects = Number.isFinite(input.completedProjects)
    ? Math.max(0, Math.floor(input.completedProjects))
    : 0;
  const qaBonusPoints = Number.isFinite(input.qaBonusPoints ?? 0)
    ? Math.max(0, Math.floor(input.qaBonusPoints ?? 0))
    : 0;

  const projectPoints = completedProjects * PROJECT_POINTS;
  const distinctApprovedCertificateCount =
    countDistinctApprovedUnexpiredCertificates(input.approvedCertificates, now);
  const scoredCertificateCount = Math.min(
    distinctApprovedCertificateCount,
    MAX_SCORED_CERTS,
  );
  const certificatePoints = scoredCertificateCount * CERT_POINTS;
  const totalPoints = projectPoints + qaBonusPoints + certificatePoints;
  const badgeTier = computeBadgeTier(completedProjects, totalPoints);

  const hasObservedReputation =
    typeof input.observedReputationScore === "number" &&
    Number.isFinite(input.observedReputationScore);

  const reputationScore = hasObservedReputation
    ? Math.max(0, Math.min(100, Math.round(input.observedReputationScore!)))
    : NEUTRAL_REPUTATION;

  return {
    completedProjects,
    projectPoints,
    qaBonusPoints,
    certificatePoints,
    totalPoints,
    distinctApprovedCertificateCount,
    scoredCertificateCount,
    badgeTier,
    reputationScore,
    reputationIsDefault: !hasObservedReputation,
  };
}

/**
 * Returns strictly the marketplace roles whose RoleProfile status is `Active`.
 * Always returns an empty array for Admin or non-Active accounts (R01/R03).
 */
export function getAvailableActiveRoles(
  account: RoleActivationAccountSnapshot,
  clientProfile: RoleProfileStatusSnapshot | null | undefined,
  freelancerProfile: RoleProfileStatusSnapshot | null | undefined,
): MarketplaceRole[] {
  if (account.isAdmin) {
    return [];
  }
  if (account.status !== undefined && account.status !== "Active") {
    return [];
  }

  const roles: MarketplaceRole[] = [];
  if (clientProfile?.status === "Active") {
    roles.push("Client");
  }
  if (freelancerProfile?.status === "Active") {
    roles.push("Freelancer");
  }
  return roles;
}

/**
 * Determines whether an account is permitted to initiate onboarding for a marketplace role (R01/R03).
 * Admins and suspended accounts are strictly refused.
 */
export function canStartSecondRole(
  account: RoleActivationAccountSnapshot,
  targetRole: string,
): targetRole is MarketplaceRole {
  if (account.isAdmin) {
    return false;
  }
  if (account.status !== undefined && account.status !== "Active") {
    return false;
  }
  return targetRole === "Client" || targetRole === "Freelancer";
}

/**
 * Resolves the inactive marketplace role eligible for second-role activation, if any.
 */
export function resolveInactiveSecondRole(
  account: RoleActivationAccountSnapshot & { activeRole?: string | null },
  clientProfile: RoleProfileStatusSnapshot | null | undefined,
  freelancerProfile: RoleProfileStatusSnapshot | null | undefined,
): MarketplaceRole | null {
  if (account.isAdmin) {
    return null;
  }
  if (account.status !== undefined && account.status !== "Active") {
    return null;
  }

  const clientActive = clientProfile?.status === "Active";
  const freelancerActive = freelancerProfile?.status === "Active";

  if (clientActive && freelancerActive) {
    return null;
  }
  if (clientActive && !freelancerActive) {
    return "Freelancer";
  }
  if (freelancerActive && !clientActive) {
    return "Client";
  }

  // Neither role is Active yet: offer the opposite of the user's starting role
  return account.activeRole === "Freelancer" ? "Client" : "Freelancer";
}
