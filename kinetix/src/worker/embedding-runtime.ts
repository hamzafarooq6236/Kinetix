import { UnrecoverableError, type Job } from "bullmq";
import type { AiConfigVersion, Prisma } from "../generated/prisma/client";
import { checkAndAlertAiBudget } from "../server/infra/ai-budget-alert";
import { type AiProvider, AiProviderError, type AiUsage } from "../server/infra/ai-provider";
import type { EmbeddingJobData, PrdEmbeddingJobData } from "../server/infra/ai-queue";
import { db } from "../server/infra/db";
import { getEnv } from "../server/infra/env";
import * as vectors from "../server/infra/vector-repository";
import {
  AI_RUNTIME,
  type AiFailureKind,
  buildAiIdempotencyKey,
  evaluateTokenBudget,
  utcMonthKey,
} from "../server/rules/ai";
import {
  EMBEDDING_DIMENSIONS,
  EMBEDDING_TASK_TYPES,
  type EmbeddingKind,
  assertUnitVector,
  buildProfileEmbeddingText,
  computeTextHash,
  l2Normalize,
  normalizeEmbeddingText,
  planSkillEmbeddings,
  uniqueNormalizedSkills,
} from "../server/rules/embedding";

/**
 * Embedding pipeline runtime (Module 3 / Ticket #17). No `server-only`: runs inside the BullMQ
 * AI worker, and AG-02 matching (#18) reuses `EmbeddingSession`, `ensureSkillEmbeddings` and
 * `embedQueryText` from its own worker job.
 *
 * - Model: the active AG-02 `AiConfigVersion` (embedding tier, `gemini-embedding-001` by default).
 * - Every provider vector is L2-normalised and checked to be 1536-dim before storage.
 * - Per-skill vectors are cached by `textHash + model`; holistic profile/PRD vectors are skipped
 *   when their stored `textHash + model` already matches, so unchanged text is never re-embedded.
 * - Each provider call is recorded in `AiTokenUsage` against an `AG-02` AiJob and the global
 *   monthly token budget is checked before every call.
 */

export type EmbeddingErrorCode =
  | "AI_UNAVAILABLE"
  | "AI_BUDGET_EXHAUSTED"
  | "EMBEDDING_CONFIG_MISSING"
  | "INVALID_EMBEDDING";

export class EmbeddingRuntimeError extends Error {
  readonly code: EmbeddingErrorCode;

  constructor(code: EmbeddingErrorCode, message: string) {
    super(message);
    this.name = "EmbeddingRuntimeError";
    this.code = code;
  }
}

export interface EmbeddingRuntimeDeps {
  provider: () => AiProvider | null;
  now?: () => Date;
  attemptTimeoutMs?: number;
  abortSignal?: AbortSignal;
}

export interface EmbeddingSessionOptions {
  /** Account the usage is attributed to (Freelancer for profiles, Client for PRDs/matching). */
  accountId: string;
  /** Short label stored on the AiJob input, e.g. `profile-embedding`. */
  purpose: string;
  target: Record<string, string | number>;
  /** Stable per logical job (reused across retries); the owned AiJob id is `embed-<jobKey>`. */
  jobKey: string;
  attempt?: number;
  /** Record usage against this existing AiJob instead of creating one (e.g. a #18 matching job). */
  usageJobId?: string;
}

const PROVIDER_FAILURE_CODES: Record<AiFailureKind, string> = {
  rate_limited: "RATE_LIMITED",
  server_error: "PROVIDER_UNAVAILABLE",
  timeout: "TIMEOUT",
  schema_invalid: "PROVIDER_ERROR",
  safety_blocked: "SAFETY_BLOCKED",
  fatal: "PROVIDER_ERROR",
};

/** The active (database-wins) AG-02 configuration whose model produces every stored vector. */
export async function getActiveEmbeddingConfig(): Promise<AiConfigVersion | null> {
  return db.aiConfigVersion.findFirst({
    where: { functionId: "AG-02" },
    orderBy: { version: "desc" },
  });
}

