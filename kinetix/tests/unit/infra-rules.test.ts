import { describe, expect, it } from "vitest";
import {
  aggregateHealthReport,
  parseEnvConfig,
  resolveRedisPrefix,
} from "@/server/rules/infra";

const BASE_ENV: Record<string, string> = {
  DATABASE_URL: "postgresql://kinetix:kinetix-local@127.0.0.1:5433/kinetix",
  TEST_DATABASE_URL: "postgresql://kinetix:kinetix-local@127.0.0.1:5433/kinetix_test",
  APP_URL: "http://localhost:3000",
  CADDY_HTTPS_URL: "https://localhost:8443",
  REDIS_URL: "redis://127.0.0.1:6379",
  S3_ENDPOINT: "http://127.0.0.1:9000",
  S3_REGION: "us-east-1",
  S3_FORCE_PATH_STYLE: "true",
  S3_ACCESS_KEY_ID: "kinetix-local-access",
  S3_SECRET_ACCESS_KEY: "kinetix-local-secret",
  S3_BUCKET_AVATARS: "kinetix-avatars",
  S3_BUCKET_EVIDENCE: "kinetix-evidence",
  BETTER_AUTH_SECRET: "kinetix-dev-secret-replace-before-deployment-0123456789abcdef",
  BETTER_AUTH_URL: "https://localhost:8443",
  EMAIL_TRANSPORT: "resend",
  EMAIL_FROM: "Kinetix <onboarding@resend.dev>",
};

describe("infra pure rules — env parsing", () => {
  it("parses valid env and applies Amendment A2 Gemini defaults", () => {
    const parsed = parseEnvConfig(BASE_ENV);

    expect(parsed.DATABASE_URL).toBe(BASE_ENV.DATABASE_URL);
    expect(parsed.S3_FORCE_PATH_STYLE).toBe(true);
    expect(parsed.AI_MODEL_PRIMARY).toBe("gemini-3.8-flash");
    expect(parsed.AI_MODEL_FAST).toBe("gemini-3.5-flash-lite");
    expect(parsed.AI_EMBEDDING_MODEL).toBe("gemini-embedding-001");
    expect(parsed.AI_MONTHLY_TOKEN_BUDGET).toBe(1_000_000);
    expect(parsed.SMTP_PORT).toBe(1025);
    expect(parsed.EMAIL_TRANSPORT).toBe("resend");
  });

  it("honors explicit overrides for booleans, ports, and model IDs", () => {
    const parsed = parseEnvConfig({
      ...BASE_ENV,
      S3_FORCE_PATH_STYLE: "false",
      EMAIL_TRANSPORT: "smtp",
      SMTP_PORT: "2525",
      AI_MODEL_PRIMARY: "gemini-custom-pro",
      AI_MONTHLY_TOKEN_BUDGET: "250000",
    });

    expect(parsed.S3_FORCE_PATH_STYLE).toBe(false);
    expect(parsed.EMAIL_TRANSPORT).toBe("smtp");
    expect(parsed.SMTP_PORT).toBe(2525);
    expect(parsed.AI_MODEL_PRIMARY).toBe("gemini-custom-pro");
    expect(parsed.AI_MONTHLY_TOKEN_BUDGET).toBe(250_000);
  });

  it("rejects missing DATABASE_URL, malformed URLs, and non-positive token budgets", () => {
    expect(() => parseEnvConfig({ ...BASE_ENV, DATABASE_URL: "" })).toThrow();
    expect(() => parseEnvConfig({ ...BASE_ENV, REDIS_URL: "not-a-url" })).toThrow();
    expect(() =>
      parseEnvConfig({ ...BASE_ENV, AI_MONTHLY_TOKEN_BUDGET: "0" }),
    ).toThrow();
    expect(() =>
      parseEnvConfig({ ...BASE_ENV, EMAIL_TRANSPORT: "outbox" }),
    ).toThrow();
  });
});

describe("infra pure rules — Redis prefix isolation", () => {
  it("prefers explicit REDIS_PREFIX over VITEST_POOL_ID", () => {
    expect(
      resolveRedisPrefix({ REDIS_PREFIX: "kx-custom", VITEST_POOL_ID: "3" }),
    ).toBe("kx-custom");
  });

  it("derives per-worker test prefix from VITEST_POOL_ID when REDIS_PREFIX is unset", () => {
    expect(resolveRedisPrefix({ VITEST_POOL_ID: "4" })).toBe("kx-test-4");
    expect(resolveRedisPrefix({ REDIS_PREFIX: "   ", VITEST_POOL_ID: "2" })).toBe(
      "kx-test-2",
    );
  });

  it("falls back to kx when neither REDIS_PREFIX nor VITEST_POOL_ID is set", () => {
    expect(resolveRedisPrefix({})).toBe("kx");
  });

  it("rejects prefixes containing colons (BullMQ restriction)", () => {
    expect(() => resolveRedisPrefix({ REDIS_PREFIX: "kx:bad" })).toThrow();
  });
});

describe("infra pure rules — health aggregation", () => {
  const checkedAt = "2026-12-21T00:00:00.000Z";

  it("reports healthy only when db, pgvector, redis, and storage are all ok", () => {
    const report = aggregateHealthReport(
      {
        db: { ok: true, latencyMs: 4, pgvector: true, pgvectorVersion: "0.8.7" },
        redis: { ok: true, latencyMs: 2, details: "PONG" },
        storage: { ok: true, latencyMs: 7, buckets: ["kinetix-avatars", "kinetix-evidence"] },
      },
      checkedAt,
    );

    expect(report.ok).toBe(true);
    expect(report.status).toBe("healthy");
    expect(report.checkedAt).toBe(checkedAt);
    expect(report.services.db.pgvector).toBe(true);
    expect(report.services.storage.buckets).toEqual([
      "kinetix-avatars",
      "kinetix-evidence",
    ]);
  });

  it("reports degraded when Postgres responds but pgvector extension is missing", () => {
    const report = aggregateHealthReport(
      {
        db: { ok: true, latencyMs: 5, pgvector: false, error: "vector extension missing" },
        redis: { ok: true, latencyMs: 1 },
        storage: { ok: true, latencyMs: 6, buckets: [] },
      },
      checkedAt,
    );

    expect(report.ok).toBe(false);
    expect(report.status).toBe("degraded");
  });

  it("reports degraded when redis or storage is unreachable", () => {
    const redisDown = aggregateHealthReport(
      {
        db: { ok: true, latencyMs: 4, pgvector: true, pgvectorVersion: "0.8.7" },
        redis: { ok: false, latencyMs: 12, error: "ECONNREFUSED" },
        storage: { ok: true, latencyMs: 6, buckets: ["kinetix-avatars", "kinetix-evidence"] },
      },
      checkedAt,
    );
    expect(redisDown.ok).toBe(false);
    expect(redisDown.status).toBe("degraded");

    const storageDown = aggregateHealthReport(
      {
        db: { ok: true, latencyMs: 4, pgvector: true, pgvectorVersion: "0.8.7" },
        redis: { ok: true, latencyMs: 2 },
        storage: { ok: false, latencyMs: 20, buckets: [], error: "S3 unreachable" },
      },
      checkedAt,
    );
    expect(storageDown.ok).toBe(false);
    expect(storageDown.status).toBe("degraded");
  });
});
