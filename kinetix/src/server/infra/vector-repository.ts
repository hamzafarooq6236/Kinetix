import { randomUUID } from "node:crypto";
import { Prisma } from "../../generated/prisma/client";
import {
  EMBEDDING_DIMENSIONS,
  type EmbeddingTaskType,
  assertUnitVector,
  parsePgVectorLiteral,
  toPgVectorLiteral,
} from "../rules/embedding";
import { db } from "./db";

/**
 * The ONE vector repository (Ticket #17): every pgvector read and write goes through here as
 * parameterised raw SQL, because Prisma models the columns as `Unsupported("vector(1536)")`.
 * No `server-only`: the BullMQ worker imports it.
 *
 * Writes refuse anything that is not a 1536-dim unit vector. Searches are EXACT cosine scans
 * (a MATERIALIZED CTE keeps the planner off the HNSW index), so correctness never depends on
 * approximate search. Every read filters by model, so vectors from another model never mix.
 */

type Client = Prisma.TransactionClient | typeof db;

export interface StoredEmbeddingMeta {
  textHash: string;
  model: string;
}

export interface SkillVectorRow {
  textHash: string;
  model: string;
  text: string;
  taskType: EmbeddingTaskType;
  vector: number[];
}

function vectorParam(vector: readonly number[]): string {
  assertUnitVector(vector, EMBEDDING_DIMENSIONS);
  return toPgVectorLiteral(vector);
}

function idFilter(column: string, ids: readonly string[] | undefined): Prisma.Sql {
  if (ids === undefined) return Prisma.empty;
  return Prisma.sql`AND ${Prisma.raw(`"${column}"`)} = ANY(${[...ids]}::text[])`;
}

// ── Per-skill cache (textHash + model) ──────────────────────────────────────

/** Which of these skill text hashes already have a stored vector for this model. */
export async function findCachedSkillHashes(
  textHashes: readonly string[],
  model: string,
  client: Client = db,
): Promise<Set<string>> {
  if (textHashes.length === 0) return new Set();
  const rows = await client.$queryRaw<{ textHash: string }[]>`
    SELECT "textHash" FROM "SkillEmbedding"
    WHERE "model" = ${model} AND "embedding" IS NOT NULL
      AND "textHash" = ANY(${[...textHashes]}::text[])`;
  return new Set(rows.map((r) => r.textHash));
}

/** Inserts (or replaces) cached skill vectors keyed by textHash + model. */
export async function upsertSkillEmbeddings(
  rows: readonly SkillVectorRow[],
  client: Client = db,
): Promise<void> {
  for (const row of rows) {
    const vec = vectorParam(row.vector);
    await client.$executeRaw`
      INSERT INTO "SkillEmbedding" ("id", "textHash", "model", "text", "taskType", "dimensions", "embedding")
      VALUES (${randomUUID()}, ${row.textHash}, ${row.model}, ${row.text}, ${row.taskType},
              ${EMBEDDING_DIMENSIONS}, ${vec}::vector)
      ON CONFLICT ("textHash", "model") DO UPDATE
        SET "embedding" = EXCLUDED."embedding", "text" = EXCLUDED."text", "taskType" = EXCLUDED."taskType"`;
  }
}

/** Cached skill vectors by text hash for one model. */
export async function getSkillVectors(
  textHashes: readonly string[],
  model: string,
  client: Client = db,
): Promise<Map<string, number[]>> {
  if (textHashes.length === 0) return new Map();
  const rows = await client.$queryRaw<{ textHash: string; embedding: string }[]>`
    SELECT "textHash", "embedding"::text AS "embedding" FROM "SkillEmbedding"
    WHERE "model" = ${model} AND "embedding" IS NOT NULL
      AND "textHash" = ANY(${[...textHashes]}::text[])`;
  return new Map(rows.map((r) => [r.textHash, parsePgVectorLiteral(r.embedding)]));
}

/** Replaces a Freelancer's skill → cached-vector links for one model. */
export async function replaceProfileSkillLinks(
  accountId: string,
  model: string,
  links: ReadonlyArray<{ skill: string; textHash: string }>,
  client: Client = db,
): Promise<void> {
  await client.$executeRaw`DELETE FROM "ProfileSkillEmbedding" WHERE "accountId" = ${accountId}`;
  for (const link of links) {
    await client.$executeRaw`
      INSERT INTO "ProfileSkillEmbedding" ("accountId", "skill", "textHash", "model", "updatedAt")
      VALUES (${accountId}, ${link.skill}, ${link.textHash}, ${model}, NOW())`;
  }
}

export async function listProfileSkillLinks(
  accountId: string,
  client: Client = db,
): Promise<Array<{ skill: string; textHash: string; model: string }>> {
  return client.$queryRaw`
    SELECT "skill", "textHash", "model" FROM "ProfileSkillEmbedding"
    WHERE "accountId" = ${accountId} ORDER BY "skill"`;
}