/**
 * One unit of embedding work: owns (or borrows) the AG-02 AiJob that token usage is recorded
 * against. The AiJob is created lazily on the first real provider call, so a run that is fully
 * served from the cache costs nothing and leaves no job behind.
 */
export class EmbeddingSession {
  readonly model: string;
  readonly config: AiConfigVersion;
  private readonly deps: EmbeddingRuntimeDeps;
  private readonly opts: EmbeddingSessionOptions;
  private readonly ownsJob: boolean;
  private jobReady = false;
  embeddedTexts = 0;
  totalTokens = 0;

  private constructor(deps: EmbeddingRuntimeDeps, config: AiConfigVersion, opts: EmbeddingSessionOptions) {
    this.deps = deps;
    this.config = config;
    this.model = config.model;
    this.opts = opts;
    this.ownsJob = !opts.usageJobId;
  }

  static async open(deps: EmbeddingRuntimeDeps, opts: EmbeddingSessionOptions): Promise<EmbeddingSession> {
    const config = await getActiveEmbeddingConfig();
    if (!config) {
      throw new EmbeddingRuntimeError(
        "EMBEDDING_CONFIG_MISSING",
        "No AG-02 AiConfigVersion exists; seed the AI configuration first.",
      );
    }
    return new EmbeddingSession(deps, config, opts);
  }

  get aiJobId(): string {
    return this.opts.usageJobId ?? `embed-${this.opts.jobKey}`;
  }

  /** True once this session created/updated its own AiJob row. */
  get hasJob(): boolean {
    return this.ownsJob && this.jobReady;
  }

  private now(): Date {
    return (this.deps.now ?? (() => new Date()))();
  }

  private async upsertOwnJob(
    data: Partial<Prisma.AiJobUncheckedCreateInput> & { status: Prisma.AiJobUncheckedCreateInput["status"] },
    provider: string | null,
  ): Promise<void> {
    if (!this.ownsJob) return;
    const now = this.now();
    const attempt = this.opts.attempt ?? 1;
    await db.aiJob.upsert({
      where: { id: this.aiJobId },
      create: {
        id: this.aiJobId,
        accountId: this.opts.accountId,
        functionId: "AG-02",
        idempotencyKey: buildAiIdempotencyKey(this.opts.accountId, "AG-02", {
          purpose: this.opts.purpose,
          jobKey: this.opts.jobKey,
        }),
        input: { purpose: this.opts.purpose, ...this.opts.target } as Prisma.InputJsonValue,
        configVersionId: this.config.id,
        provider,
        model: this.model,
        attempts: attempt,
        startedAt: now,
        deadlineAt: new Date(now.getTime() + AI_RUNTIME.deadlineMs),
        ...data,
      },
      update: { attempts: attempt, provider, model: this.model, ...data },
    });
    this.jobReady = true;
  }

  private async recordUsage(provider: string, usage: AiUsage | undefined): Promise<void> {
    if (!usage || usage.totalTokens <= 0) return;
    this.totalTokens += usage.totalTokens;
    await db.aiTokenUsage.create({
      data: {
        jobId: this.aiJobId,
        periodMonth: utcMonthKey(this.now()),
        provider,
        model: this.model,
        attempt: this.opts.attempt ?? 1,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        totalTokens: usage.totalTokens,
      },
    });
    await checkAndAlertAiBudget({ now: this.now }).catch(() => {});
  }

  private async assertBudget(providerName: string): Promise<void> {
    const aggregate = await db.aiTokenUsage.aggregate({
      where: { periodMonth: utcMonthKey(this.now()) },
      _sum: { totalTokens: true },
    });
    const budget = evaluateTokenBudget(aggregate._sum.totalTokens ?? 0, getEnv().AI_MONTHLY_TOKEN_BUDGET);
    if (budget.state !== "exhausted") return;
    await this.upsertOwnJob(
      {
        status: "BudgetExhausted",
        errorCode: "AI_BUDGET_EXHAUSTED",
        errorMessage: "The monthly AI token budget is exhausted.",
        finishedAt: this.now(),
      },
      providerName,
    );
    throw new EmbeddingRuntimeError("AI_BUDGET_EXHAUSTED", "The monthly AI token budget is exhausted.");
  }

