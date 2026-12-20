import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as registerRoute } from "@/app/api/auth/register/route";
import { POST as signinRoute } from "@/app/api/auth/signin/route";
import { POST as signoutRoute } from "@/app/api/auth/signout/route";
import { POST as confirmRoute } from "@/app/api/auth/confirm/route";
import { POST as resendRoute } from "@/app/api/auth/resend-confirmation/route";
import { proxy } from "@/proxy";
import { db, disconnectDb } from "@/server/infra/db";
import {
  createMemoryEmailTransport,
  setEmailTransportForTests,
} from "@/server/infra/email/transport";
import { setBreachCheckDepsForTests } from "@/server/auth/breach-check";
import {
  AuthServiceError,
  confirmEmail,
  getCurrentSession,
  registerAccount,
  resendConfirmationEmail,
  signInAccount,
  signOutAccount,
} from "@/server/auth-service";
import { hashOpaqueToken } from "@/server/rules/auth";
import { resetTestDatabase } from "../helpers/integration";

function extractTokenFromEmail(text: string, html: string): string {
  const pattern = /\/verify-email\?token=([A-Za-z0-9_-]+)/;
  const match = text.match(pattern) ?? html.match(pattern);
  if (!match?.[1]) {
    throw new Error("Expected confirmation link with token in email body");
  }
  return decodeURIComponent(match[1]);
}

function cookieHeaderFromSetCookies(setCookies: readonly string[]): Headers {
  const pairs = setCookies
    .map((entry) => entry.split(";")[0]?.trim())
    .filter((pair): pair is string => Boolean(pair));
  return new Headers({ cookie: pairs.join("; ") });
}

