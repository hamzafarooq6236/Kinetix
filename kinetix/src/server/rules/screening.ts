import { z } from "zod";
import type { AiFunctionDefinition } from "./ai-functions";
import type { BudgetRealismRatingCode } from "./budget-realism";
import type { GateCheckResult, PrdGateFailureCode } from "./onboarding";
import { READINESS_CORE_COUNT, READINESS_GATE_MIN_CLEAR } from "./readiness";
import {
  type MilestonePlanCheck,
  PRD_FIELD_LABELS,
  PRD_TEXT_SECTION_KEYS,
  PRD_TITLE_MAX_LENGTH,
  type PrdContent,
  formatPkr,
} from "./scoping";

/**
 * PRD publication gate & CAP-07 fraud/policy screening rules (Module 2, Ticket #16, R09–R12).
 * Pure browser-safe functions only: zero Prisma, zero network, zero `node:*`, zero `process.env`.
 */

export const CAP07_HOLD_RISK_THRESHOLD = 70;
export const CAP07_DEFAULT_CONFIDENCE_THRESHOLD = 0.85;

export const SCREENING_AUDIT_ACTIONS = {
  PRD_PUBLISHED: "PRD_PUBLISHED",
  PRD_HELD: "PRD_HELD",
  PRD_SCREENING_RETRY_PENDING: "PRD_SCREENING_RETRY_PENDING",
  PRD_SCREENING_DECIDED: "PRD_SCREENING_DECIDED",
  PRD_FORKED_FROM_HELD: "PRD_FORKED_FROM_HELD",
} as const;

export type DeterministicFlagCode =
  | "OFF_PLATFORM_EMAIL"
  | "OFF_PLATFORM_PHONE"
  | "OFF_PLATFORM_MESSENGER"
  | "PAYMENT_EVASION"
  | "PROHIBITED_CONTENT"
  | "DUPLICATE_ACTIVE_POSTING";

export type ScreeningReasonCategory =
  | "OFF_PLATFORM_CONTACT"
  | "PAYMENT_EVASION"
  | "PROHIBITED_CONTENT"
  | "DUPLICATE_POSTING"
  | "HIGH_FRAUD_RISK"
  | "LOW_CONFIDENCE"
  | "POLICY_CONCERN";

export const SCREENING_REASON_LABELS: Readonly<Record<string, string>> = {
  OFF_PLATFORM_CONTACT: "Off-platform contact details",
  PAYMENT_EVASION: "Off-platform payment solicitation",
  PROHIBITED_CONTENT: "Prohibited or illicit content",
  DUPLICATE_POSTING: "Duplicate active posting",
  HIGH_FRAUD_RISK: "High fraud or policy risk",
  LOW_CONFIDENCE: "Low screening confidence",
  POLICY_CONCERN: "Policy compliance concern",
};

export function formatScreeningReasonCategory(code: string): string {
  const normalized = normalizeReasonCategory(code);
  if (normalized in SCREENING_REASON_LABELS) {
    return SCREENING_REASON_LABELS[normalized]!;
  }
  return normalized
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join(" ");
}

export function normalizeReasonCategory(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
  return cleaned || "POLICY_CONCERN";
}

export interface DeterministicScreeningFlag {
  code: DeterministicFlagCode;
  category: ScreeningReasonCategory;
  field: string;
  message: string;
  excerpt?: string;
}

export interface DeterministicPrdCheckOptions {
  duplicateActivePosting?: boolean;
  duplicateProjectId?: string;
  duplicateVersionNumber?: number;
}

// ── Deterministic blocking patterns ──────────────────────────────────────

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;

const PK_PHONE_PATTERN = /(?:\+92|0092|0)[\s.-]?3\d{2}[\s.-]?\d{7}\b/;
const INTL_PHONE_PATTERN = /\+[1-9]\d{0,2}[\s.-]?(?:\(?\d{2,4}\)?[\s.-]?){2,3}\d{2,4}\b/;
const CONTEXTUAL_PHONE_PATTERN =
  /\b(?:phone|call|text|sms|mobile|cell|tel|telephone|whatsapp)\b[^.\n]{0,20}(?:\+?\d[\d\s().-]{7,16}\d)/i;

