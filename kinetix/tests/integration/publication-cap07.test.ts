import type { Worker } from "bullmq";
import type IORedis from "ioredis";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as adminQueueGetRoute } from "@/app/api/admin/queue/route";
import { GET as adminScreeningsGetRoute } from "@/app/api/admin/queue/screenings/route";
import { POST as adminScreeningDecideRoute } from "@/app/api/admin/queue/screenings/[id]/route";
import { GET as publicationGetRoute } from "@/app/api/projects/[id]/publication/route";
import { POST as publishForkRoute } from "@/app/api/projects/[id]/publish/fork/route";
import { POST as publishRetryRoute } from "@/app/api/projects/[id]/publish/retry/route";
import { POST as publishPostRoute } from "@/app/api/projects/[id]/publish/route";
import { createAdminAccount } from "@/server/admin-service";
import { AUDIT_ACTIONS } from "@/server/audit-service";
import { setBreachCheckDepsForTests } from "@/server/auth/breach-check";
import { confirmEmail, registerAccount, signInAccount } from "@/server/auth-service";
import { requestBudgetRealismCheck, seedMarketRates } from "@/server/budget-realism-service";
import { requestPrdClarityCheck } from "@/server/clarity-service";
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
import {
  getProjectPublicationState,
  retryPrdScreening,
  submitPrdForPublication,
} from "@/server/publication-service";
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
import {
  type MockAiProvider,
  type MockAiStep,
  createMockAiProvider,
} from "../helpers/mock-ai-provider";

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

async function createActiveClient(email: string, name: string) {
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
  return { id: reg.account.id, email, cookie: cookieHeaderValue(signedIn.setCookies) };
}

async function createVerifiedAdmin(email: string, name: string) {
  const password = "cobalt summit ledger 9021";
  const created = await createAdminAccount(
    { email, password, displayName: name },
    {
      breachCheck: {
        fetchImpl: (async () => new Response("", { status: 200 })) as typeof fetch,
        onLog: () => {},
      },
    },
  );
  const signedIn = await signInAccount({ email, password }, new Headers());
  return { id: created.account.id, email, cookie: cookieHeaderValue(signedIn.setCookies) };
}

