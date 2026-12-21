import { UnrecoverableError, Worker, type Job } from "bullmq";
import type IORedis from "ioredis";
import type { Prisma } from "../generated/prisma/client";
import { db } from "../server/infra/db";
import { checkAndAlertAiBudget } from "../server/infra/ai-budget-alert";
import { finalizeClarityAssessmentForJob } from "../server/infra/clarity-store";
import { type AiJobEventPayload, publishAiJobEvent } from "../server/infra/ai-events";
import {
  type AiProvider,
  AiProviderError,
  type AiUsage,
  resolveAiProvider,
} from "../server/infra/ai-provider";
import {
  AI_QUEUE_NAME,
  type AiQueueJobData,
  type AiQueuePayload,
  type EmbeddingJobData,
  type MatchRunJobData,
} from "../server/infra/ai-queue";
import { finalizeBudgetAssessmentFromAiJob } from "../server/infra/budget-realism-repository";
import {
  AI_RUNTIME,
  type AiJobErrorCode,
  computeAttemptTimeoutMs,
  decideAfterAiFailure,
  isAiFunctionId,
  needsHumanReview,
  utcMonthKey,
} from "../server/rules/ai";
import { ag01TurnDefinition, getAiFunctionDefinition } from "../server/rules/ai-functions";
import {
  completeScopeScribeTurnForJob,
  failScopeScribeTurnForJob,
} from "../server/infra/scopescribe-turn-store";
import { finalizeScreeningForAiJob } from "../server/infra/screening-store";
import { isEmbeddingJobData, processEmbeddingJob } from "./embedding-runtime";
import { finalizeMatchExplanationForJob } from "../server/infra/match-store";
import { isMatchRunJobData, processMatchRunJob } from "./matching-runtime";

/**
 * Dedicated BullMQ AI worker (concurrency 2). Each attempt is aborted after 30 s (or the remaining
 * 120 s submission deadline), 429/5xx/timeouts retry with 2 s/4 s backoff, schema-invalid output
 * retries once, and safety blocks never retry. Progress is published over Redis pub/sub.
 */

export interface AiWorkerOptions {
  connection: IORedis;
  publisher: IORedis;
  prefix: string;
  /** Defaults to `resolveAiProvider()` per job (Gemini when GEMINI_API_KEY is set, otherwise unavailable). */
  provider?: () => AiProvider | null;
  attemptTimeoutMs?: number;
  now?: () => Date;
}

interface AiRuntimeContext {
  publisher: IORedis;
  prefix: string;
  provider: () => AiProvider | null;
  attemptTimeoutMs: number;
  now: () => Date;
}

const FAILURE_MESSAGES: Record<AiJobErrorCode, string> = {
  RATE_LIMITED: "The AI provider kept rate-limiting this job.",
  PROVIDER_UNAVAILABLE: "The AI provider was unavailable after 3 attempts.",
  TIMEOUT: "The AI call timed out after 3 attempts.",
  SCHEMA_INVALID: "The AI returned malformed output twice.",
  SAFETY_BLOCKED: "The AI declined this request for safety reasons.",
  PROVIDER_ERROR: "The AI provider rejected this request.",
  DEADLINE_EXCEEDED: "The job could not finish within 120 seconds of submission.",
  AI_UNAVAILABLE: "AI is not configured on this server.",
};

async function emit(ctx: AiRuntimeContext, jobId: string, payload: AiJobEventPayload) {
  await publishAiJobEvent(ctx.publisher, ctx.prefix, jobId, payload);
}

async function recordUsage(
  ctx: AiRuntimeContext,
  jobId: string,
  attempt: number,
  provider: string,
  model: string,
  usage: AiUsage | undefined,
) {
  if (!usage || usage.totalTokens <= 0) return;
  await db.aiTokenUsage.create({
    data: {
      jobId,
      periodMonth: utcMonthKey(ctx.now()),
      provider,
      model,
      attempt,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
    },
  });
  await checkAndAlertAiBudget({ now: ctx.now }).catch(() => {});
}

