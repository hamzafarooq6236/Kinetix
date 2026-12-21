import type { Worker } from "bullmq";
import type IORedis from "ioredis";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as submitJobRoute } from "@/app/api/ai/jobs/route";
import { GET as getJobRoute } from "@/app/api/ai/jobs/[id]/route";
import { GET as streamJobRoute } from "@/app/api/ai/jobs/[id]/stream/route";
import {
  AI_AUDIT_ACTIONS,
  AiServiceError,
  ensureAiConfigSeeded,
  getActiveAiConfig,
  getAiConfigDrift,
  getAiTokenBudgetStatus,
  listActiveAiConfigs,
  openAiJobEventStream,
  submitAiJob,
} from "@/server/ai-service";
import { setBreachCheckDepsForTests } from "@/server/auth/breach-check";
import { getCurrentSession, registerAccount, signInAccount } from "@/server/auth-service";
import { setAiProviderForTests } from "@/server/infra/ai-provider";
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
import { utcMonthKey } from "@/server/rules/ai";
import { createAiWorker } from "@/worker/ai-runtime";
import {
  cleanupTestRedisPrefix,
  getTestRedisPrefix,
  resetTestDatabase,
} from "../helpers/integration";
import { type MockAiProvider, createMockAiProvider } from "../helpers/mock-ai-provider";

const GOOD_OUTPUT = {
  reply: "A bakery wants an ordering website.",
  questions: ["Do you need online payments?"],
  suggestions: [],
  confidence: 0.92,
};
const PROJECT_ID = "prj-runtime";
const BRIEF = {
  projectId: PROJECT_ID,
  message: "I run a bakery in Lahore and need a website for online orders.",
};

interface SseFrame {
  event: string;
  data: Record<string, unknown>;
}

async function readSse(stream: ReadableStream<Uint8Array>, timeoutMs = 15_000): Promise<SseFrame[]> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const timer = setTimeout(() => void reader.cancel(), timeoutMs);
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
    }
  } finally {
    clearTimeout(timer);
  }
  return buffer
    .split("\n\n")
    .filter((block) => block.includes("event: "))
    .map((block) => {
      const event = /event: (.+)/.exec(block)?.[1] ?? "";
      const data = JSON.parse(/data: (.+)/.exec(block)?.[1] ?? "{}") as Record<string, unknown>;
      return { event, data };
    });
}

function cookieHeaders(setCookies: readonly string[]): Headers {
  const pairs = setCookies.map((entry) => entry.split(";")[0]?.trim()).filter(Boolean);
  return new Headers({ cookie: pairs.join("; ") });
}

async function signedInClient(email: string): Promise<{ accountId: string; headers: Headers }> {
  const password = "saffron harbor lantern 7781";
  const reg = await registerAccount({ email, password, displayName: "Ayesha Khan", role: "Client" });
  const signIn = await signInAccount({ email, password }, new Headers());
  return { accountId: reg.account.id, headers: cookieHeaders(signIn.setCookies) };
}

