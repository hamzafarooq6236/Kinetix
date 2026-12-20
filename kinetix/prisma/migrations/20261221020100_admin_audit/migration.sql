-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "outcome" TEXT NOT NULL DEFAULT 'Success',
    "reason" TEXT,
    "detail" JSONB,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AuditEvent_at_idx" ON "AuditEvent"("at");

-- CreateIndex
CREATE INDEX "AuditEvent_action_idx" ON "AuditEvent"("action");

-- CreateIndex
CREATE INDEX "AuditEvent_targetType_targetId_idx" ON "AuditEvent"("targetType", "targetId");

-- Enforce database-level append-only immutability on AuditEvent rows.
-- Row-level BEFORE UPDATE OR DELETE triggers do not block TRUNCATE ... RESTART IDENTITY CASCADE in test resets.
CREATE OR REPLACE FUNCTION audit_event_append_only_guard() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'AuditEvent rows are append-only: % is prohibited', TG_OP
        USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_event_append_only
    BEFORE UPDATE OR DELETE ON "AuditEvent"
    FOR EACH ROW
    EXECUTE FUNCTION audit_event_append_only_guard();
