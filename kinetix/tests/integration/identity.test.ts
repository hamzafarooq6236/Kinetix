import { describe, expect, it } from "vitest";
import * as Account from "@/server/account-service";
import { balance } from "@/server/credit-service";
import { db } from "@/server/infra/db";
import * as Profile from "@/server/profile-service";
import * as Verification from "@/server/verification-service";
import { freelancer, linkFor, makeAdmin, makeMember, newEmail, PASSWORD } from "../helpers";

const PDF = new TextEncoder().encode("%PDF-1.4 test");
const evidence = { title: "React certificate", issuer: "Institute", skills: "React", issueDate: "2026-01-10", expiryDate: "", reference: "", issuerScore: "" };

describe("Registration and confirmation", () => {
  it("ATC-25 registers an unconfirmed account and queues one confirmation email", async () => {
    const email = newEmail();
    const id = await Account.register({ email: email.toUpperCase(), displayName: "Areeba", password: PASSWORD, role: "Client" });
    const a = await db.account.findUniqueOrThrow({ where: { id } });
    expect(a).toMatchObject({ email, emailConfirmedAt: null, isAdmin: false });
    expect(await db.emailMessage.count({ where: { recipient: email } })).toBe(1);
  });
  it("ATC-26 refuses a duplicate email and an Admin role", async () => {
    const email = newEmail(), input = { email, displayName: "A", password: PASSWORD, role: "Client" as const };
    await Account.register(input);
    await expect(Account.register({ ...input, email: ` ${email.toUpperCase()} ` })).rejects.toThrow(/exists/);
    await expect(Account.register({ ...input, email: newEmail(), role: "Admin" as never })).rejects.toThrow(/Client or Freelancer/);
  });
  it("ATC-27 accepts a confirmation link once and only before it expires", async () => {
    const email = newEmail(), id = await Account.register({ email, displayName: "A", password: PASSWORD, role: "Client" });
    const token = await linkFor(email);
    await db.accountToken.updateMany({ where: { accountId: id }, data: { expiresAt: new Date(Date.now() - 1) } });
    await expect(Account.confirmEmail(token)).rejects.toThrow(/expired/);
    await Account.requestLink(email, "ConfirmEmail");
    await expect(Account.confirmEmail(token)).rejects.toThrow();
    const fresh = await linkFor(email);
    await Account.confirmEmail(fresh);
    await expect(Account.confirmEmail(fresh)).rejects.toThrow(/used/);
  });
  it("ATC-28 limits links to three in 15 minutes", async () => {
    const email = newEmail();
    await Account.register({ email, displayName: "A", password: PASSWORD, role: "Client" });
    for (let i = 0; i < 4; i++) await Account.requestLink(email, "ConfirmEmail");
    await Account.requestLink(email, "ResetPassword");
    expect(await db.emailMessage.count({ where: { recipient: email } })).toBe(3);
  });
});

describe("Sign in and sessions", () => {
  it("ATC-29 opens and ends a session", async () => {
    const { id, email } = await makeMember("Client", {}, false);
    const token = await Account.signIn(email, PASSWORD);
    expect((await Account.resolveSession(token))?.id).toBe(id);
    await Account.signOut(token);
    await Account.signOut(token);
    expect(await Account.resolveSession(token)).toBeNull();
  });
  it("ATC-30 locks login for 15 minutes after five failures", async () => {
    const { email } = await makeMember("Client", {}, false);
    for (let i = 0; i < 5; i++) await expect(Account.signIn(email, "wrong password here")).rejects.toThrow(/incorrect/);
    await expect(Account.signIn(email, PASSWORD)).rejects.toThrow(/Too many/);
    await db.account.update({ where: { email }, data: { lockedUntil: new Date(Date.now() - 1) } });
    await expect(Account.signIn(email, PASSWORD)).resolves.toBeTruthy();
  });
  it("ATC-31 ends idle sessions after 30 minutes and all sessions after 24 hours", async () => {
    const { id, email } = await makeMember("Client", {}, false), token = await Account.signIn(email, PASSWORD), ago = (m: number) => new Date(Date.now() - m * 60_000);
    await db.session.updateMany({ where: { accountId: id }, data: { lastSeenAt: ago(29) } });
    expect(await Account.resolveSession(token)).not.toBeNull();
    await db.session.updateMany({ where: { accountId: id }, data: { lastSeenAt: ago(31) } });
    expect(await Account.resolveSession(token)).toBeNull();
    await db.session.updateMany({ where: { accountId: id }, data: { lastSeenAt: ago(0), createdAt: ago(24 * 60 + 1) } });
    expect(await Account.resolveSession(token)).toBeNull();
  });
  it("ATC-32 resets the password once and revokes every session", async () => {
    const { email } = await makeMember("Client", {}, false), session = await Account.signIn(email, PASSWORD);
    await Account.requestLink(email, "ResetPassword");
    const token = await linkFor(email), next = "another long passphrase";
    await Account.resetPassword(token, next);
    expect(await Account.resolveSession(session)).toBeNull();
    await expect(Account.resetPassword(token, "a third long passphrase")).rejects.toThrow(/used/);
    await expect(Account.signIn(email, PASSWORD)).rejects.toThrow();
    await expect(Account.signIn(email, next)).resolves.toBeTruthy();
  });
  it("ATC-33 answers recovery for an unknown address without an error or an email", async () => {
    const email = newEmail();
    await expect(Account.requestLink(email, "ResetPassword")).resolves.toBeUndefined();
    expect(await db.emailMessage.count({ where: { recipient: email } })).toBe(0);
  });
  it("ATC-34 changes the email only after password and link confirmation, and tells the old address", async () => {
    const { id, email } = await makeMember("Client", {}, false), next = newEmail();
    await expect(Account.requestEmailChange(id, next, "wrong password here")).rejects.toThrow();
    await Account.requestEmailChange(id, next, PASSWORD);
    expect((await db.account.findUniqueOrThrow({ where: { id } })).email).toBe(email);
    expect(await db.emailMessage.count({ where: { recipient: email, subject: "Email change requested" } })).toBe(1);
    await Account.confirmEmail(await linkFor(next));
    expect((await db.account.findUniqueOrThrow({ where: { id } })).email).toBe(next);
  });
});

