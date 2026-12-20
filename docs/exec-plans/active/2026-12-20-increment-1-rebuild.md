# Active Execution Plan: Increment 1 Ground-Up Rebuild

*Locked via two-stage `/grill-me` design interview on 20 Dec 2026 (21 resolved decisions across architecture, security, UX, AI, and visual craft).*

## Objective

Rebuild `kinetix/` cleanly from scratch for **Increment 1 (Modules 1, 2, 3, and 10)**—eliminating the fake outbox, bare profile forms, offline-only AI placeholder, and generic shadcn UI—while preserving **100% fidelity to SRS `R01`–`R24`, the exact `R14` matching formula (`50% Relevance · 15% Verification · 15% Reputation · 10% Availability · 10% Budget Fit`), and `ATC-nn` test traceability**.

## Locked Architectural & Product Decisions

### Part 1 — Foundation & Stack (Decisions 1–11)

| # | Decision Area | Locked Choice |
| :---: | --- | --- |
| 1 | **SRS Fidelity** | Clean-slate rebuild inside `kinetix/` staying strictly faithful to `R01`–`R24`, 12 fixed AI functions, synthetic `MOCK-*` identity, and `ATC-nn` traceability. |
| 2 | **Authentication** | **Better Auth** (Prisma + PostgreSQL DB sessions) customized to exact `R02` rules: Email + Password only, 15–128 char passwords + compromised check, 5-failure rolling 15m lockout, 30m idle / 24h max, immediate revocation, active sessions view, separate private Admin provisioning (`npm run admin:create`). |
| 3 | **Email Delivery** | **Resend API exclusively** with branded **React Email** templates (verification, password reset, email change + old-address alert, project invitations, Admin decisions). No `/outbox` page; automated tests inject an in-memory email capture adapter. |
| 4 | **Onboarding** | Dedicated multi-step **`/onboarding` wizard** per role (stepper, avatar upload, interactive skill chips, category cards, optional `MOCK-*` identity & first certificate upload, celebratory activation summary with `+10` credits for Freelancers). Reused for second-role activation; unconfirmed users may complete onboarding with a persistent verify-email banner (strict `R02`). |
| 5 | **AI Provider** | **Vercel AI SDK (`ai` + `@ai-sdk/google`) Gemini-first** + real `gemini-embedding-001` vectors in `pgvector` (`GEMINI_API_KEY` from `.env`). **No runtime `offline-rules` fallback**—honest unavailable/failed state if misconfigured; controlled mock provider strictly in automated tests. |
| 6 | **AI Execution** | **Redis 7 + BullMQ 5** (in `kinetix/docker-compose.yml`) + dedicated worker + **live SSE job progress** in the UI—matching SRS `CON-04` and `NFR-PER-02` (<1s non-blocking submission acknowledgment, 3 retries w/ 2s/4s backoff, 30s/attempt, 120s deadline, 10/15m rate limit, 2 concurrent, monthly token budget). |
| 7 | **Public Entry** | Real **Persuade** public landing page at `/` demonstrating Kinetix's core mechanism (ScopeScribe PRD gate, transparent 5-axis matching, Reputation Passport) before `/register` and `/signin`, leading into the **Operate** app workspace. |
| 8 | **ScopeScribe & Matching Depth** | Rich **ScopeScribe Studio** (live 20-item checklist meter, live PKR milestone-sum & deadline verifier, inline `AG-01` clarification Q&A & one-click suggestion adoption, `v1 → v2` PRD version diff, live BullMQ step progress) + **Talent Dossier** (5-factor weight bars, `CAP-03` explanations, slide-over Passport inspection). |
| 9 | **File Storage** | **S3-compatible object storage via MinIO** in `kinetix/docker-compose.yml` (AWS S3 / Cloudflare R2 ready via env vars), fronted by authorized Next.js routes for avatars and private magic-byte-verified competence evidence (`PDF`/`PNG`/`JPEG`, ≤10 MB, audited Admin reads). |
| 10 | **Scope Boundary** | Rebuild `kinetix/` cleanly in place for Modules 1, 2, 3, and 10 + full Vitest (unit + integration), Playwright E2E, and mutation checks. Modules 4–9 remain Increment 2. |
| 11 | **Impeccable Visual Workflow** | **Comp-first for BOTH the `/` Persuade landing page AND the Operate workspace** (via Impeccable v4.13.16 `concept-seed` + `visualize.md` comps + `serve-question` decision board); **Civic Prospectus** (`civic-bureau-prospectus-late-modern`) locked as visual world, `/` Option 1 (`r1-challenger-bureau.png`) approved, finalized with Impeccable finish review & regenerated `DESIGN.md`. |

