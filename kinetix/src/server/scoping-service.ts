import "server-only";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { SUGGESTABLE, type OutputOf } from "./ai-functions";
import { execute, recordHumanOutcome } from "./ai-service";
import { audit } from "./infra/audit";
import { db, lock, type Tx } from "./infra/db";
import { UserError } from "./infra/errors";
import { notify } from "./infra/notify";
import { budgetRating, clarityScore, creepRisk, emptyBrief, gate, median, type Brief } from "./rules/scoping";
import { ruleSignals, screeningOutcome } from "./rules/screening";

const text = (max: number) => z.string().trim().max(max, `Use at most ${max} characters in each field.`);
const money = z.number().finite().min(0).max(999_999_999).transform((n) => Math.round(n * 100) / 100);
const briefSchema = z.object({
  title: text(120), category: text(40), goals: text(3000), budget: money.nullable(), deadline: text(10), deliverables: text(3000), skills: text(500),
  milestones: z.array(z.object({ title: text(120), amount: money, date: text(10), criteria: text(1500) })).max(20, "Use at most 20 milestones."),
  revisions: z.number().int().min(0).max(20).nullable(), exclusions: text(2000), constraints: text(2000), targetUsers: text(500), successCriteria: text(2000),
  technical: text(500), references: text(1000), dependencies: text(1000), risks: text(1000), communication: text(500), startWindow: text(200),
});
export type Narrative = Omit<OutputOf<"AG-01">, "confidence"> & { gaps: string[] };
export const readBrief = (value: Prisma.JsonValue) => ({ ...emptyBrief, ...(value as object) }) as Brief;

async function ownProject(tx: Tx, accountId: string, projectId: string) {
  const project = await tx.project.findFirst({ where: { id: projectId, ownerId: accountId } });
  if (!project) throw new UserError("Project not found.");
  return project;
}

async function assertClient(accountId: string, verified = false) {
  const a = await db.account.findUniqueOrThrow({ where: { id: accountId }, include: { clientProfile: true } });
  if (a.status !== "Active") throw new UserError("Your account access is limited. Contact support.");
  if (!a.emailConfirmedAt) throw new UserError("Confirm your email address first.");
  if (!a.clientProfile?.activatedAt) throw new UserError("Complete your Client profile first.");
  if (verified && a.identityStatus !== "Approved") throw new UserError("An administrator must approve your mock identity before you can publish.");
}

export async function createProject(accountId: string) {
  await assertClient(accountId);
  return db.$transaction(async (tx) => {
    const p = await tx.project.create({ data: { ownerId: accountId, brief: { ...emptyBrief, revisions: 2 } } });
    await audit(tx, { actorId: accountId, action: "PROJECT_CREATED", targetType: "Project", targetId: p.id });
    return p.id;
  });
}

export async function saveBrief(accountId: string, projectId: string, input: unknown) {
  await assertClient(accountId);
  const parsed = briefSchema.safeParse(input);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  await ownProject(db, accountId, projectId);
  await db.project.update({ where: { id: projectId }, data: { brief: parsed.data, title: parsed.data.title || "Untitled project" } });
}

/** Copies one suggestion into the brief. It counts as Client input only because the Client chose it. */
export async function applySuggestion(accountId: string, projectId: string, field: string, value: string) {
  if (!(SUGGESTABLE as readonly string[]).includes(field)) throw new UserError("This suggestion cannot be used.");
  const project = await ownProject(db, accountId, projectId);
  await saveBrief(accountId, projectId, { ...readBrief(project.brief), [field]: value });
}

