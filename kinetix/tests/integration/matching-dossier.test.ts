import type { Worker } from "bullmq";
import type IORedis from "ioredis";
import type { Prisma } from "@/generated/prisma/client";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as decisionRoute } from "@/app/api/projects/[id]/matching/candidates/[accountId]/decision/route";
import { GET as dossierRoute } from "@/app/api/projects/[id]/matching/route";
import { POST as rerunRoute } from "@/app/api/projects/[id]/matching/runs/route";
import { ensureAiConfigSeeded } from "@/server/ai-service";
import { setBreachCheckDepsForTests } from "@/server/auth/breach-check";
import { registerAccount, signInAccount } from "@/server/auth-service";
import { closeAiQueue, getAiQueue } from "@/server/infra/ai-queue";
import { db, disconnectDb } from "@/server/infra/db";
import { createMemoryEmailTransport, setEmailTransportForTests } from "@/server/infra/email/transport";
import { createAndQueueMatchRun } from "@/server/infra/match-store";
import {
  closeCommandConnection,
  closeQueueConnection,
  createWorkerConnection,
} from "@/server/infra/redis";
import { finalizeScreeningForAiJob } from "@/server/infra/screening-store";
import {
  MatchingServiceError,
  decideMatchCandidate,
  getFreelancerMatchBreakdown,
  getTalentDossier,
  inviteMatchCandidate,
  listFreelancerInvitations,
  requestMatchRerun,
  respondToInvitation,
  retryMatchExplanation,
} from "@/server/matching-service";
import { dotProduct, l2Normalize } from "@/server/rules/embedding";
import { computeMatchTotal } from "@/server/rules/matching";
import { EMPTY_PRD_CONTENT, type PrdContent } from "@/server/rules/scoping";
import { createAiWorker } from "@/worker/ai-runtime";
import { EmbeddingSession, refreshProfileEmbeddings } from "@/worker/embedding-runtime";
import { cleanupTestRedisPrefix, getTestRedisPrefix, resetTestDatabase } from "../helpers/integration";
import { type MockAiProvider, type MockAiStep, createMockAiProvider, mockEmbeddingVector } from "../helpers/mock-ai-provider";

const CLIENT_PASSWORD = "velvet compass cedar 4419";
const emailCapture = createMemoryEmailTransport();

function prd(overrides: Partial<PrdContent> = {}): PrdContent {
  return {
    ...EMPTY_PRD_CONTENT,
    title: "Multi-branch pharmacy POS",
    category: "E-Commerce & POS",
    goals: "Offline-first POS for 6 pharmacy branches.",
    budgetPaisa: 48_000_000,
    deadline: "2027-02-15",
    deliverables: "Android POS app",
    requiredSkills: ["Kotlin", "PostgreSQL"],
    milestones: [
      { title: "All", amountPaisa: 48_000_000, dueDate: "2027-02-14", acceptanceCriteria: "UAT passes." },
    ],
    revisionAllowance: 2,
    ...overrides,
  };
}

function json(content: PrdContent): Prisma.InputJsonValue {
  return content as unknown as Prisma.InputJsonValue;
}

function cosine(a: string, b: string): number {
  return dotProduct(l2Normalize(mockEmbeddingVector(a)), l2Normalize(mockEmbeddingVector(b)));
}

function cookieHeaderValue(setCookies: readonly string[]): string {
  return setCookies
    .map((entry) => entry.split(";")[0]?.trim())
    .filter((pair): pair is string => Boolean(pair))
    .join("; ");
}

async function createClient(email = "client@example.com") {
  const reg = await registerAccount({ email, password: CLIENT_PASSWORD, displayName: "Amina Tariq", role: "Client" });
  await db.account.update({ where: { id: reg.account.id }, data: { emailVerified: true, emailConfirmedAt: new Date() } });
  await db.clientProfile.upsert({
    where: { accountId: reg.account.id },
    create: { accountId: reg.account.id, status: "Active", activatedAt: new Date() },
    update: { status: "Active", activatedAt: new Date() },
  });
  const signedIn = await signInAccount({ email, password: CLIENT_PASSWORD }, new Headers());
  return { id: reg.account.id, cookie: cookieHeaderValue(signedIn.setCookies) };
}