### Part 2 — Deep Design Tree (Decisions 12–21)

| # | Decision Area | Locked Choice |
| :---: | --- | --- |
| 12 | **Better Auth Schema & Breached Password Check** | **Unified `Account` schema** mapped directly into Better Auth via `modelName`/`fields` (single source of truth for Kinetix accounts + sessions) + **HIBP k-anonymity API check** (SHA-1 5-char prefix) with automatic fallback to an expanded bundled compromised-password list when offline. |
| 13 | **Resend Sender & Dev Redirect** | Real Resend API with configurable `EMAIL_FROM` + optional **`RESEND_DEV_REDIRECT_TO`** env var so `onboarding@resend.dev` can deliver demo/test signup emails cleanly to the developer's own verified inbox without a custom domain (with intended recipient clearly noted in dev mode; zero `/outbox`). |
| 14 | **Onboarding Gate Policy** | **Soft gate:** New signups enter `/onboarding` directly, with "Save & finish later" supported. Users may visit `/dashboard` immediately and see a persistent **Setup Progress Bar (`X/4 steps`)**; PRD creation/publication and matching eligibility remain strictly gated at the service layer until required profile fields + email confirmation complete. `MOCK-*` identity & first certificate remain skippable inside onboarding. |
| 15 | **ScopeScribe Studio Authoring Model** | **Hybrid 2-Pane Studio combining Direct Editable PRD Canvas + Conversational `AG-01` Interview Rail:** Main pane holds the directly editable structured PRD canvas (goals, deliverables, PKR milestone builder with live paisa-exact sum & deadline validation, acceptance criteria, assumptions), `v1 → v2` diff tab, 20-item readiness strip, and `CAP-01`/`CAP-02` badges. Right rail tabs between a **turn-by-turn conversational ScopeScribe (`AG-01`) chat** (paste rough brief → iterative clarification Q&A → inline provisional cards with one-click **Adopt into Draft** — strictly obeying `R08` never counting unadopted suggestions) and the **20-item checklist inspector**. |
| 16 | **`CAP-07` Hold & `PendingRetry` Recovery** | **Inline Remediation Banner** on `/projects/[id]/prd` showing explicit `CAP-07` reason categories with two actions: **fork an editable revised version `v(n+1)`** to fix flagged issues immediately (never mutating the held version, and an older held version can never supersede a newer published one per `R12`), OR **wait for Admin review** (notified via Resend + in-app notification). `PendingRetry` renders a direct **Retry Screening (`CAP-07`)** action. |
| 17 | **`pgvector` Embedding Architecture** | **Dual-granularity 1536-dim `gemini-embedding-001` (`vector(1536)` + `pgvector` HNSW cosine index):** cached per-skill embeddings (`>= 0.50` semantic skill gate) PLUS indexed holistic Freelancer profile and published PRD vectors (`ProfileEmbedding` / `ProjectEmbedding`), auto-refreshed asynchronously via BullMQ whenever profiles or PRDs update. |
| 18 | **Public Passport & Freelancer Opportunities** | **Publicly shareable `/passport/[id]`** (viewable without login; shows name, avatar, verification seal, badge tier, competency points, reputation, skills, availability, approved unexpired certificate titles/issuers — strictly hiding email, private files, and pending/rejected items). Rich **`/opportunities`** lets Freelancers inspect full published PRDs, their exact 5-axis breakdown (`50/15/15/10/10`), `CAP-03` rationale, Save/Bookmark projects, and Acknowledge/Decline Priority Invitations — with an honest **"Proposals & Contracts unlock in Increment 2 (Module 4)"** boundary. |
| 19 | **Gemini Model Routing & BullMQ Runtime** | **Tiered Gemini defaults:** `gemini-2.5-flash` for `AG-01` PRD drafting/conversational scoping; `gemini-2.5-flash-lite` for fast `CAP-01`, `CAP-02`, `CAP-03`, `CAP-07` scoring (every function's model & threshold remains independently editable in `/admin/ai` with versioned `AiConfigVersion` + mandatory reason, and overridable via `.env`). **`make dev` runs Next.js + BullMQ worker together via `concurrently`** (with standalone `make worker` also provided). |
| 20 | **Admin Control Tower & Demo Seed** | **Unified `/signin`** (auto-routing Admins to `/admin/queue`; Admins remain CLI-provisioned via `npm run admin:create` with no Client/Freelancer roles). **`/admin/queue`** includes an **inline split-pane audited PDF/PNG/JPEG evidence viewer** (recording `EVIDENCE_VIEWED` audit events on stream open). **`make db-init`** seeds a rich FYP demo dataset: 1 Admin, 2 Clients (1 verified with a published + held project, 1 mid-onboarding to showcase the soft gate), 6 diverse verified Freelancers, pending identity/evidence/held queue items, and PKR category market rates. |
| 21 | **Execution Order & Visual Continuity** | Keep **Civic Prospectus** (`civic-bureau-prospectus-late-modern`) and approved `/` landing comp (`r1-challenger-bureau.png`, correcting the 5-axis copy in code to the exact SRS `R14` formula: `50% Relevance · 15% Verification · 15% Reputation · 10% Availability · 10% Budget Fit`). Present **Operate workspace comps** next (reflecting the Hybrid Canvas+Chat ScopeScribe Studio, Soft-Gate Dashboard/Onboarding, 5-Axis Talent Dossier, and Admin Split-Pane Control Tower), then execute Phases B–E cleanly end-to-end. |

## Execution Phases

1. **Phase A — Impeccable Visual Lock (`/` Approved + Operate Workspace Comps):** Advance `/` `build-phase` past `comps`, run `concept-seed --scope surface --mode operate`, present Civic Prospectus Operate workspace comps reflecting all 21 locked decisions, and lock the Operate direction contract.
2. **Phase B — Infrastructure & Schema Foundation:** Docker Compose (`postgres:17` w/ `pgvector`, `redis:7`, `minio` + bucket init), clean `kinetix/package.json` & `.env.example`, unified Better Auth + Kinetix Prisma schema (`vector(1536)` + HNSW index, append-only `AuditEvent` trigger, `PrdVersion_one_published` partial unique index), S3/MinIO storage adapter, Resend + React Email branded Civic Prospectus templates (with `RESEND_DEV_REDIRECT_TO` + test capture adapter), pure domain rules (`src/server/rules/*` + 47+ zero-DB unit tests).
3. **Phase C — Real Auth, Onboarding, Storage & Async AI Service Layer:** Better Auth with exact `R02` guards + HIBP k-anonymity check, soft-gate `/onboarding` wizard & second-role flow, BullMQ worker + Vercel AI SDK `@ai-sdk/google` tiered Gemini `execute()` + `/api/ai/jobs/[id]/stream` SSE endpoint + all 6 live AI functions (`AG-01` hybrid draft/chat, `AG-02` 1536-dim `pgvector` matching, `CAP-01`, `CAP-02`, `CAP-03`, `CAP-07`) + 12-function Admin registry + rich FYP demo seed.
4. **Phase D — Crafted Civic Prospectus Surfaces (Comp-Led + Impeccable Craft Floor):**
   - `/` Persuade landing page (through `spec` → `plates` → `hero` → `sections` → `motion` → `responsive` gates, with live WebGL/Canvas pointer-reactive silk ribbon and exact SRS `R14` weights).
   - Auth (`/signin`, `/register`, `/verify-email`, `/recover`, `/reset`) & Soft-Gate `/onboarding` wizard + Dashboard progress bar.
   - Client Dashboard & Hybrid 2-Pane **ScopeScribe Studio** (editable PRD Canvas + conversational `AG-01` Chat Rail + 20-Item Gate + `v1 → v2` Diff + `CAP-07` Inline Remediation + live BullMQ SSE) + **Talent Dossier** (`50/15/15/10/10` bars, `CAP-03` rationale, slide-over Passport, 5 credit-exempt invitations).
   - Freelancer Dashboard, `/opportunities` (full PRD + 5-axis breakdown + bookmark + invite acknowledge/decline + honest Increment 2 boundary), public `/passport/[id]` & `/passport`, Profile & Active Sessions (`/profile`).
   - Admin Control Tower (`/admin/queue` with inline split-pane audited PDF/PNG/JPEG viewer, `/admin/ai` with 12-function tiered Gemini registry, live BullMQ jobs & purpose-gated Audit Log + formula-neutralized CSV export).
5. **Phase E — Verification, Impeccable Finish Review & Doc Sync:** Full `make check`, Vitest unit + integration tests (`ATC-01`–`ATC-95`+), Playwright E2E journey, `make mutation` (17/17 faults caught), Impeccable `first-viewport`, `comp-diff`, `detect --json`, finish review & regenerated `DESIGN.md` + `.impeccable/design.json`, and docs sync (`ARCHITECTURE.md`, `docs/implementation-status.md`, `make doc-check`).

## Part 3 — Implementation Decisions (Q1–Q33)

*Locked via a third `/grill-me` implementation interview, 20–21 Dec 2026. Full spec: GitHub issue hamzafarooq6236/Kinetix#1.*

> **Correction:** the original wording of Decision 6 ("matching SRS `CON-04`") was inaccurate. The plan departs from `CON-04` and parts of the SDS. These departures are recorded in the Deviation Record below.

| # | Area | Locked Choice |
| :---: | --- | --- |
| Q1 | Baseline divergence | Keep the plan. Record every departure in the Deviation Record (D1–D8) and publish SDS v1.1. |
| Q2 | Repo strategy | Commit outstanding main-checkout work first. Rebuild on a feature branch, starting with one "remove Increment-1 prototype" commit. |
| Q3 | Better Auth mapping | `user → Account`, BA `account → Credential`, `session → Session`, `verification → AuthToken`, all through `modelName`/`fields`. |
| Q4 | Purpose tokens | Kinetix-owned hashed `PurposeToken` table for confirmation (24h), reset (30m) and email change: single use, and a resend replaces outstanding tokens of the same purpose. |
| Q5 | Sessions & lockout | `expiresIn` 30m sliding (`updateAge` ≈ 60s), `cookieCache` off, session hook enforcing a 24h absolute cap, `LoginAttempt` table (5 failures / rolling 15m → 15m block). SSE streams re-check the session. |
| Q6 | Relevance & vectors | Relevance = mean over required skills of the best skill cosine (clamped) × 100. Exact `<=>` search over the eligible set (HNSW optional, with iterative scan). L2-normalise 1536-dim vectors. Set task types. Holistic vectors only order `/opportunities`. |
| Q7 | Role state | `RoleProfile.status: Incomplete \| Active`. +10 credits granted once on the first move to `Active`. The Setup Progress Bar reads the same state. |
| Q8 | E2E email | Mailpit in a `test` compose profile, read through its API. |
| Q9 | Phase order | Phase A ∥ Phase B. Only Phase D waits for the Operate contract. |
| Q10 | Deviation docs | Write the deviation table now. Regenerate SDS v1.1 from `fyp/phase6` in Phase E. |
| Q11 | Old mocks | Move deleted `.impeccable/mocks/decision/*` to `.impeccable/archive/`. |
| Q12 | AG-01 chat | Each turn is a BullMQ job. The worker runs `streamText`, and tokens travel over Redis pub/sub to SSE. Final structured output goes through `generateObject` and Zod. |
| Q13 | Retries | 3 attempts total, 2s/4s backoff, 30s abort per attempt, 120s deadline from submission. Retry on 429/5xx/timeout. Schema-invalid output retries once. Safety blocks never retry. |
| Q14 | Rate limit & budget | 10 per 15m per account across all functions (Redis sliding window). One global monthly token budget: alert at 80%, new jobs refused at 100%. |
| Q15 | Config precedence | `.env` seeds `AiConfigVersion` v1 only. After that the database wins, and a differing `.env` only raises an admin warning. |
| Q16 | Matching trigger | Publication queues AG-02 automatically. The top 5 get credit-exempt priority invitations per `MatchRun`. Re-runs never withdraw sent invitations. |
| Q17 | Seed embeddings | Fixture vectors committed, keyed by `textHash + model`. A model change causes a cache miss and the worker re-embeds. |
| Q18 | Mutation | Rewrite the pattern-based script against the new code. At least 17 mutants, each named by an ATC. |
| Q19 | Demo target | Local Compose with a Caddy TLS proxy for acceptance. A hosted deployment is optional future work. |
| Q20 | Versions | Latest stable stack (see Q28). |
| Q21 | Breach check | Official Better Auth HIBP plugin; on a timeout of about 2s, fall back to a bundled top-100k list. Log which path was used, never the password. |
| Q22 | CAP-01/CAP-02 | Real AI, verified by code (see Q29/Q30). |
| Q23 | Constant factors | Default reputation (50) and budget fit (100) shown honestly as labelled defaults. |
| Q24 | Housekeeping | BullMQ repeatables: temp-upload cleanup (hourly), AI debug purge after 30 days (daily), credential expiry (daily). |
| Q25 | Test isolation | `kinetix_test` database, migrations applied once, `TRUNCATE … RESTART IDENTITY CASCADE` per file, in-process worker with the mock provider, Redis prefix per Vitest worker. |
| Q26 | Phase C order | Vertical slices: auth → onboarding & storage → ScopeScribe/AG-01 + SSE → CAP-07 publication → embeddings/AG-02/CAP-03 + invitations → admin queue/registry/audit. |
| Q27 | Done means | All Increment-1 FRs Complete with ATCs, all ATCs green, all mutants caught, Playwright journey passing, Impeccable finish review clean. FR-061 deferred. |
| Q28 | Exact stack | Node 24 LTS, Next 16, React 19.3, Prisma 7.10 (driver adapter, `prisma.config.ts`), PostgreSQL 18 + pgvector 0.8, Better Auth 1.7, AI SDK 7, BullMQ 6, Zod 4, Vitest 5, Playwright, Tailwind 4. TypeScript 7 tried in the Phase B spike, with fallback to newest 5.x/6.x if the toolchain breaks. |
| Q29 | CAP-01 design | The model returns a verdict, reason and exact PRD quote for each of the 20 items. Code checks each quote exists (otherwise `missing`), scores Σ(clear 1, ambiguous 0.5, missing 0) × 5, and gates at 16 or more clear. |
| Q30 | CAP-02 design | The model picks comparable market-rate records by ID with reasons, and writes the advice. Code validates the IDs, computes median and ratio, and applies the FR-078 bands. |
| Q31 | AI eval suite | `make ai-eval` runs the real model on frozen fixtures against NFR targets (completeness ≥ 85% / 15 briefs; recall@5 ≥ 0.80 / 20 briefs + 50 profiles) plus about 15-case agreement sets for CAP-01, CAP-02 and CAP-07. Promoting a config requires a passing run. |
| Q32 | AI outage | Draft saves; the readiness item shows "check pending" with Retry; publication stays blocked. Scores are never fabricated. |
| Q33 | Fixture labels | Agent drafts fixtures and candidate labels; the owner reviews and corrects every label; `labeledBy`/`reviewedAt` recorded. |

## Deviation Record (D1–D8)

None of these deviations changes the behaviour required by `R01`–`R24`.

| # | Baseline (doc) | Built | Reason |
| :---: | --- | --- | --- |
| D1 | SRS `CON-04`: Auth.js/NextAuth 5 | Better Auth | Database sessions, hooks for R02 lockout, idle timeout and revocation |
| D2 | SRS `CON-04` / §7.10: LangChain.js pipelines | Vercel AI SDK | Typed structured output and streaming with Zod, smaller surface |
| D3 | SDS: one OpenAI-compatible model/embedding interface | Native Gemini via `@ai-sdk/google` | First-class embeddings and structured output |
| D4 | SDS class model: `OfflineAiProvider` | Removed; honest unavailable/failed states | Fake AI output would break R08/R14 honesty |
| D5 | SDS: SMTP-compatible email | Resend HTTP API + React Email | Deliverability without running a mail server |
| D6 | SDS "current increment": no Redis, outbox table, synchronous AI | Live Redis/BullMQ, real email, async jobs | Purpose of the rebuild |
| D7 | SRS `CON-04`: Socket.IO | SSE for AI job progress (Socket.IO kept for Increment-2 chat) | Progress only flows one way |
| D8 | SRS `CON-03` / `CON-04` version lines (Next 15, Prisma 6, Node 22, BullMQ 5) | Latest stable lines | Current, supported releases |

## Part 4 — Amendments from the stack research spike (21 Dec 2026)

| # | Area | Amendment |
| :---: | --- | --- |
| A1 | Object storage (Decision 9) | MinIO images are gone from Docker Hub and upstream is archived. Local Compose runs **SeaweedFS** (`chrislusf/seaweedfs:4.47`) in S3 mode (`-filer -s3 -s3.port=8333`). Buckets (`kinetix-avatars`, `kinetix-evidence`) are created idempotently from Node (`ensureBuckets()`) at startup/health check. The app still talks plain S3, so AWS S3 or R2 works through env vars. |
| A2 | Gemini models (Decision 19) | `gemini-2.5-flash` was shut down on 2026-12-01, and `gemini-2.5-flash-lite` needs prior 2.5 usage. Defaults become **`gemini-3.8-flash`** (AG-01) and **`gemini-3.5-flash-lite`** (CAP-01/02/03/07), with `thinkingLevel` instead of `thinkingBudget`. These are configuration only, through `AiConfigVersion` v1. `gemini-embedding-001` stays. |
| A3 | Versions (Q28) | Prisma pinned to **7.10.1** (npm `latest` is the 8 RC, which Better Auth does not support). **TypeScript 7 spike outcome (#3):** Next's documented npm alias setup (`"@typescript/native": "npm:typescript@7.1.2"` + `"typescript": "npm:@typescript/typescript6@6.0.2"`) succeeded cleanly across `tsc --noEmit` (native TS 7.1.2 CLI), `eslint .` (ESLint 10.17.0 + `eslint-config-next@16.5.3` using the TS6 compiler API), and `next build` (Next 16.5.3 Turbopack CLI typecheck) — adopted with no fallback needed. BullMQ 6.9.0 + ioredis 6.2.0 verified via live job execution and `upsertJobScheduler` smoke tests. pgvector image pinned to `0.8.7-pg18`. Node 24 LTS+ (verified on Node 26.12.0). |
| A4 | AI SDK 7 | `generateObject` is deprecated; structured output uses `generateText`/`streamText` with `Output.object` and Zod. |
| A5 | Operate direction | Owner chose **Option B — Gate spine** (#22). The contract is in `.impeccable/surfaces/`. |
