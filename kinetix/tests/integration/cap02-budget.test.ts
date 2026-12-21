import type { Worker } from "bullmq";
import type IORedis from "ioredis";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  GET as budgetRealismGetRoute,
  POST as budgetRealismPostRoute,
} from "@/app/api/projects/[id]/budget-realism/route";
import { setBreachCheckDepsForTests } from "@/server/auth/breach-check";
import { confirmEmail, registerAccount, signInAccount } from "@/server/auth-service";
import {
  BudgetRealismServiceError,
  getBudgetRealism,
  requestBudgetRealismCheck,
  seedMarketRates,
} from "@/server/budget-realism-service";
import { closeAiQueue } from "@/server/infra/ai-queue";
import { db, disconnectDb } from "@/server/infra/db";
import {
  createMemoryEmailTransport,
  setEmailTransportForTests,
} from "@/server/infra/email/transport";
import {
  closeCommandConnection,
  closeQueueConnection,
  createWorkerConnection,
} from "@/server/infra/redis";
import { completeOnboardingRole } from "@/server/onboarding-service";
import { utcMonthKey } from "@/server/rules/ai";
import { BUDGET_REALISM_ADVISORY_LABEL } from "@/server/rules/budget-realism";
import { DEFAULT_MARKET_RATES } from "@/server/rules/market-rates";
import { EMPTY_PRD_CONTENT, PRD_CATEGORIES, type PrdContent } from "@/server/rules/scoping";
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

async function activeClient(email: string, name: string): Promise<{ id: string; cookie: string }> {
  const password = "amber lantern compass 8132";
  const reg = await registerAccount({ email, password, displayName: name, role: "Client" });
  await confirmEmail(lastConfirmationToken());
  await completeOnboardingRole(reg.account.id, "Client", {
    classification: "Organization",
    organizationName: "Shifa Pharmacies",
    contactName: name,
    contactPhone: "+92-300-1112233",
    onboardingStep: 4,
  });
  const signIn = await signInAccount({ email, password }, new Headers());
  return { id: reg.account.id, cookie: cookieHeaderValue(signIn.setCookies) };
}

function posDraft(budgetPaisa: number, overrides: Partial<PrdContent> = {}): PrdContent {
  return {
    ...EMPTY_PRD_CONTENT,
    title: "Multi-branch pharmacy POS",
    category: "E-Commerce & POS",
    goals: "Keep 6 pharmacy branches selling offline and reconcile inventory automatically.",
    deliverables: "Android POS terminal app\nHead-office inventory web console",
    requiredSkills: ["Kotlin", "PostgreSQL"],
    budgetPaisa,
    deadline: "2027-02-15",
    milestones: [],
    ...overrides,
  };
}

function req(url: string, method: string, cookie: string | null): Request {
  const headers: Record<string, string> = {};
  if (cookie) headers.cookie = cookie;
  return new Request(url, { method, headers });
}

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

