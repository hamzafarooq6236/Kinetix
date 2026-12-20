import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/server/infra/db";
import { getEnv } from "@/server/infra/env";
import {
  LOCKOUT_LOOKBACK_MS,
  SESSION_ABSOLUTE_MS,
  SESSION_IDLE_MS,
  clampSessionExpiry,
  evaluateLockout,
} from "@/server/rules/session";
import { kinetixBreachCheckPlugin } from "./breach-check";

export const SESSION_IDLE_TIMEOUT_SECONDS = Math.floor(SESSION_IDLE_MS / 1000); // 30 minutes sliding
export const SESSION_UPDATE_AGE_SECONDS = 60; // slide at most once per minute
export const SESSION_ABSOLUTE_MAX_SECONDS = Math.floor(
  SESSION_ABSOLUTE_MS / 1000,
); // 24 hours absolute

export const ACCOUNT_LOCKED_MESSAGE =
  "Too many failed sign-in attempts. Please wait 15 minutes before trying again.";

const env = getEnv();

const trustedOrigins = Array.from(
  new Set([env.APP_URL, env.CADDY_HTTPS_URL, env.BETTER_AUTH_URL]),
);

function extractClientIp(headers?: Headers): string | null {
  if (!headers) return null;
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  return realIp || null;
}

/**
 * Internal Better Auth configuration.
 * Callers must go through `src/server/auth-service.ts` or `src/server/session-service.ts`.
 */
export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins,
  database: prismaAdapter(db, {
    provider: "postgresql",
    transaction: true,
  }),
  user: {
    modelName: "account",
    fields: {
      name: "displayName",
      image: "avatarUrl",
    },
  },
  account: {
    modelName: "credential",
    fields: {
      userId: "accountId",
      accountId: "providerAccountId",
    },
  },
  session: {
    modelName: "session",
    fields: {
      userId: "accountId",
    },
    expiresIn: SESSION_IDLE_TIMEOUT_SECONDS,
    updateAge: SESSION_UPDATE_AGE_SECONDS,
    freshAge: SESSION_ABSOLUTE_MAX_SECONDS,
    cookieCache: {
      enabled: false,
    },
  },
  verification: {
    modelName: "authToken",
    storeIdentifier: "hashed",
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 15,
    maxPasswordLength: 128,
    requireEmailVerification: false,
    autoSignIn: false,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 30,
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/email") return;
      const rawEmail =
        typeof ctx.body?.email === "string" ? ctx.body.email : "";
      const normalizedEmail = rawEmail.trim().toLowerCase();
      if (!normalizedEmail) return;

      const now = new Date();
      const lookbackStart = new Date(now.getTime() - LOCKOUT_LOOKBACK_MS);
      const recentAttempts = await db.loginAttempt.findMany({
        where: {
          email: normalizedEmail,
          at: { gte: lookbackStart },
        },
        select: { success: true, at: true },
        orderBy: { at: "asc" },
      });

      const lockout = evaluateLockout(recentAttempts, now);
      if (lockout.locked && lockout.lockedUntil) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((lockout.lockedUntil.getTime() - now.getTime()) / 1000),
        );
        throw new APIError(
          "TOO_MANY_REQUESTS",
          {
            code: "ACCOUNT_LOCKED",
            message: ACCOUNT_LOCKED_MESSAGE,
          },
          {
            "Retry-After": String(retryAfterSeconds),
          },
        );
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/email") return;
      const rawEmail =
        typeof ctx.body?.email === "string" ? ctx.body.email : "";
      const normalizedEmail = rawEmail.trim().toLowerCase();
      if (!normalizedEmail) return;

      const returned = ctx.context.returned;
      const failed = returned instanceof APIError;
      const ipAddress = extractClientIp(ctx.headers);
      let accountId: string | null = ctx.context.newSession?.user?.id ?? null;

      if (!accountId) {
        const account = await db.account.findUnique({
          where: { email: normalizedEmail },
          select: { id: true },
        });
        accountId = account?.id ?? null;
      }

      await db.loginAttempt.create({
        data: {
          email: normalizedEmail,
          accountId,
          success: !failed,
          ipAddress,
        },
      });
    }),
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const account = await db.account.findUnique({
            where: { id: session.userId },
            select: { status: true },
          });
          if (account && account.status !== "Active") {
            return false;
          }
          return { data: session };
        },
      },
      update: {
        before: async (data, ctx) => {
          const created = ctx?.context.session?.session.createdAt;
          if (created && data.expiresAt) {
            const proposed = new Date(data.expiresAt);
            const clamped = clampSessionExpiry(new Date(created), proposed);
            if (clamped.getTime() !== proposed.getTime()) {
              return { data: { ...data, expiresAt: clamped } };
            }
          }
          return { data };
        },
      },
    },
  },
  rateLimit: {
    enabled: false,
  },
  plugins: [kinetixBreachCheckPlugin(), nextCookies()],
});
