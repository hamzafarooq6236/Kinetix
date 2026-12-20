import { createHash, randomBytes } from "node:crypto";

export const PASSWORD_MIN_LENGTH = 15;
export const PASSWORD_MAX_LENGTH = 128;

export const PURPOSE_TOKEN_LIMIT_COUNT = 3;
export const PURPOSE_TOKEN_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export const PURPOSE_TOKEN_TTL_MS = {
  ConfirmEmail: 24 * 60 * 60 * 1000,
  ChangeEmail: 24 * 60 * 60 * 1000,
  ResetPassword: 30 * 60 * 1000,
} as const;

export type PurposeTokenKindName = keyof typeof PURPOSE_TOKEN_TTL_MS;
export type PublicStartingRole = "Client" | "Freelancer";

export type AuthRuleErrorCode =
  | "INVALID_EMAIL"
  | "INVALID_DISPLAY_NAME"
  | "PASSWORD_TOO_SHORT"
  | "PASSWORD_TOO_LONG"
  | "INVALID_STARTING_ROLE";

export class AuthRuleError extends Error {
  readonly code: AuthRuleErrorCode;

  constructor(code: AuthRuleErrorCode, message: string) {
    super(message);
    this.name = "AuthRuleError";
    this.code = code;
  }
}

// Pragmatic RFC-compatible email shape (single @, non-whitespace local & domain with dot TLD >= 2 chars).
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(raw: string): string {
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized.length > 254 || !EMAIL_PATTERN.test(normalized)) {
    throw new AuthRuleError("INVALID_EMAIL", "Enter a valid email address.");
  }
  const [localPart, domainPart] = normalized.split("@");
  if (
    !localPart ||
    !domainPart ||
    localPart.length > 64 ||
    domainPart.startsWith(".") ||
    domainPart.endsWith(".") ||
    domainPart.includes("..")
  ) {
    throw new AuthRuleError("INVALID_EMAIL", "Enter a valid email address.");
  }
  return normalized;
}

/**
 * Enforces exact R02 password length boundaries (15-128 characters) verbatim.
 * Spaces and pasted passphrases are preserved untouched (never trimmed).
 */
export function validatePasswordLength(password: string): void {
  if (typeof password !== "string" || password.length < PASSWORD_MIN_LENGTH) {
    throw new AuthRuleError(
      "PASSWORD_TOO_SHORT",
      `Passphrase must be at least ${PASSWORD_MIN_LENGTH} characters long.`,
    );
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    throw new AuthRuleError(
      "PASSWORD_TOO_LONG",
      `Passphrase must be at most ${PASSWORD_MAX_LENGTH} characters long.`,
    );
  }
}

export function validateDisplayName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (cleaned.length < 2 || cleaned.length > 80) {
    throw new AuthRuleError(
      "INVALID_DISPLAY_NAME",
      "Display name must be between 2 and 80 characters.",
    );
  }
  return cleaned;
}

export function validatePublicStartingRole(role: string): PublicStartingRole {
  if (role === "Client" || role === "Freelancer") {
    return role;
  }
  throw new AuthRuleError(
    "INVALID_STARTING_ROLE",
    "Starting role must be Client or Freelancer.",
  );
}

/** Generates a 256-bit cryptographically random opaque token (base64url, 43 chars). */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Returns the lowercase SHA-256 hex digest of an opaque token for storage at rest. */
export function hashOpaqueToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export interface PurposeTokenThrottleResult {
  allowed: boolean;
  countInWindow: number;
  retryAfterMs: number;
}

/**
 * Enforces R02 limit: at most 3 account-action links of any purpose per rolling 15 minutes.
 */
export function canIssuePurposeToken(
  recentTimestamps: readonly Date[],
  now: Date = new Date(),
): PurposeTokenThrottleResult {
  const nowMs = now.getTime();
  const windowStartMs = nowMs - PURPOSE_TOKEN_LIMIT_WINDOW_MS;

  const inWindowMs = recentTimestamps
    .map((ts) => ts.getTime())
    .filter((ms) => ms > windowStartMs && ms <= nowMs)
    .sort((a, b) => a - b);

  if (inWindowMs.length < PURPOSE_TOKEN_LIMIT_COUNT) {
    return {
      allowed: true,
      countInWindow: inWindowMs.length,
      retryAfterMs: 0,
    };
  }

  // Wait until enough entries age out so strictly fewer than PURPOSE_TOKEN_LIMIT_COUNT remain.
  const indexToAgeOut = inWindowMs.length - PURPOSE_TOKEN_LIMIT_COUNT;
  const oldestBlockingMs = inWindowMs[indexToAgeOut] ?? inWindowMs[0];
  const retryAfterMs = Math.max(
    1,
    oldestBlockingMs + PURPOSE_TOKEN_LIMIT_WINDOW_MS - nowMs,
  );

  return {
    allowed: false,
    countInWindow: inWindowMs.length,
    retryAfterMs,
  };
}

/**
 * Parses a Have I Been Pwned k-anonymity range response (`SUFFIX:COUNT` lines).
 * Padded lines (`Add-Padding: true`) have count 0 and return 0.
 */
export function parseHibpRangeMatch(
  rangeBody: string,
  sha1SuffixUpper: string,
): number {
  const targetPrefix = `${sha1SuffixUpper.toUpperCase()}:`;
  for (const rawLine of rangeBody.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.length <= targetPrefix.length) continue;
    if (line.slice(0, targetPrefix.length).toUpperCase() !== targetPrefix) {
      continue;
    }
    const countText = line.slice(targetPrefix.length);
    const parsed = Number(countText);
    if (Number.isSafeInteger(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  return 0;
}
