import type { Worker } from "bullmq";
import type IORedis from "ioredis";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  GET as clarityGetRoute,
  POST as clarityPostRoute,
} from "@/app/api/projects/[id]/clarity/route";
import { setBreachCheckDepsForTests } from "@/server/auth/breach-check";
import { confirmEmail, registerAccount, signInAccount } from "@/server/auth-service";
import {
  getPrdReadiness,
  requestPrdClarityCheck,
} from "@/server/clarity-service";
import { setAiProviderForTests } from "@/server/infra/ai-provider";
import { closeAiQueue } from "@/server/infra/ai-queue";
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
import { completeOnboardingRole } from "@/server/onboarding-service";
import { utcMonthKey } from "@/server/rules/ai";
import {
  READINESS_ITEMS,
  type Cap01Finding,
  type ReadinessItemId,
  readinessItemText,
} from "@/server/rules/readiness";
import { EMPTY_PRD_CONTENT, type PrdContent } from "@/server/rules/scoping";
import {
  createProject,
  savePrdVersion,
  saveProjectDraft,
} from "@/server/scoping-service";
import { createAiWorker } from "@/worker/ai-runtime";
import {
  cleanupTestRedisPrefix,
  getTestRedisPrefix,
  resetTestDatabase,
} from "../helpers/integration";
import { type MockAiProvider, createMockAiProvider } from "../helpers/mock-ai-provider";

const emailCapture = createMemoryEmailTransport();

function cookieHeaderValue(setCookies: readonly string[]): string {
  return setCookies
    .map((entry) => entry.split(";")[0]?.trim())
    .filter((pair): pair is string => Boolean(pair))
    .join("; ");
}

function lastConfirmationToken(): string {
  const message = emailCapture.sent[emailCapture.sent.length - 1]!;
  const match =
    message.text.match(/\/verify-email\?token=([A-Za-z0-9_-]+)/) ??
    message.html.match(/\/verify-email\?token=([A-Za-z0-9_-]+)/);
  if (!match?.[1]) throw new Error("Expected confirmation token");
  return decodeURIComponent(match[1]);
}

async function activeClient(email: string, name: string) {
  const password = "velvet compass cedar 4419";
  const reg = await registerAccount({ email, password, displayName: name, role: "Client" });
  await confirmEmail(lastConfirmationToken());
  await completeOnboardingRole(reg.account.id, "Client", {
    classification: "Organization",
    organizationName: "Shifa Pharmacies",
    contactName: name,
    contactPhone: "+92-300-1112233",
    onboardingStep: 4,
  });
  const signedIn = await signInAccount({ email, password }, new Headers());
  return { id: reg.account.id, cookie: cookieHeaderValue(signedIn.setCookies) };
}

function fullPrdContent(overrides: Partial<PrdContent> = {}): PrdContent {
  return {
    ...EMPTY_PRD_CONTENT,
    title: "Multi-branch pharmacy POS",
    category: "E-Commerce & POS",
    goals: "Give 6 branches one POS that keeps selling offline and reconciles stock to head office.",
    budgetPaisa: 48_000_000,
    deadline: "2027-02-15",
    deliverables: "Android POS app\nBranch inventory web console\nHead-office sync API",
    requiredSkills: ["Kotlin", "PostgreSQL"],
    milestones: [
      {
        title: "Discovery & data model",
        amountPaisa: 9_600_000,
        dueDate: "2027-01-05",
        acceptanceCriteria: "Signed-off ERD and sync schema.",
      },
      {
        title: "POS terminal & offline sync",
        amountPaisa: 16_800_000,
        dueDate: "2027-01-22",
        acceptanceCriteria: "Queued offline sales sync within 5 minutes of reconnect.",
      },
      {
        title: "Inventory transfers",
        amountPaisa: 14_400_000,
        dueDate: "2027-02-05",
        acceptanceCriteria: "Branch stock transfers reconcile to exact unit counts.",
      },
      {
        title: "UAT & handover",
        amountPaisa: 7_200_000,
        dueDate: "2027-02-14",
        acceptanceCriteria: "All 6 branch managers sign off on UAT.",
      },
    ],
    revisionAllowance: 2,
    outOfScope: "Payroll, tax filing, and supplier accounting are excluded.",
    constraints: "Must run on Android 11 tablets with intermittent 4G.",
    targetUsers: "Pharmacy cashiers and branch managers across 6 branches.",
    acceptanceCriteria: "Zero blocked checkout sales during a 4-hour offline outage test.",
    technicalEnvironment: "Kotlin Android client with PostgreSQL backend.",
    references: "Current CSV inventory exports and receipt layout PDF.",
    dependencies: "Staging VPN credentials provided by Shifa IT.",
    assumptions: "Existing barcode scanners support USB-OTG HID.",
    communication: "Weekly Friday demo call plus written sign-off.",
    startWindow: "First week of December 2026.",
    ...overrides,
  };
}

