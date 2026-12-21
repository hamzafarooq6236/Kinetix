import "server-only";
import { z } from "zod";
import type {
  Prisma,
  ScopeScribeSuggestionStatus,
  ScopeScribeTurnStatus,
} from "@/generated/prisma/client";
import {
  AiServiceError,
  type SubmitAiJobDeps,
  submitAiJob,
} from "@/server/ai-service";
import { AUDIT_ACTIONS, recordAuditEvent } from "@/server/audit-service";
import { db } from "@/server/infra/db";
import {
  completeScopeScribeTurnForJob,
  failScopeScribeTurnForJob,
} from "@/server/infra/scopescribe-turn-store";
import {
  OnboardingServiceError,
  verifyCanCreateOrPublishPrd,
} from "@/server/onboarding-service";
import { ag01TurnDefinition } from "@/server/rules/ai-functions";
import {
  buildAg01DraftSnapshot,
  buildAg01History,
  isTurnOverdue,
  mergeSuggestionIntoSection,
  parseChatMessage,
} from "@/server/rules/scopescribe-chat";
import {
  PRD_FIELD_LABELS,
  PRD_TEXT_SECTION_KEYS,
  type PrdTextSectionKey,
} from "@/server/rules/scoping";
import {
  type ProjectStudioDto,
  ScopingServiceError,
  getOwnedPrdDraft,
  patchProjectDraft,
} from "@/server/scoping-service";

/**
 * ScopeScribe conversational AG-01 rail service (Module 2, Ticket #13).
 *
 * Strict R08 invariant:
 * - Unadopted suggestions are stored strictly in `ScopeScribeSuggestion` (`status: Pending`)
 *   and NEVER modify `Project.draft` or count toward PRD readiness/sections.
 * - Only explicit Client adoption writes to the canvas via `patchProjectDraft`.
 */

export type ScopeScribeChatErrorCode =
  | "ACCOUNT_NOT_FOUND"
  | "PRD_GATE_LOCKED"
  | "PROJECT_NOT_FOUND"
  | "INVALID_INPUT"
  | "TURN_NOT_FOUND"
  | "TURN_IN_PROGRESS"
  | "TURN_NOT_RETRYABLE"
  | "SUGGESTION_NOT_FOUND"
  | "SUGGESTION_ALREADY_DECIDED"
  | "SECTION_LIMIT_EXCEEDED";

export class ScopeScribeChatError extends Error {
  readonly code: ScopeScribeChatErrorCode;
  readonly status: number;
  readonly gateCode?: string;

  constructor(
    code: ScopeScribeChatErrorCode,
    status: number,
    message: string,
    opts?: { gateCode?: string },
  ) {
    super(message);
    this.name = "ScopeScribeChatError";
    this.code = code;
    this.status = status;
    this.gateCode = opts?.gateCode;
  }
}

export interface ScopeScribeConfigVersionDto {
  id: string;
  version: number;
  model: string;
}

export interface ScopeScribeSuggestionDto {
  id: string;
  turnId: string;
  position: number;
  section: PrdTextSectionKey;
  sectionLabel: string;
  text: string;
  rationale: string;
  status: ScopeScribeSuggestionStatus;
  adoptedAt: string | null;
  adoptedRevision: number | null;
}

export interface ScopeScribeTurnDto {
  id: string;
  projectId: string;
  message: string;
  status: ScopeScribeTurnStatus;
  aiJobId: string | null;
  reply: string | null;
  questions: string[];
  confidence: number | null;
  needsHumanReview: boolean;
  configVersion: ScopeScribeConfigVersionDto | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  suggestions: ScopeScribeSuggestionDto[];
}

export interface ScopeScribeConversationDto {
  projectId: string;
  turns: ScopeScribeTurnDto[];
  pendingCount: number;
}

export interface SendScopeScribeMessageResult {
  turn: ScopeScribeTurnDto;
  deduplicated: boolean;
}

export interface AdoptSuggestionResult {
  suggestion: ScopeScribeSuggestionDto;
  studio: ProjectStudioDto;
}

export interface DismissSuggestionResult {
  suggestion: ScopeScribeSuggestionDto;
}

