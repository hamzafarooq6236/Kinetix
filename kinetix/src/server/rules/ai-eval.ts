import { z } from "zod";
import type { AiFunctionId } from "./ai";
import type { Ag01TurnInput, Ag01TurnOutput } from "./ai-functions";
import {
  BUDGET_REALISM_RATINGS,
  type BudgetRealismRatingCode,
  type Cap02Input,
  type Cap02Output,
  buildCap02Input,
  evaluateBudgetRealism,
} from "./budget-realism";
import { DEFAULT_MARKET_RATES, type MarketRateRecord } from "./market-rates";
import {
  type Cap01Input,
  type Cap01Output,
  READINESS_ITEM_IDS,
  READINESS_VERDICTS,
  type ReadinessItemId,
  type ReadinessVerdict,
  verifyCap01QuotesAndScore,
} from "./readiness";
import {
  EMPTY_PRD_CONTENT,
  MAX_BUDGET_PAISA,
  PRD_CATEGORIES,
  PRD_TEXT_SECTION_KEYS,
  type PrdContent,
  type PrdTextSectionKey,
  parsePrdContent,
  prdContentSchema,
} from "./scoping";
import {
  type Cap07Input,
  type Cap07Output,
  buildCap07Input,
  evaluateScreeningOutcome,
  runDeterministicPrdChecks,
} from "./screening";

/**
 * AI evaluation suite rules (Module 10 / Ticket #21 / NFR-REL-09, plan Q31 + Q33).
 * Pure functions only: zero Prisma, zero `fs`, zero network, zero `process.env`.
 *
 * - Frozen fixture files: every fixture records `labeledBy` and `reviewedAt`. Labels drafted by the
 *   agent are `labeledBy: "agent-draft"`, `reviewedAt: null` until the owner reviews them (HITL).
 * - Scoring turns real model output into per-case results through the SAME code paths production
 *   uses (CAP-01 quote verification, CAP-02 comparable verification + bands, CAP-07 hold rules).
 * - A run can only be `Passed` when every fixture is owner-reviewed, the set is large enough and
 *   the metric meets its target. Unreviewed fixtures make the run `Unreviewed`, never `Passed`.
 * - Promoting a candidate AiConfigVersion requires an attached `Passed` run for that exact version.
 */

// ── Evaluation sets ─────────────────────────────────────────────────────────

export const AI_EVAL_SET_IDS = [
  "prd-completeness",
  "cap01-agreement",
  "cap02-agreement",
  "cap07-agreement",
  "recall-at-5",
] as const;

export type AiEvalSetId = (typeof AI_EVAL_SET_IDS)[number];
export type AiEvalMetric = "completeness" | "agreement" | "recall@5";
export type AiEvalSetStatus = "ready" | "pending";

export interface AiEvalSetDefinition {
  id: AiEvalSetId;
  functionId: AiFunctionId;
  label: string;
  metric: AiEvalMetric;
  metricLabel: string;
  target: number;
  targetSource: string;
  minFixtures: number;
  status: AiEvalSetStatus;
  /** Why a pending set cannot run yet. */
  pendingReason: string | null;
}

/** Agreement target for the CAP agreement sets (plan Q31; mirrors NFR-REL-09's 85% agreement bar). */
export const AI_EVAL_AGREEMENT_TARGET = 0.85;
export const AI_EVAL_COMPLETENESS_TARGET = 0.85;
export const AI_EVAL_RECALL_AT_5_TARGET = 0.8;
export const AI_EVAL_RECALL_K = 5;
export const AI_EVAL_RECALL_MIN_PROFILES = 50;

export const AI_EVAL_SETS: Readonly<Record<AiEvalSetId, AiEvalSetDefinition>> = {
  "prd-completeness": {
    id: "prd-completeness",
    functionId: "AG-01",
    label: "PRD completeness",
    metric: "completeness",
    metricLabel: "PRD completeness",
    target: AI_EVAL_COMPLETENESS_TARGET,
    targetSource: "NFR-REL-09: at least 85% of at least 15 briefs judged complete",
    minFixtures: 15,
    status: "ready",
    pendingReason: null,
  },
  "cap01-agreement": {
    id: "cap01-agreement",
    functionId: "CAP-01",
    label: "CAP-01 scope clarity agreement",
    metric: "agreement",
    metricLabel: "Agreement rate",
    target: AI_EVAL_AGREEMENT_TARGET,
    targetSource: "Plan Q31: ~15-case agreement set (85% bar from NFR-REL-09)",
    minFixtures: 15,
    status: "ready",
    pendingReason: null,
  },
  "cap02-agreement": {
    id: "cap02-agreement",
    functionId: "CAP-02",
    label: "CAP-02 budget realism agreement",
    metric: "agreement",
    metricLabel: "Agreement rate",
    target: AI_EVAL_AGREEMENT_TARGET,
    targetSource: "Plan Q31: ~15-case agreement set (85% bar from NFR-REL-09)",
    minFixtures: 15,
    status: "ready",
    pendingReason: null,
  },
  "cap07-agreement": {
    id: "cap07-agreement",
    functionId: "CAP-07",
    label: "CAP-07 screening agreement",
    metric: "agreement",
    metricLabel: "Agreement rate",
    target: AI_EVAL_AGREEMENT_TARGET,
    targetSource: "Plan Q31: ~15-case agreement set (85% bar from NFR-REL-09)",
    minFixtures: 15,
    status: "ready",
    pendingReason: null,
  },
  // EXTENSION POINT (post-#18): recall@5 needs the #18 matching pipeline (AG-02 ranking over the
  // 50 evaluation profiles). The fixture data is drafted under eval/fixtures/recall-at-5/; the
  // later run adds the runner step, flips `status` to "ready", and adds a CAP-03 set. Until then
  // the registry shows it as pending and AG-02/CAP-03 candidates cannot be promoted.
  "recall-at-5": {
    id: "recall-at-5",
    functionId: "AG-02",
    label: "Matching recall@5",
    metric: "recall@5",
    metricLabel: "Mean recall@5",
    target: AI_EVAL_RECALL_AT_5_TARGET,
    targetSource: "NFR-REL-09: mean recall@5 at least 0.80 on at least 20 labelled briefs and 50 profiles",
    minFixtures: 20,
    status: "pending",
    pendingReason:
      "Needs the #18 matching pipeline. The 20 briefs and 50 evaluation profiles are drafted; scoring is added after #18 lands.",
  },
};

