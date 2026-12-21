import { Queue } from "bullmq";
import { AI_RUNTIME } from "@/server/rules/ai";
import { getQueueConnection, getRedisPrefix } from "./redis";

export const AI_QUEUE_NAME = "ai";

export interface AiQueueJobData {
  aiJobId: string;
}

/**
 * Embedding refresh jobs (Ticket #17) share the AI queue so the worker's concurrency of 2 caps
 * all provider calls. Job names: `run` (AiJob), `embed-profile`, `embed-prd`.
 */
export const EMBED_PROFILE_JOB = "embed-profile";
export const EMBED_PRD_JOB = "embed-prd";

export interface ProfileEmbeddingJobData {
  kind: "profile";
  accountId: string;
}

export interface PrdEmbeddingJobData {
  kind: "prd";
  projectId: string;
  prdVersionId: string;
  /** Per-project monotonic PrdVersion.number; older versions never overwrite newer vectors. */
  prdVersionNumber: number;
  ownerAccountId: string;
  /** Holistic PRD text to embed (built by the caller from the published PrdVersion). */
  text: string;
  /** Required skills to pre-embed into the per-skill cache. */
  skills: string[];
}

export type EmbeddingJobData = ProfileEmbeddingJobData | PrdEmbeddingJobData;

/** AG-02 matching run (Ticket #18): ranks eligible Freelancers for one MatchRun row. */
export const MATCH_RUN_JOB = "match-run";

export interface MatchRunJobData {
  kind: "match";
  matchRunId: string;
}

export type AiQueuePayload = AiQueueJobData | EmbeddingJobData | MatchRunJobData;

const globalForAiQueue = globalThis as typeof globalThis & {
  __kinetixAiQueue?: { prefix: string; queue: Queue<AiQueuePayload> };
};

export function getAiQueue(): Queue<AiQueuePayload> {
  const prefix = getRedisPrefix();
  const cached = globalForAiQueue.__kinetixAiQueue;
  if (cached && cached.prefix === prefix) return cached.queue;

  const queue = new Queue<AiQueuePayload>(AI_QUEUE_NAME, {
    connection: getQueueConnection(),
    prefix,
    defaultJobOptions: {
      attempts: AI_RUNTIME.attempts,
      backoff: { type: "exponential", delay: AI_RUNTIME.backoffBaseMs },
      removeOnComplete: { age: 7 * 86_400, count: 1000 },
      removeOnFail: { age: 30 * 86_400 },
    },
  });
  globalForAiQueue.__kinetixAiQueue = { prefix, queue };
  return queue;
}

/** Enqueues the persisted AiJob; the BullMQ job id equals the AiJob id. */
export async function enqueueAiJob(aiJobId: string): Promise<void> {
  await getAiQueue().add("run", { aiJobId }, { jobId: aiJobId });
}

/**
 * Queues an asynchronous profile embedding refresh. De-duplicated per account: while one refresh
 * runs, later requests collapse into a single follow-up run (BullMQ `keepLastIfActive`), and the
 * worker always reads the latest profile, so bursts of edits never fan out into many calls.
 */
export async function enqueueProfileEmbeddingRefresh(accountId: string): Promise<void> {
  const data: ProfileEmbeddingJobData = { kind: "profile", accountId };
  await getAiQueue().add(EMBED_PROFILE_JOB, data, {
    deduplication: { id: `embed-profile-${accountId}`, keepLastIfActive: true },
  });
}

/** Queues an asynchronous published-PRD embedding refresh, de-duplicated per immutable PrdVersion. */
export async function enqueuePrdEmbeddingRefresh(data: Omit<PrdEmbeddingJobData, "kind">): Promise<void> {
  const payload: PrdEmbeddingJobData = { kind: "prd", ...data };
  await getAiQueue().add(EMBED_PRD_JOB, payload, {
    deduplication: { id: `embed-prd-${data.prdVersionId}`, keepLastIfActive: true },
  });
}

/** Queues one AG-02 MatchRun; the BullMQ job id is derived from the run id, so re-queueing is idempotent. */
export async function enqueueMatchRun(matchRunId: string): Promise<void> {
  const data: MatchRunJobData = { kind: "match", matchRunId };
  await getAiQueue().add(MATCH_RUN_JOB, data, { jobId: `match-${matchRunId}` });
}

export async function closeAiQueue(): Promise<void> {
  const cached = globalForAiQueue.__kinetixAiQueue;
  globalForAiQueue.__kinetixAiQueue = undefined;
  if (cached) await cached.queue.close();
}
