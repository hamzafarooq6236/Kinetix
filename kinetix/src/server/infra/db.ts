import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import type { DbHealthResult } from "@/server/rules/infra";
import { getEnv } from "./env";

const globalForPrisma = globalThis as typeof globalThis & {
  __kinetixPrisma?: PrismaClient;
};

function createPrismaClient(): PrismaClient {
  const adapter = new PrismaPg({
    connectionString: getEnv().DATABASE_URL,
  });
  return new PrismaClient({ adapter });
}

export function getDb(): PrismaClient {
  if (!globalForPrisma.__kinetixPrisma) {
    globalForPrisma.__kinetixPrisma = createPrismaClient();
  }
  return globalForPrisma.__kinetixPrisma;
}

export const db: PrismaClient = getDb();
export const prisma: PrismaClient = db;

export async function disconnectDb(): Promise<void> {
  if (globalForPrisma.__kinetixPrisma) {
    await globalForPrisma.__kinetixPrisma.$disconnect();
    globalForPrisma.__kinetixPrisma = undefined;
  }
}

export async function checkDbHealth(): Promise<DbHealthResult> {
  const start = performance.now();
  try {
    const client = getDb();
    await client.$queryRaw`SELECT 1`;
    const rows = await client.$queryRaw<{ extversion: string }[]>`
      SELECT extversion FROM pg_extension WHERE extname = 'vector'
    `;
    const latencyMs = Math.round(performance.now() - start);
    const pgvectorVersion = rows[0]?.extversion;

    if (!pgvectorVersion) {
      return {
        ok: true,
        latencyMs,
        pgvector: false,
        error: "pgvector extension is not installed",
      };
    }

    return {
      ok: true,
      latencyMs,
      pgvector: true,
      pgvectorVersion,
    };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - start),
      pgvector: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