describe("Account recovery after misuse", () => {
  it("ATC-88 cancels a pending email change when the password is reset", async () => {
    const { id, email } = await makeMember("Client", {}, false), attacker = newEmail();
    await Account.requestEmailChange(id, attacker, PASSWORD);
    const stolen = await linkFor(attacker);
    await Account.requestLink(email, "ResetPassword");
    await Account.resetPassword(await linkFor(email), "a replacement passphrase");
    await expect(Account.confirmEmail(stolen)).rejects.toThrow(/used/);
    expect((await db.account.findUniqueOrThrow({ where: { id } })).email).toBe(email);
  });
  it("ATC-89 counts login failures over the last 15 minutes, not from the first one", async () => {
    const { id, email } = await makeMember("Client", {}, false), ago = (m: number) => new Date(Date.now() - m * 60_000);
    await db.loginEvent.createMany({ data: [16, 2, 1.5, 1].map((m) => ({ accountId: id, success: false, at: ago(m) })) });
    await db.account.update({ where: { id }, data: { passwordSetAt: ago(60) } });
    await expect(Account.signIn(email, "wrong password here")).rejects.toThrow(/incorrect/);
    await expect(Account.signIn(email, "wrong password here")).rejects.toThrow(/incorrect/);
    await expect(Account.signIn(email, PASSWORD)).rejects.toThrow(/Too many/);
  });
});

describe("Profiles, roles and credits", () => {
  it("ATC-35 keeps an incomplete Freelancer role inactive", async () => {
    const { id } = await makeMember("Client");
    await expect(Profile.saveFreelancerProfile(id, freelancer({ skills: " , " }))).rejects.toThrow(/skill/);
    await expect(Account.switchRole(id, "Freelancer")).rejects.toThrow(/Complete/);
  });
  it("ATC-36 grants 10 and 2 credits once across repeated activation", async () => {
    const { id } = await makeMember("Client");
    await Profile.saveFreelancerProfile(id, freelancer());
    await Profile.saveFreelancerProfile(id, freelancer({ headline: "Updated" }));
    expect(await balance(db, id)).toBe(12);
    await Account.switchRole(id, "Client");
    expect((await db.account.findUniqueOrThrow({ where: { id } })).activeRole).toBe("Client");
  });
  it("ATC-37 grants the verified bonus when approval follows the profile", async () => {
    expect(await balance(db, (await makeMember("Freelancer", {}, false)).id)).toBe(10);
    expect(await balance(db, (await makeMember("Freelancer")).id)).toBe(12);
  });
});