export interface RetryScopeScribeTurnResult {
  turn: ScopeScribeTurnDto;
}

const adoptOptionsSchema = z
  .object({
    expectedRevision: z.number().int().min(0).optional(),
  })
  .strict();

type TurnWithSuggestions = Prisma.ScopeScribeTurnGetPayload<{
  include: { suggestions: true };
}>;

type SuggestionRow = TurnWithSuggestions["suggestions"][number];

const VALID_SECTIONS = new Set<string>(PRD_TEXT_SECTION_KEYS);

function isPrdTextSectionKey(value: string): value is PrdTextSectionKey {
  return VALID_SECTIONS.has(value);
}

function coerceQuestions(raw: Prisma.JsonValue): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function toSuggestionDto(row: SuggestionRow): ScopeScribeSuggestionDto {
  const section: PrdTextSectionKey = isPrdTextSectionKey(row.section) ? row.section : "goals";
  return {
    id: row.id,
    turnId: row.turnId,
    position: row.position,
    section,
    sectionLabel: PRD_FIELD_LABELS[section],
    text: row.text,
    rationale: row.rationale,
    status: row.status,
    adoptedAt: row.adoptedAt?.toISOString() ?? null,
    adoptedRevision: row.adoptedRevision,
  };
}

function toTurnDto(
  row: TurnWithSuggestions,
  configsById: ReadonlyMap<string, ScopeScribeConfigVersionDto>,
): ScopeScribeTurnDto {
  return {
    id: row.id,
    projectId: row.projectId,
    message: row.message,
    status: row.status,
    aiJobId: row.aiJobId,
    reply: row.reply,
    questions: coerceQuestions(row.questions),
    confidence: row.confidence,
    needsHumanReview: row.needsHumanReview,
    configVersion: row.configVersionId ? (configsById.get(row.configVersionId) ?? null) : null,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    suggestions: [...row.suggestions]
      .sort((a, b) => a.position - b.position)
      .map(toSuggestionDto),
  };
}

async function loadConfigsById(
  configVersionIds: readonly (string | null | undefined)[],
): Promise<Map<string, ScopeScribeConfigVersionDto>> {
  const uniqueIds = [...new Set(configVersionIds.filter((id): id is string => Boolean(id)))];
  if (uniqueIds.length === 0) return new Map();
  const rows = await db.aiConfigVersion.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true, version: true, model: true },
  });
  return new Map(rows.map((row) => [row.id, row]));
}

async function loadOwnedDraftOrThrow(accountId: string, projectId: string) {
  try {
    return await getOwnedPrdDraft(accountId, projectId);
  } catch (error) {
    if (error instanceof ScopingServiceError && error.code === "PROJECT_NOT_FOUND") {
      throw new ScopeScribeChatError("PROJECT_NOT_FOUND", 404, "Project not found.");
    }
    throw error;
  }
}

async function assertChatGate(accountId: string): Promise<void> {
  let gate;
  try {
    gate = await verifyCanCreateOrPublishPrd(accountId);
  } catch (error) {
    if (error instanceof OnboardingServiceError) {
      throw new ScopeScribeChatError("ACCOUNT_NOT_FOUND", 404, "Account not found.");
    }
    throw error;
  }
  if (!gate.allowed) {
    throw new ScopeScribeChatError("PRD_GATE_LOCKED", 403, gate.message, {
      gateCode: gate.code,
    });
  }
}

/**
 * Reconciles any `Pending` turns on this project against their `AiJob` rows.
 * Covers race windows (worker finishing before `aiJobId` was linked), `BudgetExhausted`
 * jobs that never ran on the worker, and jobs that passed their deadline + grace window.
 */
