# AGENTS.md — Kinetix Web Application (`kinetix/`)

Scoped instructions for working inside `kinetix/` (Next.js 15 + React 19 + Prisma 6 + PostgreSQL 17 / `pgvector`). Root rules in [../AGENTS.md](../AGENTS.md) also apply.

## Commands (Run inside `kinetix/`)

* **Fast gate (zero DB):** `npm run check` (`typecheck` + `lint` + `test:unit`)
* **Unit tests (zero DB, <1s):** `npm run test:unit`
* **Typecheck / Lint:** `npm run typecheck` · `npm run lint`
* **Full Vitest suite (requires `kinetix_test` DB):** `npm test`
* **Integration tests only:** `npm run test:integration`
* **Single test by ATC ID:** `npx vitest run -t "ATC-66"`
* **Mutation check (17 deliberate faults):** `npm run test:mutation`
* **E2E browser journey (requires prod build + `kinetix_test` DB):** `npm run build && npm run test:e2e`
* **Database lifecycle:** `npm run db:up` · `npm run db:migrate` · `npm run db:seed` · `npm run db:stop`

## 4-Layer Architecture Rules

1. **Presentation (`src/app/**`, `src/components/**`):**
   * Pages and Server Actions (`src/app/actions.ts`) resolve identity via `requireAccount()` / `requireAdmin()` / `requireMember()` in `src/lib/session.ts`.
   * Never embed business rules or trust client-supplied `accountId`, `isAdmin`, or pricing/scores.
   * Use `UserError` (`src/server/infra/errors.ts`) for expected validation/domain errors; keep unexpected errors generic to the browser.
2. **Application Services (`src/server/*-service.ts`, `src/server/ai-functions.ts`):**
   * Mark every service module with `import "server-only";`.
   * Validate all external inputs with Zod; scope every read/write query by owner/membership.
   * Use `db.$transaction` + PostgreSQL advisory locks (`lock(tx, key)`) when enforcing uniqueness/idempotency/concurrency invariants, and record `audit(tx, ...)` inside the same transaction.
3. **Domain Rules (`src/server/rules/*.ts`):**
   * Strictly **pure functions** — zero Prisma, zero `fs`, zero network, zero `process.env`.
   * Every new rule module must have boundary unit tests in `tests/unit/rules.test.ts`.
4. **Infrastructure (`src/server/infra/*.ts`):**
   * Encapsulates Prisma (`db.ts`), crypto (`crypto.ts`), private file storage (`files.ts`), audit (`audit.ts`), notifications/outbox (`notify.ts`), and AI provider (`ai-provider.ts`).

## Non-Negotiable Codebase Invariants

* **Never call an LLM/embedding API directly** — always invoke `execute()` in `src/server/ai-service.ts` with a `.strict()` Zod input schema for one of the 12 fixed registered functions (`AG-01`–`AG-03`, `CAP-01`–`CAP-09`).
* **Never allow AI output to auto-publish, auto-hire, auto-release escrow, or bypass a human gate.**
* **Never weaken audit immutability** (`AuditEvent` triggers reject `UPDATE`/`DELETE`/`TRUNCATE`) or evidence file magic-byte validation (`sniff()` in `src/server/infra/files.ts`).
* **Keep `mutation-check.mjs` green:** any refactor touching the guarded expressions in `scripts/mutation-check.mjs` must update the corresponding pattern or preserve coverage.
* **Test naming convention:** Prefix every Vitest and Playwright test title with its stable `ATC-nn` ID (e.g., `ATC-96 ...`) so `fyp/phase6/evidence.py` can trace results.

## Deeper References

* Full business rules & formulas → [../docs/domain-invariants.md](../docs/domain-invariants.md)
* Implemented vs. planned modules & Increment 2 roadmap → [../docs/implementation-status.md](../docs/implementation-status.md)
* Visual design tokens & shadcn theme → [../docs/design-system.md](../docs/design-system.md)
* Known shortcuts & tech debt → [../docs/exec-plans/tech-debt.md](../docs/exec-plans/tech-debt.md)
