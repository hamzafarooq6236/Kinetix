# Running Kinetix locally (Increment 1 rebuild, branch `increment-1/integration`)

Stack: Next.js 16.5 (Turbopack) · React 19.3 · Prisma 7.10 + `@prisma/adapter-pg` · PostgreSQL 18 + pgvector 0.8.7 · Redis 7.4 + BullMQ 6.9 · SeaweedFS (S3) · Better Auth 1.7 · Vercel AI SDK 7 + Gemini · Resend / Mailpit.

## 1. Infrastructure
```bash
make db-up                                   # kinetix-db :5433, redis :6379, seaweedfs :9000, caddy :8443
docker compose -f kinetix/docker-compose.yml --profile test up -d mailpit   # optional local inbox :8025
```

## 2. Environment
Copy `kinetix/.env.example` → `kinetix/.env` (gitignored). Required: `DATABASE_URL`, `TEST_DATABASE_URL`, `REDIS_URL`, S3 vars, `BETTER_AUTH_URL`.
- AI: `GEMINI_API_KEY` (no offline fallback — AI jobs fail `AI_UNAVAILABLE` without it).
- Email: `EMAIL_TRANSPORT=resend` + `RESEND_API_KEY`; without a verified Resend domain set `RESEND_DEV_REDIRECT_TO=<resend account email>`. Or `EMAIL_TRANSPORT=smtp` to use Mailpit (http://localhost:8025).

## 3. Database
```bash
npm --prefix kinetix install            # first time only
npm --prefix kinetix run db:generate    # after every schema change / merge (src/generated is gitignored)
npm --prefix kinetix run db:migrate
npm --prefix kinetix run db:seed        # market rates (full demo seed: ticket #20, pending)
npm --prefix kinetix run admin:create   # interactive Admin account
```

## 4. Run
```bash
make dev        # Next.js on http://localhost:3000 + BullMQ worker (both required)
```
Use http://localhost:3000. `https://localhost:8443` (Caddy) needs its local CA trusted. Restart `make dev` after merges: the worker does not hot-reload.

## 5. Verify
```bash
make check                                                     # typecheck + lint + unit
npm --prefix kinetix run test -- tests/integration/<file>.test.ts
npm --prefix kinetix run test:integration                      # full suite, needs kinetix_test DB
```

## Agent worktree tips
- New ticket worktree: `git worktree add -b ticket/NN-slug <path> increment-1/integration`, then **hardlink** node_modules (`cp -al <integration>/kinetix/node_modules <wt>/kinetix/node_modules`; a symlink breaks `next dev`/`next build`), copy `.env`, point `TEST_DATABASE_URL` at `kinetix_test_NN` (`docker exec kinetix-db createdb -U kinetix kinetix_test_NN`), run `npx prisma generate`.
- Migrations: unique `20261222NN0000_<slug>`; append schema in one commented block; delete any generated `DROP INDEX` of the raw-SQL HNSW indexes.
- `schema.prisma` merge conflicts: rebuild as ours + theirs' appended tail (see wave2 handoff).
- Never print or commit `.env` values.
