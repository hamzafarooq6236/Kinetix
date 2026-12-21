import { z } from "zod";
import type { AiFunctionDefinition } from "./ai-functions";
import { normalizeSkillText, uniqueNormalizedSkills } from "./embedding";
import { NEUTRAL_REPUTATION } from "./passport";

/**
 * Pure AG-02 matching rules (Module 3 / Ticket #18, SRS R07 / R14 / FR-079) and the CAP-03
 * match-explanation function definition. No Prisma, no network, no `process.env`.
 *
 * - Eligibility (FR-079) runs first; then every required skill must match a normalised declared
 *   skill exactly (similarity 1) or reach cosine >= 0.50 against the candidate's skill vectors.
 * - Relevance = mean over required skills of the best skill cosine, clamped to 0..1, x 100.
 * - Total = 50% Relevance + 15% Verification + 15% Reputation + 10% Availability + 10% Budget fit.
 * - Totals below 50 are excluded; ties break by relevance, then account id (stable reference).
 */

export const R14_WEIGHTS = Object.freeze({
  relevance: 0.5,
  verification: 0.15,
  reputation: 0.15,
  availability: 0.1,
  budgetFit: 0.1,
} as const);

export type MatchFactorKey = keyof typeof R14_WEIGHTS;
export type MatchFactors = Record<MatchFactorKey, number>;

export const MATCH_FACTOR_ORDER: readonly MatchFactorKey[] = [
  "relevance",
  "verification",
  "reputation",
  "availability",
  "budgetFit",
];

export const MATCH_FACTOR_LABELS: Readonly<Record<MatchFactorKey, string>> = {
  relevance: "Relevance",
  verification: "Verification",
  reputation: "Reputation",
  availability: "Availability",
  budgetFit: "Budget fit",
};

export const SKILL_SIMILARITY_GATE = 0.5;
export const MIN_MATCH_TOTAL = 50;
export const PRIORITY_INVITATION_LIMIT = 5;
export const MATCH_FORMULA_VERSION = "R14-v1";
/** R15: neutral reputation with no evaluable delivery history (labelled as a default). */
export const DEFAULT_REPUTATION_SCORE = NEUTRAL_REPUTATION;
/** R07: budget fit is 100 for every eligible profile in Increment 1 (labelled as a default). */
export const DEFAULT_BUDGET_FIT_SCORE = 100;
/** CAP-03 explains at most this many top-ranked candidates per MatchRun (one AI job). */
export const MATCH_EXPLANATION_LIMIT = 20;

/** Audit actions recorded by matching (worker-safe constants; mirrored in `AUDIT_ACTIONS`). */
export const MATCHING_AUDIT_ACTIONS = {
  MATCH_RUN_REQUESTED: "MATCH_RUN_REQUESTED",
  MATCH_RUN_COMPLETED: "MATCH_RUN_COMPLETED",
  MATCH_RUN_FAILED: "MATCH_RUN_FAILED",
  PRIORITY_INVITATION_SENT: "PRIORITY_INVITATION_SENT",
  MATCH_CANDIDATE_DECIDED: "MATCH_CANDIDATE_DECIDED",
  MATCH_INVITATION_RESPONDED: "MATCH_INVITATION_RESPONDED",
} as const;

const SCORE_PRECISION = 1e4;

/** Rounds to 4 decimals so equal formula results compare equal despite float noise. */
export function roundScore(value: number): number {
  return Math.round(value * SCORE_PRECISION) / SCORE_PRECISION;
}

// ── FR-079 eligibility ──────────────────────────────────────────────────────

export type MatchExclusionReason =
  | "OWNER"
  | "ADMIN"
  | "ACCOUNT_INACTIVE"
  | "EMAIL_UNCONFIRMED"
  | "IDENTITY_NOT_APPROVED"
  | "PROFILE_INCOMPLETE"
  | "UNAVAILABLE"
  | "MIN_BUDGET_ABOVE_PROJECT"
  | "SKILL_GATE"
  | "TOTAL_BELOW_THRESHOLD";

