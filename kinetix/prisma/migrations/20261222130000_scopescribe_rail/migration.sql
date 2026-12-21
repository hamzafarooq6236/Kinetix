-- CreateEnum
CREATE TYPE "ScopeScribeTurnStatus" AS ENUM ('Pending', 'Answered', 'Failed');

-- CreateEnum
CREATE TYPE "ScopeScribeSuggestionStatus" AS ENUM ('Pending', 'Adopted', 'Dismissed');

-- CreateTable
CREATE TABLE "ScopeScribeTurn" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" "ScopeScribeTurnStatus" NOT NULL DEFAULT 'Pending',
    "aiJobId" TEXT,
    "configVersionId" TEXT,
    "reply" TEXT,
    "questions" JSONB NOT NULL DEFAULT '[]',
    "confidence" DOUBLE PRECISION,
    "needsHumanReview" BOOLEAN NOT NULL DEFAULT false,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScopeScribeTurn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScopeScribeSuggestion" (
    "id" TEXT NOT NULL,
    "turnId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "section" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "rationale" TEXT NOT NULL,
    "status" "ScopeScribeSuggestionStatus" NOT NULL DEFAULT 'Pending',
    "adoptedAt" TIMESTAMP(3),
    "adoptedRevision" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScopeScribeSuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ScopeScribeTurn_projectId_createdAt_idx" ON "ScopeScribeTurn"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "ScopeScribeTurn_aiJobId_idx" ON "ScopeScribeTurn"("aiJobId");

-- CreateIndex
CREATE INDEX "ScopeScribeSuggestion_projectId_status_idx" ON "ScopeScribeSuggestion"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ScopeScribeSuggestion_turnId_position_key" ON "ScopeScribeSuggestion"("turnId", "position");

-- AddForeignKey
ALTER TABLE "ScopeScribeSuggestion" ADD CONSTRAINT "ScopeScribeSuggestion_turnId_fkey" FOREIGN KEY ("turnId") REFERENCES "ScopeScribeTurn"("id") ON DELETE CASCADE ON UPDATE CASCADE;
