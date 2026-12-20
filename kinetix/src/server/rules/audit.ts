export const AUDIT_PURPOSE_MIN_LENGTH = 5;
export const AUDIT_PURPOSE_MAX_LENGTH = 500;
export const AUDIT_DEFAULT_QUERY_LIMIT = 100;
export const AUDIT_MAX_QUERY_LIMIT = 500;
export const AUDIT_DEFAULT_EXPORT_LIMIT = 1_000;
export const AUDIT_MAX_EXPORT_LIMIT = 2_000;

export const AUDIT_CSV_HEADERS = [
  "id",
  "at",
  "actorId",
  "action",
  "targetType",
  "targetId",
  "outcome",
  "reason",
  "detail",
] as const;

export type AuditRuleErrorCode =
  | "INVALID_AUDIT_PURPOSE"
  | "INVALID_AUDIT_LIMIT"
  | "INVALID_AUDIT_DATE_RANGE";

export class AuditRuleError extends Error {
  readonly code: AuditRuleErrorCode;

  constructor(code: AuditRuleErrorCode, message: string) {
    super(message);
    this.name = "AuditRuleError";
    this.code = code;
  }
}

export interface AuditEventCsvRow {
  id: string;
  at: Date | string;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  outcome: string;
  reason: string | null;
  detail: unknown;
}

/**
 * Requires a non-empty, meaningful audit inspection or export purpose (>= 5 chars after whitespace normalization).
 */
export function validateAuditPurpose(purpose: string): string {
  if (typeof purpose !== "string") {
    throw new AuditRuleError(
      "INVALID_AUDIT_PURPOSE",
      `Audit purpose must be at least ${AUDIT_PURPOSE_MIN_LENGTH} characters.`,
    );
  }

  const normalized = purpose.trim().replace(/\s+/g, " ");
  if (normalized.length < AUDIT_PURPOSE_MIN_LENGTH) {
    throw new AuditRuleError(
      "INVALID_AUDIT_PURPOSE",
      `Audit purpose must be at least ${AUDIT_PURPOSE_MIN_LENGTH} characters.`,
    );
  }

  if (normalized.length > AUDIT_PURPOSE_MAX_LENGTH) {
    throw new AuditRuleError(
      "INVALID_AUDIT_PURPOSE",
      `Audit purpose must be at most ${AUDIT_PURPOSE_MAX_LENGTH} characters.`,
    );
  }

  return normalized;
}

export function validateAuditLimit(
  limit: number | undefined,
  defaultLimit: number,
  maxLimit: number,
): number {
  if (limit === undefined) {
    return defaultLimit;
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > maxLimit) {
    throw new AuditRuleError(
      "INVALID_AUDIT_LIMIT",
      `Audit query limit must be an integer between 1 and ${maxLimit}.`,
    );
  }
  return limit;
}

export function validateAuditDateRange(
  from?: Date | string,
  to?: Date | string,
): { from?: Date; to?: Date } {
  const parsedFrom = parseOptionalDate(from, "from");
  const parsedTo = parseOptionalDate(to, "to");

  if (parsedFrom && parsedTo && parsedFrom > parsedTo) {
    throw new AuditRuleError(
      "INVALID_AUDIT_DATE_RANGE",
      "The start date ('from') must not be later than the end date ('to').",
    );
  }

  return { from: parsedFrom, to: parsedTo };
}

function parseOptionalDate(
  value: Date | string | undefined,
  label: string,
): Date | undefined {
  if (value === undefined) {
    return undefined;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AuditRuleError(
      "INVALID_AUDIT_DATE_RANGE",
      `Invalid '${label}' timestamp.`,
    );
  }
  return date;
}

// Neutralize spreadsheet formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`) even after leading whitespace.
const FORMULA_TRIGGER_PATTERN = /^\s*[=+\-@\t\r]/;
const CSV_NEEDS_QUOTING_PATTERN = /[",\r\n]/;

function stringifyCsvValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}

/**
 * Neutralizes spreadsheet formula injection (OWASP CSV injection) by prefixing `'`
 * before formula-leading characters (including leading whitespace before them),
 * and applies RFC 4180 quoting and double-quote escaping.
 */
export function neutralizeCsvCell(value: unknown): string {
  const raw = stringifyCsvValue(value);
  const neutralized = FORMULA_TRIGGER_PATTERN.test(raw) ? `'${raw}` : raw;

  if (CSV_NEEDS_QUOTING_PATTERN.test(neutralized)) {
    return `"${neutralized.replaceAll('"', '""')}"`;
  }

  return neutralized;
}

/**
 * Formats audit events into deterministic RFC 4180 CSV with neutralized cells.
 */
export function formatAuditEventsCsv(
  events: readonly AuditEventCsvRow[],
): string {
  const headerLine = AUDIT_CSV_HEADERS.join(",");
  if (events.length === 0) {
    return headerLine;
  }

  const rows = events.map((event) =>
    [
      event.id,
      event.at,
      event.actorId,
      event.action,
      event.targetType,
      event.targetId,
      event.outcome,
      event.reason,
      event.detail,
    ]
      .map(neutralizeCsvCell)
      .join(","),
  );

  return [headerLine, ...rows].join("\r\n");
}
