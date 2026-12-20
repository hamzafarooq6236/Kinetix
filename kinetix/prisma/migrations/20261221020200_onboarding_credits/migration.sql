-- CreateEnum
CREATE TYPE "Availability" AS ENUM ('Available', 'Limited', 'Unavailable');

-- AlterTable
ALTER TABLE "Account" ADD COLUMN "avatarStorageKey" TEXT;

-- AlterTable
ALTER TABLE "ClientProfile"
DROP COLUMN "companyName",
DROP COLUMN "industry",
DROP COLUMN "bio",
ADD COLUMN "classification" TEXT NOT NULL DEFAULT 'Individual',
ADD COLUMN "organizationName" TEXT,
ADD COLUMN "contactName" TEXT,
ADD COLUMN "contactPhone" TEXT,
ADD COLUMN "organizationBio" TEXT,
ADD COLUMN "onboardingStep" INTEGER NOT NULL DEFAULT 1;

-- Backfill any null headline before setting NOT NULL default
UPDATE "FreelancerProfile" SET "headline" = '' WHERE "headline" IS NULL;

-- AlterTable
ALTER TABLE "FreelancerProfile"
DROP COLUMN "bio",
DROP COLUMN "primaryCategory",
DROP COLUMN "hourlyRatePaisa",
DROP COLUMN "minBudgetPaisa",
DROP COLUMN "available",
ALTER COLUMN "headline" SET NOT NULL,
ALTER COLUMN "headline" SET DEFAULT '',
ADD COLUMN "description" TEXT NOT NULL DEFAULT '',
ADD COLUMN "categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "availability" "Availability" NOT NULL DEFAULT 'Available',
ADD COLUMN "minBudget" DECIMAL(14,2),
ADD COLUMN "portfolioUrl" TEXT,
ADD COLUMN "onboardingStep" INTEGER NOT NULL DEFAULT 1;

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

-- CreateIndex
CREATE UNIQUE INDEX "CreditEvent_eventKey_key" ON "CreditEvent"("eventKey");

-- CreateIndex
CREATE INDEX "CreditEvent_accountId_idx" ON "CreditEvent"("accountId");

-- AddForeignKey
ALTER TABLE "CreditEvent" ADD CONSTRAINT "CreditEvent_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
