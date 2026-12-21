import type { Worker } from "bullmq";
import type IORedis from "ioredis";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as registryRoute } from "@/app/api/admin/ai/route";
import { GET as monitorSnapshotRoute } from "@/app/api/admin/ai/jobs/route";
import { GET as monitorStreamRoute } from "@/app/api/admin/ai/jobs/stream/route";
import {
  GET as versionsGetRoute,
  POST as versionsPostRoute,
} from "@/app/api/admin/ai/functions/[id]/versions/route";
import {
  AI_ADMIN_AUDIT_ACTIONS,
  createAiConfigVersion,
  getAiRegistry,
  openAiMonitorStream,
  type AiRegistryView,
} from "@/server/ai-admin-service";
import { AI_BUDGET_ALERT_ACTION, alertAdminsOfAiBudget } from "@/server/ai-budget-alert-service";
import {
  ensureAiConfigSeeded,
  getActiveAiConfig,
  getAiConfigDrift,
  getAiTokenBudgetStatus,
  submitAiJob,
} from "@/server/ai-service";
import { createAdminAccount } from "@/server/admin-service";
import { setBreachCheckDepsForTests } from "@/server/auth/breach-check";
import { registerAccount, signInAccount } from "@/server/auth-service";
import { closeAiQueue } from "@/server/infra/ai-queue";
import { db, disconnectDb } from "@/server/infra/db";
import { createMemoryEmailTransport, setEmailTransportForTests } from "@/server/infra/email/transport";
import { getEnv, resetEnvCache } from "@/server/infra/env";
import { closeCommandConnection, closeQueueConnection, createWorkerConnection } from "@/server/infra/redis";
import { evaluateTokenBudget, utcMonthKey } from "@/server/rules/ai";
import { createAiWorker } from "@/worker/ai-runtime";
import { cleanupTestRedisPrefix, getTestRedisPrefix, resetTestDatabase } from "../helpers/integration";
import { type MockAiProvider, createMockAiProvider } from "../helpers/mock-ai-provider";

const GOOD_OUTPUT = {
  reply: "A bakery wants an ordering website.",
  questions: ["Do you need online payments?"],
  suggestions: [],
  confidence: 0.92,
};
const PROJECT_ID = "prj-admin-ai";

function cookieHeaders(setCookies: readonly string[]): Headers {
  const pairs = setCookies.map((entry) => entry.split(";")[0]?.trim()).filter(Boolean);
  return new Headers({ cookie: pairs.join("; ") });
}

async function signedInAdmin(email: string, displayName = "Ayesha Siddiqui") {
  const password = "ivory compass granite 9041";
  const created = await createAdminAccount({ email, password, displayName });
  const signIn = await signInAccount({ email, password }, new Headers());
  return { id: created.account.id, email: created.account.email, headers: cookieHeaders(signIn.setCookies) };
}

async function signedInClient(email: string) {
  const password = "saffron harbor lantern 7781";
  const reg = await registerAccount({ email, password, displayName: "Bilal Ahmed", role: "Client" });
  const signIn = await signInAccount({ email, password }, new Headers());
  return { id: reg.account.id, headers: cookieHeaders(signIn.setCookies) };
}

function versionsCtx(id: string) {
  return { params: Promise.resolve({ id }) };
}

