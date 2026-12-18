import "server-only";
import type { MatchDecision } from "@prisma/client";
import { execute } from "./ai-service";
import { audit } from "./infra/audit";
import { db, lock, type Tx } from "./infra/db";
import { UserError } from "./infra/errors";
import { notify, queueEmail } from "./infra/notify";
import { isEligible, MAX_INVITATIONS, normalizeSkill, rank, splitList, type Candidate } from "./rules/matching";
import { reputationScore } from "./rules/reputation";
import { readBrief } from "./scoping-service";
import { activeEvidence } from "./verification-service";

async function published(accountId: string, projectId: string) {
  const project = await db.project.findFirst({ where: { id: projectId, ownerId: accountId }, include: { owner: true, versions: { where: { status: "Published" } } } });
  if (!project) throw new UserError("Project not found.");
  if (project.owner.status !== "Active") throw new UserError("Your account access is limited. Contact support.");
  const version = project.versions[0];
  if (project.status !== "Published" || !version) throw new UserError("Approve and publish the PRD before matching.");
  const brief = readBrief(version.brief);
  return { project: { ...project, title: brief.title }, version, brief };
}

/** Sends one invitation per Freelancer and project, however often it is called. */
async function invite(tx: Tx, project: { id: string; title: string }, accountId: string, creditExempt: boolean) {
  const { count } = await tx.invitation.createMany({ data: [{ projectId: project.id, accountId, creditExempt }], skipDuplicates: true });
  if (!count) return;
  const { email } = await tx.account.findUniqueOrThrow({ where: { id: accountId }, select: { email: true } });
  await notify(tx, accountId, "Project invitation", `You are invited to "${project.title}".`, "/opportunities");
  await queueEmail(tx, email, "You have a project invitation", "Sign in to Kinetix to view the project.", "/opportunities");
  await audit(tx, { action: "INVITATION_SENT", targetType: "Project", targetId: project.id, detail: { accountId, creditExempt } });
}

/** Sends priority invitations to eligible top candidates, at most five per project, never to people this Client rejected. */
async function inviteTop(tx: Tx, project: { id: string; title: string }, runId: string) {
  const rejected = await tx.matchResult.findMany({ where: { decision: "Rejected", run: { projectId: project.id } }, select: { accountId: true } });
  const sent = await tx.invitation.count({ where: { projectId: project.id, creditExempt: true } });
  const top = await tx.matchResult.findMany({
    where: {
      runId, position: { lte: MAX_INVITATIONS }, accountId: { notIn: rejected.map((r) => r.accountId) },
      account: { status: "Active", identityStatus: "Approved", freelancerProfile: { availability: { not: "Unavailable" } }, invitations: { none: { projectId: project.id, creditExempt: true } } },
    },
    orderBy: { position: "asc" }, take: Math.max(0, MAX_INVITATIONS - sent),
  });
  for (const r of top) {
    await invite(tx, project, r.accountId, true);
    await tx.invitation.update({ where: { projectId_accountId: { projectId: project.id, accountId: r.accountId } }, data: { creditExempt: true } });
  }
}

/** Ranks eligible Freelancers for the published PRD and stores the ranking as an immutable run. */
export async function runMatching(accountId: string, projectId: string) {
  const { project, version, brief } = await published(accountId, projectId);
  const skills = splitList(brief.skills);
  // shortcut: loads every eligible profile, switch to a pgvector index query above the 500 profiles in OE-02.
  const people = (await db.account.findMany({
    where: { id: { not: accountId }, status: "Active", isAdmin: false, emailConfirmedAt: { not: null }, identityStatus: "Approved", freelancerProfile: { activatedAt: { not: null }, availability: { not: "Unavailable" } } },
    include: { freelancerProfile: true, evidence: { where: activeEvidence() } }, orderBy: { id: "asc" },
  })).map((p) => ({ ...p, profile: p.freelancerProfile! }));
  const line = (categories: string[], list: string[]) => `${categories.join(" ")}; ${list.join(", ")}`;
  const ai = await execute({ functionId: "AG-02", accountId, input: {
    project: line([brief.category], skills), skills,
    profiles: people.map((p) => ({ ref: p.id, text: line(p.profile.categories, p.profile.skills), skills: p.profile.skills })),
  } });
  if (ai.status === "Failed") throw new UserError(`${ai.error} Earlier rankings are unchanged.`);

  const similar = new Map(ai.output.similarities.map((s) => [s.ref, s]));
  const wanted = new Set(skills.map(normalizeSkill));
  const candidates: Candidate[] = people.map((p) => ({
    accountId: p.id, active: true, emailConfirmed: true, identityApproved: true, profileComplete: true,
    availability: p.profile.availability, minBudget: p.profile.minBudget === null ? null : Number(p.profile.minBudget), skills: p.profile.skills,
    similarity: similar.get(p.id)?.profile ?? 0, skillSimilarity: similar.get(p.id)?.skills ?? {},
    hasRelevantCredential: p.evidence.some((e) => e.skills.some((s) => wanted.has(normalizeSkill(s)))), reputation: reputationScore({}),
  }));
  const ranked = rank(candidates, { ownerId: accountId, budget: brief.budget!, skills, open: true });
  const factors = ranked.slice(0, MAX_INVITATIONS).map((r) => {
    const c = candidates.find((x) => x.accountId === r.accountId)!, own = new Set(c.skills.map(normalizeSkill));
    return { ref: r.accountId, sharedSkills: skills.filter((s) => own.has(normalizeSkill(s))), availability: c.availability, hasCredential: c.hasRelevantCredential, relevance: r.relevance };
  });
  const explained = factors.length ? await execute({ functionId: "CAP-03", accountId, input: { candidates: factors } }) : null;
  const doubt = explained?.status === "NeedsHumanReview" ? "Uncertain explanation, check the Passport: " : "";
  const why = new Map(explained && explained.status !== "Failed" ? explained.output.explanations.map((e) => [e.ref, doubt + e.text]) : []);
  const lowConfidence = ai.status === "NeedsHumanReview";

  return db.$transaction(async (tx) => {
    await lock(tx, `project:${projectId}`);
    const run = (await tx.matchRun.count({ where: { projectId } })) + 1;
    const saved = await tx.matchRun.create({ data: {
      projectId, prdVersionId: version.id, run, confidence: ai.confidence, lowConfidence, aiCallId: ai.callId,
      results: { create: ranked.map((r, i) => ({ ...r, position: i + 1, explanation: why.get(r.accountId) ?? null })) },
    } });
    await audit(tx, { actorId: accountId, action: "MATCHING_COMPLETED", targetType: "MatchRun", targetId: saved.id, detail: { run, candidates: ranked.length } });
    if (!lowConfidence) await inviteTop(tx, project, saved.id);
    return { run, candidates: ranked.length, lowConfidence };
  }, { timeout: 20_000 });
}