async function reconcilePendingTurns(
  projectId: string,
  now: Date = new Date(),
): Promise<void> {
  const pending = await db.scopeScribeTurn.findMany({
    where: { projectId, status: "Pending" },
    select: { id: true, aiJobId: true, createdAt: true },
  });
  if (pending.length === 0) return;

  const jobIds = pending
    .map((turn) => turn.aiJobId)
    .filter((id): id is string => Boolean(id));
  const jobs = jobIds.length
    ? await db.aiJob.findMany({
        where: { id: { in: jobIds } },
        select: {
          id: true,
          status: true,
          result: true,
          confidence: true,
          needsHumanReview: true,
          configVersionId: true,
          errorCode: true,
          errorMessage: true,
          deadlineAt: true,
        },
      })
    : [];
  const jobsById = new Map(jobs.map((job) => [job.id, job]));

  for (const turn of pending) {
    if (!turn.aiJobId) continue;
    const job = jobsById.get(turn.aiJobId);
    if (!job) {
      await failScopeScribeTurnForJob({
        jobId: turn.aiJobId,
        errorCode: "AI_JOB_NOT_FOUND",
        errorMessage: "The AI job for this turn could not be found.",
      });
      continue;
    }

    if (job.status === "Completed") {
      const parsed = ag01TurnDefinition.outputSchema.safeParse(job.result);
      if (parsed.success) {
        await completeScopeScribeTurnForJob({
          jobId: job.id,
          configVersionId: job.configVersionId,
          output: parsed.data,
          confidence: job.confidence,
          needsHumanReview: job.needsHumanReview,
        });
      } else {
        await failScopeScribeTurnForJob({
          jobId: job.id,
          configVersionId: job.configVersionId,
          errorCode: "SCHEMA_INVALID",
          errorMessage: "The AI returned malformed output.",
        });
      }
      continue;
    }

    if (job.status === "Failed" || job.status === "BudgetExhausted") {
      await failScopeScribeTurnForJob({
        jobId: job.id,
        configVersionId: job.configVersionId,
        errorCode: job.errorCode ?? (job.status === "BudgetExhausted" ? "AI_BUDGET_EXHAUSTED" : "PROVIDER_ERROR"),
        errorMessage:
          job.errorMessage ??
          (job.status === "BudgetExhausted"
            ? "The monthly AI token budget is exhausted."
            : "The AI request could not be completed."),
      });
      continue;
    }

    if (isTurnOverdue(job.deadlineAt, now)) {
      await db.aiJob.updateMany({
        where: { id: job.id, status: { in: ["Queued", "Running", "Retrying"] } },
        data: {
          status: "Failed",
          errorCode: "DEADLINE_EXCEEDED",
          errorMessage: "The job could not finish within 120 seconds of submission.",
          finishedAt: now,
        },
      });
      await failScopeScribeTurnForJob({
        jobId: job.id,
        configVersionId: job.configVersionId,
        errorCode: "DEADLINE_EXCEEDED",
        errorMessage: "The job could not finish within 120 seconds of submission.",
      });
    }
  }
}

async function loadTurnDtoById(turnId: string): Promise<ScopeScribeTurnDto> {
  const row = await db.scopeScribeTurn.findUniqueOrThrow({
    where: { id: turnId },
    include: { suggestions: { orderBy: { position: "asc" } } },
  });
  const configs = await loadConfigsById([row.configVersionId]);
  return toTurnDto(row, configs);
}

/**
 * Queues a fresh AG-01 job for an already-persisted `Pending` turn.
 * If queueing or budget fails, records an honest `Failed` state on the turn so the
 * Client's message and conversation history are never lost.
 */
