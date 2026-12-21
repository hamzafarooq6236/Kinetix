-- CreateEnum
CREATE TYPE "PrdVersionStatus" AS ENUM ('Saved', 'PendingRetry', 'Held', 'Published');

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "draft" JSONB NOT NULL,
    "draftRevision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrdVersion" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "status" "PrdVersionStatus" NOT NULL DEFAULT 'Saved',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrdVersion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Project_ownerId_updatedAt_idx" ON "Project"("ownerId", "updatedAt");

-- CreateIndex
CREATE INDEX "PrdVersion_projectId_status_idx" ON "PrdVersion"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PrdVersion_projectId_number_key" ON "PrdVersion"("projectId", "number");

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrdVersion" ADD CONSTRAINT "PrdVersion_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- At most one Published PRD version per project (R12). Consumed by publication/screening (#16).
CREATE UNIQUE INDEX "PrdVersion_one_published"
    ON "PrdVersion"("projectId")
    WHERE "status" = 'Published';

-- PRD versions are immutable snapshots: content, number and project never change and rows
-- are never deleted. Only `status` may move (Saved -> PendingRetry/Held/Published, #16).
-- Row-level triggers do not block TRUNCATE ... RESTART IDENTITY CASCADE in test resets.
CREATE OR REPLACE FUNCTION prd_version_immutable_guard() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'PrdVersion rows are immutable: DELETE is prohibited'
            USING ERRCODE = 'check_violation';
    END IF;
    IF NEW."content" IS DISTINCT FROM OLD."content"
        OR NEW."number" IS DISTINCT FROM OLD."number"
        OR NEW."projectId" IS DISTINCT FROM OLD."projectId"
        OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt" THEN
        RAISE EXCEPTION 'PrdVersion content is immutable: fork a new version instead'
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER prd_version_immutable
    BEFORE UPDATE OR DELETE ON "PrdVersion"
    FOR EACH ROW
    EXECUTE FUNCTION prd_version_immutable_guard();
