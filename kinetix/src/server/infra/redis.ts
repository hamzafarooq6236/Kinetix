import IORedis from "ioredis";
import {
  type RedisHealthResult,
  resolveRedisPrefix,
} from "@/server/rules/infra";
import { getEnv } from "./env";

const globalForRedis = globalThis as typeof globalThis & {
  __kinetixQueueRedis?: IORedis;
};

export function getRedisPrefix(): string {
  return resolveRedisPrefix({
    REDIS_PREFIX: process.env.REDIS_PREFIX,
    VITEST_POOL_ID: process.env.VITEST_POOL_ID,
  });
}

/**
 * Fail-fast Redis connection for Next.js producers (BullMQ Queue).
 */
export function getQueueConnection(): IORedis {
  if (!globalForRedis.__kinetixQueueRedis) {
    const client = new IORedis(getEnv().REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });
    client.on("error", () => {
      // Errors surface to callers of queued commands rather than crashing the process.
    });
    globalForRedis.__kinetixQueueRedis = client;
  }
  return globalForRedis.__kinetixQueueRedis;
}

/**
 * Dedicated blocking Redis connection for BullMQ workers and QueueEvents (`maxRetriesPerRequest: null`).
 */
export function createWorkerConnection(): IORedis {
  const client = new IORedis(getEnv().REDIS_URL, {
    maxRetriesPerRequest: null,
  });
  client.on("error", () => {
    // Handled by BullMQ worker error listeners and caller retry loops.
  });
  return client;
}

const globalForCommandRedis = globalThis as typeof globalThis & {
  __kinetixCommandRedis?: IORedis;
};

/**
 * Shared general-purpose Redis connection (offline queue enabled) for app-level commands such as
 * the AI rate limiter and pub/sub publishing from the web process.
 */
export function getCommandConnection(): IORedis {
  if (!globalForCommandRedis.__kinetixCommandRedis) {
    globalForCommandRedis.__kinetixCommandRedis = createWorkerConnection();
  }
  return globalForCommandRedis.__kinetixCommandRedis;
}

export async function closeCommandConnection(): Promise<void> {
  const client = globalForCommandRedis.__kinetixCommandRedis;
  if (!client) return;
  globalForCommandRedis.__kinetixCommandRedis = undefined;
  try {
    await client.quit();
  } catch {
    client.disconnect();
  }
}

export async function closeQueueConnection(): Promise<void> {
  const client = globalForRedis.__kinetixQueueRedis;
  if (!client) return;
  globalForRedis.__kinetixQueueRedis = undefined;
  try {
    await client.quit();
  } catch {
    client.disconnect();
  }
}

export async function checkRedisHealth(): Promise<RedisHealthResult> {
  const start = performance.now();
  const probe = new IORedis(getEnv().REDIS_URL, {
    maxRetriesPerRequest: 1,
    connectTimeout: 3000,
    retryStrategy: () => null,
    lazyConnect: true,
  });
  probe.on("error", () => {});

  try {
    await probe.connect();
    const pong = await probe.ping();
    return {
      ok: pong === "PONG",
      latencyMs: Math.round(performance.now() - start),
      details: pong,
    };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - start),
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    try {
      await probe.quit();
    } catch {
      probe.disconnect();
    }
  }
}