async function queueAg01ForTurn(input: {
  turnId: string;
  accountId: string;
  projectId: string;
  message: string;
  history: ReturnType<typeof buildAg01History>;
  draft: ReturnType<typeof buildAg01DraftSnapshot>;
  deps?: SubmitAiJobDeps;
}): Promise<ScopeScribeTurnDto> {
  const now = input.deps?.now ?? (() => new Date());
  try {
    const submission = await submitAiJob(
      {
        accountId: input.accountId,
        functionId: "AG-01",
        input: {
          projectId: input.projectId,
          message: input.message,
          history: input.history,
          draft: input.draft,
        },
      },
      input.deps,
    );

    const jobRow = await db.aiJob.findUnique({
      where: { id: submission.jobId },
      select: { configVersionId: true, errorCode: true, errorMessage: true },
    });

    if (submission.status === "BudgetExhausted") {
      await db.scopeScribeTurn.update({
        where: { id: input.turnId },
        data: {
          status: "Failed",
          aiJobId: submission.jobId,
          configVersionId: jobRow?.configVersionId ?? null,
          errorCode: jobRow?.errorCode ?? "AI_BUDGET_EXHAUSTED",
          errorMessage: jobRow?.errorMessage ?? "The monthly AI token budget is exhausted.",
        },
      });
      return loadTurnDtoById(input.turnId);
    }

    // Store aiJobId BEFORE reading AiJob status (Dekker ordering with worker settlement).
    await db.scopeScribeTurn.update({
      where: { id: input.turnId },
      data: {
        aiJobId: submission.jobId,
        configVersionId: jobRow?.configVersionId ?? null,
      },
    });
    await reconcilePendingTurns(input.projectId, now());
    return loadTurnDtoById(input.turnId);
  } catch (error) {
    const code = error instanceof AiServiceError ? error.code : "AI_SUBMIT_FAILED";
    const message =
      error instanceof AiServiceError
        ? error.message
        : "ScopeScribe could not queue your message. Try again.";
    await db.scopeScribeTurn.update({
      where: { id: input.turnId },
      data: {
        status: "Failed",
        errorCode: code,
        errorMessage: message,
      },
    });
    return loadTurnDtoById(input.turnId);
  }
}

