import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as recoverRoute } from "@/app/api/auth/recover/route";
import { POST as resetRoute } from "@/app/api/auth/reset/route";
import {
  DELETE as revokeOtherSessionsRoute,
  GET as listSessionsRoute,
} from "@/app/api/account/sessions/route";
import { DELETE as revokeSessionByIdRoute } from "@/app/api/account/sessions/[id]/route";
import { POST as requestEmailChangeRoute } from "@/app/api/account/email-change/route";
import { POST as confirmEmailChangeRoute } from "@/app/api/account/email-change/confirm/route";
import { proxy } from "@/proxy";
import { db, disconnectDb } from "@/server/infra/db";
import {
  createMemoryEmailTransport,
  setEmailTransportForTests,
} from "@/server/infra/email/transport";
import { setBreachCheckDepsForTests } from "@/server/auth/breach-check";
import {
  getCurrentSession,
  registerAccount,
  requireSession,
  signInAccount,
} from "@/server/auth-service";
import {
  confirmEmailChange,
  listActiveSessions,
  requestEmailChange,
  requestPasswordReset,
  resetPassword,
  revokeOtherSessions,
  revokeSessionById,
} from "@/server/session-service";
import { PURPOSE_TOKEN_TTL_MS, hashOpaqueToken } from "@/server/rules/auth";
import {
  LOCKOUT_DURATION_MS,
  SESSION_ABSOLUTE_MS,
  SESSION_IDLE_MS,
} from "@/server/rules/session";
import { resetTestDatabase } from "../helpers/integration";

function cookieHeaderFromSetCookies(setCookies: readonly string[]): Headers {
  const pairs = setCookies
    .map((entry) => entry.split(";")[0]?.trim())
    .filter((pair): pair is string => Boolean(pair));
  return new Headers({ cookie: pairs.join("; ") });
}

function extractQueryToken(
  text: string,
  html: string,
  pathPattern: RegExp,
): string {
  const match = text.match(pathPattern) ?? html.match(pathPattern);
  if (!match?.[1]) {
    throw new Error(`Expected link matching ${pathPattern} in email body`);
  }
  return decodeURIComponent(match[1]);
}

