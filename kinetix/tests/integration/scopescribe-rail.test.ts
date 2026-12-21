import type { Worker } from "bullmq";
import type IORedis from "ioredis";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  GET as chatGetRoute,
  POST as chatPostRoute,
} from "@/app/api/projects/[id]/chat/route";
import { POST as adoptSuggestionRoute } from "@/app/api/projects/[id]/chat/suggestions/[suggestionId]/adopt/route";
import { POST as dismissSuggestionRoute } from "@/app/api/projects/[id]/chat/suggestions/[suggestionId]/dismiss/route";
import { POST as retryTurnRoute } from "@/app/api/projects/[id]/chat/turns/[turnId]/retry/route";
import {
  ensureAiConfigSeeded,
  openAiJobEventStream,
} from "@/server/ai-service";
import { AUDIT_ACTIONS } from "@/server/audit-service";
import { setBreachCheckDepsForTests } from "@/server/auth/breach-check";
import {
  confirmEmail,
  registerAccount,
  signInAccount,
} from "@/server/auth-service";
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
import { extractStreamingReply } from "@/server/rules/scopescribe-chat";
import {
  ScopeScribeChatError,
  adoptScopeScribeSuggestion,
  dismissScopeScribeSuggestion,
  getScopeScribeConversation,
  retryScopeScribeTurn,
  sendScopeScribeMessage,
} from "@/server/scopescribe-chat-service";
import {
  ScopingServiceError,
  createProject,
  getOwnedPrdDraft,
  getProjectStudio,
  patchProjectDraft,
} from "@/server/scoping-service";
import { createAiWorker } from "@/worker/ai-runtime";
import {
  cleanupTestRedisPrefix,
  getTestRedisPrefix,
  resetTestDatabase,
} from "../helpers/integration";
import {
  type MockAiProvider,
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

interface TestAccount {
  id: string;
  cookie: string;
}

async function activeClient(email: string, name: string): Promise<TestAccount> {
  const password = "velvet compass cedar 4419";
  const reg = await registerAccount({
    email,
    password,
    displayName: name,
    role: "Client",
  });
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

interface SseFrame {
  event: string;
  data: Record<string, unknown>;
}

async function readSse(
  stream: ReadableStream<Uint8Array>,
  timeoutMs = 15_000,
): Promise<SseFrame[]> {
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
      const data = JSON.parse(
        /data: (.+)/.exec(block)?.[1] ?? "{}",
      ) as Record<string, unknown>;
      return { event, data };
    });
}

