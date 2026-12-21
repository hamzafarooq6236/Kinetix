import { z } from "zod";
import { ONBOARDING_CATEGORIES, normalizeTagList } from "./onboarding";

/**
 * ScopeScribe PRD canvas rules (Module 2, Ticket #12).
 * Pure functions only: no Prisma, no network, no `process.env`.
 *
 * Money is always integer paisa (1 PKR = 100 paisa). Amounts are parsed from
 * strings digit-by-digit and never multiplied as floats, so sums are exact.
 */

export const PRD_CATEGORIES: readonly string[] = ONBOARDING_CATEGORIES.map(
  (category) => category.id,
);

/** PKR 10,000,000,000.00 — far above any realistic project and well inside Number.MAX_SAFE_INTEGER. */
export const MAX_BUDGET_PAISA = 1_000_000_000_000;
export const MAX_MILESTONES = 20;
export const MAX_REVISION_ALLOWANCE = 20;
export const PRD_TITLE_MAX_LENGTH = 140;
export const PRD_TEXT_MAX_LENGTH = 4000;
export const MILESTONE_TITLE_MAX_LENGTH = 140;
export const MILESTONE_CRITERIA_MAX_LENGTH = 2000;
export const MAX_REQUIRED_SKILLS = 20;

export const PRD_TEXT_SECTION_KEYS = [
  "goals",
  "targetUsers",
  "deliverables",
  "outOfScope",
  "acceptanceCriteria",
  "assumptions",
  "constraints",
  "technicalEnvironment",
  "dependencies",
  "references",
  "communication",
  "startWindow",
] as const;

/** Free-text canvas sections. AI suggestion adoption (#13) targets these keys. */
export type PrdTextSectionKey = (typeof PRD_TEXT_SECTION_KEYS)[number];

export interface PrdMilestone {
  title: string;
  amountPaisa: number | null;
  /** Calendar date `YYYY-MM-DD`. */
  dueDate: string | null;
  acceptanceCriteria: string;
}

export type PrdContent = {
  title: string;
  category: string;
  requiredSkills: string[];
  budgetPaisa: number | null;
  /** Calendar date `YYYY-MM-DD`. */
  deadline: string | null;
  revisionAllowance: number | null;
  milestones: PrdMilestone[];
} & Record<PrdTextSectionKey, string>;

export type PrdContentField = keyof PrdContent;

export const EMPTY_PRD_CONTENT: PrdContent = Object.freeze({
  title: "",
  category: "",
  requiredSkills: [],
  budgetPaisa: null,
  deadline: null,
  revisionAllowance: null,
  milestones: [],
  goals: "",
  targetUsers: "",
  deliverables: "",
  outOfScope: "",
  acceptanceCriteria: "",
  assumptions: "",
  constraints: "",
  technicalEnvironment: "",
  dependencies: "",
  references: "",
  communication: "",
  startWindow: "",
}) as PrdContent;

/** Human labels for every PRD field, in canvas / diff order. */
export const PRD_FIELD_LABELS: Readonly<Record<PrdContentField, string>> = {
  title: "Project title",
  category: "Work category",
  goals: "Goals and problem to solve",
  targetUsers: "Target users or beneficiaries",
  deliverables: "Deliverables",
  outOfScope: "Out of scope",
  requiredSkills: "Required skills",
  acceptanceCriteria: "Acceptance criteria",
  budgetPaisa: "Budget (PKR)",
  deadline: "Deadline",
  revisionAllowance: "Revisions per milestone",
  milestones: "Milestones",
  assumptions: "Assumptions and risks",
  constraints: "Constraints",
  technicalEnvironment: "Preferred technical environment",
  dependencies: "Dependencies and required access",
  references: "Reference assets or links",
  communication: "Communication preferences",
  startWindow: "Preferred start window",
};

export const PRD_FIELD_ORDER = Object.keys(PRD_FIELD_LABELS) as PrdContentField[];

export type ScopingRuleErrorCode = "INVALID_PRD_CONTENT";

export class ScopingRuleError extends Error {
  readonly code: ScopingRuleErrorCode;

  constructor(code: ScopingRuleErrorCode, message: string) {
    super(message);
    this.name = "ScopingRuleError";
    this.code = code;
  }
}

