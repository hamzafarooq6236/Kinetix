import "server-only";
import { hashPassword } from "better-auth/crypto";
import { Prisma } from "@/generated/prisma/client";
import { AUDIT_ACTIONS, recordAuditEvent } from "@/server/audit-service";
import {
  type AccountSummary,
  type ActiveSession,
  AuthServiceError,
  requireSession,
} from "@/server/auth-service";
import {
  type BreachCheckOptions,
  PASSWORD_COMPROMISED_MESSAGE,
  checkPasswordBreach,
} from "@/server/auth/breach-check";
import { db } from "@/server/infra/db";
import {
  AuthRuleError,
  normalizeEmail,
  validateDisplayName,
  validatePasswordLength,
} from "@/server/rules/auth";

export interface CreateAdminAccountInput {
  email: string;
  password: string;
  displayName: string;
}

export interface CreateAdminAccountDeps {
  actorId?: string | null;
  reason?: string;
  provisionedVia?: string;
  breachCheck?: BreachCheckOptions;
  now?: () => Date;
}

export interface CreateAdminAccountResult {
  account: AccountSummary;
  auditEventId: string;
}

function mapRuleError(error: unknown): never {
  if (error instanceof AuthRuleError) {
    throw new AuthServiceError(error.code, 400, error.message);
  }
  throw error;
}

/**
 * Privately provisions a verified Admin account (R01).
 * - Enforces email normalization, 15-128 char passphrase, and breach check
 * - Rejects duplicate emails
 * - Creates Account with `isAdmin: true`, `emailVerified: true`, `activeRole: null`,
 *   and strictly ZERO `ClientProfile` or `FreelancerProfile` rows
 * - Stores scrypt password hash via Better Auth's password hasher
 * - Records an `ADMIN_PROVISIONED` append-only audit event inside the same transaction
 */
export async function createAdminAccount(
  input: CreateAdminAccountInput,
  deps?: CreateAdminAccountDeps,
): Promise<CreateAdminAccountResult> {
  let email: string;
  let displayName: string;
  try {
    email = normalizeEmail(input.email);
    displayName = validateDisplayName(input.displayName);
    validatePasswordLength(input.password);
  } catch (error) {
    mapRuleError(error);
  }

  const breachResult = await checkPasswordBreach(
    input.password,
    deps?.breachCheck,
  );
  if (breachResult.compromised) {
    throw new AuthServiceError(
      "PASSWORD_COMPROMISED",
      400,
      PASSWORD_COMPROMISED_MESSAGE,
    );
  }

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

  const passwordHash = await hashPassword(input.password);
  const now = (deps?.now ?? (() => new Date()))();

  try {
    const { createdAccount, auditEvent } = await db.$transaction(async (tx) => {
      const account = await tx.account.create({
        data: {
          email,
          displayName,
          emailVerified: true,
          emailConfirmedAt: now,
          status: "Active",
          identityStatus: "None",
          isAdmin: true,
          activeRole: null,
          passwordSetAt: now,
        },
      });

      await tx.credential.create({
        data: {
          accountId: account.id,
          providerAccountId: account.id,
          providerId: "credential",
          password: passwordHash,
        },
      });

      const audit = await recordAuditEvent(
        {
          actorId: deps?.actorId ?? null,
          action: AUDIT_ACTIONS.ADMIN_PROVISIONED,
          targetType: "Account",
          targetId: account.id,
          outcome: "Success",
          reason: deps?.reason ?? "Private CLI admin provisioning",
          detail: {
            email: account.email,
            displayName: account.displayName,
            provisionedVia: deps?.provisionedVia ?? "cli",
            breachCheckPath: breachResult.path,
          },
        },
        tx,
      );

      return { createdAccount: account, auditEvent: audit };
    });

    return {
      account: {
        id: createdAccount.id,
        email: createdAccount.email,
        displayName: createdAccount.displayName,
        avatarUrl: createdAccount.avatarUrl,
        timezone: createdAccount.timezone,
        emailVerified: createdAccount.emailVerified,
        emailConfirmedAt: createdAccount.emailConfirmedAt,
        status: createdAccount.status,
        identityStatus: createdAccount.identityStatus,
        isAdmin: createdAccount.isAdmin,
        activeRole: createdAccount.activeRole,
        clientProfileStatus: null,
        freelancerProfileStatus: null,
      },
      auditEventId: auditEvent.id,
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AuthServiceError(
        "EMAIL_ALREADY_EXISTS",
        409,
        "An account with this email address already exists.",
      );
    }
    throw error;
  }
}

/**
 * Enforces an active live Admin session (R01):
 * - Rejects unauthenticated requests with 401 `UNAUTHORIZED`
 * - Rejects non-Admin accounts (or any Admin holding marketplace roles) with 403 `ADMIN_REQUIRED`
 */
export async function requireAdminSession(
  requestHeaders?: HeadersInit,
): Promise<ActiveSession> {
  const active = await requireSession(requestHeaders);

  if (!active.account.isAdmin) {
    throw new AuthServiceError(
      "ADMIN_REQUIRED",
      403,
      "Administrator access is required.",
    );
  }

  if (
    active.account.activeRole !== null ||
    active.account.clientProfileStatus !== null ||
    active.account.freelancerProfileStatus !== null
  ) {
    throw new AuthServiceError(
      "ADMIN_REQUIRED",
      403,
      "Administrator accounts cannot hold Client or Freelancer marketplace roles.",
    );
  }

  return active;
}
