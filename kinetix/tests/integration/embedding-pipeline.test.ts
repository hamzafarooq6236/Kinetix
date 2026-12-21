import type { Worker } from "bullmq";
import type IORedis from "ioredis";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { createAdminAccount } from "@/server/admin-service";
import { ensureAiConfigSeeded } from "@/server/ai-service";
import { setBreachCheckDepsForTests } from "@/server/auth/breach-check";
import { registerAccount } from "@/server/auth-service";
import {
  getProfileEmbeddingStatus,
  requestPrdEmbeddingRefresh,
  requestProfileEmbeddingRefresh,
} from "@/server/embedding-service";
import { closeAiQueue, getAiQueue } from "@/server/infra/ai-queue";
import { db, disconnectDb } from "@/server/infra/db";
import {
  createMemoryEmailTransport,
  setEmailTransportForTests,
} from "@/server/infra/email/transport";
import { getEnv } from "@/server/infra/env";
import {
  closeCommandConnection,
  closeQueueConnection,
  createWorkerConnection,
} from "@/server/infra/redis";
import * as vectors from "@/server/infra/vector-repository";
import { saveOnboardingDraft } from "@/server/onboarding-service";
import { decideCompetenceEvidence } from "@/server/verification-service";
import { utcMonthKey } from "@/server/rules/ai";
import {
  EmbeddingRuleError,
  buildProfileEmbeddingText,
  computeTextHash,
  dotProduct,
  l2Normalize,
} from "@/server/rules/embedding";
import { createAiWorker } from "@/worker/ai-runtime";
import { EmbeddingSession, embedQueryText, ensureSkillEmbeddings } from "@/worker/embedding-runtime";
import {
  cleanupTestRedisPrefix,
  getTestRedisPrefix,
  resetTestDatabase,
} from "../helpers/integration";
import {
  type MockAiProvider,
  type MockEmbedStep,
  createMockAiProvider,
  mockEmbeddingVector,
} from "../helpers/mock-ai-provider";

const PASSWORD = "saffron harbor lantern 7781";

const REACT_PROFILE = {
  headline: "Full-stack React developer",
  description: "I build React and Node.js web apps for Lahore SMEs.",
  skills: ["React", "Node.js", "PostgreSQL"],
  categories: ["Web Development"],
};

const DESIGN_PROFILE = {
  headline: "Brand and UI designer",
  description: "Logo, brand identity and Figma UI design for startups.",
  skills: ["Figma", "Branding", "React"],
  categories: ["Design"],
};

function norm(vector: number[]): number {
  return Math.sqrt(dotProduct(vector, vector));
}

async function registerFreelancer(email: string, displayName = "Bilal Ahmed"): Promise<string> {
  const reg = await registerAccount({ email, password: PASSWORD, displayName, role: "Freelancer" });
  return reg.account.id;
}

