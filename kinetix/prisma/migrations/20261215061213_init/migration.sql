CREATE EXTENSION IF NOT EXISTS vector;

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('Client', 'Freelancer');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('Active', 'Restricted', 'Suspended');

-- CreateEnum
CREATE TYPE "IdentityStatus" AS ENUM ('None', 'Pending', 'Approved', 'Rejected');

-- CreateEnum
CREATE TYPE "Availability" AS ENUM ('Available', 'Limited', 'Unavailable');

-- CreateEnum
CREATE TYPE "TokenPurpose" AS ENUM ('ConfirmEmail', 'ResetPassword', 'ChangeEmail');

-- CreateEnum
CREATE TYPE "EvidenceStatus" AS ENUM ('Pending', 'Approved', 'Rejected', 'Revoked');

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('Draft', 'Published', 'Cancelled');

-- CreateEnum
CREATE TYPE "PrdStatus" AS ENUM ('Draft', 'PendingScreening', 'PendingRetry', 'Held', 'Published', 'Rejected', 'Superseded');

-- CreateEnum
CREATE TYPE "ScreeningStatus" AS ENUM ('Clear', 'Held', 'Accepted', 'Rejected');

-- CreateEnum
CREATE TYPE "AiCallStatus" AS ENUM ('Running', 'Completed', 'NeedsHumanReview', 'Failed');

-- CreateEnum
CREATE TYPE "MatchDecision" AS ENUM ('None', 'Shortlisted', 'Rejected', 'Invited');

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailConfirmedAt" TIMESTAMP(3),
    "displayName" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Karachi',
    "passwordHash" TEXT NOT NULL,
    "status" "AccountStatus" NOT NULL DEFAULT 'Active',
    "identityStatus" "IdentityStatus" NOT NULL DEFAULT 'None',
    "isAdmin" BOOLEAN NOT NULL DEFAULT false,
    "activeRole" "Role",
    "failedLogins" INTEGER NOT NULL DEFAULT 0,
    "firstFailureAt" TIMESTAMP(3),
    "lockedUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientProfile" (
    "accountId" TEXT NOT NULL,
    "classification" TEXT NOT NULL DEFAULT 'Individual',
    "organizationName" TEXT,
    "activatedAt" TIMESTAMP(3),

    CONSTRAINT "ClientProfile_pkey" PRIMARY KEY ("accountId")
);

-- CreateTable
CREATE TABLE "FreelancerProfile" (
    "accountId" TEXT NOT NULL,
    "headline" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "skills" TEXT[],
    "categories" TEXT[],
    "availability" "Availability" NOT NULL DEFAULT 'Available',
    "minBudget" DECIMAL(14,2),
    "portfolioUrl" TEXT,
    "activatedAt" TIMESTAMP(3),

    CONSTRAINT "FreelancerProfile_pkey" PRIMARY KEY ("accountId")
);