describe("sessions, lockout, recovery, and email change integration (Ticket #5 / R02)", () => {
  const emailCapture = createMemoryEmailTransport();

  beforeEach(async () => {
    await resetTestDatabase();
    emailCapture.clear();
    setEmailTransportForTests(emailCapture);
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

  it("records login attempts, locks sign-in for 15 minutes after 5 rolling failures (including unknown emails), and unlocks on expiry", async () => {
    const email = "lockout.user@example.com";
    const password = "cedar harbor compass 2026";
    const reg = await registerAccount({
      email,
      password,
      displayName: "Zainab Tariq",
      role: "Client",
    });

    // 4 failed sign-in attempts return generic INVALID_CREDENTIALS (not yet locked)
    for (let i = 0; i < 4; i += 1) {
      await expect(
        signInAccount(
          { email, password: "wrong passphrase attempt" },
          new Headers({ "x-forwarded-for": "203.0.113.10" }),
        ),
      ).rejects.toMatchObject({
        code: "INVALID_CREDENTIALS",
        status: 401,
      });
    }

    // 5th failed attempt still returns INVALID_CREDENTIALS, recording the 5th failure
    await expect(
      signInAccount(
        { email, password: "wrong passphrase attempt" },
        new Headers({ "x-forwarded-for": "203.0.113.10" }),
      ),
    ).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
      status: 401,
    });

    const attempts = await db.loginAttempt.findMany({
      where: { email },
      orderBy: { at: "asc" },
    });
    expect(attempts).toHaveLength(5);
    expect(attempts.every((a) => a.success === false)).toBe(true);
    expect(attempts.every((a) => a.accountId === reg.account.id)).toBe(true);
    expect(attempts[0]?.ipAddress).toBe("203.0.113.10");

    // 6th attempt — even with the CORRECT password — is rejected with ACCOUNT_LOCKED (429)
    await expect(
      signInAccount({ email, password }, new Headers()),
    ).rejects.toMatchObject({
      code: "ACCOUNT_LOCKED",
      status: 429,
    });

    // Blocked attempt during lockout does NOT append extra LoginAttempt rows
    expect(await db.loginAttempt.count({ where: { email } })).toBe(5);

    // Anti-enumeration: 5 failures for an unknown email also lock with the exact same ACCOUNT_LOCKED error
    const unknownEmail = "nonexistent.person@example.com";
    for (let i = 0; i < 5; i += 1) {
      await expect(
        signInAccount(
          { email: unknownEmail, password: "wrong passphrase attempt" },
          new Headers(),
        ),
      ).rejects.toMatchObject({
        code: "INVALID_CREDENTIALS",
        status: 401,
      });
    }
    await expect(
      signInAccount(
        { email: unknownEmail, password: "wrong passphrase attempt" },
        new Headers(),
      ),
    ).rejects.toMatchObject({
      code: "ACCOUNT_LOCKED",
      status: 429,
    });

    // Age all 5 failures for the real account past the 15-minute cooldown -> sign-in succeeds again
    const pastCooldown = new Date(Date.now() - LOCKOUT_DURATION_MS - 5_000);
    await db.loginAttempt.updateMany({
      where: { email },
      data: { at: pastCooldown },
    });

    const signedIn = await signInAccount({ email, password }, new Headers());
    expect(signedIn.account.id).toBe(reg.account.id);

    const latestAttempt = await db.loginAttempt.findFirst({
      where: { email },
      orderBy: { at: "desc" },
    });
    expect(latestAttempt?.success).toBe(true);
  });

  it("enforces 30-minute idle expiry, clamps sliding refreshes at 24h, and immediately rejects sessions past 24h absolute cap", async () => {
    const email = "limits.user@example.com";
    const password = "amber compass timber 9091";
    const reg = await registerAccount({
      email,
      password,
      displayName: "Bilal Qureshi",
      role: "Freelancer",
    });

    // 1. Idle expiry (> 30m idle) rejects and deletes the session row
    const idleSignIn = await signInAccount({ email, password }, new Headers());
    const idleHeaders = cookieHeaderFromSetCookies(idleSignIn.setCookies);
    const idleSession = await db.session.findFirstOrThrow({
      where: { accountId: reg.account.id },
    });
    const initialTtlMs =
      idleSession.expiresAt.getTime() - idleSession.createdAt.getTime();
    expect(initialTtlMs).toBeGreaterThanOrEqual(SESSION_IDLE_MS - 5_000);
    expect(initialTtlMs).toBeLessThanOrEqual(SESSION_IDLE_MS + 5_000);

    await db.session.update({
      where: { id: idleSession.id },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });

    expect(await getCurrentSession(idleHeaders)).toBeNull();
    expect(
      await db.session.findUnique({ where: { id: idleSession.id } }),
    ).toBeNull();

    // 2. Sliding refresh near 24h cap is clamped by databaseHooks.session.update.before
    const clampSignIn = await signInAccount({ email, password }, new Headers());
    const clampHeaders = cookieHeaderFromSetCookies(clampSignIn.setCookies);
    const clampSession = await db.session.findFirstOrThrow({
      where: { accountId: reg.account.id },
    });

    const nearCapCreatedAt = new Date(
      Date.now() - (SESSION_ABSOLUTE_MS - 10 * 60_000),
    );
    const preRefreshExpiresAt = new Date(Date.now() + 20 * 60_000);
    await db.session.update({
      where: { id: clampSession.id },
      data: {
        createdAt: nearCapCreatedAt,
        expiresAt: preRefreshExpiresAt,
      },
    });

    const refreshed = await getCurrentSession(clampHeaders);
    expect(refreshed).not.toBeNull();
    const expectedCapMs = nearCapCreatedAt.getTime() + SESSION_ABSOLUTE_MS;
    const storedAfterRefresh = await db.session.findUniqueOrThrow({
      where: { id: clampSession.id },
    });
    expect(storedAfterRefresh.expiresAt.getTime()).toBeLessThanOrEqual(
      expectedCapMs + 1_000,
    );
    expect(storedAfterRefresh.expiresAt.getTime()).toBeGreaterThanOrEqual(
      expectedCapMs - 1_000,
    );

    // 3. Past 24h absolute cap — even with a future expiresAt as if slid — immediately deletes and rejects
    await db.session.update({
      where: { id: clampSession.id },
      data: {
        createdAt: new Date(Date.now() - SESSION_ABSOLUTE_MS - 60_000),
        expiresAt: new Date(Date.now() + 20 * 60_000),
      },
    });

    expect(await getCurrentSession(clampHeaders)).toBeNull();
    await expect(requireSession(clampHeaders)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      status: 401,
    });
    expect(
      await db.session.findUnique({ where: { id: clampSession.id } }),
    ).toBeNull();
  });

  it("lists active sessions without exposing tokens and revokes individual or other sessions immediately with ownership checks", async () => {
    const pwA = "silver lantern orchard 3120";
    const pwB = "cobalt valley summit 7742";
    const userA = await registerAccount({
      email: "owner.a@example.com",
      password: pwA,
      displayName: "Amina Siddiqui",
      role: "Client",
    });
    const userB = await registerAccount({
      email: "other.b@example.com",
      password: pwB,
      displayName: "Hamza Nawaz",
      role: "Freelancer",
    });

    const signA1 = await signInAccount(
      { email: userA.account.email, password: pwA },
      new Headers({ "user-agent": "Laptop-Browser/1.0" }),
    );
    const signA2 = await signInAccount(
      { email: userA.account.email, password: pwA },
      new Headers({ "user-agent": "Phone-Browser/2.0" }),
    );
    const signA3 = await signInAccount(
      { email: userA.account.email, password: pwA },
      new Headers({ "user-agent": "Tablet-Browser/3.0" }),
    );
    const signB1 = await signInAccount(
      { email: userB.account.email, password: pwB },
      new Headers({ "user-agent": "Other-User/1.0" }),
    );

    const hdrsA1 = cookieHeaderFromSetCookies(signA1.setCookies);
    const hdrsA2 = cookieHeaderFromSetCookies(signA2.setCookies);
    const hdrsA3 = cookieHeaderFromSetCookies(signA3.setCookies);
    const hdrsB1 = cookieHeaderFromSetCookies(signB1.setCookies);

    const activeA1 = await requireSession(hdrsA1);
    const activeA2 = await requireSession(hdrsA2);
    const activeA3 = await requireSession(hdrsA3);
    const activeB1 = await requireSession(hdrsB1);

    const listed = await listActiveSessions(
      userA.account.id,
      activeA1.session.id,
    );
    expect(listed).toHaveLength(3);
    expect(listed.filter((s) => s.isCurrent)).toHaveLength(1);
    expect(listed.find((s) => s.id === activeA1.session.id)?.isCurrent).toBe(
      true,
    );
    expect(listed.find((s) => s.id === activeA3.session.id)?.isCurrent).toBe(
      false,
    );
    expect(listed.every((s) => !("token" in s))).toBe(true);

    // Ownership check: user B cannot revoke user A's session
    await expect(
      revokeSessionById(userB.account.id, activeA2.session.id),
    ).rejects.toMatchObject({
      code: "SESSION_NOT_FOUND",
      status: 404,
    });
    expect(await getCurrentSession(hdrsA2)).not.toBeNull();

    // User A revokes session A2 -> immediately dead on next check
    await revokeSessionById(userA.account.id, activeA2.session.id);
    expect(await getCurrentSession(hdrsA2)).toBeNull();
    expect(await getCurrentSession(hdrsA1)).not.toBeNull();
    expect(await getCurrentSession(hdrsA3)).not.toBeNull();

    // User A revokes all other sessions -> A3 immediately dead, A1 remains active, B1 untouched
    const revokedOthers = await revokeOtherSessions(
      userA.account.id,
      activeA1.session.id,
    );
    expect(revokedOthers.revokedCount).toBe(1);
    expect(await getCurrentSession(hdrsA3)).toBeNull();
    expect(await getCurrentSession(hdrsA1)).not.toBeNull();
    expect(await getCurrentSession(hdrsB1)).not.toBeNull();
    expect(activeB1.account.id).toBe(userB.account.id);
  });

  it("handles neutral password recovery, 30m single-use tokens, breach rejection, all-sessions revocation, and cancels pending email changes", async () => {
    const oldPassword = "granite willow compass 4040";
    const reg = await registerAccount({
      email: "recover.user@example.com",
      password: oldPassword,
      displayName: "Farah Malik",
      role: "Client",
    });

    // Clear initial signup email to focus on recovery mails (note: signup already consumed 1 of 3 links in 15m!)
    emailCapture.clear();

    // Unknown email returns neutral { accepted: true } and sends NO email
    const unknownRes = await requestPasswordReset("nobody@example.com");
    expect(unknownRes).toEqual({ accepted: true });
    expect(emailCapture.sent).toHaveLength(0);

    // Sign in twice so we have 2 live sessions to verify all-session revocation
    const s1 = await signInAccount(
      { email: reg.account.email, password: oldPassword },
      new Headers(),
    );
    const s2 = await signInAccount(
      { email: reg.account.email, password: oldPassword },
      new Headers(),
    );
    const hdrs1 = cookieHeaderFromSetCookies(s1.setCookies);
    const hdrs2 = cookieHeaderFromSetCookies(s2.setCookies);

    // Also create a pending ChangeEmail token so we verify password reset cancels it (uses 2nd of 3 links in 15m)
    await requestEmailChange(
      reg.account.id,
      "pending.new@example.com",
      oldPassword,
    );
    const changeEmailMail = emailCapture.sent.find(
      (m) => m.to === "pending.new@example.com",
    );
    expect(changeEmailMail).toBeDefined();
    const pendingEmailChangeToken = extractQueryToken(
      changeEmailMail!.text,
      changeEmailMail!.html,
      /token=([A-Za-z0-9_-]+)/,
    );
    emailCapture.clear();

    // First reset request (3rd PurposeToken in 15m window -> allowed)
    const resetReq1 = await requestPasswordReset("  RECOVER.USER@Example.com ");
    expect(resetReq1).toEqual({ accepted: true });
    expect(emailCapture.sent).toHaveLength(1);
    const resetMail = emailCapture.sent[0]!;
    expect(resetMail.to).toBe("recover.user@example.com");
    expect(resetMail.html).toContain("#1B1547");
    expect(resetMail.html).toContain("#6B5CE7");
    expect(resetMail.text).toContain("/reset?token=");

    const resetToken1 = extractQueryToken(
      resetMail.text,
      resetMail.html,
      /\/reset\?token=([A-Za-z0-9_-]+)/,
    );

    // Token is hashed at rest and expires in ~30 minutes
    const storedReset = await db.purposeToken.findUniqueOrThrow({
      where: { tokenHash: hashOpaqueToken(resetToken1) },
    });
    expect(storedReset.purpose).toBe("ResetPassword");
    const resetTtlMs =
      storedReset.expiresAt.getTime() - storedReset.createdAt.getTime();
    expect(resetTtlMs).toBeGreaterThanOrEqual(
      PURPOSE_TOKEN_TTL_MS.ResetPassword - 2_000,
    );
    expect(resetTtlMs).toBeLessThanOrEqual(
      PURPOSE_TOKEN_TTL_MS.ResetPassword + 2_000,
    );

    // 4th link in 15m window is throttled silently (still returns neutral { accepted: true }, sends NO email)
    const throttledReq = await requestPasswordReset(reg.account.email);
    expect(throttledReq).toEqual({ accepted: true });
    expect(emailCapture.sent).toHaveLength(1);

    // Compromised password is rejected via checkPasswordBreach WITHOUT burning the valid token
    const breachedPw = "hibp-breached-reset-passphrase-2026";
    const sha1 = createHash("sha1")
      .update(breachedPw, "utf8")
      .digest("hex")
      .toUpperCase();
    setBreachCheckDepsForTests({
      fetchImpl: (async () =>
        new Response(`${sha1.slice(5)}:500\r\n`, { status: 200 })) as typeof fetch,
      onLog: () => {},
    });

    await expect(resetPassword(resetToken1, breachedPw)).rejects.toMatchObject({
      code: "PASSWORD_COMPROMISED",
      status: 400,
    });

    // Too-short password rejected without burning token
    await expect(
      resetPassword(resetToken1, "too-short-14ch"),
    ).rejects.toMatchObject({
      code: "PASSWORD_TOO_SHORT",
      status: 400,
    });

    // Restore clean HIBP response and complete password reset
    setBreachCheckDepsForTests({
      fetchImpl: (async () => new Response("", { status: 200 })) as typeof fetch,
      onLog: () => {},
    });

    const beforeResetAccount = await db.account.findUniqueOrThrow({
      where: { id: reg.account.id },
      select: { passwordSetAt: true },
    });
    const newPassword = "orchid harbor lantern 9988";
    const resetTime = new Date(Date.now() + 5_000);

    const resetDone = await resetPassword(resetToken1, newPassword, {
      now: () => resetTime,
    });
    expect(resetDone.accountId).toBe(reg.account.id);

    // Account.passwordSetAt updated
    const afterResetAccount = await db.account.findUniqueOrThrow({
      where: { id: reg.account.id },
      select: { passwordSetAt: true },
    });
    expect(afterResetAccount.passwordSetAt.getTime()).toBeGreaterThan(
      beforeResetAccount.passwordSetAt.getTime(),
    );

    // ALL existing sessions are immediately revoked
    expect(await db.session.count({ where: { accountId: reg.account.id } })).toBe(
      0,
    );
    expect(await getCurrentSession(hdrs1)).toBeNull();
    expect(await getCurrentSession(hdrs2)).toBeNull();

    // Pending ChangeEmail token was cancelled by password reset
    await expect(
      confirmEmailChange(pendingEmailChangeToken),
    ).rejects.toMatchObject({
      code: "TOKEN_ALREADY_USED",
      status: 400,
    });

    // Replaying the same reset token fails
    await expect(
      resetPassword(resetToken1, "another fresh passphrase 77"),
    ).rejects.toMatchObject({
      code: "TOKEN_ALREADY_USED",
      status: 400,
    });

    // Old password fails; new password signs in cleanly
    await expect(
      signInAccount(
        { email: reg.account.email, password: oldPassword },
        new Headers(),
      ),
    ).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
      status: 401,
    });

    const newSignIn = await signInAccount(
      { email: reg.account.email, password: newPassword },
      new Headers(),
    );
    expect(newSignIn.account.id).toBe(reg.account.id);

    // Verify prior unused reset token invalidation on resend (age out old tokens first)
    await db.purposeToken.updateMany({
      where: { accountId: reg.account.id },
      data: { createdAt: new Date(Date.now() - 20 * 60_000) },
    });
    emailCapture.clear();
    await requestPasswordReset(reg.account.email);
    const tokenA = extractQueryToken(
      emailCapture.sent[0]!.text,
      emailCapture.sent[0]!.html,
      /\/reset\?token=([A-Za-z0-9_-]+)/,
    );
    await requestPasswordReset(reg.account.email);
    const tokenB = extractQueryToken(
      emailCapture.sent[1]!.text,
      emailCapture.sent[1]!.html,
      /\/reset\?token=([A-Za-z0-9_-]+)/,
    );
    expect(tokenB).not.toBe(tokenA);
    await expect(
      resetPassword(tokenA, "cobalt cedar summit 4567"),
    ).rejects.toMatchObject({
      code: "TOKEN_ALREADY_USED",
      status: 400,
    });

    // Expired reset token rejected cleanly
    await db.purposeToken.update({
      where: { tokenHash: hashOpaqueToken(tokenB) },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    await expect(
      resetPassword(tokenB, "cobalt cedar summit 4567"),
    ).rejects.toMatchObject({
      code: "TOKEN_EXPIRED",
      status: 400,
    });
  });

  it("changes email via confirmation to new address and security alert to old address, enforcing password check, uniqueness, and atomicity", async () => {
    const password = "quartz meadow lantern 5541";
    const reg = await registerAccount({
      email: "old.address@example.com",
      password,
      displayName: "Tariq Rehman",
      role: "Freelancer",
    });
    await registerAccount({
      email: "taken.address@example.com",
      password: "maple horizon timber 1122",
      displayName: "Other Account",
      role: "Client",
    });

    emailCapture.clear();

    // Wrong current password rejected
    await expect(
      requestEmailChange(
        reg.account.id,
        "new.address@example.com",
        "wrong current passphrase 123",
      ),
    ).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
      status: 401,
    });

    // Already-registered new email rejected
    await expect(
      requestEmailChange(
        reg.account.id,
        "TAKEN.ADDRESS@example.com",
        password,
      ),
    ).rejects.toMatchObject({
      code: "EMAIL_ALREADY_EXISTS",
      status: 409,
    });

    // Valid email change request sends confirmation to NEW address AND security alert (without token!) to OLD address
    const changeReq = await requestEmailChange(
      reg.account.id,
      "  New.Address@Example.COM  ",
      password,
    );
    expect(changeReq.pendingEmail).toBe("new.address@example.com");
    expect(emailCapture.sent).toHaveLength(2);

    const confirmMail = emailCapture.sent.find(
      (m) => m.to === "new.address@example.com",
    );
    const alertMail = emailCapture.sent.find(
      (m) => m.to === "old.address@example.com",
    );
    expect(confirmMail).toBeDefined();
    expect(alertMail).toBeDefined();
    expect(confirmMail!.html).toContain("#1B1547");
    expect(alertMail!.html).toContain("new.address@example.com");

    const confirmToken = extractQueryToken(
      confirmMail!.text,
      confirmMail!.html,
      /token=([A-Za-z0-9_-]+)/,
    );
    // Security alert to old address must NEVER leak the confirmation token
    expect(alertMail!.text).not.toContain(confirmToken);
    expect(alertMail!.html).not.toContain(confirmToken);

    // Account email has NOT changed yet prior to confirmation
    const beforeConfirm = await db.account.findUniqueOrThrow({
      where: { id: reg.account.id },
    });
    expect(beforeConfirm.email).toBe("old.address@example.com");

    // Confirming updates email, sets emailVerified=true and emailConfirmedAt, and marks token used
    const confirmed = await confirmEmailChange(confirmToken);
    expect(confirmed.accountId).toBe(reg.account.id);
    expect(confirmed.email).toBe("new.address@example.com");
    expect(confirmed.emailConfirmedAt).toBeInstanceOf(Date);

    const afterConfirm = await db.account.findUniqueOrThrow({
      where: { id: reg.account.id },
    });
    expect(afterConfirm.email).toBe("new.address@example.com");
    expect(afterConfirm.emailVerified).toBe(true);
    expect(afterConfirm.emailConfirmedAt).toBeInstanceOf(Date);

    // Replay rejected
    await expect(confirmEmailChange(confirmToken)).rejects.toMatchObject({
      code: "TOKEN_ALREADY_USED",
      status: 400,
    });

    // Can now sign in with the new email address
    const signedIn = await signInAccount(
      { email: "new.address@example.com", password },
      new Headers(),
    );
    expect(signedIn.account.id).toBe(reg.account.id);
    expect(signedIn.account.email).toBe("new.address@example.com");

    // Re-requesting email change invalidates earlier pending ChangeEmail tokens and respects 3-links/15m throttle
    emailCapture.clear();
    await requestEmailChange(
      reg.account.id,
      "later.one@example.com",
      password,
    );
    const supersededToken = extractQueryToken(
      emailCapture.sent.find((m) => m.to === "later.one@example.com")!.text,
      emailCapture.sent.find((m) => m.to === "later.one@example.com")!.html,
      /token=([A-Za-z0-9_-]+)/,
    );

    // 4th link in 15m window (1 ConfirmEmail + 2 ChangeEmail already issued -> 4th blocked with 429)
    await expect(
      requestEmailChange(reg.account.id, "later.two@example.com", password),
    ).rejects.toMatchObject({
      code: "RATE_LIMITED",
      status: 429,
    });

    // Age prior tokens out, issue replacement, verify earlier token invalidated and confirmation race conflict rejected
    await db.purposeToken.updateMany({
      where: { accountId: reg.account.id },
      data: { createdAt: new Date(Date.now() - 20 * 60_000) },
    });
    emailCapture.clear();
    await requestEmailChange(
      reg.account.id,
      "contested.email@example.com",
      password,
    );
    await expect(confirmEmailChange(supersededToken)).rejects.toMatchObject({
      code: "TOKEN_ALREADY_USED",
      status: 400,
    });

    const contestedToken = extractQueryToken(
      emailCapture.sent.find((m) => m.to === "contested.email@example.com")!
        .text,
      emailCapture.sent.find((m) => m.to === "contested.email@example.com")!
        .html,
      /token=([A-Za-z0-9_-]+)/,
    );
    // Another account claims contested.email@example.com before confirmation completes
    await registerAccount({
      email: "contested.email@example.com",
      password: "velvet willow horizon 7766",
      displayName: "Claimed First",
      role: "Client",
    });
    await expect(confirmEmailChange(contestedToken)).rejects.toMatchObject({
      code: "EMAIL_ALREADY_EXISTS",
      status: 409,
    });
  });

  it("wires thin API routes for recovery, reset, sessions, and email change and protects /profile via proxy", async () => {
    // Proxy protects /profile without session cookie
    const unauthProfile = new NextRequest("http://localhost:3000/profile");
    const proxyRes = proxy(unauthProfile);
    expect(proxyRes.status).toBe(307);
    expect(proxyRes.headers.get("location")).toBe(
      "http://localhost:3000/signin?next=%2Fprofile",
    );

    const password = "indigo timber horizon 8820";
    const reg = await registerAccount({
      email: "api.routes@example.com",
      password,
      displayName: "Sana Noor",
      role: "Client",
    });
    emailCapture.clear();

    const s1 = await signInAccount(
      { email: reg.account.email, password },
      new Headers({ "user-agent": "Primary-Device" }),
    );
    const s2 = await signInAccount(
      { email: reg.account.email, password },
      new Headers({ "user-agent": "Secondary-Device" }),
    );
    const cookie1 = cookieHeaderFromSetCookies(s1.setCookies).get("cookie")!;
    const cookie2 = cookieHeaderFromSetCookies(s2.setCookies).get("cookie")!;

    // Proxy allows /profile with session cookie
    expect(
      proxy(
        new NextRequest("http://localhost:3000/profile", {
          headers: { cookie: cookie1 },
        }),
      ).status,
    ).toBe(200);

    // GET /api/account/sessions lists both sessions
    const listRes = await listSessionsRoute(
      new Request("http://localhost:3000/api/account/sessions", {
        method: "GET",
        headers: { cookie: cookie1 },
      }),
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      sessions: Array<{ id: string; isCurrent: boolean }>;
    };
    expect(listBody.sessions).toHaveLength(2);
    const secondary = listBody.sessions.find((s) => !s.isCurrent)!;

    // DELETE /api/account/sessions/[id] revokes secondary immediately
    const delByIdRes = await revokeSessionByIdRoute(
      new Request(
        `http://localhost:3000/api/account/sessions/${secondary.id}`,
        {
          method: "DELETE",
          headers: { cookie: cookie1 },
        },
      ),
      { params: Promise.resolve({ id: secondary.id }) },
    );
    expect(delByIdRes.status).toBe(200);

    const deadListRes = await listSessionsRoute(
      new Request("http://localhost:3000/api/account/sessions", {
        method: "GET",
        headers: { cookie: cookie2 },
      }),
    );
    expect(deadListRes.status).toBe(401);

    // DELETE /api/account/sessions revokes others (0 remaining others)
    const delOthersRes = await revokeOtherSessionsRoute(
      new Request("http://localhost:3000/api/account/sessions", {
        method: "DELETE",
        headers: { cookie: cookie1 },
      }),
    );
    expect(delOthersRes.status).toBe(200);

    // POST /api/account/email-change + POST /api/account/email-change/confirm
    const emailChangeRes = await requestEmailChangeRoute(
      new Request("http://localhost:3000/api/account/email-change", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: cookie1,
        },
        body: JSON.stringify({
          newEmail: "api.updated@example.com",
          currentPassword: password,
        }),
      }),
    );
    expect(emailChangeRes.status).toBe(200);

    const newEmailMsg = emailCapture.sent.find(
      (m) => m.to === "api.updated@example.com",
    )!;
    const emailChangeToken = extractQueryToken(
      newEmailMsg.text,
      newEmailMsg.html,
      /token=([A-Za-z0-9_-]+)/,
    );

    const emailConfirmRes = await confirmEmailChangeRoute(
      new Request("http://localhost:3000/api/account/email-change/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: emailChangeToken }),
      }),
    );
    expect(emailConfirmRes.status).toBe(200);
    const emailConfirmJson = (await emailConfirmRes.json()) as {
      confirmed: boolean;
      email: string;
    };
    expect(emailConfirmJson).toMatchObject({
      confirmed: true,
      email: "api.updated@example.com",
    });

    // POST /api/auth/recover + POST /api/auth/reset
    emailCapture.clear();
    const recoverRes = await recoverRoute(
      new Request("http://localhost:3000/api/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "api.updated@example.com" }),
      }),
    );
    expect(recoverRes.status).toBe(200);
    const recoverJson = (await recoverRes.json()) as { accepted: boolean };
    expect(recoverJson.accepted).toBe(true);

    const resetMsg = emailCapture.sent.find(
      (m) => m.to === "api.updated@example.com",
    )!;
    const resetToken = extractQueryToken(
      resetMsg.text,
      resetMsg.html,
      /\/reset\?token=([A-Za-z0-9_-]+)/,
    );

    const resetRes = await resetRoute(
      new Request("http://localhost:3000/api/auth/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: resetToken,
          newPassword: "velvet river orchard 6611",
        }),
      }),
    );
    expect(resetRes.status).toBe(200);

    // Session cookie1 is now immediately revoked by password reset
    const afterResetSessions = await listSessionsRoute(
      new Request("http://localhost:3000/api/account/sessions", {
        method: "GET",
        headers: { cookie: cookie1 },
      }),
    );
    expect(afterResetSessions.status).toBe(401);
  });
});
