-- Ticket #21: AI evaluation suite & AiConfigVersion promotion gate.
-- Additive migration; preserves all existing HNSW and partial unique indexes.

-- CreateEnum
CREATE TYPE "AiConfigPromotionStatus" AS ENUM ('Candidate', 'Promoted');

-- CreateEnum
CREATE TYPE "AiEvalVerdict" AS ENUM ('Passed', 'Failed', 'Unreviewed', 'Insufficient');

-- CreateTable
CREATE TABLE "AiConfigPromotion" (
    "id" TEXT NOT NULL,
    "configVersionId" TEXT NOT NULL,
    "functionId" TEXT NOT NULL,
    "status" "AiConfigPromotionStatus" NOT NULL DEFAULT 'Candidate',
    "evalRunId" TEXT,
    "promotedById" TEXT,
    "promotedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiConfigPromotion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiEvalRun" (
    "id" TEXT NOT NULL,
    "functionId" TEXT NOT NULL,
    "evalSet" TEXT NOT NULL,
    "configVersionId" TEXT NOT NULL,
    "configVersion" INTEGER NOT NULL,
    "model" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "verdict" "AiEvalVerdict" NOT NULL,
    "metric" TEXT NOT NULL,
    "metricValue" DOUBLE PRECISION,
    "target" DOUBLE PRECISION NOT NULL,
    "caseCount" INTEGER NOT NULL,
    "passedCount" INTEGER NOT NULL,
    "failedCount" INTEGER NOT NULL,
    "erroredCount" INTEGER NOT NULL,
    "decisionCount" INTEGER NOT NULL,
    "agreedCount" INTEGER NOT NULL,
    "unreviewedCount" INTEGER NOT NULL,
    "totalTokens" INTEGER NOT NULL DEFAULT 0,
    "fixtureSetHash" TEXT NOT NULL,
    "cases" JSONB NOT NULL,
    "triggeredBy" TEXT NOT NULL,
    "actorId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiEvalRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiConfigPromotion_configVersionId_key" ON "AiConfigPromotion"("configVersionId");

-- CreateIndex
CREATE INDEX "AiConfigPromotion_functionId_status_idx" ON "AiConfigPromotion"("functionId", "status");

-- CreateIndex
CREATE INDEX "AiEvalRun_functionId_createdAt_idx" ON "AiEvalRun"("functionId", "createdAt");

-- CreateIndex
CREATE INDEX "AiEvalRun_configVersionId_createdAt_idx" ON "AiEvalRun"("configVersionId", "createdAt");