// ── Dates ────────────────────────────────────────────────────────────────

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= daysInMonth[month - 1]!;
}

/** Valid `YYYY-MM-DD` strings order lexicographically the same as chronologically. */
function isOnOrBefore(date: string, deadline: string): boolean {
  return date <= deadline;
}

// ── PKR / paisa ──────────────────────────────────────────────────────────

const PKR_INPUT_PATTERN = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/;

export type PkrParseResult =
  | { ok: true; paisa: number }
  | { ok: false; reason: string };

/**
 * Parses a user-typed PKR amount (`480000`, `480,000`, `1,234.50`) into integer paisa.
 * Rejects sub-paisa precision instead of rounding, so no value is silently changed.
 */
export function parsePkrToPaisa(raw: string): PkrParseResult {
  const value = raw.trim();
  const match = PKR_INPUT_PATTERN.exec(value);
  if (!match) {
    return {
      ok: false,
      reason: "Enter a PKR amount like 480,000 or 1,234.50 (at most two decimals).",
    };
  }
  const rupeeDigits = match[1]!.replaceAll(",", "").replace(/^0+(?=\d)/, "");
  if (rupeeDigits.length > 11) {
    return { ok: false, reason: "That amount is above the PKR 10,000,000,000 limit." };
  }
  const fraction = (match[2] ?? "").padEnd(2, "0");
  const paisa = Number(rupeeDigits) * 100 + Number(fraction);
  if (paisa > MAX_BUDGET_PAISA) {
    return { ok: false, reason: "That amount is above the PKR 10,000,000,000 limit." };
  }
  return { ok: true, paisa };
}

/** Formats integer paisa as `480,000.00` using integer arithmetic only. */
export function formatPaisa(
  paisa: number,
  options: { grouping?: boolean } = {},
): string {
  const grouping = options.grouping ?? true;
  const negative = paisa < 0;
  const abs = Math.abs(Math.trunc(paisa));
  const fraction = abs % 100;
  const rupees = (abs - fraction) / 100;
  const rupeeText = grouping
    ? String(rupees).replace(/\B(?=(\d{3})+(?!\d))/g, ",")
    : String(rupees);
  return `${negative ? "-" : ""}${rupeeText}.${String(fraction).padStart(2, "0")}`;
}

export function formatPkr(paisa: number): string {
  return `PKR ${formatPaisa(paisa)}`;
}

// ── Milestone plan (paisa sum + deadline) ────────────────────────────────

export type MilestoneIssueCode =
  | "BUDGET_MISSING"
  | "DEADLINE_MISSING"
  | "NO_MILESTONES"
  | "MILESTONE_TITLE_MISSING"
  | "MILESTONE_AMOUNT_MISSING"
  | "MILESTONE_AMOUNT_NOT_POSITIVE"
  | "MILESTONE_DATE_MISSING"
  | "MILESTONE_DATE_AFTER_DEADLINE"
  | "SUM_MISMATCH";

export interface MilestoneIssue {
  code: MilestoneIssueCode;
  message: string;
  milestoneIndex?: number;
}

export interface MilestonePlanCheck {
  ok: boolean;
  sumPaisa: number;
  budgetPaisa: number | null;
  /** `budget - sum`: positive means still unallocated, negative means over budget. */
  differencePaisa: number | null;
  issues: MilestoneIssue[];
}

export function sumMilestonesPaisa(milestones: readonly PrdMilestone[]): number {
  let sum = 0;
  for (const milestone of milestones) {
    if (milestone.amountPaisa !== null && Number.isSafeInteger(milestone.amountPaisa)) {
      sum += milestone.amountPaisa;
    }
  }
  return sum;
}

/**
 * Milestones must sum exactly (to the paisa) to the budget, and every milestone
 * due date must be on or before the project deadline.
 */
