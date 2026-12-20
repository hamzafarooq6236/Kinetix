# 05 — BullMQ 6.9.0 (+ ioredis)

Sources: `bullmq@6.9.0` d.ts; GitHub taskforcesh/bullmq `docs/gitbook/changelog.md` (v6.0.0 entry 2026-07-30) and `docs/gitbook/guide/*` (connections, retrying-failing-jobs, going-to-production, job-schedulers, workers/cancelling-jobs).

## v5 → v6 breaking changes that matter
- **ioredis is no longer a dependency** → `npm i ioredis` explicitly (optional peer `ioredis >=5.0.0`; latest 6.2.0 — accepted by range; smoke-test).
- **Legacy repeatable jobs REMOVED**: no `repeat` opt on `queue.add/addBulk`, no `Repeat` class, `getRepeatableJobs/removeRepeatable/removeRepeatableByKey` gone → use **Job Schedulers** (`upsertJobScheduler`).
- High-level classes don't expose Redis: `queue.client`, `queue.redisVersion`, `worker.blockingClient` removed. Raw client via `queue.getBackend()` (RedisQueueBackend). Optional 2nd/3rd ctor arg is now a `BackendFactory` (Redis or PostgreSQL backends exist; we use the default Redis backend).
- `worker.waitUntilReady()` resolves `void`. `worker.resume()` is async — `await` it.
- `debounce` option/event removed → `deduplication` / `deduplicated` event. `job.discard()` removed → throw `UnrecoverableError`.
- `paused` job state removed from counts (paused queue jobs show as `waiting`).
- RepeatOptions: no `utc`/`currentDate`/`nthDayOfWeek` → use `tz: 'UTC'`.
- Processor signature now `(job, token?, signal?: AbortSignal) => Promise<R>`; generic `ProgressType` param added.

## Connection
```ts
import IORedis from 'ioredis';
import { Queue, Worker, QueueEvents } from 'bullmq';
// Worker connections MUST have maxRetriesPerRequest: null (BullMQ warns/throws otherwise)
export const workerConn = new IORedis(process.env.REDIS_URL!, { maxRetriesPerRequest: null });
// Producer (Next.js) — fail fast when Redis is down
export const queueConn  = new IORedis(process.env.REDIS_URL!, { maxRetriesPerRequest: 1, enableOfflineQueue: false });
```
- Passing a raw ioredis instance is still supported (wrapped in an `IRedisClient` proxy; `duplicate()` used for blocking conns). Or pass options `{ host, port }` / `{ url }`. Adapter helper `createIORedisClient` also exists.
- **Do NOT use ioredis `keyPrefix`** — incompatible. Use BullMQ `prefix`.
- Production Redis: `maxmemory-policy noeviction`, AOF on.

## Prefix (per-test-worker isolation)
- `prefix?: string` on `QueueOptions`, `WorkerOptions`, `QueueEventsOptions`, `FlowProducerOptions` (default `'bull'`). All parties for a queue must use the same prefix.
```ts
const prefix = `kx-test-${process.env.VITEST_POOL_ID ?? '0'}`;   // vitest exposes VITEST_POOL_ID / VITEST_WORKER_ID
const q = new Queue('ai', { connection, prefix });
const w = new Worker('ai', processor, { connection: workerConn, prefix, concurrency: 2 });
// teardown: await w.close(); await q.obliterate({ force: true }); await q.close();
```
Also prefix your own Redis keys (rate limiter, pub/sub channels) with the same value.

