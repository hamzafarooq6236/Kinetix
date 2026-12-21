import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/infra/db";
import {
  AUDIT_DEFAULT_EXPORT_LIMIT,
  AUDIT_DEFAULT_QUERY_LIMIT,
  AUDIT_MAX_EXPORT_LIMIT,
  AUDIT_MAX_QUERY_LIMIT,
  AuditRuleError,
  formatAuditEventsCsv,
  validateAuditDateRange,
  validateAuditLimit,
  validateAuditPurpose,
} from "@/server/rules/audit";
import { MATCHING_AUDIT_ACTIONS } from "@/server/rules/matching";

export const AUDIT_ACTIONS = {
  ADMIN_PROVISIONED: "ADMIN_PROVISIONED",
  AUDIT_LOG_VIEWED: "AUDIT_LOG_VIEWED",
  AUDIT_LOG_EXPORTED: "AUDIT_LOG_EXPORTED",
  IDENTITY_SUBMITTED: "IDENTITY_SUBMITTED",
  IDENTITY_DECIDED: "IDENTITY_DECIDED",
  EVIDENCE_SUBMITTED: "EVIDENCE_SUBMITTED",
  EVIDENCE_VIEWED: "EVIDENCE_VIEWED",
  EVIDENCE_DECIDED: "EVIDENCE_DECIDED",
  EVIDENCE_EXPIRED: "EVIDENCE_EXPIRED",
  ROLE_ACTIVATED: "ROLE_ACTIVATED",
  PROJECT_CREATED: "PROJECT_CREATED",
  PRD_VERSION_SAVED: "PRD_VERSION_SAVED",
  SCOPESCRIBE_SUGGESTION_ADOPTED: "SCOPESCRIBE_SUGGESTION_ADOPTED",
  PRD_PUBLISHED: "PRD_PUBLISHED",
  PRD_HELD: "PRD_HELD",
  PRD_SCREENING_RETRY_PENDING: "PRD_SCREENING_RETRY_PENDING",
  PRD_SCREENING_DECIDED: "PRD_SCREENING_DECIDED",
  PRD_FORKED_FROM_HELD: "PRD_FORKED_FROM_HELD",
  ...MATCHING_AUDIT_ACTIONS,
} as const;

export type AuditActionName = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

export type AuditServiceErrorCode =
  | "INVALID_AUDIT_PURPOSE"
  | "INVALID_AUDIT_LIMIT"
  | "INVALID_AUDIT_DATE_RANGE"
  | "ADMIN_REQUIRED";

export class AuditServiceError extends Error {
  readonly code: AuditServiceErrorCode;
  readonly status: number;

  constructor(code: AuditServiceErrorCode, status: number, message: string) {
    super(message);
    this.name = "AuditServiceError";
    this.code = code;
    this.status = status;
  }
}

export type AuditDbClient = Pick<Prisma.TransactionClient, "auditEvent">;

export interface RecordAuditEventInput {
  actorId?: string | null;
  action: string;
  targetType: string;
  targetId: string;
  outcome?: string;
  reason?: string | null;
  detail?: Prisma.InputJsonValue | null;
}

export interface AuditEventRecord {
  id: string;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  outcome: string;
  reason: string | null;
  detail: Prisma.JsonValue | null;
  at: Date;
}

export interface AuditLogFilterInput {
  adminId: string;
  purpose: string;
  action?: string;
  targetType?: string;
  from?: Date | string;
  to?: Date | string;
  limit?: number;
}

export interface QueryAuditLogResult {
  events: AuditEventRecord[];
  auditEventId: string;
  purpose: string;
}

export interface ExportAuditLogCsvResult {
  csv: string;
  rowCount: number;
  auditEventId: string;
  purpose: string;
  filename: string;
}

function mapAuditRuleError(error: unknown): never {
  if (error instanceof AuditRuleError) {
    throw new AuditServiceError(error.code, 400, error.message);
  }
  throw error;
}

async function assertVerifiedAdminActor(adminId: string): Promise<void> {
  if (typeof adminId !== "string" || adminId.trim().length === 0) {
    throw new AuditServiceError(
      "ADMIN_REQUIRED",
      403,
      "Administrator privileges are required to access audit logs.",
    );
  }

  const actor = await db.account.findUnique({
    where: { id: adminId },
    select: {
      id: true,
      isAdmin: true,
      status: true,
      emailVerified: true,
      activeRole: true,
    },
  });

  if (
    !actor ||
    !actor.isAdmin ||
    actor.status !== "Active" ||
    !actor.emailVerified ||
    actor.activeRole !== null
  ) {
    throw new AuditServiceError(
      "ADMIN_REQUIRED",
      403,
      "Administrator privileges are required to access audit logs.",
    );
  }
}

function buildAuditWhereClause(filters: {
  action?: string;
  targetType?: string;
  from?: Date;
  to?: Date;
}): Prisma.AuditEventWhereInput {
  const where: Prisma.AuditEventWhereInput = {};

  if (filters.action) {
    where.action = filters.action;
  }
  if (filters.targetType) {
    where.targetType = filters.targetType;
  }
  if (filters.from || filters.to) {
    where.at = {
      ...(filters.from ? { gte: filters.from } : {}),
      ...(filters.to ? { lte: filters.to } : {}),
    };
  }

  return where;
}