  /** Embeds `texts` with the kind's task type and returns unit-length 1536-dim vectors in order. */
  async embed(texts: readonly string[], kind: EmbeddingKind): Promise<number[][]> {
    if (texts.length === 0) return [];
    const provider = this.deps.provider();
    if (!provider) throw new EmbeddingRuntimeError("AI_UNAVAILABLE", "AI is not configured on this server.");

    await this.assertBudget(provider.name);
    await this.upsertOwnJob({ status: "Running" }, provider.name);

    const signals = [AbortSignal.timeout(this.deps.attemptTimeoutMs ?? AI_RUNTIME.attemptTimeoutMs)];
    if (this.deps.abortSignal) signals.push(this.deps.abortSignal);

    let result;
    try {
      result = await provider.embed({
        model: this.model,
        values: [...texts],
        taskType: EMBEDDING_TASK_TYPES[kind],
        dimensions: EMBEDDING_DIMENSIONS,
        abortSignal: AbortSignal.any(signals),
      });
    } catch (error) {
      if (error instanceof AiProviderError) await this.recordUsage(provider.name, error.usage);
      throw error;
    }
    await this.recordUsage(provider.name, result.usage);

    if (result.embeddings.length !== texts.length) {
      throw new EmbeddingRuntimeError(
        "INVALID_EMBEDDING",
        `Provider returned ${result.embeddings.length} embeddings for ${texts.length} texts.`,
      );
    }
    try {
      const unit = result.embeddings.map((vector) => l2Normalize(vector));
      for (const vector of unit) assertUnitVector(vector);
      this.embeddedTexts += texts.length;
      return unit;
    } catch (error) {
      throw new EmbeddingRuntimeError(
        "INVALID_EMBEDDING",
        error instanceof Error ? error.message : "Provider returned an invalid embedding.",
      );
    }
  }

  async complete(result: Record<string, unknown>): Promise<void> {
    if (!this.hasJob) return;
    await db.aiJob.update({
      where: { id: this.aiJobId },
      data: {
        status: "Completed",
        result: result as Prisma.InputJsonValue,
        errorCode: null,
        errorMessage: null,
        finishedAt: this.now(),
      },
    });
  }

  async fail(code: string, message: string, final: boolean): Promise<void> {
    if (!this.hasJob) return;
    const current = await db.aiJob.findUnique({ where: { id: this.aiJobId }, select: { status: true } });
    if (current?.status === "BudgetExhausted") return;
    await db.aiJob.update({
      where: { id: this.aiJobId },
      data: final
        ? { status: "Failed", errorCode: code, errorMessage: message, finishedAt: this.now() }
        : { status: "Retrying", errorCode: code },
    });
  }
}

// ── Building blocks (also used by #18 matching) ─────────────────────────────

/**
 * Returns a vector for every (normalised) skill, embedding only cache misses (`textHash + model`)
 * in one provider call and caching them. Keys are normalised skill texts.
 */
export async function ensureSkillEmbeddings(
  session: EmbeddingSession,
  skills: readonly string[],
): Promise<Map<string, number[]>> {
  const normalized = uniqueNormalizedSkills(skills);
  if (normalized.length === 0) return new Map();
  const hashes = normalized.map((skill) => computeTextHash(skill));
  const cached = await vectors.findCachedSkillHashes(hashes, session.model);
  const plan = planSkillEmbeddings(normalized, cached);

  if (plan.missing.length > 0) {
    const embedded = await session.embed(
      plan.missing.map((s) => s.text),
      "skill",
    );
    await vectors.upsertSkillEmbeddings(
      plan.missing.map((s, i) => ({
        textHash: s.textHash,
        model: session.model,
        text: s.text,
        taskType: EMBEDDING_TASK_TYPES.skill,
        vector: embedded[i] as number[],
      })),
    );
  }

  const stored = await vectors.getSkillVectors(hashes, session.model);
  const out = new Map<string, number[]>();
  for (const s of plan.all) {
    const vector = stored.get(s.textHash);
    if (vector) out.set(s.text, vector);
  }
  return out;
}