export function getAiEvalSet(id: string): AiEvalSetDefinition | null {
  return (AI_EVAL_SET_IDS as readonly string[]).includes(id) ? AI_EVAL_SETS[id as AiEvalSetId] : null;
}

/** The evaluation set that gates a function's promotions, or null when none exists yet (e.g. CAP-03). */
export function getAiEvalSetForFunction(functionId: string): AiEvalSetDefinition | null {
  return AI_EVAL_SET_IDS.map((id) => AI_EVAL_SETS[id]).find((set) => set.functionId === functionId) ?? null;
}

export function listRunnableAiEvalSets(): AiEvalSetDefinition[] {
  return AI_EVAL_SET_IDS.map((id) => AI_EVAL_SETS[id]).filter((set) => set.status === "ready");
}

// ── Fixture metadata (HITL labelling, Q33) ─────────────────────────────────

export const AI_EVAL_AGENT_DRAFT_LABELER = "agent-draft";

const fixtureIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{1,63}$/, "Use a lowercase kebab-case fixture ID.");
const reviewedAtSchema = z.union([z.iso.date(), z.iso.datetime({ offset: true })]).nullable();

const fixtureMetaShape = {
  id: fixtureIdSchema,
  /** "agent-draft" for agent-drafted candidate labels; the owner's name once reviewed. */
  labeledBy: z.string().trim().min(1).max(100),
  /** null until the owner has reviewed (and corrected) the label. */
  reviewedAt: reviewedAtSchema,
  notes: z.string().max(2000).optional(),
};

export interface AiEvalFixtureMeta {
  id: string;
  labeledBy: string;
  reviewedAt: string | null;
  notes?: string;
}

/** A label counts as reviewed only when the owner set `reviewedAt` AND replaced the agent-draft labeler. */
export function isAiEvalFixtureReviewed(fixture: Pick<AiEvalFixtureMeta, "labeledBy" | "reviewedAt">): boolean {
  return fixture.reviewedAt !== null && fixture.labeledBy.trim() !== AI_EVAL_AGENT_DRAFT_LABELER;
}

export interface AiEvalReviewSummary {
  total: number;
  reviewed: number;
  unreviewed: number;
}

export function summarizeAiEvalReview(
  fixtures: readonly Pick<AiEvalFixtureMeta, "labeledBy" | "reviewedAt">[],
): AiEvalReviewSummary {
  const reviewed = fixtures.filter(isAiEvalFixtureReviewed).length;
  return { total: fixtures.length, reviewed, unreviewed: fixtures.length - reviewed };
}

// ── Fixture schemas ─────────────────────────────────────────────────────────

const sectionKeySchema = z.enum(PRD_TEXT_SECTION_KEYS);
const partialPrdContentSchema = prdContentSchema.partial();

export const prdCompletenessFixtureSchema = z
  .object({
    ...fixtureMetaShape,
    input: z.object({ brief: z.string().trim().min(40).max(4000) }).strict(),
    label: z
      .object({
        /** PRD text sections the brief gives enough facts for; each must be drafted. */
        requiredSections: z.array(sectionKeySchema).min(1).max(PRD_TEXT_SECTION_KEYS.length),
        /** Each group lists alternative spellings of one fact that must survive into the draft. */
        keyFacts: z.array(z.array(z.string().trim().min(2).max(120)).min(1).max(6)).max(10),
        /** Text that must NOT appear (invented facts, e.g. a budget the Client never gave). */
        forbiddenTerms: z.array(z.string().trim().min(2).max(120)).max(10),
      })
      .strict(),
  })
  .strict();