-- CreateTable
CREATE TABLE "Session" (
    "tokenHash" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "Session_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "AccountToken" (
    "tokenHash" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "purpose" "TokenPurpose" NOT NULL,
    "newEmail" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountToken_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "LoginEvent" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoginEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdentityRequest" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "status" "IdentityStatus" NOT NULL DEFAULT 'Pending',
    "reason" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IdentityRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompetenceEvidence" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "issuer" TEXT NOT NULL,
    "skills" TEXT[],
    "issueDate" DATE NOT NULL,
    "expiryDate" DATE,
    "reference" TEXT,
    "issuerScore" TEXT,
    "fileName" TEXT NOT NULL,
    "fileMime" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "status" "EvidenceStatus" NOT NULL DEFAULT 'Pending',
    "reason" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompetenceEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreditEvent" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "eventKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "link" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailMessage" (
    "id" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "link" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Queued',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'Untitled project',
    "brief" JSONB NOT NULL,
    "status" "ProjectStatus" NOT NULL DEFAULT 'Draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrdVersion" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "brief" JSONB NOT NULL,
    "narrative" JSONB NOT NULL,
    "coverage" INTEGER NOT NULL,
    "clarity" INTEGER,
    "creepScore" DOUBLE PRECISION NOT NULL,
    "creepFlags" TEXT[],
    "budgetRating" TEXT,
    "budgetAdvice" TEXT,
    "sampleCount" INTEGER NOT NULL DEFAULT 0,
    "lowConfidence" BOOLEAN NOT NULL DEFAULT false,
    "status" "PrdStatus" NOT NULL DEFAULT 'Draft',
    "approvedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "aiCallId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrdVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Screening" (
    "id" TEXT NOT NULL,
    "prdVersionId" TEXT NOT NULL,
    "risk" INTEGER NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "reasons" TEXT[],
    "status" "ScreeningStatus" NOT NULL,
    "aiCallId" TEXT NOT NULL,
    "reviewerId" TEXT,
    "reviewReason" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Screening_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CategoryRate" (
    "id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "capturedOn" DATE NOT NULL,

    CONSTRAINT "CategoryRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchRun" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "prdVersionId" TEXT NOT NULL,
    "run" INTEGER NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "lowConfidence" BOOLEAN NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "aiCallId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchResult" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "relevance" DOUBLE PRECISION NOT NULL,
    "verification" DOUBLE PRECISION NOT NULL,
    "availability" DOUBLE PRECISION NOT NULL,
    "reputation" DOUBLE PRECISION NOT NULL,
    "budget" DOUBLE PRECISION NOT NULL,
    "total" DOUBLE PRECISION NOT NULL,
    "explanation" TEXT,
    "decision" "MatchDecision" NOT NULL DEFAULT 'None',

    CONSTRAINT "MatchResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invitation" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "creditExempt" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Embedding" (
    "textHash" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "embedding" vector NOT NULL,

    CONSTRAINT "Embedding_pkey" PRIMARY KEY ("textHash","model")
);

