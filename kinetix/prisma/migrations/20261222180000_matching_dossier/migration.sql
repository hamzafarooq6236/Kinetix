-- Ticket #18: AG-02 matching runs, candidates, decisions, feedback and priority invitations.
-- CreateEnum
CREATE TYPE "MatchRunTrigger" AS ENUM ('Publication', 'Rerun');

-- CreateEnum
CREATE TYPE "MatchRunStatus" AS ENUM ('Queued', 'Running', 'Completed', 'Failed');

-- CreateEnum
CREATE TYPE "MatchExplanationStatus" AS ENUM ('NotRequested', 'Pending', 'Completed', 'Failed');

-- CreateEnum
CREATE TYPE "MatchDecisionKind" AS ENUM ('Shortlisted', 'Rejected');

-- CreateEnum
CREATE TYPE "InvitationKind" AS ENUM ('Priority', 'Manual');

-- CreateEnum
CREATE TYPE "InvitationStatus" AS ENUM ('Sent', 'Acknowledged', 'Declined');

-- CreateTable
CREATE TABLE "MatchRun" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "prdVersionId" TEXT NOT NULL,
    "prdVersionNumber" INTEGER NOT NULL,
    "runNumber" INTEGER NOT NULL,
    "trigger" "MatchRunTrigger" NOT NULL,
    "status" "MatchRunStatus" NOT NULL DEFAULT 'Queued',
    "requestedById" TEXT,
    "formulaVersion" TEXT NOT NULL,
    "embeddingModel" TEXT,
    "poolCount" INTEGER NOT NULL DEFAULT 0,
    "eligibleCount" INTEGER NOT NULL DEFAULT 0,
    "candidateCount" INTEGER NOT NULL DEFAULT 0,
    "exclusions" JSONB NOT NULL DEFAULT '{}',
    "invitedCount" INTEGER NOT NULL DEFAULT 0,
    "explanationStatus" "MatchExplanationStatus" NOT NULL DEFAULT 'NotRequested',
    "explanationJobId" TEXT,
    "explanationConfidence" DOUBLE PRECISION,
    "explanationNeedsReview" BOOLEAN NOT NULL DEFAULT false,
    "explanationErrorCode" TEXT,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MatchRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchCandidate" (
    "id" TEXT NOT NULL,
    "matchRunId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "total" DOUBLE PRECISION NOT NULL,
    "relevance" DOUBLE PRECISION NOT NULL,
    "verification" DOUBLE PRECISION NOT NULL,
    "reputation" DOUBLE PRECISION NOT NULL,
    "availability" DOUBLE PRECISION NOT NULL,
    "budgetFit" DOUBLE PRECISION NOT NULL,
    "reputationIsDefault" BOOLEAN NOT NULL,
    "budgetFitIsDefault" BOOLEAN NOT NULL,
    "relevantCredentialCount" INTEGER NOT NULL DEFAULT 0,
    "skillMatches" JSONB NOT NULL,
    "explanation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchDecision" (
    "projectId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "decision" "MatchDecisionKind" NOT NULL,
    "feedback" TEXT,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MatchDecision_pkey" PRIMARY KEY ("projectId","accountId")
);

-- CreateTable
CREATE TABLE "MatchFeedback" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "matchRunId" TEXT,
    "accountId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "feedback" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriorityInvitation" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "prdVersionId" TEXT NOT NULL,
    "matchRunId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "kind" "InvitationKind" NOT NULL,
    "creditExempt" BOOLEAN NOT NULL,
    "rank" INTEGER,
    "status" "InvitationStatus" NOT NULL DEFAULT 'Sent',
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),
    "declineReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PriorityInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MatchRun_explanationJobId_key" ON "MatchRun"("explanationJobId");

-- CreateIndex
CREATE INDEX "MatchRun_projectId_createdAt_idx" ON "MatchRun"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "MatchRun_prdVersionId_trigger_idx" ON "MatchRun"("prdVersionId", "trigger");

-- CreateIndex
CREATE INDEX "MatchRun_status_createdAt_idx" ON "MatchRun"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MatchRun_projectId_runNumber_key" ON "MatchRun"("projectId", "runNumber");

-- CreateIndex
CREATE INDEX "MatchCandidate_accountId_idx" ON "MatchCandidate"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "MatchCandidate_matchRunId_accountId_key" ON "MatchCandidate"("matchRunId", "accountId");

-- CreateIndex
CREATE UNIQUE INDEX "MatchCandidate_matchRunId_rank_key" ON "MatchCandidate"("matchRunId", "rank");

-- CreateIndex
CREATE INDEX "MatchFeedback_projectId_createdAt_idx" ON "MatchFeedback"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "MatchFeedback_accountId_idx" ON "MatchFeedback"("accountId");

-- CreateIndex
CREATE INDEX "PriorityInvitation_accountId_status_idx" ON "PriorityInvitation"("accountId", "status");

-- CreateIndex
CREATE INDEX "PriorityInvitation_matchRunId_idx" ON "PriorityInvitation"("matchRunId");

-- CreateIndex
CREATE UNIQUE INDEX "PriorityInvitation_projectId_accountId_key" ON "PriorityInvitation"("projectId", "accountId");

-- AddForeignKey
ALTER TABLE "MatchCandidate" ADD CONSTRAINT "MatchCandidate_matchRunId_fkey" FOREIGN KEY ("matchRunId") REFERENCES "MatchRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriorityInvitation" ADD CONSTRAINT "PriorityInvitation_matchRunId_fkey" FOREIGN KEY ("matchRunId") REFERENCES "MatchRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- At most one publication-triggered MatchRun per PrdVersion (idempotent auto-queue on publish).
CREATE UNIQUE INDEX "MatchRun_one_publication_run" ON "MatchRun"("prdVersionId") WHERE "trigger" = 'Publication';