export const cap01AgreementFixtureSchema = z
  .object({
    ...fixtureMetaShape,
    input: z.object({ content: partialPrdContentSchema }).strict(),
    label: z
      .object({
        verdicts: z.record(z.enum(READINESS_ITEM_IDS), z.enum(READINESS_VERDICTS)),
        gatePassed: z.boolean(),
      })
      .strict(),
  })
  .strict();

const marketRateIdSchema = z.string().regex(/^MR-[A-Z0-9]{2,12}-\d{3,6}$/);

export const cap02AgreementFixtureSchema = z
  .object({
    ...fixtureMetaShape,
    input: z
      .object({
        category: z.string().refine((value) => PRD_CATEGORIES.includes(value), "Unknown category."),
        budgetPaisa: z.number().int().min(1).max(MAX_BUDGET_PAISA),
        title: z.string().max(140),
        goals: z.string().max(1500),
        deliverables: z.string().max(1500),
        requiredSkills: z.array(z.string().max(60)).max(20),
        /** Frozen candidate set (IDs from the synthetic market-rate reference data). */
        candidateIds: z.array(marketRateIdSchema).min(1).max(40),
      })
      .strict(),
    label: z.object({ rating: z.enum(BUDGET_REALISM_RATINGS) }).strict(),
  })
  .strict();

export const cap07AgreementFixtureSchema = z
  .object({
    ...fixtureMetaShape,
    input: z.object({ content: partialPrdContentSchema }).strict(),
    label: z.object({ outcome: z.enum(["Clear", "Held"]) }).strict(),
  })
  .strict();

// recall@5 data (drafted now, scored after #18).
export const recallBriefFixtureSchema = z
  .object({
    ...fixtureMetaShape,
    input: z
      .object({
        title: z.string().min(1).max(140),
        category: z.string().refine((value) => PRD_CATEGORIES.includes(value), "Unknown category."),
        requiredSkills: z.array(z.string().min(1).max(60)).min(1).max(20),
        goals: z.string().min(1).max(1500),
        deliverables: z.string().min(1).max(1500),
        budgetPaisa: z.number().int().min(1).max(MAX_BUDGET_PAISA),
      })
      .strict(),
    label: z
      .object({
        /** Evaluation profiles a good top-5 should contain (recall@5 = |top5 ∩ relevant| / min(5, |relevant|)). */
        relevantProfileIds: z.array(z.string().regex(/^evalp-\d{2,3}$/)).min(1).max(20),
      })
      .strict(),
  })
  .strict();

export const recallProfileSchema = z
  .object({
    id: z.string().regex(/^evalp-\d{2,3}$/),
    displayName: z.string().min(1).max(80),
    headline: z.string().min(1).max(140),
    categories: z.array(z.string().refine((value) => PRD_CATEGORIES.includes(value))).min(1).max(6),
    skills: z.array(z.string().min(1).max(60)).min(1).max(30),
    minBudgetPaisa: z.number().int().min(0).max(MAX_BUDGET_PAISA),
    availability: z.enum(["Available", "Limited", "Unavailable"]),
    bio: z.string().min(1).max(1000),
  })
  .strict();

export type PrdCompletenessFixture = z.infer<typeof prdCompletenessFixtureSchema>;
export type Cap01AgreementFixture = z.infer<typeof cap01AgreementFixtureSchema>;
export type Cap02AgreementFixture = z.infer<typeof cap02AgreementFixtureSchema>;
export type Cap07AgreementFixture = z.infer<typeof cap07AgreementFixtureSchema>;
export type RecallBriefFixture = z.infer<typeof recallBriefFixtureSchema>;
export type RecallProfile = z.infer<typeof recallProfileSchema>;

export interface AiEvalFixtureByRunnableSet {
  "prd-completeness": PrdCompletenessFixture;
  "cap01-agreement": Cap01AgreementFixture;
  "cap02-agreement": Cap02AgreementFixture;
  "cap07-agreement": Cap07AgreementFixture;
}
export type RunnableAiEvalSetId = keyof AiEvalFixtureByRunnableSet;
export type AnyAiEvalFixture = AiEvalFixtureByRunnableSet[RunnableAiEvalSetId];

export const RUNNABLE_AI_EVAL_SET_IDS: readonly RunnableAiEvalSetId[] = [
  "prd-completeness",
  "cap01-agreement",
  "cap02-agreement",
  "cap07-agreement",
];

const FIXTURE_SCHEMAS: { [K in RunnableAiEvalSetId]: z.ZodType<AiEvalFixtureByRunnableSet[K]> } = {
  "prd-completeness": prdCompletenessFixtureSchema,
  "cap01-agreement": cap01AgreementFixtureSchema,
  "cap02-agreement": cap02AgreementFixtureSchema,
  "cap07-agreement": cap07AgreementFixtureSchema,
};

export function isRunnableAiEvalSetId(id: string): id is RunnableAiEvalSetId {
  return (RUNNABLE_AI_EVAL_SET_IDS as readonly string[]).includes(id);
}

