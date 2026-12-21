import { z } from "zod";
import { type PrdContent, checkMilestonePlan, formatPkr } from "./scoping";

/**
 * CAP-01 20-item PRD readiness (Module 2, Ticket #14). Pure functions only.
 *
 * The model judges each R06 checklist item (`clear` / `ambiguous` / `missing`) with a reason and an
 * exact quote from the ADOPTED draft. Code then decides what counts:
 *  - an item whose field is empty is `missing`, whatever the model said;
 *  - a `clear` / `ambiguous` verdict whose quote is not found in that item's own adopted text is
 *    downgraded to `missing` (the quote is kept only as a rejected quote);
 *  - structural validation (paisa milestone sum, deadline, per-milestone criteria) caps an item at
 *    `ambiguous`; code never upgrades a verdict.
 * Score = Σ(clear 1, ambiguous 0.5, missing 0) × 5. The gate needs ≥ 16 items clear and no core item missing.
 */

export const READINESS_VERDICTS = ["clear", "ambiguous", "missing"] as const;
export type ReadinessVerdict = (typeof READINESS_VERDICTS)[number];
export type ReadinessItemStatus = ReadinessVerdict | "pending";

export const READINESS_ITEM_COUNT = 20;
export const READINESS_GATE_MIN_CLEAR = 16;
export const READINESS_POINTS_PER_ITEM = 5;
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
  id: ReadinessItemId;
  /** R06 checklist number, 1–20. */
  number: number;
  label: string;
  core: boolean;
  /** What a clear answer looks like (sent to the model). */
  guidance: string;
}

function item(
  id: ReadinessItemId,
  number: number,
  label: string,
  core: boolean,
  guidance: string,
): ReadinessItemDefinition {
  return { id, number, label, core, guidance };
}

/** The R06 checklist: items 1–14 are core, 15–20 optional. */
export const READINESS_ITEMS: readonly ReadinessItemDefinition[] = [
  item("title", 1, "Project title", true, "A specific name for the work, not a placeholder."),
  item("category", 2, "Work category", true, "A supported work category."),
  item("goals", 3, "Goals and problem to solve", true, "The problem and the outcome the Client wants."),
  item("budget", 4, "Budget (PKR)", true, "A positive PKR budget."),
  item("deadline", 5, "Delivery deadline", true, "A delivery date."),
  item("deliverables", 6, "Named deliverables", true, "Concrete, named outputs rather than open-ended scope."),
  item("requiredSkills", 7, "Required skills", true, "Named skills a Freelancer needs."),
  item("milestones", 8, "Milestones with amounts and dates", true, "Named milestones, each with a PKR amount and due date."),
  item("milestoneAcceptance", 9, "Acceptance criteria per milestone", true, "Observable pass conditions for each milestone."),
  item("revisionAllowance", 10, "Revisions per milestone", true, "A bounded number of revisions per milestone."),
  item("outOfScope", 11, "Out-of-scope items", true, "What is excluded; an explicit 'None' is acceptable."),
  item("constraints", 12, "Constraints", true, "Limits the work must respect; an explicit 'None' is acceptable."),
  item("targetUsers", 13, "Target users or beneficiaries", true, "Who will use or benefit from the result."),
  item("successCriteria", 14, "Overall success criteria", true, "Observable conditions for accepting the whole project."),
  item("technicalEnvironment", 15, "Preferred technical environment", false, "Platforms, languages or hosting preferences."),
  item("references", 16, "Reference assets or links", false, "Examples, designs or links to follow."),
  item("dependencies", 17, "Dependencies and required access", false, "Access, systems or people the work depends on."),
  item("assumptions", 18, "Risks and assumptions", false, "What is assumed and what could go wrong."),
  item("communication", 19, "Communication preferences", false, "How and how often to communicate."),
  item("startWindow", 20, "Preferred start window", false, "When the work should start."),
];

export const READINESS_CORE_COUNT = READINESS_ITEMS.filter((def) => def.core).length;

// ── Adopted content per checklist item ───────────────────────────────────

function revisionsText(value: number | null): string {
  if (value === null) return "";
  return `${value} ${value === 1 ? "revision" : "revisions"} per milestone`;
}

/**
 * The exact adopted text of one checklist item. This is both what the model reads and what its
 * quote must be found in, so a quote can only ever come from the Client's own adopted draft.
 */
export function readinessItemText(id: ReadinessItemId, content: PrdContent): string {
  switch (id) {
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
      return content[id];
  }
}

export interface ReadinessItemContent {
  id: ReadinessItemId;
  number: number;
  label: string;
  core: boolean;
  content: string;
}

