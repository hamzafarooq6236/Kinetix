import { z } from "zod";
import {
  type PrdContent,
  type PrdTextSectionKey,
  checkMilestonePlan,
  formatPkr,
  prdContentSchema,
} from "./scoping";

/**
 * CAP-01 20-item PRD scope clarity & readiness rules (Module 2, Ticket #14).
 * Pure browser-safe functions only: zero Prisma, zero network, zero `node:*`, zero `process.env`.
 *
 * The model judges each of the 20 R06 checklist items (`clear` / `ambiguous` / `missing`) with a
 * reason and an exact verbatim quote from the ADOPTED PRD content. Code then enforces reality:
 *  - empty adopted fields are `missing`, whatever the model returned;
 *  - any `clear` / `ambiguous` verdict whose quote is missing or not found verbatim in the adopted
 *    PRD content is downgraded to `missing` (`rejectedQuote` is preserved for inspection);
 *  - structural defects (unbalanced paisa milestone sum, date after deadline, milestone missing
 *    acceptance criteria) cap the item at `ambiguous`; code never upgrades a verdict;
 *  - clarityScore = Math.round(Σ(clear: 1, ambiguous: 0.5, missing: 0) * 5) (0–100);
 *  - publication gate passes iff `pending === 0`, `clearCount >= 16`, AND all 14 core items are `clear`.
 */

export const READINESS_VERDICTS = ["clear", "ambiguous", "missing"] as const;
export type ReadinessVerdict = (typeof READINESS_VERDICTS)[number];
export type ReadinessItemStatus = ReadinessVerdict | "pending";

export const READINESS_ITEM_COUNT = 20;
export const READINESS_GATE_MIN_CLEAR = 16;
export const READINESS_POINTS_PER_ITEM = 5;
export const READINESS_CREEP_POINTS_PER_FLAG = 2.5;
export const READINESS_CREEP_MAX_SCORE = 10;

export const READINESS_VERDICT_WEIGHT: Readonly<Record<ReadinessVerdict, number>> = {
  clear: 1,
  ambiguous: 0.5,
  missing: 0,
};

export const READINESS_ITEM_IDS = [
  "title",
  "category",
  "goals",
  "budget",
  "deadline",
  "deliverables",
  "requiredSkills",
  "milestones",
  "milestoneAcceptance",
  "revisionAllowance",
  "outOfScope",
  "constraints",
  "targetUsers",
  "successCriteria",
  "technicalEnvironment",
  "references",
  "dependencies",
  "assumptions",
  "communication",
  "startWindow",
] as const;

export type ReadinessItemId = (typeof READINESS_ITEM_IDS)[number];

export interface ReadinessItemDefinition {
  itemKey: ReadinessItemId;
  /** R06 checklist number, 1–20. */
  number: number;
  label: string;
  core: boolean;
  /** DOM element ID on the ScopeScribe Canvas to scroll to / focus. */
  canvasElementId: string;
  /** Matching free-text PrdContent key when a suggested rewrite can populate a text section. */
  textFieldKey: PrdTextSectionKey | null;
  /** What a clear answer looks like (sent to CAP-01 in the prompt). */
  guidance: string;
  /** Fallback suggested rewrite when a core scope-boundary item is missing. */
  defaultRewrite: string;
}

function item(
  itemKey: ReadinessItemId,
  number: number,
  label: string,
  core: boolean,
  canvasElementId: string,
  textFieldKey: PrdTextSectionKey | null,
  guidance: string,
  defaultRewrite: string,
): ReadinessItemDefinition {
  return {
    itemKey,
    number,
    label,
    core,
    canvasElementId,
    textFieldKey,
    guidance,
    defaultRewrite,
  };
}