export interface FreelancerEligibilityInput {
  accountId: string;
  ownerAccountId: string;
  isAdmin: boolean;
  accountStatus: string;
  emailVerified: boolean;
  identityStatus: string;
  profileStatus: string | null;
  availability: string | null;
  /** Declared minimum project budget in integer paisa (null = none declared). */
  minBudgetPaisa: number | null;
  projectBudgetPaisa: number | null;
}

export type EligibilityResult =
  | { eligible: true }
  | { eligible: false; reason: MatchExclusionReason };

export function checkFreelancerEligibility(input: FreelancerEligibilityInput): EligibilityResult {
  const fail = (reason: MatchExclusionReason): EligibilityResult => ({ eligible: false, reason });
  if (input.accountId === input.ownerAccountId) return fail("OWNER");
  if (input.isAdmin) return fail("ADMIN");
  if (input.accountStatus !== "Active") return fail("ACCOUNT_INACTIVE");
  if (!input.emailVerified) return fail("EMAIL_UNCONFIRMED");
  if (input.identityStatus !== "Approved") return fail("IDENTITY_NOT_APPROVED");
  if (input.profileStatus !== "Active") return fail("PROFILE_INCOMPLETE");
  if (input.availability === null || computeAvailabilityScore(input.availability) === null) {
    return fail("UNAVAILABLE");
  }
  if (
    computeBudgetFitScore({
      minBudgetPaisa: input.minBudgetPaisa,
      projectBudgetPaisa: input.projectBudgetPaisa,
    }) === null
  ) {
    return fail("MIN_BUDGET_ABOVE_PROJECT");
  }
  return { eligible: true };
}

// ── Skill gate & relevance ──────────────────────────────────────────────────

