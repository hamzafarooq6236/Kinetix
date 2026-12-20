export const CREDIT_CAP = 20;
export const ACTIVATION_CREDIT_GRANT = 10;
export const VERIFIED_PROFILE_BONUS = 2;

export type CreditGrantKind =
  | "freelancer-activation"
  | "verified-profile-bonus"
  | "project-completion"
  | (string & {});

export interface CappedCreditGrantResult {
  grantedAmount: number;
  nextBalance: number;
  capped: boolean;
}

/**
 * Computes the effective integer credit grant without allowing the balance to exceed CREDIT_CAP (20).
 */
export function computeCappedCreditGrant(
  currentBalance: number,
  requestedAmount: number,
): CappedCreditGrantResult {
  const safeBalance = Number.isFinite(currentBalance)
    ? Math.max(0, Math.floor(currentBalance))
    : 0;
  const safeRequested = Number.isFinite(requestedAmount)
    ? Math.floor(requestedAmount)
    : 0;

  if (safeRequested <= 0) {
    return {
      grantedAmount: 0,
      nextBalance: safeBalance,
      capped: false,
    };
  }

  if (safeBalance >= CREDIT_CAP) {
    return {
      grantedAmount: 0,
      nextBalance: safeBalance,
      capped: true,
    };
  }

  const headroom = CREDIT_CAP - safeBalance;
  const grantedAmount = Math.min(safeRequested, headroom);

  return {
    grantedAmount,
    nextBalance: safeBalance + grantedAmount,
    capped: grantedAmount < safeRequested,
  };
}

/**
 * Produces a deterministic, idempotent ledger eventKey (e.g. `freelancer-activation:<accountId>`).
 */
export function buildCreditEventKey(
  kind: CreditGrantKind,
  accountId: string,
): string {
  const normalizedKind = kind
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const normalizedAccount = accountId.trim();

  if (!normalizedKind || !normalizedAccount) {
    throw new Error("Credit event kind and accountId are required.");
  }

  return `${normalizedKind}:${normalizedAccount}`;
}