function mockCap01Output(
  content: PrdContent,
  overrides: Partial<Record<ReadinessItemId, Partial<Cap01Finding>>> = {},
  confidence = 0.91,
): Record<string, unknown> {
  const items = READINESS_ITEMS.map((def) => {
    const text = readinessItemText(def.itemKey, content).trim();
    const base: Cap01Finding = text
      ? {
          itemKey: def.itemKey,
          verdict: "clear",
          reason: `${def.label} is explicitly defined in the draft.`,
          quote: text.split("\n")[0]!,
          suggestedRewrite: null,
        }
      : {
          itemKey: def.itemKey,
          verdict: "missing",
          reason: `${def.label} is absent from the draft.`,
          quote: "",
          suggestedRewrite: null,
        };
    return { ...base, ...overrides[def.itemKey], itemKey: def.itemKey };
  });
  return { items, confidence };
}

function makeRequest(url: string, method: string, cookie?: string): Request {
  const headers: Record<string, string> = {};
  if (cookie) headers.cookie = cookie;
  return new Request(url, { method, headers });
}

async function waitForJob(jobId: string, statuses: string[], timeoutMs = 15_000) {
  const start = Date.now();
  for (;;) {
    const row = await db.aiJob.findUniqueOrThrow({ where: { id: jobId } });
    if (statuses.includes(row.status)) return row;
    if (Date.now() - start > timeoutMs) {
      throw new Error(`Job ${jobId} stayed in ${row.status}; expected ${statuses.join("/")}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
}

describe("CAP-01 scope clarity and readiness assessments (Ticket #14)", () => {
  let worker: Worker | null = null;
  let workerConnections: IORedis[] = [];

  function startWorker(mock: MockAiProvider | null) {
    const connection = createWorkerConnection();
    const publisher = createWorkerConnection();
    workerConnections = [connection, publisher];
    worker = createAiWorker({
      connection,
      publisher,
      prefix: getTestRedisPrefix(),
      provider: () => mock?.provider ?? null,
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

  beforeEach(async () => {
    await resetTestDatabase();
    await cleanupTestRedisPrefix();
    emailCapture.clear();
    setEmailTransportForTests(emailCapture);
    setBreachCheckDepsForTests({
      fetchImpl: (async () => new Response("", { status: 200 })) as typeof fetch,
      onLog: () => {},
    });
  });

  afterEach(async () => {
    await stopWorker();
    setAiProviderForTests(null);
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

  it("queues CAP-01 via API, verifies quotes on completion, records configVersion, and enforces owner isolation", async () => {
    const client = await activeClient("sana.cap01@example.pk", "Sana Malik");
    const other = await activeClient("bilal.cap01@example.pk", "Bilal Tariq");
    const created = await createProject(client.id, { title: "Multi-branch pharmacy POS" });
    const projectId = created.project.id;
    const prd = fullPrdContent();
    await saveProjectDraft(client.id, projectId, { content: prd, expectedRevision: 0 });

    // Before any check: honest unchecked state, no fabricated score, gate blocked.
    const initialRes = await clarityGetRoute(
      makeRequest(`http://localhost:3000/api/projects/${projectId}/clarity`, "GET", client.cookie),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect(initialRes.status).toBe(200);
    const initial = await initialRes.json();
    expect(initial).toMatchObject({
      status: "Unchecked",
      gatePassed: false,
      clarityScore: null,
      clearCount: 0,
      coreClearCount: 0,
      stale: false,
      assessmentId: null,
      configVersion: null,
    });
    expect(initial.items).toHaveLength(20);

    // Unauthenticated & non-owner requests are rejected.
    expect(
      (
        await clarityGetRoute(
          makeRequest(`http://localhost:3000/api/projects/${projectId}/clarity`, "GET"),
          { params: Promise.resolve({ id: projectId }) },
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await clarityPostRoute(
          makeRequest(`http://localhost:3000/api/projects/${projectId}/clarity`, "POST", other.cookie),
          { params: Promise.resolve({ id: projectId }) },
        )
      ).status,
    ).toBe(404);

    // Queue CAP-01 via POST route.
    const mock = createMockAiProvider([{ kind: "ok", output: mockCap01Output(prd) }]);
    const postRes = await clarityPostRoute(
      makeRequest(`http://localhost:3000/api/projects/${projectId}/clarity`, "POST", client.cookie),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect(postRes.status).toBe(202);
    const queued = await postRes.json();
    expect(queued.jobId).toBeTruthy();
    expect(queued.readiness.status).toBe("Pending");
    expect(queued.readiness.clarityScore).toBeNull();
    expect(queued.readiness.gatePassed).toBe(false);

    // Run worker and wait for completion.
    startWorker(mock);
    const job = await waitForJob(queued.jobId, ["Completed", "Failed"]);
    expect(job.status).toBe("Completed");
    expect(mock.calls).toHaveLength(1);
    expect(mock.calls[0]?.model).toBe(getEnv().AI_MODEL_FAST);

    // Persisted assessment is already finalized in DB and returned via GET & getPrdReadiness.
    const afterRes = await clarityGetRoute(
      makeRequest(`http://localhost:3000/api/projects/${projectId}/clarity`, "GET", client.cookie),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect(afterRes.status).toBe(200);
    const readiness = await afterRes.json();
    expect(readiness).toMatchObject({
      status: "Completed",
      gatePassed: true,
      clearCount: 20,
      coreClearCount: 14,
      clarityScore: 100,
      creepRiskScore: 0,
      stale: false,
      configVersion: 1,
      model: getEnv().AI_MODEL_FAST,
      failingCoreItems: [],
    });
    expect(readiness.assessmentId).toBeTruthy();
    expect(readiness.items.every((item: { status: string }) => item.status === "clear")).toBe(true);

    const direct = await getPrdReadiness(projectId);
    expect(direct.assessmentId).toBe(readiness.assessmentId);
    expect(direct.gatePassed).toBe(true);
    expect(direct.configVersion).toBe(1);
  });

  it("downgrades fabricated or unadopted quotes to missing and persists ambiguity rewrites and gate failure", async () => {
    const client = await activeClient("quote.cap01@example.pk", "Hina Raza");
    const created = await createProject(client.id, { title: "Multi-branch pharmacy POS" });
    const projectId = created.project.id;
    const prd = fullPrdContent();
    await saveProjectDraft(client.id, projectId, { content: prd, expectedRevision: 0 });

    const mock = createMockAiProvider([
      {
        kind: "ok",
        output: mockCap01Output(prd, {
          // Fabricated quote not present in adopted draft -> MUST downgrade to missing.
          outOfScope: {
            verdict: "clear",
            quote: "Mobile iOS client and ERP SAP integration are excluded",
            reason: "Mentions exclusions.",
          },
          // Genuine ambiguous item with verbatim quote -> stays ambiguous (0.5 credit) with rewrite.
          technicalEnvironment: {
            verdict: "ambiguous",
            quote: "Kotlin Android client",
            reason: "Missing minimum Android API level and PostgreSQL version.",
            suggestedRewrite: "Kotlin 2.0 Android app (minSdk 30) with PostgreSQL 18 backend.",
          },
        }),
      },
    ]);
    startWorker(mock);

    const { jobId } = await requestPrdClarityCheck(client.id, projectId);
    await waitForJob(jobId!, ["Completed", "Failed"]);

    const readiness = await getPrdReadiness(projectId, { accountId: client.id });
    // 18 clear (18) + 1 ambiguous (0.5) + 1 downgraded missing (0) = 18.5 * 5 = 92.5 -> 93
    expect(readiness.status).toBe("Completed");
    expect(readiness.clearCount).toBe(18);
    expect(readiness.coreClearCount).toBe(13);
    expect(readiness.clarityScore).toBe(93);
    expect(readiness.gatePassed).toBe(false);
    expect(readiness.failingCoreItems.map((item) => item.itemKey)).toEqual(["outOfScope"]);

    const outOfScope = readiness.items.find((item) => item.itemKey === "outOfScope")!;
    expect(outOfScope).toMatchObject({
      status: "missing",
      decidedBy: "rule",
      quote: null,
      rejectedQuote: "Mobile iOS client and ERP SAP integration are excluded",
    });

    const techEnv = readiness.items.find((item) => item.itemKey === "technicalEnvironment")!;
    expect(techEnv).toMatchObject({
      status: "ambiguous",
      decidedBy: "ai",
      quote: "Kotlin Android client",
      suggestedRewrite: "Kotlin 2.0 Android app (minSdk 30) with PostgreSQL 18 backend.",
    });

    // Both the downgraded missing core boundary and the ambiguous item appear in creepFlags with rewrites.
    expect(readiness.creepFlags.map((f) => f.itemKey)).toEqual([
      "outOfScope",
      "technicalEnvironment",
    ]);
    expect(readiness.creepRiskScore).toBe(5);

    // Persisted row in PostgreSQL holds the code-verified downgraded values, not raw LLM claims.
    const row = await db.prdClarityAssessment.findUniqueOrThrow({
      where: { id: readiness.assessmentId! },
    });
    expect(row).toMatchObject({
      status: "Completed",
      clarityScore: 93,
      clearCount: 18,
      coreClearCount: 13,
      gatePassed: false,
      configVersion: 1,
    });
  });

  it("marks readiness stale and blocks the gate when draftRevision advances, while preserving saved-version lookup for #16", async () => {
    const client = await activeClient("stale.cap01@example.pk", "Kamran Siddiqui");
    const created = await createProject(client.id, { title: "Multi-branch pharmacy POS" });
    const projectId = created.project.id;
    const prdV1 = fullPrdContent();
    await saveProjectDraft(client.id, projectId, { content: prdV1, expectedRevision: 0 });
    const savedV1 = await savePrdVersion(client.id, projectId, { expectedRevision: 1 });

    const prdV2 = fullPrdContent({
      goals: "Give 8 branches one POS that keeps selling offline and reconciles stock within 3 minutes.",
    });
    const mock = createMockAiProvider([
      { kind: "ok", output: mockCap01Output(prdV1) },
      { kind: "ok", output: mockCap01Output(prdV2) },
    ]);
    startWorker(mock);

    // Check draftRevision 1 -> fresh & gatePassed.
    const check1 = await requestPrdClarityCheck(client.id, projectId);
    await waitForJob(check1.jobId!, ["Completed", "Failed"]);
    const freshV1 = await getPrdReadiness(projectId);
    expect(freshV1).toMatchObject({
      status: "Completed",
      stale: false,
      gatePassed: true,
      assessedRevision: 1,
      currentRevision: 1,
    });

    // Edit draft -> draftRevision moves to 2 -> current draft readiness becomes stale & gatePassed: false!
    await saveProjectDraft(client.id, projectId, { content: prdV2, expectedRevision: 1 });
    const staleAfterEdit = await getPrdReadiness(projectId);
    expect(staleAfterEdit).toMatchObject({
      status: "Completed",
      stale: true,
      gatePassed: false,
      assessedRevision: 1,
      currentRevision: 2,
    });

    // Ticket #16 seam: looking up readiness for frozen v1 still finds the matching fresh assessment!
    const v1Readiness = await getPrdReadiness(projectId, { prdVersionId: savedV1.version.id });
    expect(v1Readiness).toMatchObject({
      status: "Completed",
      stale: false,
      gatePassed: true,
      clarityScore: 100,
    });

    // Re-running CAP-01 on draftRevision 2 produces a fresh passing assessment.
    const check2 = await requestPrdClarityCheck(client.id, projectId);
    await waitForJob(check2.jobId!, ["Completed", "Failed"]);
    const freshV2 = await getPrdReadiness(projectId);
    expect(freshV2).toMatchObject({
      status: "Completed",
      stale: false,
      gatePassed: true,
      assessedRevision: 2,
      currentRevision: 2,
    });
  });

  it("leaves honest check-pending / Failed state without fabricating a score when AI is unavailable, then recovers on Retry", async () => {
    const client = await activeClient("outage.cap01@example.pk", "Zara Naveed");
    const created = await createProject(client.id, { title: "Multi-branch pharmacy POS" });
    const projectId = created.project.id;
    const prd = fullPrdContent();
    await saveProjectDraft(client.id, projectId, { content: prd, expectedRevision: 0 });

    // Start worker with NO AI provider (simulating missing GEMINI_API_KEY / outage).
    startWorker(null);
    const failedReq = await requestPrdClarityCheck(client.id, projectId);
    const failedJob = await waitForJob(failedReq.jobId!, ["Completed", "Failed"]);
    expect(failedJob).toMatchObject({ status: "Failed", errorCode: "AI_UNAVAILABLE" });

    const duringOutage = await getPrdReadiness(projectId, { accountId: client.id });
    expect(duringOutage).toMatchObject({
      status: "Failed",
      gatePassed: false,
      clarityScore: null,
      creepRiskScore: null,
      clearCount: 0,
      coreClearCount: 0,
      errorCode: "AI_UNAVAILABLE",
      stale: false,
    });
    expect(duringOutage.items.every((item) => item.status !== "clear")).toBe(true);

    // AI recovers: Retry via POST on the exact same draftRevision succeeds cleanly.
    await stopWorker();
    const recoveredMock = createMockAiProvider([{ kind: "ok", output: mockCap01Output(prd) }]);
    startWorker(recoveredMock);

    const retryRes = await clarityPostRoute(
      makeRequest(`http://localhost:3000/api/projects/${projectId}/clarity`, "POST", client.cookie),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect(retryRes.status).toBe(202);
    const retried = await retryRes.json();
    expect(retried.jobId).not.toBe(failedReq.jobId);
    expect(retried.deduplicated).toBe(false);

    await waitForJob(retried.jobId, ["Completed", "Failed"]);
    const afterRetry = await getPrdReadiness(projectId, { accountId: client.id });
    expect(afterRetry).toMatchObject({
      status: "Completed",
      gatePassed: true,
      clarityScore: 100,
      clearCount: 20,
      coreClearCount: 14,
      errorCode: null,
      stale: false,
    });

    // Monthly budget exhaustion also fails honestly without fabricating a score.
    const budget = getEnv().AI_MONTHLY_TOKEN_BUDGET;
    await db.aiTokenUsage.create({
      data: {
        jobId: retried.jobId,
        periodMonth: utcMonthKey(new Date()),
        provider: "mock",
        model: getEnv().AI_MODEL_FAST,
        attempt: 99,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: budget,
      },
    });
    const budgetReq = await requestPrdClarityCheck(client.id, projectId);
    expect(budgetReq.readiness).toMatchObject({
      status: "Failed",
      gatePassed: false,
      clarityScore: null,
      errorCode: "AI_BUDGET_EXHAUSTED",
    });
  });
});