async function failJob(
  ctx: AiRuntimeContext,
  jobId: string,
  code: AiJobErrorCode,
  attempt: number,
  functionId?: string,
): Promise<never> {
  const message = FAILURE_MESSAGES[code];
  await db.aiJob.update({
    where: { id: jobId },
    data: {
      status: "Failed",
      errorCode: code,
      errorMessage: message,
      attempts: attempt,
      finishedAt: ctx.now(),
    },
  });
  if (functionId === "CAP-01") {
    await finalizeClarityAssessmentForJob(jobId);
  } else if (functionId === "CAP-03") {
    await finalizeMatchExplanationForJob(jobId);
  } else if (functionId === "CAP-07") {
    await finalizeScreeningForAiJob(jobId, { now: ctx.now });
  }
  await finalizeBudgetAssessmentFromAiJob(jobId);
  await failScopeScribeTurnForJob({ jobId, errorCode: code, errorMessage: message });
  await emit(ctx, jobId, { type: "status", status: "Failed" });
  await emit(ctx, jobId, { type: "failed", code, message });
  throw new UnrecoverableError(`${code}: ${message}`);
}

export async function processAiJob(
  ctx: AiRuntimeContext,
  job: Job<AiQueueJobData>,
  bullSignal?: AbortSignal,
): Promise<{ status: string }> {
  const jobId = job.data.aiJobId;
  const attempt = job.attemptsMade + 1;

  const row = await db.aiJob.findUnique({
    where: { id: jobId },
    include: { configVersion: true },
  });
  if (!row) throw new UnrecoverableError(`AiJob ${jobId} not found`);
  if (row.status === "Completed" || row.status === "Failed" || row.status === "BudgetExhausted") {
    return { status: row.status };
  }

  const nowMs = ctx.now().getTime();
  const deadlineAtMs = row.deadlineAt.getTime();
  const timeoutMs = computeAttemptTimeoutMs(nowMs, deadlineAtMs, ctx.attemptTimeoutMs);
  if (timeoutMs <= 0) return failJob(ctx, jobId, "DEADLINE_EXCEEDED", row.attempts, row.functionId);

  const definition = isAiFunctionId(row.functionId)
    ? getAiFunctionDefinition(row.functionId)
    : undefined;
  if (!definition) return failJob(ctx, jobId, "PROVIDER_ERROR", row.attempts, row.functionId);

  const provider = ctx.provider();
  if (!provider) return failJob(ctx, jobId, "AI_UNAVAILABLE", row.attempts, row.functionId);

  const config = row.configVersion;
  await db.aiJob.update({
    where: { id: jobId },
    data: {
      status: "Running",
      attempts: attempt,
      startedAt: row.startedAt ?? ctx.now(),
      provider: provider.name,
      model: config.model,
    },
  });
  await emit(ctx, jobId, { type: "status", status: "Running" });
  await emit(ctx, jobId, { type: "step", step: "validating-input", attempt });

  const parsedInput = definition.inputSchema.safeParse(row.input);
  if (!parsedInput.success) return failJob(ctx, jobId, "PROVIDER_ERROR", attempt, row.functionId);

  await emit(ctx, jobId, { type: "step", step: "calling-model", attempt });

  const signals = [AbortSignal.timeout(timeoutMs)];
  if (bullSignal) signals.push(bullSignal);
  const abortSignal = AbortSignal.any(signals);

  try {
    const result = await provider.generate({
      model: config.model,
      instructions: config.instructions,
      prompt: definition.buildPrompt(parsedInput.data),
      schema: definition.outputSchema,
      abortSignal,
      onToken: (delta) => emit(ctx, jobId, { type: "token", delta, attempt }),
    });

    await recordUsage(ctx, jobId, attempt, provider.name, config.model, result.usage);
    await emit(ctx, jobId, { type: "step", step: "validating-output", attempt });

    const confidence = definition.confidenceOf(result.output);
    const review = needsHumanReview(confidence, config.threshold);
    await db.aiJob.update({
      where: { id: jobId },
      data: {
        status: "Completed",
        result: result.output as Prisma.InputJsonValue,
        confidence,
        needsHumanReview: review,
        configVersionId: config.id,
        errorCode: null,
        errorMessage: null,
        finishedAt: ctx.now(),
      },
    });
    if (row.functionId === "CAP-01") {
      await finalizeClarityAssessmentForJob(jobId);
    } else if (row.functionId === "CAP-02") {
      await finalizeBudgetAssessmentFromAiJob(jobId);
    } else if (row.functionId === "CAP-03") {
      await finalizeMatchExplanationForJob(jobId);
    } else if (row.functionId === "CAP-07") {
      await finalizeScreeningForAiJob(jobId, { now: ctx.now });
    } else if (row.functionId === "AG-01") {
      const parsedOutput = ag01TurnDefinition.outputSchema.safeParse(result.output);
      if (parsedOutput.success) {
        await completeScopeScribeTurnForJob({
          jobId,
          configVersionId: config.id,
          output: parsedOutput.data,
          confidence,
          needsHumanReview: review,
        });
      }
    }
    await emit(ctx, jobId, { type: "status", status: "Completed" });
    await emit(ctx, jobId, { type: "completed", configVersionId: config.id, needsHumanReview: review });
    return { status: "Completed" };
  } catch (error) {
    const providerError =
      error instanceof AiProviderError
        ? error
        : new AiProviderError("fatal", error instanceof Error ? error.message : "Unknown error");
    await recordUsage(ctx, jobId, attempt, provider.name, config.model, providerError.usage);

    const schemaFailures =
      row.schemaFailures + (providerError.kind === "schema_invalid" ? 1 : 0);
    if (schemaFailures !== row.schemaFailures) {
      await db.aiJob.update({ where: { id: jobId }, data: { schemaFailures } });
    }

    const decision = decideAfterAiFailure({
      kind: providerError.kind,
      attemptsMade: attempt,
      schemaFailures,
      maxAttempts: job.opts.attempts ?? AI_RUNTIME.attempts,
      nowMs: ctx.now().getTime(),
      deadlineAtMs,
    });

    if (decision.action === "fail") {
      return failJob(ctx, jobId, decision.code, attempt, row.functionId);
    }

    await db.aiJob.update({
      where: { id: jobId },
      data: { status: "Retrying", errorCode: providerError.kind.toUpperCase() },
    });
    await emit(ctx, jobId, { type: "status", status: "Retrying" });
    await emit(ctx, jobId, {
      type: "retrying",
      attempt,
      delayMs: decision.delayMs,
      code: providerError.kind.toUpperCase(),
    });
    // A plain Error lets BullMQ apply the queue's exponential 2 s / 4 s backoff.
    throw new Error(`Attempt ${attempt} failed (${providerError.kind}); retrying.`);
  }
}