// ── Holistic profile vectors ────────────────────────────────────────────────

export async function getProfileEmbeddingMeta(
  accountId: string,
  client: Client = db,
): Promise<StoredEmbeddingMeta | null> {
  const rows = await client.$queryRaw<StoredEmbeddingMeta[]>`
    SELECT "textHash", "model" FROM "ProfileEmbedding"
    WHERE "accountId" = ${accountId} AND "embedding" IS NOT NULL`;
  return rows[0] ?? null;
}

export async function upsertProfileEmbedding(
  input: { accountId: string; textHash: string; model: string; taskType: EmbeddingTaskType; vector: number[] },
  client: Client = db,
): Promise<void> {
  const vec = vectorParam(input.vector);
  await client.$executeRaw`
    INSERT INTO "ProfileEmbedding" ("accountId", "textHash", "model", "taskType", "dimensions", "embedding", "updatedAt")
    VALUES (${input.accountId}, ${input.textHash}, ${input.model}, ${input.taskType},
            ${EMBEDDING_DIMENSIONS}, ${vec}::vector, NOW())
    ON CONFLICT ("accountId") DO UPDATE
      SET "textHash" = EXCLUDED."textHash", "model" = EXCLUDED."model", "taskType" = EXCLUDED."taskType",
          "embedding" = EXCLUDED."embedding", "updatedAt" = NOW()`;
}

/** Removes a Freelancer's holistic vector and skill links (e.g. the profile text became empty). */
export async function deleteProfileEmbeddings(accountId: string, client: Client = db): Promise<void> {
  await client.$executeRaw`DELETE FROM "ProfileEmbedding" WHERE "accountId" = ${accountId}`;
  await client.$executeRaw`DELETE FROM "ProfileSkillEmbedding" WHERE "accountId" = ${accountId}`;
}

export async function getProfileVector(
  accountId: string,
  model: string,
  client: Client = db,
): Promise<number[] | null> {
  const rows = await client.$queryRaw<{ embedding: string }[]>`
    SELECT "embedding"::text AS "embedding" FROM "ProfileEmbedding"
    WHERE "accountId" = ${accountId} AND "model" = ${model} AND "embedding" IS NOT NULL`;
  return rows[0] ? parsePgVectorLiteral(rows[0].embedding) : null;
}

// ── Holistic published-PRD vectors ──────────────────────────────────────────

export async function getProjectEmbeddingMeta(
  projectId: string,
  client: Client = db,
): Promise<(StoredEmbeddingMeta & { prdVersionId: string; prdVersionNumber: number }) | null> {
  const rows = await client.$queryRaw<(StoredEmbeddingMeta & { prdVersionId: string; prdVersionNumber: number })[]>`
    SELECT "textHash", "model", "prdVersionId", "prdVersionNumber" FROM "ProjectEmbedding"
    WHERE "projectId" = ${projectId} AND "embedding" IS NOT NULL`;
  return rows[0] ?? null;
}

export async function upsertProjectEmbedding(
  input: {
    projectId: string;
    prdVersionId: string;
    prdVersionNumber: number;
    textHash: string;
    model: string;
    taskType: EmbeddingTaskType;
    vector: number[];
  },
  client: Client = db,
): Promise<boolean> {
  const vec = vectorParam(input.vector);
  const written = await client.$executeRaw`
    INSERT INTO "ProjectEmbedding" ("projectId", "prdVersionId", "prdVersionNumber", "textHash", "model", "taskType", "dimensions", "embedding", "updatedAt")
    VALUES (${input.projectId}, ${input.prdVersionId}, ${input.prdVersionNumber}, ${input.textHash}, ${input.model},
            ${input.taskType}, ${EMBEDDING_DIMENSIONS}, ${vec}::vector, NOW())
    ON CONFLICT ("projectId") DO UPDATE
      SET "prdVersionId" = EXCLUDED."prdVersionId", "prdVersionNumber" = EXCLUDED."prdVersionNumber",
          "textHash" = EXCLUDED."textHash", "model" = EXCLUDED."model", "taskType" = EXCLUDED."taskType",
          "embedding" = EXCLUDED."embedding", "updatedAt" = NOW()
      WHERE "ProjectEmbedding"."prdVersionNumber" <= EXCLUDED."prdVersionNumber"`;
  return written > 0;
}

/** Points an unchanged PRD vector at a newer PrdVersion without re-embedding (never moves backwards). */
export async function updateProjectEmbeddingVersion(
  input: { projectId: string; prdVersionId: string; prdVersionNumber: number },
  client: Client = db,
): Promise<boolean> {
  const written = await client.$executeRaw`
    UPDATE "ProjectEmbedding"
    SET "prdVersionId" = ${input.prdVersionId}, "prdVersionNumber" = ${input.prdVersionNumber}, "updatedAt" = NOW()
    WHERE "projectId" = ${input.projectId} AND "prdVersionNumber" <= ${input.prdVersionNumber}`;
  return written > 0;
}