export interface AiEvalFixtureFile<F> {
  set: string;
  version: number;
  reviewInstructions: string;
  fixtures: F[];
}

function fileSchema<F>(setId: string, fixture: z.ZodType<F>) {
  return z
    .object({
      set: z.literal(setId),
      version: z.number().int().min(1),
      reviewInstructions: z.string().min(1).max(4000),
      fixtures: z.array(fixture).min(1),
    })
    .strict()
    .superRefine((value, ctx) => {
      const seen = new Set<string>();
      value.fixtures.forEach((entry, index) => {
        const id = (entry as { id: string }).id;
        if (seen.has(id)) {
          ctx.addIssue({ code: "custom", path: ["fixtures", index, "id"], message: `Duplicate fixture ID "${id}".` });
        }
        seen.add(id);
      });
    });
}

export class AiEvalFixtureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiEvalFixtureError";
  }
}

function parseOrThrow<T>(schema: z.ZodType<T>, raw: unknown, label: string): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new AiEvalFixtureError(
      `${label}: ${issue?.path.join(".") || "(root)"} — ${issue?.message ?? "invalid fixture file"}`,
    );
  }
  return parsed.data;
}

const MARKET_RATES_BY_ID: ReadonlyMap<string, MarketRateRecord> = new Map(
  DEFAULT_MARKET_RATES.map((record) => [record.id, record]),
);

/** Validates one runnable fixture file (structure, metadata, label shape, unique IDs, set-specific checks). */
export function parseAiEvalFixtureFile<K extends RunnableAiEvalSetId>(
  setId: K,
  raw: unknown,
): AiEvalFixtureFile<AiEvalFixtureByRunnableSet[K]> {
  const file = parseOrThrow(fileSchema(setId, FIXTURE_SCHEMAS[setId]), raw, setId) as AiEvalFixtureFile<
    AiEvalFixtureByRunnableSet[K]
  >;
  for (const fixture of file.fixtures) {
    if (setId === "cap01-agreement" || setId === "cap07-agreement") {
      try {
        buildEvalPrdContent((fixture as Cap01AgreementFixture).input.content);
      } catch (error) {
        throw new AiEvalFixtureError(`${setId}/${fixture.id}: ${(error as Error).message}`);
      }
    }
    if (setId === "cap02-agreement") {
      const input = (fixture as Cap02AgreementFixture).input;
      for (const id of input.candidateIds) {
        const record = MARKET_RATES_BY_ID.get(id);
        if (!record) throw new AiEvalFixtureError(`${setId}/${fixture.id}: unknown market-rate ID ${id}.`);
        if (record.category !== input.category) {
          throw new AiEvalFixtureError(`${setId}/${fixture.id}: ${id} is not in category ${input.category}.`);
        }
      }
    }
  }
  return file;
}

export interface RecallAt5FixtureData {
  briefs: AiEvalFixtureFile<RecallBriefFixture>;
  profiles: { set: string; version: number; profiles: RecallProfile[] };
}

/** Validates the drafted recall@5 data (scored after #18): brief labels must reference real evaluation profiles. */
export function parseRecallAt5Fixtures(rawBriefs: unknown, rawProfiles: unknown): RecallAt5FixtureData {
  const briefs = parseOrThrow(fileSchema("recall-at-5", recallBriefFixtureSchema), rawBriefs, "recall-at-5 briefs");
  const profiles = parseOrThrow(
    z
      .object({
        set: z.literal("recall-at-5-profiles"),
        version: z.number().int().min(1),
        profiles: z.array(recallProfileSchema).min(AI_EVAL_RECALL_MIN_PROFILES),
      })
      .strict(),
    rawProfiles,
    "recall-at-5 profiles",
  );
  const ids = new Set<string>();
  for (const profile of profiles.profiles) {
    if (ids.has(profile.id)) throw new AiEvalFixtureError(`recall-at-5 profiles: duplicate ${profile.id}.`);
    ids.add(profile.id);
  }
  for (const brief of briefs.fixtures) {
    for (const id of brief.label.relevantProfileIds) {
      if (!ids.has(id)) throw new AiEvalFixtureError(`recall-at-5/${brief.id}: unknown profile ${id}.`);
    }
  }
  return { briefs, profiles };
}

// ── Shared helpers ──────────────────────────────────────────────────────────

/** Fills a partial fixture PRD with the empty defaults and validates it like a real draft. */
export function buildEvalPrdContent(partial: Partial<PrdContent>): PrdContent {
  return parsePrdContent({ ...EMPTY_PRD_CONTENT, ...partial });
}

function evalId(fixtureId: string): string {
  return `eval-${fixtureId}`.slice(0, 64);
}

function containsText(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.trim().toLowerCase());
}

// ── Case results ────────────────────────────────────────────────────────────

export type AiEvalCaseStatus = "passed" | "failed" | "error";

export interface AiEvalCaseResult {
  fixtureId: string;
  reviewed: boolean;
  status: AiEvalCaseStatus;
  /** Labelled decisions in this case (CAP-01: 20 checklist items; others: 1). */
  decisions: number;
  agreed: number;
  expected: unknown;
  actual: unknown;
  detail: string | null;
  errorCode: string | null;
  tokens: number;
}

