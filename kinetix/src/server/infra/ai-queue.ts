import { Queue } from "bullmq";
import { AI_RUNTIME } from "@/server/rules/ai";
import { getQueueConnection, getRedisPrefix } from "./redis";

export const AI_QUEUE_NAME = "ai";

export interface AiQueueJobData {
  aiJobId: string;
}

const globalForAiQueue = globalThis as typeof globalThis & {
  __kinetixAiQueue?: { prefix: string; queue: Queue<AiQueueJobData> };
};

export function getAiQueue(): Queue<AiQueueJobData> {
  const prefix = getRedisPrefix();
  const cached = globalForAiQueue.__kinetixAiQueue;
  if (cached && cached.prefix === prefix) return cached.queue;

  const queue = new Queue<AiQueueJobData>(AI_QUEUE_NAME, {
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

export async function closeAiQueue(): Promise<void> {
  const cached = globalForAiQueue.__kinetixAiQueue;
  globalForAiQueue.__kinetixAiQueue = undefined;
  if (cached) await cached.queue.close();
}
