-- Failures are counted from login history over a rolling window, so the stored counter is no longer needed.
ALTER TABLE "Account" DROP COLUMN "failedLogins", DROP COLUMN "firstFailureAt", ADD COLUMN "passwordSetAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
