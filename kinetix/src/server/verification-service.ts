import "server-only";
import { z } from "zod";
import { grantVerifiedProfile } from "./credit-service";
import { audit } from "./infra/audit";
import { db, type Tx } from "./infra/db";
import { UserError } from "./infra/errors";
import { discard, load, sniff, store } from "./infra/files";
import { notify, queueEmail } from "./infra/notify";
import { normalizeSkill, splitList } from "./rules/matching";
import { badgeFor, competencyPoints, reputationScore } from "./rules/reputation";

const MAX_FILE = 10 * 1024 * 1024;

function needReason(raw: string) {
  const reason = raw.trim();
  if (!reason) throw new UserError("Enter a reason for this decision.");
  return reason;
}

async function tell(tx: Tx, accountId: string, title: string, body: string, link: string) {
  const { email } = await tx.account.findUniqueOrThrow({ where: { id: accountId }, select: { email: true } });
  await notify(tx, accountId, title, body, link);
  await queueEmail(tx, email, title, "Sign in to Kinetix to read the decision.", link);
}

export async function requestIdentity(accountId: string, input: { reference: string; declared: boolean }) {
  const reference = input.reference.trim().toUpperCase();
  if (!/^MOCK-[A-Z0-9-]{3,40}$/.test(reference)) throw new UserError("Use a synthetic reference such as MOCK-CLIENT-014. Never enter a real identity number.");
  if (!input.declared) throw new UserError("Confirm that this is a synthetic reference.");
  await db.$transaction(async (tx) => {
    const a = await tx.account.findUniqueOrThrow({ where: { id: accountId }, include: { clientProfile: true, freelancerProfile: true } });
    if (!a.emailConfirmedAt) throw new UserError("Confirm your email address first.");
    if (a.isAdmin || a.status !== "Active" || !(a.clientProfile?.activatedAt || a.freelancerProfile?.activatedAt)) throw new UserError("Complete a role profile first.");
    const { count } = await tx.account.updateMany({ where: { id: accountId, identityStatus: { in: ["None", "Rejected"] } }, data: { identityStatus: "Pending" } });
    if (!count) throw new UserError("A request is already pending or approved.");
    const r = await tx.identityRequest.create({ data: { accountId, reference } });
    await audit(tx, { actorId: accountId, action: "IDENTITY_REQUESTED", targetType: "IdentityRequest", targetId: r.id });
  });
}

export async function decideIdentity(adminId: string, requestId: string, approve: boolean, rawReason: string) {
  const reason = needReason(rawReason), status = approve ? "Approved" as const : "Rejected" as const;
  await db.$transaction(async (tx) => {
    const { count } = await tx.identityRequest.updateMany({ where: { id: requestId, status: "Pending" }, data: { status, reason, decidedById: adminId, decidedAt: new Date() } });
    if (!count) throw new UserError("This request was already decided.");
    const { accountId } = await tx.identityRequest.findUniqueOrThrow({ where: { id: requestId } });
    await tx.account.update({ where: { id: accountId }, data: { identityStatus: status } });
    await grantVerifiedProfile(tx, accountId);
    await tell(tx, accountId, `Mock identity ${status.toLowerCase()}`, reason, "/profile");
    await audit(tx, { actorId: adminId, action: "IDENTITY_DECIDED", targetType: "IdentityRequest", targetId: requestId, outcome: status, reason });
  });
}

const realDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
const evidence = z.object({
  title: z.string().trim().min(1, "Enter the credential title.").max(120),
  issuer: z.string().trim().min(1, "Enter the issuer.").max(120),
  skills: z.string().transform(splitList).pipe(z.array(z.string().max(40)).min(1, "Enter at least one relevant skill.").max(30)),
  issueDate: z.string().refine(realDate, "Enter a valid issue date.").transform((s) => new Date(s)),
  expiryDate: z.string().refine((s) => !s || realDate(s), "Enter a valid expiry date.").transform((s) => (s ? new Date(s) : null)),
  reference: z.string().trim().max(120).transform((v) => v || null),
  issuerScore: z.string().trim().max(60).transform((v) => v || null),
});
export type EvidenceInput = z.input<typeof evidence>;

