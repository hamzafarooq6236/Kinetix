import "server-only";
import { headers as nextHeaders } from "next/headers";
import { APIError } from "better-auth/api";
import type {
  AccountStatus,
  IdentityStatus,
  Role,
  RoleProfileStatus,
} from "@/generated/prisma/client";
import {
  ACCOUNT_LOCKED_MESSAGE,
  auth,
} from "@/server/auth/better-auth";
import { db } from "@/server/infra/db";
import { sendConfirmEmail } from "@/server/infra/email";
import type {
  EmailSendResult,
  EmailTransport,
} from "@/server/infra/email/transport";
import { getEnv } from "@/server/infra/env";
import {
  AuthRuleError,
  PURPOSE_TOKEN_LIMIT_WINDOW_MS,
  PURPOSE_TOKEN_TTL_MS,
  type PublicStartingRole,
  canIssuePurposeToken,
  generateOpaqueToken,
  hashOpaqueToken,
  normalizeEmail,
  validateDisplayName,
  validatePasswordLength,
  validatePublicStartingRole,
} from "@/server/rules/auth";
import { isSessionWithinAbsoluteCap } from "@/server/rules/session";

export type AuthServiceErrorCode =
  | "INVALID_EMAIL"
  | "INVALID_DISPLAY_NAME"
  | "PASSWORD_TOO_SHORT"
  | "PASSWORD_TOO_LONG"
  | "PASSWORD_COMPROMISED"
  | "INVALID_STARTING_ROLE"
  | "EMAIL_ALREADY_EXISTS"
  | "EMAIL_UNCHANGED"
  | "INVALID_CREDENTIALS"
  | "ACCOUNT_LOCKED"
  | "ACCOUNT_SUSPENDED"
  | "INVALID_TOKEN"
  | "TOKEN_EXPIRED"
  | "TOKEN_ALREADY_USED"
  | "RATE_LIMITED"
  | "ACCOUNT_NOT_FOUND"
  | "SESSION_NOT_FOUND"
  | "UNAUTHORIZED"
  | "ADMIN_REQUIRED"
  | "INTERNAL_ERROR";

export class AuthServiceError extends Error {
  readonly code: AuthServiceErrorCode;
  readonly status: number;
  readonly retryAfterMs?: number;

  constructor(
    code: AuthServiceErrorCode,
    status: number,
    message: string,
    opts?: { retryAfterMs?: number },
  ) {
    super(message);
    this.name = "AuthServiceError";
    this.code = code;
    this.status = status;
    this.retryAfterMs = opts?.retryAfterMs;
  }
}

export interface AccountSummary {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  timezone: string;
  emailVerified: boolean;
  emailConfirmedAt: Date | null;
  status: AccountStatus;
  identityStatus: IdentityStatus;
  isAdmin: boolean;
  activeRole: Role | null;
  clientProfileStatus: RoleProfileStatus | null;
  freelancerProfileStatus: RoleProfileStatus | null;
}

export interface RegisterAccountInput {
  email: string;
  password: string;
  displayName: string;
  role: string;
}

export interface AuthServiceDeps {
  emailTransport?: EmailTransport;
  now?: () => Date;
  appUrl?: string;
}

export interface RegisterAccountResult {
  account: AccountSummary;
  roleProfileStatus: RoleProfileStatus;
  emailDelivery: EmailSendResult;
}

export interface ConfirmEmailResult {
  accountId: string;
  email: string;
  emailConfirmedAt: Date;
}

export interface ResendConfirmationResult {
  alreadyVerified: boolean;
  expiresAt?: Date;
  emailDelivery?: EmailSendResult;
}

export interface SignInAccountInput {
  email: string;
  password: string;
}

export interface SignInAccountResult {
  account: AccountSummary;
  setCookies: string[];
}

export interface SignOutAccountResult {
  ok: true;
  setCookies: string[];
}

export interface ActiveSession {
  session: {
    id: string;
    token: string;
    expiresAt: Date;
    createdAt: Date;
    ipAddress: string | null;
    userAgent: string | null;
  };
  account: AccountSummary;
}

