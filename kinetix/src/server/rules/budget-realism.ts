import { z } from "zod";
import type { AiFunctionDefinition } from "./ai-functions";
import { MARKET_RATE_ID_PATTERN, type MarketRateRecord } from "./market-rates";
import { MAX_BUDGET_PAISA, PRD_CATEGORIES, type PrdContent, formatPkr } from "./scoping";

/**
 * CAP-02 budget realism rules (Ticket #15, FR-078). Pure functions only.
 *
 * The model only *selects* comparable market-rate records by ID (with reasons) and writes advice.
 * Code verifies every cited ID, takes amounts from the market-rate data (never from the model),
 * computes the median and ratio with integer/BigInt arithmetic and applies the FR-078 bands:
 *   ratio < 0.50 → Significantly Below Market · 0.50 ≤ ratio < 0.80 → Low · ratio ≥ 0.80 → Realistic
 * With no verified comparable the result is "Insufficient sample data" — never a fabricated rating.
 */

export const BUDGET_REALISM_RATINGS = [
  "Significantly Below Market",
  "Low",
  "Realistic",
  "Insufficient sample data",
] as const;

export type BudgetRealismRating = (typeof BUDGET_REALISM_RATINGS)[number];

export const BUDGET_REALISM_ADVISORY_LABEL =
  "Advisory only. Compared with synthetic seeded PKR market rates; it never blocks or prices your project.";

/** Maximum market-rate records offered to the model per check. */
export const CAP02_MAX_CANDIDATES = 40;
export const CAP02_MAX_COMPARABLES = 12;

const SCOPE_EXCERPT_LIMITS = { title: 140, goals: 1500, deliverables: 1500, skills: 20 } as const;

// ── Median / ratio / bands ───────────────────────────────────────────────

/**
 * Twice the median, so even-count medians (which may end in half a paisa) stay exact integers.
 * Returns null for an empty sample.
 */
export function medianTimesTwo(amountsPaisa: readonly number[]): number | null {
  if (amountsPaisa.length === 0) return null;
  const sorted = [...amountsPaisa].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! * 2 : sorted[mid - 1]! + sorted[mid]!;
}

export interface BudgetRatioClassification {
  rating: Exclude<BudgetRealismRating, "Insufficient sample data">;
  /** floor(budget / median × 10,000). 8,000 = 0.80. */
  ratioBasisPoints: number;
}

/** Applies the FR-078 bands to `budget / (medianX2 / 2)` using exact BigInt comparisons. */
export function classifyBudgetRatio(
  budgetPaisa: number,
  medianX2Paisa: number,
): BudgetRatioClassification {
  const budget = BigInt(budgetPaisa);
  const medianX2 = BigInt(medianX2Paisa);
  // ratio < 0.50  ⇔  budget < median / 2  ⇔  4·budget < medianX2
  // ratio < 0.80  ⇔  5·budget < 4·median  ⇔  10·budget < 4·medianX2
  const rating =
    4n * budget < medianX2
      ? "Significantly Below Market"
      : 10n * budget < 4n * medianX2
        ? "Low"
        : "Realistic";
  return { rating, ratioBasisPoints: Number((budget * 20_000n) / medianX2) };
}

// ── Comparable verification ──────────────────────────────────────────────

export interface ComparableSelection {
  id: string;
  reason: string;
}

export type RejectedComparableCode = "UNKNOWN_ID" | "CATEGORY_MISMATCH" | "NOT_OFFERED" | "DUPLICATE";

export interface RejectedComparable {
  id: string;
  code: RejectedComparableCode;
}

export interface AcceptedComparable {
  record: MarketRateRecord;
  reason: string;
}

export interface ComparableVerificationContext {
  category: string;
  /** IDs actually offered to the model in this check. */
  offeredIds: ReadonlySet<string>;
  /** Market-rate records keyed by ID (at least every cited ID that exists). */
  records: ReadonlyMap<string, MarketRateRecord>;
}

