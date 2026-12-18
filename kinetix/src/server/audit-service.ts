import "server-only";
import { audit } from "./infra/audit";
import { db } from "./infra/db";
import { UserError } from "./infra/errors";

const VIEW_LIMIT = 100, EXPORT_LIMIT = 5000;

/** Reads audit history for a stated purpose. The access is itself recorded. */
export async function inspectAudit(adminId: string, rawPurpose: string, action?: string, mode: "View" | "Export" = "View") {
  const purpose = rawPurpose.trim();
  if (!purpose) throw new UserError("Enter the purpose of this access.");
  await audit(db, { actorId: adminId, action: mode === "View" ? "AUDIT_READ" : "AUDIT_EXPORTED", targetType: "AuditEvent", targetId: action || "all", reason: purpose });
  return db.auditEvent.findMany({ where: action ? { action } : {}, orderBy: { at: "desc" }, take: mode === "View" ? VIEW_LIMIT : EXPORT_LIMIT });
}

/** Quotes a value and stops spreadsheets from running it as a formula. */
const cell = (value: unknown) => {
  const text = String(value ?? "");
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
};

export async function exportAudit(adminId: string, purpose: string, action?: string) {
  const rows = await inspectAudit(adminId, purpose, action, "Export");
  return [["Time (UTC)", "Actor", "Action", "Target type", "Target", "Outcome", "Reason"], ...rows.map((r) => [r.at.toISOString(), r.actorId, r.action, r.targetType, r.targetId, r.outcome, r.reason])]
    .map((row) => row.map(cell).join(",")).join("\r\n");
}