export async function submitEvidence(accountId: string, input: EvidenceInput, file: { name: string; bytes: Uint8Array }) {
  const parsed = evidence.safeParse(input);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  const data = parsed.data;
  if (data.issueDate > new Date()) throw new UserError("The issue date cannot be in the future.");
  if (data.expiryDate && data.expiryDate < data.issueDate) throw new UserError("The expiry date must follow the issue date.");
  if (!file.bytes.length) throw new UserError("Choose an evidence file.");
  if (file.bytes.length > MAX_FILE) throw new UserError("The file is larger than 10 MB.");
  const fileMime = sniff(file.bytes);
  if (!fileMime) throw new UserError("Only PDF, PNG and JPEG files are accepted.");
  const a = await db.account.findUniqueOrThrow({ where: { id: accountId }, include: { freelancerProfile: true } });
  if (a.status !== "Active") throw new UserError("Your account access is limited. Contact support.");
  if (!a.freelancerProfile?.activatedAt) throw new UserError("Activate your Freelancer profile first.");
  const storageKey = await store(file.bytes);
  try {
    await db.$transaction(async (tx) => {
      const fileName = file.name.replace(/[^\w.\- ]/g, "_").slice(-100);
      const e = await tx.competenceEvidence.create({ data: { ...data, accountId, fileName, fileMime, fileSize: file.bytes.length, storageKey } });
      await audit(tx, { actorId: accountId, action: "EVIDENCE_SUBMITTED", targetType: "CompetenceEvidence", targetId: e.id });
    });
  } catch (e) {
    await discard(storageKey);
    throw e;
  }
}

export async function decideEvidence(adminId: string, evidenceId: string, decision: "Approved" | "Rejected" | "Revoked", rawReason: string) {
  const reason = needReason(rawReason);
  await db.$transaction(async (tx) => {
    const { count } = await tx.competenceEvidence.updateMany({
      where: { id: evidenceId, status: decision === "Revoked" ? "Approved" : "Pending" },
      data: { status: decision, reason, decidedById: adminId, decidedAt: new Date() },
    });
    if (!count) throw new UserError("This evidence was already decided.");
    const e = await tx.competenceEvidence.findUniqueOrThrow({ where: { id: evidenceId } });
    await tell(tx, e.accountId, `Evidence ${decision.toLowerCase()}`, `${e.title}: ${reason}`, "/passport");
    await audit(tx, { actorId: adminId, action: "EVIDENCE_DECIDED", targetType: "CompetenceEvidence", targetId: evidenceId, outcome: decision, reason });
  });
}

/** Returns a private evidence file to its owner, or to an Admin whose access is logged. */
export async function openEvidence(viewer: { id: string; isAdmin: boolean }, evidenceId: string) {
  const e = await db.competenceEvidence.findUnique({ where: { id: evidenceId } });
  if (!e || (e.accountId !== viewer.id && !viewer.isAdmin)) return null;
  if (viewer.isAdmin) await audit(db, { actorId: viewer.id, action: "EVIDENCE_READ", targetType: "CompetenceEvidence", targetId: e.id, reason: "Evidence review" });
  return { name: e.fileName, mime: e.fileMime, bytes: await load(e.storageKey) };
}

/** Approved evidence that has not expired today. */
export const activeEvidence = () => ({
  status: "Approved" as const,
  OR: [{ expiryDate: null }, { expiryDate: { gte: new Date(new Date().toISOString().slice(0, 10)) } }],
});

/** Public Passport indicators. Delivery history stays empty until Modules 5 to 7 exist. */
export async function passport(accountId: string) {
  const a = await db.account.findUniqueOrThrow({ where: { id: accountId }, include: { freelancerProfile: true, evidence: { where: activeEvidence(), orderBy: { issueDate: "desc" } } } });
  const f = a.freelancerProfile, qa: number[] = [];
  const certificates = new Set(a.evidence.map((e) => `${normalizeSkill(e.title)}|${normalizeSkill(e.issuer)}`)).size;
  const points = competencyPoints(qa, certificates);
  return {
    displayName: a.displayName, headline: f?.headline ?? "", skills: f?.skills ?? [], availability: f?.availability ?? "Unavailable", portfolioUrl: f?.portfolioUrl ?? null,
    identityStatus: a.identityStatus, completed: qa.length, certificates, points, badge: badgeFor(qa.length, points), reputation: reputationScore({}),
    credentials: a.evidence.map(({ id, title, issuer, skills, issueDate, expiryDate, issuerScore }) => ({ id, title, issuer, skills, issueDate, expiryDate, issuerScore })),
  };
}

/** A Client may read the Passport of a candidate returned for one of their own projects. */
export async function viewPassport(viewerId: string, freelancerId: string) {
  const allowed = viewerId === freelancerId || (await db.matchResult.findFirst({ where: { accountId: freelancerId, run: { project: { ownerId: viewerId } } } }));
  return allowed ? passport(freelancerId) : null;
}
