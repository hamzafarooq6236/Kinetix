import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/server/infra/db";
import { getEnv } from "@/server/infra/env";
import { kinetixBreachCheckPlugin } from "./breach-check";

export const SESSION_IDLE_TIMEOUT_SECONDS = 60 * 30; // 30 minutes sliding
export const SESSION_UPDATE_AGE_SECONDS = 60; // slide at most once per minute
export const SESSION_ABSOLUTE_MAX_SECONDS = 60 * 60 * 24; // 24 hours absolute

const env = getEnv();

const trustedOrigins = Array.from(
  new Set([env.APP_URL, env.CADDY_HTTPS_URL, env.BETTER_AUTH_URL]),
);

/**
 * Internal Better Auth configuration.
 * Callers must go through `src/server/auth-service.ts`, never directly here.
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
            const cap = new Date(
              new Date(created).getTime() + SESSION_ABSOLUTE_MAX_SECONDS * 1000,
            );
            if (new Date(data.expiresAt) > cap) {
              return { data: { ...data, expiresAt: cap } };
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
