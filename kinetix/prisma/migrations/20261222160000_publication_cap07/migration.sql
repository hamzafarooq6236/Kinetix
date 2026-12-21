-- Ticket #16: PRD publication & CAP-07 screening (Module 2, R09–R12).
-- Additive migration; preserves all existing HNSW and partial unique indexes.

-- CreateEnum
CREATE TYPE "ScreeningOutcome" AS ENUM ('Pending', 'Clear', 'Held', 'PendingRetry', 'AdminCleared', 'AdminKeptHeld');

-- CreateTable
CREATE TABLE "PrdScreening" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "prdVersionId" TEXT NOT NULL,
    "prdVersionNumber" INTEGER NOT NULL,
    "aiJobId" TEXT,
    "configVersionId" TEXT,
    "outcome" "ScreeningOutcome" NOT NULL DEFAULT 'Pending',
    "riskScore" INTEGER,
    "confidence" DOUBLE PRECISION,
    "deterministicFlags" JSONB NOT NULL DEFAULT '[]',
    "reasonCategories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "summary" TEXT,
    "reviewerId" TEXT,
    "reviewReason" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrdScreening_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PrdScreening_aiJobId_key" ON "PrdScreening"("aiJobId");

-- CreateIndex
CREATE INDEX "PrdScreening_projectId_createdAt_idx" ON "PrdScreening"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "PrdScreening_prdVersionId_idx" ON "PrdScreening"("prdVersionId");

-- CreateIndex
CREATE INDEX "PrdScreening_outcome_createdAt_idx" ON "PrdScreening"("outcome", "createdAt");