/** Creates the next PRD version from the saved brief. AG-01 is mandatory; the two advisory functions may be unavailable. */
export async function generatePrd(accountId: string, projectId: string) {
  await assertClient(accountId);
  const brief = readBrief((await ownProject(db, accountId, projectId)).brief);
  if (!brief.title || !brief.goals) throw new UserError("Enter at least a title and goals before generating the PRD.");
  const prd = await execute({ functionId: "AG-01", accountId, input: brief });
  if (prd.status === "Failed") throw new UserError(`${prd.error} Your brief is saved and unchanged.`);

  const criteria = brief.milestones.map((m) => m.criteria).filter(Boolean);
  const clarity = await execute({ functionId: "CAP-01", accountId, input: { criteria } });
  const samples = (await db.categoryRate.findMany({ where: { category: brief.category } })).map((r) => Number(r.amount));
  const rating = brief.budget ? budgetRating(brief.budget, samples) : null;
  const advice = brief.budget && samples.length
    ? await execute({ functionId: "CAP-02", accountId, input: { category: brief.category, budget: brief.budget, median: median(samples), samples: samples.length, rating: rating! } })
    : null;

  const { coverage } = gate(brief), creep = creepRisk(brief);
  const { summary, objectives, questions, suggestions } = prd.output;
  const judged = clarity.status !== "Failed" && clarity.output.specific.length === criteria.length ? clarity.output : null;
  return db.$transaction(async (tx) => {
    await lock(tx, `project:${projectId}`);
    const last = await tx.prdVersion.findFirst({ where: { projectId }, orderBy: { version: "desc" } });
    const v = await tx.prdVersion.create({ data: {
      projectId, version: (last?.version ?? 0) + 1, brief, narrative: { summary, objectives, questions, suggestions, gaps: judged?.gaps ?? [] },
      coverage, clarity: judged && clarityScore(coverage, judged.specific), creepScore: creep.score, creepFlags: creep.flags,
      budgetRating: rating, sampleCount: samples.length, budgetAdvice: advice && advice.status !== "Failed" ? advice.output.advice : null,
      lowConfidence: [prd, clarity, advice].some((r) => r?.status === "NeedsHumanReview"), aiCallId: prd.callId,
    } });
    await audit(tx, { actorId: accountId, action: "PRD_GENERATED", targetType: "PrdVersion", targetId: v.id, detail: { version: v.version } });
    return v.version;
  });
}

async function publish(tx: Tx, versionId: string) {
  const v = await tx.prdVersion.findUniqueOrThrow({ where: { id: versionId }, include: { project: { include: { owner: true } } } });
  await lock(tx, `project:${v.projectId}`);
  if (await tx.prdVersion.findFirst({ where: { projectId: v.projectId, version: { gt: v.version }, status: "Published" } })) throw new UserError("A newer version is already published. Reject this one instead.");
  if (!gate(readBrief(v.brief)).passed) throw new UserError("This version no longer passes the PRD checklist. The Client must edit the brief and create a new version.");
  if (v.project.owner.status !== "Active" || v.project.owner.identityStatus !== "Approved") throw new UserError("The project owner is not eligible to publish.");
  await tx.prdVersion.updateMany({ where: { projectId: v.projectId, status: "Published" }, data: { status: "Superseded" } });
  await tx.prdVersion.update({ where: { id: v.id }, data: { status: "Published", publishedAt: new Date() } });
  await tx.project.update({ where: { id: v.projectId }, data: { status: "Published" } });
  await notify(tx, v.project.ownerId, "Project published", `${readBrief(v.brief).title} is ready for talent matching.`, `/projects/${v.projectId}/talent`);
  await audit(tx, { actorId: v.project.ownerId, action: "PROJECT_PUBLISHED", targetType: "PrdVersion", targetId: v.id, detail: { version: v.version } });
}

/** Records Client approval of one exact version, screens it and publishes it only when the screening is clear. */
export async function approvePrd(accountId: string, projectId: string, versionId: string, acknowledged: boolean) {
  await assertClient(accountId, true);
  if (!acknowledged) throw new UserError("Confirm that you reviewed this version.");
  const v = await db.$transaction(async (tx) => {
    await lock(tx, `project:${projectId}`);
    await ownProject(tx, accountId, projectId);
    const latest = await tx.prdVersion.findFirst({ where: { projectId }, orderBy: { version: "desc" } });
    if (latest?.id !== versionId) throw new UserError("A newer version exists. Review that version instead.");
    const g = gate(readBrief(latest.brief));
    if (!g.passed) throw new UserError(g.coreMissing.length ? `Required items are missing: ${g.coreMissing.join(", ")}.` : `Complete at least 16 of 20 items. This version has ${g.completed}.`);
    const abandoned = latest.status === "PendingScreening" && Date.now() - +latest.updatedAt > 120_000;
    if (!["Draft", "PendingRetry"].includes(latest.status) && !abandoned) throw new UserError("This version was already submitted.");
    if (latest.aiCallId) await recordHumanOutcome(tx, latest.aiCallId, "Approved");
    await audit(tx, { actorId: accountId, action: "PRD_APPROVED", targetType: "PrdVersion", targetId: latest.id, detail: { version: latest.version } });
    return tx.prdVersion.update({ where: { id: latest.id }, data: { status: "PendingScreening", approvedAt: latest.approvedAt ?? new Date() } });
  });
  return screen(accountId, v);
}