export function clampSimilarity(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export interface SemanticSkillHit {
  /** The candidate's declared (normalised) skill with the highest cosine. */
  skill: string;
  similarity: number;
}

export interface SkillMatch {
  requiredSkill: string;
  matchedSkill: string | null;
  similarity: number;
  via: "exact" | "semantic" | "none";
}

export interface RequiredSkillsInput {
  requiredSkills: readonly string[];
  declaredSkills: readonly string[];
  /** Best semantic hit per NORMALISED required skill (exact cosine over the candidate's skill vectors). */
  semanticBest: ReadonlyMap<string, SemanticSkillHit>;
}

export function evaluateRequiredSkills(input: RequiredSkillsInput): {
  passed: boolean;
  matches: SkillMatch[];
} {
  const declared = new Set(uniqueNormalizedSkills(input.declaredSkills));
  const matches: SkillMatch[] = uniqueNormalizedSkills(input.requiredSkills).map((required) => {
    if (declared.has(required)) {
      return { requiredSkill: required, matchedSkill: required, similarity: 1, via: "exact" };
    }
    const hit = input.semanticBest.get(required);
    const similarity = hit ? clampSimilarity(hit.similarity) : 0;
    if (hit && similarity >= SKILL_SIMILARITY_GATE) {
      return { requiredSkill: required, matchedSkill: hit.skill, similarity, via: "semantic" };
    }
    return { requiredSkill: required, matchedSkill: hit?.skill ?? null, similarity, via: "none" };
  });
  return {
    passed: matches.length > 0 && matches.every((m) => m.via !== "none"),
    matches,
  };
}

export function computeRelevance(matches: readonly SkillMatch[]): number {
  if (matches.length === 0) return 0;
  const sum = matches.reduce((acc, m) => acc + clampSimilarity(m.similarity), 0);
  return roundScore((sum / matches.length) * 100);
}

// ── Other factors ───────────────────────────────────────────────────────────

export function computeVerificationScore(input: {
  identityApproved: boolean;
  hasRelevantCredential: boolean;
}): number {
  return (input.identityApproved ? 50 : 0) + (input.hasRelevantCredential ? 50 : 0);
}

/** A currently approved, unexpired credential whose skills overlap the relevant skills. */
export function hasRelevantCredential(
  credentials: ReadonlyArray<{ skills: readonly string[] }>,
  relevantSkills: readonly string[],
): boolean {
  const relevant = new Set(uniqueNormalizedSkills(relevantSkills));
  return credentials.some((c) => c.skills.some((s) => relevant.has(normalizeSkillText(s))));
}

export function computeAvailabilityScore(availability: string): number | null {
  if (availability === "Available") return 100;
  if (availability === "Limited") return 50;
  return null;
}

export function computeBudgetFitScore(input: {
  minBudgetPaisa: number | null;
  projectBudgetPaisa: number | null;
}): number | null {
  if (input.minBudgetPaisa === null) return DEFAULT_BUDGET_FIT_SCORE;
  if (input.projectBudgetPaisa === null) return null;
  return input.minBudgetPaisa <= input.projectBudgetPaisa ? DEFAULT_BUDGET_FIT_SCORE : null;
}

export function computeMatchTotal(factors: MatchFactors): number {
  let total = 0;
  for (const key of MATCH_FACTOR_ORDER) total += R14_WEIGHTS[key] * factors[key];
  return roundScore(total);
}

// ── Ranking ─────────────────────────────────────────────────────────────────

export interface RankableCandidate {
  accountId: string;
  total: number;
  factors: Pick<MatchFactors, "relevance">;
}

export function compareMatchCandidates(a: RankableCandidate, b: RankableCandidate): number {
  if (a.total !== b.total) return b.total - a.total;
  if (a.factors.relevance !== b.factors.relevance) return b.factors.relevance - a.factors.relevance;
  return a.accountId < b.accountId ? -1 : a.accountId > b.accountId ? 1 : 0;
}

export function rankMatchCandidates<T extends RankableCandidate>(
  candidates: readonly T[],
): { ranked: Array<T & { rank: number }>; belowThreshold: T[] } {
  const above = candidates.filter((c) => c.total >= MIN_MATCH_TOTAL);
  const belowThreshold = candidates.filter((c) => c.total < MIN_MATCH_TOTAL);
  const ranked = [...above].sort(compareMatchCandidates).map((c, i) => ({ ...c, rank: i + 1 }));
  return { ranked, belowThreshold };
}

/**
 * The top `limit` ranks of THIS run receive priority invitations, except candidates already
 * invited to the project (re-runs never re-send or withdraw) and candidates the Client rejected.
 * Ranks beyond `limit` are never used to backfill.
 */
export function selectPriorityInvitees(input: {
  rankedAccountIds: readonly string[];
  alreadyInvited: ReadonlySet<string>;
  rejected: ReadonlySet<string>;
  limit?: number;
}): string[] {
  const limit = input.limit ?? PRIORITY_INVITATION_LIMIT;
  return input.rankedAccountIds
    .slice(0, limit)
    .filter((id) => !input.alreadyInvited.has(id) && !input.rejected.has(id));
}

// ── CAP-03 match explanation ────────────────────────────────────────────────

const factorScore = z.number().min(0).max(100);

export const cap03InputSchema = z
  .object({
    projectTitle: z.string().max(200),
    requiredSkills: z.array(z.string().max(200)).min(1).max(50),
    candidates: z
      .array(
        z
          .object({
            ref: z.string().regex(/^C\d{1,3}$/),
            rank: z.number().int().min(1),
            total: factorScore,
            factors: z
              .object({
                relevance: factorScore,
                verification: factorScore,
                reputation: factorScore,
                availability: factorScore,
                budgetFit: factorScore,
              })
              .strict(),
            reputationIsDefault: z.boolean(),
            budgetFitIsDefault: z.boolean(),
            availability: z.enum(["Available", "Limited"]),
            identityVerified: z.boolean(),
            relevantCredentialCount: z.number().int().min(0).max(100),
            skillMatches: z
              .array(
                z
                  .object({
                    requiredSkill: z.string().max(200),
                    matchedSkill: z.string().max(200).nullable(),
                    similarity: z.number().min(0).max(1),
                    via: z.enum(["exact", "semantic", "none"]),
                  })
                  .strict(),
              )
              .max(50),
          })
          .strict(),
      )
      .min(1)
      .max(MATCH_EXPLANATION_LIMIT),
  })
  .strict();

export const cap03OutputSchema = z
  .object({
    explanations: z
      .array(
        z
          .object({
            ref: z.string().max(8).describe("The candidate reference exactly as given, e.g. C1."),
            rationale: z
              .string()
              .min(1)
              .max(700)
              .describe("Two or three plain sentences explaining this candidate's computed factors."),
          })
          .strict(),
      )
      .max(MATCH_EXPLANATION_LIMIT),
    confidence: z.number().min(0).max(1).describe("Confidence that the explanations are faithful, 0 to 1."),
  })
  .strict();

export type Cap03Input = z.infer<typeof cap03InputSchema>;
export type Cap03Output = z.infer<typeof cap03OutputSchema>;

function fmt(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function buildCap03Prompt(input: Cap03Input): string {
  const lines: string[] = [
    `Project: ${input.projectTitle || "(untitled)"}`,
    `Required skills: ${input.requiredSkills.join(", ")}`,
    "Matching formula (fixed): 50% Relevance, 15% Verification, 15% Reputation, 10% Availability, 10% Budget fit.",
    "",
    "Candidates (already scored by code; scores are final):",
  ];
  for (const c of input.candidates) {
    lines.push(
      `${c.ref} (rank ${c.rank}, total ${fmt(c.total)}):`,
      `- Relevance ${fmt(c.factors.relevance)}; skill matches: ${c.skillMatches
        .map(
          (m) =>
            `${m.requiredSkill} -> ${m.matchedSkill ?? "none"} (${m.via}, cosine ${m.similarity.toFixed(2)})`,
        )
        .join("; ")}`,
      `- Verification ${fmt(c.factors.verification)}: identity ${c.identityVerified ? "approved" : "not approved"}, ${c.relevantCredentialCount} relevant approved credential(s)`,
      `- Reputation ${fmt(c.factors.reputation)}${c.reputationIsDefault ? " (default: no delivered projects yet)" : ""}`,
      `- Availability ${fmt(c.factors.availability)} (${c.availability})`,
      `- Budget fit ${fmt(c.factors.budgetFit)}${c.budgetFitIsDefault ? " (default: minimum budget is within the project budget)" : ""}`,
    );
  }
  lines.push(
    "",
    "For each candidate, write two or three plain sentences for the Client explaining why they ranked where they did.",
    "Mention the matched skills, availability, verification evidence and budget fit. Say plainly when a factor is a default.",
    "Refer to candidates only by their reference. Never change, recompute or invent any score, skill, credential or fact.",
    "Never mention contact details, private files or risk data.",
  );
  return lines.join("\n");
}

/** Rationale per requested ref (first occurrence, trimmed). Unknown refs are dropped. */
export function mapCap03Explanations(input: Cap03Input, output: Cap03Output): Map<string, string> {
  const wanted = new Set(input.candidates.map((c) => c.ref));
  const out = new Map<string, string>();
  for (const e of output.explanations) {
    const text = e.rationale.trim();
    if (!wanted.has(e.ref) || out.has(e.ref) || !text) continue;
    out.set(e.ref, text);
  }
  return out;
}

export const cap03ExplanationDefinition: AiFunctionDefinition<Cap03Input, Cap03Output> = {
  id: "CAP-03",
  inputSchema: cap03InputSchema,
  outputSchema: cap03OutputSchema,
  buildPrompt: buildCap03Prompt,
  confidenceOf: (output) => output.confidence,
};