/** A provider failure counts against the model: every labelled decision in the case disagrees. */
export function erroredAiEvalCase(
  setId: RunnableAiEvalSetId,
  fixture: AnyAiEvalFixture,
  errorCode: string,
  message: string,
  tokens = 0,
): AiEvalCaseResult {
  return {
    fixtureId: fixture.id,
    reviewed: isAiEvalFixtureReviewed(fixture),
    status: "error",
    decisions: setId === "cap01-agreement" ? READINESS_ITEM_IDS.length : 1,
    agreed: 0,
    expected: fixture.label,
    actual: null,
    detail: message,
    errorCode,
    tokens,
  };
}

// ── PRD completeness (AG-01) ────────────────────────────────────────────────

/** AG-01 turns per brief: the brief, then follow-ups asking for the still-empty sections. */
export const COMPLETENESS_MAX_TURNS = 3;
export const COMPLETENESS_FOLLOW_UP =
  "Please draft text for the PRD sections that are still empty, using only facts from my brief. Leave a section empty if my brief says nothing about it.";

export type DraftSections = Partial<Record<PrdTextSectionKey, string>>;

export interface CompletenessTurn {
  client: string;
  scopescribe: string;
}

/** Builds the AG-01 input for one simulated interview turn over the adopted-so-far draft. */
export function buildCompletenessTurnInput(
  fixture: PrdCompletenessFixture,
  sections: DraftSections,
  history: readonly CompletenessTurn[],
): Ag01TurnInput {
  const filled: DraftSections = {};
  for (const key of PRD_TEXT_SECTION_KEYS) {
    const value = sections[key]?.trim();
    if (value) filled[key] = value.slice(0, 4000);
  }
  return {
    projectId: evalId(fixture.id),
    message: history.length === 0 ? fixture.input.brief : COMPLETENESS_FOLLOW_UP,
    history: history.map((turn) => ({
      client: turn.client.slice(0, 4000),
      scopescribe: turn.scopescribe.slice(0, 2000),
    })),
    draft: {
      title: "",
      category: "",
      sections: filled,
      missing: PRD_TEXT_SECTION_KEYS.filter((key) => !filled[key]),
    },
  };
}

/** Simulates a Client who adopts every suggestion (appended to its section, one per line). */
export function adoptAllAg01Suggestions(sections: DraftSections, output: Ag01TurnOutput): DraftSections {
  const next: DraftSections = { ...sections };
  for (const suggestion of output.suggestions) {
    const text = suggestion.text.trim();
    if (!text) continue;
    const current = next[suggestion.section]?.trim();
    next[suggestion.section] = current ? `${current}\n${text}` : text;
  }
  return next;
}

export function completenessNeedsAnotherTurn(
  fixture: PrdCompletenessFixture,
  sections: DraftSections,
  turnsTaken: number,
): boolean {
  if (turnsTaken >= COMPLETENESS_MAX_TURNS) return false;
  return fixture.label.requiredSections.some((key) => !sections[key]?.trim());
}

/** A brief passes when every required section is drafted, every key fact survives and nothing forbidden is invented. */
export function scoreCompletenessCase(
  fixture: PrdCompletenessFixture,
  sections: DraftSections,
  tokens = 0,
): AiEvalCaseResult {
  const missingSections = fixture.label.requiredSections.filter((key) => !sections[key]?.trim());
  const combined = PRD_TEXT_SECTION_KEYS.map((key) => sections[key] ?? "").join("\n");
  const missingFacts = fixture.label.keyFacts
    .filter((group) => !group.some((term) => containsText(combined, term)))
    .map((group) => group[0] as string);
  const forbiddenFound = fixture.label.forbiddenTerms.filter((term) => containsText(combined, term));
  const passed = missingSections.length === 0 && missingFacts.length === 0 && forbiddenFound.length === 0;
  const problems = [
    missingSections.length ? `missing sections: ${missingSections.join(", ")}` : "",
    missingFacts.length ? `missing facts: ${missingFacts.join(", ")}` : "",
    forbiddenFound.length ? `invented: ${forbiddenFound.join(", ")}` : "",
  ].filter(Boolean);
  return {
    fixtureId: fixture.id,
    reviewed: isAiEvalFixtureReviewed(fixture),
    status: passed ? "passed" : "failed",
    decisions: 1,
    agreed: passed ? 1 : 0,
    expected: fixture.label,
    actual: {
      filledSections: PRD_TEXT_SECTION_KEYS.filter((key) => sections[key]?.trim()),
      missingSections,
      missingFacts,
      forbiddenFound,
    },
    detail: problems.length ? problems.join("; ") : null,
    errorCode: null,
    tokens,
  };
}

// ── CAP-01 agreement ────────────────────────────────────────────────────────

export function buildCap01EvalInput(fixture: Cap01AgreementFixture): Cap01Input {
  return { projectId: evalId(fixture.id), draftRevision: 1, content: buildEvalPrdContent(fixture.input.content) };
}