-- CreateTable
CREATE TABLE "AiFunction" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "module" INTEGER NOT NULL,
    "tier" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "outputType" TEXT NOT NULL,
    "humanGate" TEXT NOT NULL,
    "threshold" DOUBLE PRECISION NOT NULL,
    "model" TEXT NOT NULL,
    "configVersion" INTEGER NOT NULL DEFAULT 1,
    "implemented" BOOLEAN NOT NULL,

    CONSTRAINT "AiFunction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiConfigVersion" (
    "id" TEXT NOT NULL,
    "functionId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "threshold" DOUBLE PRECISION NOT NULL,
    "model" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiConfigVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiBudget" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "monthlyTokens" INTEGER NOT NULL DEFAULT 1000000,

    CONSTRAINT "AiBudget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiCall" (
    "id" TEXT NOT NULL,
    "functionId" TEXT NOT NULL,
    "configVersion" INTEGER NOT NULL,
    "accountId" TEXT NOT NULL,
    "cacheKey" TEXT NOT NULL,
    "cacheHit" BOOLEAN NOT NULL DEFAULT false,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "status" "AiCallStatus" NOT NULL DEFAULT 'Running',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "threshold" DOUBLE PRECISION NOT NULL,
    "confidence" DOUBLE PRECISION,
    "output" JSONB,
    "error" TEXT,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "costUsd" DECIMAL(12,6) NOT NULL DEFAULT 0,
    "humanOutcome" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "AiCall_pkey" PRIMARY KEY ("id")
);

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
CREATE UNIQUE INDEX "Account_email_key" ON "Account"("email");

-- CreateIndex
CREATE INDEX "Session_accountId_idx" ON "Session"("accountId");

-- CreateIndex
CREATE INDEX "AccountToken_accountId_purpose_idx" ON "AccountToken"("accountId", "purpose");

-- CreateIndex
CREATE INDEX "LoginEvent_accountId_at_idx" ON "LoginEvent"("accountId", "at");

-- CreateIndex
CREATE INDEX "IdentityRequest_status_createdAt_idx" ON "IdentityRequest"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CompetenceEvidence_storageKey_key" ON "CompetenceEvidence"("storageKey");

-- CreateIndex
CREATE INDEX "CompetenceEvidence_status_createdAt_idx" ON "CompetenceEvidence"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CreditEvent_eventKey_key" ON "CreditEvent"("eventKey");

-- CreateIndex
CREATE INDEX "CreditEvent_accountId_idx" ON "CreditEvent"("accountId");

-- CreateIndex
CREATE INDEX "Notification_accountId_createdAt_idx" ON "Notification"("accountId", "createdAt");

-- CreateIndex
CREATE INDEX "Project_ownerId_idx" ON "Project"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "PrdVersion_projectId_version_key" ON "PrdVersion"("projectId", "version");

-- CreateIndex
CREATE INDEX "Screening_status_createdAt_idx" ON "Screening"("status", "createdAt");

-- CreateIndex
CREATE INDEX "CategoryRate_category_idx" ON "CategoryRate"("category");

-- CreateIndex
CREATE UNIQUE INDEX "MatchRun_projectId_run_key" ON "MatchRun"("projectId", "run");

-- CreateIndex
CREATE UNIQUE INDEX "MatchResult_runId_accountId_key" ON "MatchResult"("runId", "accountId");

-- CreateIndex
CREATE UNIQUE INDEX "Invitation_projectId_accountId_key" ON "Invitation"("projectId", "accountId");

-- CreateIndex
CREATE UNIQUE INDEX "AiConfigVersion_functionId_version_key" ON "AiConfigVersion"("functionId", "version");

-- CreateIndex
CREATE INDEX "AiCall_accountId_startedAt_idx" ON "AiCall"("accountId", "startedAt");

-- CreateIndex
CREATE INDEX "AiCall_cacheKey_idx" ON "AiCall"("cacheKey");

-- CreateIndex
CREATE INDEX "AuditEvent_at_idx" ON "AuditEvent"("at");

-- CreateIndex
CREATE INDEX "AuditEvent_action_idx" ON "AuditEvent"("action");

-- AddForeignKey
ALTER TABLE "ClientProfile" ADD CONSTRAINT "ClientProfile_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FreelancerProfile" ADD CONSTRAINT "FreelancerProfile_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountToken" ADD CONSTRAINT "AccountToken_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoginEvent" ADD CONSTRAINT "LoginEvent_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdentityRequest" ADD CONSTRAINT "IdentityRequest_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetenceEvidence" ADD CONSTRAINT "CompetenceEvidence_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditEvent" ADD CONSTRAINT "CreditEvent_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrdVersion" ADD CONSTRAINT "PrdVersion_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Screening" ADD CONSTRAINT "Screening_prdVersionId_fkey" FOREIGN KEY ("prdVersionId") REFERENCES "PrdVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchRun" ADD CONSTRAINT "MatchRun_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchResult" ADD CONSTRAINT "MatchResult_runId_fkey" FOREIGN KEY ("runId") REFERENCES "MatchRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchResult" ADD CONSTRAINT "MatchResult_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiConfigVersion" ADD CONSTRAINT "AiConfigVersion_functionId_fkey" FOREIGN KEY ("functionId") REFERENCES "AiFunction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiCall" ADD CONSTRAINT "AiCall_functionId_fkey" FOREIGN KEY ("functionId") REFERENCES "AiFunction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiCall" ADD CONSTRAINT "AiCall_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Committed audit history cannot be changed or removed through the application (FR-063, NFR-SEC-08).
CREATE FUNCTION reject_audit_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Audit history is append-only';
END $$;
CREATE TRIGGER audit_append_only BEFORE UPDATE OR DELETE ON "AuditEvent" FOR EACH ROW EXECUTE FUNCTION reject_audit_change();
CREATE TRIGGER audit_no_truncate BEFORE TRUNCATE ON "AuditEvent" FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_change();

-- One published PRD version per project, also under concurrent approval.
CREATE UNIQUE INDEX "PrdVersion_one_published" ON "PrdVersion" ("projectId") WHERE "status" = 'Published';