/** Every cited ID must exist, match the project category, have been offered, and appear once. */
export function verifyComparableSelections(
  selections: readonly ComparableSelection[],
  context: ComparableVerificationContext,
): { accepted: AcceptedComparable[]; rejected: RejectedComparable[] } {
  const accepted: AcceptedComparable[] = [];
  const rejected: RejectedComparable[] = [];
  const seen = new Set<string>();
  for (const selection of selections) {
    const id = selection.id.trim();
    const record = context.records.get(id);
    let code: RejectedComparableCode | null = null;
    if (seen.has(id)) code = "DUPLICATE";
    else if (!record) code = "UNKNOWN_ID";
    else if (record.category !== context.category) code = "CATEGORY_MISMATCH";
    else if (!context.offeredIds.has(id)) code = "NOT_OFFERED";
    seen.add(id);
    if (code || !record) rejected.push({ id, code: code ?? "UNKNOWN_ID" });
    else accepted.push({ record, reason: selection.reason.trim() });
  }
  return { accepted, rejected };
}

export interface BudgetRealismComparable {
  id: string;
  title: string;
  scopeSummary: string;
  amountPaisa: number;
  observedOn: string;
  source: string;
  reason: string;
}

export interface BudgetRealismEvaluation {
  rating: BudgetRealismRating;
  sampleCount: number;
  budgetPaisa: number;
  category: string;
  /** Median rounded half-up to the paisa (display); banding uses the exact median. */
  medianPaisa: number | null;
  ratioBasisPoints: number | null;
  /** Most recent `observedOn` among verified comparables. */
  ratesAsOf: string | null;
  comparables: BudgetRealismComparable[];
  rejected: RejectedComparable[];
  advisoryLabel: string;
}

export interface EvaluateBudgetRealismInput extends ComparableVerificationContext {
  budgetPaisa: number;
  selections: readonly ComparableSelection[];
}

export function evaluateBudgetRealism(input: EvaluateBudgetRealismInput): BudgetRealismEvaluation {
  const { accepted, rejected } = verifyComparableSelections(input.selections, input);
  const comparables = accepted.map(({ record, reason }) => ({
    id: record.id,
    title: record.title,
    scopeSummary: record.scopeSummary,
    amountPaisa: record.amountPaisa,
    observedOn: record.observedOn,
    source: record.source,
    reason,
  }));
  const medianX2 = medianTimesTwo(comparables.map((c) => c.amountPaisa));
  const base = {
    sampleCount: comparables.length,
    budgetPaisa: input.budgetPaisa,
    category: input.category,
    comparables,
    rejected,
    advisoryLabel: BUDGET_REALISM_ADVISORY_LABEL,
  };
  if (medianX2 === null) {
    return {
      ...base,
      rating: "Insufficient sample data",
      medianPaisa: null,
      ratioBasisPoints: null,
      ratesAsOf: null,
    };
  }
  const { rating, ratioBasisPoints } = classifyBudgetRatio(input.budgetPaisa, medianX2);
  return {
    ...base,
    rating,
    medianPaisa: Math.floor((medianX2 + 1) / 2),
    ratioBasisPoints,
    ratesAsOf: comparables.reduce((latest, c) => (c.observedOn > latest ? c.observedOn : latest), ""),
  };
}

// ── AI contract ──────────────────────────────────────────────────────────

const candidateSchema = z
  .object({
    id: z.string().regex(MARKET_RATE_ID_PATTERN),
    title: z.string().max(140),
    scopeSummary: z.string().max(400),
    observedOn: z.string().max(10),
  })
  .strict();

export const cap02InputSchema = z
  .object({
    projectId: z.string().min(1).max(64),
    category: z.string().refine((value) => PRD_CATEGORIES.includes(value)),
    budgetPaisa: z.number().int().min(1).max(MAX_BUDGET_PAISA),
    scope: z
      .object({
        title: z.string().max(SCOPE_EXCERPT_LIMITS.title),
        goals: z.string().max(SCOPE_EXCERPT_LIMITS.goals),
        deliverables: z.string().max(SCOPE_EXCERPT_LIMITS.deliverables),
        requiredSkills: z.array(z.string().max(60)).max(SCOPE_EXCERPT_LIMITS.skills),
      })
      .strict(),
    candidates: z.array(candidateSchema).min(1).max(CAP02_MAX_CANDIDATES),
  })
  .strict();

