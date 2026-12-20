import "server-only";
import { Prisma } from "@/generated/prisma/client";
import {
  AuthServiceError,
  type AuthServiceDeps,
} from "@/server/auth-service";
import { auth } from "@/server/auth/better-auth";
import {
  type BreachCheckOptions,
  PASSWORD_COMPROMISED_MESSAGE,
  checkPasswordBreach,
} from "@/server/auth/breach-check";
import { db } from "@/server/infra/db";
import {
  sendConfirmEmailChangeEmail,
  sendEmailChangeAlert,
  sendPasswordResetNotice,
  sendResetPasswordEmail,
} from "@/server/infra/email";
import type { EmailSendResult } from "@/server/infra/email/transport";
import { getEnv } from "@/server/infra/env";
import {
  AuthRuleError,
  PURPOSE_TOKEN_LIMIT_WINDOW_MS,
  PURPOSE_TOKEN_TTL_MS,
  canIssuePurposeToken,
  generateOpaqueToken,
  hashOpaqueToken,
  normalizeEmail,
  validatePasswordLength,
} from "@/server/rules/auth";
import { isSessionWithinAbsoluteCap } from "@/server/rules/session";

export interface SessionServiceDeps extends AuthServiceDeps {
  breachCheck?: BreachCheckOptions;
}

export interface RequestPasswordResetResult {
  accepted: true;
}

export interface ResetPasswordResult {
  accountId: string;
  email: string;
  passwordSetAt: Date;
}

export interface ActiveSessionView {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
  isCurrent: boolean;
}

export interface RevokeSessionResult {
  revokedSessionId: string;
}

export interface RevokeOtherSessionsResult {
  revokedCount: number;
}

export interface RequestEmailChangeResult {
  pendingEmail: string;
  expiresAt: Date;
  confirmEmailDelivery: EmailSendResult;
  alertEmailDelivery: EmailSendResult;
}

export interface ConfirmEmailChangeResult {
  accountId: string;
  previousEmail: string;
  email: string;
  emailConfirmedAt: Date;
}

export interface PendingEmailChangeView {
  pendingEmail: string;
  expiresAt: Date;
}

function mapRuleError(error: unknown): never {
  if (error instanceof AuthRuleError) {
    throw new AuthServiceError(error.code, 400, error.message);
  }
  throw error;
}

function resolveAppBaseUrl(appUrl?: string): string {
  return (appUrl ?? getEnv().APP_URL).replace(/\/+$/, "");
}

function buildResetUrl(rawToken: string, appUrl?: string): string {
  return `${resolveAppBaseUrl(appUrl)}/reset?token=${encodeURIComponent(rawToken)}`;
}

function buildEmailChangeConfirmUrl(rawToken: string, appUrl?: string): string {
  return `${resolveAppBaseUrl(appUrl)}/verify-email?type=email-change&token=${encodeURIComponent(rawToken)}`;
}

function buildRecoverUrl(appUrl?: string): string {
  return `${resolveAppBaseUrl(appUrl)}/recover`;
}

function buildSignInUrl(appUrl?: string): string {
  return `${resolveAppBaseUrl(appUrl)}/signin`;
}

/**
 * Initiates a password recovery email for the normalized address (R02 / Q4).
 * - ALWAYS returns neutral `{ accepted: true }` regardless of whether the email exists or is throttled.
 * - Enforces max 3 PurposeTokens of any purpose per rolling 15 minutes.
 * - Invalidates earlier unused ResetPassword tokens before issuing a new 30-minute single-use token.
 */
export async function requestPasswordReset(
  email: string,
  deps?: SessionServiceDeps,
): Promise<RequestPasswordResetResult> {
  let normalizedEmail: string;
  try {
    normalizedEmail = normalizeEmail(email);
  } catch {
    return { accepted: true };
  }

  const account = await db.account.findUnique({
    where: { email: normalizedEmail },
    select: {
      id: true,
      email: true,
      displayName: true,
    },
  });

  if (!account) {
    return { accepted: true };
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
    // Keep recovery strictly enumeration-safe while honoring the 3-links/15m cap.
    return { accepted: true };
  }

  const rawToken = generateOpaqueToken();
  const tokenHash = hashOpaqueToken(rawToken);
  const expiresAt = new Date(
    now.getTime() + PURPOSE_TOKEN_TTL_MS.ResetPassword,
  );

  const created = await db.$transaction(async (tx) => {
    await tx.purposeToken.updateMany({
      where: {
        accountId: account.id,
        purpose: "ResetPassword",
        usedAt: null,
      },
      data: { usedAt: now },
    });

    return tx.purposeToken.create({
      data: {
        accountId: account.id,
        purpose: "ResetPassword",
        tokenHash,
        expiresAt,
      },
      select: { id: true },
    });
  });

  await sendResetPasswordEmail(
    {
      to: account.email,
      displayName: account.displayName,
      resetUrl: buildResetUrl(rawToken, deps?.appUrl),
      tokenId: created.id,
    },
    deps?.emailTransport,
  );

  return { accepted: true };
}