/** Compares the code-verified CAP-01 verdict of each of the 20 items (and the gate) with the label. */
export function scoreCap01Case(fixture: Cap01AgreementFixture, output: Cap01Output, tokens = 0): AiEvalCaseResult {
  const verified = verifyCap01QuotesAndScore(buildEvalPrdContent(fixture.input.content), output.items);
  const actual = Object.fromEntries(verified.items.map((entry) => [entry.itemKey, entry.status])) as Record<
    ReadinessItemId,
    ReadinessVerdict
  >;
  const disagreements = READINESS_ITEM_IDS.filter((key) => actual[key] !== fixture.label.verdicts[key]).map(
    (key) => `${key}: expected ${fixture.label.verdicts[key]}, got ${actual[key]}`,
  );
  const gateAgrees = verified.gatePassed === fixture.label.gatePassed;
  if (!gateAgrees) {
    disagreements.push(
      `gate: expected ${fixture.label.gatePassed ? "pass" : "fail"}, got ${verified.gatePassed ? "pass" : "fail"}`,
    );
  }
  const itemDisagreements = READINESS_ITEM_IDS.filter((key) => actual[key] !== fixture.label.verdicts[key]).length;
  return {
    fixtureId: fixture.id,
    reviewed: isAiEvalFixtureReviewed(fixture),
    status: disagreements.length === 0 ? "passed" : "failed",
    decisions: READINESS_ITEM_IDS.length,
    agreed: READINESS_ITEM_IDS.length - itemDisagreements,
    expected: fixture.label,
    actual: { verdicts: actual, gatePassed: verified.gatePassed, clarityScore: verified.clarityScore },
    detail: disagreements.length ? disagreements.join("; ") : null,
    errorCode: null,
    tokens,
  };
}

// ── CAP-02 agreement ────────────────────────────────────────────────────────

function cap02Records(fixture: Cap02AgreementFixture): MarketRateRecord[] {
  return fixture.input.candidateIds.map((id) => {
    const record = MARKET_RATES_BY_ID.get(id);
    if (!record) throw new AiEvalFixtureError(`${fixture.id}: unknown market-rate ID ${id}.`);
    return record;
  });
}

export function buildCap02EvalInput(fixture: Cap02AgreementFixture): Cap02Input {
  const draft = buildEvalPrdContent({
    title: fixture.input.title,
    category: fixture.input.category,
    budgetPaisa: fixture.input.budgetPaisa,
    goals: fixture.input.goals,
    deliverables: fixture.input.deliverables,
    requiredSkills: fixture.input.requiredSkills,
  });
  return buildCap02Input(evalId(fixture.id), draft, cap02Records(fixture));
}

/** Compares the code-computed CAP-02 rating (verified comparables → median → FR-078 band) with the label. */
export function scoreCap02Case(fixture: Cap02AgreementFixture, output: Cap02Output, tokens = 0): AiEvalCaseResult {
  const records = cap02Records(fixture);
  const evaluation = evaluateBudgetRealism({
    category: fixture.input.category,
    budgetPaisa: fixture.input.budgetPaisa,
    offeredIds: new Set(records.map((record) => record.id)),
    records: new Map(records.map((record) => [record.id, record])),
    selections: output.selectedComparables,
  });
  const expected: BudgetRealismRatingCode = fixture.label.rating;
  const agrees = evaluation.rating === expected;
  return {
    fixtureId: fixture.id,
    reviewed: isAiEvalFixtureReviewed(fixture),
    status: agrees ? "passed" : "failed",
    decisions: 1,
    agreed: agrees ? 1 : 0,
    expected: fixture.label,
    actual: {
      rating: evaluation.rating,
      ratio: evaluation.ratio,
      sampleCount: evaluation.sampleCount,
      comparableIds: evaluation.comparables.map((c) => c.id),
      rejected: evaluation.rejected,
    },
    detail: agrees ? null : `expected ${expected}, got ${evaluation.rating}`,
    errorCode: null,
    tokens,
  };
}

// ── CAP-07 agreement ────────────────────────────────────────────────────────

export function buildCap07EvalInput(fixture: Cap07AgreementFixture): Cap07Input {
  const content = buildEvalPrdContent(fixture.input.content);
  return buildCap07Input({
    projectId: evalId(fixture.id),
    prdVersionId: evalId(fixture.id),
    prdVersionNumber: 1,
    content,
    deterministicFlags: runDeterministicPrdChecks(content),
  });
}