## Queue / job options (3 attempts, 2 s then 4 s)
- Exponential delay = `2^(attemptsMade-1) * delay` → `delay: 2000` gives 2 s, then 4 s. ✔
```ts
const aiQueue = new Queue<AiJobData, AiJobResult>('ai', {
  connection: queueConn, prefix,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },   // jitter?: 0..1 available
    removeOnComplete: { age: 7 * 86400, count: 1000 },
    removeOnFail: { age: 30 * 86400 },
  },
});
await aiQueue.add('cap-01', data, {
  jobId: `cap-01_${accountId}_${draftVersionId}`,   // confirmed (job.js validateOptions): 'Custom Id cannot be integers', 'Custom Id cannot contain :' (except exactly 3 parts); queue names cannot contain ':' either
  deduplication: { id: `${accountId}:cap-01`, ttl: 60_000 }, // DeduplicationOptions: id, ttl?, extend?, replace?, reschedule?, keepLastIfActive?
});
```
- Non-retryable failure (validation, safety block, budget exhausted): `throw new UnrecoverableError('...')` → goes straight to failed.
- Other errors available: `DelayedError`, `RateLimitError`, `WaitingChildrenError`.
- Throw real `Error` objects only.

## Worker, concurrency, per-job timeout
```ts
const worker = new Worker<AiJobData, AiJobResult>('ai', async (job, token, signal) => {
  const timeout = AbortSignal.timeout(45_000);
  const combined = AbortSignal.any([signal!, timeout]);           // Node 20+
  await job.updateProgress({ step: 'calling-model' });             // emits 'progress' to QueueEvents
  return runAiFunction(job.data, combined);                       // pass to ai `abortSignal`
}, { connection: workerConn, prefix, concurrency: 2,             // global concurrency 2 per spec (one worker process)
     lockDuration: 60_000, maxStalledCount: 1 });
worker.on('failed', (job, err) => {/* job.attemptsMade, job.opts.attempts → final? */});
worker.on('error', err => log.error(err));
```
- **No built-in per-job timeout in BullMQ OSS** (not in JobsOptions). Implement with `AbortSignal.timeout` inside the processor and throw on abort → counts as a failed attempt → retried with backoff.
- Cancellation: `worker.cancelJob(jobId, reason?)` / `worker.cancelAllJobs(reason?)` abort the `signal` passed to the processor.
- `concurrency` is per Worker instance; with one worker process concurrency 2 = global 2. For a true cross-process cap use `limiter: { max, duration }` (queue-wide rate limit) — not concurrency.
- Stalled jobs: if a worker dies, jobs are re-processed after `stalledInterval` (~30 s default).

## QueueEvents (live status)
```ts
const events = new QueueEvents('ai', { connection: workerConn, prefix });
events.on('progress', ({ jobId, data }) => ...);
events.on('completed', ({ jobId, returnvalue }) => ...);
events.on('failed', ({ jobId, failedReason }) => ...);
```
(Spec streams step events over our own Redis pub/sub; QueueEvents is optional for admin job status. `queue.getJobCounts('waiting','active','delayed','failed','completed')`, `queue.getJob(id)`, `job.getState()`.)

## Job Schedulers (replace repeatable jobs)
```ts
// Queue#upsertJobScheduler(id, repeatOpts, jobTemplate?) → Promise<Job>
await maintQueue.upsertJobScheduler('tmp-upload-cleanup', { pattern: '0 * * * *', tz: 'UTC' },
  { name: 'tmp-upload-cleanup', data: {}, opts: { attempts: 3, backoff: { type: 'exponential', delay: 2000 } } });
await maintQueue.upsertJobScheduler('ai-debug-purge', { pattern: '0 3 * * *', tz: 'UTC' }, { name: 'ai-debug-purge' });
await maintQueue.upsertJobScheduler('credential-expiry', { pattern: '15 0 * * *', tz: 'UTC' }, { name: 'credential-expiry' });
// or { every: 3_600_000 }. RepeatOptions: pattern, every, tz, startDate, endDate, limit, immediately, offset; scheduler also count.
```
- Upsert is idempotent by scheduler id — safe to call on every worker boot. Also `getJobSchedulers()`, `removeJobScheduler(id)`, `getJobScheduler(id)` (see guide `manage-job-schedulers.md`).

## Graceful shutdown
```ts
const shutdown = async (sig: string) => {
  await worker.close();          // waits for active jobs; close(true) = force
  await events?.close(); await aiQueue.close(); await maintQueue.close();
  await workerConn.quit();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
```
- Under `concurrently`, pass `--kill-signal SIGTERM` (or rely on default SIGTERM) so the worker drains.