/** The 20 R06 checklist items: items 1–14 are core (required clear), 15–20 are optional. */
export const READINESS_ITEMS: readonly ReadinessItemDefinition[] = [
  item(
    "title",
    1,
    "Project title",
    true,
    "prd-title",
    null,
    "A specific name for the work, not a placeholder.",
    "Give the project a concrete title stating what is being built and for whom.",
  ),
  item(
    "category",
    2,
    "Work category",
    true,
    "prd-category",
    null,
    "A supported work category matching the work.",
    "Select the primary work category that matches the main deliverable.",
  ),
  item(
    "goals",
    3,
    "Goals and problem to solve",
    true,
    "prd-goals",
    "goals",
    "The concrete problem to solve and the measurable outcome the Client wants.",
    "State the business problem being solved and the measurable outcome expected on delivery.",
  ),
  item(
    "budget",
    4,
    "Budget (PKR)",
    true,
    "prd-budget",
    null,
    "A positive PKR budget.",
    "Enter a fixed total project budget in PKR.",
  ),
  item(
    "deadline",
    5,
    "Delivery deadline",
    true,
    "prd-deadline",
    null,
    "A concrete delivery date.",
    "Set the final delivery calendar date (YYYY-MM-DD).",
  ),
  item(
    "deliverables",
    6,
    "Named deliverables",
    true,
    "prd-deliverables",
    "deliverables",
    "Concrete, named outputs rather than open-ended scope.",
    "List each concrete deliverable on its own line (e.g., web app, admin dashboard, deployment runbook).",
  ),
  item(
    "requiredSkills",
    7,
    "Required skills",
    true,
    "prd-skills",
    null,
    "Named technical or domain skills a Freelancer needs.",
    "List the specific technical or domain skills required to deliver the work.",
  ),
  item(
    "milestones",
    8,
    "Milestones with amounts and dates",
    true,
    "canvas-budget",
    null,
    "Named milestones whose PKR amounts sum exactly to the budget and whose dates are on or before the deadline.",
    "Break the work into named milestones with PKR amounts summing exactly to the budget and dates on or before the deadline.",
  ),
  item(
    "milestoneAcceptance",
    9,
    "Acceptance criteria per milestone",
    true,
    "canvas-budget",
    null,
    "Observable pass conditions for every milestone.",
    "Add an observable, testable pass condition to each milestone so sign-off is unambiguous.",
  ),
  item(
    "revisionAllowance",
    10,
    "Revisions per milestone",
    true,
    "prd-revisions",
    null,
    "A bounded integer number of revisions included per milestone.",
    "Specify an explicit revision allowance per milestone (e.g. 2 revisions per milestone) to prevent unbounded rework.",
  ),
  item(
    "outOfScope",
    11,
    "Out-of-scope items",
    true,
    "prd-outOfScope",
    "outOfScope",
    "What is explicitly excluded from this engagement; an explicit 'None' is acceptable.",
    "Explicitly list features, integrations, or ongoing maintenance that are excluded from this engagement.",
  ),
  item(
    "constraints",
    12,
    "Constraints",
    true,
    "prd-constraints",
    "constraints",
    "Technical, regulatory, platform, or operational limits the work must respect; an explicit 'None' is acceptable.",
    "State any platform, compliance, browser/device, or operational constraints the solution must satisfy.",
  ),
  item(
    "targetUsers",
    13,
    "Target users or beneficiaries",
    true,
    "prd-targetUsers",
    "targetUsers",
    "Who will use or benefit from the result.",
    "Name the primary user roles and approximate scale or context of use.",
  ),
  item(
    "successCriteria",
    14,
    "Overall success criteria",
    true,
    "prd-acceptanceCriteria",
    "acceptanceCriteria",
    "Observable conditions for accepting the completed project.",
    "Define measurable end-to-end pass conditions that confirm the complete project is ready for handover.",
  ),
  item(
    "technicalEnvironment",
    15,
    "Preferred technical environment",
    false,
    "prd-technicalEnvironment",
    "technicalEnvironment",
    "Platforms, languages, frameworks, or hosting preferences.",
    "Specify target platforms, languages, databases, or hosting environment if constrained.",
  ),
  item(
    "references",
    16,
    "Reference assets or links",
    false,
    "prd-references",
    "references",
    "Examples, designs, specs, or reference links to follow.",
    "Add reference links, sample files, or benchmark examples to clarify expectations.",
  ),
  item(
    "dependencies",
    17,
    "Dependencies and required access",
    false,
    "prd-dependencies",
    "dependencies",
    "Access, third-party accounts, systems, or people the work depends on.",
    "List staging credentials, APIs, or client inputs required before work can begin.",
  ),
  item(
    "assumptions",
    18,
    "Risks and assumptions",
    false,
    "prd-assumptions",
    "assumptions",
    "What is assumed and what risks could affect delivery.",
    "Document key assumptions and delivery risks agreed up front.",
  ),
  item(
    "communication",
    19,
    "Communication preferences",
    false,
    "prd-communication",
    "communication",
    "How and how often progress updates and sign-offs happen.",
    "State the preferred update cadence and sign-off channel.",
  ),
  item(
    "startWindow",
    20,
    "Preferred start window",
    false,
    "prd-startWindow",
    "startWindow",
    "When the work should begin.",
    "State the earliest and latest target start dates.",
  ),
];