async function waitForQueueIdle(timeoutMs = 15_000): Promise<void> {
  const queue = getAiQueue();
  const start = Date.now();
  for (;;) {
    const counts = await queue.getJobCounts("waiting", "active", "delayed", "prioritized");
    if (Object.values(counts).every((n) => n === 0)) return;
    if (Date.now() - start > timeoutMs) throw new Error(`AI queue not idle: ${JSON.stringify(counts)}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

async function embeddingJobs() {
  return db.aiJob.findMany({ where: { functionId: "AG-02" }, orderBy: { createdAt: "asc" } });
}

describe("Embedding pipeline (Ticket #17 / Module 3)", () => {
  const emailCapture = createMemoryEmailTransport();
  let worker: Worker | null = null;
  let workerConnections: IORedis[] = [];
  let mock: MockAiProvider;

  function startWorker(provider: MockAiProvider | null = mock) {
    const connection = createWorkerConnection();
    const publisher = createWorkerConnection();
    workerConnections = [connection, publisher];
    worker = createAiWorker({
      connection,
      publisher,
      prefix: getTestRedisPrefix(),
      provider: () => provider?.provider ?? null,
    });
    worker.on("error", () => {});
    return worker;
  }

  async function stopWorker() {
    if (worker) await worker.close(true);
    worker = null;
    for (const conn of workerConnections) await conn.quit().catch(() => conn.disconnect());
    workerConnections = [];
  }

  function useMock(embedScript?: MockEmbedStep[]) {
    mock = createMockAiProvider(undefined, { embedScript });
    return mock;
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
    useMock();
  });

  afterEach(async () => {
    await stopWorker();
    setEmailTransportForTests(null);
    setBreachCheckDepsForTests(null);
  });

  afterAll(async () => {
    await cleanupTestRedisPrefix();
    await closeAiQueue();
    await closeCommandConnection();
    await closeQueueConnection();
    await disconnectDb();
  });

  it("enqueues a refresh when a Freelancer saves their profile without blocking the save", async () => {
    const accountId = await registerFreelancer("bilal.queue@kinetix.pk");

    const started = Date.now();
    await saveOnboardingDraft(accountId, "Freelancer", REACT_PROFILE);
    expect(Date.now() - started).toBeLessThan(2_000);

    const waiting = await getAiQueue().getJobs(["waiting"]);
    expect(waiting.map((j) => [j.name, j.data])).toContainEqual(["embed-profile", { kind: "profile", accountId }]);
    // Nothing was embedded synchronously.
    expect(mock.embedCalls).toHaveLength(0);
    expect(await vectors.getProfileEmbeddingMeta(accountId)).toBeNull();

    // A burst of edits collapses into one pending refresh for the account.
    await saveOnboardingDraft(accountId, "Freelancer", { headline: "Senior React developer" });
    const pending = (await getAiQueue().getJobs(["waiting"])).filter((j) => j.name === "embed-profile");
    expect(pending).toHaveLength(1);
  });

  it("stores L2-normalised 1536-dim per-skill and holistic vectors with task types, recording AG-02 token usage", async () => {
    const accountId = await registerFreelancer("bilal.vectors@kinetix.pk");
    await saveOnboardingDraft(accountId, "Freelancer", REACT_PROFILE);
    startWorker();
    await waitForQueueIdle();

    const model = getEnv().AI_EMBEDDING_MODEL;
    expect(model).toBe("gemini-embedding-001");

    // Two provider calls: the 3 skill cache misses, then the holistic profile text.
    expect(mock.embedCalls).toHaveLength(2);
    expect(mock.embedCalls[0]?.values).toEqual(["react", "node.js", "postgresql"]);
    for (const call of mock.embedCalls) {
      expect(call.model).toBe(model);
      expect(call.taskType).toBe("SEMANTIC_SIMILARITY");
      expect(call.outputDimensionality).toBe(1536);
    }

    const text = buildProfileEmbeddingText({ ...REACT_PROFILE, certificates: [] });
    expect(mock.embedCalls[1]?.values).toEqual([text]);

    const profileVector = await vectors.getProfileVector(accountId, model);
    expect(profileVector).toHaveLength(1536);
    expect(norm(profileVector!)).toBeCloseTo(1, 5);
    // The mock returns ×3-scaled vectors: what is stored is exactly the L2-normalised version.
    const expected = l2Normalize(mockEmbeddingVector(text));
    expect(dotProduct(profileVector!, expected)).toBeCloseTo(1, 5);

    const skillVectors = await vectors.getSkillVectors([computeTextHash("react")], model);
    expect(norm(skillVectors.get(computeTextHash("react"))!)).toBeCloseTo(1, 5);

    const status = await getProfileEmbeddingStatus(accountId);
    expect(status).toMatchObject({ hasProfileVector: true, model, textHash: computeTextHash(text) });
    expect(status.skills.map((s) => s.skill)).toEqual(["node.js", "postgresql", "react"]);

    const jobs = await embeddingJobs();
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ accountId, status: "Completed", provider: "mock", model });
    const usage = await db.aiTokenUsage.findMany({ where: { jobId: jobs[0]!.id } });
    expect(usage).toHaveLength(2);
    expect(usage.every((u) => u.model === model && u.periodMonth === utcMonthKey(new Date()))).toBe(true);
    expect(usage.reduce((sum, u) => sum + u.totalTokens, 0)).toBeGreaterThan(0);
  });

  it("caches per-skill vectors by text hash and model, and never re-embeds unchanged text", async () => {
    const bilal = await registerFreelancer("bilal.cache@kinetix.pk");
    const sana = await registerFreelancer("sana.cache@kinetix.pk", "Sana Malik");
    startWorker();

    await saveOnboardingDraft(bilal, "Freelancer", REACT_PROFILE);
    await waitForQueueIdle();
    const callsAfterFirst = mock.embedCalls.length;

    // Sana shares "React": only her two new skills hit the provider.
    await saveOnboardingDraft(sana, "Freelancer", DESIGN_PROFILE);
    await waitForQueueIdle();
    const sanaCalls = mock.embedCalls.slice(callsAfterFirst);
    expect(sanaCalls[0]?.values).toEqual(["figma", "branding"]);
    expect(await db.skillEmbedding.count()).toBe(5);

    // Re-saving the same profile with reordered, re-cased skills costs nothing.
    const before = mock.embedCalls.length;
    const jobsBefore = (await embeddingJobs()).length;
    await saveOnboardingDraft(bilal, "Freelancer", { ...REACT_PROFILE, skills: ["postgresql", "NODE.JS", "react"] });
    await waitForQueueIdle();
    expect(mock.embedCalls.length).toBe(before);
    expect((await embeddingJobs()).length).toBe(jobsBefore);

    // Changing only the description re-embeds the holistic vector, not the skills.
    await saveOnboardingDraft(bilal, "Freelancer", { description: "React Native mobile apps too." });
    await waitForQueueIdle();
    const changed = mock.embedCalls.slice(before);
    expect(changed).toHaveLength(1);
    expect(changed[0]?.values[0]).toContain("React Native mobile apps too.");

    // Removing a skill drops its link without touching the shared cache.
    await saveOnboardingDraft(bilal, "Freelancer", { skills: ["React"] });
    await waitForQueueIdle();
    expect((await vectors.listProfileSkillLinks(bilal)).map((l) => l.skill)).toEqual(["react"]);
    expect(await db.skillEmbedding.count()).toBe(5);
  });

  it("re-embeds everything when the active AG-02 model changes (cache miss on textHash + model)", async () => {
    const accountId = await registerFreelancer("bilal.model@kinetix.pk");
    startWorker();
    await saveOnboardingDraft(accountId, "Freelancer", REACT_PROFILE);
    await waitForQueueIdle();
    const before = mock.embedCalls.length;

    await db.aiConfigVersion.create({
      data: {
        functionId: "AG-02",
        version: 2,
        model: "gemini-embedding-2",
        instructions: "Embed skills, profiles and PRDs for semantic matching.",
        threshold: 0.8,
        reason: "Model upgrade test",
      },
    });
    await requestProfileEmbeddingRefresh(accountId);
    await waitForQueueIdle();

    const after = mock.embedCalls.slice(before);
    expect(after.map((c) => c.model)).toEqual(["gemini-embedding-2", "gemini-embedding-2"]);
    expect(after[0]?.values).toEqual(["react", "node.js", "postgresql"]);
    expect(await vectors.getProfileVector(accountId, "gemini-embedding-2")).toHaveLength(1536);
    expect(await vectors.getProfileVector(accountId, "gemini-embedding-001")).toBeNull();
    expect(await db.skillEmbedding.count()).toBe(6);
  });

  it("refreshes the holistic vector when an Admin approves a certificate", async () => {
    const accountId = await registerFreelancer("bilal.cert@kinetix.pk");
    startWorker();
    await saveOnboardingDraft(accountId, "Freelancer", REACT_PROFILE);
    await waitForQueueIdle();

    const admin = await createAdminAccount({
      email: "embed.admin@kinetix.pk",
      password: "quiet meadow copper 4410",
      displayName: "Tariq Admin",
    });
    const evidence = await db.competenceEvidence.create({
      data: {
        accountId,
        title: "AWS Certified Developer",
        issuer: "Amazon Web Services",
        skills: ["AWS"],
        issueDate: new Date("2026-01-10"),
        fileName: "aws.pdf",
        fileMime: "application/pdf",
        fileSize: 1024,
        storageKey: `evidence/${accountId}/aws.pdf`,
      },
    });

    const before = mock.embedCalls.length;
    await decideCompetenceEvidence({
      adminId: admin.account.id,
      evidenceId: evidence.id,
      decision: "Approved",
      reason: "Certificate verified against the issuer registry.",
    });
    await waitForQueueIdle();

    const calls = mock.embedCalls.slice(before);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.values[0]).toContain("Certificates: AWS Certified Developer (Amazon Web Services)");
    const status = await getProfileEmbeddingStatus(accountId);
    expect(status.textHash).toBe(computeTextHash(calls[0]!.values[0]!));
  });

  it("stores published-PRD vectors per project, skips unchanged text and never lets an older version win", async () => {
    const owner = await registerAccount({
      email: "ayesha.prd@kinetix.pk",
      password: PASSWORD,
      displayName: "Ayesha Khan",
      role: "Client",
    });
    startWorker();
    const model = getEnv().AI_EMBEDDING_MODEL;
    const base = {
      projectId: "proj_bakery",
      ownerAccountId: owner.account.id,
      text: "Bakery ordering website with React frontend and online payments.",
      skills: ["React", "Stripe"],
    };

    await requestPrdEmbeddingRefresh({ ...base, prdVersionId: "prdv_2", prdVersionNumber: 2 });
    await waitForQueueIdle();
    expect(await vectors.getProjectEmbeddingMeta("proj_bakery")).toMatchObject({
      prdVersionId: "prdv_2",
      prdVersionNumber: 2,
      textHash: computeTextHash(base.text),
      model,
    });
    expect(norm((await vectors.getProjectVector("proj_bakery", model))!)).toBeCloseTo(1, 5);
    expect(mock.embedCalls.map((c) => c.values)).toEqual([["react", "stripe"], [base.text]]);
    const prdJob = (await embeddingJobs())[0];
    expect(prdJob).toMatchObject({ accountId: owner.account.id, status: "Completed" });

    // Same text in a newer version: pointer moves, no provider call.
    const before = mock.embedCalls.length;
    await requestPrdEmbeddingRefresh({ ...base, prdVersionId: "prdv_3", prdVersionNumber: 3 });
    await waitForQueueIdle();
    expect(mock.embedCalls.length).toBe(before);
    expect((await vectors.getProjectEmbeddingMeta("proj_bakery"))?.prdVersionId).toBe("prdv_3");

    // A late refresh for an older version never overwrites the newer vector.
    await requestPrdEmbeddingRefresh({ ...base, text: "Old bakery draft", prdVersionId: "prdv_1", prdVersionNumber: 1 });
    await waitForQueueIdle();
    expect(await vectors.getProjectEmbeddingMeta("proj_bakery")).toMatchObject({
      prdVersionId: "prdv_3",
      textHash: computeTextHash(base.text),
    });
  });

  it("exposes exact cosine search over profiles and per-skill similarity for matching", async () => {
    const bilal = await registerFreelancer("bilal.search@kinetix.pk");
    const sana = await registerFreelancer("sana.search@kinetix.pk", "Sana Malik");
    startWorker();
    await saveOnboardingDraft(bilal, "Freelancer", REACT_PROFILE);
    await saveOnboardingDraft(sana, "Freelancer", DESIGN_PROFILE);
    await waitForQueueIdle();
    await stopWorker();

    const session = await EmbeddingSession.open(
      { provider: () => mock.provider },
      { accountId: bilal, purpose: "match-query", target: { test: "search" }, jobKey: "search-test" },
    );
    const query = await embedQueryText(session, "React Node.js developer for a web app");
    const ranked = await vectors.searchProfilesByVector({ vector: query, model: session.model });
    expect(ranked.map((r) => r.accountId)).toEqual([bilal, sana]);
    expect(ranked[0]!.similarity).toBeGreaterThan(ranked[1]!.similarity);

    // Restricting to an eligible set is honoured exactly.
    const eligible = await vectors.searchProfilesByVector({ vector: query, model: session.model, accountIds: [sana] });
    expect(eligible.map((r) => r.accountId)).toEqual([sana]);
    expect(await vectors.searchProfilesByVector({ vector: query, model: session.model, accountIds: [] })).toEqual([]);

    // Per-skill: required "Figma" matches Sana's declared skill exactly; Bilal's best is weaker.
    const required = await ensureSkillEmbeddings(session, ["Figma"]);
    const hits = await vectors.findBestSkillSimilarities({
      vector: required.get("figma")!,
      model: session.model,
      accountIds: [bilal, sana],
    });
    const bySkill = new Map(hits.map((h) => [h.accountId, h]));
    expect(bySkill.get(sana)).toMatchObject({ skill: "figma" });
    expect(bySkill.get(sana)!.similarity).toBeCloseTo(1, 5);
    expect(bySkill.get(bilal)!.similarity).toBeLessThan(0.5);

    // Usage of the ad-hoc query was recorded against its own AG-02 job.
    await session.complete({ purpose: "match-query" });
    expect(await db.aiTokenUsage.count({ where: { jobId: session.aiJobId } })).toBe(1);
  });

  it("does not embed when the monthly budget is exhausted and marks the job BudgetExhausted", async () => {
    const accountId = await registerFreelancer("bilal.budget@kinetix.pk");
    await ensureAiConfigSeeded();
    const seedJob = await db.aiJob.create({
      data: {
        id: "seed-usage",
        accountId,
        functionId: "AG-01",
        idempotencyKey: "seed",
        input: {},
        configVersionId: (await db.aiConfigVersion.findFirstOrThrow({ where: { functionId: "AG-01" } })).id,
        deadlineAt: new Date(Date.now() + 60_000),
        status: "Completed",
      },
    });
    await db.aiTokenUsage.create({
      data: {
        jobId: seedJob.id,
        periodMonth: utcMonthKey(new Date()),
        provider: "mock",
        model: "seed",
        attempt: 1,
        inputTokens: getEnv().AI_MONTHLY_TOKEN_BUDGET,
        outputTokens: 0,
        totalTokens: getEnv().AI_MONTHLY_TOKEN_BUDGET,
      },
    });

    startWorker();
    await saveOnboardingDraft(accountId, "Freelancer", REACT_PROFILE);
    await waitForQueueIdle();

    expect(mock.embedCalls).toHaveLength(0);
    expect(await vectors.getProfileEmbeddingMeta(accountId)).toBeNull();
    const jobs = await embeddingJobs();
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ status: "BudgetExhausted", errorCode: "AI_BUDGET_EXHAUSTED" });
  });

  it("retries transient provider failures, fails honestly on invalid vectors, and stores nothing invalid", { timeout: 30_000 }, async () => {
    useMock([{ kind: "status", statusCode: 503 }, { kind: "ok" }]);
    const bilal = await registerFreelancer("bilal.retry@kinetix.pk");
    startWorker();
    await saveOnboardingDraft(bilal, "Freelancer", REACT_PROFILE);
    await waitForQueueIdle(20_000);
    expect(await vectors.getProfileEmbeddingMeta(bilal)).not.toBeNull();
    const [retried] = await embeddingJobs();
    expect(retried).toMatchObject({ status: "Completed", attempts: 2 });
    await stopWorker();

    useMock([{ kind: "dimensions", dimensions: 768 }]);
    const sana = await registerFreelancer("sana.invalid@kinetix.pk", "Sana Malik");
    startWorker();
    await saveOnboardingDraft(sana, "Freelancer", { ...DESIGN_PROFILE, skills: ["Illustrator"] });
    await waitForQueueIdle();
    expect(mock.embedCalls).toHaveLength(1);
    expect(await vectors.getProfileEmbeddingMeta(sana)).toBeNull();
    const failed = (await embeddingJobs()).find((j) => j.accountId === sana);
    expect(failed).toMatchObject({ status: "Failed", errorCode: "INVALID_EMBEDDING" });

    // No provider configured: honest failure, the profile save itself still succeeded.
    await stopWorker();
    startWorker(null);
    await saveOnboardingDraft(sana, "Freelancer", { headline: "Illustrator" });
    await waitForQueueIdle();
    expect(await vectors.getProfileEmbeddingMeta(sana)).toBeNull();
    expect((await db.freelancerProfile.findUniqueOrThrow({ where: { accountId: sana } })).headline).toBe("Illustrator");
  });

  it("refuses to write vectors that are not 1536-dim unit length through the vector repository", async () => {
    const half = l2Normalize(new Array(768).fill(1));
    await expect(
      vectors.upsertProfileEmbedding({
        accountId: "acc_x",
        textHash: "h",
        model: "m",
        taskType: "SEMANTIC_SIMILARITY",
        vector: half,
      }),
    ).rejects.toBeInstanceOf(EmbeddingRuleError);
    await expect(
      vectors.upsertSkillEmbeddings([
        { textHash: "h", model: "m", text: "x", taskType: "SEMANTIC_SIMILARITY", vector: new Array(1536).fill(1) },
      ]),
    ).rejects.toThrow(/unit/);
    expect(await db.profileEmbedding.count()).toBe(0);
    expect(await db.skillEmbedding.count()).toBe(0);
  });
});