/** Loads the owned project's ScopeScribe conversation and provisional suggestion cards. */
export async function getScopeScribeConversation(
  accountId: string,
  projectId: string,
  opts: { now?: () => Date } = {},
): Promise<ScopeScribeConversationDto> {
  await loadOwnedDraftOrThrow(accountId, projectId);
  await reconcilePendingTurns(projectId, opts.now ? opts.now() : new Date());

  const turns = await db.scopeScribeTurn.findMany({
    where: { projectId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: { suggestions: { orderBy: { position: "asc" } } },
  });
  const configs = await loadConfigsById(turns.map((turn) => turn.configVersionId));
  const turnDtos = turns.map((turn) => toTurnDto(turn, configs));
  const pendingCount = turnDtos.reduce(
    (sum, turn) =>
      sum + turn.suggestions.filter((suggestion) => suggestion.status === "Pending").length,
    0,
  );

  return { projectId, turns: turnDtos, pendingCount };
}

/**
 * Persists a Client message and queues an AG-01 BullMQ job (acknowledged < 1 s).
 * Only adopted canvas content is sent to AG-01 (R08).
 */
export async function sendScopeScribeMessage(
  accountId: string,
  projectId: string,
  rawInput: unknown,
  deps: SubmitAiJobDeps = {},
): Promise<SendScopeScribeMessageResult> {
  const owned = await loadOwnedDraftOrThrow(accountId, projectId);
  await assertChatGate(accountId);

  const parsed = parseChatMessage(rawInput);
  if (!parsed.ok) {
    throw new ScopeScribeChatError("INVALID_INPUT", 400, parsed.reason);
  }

  const now = deps.now ?? (() => new Date());
  await reconcilePendingTurns(projectId, now());

  const existingTurns = await db.scopeScribeTurn.findMany({
    where: { projectId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: { suggestions: { orderBy: { position: "asc" } } },
  });

  const activePending = existingTurns.find((turn) => turn.status === "Pending");
  if (activePending) {
    if (activePending.message === parsed.message) {
      const configs = await loadConfigsById([activePending.configVersionId]);
      return { turn: toTurnDto(activePending, configs), deduplicated: true };
    }
    throw new ScopeScribeChatError(
      "TURN_IN_PROGRESS",
      409,
      "Wait for ScopeScribe to finish replying before sending another message.",
    );
  }

  const answered = existingTurns.filter(
    (turn): turn is TurnWithSuggestions & { reply: string } =>
      turn.status === "Answered" && typeof turn.reply === "string" && turn.reply.length > 0,
  );

  // Persist the Client's message FIRST so an AI/queue failure never loses conversation history.
  const created = await db.scopeScribeTurn.create({
    data: {
      projectId,
      accountId,
      message: parsed.message,
      status: "Pending",
    },
  });

  const turn = await queueAg01ForTurn({
    turnId: created.id,
    accountId,
    projectId,
    message: parsed.message,
    history: buildAg01History(answered),
    draft: buildAg01DraftSnapshot(owned.draft),
    deps,
  });

  return { turn, deduplicated: false };
}

/**
 * Adopts one provisional suggestion into the Client's PRD draft via `patchProjectDraft`,
 * marks it `Adopted`, and writes an immutable `SCOPESCRIBE_SUGGESTION_ADOPTED` audit event.
 * Never overwrites existing Client text (appends on a new line) and enforces revision safety.
 */
export async function adoptScopeScribeSuggestion(
  accountId: string,
  projectId: string,
  suggestionId: string,
  rawOptions?: unknown,
): Promise<AdoptSuggestionResult> {
  const owned = await loadOwnedDraftOrThrow(accountId, projectId);
  await assertChatGate(accountId);

  let expectedRevision: number | undefined;
  if (rawOptions !== undefined && rawOptions !== null) {
    const parsed = adoptOptionsSchema.safeParse(rawOptions);
    if (!parsed.success) {
      throw new ScopeScribeChatError("INVALID_INPUT", 400, "Invalid adoption options.");
    }
    expectedRevision = parsed.data.expectedRevision;
  }

  if (typeof suggestionId !== "string" || suggestionId.length === 0 || suggestionId.length > 64) {
    throw new ScopeScribeChatError("SUGGESTION_NOT_FOUND", 404, "Suggestion not found.");
  }

  const suggestion = await db.scopeScribeSuggestion.findFirst({
    where: { id: suggestionId, projectId },
    include: {
      turn: {
        select: { id: true, aiJobId: true, configVersionId: true },
      },
    },
  });
  if (!suggestion) {
    throw new ScopeScribeChatError("SUGGESTION_NOT_FOUND", 404, "Suggestion not found.");
  }
  if (suggestion.status !== "Pending") {
    throw new ScopeScribeChatError(
      "SUGGESTION_ALREADY_DECIDED",
      409,
      suggestion.status === "Adopted"
        ? "This suggestion has already been adopted into the draft."
        : "This suggestion has already been dismissed.",
    );
  }
  if (!isPrdTextSectionKey(suggestion.section)) {
    throw new ScopeScribeChatError(
      "INVALID_INPUT",
      400,
      "Suggestion targets an unsupported PRD section.",
    );
  }

  const section = suggestion.section;
  const merged = mergeSuggestionIntoSection(owned.draft[section], suggestion.text);
  if (!merged.ok) {
    throw new ScopeScribeChatError("SECTION_LIMIT_EXCEEDED", 409, merged.reason);
  }

  const studio = await patchProjectDraft(
    accountId,
    projectId,
    { [section]: merged.value },
    expectedRevision !== undefined ? { expectedRevision } : {},
  );

  const now = new Date();
  const updated = await db.$transaction(async (tx) => {
    const claim = await tx.scopeScribeSuggestion.updateMany({
      where: { id: suggestion.id, projectId, status: "Pending" },
      data: {
        status: "Adopted",
        adoptedAt: now,
        adoptedRevision: studio.draftRevision,
      },
    });
    if (claim.count === 0) {
      throw new ScopeScribeChatError(
        "SUGGESTION_ALREADY_DECIDED",
        409,
        "This suggestion was already adopted or dismissed.",
      );
    }

    await recordAuditEvent(
      {
        actorId: accountId,
        action: AUDIT_ACTIONS.SCOPESCRIBE_SUGGESTION_ADOPTED,
        targetType: "ScopeScribeSuggestion",
        targetId: suggestion.id,
        detail: {
          projectId,
          turnId: suggestion.turn.id,
          aiJobId: suggestion.turn.aiJobId,
          configVersionId: suggestion.turn.configVersionId,
          section,
          adoptedRevision: studio.draftRevision,
        },
      },
      tx,
    );

    return tx.scopeScribeSuggestion.findUniqueOrThrow({ where: { id: suggestion.id } });
  });

  return { suggestion: toSuggestionDto(updated), studio };
}

/**
 * Dismisses a provisional suggestion without touching `Project.draft` (R08).
 */
export async function dismissScopeScribeSuggestion(
  accountId: string,
  projectId: string,
  suggestionId: string,
): Promise<DismissSuggestionResult> {
  await loadOwnedDraftOrThrow(accountId, projectId);
  await assertChatGate(accountId);

  if (typeof suggestionId !== "string" || suggestionId.length === 0 || suggestionId.length > 64) {
    throw new ScopeScribeChatError("SUGGESTION_NOT_FOUND", 404, "Suggestion not found.");
  }

  const suggestion = await db.scopeScribeSuggestion.findFirst({
    where: { id: suggestionId, projectId },
  });
  if (!suggestion) {
    throw new ScopeScribeChatError("SUGGESTION_NOT_FOUND", 404, "Suggestion not found.");
  }
  if (suggestion.status !== "Pending") {
    throw new ScopeScribeChatError(
      "SUGGESTION_ALREADY_DECIDED",
      409,
      suggestion.status === "Adopted"
        ? "This suggestion has already been adopted into the draft."
        : "This suggestion has already been dismissed.",
    );
  }

  const claim = await db.scopeScribeSuggestion.updateMany({
    where: { id: suggestion.id, projectId, status: "Pending" },
    data: { status: "Dismissed" },
  });
  if (claim.count === 0) {
    throw new ScopeScribeChatError(
      "SUGGESTION_ALREADY_DECIDED",
      409,
      "This suggestion was already adopted or dismissed.",
    );
  }

  const updated = await db.scopeScribeSuggestion.findUniqueOrThrow({
    where: { id: suggestion.id },
  });
  return { suggestion: toSuggestionDto(updated) };
}

/**
 * Retries a failed ScopeScribe turn in place by queuing a fresh AG-01 job against
 * the current adopted draft and the answered history preceding this turn.
 * Conversation history is never lost.
 */
export async function retryScopeScribeTurn(
  accountId: string,
  projectId: string,
  turnId: string,
  deps: SubmitAiJobDeps = {},
): Promise<RetryScopeScribeTurnResult> {
  const owned = await loadOwnedDraftOrThrow(accountId, projectId);
  await assertChatGate(accountId);

  if (typeof turnId !== "string" || turnId.length === 0 || turnId.length > 64) {
    throw new ScopeScribeChatError("TURN_NOT_FOUND", 404, "Chat turn not found.");
  }

  const now = deps.now ?? (() => new Date());
  await reconcilePendingTurns(projectId, now());

  const existingTurns = await db.scopeScribeTurn.findMany({
    where: { projectId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  const target = existingTurns.find((turn) => turn.id === turnId);
  if (!target) {
    throw new ScopeScribeChatError("TURN_NOT_FOUND", 404, "Chat turn not found.");
  }
  if (target.status !== "Failed") {
    throw new ScopeScribeChatError(
      "TURN_NOT_RETRYABLE",
      409,
      "Only a failed turn can be retried.",
    );
  }
  if (existingTurns.some((turn) => turn.status === "Pending" && turn.id !== target.id)) {
    throw new ScopeScribeChatError(
      "TURN_IN_PROGRESS",
      409,
      "Wait for the current ScopeScribe reply to finish before retrying.",
    );
  }

  const targetIndex = existingTurns.findIndex((turn) => turn.id === target.id);
  const priorAnswered = existingTurns
    .slice(0, targetIndex)
    .filter(
      (turn): turn is typeof target & { reply: string } =>
        turn.status === "Answered" && typeof turn.reply === "string" && turn.reply.length > 0,
    );

  // Atomically claim the Failed -> Pending transition before queueing a new job.
  const claim = await db.scopeScribeTurn.updateMany({
    where: { id: target.id, projectId, status: "Failed" },
    data: {
      status: "Pending",
      aiJobId: null,
      configVersionId: null,
      reply: null,
      questions: [],
      confidence: null,
      needsHumanReview: false,
      errorCode: null,
      errorMessage: null,
    },
  });
  if (claim.count === 0) {
    throw new ScopeScribeChatError(
      "TURN_NOT_RETRYABLE",
      409,
      "This turn is no longer in a retryable failed state.",
    );
  }

  const turn = await queueAg01ForTurn({
    turnId: target.id,
    accountId,
    projectId,
    message: target.message,
    history: buildAg01History(priorAnswered),
    draft: buildAg01DraftSnapshot(owned.draft),
    deps,
  });

  return { turn };
}
