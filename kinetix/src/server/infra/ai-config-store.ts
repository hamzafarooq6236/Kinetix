import type { AiConfigVersion, Prisma } from "../../generated/prisma/client";
import { db } from "./db";

/**
 * AiConfigVersion lookups shared by the app and the BullMQ worker (no `server-only`).
 * Ticket #21: an admin-created version starts as a `Candidate` (AiConfigPromotion row) and is
 * ignored until it is promoted with an attached passing evaluation run. Versions without a
 * promotion row (the `.env` seed v1 and rows written before #21) count as promoted.
 */

type ConfigDbClient = Prisma.TransactionClient | typeof db;

async function candidateIds(client: ConfigDbClient, functionId?: string): Promise<string[]> {
  const rows = await client.aiConfigPromotion.findMany({
    where: { status: "Candidate", ...(functionId ? { functionId } : {}) },
    select: { configVersionId: true },
  });
  return rows.map((row) => row.configVersionId);
}

/** The active (latest promoted) configuration for one function. */
export async function findActiveAiConfig(
  functionId: string,
  client: ConfigDbClient = db,
): Promise<AiConfigVersion | null> {
  const excluded = await candidateIds(client, functionId);
  return client.aiConfigVersion.findFirst({
    where: { functionId, ...(excluded.length ? { id: { notIn: excluded } } : {}) },
    orderBy: { version: "desc" },
  });
}

/** The active configuration of every function that has one. */
export async function findActiveAiConfigs(client: ConfigDbClient = db): Promise<AiConfigVersion[]> {
  const excluded = new Set(await candidateIds(client));
  const rows = await client.aiConfigVersion.findMany({
    orderBy: [{ functionId: "asc" }, { version: "desc" }],
  });
  const latest = new Map<string, AiConfigVersion>();
  for (const row of rows) {
    if (excluded.has(row.id) || latest.has(row.functionId)) continue;
    latest.set(row.functionId, row);
  }
  return [...latest.values()];
}

/** The newest version of a function, promoted or not (edits and evaluations start from it). */
export async function findLatestAiConfig(
  functionId: string,
  client: ConfigDbClient = db,
): Promise<AiConfigVersion | null> {
  return client.aiConfigVersion.findFirst({ where: { functionId }, orderBy: { version: "desc" } });
}