describe("AG-01 conversational ScopeScribe rail (Ticket #13 / Module 2)", () => {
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
    for (const conn of workerConnections) {
      await conn.quit().catch(() => conn.disconnect());
    }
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

  it("queues an AG-01 turn under 1s, streams live tokens, persists provisional cards with AiConfigVersion, and obeys R08", async () => {
    const client = await activeClient("client.rail1@example.test", "Amina Tariq");
    const project = await createProject(client.id, { title: "Multi-branch pharmacy POS" });
    await ensureAiConfigSeeded();

    let releaseModel!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseModel = resolve;
    });

    const mock = createMockAiProvider([
      {
        kind: "ok",
        gate,
        output: {
          reply: "Got it — a multi-branch pharmacy POS with offline sales. Two quick questions before we lock milestones.",
          questions: [
            "How quickly must queued offline sales reconcile once internet returns?",
            "Do branch managers transfer stock between branches?",
          ],
          suggestions: [
            {
              section: "goals",
              text: "Allow 6 pharmacy branches to keep selling offline and sync stock to head office.",
              rationale: "Captures the core problem statement in Goals.",
            },
            {
              section: "deliverables",
              text: "Android POS terminal app with offline sales queue",
              rationale: "Turns the stated POS requirement into a concrete deliverable.",
            },
          ],
          confidence: 0.91,
        },
      },
    ]);
    startWorker(mock);

    const startedAt = Date.now();
    const submitted = await sendScopeScribeMessage(client.id, project.project.id, {
      message: "We run 6 pharmacy branches and need an Android POS that keeps selling offline and syncs stock.",
    });
    const ackMs = Date.now() - startedAt;

    expect(ackMs).toBeLessThan(1000);
    expect(submitted.deduplicated).toBe(false);
    expect(submitted.turn.status).toBe("Pending");
    expect(submitted.turn.aiJobId).toBeTruthy();

    const sseStream = await openAiJobEventStream({
      accountId: client.id,
      jobId: submitted.turn.aiJobId!,
      isSessionActive: async () => true,
    });
    releaseModel();
    const frames = await readSse(sseStream);

    const tokenDeltas = frames
      .filter((frame) => frame.event === "token")
      .map((frame) => String(frame.data.delta ?? ""));
    expect(tokenDeltas.length).toBeGreaterThan(1);
    expect(extractStreamingReply(tokenDeltas.join(""))).toBe(
      "Got it — a multi-branch pharmacy POS with offline sales. Two quick questions before we lock milestones.",
    );
    expect(frames.some((frame) => frame.event === "completed")).toBe(true);

    const conversation = await getScopeScribeConversation(client.id, project.project.id);
    expect(conversation.turns).toHaveLength(1);
    expect(conversation.pendingCount).toBe(2);

    const turn = conversation.turns[0]!;
    expect(turn.status).toBe("Answered");
    expect(turn.reply).toBe(
      "Got it — a multi-branch pharmacy POS with offline sales. Two quick questions before we lock milestones.",
    );
    expect(turn.questions).toEqual([
      "How quickly must queued offline sales reconcile once internet returns?",
      "Do branch managers transfer stock between branches?",
    ]);
    expect(turn.confidence).toBe(0.91);
    expect(turn.needsHumanReview).toBe(false);
    expect(turn.configVersion).toMatchObject({ version: 1 });
    expect(turn.suggestions).toHaveLength(2);
    expect(turn.suggestions[0]).toMatchObject({
      position: 0,
      section: "goals",
      status: "Pending",
      adoptedAt: null,
      adoptedRevision: null,
    });
    expect(turn.suggestions[1]).toMatchObject({
      position: 1,
      section: "deliverables",
      status: "Pending",
    });

    // Strict R08: unadopted provisional suggestions NEVER modify the draft or count toward readiness/sections.
    const owned = await getOwnedPrdDraft(client.id, project.project.id);
    expect(owned.draftRevision).toBe(0);
    expect(owned.draft.goals).toBe("");
    expect(owned.draft.deliverables).toBe("");
    const studioAfter = await getProjectStudio(client.id, project.project.id);
    expect(studioAfter.sections).toEqual(project.sections);
  });

  it("adopts a suggestion via patchProjectDraft, appends without overwriting, audits adoption, and dismisses without touching the draft", async () => {
    const client = await activeClient("client.rail2@example.test", "Bilal Siddiqui");
    const otherClient = await activeClient("other.rail2@example.test", "Zara Malik");
    const project = await createProject(client.id, { title: "School fee ledger" });
    await patchProjectDraft(client.id, project.project.id, {
      deliverables: "Admin billing dashboard",
    });

    const mock = createMockAiProvider([
      {
        kind: "ok",
        output: {
          reply: "Here are two concrete additions based on your note.",
          questions: ["Do parents need SMS receipts?"],
          suggestions: [
            {
              section: "deliverables",
              text: "Parent fee receipt PDF generator",
              rationale: "Parents asked for downloadable receipts.",
            },
            {
              section: "outOfScope",
              text: "Payroll and teacher attendance tracking",
              rationale: "Keeps the fee ledger scope bounded.",
            },
          ],
          confidence: 0.88,
        },
      },
    ]);
    startWorker(mock);

    const submitted = await sendScopeScribeMessage(client.id, project.project.id, {
      message: "Parents need downloadable fee receipts; exclude payroll.",
    });
    const stream = await openAiJobEventStream({
      accountId: client.id,
      jobId: submitted.turn.aiJobId!,
      isSessionActive: async () => true,
    });
    await readSse(stream);

    const before = await getScopeScribeConversation(client.id, project.project.id);
    const [deliverableCard, outOfScopeCard] = before.turns[0]!.suggestions;
    expect(deliverableCard).toBeDefined();
    expect(outOfScopeCard).toBeDefined();

    // Non-owner cannot inspect, adopt, or dismiss.
    await expect(
      getScopeScribeConversation(otherClient.id, project.project.id),
    ).rejects.toMatchObject({ code: "PROJECT_NOT_FOUND", status: 404 });
    await expect(
      adoptScopeScribeSuggestion(otherClient.id, project.project.id, deliverableCard!.id),
    ).rejects.toMatchObject({ code: "PROJECT_NOT_FOUND", status: 404 });
    await expect(
      dismissScopeScribeSuggestion(otherClient.id, project.project.id, outOfScopeCard!.id),
    ).rejects.toMatchObject({ code: "PROJECT_NOT_FOUND", status: 404 });

    // Stale expectedRevision rejects with 409 DRAFT_CONFLICT and keeps the card Pending.
    await expect(
      adoptScopeScribeSuggestion(client.id, project.project.id, deliverableCard!.id, {
        expectedRevision: 0,
      }),
    ).rejects.toBeInstanceOf(ScopingServiceError);
    expect(
      (await getScopeScribeConversation(client.id, project.project.id)).turns[0]!.suggestions[0]!
        .status,
    ).toBe("Pending");

    // Adopting merges on a new line without overwriting existing Client text, increments revision, and audits.
    const adopted = await adoptScopeScribeSuggestion(
      client.id,
      project.project.id,
      deliverableCard!.id,
      { expectedRevision: 1 },
    );
    expect(adopted.suggestion.status).toBe("Adopted");
    expect(adopted.suggestion.adoptedRevision).toBe(2);
    expect(adopted.suggestion.adoptedAt).toBeTruthy();
    expect(adopted.studio.draftRevision).toBe(2);
    expect(adopted.studio.draft.deliverables).toBe(
      "Admin billing dashboard\nParent fee receipt PDF generator",
    );

    const audit = await db.auditEvent.findFirst({
      where: {
        action: AUDIT_ACTIONS.SCOPESCRIBE_SUGGESTION_ADOPTED,
        targetId: deliverableCard!.id,
      },
    });
    expect(audit).not.toBeNull();
    expect(audit?.actorId).toBe(client.id);
    expect(audit?.detail).toMatchObject({
      projectId: project.project.id,
      section: "deliverables",
      adoptedRevision: 2,
    });

    // Re-adopting an already Adopted suggestion is rejected.
    await expect(
      adoptScopeScribeSuggestion(client.id, project.project.id, deliverableCard!.id),
    ).rejects.toMatchObject({ code: "SUGGESTION_ALREADY_DECIDED", status: 409 });

    // Dismissing marks the suggestion Dismissed and NEVER modifies the draft.
    const dismissed = await dismissScopeScribeSuggestion(
      client.id,
      project.project.id,
      outOfScopeCard!.id,
    );
    expect(dismissed.suggestion.status).toBe("Dismissed");
    const ownedAfterDismiss = await getOwnedPrdDraft(client.id, project.project.id);
    expect(ownedAfterDismiss.draftRevision).toBe(2);
    expect(ownedAfterDismiss.draft.outOfScope).toBe("");

    // Adopting a dismissed suggestion is rejected.
    await expect(
      adoptScopeScribeSuggestion(client.id, project.project.id, outOfScopeCard!.id),
    ).rejects.toBeInstanceOf(ScopeScribeChatError);
  });

  it("preserves conversation history on AI_UNAVAILABLE and safety failures, and recovers cleanly via Retry", async () => {
    const client = await activeClient("client.rail3@example.test", "Hina Qureshi");
    const project = await createProject(client.id, { title: "Clinic booking portal" });

    // Turn 1 succeeds so we can verify prior history is never lost when Turn 2 fails.
    let currentProvider: MockAiProvider | null = createMockAiProvider([
      {
        kind: "ok",
        output: {
          reply: "Understood — a clinic appointment portal. Who are the primary users?",
          questions: ["Will receptionists manage doctor schedules?"],
          suggestions: [
            {
              section: "goals",
              text: "Let patients book clinic appointments online without calling the front desk.",
              rationale: "Summarizes the core patient goal.",
            },
          ],
          confidence: 0.9,
        },
      },
    ]);

    const connection = createWorkerConnection();
    const publisher = createWorkerConnection();
    workerConnections = [connection, publisher];
    worker = createAiWorker({
      connection,
      publisher,
      prefix: getTestRedisPrefix(),
      provider: () => currentProvider?.provider ?? null,
    });
    worker.on("error", () => {});

    const turn1 = await sendScopeScribeMessage(client.id, project.project.id, {
      message: "I want an online booking portal for my clinic.",
    });
    await readSse(
      await openAiJobEventStream({
        accountId: client.id,
        jobId: turn1.turn.aiJobId!,
        isSessionActive: async () => true,
      }),
    );

    // Turn 2 runs while AI is unavailable (null provider -> AI_UNAVAILABLE).
    currentProvider = null;
    const turn2 = await sendScopeScribeMessage(client.id, project.project.id, {
      message: "Patients and front-desk receptionists will both use it.",
    });
    const failedFrames = await readSse(
      await openAiJobEventStream({
        accountId: client.id,
        jobId: turn2.turn.aiJobId!,
        isSessionActive: async () => true,
      }),
    );
    expect(failedFrames.some((f) => f.event === "failed" && f.data.code === "AI_UNAVAILABLE")).toBe(
      true,
    );

    const afterOutage = await getScopeScribeConversation(client.id, project.project.id);
    expect(afterOutage.turns).toHaveLength(2);
    expect(afterOutage.turns[0]!.status).toBe("Answered");
    expect(afterOutage.turns[1]).toMatchObject({
      id: turn2.turn.id,
      message: "Patients and front-desk receptionists will both use it.",
      status: "Failed",
      errorCode: "AI_UNAVAILABLE",
    });
    expect(afterOutage.turns[1]!.errorMessage).toBeTruthy();

    // Retrying an already Answered turn is refused.
    await expect(
      retryScopeScribeTurn(client.id, project.project.id, turn1.turn.id),
    ).rejects.toMatchObject({ code: "TURN_NOT_RETRYABLE", status: 409 });

    // Provider comes back with a safety block first -> still fails honestly, history intact.
    currentProvider = createMockAiProvider([{ kind: "safety" }]);
    const retriedSafety = await retryScopeScribeTurn(
      client.id,
      project.project.id,
      turn2.turn.id,
    );
    expect(retriedSafety.turn.aiJobId).not.toBe(turn2.turn.aiJobId);
    await readSse(
      await openAiJobEventStream({
        accountId: client.id,
        jobId: retriedSafety.turn.aiJobId!,
        isSessionActive: async () => true,
      }),
    );
    const afterSafety = await getScopeScribeConversation(client.id, project.project.id);
    expect(afterSafety.turns[1]).toMatchObject({
      id: turn2.turn.id,
      status: "Failed",
      errorCode: "SAFETY_BLOCKED",
    });

    // Provider recovers -> Retry answers turn 2 in place and preserves turn 1.
    currentProvider = createMockAiProvider([
      {
        kind: "ok",
        output: {
          reply: "Thanks — added target users as a provisional card.",
          questions: ["Do doctors need calendar sync?"],
          suggestions: [
            {
              section: "targetUsers",
              text: "Patients booking appointments and front-desk clinic receptionists.",
              rationale: "Names both stated user groups.",
            },
          ],
          confidence: 0.87,
        },
      },
    ]);

    const retriedOk = await retryScopeScribeTurn(client.id, project.project.id, turn2.turn.id);
    await readSse(
      await openAiJobEventStream({
        accountId: client.id,
        jobId: retriedOk.turn.aiJobId!,
        isSessionActive: async () => true,
      }),
    );

    const recovered = await getScopeScribeConversation(client.id, project.project.id);
    expect(recovered.turns).toHaveLength(2);
    expect(recovered.turns[0]!.id).toBe(turn1.turn.id);
    expect(recovered.turns[0]!.status).toBe("Answered");
    expect(recovered.turns[1]).toMatchObject({
      id: turn2.turn.id,
      status: "Answered",
      reply: "Thanks — added target users as a provisional card.",
      errorCode: null,
      errorMessage: null,
    });
    expect(recovered.turns[1]!.suggestions).toHaveLength(1);
    expect(recovered.turns[1]!.suggestions[0]).toMatchObject({
      section: "targetUsers",
      status: "Pending",
    });

    // Turn 2's AI job received Turn 1's history AND only adopted draft (not Turn 1's unadopted card).
    const job2 = await db.aiJob.findUniqueOrThrow({ where: { id: retriedOk.turn.aiJobId! } });
    const job2Input = job2.input as {
      history: Array<{ client: string; scopescribe: string }>;
      draft: { sections: Record<string, string> };
    };
    expect(job2Input.history).toEqual([
      {
        client: "I want an online booking portal for my clinic.",
        scopescribe: "Understood — a clinic appointment portal. Who are the primary users?",
      },
    ]);
    expect(job2Input.draft.sections).toEqual({});
  });

  it("handles budget exhaustion honestly and enforces auth + ownership across all HTTP chat routes", async () => {
    const client = await activeClient("client.rail4@example.test", "Saad Farooq");
    const stranger = await activeClient("stranger.rail4@example.test", "Nadia Akram");
    const project = await createProject(client.id, { title: "Warehouse scanner" });
    const pid = project.project.id;

    // Unauthenticated requests are rejected with 401.
    expect(
      (await chatGetRoute(new NextRequest(`http://localhost/api/projects/${pid}/chat`), {
        params: Promise.resolve({ id: pid }),
      })).status,
    ).toBe(401);

    // Non-owner gets 404 on GET/POST chat.
    expect(
      (await chatGetRoute(
        new NextRequest(`http://localhost/api/projects/${pid}/chat`, {
          headers: { cookie: stranger.cookie },
        }),
        { params: Promise.resolve({ id: pid }) },
      )).status,
    ).toBe(404);

    // Exhaust monthly token budget -> POST /chat persists Failed turn with Retry instead of losing message.
    await ensureAiConfigSeeded();
    const cfg = await db.aiConfigVersion.findFirstOrThrow({ where: { functionId: "AG-01" } });
    const seedJob = await db.aiJob.create({
      data: {
        id: "budget-seed-job",
        accountId: client.id,
        functionId: "AG-01",
        idempotencyKey: "budget-seed",
        status: "Completed",
        input: {},
        configVersionId: cfg.id,
        deadlineAt: new Date(Date.now() + 60_000),
      },
    });
    await db.aiTokenUsage.create({
      data: {
        jobId: seedJob.id,
        periodMonth: utcMonthKey(new Date()),
        provider: "mock",
        model: cfg.model,
        attempt: 1,
        inputTokens: getEnv().AI_MONTHLY_TOKEN_BUDGET,
        outputTokens: 0,
        totalTokens: getEnv().AI_MONTHLY_TOKEN_BUDGET,
      },
    });

    const budgetPost = await chatPostRoute(
      new NextRequest(`http://localhost/api/projects/${pid}/chat`, {
        method: "POST",
        headers: { cookie: client.cookie, "content-type": "application/json" },
        body: JSON.stringify({ message: "Need barcode scanning for warehouse pallets." }),
      }),
      { params: Promise.resolve({ id: pid }) },
    );
    expect(budgetPost.status).toBe(201);
    const budgetBody = (await budgetPost.json()) as {
      turn: { id: string; status: string; errorCode: string };
    };
    expect(budgetBody.turn).toMatchObject({
      status: "Failed",
      errorCode: "AI_BUDGET_EXHAUSTED",
    });

    // Clear usage, start worker, retry via HTTP route, then adopt & dismiss via HTTP routes.
    await db.aiTokenUsage.deleteMany();
    const mock = createMockAiProvider([
      {
        kind: "ok",
        output: {
          reply: "Great — barcode scanning for pallets.",
          questions: ["Which barcode standard?"],
          suggestions: [
            {
              section: "deliverables",
              text: "Handheld barcode scanner app for warehouse pallets",
              rationale: "Core stated deliverable.",
            },
            {
              section: "assumptions",
              text: "Warehouse Wi-Fi covers loading bays.",
              rationale: "Important connectivity assumption.",
            },
          ],
          confidence: 0.9,
        },
      },
    ]);
    startWorker(mock);

    const retryRes = await retryTurnRoute(
      new NextRequest(
        `http://localhost/api/projects/${pid}/chat/turns/${budgetBody.turn.id}/retry`,
        { method: "POST", headers: { cookie: client.cookie } },
      ),
      { params: Promise.resolve({ id: pid, turnId: budgetBody.turn.id }) },
    );
    expect(retryRes.status).toBe(200);
    const retryJson = (await retryRes.json()) as { turn: { aiJobId: string } };
    await readSse(
      await openAiJobEventStream({
        accountId: client.id,
        jobId: retryJson.turn.aiJobId,
        isSessionActive: async () => true,
      }),
    );

    const getRes = await chatGetRoute(
      new NextRequest(`http://localhost/api/projects/${pid}/chat`, {
        headers: { cookie: client.cookie },
      }),
      { params: Promise.resolve({ id: pid }) },
    );
    expect(getRes.status).toBe(200);
    const convo = (await getRes.json()) as {
      turns: Array<{ suggestions: Array<{ id: string; status: string }> }>;
    };
    const [s1, s2] = convo.turns[0]!.suggestions;

    // Cross-account adopt/dismiss/retry return 404.
    expect(
      (await adoptSuggestionRoute(
        new NextRequest(
          `http://localhost/api/projects/${pid}/chat/suggestions/${s1!.id}/adopt`,
          { method: "POST", headers: { cookie: stranger.cookie } },
        ),
        { params: Promise.resolve({ id: pid, suggestionId: s1!.id }) },
      )).status,
    ).toBe(404);

    // Owner adopts s1 and dismisses s2 through the HTTP routes.
    const adoptRes = await adoptSuggestionRoute(
      new NextRequest(
        `http://localhost/api/projects/${pid}/chat/suggestions/${s1!.id}/adopt`,
        {
          method: "POST",
          headers: { cookie: client.cookie, "content-type": "application/json" },
          body: JSON.stringify({ expectedRevision: 0 }),
        },
      ),
      { params: Promise.resolve({ id: pid, suggestionId: s1!.id }) },
    );
    expect(adoptRes.status).toBe(200);
    const adoptJson = (await adoptRes.json()) as {
      suggestion: { status: string };
      studio: { draftRevision: number; draft: { deliverables: string } };
    };
    expect(adoptJson.suggestion.status).toBe("Adopted");
    expect(adoptJson.studio.draftRevision).toBe(1);
    expect(adoptJson.studio.draft.deliverables).toBe(
      "Handheld barcode scanner app for warehouse pallets",
    );

    const dismissRes = await dismissSuggestionRoute(
      new NextRequest(
        `http://localhost/api/projects/${pid}/chat/suggestions/${s2!.id}/dismiss`,
        { method: "POST", headers: { cookie: client.cookie } },
      ),
      { params: Promise.resolve({ id: pid, suggestionId: s2!.id }) },
    );
    expect(dismissRes.status).toBe(200);
    expect(((await dismissRes.json()) as { suggestion: { status: string } }).suggestion.status).toBe(
      "Dismissed",
    );
  });

  it("enforces Client PRD gate on mutations, guards concurrent pending turns, and settles overdue turns for Retry", async () => {
    const client = await activeClient("client.rail5@example.test", "Umar Farooq");
    const project = await createProject(client.id, { title: "Fleet fuel tracker" });
    const pid = project.project.id;

    // Submit a turn with NO worker running so it stays Pending.
    const first = await sendScopeScribeMessage(client.id, pid, {
      message: "Track diesel receipts for 14 delivery vans.",
    });
    expect(first.turn.status).toBe("Pending");

    // Duplicate send of the exact same message while Pending is idempotent.
    const dup = await sendScopeScribeMessage(client.id, pid, {
      message: "Track diesel receipts for 14 delivery vans.",
    });
    expect(dup.deduplicated).toBe(true);
    expect(dup.turn.id).toBe(first.turn.id);

    // A different message while Pending is rejected with 409 TURN_IN_PROGRESS.
    await expect(
      sendScopeScribeMessage(client.id, pid, {
        message: "Also add driver mileage logs.",
      }),
    ).rejects.toMatchObject({ code: "TURN_IN_PROGRESS", status: 409 });

    // Once the job passes its deadline + grace window, reading the conversation settles it honestly to Failed.
    const farFuture = new Date(Date.now() + 5 * 60 * 1000);
    const overdue = await getScopeScribeConversation(client.id, pid, { now: () => farFuture });
    expect(overdue.turns[0]).toMatchObject({
      id: first.turn.id,
      status: "Failed",
      errorCode: "DEADLINE_EXCEEDED",
    });

    // If the Client's email becomes unconfirmed (PRD gate locked), GET stays readable while mutations return 403.
    await db.account.update({
      where: { id: client.id },
      data: { emailVerified: false, emailConfirmedAt: null },
    });
    expect(
      (await chatGetRoute(
        new NextRequest(`http://localhost/api/projects/${pid}/chat`, {
          headers: { cookie: client.cookie },
        }),
        { params: Promise.resolve({ id: pid }) },
      )).status,
    ).toBe(200);
    expect(
      (await chatPostRoute(
        new NextRequest(`http://localhost/api/projects/${pid}/chat`, {
          method: "POST",
          headers: { cookie: client.cookie, "content-type": "application/json" },
          body: JSON.stringify({ message: "Trying while locked." }),
        }),
        { params: Promise.resolve({ id: pid }) },
      )).status,
    ).toBe(403);
    expect(
      (await retryTurnRoute(
        new NextRequest(`http://localhost/api/projects/${pid}/chat/turns/${first.turn.id}/retry`, {
          method: "POST",
          headers: { cookie: client.cookie },
        }),
        { params: Promise.resolve({ id: pid, turnId: first.turn.id }) },
      )).status,
    ).toBe(403);
  });
});