function fullPrdContent(overrides: Partial<PrdContent> = {}): PrdContent {
  return {
    ...EMPTY_PRD_CONTENT,
    title: "Multi-branch pharmacy POS",
    category: "E-Commerce & POS",
    goals:
      "Give 6 pharmacy branches an offline-first POS terminal that reconciles inventory to head office.",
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
    dependencies: "Staging VPN credentials provided inside Kinetix workspace.",
    assumptions: "Existing barcode scanners support USB-OTG HID.",
    communication: "Weekly Friday demo call inside Kinetix plus written sign-off.",
    startWindow: "First week of January 2027.",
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

function mockCap07Output(
  overrides: Partial<{
    riskScore: number;
    confidence: number;
    reasonCategories: string[];
    summary: string;
  }> = {},
): Record<string, unknown> {
  return {
    riskScore: 14,
    confidence: 0.94,
    reasonCategories: [],
    summary: "Project scope and milestones are coherent with no fraud or evasion indicators.",
    ...overrides,
  };
}

function jsonRequest(
  url: string,
  method: string,
  cookie: string,
  body?: unknown,
): Request {
  const headers: Record<string, string> = { cookie };
  if (body !== undefined) headers["content-type"] = "application/json";
  return new Request(url, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

async function waitFor<T>(
  probe: () => Promise<T>,
  predicate: (value: T) => boolean,
  timeoutMs = 10_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last = await probe();
  while (!predicate(last)) {
    if (Date.now() > deadline) {
      throw new Error(`Timed out waiting for condition; last=${JSON.stringify(last)}`);
    }
    await new Promise((r) => setTimeout(r, 40));
    last = await probe();
  }
  return last;
}

describe("PRD publication & CAP-07 screening (Ticket #16)", () => {
  const activeWorkers: Worker[] = [];
  const activeConns: IORedis[] = [];

  async function startWorker(
    providerFactory: () => MockAiProvider["provider"] | null,
    attemptTimeoutMs = 5_000,
  ) {
    const connection = createWorkerConnection();
    const publisher = createWorkerConnection();
    activeConns.push(connection, publisher);
    const worker = createAiWorker({
      connection,
      publisher,
      prefix: getTestRedisPrefix(),
      provider: providerFactory,
      attemptTimeoutMs,
    });
    activeWorkers.push(worker);
    await worker.waitUntilReady();
    return worker;
  }

  async function stopWorkers() {
    while (activeWorkers.length) await activeWorkers.pop()!.close();
    while (activeConns.length) await activeConns.pop()!.quit();
  }

  /** Creates a project with draft, runs CAP-01 + CAP-02 (empty category -> InsufficientSampleData or seeded), and saves v1. */
  async function prepareReadyVersion(
    accountId: string,
    content: PrdContent,
    opts?: {
      useSeededMarketRates?: boolean;
      cap01Overrides?: Partial<Record<ReadinessItemId, Partial<Cap01Finding>>>;
      cap07Step?: MockAiStep;
      skipCap01?: boolean;
      skipCap02?: boolean;
    },
  ) {
    const project = await createProject(accountId, { title: content.title || "Untitled" });
    await saveProjectDraft(accountId, project.project.id, {
      content,
      expectedRevision: project.draftRevision,
    });
    const saved = await savePrdVersion(accountId, project.project.id, {
      expectedRevision: project.draftRevision + 1,
    });

    const script: MockAiStep[] = [];
    if (!opts?.skipCap01) {
      script.push({ kind: "ok", output: mockCap01Output(content, opts?.cap01Overrides) });
    }
    if (opts?.useSeededMarketRates && !opts?.skipCap02) {
      const seeded = await db.marketRate.findMany({
        where: { category: content.category },
        take: 2,
      });
      script.push({
        kind: "ok",
        output: {
          selectedComparables: seeded.map((r) => ({
            id: r.id,
            reason: "Comparable scope and category.",
          })),
          advice: "Budget aligns cleanly with comparable PKR projects.",
          confidence: 0.9,
        },
      });
    }
    if (opts?.cap07Step) {
      script.push(opts.cap07Step);
    }

    const mock = createMockAiProvider(script.length ? script : [{ kind: "ok", output: mockCap07Output() }]);
    await startWorker(() => mock.provider);

    if (!opts?.skipCap01) {
      const clarityReq = await requestPrdClarityCheck(accountId, project.project.id, {
        prdVersionId: saved.version.id,
      });
      await waitFor(
        () => db.prdClarityAssessment.findUnique({ where: { aiJobId: clarityReq.jobId! } }),
        (row) => row?.status === "Completed" || row?.status === "Failed",
      );
    }

    if (!opts?.skipCap02) {
      const budgetReq = await requestBudgetRealismCheck(accountId, project.project.id, {
        prdVersionId: saved.version.id,
      });
      if (budgetReq.aiJobId && budgetReq.status === "Pending") {
        await waitFor(
          () => db.prdBudgetAssessment.findUnique({ where: { aiJobId: budgetReq.aiJobId! } }),
          (row) => row?.status === "Completed" || row?.status === "Failed",
        );
      }
    }

    return { projectId: project.project.id, version: saved.version, mock };
  }

  beforeEach(async () => {
    await resetTestDatabase();
    await cleanupTestRedisPrefix();
    emailCapture.sent.length = 0;
    setEmailTransportForTests(emailCapture);
    setBreachCheckDepsForTests({
      fetchImpl: (async () => new Response("", { status: 200 })) as typeof fetch,
      onLog: () => {},
    });
    setAiProviderForTests(null);
  });

  afterEach(async () => {
    await stopWorkers();
    setAiProviderForTests(null);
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

  it("refuses publication when milestones are invalid, CAP-01/CAP-02 missing or stale, or acknowledgment omitted", async () => {
    const client = await createActiveClient("prereq@example.com", "Amina Tariq");
    const otherClient = await createActiveClient("other@example.com", "Bilal Khan");

    // 1. Missing CAP-01 & CAP-02 + unacknowledged
    const content = fullPrdContent();
    const { projectId, version } = await prepareReadyVersion(client.id, content, {
      skipCap01: true,
      skipCap02: true,
    });

    // Non-owner always gets 404
    const nonOwnerRes = await publishPostRoute(
      jsonRequest(`http://localhost:3000/api/projects/${projectId}/publish`, "POST", otherClient.cookie, {
        prdVersionId: version.id,
        acknowledged: true,
      }),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect(nonOwnerRes.status).toBe(404);

    // Owner missing ack + CAP-01 + CAP-02 -> 400 with all failures
    const missingPrereqs = await publishPostRoute(
      jsonRequest(`http://localhost:3000/api/projects/${projectId}/publish`, "POST", client.cookie, {
        prdVersionId: version.id,
        acknowledged: false,
      }),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect(missingPrereqs.status).toBe(400);
    const missingBody = (await missingPrereqs.json()) as {
      error: { code: string; failures: Array<{ code: string }> };
    };
    expect(missingBody.error.code).toBe("PUBLICATION_PREREQUISITES_UNMET");
    const codes = missingBody.error.failures.map((f) => f.code);
    expect(codes).toContain("ACKNOWLEDGMENT_REQUIRED");
    expect(codes).toContain("CLARITY_MISSING_OR_STALE");
    expect(codes).toContain("BUDGET_REALISM_MISSING_OR_STALE");

    // 2. Invalid milestone sum (off by 1 paisa) + CAP-01 failed gate (<16 clear)
    await stopWorkers();
    const badMilestoneContent = fullPrdContent({
      milestones: [
        {
          title: "Only milestone",
          amountPaisa: 47_999_999,
          dueDate: "2027-02-14",
          acceptanceCriteria: "All 6 branches pass UAT.",
        },
      ],
    });
    const badPrep = await prepareReadyVersion(client.id, badMilestoneContent, {
      cap01Overrides: {
        goals: {
          verdict: "ambiguous",
          reason: "Too vague",
          suggestedRewrite: "Specify exact branch sync SLA and reconciliation accuracy targets.",
        },
        outOfScope: { verdict: "missing", quote: "", reason: "Missing" },
      },
    });

    const badRes = await publishPostRoute(
      jsonRequest(`http://localhost:3000/api/projects/${badPrep.projectId}/publish`, "POST", client.cookie, {
        prdVersionId: badPrep.version.id,
        acknowledged: true,
      }),
      { params: Promise.resolve({ id: badPrep.projectId }) },
    );
    expect(badRes.status).toBe(400);
    const badBody = (await badRes.json()) as {
      error: { failures: Array<{ code: string }> };
    };
    expect(badBody.error.failures.map((f) => f.code)).toContain("MILESTONE_PLAN_INVALID");
    expect(badBody.error.failures.map((f) => f.code)).toContain("CLARITY_GATE_FAILED");
  });

  it("publishes clean PRD via CAP-07, enforces single Published version, audits PRD_PUBLISHED, and queues PRD embedding refresh", async () => {
    await seedMarketRates();
    const client = await createActiveClient("publish-clean@example.com", "Sana Malik");
    const v1Content = fullPrdContent();

    const { projectId, version: v1 } = await prepareReadyVersion(client.id, v1Content, {
      useSeededMarketRates: true,
      cap07Step: { kind: "ok", output: mockCap07Output({ riskScore: 18, confidence: 0.94 }) },
    });

    const pubRes = await publishPostRoute(
      jsonRequest(`http://localhost:3000/api/projects/${projectId}/publish`, "POST", client.cookie, {
        prdVersionId: v1.id,
        acknowledged: true,
      }),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect([200, 202]).toContain(pubRes.status);

    // Wait for worker settlement AND published PRD embedding refresh
    const state = await waitFor(
      () => getProjectPublicationState(projectId, { accountId: client.id }),
      (s) => s.publishedVersion?.id === v1.id && s.latestVersionScreening?.outcome === "Clear",
    );
    expect(state.publishedVersion?.number).toBe(1);
    expect(state.publishedVersion?.publishedAt).not.toBeNull();
    expect(state.latestVersion?.status).toBe("Published");

    // Verify PRD_PUBLISHED audit event
    const publishedAudit = await db.auditEvent.findFirst({
      where: { action: AUDIT_ACTIONS.PRD_PUBLISHED, targetId: v1.id },
    });
    expect(publishedAudit).not.toBeNull();

    // Verify requestPrdEmbeddingRefresh ran through the embedding worker and wrote ProjectEmbedding
    const projectEmbedding = await waitFor(
      () => db.projectEmbedding.findUnique({ where: { projectId } }),
      (row) => row !== null && row.prdVersionId === v1.id,
    );
    expect(projectEmbedding?.prdVersionNumber).toBe(1);

    // Edit and publish v2 -> v1 demoted to Saved, v2 becomes the single Published version
    await stopWorkers();
    const v2Content = fullPrdContent({
      goals: "Give 8 pharmacy branches an offline-first POS terminal with real-time stock sync.",
    });
    const studioBeforeV2 = await db.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { draftRevision: true },
    });
    await saveProjectDraft(client.id, projectId, {
      content: v2Content,
      expectedRevision: studioBeforeV2.draftRevision,
    });
    const savedV2 = await savePrdVersion(client.id, projectId, {
      expectedRevision: studioBeforeV2.draftRevision + 1,
    });

    const seededRates = await db.marketRate.findMany({
      where: { category: v2Content.category },
      take: 2,
    });
    const v2Mock = createMockAiProvider([
      { kind: "ok", output: mockCap01Output(v2Content) },
      {
        kind: "ok",
        output: {
          selectedComparables: seededRates.map((r) => ({ id: r.id, reason: "Comparable." })),
          advice: "Budget realistic.",
          confidence: 0.91,
        },
      },
      { kind: "ok", output: mockCap07Output({ riskScore: 10, confidence: 0.96 }) },
    ]);
    await startWorker(() => v2Mock.provider);

    const c2 = await requestPrdClarityCheck(client.id, projectId, { prdVersionId: savedV2.version.id });
    await waitFor(
      () => db.prdClarityAssessment.findUnique({ where: { aiJobId: c2.jobId! } }),
      (r) => r?.status === "Completed",
    );
    const b2 = await requestBudgetRealismCheck(client.id, projectId, { prdVersionId: savedV2.version.id });
    if (b2.aiJobId && b2.status === "Pending") {
      await waitFor(
        () => db.prdBudgetAssessment.findUnique({ where: { aiJobId: b2.aiJobId! } }),
        (r) => r?.status === "Completed",
      );
    }

    await submitPrdForPublication(client.id, projectId, {
      prdVersionId: savedV2.version.id,
      acknowledged: true,
    });
    await waitFor(
      () => getProjectPublicationState(projectId, { accountId: client.id }),
      (s) => s.publishedVersion?.id === savedV2.version.id,
    );

    const versionsAfter = await db.prdVersion.findMany({
      where: { projectId },
      orderBy: { number: "asc" },
    });
    expect(versionsAfter.map((v) => [v.number, v.status])).toEqual([
      [1, "Saved"],
      [2, "Published"],
    ]);
  });

  it("holds versions when risk >= 70, confidence < 0.85, off-platform contact, or duplicate posting fires, and keeps held versions immutable", async () => {
    const client = await createActiveClient("holds@example.com", "Tariq Mehmood");

    // Case A: Risk >= 70
    const pRisk = await prepareReadyVersion(client.id, fullPrdContent({ title: "High Risk Scope" }), {
      cap07Step: {
        kind: "ok",
        output: mockCap07Output({
          riskScore: 70,
          confidence: 0.95,
          reasonCategories: ["SCAM_INDICATORS"],
          summary: "Detected elevated fraud risk indicators.",
        }),
      },
    });
    await submitPrdForPublication(client.id, pRisk.projectId, {
      prdVersionId: pRisk.version.id,
      acknowledged: true,
    });
    const riskState = await waitFor(
      () => getProjectPublicationState(pRisk.projectId, { accountId: client.id }),
      (s) => s.latestVersionScreening?.outcome === "Held",
    );
    expect(riskState.isLatestVersionHeld).toBe(true);
    expect(riskState.publishedVersion).toBeNull();
    expect(riskState.latestVersionScreening?.reasonCategories).toContain("HIGH_FRAUD_RISK");
    expect(riskState.latestVersionScreening?.reasonCategories).toContain("SCAM_INDICATORS");
    expect(
      await db.auditEvent.findFirst({
        where: { action: AUDIT_ACTIONS.PRD_HELD, targetId: pRisk.version.id },
      }),
    ).not.toBeNull();

    // DB trigger guarantees held PrdVersion content can never be mutated
    await expect(
      db.prdVersion.update({
        where: { id: pRisk.version.id },
        data: { content: { title: "Tampered" } },
      }),
    ).rejects.toThrow();

    // Case B: Confidence < 0.85 even with riskScore 5
    await stopWorkers();
    const pConf = await prepareReadyVersion(client.id, fullPrdContent({ title: "Low Confidence Scope" }), {
      cap07Step: {
        kind: "ok",
        output: mockCap07Output({ riskScore: 5, confidence: 0.84, summary: "Uncertain context." }),
      },
    });
    await submitPrdForPublication(client.id, pConf.projectId, {
      prdVersionId: pConf.version.id,
      acknowledged: true,
    });
    const confState = await waitFor(
      () => getProjectPublicationState(pConf.projectId, { accountId: client.id }),
      (s) => s.latestVersionScreening?.outcome === "Held",
    );
    expect(confState.latestVersionScreening?.reasonCategories).toContain("LOW_CONFIDENCE");

    // Case C: Off-platform contact triggers deterministic hold even when AI says risk=2, confidence=0.99
    await stopWorkers();
    const pContact = await prepareReadyVersion(
      client.id,
      fullPrdContent({
        title: "Off Platform Contact Project",
        communication: "Reach me on WhatsApp at wa.me/923001234567 or email boss@shifa.pk directly.",
      }),
      {
        cap07Step: {
          kind: "ok",
          output: mockCap07Output({ riskScore: 2, confidence: 0.99 }),
        },
      },
    );
    await submitPrdForPublication(client.id, pContact.projectId, {
      prdVersionId: pContact.version.id,
      acknowledged: true,
    });
    const contactState = await waitFor(
      () => getProjectPublicationState(pContact.projectId, { accountId: client.id }),
      (s) => s.latestVersionScreening?.outcome === "Held",
    );
    expect(contactState.latestVersionScreening?.reasonCategories).toContain("OFF_PLATFORM_CONTACT");
    expect(contactState.latestVersionScreening?.deterministicFlags.length).toBeGreaterThanOrEqual(2);

    // Case D: Duplicate active posting (identical content to already Held pRisk)
    await stopWorkers();
    const pDup = await prepareReadyVersion(client.id, fullPrdContent({ title: "High Risk Scope" }), {
      cap07Step: {
        kind: "ok",
        output: mockCap07Output({ riskScore: 4, confidence: 0.98 }),
      },
    });
    await submitPrdForPublication(client.id, pDup.projectId, {
      prdVersionId: pDup.version.id,
      acknowledged: true,
    });
    const dupState = await waitFor(
      () => getProjectPublicationState(pDup.projectId, { accountId: client.id }),
      (s) => s.latestVersionScreening?.outcome === "Held",
    );
    expect(dupState.latestVersionScreening?.reasonCategories).toContain("DUPLICATE_POSTING");
  });

  it("forks v(n+1) from held v1, publishes v2, and forbids Admin Clear on older held v1 from superseding newer published v2 (R12)", async () => {
    const client = await createActiveClient("fork-r12@example.com", "Usman Raza");
    const admin = await createVerifiedAdmin("admin-r12@kinetix.edu.pk", "Admin Governance");

    const v1Content = fullPrdContent({
      communication: "Email me directly at usman@pharmacy-demo.pk to negotiate.",
    });
    const { projectId, version: v1 } = await prepareReadyVersion(client.id, v1Content, {
      cap07Step: { kind: "ok", output: mockCap07Output({ riskScore: 10, confidence: 0.95 }) },
    });

    await submitPrdForPublication(client.id, projectId, {
      prdVersionId: v1.id,
      acknowledged: true,
    });
    const heldState = await waitFor(
      () => getProjectPublicationState(projectId, { accountId: client.id }),
      (s) => s.latestVersionScreening?.outcome === "Held",
    );
    const v1ScreeningId = heldState.latestVersionScreening!.id;

    // Client forks v2 via POST /api/projects/[id]/publish/fork
    const forkRes = await publishForkRoute(
      jsonRequest(`http://localhost:3000/api/projects/${projectId}/publish/fork`, "POST", client.cookie, {
        prdVersionId: v1.id,
      }),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect(forkRes.status).toBe(200);
    const forkBody = (await forkRes.json()) as {
      studio: { draftRevision: number };
      forkedFromVersionNumber: number;
      nextVersionNumber: number;
    };
    expect(forkBody.forkedFromVersionNumber).toBe(1);
    expect(forkBody.nextVersionNumber).toBe(2);

    // v1 remains Held and untouched; Client cleans draft, runs CAP-01/CAP-02, saves v2, and publishes v2
    await stopWorkers();
    const v2Content = fullPrdContent({
      communication: "Weekly Friday demo inside Kinetix workspace.",
    });
    await saveProjectDraft(client.id, projectId, {
      content: v2Content,
      expectedRevision: forkBody.studio.draftRevision,
    });
    const savedV2 = await savePrdVersion(client.id, projectId, {
      expectedRevision: forkBody.studio.draftRevision + 1,
    });

    const v2Mock = createMockAiProvider([
      { kind: "ok", output: mockCap01Output(v2Content) },
      { kind: "ok", output: mockCap07Output({ riskScore: 8, confidence: 0.97 }) },
    ]);
    await startWorker(() => v2Mock.provider);

    const c2 = await requestPrdClarityCheck(client.id, projectId, { prdVersionId: savedV2.version.id });
    await waitFor(
      () => db.prdClarityAssessment.findUnique({ where: { aiJobId: c2.jobId! } }),
      (r) => r?.status === "Completed",
    );
    await requestBudgetRealismCheck(client.id, projectId, { prdVersionId: savedV2.version.id });

    await submitPrdForPublication(client.id, projectId, {
      prdVersionId: savedV2.version.id,
      acknowledged: true,
    });
    await waitFor(
      () => getProjectPublicationState(projectId, { accountId: client.id }),
      (s) => s.publishedVersion?.id === savedV2.version.id,
    );

    // Admin tries to Clear older held v1 -> MUST refuse with 409 STALE_HELD_VERSION and keep v2 Published!
    const staleClearRes = await adminScreeningDecideRoute(
      jsonRequest(
        `http://localhost:3000/api/admin/queue/screenings/${v1ScreeningId}`,
        "POST",
        admin.cookie,
        { decision: "Clear", reason: "Attempting to clear older v1 after v2 published" },
      ),
      { params: Promise.resolve({ id: v1ScreeningId }) },
    );
    expect(staleClearRes.status).toBe(409);
    expect((await staleClearRes.json()).error.code).toBe("STALE_HELD_VERSION");

    // Verify v2 is STILL Published and v1 is STILL Held
    const versionsAfterStaleAttempt = await db.prdVersion.findMany({
      where: { projectId },
      orderBy: { number: "asc" },
    });
    expect(versionsAfterStaleAttempt.map((v) => [v.number, v.status])).toEqual([
      [1, "Held"],
      [2, "Published"],
    ]);

    // Admin can still close older v1 with KeepHeld + mandatory reason
    const keepRes = await adminScreeningDecideRoute(
      jsonRequest(
        `http://localhost:3000/api/admin/queue/screenings/${v1ScreeningId}`,
        "POST",
        admin.cookie,
        { decision: "KeepHeld", reason: "Superseded by clean published v2; v1 retains email." },
      ),
      { params: Promise.resolve({ id: v1ScreeningId }) },
    );
    expect(keepRes.status).toBe(200);
    const keepBody = (await keepRes.json()) as { screening: { outcome: string }; published: boolean };
    expect(keepBody.screening.outcome).toBe("AdminKeptHeld");
    expect(keepBody.published).toBe(false);
  });

  it("marks version PendingRetry on AI failure or budget exhaustion (never publishes) and recovers cleanly via Retry Screening", async () => {
    const client = await createActiveClient("retry@example.com", "Hira Siddiqui");
    const content = fullPrdContent();

    // Prepare ready version (CAP-01 + CAP-02 completed), then simulate CAP-07 fatal failure (e.g. safety/400/unavailable)
    const { projectId, version } = await prepareReadyVersion(client.id, content, {
      cap07Step: { kind: "status", statusCode: 400 },
    });

    // Retry before PendingRetry must be rejected with 409 RETRY_NOT_ALLOWED
    await expect(retryPrdScreening(client.id, projectId, version.id)).rejects.toMatchObject({
      code: "RETRY_NOT_ALLOWED",
      status: 409,
    });

    await submitPrdForPublication(client.id, projectId, {
      prdVersionId: version.id,
      acknowledged: true,
    });

    const failedState = await waitFor(
      () => getProjectPublicationState(projectId, { accountId: client.id }),
      (s) => s.isLatestVersionPendingRetry && s.latestVersionScreening?.outcome === "PendingRetry",
    );
    expect(failedState.publishedVersion).toBeNull();
    expect(failedState.latestVersion?.status).toBe("PendingRetry");
    expect(failedState.latestVersionScreening?.errorCode).toBeTruthy();

    // Verify GET /api/projects/[id]/publication exposes PendingRetry accurately
    const pubGet = await publicationGetRoute(
      jsonRequest(`http://localhost:3000/api/projects/${projectId}/publication`, "GET", client.cookie),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect(pubGet.status).toBe(200);
    expect((await pubGet.json()).isLatestVersionPendingRetry).toBe(true);

    // Swap in a healthy AI provider and recover via POST /api/projects/[id]/publish/retry
    await stopWorkers();
    const healthyMock = createMockAiProvider([
      { kind: "ok", output: mockCap07Output({ riskScore: 9, confidence: 0.95 }) },
    ]);
    await startWorker(() => healthyMock.provider);

    const retryRes = await publishRetryRoute(
      jsonRequest(`http://localhost:3000/api/projects/${projectId}/publish/retry`, "POST", client.cookie, {
        prdVersionId: version.id,
      }),
      { params: Promise.resolve({ id: projectId }) },
    );
    expect([200, 202]).toContain(retryRes.status);

    const recoveredState = await waitFor(
      () => getProjectPublicationState(projectId, { accountId: client.id }),
      (s) => s.publishedVersion?.id === version.id && s.latestVersion?.status === "Published",
    );
    expect(recoveredState.latestVersionScreening?.outcome).toBe("Clear");
    expect(recoveredState.isLatestVersionPendingRetry).toBe(false);

    // Also verify monthly AI token budget exhaustion -> PendingRetry (never publishes!)
    await stopWorkers();
    const budgetContent = fullPrdContent({ title: "Budget Exhausted Publication" });
    const pBudget = await prepareReadyVersion(client.id, budgetContent);
    const seedJob = await db.aiJob.findFirstOrThrow({ orderBy: { createdAt: "desc" } });
    await db.aiTokenUsage.create({
      data: {
        jobId: seedJob.id,
        periodMonth: utcMonthKey(new Date()),
        provider: "mock",
        model: "gemini-3.5-flash-lite",
        attempt: 1,
        inputTokens: getEnv().AI_MONTHLY_TOKEN_BUDGET,
        outputTokens: 0,
        totalTokens: getEnv().AI_MONTHLY_TOKEN_BUDGET,
      },
    });
    const exhaustedRes = await submitPrdForPublication(client.id, pBudget.projectId, {
      prdVersionId: pBudget.version.id,
      acknowledged: true,
    });
    expect(exhaustedRes.screening.outcome).toBe("PendingRetry");
    expect(exhaustedRes.screening.errorCode).toBe("AI_BUDGET_EXHAUSTED");
    expect(exhaustedRes.publication.publishedVersion).toBeNull();
    expect(exhaustedRes.publication.latestVersion?.status).toBe("PendingRetry");
  });

  it("lists held postings in Admin queue and records AuditEvent, Notification, branded email, and embeddings on reasoned Admin Clear / KeepHeld", async () => {
    const client = await createActiveClient("admin-flow@example.com", "Zainab Qureshi");
    const admin = await createVerifiedAdmin("admin-queue@kinetix.edu.pk", "Governance Officer");

    // Create two held postings: one to Clear, one to KeepHeld
    const p1 = await prepareReadyVersion(
      client.id,
      fullPrdContent({ title: "Borderline Confidence Clinic Portal" }),
      {
        cap07Step: {
          kind: "ok",
          output: mockCap07Output({ riskScore: 22, confidence: 0.78, summary: "Manual review recommended." }),
        },
      },
    );
    await submitPrdForPublication(client.id, p1.projectId, {
      prdVersionId: p1.version.id,
      acknowledged: true,
    });
    const held1 = await waitFor(
      () => getProjectPublicationState(p1.projectId, { accountId: client.id }),
      (s) => s.latestVersionScreening?.outcome === "Held",
    );

    await stopWorkers();
    const p2 = await prepareReadyVersion(
      client.id,
      fullPrdContent({
        title: "Off-Platform Payment Solicitation",
        constraints: "Will pay directly via PayPal or Venmo to bypass escrow.",
      }),
      {
        cap07Step: {
          kind: "ok",
          output: mockCap07Output({ riskScore: 82, confidence: 0.92, reasonCategories: ["PAYMENT_EVASION"] }),
        },
      },
    );
    await submitPrdForPublication(client.id, p2.projectId, {
      prdVersionId: p2.version.id,
      acknowledged: true,
    });
    const held2 = await waitFor(
      () => getProjectPublicationState(p2.projectId, { accountId: client.id }),
      (s) => s.latestVersionScreening?.outcome === "Held",
    );

    // Non-admin cannot inspect or decide held postings
    const clientQueueRes = await adminScreeningsGetRoute(
      jsonRequest("http://localhost:3000/api/admin/queue/screenings", "GET", client.cookie),
    );
    expect(clientQueueRes.status).toBe(403);

    // Both GET /api/admin/queue and GET /api/admin/queue/screenings list the 2 held postings
    const combinedQueueRes = await adminQueueGetRoute(
      jsonRequest("http://localhost:3000/api/admin/queue", "GET", admin.cookie),
    );
    expect(combinedQueueRes.status).toBe(200);
    const combinedQueue = (await combinedQueueRes.json()) as {
      heldScreenings: Array<{ id: string; projectTitle: string }>;
      counts: { heldScreenings: number; totalPending: number };
    };
    expect(combinedQueue.counts.heldScreenings).toBe(2);
    expect(combinedQueue.counts.totalPending).toBe(2);
    expect(combinedQueue.heldScreenings.map((h) => h.id)).toEqual([
      held1.latestVersionScreening!.id,
      held2.latestVersionScreening!.id,
    ]);

    // Short/missing reason is rejected
    const badReasonRes = await adminScreeningDecideRoute(
      jsonRequest(
        `http://localhost:3000/api/admin/queue/screenings/${held1.latestVersionScreening!.id}`,
        "POST",
        admin.cookie,
        { decision: "Clear", reason: "ok" },
      ),
      { params: Promise.resolve({ id: held1.latestVersionScreening!.id }) },
    );
    expect(badReasonRes.status).toBe(400);
    expect((await badReasonRes.json()).error.code).toBe("INVALID_DECISION_REASON");

    // Admin Clears held1 -> publishes v1, audits, notifies, sends branded email, enqueues embedding
    const emailsBeforeClear = emailCapture.sent.length;
    const clearRes = await adminScreeningDecideRoute(
      jsonRequest(
        `http://localhost:3000/api/admin/queue/screenings/${held1.latestVersionScreening!.id}`,
        "POST",
        admin.cookie,
        { decision: "Clear", reason: "Verified legitimate clinic portal scope; low risk false positive." },
      ),
      { params: Promise.resolve({ id: held1.latestVersionScreening!.id }) },
    );
    expect(clearRes.status).toBe(200);
    const clearBody = (await clearRes.json()) as {
      screening: { outcome: string; reviewReason: string };
      prdVersionStatus: string;
      published: boolean;
      auditEventId: string;
      notificationId: string;
    };
    expect(clearBody.screening.outcome).toBe("AdminCleared");
    expect(clearBody.prdVersionStatus).toBe("Published");
    expect(clearBody.published).toBe(true);

    // AuditEvent, Notification, branded Email, and ProjectEmbedding all verified
    const clearAudit = await db.auditEvent.findUnique({ where: { id: clearBody.auditEventId } });
    expect(clearAudit?.action).toBe(AUDIT_ACTIONS.PRD_SCREENING_DECIDED);
    expect(clearAudit?.actorId).toBe(admin.id);

    const clearNotif = await db.notification.findUnique({ where: { id: clearBody.notificationId } });
    expect(clearNotif?.accountId).toBe(client.id);
    expect(clearNotif?.title).toContain("cleared and published");

    expect(emailCapture.sent.length).toBe(emailsBeforeClear + 1);
    const clearEmail = emailCapture.sent[emailCapture.sent.length - 1]!;
    expect(clearEmail.to).toBe(client.email);
    expect(clearEmail.subject).toContain("cleared and published");
    expect(clearEmail.html).toContain("ScopeScribe Publication Governance");
    expect(clearEmail.text).toContain("Verified legitimate clinic portal scope");

    const embAfterAdminClear = await waitFor(
      () => db.projectEmbedding.findUnique({ where: { projectId: p1.projectId } }),
      (row) => row !== null && row.prdVersionId === p1.version.id,
    );
    expect(embAfterAdminClear?.prdVersionNumber).toBe(1);

    // Admin Keeps Held on held2 -> version stays Held, audits, notifies, sends branded email
    const keepRes = await adminScreeningDecideRoute(
      jsonRequest(
        `http://localhost:3000/api/admin/queue/screenings/${held2.latestVersionScreening!.id}`,
        "POST",
        admin.cookie,
        { decision: "KeepHeld", reason: "Explicit PayPal/Venmo fee evasion violates marketplace policy." },
      ),
      { params: Promise.resolve({ id: held2.latestVersionScreening!.id }) },
    );
    expect(keepRes.status).toBe(200);
    const keepBody = (await keepRes.json()) as {
      screening: { outcome: string };
      prdVersionStatus: string;
      published: boolean;
      notificationId: string;
    };
    expect(keepBody.screening.outcome).toBe("AdminKeptHeld");
    expect(keepBody.prdVersionStatus).toBe("Held");
    expect(keepBody.published).toBe(false);

    const keepEmail = emailCapture.sent[emailCapture.sent.length - 1]!;
    expect(keepEmail.to).toBe(client.email);
    expect(keepEmail.subject).toContain("kept held");
    expect(keepEmail.text).toContain("PayPal/Venmo fee evasion");

    // Held queue is now empty
    const remainingQueue = await adminScreeningsGetRoute(
      jsonRequest("http://localhost:3000/api/admin/queue/screenings", "GET", admin.cookie),
    );
    expect((await remainingQueue.json()).counts.held).toBe(0);
  });
});