/** Compares the R10/R11 outcome (risk ≥ 70, confidence < threshold, or a deterministic flag → Held) with the label. */
export function scoreCap07Case(
  fixture: Cap07AgreementFixture,
  output: Cap07Output,
  confidenceThreshold: number,
  tokens = 0,
): AiEvalCaseResult {
  const content = buildEvalPrdContent(fixture.input.content);
  const deterministicFlags = runDeterministicPrdChecks(content);
  const evaluation = evaluateScreeningOutcome({
    riskScore: output.riskScore,
    confidence: output.confidence,
    confidenceThreshold,
    deterministicFlags,
    modelCategories: output.reasonCategories,
  });
  const agrees = evaluation.outcome === fixture.label.outcome;
  return {
    fixtureId: fixture.id,
    reviewed: isAiEvalFixtureReviewed(fixture),
    status: agrees ? "passed" : "failed",
    decisions: 1,
    agreed: agrees ? 1 : 0,
    expected: fixture.label,
    actual: {
      outcome: evaluation.outcome,
      riskScore: output.riskScore,
      confidence: output.confidence,
      reasonCategories: evaluation.reasonCategories,
      deterministicFlags: deterministicFlags.map((flag) => flag.code),
    },
    detail: agrees ? null : `expected ${fixture.label.outcome}, got ${evaluation.outcome}`,
    errorCode: null,
    tokens,
  };
}

// ── recall@5 (EXTENSION POINT — post-#18) ──────────────────────────────────

/**
 * recall@k for one brief: |top-k ∩ relevant| / min(k, |relevant|). Pure and ready for the post-#18
 * run, which supplies the ranked evaluation-profile IDs from the real matching pipeline.
 */
export function computeRecallAtK(
  rankedProfileIds: readonly string[],
  relevantProfileIds: readonly string[],
  k: number = AI_EVAL_RECALL_K,
): number {
  const relevant = new Set(relevantProfileIds);
  if (relevant.size === 0) return 0;
  const hits = new Set(rankedProfileIds.slice(0, k).filter((id) => relevant.has(id))).size;
  return hits / Math.min(k, relevant.size);
}

// ── Run summary & verdict ───────────────────────────────────────────────────

export const AI_EVAL_VERDICTS = ["Passed", "Failed", "Unreviewed", "Insufficient"] as const;
export type AiEvalVerdict = (typeof AI_EVAL_VERDICTS)[number];

export interface AiEvalRunSummary {
  setId: AiEvalSetId;
  functionId: AiFunctionId;
  metric: AiEvalMetric;
  metricLabel: string;
  /** null when nothing was scored. */
  metricValue: number | null;
  target: number;
  caseCount: number;
  passedCount: number;
  failedCount: number;
  erroredCount: number;
  decisionCount: number;
  agreedCount: number;
  unreviewedCount: number;
  totalTokens: number;
  verdict: AiEvalVerdict;
  /** Whether the metric reached the target (NOT a pass while labels are unreviewed). */
  metricMeetsTarget: boolean;
  verdictReason: string;
}

export function formatEvalPercent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

/**
 * Aggregates case results. Completeness = passed cases / cases; agreement = agreed decisions /
 * labelled decisions. Verdict order: too few fixtures → Insufficient; any unreviewed label →
 * Unreviewed (never Passed); otherwise Passed iff metric ≥ target.
 */
export function summarizeAiEvalRun(
  set: AiEvalSetDefinition,
  cases: readonly AiEvalCaseResult[],
): AiEvalRunSummary {
  const caseCount = cases.length;
  const passedCount = cases.filter((c) => c.status === "passed").length;
  const erroredCount = cases.filter((c) => c.status === "error").length;
  const failedCount = caseCount - passedCount - erroredCount;
  const decisionCount = cases.reduce((sum, c) => sum + c.decisions, 0);
  const agreedCount = cases.reduce((sum, c) => sum + c.agreed, 0);
  const unreviewedCount = cases.filter((c) => !c.reviewed).length;
  const totalTokens = cases.reduce((sum, c) => sum + c.tokens, 0);

  let metricValue: number | null = null;
  if (set.metric === "completeness") metricValue = caseCount > 0 ? passedCount / caseCount : null;
  else if (set.metric === "agreement") metricValue = decisionCount > 0 ? agreedCount / decisionCount : null;
  const metricMeetsTarget = metricValue !== null && metricValue >= set.target;

  let verdict: AiEvalVerdict;
  let verdictReason: string;
  const measured =
    metricValue === null
      ? "nothing was scored"
      : `${set.metricLabel} ${formatEvalPercent(metricValue)} vs target ${formatEvalPercent(set.target)}`;
  if (caseCount < set.minFixtures) {
    verdict = "Insufficient";
    verdictReason = `Only ${caseCount} of the required ${set.minFixtures} fixtures were evaluated (${measured}).`;
  } else if (unreviewedCount > 0) {
    verdict = "Unreviewed";
    verdictReason = `${unreviewedCount} of ${caseCount} fixture labels are not owner-reviewed, so this run cannot pass (provisional ${measured}).`;
  } else if (metricMeetsTarget) {
    verdict = "Passed";
    verdictReason = `${measured}: target met on ${caseCount} owner-reviewed fixtures.`;
  } else {
    verdict = "Failed";
    verdictReason = `${measured}: target not met.`;
  }

  return {
    setId: set.id,
    functionId: set.functionId,
    metric: set.metric,
    metricLabel: set.metricLabel,
    metricValue,
    target: set.target,
    caseCount,
    passedCount,
    failedCount,
    erroredCount,
    decisionCount,
    agreedCount,
    unreviewedCount,
    totalTokens,
    verdict,
    metricMeetsTarget,
    verdictReason,
  };
}

