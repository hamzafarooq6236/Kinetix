import type IORedis from "ioredis";
import { AI_RUNTIME, computeRateLimitRetryAfterMs } from "@/server/rules/ai";

/**
 * Redis sliding-window limiter: 10 AI jobs per rolling 15 minutes per account (Q14).
 * Atomic via a Lua script over a sorted set of submission timestamps.
 */

const SLIDING_WINDOW_SCRIPT = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local max = tonumber(ARGV[3])
local member = ARGV[4]
redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
local count = redis.call('ZCARD', key)
if count >= max then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  return {0, count, tonumber(oldest[2])}
end
redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window)
return {1, count + 1, 0}
`;

export interface RateLimitDecision {
  allowed: boolean;
  count: number;
  retryAfterMs: number;
}

function rateLimitKey(prefix: string, accountId: string): string {
  return `${prefix}:ai:rl:${accountId}`;
}

export async function consumeAiRateLimit(
  redis: IORedis,
  prefix: string,
  accountId: string,
  member: string,
  nowMs: number = Date.now(),
  limit: { max: number; windowMs: number } = AI_RUNTIME.rateLimit,
): Promise<RateLimitDecision> {
  const [allowed, count, oldest] = (await redis.eval(
    SLIDING_WINDOW_SCRIPT,
    1,
    rateLimitKey(prefix, accountId),
    String(nowMs),
    String(limit.windowMs),
    String(limit.max),
    member,
  )) as [number, number, number];

  return {
    allowed: allowed === 1,
    count,
    retryAfterMs: allowed === 1 ? 0 : computeRateLimitRetryAfterMs(oldest, nowMs, limit.windowMs),
  };
}

/** Returns a consumed slot (e.g. when the job could not be persisted). */
export async function releaseAiRateLimit(
  redis: IORedis,
  prefix: string,
  accountId: string,
  member: string,
): Promise<void> {
  await redis.zrem(rateLimitKey(prefix, accountId), member);
}
