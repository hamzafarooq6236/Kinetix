import type IORedis from "ioredis";
import { createWorkerConnection } from "./redis";

/**
 * AI job progress events over Redis pub/sub (no `server-only`: the worker publishes).
 * Each event gets a per-job sequence number and is appended to a short-lived replay log so an
 * SSE client connecting late still receives every step and token chunk in order.
 */

export type AiJobEventPayload =
  | { type: "status"; status: string }
  | { type: "step"; step: string; attempt: number }
  | { type: "token"; delta: string; attempt: number }
  | { type: "retrying"; attempt: number; delayMs: number; code: string }
  | { type: "completed"; configVersionId: string; needsHumanReview: boolean }
  | { type: "failed"; code: string; message: string }
  | { type: "budget_exhausted" };

export type AiJobEvent = AiJobEventPayload & { seq: number; jobId: string; at: string };

export const AI_JOB_EVENT_LOG_TTL_SECONDS = 60 * 60;

export function aiJobChannel(prefix: string, jobId: string): string {
  return `${prefix}:ai:job:${jobId}`;
}

function eventLogKey(prefix: string, jobId: string): string {
  return `${prefix}:ai:job:${jobId}:log`;
}

function sequenceKey(prefix: string, jobId: string): string {
  return `${prefix}:ai:job:${jobId}:seq`;
}

/** Fan-in channel for the Admin live job monitor (every job's lifecycle events, never token chunks). */
export function aiMonitorChannel(prefix: string): string {
  return `${prefix}:ai:monitor`;
}

export function isMonitorAiJobEvent(event: AiJobEventPayload): boolean {
  return event.type !== "token";
}

export function isTerminalAiJobEvent(event: AiJobEventPayload): boolean {
  return event.type === "completed" || event.type === "failed" || event.type === "budget_exhausted";
}

export async function publishAiJobEvent(
  redis: IORedis,
  prefix: string,
  jobId: string,
  payload: AiJobEventPayload,
): Promise<AiJobEvent> {
  const seq = await redis.incr(sequenceKey(prefix, jobId));
  const event: AiJobEvent = { ...payload, seq, jobId, at: new Date().toISOString() };
  const serialized = JSON.stringify(event);
  const tx = redis
    .multi()
    .rpush(eventLogKey(prefix, jobId), serialized)
    .expire(eventLogKey(prefix, jobId), AI_JOB_EVENT_LOG_TTL_SECONDS)
    .expire(sequenceKey(prefix, jobId), AI_JOB_EVENT_LOG_TTL_SECONDS)
    .publish(aiJobChannel(prefix, jobId), serialized);
  if (isMonitorAiJobEvent(payload)) tx.publish(aiMonitorChannel(prefix), serialized);
  await tx.exec();
  return event;
}

export async function readAiJobEventLog(
  redis: IORedis,
  prefix: string,
  jobId: string,
): Promise<AiJobEvent[]> {
  const rows = await redis.lrange(eventLogKey(prefix, jobId), 0, -1);
  return rows.map((row) => JSON.parse(row) as AiJobEvent);
}

export interface AiJobEventSubscription {
  close(): Promise<void>;
}

/** Subscribes on a dedicated connection (a subscribed ioredis client cannot run other commands). */
export async function subscribeAiJobEvents(
  prefix: string,
  jobId: string,
  onEvent: (event: AiJobEvent) => void,
): Promise<AiJobEventSubscription> {
  return subscribeChannel(aiJobChannel(prefix, jobId), onEvent);
}

/** Subscribes to every job's lifecycle events (Admin live job monitor). */
export async function subscribeAiMonitorEvents(
  prefix: string,
  onEvent: (event: AiJobEvent) => void,
): Promise<AiJobEventSubscription> {
  return subscribeChannel(aiMonitorChannel(prefix), onEvent);
}

async function subscribeChannel(
  channel: string,
  onEvent: (event: AiJobEvent) => void,
): Promise<AiJobEventSubscription> {
  const subscriber = createWorkerConnection();
  subscriber.on("message", (incoming: string, message: string) => {
    if (incoming !== channel) return;
    try {
      onEvent(JSON.parse(message) as AiJobEvent);
    } catch {
      // Ignore malformed payloads.
    }
  });
  await subscriber.subscribe(channel);
  return {
    async close() {
      try {
        await subscriber.unsubscribe(channel);
        await subscriber.quit();
      } catch {
        subscriber.disconnect();
      }
    },
  };
}
