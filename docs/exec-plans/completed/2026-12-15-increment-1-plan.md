# Kinetix Increment 1 Implementation Plan

> **Status: COMPLETED (15 Dec 2026).** Archived for historical provenance. All 7 tasks were implemented in `kinetix/` and verified with 118 automated tests (`ATC-01`–`ATC-95`) and 17/17 mutation checks. See [../../implementation-status.md](../../implementation-status.md) for current progress.

**Goal:** Working Modules 1, 2, 3 and 10 of Kinetix with automated tests.

**Architecture:** Layered modular monolith. Pages and server actions call services; services call pure rules and infrastructure.

**Tech Stack:** Next.js 15, React 19, TypeScript 5, Tailwind 4, shadcn/ui, PostgreSQL 17 + pgvector, Prisma 6, Zod 3, Vitest 3, Playwright.

**Spec:** [2026-12-15-increment-1-design.md](2026-12-15-increment-1-design.md) and the approved SRS.

## Global Constraints

- Passwords 15 to 128 characters; five failures in 15 minutes lock login for 15 minutes.
- Confirmation links 24 h, reset links 30 min, single use; three requests per account per 15 min.
- Sessions end after 30 idle minutes or 24 hours.
- PRD gate: 14 core items, at least 16 of 20, explicit approval.
- Match weights 50/15/10/15/10; minimum similarity 0.50; minimum total 50; at most five invitations.
- AI: 3 attempts, 30 s each, waits 2 s and 4 s, 120 s total; 10 new jobs per 15 min, 2 concurrent; 1,000,000 tokens per month.
- Hold at risk 70 or above or confidence below 0.85.
- Every test title starts with its `ATC-nn` identifier.

## Review Focus

1. Two browser tabs approve the same PRD at once: one publication, one invitation set.
2. An uploaded file renamed to `.pdf`: rejected by content, not by name.
3. A signed-in user opens another user's project URL: not found, no data.
4. The AI provider returns malformed JSON: job fails, nothing is published.
5. A reset link is used twice: the second use changes nothing.

## Tasks

### Task 1: Domain rules
**Files:** `src/server/rules/{scoping,matching,reputation,screening,account}.ts`, tests in `tests/unit/`
- [x] Failing tests with the SRS's own examples: N=1, QA=79, K=1 gives 22 points; K=4, N=0 stays New; ratios 0.49/0.50/0.79/0.80; passwords 14/15/128/129
- [x] Implement as pure functions; run `npx vitest run tests/unit`

### Task 2: Schema and infrastructure
**Files:** `prisma/schema.prisma`, migration with vector column and audit trigger, `src/server/infra/*`, `prisma/seed.ts`
- [x] Migrate; seed twelve AI functions, category rates, admin and demo accounts

### Task 3: AI service
**Files:** `src/server/ai-service.ts`, `src/server/infra/ai-provider.ts`
**Produces:** `execute({ functionId, accountId, input }): Promise<AiResult>`
- [x] Failing tests: retry, malformed output, cache hit, quota, budget hold, low confidence
- [x] Implement

### Task 4: Identity and verification
**Files:** `src/server/{account,profile,verification}-service.ts`
- [x] Failing tests: registration to session, lockout, reset revokes sessions, role activation grants once, identity approval
- [x] Implement

### Task 5: Scoping and publication
**Files:** `src/server/{scoping,screening}-service.ts`
- [x] Failing tests: gate, clean publish, held then Admin cleared, provider failure blocks, double approval
- [x] Implement

### Task 6: Matching
**Files:** `src/server/matching-service.ts`
- [x] Failing tests: eligibility exclusions, order, five-invitation cap, owner excluded, own feed only
- [x] Implement

### Task 7: Interface
**Files:** `src/app/**`, `src/components/**`
- [x] Screens M01, M02, M03, M06, M07, M08, M09, M20, M22 and a small dashboard
- [x] Playwright journey across all roles; screenshots for Chapter 4