/**
 * Completes password reset using a single-use 30-minute ResetPassword PurposeToken (R02):
 * - Validates token state, 15-128 char passphrase length, and breach check before consuming token.
 * - Updates credential password hash via Better Auth and stamps Account.passwordSetAt.
 * - Cancels any pending ChangeEmail tokens, marks reset token used, and immediately revokes ALL sessions.
 */
export async function resetPassword(
  rawToken: string,
  newPassword: string,
  deps?: SessionServiceDeps,
): Promise<ResetPasswordResult> {
  const trimmed = typeof rawToken === "string" ? rawToken.trim() : "";
  if (!trimmed) {
    throw new AuthServiceError(
      "INVALID_TOKEN",
      400,
      "Password reset link is invalid or incomplete.",
    );
  }

  const now = (deps?.now ?? (() => new Date()))();
  const tokenHash = hashOpaqueToken(trimmed);

  const existing = await db.purposeToken.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      accountId: true,
      purpose: true,
      expiresAt: true,
      usedAt: true,
    },
  });

  if (!existing || existing.purpose !== "ResetPassword") {
    throw new AuthServiceError(
      "INVALID_TOKEN",
      400,
      "This password reset link is invalid.",
    );
  }

  if (existing.usedAt !== null) {
    throw new AuthServiceError(
      "TOKEN_ALREADY_USED",
      400,
      "This password reset link has already been used or superseded.",
    );
  }

  if (existing.expiresAt <= now) {
    throw new AuthServiceError(
      "TOKEN_EXPIRED",
      400,
      "This password reset link has expired. Request a new recovery link.",
    );
  }

  try {
    validatePasswordLength(newPassword);
  } catch (error) {
    mapRuleError(error);
  }

  const breach = await checkPasswordBreach(newPassword, deps?.breachCheck);
  if (breach.compromised) {
    throw new AuthServiceError(
      "PASSWORD_COMPROMISED",
      400,
      PASSWORD_COMPROMISED_MESSAGE,
    );
  }

  const authCtx = await auth.$context;
  const passwordHash = await authCtx.password.hash(newPassword);

  const account = await db.$transaction(async (tx) => {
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
        "This password reset link has already been used or superseded.",
      );
    }

    // Password reset cancels all pending email change tokens (R02).
    await tx.purposeToken.updateMany({
      where: {
        accountId: existing.accountId,
        purpose: "ChangeEmail",
        usedAt: null,
      },
      data: { usedAt: now },
    });

    return tx.account.update({
      where: { id: existing.accountId },
      data: { passwordSetAt: now },
      select: {
        id: true,
        email: true,
        displayName: true,
        passwordSetAt: true,
      },
    });
  });

  await authCtx.internalAdapter.updatePassword(account.id, passwordHash);
  await authCtx.internalAdapter.deleteUserSessions(account.id);

  await sendPasswordResetNotice(
    {
      to: account.email,
      displayName: account.displayName,
      signInUrl: buildSignInUrl(deps?.appUrl),
      tokenId: existing.id,
    },
    deps?.emailTransport,
  );

  return {
    accountId: account.id,
    email: account.email,
    passwordSetAt: account.passwordSetAt,
  };
}

/**
 * Lists all live, unexpired sessions for an account without exposing opaque session tokens.
 */
export async function listActiveSessions(
  accountId: string,
  currentSessionId: string,
  deps?: Pick<SessionServiceDeps, "now">,
): Promise<ActiveSessionView[]> {
  const now = (deps?.now ?? (() => new Date()))();
  const rows = await db.session.findMany({
    where: { accountId },
    select: {
      id: true,
      createdAt: true,
      updatedAt: true,
      expiresAt: true,
      ipAddress: true,
      userAgent: true,
    },
    orderBy: { updatedAt: "desc" },
  });

  return rows
    .filter(
      (row) =>
        row.expiresAt > now && isSessionWithinAbsoluteCap(row.createdAt, now),
    )
    .map((row) => ({
      id: row.id,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      expiresAt: row.expiresAt,
      ipAddress: row.ipAddress,
      userAgent: row.userAgent,
      isCurrent: row.id === currentSessionId,
    }));
}

