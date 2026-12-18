import "server-only";
import type { AccountStatus, Role, TokenPurpose } from "@prisma/client";
import { z } from "zod";
import { audit } from "./infra/audit";
import { hashPassword, newToken, sha256, verifyPassword } from "./infra/crypto";
import { db, lock, type Tx } from "./infra/db";
import { UserError } from "./infra/errors";
import { notify, queueEmail } from "./infra/notify";
import { checkPassword, normalizeEmail } from "./rules/account";

const MINUTE = 60_000, HOUR = 60 * MINUTE;
const IDLE = 30 * MINUTE, ABSOLUTE = 24 * HOUR;
const FAILURES = 5, COOLDOWN = 15 * MINUTE;
const LINKS: Record<TokenPurpose, { life: number; path: string; subject: string; body: string }> = {
  ConfirmEmail: { life: 24 * HOUR, path: "/confirm", subject: "Confirm your Kinetix email", body: "Open this link within 24 hours to confirm your email address." },
  ResetPassword: { life: 30 * MINUTE, path: "/reset", subject: "Reset your Kinetix password", body: "Open this link within 30 minutes to choose a new password." },
  ChangeEmail: { life: 24 * HOUR, path: "/confirm", subject: "Confirm your new Kinetix email", body: "Open this link within 24 hours to use this address for your account." },
};

const registration = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(254),
  displayName: z.string().trim().min(1, "Enter your name.").max(80),
  password: z.string(),
  role: z.enum(["Client", "Freelancer"], { message: "Choose Client or Freelancer." }),
});

const unique = (message: string) => (e: { code?: string }) => { throw e?.code === "P2002" ? new UserError(message) : e; };

/** Replaces earlier links of the same purpose. Returns false after three links of any purpose in 15 minutes. */
async function issueLink(tx: Tx, account: { id: string; email: string }, purpose: TokenPurpose, newEmail?: string) {
  await lock(tx, `token:${account.id}`);
  const recent = await tx.accountToken.count({ where: { accountId: account.id, createdAt: { gt: new Date(Date.now() - 15 * MINUTE) } } });
  if (recent >= 3) return false;
  await tx.accountToken.updateMany({ where: { accountId: account.id, purpose, usedAt: null }, data: { usedAt: new Date() } });
  const token = newToken(), link = LINKS[purpose];
  await tx.accountToken.create({ data: { tokenHash: sha256(token), accountId: account.id, purpose, newEmail, expiresAt: new Date(Date.now() + link.life) } });
  await queueEmail(tx, newEmail ?? account.email, link.subject, link.body, `${link.path}?token=${token}`);
  return true;
}

const cancelLinks = (tx: Tx, accountId: string, purpose: TokenPurpose) => tx.accountToken.updateMany({ where: { accountId, purpose, usedAt: null }, data: { usedAt: new Date() } });