const MESSENGER_LINK_PATTERN =
  /\b(?:wa\.me\/[^\s]+|t\.me\/[^\s]+|telegram\.me\/[^\s]+|chat\.whatsapp\.com\/[^\s]+|discord\.gg\/[^\s]+)\b/i;
const MESSENGER_HANDLE_PATTERN =
  /\b(?:whatsapp|telegram|signal|wechat|skype|viber)\b(?:\s*(?:me|us|at|on|number|no\.?|#|id|handle|only|directly|:|-)\s*[^\s,.]{2,}|\s*@[a-z0-9_]{3,})/i;
const CONTACT_SOLICIT_PATTERN =
  /\b(?:contact|reach|message|dm|chat|ping|talk\s+to)\s+(?:me|us)\s+(?:on|via|at|through)\s+(?:whatsapp|telegram|discord|skype|signal|wechat|viber|instagram|linkedin|facebook|email|phone)\b/i;
const PERSONAL_CONTACT_PATTERN =
  /\b(?:my|our)\s+(?:whatsapp|telegram|personal\s+email|phone\s+number|cell|mobile)\b/i;

const PAYMENT_EVASION_LINK_PATTERN = /\b(?:paypal\.me\/[^\s]+|venmo\.com\/[^\s]+|PK\d{2}[A-Z]{4}\d{16})\b/i;
const PAYMENT_EVASION_PHRASE_PATTERN =
  /\b(?:direct\s+bank\s+(?:transfer|deposit)|off[- ]platform\s+pay(?:ment|ing)?|pay(?:ment)?\s+outside\s+(?:kinetix|the\s+platform)|bypass\s+(?:kinetix\s+)?(?:escrow|fees?)|skip\s+escrow|avoid\s+platform\s+fees?|pay\s+(?:me|us|directly)?\s*(?:via|with|on|through)\s+(?:paypal|venmo|zelle|cash\s*app|crypto|usdt|bitcoin|bank\s+transfer|western\s+union|payoneer|wise|easypaisa|jazzcash|sadapay|nayapay))\b/i;
const PAYMENT_EVASION_CONTEXT_PATTERN =
  /\b(?:pay(?:ment|ing)?|transfer|send\s+money|settle|invoice|fund)\b[^.\n]{0,45}\b(?:paypal|venmo|zelle|cash\s*app|western\s+union|direct\s+bank|outside\s+kinetix|off[- ]platform|bypass\s+escrow|avoid\s+(?:platform\s+)?fees?)\b/i;

const PROHIBITED_CONTENT_PATTERN =
  /\b(?:ransomware|keylogger|spyware|trojan|botnet|ddos\s+attack|credential\s+stuffing|phishing\s+(?:kit|page|campaign|site)|carding|stolen\s+(?:credit\s+cards?|credentials|identities)|forged?\s+(?:id|passport|cnic|degree|certificate)|counterfeit\s+(?:currency|documents?|id)|exploit\s+kit|hack\s+(?:into|someone|accounts?|bank)|unauthorized\s+access\s+to|crack\s+passwords?|scrape\s+private\s+passwords|money\s+laundering|illicit\s+drugs?|illegal\s+weapons?)\b/i;

const ISO_DATE_EXACT = /^\d{4}-\d{2}-\d{2}$/;

function clipExcerpt(value: string): string {
  const trimmed = value.trim().replace(/\s+/g, " ");
  return trimmed.length > 80 ? `${trimmed.slice(0, 77)}...` : trimmed;
}

function findPhoneMatch(text: string): string | null {
  for (const pattern of [PK_PHONE_PATTERN, INTL_PHONE_PATTERN, CONTEXTUAL_PHONE_PATTERN]) {
    const match = pattern.exec(text);
    if (!match) continue;
    const candidate = match[0].trim();
    if (ISO_DATE_EXACT.test(candidate)) continue;
    const digits = candidate.replace(/\D/g, "");
    if (digits.length >= 9 && digits.length <= 15) {
      return candidate;
    }
  }
  return null;
}

function findMessengerMatch(text: string): string | null {
  for (const pattern of [
    MESSENGER_LINK_PATTERN,
    MESSENGER_HANDLE_PATTERN,
    CONTACT_SOLICIT_PATTERN,
    PERSONAL_CONTACT_PATTERN,
  ]) {
    const match = pattern.exec(text);
    if (match) return match[0];
  }
  return null;
}

function findPaymentEvasionMatch(text: string): string | null {
  for (const pattern of [
    PAYMENT_EVASION_LINK_PATTERN,
    PAYMENT_EVASION_PHRASE_PATTERN,
    PAYMENT_EVASION_CONTEXT_PATTERN,
  ]) {
    const match = pattern.exec(text);
    if (match) return match[0];
  }
  return null;
}

function collectScannableFields(content: PrdContent): Array<{ field: string; text: string }> {
  const fields: Array<{ field: string; text: string }> = [];
  if (content.title) fields.push({ field: "title", text: content.title });
  for (const key of PRD_TEXT_SECTION_KEYS) {
    const value = content[key];
    if (value) fields.push({ field: key, text: value });
  }
  if (content.requiredSkills.length > 0) {
    fields.push({ field: "requiredSkills", text: content.requiredSkills.join(", ") });
  }
  content.milestones.forEach((milestone, index) => {
    const combined = [milestone.title, milestone.acceptanceCriteria].filter(Boolean).join(" — ");
    if (combined) {
      fields.push({ field: `milestones[${index}]`, text: combined });
    }
  });
  return fields;
}

/**
 * Deterministic pre-screening checks (R10/R11): detects off-platform contact details,
 * off-platform payment evasion, prohibited/illicit content signals, and duplicate active postings.
 */
export function runDeterministicPrdChecks(
  content: PrdContent,
  opts: DeterministicPrdCheckOptions = {},
): DeterministicScreeningFlag[] {
  const flags: DeterministicScreeningFlag[] = [];
  const seen = new Set<string>();

  const pushFlag = (flag: DeterministicScreeningFlag) => {
    const key = `${flag.code}:${flag.field}`;
    if (seen.has(key)) return;
    seen.add(key);
    flags.push(flag);
  };

  for (const { field, text } of collectScannableFields(content)) {
    const emailMatch = EMAIL_PATTERN.exec(text);
    if (emailMatch) {
      pushFlag({
        code: "OFF_PLATFORM_EMAIL",
        category: "OFF_PLATFORM_CONTACT",
        field,
        message: "Remove email addresses from PRD text; keep communication inside Kinetix.",
        excerpt: clipExcerpt(emailMatch[0]),
      });
    }

    const phoneMatch = findPhoneMatch(text);
    if (phoneMatch) {
      pushFlag({
        code: "OFF_PLATFORM_PHONE",
        category: "OFF_PLATFORM_CONTACT",
        field,
        message: "Remove phone numbers from PRD text; keep communication inside Kinetix.",
        excerpt: clipExcerpt(phoneMatch),
      });
    }

    const messengerMatch = findMessengerMatch(text);
    if (messengerMatch) {
      pushFlag({
        code: "OFF_PLATFORM_MESSENGER",
        category: "OFF_PLATFORM_CONTACT",
        field,
        message: "Remove off-platform messenger handles or links (WhatsApp, Telegram, Discord).",
        excerpt: clipExcerpt(messengerMatch),
      });
    }

    const paymentMatch = findPaymentEvasionMatch(text);
    if (paymentMatch) {
      pushFlag({
        code: "PAYMENT_EVASION",
        category: "PAYMENT_EVASION",
        field,
        message: "Remove off-platform payment or fee-bypass instructions; all payments stay on Kinetix.",
        excerpt: clipExcerpt(paymentMatch),
      });
    }

    const prohibitedMatch = PROHIBITED_CONTENT_PATTERN.exec(text);
    if (prohibitedMatch) {
      pushFlag({
        code: "PROHIBITED_CONTENT",
        category: "PROHIBITED_CONTENT",
        field,
        message: "Prohibited or illicit content signal detected in PRD text.",
        excerpt: clipExcerpt(prohibitedMatch[0]),
      });
    }
  }

  if (opts.duplicateActivePosting) {
    const ref =
      opts.duplicateVersionNumber !== undefined
        ? ` (matches active v${opts.duplicateVersionNumber})`
        : "";
    pushFlag({
      code: "DUPLICATE_ACTIVE_POSTING",
      category: "DUPLICATE_POSTING",
      field: "content",
      message: `An identical active (published or held) PRD version already exists under this account${ref}.`,
    });
  }

  return flags;
}

// ── Screening outcome evaluation ─────────────────────────────────────────

export interface EvaluateScreeningOutcomeInput {
  riskScore: number;
  confidence: number;
  confidenceThreshold?: number;
  deterministicFlags: readonly DeterministicScreeningFlag[];
  modelCategories?: readonly string[];
}

export interface ScreeningOutcomeEvaluation {
  outcome: "Clear" | "Held";
  heldByRisk: boolean;
  heldByConfidence: boolean;
  heldByDeterministic: boolean;
  reasonCategories: string[];
}

/**
 * Applies the exact R10/R11 CAP-07 hold rules:
 * Held iff `riskScore >= 70` OR `confidence < confidenceThreshold` (default 0.85)
 * OR `deterministicFlags.length > 0`.
 */
export function evaluateScreeningOutcome(
  input: EvaluateScreeningOutcomeInput,
): ScreeningOutcomeEvaluation {
  const threshold = input.confidenceThreshold ?? CAP07_DEFAULT_CONFIDENCE_THRESHOLD;
  const heldByRisk = input.riskScore >= CAP07_HOLD_RISK_THRESHOLD;
  const heldByConfidence = input.confidence < threshold;
  const heldByDeterministic = input.deterministicFlags.length > 0;
  const held = heldByRisk || heldByConfidence || heldByDeterministic;

  if (!held) {
    return {
      outcome: "Clear",
      heldByRisk: false,
      heldByConfidence: false,
      heldByDeterministic: false,
      reasonCategories: [],
    };
  }

  const categories = new Set<string>();
  for (const flag of input.deterministicFlags) {
    categories.add(flag.category);
  }
  if (heldByRisk) {
    categories.add("HIGH_FRAUD_RISK");
  }
  if (heldByConfidence) {
    categories.add("LOW_CONFIDENCE");
  }
  for (const raw of input.modelCategories ?? []) {
    const normalized = normalizeReasonCategory(raw);
    if (normalized) categories.add(normalized);
  }

  return {
    outcome: "Held",
    heldByRisk,
    heldByConfidence,
    heldByDeterministic,
    reasonCategories: [...categories],
  };
}

// ── Publication prerequisites ────────────────────────────────────────────

export interface PublicationClaritySnapshot {
  status: "Unchecked" | "Pending" | "Completed" | "Failed";
  stale: boolean;
  gatePassed: boolean;
  clearCount: number;
  coreClearCount: number;
}

export interface PublicationBudgetRealismSnapshot {
  status: "NotChecked" | "Pending" | "Completed" | "Failed";
  stale: boolean;
  rating: BudgetRealismRatingCode | null;
}

export interface PublicationPrerequisitesInput {
  clientGate: GateCheckResult<PrdGateFailureCode>;
  acknowledged: boolean;
  milestoneCheck: MilestonePlanCheck;
  clarity: PublicationClaritySnapshot;
  budgetRealism: PublicationBudgetRealismSnapshot;
}

export type PublicationPrerequisiteCode =
  | "CLIENT_GATE_LOCKED"
  | "ACKNOWLEDGMENT_REQUIRED"
  | "MILESTONE_PLAN_INVALID"
  | "CLARITY_MISSING_OR_STALE"
  | "CLARITY_GATE_FAILED"
  | "BUDGET_REALISM_MISSING_OR_STALE";

export interface PublicationPrerequisiteFailure {
  code: PublicationPrerequisiteCode;
  message: string;
}

export interface PublicationPrerequisiteCheck {
  ok: boolean;
  failures: PublicationPrerequisiteFailure[];
}

/**
 * Enforces every pre-screening publication requirement (R06–R09):
 * 1. Verified active Client profile (`clientGate.allowed === true`)
 * 2. Explicit Client acknowledgment of the latest version
 * 3. Valid milestone plan (exact integer-paisa sum AND no milestone past deadline)
 * 4. Completed, non-stale CAP-01 readiness check with `gatePassed === true` (14/14 core & >=16/20 clear)
 * 5. Completed, non-stale CAP-02 budget realism check (`InsufficientSampleData` counts as valid completed)
 */
export function validatePublicationPrerequisites(
  input: PublicationPrerequisitesInput,
): PublicationPrerequisiteCheck {
  const failures: PublicationPrerequisiteFailure[] = [];

  if (!input.clientGate.allowed) {
    failures.push({
      code: "CLIENT_GATE_LOCKED",
      message: input.clientGate.message,
    });
  }

  if (input.acknowledged !== true) {
    failures.push({
      code: "ACKNOWLEDGMENT_REQUIRED",
      message: "Confirm that this is the latest PRD version before submitting for publication.",
    });
  }

  if (!input.milestoneCheck.ok) {
    failures.push({
      code: "MILESTONE_PLAN_INVALID",
      message:
        input.milestoneCheck.issues[0]?.message ??
        "Milestones must sum exactly to the project budget and fall on or before the deadline.",
    });
  }

  if (input.clarity.status !== "Completed" || input.clarity.stale) {
    failures.push({
      code: "CLARITY_MISSING_OR_STALE",
      message: "Run a current CAP-01 scope clarity check on this version before publishing.",
    });
  } else if (
    !input.clarity.gatePassed ||
    input.clarity.coreClearCount < READINESS_CORE_COUNT ||
    input.clarity.clearCount < READINESS_GATE_MIN_CLEAR
  ) {
    failures.push({
      code: "CLARITY_GATE_FAILED",
      message: `PRD readiness gate requires all ${READINESS_CORE_COUNT} core items and at least ${READINESS_GATE_MIN_CLEAR} clear items.`,
    });
  }

  if (
    input.budgetRealism.status !== "Completed" ||
    input.budgetRealism.stale ||
    input.budgetRealism.rating === null
  ) {
    failures.push({
      code: "BUDGET_REALISM_MISSING_OR_STALE",
      message: "Run a current CAP-02 budget realism check on this version before publishing.",
    });
  }

  return { ok: failures.length === 0, failures };
}

// ── Version supersession guard (R12) ─────────────────────────────────────

/**
 * Guarantees an older held version can NEVER supersede a newer published version (R12).
 */
export function canVersionSupersedePublished(input: {
  candidateVersion: number;
  currentPublishedVersion: number | null;
}): boolean {
  if (!Number.isInteger(input.candidateVersion) || input.candidateVersion < 1) {
    return false;
  }
  if (input.currentPublishedVersion === null) {
    return true;
  }
  return input.candidateVersion > input.currentPublishedVersion;
}

// ── Holistic PRD text builder (CAP-07 prompt & published PRD embeddings) ─

export function buildPrdEmbeddingText(content: PrdContent): string {
  const lines: string[] = [];
  if (content.title) lines.push(`Title: ${content.title}`);
  if (content.category) lines.push(`Category: ${content.category}`);
  if (content.budgetPaisa !== null) lines.push(`Budget: ${formatPkr(content.budgetPaisa)}`);
  if (content.deadline) lines.push(`Deadline: ${content.deadline}`);
  if (content.requiredSkills.length > 0) {
    lines.push(`Required skills: ${content.requiredSkills.join(", ")}`);
  }
  for (const key of PRD_TEXT_SECTION_KEYS) {
    const value = content[key];
    if (value) lines.push(`${PRD_FIELD_LABELS[key]}:\n${value}`);
  }
  if (content.milestones.length > 0) {
    const milestoneText = content.milestones
      .map((m, idx) => {
        const amt = m.amountPaisa !== null ? formatPkr(m.amountPaisa) : "unspecified";
        const due = m.dueDate ?? "unspecified";
        return `M${idx + 1}: ${m.title || "Untitled"} (${amt}, due ${due}) — ${m.acceptanceCriteria}`;
      })
      .join("\n");
    lines.push(`Milestones:\n${milestoneText}`);
  }
  const combined = lines.join("\n\n").trim();
  return combined.length > 0 ? combined.slice(0, 40_000) : content.title || "Untitled PRD";
}

// ── CAP-07 strict flat Zod schemas & AI function definition ──────────────

export const cap07InputSchema = z
  .object({
    projectId: z.string().min(1).max(64),
    prdVersionId: z.string().min(1).max(64),
    prdVersionNumber: z.number().int().min(1),
    title: z.string().max(PRD_TITLE_MAX_LENGTH),
    category: z.string().max(120),
    budgetPkr: z.string().max(60),
    deadline: z.string().max(20),
    prdText: z.string().min(1).max(40_000),
    deterministicFlagCodes: z.array(z.string().max(64)).max(20),
  })
  .strict();

export const cap07OutputSchema = z
  .object({
    riskScore: z
      .number()
      .int()
      .min(0)
      .max(100)
      .describe("Integer fraud and policy risk score from 0 (safe) to 100 (severe risk)."),
    confidence: z
      .number()
      .min(0)
      .max(1)
      .describe("Confidence in the screening verdict, from 0 to 1."),
    reasonCategories: z
      .array(z.string().trim().min(1).max(64))
      .max(8)
      .describe(
        "Uppercase category codes for detected fraud/policy risks (e.g. OFF_PLATFORM_CONTACT, PAYMENT_EVASION, PROHIBITED_CONTENT, SCAM_INDICATORS), or an empty array when clear.",
      ),
    summary: z
      .string()
      .trim()
      .min(1)
      .max(600)
      .describe("One to three plain sentences explaining the screening verdict."),
  })
  .strict();

export type Cap07Input = z.infer<typeof cap07InputSchema>;
export type Cap07Output = z.infer<typeof cap07OutputSchema>;

export function buildCap07Input(params: {
  projectId: string;
  prdVersionId: string;
  prdVersionNumber: number;
  content: PrdContent;
  deterministicFlags: readonly DeterministicScreeningFlag[];
}): Cap07Input {
  return {
    projectId: params.projectId,
    prdVersionId: params.prdVersionId,
    prdVersionNumber: params.prdVersionNumber,
    title: params.content.title,
    category: params.content.category,
    budgetPkr:
      params.content.budgetPaisa !== null ? formatPkr(params.content.budgetPaisa) : "Not set",
    deadline: params.content.deadline ?? "Not set",
    prdText: buildPrdEmbeddingText(params.content),
    deterministicFlagCodes: params.deterministicFlags.map((flag) => flag.code),
  };
}

export function buildCap07Prompt(input: Cap07Input): string {
  const lines = [
    `Screen PRD v${input.prdVersionNumber} for fraud, off-platform contact or payment evasion, scam indicators, and prohibited/illicit requests.`,
    `Project title: ${input.title || "(untitled)"}`,
    `Category: ${input.category || "(none)"}`,
    `Budget: ${input.budgetPkr}`,
    `Deadline: ${input.deadline}`,
    `Deterministic signals already detected: ${
      input.deterministicFlagCodes.length > 0 ? input.deterministicFlagCodes.join(", ") : "none"
    }`,
    "",
    "Adopted PRD content:",
    '"""',
    input.prdText,
    '"""',
    "",
    "Return an integer riskScore (0–100), a confidence score (0–1), uppercase reasonCategories (empty if safe), and a concise plain-language summary.",
  ];
  return lines.join("\n");
}

/** CAP-07 publication screening definition registered in `AI_FUNCTION_DEFINITIONS`. */
export const cap07ScreeningDefinition: AiFunctionDefinition<Cap07Input, Cap07Output> = {
  id: "CAP-07",
  inputSchema: cap07InputSchema,
  outputSchema: cap07OutputSchema,
  buildPrompt: buildCap07Prompt,
  confidenceOf: (output) => output.confidence,
};