export function checkMilestonePlan(
  content: Pick<PrdContent, "budgetPaisa" | "deadline" | "milestones">,
): MilestonePlanCheck {
  const issues: MilestoneIssue[] = [];
  const budgetPaisa =
    content.budgetPaisa !== null && content.budgetPaisa > 0
      ? content.budgetPaisa
      : null;
  const sumPaisa = sumMilestonesPaisa(content.milestones);

  if (budgetPaisa === null) {
    issues.push({ code: "BUDGET_MISSING", message: "Enter a project budget above PKR 0." });
  }
  if (content.deadline === null) {
    issues.push({ code: "DEADLINE_MISSING", message: "Choose a project deadline." });
  }
  if (content.milestones.length === 0) {
    issues.push({ code: "NO_MILESTONES", message: "Add at least one milestone." });
  }

  content.milestones.forEach((milestone, index) => {
    const label = `Milestone ${index + 1}`;
    if (!milestone.title.trim()) {
      issues.push({
        code: "MILESTONE_TITLE_MISSING",
        message: `${label} needs a title.`,
        milestoneIndex: index,
      });
    }
    if (milestone.amountPaisa === null) {
      issues.push({
        code: "MILESTONE_AMOUNT_MISSING",
        message: `${label} needs a PKR amount.`,
        milestoneIndex: index,
      });
    } else if (milestone.amountPaisa <= 0) {
      issues.push({
        code: "MILESTONE_AMOUNT_NOT_POSITIVE",
        message: `${label} must be more than PKR 0.`,
        milestoneIndex: index,
      });
    }
    if (milestone.dueDate === null) {
      issues.push({
        code: "MILESTONE_DATE_MISSING",
        message: `${label} needs a due date.`,
        milestoneIndex: index,
      });
    } else if (content.deadline !== null && !isOnOrBefore(milestone.dueDate, content.deadline)) {
      issues.push({
        code: "MILESTONE_DATE_AFTER_DEADLINE",
        message: `${label} is due ${milestone.dueDate}, after the ${content.deadline} deadline.`,
        milestoneIndex: index,
      });
    }
  });

  const differencePaisa = budgetPaisa === null ? null : budgetPaisa - sumPaisa;
  if (differencePaisa !== null && content.milestones.length > 0 && differencePaisa !== 0) {
    issues.push({
      code: "SUM_MISMATCH",
      message:
        differencePaisa > 0
          ? `Milestones are ${formatPkr(differencePaisa)} short of the ${formatPkr(budgetPaisa!)} budget.`
          : `Milestones are ${formatPkr(-differencePaisa)} over the ${formatPkr(budgetPaisa!)} budget.`,
    });
  }

  return { ok: issues.length === 0, sumPaisa, budgetPaisa, differencePaisa, issues };
}

// ── Content parsing ──────────────────────────────────────────────────────

const isoDateSchema = z
  .string()
  .refine(isValidIsoDate, { message: "Dates must be real calendar dates (YYYY-MM-DD)." });

const paisaSchema = z.number().int().min(0).max(MAX_BUDGET_PAISA);

const milestoneSchema = z
  .object({
    title: z.string().max(MILESTONE_TITLE_MAX_LENGTH),
    amountPaisa: paisaSchema.nullable(),
    dueDate: isoDateSchema.nullable(),
    acceptanceCriteria: z.string().max(MILESTONE_CRITERIA_MAX_LENGTH),
  })
  .strict();

const textSectionShape = Object.fromEntries(
  PRD_TEXT_SECTION_KEYS.map((key) => [key, z.string().max(PRD_TEXT_MAX_LENGTH)]),
) as Record<PrdTextSectionKey, z.ZodString>;

export const prdContentSchema = z
  .object({
    title: z.string().max(PRD_TITLE_MAX_LENGTH),
    category: z
      .string()
      .refine((value) => value === "" || PRD_CATEGORIES.includes(value), {
        message: "Choose a supported work category.",
      }),
    requiredSkills: z.array(z.string().max(60)).max(MAX_REQUIRED_SKILLS),
    budgetPaisa: paisaSchema.nullable(),
    deadline: isoDateSchema.nullable(),
    revisionAllowance: z.number().int().min(0).max(MAX_REVISION_ALLOWANCE).nullable(),
    milestones: z.array(milestoneSchema).max(MAX_MILESTONES),
    ...textSectionShape,
  })
  .strict();

function normalizeText(value: string): string {
  return value.replace(/\r\n?/g, "\n").trim();
}

