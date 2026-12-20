-- CreateEnum
CREATE TYPE "EvidenceStatus" AS ENUM ('Pending', 'Approved', 'Rejected', 'Revoked', 'Expired');

-- CreateTable
CREATE TABLE "IdentityRequest" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "syntheticDeclared" BOOLEAN NOT NULL DEFAULT true,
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
    "skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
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
CREATE TABLE "TempUpload" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TempUpload_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IdentityRequest_status_createdAt_idx" ON "IdentityRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "IdentityRequest_accountId_createdAt_idx" ON "IdentityRequest"("accountId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CompetenceEvidence_storageKey_key" ON "CompetenceEvidence"("storageKey");

-- CreateIndex
CREATE INDEX "CompetenceEvidence_status_createdAt_idx" ON "CompetenceEvidence"("status", "createdAt");

-- CreateIndex
CREATE INDEX "CompetenceEvidence_accountId_createdAt_idx" ON "CompetenceEvidence"("accountId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_accountId_createdAt_idx" ON "Notification"("accountId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TempUpload_storageKey_key" ON "TempUpload"("storageKey");

-- CreateIndex
CREATE INDEX "TempUpload_status_createdAt_idx" ON "TempUpload"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "IdentityRequest" ADD CONSTRAINT "IdentityRequest_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdentityRequest" ADD CONSTRAINT "IdentityRequest_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "Account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetenceEvidence" ADD CONSTRAINT "CompetenceEvidence_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetenceEvidence" ADD CONSTRAINT "CompetenceEvidence_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "Account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TempUpload" ADD CONSTRAINT "TempUpload_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
