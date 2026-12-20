import { z } from "zod";

const booleanString = z
  .union([z.boolean(), z.string()])
  .transform((value, ctx) => {
    if (typeof value === "boolean") return value;
    const normalized = value.trim().toLowerCase();
    if (normalized === "true" || normalized === "1") return true;
    if (normalized === "false" || normalized === "0") return false;
    ctx.addIssue({
      code: "custom",
      message: `Expected boolean string ("true" | "false"), got "${value}"`,
    });
    return z.NEVER;
  });

const optionalTrimmedString = z
  .string()
  .optional()
  .transform((v) => {
    const trimmed = v?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : undefined;
  });

const urlString = z.string().trim().pipe(z.url());

export const envSchema = z.object({
  DATABASE_URL: urlString,
  TEST_DATABASE_URL: urlString.optional(),
  APP_URL: urlString.default("http://localhost:3000"),
  CADDY_HTTPS_URL: urlString.default("https://localhost:8443"),
  REDIS_URL: urlString.default("redis://127.0.0.1:6379"),
  REDIS_PREFIX: optionalTrimmedString,
  S3_ENDPOINT: urlString.default("http://127.0.0.1:9000"),
  S3_REGION: z.string().trim().min(1).default("us-east-1"),
  S3_FORCE_PATH_STYLE: booleanString.default(true),
  S3_ACCESS_KEY_ID: z.string().trim().min(1),
  S3_SECRET_ACCESS_KEY: z.string().trim().min(1),
  S3_BUCKET_AVATARS: z.string().trim().min(1).default("kinetix-avatars"),
  S3_BUCKET_EVIDENCE: z.string().trim().min(1).default("kinetix-evidence"),
  BETTER_AUTH_SECRET: z.string().trim().min(16),
  BETTER_AUTH_URL: urlString.default("https://localhost:8443"),
  EMAIL_TRANSPORT: z.enum(["resend", "smtp"]).default("resend"),
  EMAIL_FROM: z.string().trim().min(1).default("Kinetix <onboarding@resend.dev>"),
  RESEND_API_KEY: optionalTrimmedString,
  RESEND_DEV_REDIRECT_TO: optionalTrimmedString,
  SMTP_HOST: z.string().trim().min(1).default("127.0.0.1"),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  MAILPIT_API_URL: urlString.default("http://127.0.0.1:8025"),
  GEMINI_API_KEY: optionalTrimmedString,
  AI_MODEL_PRIMARY: z.string().trim().min(1).default("gemini-3.8-flash"),
  AI_MODEL_FAST: z.string().trim().min(1).default("gemini-3.5-flash-lite"),
  AI_EMBEDDING_MODEL: z.string().trim().min(1).default("gemini-embedding-001"),
  AI_MONTHLY_TOKEN_BUDGET: z.coerce.number().int().positive().default(1_000_000),
  SEED_PASSWORD: optionalTrimmedString,
});

export type EnvConfig = z.infer<typeof envSchema>;

export function parseEnvConfig(
  raw: Record<string, string | undefined>,
): EnvConfig {
  return envSchema.parse(raw);
}

export interface RedisPrefixInput {
  REDIS_PREFIX?: string;
  VITEST_POOL_ID?: string;
}

export function resolveRedisPrefix(input: RedisPrefixInput): string {
  const explicit = input.REDIS_PREFIX?.trim();
  const poolId = input.VITEST_POOL_ID?.trim();
  const prefix = explicit
    ? explicit
    : poolId
      ? `kx-test-${poolId}`
      : "kx";

  if (/[:\s]/.test(prefix)) {
    throw new Error(
      `Invalid Redis prefix "${prefix}": colons and whitespace are not allowed.`,
    );
  }

  return prefix;
}

export interface DbHealthResult {
  ok: boolean;
  latencyMs: number;
  pgvector: boolean;
  pgvectorVersion?: string;
  error?: string;
}

export interface RedisHealthResult {
  ok: boolean;
  latencyMs: number;
  details?: string;
  error?: string;
}

export interface StorageHealthResult {
  ok: boolean;
  latencyMs: number;
  buckets: string[];
  error?: string;
}

export interface HealthReport {
  ok: boolean;
  status: "healthy" | "degraded";
  checkedAt: string;
  services: {
    db: DbHealthResult;
    redis: RedisHealthResult;
    storage: StorageHealthResult;
  };
}

export function aggregateHealthReport(
  services: HealthReport["services"],
  checkedAt: string,
): HealthReport {
  const ok =
    services.db.ok &&
    services.db.pgvector &&
    services.redis.ok &&
    services.storage.ok;

  return {
    ok,
    status: ok ? "healthy" : "degraded",
    checkedAt,
    services,
  };
}
