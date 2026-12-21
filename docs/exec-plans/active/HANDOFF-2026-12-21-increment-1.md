# Handoff: Increment 1 Rebuild (Updated 21 Dec 2026, 05:14 PKT)

Work was paused on the owner's request right at the end of **Module 1**. A new agent can resume immediately from this file without rediscovering prior context.

## Owner Rules (Follow Strictly)

1. **One module at a time:** Finish the current module completely (all tickets merged & closed) before starting the next module. Within a single module, unblocked tickets may run in parallel worktrees.
2. **Test & verify only when necessary:** Run targeted verification (`make check` + the ticket's integration tests) and batch full module verification at module boundaries — avoid redundant slow full runs.
3. **Never merge anything to `main`:** Do all work on `ticket/NN-<slug>` branches cut from `increment-1/integration`, merged back into `increment-1/integration` with `--no-ff`. Leave the root checkout (`/home/hamzah/Projects/Kinetix` on `main`) and all unrelated worktrees untouched.
4. **Move fast without compromising quality:** Follow TDD, the 4-layer architecture (`app/components` → `server/*-service.ts` → `server/rules/*` + `server/infra/*`), exact SRS `R01`–`R24` invariants, and the locked Civic Prospectus + Option B Gate Spine visual system.

## Canonical Pointers

- **Integration worktree & branch:** `/home/hamzah/Projects/Kinetix/.claude/worktrees/kinetix-implementation-grill-8097ef` on branch **`increment-1/integration`** (pushed to `origin`; Draft PR `hamzafarooq6236/Kinetix#28` into `main` — do NOT merge PR `#28`).
- **Master Spec & Tickets:** GitHub Issue `hamzafarooq6236/Kinetix#1` + sub-issues `#2`–`#27` (with native GitHub `blocked_by` dependencies).
- **Locked Decisions & Amendments:** [2026-12-20-increment-1-rebuild.md](2026-12-20-increment-1-rebuild.md) (Decisions 1–21, Part 3 Q1–Q33, Deviation Record D1–D8, Part 4 Amendments A1–A5).
- **Domain Invariants:** [docs/domain-invariants.md](../../domain-invariants.md) — exact `R01`–`R24` thresholds & `R14` formula (**50% Relevance · 15% Verification · 15% Reputation · 10% Availability · 10% Budget Fit**).
- **Stack Research Notes (trust over memory):** [docs/research/2026-12-21-stack/README.md](../../research/2026-12-21-stack/README.md) (`00-versions.md` through `06-email-storage.md` — Next 16 `proxy.ts` + async params, Prisma 7.10.1 + `prisma7.config.ts` + `@prisma/adapter-pg`, Better Auth 1.7.31, AI SDK 7 `Output.object` + `instructions`, BullMQ 6.9 `upsertJobScheduler`, SeaweedFS S3, Resend/Mailpit, `file-type@22.4.0`).
- **Direction Contracts (NEVER copy `## Direction contract` prose into source/DOM):**
  - Operate workspace (**Option B: Gate spine**): `.impeccable/surfaces/kinetix-src-app-workspace-layout-tsx.md`
  - Public landing page (`/`, **Civic Prospectus**): `.impeccable/surfaces/kinetix-src-app-page-tsx.md`

## Completed & Closed Tickets (9 / 26 Done)

| Ticket | Merge SHA (`increment-1/integration`) | Summary |
| --- | --- | --- |
| **#2** Repository prep & deviation record | `1a4b8a9` / `d9419e7` | Repo restructured into `fyp/`, prototype removed, deviation record written. |
| **#22** Operate workspace comps | `9908c6a` | Owner locked **Option B: Gate spine** (`kinetix-src-app-workspace-layout-tsx.md`). |
| **#3** Latest-stack skeleton & infra | `a7c0cec` | Next 16.5.3, React 19.3.1, Prisma 7.10.1, PG 18 + `pgvector 0.8.7`, Redis 7.4, BullMQ 6.9, SeaweedFS 4.47 (A1), Mailpit, Caddy HTTPS, TS7 alias verified (A3), health checks, Vitest integration harness. |
| **#4** Register, confirm, sign in & sign out | `80027ec` | Better Auth 1.7.31 mapped to `Account`/`Credential`/`Session`/`AuthToken`, Kinetix hashed `PurposeToken` (24h single-use, resend invalidation, 3/15m throttle), HIBP + 2s local fallback breach check, Resend + React Email + Mailpit transport, `/register`, `/signin`, `/verify-email`, `/dashboard` verify banner. |
| **#6** Admin provisioning & audit backbone | `9c779c4` | Private `npm run admin:create` CLI (no marketplace roles), Admin sign-in routing to `/admin/queue`, DB-trigger append-only `AuditEvent` (`check_violation`), purpose-gated audit log viewer + formula-neutralized CSV export. |
| **#7** Onboarding wizard with soft gate | `b93ab0a` | Reusable `GateSpineShell` (Option B), 4-step Client/Freelancer `/onboarding` wizard w/ Save & finish later, `/dashboard` Setup Progress (`X/4`), service-layer PRD/matching gates, idempotent `+10` credits on first Freelancer activation, magic-byte SeaweedFS avatar streaming. |
| **#5** Session limits, lockout, recovery & email change | `5e5590c` | 30m sliding idle / 24h absolute session cap, `cookieCache: false`, 5-fail/15m `LoginAttempt` lockout, neutral 30m single-use password reset revoking all sessions, email change confirm-new + alert-old, `/profile` active sessions control. |
| **#8** Mock identity, competence evidence & Admin queue | `f6df1f6` | `MOCK-*` synthetic identity requests, magic-byte `PDF`/`PNG`/`JPEG` (≤10 MB) private SeaweedFS evidence, audited split-pane Admin queue viewer (`EVIDENCE_VIEWED`), mandatory-reason decisions w/ email + in-app notice, idempotent `+2` verified-profile bonus (both activation orders), 5-status owner history, BullMQ 6 `upsertJobScheduler` housekeeping (`credential-expiry`, `tmp-upload-cleanup`). |
| **#9** Second-role activation & public Passport | `818ab39` | Second-role `/onboarding?role=...` reuse, active-only Role Switcher, Admin block, SRS `R05`/`R06` competency/badge rules (0-project lock + 4-cert 20pt cap), unauthenticated sanitized `/passport/[id]` + `/api/passport/[id]` (hides email, private files, pending/rejected/revoked/expired items). |

Current verified unit suite on `increment-1/integration` (`818ab39`): **89/89 unit tests passing** across 7 files, 0 TS7 errors, 0 ESLint errors. All Module 1 functional slices (`#4`–`#9`) are complete and closed.

## In Progress When Stopped (Resume Here First!)

- **Ticket #24 — `23. Craft pass: auth, onboarding and dashboards`** (Final ticket to close out **Module 1** 100%!)
  - **Worktree:** `/home/hamzah/Projects/Kinetix/.claude/worktrees/ticket-24-module1-craft`
  - **Branch:** `ticket/24-module1-craft` (based on `increment-1/integration` @ `818ab39`)
  - **Exact state:** The implementer subagent finished editing **23 Module 1 UI/component files** (`globals.css`, `layout.tsx`, `dashboard`, `onboarding`, `profile`, `recover`, `register`, `reset`, `signin`, `verify-email`, `active-sessions-panel`, `email-change-form`, `auth/*`, `onboarding-wizard`, `gate-spine-shell`, `role-switcher`) + added `kinetix/tests/unit/module1-craft-contract.test.ts`, and was stopped right while running a Playwright 320/390/768/1440 px reflow audit. All **24 files are preserved uncommitted** in that worktree (`git status` clean of stray processes).
  - **First steps to resume:**
    1. Inspect `git -C /home/hamzah/Projects/Kinetix/.claude/worktrees/ticket-24-module1-craft status` and `git diff --stat`.
    2. Run `make -C /home/hamzah/Projects/Kinetix/.claude/worktrees/ticket-24-module1-craft check`.
    3. Run the Module 1 exit-gate integration tests once:
       `npm --prefix /home/hamzah/Projects/Kinetix/.claude/worktrees/ticket-24-module1-craft/kinetix run test -- tests/integration/auth-core.test.ts tests/integration/sessions-recovery.test.ts tests/integration/admin-audit.test.ts tests/integration/onboarding-credits.test.ts tests/integration/identity-evidence-queue.test.ts tests/integration/second-role-passport.test.ts`
    4. Fix any failures (and finish any needed 320/390/768/1440 px reflow / WCAG 2.2 AA check), commit cleanly on `ticket/24-module1-craft`, merge `--no-ff` into `increment-1/integration`, push, comment & close `#24`, and remove the worktree + local branch.

## Remaining Module-by-Module Roadmap

Execute strictly one module at a time (do NOT start the next module until the current module's tickets are merged & closed):

1. **Finish Module 1:**
   - `#24` Craft pass: auth, onboarding and dashboards *(WIP in `ticket-24-module1-craft`)*
2. **Module 10 — AI Service Layer & Admin AI Registry:**
   - `#10` (`blocked_by=[]`) AI job runtime tracer (Vercel AI SDK 7 `Output.object` + `instructions` + `@ai-sdk/google` `gemini-3.8-flash` / `gemini-3.5-flash-lite` per A2/A4, BullMQ 6 concurrency 2, 3 attempts / 2s-4s / 30s abort / 120s deadline, 10/15m Redis sliding rate limit, global monthly token budget, `AiConfigVersion` seeded from `.env` only when empty, Redis pub/sub → SSE stream with periodic session re-check)
   - `#11` (`blocked_by=[10]`) Admin AI registry (all 12 functions: 6 live + 6 Increment 2), versioned config edits w/ mandatory reason, `.env` drift warning, live job monitor, 80% budget alert (email + in-app), per-function metrics
3. **Module 2 — Project Scoping / ScopeScribe Studio:**
   - `#12` ScopeScribe canvas and immutable PRD versions (`v1 → v2` diff, paisa-exact PKR milestone builder)
   - Parallel inside Module 2: `#13` (`AG-01` conversational rail via BullMQ + Redis pub/sub SSE + one-click Adopt — strictly never counting unadopted suggestions per `R08`), `#14` (`CAP-01` quote-verified 20-item clarity & readiness strip), `#15` (`CAP-02` ID-verified PKR budget realism & FR-078 bands)
   - `#16` PRD publication gate (`PrdVersion_one_published` partial unique index), `CAP-07` screening, `Held`/`PendingRetry` inline remediation & Admin Held queue
4. **Module 3 — Talent Matching & Freelancer Opportunities:**
   - `#17` Dual-granularity 1536-dim `gemini-embedding-001` L2-normalised embedding pipeline (`vector(1536)` + HNSW cosine index + BullMQ auto-refresh)
   - `#18` `AG-02` matching (exact `50/15/15/10/10` formula + `0.50` required-skill gate + `<50` exclusion), `CAP-03` explanation, automatic top-5 credit-exempt priority invitations, Talent Dossier + slide-over Passport
   - `#19` Freelancer `/opportunities` (full published PRD + personal 5-axis breakdown + bookmark + invite acknowledge/decline + honest Increment 2 boundary)
5. **Final Surfaces, Seed, Eval & Acceptance:**
   - `#20` Demo seed (1 Admin, 2 Clients incl. 1 mid-onboarding, 6 diverse Freelancers, pending queue items, PKR category market rates, committed fixture embeddings keyed by `textHash + model`)
   - `#23` Persuade public landing page (`/`, matching approved Civic Prospectus comp `r1-challenger-bureau.png` with corrected SRS `R14` weights `50/15/15/10/10` and pointer-reactive silk ribbon)
   - `#25` Craft pass: ScopeScribe Studio & Talent Dossier; `#26` Craft pass: Opportunities, Passport & Admin Control Tower
   - `#21` AI evaluation suite (`make ai-eval` — **requires owner review & correction of every fixture label** per Q33!)
   - `#27` Playwright E2E journey (with Mailpit `test` compose profile), ≥17 mutation checks, Impeccable finish review & regenerated `DESIGN.md`, SDS v1.1 / doc sync, plus `/code-review` on `increment-1/integration` (fixes on `fix/<topic>` branch).

## Infrastructure State & Hard-Won Operational Notes

- **Running Docker services (already up & healthy):**
  - `kinetix-db`: `pgvector/pgvector:0.8.7-pg18` on `127.0.0.1:5433`
  - `kinetix-redis`: `redis:7.4-bookworm` (AOF + `noeviction`) on `127.0.0.1:6379`
  - `kinetix-storage`: `chrislusf/seaweedfs:4.47` S3 on `127.0.0.1:9000` (buckets `kinetix-avatars`, `kinetix-evidence`; `docker-compose.yml` now sets `-master.volumeSizeLimitMB=256 -volume.max=64` to avoid default-volume exhaustion across multiple buckets)
  - `kinetix-caddy`: `caddy:2.11.9-alpine` (`network_mode: host`, `127.0.0.1:8443` → `127.0.0.1:3000`, `flush_interval -1` on `/api/*/stream`)
  - Mailpit (`axllent/mailpit:v1.35.1`) is configured under `profiles: ["test"]` (`docker compose --profile test up -d`).
- **Fast worktree hydration pattern:**
  - The integration worktree holds the real `kinetix/node_modules` and local `kinetix/.env`. For each new ticket worktree, symlink `node_modules` (`ln -s .../kinetix-implementation-grill-8097ef/kinetix/node_modules .../ticket-NN/kinetix/node_modules`) and copy `.env` — zero `npm install` needed unless adding a new dependency.
  - For parallel worktrees running integration tests simultaneously, create per-ticket test DBs (`createdb -U kinetix kinetix_test_<NN>`) and point `TEST_DATABASE_URL` there (`tests/global-setup.ts` accepts `/_test(?:_[a-z0-9-]+)?$/i`). Drop `kinetix_test_<NN>` when cleaning up the worktree.
- **Concrete Gotchas Already Solved:**
  - **Vitest command:** Always run `npm --prefix kinetix run test -- tests/integration/<file>.test.ts` (NOT `npm --prefix kinetix exec vitest`, which doesn't `chdir` into `kinetix/`).
  - **`next build`:** Fails Turbopack's hermetic root check inside symlinked `node_modules` worktrees — run `make build` in the integration worktree where real `node_modules` lives.
  - **Shared dev DB:** `kinetix` dev DB currently has migrations up to `#4`; run `npm --prefix kinetix run db:migrate` inside the integration worktree before manual browser testing to apply migrations `#5`–`#8` (`20261221020000`–`20261221030000`).
  - **Prisma 7 & `server-only`:** CLI scripts (`admin:create`) pass `tsx --conditions=react-server`; BullMQ worker files (`src/worker/*`) import `../server/infra/*` and `../server/rules/*` directly without `server-only` so `npm run worker` boots cleanly.
  - **Append-only trigger:** `AuditEvent` trigger raises `ERRCODE = 'check_violation'` (not `restrict_violation`, which Prisma 7's `adapter-pg` masks as `P2003`).
  - **Unrelated processes/worktrees:** Leave other worktrees (`app-prototype-requirements-a0f1b7`, `project-logo-design-c13e87`, `project-status-setup-be3dfa`) and their containers (`kinetix-proto-db`, `kinetix-main-db`, `sfl-test-*`) completely untouched.
