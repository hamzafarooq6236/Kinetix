-- Ticket #17: embedding pipeline (gemini-embedding-001, 1536 dims, L2-normalised).
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateTable
CREATE TABLE "SkillEmbedding" (
    "id" TEXT NOT NULL,
    "textHash" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "taskType" TEXT NOT NULL,
    "dimensions" INTEGER NOT NULL DEFAULT 1536,
    "embedding" vector(1536),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkillEmbedding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProfileSkillEmbedding" (
    "accountId" TEXT NOT NULL,
    "skill" TEXT NOT NULL,
    "textHash" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProfileSkillEmbedding_pkey" PRIMARY KEY ("accountId","skill")
);

-- CreateTable
CREATE TABLE "ProfileEmbedding" (
    "accountId" TEXT NOT NULL,
    "textHash" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "taskType" TEXT NOT NULL,
    "dimensions" INTEGER NOT NULL DEFAULT 1536,
    "embedding" vector(1536),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProfileEmbedding_pkey" PRIMARY KEY ("accountId")
);

-- CreateTable
CREATE TABLE "ProjectEmbedding" (
    "projectId" TEXT NOT NULL,
    "prdVersionId" TEXT NOT NULL,
    "prdVersionNumber" INTEGER NOT NULL,
    "textHash" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "taskType" TEXT NOT NULL,
    "dimensions" INTEGER NOT NULL DEFAULT 1536,
    "embedding" vector(1536),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectEmbedding_pkey" PRIMARY KEY ("projectId")
);

-- CreateIndex
CREATE UNIQUE INDEX "SkillEmbedding_textHash_model_key" ON "SkillEmbedding"("textHash", "model");

-- CreateIndex
CREATE INDEX "ProfileSkillEmbedding_textHash_model_idx" ON "ProfileSkillEmbedding"("textHash", "model");

-- CreateIndex
CREATE INDEX "ProfileEmbedding_model_idx" ON "ProfileEmbedding"("model");

-- CreateIndex
CREATE INDEX "ProjectEmbedding_model_idx" ON "ProjectEmbedding"("model");

-- HNSW cosine indexes on the L2-normalised 1536-d vectors (raw SQL: Prisma cannot express them).
-- Approximate search is optional; the vector repository runs exact cosine search for correctness.
CREATE INDEX "SkillEmbedding_embedding_hnsw" ON "SkillEmbedding"
  USING hnsw ("embedding" vector_cosine_ops) WITH (m = 16, ef_construction = 64);
CREATE INDEX "ProfileEmbedding_embedding_hnsw" ON "ProfileEmbedding"
  USING hnsw ("embedding" vector_cosine_ops) WITH (m = 16, ef_construction = 64);
CREATE INDEX "ProjectEmbedding_embedding_hnsw" ON "ProjectEmbedding"
  USING hnsw ("embedding" vector_cosine_ops) WITH (m = 16, ef_construction = 64);