function postVersion(id: string, headers: Headers, body: unknown) {
  return versionsPostRoute(
    new NextRequest(`http://localhost/api/admin/ai/functions/${id}/versions`, {
      method: "POST",
      headers: { ...Object.fromEntries(headers), "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    versionsCtx(id),
  );
}

interface SseFrame {
  event: string;
  data: Record<string, unknown>;
}

/** Reads SSE frames until `done(frames)` is true (or the timeout), then cancels the stream. */
async function readSseUntil(
  stream: ReadableStream<Uint8Array>,
  done: (frames: SseFrame[]) => boolean,
  timeoutMs = 20_000,
): Promise<SseFrame[]> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  const frames: SseFrame[] = [];
  let buffer = "";
  const timer = setTimeout(() => void reader.cancel(), timeoutMs);
  try {
    for (;;) {
      const { done: ended, value } = await reader.read();
      if (ended) break;
      buffer += decoder.decode(value, { stream: true });
      let index = buffer.indexOf("\n\n");
      while (index !== -1) {
        const block = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        const event = /event: (.+)/.exec(block)?.[1];
        if (event) frames.push({ event, data: JSON.parse(/data: (.+)/.exec(block)?.[1] ?? "{}") });
        index = buffer.indexOf("\n\n");
      }
      if (done(frames)) break;
    }
  } finally {
    clearTimeout(timer);
    await reader.cancel().catch(() => {});
  }
  return frames;
}

async function waitForJob(jobId: string, statuses: string[], timeoutMs = 20_000) {
  const start = Date.now();
  for (;;) {
    const row = await db.aiJob.findUniqueOrThrow({ where: { id: jobId } });
    if (statuses.includes(row.status)) return row;
    if (Date.now() - start > timeoutMs) throw new Error(`Job ${jobId} stuck in ${row.status}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

async function seedJob(
  functionId: string,
  data: {
    status: "Queued" | "Running" | "Retrying" | "Completed" | "Failed" | "BudgetExhausted";
    confidence?: number;
    needsHumanReview?: boolean;
    latencyMs?: number;
    tokens?: number;
  },
) {
  const config = await db.aiConfigVersion.findFirstOrThrow({ where: { functionId }, orderBy: { version: "desc" } });
  const startedAt = new Date(Date.now() - 60_000);
  const job = await db.aiJob.create({
    data: {
      id: crypto.randomUUID(),
      accountId: "acct-metrics",
      functionId,
      status: data.status,
      idempotencyKey: crypto.randomUUID(),
      input: {},
      configVersionId: config.id,
      confidence: data.confidence ?? null,
      needsHumanReview: data.needsHumanReview ?? false,
      deadlineAt: new Date(Date.now() + 120_000),
      startedAt: data.latencyMs !== undefined ? startedAt : null,
      finishedAt: data.latencyMs !== undefined ? new Date(startedAt.getTime() + data.latencyMs) : null,
    },
  });
  if (data.tokens) {
    await db.aiTokenUsage.create({
      data: {
        jobId: job.id,
        periodMonth: utcMonthKey(new Date()),
        provider: "mock",
        model: config.model,
        attempt: 1,
        inputTokens: 0,
        outputTokens: data.tokens,
        totalTokens: data.tokens,
      },
    });
  }
  return job;
}

describe("Admin AI registry and job monitor (Ticket #11 / Module 10)", () => {
  const emailCapture = createMemoryEmailTransport();
  let worker: Worker | null = null;
  let workerConnections: IORedis[] = [];

  function startWorker(mock: MockAiProvider) {
    const connection = createWorkerConnection();
    const publisher = createWorkerConnection();
    workerConnections = [connection, publisher];
    worker = createAiWorker({ connection, publisher, prefix: getTestRedisPrefix(), provider: () => mock.provider });
    worker.on("error", () => {});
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

  it("ATC-83 lists all 12 functions to Admins only, with the six live ones and the rest marked Increment 2", async () => {
    const admin = await signedInAdmin("chief.admin@kinetix.pk");
    const client = await signedInClient("bilal.client@example.pk");

    expect((await registryRoute(new NextRequest("http://localhost/api/admin/ai"))).status).toBe(401);
    const forbidden = await registryRoute(new NextRequest("http://localhost/api/admin/ai", { headers: client.headers }));
    expect(forbidden.status).toBe(403);
    await expect(getAiRegistry(client.id)).rejects.toMatchObject({ code: "ADMIN_REQUIRED", status: 403 });
    expect((await monitorSnapshotRoute(new NextRequest("http://localhost/api/admin/ai/jobs", { headers: client.headers }))).status).toBe(403);
    expect((await monitorStreamRoute(new NextRequest("http://localhost/api/admin/ai/jobs/stream", { headers: client.headers }))).status).toBe(403);
    expect((await postVersion("CAP-07", client.headers, { threshold: 0.95, reason: "Client should not edit" })).status).toBe(403);
    expect((await versionsGetRoute(new NextRequest("http://localhost/api/admin/ai/functions/CAP-07/versions", { headers: client.headers }), versionsCtx("CAP-07"))).status).toBe(403);

    const response = await registryRoute(new NextRequest("http://localhost/api/admin/ai", { headers: admin.headers }));
    expect(response.status).toBe(200);
    const { registry } = (await response.json()) as { registry: AiRegistryView };
    expect(registry.functions).toHaveLength(12);
    expect(registry.liveCount).toBe(6);
    expect(registry.functions.filter((f) => f.live).map((f) => f.id)).toEqual([
      "AG-01",
      "AG-02",
      "CAP-01",
      "CAP-02",
      "CAP-03",
      "CAP-07",
    ]);
    expect(registry.functions.filter((f) => !f.live).every((f) => f.availability === "Increment 2")).toBe(true);
    const cap07 = registry.functions.find((f) => f.id === "CAP-07");
    expect(cap07).toMatchObject({ name: "Fraud Risk", config: { version: 1, source: "env-seed", threshold: 0.85 } });
    expect(registry.drift).toEqual([]);
    expect(registry.budget).toMatchObject({ state: "ok", alertPercent: 80, budget: getEnv().AI_MONTHLY_TOKEN_BUDGET });
  });

  it("ATC-54 versions model, prompt and threshold edits with a mandatory reason and an audit event, leaving earlier results pinned", async () => {
    const admin = await signedInAdmin("chief.admin@kinetix.pk");
    await ensureAiConfigSeeded();
    const v1 = await getActiveAiConfig("CAP-07");

    // Reason is mandatory; out-of-range thresholds and no-op edits are refused.
    expect((await postVersion("CAP-07", admin.headers, { threshold: 0.95 })).status).toBe(400);
    const shortReason = await postVersion("CAP-07", admin.headers, { threshold: 0.95, reason: "short" });
    expect(shortReason.status).toBe(400);
    expect(((await shortReason.json()) as { error: { code: string } }).error.code).toBe("INVALID_CONFIG");
    expect((await postVersion("CAP-07", admin.headers, { threshold: 1.1, reason: "Raise the fraud bar" })).status).toBe(400);
    const noop = await postVersion("CAP-07", admin.headers, { threshold: 0.85, reason: "Nothing actually changes" });
    expect(((await noop.json()) as { error: { code: string } }).error.code).toBe("NO_CONFIG_CHANGE");
    // Increment 2 functions are listed but not editable; unknown IDs are 404.
    expect((await postVersion("CAP-04", admin.headers, { threshold: 0.9, reason: "Not live in this increment" })).status).toBe(409);
    expect((await postVersion("CAP-99", admin.headers, { threshold: 0.9, reason: "Unknown function id" })).status).toBe(404);
    expect(await db.aiConfigVersion.count({ where: { functionId: "CAP-07" } })).toBe(1);

    // A job submitted under v1 stays pinned to v1.
    const earlier = await submitAiJob({
      accountId: "acct-pinned",
      functionId: "AG-01",
      input: { projectId: PROJECT_ID, message: "A brief submitted under version one." },
    });
    const ag01v1 = await getActiveAiConfig("AG-01");

    const created = await postVersion("CAP-07", admin.headers, {
      threshold: 0.95,
      reason: "  Hold more   postings for review ",
      expectedVersion: 1,
    });
    expect(created.status).toBe(201);
    const body = (await created.json()) as { config: { version: number; threshold: number; source: string; reason: string; createdBy: { id: string } }; auditEventId: string };
    expect(body.config).toMatchObject({ version: 2, threshold: 0.95, source: "admin", reason: "Hold more postings for review", createdBy: { id: admin.id } });

    const rows = await db.aiConfigVersion.findMany({ where: { functionId: "CAP-07" }, orderBy: { version: "asc" } });
    expect(rows.map((r) => r.version)).toEqual([1, 2]);
    expect(rows[0]).toMatchObject({ id: v1?.id, threshold: 0.85 }); // v1 untouched
    expect(rows[1]).toMatchObject({ model: v1?.model, instructions: v1?.instructions, createdById: admin.id });

    const audit = await db.auditEvent.findUniqueOrThrow({ where: { id: body.auditEventId } });
    expect(audit).toMatchObject({
      actorId: admin.id,
      action: AI_ADMIN_AUDIT_ACTIONS.AI_CONFIG_VERSIONED,
      targetType: "AiConfigVersion",
      targetId: rows[1]?.id,
      reason: "Hold more postings for review",
    });
    expect(audit.detail).toEqual({
      functionId: "CAP-07",
      fromVersion: 1,
      toVersion: 2,
      changes: { threshold: { from: 0.85, to: 0.95 } },
    });

    // A stale editor is refused instead of silently overwriting.
    const stale = await postVersion("CAP-07", admin.headers, { threshold: 0.9, reason: "Editing from an old tab", expectedVersion: 1 });
    expect(stale.status).toBe(409);
    expect(((await stale.json()) as { error: { code: string } }).error.code).toBe("CONFIG_VERSION_CONFLICT");

    // Model + prompt edit on AG-01; the earlier job keeps its pinned version.
    const ag01v2 = await createAiConfigVersion({
      adminId: admin.id,
      functionId: "AG-01",
      model: "gemini-3.9-pro",
      instructions: "You are ScopeScribe. Ask at most three questions.",
      reason: "Trial the newer primary model",
    });
    expect(ag01v2.config.version).toBe(2);
    expect((await db.aiJob.findUniqueOrThrow({ where: { id: earlier.jobId } })).configVersionId).toBe(ag01v1?.id);
    const later = await submitAiJob({
      accountId: "acct-pinned",
      functionId: "AG-01",
      input: { projectId: PROJECT_ID, message: "A brief submitted under version two." },
    });
    expect((await db.aiJob.findUniqueOrThrow({ where: { id: later.jobId } })).configVersionId).toBe(ag01v2.config.id);
    const agAudit = await db.auditEvent.findFirstOrThrow({ where: { targetId: ag01v2.config.id } });
    expect(agAudit.detail).toMatchObject({
      changes: {
        model: { from: ag01v1?.model, to: "gemini-3.9-pro" },
        instructions: { toLength: "You are ScopeScribe. Ask at most three questions.".length },
      },
    });

    const history = await versionsGetRoute(
      new NextRequest("http://localhost/api/admin/ai/functions/CAP-07/versions", { headers: admin.headers }),
      versionsCtx("CAP-07"),
    );
    const { versions } = (await history.json()) as { versions: { version: number }[] };
    expect(versions.map((v) => v.version)).toEqual([2, 1]);
  });

  it("warns when the .env default model differs from the active configuration", async () => {
    const admin = await signedInAdmin("chief.admin@kinetix.pk");
    await createAiConfigVersion({
      adminId: admin.id,
      functionId: "CAP-01",
      model: "gemini-3.6-flash",
      reason: "Testing a newer fast model",
    });
    const registry = await getAiRegistry(admin.id);
    const env = getEnv();
    const expectedDrift = [{ functionId: "CAP-01", envModel: env.AI_MODEL_FAST, activeModel: "gemini-3.6-flash" }];
    expect(registry.drift).toEqual(expectedDrift);
    expect(await getAiConfigDrift()).toEqual(expectedDrift);
    expect(registry.functions.find((f) => f.id === "CAP-01")).toMatchObject({
      envModel: env.AI_MODEL_FAST,
      drift: { activeModel: "gemini-3.6-flash" },
      config: { version: 2, model: "gemini-3.6-flash" },
    });
    expect(registry.functions.find((f) => f.id === "CAP-02")?.drift).toBeNull();

    // Changing .env after v1 was seeded raises a drift warning while the DB version still wins.
    const previousPrimary = process.env.AI_MODEL_PRIMARY;
    process.env.AI_MODEL_PRIMARY = "gemini-4.0-flash";
    resetEnvCache();
    try {
      const afterEnvChange = await getAiRegistry(admin.id);
      const ag01 = afterEnvChange.functions.find((f) => f.id === "AG-01");
      expect(ag01).toMatchObject({
        envModel: "gemini-4.0-flash",
        config: { version: 1, model: env.AI_MODEL_PRIMARY },
        drift: { functionId: "AG-01", envModel: "gemini-4.0-flash", activeModel: env.AI_MODEL_PRIMARY },
      });
      expect(afterEnvChange.drift.map((d) => d.functionId).sort()).toEqual([
        "AG-01",
        "AG-03",
        "CAP-01",
        "CAP-05",
      ]);
      expect(await getAiConfigDrift()).toEqual(afterEnvChange.drift);
    } finally {
      if (previousPrimary === undefined) delete process.env.AI_MODEL_PRIMARY;
      else process.env.AI_MODEL_PRIMARY = previousPrimary;
      resetEnvCache();
    }
  });

  it("emails and notifies every Admin once when usage reaches 80% of the monthly budget", async () => {
    const first = await signedInAdmin("chief.admin@kinetix.pk", "Ayesha Siddiqui");
    const second = await signedInAdmin("ops.admin@kinetix.pk", "Usman Tariq");
    const client = await signedInClient("bilal.client@example.pk");
    await ensureAiConfigSeeded();
    const budget = getEnv().AI_MONTHLY_TOKEN_BUDGET;
    emailCapture.clear(); // drop the Client's registration email

    // Below 80%: nothing.
    const seed = await seedJob("AG-01", { status: "Completed", tokens: Math.floor(budget * 0.8) - 1 });
    await getAiRegistry(first.id);
    expect(await db.notification.count()).toBe(0);
    expect(emailCapture.sent).toHaveLength(0);

    // Crossing 80%: the next submission alerts both Admins (never the Client).
    await db.aiTokenUsage.create({
      data: { jobId: seed.id, periodMonth: utcMonthKey(new Date()), provider: "mock", model: "m", attempt: 2, inputTokens: 0, outputTokens: 1, totalTokens: 1 },
    });
    expect((await getAiTokenBudgetStatus()).state).toBe("alert");
    await submitAiJob({
      accountId: client.id,
      functionId: "AG-01",
      input: { projectId: PROJECT_ID, message: "A brief submitted near the budget." },
    });

    const notes = await db.notification.findMany({ orderBy: { accountId: "asc" } });
    expect(notes.map((n) => n.accountId).sort()).toEqual([first.id, second.id].sort());
    expect(notes[0]).toMatchObject({ title: `AI budget 80% used for ${utcMonthKey(new Date())}`, link: "/admin/ai" });
    expect(emailCapture.sent.map((m) => m.intendedTo).sort()).toEqual([first.email, second.email].sort());
    expect(emailCapture.sent[0]?.subject).toContain("80% used");
    expect(emailCapture.sent[0]?.headers?.["X-Kinetix-Purpose"]).toBe("AiBudgetAlert");

    // Idempotent: further submissions, registry views and concurrent checks send nothing more.
    await submitAiJob({
      accountId: client.id,
      functionId: "AG-01",
      input: { projectId: PROJECT_ID, message: "Another brief near the budget." },
    });
    await getAiRegistry(first.id);
    const status = await getAiTokenBudgetStatus();
    const racing = await Promise.all([alertAdminsOfAiBudget(status), alertAdminsOfAiBudget(status)]);
    expect(racing.every((r) => !r.sent)).toBe(true);
    expect(await db.notification.count()).toBe(2);
    expect(emailCapture.sent).toHaveLength(2);
    expect(await db.auditEvent.count({ where: { action: AI_BUDGET_ALERT_ACTION } })).toBe(1);

    // A new month alerts again.
    const nextMonth = await alertAdminsOfAiBudget(evaluateTokenBudget(budget, budget), {
      now: () => new Date(Date.UTC(2099, 0, 3)),
    });
    expect(nextMonth).toMatchObject({ sent: true, alertKey: "2099-01:80", recipients: 2 });
    expect(await db.notification.count()).toBe(4);
  });

  it("does not consume the monthly alert while no Admin exists to receive it", async () => {
    const status = evaluateTokenBudget(900, 1000);
    expect(await alertAdminsOfAiBudget(status)).toMatchObject({ sent: false, recipients: 0 });
    expect(await db.auditEvent.count({ where: { action: AI_BUDGET_ALERT_ACTION } })).toBe(0);
    await signedInAdmin("late.admin@kinetix.pk");
    expect(await alertAdminsOfAiBudget(status)).toMatchObject({ sent: true, recipients: 1 });
  });

  it("shows usage, success rate, confidence, latency and intervention frequency per function", async () => {
    const admin = await signedInAdmin("chief.admin@kinetix.pk");
    await ensureAiConfigSeeded();
    await seedJob("CAP-07", { status: "Completed", confidence: 0.9, needsHumanReview: false, latencyMs: 1000, tokens: 100 });
    await seedJob("CAP-07", { status: "Completed", confidence: 0.7, needsHumanReview: true, latencyMs: 3000, tokens: 50 });
    await seedJob("CAP-07", { status: "Failed", tokens: 25 });
    await seedJob("CAP-07", { status: "Running" });
    await seedJob("CAP-01", { status: "BudgetExhausted" });

    const registry = await getAiRegistry(admin.id);
    const cap07 = registry.functions.find((f) => f.id === "CAP-07")?.metrics;
    expect(cap07).toMatchObject({
      total: 4,
      active: 1,
      completed: 2,
      failed: 1,
      needsReview: 1,
      tokens: 175,
      avgLatencyMs: 2000,
      interventionRate: 0.5,
    });
    expect(cap07?.successRate).toBeCloseTo(2 / 3);
    expect(cap07?.avgConfidence).toBeCloseTo(0.8);
    expect(registry.functions.find((f) => f.id === "CAP-01")?.metrics).toMatchObject({ total: 1, budgetExhausted: 1, failureRate: 1 });
    expect(registry.functions.find((f) => f.id === "CAP-09")?.metrics).toMatchObject({ total: 0, successRate: null });
  });

  it("streams live job status (queued, running, retrying, failed, completed) to the Admin monitor", async () => {
    const admin = await signedInAdmin("chief.admin@kinetix.pk");
    const mock = createMockAiProvider([
      { kind: "status", statusCode: 503 },
      { kind: "ok", output: GOOD_OUTPUT },
      { kind: "status", statusCode: 400 },
    ]);

    const response = await monitorStreamRoute(
      new NextRequest("http://localhost/api/admin/ai/jobs/stream", { headers: admin.headers }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");

    let failedJobId: string | null = null;
    const framesPromise = readSseUntil(response.body!, (frames) =>
      frames.some((f) => f.event === "job" && (f.data.job as { id: string; status: string }).id === failedJobId && (f.data.job as { status: string }).status === "Failed"),
    );

    // Give the subscription a moment before work starts.
    await new Promise((resolve) => setTimeout(resolve, 200));
    startWorker(mock);
    const first = await submitAiJob({
      accountId: "acct-monitor",
      functionId: "AG-01",
      input: { projectId: PROJECT_ID, message: "First brief for the live monitor." },
    });
    await waitForJob(first.jobId, ["Completed"]);
    const second = await submitAiJob({
      accountId: "acct-monitor",
      functionId: "AG-01",
      input: { projectId: PROJECT_ID, message: "Second brief for the live monitor." },
    });
    failedJobId = second.jobId;
    await waitForJob(second.jobId, ["Failed"]);

    const frames = await framesPromise;
    expect(frames[0]?.event).toBe("snapshot");
    const statusesFor = (id: string) =>
      frames
        .filter((f) => f.event === "job" && (f.data.job as { id: string }).id === id && f.data.event === "status")
        .map((f) => (f.data.job as { status: string }).status);
    expect(statusesFor(first.jobId)).toEqual(["Queued", "Running", "Retrying", "Running", "Completed"]);
    expect(statusesFor(second.jobId)).toEqual(["Queued", "Running", "Failed"]);
    // Token chunks never reach the monitor channel.
    expect(frames.some((f) => f.data.event === "token")).toBe(false);
    const completedJob = frames.findLast((f) => (f.data.job as { id: string } | undefined)?.id === first.jobId)?.data.job;
    expect(completedJob).toMatchObject({ functionId: "AG-01", functionName: "PRD Generation", attempts: 2, configVersion: 1 });

    const snapshot = await monitorSnapshotRoute(new NextRequest("http://localhost/api/admin/ai/jobs", { headers: admin.headers }));
    const body = (await snapshot.json()) as { jobs: { id: string; status: string }[]; counts: Record<string, number> };
    expect(body.counts).toMatchObject({ Completed: 1, Failed: 1, Queued: 0, Running: 0, Retrying: 0 });
    expect(body.jobs.map((j) => j.id)).toEqual([second.jobId, first.jobId]);
  }, 40_000);

  it("alerts Admins immediately when a worker job pushes usage across 80% of the monthly budget", async () => {
    const admin = await signedInAdmin("chief.admin@kinetix.pk", "Ayesha Siddiqui");
    const client = await signedInClient("bilal.client@example.pk");
    await ensureAiConfigSeeded();
    const budget = getEnv().AI_MONTHLY_TOKEN_BUDGET;
    emailCapture.clear();

    // Start 10 tokens below 80%; submitting a job stays under 80% so no alert fires yet.
    await seedJob("AG-01", { status: "Completed", tokens: Math.floor(budget * 0.8) - 10 });
    const mock = createMockAiProvider([{ kind: "ok", output: GOOD_OUTPUT }]);
    startWorker(mock);

    const submitted = await submitAiJob({
      accountId: client.id,
      functionId: "AG-01",
      input: { projectId: PROJECT_ID, message: "A brief whose worker completion crosses eighty percent." },
    });
    expect(submitted.budget.state).toBe("ok");

    await waitForJob(submitted.jobId, ["Completed"]);

    // Worker usage (+30 tokens) pushed total >= 80%: Admin is alerted immediately without another submission.
    expect((await getAiTokenBudgetStatus()).state).toBe("alert");
    const notes = await db.notification.findMany({ where: { accountId: admin.id } });
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ link: "/admin/ai" });
    expect(emailCapture.sent).toHaveLength(1);
    expect(emailCapture.sent[0]?.intendedTo).toBe(admin.email);
    expect(emailCapture.sent[0]?.headers?.["X-Kinetix-Purpose"]).toBe("AiBudgetAlert");

    // Subsequent registry view stays idempotent (still 1 notification and 1 email).
    await getAiRegistry(admin.id);
    expect(await db.notification.count()).toBe(1);
    expect(emailCapture.sent).toHaveLength(1);
  });

  it("closes the Admin live monitor SSE stream with session_ended when the session becomes inactive", async () => {
    const admin = await signedInAdmin("chief.admin@kinetix.pk");
    let active = true;
    const stream = await openAiMonitorStream({
      adminId: admin.id,
      isSessionActive: async () => active,
      sessionRecheckMs: 50,
      heartbeatMs: 60_000,
    });

    const framesPromise = readSseUntil(
      stream,
      (frames) => frames.some((f) => f.event === "session_ended"),
      5_000,
    );
    await new Promise((resolve) => setTimeout(resolve, 40));
    active = false;
    const frames = await framesPromise;

    expect(frames[0]?.event).toBe("snapshot");
    expect(frames.some((f) => f.event === "session_ended")).toBe(true);
  });
});