export const READINESS_CORE_COUNT = READINESS_ITEMS.filter((def) => def.core).length;
export const READINESS_OPTIONAL_COUNT = READINESS_ITEMS.length - READINESS_CORE_COUNT;

const READINESS_ITEM_BY_KEY = new Map<ReadinessItemId, ReadinessItemDefinition>(
  READINESS_ITEMS.map((def) => [def.itemKey, def]),
);

/** Core scope-boundary items whose absence directly creates scope creep risk. */
const SCOPE_CREEP_BOUNDARY_KEYS = new Set<ReadinessItemId>([
  "deliverables",
  "milestones",
  "milestoneAcceptance",
  "revisionAllowance",
  "outOfScope",
  "constraints",
  "successCriteria",
]);

export function getReadinessItemDefinition(itemKey: ReadinessItemId): ReadinessItemDefinition {
  return READINESS_ITEM_BY_KEY.get(itemKey)!;
}

// ── Adopted content extraction ───────────────────────────────────────────

function revisionsText(value: number | null): string {
  if (value === null) return "";
  return `${value} ${value === 1 ? "revision" : "revisions"} per milestone`;
}

/**
 * Exact adopted text of one checklist item. This is both what CAP-01 reads and what its verbatim
 * quote must appear in, so unadopted chat suggestions can never count (R08).
 */
export function readinessItemText(itemKey: ReadinessItemId, content: PrdContent): string {
  switch (itemKey) {
    case "title":
      return content.title;
    case "category":
      return content.category;
    case "budget":
      return content.budgetPaisa !== null && content.budgetPaisa > 0 ? formatPkr(content.budgetPaisa) : "";
    case "deadline":
      return content.deadline ?? "";
    case "requiredSkills":
      return content.requiredSkills.join(", ");
    case "milestones":
      return content.milestones
        .map((milestone, index) => {
          const amount = milestone.amountPaisa === null ? "no amount" : formatPkr(milestone.amountPaisa);
          const due = milestone.dueDate ? `due ${milestone.dueDate}` : "no due date";
          return `M${index + 1} ${milestone.title || "Untitled"} · ${amount} · ${due}`;
        })
        .join("\n");
    case "milestoneAcceptance":
      return content.milestones
        .map((milestone, index) =>
          milestone.acceptanceCriteria.trim()
            ? `M${index + 1} ${milestone.title || "Untitled"}: ${milestone.acceptanceCriteria.replace(/\n+/g, " ")}`
            : "",
        )
        .filter(Boolean)
        .join("\n");
    case "revisionAllowance":
      return revisionsText(content.revisionAllowance);
    case "successCriteria":
      return content.acceptanceCriteria;
    default:
      return content[itemKey];
  }
}

export interface ReadinessItemContent {
  itemKey: ReadinessItemId;
  number: number;
  label: string;
  core: boolean;
  content: string;
}

export function buildReadinessItemContents(content: PrdContent): ReadinessItemContent[] {
  return READINESS_ITEMS.map((def) => ({
    itemKey: def.itemKey,
    number: def.number,
    label: def.label,
    core: def.core,
    content: readinessItemText(def.itemKey, content).trim(),
  }));
}

/** Canonical text representation of ONLY the Client's adopted PRD content. */
export function serializeAdoptedPrdText(content: PrdContent): string {
  return buildReadinessItemContents(content)
    .map((entry) => {
      const tier = entry.core ? "core" : "optional";
      const body = entry.content || "(empty)";
      return `[${entry.number}] ${entry.itemKey} (${tier} — ${entry.label}):\n${body}`;
    })
    .join("\n\n");
}

