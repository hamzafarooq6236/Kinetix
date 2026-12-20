export const MOCK_IDENTITY_REFERENCE_PATTERN = /^MOCK-[A-Z0-9-]{3,40}$/;

export const EVIDENCE_MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_EVIDENCE_MIMES: ReadonlySet<string> = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
]);

export const EVIDENCE_MIME_TO_EXT: ReadonlyMap<string, "pdf" | "png" | "jpg"> =
  new Map([
    ["application/pdf", "pdf"],
    ["image/png", "png"],
    ["image/jpeg", "jpg"],
  ]);

export type AllowedEvidenceMime = "application/pdf" | "image/png" | "image/jpeg";

export const DECISION_REASON_MIN_LENGTH = 5;
export const DECISION_REASON_MAX_LENGTH = 500;
export const EVIDENCE_MAX_SKILLS = 15;

export type VerificationRuleErrorCode =
  | "INVALID_IDENTITY_REFERENCE"
  | "SYNTHETIC_DECLARATION_REQUIRED"
  | "INVALID_DECISION_REASON"
  | "INVALID_EVIDENCE_METADATA"
  | "INVALID_EVIDENCE_DATE"
  | "EVIDENCE_EMPTY"
  | "EVIDENCE_TOO_LARGE"
  | "INVALID_EVIDENCE_TYPE";

export class VerificationRuleError extends Error {
  readonly code: VerificationRuleErrorCode;

  constructor(code: VerificationRuleErrorCode, message: string) {
    super(message);
    this.name = "VerificationRuleError";
    this.code = code;
  }
}

export interface MockIdentitySubmissionInput {
  reference: string;
  syntheticDeclared: boolean;
}

export interface ValidatedMockIdentitySubmission {
  reference: string;
  syntheticDeclared: true;
}

/**
 * Enforces synthetic mock identity reference `/^MOCK-[A-Z0-9-]{3,40}$/` (uppercase trimmed)
 * and explicit `syntheticDeclared === true` (R04).
 */
export function validateMockIdentitySubmission(
  input: MockIdentitySubmissionInput,
): ValidatedMockIdentitySubmission {
  if (input.syntheticDeclared !== true) {
    throw new VerificationRuleError(
      "SYNTHETIC_DECLARATION_REQUIRED",
      "You must explicitly confirm that this identity reference is synthetic.",
    );
  }

  const normalized =
    typeof input.reference === "string"
      ? input.reference.trim().toUpperCase()
      : "";

  if (!MOCK_IDENTITY_REFERENCE_PATTERN.test(normalized)) {
    throw new VerificationRuleError(
      "INVALID_IDENTITY_REFERENCE",
      "Identity reference must match MOCK- followed by 3 to 40 uppercase letters, digits, or hyphens.",
    );
  }

  return {
    reference: normalized,
    syntheticDeclared: true,
  };
}

/**
 * Enforces a trimmed non-empty decision reason of at least 5 characters (R04 / R05).
 */
export function validateDecisionReason(reason: string): string {
  const normalized =
    typeof reason === "string" ? reason.trim().replace(/\s+/g, " ") : "";

  if (normalized.length < DECISION_REASON_MIN_LENGTH) {
    throw new VerificationRuleError(
      "INVALID_DECISION_REASON",
      `A decision reason of at least ${DECISION_REASON_MIN_LENGTH} characters is required.`,
    );
  }

  if (normalized.length > DECISION_REASON_MAX_LENGTH) {
    throw new VerificationRuleError(
      "INVALID_DECISION_REASON",
      `Decision reason must be at most ${DECISION_REASON_MAX_LENGTH} characters.`,
    );
  }

  return normalized;
}

/**
 * Validates non-empty evidence file size up to EVIDENCE_MAX_BYTES (10 MB).
 */
export function validateEvidenceFileSize(sizeBytes: number): void {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    throw new VerificationRuleError(
      "EVIDENCE_EMPTY",
      "Uploaded competence evidence file is empty.",
    );
  }
  if (sizeBytes > EVIDENCE_MAX_BYTES) {
    throw new VerificationRuleError(
      "EVIDENCE_TOO_LARGE",
      "Competence evidence file must be 10 MB or smaller.",
    );
  }
}

/**
 * Normalizes a client-declared MIME type (returning null for empty or generic octet-stream).
 */
export function normalizeDeclaredEvidenceMime(
  raw: string | null | undefined,
): string | null {
  const cleaned = (raw ?? "").trim().toLowerCase();
  if (!cleaned || cleaned === "application/octet-stream") {
    return null;
  }
  if (cleaned === "image/jpg") {
    return "image/jpeg";
  }
  return cleaned;
}

/**
 * Sanitizes an arbitrary filename for safe inclusion in Content-Disposition headers.
 */
export function sanitizeDownloadFilename(
  name: string | null | undefined,
  fallbackExt: string = "bin",
): string {
  const raw = typeof name === "string" ? name : "";
  // Extract basename after any UNIX or Windows path separators
  const base = raw.split(/[\\/]/).pop() ?? "";
  // Strip CR/LF/control chars and replace unsafe chars with underscores
  const cleaned = base
    .replace(/[\r\n\t\x00-\x1f\x7f]/g, "_")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[_.-]+/, "")
    .replace(/[_ ]+$/, "")
    .replace(/_+\./g, ".")
    .slice(0, 120);

  if (!cleaned || cleaned === "." || cleaned === "..") {
    const safeExt = fallbackExt.replace(/[^A-Za-z0-9]/g, "") || "bin";
    return `evidence.${safeExt}`;
  }

  return cleaned;
}

