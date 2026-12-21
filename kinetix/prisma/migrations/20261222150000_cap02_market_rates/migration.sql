-- Ticket #15: CAP-02 budget realism & PKR category market-rate reference data (FR-078).
-- Integer paisa only (`BIGINT`, 1 PKR = 100 paisa, never floats).

-- CreateEnum
CREATE TYPE "BudgetAssessmentStatus" AS ENUM ('Pending', 'Completed', 'Failed');

-- CreateEnum
CREATE TYPE "BudgetRealismRating" AS ENUM ('SignificantlyBelowMarket', 'Low', 'Realistic', 'InsufficientSampleData');

-- CreateTable
CREATE TABLE "MarketRate" (
    "id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "scopeSummary" TEXT NOT NULL,
    "amountPaisa" BIGINT NOT NULL,
    "durationWeeks" INTEGER,
    "capturedOn" DATE NOT NULL,
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketRate_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MarketRate_amountPaisa_positive" CHECK ("amountPaisa" > 0)
);

-- CreateTable
CREATE TABLE "PrdBudgetAssessment" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "prdVersionId" TEXT,
    "draftRevision" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "budgetPaisa" BIGINT NOT NULL,
    "aiJobId" TEXT,
    "configVersion" INTEGER,
    "status" "BudgetAssessmentStatus" NOT NULL DEFAULT 'Pending',
    "rating" "BudgetRealismRating",
    "medianPaisa" BIGINT,
    "ratio" DOUBLE PRECISION,
    "sampleCount" INTEGER NOT NULL DEFAULT 0,
    "capturedRangeStart" DATE,
    "capturedRangeEnd" DATE,
    "comparables" JSONB NOT NULL DEFAULT '[]',
    "advice" TEXT,
    "confidence" DOUBLE PRECISION,
    "needsHumanReview" BOOLEAN NOT NULL DEFAULT false,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrdBudgetAssessment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PrdBudgetAssessment_budgetPaisa_positive" CHECK ("budgetPaisa" > 0)
);

-- CreateIndex
CREATE INDEX "MarketRate_category_capturedOn_idx" ON "MarketRate"("category", "capturedOn");

-- CreateIndex
CREATE UNIQUE INDEX "PrdBudgetAssessment_aiJobId_key" ON "PrdBudgetAssessment"("aiJobId");

-- CreateIndex
CREATE INDEX "PrdBudgetAssessment_projectId_createdAt_idx" ON "PrdBudgetAssessment"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "PrdBudgetAssessment_projectId_draftRevision_idx" ON "PrdBudgetAssessment"("projectId", "draftRevision");