function normalizeOptionalFilter(value?: string): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Appends a single immutable `AuditEvent` row.
 * Accepts an optional enclosing Prisma transaction client (`tx`).
 */
export async function recordAuditEvent(
  input: RecordAuditEventInput,
  tx: AuditDbClient = db,
): Promise<AuditEventRecord> {
  const detailValue =
    input.detail === undefined || input.detail === null
      ? Prisma.DbNull
      : input.detail;

  return tx.auditEvent.create({
    data: {
      actorId: input.actorId ?? null,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      outcome: input.outcome ?? "Success",
      reason: input.reason ?? null,
      detail: detailValue,
    },
  });
}

/**
 * Queries the append-only audit log for a verified Admin with a stated purpose.
 * Always records an `AUDIT_LOG_VIEWED` audit event FIRST before returning newest-first rows.
 */
export async function queryAuditLog(
  input: AuditLogFilterInput,
): Promise<QueryAuditLogResult> {
  await assertVerifiedAdminActor(input.adminId);

  let validatedPurpose: string;
  let validatedLimit: number;
  let dateRange: { from?: Date; to?: Date };

  try {
    validatedPurpose = validateAuditPurpose(input.purpose);
    validatedLimit = validateAuditLimit(
      input.limit,
      AUDIT_DEFAULT_QUERY_LIMIT,
      AUDIT_MAX_QUERY_LIMIT,
    );
    dateRange = validateAuditDateRange(input.from, input.to);
  } catch (error) {
    mapAuditRuleError(error);
  }

  const normalizedAction = normalizeOptionalFilter(input.action);
  const normalizedTargetType = normalizeOptionalFilter(input.targetType);

  const viewAudit = await recordAuditEvent({
    actorId: input.adminId,
    action: AUDIT_ACTIONS.AUDIT_LOG_VIEWED,
    targetType: "AuditLog",
    targetId: "audit_log",
    outcome: "Success",
    reason: validatedPurpose,
    detail: {
      filters: {
        action: normalizedAction ?? null,
        targetType: normalizedTargetType ?? null,
        from: dateRange.from?.toISOString() ?? null,
        to: dateRange.to?.toISOString() ?? null,
        limit: validatedLimit,
      },
    },
  });

  const events = await db.auditEvent.findMany({
    where: buildAuditWhereClause({
      action: normalizedAction,
      targetType: normalizedTargetType,
      from: dateRange.from,
      to: dateRange.to,
    }),
    orderBy: [{ at: "desc" }, { id: "desc" }],
    take: validatedLimit,
  });

  return {
    events,
    auditEventId: viewAudit.id,
    purpose: validatedPurpose,
  };
}

/**
 * Exports matching audit events as formula-neutralized RFC 4180 CSV for a verified Admin.
 * Always records an `AUDIT_LOG_EXPORTED` audit event FIRST before serializing CSV output.
 */
export async function exportAuditLogCsv(
  input: AuditLogFilterInput,
): Promise<ExportAuditLogCsvResult> {
  await assertVerifiedAdminActor(input.adminId);

  let validatedPurpose: string;
  let validatedLimit: number;
  let dateRange: { from?: Date; to?: Date };

  try {
    validatedPurpose = validateAuditPurpose(input.purpose);
    validatedLimit = validateAuditLimit(
      input.limit,
      AUDIT_DEFAULT_EXPORT_LIMIT,
      AUDIT_MAX_EXPORT_LIMIT,
    );
    dateRange = validateAuditDateRange(input.from, input.to);
  } catch (error) {
    mapAuditRuleError(error);
  }

  const normalizedAction = normalizeOptionalFilter(input.action);
  const normalizedTargetType = normalizeOptionalFilter(input.targetType);

  const exportAudit = await recordAuditEvent({
    actorId: input.adminId,
    action: AUDIT_ACTIONS.AUDIT_LOG_EXPORTED,
    targetType: "AuditLog",
    targetId: "audit_log",
    outcome: "Success",
    reason: validatedPurpose,
    detail: {
      filters: {
        action: normalizedAction ?? null,
        targetType: normalizedTargetType ?? null,
        from: dateRange.from?.toISOString() ?? null,
        to: dateRange.to?.toISOString() ?? null,
        limit: validatedLimit,
      },
    },
  });

  const events = await db.auditEvent.findMany({
    where: buildAuditWhereClause({
      action: normalizedAction,
      targetType: normalizedTargetType,
      from: dateRange.from,
      to: dateRange.to,
    }),
    orderBy: [{ at: "desc" }, { id: "desc" }],
    take: validatedLimit,
  });

  const stamp = new Date().toISOString().slice(0, 10);

  return {
    csv: formatAuditEventsCsv(events),
    rowCount: events.length,
    auditEventId: exportAudit.id,
    purpose: validatedPurpose,
    filename: `kinetix-audit-log-${stamp}.csv`,
  };
}