export function createAiWorker(options: AiWorkerOptions): Worker<AiQueuePayload> {
  const ctx: AiRuntimeContext = {
    publisher: options.publisher,
    prefix: options.prefix,
    provider: options.provider ?? resolveAiProvider,
    attemptTimeoutMs: options.attemptTimeoutMs ?? AI_RUNTIME.attemptTimeoutMs,
    now: options.now ?? (() => new Date()),
  };

  return new Worker<AiQueuePayload>(
    AI_QUEUE_NAME,
    (job, _token, signal) =>
      // Embedding refreshes (Ticket #17) and AG-02 match runs (Ticket #18) share this queue so
      // concurrency 2 caps every provider call.
      isMatchRunJobData(job.data)
        ? processMatchRunJob(
            { provider: ctx.provider, now: ctx.now, attemptTimeoutMs: ctx.attemptTimeoutMs },
            job as Job<MatchRunJobData>,
            signal,
          )
        : isEmbeddingJobData(job.data)
        ? processEmbeddingJob(
            { provider: ctx.provider, now: ctx.now, attemptTimeoutMs: ctx.attemptTimeoutMs },
            job as Job<EmbeddingJobData>,
            signal,
          )
        : processAiJob(ctx, job as Job<AiQueueJobData>, signal),
    {
      connection: options.connection,
      prefix: options.prefix,
      concurrency: AI_RUNTIME.concurrency,
      lockDuration: 60_000,
      maxStalledCount: 1,
    },
  );
}