export const cap02OutputSchema = z
  .object({
    comparables: z
      .array(
        z
          .object({
            id: z.string().min(1).max(64).describe("A market-rate record ID copied exactly from the candidates."),
            reason: z.string().min(1).max(400).describe("Why this record's scope is comparable."),
          })
          .strict(),
      )
      .max(CAP02_MAX_COMPARABLES)
      .describe("Comparable records chosen by scope similarity; empty when none are comparable."),
    advice: z
      .string()
      .min(1)
      .max(1200)
      .describe("Short budget advice about scope and phasing. Do not state a rating or invent PKR figures."),
    confidence: z.number().min(0).max(1).describe("Confidence in the comparable selection, 0 to 1."),
  })
  .strict();

export type Cap02Input = z.infer<typeof cap02InputSchema>;
export type Cap02Output = z.infer<typeof cap02OutputSchema>;

function scopeExcerpt(draft: PrdContent): Cap02Input["scope"] {
  return {
    title: draft.title.slice(0, SCOPE_EXCERPT_LIMITS.title),
    goals: draft.goals.slice(0, SCOPE_EXCERPT_LIMITS.goals),
    deliverables: draft.deliverables.slice(0, SCOPE_EXCERPT_LIMITS.deliverables),
    requiredSkills: draft.requiredSkills.slice(0, SCOPE_EXCERPT_LIMITS.skills).map((s) => s.slice(0, 60)),
  };
}

/** Candidates in the order offered: most recent first, then by ID. */
export function orderCandidates(records: readonly MarketRateRecord[]): MarketRateRecord[] {
  return [...records]
    .sort((a, b) =>
      a.observedOn === b.observedOn ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.observedOn < b.observedOn ? 1 : -1,
    )
    .slice(0, CAP02_MAX_CANDIDATES);
}

/**
 * Builds the CAP-02 job input from the adopted draft (R08) and the category's market-rate records.
 * Candidate amounts are deliberately withheld so the model selects by scope, not by price.
 */
export function buildCap02Input(
  projectId: string,
  draft: PrdContent,
  categoryRecords: readonly MarketRateRecord[],
): Cap02Input {
  return {
    projectId,
    category: draft.category,
    budgetPaisa: draft.budgetPaisa ?? 0,
    scope: scopeExcerpt(draft),
    candidates: orderCandidates(categoryRecords).map((record) => ({
      id: record.id,
      title: record.title,
      scopeSummary: record.scopeSummary,
      observedOn: record.observedOn,
    })),
  };
}

/** True while the checked inputs (category, budget, scope excerpt, candidate set) still match. */
export function isCap02InputCurrent(
  checked: Cap02Input,
  projectId: string,
  draft: PrdContent,
  categoryRecords: readonly MarketRateRecord[],
): boolean {
  const current = buildCap02Input(projectId, draft, categoryRecords);
  return (
    checked.projectId === current.projectId &&
    checked.category === current.category &&
    checked.budgetPaisa === current.budgetPaisa &&
    JSON.stringify(checked.scope) === JSON.stringify(current.scope) &&
    checked.candidates.map((c) => c.id).join(",") === current.candidates.map((c) => c.id).join(",")
  );
}

export function buildCap02Prompt(input: Cap02Input): string {
  const candidates = input.candidates
    .map((c) => `- ${c.id} | ${c.title} | ${c.scopeSummary} | observed ${c.observedOn}`)
    .join("\n");
  return [
    `Project category: ${input.category}`,
    `Client budget: ${formatPkr(input.budgetPaisa)}`,
    `Project scope (adopted draft):`,
    `"""`,
    `Title: ${input.scope.title}`,
    `Goals: ${input.scope.goals}`,
    `Deliverables: ${input.scope.deliverables}`,
    `Required skills: ${input.scope.requiredSkills.join(", ")}`,
    `"""`,
    `Candidate market-rate records (ID | title | scope | date):`,
    candidates,
    ``,
    `Choose up to ${CAP02_MAX_COMPARABLES} candidates whose scope is genuinely comparable, citing each by its exact ID with a one-sentence reason.`,
    `Only cite IDs from the list above. If none are comparable, return an empty list.`,
    `Then write short advice on scope or phasing. Do not state a rating and do not invent PKR figures.`,
  ].join("\n");
}

/** CAP-02 runtime definition, registered in `AI_FUNCTION_DEFINITIONS`. */
export const cap02Definition: AiFunctionDefinition<Cap02Input, Cap02Output> = {
  id: "CAP-02",
  inputSchema: cap02InputSchema,
  outputSchema: cap02OutputSchema,
  buildPrompt: buildCap02Prompt,
  confidenceOf: (output) => output.confidence,
};
