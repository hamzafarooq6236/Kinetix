import { describe, expect, it, vi } from "vitest";
import {
  AuthRuleError,
  PURPOSE_TOKEN_TTL_MS,
  canIssuePurposeToken,
  generateOpaqueToken,
  hashOpaqueToken,
  normalizeEmail,
  parseHibpRangeMatch,
  validateDisplayName,
  validatePasswordLength,
  validatePublicStartingRole,
} from "@/server/rules/auth";
import { isInLocalBreachedCorpus } from "@/server/rules/breached-passwords";
import { checkPasswordBreach } from "@/server/auth/breach-check";
import { applyDevRedirect } from "@/server/infra/email/transport";

describe("auth domain rules (R01-R02)", () => {
  describe("normalizeEmail", () => {
    it("trims whitespace and lowercases valid emails", () => {
      expect(normalizeEmail("  Alice.Khan+dev@Example.COM  ")).toBe(
        "alice.khan+dev@example.com",
      );
    });

    it.each(["", "   ", "not-an-email", "a@b", "alice khan@example.com", "a@@example.com"])(
      "rejects invalid email %j",
      (raw) => {
        expect(() => normalizeEmail(raw)).toThrowError(AuthRuleError);
        try {
          normalizeEmail(raw);
        } catch (err) {
          expect((err as AuthRuleError).code).toBe("INVALID_EMAIL");
        }
      },
    );
  });

  describe("validatePasswordLength", () => {
    it("rejects 14 characters and accepts exact 15 and 128 boundaries", () => {
      expect(() => validatePasswordLength("a".repeat(14))).toThrowError(AuthRuleError);
      expect(() => validatePasswordLength("a".repeat(15))).not.toThrow();
      expect(() => validatePasswordLength("a".repeat(128))).not.toThrow();
      expect(() => validatePasswordLength("a".repeat(129))).toThrowError(AuthRuleError);
    });

    it("preserves leading, trailing, and interior spaces verbatim without trimming", () => {
      // Exact 15 characters including leading/trailing spaces: must NOT be trimmed down to 11.
      const paddedPassphrase = "  my pass phr  ";
      expect(paddedPassphrase.length).toBe(15);
      expect(() => validatePasswordLength(paddedPassphrase)).not.toThrow();
    });
  });

  describe("validateDisplayName", () => {
    it("trims valid display names and rejects blank or overly short names", () => {
      expect(validateDisplayName("  Amina Tariq  ")).toBe("Amina Tariq");
      expect(() => validateDisplayName("   ")).toThrowError(AuthRuleError);
      expect(() => validateDisplayName("A")).toThrowError(AuthRuleError);
    });
  });

  describe("validatePublicStartingRole", () => {
    it("accepts only Client and Freelancer for public signup", () => {
      expect(validatePublicStartingRole("Client")).toBe("Client");
      expect(validatePublicStartingRole("Freelancer")).toBe("Freelancer");
    });

    it.each(["Admin", "admin", "client", "freelancer", "", "SuperAdmin"])(
      "rejects non-public starting role %j",
      (role) => {
        expect(() => validatePublicStartingRole(role)).toThrowError(AuthRuleError);
        try {
          validatePublicStartingRole(role);
        } catch (err) {
          expect((err as AuthRuleError).code).toBe("INVALID_STARTING_ROLE");
        }
      },
    );
  });

  describe("opaque tokens & hashing", () => {
    it("hashes opaque tokens with standard SHA-256 hex", () => {
      // Independent FIPS 180-4 test vector for "abc"
      expect(hashOpaqueToken("abc")).toBe(
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      );
    });

    it("generates distinct 256-bit base64url opaque tokens", () => {
      const a = generateOpaqueToken();
      const b = generateOpaqueToken();
      expect(a).not.toBe(b);
      expect(a.length).toBe(43);
      expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    });
  });

  describe("purpose token TTLs and 3-per-15m rolling throttle", () => {
    it("matches R02 TTL constants", () => {
      expect(PURPOSE_TOKEN_TTL_MS.ConfirmEmail).toBe(24 * 60 * 60 * 1000);
      expect(PURPOSE_TOKEN_TTL_MS.ChangeEmail).toBe(24 * 60 * 60 * 1000);
      expect(PURPOSE_TOKEN_TTL_MS.ResetPassword).toBe(30 * 60 * 1000);
    });

    it("enforces max 3 links of any purpose per rolling 15 minutes", () => {
      const now = new Date("2026-12-21T12:00:00.000Z");
      const m = (minsAgo: number) => new Date(now.getTime() - minsAgo * 60_000);

      expect(canIssuePurposeToken([m(10), m(5)], now)).toEqual({
        allowed: true,
        countInWindow: 2,
        retryAfterMs: 0,
      });

      const blocked = canIssuePurposeToken([m(14), m(8), m(2)], now);
      expect(blocked.allowed).toBe(false);
      expect(blocked.countInWindow).toBe(3);
      expect(blocked.retryAfterMs).toBe(60_000);

      // Once the oldest link hits exactly 15 minutes old, issuing is allowed again.
      const unblocked = canIssuePurposeToken([m(15), m(8), m(2)], now);
      expect(unblocked.allowed).toBe(true);
      expect(unblocked.countInWindow).toBe(2);
      expect(unblocked.retryAfterMs).toBe(0);
    });
  });

  describe("breached password corpus and HIBP range parsing", () => {
    it("detects bundled compromised passphrases and ignores high-entropy passphrases", () => {
      expect(isInLocalBreachedCorpus("correct horse battery staple")).toBe(true);
      expect(isInLocalBreachedCorpus("Correct Horse Battery Staple")).toBe(true);
      expect(isInLocalBreachedCorpus("password1234567890")).toBe(true);
      expect(isInLocalBreachedCorpus("qwertyuiopasdfghjkl")).toBe(true);
      expect(
        isInLocalBreachedCorpus("kinetix-c49f-timber-9182-horizon-quartz"),
      ).toBe(false);
    });

    it("parses HIBP range suffix counts and treats padded :0 entries as clean", () => {
      const body = [
        "00000000000000000000000000000000000:0",
        "1E4C9B93F3F0682250B6CF8331B7EE68FD8:3861493",
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:0",
      ].join("\r\n");

      expect(parseHibpRangeMatch(body, "1E4C9B93F3F0682250B6CF8331B7EE68FD8")).toBe(
        3861493,
      );
      expect(parseHibpRangeMatch(body, "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")).toBe(0);
      expect(parseHibpRangeMatch(body, "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB")).toBe(0);
    });
  });

  describe("checkPasswordBreach (HIBP k-anonymity + 2s timeout fallback)", () => {
    it("queries HIBP with only 5-char SHA-1 prefix and Add-Padding, logging hibp path without password", async () => {
      const secretPw = "unique-hibp-hit-passphrase-2026";
      // Independent SHA-1 of "unique-hibp-hit-passphrase-2026" computed via Node crypto in test helper
      const { createHash } = await import("node:crypto");
      const sha1 = createHash("sha1").update(secretPw, "utf8").digest("hex").toUpperCase();
      const prefix = sha1.slice(0, 5);
      const suffix = sha1.slice(5);

      const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
        expect(String(url)).toBe(`https://api.pwnedpasswords.com/range/${prefix}`);
        const headers = new Headers(init?.headers);
        expect(headers.get("Add-Padding")).toBe("true");
        expect(init?.signal).toBeDefined();
        return new Response(`${suffix}:12\r\n`, { status: 200 });
      });

      const logs: Record<string, unknown>[] = [];
      const result = await checkPasswordBreach(secretPw, {
        fetchImpl: fetchMock as unknown as typeof fetch,
        onLog: (entry) => logs.push(entry),
      });

      expect(result).toEqual({ compromised: true, path: "hibp" });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(logs).toHaveLength(1);
      expect(logs[0]?.breachCheckPath).toBe("hibp");
      const serialized = JSON.stringify(logs);
      expect(serialized).not.toContain(secretPw);
      expect(serialized).not.toContain(sha1);
    });

    it("falls back to local breached corpus on timeout and logs local path without password", async () => {
      const compromisedPw = "correct horse battery staple";
      const fetchMock = vi.fn(async (_url: string | URL, init?: RequestInit) => {
        return await new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(init.signal?.reason ?? new DOMException("Aborted", "TimeoutError"));
          });
        });
      });

      const logs: Record<string, unknown>[] = [];
      const result = await checkPasswordBreach(compromisedPw, {
        fetchImpl: fetchMock as unknown as typeof fetch,
        timeoutMs: 30,
        onLog: (entry) => logs.push(entry),
      });

      expect(result).toEqual({ compromised: true, path: "local" });
      expect(logs).toHaveLength(1);
      expect(logs[0]?.breachCheckPath).toBe("local");
      expect(JSON.stringify(logs)).not.toContain(compromisedPw);
    });

    it("falls back cleanly to local corpus on HTTP 503 and allows non-breached passphrase", async () => {
      const cleanPw = "kinetix-local-fallback-clean-passphrase-99";
      const fetchMock = vi.fn(async () => new Response("Service Unavailable", { status: 503 }));
      const logs: Record<string, unknown>[] = [];

      const result = await checkPasswordBreach(cleanPw, {
        fetchImpl: fetchMock as unknown as typeof fetch,
        onLog: (entry) => logs.push(entry),
      });

      expect(result).toEqual({ compromised: false, path: "local" });
      expect(logs[0]?.breachCheckPath).toBe("local");
      expect(JSON.stringify(logs)).not.toContain(cleanPw);
    });
  });

  describe("applyDevRedirect (RESEND_DEV_REDIRECT_TO)", () => {
    it("rewrites recipient and annotates subject and header when dev redirect is configured", () => {
      const redirected = applyDevRedirect(
        {
          to: "signup-user@example.com",
          subject: "Confirm your Kinetix email address",
          html: "<p>Hi</p>",
          text: "Hi",
          headers: { "X-Kinetix-Purpose": "ConfirmEmail" },
        },
        "developer@verified.dev",
      );

      expect(redirected.to).toBe("developer@verified.dev");
      expect(redirected.subject).toBe(
        "[Intended for: signup-user@example.com] Confirm your Kinetix email address",
      );
      expect(redirected.headers["X-Kinetix-Intended-To"]).toBe(
        "signup-user@example.com",
      );
      expect(redirected.headers["X-Kinetix-Purpose"]).toBe("ConfirmEmail");
    });

    it("leaves recipient and subject unchanged when redirect is unset or matches recipient", () => {
      const msg = {
        to: "developer@verified.dev",
        subject: "Confirm your Kinetix email address",
        html: "<p>Hi</p>",
        text: "Hi",
      };

      expect(applyDevRedirect(msg, undefined)).toEqual({
        to: "developer@verified.dev",
        subject: "Confirm your Kinetix email address",
        headers: {},
      });
      expect(applyDevRedirect(msg, "DEVELOPER@VERIFIED.DEV")).toEqual({
        to: "developer@verified.dev",
        subject: "Confirm your Kinetix email address",
        headers: {},
      });
    });
  });
});