const GENERIC_SIGNIN_ERROR_MESSAGE = "Invalid email or password.";

function mapRuleError(error: unknown): never {
  if (error instanceof AuthRuleError) {
    throw new AuthServiceError(error.code, 400, error.message);
  }
  throw error;
}

function toAccountSummary(row: {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  timezone: string;
  emailVerified: boolean;
  emailConfirmedAt: Date | null;
  status: AccountStatus;
  identityStatus: IdentityStatus;
  isAdmin: boolean;
  activeRole: Role | null;
  clientProfile?: { status: RoleProfileStatus } | null;
  freelancerProfile?: { status: RoleProfileStatus } | null;
}): AccountSummary {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    avatarUrl: row.avatarUrl,
    timezone: row.timezone,
    emailVerified: row.emailVerified,
    emailConfirmedAt: row.emailConfirmedAt,
    status: row.status,
    identityStatus: row.identityStatus,
    isAdmin: row.isAdmin,
    activeRole: row.activeRole,
    clientProfileStatus: row.clientProfile?.status ?? null,
    freelancerProfileStatus: row.freelancerProfile?.status ?? null,
  };
}

function buildConfirmUrl(rawToken: string, appUrl?: string): string {
  const base = (appUrl ?? getEnv().APP_URL).replace(/\/+$/, "");
  return `${base}/verify-email?token=${encodeURIComponent(rawToken)}`;
}

async function resolveRequestHeaders(
  explicit?: HeadersInit,
): Promise<Headers> {
  if (explicit) {
    return new Headers(explicit);
  }
  const incoming = await nextHeaders();
  return new Headers(incoming);
}

/**
 * Registers a new public Client or Freelancer account (R01-R02).
 * Refuses Admin role, enforces 15-128 char password + breach check, creates starting RoleProfile,
 * issues a single-use 24h SHA-256 hashed ConfirmEmail PurposeToken, and sends branded React Email.
 */
export async function registerAccount(
  input: RegisterAccountInput,
  deps?: AuthServiceDeps,
): Promise<RegisterAccountResult> {
  let email: string;
  let displayName: string;
  let role: PublicStartingRole;
  try {
    email = normalizeEmail(input.email);
    displayName = validateDisplayName(input.displayName);
    validatePasswordLength(input.password);
    role = validatePublicStartingRole(input.role);
  } catch (error) {
    mapRuleError(error);
  }

  // Explicit normalized duplicate check (Better Auth with autoSignIn: false returns a synthetic user on duplicate)
  const existing = await db.account.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) {
    throw new AuthServiceError(
      "EMAIL_ALREADY_EXISTS",
      409,
      "An account with this email address already exists.",
    );
  }

  let createdAccountId: string;
  try {
    const signUpResult = await auth.api.signUpEmail({
      body: {
        email,
        password: input.password,
        name: displayName,
      },
    });
    createdAccountId = signUpResult.user.id;
  } catch (error) {
    if (error instanceof APIError) {
      const code = error.body?.code;
      if (code === "PASSWORD_COMPROMISED") {
        throw new AuthServiceError(
          "PASSWORD_COMPROMISED",
          400,
          error.body?.message ??
            "This password appears in a known data breach. Please choose a different passphrase.",
        );
      }
      if (code === "PASSWORD_TOO_SHORT") {
        throw new AuthServiceError(
          "PASSWORD_TOO_SHORT",
          400,
          "Passphrase must be at least 15 characters long.",
        );
      }
      if (code === "PASSWORD_TOO_LONG") {
        throw new AuthServiceError(
          "PASSWORD_TOO_LONG",
          400,
          "Passphrase must be at most 128 characters long.",
        );
      }
      if (code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") {
        throw new AuthServiceError(
          "EMAIL_ALREADY_EXISTS",
          409,
          "An account with this email address already exists.",
        );
      }
    }
    throw error;
  }

  // Verify the account actually exists in DB (guards against concurrent duplicate synthetic responses)
  const persisted = await db.account.findUnique({
    where: { id: createdAccountId },
    select: { id: true },
  });
  if (!persisted) {
    throw new AuthServiceError(
      "EMAIL_ALREADY_EXISTS",
      409,
      "An account with this email address already exists.",
    );
  }

  const now = (deps?.now ?? (() => new Date()))();
  const rawToken = generateOpaqueToken();
  const tokenHash = hashOpaqueToken(rawToken);
  const expiresAt = new Date(now.getTime() + PURPOSE_TOKEN_TTL_MS.ConfirmEmail);

  const { accountRow, purposeTokenId } = await db.$transaction(async (tx) => {
    const updatedAccount = await tx.account.update({
      where: { id: createdAccountId },
      data: {
        activeRole: role,
        passwordSetAt: now,
        ...(role === "Client"
          ? { clientProfile: { create: { status: "Incomplete" } } }
          : { freelancerProfile: { create: { status: "Incomplete" } } }),
      },
      include: {
        clientProfile: { select: { status: true } },
        freelancerProfile: { select: { status: true } },
      },
    });

    const tokenRow = await tx.purposeToken.create({
      data: {
        accountId: createdAccountId,
        purpose: "ConfirmEmail",
        tokenHash,
        expiresAt,
      },
      select: { id: true },
    });

    return { accountRow: updatedAccount, purposeTokenId: tokenRow.id };
  });

  const confirmUrl = buildConfirmUrl(rawToken, deps?.appUrl);
  const emailDelivery = await sendConfirmEmail(
    {
      to: accountRow.email,
      displayName: accountRow.displayName,
      confirmUrl,
      tokenId: purposeTokenId,
    },
    deps?.emailTransport,
  );

  return {
    account: toAccountSummary(accountRow),
    roleProfileStatus: "Incomplete",
    emailDelivery,
  };
}