async function screen(accountId: string, v: { id: string; projectId: string; brief: Prisma.JsonValue }) {
  const b = readBrief(v.brief);
  const others = await db.prdVersion.findMany({ where: { projectId: { not: v.projectId }, approvedAt: { not: null } }, select: { brief: true } });
  const key = (o: Brief) => `${o.title}\n${o.goals}`.toLowerCase();
  const content = [b.title, b.goals, b.deliverables, b.constraints, b.exclusions, b.targetUsers, b.successCriteria, b.technical, b.references, b.dependencies, b.risks, b.communication, b.startWindow, ...b.milestones.map((m) => `${m.title} ${m.criteria}`)].join("\n");
  const signals = ruleSignals(content, others.some((o) => key(readBrief(o.brief)) === key(b)));
  const risk = await execute({ functionId: "CAP-07", accountId, input: { text: content, signals } });
  if (risk.status === "Failed") {
    await db.prdVersion.update({ where: { id: v.id }, data: { status: "PendingRetry" } });
    return { status: "PendingRetry" as const, message: `${risk.error} Nothing was published. Try again.` };
  }
  const status = risk.status === "NeedsHumanReview" ? "Held" as const : screeningOutcome({ risk: risk.output.risk, confidence: risk.confidence, blocking: signals });
  await db.$transaction(async (tx) => {
    const reasons = [...new Set([...signals, ...risk.output.reasons])];
    const s = await tx.screening.create({ data: { prdVersionId: v.id, risk: risk.output.risk, confidence: risk.confidence, reasons, status, aiCallId: risk.callId } });
    await audit(tx, { actorId: accountId, action: "POSTING_SCREENED", targetType: "Screening", targetId: s.id, outcome: status });
    if (status === "Clear") return publish(tx, v.id);
    await tx.prdVersion.update({ where: { id: v.id }, data: { status: "Held" } });
    await notify(tx, accountId, "Project held for review", "An administrator will review this version before it can be published.", `/projects/${v.projectId}/prd`);
  });
  return status === "Clear" ? { status: "Published" as const, message: "Your project is published." } : { status: "Held" as const, message: "This version is held for administrator review." };
}

export async function reviewHeld(adminId: string, screeningId: string, accept: boolean, rawReason: string) {
  const reason = rawReason.trim();
  if (!reason) throw new UserError("Enter a reason for this decision.");
  const status = accept ? "Accepted" as const : "Rejected" as const;
  await db.$transaction(async (tx) => {
    const { count } = await tx.screening.updateMany({ where: { id: screeningId, status: "Held" }, data: { status, reviewerId: adminId, reviewReason: reason, reviewedAt: new Date() } });
    if (!count) throw new UserError("This submission was already reviewed.");
    const s = await tx.screening.findUniqueOrThrow({ where: { id: screeningId }, include: { prdVersion: { include: { project: true } } } });
    await recordHumanOutcome(tx, s.aiCallId, status);
    if (accept) await publish(tx, s.prdVersionId);
    else {
      await tx.prdVersion.update({ where: { id: s.prdVersionId }, data: { status: "Rejected" } });
      await notify(tx, s.prdVersion.project.ownerId, "Project version rejected", reason, `/projects/${s.prdVersion.projectId}/prd`);
    }
    await audit(tx, { actorId: adminId, action: "SUBMISSION_REVIEWED", targetType: "Screening", targetId: screeningId, outcome: status, reason });
  });
}
