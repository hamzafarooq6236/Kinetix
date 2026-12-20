# 02 — Prisma 7.10.1 setup (NOT 8)

Sources: prisma 7.0.0 + 7.10.0 GitHub release notes; `prisma@7.10.1` CLI bundle (init templates, help text); `@prisma/config@7.10.1` loader source; schema-engine wasm strings; `@prisma/adapter-pg@7.10.1` d.ts; Better Auth Prisma adapter docs.

## Install (pin exactly — `prisma@latest` is 8.0.0-rc!)
```sh
npm i -E @prisma/client@7.10.1 @prisma/adapter-pg@7.10.1 pg
npm i -DE prisma@7.10.1 dotenv
```

## Config file
- 7.10 prefers **`prisma7.config.ts`** (search order: root `prisma7.config.*` → `.config/prisma7.*` → legacy `prisma.config.*`). Legacy `prisma.config.ts` still works with no warning. `prisma init` (7.10) writes `prisma7.config.ts`. Either name is fine; pick one (recommend `prisma7.config.ts` so a later Prisma 8 install can't collide).
- **Env vars are NOT auto-loaded by the CLI** in v7 → `import 'dotenv/config'`.
- `datasource.url` / `shadowDatabaseUrl` live in the config, NOT in schema.prisma. `directUrl` removed. `package.json#prisma` block removed.
```ts
// prisma7.config.ts
import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',        // run explicitly: `prisma db seed`
  },
  datasource: { url: env('DATABASE_URL') },  // or process.env.DATABASE_URL
});
```
- v7 no longer auto-runs `generate` or `seed` after `migrate dev`/`migrate reset`. Scripts must call `prisma generate` and `prisma db seed` explicitly. (`PRISMA_MIGRATE_SKIP_SEED`/`_SKIP_GENERATE` env vars removed.)

## schema.prisma
```prisma
generator client {
  provider        = "prisma-client"            // new ESM generator (default in v7)
  output          = "../src/generated/prisma"  // REQUIRED, relative to schema dir
  previewFeatures = ["postgresqlExtensions"]   // add "partialIndexes" if declaring partial indexes in schema
  // optional: moduleFormat = "esm", runtime = "nodejs", generatedFileExtension = "ts", importFileExtension
}

datasource db {
  provider   = "postgresql"
  extensions = [vector]                         // only valid with postgresqlExtensions preview (confirmed in schema-engine strings)
}

model SkillEmbedding {
  id        String   @id @default(cuid())
  textHash  String
  model     String
  embedding Unsupported("vector(1536)")         // Prisma Client can't read/write it — use raw SQL
  @@unique([textHash, model])
}
```
- `postgresqlExtensions` is still a **preview** feature in 7.10 (schema engine: "The `extensions` property is only available with the `postgresqlExtensions` preview feature"). Alternative: omit `extensions` and do `CREATE EXTENSION IF NOT EXISTS vector;` in the first migration (Prisma docs' recommended migration-based approach). Pick ONE — if you list it in schema, Prisma manages it.
- `partialIndexes` is a preview feature in 7.10 ("Partial indexes are a preview feature. Add \"partialIndexes\" to previewFeatures") → lets you declare `@@unique([projectId], where: ...)` so Migrate knows about it. Exact `where:` syntax UNVERIFIED — check `prisma format` in spike. Otherwise keep the partial unique index in raw SQL (below).
- Models with `Unsupported` required fields: `create()` is not available in the client for that model (field must be optional `Unsupported(...)?` to use `prisma.x.create`). Make embedding columns **optional** and fill via `$executeRaw`.
- Imports come from the generated path: `import { PrismaClient, Prisma } from '@/generated/prisma/client'`. Add `src/generated/` to `.gitignore` and eslint ignores.

## Client with driver adapter (no engines; Rust-free)
- `new PrismaClient()` with no args is REMOVED; you must pass `adapter` (or `accelerateUrl`). `datasources`/`datasourceUrl` options removed.
```ts
// src/server/db.ts
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! }); // or a pg.Pool, or pg.PoolConfig
export const prisma = globalThis.__prisma ?? new PrismaClient({ adapter });
if (process.env.NODE_ENV !== 'production') globalThis.__prisma = prisma;
```
- `PrismaPg(poolOrConfig: pg.Pool | pg.PoolConfig | string, options?: { schema?: string; disposeExternalPool?: boolean })`. `schema` option is handy for per-test-worker Postgres schemas (alternative: separate DBs).
- `metrics` preview removed (use pg Pool stats). Mapped-enum `@map` value change from 7.0 was reverted in 7.3.

## Migrations with custom SQL (HNSW, triggers, partial unique index)
1. Edit schema → `npx prisma migrate dev --create-only --name add_vectors` (creates SQL without applying).
2. Append raw SQL to the generated `migration.sql`, then `npx prisma migrate dev` (dev) / `prisma migrate deploy` (CI/prod).
```sql
CREATE EXTENSION IF NOT EXISTS vector;  -- if not using `extensions = [vector]`

-- HNSW cosine index on L2-normalised 1536-d vectors
CREATE INDEX "SkillEmbedding_embedding_hnsw" ON "SkillEmbedding"
  USING hnsw ("embedding" vector_cosine_ops) WITH (m = 16, ef_construction = 64);

-- at most one published version per project
CREATE UNIQUE INDEX "PrdVersion_one_published_per_project"
  ON "PrdVersion" ("projectId") WHERE "status" = 'PUBLISHED';

-- example trigger: forbid mutating a HELD version
CREATE OR REPLACE FUNCTION prd_version_immutable_when_held() RETURNS trigger AS $$
BEGIN
  IF OLD."status" = 'HELD' AND NEW IS DISTINCT FROM OLD THEN
    RAISE EXCEPTION 'held PRD version % is immutable', OLD."id" USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER prd_version_immutable BEFORE UPDATE ON "PrdVersion"
  FOR EACH ROW EXECUTE FUNCTION prd_version_immutable_when_held();
```
- RISK (UNVERIFIED for 7.10): Migrate diffs indexes it doesn't know about; a later `migrate dev` may emit `DROP INDEX` for the hand-written HNSW/partial indexes. Mitigation: always use `--create-only` and review/delete stray `DROP INDEX` lines; or declare partial index via `partialIndexes` preview. Triggers/functions are invisible to Migrate (not dropped). Verify in Phase B spike by running `migrate dev` twice.
- pgvector: HNSW supports up to 2000 dims for `vector` → 1536 OK.

## Raw queries
```ts
import { Prisma } from '@/generated/prisma/client';
const vec = `[${embedding.join(',')}]`;           // pgvector text literal
await prisma.$executeRaw`UPDATE "SkillEmbedding" SET "embedding" = ${vec}::vector WHERE "id" = ${id}`;
const rows = await prisma.$queryRaw<{ id: string; similarity: number }[]>`
  SELECT "id", 1 - ("embedding" <=> ${vec}::vector) AS similarity
  FROM "SkillEmbedding" ORDER BY "embedding" <=> ${vec}::vector LIMIT ${k}`;
// dynamic fragments: Prisma.sql`...`, Prisma.join([...]), Prisma.raw(...) (raw = injection risk)
```
- Tagged templates are parameterised; never use `$queryRawUnsafe` with user input.
- `SET LOCAL hnsw.ef_search = 100` must be inside `prisma.$transaction(async tx => { await tx.$executeRaw...; return tx.$queryRaw... })`.
- `<=>` cosine distance, `<#>` negative inner product (faster for normalised vectors), `<->` L2.
- Numeric/BigInt columns come back as `Prisma.Decimal`/`bigint` from raw queries — cast in SQL (`::float8`, `::int`) for plain numbers.

## Seeding
- `migrations.seed` in config; run `npx prisma db seed` (also via `migrate reset`? — v7 notes say migrate no longer triggers seed; treat seeding as an explicit step). Seed script constructs its own `PrismaClient({ adapter })`.

## Better Auth interplay
- Better Auth Prisma adapter supports Prisma 5–7, not 8. Use `npx auth@latest generate` to print the Prisma models it expects, then hand-merge into the Kinetix schema with `modelName`/`fields` mappings (03-better-auth.md).