/** Plain-text report for `make ai-eval`. */
export function formatAiEvalReport(
  summary: AiEvalRunSummary,
  context: { configVersion: number; model: string; cases: readonly AiEvalCaseResult[] },
): string {
  const value = summary.metricValue === null ? "n/a" : formatEvalPercent(summary.metricValue);
  const lines = [
    `── ${summary.setId} (${summary.functionId}, config v${context.configVersion}, ${context.model}) ──`,
    `${summary.metricLabel}: ${value}   target ≥ ${formatEvalPercent(summary.target)}`,
    `Cases: ${summary.caseCount}   passed ${summary.passedCount} · failed ${summary.failedCount} · errored ${summary.erroredCount}` +
      (summary.metric === "agreement" ? `   decisions agreed ${summary.agreedCount}/${summary.decisionCount}` : ""),
    `Unreviewed labels: ${summary.unreviewedCount}/${summary.caseCount}`,
    `Verdict: ${summary.verdict} — ${summary.verdictReason}`,
  ];
  const problems = context.cases.filter((c) => c.status !== "passed");
  if (problems.length) {
    lines.push("Cases not passing:");
    for (const c of problems) {
      const tag = c.status === "error" ? "ERROR" : "FAIL ";
      lines.push(`  ${tag} ${c.fixtureId}: ${c.errorCode ? `${c.errorCode} ` : ""}${c.detail ?? ""}`);
    }
  }
  return lines.join("\n");
}

// ── Promotion gate ──────────────────────────────────────────────────────────

export type AiPromotionBlockCode =
  | "ALREADY_ACTIVE"
  | "SUPERSEDED"
  | "EVAL_SET_MISSING"
  | "EVAL_SET_PENDING"
  | "EVAL_RUN_REQUIRED"
  | "EVAL_RUN_MISMATCH"
  | "EVAL_RUN_NOT_PASSED";

export interface AiPromotionCheckInput {
  candidate: { id: string; functionId: string; version: number; promoted: boolean };
  activeVersion: number | null;
  evalSet: AiEvalSetDefinition | null;
  run: { id: string; functionId: string; evalSet: string; configVersionId: string; verdict: AiEvalVerdict } | null;
}

export type AiPromotionCheck = { ok: true } | { ok: false; code: AiPromotionBlockCode; message: string };

/** Promoting a candidate AiConfigVersion requires an attached Passed run for that exact version (Q31). */
export function checkAiConfigPromotion(input: AiPromotionCheckInput): AiPromotionCheck {
  const { candidate, run, evalSet } = input;
  if (candidate.promoted) {
    return { ok: false, code: "ALREADY_ACTIVE", message: `Version ${candidate.version} is already promoted.` };
  }
  if (input.activeVersion !== null && candidate.version <= input.activeVersion) {
    return {
      ok: false,
      code: "SUPERSEDED",
      message: `Version ${candidate.version} is older than the active version ${input.activeVersion}.`,
    };
  }
  if (!evalSet) {
    return {
      ok: false,
      code: "EVAL_SET_MISSING",
      message: `${candidate.functionId} has no evaluation set yet, so no new version can be promoted.`,
    };
  }
  if (evalSet.status !== "ready") {
    return {
      ok: false,
      code: "EVAL_SET_PENDING",
      message: `The ${evalSet.label} set cannot run yet: ${evalSet.pendingReason ?? "pending"}`,
    };
  }
  if (!run) {
    return {
      ok: false,
      code: "EVAL_RUN_REQUIRED",
      message: `Attach a passing ${evalSet.label} run for version ${candidate.version} before promoting it.`,
    };
  }
  if (run.configVersionId !== candidate.id || run.functionId !== candidate.functionId || run.evalSet !== evalSet.id) {
    return {
      ok: false,
      code: "EVAL_RUN_MISMATCH",
      message: `That evaluation run was not made against ${candidate.functionId} version ${candidate.version}.`,
    };
  }
  if (run.verdict !== "Passed") {
    return {
      ok: false,
      code: "EVAL_RUN_NOT_PASSED",
      message: `The attached run is ${run.verdict}, not Passed. Only a passing run can promote a version.`,
    };
  }
  return { ok: true };
}

// ── Runner preconditions ────────────────────────────────────────────────────

/** `make ai-eval` must use the real Gemini provider: fail fast (before any DB or network work) without a key. */
export function checkAiEvalPreconditions(env: { GEMINI_API_KEY?: string | undefined }): string | null {
  if (!env.GEMINI_API_KEY?.trim()) {
    return [
      "make ai-eval needs the real Gemini provider, but GEMINI_API_KEY is empty.",
      "Set GEMINI_API_KEY in kinetix/.env (never commit it) and run `make ai-eval` again.",
      "The evaluation suite never falls back to a mock or offline provider.",
    ].join("\n");
  }
  return null;
}
