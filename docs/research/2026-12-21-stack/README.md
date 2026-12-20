# Kinetix Increment-1 — stack research notes (checked 2026-12-21)

Read `00-versions.md` first. Anything marked UNVERIFIED should be confirmed in the Phase B spike. Unpacked package sources live in `pkgs/` (e.g. `pkgs/better-auth-1.7.31`, `pkgs/ai-7.1.15/package/docs`, `pkgs/ba-docs`, `pkgs/mailpit-openapi.json`); Next's version-matched docs ship in `node_modules/next/dist/docs/`.

| File | What it covers |
|---|---|
| [00-versions.md](00-versions.md) | Exact pinned npm versions, Node 24 LTS status, Docker image tags, peer conflicts (TS7 vs typescript-eslint, Prisma 8 RC tagged latest, MinIO image gone, Gemini 2.5 Flash shutdown). |
| [01-next16.md](01-next16.md) | Next 15→16 breaking changes: proxy.ts (Node-only), async request APIs, caching (`revalidateTag` 2-arg, `updateTag`, `cacheComponents`), SSE route handler pattern, Turbopack default, flat ESLint / no `next lint`. |
| [02-prisma7.md](02-prisma7.md) | Prisma 7.10 config (`prisma7.config.ts`), `prisma-client` generator + required output, PrismaPg adapter, pgvector `Unsupported("vector(1536)")`, raw-SQL migrations (HNSW, triggers, partial unique), `$queryRaw`, seeding. |
| [03-better-auth.md](03-better-auth.md) | Better Auth 1.7.31: model/field mapping, email+password options, session expiry/refresh math, 24h cap via `databaseHooks.session.update.before`, lockout hooks, HIBP plugin internals + timeout wrapper, JWT email-verification (not single-use), session revoke APIs, changeEmail, Next integration. |
| [04-ai-sdk.md](04-ai-sdk.md) | `ai` v7: `generateText`/`streamText` + `Output.object` (generateObject deprecated), `instructions` replaces `system`, maxRetries/abort/timeout, usage fields, Gemini safety → `content-filter`, embeddings 1536 + taskType, `ai/test` V4 mocks, current Gemini model IDs. |
| [05-bullmq6.md](05-bullmq6.md) | BullMQ 6 breaking changes (ioredis peer, repeatables removed), connections, prefix isolation, 3 attempts 2s/4s backoff, AbortSignal-based job timeout, Job Schedulers, graceful shutdown. |
| [06-email-storage.md](06-email-storage.md) | Resend send API, React Email `render`, nodemailer 10 SMTP, Mailpit REST endpoints for Playwright, S3 client vs MinIO-compatible (path style, checksums, streaming GetObject), MinIO image alternatives, file-type magic bytes. |