export function buildReadinessItemContents(content: PrdContent): ReadinessItemContent[] {
  return READINESS_ITEMS.map((def) => ({
    id: def.id,
    number: def.number,
    label: def.label,
    core: def.core,
    content: readinessItemText(def.id, content).trim(),
  }));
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
 * True when `quote` appears verbatim (modulo whitespace, case and typographic quotes/dashes) in `text`.
 * A quote shorter than 3 characters only counts when it is the whole item text (e.g. a short title).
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

/** Code-only checks that bound what the model may conclude about an item. */
export function checkReadinessItemStructure(
  id: ReadinessItemId,
  content: PrdContent,
): StructuralCheck {
  if (!readinessItemText(id, content).trim()) {
    if (id === "milestoneAcceptance" && content.milestones.length > 0) {
      return { kind: "missing", reason: "No milestone has acceptance criteria yet." };
    }
    return { kind: "missing", reason: EMPTY_REASON };
  }
  if (id === "milestones") {
    const plan = checkMilestonePlan(content);
    if (!plan.ok) {
      return {
        kind: "cap",
        reason: plan.issues.map((issue) => issue.message).join(" "),
        suggestion:
          "Give every milestone a title, PKR amount and due date on or before the deadline, and make the amounts add up exactly to the budget.",
      };
    }
  }
  if (id === "milestoneAcceptance") {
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

// ── CAP-01 model output ──────────────────────────────────────────────────

export const READINESS_REASON_MAX = 500;
export const READINESS_QUOTE_MAX = 600;
export const READINESS_REWRITE_MAX = 1200;

export const cap01FindingSchema = z
  .object({
    id: z.enum(READINESS_ITEM_IDS).describe("Checklist item id."),
    verdict: z.enum(READINESS_VERDICTS),
    reason: z.string().min(1).max(READINESS_REASON_MAX).describe("One short sentence explaining the verdict."),
    quote: z
      .string()
      .max(READINESS_QUOTE_MAX)
      .describe("Exact text copied from this item's PRD content; empty string when missing."),
    suggestedRewrite: z
      .string()
      .max(READINESS_REWRITE_MAX)
      .nullable()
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
    value.items.forEach((finding, index) => {
      if (finding.verdict === "ambiguous" && !finding.suggestedRewrite?.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["items", index, "suggestedRewrite"],
          message: "Ambiguous items need a suggested rewrite.",
        });
      }
    });
  });

export type Cap01Finding = z.infer<typeof cap01FindingSchema>;
export type Cap01Output = z.infer<typeof cap01OutputSchema>;

// ── Verification + aggregation ───────────────────────────────────────────

export type ReadinessDecidedBy = "ai" | "rule" | null;

export interface ReadinessItemResult {
  id: ReadinessItemId;
  number: number;
  label: string;
  core: boolean;
  status: ReadinessItemStatus;
  decidedBy: ReadinessDecidedBy;
  reason: string | null;
  /** Verified quote from the adopted draft (null unless the model's quote was found). */
  quote: string | null;
  /** The model's quote when it could NOT be found in the adopted draft. */
  rejectedQuote: string | null;
  suggestedRewrite: string | null;
}

function baseResult(def: ReadinessItemDefinition): ReadinessItemResult {
  return {
    id: def.id,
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
 * Readiness without a CAP-01 result (unchecked, running or unavailable): empty items are
 * deterministically `missing`; everything else is `pending`. No score is ever invented.
 */
export function pendingReadinessItems(content: PrdContent): ReadinessItemResult[] {
  return READINESS_ITEMS.map((def) => {
    const structure = checkReadinessItemStructure(def.id, content);
    if (structure.kind === "missing") {
      return { ...baseResult(def), status: "missing", decidedBy: "rule", reason: structure.reason };
    }
    return baseResult(def);
  });
}

/** Applies the code checks to the model's findings for the same adopted content. */
export function verifyCap01Findings(
  content: PrdContent,
  output: Pick<Cap01Output, "items">,
): ReadinessItemResult[] {
  const findings = new Map<ReadinessItemId, Cap01Finding>();
  for (const finding of output.items) {
    if (!findings.has(finding.id)) findings.set(finding.id, finding);
  }

  return READINESS_ITEMS.map((def) => {
    const base = baseResult(def);
    const structure = checkReadinessItemStructure(def.id, content);
    if (structure.kind === "missing") {
      return { ...base, status: "missing", decidedBy: "rule", reason: structure.reason };
    }

    const finding = findings.get(def.id);
    if (!finding) {
      return {
        ...base,
        status: "missing",
        decidedBy: "rule",
        reason: "CAP-01 returned no verdict for this item, so it counts as missing.",
      };
    }

    if (finding.verdict === "missing") {
      return { ...base, status: "missing", decidedBy: "ai", reason: finding.reason };
    }

    const text = readinessItemText(def.id, content);
    if (!quoteAppearsIn(finding.quote, text)) {
      return {
        ...base,
        status: "missing",
        decidedBy: "rule",
        reason: "The AI's quote was not found in your adopted draft, so this item counts as missing.",
        rejectedQuote: finding.quote.trim() || null,
      };
    }

    const quote = stripQuoteWrapping(finding.quote);
    if (structure.kind === "cap") {
      const modelRewrite = finding.verdict === "ambiguous" ? finding.suggestedRewrite?.trim() : "";
      return {
        ...base,
        status: "ambiguous",
        decidedBy: "rule",
        reason: structure.reason,
        quote,
        suggestedRewrite: modelRewrite || structure.suggestion,
      };
    }

    return {
      ...base,
      status: finding.verdict,
      decidedBy: "ai",
      reason: finding.reason,
      quote,
      suggestedRewrite:
        finding.verdict === "ambiguous" ? (finding.suggestedRewrite?.trim() ?? null) : null,
    };
  });
}

export interface ReadinessCounts {
  clear: number;
  ambiguous: number;
  missing: number;
  pending: number;
}

export function countReadiness(items: readonly Pick<ReadinessItemResult, "status">[]): ReadinessCounts {
  const counts: ReadinessCounts = { clear: 0, ambiguous: 0, missing: 0, pending: 0 };
  for (const entry of items) counts[entry.status] += 1;
  return counts;
}

/**
 * Clarity score 0–100 = Σ(clear 1, ambiguous 0.5, missing 0) × 5 (multiples of 2.5).
 * Null while any item is pending: a score is never computed from an incomplete check.
 */
export function computeClarityScore(
  items: readonly Pick<ReadinessItemResult, "status">[],
): number | null {
  let points = 0;
  for (const entry of items) {
    if (entry.status === "pending") return null;
    points += READINESS_VERDICT_WEIGHT[entry.status];
  }
  return points * READINESS_POINTS_PER_ITEM;
}

export type ReadinessGateBlocker = "CHECK_PENDING" | "TOO_FEW_CLEAR" | "CORE_MISSING";

export interface ReadinessGate {
  ready: boolean;
  clearCount: number;
  requiredClear: number;
  coreClear: number;
  coreTotal: number;
  /** Labels of core items that are missing. */
  coreMissing: string[];
  blockers: ReadinessGateBlocker[];
  message: string;
}

/**
 * PRD readiness gate: every item judged (no pending check), at least 16 of 20 items clear,
 * and no core item (R06 items 1–14) missing.
 */
export function evaluateReadinessGate(
  items: readonly Pick<ReadinessItemResult, "status" | "core" | "label">[],
): ReadinessGate {
  const counts = countReadiness(items);
  const core = items.filter((entry) => entry.core);
  const coreMissing = core.filter((entry) => entry.status === "missing").map((entry) => entry.label);
  const blockers: ReadinessGateBlocker[] = [];
  if (counts.pending > 0) blockers.push("CHECK_PENDING");
  if (counts.clear < READINESS_GATE_MIN_CLEAR) blockers.push("TOO_FEW_CLEAR");
  if (coreMissing.length > 0) blockers.push("CORE_MISSING");

  let message: string;
  if (blockers.length === 0) {
    message = `${counts.clear}/${items.length} items clear. The readiness gate is met.`;
  } else if (blockers.includes("CHECK_PENDING")) {
    message = "The CAP-01 readiness check is pending, so publication stays blocked.";
  } else if (blockers.includes("CORE_MISSING")) {
    message = `Core ${coreMissing.length === 1 ? "item" : "items"} missing: ${coreMissing.join(", ")}.`;
  } else {
    const needed = READINESS_GATE_MIN_CLEAR - counts.clear;
    message = `${counts.clear}/${items.length} items clear. ${needed} more ${needed === 1 ? "needs" : "need"} to be clear (at least ${READINESS_GATE_MIN_CLEAR}).`;
  }

  return {
    ready: blockers.length === 0,
    clearCount: counts.clear,
    requiredClear: READINESS_GATE_MIN_CLEAR,
    coreClear: core.filter((entry) => entry.status === "clear").length,
    coreTotal: core.length,
    coreMissing,
    blockers,
    message,
  };
}