describe("auth core service integration (Ticket #4 / R01-R02)", () => {
  const emailCapture = createMemoryEmailTransport();

  beforeEach(async () => {
    await resetTestDatabase();
    emailCapture.clear();
    setEmailTransportForTests(emailCapture);
    // Default clean mocked HIBP response so tests never touch the live internet.
    setBreachCheckDepsForTests({
      fetchImpl: (async () => new Response("", { status: 200 })) as typeof fetch,
      onLog: () => {},
    });
  });

  afterEach(() => {
    setEmailTransportForTests(null);
    setBreachCheckDepsForTests(null);
  });

  afterAll(async () => {
    await disconnectDb();
  });

  it("registers Client and Freelancer accounts with normalized emails, Incomplete profiles, hashed 24h tokens, and branded emails", async () => {
    const clientResult = await registerAccount({
      email: "  Nadia.Rehman+1@Example.COM  ",
      password: "cedar lantern harbor 2026",
      displayName: "  Nadia Rehman ",
      role: "Client",
    });

    expect(clientResult.account.email).toBe("nadia.rehman+1@example.com");
    expect(clientResult.account.displayName).toBe("Nadia Rehman");
    expect(clientResult.account.emailVerified).toBe(false);
    expect(clientResult.account.emailConfirmedAt).toBeNull();
    expect(clientResult.account.activeRole).toBe("Client");
    expect(clientResult.account.isAdmin).toBe(false);

    const clientProfile = await db.clientProfile.findUnique({
      where: { accountId: clientResult.account.id },
    });
    expect(clientProfile?.status).toBe("Incomplete");
    expect(
      await db.freelancerProfile.findUnique({
        where: { accountId: clientResult.account.id },
      }),
    ).toBeNull();

    // Branded React Email delivered via transport
    expect(emailCapture.sent).toHaveLength(1);
    const mail = emailCapture.sent[0]!;
    expect(mail.to).toBe("nadia.rehman+1@example.com");
    expect(mail.subject).toMatch(/confirm/i);
    expect(mail.html).toContain("#1B1547");
    expect(mail.html).toContain("#6B5CE7");
    expect(mail.html).toContain("Nadia Rehman");
    expect(mail.text).toContain("/verify-email?token=");

    // Raw token is hashed with SHA-256 at rest and expires in ~24h
    const rawToken = extractTokenFromEmail(mail.text, mail.html);
    const storedToken = await db.purposeToken.findUnique({
      where: { tokenHash: hashOpaqueToken(rawToken) },
    });
    expect(storedToken).not.toBeNull();
    expect(storedToken?.purpose).toBe("ConfirmEmail");
    expect(storedToken?.usedAt).toBeNull();
    expect(storedToken?.tokenHash).not.toBe(rawToken);
    const ttlMs =
      storedToken!.expiresAt.getTime() - storedToken!.createdAt.getTime();
    expect(ttlMs).toBeGreaterThanOrEqual(24 * 60 * 60 * 1000 - 2_000);
    expect(ttlMs).toBeLessThanOrEqual(24 * 60 * 60 * 1000 + 2_000);

    // Freelancer signup creates FreelancerProfile (Incomplete)
    const freelancerResult = await registerAccount({
      email: "bilal.dev@example.com",
      password: "maple bridge compass 4481",
      displayName: "Bilal Ahmed",
      role: "Freelancer",
    });
    expect(freelancerResult.account.activeRole).toBe("Freelancer");
    const freelancerProfile = await db.freelancerProfile.findUnique({
      where: { accountId: freelancerResult.account.id },
    });
    expect(freelancerProfile?.status).toBe("Incomplete");
  });

  it("rejects duplicate normalized emails and Admin public signup without creating accounts", async () => {
    await registerAccount({
      email: "Same.Person@Example.com",
      password: "quartz river timber 8831",
      displayName: "First User",
      role: "Client",
    });
    expect(emailCapture.sent).toHaveLength(1);

    await expect(
      registerAccount({
        email: "  same.person@example.com  ",
        password: "another safe passphrase 99",
        displayName: "Second User",
        role: "Freelancer",
      }),
    ).rejects.toMatchObject({
      code: "EMAIL_ALREADY_EXISTS",
      status: 409,
    });
    expect(emailCapture.sent).toHaveLength(1);

    await expect(
      registerAccount({
        email: "wannabe-admin@example.com",
        password: "cobalt velvet harbor 5512",
        displayName: "Admin Attempt",
        role: "Admin",
      }),
    ).rejects.toMatchObject({
      code: "INVALID_STARTING_ROLE",
      status: 400,
    });

    expect(
      await db.account.findUnique({
        where: { email: "wannabe-admin@example.com" },
      }),
    ).toBeNull();
  });

  it("rejects compromised passwords via both HIBP hit and 2s-timeout local fallback without leaving orphan accounts", async () => {
    // 1. Mocked HIBP k-anonymity hit
    const hibpPassword = "breached-via-hibp-api-2026";
    const sha1 = createHash("sha1")
      .update(hibpPassword, "utf8")
      .digest("hex")
      .toUpperCase();
    const hibpLogs: Record<string, unknown>[] = [];
    setBreachCheckDepsForTests({
      fetchImpl: (async (url: string | URL) => {
        expect(String(url)).toContain(`/range/${sha1.slice(0, 5)}`);
        return new Response(`${sha1.slice(5)}:9001\r\n`, { status: 200 });
      }) as typeof fetch,
      onLog: (entry) => hibpLogs.push(entry),
    });

    await expect(
      registerAccount({
        email: "hibp.blocked@example.com",
        password: hibpPassword,
        displayName: "Hibp User",
        role: "Client",
      }),
    ).rejects.toMatchObject({
      code: "PASSWORD_COMPROMISED",
      status: 400,
    });
    expect(hibpLogs.some((l) => l.breachCheckPath === "hibp")).toBe(true);
    expect(JSON.stringify(hibpLogs)).not.toContain(hibpPassword);
    expect(await db.account.count()).toBe(0);

    // 2. Simulated HIBP timeout falling back to bundled corpus
    const localLogs: Record<string, unknown>[] = [];
    const hangingFetch = vi.fn(
      async (_url: string | URL, init?: RequestInit) =>
        await new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(init.signal?.reason ?? new Error("timeout"));
          });
        }),
    );
    setBreachCheckDepsForTests({
      fetchImpl: hangingFetch as unknown as typeof fetch,
      timeoutMs: 25,
      onLog: (entry) => localLogs.push(entry),
    });

    await expect(
      registerAccount({
        email: "local.blocked@example.com",
        password: "correct horse battery staple",
        displayName: "Local Blocked",
        role: "Freelancer",
      }),
    ).rejects.toMatchObject({
      code: "PASSWORD_COMPROMISED",
      status: 400,
    });
    expect(localLogs.some((l) => l.breachCheckPath === "local")).toBe(true);
    expect(JSON.stringify(localLogs)).not.toContain(
      "correct horse battery staple",
    );
    expect(await db.account.count()).toBe(0);
  });

  it("enforces single-use 24h email confirmation tokens (confirm once, replay fails, expired fails)", async () => {
    const reg = await registerAccount({
      email: "confirm.user@example.com",
      password: "amber summit orchard 3319",
      displayName: "Sana Malik",
      role: "Client",
    });
    const mail = emailCapture.sent[0]!;
    const rawToken = extractTokenFromEmail(mail.text, mail.html);

    // First confirmation succeeds
    const confirmed = await confirmEmail(rawToken);
    expect(confirmed.accountId).toBe(reg.account.id);
    expect(confirmed.email).toBe("confirm.user@example.com");

    const updated = await db.account.findUniqueOrThrow({
      where: { id: reg.account.id },
    });
    expect(updated.emailVerified).toBe(true);
    expect(updated.emailConfirmedAt).toBeInstanceOf(Date);

    // Replay of exact same token fails cleanly
    await expect(confirmEmail(rawToken)).rejects.toMatchObject({
      code: "TOKEN_ALREADY_USED",
      status: 400,
    });

    // Expired token fails cleanly
    const reg2 = await registerAccount({
      email: "expired.user@example.com",
      password: "granite meadow willow 7710",
      displayName: "Usman Raza",
      role: "Freelancer",
    });
    const expiredRaw = extractTokenFromEmail(
      emailCapture.sent[1]!.text,
      emailCapture.sent[1]!.html,
    );
    await db.purposeToken.update({
      where: { tokenHash: hashOpaqueToken(expiredRaw) },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    await expect(confirmEmail(expiredRaw)).rejects.toMatchObject({
      code: "TOKEN_EXPIRED",
      status: 400,
    });
    const stillUnverified = await db.account.findUniqueOrThrow({
      where: { id: reg2.account.id },
    });
    expect(stillUnverified.emailVerified).toBe(false);
  });

  it("invalidates prior confirmation tokens on resend and enforces 3-links/15m throttle across all purposes", async () => {
    const reg = await registerAccount({
      email: "resend.user@example.com",
      password: "silver valley lantern 5042",
      displayName: "Zara Iqbal",
      role: "Client",
    });
    const firstToken = extractTokenFromEmail(
      emailCapture.sent[0]!.text,
      emailCapture.sent[0]!.html,
    );

    // 2nd link in 15m window
    const resend1 = await resendConfirmationEmail(reg.account.id);
    expect(resend1.alreadyVerified).toBe(false);
    expect(emailCapture.sent).toHaveLength(2);
    const secondToken = extractTokenFromEmail(
      emailCapture.sent[1]!.text,
      emailCapture.sent[1]!.html,
    );
    expect(secondToken).not.toBe(firstToken);

    // Old token must now be invalidated
    await expect(confirmEmail(firstToken)).rejects.toMatchObject({
      code: "TOKEN_ALREADY_USED",
      status: 400,
    });

    // 3rd link in 15m window succeeds
    await resendConfirmationEmail(reg.account.id);
    expect(emailCapture.sent).toHaveLength(3);
    const thirdToken = extractTokenFromEmail(
      emailCapture.sent[2]!.text,
      emailCapture.sent[2]!.html,
    );

    // 4th link in 15m window is throttled
    await expect(resendConfirmationEmail(reg.account.id)).rejects.toMatchObject({
      code: "RATE_LIMITED",
      status: 429,
    });
    expect(emailCapture.sent).toHaveLength(3);

    // Latest valid token still confirms cleanly
    await expect(confirmEmail(thirdToken)).resolves.toMatchObject({
      accountId: reg.account.id,
    });

    // Cross-purpose counting: 1 ConfirmEmail (from signup) + 2 ResetPassword rows = 3 -> next resend blocked
    const reg2 = await registerAccount({
      email: "cross.purpose@example.com",
      password: "copper horizon summit 8891",
      displayName: "Hamid Ali",
      role: "Freelancer",
    });
    await db.purposeToken.createMany({
      data: [
        {
          accountId: reg2.account.id,
          purpose: "ResetPassword",
          tokenHash: hashOpaqueToken("reset-1-placeholder"),
          expiresAt: new Date(Date.now() + 30 * 60_000),
        },
        {
          accountId: reg2.account.id,
          purpose: "ResetPassword",
          tokenHash: hashOpaqueToken("reset-2-placeholder"),
          expiresAt: new Date(Date.now() + 30 * 60_000),
        },
      ],
    });
    await expect(
      resendConfirmationEmail(reg2.account.id),
    ).rejects.toMatchObject({
      code: "RATE_LIMITED",
      status: 429,
    });
  });

  it("allows unconfirmed users to sign in, rejects bad credentials generically, and revokes DB sessions immediately on sign-out", async () => {
    const password = "indigo compass timber 4120";
    const reg = await registerAccount({
      email: "session.user@example.com",
      password,
      displayName: "Farah Siddiqui",
      role: "Client",
    });

    // Unknown email and wrong password return identical generic error
    let unknownErr: AuthServiceError | undefined;
    let wrongPwErr: AuthServiceError | undefined;
    try {
      await signInAccount(
        { email: "nobody@example.com", password },
        new Headers(),
      );
    } catch (err) {
      unknownErr = err as AuthServiceError;
    }
    try {
      await signInAccount(
        { email: "session.user@example.com", password: "wrong passphrase 12345" },
        new Headers(),
      );
    } catch (err) {
      wrongPwErr = err as AuthServiceError;
    }
    expect(unknownErr?.code).toBe("INVALID_CREDENTIALS");
    expect(wrongPwErr?.code).toBe("INVALID_CREDENTIALS");
    expect(unknownErr?.message).toBe(wrongPwErr?.message);

    // Unconfirmed user signs in cleanly (even with uppercase email input)
    const signedIn = await signInAccount(
      { email: "  SESSION.USER@EXAMPLE.COM ", password },
      new Headers(),
    );
    expect(signedIn.account.id).toBe(reg.account.id);
    expect(signedIn.account.emailVerified).toBe(false);
    expect(signedIn.setCookies.length).toBeGreaterThan(0);

    // Live DB session is active
    const cookieHeaders = cookieHeaderFromSetCookies(signedIn.setCookies);
    const active = await getCurrentSession(cookieHeaders);
    expect(active).not.toBeNull();
    expect(active?.account.id).toBe(reg.account.id);
    expect(active?.account.emailVerified).toBe(false);
    expect(active?.account.activeRole).toBe("Client");
    expect(await db.session.count({ where: { accountId: reg.account.id } })).toBe(1);

    // Sign out revokes DB session immediately
    const signedOut = await signOutAccount(cookieHeaders);
    expect(signedOut.ok).toBe(true);
    expect(await db.session.count({ where: { accountId: reg.account.id } })).toBe(0);

    // Reusing the exact same cookie immediately yields null (no cookie cache)
    const afterSignOut = await getCurrentSession(cookieHeaders);
    expect(afterSignOut).toBeNull();
  });

  it("propagates cookies and status codes across thin auth API routes and enforces proxy redirect on /dashboard", async () => {
    // Unauthenticated /dashboard hits proxy redirect to /signin
    const unauthReq = new NextRequest("http://localhost:3000/dashboard");
    const proxyRedirect = proxy(unauthReq);
    expect(proxyRedirect.status).toBe(307);
    expect(proxyRedirect.headers.get("location")).toBe(
      "http://localhost:3000/signin?next=%2Fdashboard",
    );

    // 1. Register via POST /api/auth/register
    const regRes = await registerRoute(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "route.user@example.com",
          password: "orchid lantern meadow 9912",
          displayName: "Tariq Mehmood",
          role: "Freelancer",
        }),
      }),
    );
    expect(regRes.status).toBe(201);
    const regJson = await regRes.json();
    expect(regJson.account.email).toBe("route.user@example.com");
    expect(regJson.confirmationSent).toBe(true);

    // 2. Sign in via POST /api/auth/signin and capture Set-Cookie headers
    const signInRes = await signinRoute(
      new Request("http://localhost:3000/api/auth/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "route.user@example.com",
          password: "orchid lantern meadow 9912",
        }),
      }),
    );
    expect(signInRes.status).toBe(200);
    const setCookies = signInRes.headers.getSetCookie();
    expect(setCookies.length).toBeGreaterThan(0);

    const cookieHeader = cookieHeaderFromSetCookies(setCookies).get("cookie")!;

    // Proxy allows /dashboard through when session cookie is present
    const authDashboardReq = new NextRequest("http://localhost:3000/dashboard", {
      headers: { cookie: cookieHeader },
    });
    const proxyPass = proxy(authDashboardReq);
    expect(proxyPass.status).toBe(200);

    // 3. Resend confirmation via POST /api/auth/resend-confirmation
    const resendRes = await resendRoute(
      new Request("http://localhost:3000/api/auth/resend-confirmation", {
        method: "POST",
        headers: { cookie: cookieHeader },
      }),
    );
    expect(resendRes.status).toBe(200);
    expect(emailCapture.sent).toHaveLength(2);

    // 4. Confirm latest email token via POST /api/auth/confirm
    const latestToken = extractTokenFromEmail(
      emailCapture.sent[1]!.text,
      emailCapture.sent[1]!.html,
    );
    const confirmRes = await confirmRoute(
      new Request("http://localhost:3000/api/auth/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: latestToken }),
      }),
    );
    expect(confirmRes.status).toBe(200);
    const confirmJson = await confirmRes.json();
    expect(confirmJson.confirmed).toBe(true);

    // 5. Sign out via POST /api/auth/signout revokes DB session immediately
    const signOutRes = await signoutRoute(
      new Request("http://localhost:3000/api/auth/signout", {
        method: "POST",
        headers: { cookie: cookieHeader },
      }),
    );
    expect(signOutRes.status).toBe(200);

    // Protected route now rejects the old cookie with 401
    const afterSignOutResend = await resendRoute(
      new Request("http://localhost:3000/api/auth/resend-confirmation", {
        method: "POST",
        headers: { cookie: cookieHeader },
      }),
    );
    expect(afterSignOutResend.status).toBe(401);
  });
});
