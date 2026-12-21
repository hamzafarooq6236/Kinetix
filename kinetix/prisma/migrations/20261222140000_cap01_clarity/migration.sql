-- CreateEnum
CREATE TYPE "PrdClarityStatus" AS ENUM ('Pending', 'Completed', 'Failed');

-- CreateTable
CREATE TABLE "PrdClarityAssessment" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "draftRevision" INTEGER NOT NULL,
    "contentHash" TEXT NOT NULL,
    "prdVersionId" TEXT,
    "aiJobId" TEXT,
    "configVersionId" TEXT,
    "configVersion" INTEGER,
    "model" TEXT,
    "status" "PrdClarityStatus" NOT NULL DEFAULT 'Pending',
    "clarityScore" INTEGER,
    "clearCount" INTEGER NOT NULL DEFAULT 0,
    "coreClearCount" INTEGER NOT NULL DEFAULT 0,
    "gatePassed" BOOLEAN NOT NULL DEFAULT false,
    "creepRiskScore" DOUBLE PRECISION,
    "confidence" DOUBLE PRECISION,
    "needsHumanReview" BOOLEAN NOT NULL DEFAULT false,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "items" JSONB NOT NULL,
    "creepFlags" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrdClarityAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PrdClarityAssessment_aiJobId_key" ON "PrdClarityAssessment"("aiJobId");

-- CreateIndex
CREATE INDEX "PrdClarityAssessment_projectId_createdAt_idx" ON "PrdClarityAssessment"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "PrdClarityAssessment_projectId_draftRevision_idx" ON "PrdClarityAssessment"("projectId", "draftRevision");

-- CreateIndex
CREATE INDEX "PrdClarityAssessment_projectId_prdVersionId_idx" ON "PrdClarityAssessment"("projectId", "prdVersionId");

-- CreateIndex
CREATE INDEX "PrdClarityAssessment_projectId_contentHash_idx" ON "PrdClarityAssessment"("projectId", "contentHash");