/** Consumes a link exactly once. */
async function consume(tx: Tx, token: string, purposes: TokenPurpose[]) {
  const tokenHash = sha256(token);
  const { count } = await tx.accountToken.updateMany({ where: { tokenHash, purpose: { in: purposes }, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
  if (!count) throw new UserError("This link is invalid, used or expired. Request a new one.");
  return tx.accountToken.findUniqueOrThrow({ where: { tokenHash }, include: { account: true } });
}

export async function register(input: z.input<typeof registration>) {
  const parsed = registration.safeParse(input);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  const { displayName, password, role } = parsed.data, email = normalizeEmail(parsed.data.email);
  const weak = checkPassword(password);
  if (weak) throw new UserError(weak);
  const taken = "An account with this email exists. Sign in or recover your password.";
  if (await db.account.findUnique({ where: { email } })) throw new UserError(taken);
  const passwordHash = await hashPassword(password);
  return db.$transaction(async (tx) => {
    const profile = role === "Client" ? { clientProfile: { create: {} } } : { freelancerProfile: { create: {} } };
    const account = await tx.account.create({ data: { email, displayName, passwordHash, ...profile } }).catch(unique(taken));
    await issueLink(tx, account, "ConfirmEmail");
    await audit(tx, { actorId: account.id, action: "ACCOUNT_REGISTERED", targetType: "Account", targetId: account.id, detail: { role } });
    return account.id;
  });
}

export const confirmEmail = (token: string) => db.$transaction(async (tx) => {
  const { account, newEmail } = await consume(tx, token, ["ConfirmEmail", "ChangeEmail"]);
  if (newEmail) {
    await tx.account.update({ where: { id: account.id }, data: { email: newEmail, emailConfirmedAt: new Date() } }).catch(unique("This address now belongs to another account."));
    await cancelLinks(tx, account.id, "ResetPassword");
  } else {
    await tx.account.update({ where: { id: account.id }, data: { emailConfirmedAt: account.emailConfirmedAt ?? new Date() } });
  }
  await audit(tx, { actorId: account.id, action: newEmail ? "EMAIL_CHANGED" : "EMAIL_CONFIRMED", targetType: "Account", targetId: account.id });
});

/** Answers the same way whether or not the address is registered. */
export async function requestLink(rawEmail: string, purpose: "ConfirmEmail" | "ResetPassword") {
  const account = await db.account.findUnique({ where: { email: normalizeEmail(rawEmail) } });
  if (!account || (purpose === "ConfirmEmail" && account.emailConfirmedAt)) return;
  await db.$transaction((tx) => issueLink(tx, account, purpose));
}

export async function resetPassword(token: string, password: string) {
  const weak = checkPassword(password);
  if (weak) throw new UserError(weak);
  const passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    const { accountId } = await consume(tx, token, ["ResetPassword"]);
    await tx.account.update({ where: { id: accountId }, data: { passwordHash, passwordSetAt: new Date(), lockedUntil: null } });
    await cancelLinks(tx, accountId, "ChangeEmail");
    await tx.session.updateMany({ where: { accountId, revokedAt: null }, data: { revokedAt: new Date() } });
    await notify(tx, accountId, "Password changed", "Your password was reset and every earlier session was signed out.");
    await audit(tx, { actorId: accountId, action: "PASSWORD_RESET", targetType: "Account", targetId: accountId });
  });
}

/** Verifies a password and maintains the five-failure cooldown. */
async function authenticate(email: string, password: string) {
  const found = await db.account.findUnique({ where: { email } });
  if (found?.lockedUntil && found.lockedUntil > new Date()) throw new UserError("Too many failed attempts. Try again in 15 minutes or recover your password.");
  const valid = await verifyPassword(password, found?.passwordHash);
  if (!found) throw new UserError("Email or password is incorrect.");
  const locked = await db.$transaction(async (tx) => {
    await lock(tx, `login:${found.id}`);
    const a = await tx.account.findUniqueOrThrow({ where: { id: found.id } }), now = new Date();
    if (a.lockedUntil && a.lockedUntil > now) return true;
    await tx.loginEvent.create({ data: { accountId: a.id, success: valid } });
    if (valid) {
      await tx.account.update({ where: { id: a.id }, data: { lockedUntil: null } });
      return false;
    }
    const success = await tx.loginEvent.findFirst({ where: { accountId: a.id, success: true }, orderBy: { at: "desc" } });
    const since = new Date(Math.max(+now - COOLDOWN, +a.passwordSetAt, +(success?.at ?? 0), +(a.lockedUntil ?? 0)));
    const failures = await tx.loginEvent.count({ where: { accountId: a.id, success: false, at: { gt: since } } });
    if (failures >= FAILURES) await tx.account.update({ where: { id: a.id }, data: { lockedUntil: new Date(+now + COOLDOWN) } });
    await audit(tx, { actorId: a.id, action: "LOGIN_FAILED", targetType: "Account", targetId: a.id, outcome: "Denied" });
    return false;
  });
  if (locked || !valid) throw new UserError("Email or password is incorrect.");
  return found;
}

export async function signIn(email: string, password: string) {
  const account = await authenticate(normalizeEmail(email), password);
  const token = newToken();
  await db.$transaction([
    db.session.create({ data: { tokenHash: sha256(token), accountId: account.id } }),
    audit(db, { actorId: account.id, action: "SIGNED_IN", targetType: "Account", targetId: account.id }),
  ]);
  return token;
}

/** Returns the signed-in account, or null when the session is unknown, revoked, idle or too old. */
export async function resolveSession(token: string | undefined) {
  if (!token) return null;
  const now = Date.now();
  const session = await db.session.findUnique({ where: { tokenHash: sha256(token) }, include: { account: { include: { clientProfile: true, freelancerProfile: true } } } });
  if (!session || session.revokedAt || now - +session.lastSeenAt > IDLE || now - +session.createdAt > ABSOLUTE) return null;
  if (now - +session.lastSeenAt > MINUTE) await db.session.update({ where: { tokenHash: session.tokenHash }, data: { lastSeenAt: new Date(now) } });
  return session.account;
}
export type CurrentAccount = NonNullable<Awaited<ReturnType<typeof resolveSession>>>;

export const signOut = (token: string) => db.session.updateMany({ where: { tokenHash: sha256(token), revokedAt: null }, data: { revokedAt: new Date() } });

/** Requires the current password, notifies the old address and sends a link to the new one. */
export async function requestEmailChange(accountId: string, rawEmail: string, password: string) {
  const email = z.string().email().max(254).safeParse(rawEmail.trim());
  if (!email.success) throw new UserError("Enter a valid email address.");
  const newEmail = normalizeEmail(email.data), account = await db.account.findUniqueOrThrow({ where: { id: accountId } });
  await authenticate(account.email, password);
  if (await db.account.findUnique({ where: { email: newEmail } })) throw new UserError("Choose a different email address.");
  await db.$transaction(async (tx) => {
    if (!(await issueLink(tx, account, "ChangeEmail", newEmail))) throw new UserError("Three links were requested in 15 minutes. Try again later.");
    await queueEmail(tx, account.email, "Email change requested", "A new address was requested for your Kinetix account. Reset your password if this was not you.");
  });
}

export async function switchRole(accountId: string, role: Role) {
  const a = await db.account.findUniqueOrThrow({ where: { id: accountId }, include: { clientProfile: true, freelancerProfile: true } });
  if (a.isAdmin || !(role === "Client" ? a.clientProfile : a.freelancerProfile)?.activatedAt) throw new UserError("Complete this role's profile before switching to it.");
  await db.$transaction([
    db.account.update({ where: { id: accountId }, data: { activeRole: role } }),
    audit(db, { actorId: accountId, action: "ROLE_SWITCHED", targetType: "Account", targetId: accountId, detail: { role } }),
  ]);
}

export async function enforce(adminId: string, accountId: string, action: AccountStatus | "Warning", rawReason: string) {
  const reason = rawReason.trim();
  if (!reason) throw new UserError("Enter a reason for this decision.");
  const target = await db.account.findUnique({ where: { id: accountId } });
  if (!target || target.isAdmin) throw new UserError("This account cannot be changed here.");
  await db.$transaction(async (tx) => {
    if (action !== "Warning") await tx.account.update({ where: { id: accountId }, data: { status: action } });
    await notify(tx, accountId, action === "Active" ? "Account access restored" : action === "Warning" ? "Account warning" : `Account ${action.toLowerCase()}`, reason);
    await audit(tx, { actorId: adminId, action: "ACCOUNT_ENFORCEMENT", targetType: "Account", targetId: accountId, reason, detail: { from: target.status, decision: action } });
  });
}