interface FreelancerSpec {
  id: string;
  skills: string[];
  availability?: "Available" | "Limited" | "Unavailable";
  identityStatus?: "Approved" | "Pending" | "None";
  emailVerified?: boolean;
  profileStatus?: "Active" | "Incomplete";
  minBudgetPkr?: number;
  credentialSkills?: string[];
}

async function createFreelancer(spec: FreelancerSpec): Promise<string> {
  await db.account.create({
    data: {
      id: spec.id,
      email: `${spec.id}@example.com`,
      displayName: `Freelancer ${spec.id}`,
      emailVerified: spec.emailVerified ?? true,
      identityStatus: spec.identityStatus ?? "Approved",
      activeRole: "Freelancer",
      freelancerProfile: {
        create: {
          status: spec.profileStatus ?? "Active",
          headline: `Engineer ${spec.id}`,
          description: "Synthetic demo profile.",
          skills: spec.skills,
          categories: ["E-Commerce & POS"],
          availability: spec.availability ?? "Available",
          minBudget: spec.minBudgetPkr ?? null,
        },
      },
    },
  });
  if (spec.credentialSkills) {
    await db.competenceEvidence.create({
      data: {
        accountId: spec.id,
        title: "Certified Developer",
        issuer: "Synthetic Issuer",
        skills: spec.credentialSkills,
        issueDate: new Date("2025-01-01"),
        fileName: "cert.pdf",
        fileMime: "application/pdf",
        fileSize: 10,
        storageKey: `evidence/${spec.id}`,
        status: "Approved",
      },
    });
  }
  return spec.id;
}

async function embedProfiles(mock: MockAiProvider, ids: string[]) {
  for (const id of ids) {
    const session = await EmbeddingSession.open(
      { provider: () => mock.provider },
      { accountId: id, purpose: "profile-embedding", target: { accountId: id }, jobKey: `seed-${id}` },
    );
    await refreshProfileEmbeddings(session, id);
  }
}

async function createPublishedProject(ownerId: string, content: PrdContent = prd()) {
  const project = await db.project.create({ data: { ownerId, title: content.title, draft: json(content) } });
  const version = await db.prdVersion.create({
    data: { projectId: project.id, number: 1, content: json(content), status: "Published" },
  });
  return { projectId: project.id, version };
}

async function waitFor<T>(probe: () => Promise<T>, predicate: (v: T) => boolean, timeoutMs = 15_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last = await probe();
  while (!predicate(last)) {
    if (Date.now() > deadline) throw new Error(`Timed out; last=${JSON.stringify(last)}`);
    await new Promise((r) => setTimeout(r, 40));
    last = await probe();
  }
  return last;
}

async function waitForSettledRun(runId: string) {
  return waitFor(
    () => db.matchRun.findUnique({ where: { id: runId } }),
    (r) =>
      (r?.status === "Completed" && r.explanationStatus !== "Pending") || r?.status === "Failed",
  );
}

function cap03Output(refs: string[], confidence = 0.92): MockAiStep {
  return {
    kind: "ok",
    output: {
      explanations: refs.map((ref) => ({ ref, rationale: `${ref} matches the required skills.` })),
      confidence,
    },
  };
}