describe("Verification", () => {
  it("ATC-38 accepts only a declared synthetic reference", async () => {
    const { id } = await makeMember("Client", {}, false);
    await expect(Verification.requestIdentity(id, { reference: "61101-1234567-1", declared: true })).rejects.toThrow(/synthetic/);
    await expect(Verification.requestIdentity(id, { reference: "MOCK-A-01", declared: false })).rejects.toThrow(/Confirm/);
    await Verification.requestIdentity(id, { reference: "MOCK-A-01", declared: true });
    await expect(Verification.requestIdentity(id, { reference: "MOCK-A-02", declared: true })).rejects.toThrow(/already/);
  });
  it("ATC-39 requires a reason, decides once and lets a rejected user try again", async () => {
    const { id } = await makeMember("Client", {}, false), admin = await makeAdmin();
    await Verification.requestIdentity(id, { reference: "MOCK-A-01", declared: true });
    const r = await db.identityRequest.findFirstOrThrow({ where: { accountId: id } });
    await expect(Verification.decideIdentity(admin.id, r.id, false, " ")).rejects.toThrow(/reason/);
    await Verification.decideIdentity(admin.id, r.id, false, "Unreadable reference");
    await expect(Verification.decideIdentity(admin.id, r.id, true, "Again")).rejects.toThrow(/already/);
    await expect(Verification.requestIdentity(id, { reference: "MOCK-A-02", declared: true })).resolves.toBeUndefined();
  });
  it("ATC-40 rejects a file whose content is not PDF, PNG or JPEG", async () => {
    const { id } = await makeMember("Freelancer");
    await expect(Verification.submitEvidence(id, evidence, { name: "certificate.pdf", bytes: new TextEncoder().encode("MZ program") })).rejects.toThrow(/Only PDF/);
    await expect(Verification.submitEvidence(id, evidence, { name: "big.pdf", bytes: new Uint8Array(10 * 1024 * 1024 + 1).fill(0x25) })).rejects.toThrow(/10 MB/);
    await expect(Verification.submitEvidence(id, { ...evidence, expiryDate: "2025-01-01" }, { name: "c.pdf", bytes: PDF })).rejects.toThrow(/follow/);
  });
  it("ATC-41 counts evidence only while it is approved and unexpired", async () => {
    const { id } = await makeMember("Freelancer"), admin = await makeAdmin();
    await Verification.submitEvidence(id, evidence, { name: "c.pdf", bytes: PDF });
    const e = await db.competenceEvidence.findFirstOrThrow({ where: { accountId: id } });
    expect((await Verification.passport(id)).points).toBe(0);
    await Verification.decideEvidence(admin.id, e.id, "Approved", "Readable");
    expect(await Verification.passport(id)).toMatchObject({ points: 5, badge: "New", reputation: 50 });
    await db.competenceEvidence.update({ where: { id: e.id }, data: { expiryDate: new Date("2026-02-01") } });
    expect((await Verification.passport(id)).points).toBe(0);
    await db.competenceEvidence.update({ where: { id: e.id }, data: { expiryDate: null } });
    await Verification.decideEvidence(admin.id, e.id, "Revoked", "Issuer withdrew it");
    expect((await Verification.passport(id)).points).toBe(0);
  });
  it("ATC-42 keeps evidence files private and logs Admin reads", async () => {
    const { id } = await makeMember("Freelancer"), other = await makeMember("Client"), admin = await makeAdmin();
    await Verification.submitEvidence(id, evidence, { name: "c.pdf", bytes: PDF });
    const e = await db.competenceEvidence.findFirstOrThrow({ where: { accountId: id } });
    expect(await Verification.openEvidence({ id: other.id, isAdmin: false }, e.id)).toBeNull();
    expect((await Verification.openEvidence({ id, isAdmin: false }, e.id))?.mime).toBe("application/pdf");
    await Verification.openEvidence({ id: admin.id, isAdmin: true }, e.id);
    expect(await db.auditEvent.count({ where: { action: "EVIDENCE_READ", targetId: e.id } })).toBe(1);
  });
  it("ATC-43 enforces account access only with a reason and never on an Admin", async () => {
    const { id } = await makeMember("Freelancer"), admin = await makeAdmin();
    await expect(Account.enforce(admin.id, id, "Suspended", "")).rejects.toThrow(/reason/);
    await expect(Account.enforce(admin.id, admin.id, "Suspended", "x")).rejects.toThrow(/cannot/);
    await Account.enforce(admin.id, id, "Suspended", "Policy breach");
    await expect(Profile.saveFreelancerProfile(id, freelancer())).rejects.toThrow(/limited/);
    await Account.enforce(admin.id, id, "Active", "Appeal accepted");
    await expect(Profile.saveFreelancerProfile(id, freelancer())).resolves.toBeUndefined();
  });
  it("ATC-44 prevents changes to committed audit history", async () => {
    const event = await db.auditEvent.findFirstOrThrow();
    await expect(db.auditEvent.update({ where: { id: event.id }, data: { action: "X" } })).rejects.toThrow(/append-only/);
    await expect(db.auditEvent.delete({ where: { id: event.id } })).rejects.toThrow(/append-only/);
  });
});
