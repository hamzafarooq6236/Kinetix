import "server-only";
import { createHash } from "node:crypto";
import type { BetterAuthPlugin } from "better-auth";
import { APIError } from "better-auth/api";
import { tryGetCurrentAuthEndpointContext } from "@better-auth/core/context";
import { logInfo } from "@/server/infra/logger";
import { parseHibpRangeMatch } from "@/server/rules/auth";
import { isInLocalBreachedCorpus } from "@/server/rules/breached-passwords";

export const HIBP_RANGE_BASE_URL = "https://api.pwnedpasswords.com/range";
export const DEFAULT_HIBP_TIMEOUT_MS = 2_000;

export const BREACH_CHECK_PATHS = new Set<string>([
  "/sign-up/email",
  "/change-password",
  "/reset-password",
  "/admin/create-user",
  "/admin/set-user-password",
]);

export const PASSWORD_COMPROMISED_MESSAGE =
  "This password appears in a known data breach. Please choose a different passphrase.";

export type BreachCheckPath = "hibp" | "local";

export interface BreachCheckResult {
  compromised: boolean;
  path: BreachCheckPath;
}

export interface BreachCheckOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  onLog?: (entry: Record<string, unknown>) => void;
}

let testBreachCheckOverrides: BreachCheckOptions | null = null;

export function setBreachCheckDepsForTests(
  overrides: BreachCheckOptions | null,
): void {
  testBreachCheckOverrides = overrides;
}

function recordBreachCheckLog(
  entry: {
    breachCheckPath: BreachCheckPath;
    compromised: boolean;
    fallbackReason?: string;
  },
  onLog?: (entry: Record<string, unknown>) => void,
): void {
  const payload = {
    event: "auth.breach_check",
    breachCheckPath: entry.breachCheckPath,
    compromised: entry.compromised,
    ...(entry.fallbackReason ? { fallbackReason: entry.fallbackReason } : {}),
  };
  if (onLog) {
    onLog(payload);
    return;
  }
  logInfo("auth.breach_check", {
    breachCheckPath: entry.breachCheckPath,
    compromised: entry.compromised,
    ...(entry.fallbackReason ? { fallbackReason: entry.fallbackReason } : {}),
  });
}

/**
 * Checks whether a password is compromised via HIBP k-anonymity (5-char SHA-1 prefix + Add-Padding).
 * Falls back to the bundled compromised-password list on timeout (~2s) or HTTP/network error.
 * Logs ONLY `{ breachCheckPath: 'hibp' | 'local' }` — never the password or hash.
 */
export async function checkPasswordBreach(
  password: string,
  opts?: BreachCheckOptions,
): Promise<BreachCheckResult> {
  const effectiveOpts = opts ?? testBreachCheckOverrides ?? {};
  const fetchImpl = effectiveOpts.fetchImpl ?? globalThis.fetch;
  const timeoutMs = effectiveOpts.timeoutMs ?? DEFAULT_HIBP_TIMEOUT_MS;
  const onLog = effectiveOpts.onLog;

  const sha1Upper = createHash("sha1")
    .update(password, "utf8")
    .digest("hex")
    .toUpperCase();
  const prefix = sha1Upper.slice(0, 5);
  const suffix = sha1Upper.slice(5);

  try {
    const response = await fetchImpl(`${HIBP_RANGE_BASE_URL}/${prefix}`, {
      method: "GET",
      headers: {
        "Add-Padding": "true",
        "User-Agent": "Kinetix-Password-Check",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`HIBP HTTP ${response.status}`);
    }

    const body = await response.text();
    const compromised = parseHibpRangeMatch(body, suffix) > 0;
    recordBreachCheckLog(
      { breachCheckPath: "hibp", compromised },
      onLog,
    );
    return { compromised, path: "hibp" };
  } catch (error) {
    const fallbackReason =
      error instanceof Error ? error.name || "Error" : "UnknownError";
    const compromised = isInLocalBreachedCorpus(password);
    recordBreachCheckLog(
      { breachCheckPath: "local", compromised, fallbackReason },
      onLog,
    );
    return { compromised, path: "local" };
  }
}

export async function assertPasswordNotCompromised(
  password: string,
  opts?: BreachCheckOptions,
): Promise<BreachCheckResult> {
  const result = await checkPasswordBreach(password, opts);
  if (result.compromised) {
    throw APIError.from("BAD_REQUEST", {
      code: "PASSWORD_COMPROMISED",
      message: PASSWORD_COMPROMISED_MESSAGE,
    });
  }
  return result;
}

/**
 * Custom Better Auth plugin wrapping `ctx.password.hash` on password-setting endpoints
 * with Kinetix's 2s-timeout HIBP + local fallback breach check (Q21).
 */
export function kinetixBreachCheckPlugin(): BetterAuthPlugin {
  return {
    id: "kinetix-breach-check",
    init(ctx) {
      const originalHash = ctx.password.hash;
      return {
        context: {
          password: {
            ...ctx.password,
            async hash(password: string) {
              const endpointCtx = tryGetCurrentAuthEndpointContext();
              if (endpointCtx?.path && BREACH_CHECK_PATHS.has(endpointCtx.path)) {
                await assertPasswordNotCompromised(password);
              }
              return originalHash(password);
            },
          },
        },
      };
    },
  };
}
