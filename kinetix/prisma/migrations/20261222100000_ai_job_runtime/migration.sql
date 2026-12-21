-- CreateEnum
CREATE TYPE "AiJobStatus" AS ENUM ('Queued', 'Running', 'Retrying', 'Completed', 'Failed', 'BudgetExhausted');

-- CreateTable
CREATE TABLE "AiConfigVersion" (
    "id" TEXT NOT NULL,
    "functionId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "model" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "threshold" DOUBLE PRECISION NOT NULL,
    "settings" JSONB,
    "reason" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'admin',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiConfigVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiJob" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "functionId" TEXT NOT NULL,
    "status" "AiJobStatus" NOT NULL DEFAULT 'Queued',
    "idempotencyKey" TEXT NOT NULL,
    "input" JSONB NOT NULL,
    "configVersionId" TEXT NOT NULL,
    "provider" TEXT,
    "model" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "schemaFailures" INTEGER NOT NULL DEFAULT 0,
    "result" JSONB,
    "confidence" DOUBLE PRECISION,
    "needsHumanReview" BOOLEAN NOT NULL DEFAULT false,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "deadlineAt" TIMESTAMP(3) NOT NULL,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiTokenUsage" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "periodMonth" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL,
    "inputTokens" INTEGER NOT NULL,
    "outputTokens" INTEGER NOT NULL,
    "totalTokens" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiTokenUsage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiConfigVersion_functionId_createdAt_idx" ON "AiConfigVersion"("functionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AiConfigVersion_functionId_version_key" ON "AiConfigVersion"("functionId", "version");

-- CreateIndex
CREATE INDEX "AiJob_accountId_createdAt_idx" ON "AiJob"("accountId", "createdAt");

-- CreateIndex
CREATE INDEX "AiJob_accountId_functionId_idempotencyKey_idx" ON "AiJob"("accountId", "functionId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "AiJob_status_createdAt_idx" ON "AiJob"("status", "createdAt");

-- CreateIndex
CREATE INDEX "AiTokenUsage_periodMonth_idx" ON "AiTokenUsage"("periodMonth");

-- CreateIndex
CREATE INDEX "AiTokenUsage_jobId_idx" ON "AiTokenUsage"("jobId");

-- AddForeignKey
ALTER TABLE "AiJob" ADD CONSTRAINT "AiJob_configVersionId_fkey" FOREIGN KEY ("configVersionId") REFERENCES "AiConfigVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiTokenUsage" ADD CONSTRAINT "AiTokenUsage_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "AiJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