/** Prompt sent to CAP-01 for evaluating the 20 adopted PRD checklist items. */
export function buildCap01Prompt(content: PrdContent): string {
  const rubric = READINESS_ITEMS.map(
    (def) =>
      `${def.number}. ${def.itemKey} (${def.core ? "core" : "optional"} — ${def.label}): ${def.guidance}`,
  ).join("\n");

  return [
    "Evaluate the Client's ADOPTED PRD draft below against all 20 Kinetix PRD checklist items.",
    "Rules:",
    "- Return exactly 20 items, one for every itemKey listed below (no duplicates, no omissions).",
    "- Judge each item strictly from its ADOPTED content below. Never infer or invent missing facts.",
    "- For every `clear` or `ambiguous` verdict, `quote` MUST be copied verbatim from that item's adopted content.",
    "- If an item is `(empty)` or lacks usable detail, set `verdict` to `missing` and `quote` to an empty string.",
    "- For every `ambiguous` item, provide a concrete `suggestedRewrite` the Client can adopt to remove ambiguity.",
    "",
    "Checklist rubric:",
    rubric,
    "",
    "Adopted PRD draft:",
    serializeAdoptedPrdText(content),
  ].join("\n");
}

// ── Quote verification ───────────────────────────────────────────────────

/** Canonical form for quote matching: NFKC, straight quotes, plain dashes, collapsed whitespace, lower case. */
export function normalizeQuoteText(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function stripQuoteWrapping(value: string): string {
  return value
    .trim()
    .replace(/^(?:\.{3}|…|["'“”‘’])+/u, "")
    .replace(/(?:\.{3}|…|["'“”‘’])+$/u, "")
    .trim();
}

/**
 * True when `quote` appears verbatim (modulo whitespace, case, and typographic quotes/dashes) in `text`.
 * Quotes shorter than 3 characters only count when they match the entire item text (e.g. a 2-char title).
 */
export function quoteAppearsIn(quote: string, text: string): boolean {
  const needle = normalizeQuoteText(stripQuoteWrapping(quote));
  const haystack = normalizeQuoteText(text);
  if (!needle || !haystack) return false;
  if (needle.length < Math.min(3, haystack.length)) return false;
  return haystack.includes(needle);
}

// ── Structural (deterministic) checks ───────────────────────────────────

export type StructuralCheck =
  | { kind: "ok" }
  | { kind: "missing"; reason: string }
  | { kind: "cap"; reason: string; suggestion: string };

const EMPTY_REASON = "Not filled in on the adopted draft.";

/** Deterministic code checks that bound what CAP-01 may conclude about an item. */
export function checkReadinessItemStructure(
  itemKey: ReadinessItemId,
  content: PrdContent,
): StructuralCheck {
  if (!readinessItemText(itemKey, content).trim()) {
    if (itemKey === "milestoneAcceptance" && content.milestones.length > 0) {
      return { kind: "missing", reason: "No milestone has acceptance criteria yet." };
    }
    return { kind: "missing", reason: EMPTY_REASON };
  }
  if (itemKey === "milestones") {
    const plan = checkMilestonePlan(content);
    if (!plan.ok) {
      return {
        kind: "cap",
        reason: plan.issues.map((issue) => issue.message).join(" "),
        suggestion:
          "Give every milestone a title, PKR amount, and due date on or before the deadline, and make the amounts sum exactly to the budget.",
      };
    }
  }
  if (itemKey === "milestoneAcceptance") {
    const without = content.milestones
      .map((milestone, index) => (milestone.acceptanceCriteria.trim() ? null : `M${index + 1}`))
      .filter((label): label is string => label !== null);
    if (without.length > 0) {
      return {
        kind: "cap",
        reason: `${without.join(", ")} ${without.length === 1 ? "has" : "have"} no acceptance criteria.`,
        suggestion: `Add an observable pass condition to ${without.join(", ")}.`,
      };
    }
  }
  return { kind: "ok" };
}

// ── CAP-01 strict flat Zod schemas ───────────────────────────────────────

export const READINESS_REASON_MAX = 500;
export const READINESS_QUOTE_MAX = 600;
export const READINESS_REWRITE_MAX = 1200;

export const cap01InputSchema = z
  .object({
    projectId: z.string().min(1).max(64),
    draftRevision: z.number().int().min(0),
    prdVersionId: z.string().min(1).max(64).nullable().optional(),
    content: prdContentSchema,
  })
  .strict();

export const cap01FindingSchema = z
  .object({
    itemKey: z.enum(READINESS_ITEM_IDS).describe("Checklist item key."),
    verdict: z.enum(READINESS_VERDICTS).describe("clear, ambiguous, or missing."),
    reason: z
      .string()
      .min(1)
      .max(READINESS_REASON_MAX)
      .describe("One short sentence explaining the verdict."),
    quote: z
      .string()
      .max(READINESS_QUOTE_MAX)
      .describe("Exact verbatim quote copied from this item's adopted PRD content; empty string when missing."),
    suggestedRewrite: z
      .string()
      .max(READINESS_REWRITE_MAX)
      .nullable()
      .optional()
      .describe("For ambiguous items: a clearer rewrite the Client could adopt. Otherwise null."),
  })
  .strict();

export const cap01OutputSchema = z
  .object({
    items: z.array(cap01FindingSchema).length(READINESS_ITEM_COUNT),
    confidence: z.number().min(0).max(1).describe("Overall confidence in these verdicts, 0 to 1."),
  })
  .strict()
  .superRefine((value, ctx) => {
    const seen = new Set<ReadinessItemId>();
    value.items.forEach((finding, index) => {
      if (seen.has(finding.itemKey)) {
        ctx.addIssue({
          code: "custom",
          path: ["items", index, "itemKey"],
          message: `Duplicate checklist item "${finding.itemKey}".`,
        });
      }
      seen.add(finding.itemKey);

      if (finding.verdict === "ambiguous" && !finding.suggestedRewrite?.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["items", index, "suggestedRewrite"],
          message: "Ambiguous items need a suggested rewrite.",
        });
      }
    });
  });

export type Cap01Input = z.infer<typeof cap01InputSchema>;
export type Cap01Finding = z.infer<typeof cap01FindingSchema>;
export type Cap01Output = z.infer<typeof cap01OutputSchema>;

// ── Verification, scoring, gate & scope creep flags ──────────────────────

export type ReadinessDecidedBy = "ai" | "rule" | null;

export interface ReadinessItemResult {
  itemKey: ReadinessItemId;
  number: number;
  label: string;
  core: boolean;
  status: ReadinessItemStatus;
  decidedBy: ReadinessDecidedBy;
  reason: string | null;
  /** Verified verbatim quote from the adopted draft (null unless quote verification passed). */
  quote: string | null;
  /** The model's quote when it could NOT be found verbatim in the adopted draft. */
  rejectedQuote: string | null;
  suggestedRewrite: string | null;
}

export interface ScopeCreepFlag {
  itemKey: ReadinessItemId;
  label: string;
  severity: "ambiguous" | "missing";
  reason: string;
  quote: string | null;
  suggestedRewrite: string;
}

export interface ReadinessCounts {
  clear: number;
  ambiguous: number;
  missing: number;
  pending: number;
}

export type ReadinessGateBlocker = "CHECK_PENDING" | "TOO_FEW_CLEAR" | "CORE_INCOMPLETE";

export interface ReadinessFailingCoreItem {
  itemKey: ReadinessItemId;
  label: string;
  status: Exclude<ReadinessItemStatus, "clear">;
}

export interface ReadinessGate {
  gatePassed: boolean;
  clearCount: number;
  requiredClear: number;
  coreClearCount: number;
  coreTotal: number;
  failingCoreItems: ReadinessFailingCoreItem[];
  coreMissing: string[];
  blockers: ReadinessGateBlocker[];
  message: string;
}

export interface VerifiedCap01Result {
  items: ReadinessItemResult[];
  counts: ReadinessCounts;
  clarityScore: number;
  clearCount: number;
  coreClearCount: number;
  coreTotal: number;
  gatePassed: boolean;
  failingCoreItems: ReadinessFailingCoreItem[];
  gate: ReadinessGate;
  creepFlags: ScopeCreepFlag[];
  creepRiskScore: number;
}

function baseResult(def: ReadinessItemDefinition): ReadinessItemResult {
  return {
    itemKey: def.itemKey,
    number: def.number,
    label: def.label,
    core: def.core,
    status: "pending",
    decidedBy: null,
    reason: null,
    quote: null,
    rejectedQuote: null,
    suggestedRewrite: null,
  };
}

/**
 * Readiness without a completed CAP-01 result (unchecked, running, or failed): empty fields are
 * deterministically `missing`; filled fields remain `pending`. No score is ever fabricated (Q32).
 */
export function pendingReadinessItems(content: PrdContent): ReadinessItemResult[] {
  return READINESS_ITEMS.map((def) => {
    const structure = checkReadinessItemStructure(def.itemKey, content);
    if (structure.kind === "missing") {
      return { ...baseResult(def), status: "missing", decidedBy: "rule", reason: structure.reason };
    }
    return baseResult(def);
  });
}

export function countReadiness(items: readonly Pick<ReadinessItemResult, "status">[]): ReadinessCounts {
  const counts: ReadinessCounts = { clear: 0, ambiguous: 0, missing: 0, pending: 0 };
  for (const entry of items) counts[entry.status] += 1;
  return counts;
}

/**
 * Clarity score 0–100 = Math.round(Σ(clear: 1, ambiguous: 0.5, missing: 0) × 5).
 * Returns null while any item is pending so a score is never fabricated from an incomplete check.
 */
export function computeClarityScore(
  items: readonly Pick<ReadinessItemResult, "status">[],
): number | null {
  let points = 0;
  for (const entry of items) {
    if (entry.status === "pending") return null;
    points += READINESS_VERDICT_WEIGHT[entry.status];
  }
  return Math.round(points * READINESS_POINTS_PER_ITEM);
}

/** Scope creep risk (0–10): min(10, 2.5 × flagCount) per domain-invariants.md. */
export function computeCreepRiskScore(flagCount: number): number {
  return Math.min(READINESS_CREEP_MAX_SCORE, Math.max(0, flagCount) * READINESS_CREEP_POINTS_PER_FLAG);
}

/**
 * Builds ambiguity and scope-creep flags with suggested rewrites from verified readiness items:
 * - every `ambiguous` item (core or optional);
 * - any `missing` core scope-boundary item (deliverables, milestones, milestoneAcceptance,
 *   revisionAllowance, outOfScope, constraints, successCriteria).
 */
export function buildScopeCreepFlags(items: readonly ReadinessItemResult[]): ScopeCreepFlag[] {
  const flags: ScopeCreepFlag[] = [];
  for (const entry of items) {
    const def = getReadinessItemDefinition(entry.itemKey);
    if (entry.status === "ambiguous") {
      flags.push({
        itemKey: entry.itemKey,
        label: entry.label,
        severity: "ambiguous",
        reason: entry.reason ?? `${entry.label} needs clearer wording.`,
        quote: entry.quote,
        suggestedRewrite: entry.suggestedRewrite?.trim() || def.defaultRewrite,
      });
    } else if (entry.status === "missing" && SCOPE_CREEP_BOUNDARY_KEYS.has(entry.itemKey)) {
      flags.push({
        itemKey: entry.itemKey,
        label: entry.label,
        severity: "missing",
        reason: entry.reason ?? `${entry.label} is missing from the adopted draft.`,
        quote: null,
        suggestedRewrite: entry.suggestedRewrite?.trim() || def.defaultRewrite,
      });
    }
  }
  return flags;
}

/**
 * Publication readiness gate: passes iff every item is judged (no pending check),
 * at least 16 of 20 items are `clear`, AND all 14 core items are `clear`.
 */
export function evaluateReadinessGate(
  items: readonly Pick<ReadinessItemResult, "itemKey" | "status" | "core" | "label">[],
): ReadinessGate {
  const counts = countReadiness(items);
  const core = items.filter((entry) => entry.core);
  const coreClearCount = core.filter((entry) => entry.status === "clear").length;
  const failingCoreItems: ReadinessFailingCoreItem[] = core
    .filter(
      (entry): entry is Pick<ReadinessItemResult, "itemKey" | "core" | "label"> & {
        status: Exclude<ReadinessItemStatus, "clear">;
      } => entry.status !== "clear",
    )
    .map((entry) => ({
      itemKey: entry.itemKey,
      label: entry.label,
      status: entry.status,
    }));
  const coreMissing = failingCoreItems
    .filter((entry) => entry.status === "missing")
    .map((entry) => entry.label);

  const blockers: ReadinessGateBlocker[] = [];
  if (counts.pending > 0) blockers.push("CHECK_PENDING");
  if (counts.clear < READINESS_GATE_MIN_CLEAR) blockers.push("TOO_FEW_CLEAR");
  if (coreClearCount < core.length) blockers.push("CORE_INCOMPLETE");

  let message: string;
  if (blockers.length === 0) {
    message = `${counts.clear}/${items.length} items clear (${coreClearCount}/${core.length} core). Ready for publication.`;
  } else if (blockers.includes("CHECK_PENDING")) {
    message = "CAP-01 clarity check is pending; publication stays blocked.";
  } else if (blockers.includes("CORE_INCOMPLETE")) {
    const names = failingCoreItems.map((entry) => entry.label).join(", ");
    message = `${coreClearCount}/${core.length} core items clear. Resolve core ${failingCoreItems.length === 1 ? "item" : "items"}: ${names}.`;
  } else {
    const needed = READINESS_GATE_MIN_CLEAR - counts.clear;
    message = `${counts.clear}/${items.length} items clear. ${needed} more ${needed === 1 ? "item needs" : "items need"} to be clear (at least ${READINESS_GATE_MIN_CLEAR}).`;
  }

  return {
    gatePassed: blockers.length === 0,
    clearCount: counts.clear,
    requiredClear: READINESS_GATE_MIN_CLEAR,
    coreClearCount,
    coreTotal: core.length,
    failingCoreItems,
    coreMissing,
    blockers,
    message,
  };
}

/**
 * Verifies CAP-01's 20 findings against the Client's adopted PRD content (structured `PrdContent`
 * or raw adopted text snapshot), downgrading any item whose quote is missing or not found verbatim
 * to `missing`, then computes clarityScore (0–100), gate pass/fail, and scope creep flags.
 */
export function verifyCap01QuotesAndScore(
  adoptedPrd: PrdContent | string,
  modelItems: readonly Cap01Finding[],
): VerifiedCap01Result {
  const findings = new Map<ReadinessItemId, Cap01Finding>();
  for (const finding of modelItems) {
    if (!findings.has(finding.itemKey)) findings.set(finding.itemKey, finding);
  }

  const isStructured = typeof adoptedPrd !== "string";

  const items: ReadinessItemResult[] = READINESS_ITEMS.map((def) => {
    const base = baseResult(def);
    const structure: StructuralCheck = isStructured
      ? checkReadinessItemStructure(def.itemKey, adoptedPrd)
      : { kind: "ok" };

    if (structure.kind === "missing") {
      return { ...base, status: "missing", decidedBy: "rule", reason: structure.reason };
    }

    const finding = findings.get(def.itemKey);
    if (!finding) {
      return {
        ...base,
        status: "missing",
        decidedBy: "rule",
        reason: "CAP-01 returned no verdict for this item, so it counts as missing.",
      };
    }

    if (finding.verdict === "missing") {
      return {
        ...base,
        status: "missing",
        decidedBy: "ai",
        reason: finding.reason,
        suggestedRewrite: finding.suggestedRewrite?.trim() || null,
      };
    }

    const targetText = isStructured ? readinessItemText(def.itemKey, adoptedPrd) : adoptedPrd;
    if (!quoteAppearsIn(finding.quote, targetText)) {
      return {
        ...base,
        status: "missing",
        decidedBy: "rule",
        reason:
          "The AI's quote was not found verbatim in your adopted PRD draft, so this item counts as missing.",
        rejectedQuote: finding.quote.trim() || null,
        suggestedRewrite: finding.suggestedRewrite?.trim() || null,
      };
    }

    const verifiedQuote = stripQuoteWrapping(finding.quote);
    if (structure.kind === "cap") {
      const modelRewrite = finding.verdict === "ambiguous" ? finding.suggestedRewrite?.trim() : "";
      return {
        ...base,
        status: "ambiguous",
        decidedBy: "rule",
        reason: structure.reason,
        quote: verifiedQuote,
        suggestedRewrite: modelRewrite || structure.suggestion,
      };
    }

    return {
      ...base,
      status: finding.verdict,
      decidedBy: "ai",
      reason: finding.reason,
      quote: verifiedQuote,
      suggestedRewrite:
        finding.verdict === "ambiguous" ? (finding.suggestedRewrite?.trim() || def.defaultRewrite) : null,
    };
  });

  const counts = countReadiness(items);
  const clarityScore = computeClarityScore(items) ?? 0;
  const gate = evaluateReadinessGate(items);
  const creepFlags = buildScopeCreepFlags(items);
  const creepRiskScore = computeCreepRiskScore(creepFlags.length);

  return {
    items,
    counts,
    clarityScore,
    clearCount: gate.clearCount,
    coreClearCount: gate.coreClearCount,
    coreTotal: gate.coreTotal,
    gatePassed: gate.gatePassed,
    failingCoreItems: gate.failingCoreItems,
    gate,
    creepFlags,
    creepRiskScore,
  };
}