/**
 * Consumes a single-use 24h ConfirmEmail PurposeToken atomically and marks the Account verified.
 */
export async function confirmEmail(
  rawToken: string,
  deps?: Pick<AuthServiceDeps, "now">,
): Promise<ConfirmEmailResult> {
  const trimmed = typeof rawToken === "string" ? rawToken.trim() : "";
  if (!trimmed) {
    throw new AuthServiceError(
      "INVALID_TOKEN",
      400,
      "Confirmation link is invalid or incomplete.",
    );
  }

  const tokenHash = hashOpaqueToken(trimmed);
  const now = (deps?.now ?? (() => new Date()))();

  return db.$transaction(async (tx) => {
    const existing = await tx.purposeToken.findUnique({
      where: { tokenHash },
      include: {
        account: {
          select: { id: true, email: true },
        },
      },
    });

    if (!existing || existing.purpose !== "ConfirmEmail") {
      throw new AuthServiceError(
        "INVALID_TOKEN",
        400,
        "This confirmation link is invalid.",
      );
    }

    if (existing.usedAt !== null) {
      throw new AuthServiceError(
        "TOKEN_ALREADY_USED",
        400,
        "This confirmation link has already been used or superseded.",
      );
    }

    if (existing.expiresAt <= now) {
      throw new AuthServiceError(
        "TOKEN_EXPIRED",
        400,
        "This confirmation link has expired. Request a fresh link from your dashboard.",
      );
    }

    // Conditional update prevents concurrent replay races
    const consumed = await tx.purposeToken.updateMany({
      where: {
        id: existing.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });

    if (consumed.count !== 1) {
      throw new AuthServiceError(
        "TOKEN_ALREADY_USED",
        400,
        "This confirmation link has already been used or superseded.",
      );
    }

    await tx.account.update({
      where: { id: existing.accountId },
      data: {
        emailVerified: true,
        emailConfirmedAt: now,
      },
    });

    return {
      accountId: existing.account.id,
      email: existing.account.email,
      emailConfirmedAt: now,
    };
  });
}

/**
 * Re-issues a single-use 24h ConfirmEmail PurposeToken:
 * - Enforces max 3 links of ANY purpose per rolling 15 minutes (R02)
 * - Invalidates all earlier unused ConfirmEmail tokens for this account
 * - Dispatches branded confirmation email
 */
export async function resendConfirmationEmail(
  accountId: string,
  deps?: AuthServiceDeps,
): Promise<ResendConfirmationResult> {
  const account = await db.account.findUnique({
    where: { id: accountId },
    select: {
      id: true,
      email: true,
      displayName: true,
      emailVerified: true,
    },
  });

  if (!account) {
    throw new AuthServiceError("ACCOUNT_NOT_FOUND", 404, "Account not found.");
  }

  if (account.emailVerified) {
    return { alreadyVerified: true };
  }

  const now = (deps?.now ?? (() => new Date()))();
  const windowStart = new Date(now.getTime() - PURPOSE_TOKEN_LIMIT_WINDOW_MS);

  const recentTokens = await db.purposeToken.findMany({
    where: {
      accountId: account.id,
      createdAt: { gt: windowStart },
    },
    select: { createdAt: true },
    orderBy: { createdAt: "asc" },
  });

  const throttle = canIssuePurposeToken(
    recentTokens.map((t) => t.createdAt),
    now,
  );
  if (!throttle.allowed) {
    throw new AuthServiceError(
      "RATE_LIMITED",
      429,
      "Too many verification links requested. Please wait a few minutes before trying again.",
      { retryAfterMs: throttle.retryAfterMs },
    );
  }

  const rawToken = generateOpaqueToken();
  const tokenHash = hashOpaqueToken(rawToken);
  const expiresAt = new Date(now.getTime() + PURPOSE_TOKEN_TTL_MS.ConfirmEmail);

  const created = await db.$transaction(async (tx) => {
    await tx.purposeToken.updateMany({
      where: {
        accountId: account.id,
        purpose: "ConfirmEmail",
        usedAt: null,
      },
      data: { usedAt: now },
    });

    return tx.purposeToken.create({
      data: {
        accountId: account.id,
        purpose: "ConfirmEmail",
        tokenHash,
        expiresAt,
      },
      select: { id: true },
    });
  });

  const confirmUrl = buildConfirmUrl(rawToken, deps?.appUrl);
  const emailDelivery = await sendConfirmEmail(
    {
      to: account.email,
      displayName: account.displayName,
      confirmUrl,
      tokenId: created.id,
    },
    deps?.emailTransport,
  );

  return {
    alreadyVerified: false,
    expiresAt,
    emailDelivery,
  };
}

/**
 * Authenticates an account via Better Auth email + password.
 * Allows unconfirmed users to sign in (R02 soft gate); returns identical generic errors
 * for unknown emails and wrong passwords.
 */
export async function signInAccount(
  input: SignInAccountInput,
  requestHeaders?: HeadersInit,
): Promise<SignInAccountResult> {
  let normalizedEmail: string;
  try {
    normalizedEmail = normalizeEmail(input.email);
  } catch {
    throw new AuthServiceError(
      "INVALID_CREDENTIALS",
      401,
      GENERIC_SIGNIN_ERROR_MESSAGE,
    );
  }

  if (typeof input.password !== "string" || input.password.length === 0) {
    throw new AuthServiceError(
      "INVALID_CREDENTIALS",
      401,
      GENERIC_SIGNIN_ERROR_MESSAGE,
    );
  }

  const hdrs = await resolveRequestHeaders(requestHeaders);

  let response: Response;
  try {
    response = await auth.api.signInEmail({
      body: {
        email: normalizedEmail,
        password: input.password,
      },
      headers: hdrs,
      asResponse: true,
    });
  } catch (error) {
    if (error instanceof APIError) {
      if (error.body?.code === "ACCOUNT_LOCKED" || error.statusCode === 429) {
        const retryHeader = error.headers
          ? new Headers(error.headers).get("retry-after")
          : null;
        const retrySeconds = retryHeader ? Number(retryHeader) : NaN;
        throw new AuthServiceError(
          "ACCOUNT_LOCKED",
          429,
          error.body?.message ?? ACCOUNT_LOCKED_MESSAGE,
          Number.isFinite(retrySeconds) && retrySeconds > 0
            ? { retryAfterMs: retrySeconds * 1000 }
            : undefined,
        );
      }
      throw new AuthServiceError(
        "INVALID_CREDENTIALS",
        401,
        GENERIC_SIGNIN_ERROR_MESSAGE,
      );
    }
    throw error;
  }

  if (!response.ok) {
    if (response.status === 429) {
      const retryHeader = response.headers.get("retry-after");
      const retrySeconds = retryHeader ? Number(retryHeader) : NaN;
      throw new AuthServiceError(
        "ACCOUNT_LOCKED",
        429,
        ACCOUNT_LOCKED_MESSAGE,
        Number.isFinite(retrySeconds) && retrySeconds > 0
          ? { retryAfterMs: retrySeconds * 1000 }
          : undefined,
      );
    }
    throw new AuthServiceError(
      "INVALID_CREDENTIALS",
      401,
      GENERIC_SIGNIN_ERROR_MESSAGE,
    );
  }

  const accountRow = await db.account.findUnique({
    where: { email: normalizedEmail },
    include: {
      clientProfile: { select: { status: true } },
      freelancerProfile: { select: { status: true } },
    },
  });

  if (!accountRow) {
    throw new AuthServiceError(
      "INVALID_CREDENTIALS",
      401,
      GENERIC_SIGNIN_ERROR_MESSAGE,
    );
  }

  if (accountRow.status !== "Active") {
    throw new AuthServiceError(
      "ACCOUNT_SUSPENDED",
      403,
      "This account is currently suspended.",
    );
  }

  return {
    account: toAccountSummary(accountRow),
    setCookies: response.headers.getSetCookie(),
  };
}

/**
 * Revokes the current database session immediately via Better Auth and returns cookie-clearing headers.
 */
export async function signOutAccount(
  requestHeaders?: HeadersInit,
): Promise<SignOutAccountResult> {
  const hdrs = await resolveRequestHeaders(requestHeaders);
  const response = await auth.api.signOut({
    headers: hdrs,
    asResponse: true,
  });

  return {
    ok: true,
    setCookies: response.headers.getSetCookie(),
  };
}

/**
 * Reads the live DB session via Better Auth (cookieCache disabled) and hydrates Kinetix Account fields.
 * Enforces the 24-hour absolute session cap as belt-and-braces protection.
 */
export async function getCurrentSession(
  requestHeaders?: HeadersInit,
): Promise<ActiveSession | null> {
  const hdrs = await resolveRequestHeaders(requestHeaders);
  const sessionResult = await auth.api.getSession({ headers: hdrs });

  if (!sessionResult?.session || !sessionResult?.user) {
    return null;
  }

  const createdAt = new Date(sessionResult.session.createdAt);
  const expiresAt = new Date(sessionResult.session.expiresAt);

  if (!isSessionWithinAbsoluteCap(createdAt, new Date())) {
    await db.session.deleteMany({
      where: { token: sessionResult.session.token },
    });
    return null;
  }

  const accountRow = await db.account.findUnique({
    where: { id: sessionResult.user.id },
    include: {
      clientProfile: { select: { status: true } },
      freelancerProfile: { select: { status: true } },
    },
  });

  if (!accountRow || accountRow.status !== "Active") {
    return null;
  }

  return {
    session: {
      id: sessionResult.session.id,
      token: sessionResult.session.token,
      expiresAt,
      createdAt,
      ipAddress: sessionResult.session.ipAddress ?? null,
      userAgent: sessionResult.session.userAgent ?? null,
    },
    account: toAccountSummary(accountRow),
  };
}

export async function requireSession(
  requestHeaders?: HeadersInit,
): Promise<ActiveSession> {
  const active = await getCurrentSession(requestHeaders);
  if (!active) {
    throw new AuthServiceError(
      "UNAUTHORIZED",
      401,
      "Authentication required.",
    );
  }
  return active;
}