export async function deleteProjectEmbedding(projectId: string, client: Client = db): Promise<void> {
  await client.$executeRaw`DELETE FROM "ProjectEmbedding" WHERE "projectId" = ${projectId}`;
}

export async function getProjectVector(
  projectId: string,
  model: string,
  client: Client = db,
): Promise<number[] | null> {
  const rows = await client.$queryRaw<{ embedding: string }[]>`
    SELECT "embedding"::text AS "embedding" FROM "ProjectEmbedding"
    WHERE "projectId" = ${projectId} AND "model" = ${model} AND "embedding" IS NOT NULL`;
  return rows[0] ? parsePgVectorLiteral(rows[0].embedding) : null;
}

// ── Exact cosine search ─────────────────────────────────────────────────────

export interface VectorSearchInput {
  vector: number[];
  model: string;
  limit?: number;
}

export interface ProfileSearchHit {
  accountId: string;
  similarity: number;
}

export interface ProjectSearchHit {
  projectId: string;
  prdVersionId: string;
  similarity: number;
}

export interface SkillSimilarityHit {
  accountId: string;
  skill: string;
  similarity: number;
}

function limitClause(limit: number | undefined): Prisma.Sql {
  return limit === undefined ? Prisma.empty : Prisma.sql`LIMIT ${Math.max(0, Math.floor(limit))}`;
}

/**
 * Exact cosine ranking of holistic Freelancer profile vectors, optionally restricted to an
 * eligible set (`accountIds`). Highest similarity first; ties broken by accountId.
 */
export async function searchProfilesByVector(
  input: VectorSearchInput & { accountIds?: readonly string[] },
  client: Client = db,
): Promise<ProfileSearchHit[]> {
  if (input.accountIds?.length === 0) return [];
  const vec = vectorParam(input.vector);
  const rows = await client.$queryRaw<ProfileSearchHit[]>`
    WITH scored AS MATERIALIZED (
      SELECT "accountId", (1 - ("embedding" <=> ${vec}::vector))::float8 AS "similarity"
      FROM "ProfileEmbedding"
      WHERE "model" = ${input.model} AND "embedding" IS NOT NULL ${idFilter("accountId", input.accountIds)}
    )
    SELECT "accountId", "similarity" FROM scored
    ORDER BY "similarity" DESC, "accountId" ASC ${limitClause(input.limit)}`;
  return rows.map((r) => ({ accountId: r.accountId, similarity: Number(r.similarity) }));
}

/** Exact cosine ranking of published-PRD vectors (orders the Freelancer opportunities feed). */
export async function searchProjectsByVector(
  input: VectorSearchInput & { projectIds?: readonly string[] },
  client: Client = db,
): Promise<ProjectSearchHit[]> {
  if (input.projectIds?.length === 0) return [];
  const vec = vectorParam(input.vector);
  const rows = await client.$queryRaw<ProjectSearchHit[]>`
    WITH scored AS MATERIALIZED (
      SELECT "projectId", "prdVersionId", (1 - ("embedding" <=> ${vec}::vector))::float8 AS "similarity"
      FROM "ProjectEmbedding"
      WHERE "model" = ${input.model} AND "embedding" IS NOT NULL ${idFilter("projectId", input.projectIds)}
    )
    SELECT "projectId", "prdVersionId", "similarity" FROM scored
    ORDER BY "similarity" DESC, "projectId" ASC ${limitClause(input.limit)}`;
  return rows.map((r) => ({
    projectId: r.projectId,
    prdVersionId: r.prdVersionId,
    similarity: Number(r.similarity),
  }));
}

/**
 * For one (required-skill) vector, each candidate's best-matching declared skill and its exact
 * cosine similarity, across the candidate's linked per-skill vectors. Candidates without any
 * skill vector for this model are absent from the result.
 */
export async function findBestSkillSimilarities(
  input: { vector: number[]; model: string; accountIds: readonly string[] },
  client: Client = db,
): Promise<SkillSimilarityHit[]> {
  if (input.accountIds.length === 0) return [];
  const vec = vectorParam(input.vector);
  const rows = await client.$queryRaw<SkillSimilarityHit[]>`
    WITH scored AS MATERIALIZED (
      SELECT l."accountId", l."skill", (1 - (s."embedding" <=> ${vec}::vector))::float8 AS "similarity"
      FROM "ProfileSkillEmbedding" l
      JOIN "SkillEmbedding" s ON s."textHash" = l."textHash" AND s."model" = l."model"
      WHERE l."model" = ${input.model} AND s."embedding" IS NOT NULL
        AND l."accountId" = ANY(${[...input.accountIds]}::text[])
    )
    SELECT DISTINCT ON ("accountId") "accountId", "skill", "similarity" FROM scored
    ORDER BY "accountId" ASC, "similarity" DESC, "skill" ASC`;
  return rows.map((r) => ({ accountId: r.accountId, skill: r.skill, similarity: Number(r.similarity) }));
}