/** Embeds ad-hoc text (e.g. a search query) without storing it. */
export async function embedQueryText(
  session: EmbeddingSession,
  text: string,
  kind: EmbeddingKind = "query",
): Promise<number[]> {
  const normalized = normalizeEmbeddingText(text);
  if (!normalized) throw new EmbeddingRuntimeError("INVALID_EMBEDDING", "Cannot embed empty text.");
  const [vector] = await session.embed([normalized], kind);
  return vector as number[];
}

export interface ProfileRefreshResult {
  status: "refreshed" | "cleared";
  embeddedSkills: number;
  profileEmbedded: boolean;
  skills: number;
  textHash: string | null;
  model: string;
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Text that the holistic Freelancer vector is built from (current profile + approved, unexpired evidence). */
export async function loadProfileEmbeddingText(
  accountId: string,
  now: Date = new Date(),
): Promise<{ text: string; skills: string[] } | null> {
  const profile = await db.freelancerProfile.findUnique({
    where: { accountId },
    select: { headline: true, description: true, skills: true, categories: true },
  });
  if (!profile) return null;
  const certificates = await db.competenceEvidence.findMany({
    where: {
      accountId,
      status: "Approved",
      OR: [{ expiryDate: null }, { expiryDate: { gte: startOfUtcDay(now) } }],
    },
    select: { title: true, issuer: true },
  });
  return {
    text: buildProfileEmbeddingText({ ...profile, certificates }),
    skills: profile.skills,
  };
}

/** Re-embeds whatever changed in a Freelancer's per-skill and holistic vectors. */
export async function refreshProfileEmbeddings(
  session: EmbeddingSession,
  accountId: string,
  now: Date = new Date(),
): Promise<ProfileRefreshResult> {
  const source = await loadProfileEmbeddingText(accountId, now);
  if (!source || !source.text) {
    await vectors.deleteProfileEmbeddings(accountId);
    return { status: "cleared", embeddedSkills: 0, profileEmbedded: false, skills: 0, textHash: null, model: session.model };
  }

  const skillsBefore = session.embeddedTexts;
  const skillVectors = await ensureSkillEmbeddings(session, source.skills);
  const embeddedSkills = session.embeddedTexts - skillsBefore;

  const textHash = computeTextHash(source.text);
  const meta = await vectors.getProfileEmbeddingMeta(accountId);
  const stale = !meta || meta.textHash !== textHash || meta.model !== session.model;
  // Embed the sectioned text as built (line breaks kept); the hash ignores whitespace differences.
  const profileVector = stale ? ((await session.embed([source.text], "profile"))[0] as number[]) : null;

  const links = [...skillVectors.keys()].map((skill) => ({ skill, textHash: computeTextHash(skill) }));
  await db.$transaction(async (tx) => {
    await vectors.replaceProfileSkillLinks(accountId, session.model, links, tx);
    if (profileVector) {
      await vectors.upsertProfileEmbedding(
        { accountId, textHash, model: session.model, taskType: EMBEDDING_TASK_TYPES.profile, vector: profileVector },
        tx,
      );
    }
  });

  return {
    status: "refreshed",
    embeddedSkills,
    profileEmbedded: Boolean(profileVector),
    skills: links.length,
    textHash,
    model: session.model,
  };
}

export interface PrdRefreshResult {
  status: "refreshed" | "unchanged" | "superseded";
  prdEmbedded: boolean;
  embeddedSkills: number;
  textHash: string;
  model: string;
}

/** Stores the holistic vector of a published PRD (and caches its required-skill vectors). */
export async function refreshProjectEmbedding(
  session: EmbeddingSession,
  data: Omit<PrdEmbeddingJobData, "kind">,
): Promise<PrdRefreshResult> {
  const text = normalizeEmbeddingText(data.text);
  if (!text) throw new EmbeddingRuntimeError("INVALID_EMBEDDING", "Cannot embed an empty PRD.");
  const textHash = computeTextHash(text);

  const skillsBefore = session.embeddedTexts;
  await ensureSkillEmbeddings(session, data.skills);
  const embeddedSkills = session.embeddedTexts - skillsBefore;

  const meta = await vectors.getProjectEmbeddingMeta(data.projectId);
  if (meta && meta.prdVersionNumber > data.prdVersionNumber) {
    return { status: "superseded", prdEmbedded: false, embeddedSkills, textHash, model: session.model };
  }
  if (meta && meta.textHash === textHash && meta.model === session.model) {
    await vectors.updateProjectEmbeddingVersion(data);
    return { status: "unchanged", prdEmbedded: false, embeddedSkills, textHash, model: session.model };
  }

  const vector = await embedQueryText(session, text, "prd");
  const written = await vectors.upsertProjectEmbedding({
    projectId: data.projectId,
    prdVersionId: data.prdVersionId,
    prdVersionNumber: data.prdVersionNumber,
    textHash,
    model: session.model,
    taskType: EMBEDDING_TASK_TYPES.prd,
    vector,
  });
  return {
    status: written ? "refreshed" : "superseded",
    prdEmbedded: written,
    embeddedSkills,
    textHash,
    model: session.model,
  };
}

// ── BullMQ processor (dispatched from the AI worker) ────────────────────────

export function isEmbeddingJobData(data: unknown): data is EmbeddingJobData {
  const kind = (data as { kind?: unknown } | null)?.kind;
  return kind === "profile" || kind === "prd";
}

export async function processEmbeddingJob(
  deps: EmbeddingRuntimeDeps,
  job: Job<EmbeddingJobData>,
  bullSignal?: AbortSignal,
): Promise<Record<string, unknown>> {
  const data = job.data;
  const attempt = job.attemptsMade + 1;
  const maxAttempts = job.opts.attempts ?? AI_RUNTIME.attempts;
  const now = deps.now ?? (() => new Date());
  const accountId = data.kind === "profile" ? data.accountId : data.ownerAccountId;
  const target: Record<string, string | number> =
    data.kind === "profile"
      ? { accountId: data.accountId }
      : { projectId: data.projectId, prdVersionId: data.prdVersionId };

  let session: EmbeddingSession;
  try {
    session = await EmbeddingSession.open(
      { ...deps, abortSignal: bullSignal },
      {
        accountId,
        purpose: data.kind === "profile" ? "profile-embedding" : "prd-embedding",
        target,
        jobKey: `${job.id}-${job.timestamp}`,
        attempt,
      },
    );
  } catch (error) {
    throw new UnrecoverableError(error instanceof Error ? error.message : "Embedding config missing.");
  }

  try {
    const result =
      data.kind === "profile"
        ? await refreshProfileEmbeddings(session, data.accountId, now())
        : await refreshProjectEmbedding(session, data);
    await session.complete({ ...result });
    return { ...result };
  } catch (error) {
    if (error instanceof EmbeddingRuntimeError) {
      await session.fail(error.code, error.message, true);
      throw new UnrecoverableError(`${error.code}: ${error.message}`);
    }
    if (error instanceof AiProviderError) {
      const retryable = error.kind !== "safety_blocked" && error.kind !== "fatal";
      const final = !retryable || attempt >= maxAttempts;
      await session.fail(PROVIDER_FAILURE_CODES[error.kind], error.message, final);
      if (final) throw new UnrecoverableError(`${PROVIDER_FAILURE_CODES[error.kind]}: ${error.message}`);
      throw new Error(`Embedding attempt ${attempt} failed (${error.kind}); retrying.`);
    }
    await session.fail("PROVIDER_ERROR", error instanceof Error ? error.message : "Unknown error", attempt >= maxAttempts);
    throw error;
  }
}