describe("AG-02 matching, CAP-03 and Talent Dossier (Ticket #18)", () => {
  const workers: Worker[] = [];
  const conns: IORedis[] = [];

  async function startWorker(provider: (() => MockAiProvider["provider"] | null) | MockAiProvider) {
    const connection = createWorkerConnection();
    const publisher = createWorkerConnection();
    conns.push(connection, publisher);
    const factory = typeof provider === "function" ? provider : () => provider.provider;
    const worker = createAiWorker({ connection, publisher, prefix: getTestRedisPrefix(), provider: factory, attemptTimeoutMs: 5_000 });
    worker.on("error", () => {});
    workers.push(worker);
    await worker.waitUntilReady();
    return worker;
  }

  async function stopWorkers() {
    while (workers.length) await workers.pop()!.close(true);
    while (conns.length) await conns.pop()!.quit().catch(() => {});
  }

  beforeEach(async () => {
    await resetTestDatabase();
    await cleanupTestRedisPrefix();
    emailCapture.clear();
    setEmailTransportForTests(emailCapture);
    setBreachCheckDepsForTests({
      fetchImpl: (async () => new Response("", { status: 200 })) as typeof fetch,
      onLog: () => {},
    });
    await ensureAiConfigSeeded();
  });

  afterEach(async () => {
    await stopWorkers();
    setEmailTransportForTests(null);
    setBreachCheckDepsForTests(null);
    await cleanupTestRedisPrefix();
  });

  afterAll(async () => {
    await closeAiQueue();
    await closeCommandConnection();
    await closeQueueConnection();
    await disconnectDb();
  });

  it("queues a versioned MatchRun on publication and ranks the eligible set by the exact R14 formula", async () => {
    const client = await createClient();
    // Eligible candidates.
    const ids = [
      await createFreelancer({ id: "fl-a", skills: ["Kotlin", "PostgreSQL"], credentialSkills: ["postgresql"] }),
      await createFreelancer({ id: "fl-b", skills: ["Kotlin", "PostgreSQL database"], availability: "Limited" }),
      await createFreelancer({ id: "fl-c", skills: ["kotlin", "postgresql"] }),
      await createFreelancer({ id: "fl-d", skills: ["Kotlin Android", "PostgreSQL"] }),
      await createFreelancer({ id: "fl-e", skills: ["Kotlin", "PostgreSQL admin"] }),
      await createFreelancer({ id: "fl-f", skills: ["Kotlin Android", "PostgreSQL database"], availability: "Limited" }),
    ];
    // FR-079 exclusions (all with matching skills, so only eligibility removes them).
    const excluded = [
      await createFreelancer({ id: "x-unconfirmed", skills: ["Kotlin", "PostgreSQL"], emailVerified: false }),
      await createFreelancer({ id: "x-identity", skills: ["Kotlin", "PostgreSQL"], identityStatus: "Pending" }),
      await createFreelancer({ id: "x-incomplete", skills: ["Kotlin", "PostgreSQL"], profileStatus: "Incomplete" }),
      await createFreelancer({ id: "x-unavailable", skills: ["Kotlin", "PostgreSQL"], availability: "Unavailable" }),
      await createFreelancer({ id: "x-budget", skills: ["Kotlin", "PostgreSQL"], minBudgetPkr: 480_001 }),
      await createFreelancer({ id: "x-skills", skills: ["Figma", "Branding"] }),
    ];
    const mock = createMockAiProvider([cap03Output(["C1", "C2", "C3", "C4", "C5", "C6"])]);
    await embedProfiles(mock, [...ids, ...excluded]);

    // Publish through the real CAP-07 settlement path.
    const content = prd();
    const project = await db.project.create({ data: { ownerId: client.id, title: content.title, draft: json(content) } });
    const version = await db.prdVersion.create({ data: { projectId: project.id, number: 1, content: json(content) } });
    const cap07Config = await db.aiConfigVersion.findFirstOrThrow({ where: { functionId: "CAP-07" } });
    await db.aiJob.create({
      data: {
        id: "cap07-job",
        accountId: client.id,
        functionId: "CAP-07",
        idempotencyKey: "k",
        input: {},
        configVersionId: cap07Config.id,
        status: "Completed",
        result: { riskScore: 10, confidence: 0.95, reasonCategories: [], summary: "Clean." },
        deadlineAt: new Date(Date.now() + 60_000),
      },
    });
    await db.prdScreening.create({
      data: { projectId: project.id, prdVersionId: version.id, prdVersionNumber: 1, aiJobId: "cap07-job" },
    });
    const screening = await finalizeScreeningForAiJob("cap07-job");
    expect(screening?.outcome).toBe("Clear");

    const queued = await db.matchRun.findMany({ where: { projectId: project.id } });
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({ trigger: "Publication", runNumber: 1, prdVersionNumber: 1, status: "Queued" });
    // Idempotent: settling again never queues a second publication run.
    await finalizeScreeningForAiJob("cap07-job");
    expect(await db.matchRun.count({ where: { projectId: project.id } })).toBe(1);

    await startWorker(mock);
    const run = await waitForSettledRun(queued[0]!.id);
    expect(run).toMatchObject({ status: "Completed", candidateCount: 6, eligibleCount: 7, poolCount: 12, invitedCount: 5 });
    expect(run?.exclusions).toEqual({
      EMAIL_UNCONFIRMED: 1,
      IDENTITY_NOT_APPROVED: 1,
      PROFILE_INCOMPLETE: 1,
      UNAVAILABLE: 1,
      MIN_BUDGET_ABOVE_PROJECT: 1,
      SKILL_GATE: 1,
    });

    const candidates = await db.matchCandidate.findMany({ where: { matchRunId: run!.id }, orderBy: { rank: "asc" } });
    const expected = (id: string, rel: number[], verification: number, availability: number) => {
      const relevance = Math.round(((rel.reduce((a, b) => a + b, 0) / rel.length) * 100) * 1e4) / 1e4;
      return { id, relevance, total: computeMatchTotal({ relevance, verification, reputation: 50, availability, budgetFit: 100 }) };
    };
    const want = [
      expected("fl-a", [1, 1], 100, 100),
      expected("fl-b", [1, cosine("postgresql", "postgresql database")], 50, 50),
      expected("fl-c", [1, 1], 50, 100),
      expected("fl-d", [cosine("kotlin", "kotlin android"), 1], 50, 100),
      expected("fl-e", [1, cosine("postgresql", "postgresql admin")], 50, 100),
      expected("fl-f", [cosine("kotlin", "kotlin android"), cosine("postgresql", "postgresql database")], 50, 50),
    ].sort((x, y) => y.total - x.total || y.relevance - x.relevance || (x.id < y.id ? -1 : 1));
    expect(candidates.map((c) => c.accountId)).toEqual(want.map((w) => w.id));
    for (const [i, c] of candidates.entries()) {
      expect(c.rank).toBe(i + 1);
      expect(c.total).toBeCloseTo(want[i]!.total, 6);
      expect(c.relevance).toBeCloseTo(want[i]!.relevance, 6);
      expect(c.reputationIsDefault).toBe(true);
      expect(c.budgetFitIsDefault).toBe(true);
      expect(c.total).toBeGreaterThanOrEqual(50);
    }
    expect(candidates.find((c) => c.accountId === "fl-a")).toMatchObject({ verification: 100, relevantCredentialCount: 1 });

    // Top 5 credit-exempt priority invitations; rank 6 is not invited.
    const invitations = await db.priorityInvitation.findMany({ orderBy: { rank: "asc" } });
    expect(invitations.map((i) => i.accountId)).toEqual(candidates.slice(0, 5).map((c) => c.accountId));
    expect(invitations.every((i) => i.kind === "Priority" && i.creditExempt && i.status === "Sent")).toBe(true);
    const invitationEmails = emailCapture.sent.filter((m) => m.subject.startsWith("Priority invitation"));
    expect(invitationEmails.map((m) => m.to).sort()).toEqual(invitations.map((i) => `${i.accountId}@example.com`).sort());
    expect(await db.notification.count({ where: { title: "Priority invitation" } })).toBe(5);

    // CAP-03 wrote rationales without touching any score.
    expect(run?.explanationStatus).toBe("Completed");
    const explained = await db.matchCandidate.findMany({ where: { matchRunId: run!.id }, orderBy: { rank: "asc" } });
    expect(explained.map((c) => c.explanation)).toEqual(candidates.map((c) => `C${c.rank} matches the required skills.`));
    expect(explained.map((c) => c.total)).toEqual(candidates.map((c) => c.total));
    const cap03Job = await db.aiJob.findUniqueOrThrow({ where: { id: run!.explanationJobId! } });
    expect(JSON.stringify(cap03Job.input)).not.toContain("@example.com");

    // Dossier DTO: five factor bars with honest defaults.
    const dossier = await getTalentDossier(client.id, project.id);
    expect(dossier.displayedRun?.runNumber).toBe(1);
    expect(dossier.displayedRunPriorityInvites).toBe(5);
    const top = dossier.candidates[0]!;
    expect(top.factors.map((f) => [f.key, f.weight])).toEqual([
      ["relevance", 0.5],
      ["verification", 0.15],
      ["reputation", 0.15],
      ["availability", 0.1],
      ["budgetFit", 0.1],
    ]);
    expect(top.factors.find((f) => f.key === "reputation")).toMatchObject({ isDefault: true, score: 50 });
    expect(top.factors.find((f) => f.key === "budgetFit")).toMatchObject({ isDefault: true, score: 100 });
    expect(top.invitation).toMatchObject({ kind: "Priority", creditExempt: true });

    expect(await db.auditEvent.count({ where: { action: "MATCH_RUN_COMPLETED" } })).toBe(1);
  }, 60_000);

  it("re-runs create a new versioned run that never withdraws sent invitations or re-invites rejected candidates", async () => {
    const client = await createClient();
    for (const n of [1, 2, 3, 4, 5, 6]) {
      await createFreelancer({ id: `fl-${n}`, skills: n <= 5 ? ["Kotlin", "PostgreSQL"] : ["Kotlin", "PostgreSQL database"] });
    }
    const mock = createMockAiProvider([cap03Output(["C1"])]);
    await embedProfiles(mock, ["fl-1", "fl-2", "fl-3", "fl-4", "fl-5", "fl-6"]);
    const { projectId, version } = await createPublishedProject(client.id);
    await startWorker(mock);

    const first = await createAndQueueMatchRun({ projectId, prdVersionId: version.id, prdVersionNumber: 1, trigger: "Publication" });
    await waitForSettledRun(first.run.id);
    const firstInvites = await db.priorityInvitation.findMany({ orderBy: { rank: "asc" } });
    expect(firstInvites.map((i) => i.accountId)).toEqual(["fl-1", "fl-2", "fl-3", "fl-4", "fl-5"]);
    await respondToInvitation("fl-1", firstInvites[0]!.id, { response: "acknowledge" });

    // The Client rejects rank 6, who then becomes the strongest candidate.
    await decideMatchCandidate(client.id, projectId, "fl-6", { decision: "reject", feedback: "Not the right fit." });
    await db.freelancerProfile.update({ where: { accountId: "fl-6" }, data: { skills: ["Kotlin", "PostgreSQL"] } });
    await db.competenceEvidence.create({
      data: {
        accountId: "fl-6", title: "Cert", issuer: "Issuer", skills: ["Kotlin"], issueDate: new Date("2025-01-01"),
        fileName: "c.pdf", fileMime: "application/pdf", fileSize: 1, storageKey: "evidence/fl-6", status: "Approved",
      },
    });
    // A newcomer also enters the top 5.
    await createFreelancer({ id: "fl-0", skills: ["Kotlin", "PostgreSQL"], credentialSkills: ["kotlin"] });

    const rerun = await requestMatchRerun(client.id, projectId);
    expect(rerun.deduplicated).toBe(false);
    expect(rerun.run).toMatchObject({ runNumber: 2, trigger: "Rerun", status: "Queued" });
    const again = await requestMatchRerun(client.id, projectId);
    expect(again.deduplicated).toBe(true);
    expect(again.run.id).toBe(rerun.run.id);

    const second = await waitForSettledRun(rerun.run.id);
    expect(second?.status).toBe("Completed");
    const ranked = await db.matchCandidate.findMany({ where: { matchRunId: rerun.run.id }, orderBy: { rank: "asc" } });
    expect(ranked.slice(0, 2).map((c) => c.accountId)).toEqual(["fl-0", "fl-6"]);

    const invitations = await db.priorityInvitation.findMany();
    // Run-1 invitations are untouched (status, run and rank preserved).
    for (const original of firstInvites) {
      const now = invitations.find((i) => i.id === original.id)!;
      expect(now.matchRunId).toBe(first.run.id);
      expect(now.rank).toBe(original.rank);
    }
    expect(invitations.find((i) => i.accountId === "fl-1")?.status).toBe("Acknowledged");
    // Newcomer invited by run 2; the rejected candidate never.
    expect(invitations.find((i) => i.accountId === "fl-0")).toMatchObject({ matchRunId: rerun.run.id, kind: "Priority" });
    expect(invitations.find((i) => i.accountId === "fl-6")).toBeUndefined();
    expect(second?.invitedCount).toBe(1);

    const dossier = await getTalentDossier(client.id, projectId);
    expect(dossier.runs.map((r) => r.runNumber)).toEqual([2, 1]);
    expect(dossier.candidates.find((c) => c.accountId === "fl-6")?.decision).toBe("Rejected");
  }, 60_000);

  it("lets the Client shortlist, reject and invite more with feedback without awarding anything", async () => {
    const client = await createClient();
    const other = await createClient("other@example.com");
    for (const n of [1, 2, 3, 4, 5, 6, 7]) await createFreelancer({ id: `fl-${n}`, skills: ["Kotlin", "PostgreSQL"] });
    const mock = createMockAiProvider([cap03Output(["C1"])]);
    const { projectId, version } = await createPublishedProject(client.id);
    await startWorker(mock);
    const queued = await createAndQueueMatchRun({ projectId, prdVersionId: version.id, prdVersionNumber: 1, trigger: "Publication" });
    await waitForSettledRun(queued.run.id);

    // Non-owners never see or act on the Dossier.
    await expect(getTalentDossier(other.id, projectId)).rejects.toMatchObject({ code: "PROJECT_NOT_FOUND" });
    await expect(inviteMatchCandidate(other.id, projectId, "fl-6", {})).rejects.toMatchObject({ code: "PROJECT_NOT_FOUND" });

    await decideMatchCandidate(client.id, projectId, "fl-6", { decision: "shortlist", feedback: "Strong Kotlin portfolio." });
    const invitation = await inviteMatchCandidate(client.id, projectId, "fl-6", { feedback: "Please review the PRD." });
    expect(invitation).toMatchObject({ kind: "Manual", creditExempt: false, status: "Sent", rank: 6 });
    await expect(inviteMatchCandidate(client.id, projectId, "fl-6", {})).rejects.toMatchObject({ code: "ALREADY_INVITED" });
    expect(emailCapture.sent.some((m) => m.to === "fl-6@example.com" && m.subject.includes("invited"))).toBe(true);

    await decideMatchCandidate(client.id, projectId, "fl-7", { decision: "reject", feedback: "Budget mismatch." });
    await expect(inviteMatchCandidate(client.id, projectId, "fl-7", {})).rejects.toMatchObject({ code: "CANDIDATE_REJECTED" });
    await expect(inviteMatchCandidate(client.id, projectId, "nobody", {})).rejects.toMatchObject({ code: "CANDIDATE_NOT_FOUND" });
    await expect(
      decideMatchCandidate(client.id, projectId, "fl-7", { decision: "hire" }),
    ).rejects.toBeInstanceOf(MatchingServiceError);

    const feedback = await db.matchFeedback.findMany({ orderBy: { createdAt: "asc" } });
    expect(feedback.map((f) => [f.accountId, f.action, f.feedback])).toEqual([
      ["fl-6", "Shortlisted", "Strong Kotlin portfolio."],
      ["fl-6", "Invited", "Please review the PRD."],
      ["fl-7", "Rejected", "Budget mismatch."],
    ]);
    // Rejecting an invited candidate never withdraws their invitation.
    await decideMatchCandidate(client.id, projectId, "fl-1", { decision: "reject" });
    expect((await db.priorityInvitation.findFirstOrThrow({ where: { accountId: "fl-1" } })).status).toBe("Sent");

    // API seam: owner-scoped GET and decision POST through the session cookie.
    const res = await dossierRoute(
      new Request(`http://localhost/api/projects/${projectId}/matching`, { headers: { cookie: client.cookie } }),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { candidates: Array<{ accountId: string; decision: string | null }> };
    expect(body.candidates.find((c) => c.accountId === "fl-7")?.decision).toBe("Rejected");
    const forbidden = await dossierRoute(
      new Request(`http://localhost/api/projects/${projectId}/matching`, { headers: { cookie: other.cookie } }),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect(forbidden.status).toBe(404);
    const decided = await decisionRoute(
      new Request(`http://localhost/api/projects/${projectId}/matching/candidates/fl-2/decision`, {
        method: "POST",
        headers: { cookie: client.cookie, "content-type": "application/json" },
        body: JSON.stringify({ decision: "shortlist" }),
      }),
      { params: Promise.resolve({ id: projectId, accountId: "fl-2" }) },
    );
    expect(decided.status).toBe(200);
    const rerun = await rerunRoute(
      new Request(`http://localhost/api/projects/${projectId}/matching/runs`, { method: "POST", headers: { cookie: client.cookie } }),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect(rerun.status).toBe(202);
  }, 60_000);

  it("degrades gracefully when CAP-03 fails and lets the Client retry the explanation", async () => {
    const client = await createClient();
    await createFreelancer({ id: "fl-1", skills: ["Kotlin", "PostgreSQL"] });
    const failing = createMockAiProvider([{ kind: "safety" }]);
    const { projectId, version } = await createPublishedProject(client.id);
    await startWorker(failing);
    const queued = await createAndQueueMatchRun({ projectId, prdVersionId: version.id, prdVersionNumber: 1, trigger: "Publication" });
    const run = await waitForSettledRun(queued.run.id);
    expect(run).toMatchObject({ status: "Completed", candidateCount: 1, explanationStatus: "Failed", explanationErrorCode: "SAFETY_BLOCKED" });
    const dossier = await getTalentDossier(client.id, projectId);
    expect(dossier.candidates[0]).toMatchObject({ accountId: "fl-1", explanation: null });
    expect(dossier.candidates[0]!.total).toBe(computeMatchTotal({ relevance: 100, verification: 50, reputation: 50, availability: 100, budgetFit: 100 }));

    await stopWorkers();
    await startWorker(createMockAiProvider([cap03Output(["C1"])]));
    const retried = await retryMatchExplanation(client.id, projectId, run!.id);
    expect(retried.jobId).not.toBe(run!.explanationJobId);
    const settled = await waitForSettledRun(run!.id);
    expect(settled?.explanationStatus).toBe("Completed");
    expect((await getTalentDossier(client.id, projectId)).candidates[0]?.explanation).toBe("C1 matches the required skills.");
    await expect(retryMatchExplanation(client.id, projectId, run!.id)).rejects.toMatchObject({ code: "EXPLANATION_NOT_RETRYABLE" });
  }, 60_000);

  it("needs no AI for exact skill matches and fails honestly when semantic vectors are unavailable", async () => {
    const client = await createClient();
    await createFreelancer({ id: "fl-exact", skills: ["Kotlin", "PostgreSQL"] });
    const { projectId, version } = await createPublishedProject(client.id);
    await startWorker(() => null);

    const exact = await createAndQueueMatchRun({ projectId, prdVersionId: version.id, prdVersionNumber: 1, trigger: "Publication" });
    const done = await waitForSettledRun(exact.run.id);
    expect(done).toMatchObject({ status: "Completed", candidateCount: 1, embeddingModel: null, explanationStatus: "Failed" });

    await createFreelancer({ id: "fl-semantic", skills: ["Kotlin", "PostgreSQL database"] });
    const rerun = await requestMatchRerun(client.id, projectId);
    const failed = await waitForSettledRun(rerun.run.id);
    expect(failed).toMatchObject({ status: "Failed", errorCode: "AI_UNAVAILABLE" });
    const dossier = await getTalentDossier(client.id, projectId);
    expect(dossier.latestRun?.status).toBe("Failed");
    expect(dossier.displayedRun?.runNumber).toBe(1);
    expect(dossier.canRerun).toBe(true);
  }, 60_000);

  it("gives Freelancers their invitations, a one-time response and their own breakdown only", async () => {
    const client = await createClient();
    await createFreelancer({ id: "fl-1", skills: ["Kotlin", "PostgreSQL"] });
    await createFreelancer({ id: "fl-2", skills: ["Kotlin", "PostgreSQL"] });
    await createFreelancer({ id: "fl-out", skills: ["Figma"] });
    const { projectId, version } = await createPublishedProject(client.id);
    await startWorker(createMockAiProvider([cap03Output(["C1", "C2"])], {}));
    const queued = await createAndQueueMatchRun({ projectId, prdVersionId: version.id, prdVersionNumber: 1, trigger: "Publication" });
    await waitForSettledRun(queued.run.id);

    const mine = await listFreelancerInvitations("fl-2");
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ projectId, projectTitle: "Multi-branch pharmacy POS", kind: "Priority", creditExempt: true });
    await expect(respondToInvitation("fl-1", mine[0]!.id, { response: "acknowledge" })).rejects.toMatchObject({ code: "INVITATION_NOT_FOUND" });
    const declined = await respondToInvitation("fl-2", mine[0]!.id, { response: "decline", reason: "Fully booked." });
    expect(declined).toMatchObject({ status: "Declined", declineReason: "Fully booked." });
    await expect(respondToInvitation("fl-2", mine[0]!.id, { response: "acknowledge" })).rejects.toMatchObject({
      code: "INVITATION_ALREADY_ANSWERED",
    });

    const breakdown = await getFreelancerMatchBreakdown("fl-2", projectId);
    expect(breakdown?.factors).toHaveLength(5);
    expect(breakdown?.matchRunNumber).toBe(1);
    expect(await getFreelancerMatchBreakdown("fl-out", projectId)).toBeNull();
    expect(await getAiQueue().getJobCounts("failed")).toMatchObject({ failed: 0 });
  }, 60_000);
});