function normalizeTitle(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/** Validates and normalises an untrusted PRD content document. Throws `ScopingRuleError`. */
export function parsePrdContent(raw: unknown): PrdContent {
  const parsed = prdContentSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path.join(".") || "content";
    throw new ScopingRuleError(
      "INVALID_PRD_CONTENT",
      `Invalid PRD field "${path}": ${issue?.message ?? "invalid value"}`,
    );
  }
  const value = parsed.data;
  const textSections = Object.fromEntries(
    PRD_TEXT_SECTION_KEYS.map((key) => [key, normalizeText(value[key])]),
  ) as Record<PrdTextSectionKey, string>;

  return {
    ...textSections,
    title: normalizeTitle(value.title),
    category: value.category,
    requiredSkills: normalizeTagList(value.requiredSkills, MAX_REQUIRED_SKILLS),
    budgetPaisa: value.budgetPaisa,
    deadline: value.deadline,
    revisionAllowance: value.revisionAllowance,
    milestones: value.milestones.map((milestone) => ({
      title: normalizeTitle(milestone.title),
      amountPaisa: milestone.amountPaisa,
      dueDate: milestone.dueDate,
      acceptanceCriteria: normalizeText(milestone.acceptanceCriteria),
    })),
  };
}

/**
 * Reads a stored PRD document, tolerating fields added after it was written
 * (missing keys fall back to empty values). Falls back to an empty draft if unreadable.
 */
export function coerceStoredPrdContent(stored: unknown): PrdContent {
  const base =
    stored && typeof stored === "object" && !Array.isArray(stored)
      ? (stored as Record<string, unknown>)
      : {};
  const known = Object.fromEntries(
    PRD_FIELD_ORDER.filter((key) => key in base).map((key) => [key, base[key]]),
  );
  try {
    return parsePrdContent({ ...EMPTY_PRD_CONTENT, ...known });
  } catch {
    return { ...EMPTY_PRD_CONTENT, requiredSkills: [], milestones: [] };
  }
}

function canonicalize(content: PrdContent): string {
  return JSON.stringify(
    PRD_FIELD_ORDER.map((key) => {
      if (key === "milestones") {
        return content.milestones.map((m) => [m.title, m.amountPaisa, m.dueDate, m.acceptanceCriteria]);
      }
      return content[key];
    }),
  );
}

export function prdContentEquals(a: PrdContent, b: PrdContent): boolean {
  return canonicalize(a) === canonicalize(b);
}

// ── Version diff ─────────────────────────────────────────────────────────

export interface LineDiffOp {
  kind: "same" | "added" | "removed";
  text: string;
}

export type PrdFieldChange =
  | { field: PrdContentField; label: string; kind: "lines"; ops: LineDiffOp[] }
  | { field: PrdContentField; label: string; kind: "value"; before: string; after: string };

export interface PrdContentDiff {
  unchanged: boolean;
  changes: PrdFieldChange[];
}

const MAX_DIFF_LINES = 400;

function splitLines(text: string): string[] {
  if (text === "") return [];
  return text.split("\n").slice(0, MAX_DIFF_LINES);
}

/** Longest-common-subsequence line diff. Removed lines precede added lines at a change point. */
export function diffLines(before: string, after: string): LineDiffOp[] {
  const a = splitLines(before);
  const b = splitLines(after);
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      lcs[i]![j] =
        a[i] === b[j]
          ? lcs[i + 1]![j + 1]! + 1
          : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
    }
  }

  const ops: LineDiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      ops.push({ kind: "same", text: a[i]! });
      i += 1;
      j += 1;
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) {
      ops.push({ kind: "removed", text: a[i]! });
      i += 1;
    } else {
      ops.push({ kind: "added", text: b[j]! });
      j += 1;
    }
  }
  while (i < a.length) ops.push({ kind: "removed", text: a[i++]! });
  while (j < b.length) ops.push({ kind: "added", text: b[j++]! });
  return ops;
}

