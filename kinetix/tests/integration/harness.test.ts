import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { Queue, QueueEvents, Worker } from "bullmq";
import { GET as getHealthRoute } from "@/app/api/health/route";
import { db, checkDbHealth, disconnectDb } from "@/server/infra/db";
import { getEnv } from "@/server/infra/env";
import { getHealthReport } from "@/server/infra/health";
import {
  checkRedisHealth,
  closeQueueConnection,
  createWorkerConnection,
  getQueueConnection,
} from "@/server/infra/redis";
import {
  checkStorageHealth,
  ensureBuckets,
  getS3Client,
} from "@/server/infra/storage";
import {
  cleanupTestRedisPrefix,
  getTestRedisPrefix,
  resetTestDatabase,
} from "../helpers/integration";

describe("infrastructure integration harness", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    await cleanupTestRedisPrefix();
  });

  afterAll(async () => {
    await cleanupTestRedisPrefix();
    await closeQueueConnection();
    await disconnectDb();
  });

  it("verifies kinetix_test PostgreSQL 18 + pgvector 0.8 extension and clean table truncation", async () => {
    const dbHealth = await checkDbHealth();
    expect(dbHealth.ok).toBe(true);
    expect(dbHealth.pgvector).toBe(true);
    expect(dbHealth.pgvectorVersion).toMatch(/^0\.8\./);

    // Verify real pgvector cosine distance operator works
    const [vecRow] = await db.$queryRaw<{ distance: number }[]>`
      SELECT ('[1,0,0]'::vector <=> '[0,1,0]'::vector)::float8 AS distance
    `;
    expect(vecRow?.distance).toBeCloseTo(1, 5);

    await db.systemCheck.create({
      data: { key: "harness-sentinel", value: "active" },
    });
    expect(await db.systemCheck.count()).toBe(1);

    await resetTestDatabase();
    expect(await db.systemCheck.count()).toBe(0);

    // _prisma_migrations must remain intact after resetTestDatabase()
    const [migrations] = await db.$queryRaw<{ count: number }[]>`
      SELECT COUNT(*)::int AS count FROM "_prisma_migrations"
    `;
    expect(migrations?.count).toBeGreaterThanOrEqual(1);
  });

  it("isolates Redis keys by worker prefix and runs a BullMQ 6.9 + ioredis 6.2 job & scheduler smoke test", async () => {
    const redisHealth = await checkRedisHealth();
    expect(redisHealth.ok).toBe(true);
    expect(redisHealth.details).toBe("PONG");

    const prefix = getTestRedisPrefix();
    expect(prefix).toMatch(/^kx-test-/);

    // Key prefix isolation check
    const scratchConn = createWorkerConnection();
    const siblingKey = `kx-sibling-${Date.now()}:sentinel`;
    try {
      await scratchConn.set(`${prefix}:probe`, "isolated", "EX", 60);
      await scratchConn.set(siblingKey, "untouched", "EX", 60);

      const removed = await cleanupTestRedisPrefix(prefix);
      expect(removed).toBeGreaterThanOrEqual(1);
      expect(await scratchConn.get(`${prefix}:probe`)).toBeNull();
      expect(await scratchConn.get(siblingKey)).toBe("untouched");
    } finally {
      await scratchConn.del(siblingKey);
      await scratchConn.quit();
    }

    // BullMQ 6.9 + ioredis 6.2 smoke test (job processing + upsertJobScheduler)
    const queueName = "smoke";
    const queue = new Queue<{ value: number }, { doubled: number }>(queueName, {
      connection: getQueueConnection(),
      prefix,
    });
    const workerConn = createWorkerConnection();
    const eventsConn = createWorkerConnection();
    const queueEvents = new QueueEvents(queueName, {
      connection: eventsConn,
      prefix,
    });
    const worker = new Worker<{ value: number }, { doubled: number }>(
      queueName,
      async (job) => ({ doubled: job.data.value * 2 }),
      { connection: workerConn, prefix, concurrency: 1 },
    );

    try {
      await Promise.all([worker.waitUntilReady(), queueEvents.waitUntilReady()]);

      const job = await queue.add("double", { value: 21 });
      const result = await job.waitUntilFinished(queueEvents, 10_000);
      expect(result).toEqual({ doubled: 42 });

      await queue.upsertJobScheduler(
        "smoke-scheduler",
        { pattern: "0 0 * * *", tz: "UTC" },
        { name: "scheduled-noop", data: { value: 1 } },
      );
      const schedulers = await queue.getJobSchedulers();
      expect(schedulers.some((s) => s.key === "smoke-scheduler")).toBe(true);
      await queue.removeJobScheduler("smoke-scheduler");
    } finally {
      await worker.close();
      await queueEvents.close();
      await queue.obliterate({ force: true });
      await queue.close();
      await workerConn.quit();
      await eventsConn.quit();
    }
  });

  it("creates SeaweedFS S3 buckets idempotently and supports Put/Head/Get/Delete", async () => {
    const first = await ensureBuckets();
    const second = await ensureBuckets();
    expect(first).toEqual(["kinetix-avatars", "kinetix-evidence"]);
    expect(second).toEqual(first);

    const env = getEnv();
    const s3 = getS3Client();
    const key = `harness/probe-${Date.now()}.txt`;
    const payload = Buffer.from("kinetix-seaweedfs-ok", "utf8");

    try {
      await s3.send(
        new PutObjectCommand({
          Bucket: env.S3_BUCKET_EVIDENCE,
          Key: key,
          Body: payload,
          ContentType: "text/plain",
          ContentLength: payload.length,
        }),
      );

      const head = await s3.send(
        new HeadObjectCommand({
          Bucket: env.S3_BUCKET_EVIDENCE,
          Key: key,
        }),
      );
      expect(head.ContentLength).toBe(payload.length);

      const get = await s3.send(
        new GetObjectCommand({
          Bucket: env.S3_BUCKET_EVIDENCE,
          Key: key,
        }),
      );
      const bodyText = await get.Body?.transformToString("utf8");
      expect(bodyText).toBe("kinetix-seaweedfs-ok");
    } finally {
      await s3.send(
        new DeleteObjectCommand({
          Bucket: env.S3_BUCKET_EVIDENCE,
          Key: key,
        }),
      );
    }

    const storageHealth = await checkStorageHealth();
    expect(storageHealth.ok).toBe(true);
    expect(storageHealth.buckets).toEqual([
      "kinetix-avatars",
      "kinetix-evidence",
    ]);
  });

  it("aggregates full healthy report across Postgres+pgvector, Redis, and SeaweedFS", async () => {
    const report = await getHealthReport();
    expect(report.ok).toBe(true);
    expect(report.status).toBe("healthy");
    expect(report.services.db.ok).toBe(true);
    expect(report.services.db.pgvector).toBe(true);
    expect(report.services.redis.ok).toBe(true);
    expect(report.services.storage.ok).toBe(true);

    const response = await getHealthRoute();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const json = await response.json();
    expect(json.ok).toBe(true);
    expect(json.services.db.pgvector).toBe(true);
    expect(json.services.redis.ok).toBe(true);
    expect(json.services.storage.ok).toBe(true);
  });
});