/** The Client accepts an uncertain shortlist, which releases its priority invitations once. */
export async function confirmShortlist(accountId: string, projectId: string, runId: string) {
  const { project } = await published(accountId, projectId);
  await db.$transaction(async (tx) => {
    await lock(tx, `project:${projectId}`);
    const { count } = await tx.matchRun.updateMany({ where: { id: runId, projectId, lowConfidence: true, confirmedAt: null }, data: { confirmedAt: new Date() } });
    if (!count) throw new UserError("This shortlist does not need confirmation.");
    await inviteTop(tx, project, runId);
    await audit(tx, { actorId: accountId, action: "SHORTLIST_CONFIRMED", targetType: "MatchRun", targetId: runId });
  });
}

/** Stores the Client's decision. It is feedback, never an award. */
export async function decideCandidate(accountId: string, projectId: string, resultId: string, decision: MatchDecision) {
  const { project } = await published(accountId, projectId);
  await db.$transaction(async (tx) => {
    const r = await tx.matchResult.findFirst({ where: { id: resultId, run: { projectId } }, include: { account: { include: { freelancerProfile: true } } } });
    if (!r) throw new UserError("Candidate not found.");
    const a = r.account;
    if (decision === "Invited" && (a.status !== "Active" || a.identityStatus !== "Approved" || a.freelancerProfile?.availability === "Unavailable")) throw new UserError("This candidate is no longer eligible.");
    await tx.matchResult.update({ where: { id: r.id }, data: { decision } });
    if (decision === "Invited") await invite(tx, project, r.accountId, false);
    await audit(tx, { actorId: accountId, action: "CANDIDATE_DECIDED", targetType: "MatchResult", targetId: r.id, outcome: decision });
  });
}

/** Published projects whose latest ranking contains this Freelancer, or to which they were invited. */
export async function opportunities(accountId: string) {
  const a = await db.account.findUniqueOrThrow({ where: { id: accountId }, include: { freelancerProfile: true } });
  const f = a.freelancerProfile;
  if (a.status !== "Active" || !a.emailConfirmedAt || a.identityStatus !== "Approved" || !f?.activatedAt) return { eligible: false as const, items: [] };
  const projects = await db.project.findMany({
    where: { status: "Published", ownerId: { not: accountId }, owner: { status: "Active" }, OR: [{ invitations: { some: { accountId } } }, { matchRuns: { some: { results: { some: { accountId } } } } }] },
    include: { versions: { where: { status: "Published" } }, invitations: { where: { accountId } }, matchRuns: { orderBy: { run: "desc" }, take: 1, include: { results: { where: { accountId } } } } },
  });
  const me: Candidate = { accountId, active: true, emailConfirmed: true, identityApproved: true, profileComplete: true, availability: f.availability, minBudget: f.minBudget === null ? null : Number(f.minBudget), skills: f.skills, similarity: 0, skillSimilarity: {}, hasRelevantCredential: false, reputation: 0 };
  const items = projects.flatMap((p) => {
    const result = p.matchRuns[0]?.results[0], invitation = p.invitations[0];
    if (!p.versions[0] || (!result && !invitation)) return [];
    const { title, category, goals, budget, deadline, deliverables, skills, milestones } = readBrief(p.versions[0].brief);
    if (!isEligible(me, { ownerId: p.ownerId, budget: budget ?? 0, skills: [], open: true })) return [];
    return [{ id: p.id, title, category, goals, budget: budget ?? 0, deadline, deliverables, milestones, skills: splitList(skills), score: result?.total ?? null, explanation: result?.explanation ?? null, invited: !!invitation, creditCost: invitation?.creditExempt ? 0 : 1 }];
  });
  return { eligible: true as const, items: items.sort((x, y) => Number(y.invited) - Number(x.invited) || (y.score ?? 0) - (x.score ?? 0)) };
}