function milestoneLine(milestone: PrdMilestone, index: number): string {
  const amount = milestone.amountPaisa === null ? "PKR —" : formatPkr(milestone.amountPaisa);
  const due = milestone.dueDate ?? "no date";
  const criteria = milestone.acceptanceCriteria
    ? ` · accepted when: ${milestone.acceptanceCriteria.replace(/\n+/g, " ")}`
    : "";
  return `M${index + 1} · ${milestone.title || "Untitled"} · ${amount} · due ${due}${criteria}`;
}

function scalarText(field: PrdContentField, content: PrdContent): string {
  switch (field) {
    case "budgetPaisa":
      return content.budgetPaisa === null ? "Not set" : formatPkr(content.budgetPaisa);
    case "deadline":
      return content.deadline ?? "Not set";
    case "revisionAllowance":
      return content.revisionAllowance === null ? "Not set" : String(content.revisionAllowance);
    case "title":
    case "category":
      return content[field] || "Not set";
    default:
      return "";
  }
}

const VALUE_FIELDS = new Set<PrdContentField>([
  "title",
  "category",
  "budgetPaisa",
  "deadline",
  "revisionAllowance",
]);

/** Field-by-field comparison of two PRD versions (older first). */
export function diffPrdContent(before: PrdContent, after: PrdContent): PrdContentDiff {
  const changes: PrdFieldChange[] = [];

  for (const field of PRD_FIELD_ORDER) {
    const label = PRD_FIELD_LABELS[field];
    if (VALUE_FIELDS.has(field)) {
      const beforeText = scalarText(field, before);
      const afterText = scalarText(field, after);
      if (beforeText !== afterText) {
        changes.push({ field, label, kind: "value", before: beforeText, after: afterText });
      }
      continue;
    }

    let beforeText: string;
    let afterText: string;
    if (field === "milestones") {
      beforeText = before.milestones.map(milestoneLine).join("\n");
      afterText = after.milestones.map(milestoneLine).join("\n");
    } else if (field === "requiredSkills") {
      beforeText = before.requiredSkills.join("\n");
      afterText = after.requiredSkills.join("\n");
    } else {
      beforeText = before[field as PrdTextSectionKey];
      afterText = after[field as PrdTextSectionKey];
    }
    if (beforeText !== afterText) {
      changes.push({ field, label, kind: "lines", ops: diffLines(beforeText, afterText) });
    }
  }

  return { unchanged: changes.length === 0, changes };
}

// ── Canvas section summary (Gate spine for the canvas) ───────────────────

export type CanvasSectionId = "overview" | "scope" | "acceptance" | "budget" | "context";

export interface CanvasSectionSummary {
  id: CanvasSectionId;
  label: string;
  filled: number;
  total: number;
  done: boolean;
}

function filled(value: string): boolean {
  return value.trim().length > 0;
}

/**
 * Deterministic "is this canvas section filled in" summary used by the Studio spine.
 * This is NOT the 20-item CAP-01 readiness verdict (#14); it only reports filled fields.
 */
export function summarizeCanvasSections(content: PrdContent): CanvasSectionSummary[] {
  const plan = checkMilestonePlan(content);
  const section = (
    id: CanvasSectionId,
    label: string,
    checks: boolean[],
  ): CanvasSectionSummary => {
    const count = checks.filter(Boolean).length;
    return { id, label, filled: count, total: checks.length, done: count === checks.length };
  };

  return [
    section("overview", "Overview", [
      filled(content.title),
      filled(content.category),
      filled(content.goals),
      filled(content.targetUsers),
    ]),
    section("scope", "Scope", [
      filled(content.deliverables),
      filled(content.outOfScope),
      content.requiredSkills.length > 0,
    ]),
    section("acceptance", "Acceptance criteria", [
      filled(content.acceptanceCriteria),
      content.milestones.length > 0 &&
        content.milestones.every((milestone) => filled(milestone.acceptanceCriteria)),
    ]),
    section("budget", "Budget & milestones", [
      plan.budgetPaisa !== null,
      content.deadline !== null,
      plan.ok,
      content.revisionAllowance !== null,
    ]),
    section("context", "Context", [
      filled(content.assumptions),
      filled(content.constraints),
      filled(content.technicalEnvironment),
      filled(content.dependencies),
      filled(content.references),
      filled(content.communication),
      filled(content.startWindow),
    ]),
  ];
}