/**
 * Ownership-checked immediate revocation of a single DB session.
 */
export async function revokeSessionById(
  accountId: string,
  sessionId: string,
): Promise<RevokeSessionResult> {
  const trimmed = typeof sessionId === "string" ? sessionId.trim() : "";
  if (!trimmed) {
    throw new AuthServiceError("SESSION_NOT_FOUND", 404, "Session not found.");
  }

  const deleted = await db.session.deleteMany({
    where: {
      id: trimmed,
      accountId,
    },
  });

  if (deleted.count === 0) {
    throw new AuthServiceError("SESSION_NOT_FOUND", 404, "Session not found.");
  }

  return { revokedSessionId: trimmed };
}

/**
 * Immediately revokes every session belonging to the account except `currentSessionId`.
 */
export async function revokeOtherSessions(
  accountId: string,
  currentSessionId: string,
): Promise<RevokeOtherSessionsResult> {
  const deleted = await db.session.deleteMany({
    where: {
      accountId,
      id: { not: currentSessionId },
    },
  });

  return { revokedCount: deleted.count };
}

/**
 * Returns the latest unused, unexpired pending email change for display on `/profile`.
 */
export async function getPendingEmailChange(
  accountId: string,
  deps?: Pick<SessionServiceDeps, "now">,
): Promise<PendingEmailChangeView | null> {
  const now = (deps?.now ?? (() => new Date()))();
  const pending = await db.purposeToken.findFirst({
    where: {
      accountId,
      purpose: "ChangeEmail",
      usedAt: null,
      expiresAt: { gt: now },
      newEmail: { not: null },
    },
    select: {
      newEmail: true,
      expiresAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!pending?.newEmail) {
    return null;
  }

  return {
    pendingEmail: pending.newEmail,
    expiresAt: pending.expiresAt,
  };
}

/**
 * Requests an email address change (R02):
 * - Verifies current passphrase (satisfying recent-auth check), validates normalized new email & uniqueness.
 * - Enforces 3-links/15m cross-purpose throttle and invalidates earlier unused ChangeEmail tokens.
 * - Sends confirmation link to the NEW address AND security alert (without token) to the OLD address.
 */
export async function requestEmailChange(
  accountId: string,
  newEmail: string,
  currentPassword: string,
  deps?: SessionServiceDeps,
): Promise<RequestEmailChangeResult> {
  let normalizedNewEmail: string;
  try {
    normalizedNewEmail = normalizeEmail(newEmail);
  } catch (error) {
    mapRuleError(error);
  }

  if (typeof currentPassword !== "string" || currentPassword.length === 0) {
    throw new AuthServiceError(
      "INVALID_CREDENTIALS",
      401,
      "Current passphrase is incorrect.",
    );
  }

  const account = await db.account.findUnique({
    where: { id: accountId },
    select: {
      id: true,
      email: true,
      displayName: true,
      credentials: {
        where: { providerId: "credential" },
        select: { password: true },
        take: 1,
      },
    },
  });

  if (!account) {
    throw new AuthServiceError("ACCOUNT_NOT_FOUND", 404, "Account not found.");
  }

  const storedHash = account.credentials[0]?.password;
  if (!storedHash) {
    throw new AuthServiceError(
      "INVALID_CREDENTIALS",
      401,
      "Current passphrase is incorrect.",
    );
  }

  const authCtx = await auth.$context;
  const passwordValid = await authCtx.password.verify({
    hash: storedHash,
    password: currentPassword,
  });

  if (!passwordValid) {
    throw new AuthServiceError(
      "INVALID_CREDENTIALS",
      401,
      "Current passphrase is incorrect.",
    );
  }

  if (normalizedNewEmail === account.email) {
    throw new AuthServiceError(
      "EMAIL_UNCHANGED",
      400,
      "New email address must differ from your current email address.",
    );
  }

  const existingEmailOwner = await db.account.findUnique({
    where: { email: normalizedNewEmail },
    select: { id: true },
  });
  if (existingEmailOwner) {
    throw new AuthServiceError(
      "EMAIL_ALREADY_EXISTS",
      409,
      "An account with this email address already exists.",
    );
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
  const expiresAt = new Date(now.getTime() + PURPOSE_TOKEN_TTL_MS.ChangeEmail);

  const created = await db.$transaction(async (tx) => {
    await tx.purposeToken.updateMany({
      where: {
        accountId: account.id,
        purpose: "ChangeEmail",
        usedAt: null,
      },
      data: { usedAt: now },
    });

    return tx.purposeToken.create({
      data: {
        accountId: account.id,
        purpose: "ChangeEmail",
        newEmail: normalizedNewEmail,
        tokenHash,
        expiresAt,
      },
      select: { id: true },
    });
  });

  const [confirmEmailDelivery, alertEmailDelivery] = await Promise.all([
    sendConfirmEmailChangeEmail(
      {
        to: normalizedNewEmail,
        displayName: account.displayName,
        confirmUrl: buildEmailChangeConfirmUrl(rawToken, deps?.appUrl),
        tokenId: created.id,
      },
      deps?.emailTransport,
    ),
    sendEmailChangeAlert(
      {
        to: account.email,
        displayName: account.displayName,
        requestedNewEmail: normalizedNewEmail,
        recoverUrl: buildRecoverUrl(deps?.appUrl),
        tokenId: created.id,
      },
      deps?.emailTransport,
    ),
  ]);

  return {
    pendingEmail: normalizedNewEmail,
    expiresAt,
    confirmEmailDelivery,
    alertEmailDelivery,
  };
}

/**
 * Atomically verifies a single-use 24h ChangeEmail PurposeToken, verifies the new email is still unused,
 * updates Account.email + emailVerified + emailConfirmedAt, and marks the token used.
 */
export async function confirmEmailChange(
  rawToken: string,
  deps?: Pick<SessionServiceDeps, "now">,
): Promise<ConfirmEmailChangeResult> {
  const trimmed = typeof rawToken === "string" ? rawToken.trim() : "";
  if (!trimmed) {
    throw new AuthServiceError(
      "INVALID_TOKEN",
      400,
      "Email change link is invalid or incomplete.",
    );
  }

  const now = (deps?.now ?? (() => new Date()))();
  const tokenHash = hashOpaqueToken(trimmed);

  try {
    return await db.$transaction(async (tx) => {
      const existing = await tx.purposeToken.findUnique({
        where: { tokenHash },
        include: {
          account: {
            select: { id: true, email: true },
          },
        },
      });

      if (!existing || existing.purpose !== "ChangeEmail" || !existing.newEmail) {
        throw new AuthServiceError(
          "INVALID_TOKEN",
          400,
          "This email change link is invalid.",
        );
      }

      if (existing.usedAt !== null) {
        throw new AuthServiceError(
          "TOKEN_ALREADY_USED",
          400,
          "This email change link has already been used or cancelled.",
        );
      }

      if (existing.expiresAt <= now) {
        throw new AuthServiceError(
          "TOKEN_EXPIRED",
          400,
          "This email change link has expired. Request a new change from your profile.",
        );
      }

      let targetEmail: string;
      try {
        targetEmail = normalizeEmail(existing.newEmail);
      } catch (error) {
        mapRuleError(error);
      }

      const conflict = await tx.account.findFirst({
        where: {
          email: targetEmail,
          id: { not: existing.accountId },
        },
        select: { id: true },
      });

      if (conflict) {
        throw new AuthServiceError(
          "EMAIL_ALREADY_EXISTS",
          409,
          "This email address is already registered to another account.",
        );
      }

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
          "This email change link has already been used or cancelled.",
        );
      }

      await tx.account.update({
        where: { id: existing.accountId },
        data: {
          email: targetEmail,
          emailVerified: true,
          emailConfirmedAt: now,
        },
      });

      // Any lingering confirmation links for the previous email are no longer needed.
      await tx.purposeToken.updateMany({
        where: {
          accountId: existing.accountId,
          purpose: "ConfirmEmail",
          usedAt: null,
        },
        data: { usedAt: now },
      });

      return {
        accountId: existing.account.id,
        previousEmail: existing.account.email,
        email: targetEmail,
        emailConfirmedAt: now,
      };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AuthServiceError(
        "EMAIL_ALREADY_EXISTS",
        409,
        "This email address is already registered to another account.",
      );
    }
    throw error;
  }
}
