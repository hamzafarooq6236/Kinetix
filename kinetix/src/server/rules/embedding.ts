import { createHash } from "node:crypto";

/**
 * Pure embedding rules (Module 3 / Ticket #17): text normalisation and hashing for the
 * `textHash + model` cache, L2 normalisation, task types and the holistic profile text.
 * gemini-embedding-001 only returns pre-normalised vectors at 3072 dims, so every 1536-dim
 * vector is L2-normalised here before storage.
 */

export const EMBEDDING_DIMENSIONS = 1536;

/** Tolerance for treating a stored vector as unit length. */
export const UNIT_NORM_TOLERANCE = 1e-3;

export type EmbeddingTaskType =
  | "SEMANTIC_SIMILARITY"
  | "CLASSIFICATION"
  | "CLUSTERING"
  | "RETRIEVAL_DOCUMENT"
  | "RETRIEVAL_QUERY"
  | "QUESTION_ANSWERING"
  | "FACT_VERIFICATION"
  | "CODE_RETRIEVAL_QUERY";

export type EmbeddingKind = "skill" | "profile" | "prd" | "query";

/**
 * Task type per vector kind. Skills use SEMANTIC_SIMILARITY (spec). Profile and PRD vectors are
 * compared in both directions (PRD → Freelancers for matching, profile → PRDs for the opportunities
 * feed), so they share SEMANTIC_SIMILARITY too, keeping every stored vector in one comparable space.
 */
export const EMBEDDING_TASK_TYPES: Record<EmbeddingKind, EmbeddingTaskType> = {
  skill: "SEMANTIC_SIMILARITY",
  profile: "SEMANTIC_SIMILARITY",
  prd: "SEMANTIC_SIMILARITY",
  query: "SEMANTIC_SIMILARITY",
};

export class EmbeddingRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmbeddingRuleError";
  }
}

/** NFKC, every whitespace run collapsed to one space, trimmed. */
export function normalizeEmbeddingText(text: string): string {
  return text.normalize("NFKC").replace(/\s+/gu, " ").trim();
}

/** Skill keys are case-insensitive: normalised text, lower-cased. */
export function normalizeSkillText(skill: string): string {
  return normalizeEmbeddingText(skill).toLowerCase();
}

export function uniqueNormalizedSkills(skills: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of skills) {
    const skill = normalizeSkillText(raw);
    if (!skill || seen.has(skill)) continue;
    seen.add(skill);
    out.push(skill);
  }
  return out;
}

/** SHA-256 (hex) of the normalised text: the cache key together with the model id. */
export function computeTextHash(text: string): string {
  return createHash("sha256").update(normalizeEmbeddingText(text), "utf8").digest("hex");
}

export function l2Normalize(vector: readonly number[]): number[] {
  let sumSquares = 0;
  for (const x of vector) {
    if (!Number.isFinite(x)) throw new EmbeddingRuleError("Embedding contains a non-finite value.");
    sumSquares += x * x;
  }
  const norm = Math.sqrt(sumSquares);
  if (norm === 0) throw new EmbeddingRuleError("Cannot normalise a zero vector.");
  return vector.map((x) => x / norm);
}

export function dotProduct(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) throw new EmbeddingRuleError("Vector dimensions differ.");
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += (a[i] as number) * (b[i] as number);
  return sum;
}

/** Guards every vector write: exactly 1536 finite components with unit L2 norm. */
export function assertUnitVector(vector: readonly number[], dimensions = EMBEDDING_DIMENSIONS): void {
  if (vector.length !== dimensions) {
    throw new EmbeddingRuleError(`Embedding must have ${dimensions} dimensions, got ${vector.length}.`);
  }
  let sumSquares = 0;
  for (const x of vector) {
    if (!Number.isFinite(x)) throw new EmbeddingRuleError("Embedding contains a non-finite value.");
    sumSquares += x * x;
  }
  if (Math.abs(Math.sqrt(sumSquares) - 1) > UNIT_NORM_TOLERANCE) {
    throw new EmbeddingRuleError("Embedding must be L2-normalised to unit length.");
  }
}

/** pgvector text literal, e.g. `[0.1,-0.2]`, bound as a parameter and cast with `::vector`. */
export function toPgVectorLiteral(vector: readonly number[]): string {
  return `[${vector.join(",")}]`;
}

export function parsePgVectorLiteral(literal: string): number[] {
  const body = literal.trim().replace(/^\[/, "").replace(/\]$/, "");
  if (!body) return [];
  return body.split(",").map((part) => Number(part));
}

export interface ProfileEmbeddingSource {
  headline: string;
  description: string;
  skills: readonly string[];
  categories: readonly string[];
  /** Approved, unexpired competence evidence only. */
  certificates: ReadonlyArray<{ title: string; issuer: string }>;
}

function sortedUnique(values: readonly string[], normalize: (v: string) => string): string[] {
  return [...new Set(values.map(normalize).filter(Boolean))].sort();
}

/**
 * Holistic Freelancer profile text. Sections are order-independent (sorted) so reordering skill
 * chips does not change the hash; empty sections are omitted and an empty profile yields "".
 */
export function buildProfileEmbeddingText(source: ProfileEmbeddingSource): string {
  const lines: string[] = [];
  const headline = normalizeEmbeddingText(source.headline);
  const description = normalizeEmbeddingText(source.description);
  const skills = sortedUnique(source.skills, normalizeSkillText);
  const categories = sortedUnique(source.categories, normalizeEmbeddingText);
  const certificates = sortedUnique(
    source.certificates.map((c) => `${normalizeEmbeddingText(c.title)} (${normalizeEmbeddingText(c.issuer)})`),
    normalizeEmbeddingText,
  );
  if (headline) lines.push(headline);
  if (description) lines.push(description);
  if (skills.length) lines.push(`Skills: ${skills.join(", ")}`);
  if (categories.length) lines.push(`Categories: ${categories.join(", ")}`);
  if (certificates.length) lines.push(`Certificates: ${certificates.join("; ")}`);
  return lines.join("\n");
}

export interface PlannedSkillEmbedding {
  text: string;
  textHash: string;
}

/** Splits a skill list into all normalised skills and the cache misses that still need a vector. */
export function planSkillEmbeddings(
  skills: readonly string[],
  cachedHashes: ReadonlySet<string>,
): { all: PlannedSkillEmbedding[]; missing: PlannedSkillEmbedding[] } {
  const all = uniqueNormalizedSkills(skills).map((text) => ({ text, textHash: computeTextHash(text) }));
  return { all, missing: all.filter((s) => !cachedHashes.has(s.textHash)) };
}