/**
 * Returns 00:00:00.000 UTC for the given date.
 */
export function getUtcStartOfDay(now: Date = new Date()): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

/**
 * Converts a YYYY-MM-DD string or Date into UTC midnight Date (for PostgreSQL DATE columns).
 */
export function parseUtcDateOnly(
  value: string | Date,
  fieldName: string,
): Date {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new VerificationRuleError(
        "INVALID_EVIDENCE_DATE",
        `Invalid ${fieldName}.`,
      );
    }
    return getUtcStartOfDay(value);
  }

  if (typeof value !== "string") {
    throw new VerificationRuleError(
      "INVALID_EVIDENCE_DATE",
      `Invalid ${fieldName}.`,
    );
  }

  const trimmed = value.trim();
  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoDateMatch) {
    const year = Number(isoDateMatch[1]);
    const month = Number(isoDateMatch[2]);
    const day = Number(isoDateMatch[3]);
    const candidate = new Date(Date.UTC(year, month - 1, day));
    if (
      candidate.getUTCFullYear() !== year ||
      candidate.getUTCMonth() !== month - 1 ||
      candidate.getUTCDate() !== day
    ) {
      throw new VerificationRuleError(
        "INVALID_EVIDENCE_DATE",
        `Invalid calendar date for ${fieldName}.`,
      );
    }
    return candidate;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new VerificationRuleError(
      "INVALID_EVIDENCE_DATE",
      `Invalid ${fieldName}.`,
    );
  }
  return getUtcStartOfDay(parsed);
}

/**
 * Date-level UTC expiry comparison: expired strictly when `expiryDate < UTC today`.
 */
export function isEvidenceExpired(
  expiryDate: Date | string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (expiryDate === null || expiryDate === undefined) {
    return false;
  }
  const expiryUtc =
    expiryDate instanceof Date
      ? getUtcStartOfDay(expiryDate)
      : parseUtcDateOnly(expiryDate, "expiryDate");
  const todayUtc = getUtcStartOfDay(now);
  return expiryUtc.getTime() < todayUtc.getTime();
}

export interface EvidenceMetadataInput {
  title: string;
  issuer: string;
  skills?: readonly string[];
  issueDate: string | Date;
  expiryDate?: string | Date | null;
  reference?: string | null;
  issuerScore?: string | null;
}

export interface ValidatedEvidenceMetadata {
  title: string;
  issuer: string;
  skills: string[];
  issueDate: Date;
  expiryDate: Date | null;
  reference: string | null;
  issuerScore: string | null;
}

function normalizeOptionalShortText(
  value: string | null | undefined,
  maxLength: number,
): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

export function validateEvidenceMetadata(
  input: EvidenceMetadataInput,
): ValidatedEvidenceMetadata {
  const title =
    typeof input.title === "string"
      ? input.title.trim().replace(/\s+/g, " ")
      : "";
  const issuer =
    typeof input.issuer === "string"
      ? input.issuer.trim().replace(/\s+/g, " ")
      : "";

  if (title.length < 3 || title.length > 140) {
    throw new VerificationRuleError(
      "INVALID_EVIDENCE_METADATA",
      "Credential title must be between 3 and 140 characters.",
    );
  }

  if (issuer.length < 2 || issuer.length > 120) {
    throw new VerificationRuleError(
      "INVALID_EVIDENCE_METADATA",
      "Credential issuer must be between 2 and 120 characters.",
    );
  }

  const issueDate = parseUtcDateOnly(input.issueDate, "issueDate");
  const expiryDate =
    input.expiryDate !== undefined &&
    input.expiryDate !== null &&
    !(typeof input.expiryDate === "string" && input.expiryDate.trim() === "")
      ? parseUtcDateOnly(input.expiryDate, "expiryDate")
      : null;

  if (expiryDate && expiryDate.getTime() < issueDate.getTime()) {
    throw new VerificationRuleError(
      "INVALID_EVIDENCE_DATE",
      "Expiry date cannot be earlier than the issue date.",
    );
  }

  const seenSkills = new Set<string>();
  const skills: string[] = [];
  for (const rawSkill of input.skills ?? []) {
    if (typeof rawSkill !== "string") continue;
    const cleaned = rawSkill.trim().replace(/\s+/g, " ");
    if (!cleaned || cleaned.length > 60) continue;
    const key = cleaned.toLowerCase();
    if (seenSkills.has(key)) continue;
    seenSkills.add(key);
    skills.push(cleaned);
    if (skills.length >= EVIDENCE_MAX_SKILLS) break;
  }

  return {
    title,
    issuer,
    skills,
    issueDate,
    expiryDate,
    reference: normalizeOptionalShortText(input.reference, 120),
    issuerScore: normalizeOptionalShortText(input.issuerScore, 60),
  };
}