async function waitForJob(jobId: string, statuses: string[], timeoutMs = 20_000) {
  const start = Date.now();
  for (;;) {
    const row = await db.aiJob.findUniqueOrThrow({ where: { id: jobId } });
    if (statuses.includes(row.status)) return row;
    if (Date.now() - start > timeoutMs) {
      throw new Error(`Job ${jobId} stuck in ${row.status}; expected ${statuses.join("/")}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

describe("AI job runtime tracer (Ticket #10 / Module 10)", () => {
  const emailCapture = createMemoryEmailTransport();
  let worker: Worker | null = null;
  let workerConnections: IORedis[] = [];

  function startWorker(mock: MockAiProvider | null, attemptTimeoutMs?: number) {
    const connection = createWorkerConnection();
    const publisher = createWorkerConnection();
    workerConnections = [connection, publisher];
    worker = createAiWorker({
      connection,
      publisher,
      prefix: getTestRedisPrefix(),
      provider: () => mock?.provider ?? null,
      attemptTimeoutMs,
    });
    worker.on("error", () => {});
    return worker;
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
    if (worker) await worker.close(true);
    worker = null;
    for (const conn of workerConnections) await conn.quit().catch(() => conn.disconnect());
    workerConnections = [];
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

  it("seeds AiConfigVersion v1 for all 12 functions from .env only when empty, after which the database wins", async () => {
    const env = getEnv();
    expect(await ensureAiConfigSeeded()).toEqual({ seeded: true });
    expect(await ensureAiConfigSeeded()).toEqual({ seeded: false });
    expect(await db.aiConfigVersion.count()).toBe(12);

    const ag01 = await getActiveAiConfig("AG-01");
    expect(ag01).toMatchObject({ version: 1, model: env.AI_MODEL_PRIMARY, source: "env-seed", threshold: 0.8 });
    expect((await getActiveAiConfig("CAP-07"))?.model).toBe(env.AI_MODEL_FAST);

    await db.aiConfigVersion.create({
      data: {
        functionId: "CAP-01",
        version: 2,
        model: "gemini-3.6-flash",
        instructions: "Edited by an Admin",
        threshold: 0.75,
        reason: "Testing a newer model",
      },
    });
    expect(await ensureAiConfigSeeded()).toEqual({ seeded: false });
    const active = await listActiveAiConfigs();
    expect(active).toHaveLength(12);
    expect(active.find((c) => c.functionId === "CAP-01")).toMatchObject({ version: 2, model: "gemini-3.6-flash" });
    expect(await getAiConfigDrift()).toEqual([
      { functionId: "CAP-01", envModel: env.AI_MODEL_FAST, activeModel: "gemini-3.6-flash" },
    ]);
    expect(await db.auditEvent.count({ where: { action: AI_AUDIT_ACTIONS.AI_CONFIG_SEEDED } })).toBe(1);
  });

  it("acknowledges a submission in under 1s, streams step events and token chunks over SSE, and records the config version and token usage", async () => {
    const mock = createMockAiProvider([{ kind: "ok", output: GOOD_OUTPUT }]);
    const client = await signedInClient("ayesha.ai@example.pk");
    const other = await signedInClient("bilal.ai@example.pk");

    const started = performance.now();
    const submitResponse = await submitJobRoute(
      new NextRequest("http://localhost/api/ai/jobs", {
        method: "POST",
        headers: { ...Object.fromEntries(client.headers), "content-type": "application/json" },
        body: JSON.stringify({ functionId: "AG-01", input: BRIEF }),
      }),
    );
    const ackMs = performance.now() - started;
    expect(submitResponse.status).toBe(202);
    expect(ackMs).toBeLessThan(1000);
    const { jobId, status } = (await submitResponse.json()) as { jobId: string; status: string };
    expect(status).toBe("Queued");

    // Unauthenticated and cross-account access are refused.
    const ctx = { params: Promise.resolve({ id: jobId }) };
    expect((await streamJobRoute(new NextRequest(`http://localhost/api/ai/jobs/${jobId}/stream`), ctx)).status).toBe(401);
    expect(
      (await getJobRoute(new NextRequest(`http://localhost/api/ai/jobs/${jobId}`, { headers: other.headers }), {
        params: Promise.resolve({ id: jobId }),
      })).status,
    ).toBe(404);

    const streamResponse = await streamJobRoute(
      new NextRequest(`http://localhost/api/ai/jobs/${jobId}/stream`, { headers: client.headers }),
      { params: Promise.resolve({ id: jobId }) },
    );
    expect(streamResponse.status).toBe(200);
    expect(streamResponse.headers.get("content-type")).toContain("text/event-stream");

    startWorker(mock);
    const frames = await readSse(streamResponse.body!);
    const events = frames.map((f) => f.event);
    expect(events[0]).toBe("snapshot");
    expect(events.at(-1)).toBe("completed");
    const steps = frames.filter((f) => f.event === "step").map((f) => f.data.step);
    expect(steps).toEqual(["validating-input", "calling-model", "validating-output"]);
    const tokens = frames.filter((f) => f.event === "token").map((f) => String(f.data.delta));
    expect(tokens.length).toBeGreaterThan(1);
    expect(JSON.parse(tokens.join(""))).toEqual(GOOD_OUTPUT);
    expect(frames.filter((f) => f.event === "status").map((f) => f.data.status)).toEqual([
      "Queued",
      "Running",
      "Completed",
    ]);

    const job = await waitForJob(jobId, ["Completed"]);
    const ag01 = await getActiveAiConfig("AG-01");
    expect(job.configVersionId).toBe(ag01?.id);
    expect(job.result).toEqual(GOOD_OUTPUT);
    expect(job).toMatchObject({ attempts: 1, provider: "mock", model: ag01?.model, confidence: 0.92, needsHumanReview: false });
    expect(mock.calls).toHaveLength(1);
    expect(mock.calls[0]?.model).toBe(ag01?.model);

    const usage = await db.aiTokenUsage.findMany({ where: { jobId } });
    expect(usage).toHaveLength(1);
    expect(usage[0]).toMatchObject({ totalTokens: 30, periodMonth: utcMonthKey(new Date()) });
    expect((await getAiTokenBudgetStatus()).used).toBe(30);

    const view = await getJobRoute(
      new NextRequest(`http://localhost/api/ai/jobs/${jobId}`, { headers: client.headers }),
      { params: Promise.resolve({ id: jobId }) },
    );
    const body = (await view.json()) as { job: { status: string; configVersion: { version: number } } };
    expect(body.job.status).toBe("Completed");
    expect(body.job.configVersion.version).toBe(1);
  });

  it("runs at most 2 AI jobs concurrently", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const mock = createMockAiProvider([{ kind: "ok", output: GOOD_OUTPUT, gate }]);
    const jobIds: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      const sub = await submitAiJob({
        accountId: "acct-concurrency",
        functionId: "AG-01",
        input: { projectId: PROJECT_ID, message: `Concurrency brief number ${i} for a bakery website` },
      });
      jobIds.push(sub.jobId);
    }
    startWorker(mock);

    const start = Date.now();
    while (mock.active < 2 && Date.now() - start < 5000) await new Promise((r) => setTimeout(r, 25));
    await new Promise((r) => setTimeout(r, 400));
    expect(mock.active).toBe(2);
    expect(await db.aiJob.count({ where: { status: "Running" } })).toBe(2);

    release();
    for (const id of jobIds) await waitForJob(id, ["Completed"]);
    expect(mock.maxConcurrent).toBe(2);
  });

  it("retries 429 and 5xx with 2s then 4s backoff and succeeds on the 3rd and final attempt", { timeout: 30_000 }, async () => {
    const mock = createMockAiProvider([
      { kind: "status", statusCode: 429 },
      { kind: "status", statusCode: 503 },
      { kind: "ok", output: GOOD_OUTPUT },
    ]);
    startWorker(mock);
    const { jobId } = await submitAiJob({ accountId: "acct-retry", functionId: "AG-01", input: BRIEF });
    const job = await waitForJob(jobId, ["Completed", "Failed"], 25_000);

    expect(job.status).toBe("Completed");
    expect(job.attempts).toBe(3);
    expect(mock.calls).toHaveLength(3);
    const [first, second, third] = mock.calls.map((c) => c.startedAt);
    expect(second! - first!).toBeGreaterThanOrEqual(1900);
    expect(second! - first!).toBeLessThan(3500);
    expect(third! - second!).toBeGreaterThanOrEqual(3900);
  });

  it("aborts each attempt at the per-attempt timeout and fails after 3 attempts in total", { timeout: 30_000 }, async () => {
    const mock = createMockAiProvider([{ kind: "hang" }]);
    startWorker(mock, 200);
    const { jobId } = await submitAiJob({ accountId: "acct-timeout", functionId: "AG-01", input: BRIEF });
    const job = await waitForJob(jobId, ["Completed", "Failed"], 25_000);

    expect(job).toMatchObject({ status: "Failed", errorCode: "TIMEOUT", attempts: 3 });
    expect(mock.calls).toHaveLength(3);
    expect(mock.calls.every((c) => c.aborted)).toBe(true);
  });

  it("retries schema-invalid output once then fails, and never retries a safety block", { timeout: 30_000 }, async () => {
    const schemaMock = createMockAiProvider([{ kind: "schema" }]);
    startWorker(schemaMock);
    const schemaJob = await submitAiJob({ accountId: "acct-schema", functionId: "AG-01", input: BRIEF });
    const failedSchema = await waitForJob(schemaJob.jobId, ["Completed", "Failed"]);
    expect(failedSchema).toMatchObject({ status: "Failed", errorCode: "SCHEMA_INVALID", attempts: 2, schemaFailures: 2 });
    expect(schemaMock.calls).toHaveLength(2);
    // Usage from malformed attempts still counts toward the budget.
    expect(await db.aiTokenUsage.count({ where: { jobId: schemaJob.jobId } })).toBe(2);

    await worker!.close();
    for (const conn of workerConnections) await conn.quit();

    const safetyMock = createMockAiProvider([{ kind: "safety" }]);
    startWorker(safetyMock);
    const safetyJob = await submitAiJob({ accountId: "acct-safety", functionId: "AG-01", input: BRIEF });
    const failedSafety = await waitForJob(safetyJob.jobId, ["Completed", "Failed"]);
    expect(failedSafety).toMatchObject({ status: "Failed", errorCode: "SAFETY_BLOCKED", attempts: 1 });
    expect(safetyMock.calls).toHaveLength(1);

    const log = await openAiJobEventStream({
      accountId: "acct-safety",
      jobId: safetyJob.jobId,
      isSessionActive: async () => true,
    });
    const frames = await readSse(log);
    expect(frames.at(-1)).toMatchObject({ event: "failed", data: { code: "SAFETY_BLOCKED" } });
  });

  it("fails honestly with DEADLINE_EXCEEDED past the submission deadline and AI_UNAVAILABLE without a provider", async () => {
    const mock = createMockAiProvider([{ kind: "ok", output: GOOD_OUTPUT }]);
    const late = await submitAiJob(
      { accountId: "acct-deadline", functionId: "AG-01", input: BRIEF },
      { deadlineMs: 1 },
    );
    await new Promise((r) => setTimeout(r, 20));
    startWorker(mock);
    expect(await waitForJob(late.jobId, ["Completed", "Failed"])).toMatchObject({
      status: "Failed",
      errorCode: "DEADLINE_EXCEEDED",
    });
    expect(mock.calls).toHaveLength(0);

    await worker!.close();
    for (const conn of workerConnections) await conn.quit();
    startWorker(null);
    const unavailable = await submitAiJob({ accountId: "acct-nokey", functionId: "AG-01", input: BRIEF });
    expect(await waitForJob(unavailable.jobId, ["Completed", "Failed"])).toMatchObject({
      status: "Failed",
      errorCode: "AI_UNAVAILABLE",
    });
  });

  it("limits each account to 10 jobs per 15 minutes with idempotency keyed on account and function", async () => {
    const accountId = "acct-ratelimit";
    const first = await submitAiJob({ accountId, functionId: "AG-01", input: BRIEF });
    const repeat = await submitAiJob({ accountId, functionId: "AG-01", input: { ...BRIEF } });
    expect(repeat).toMatchObject({ jobId: first.jobId, deduplicated: true });

    for (let i = 1; i < 10; i += 1) {
      await submitAiJob({ accountId, functionId: "AG-01", input: { projectId: PROJECT_ID, message: `Distinct bakery brief number ${i}` } });
    }
    await expect(
      submitAiJob({ accountId, functionId: "AG-01", input: { projectId: PROJECT_ID, message: "The eleventh distinct brief here" } }),
    ).rejects.toMatchObject({ code: "RATE_LIMITED", status: 429 });
    try {
      await submitAiJob({ accountId, functionId: "AG-01", input: { projectId: PROJECT_ID, message: "The twelfth distinct brief here" } });
    } catch (error) {
      expect(error).toBeInstanceOf(AiServiceError);
      expect((error as AiServiceError).retryAfterMs).toBeGreaterThan(14 * 60 * 1000);
    }
    expect(await db.aiJob.count({ where: { accountId } })).toBe(10);

    // Another account has its own window; unknown, unrunnable and invalid inputs are refused.
    await expect(submitAiJob({ accountId: "acct-other", functionId: "AG-01", input: BRIEF })).resolves.toMatchObject({
      deduplicated: false,
    });
    await expect(submitAiJob({ accountId, functionId: "XX-99", input: BRIEF })).rejects.toMatchObject({
      code: "INVALID_FUNCTION",
    });
    await expect(submitAiJob({ accountId, functionId: "CAP-04", input: BRIEF })).rejects.toMatchObject({
      code: "FUNCTION_NOT_RUNNABLE",
    });
    await expect(
      submitAiJob({ accountId: "acct-x", functionId: "AG-01", input: { projectId: PROJECT_ID, message: "long enough brief", extra: true } }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });

  it("refuses new jobs with an explicit BudgetExhausted state once the global monthly token budget is used up", async () => {
    const budget = getEnv().AI_MONTHLY_TOKEN_BUDGET;
    const seedJob = await submitAiJob({ accountId: "acct-budget", functionId: "AG-01", input: BRIEF });
    const usageRow = {
      jobId: seedJob.jobId,
      periodMonth: utcMonthKey(new Date()),
      provider: "mock",
      model: "gemini-3.8-flash",
      attempt: 1,
      inputTokens: 0,
      outputTokens: 0,
    };

    await db.aiTokenUsage.create({ data: { ...usageRow, totalTokens: Math.ceil(budget * 0.8) } });
    expect((await getAiTokenBudgetStatus()).state).toBe("alert");

    await db.aiTokenUsage.create({ data: { ...usageRow, attempt: 2, totalTokens: budget } });
    // Usage from a previous month does not count.
    await db.aiTokenUsage.create({ data: { ...usageRow, attempt: 3, periodMonth: "2020-01", totalTokens: budget } });
    expect((await getAiTokenBudgetStatus()).state).toBe("exhausted");

    const refused = await submitAiJob({
      accountId: "acct-budget",
      functionId: "AG-01",
      input: { projectId: PROJECT_ID, message: "A new brief submitted after the budget ran out" },
    });
    expect(refused).toMatchObject({ status: "BudgetExhausted", deduplicated: false, budget: { state: "exhausted" } });
    const row = await db.aiJob.findUniqueOrThrow({ where: { id: refused.jobId } });
    expect(row).toMatchObject({ status: "BudgetExhausted", errorCode: "AI_BUDGET_EXHAUSTED" });
    expect(await getAiQueue().getJob(refused.jobId)).toBeUndefined();

    const frames = await readSse(
      await openAiJobEventStream({ accountId: "acct-budget", jobId: refused.jobId, isSessionActive: async () => true }),
    );
    expect(frames.map((f) => f.event)).toEqual(["snapshot", "status", "budget_exhausted"]);
  });

  it("re-checks the session periodically and ends an open SSE stream once the session is revoked", async () => {
    const client = await signedInClient("revoked.stream@example.pk");
    const { jobId } = await submitAiJob({ accountId: client.accountId, functionId: "AG-01", input: BRIEF });

    const stream = await openAiJobEventStream({
      accountId: client.accountId,
      jobId,
      sessionRecheckMs: 100,
      isSessionActive: async () => (await getCurrentSession(client.headers))?.account.id === client.accountId,
    });
    setTimeout(() => {
      // PrismaPromise is lazy: it only executes once awaited/then-ed.
      void db.session.deleteMany({ where: { accountId: client.accountId } }).then(() => {});
    }, 250);

    const started = Date.now();
    const frames = await readSse(stream, 5000);
    expect(Date.now() - started).toBeLessThan(4000);
    expect(frames.map((f) => f.event)).toEqual(["snapshot", "status", "session_ended"]);
  });
});
