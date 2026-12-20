import { db } from "@/server/infra/db";
import { createWorkerConnection, getRedisPrefix } from "@/server/infra/redis";

/**
 * Truncates all user tables in the public schema while preserving `_prisma_migrations`.
 */
export async function resetTestDatabase(): Promise<void> {
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename <> '_prisma_migrations'
  `;

  if (tables.length === 0) {
    return;
  }

  const quotedTables = tables
    .map(({ tablename }) => `"public"."${tablename.replaceAll('"', '""')}"`)
    .join(", ");

  await db.$executeRawUnsafe(
    `TRUNCATE TABLE ${quotedTables} RESTART IDENTITY CASCADE`,
  );
}

export function getTestRedisPrefix(): string {
  const prefix = getRedisPrefix();
  if (!prefix.startsWith("kx-test-")) {
    throw new Error(
      `Expected isolated test Redis prefix starting with "kx-test-", got "${prefix}".`,
    );
  }
  return prefix;
}

/**
 * Removes all Redis keys scoped under the current test worker's prefix (`${prefix}:*`).
 */
export async function cleanupTestRedisPrefix(
  prefix: string = getTestRedisPrefix(),
): Promise<number> {
  const redis = createWorkerConnection();
  let deleted = 0;

  try {
    let cursor = "0";
    const pattern = `${prefix}:*`;
    do {
      const [nextCursor, keys] = await redis.scan(
        cursor,
        "MATCH",
        pattern,
        "COUNT",
        200,
      );
      cursor = nextCursor;
      if (keys.length > 0) {
        deleted += await redis.unlink(...keys);
      }
    } while (cursor !== "0");
  } finally {
    await redis.quit();
  }

  return deleted;
}