async function waitForAssessmentTerminal(projectId: string, timeoutMs = 15_000) {
  const start = Date.now();
  for (;;) {
    const view = await getBudgetRealism(projectId);
    if (view.status === "Completed" || view.status === "Failed") return view;
    if (Date.now() - start > timeoutMs) {
      throw new Error(`Budget realism for ${projectId} stayed ${view.status}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
}

describe("CAP-02 budget realism & seeded PKR market rates (Ticket #15 / FR-078)", () => {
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

  it("idempotently seeds integer-paisa PKR market rates across every Kinetix category", async () => {
    const first = await seedMarketRates();
    const second = await seedMarketRates();
    expect(first.count).toBe(DEFAULT_MARKET_RATES.length);
    expect(second.count).toBe(DEFAULT_MARKET_RATES.length);

    const rows = await db.marketRate.findMany();
    expect(rows).toHaveLength(DEFAULT_MARKET_RATES.length);
    for (const category of PRD_CATEGORIES) {
      const catRows = rows.filter((row) => row.category === category);
      expect(catRows.length).toBeGreaterThanOrEqual(3);
      for (const row of catRows) {
        expect(typeof row.amountPaisa).toBe("bigint");
        expect(row.amountPaisa > 0n).toBe(true);
      }
    }
  });

  it("ATC-16 queues CAP-02, drops hallucinated & wrong-category IDs, and computes exact FR-078 bands from DB paisa", async () => {
    await seedMarketRates();
    const client = await activeClient("shifa@example.com", "Nadia Tariq");
    const created = await createProject(client.id, { title: "Multi-branch pharmacy POS" });

    // Verified E-Commerce & POS candidates:
    //   MR-ECM-002 = PKR 330,000 (33,000,000 paisa)
    //   MR-ECM-003 = PKR 410,000 (41,000,000 paisa)  <-- exact median of the 3 verified records
    //   MR-ECM-004 = PKR 520,000 (52,000,000 paisa)
    // Hallucinated MR-FAKE-999, wrong-category MR-WEB-001, and duplicate MR-ECM-003 MUST be dropped.
    const mock = createMockAiProvider([
      {
        kind: "ok",
        output: {
          selectedComparables: [
            { id: "MR-ECM-002", reason: "Single-branch Android POS baseline." },
            { id: "MR-FAKE-999", reason: "Invented record that does not exist." },
            { id: "MR-WEB-001", reason: "Wrong category record." },
            { id: "MR-ECM-003", reason: "Delivery store with inventory management." },
            { id: "MR-ECM-003", reason: "Duplicate citation." },
            { id: "MR-ECM-004", reason: "Multi-branch offline-first pharmacy POS." },
          ],
          advice: "Phase stock transfer reconciliation into Milestone 3 to keep core POS on schedule.",
          confidence: 0.89,
        },
      },
    ]);
    startWorker(mock);

    // 1. Ratio = 0.80 exactly: 32,800,000 / 41,000,000 = 0.80 -> Realistic
    let studio = await saveProjectDraft(client.id, created.project.id, {
      content: posDraft(32_800_000),
      expectedRevision: created.draftRevision,
    });

    const submission = await requestBudgetRealismCheck(client.id, created.project.id);
    expect(submission.status).toBe("Pending");
    expect(submission.aiJobId).toBeTruthy();

    const realistic = await waitForAssessmentTerminal(created.project.id);
    expect(realistic.status).toBe("Completed");
    expect(realistic.rating).toBe("Realistic");
    expect(realistic.label).toBe("Realistic");
    expect(realistic.advisoryLabel).toBe(BUDGET_REALISM_ADVISORY_LABEL);
    expect(realistic.medianPaisa).toBe(41_000_000);
    expect(realistic.ratio).toBeCloseTo(0.8, 10);
    expect(realistic.sampleCount).toBe(3);
    expect(realistic.capturedRangeStart).toBe("2026-10-06");
    expect(realistic.capturedRangeEnd).toBe("2026-11-10");
    expect(realistic.capturedOn).toBe("2026-11-10");
    expect(realistic.configVersion).toBe(1);
    expect(realistic.stale).toBe(false);
    expect(realistic.assessmentId).toBeTruthy();
    expect(realistic.comparables.map((c) => c.id)).toEqual([
      "MR-ECM-002",
      "MR-ECM-003",
      "MR-ECM-004",
    ]);
    expect(realistic.comparables[2]!.amountPaisa).toBe(52_000_000);
    expect(realistic.comparables[2]!.reason).toContain("Multi-branch offline-first pharmacy POS");
    expect(realistic.advice).toContain("Milestone 3");

    // 2. Ratio = 0.79: 32,390,000 / 41,000,000 = 0.79 -> Low
    studio = await saveProjectDraft(client.id, created.project.id, {
      content: posDraft(32_390_000),
      expectedRevision: studio.draftRevision,
    });
    expect((await getBudgetRealism(created.project.id)).stale).toBe(true);

    await requestBudgetRealismCheck(client.id, created.project.id);
    const low = await waitForAssessmentTerminal(created.project.id);
    expect(low.rating).toBe("Low");
    expect(low.label).toBe("Low");
    expect(low.ratio).toBeCloseTo(0.79, 10);
    expect(low.stale).toBe(false);

    // 3. Ratio = 0.49: 20,090,000 / 41,000,000 = 0.49 -> SignificantlyBelowMarket
    await saveProjectDraft(client.id, created.project.id, {
      content: posDraft(20_090_000),
      expectedRevision: studio.draftRevision,
    });
    await requestBudgetRealismCheck(client.id, created.project.id);
    const below = await waitForAssessmentTerminal(created.project.id);
    expect(below.rating).toBe("SignificantlyBelowMarket");
    expect(below.label).toBe("Significantly Below Market");
    expect(below.ratio).toBeCloseTo(0.49, 10);
  });

  it("ATC-17 returns InsufficientSampleData (never fabricates) when all model citations fail verification", async () => {
    await seedMarketRates();
    const client = await activeClient("emptycite@example.com", "Bilal Ahmad");
    const created = await createProject(client.id, { title: "POS app" });
    await saveProjectDraft(client.id, created.project.id, {
      content: posDraft(45_000_000),
      expectedRevision: created.draftRevision,
    });

    const mock = createMockAiProvider([
      {
        kind: "ok",
        output: {
          selectedComparables: [
            { id: "MR-HALLUCINATED-001", reason: "Made up." },
            { id: "MR-WEB-001", reason: "Different category." },
          ],
          advice: "Scope appears unique relative to current references.",
          confidence: 0.82,
        },
      },
    ]);
    startWorker(mock);

    await requestBudgetRealismCheck(client.id, created.project.id);
    const view = await waitForAssessmentTerminal(created.project.id);
    expect(view.status).toBe("Completed");
    expect(view.rating).toBe("InsufficientSampleData");
    expect(view.label).toBe("Insufficient sample data");
    expect(view.sampleCount).toBe(0);
    expect(view.medianPaisa).toBeNull();
    expect(view.ratio).toBeNull();
    expect(view.capturedOn).toBeNull();
    expect(view.comparables).toEqual([]);
  });

  it("ATC-17 returns immediate InsufficientSampleData without invoking AI when the category has zero market rates", async () => {
    // Do NOT seed market rates for QA & Security (leave DB table empty).
    const client = await activeClient("nocat@example.com", "Hina Raza");
    const created = await createProject(client.id, { title: "Security audit" });
    await saveProjectDraft(client.id, created.project.id, {
      content: posDraft(30_000_000, { title: "Security audit", category: "QA & Security" }),
      expectedRevision: created.draftRevision,
    });

    const mock = createMockAiProvider([
      { kind: "ok", output: { selectedComparables: [], advice: "Unused", confidence: 0.9 } },
    ]);
    startWorker(mock);

    const res = await requestBudgetRealismCheck(client.id, created.project.id);
    expect(res.status).toBe("Completed");
    expect(res.aiJobId).toBeNull();
    expect(res.assessment.rating).toBe("InsufficientSampleData");
    expect(res.assessment.label).toBe("Insufficient sample data");
    expect(res.assessment.sampleCount).toBe(0);
    expect(res.assessment.medianPaisa).toBeNull();
    expect(res.assessment.ratio).toBeNull();
    expect(res.assessment.stale).toBe(false);
    expect(mock.calls).toHaveLength(0);

    // Once rates are seeded for QA & Security, the empty-sample assessment is marked stale.
    await seedMarketRates();
    const afterSeed = await getBudgetRealism(created.project.id);
    expect(afterSeed.stale).toBe(true);
  });

  it("supports getBudgetRealism stale detection across working draft edits and frozen PRD versions (#16 seam)", async () => {
    await seedMarketRates();
    const client = await activeClient("stale@example.com", "Zainab Malik");
    const created = await createProject(client.id, { title: "Multi-branch pharmacy POS" });

    // Before any check
    const initial = await getBudgetRealism(created.project.id);
    expect(initial.status).toBe("NotChecked");
    expect(initial.rating).toBeNull();
    expect(initial.stale).toBe(false);
    expect(initial.canCheck).toBe(false);

    let studio = await saveProjectDraft(client.id, created.project.id, {
      content: posDraft(48_000_000),
      expectedRevision: created.draftRevision,
    });

    const mock = createMockAiProvider([
      {
        kind: "ok",
        output: {
          selectedComparables: [{ id: "MR-ECM-004", reason: "Matches multi-branch POS scope." }],
          advice: "Budget aligns well with multi-branch POS references.",
          confidence: 0.91,
        },
      },
    ]);
    startWorker(mock);

    await requestBudgetRealismCheck(client.id, created.project.id);
    const fresh = await waitForAssessmentTerminal(created.project.id);
    expect(fresh.stale).toBe(false);

    // Freeze v1 with the same content -> fresh for v1 too.
    const savedV1 = await savePrdVersion(client.id, created.project.id, {
      expectedRevision: studio.draftRevision,
    });
    const forV1 = await getBudgetRealism(created.project.id, { prdVersionId: savedV1.version.id });
    expect(forV1.stale).toBe(false);
    expect(forV1.rating).toBe("Realistic");

    // Edit draft budget -> working draft check becomes stale, while frozen v1 remains fresh.
    studio = await saveProjectDraft(client.id, created.project.id, {
      content: posDraft(22_000_000),
      expectedRevision: savedV1.studio.draftRevision,
    });
    expect((await getBudgetRealism(created.project.id)).stale).toBe(true);
    expect(
      (await getBudgetRealism(created.project.id, { prdVersionId: savedV1.version.id })).stale,
    ).toBe(false);
  });

  it("shows honest 'Check pending' state when AI is unavailable and recovers cleanly on Retry (Q32)", async () => {
    await seedMarketRates();
    const client = await activeClient("outage@example.com", "Usman Ali");
    const created = await createProject(client.id, { title: "Multi-branch pharmacy POS" });
    await saveProjectDraft(client.id, created.project.id, {
      content: posDraft(48_000_000),
      expectedRevision: created.draftRevision,
    });

    // Worker with null provider simulates missing GEMINI_API_KEY (Decision 5 / D4).
    startWorker(null);
    await requestBudgetRealismCheck(client.id, created.project.id);

    const failed = await waitForAssessmentTerminal(created.project.id);
    expect(failed.status).toBe("Failed");
    expect(failed.rating).toBeNull();
    expect(failed.label).toBe("Check pending");
    expect(failed.medianPaisa).toBeNull();
    expect(failed.ratio).toBeNull();
    expect(failed.sampleCount).toBe(0);
    expect(failed.errorCode).toBe("AI_UNAVAILABLE");

    // Provider comes back -> Retry succeeds honestly.
    await stopWorker();
    const mock = createMockAiProvider([
      {
        kind: "ok",
        output: {
          selectedComparables: [{ id: "MR-ECM-004", reason: "Same pharmacy POS architecture." }],
          advice: "Budget covers core offline sync and branch transfers.",
          confidence: 0.9,
        },
      },
    ]);
    startWorker(mock);

    const retryRes = await budgetRealismPostRoute(
      req(`http://localhost/api/projects/${created.project.id}/budget-realism`, "POST", client.cookie),
      params(created.project.id),
    );
    expect(retryRes.status).toBe(202);

    const recovered = await waitForAssessmentTerminal(created.project.id);
    expect(recovered.status).toBe("Completed");
    expect(recovered.rating).toBe("Realistic");
    expect(recovered.label).toBe("Realistic");
    expect(recovered.medianPaisa).toBe(52_000_000);
  });

  it("enforces auth, ownership, prerequisite checks, and JSON serialization on HTTP routes", async () => {
    await seedMarketRates();
    const owner = await activeClient("owner@example.com", "Saad Iqbal");
    const stranger = await activeClient("stranger@example.com", "Tariq Mehmood");
    const created = await createProject(owner.id, { title: "Draft without budget" });
    const url = `http://localhost/api/projects/${created.project.id}/budget-realism`;

    // Unauthenticated -> 401
    expect((await budgetRealismGetRoute(req(url, "GET", null), params(created.project.id))).status).toBe(401);
    expect((await budgetRealismPostRoute(req(url, "POST", null), params(created.project.id))).status).toBe(401);

    // Non-owner -> 404
    expect((await budgetRealismGetRoute(req(url, "GET", stranger.cookie), params(created.project.id))).status).toBe(404);
    expect((await budgetRealismPostRoute(req(url, "POST", stranger.cookie), params(created.project.id))).status).toBe(404);

    // Missing category / budget -> 400 on POST, canCheck:false on GET
    const getEmpty = await budgetRealismGetRoute(req(url, "GET", owner.cookie), params(created.project.id));
    expect(getEmpty.status).toBe(200);
    const getEmptyJson = (await getEmpty.json()) as Record<string, unknown>;
    expect(getEmptyJson.canCheck).toBe(false);
    expect(typeof getEmptyJson.cannotCheckReason).toBe("string");

    await expect(requestBudgetRealismCheck(owner.id, created.project.id)).rejects.toBeInstanceOf(
      BudgetRealismServiceError,
    );
    const postEmpty = await budgetRealismPostRoute(req(url, "POST", owner.cookie), params(created.project.id));
    expect(postEmpty.status).toBe(400);

    // Populate category & budget -> POST queues 202, GET returns JSON cleanly (no BigInt serialization failure)
    await saveProjectDraft(owner.id, created.project.id, {
      content: posDraft(48_000_000),
      expectedRevision: created.draftRevision,
    });
    const mock = createMockAiProvider([
      {
        kind: "ok",
        output: {
          selectedComparables: [{ id: "MR-ECM-004", reason: "Comparable offline POS." }],
          advice: "Good fit for a 10-week schedule.",
          confidence: 0.87,
        },
      },
    ]);
    startWorker(mock);

    const postOk = await budgetRealismPostRoute(req(url, "POST", owner.cookie), params(created.project.id));
    expect(postOk.status).toBe(202);
    await waitForAssessmentTerminal(created.project.id);

    const getOk = await budgetRealismGetRoute(req(url, "GET", owner.cookie), params(created.project.id));
    expect(getOk.status).toBe(200);
    const payload = (await getOk.json()) as Record<string, unknown>;
    expect(payload.status).toBe("Completed");
    expect(payload.rating).toBe("Realistic");
    expect(payload.medianPaisa).toBe(52_000_000);
    expect(payload.sampleCount).toBe(1);
    expect(payload.capturedOn).toBe("2026-11-10");
  });

  it("flags low-confidence CAP-02 output for review and handles monthly token budget exhaustion honestly", async () => {
    await seedMarketRates();
    const client = await activeClient("budgetcap@example.com", "Kamran Shah");
    const created = await createProject(client.id, { title: "Multi-branch pharmacy POS" });
    let studio = await saveProjectDraft(client.id, created.project.id, {
      content: posDraft(48_000_000),
      expectedRevision: created.draftRevision,
    });

    const mock = createMockAiProvider([
      {
        kind: "ok",
        output: {
          selectedComparables: [{ id: "MR-ECM-004", reason: "Roughly comparable POS scope." }],
          advice: "Confirm offline sync conflict rules before locking budget.",
          confidence: 0.6, // Below CAP-02 default threshold 0.75
        },
      },
    ]);
    startWorker(mock);

    await requestBudgetRealismCheck(client.id, created.project.id);
    const reviewed = await waitForAssessmentTerminal(created.project.id);
    expect(reviewed.status).toBe("Completed");
    expect(reviewed.confidence).toBeCloseTo(0.6, 5);
    expect(reviewed.needsHumanReview).toBe(true);

    // Exhaust the monthly token budget by recording usage on the completed job.
    await db.aiTokenUsage.create({
      data: {
        jobId: reviewed.aiJobId!,
        periodMonth: utcMonthKey(new Date()),
        provider: "mock",
        model: "gemini-3.5-flash-lite",
        attempt: 99,
        inputTokens: 1_000_000,
        outputTokens: 0,
        totalTokens: 1_000_000,
      },
    });

    studio = await saveProjectDraft(client.id, created.project.id, {
      content: posDraft(49_000_000),
      expectedRevision: studio.draftRevision,
    });
    const exhausted = await requestBudgetRealismCheck(client.id, created.project.id);
    expect(exhausted.status).toBe("Failed");
    expect(exhausted.assessment.rating).toBeNull();
    expect(exhausted.assessment.label).toBe("Check pending");
    expect(exhausted.assessment.errorCode).toBe("AI_BUDGET_EXHAUSTED");
    expect(studio.draftRevision).toBeGreaterThan(0);
  });
});
