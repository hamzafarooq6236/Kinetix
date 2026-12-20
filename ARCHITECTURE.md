# Kinetix Architecture

This document is the top-level architectural map of the Kinetix repository and software system. For exhaustive UML models (55 entity classes, 20 control/provider classes, 49 activity diagrams, 49 sequence diagrams, 12 state machines, 4 ERDs), see [fyp/phase6/content/ch3_core.md](fyp/phase6/content/ch3_core.md).

## 1. Software Architecture (`kinetix/`)

Kinetix is a **layered modular monolith** built on Next.js 15 (App Router), React 19, TypeScript 5, Prisma 6, and PostgreSQL 17 with `pgvector`.

```text
Presentation Layer          kinetix/src/app/**, kinetix/src/components/**
  │  (pages, Server Actions, route handlers — no business decisions)
  ▼
Application Service Layer   kinetix/src/server/*-service.ts, ai-functions.ts
  │  (auth/role/ownership checks, Prisma transactions, advisory locks, audit)
  ├──► Domain Rule Layer    kinetix/src/server/rules/*.ts
  │      (pure deterministic functions — zero DB, zero network, <1s unit tests)
  └──► Infrastructure Layer kinetix/src/server/infra/*.ts
         (Prisma client, scrypt/SHA-256 crypto, magic-byte file storage,
          append-only audit writer, in-app/outbox notifications, AI provider)
```

### Layering Rules
* **Downward calls only.** Presentation calls Application Services (except marking an own notification read and read-only server-component listings). Services call Rules, Infrastructure, or other Services' public operations. Rules call nothing outside `src/server/rules/`.
* **Server-side identity only.** Every protected page and Server Action resolves the session cookie via `requireAccount()` / `requireAdmin()` / `requireMember()` in [kinetix/src/lib/session.ts](kinetix/src/lib/session.ts). Client forms never supply an authoritative `accountId`.
* **Transactional invariants.** Critical state transitions (publication, identity/evidence decisions, credit grants, AI config versioning) commit alongside their `AuditEvent` inside a single Prisma transaction, using PostgreSQL advisory locks (`lock(tx, key)`) to prevent races.

## 2. Database & Security Boundaries

* **Schema:** [kinetix/prisma/schema.prisma](kinetix/prisma/schema.prisma) defines **24 models and 11 enums** for Increment 1.
* **Database-enforced guarantees** ([migration.sql](kinetix/prisma/migrations/20261215061213_init/migration.sql)):
  * `pgvector` extension for `Embedding` cosine similarity (`AG-02`).
  * Append-only triggers (`audit_append_only`, `audit_no_truncate`) rejecting any `UPDATE`, `DELETE`, or `TRUNCATE` on `"AuditEvent"`.
  * Partial unique index `PrdVersion_one_published` allowing at most one `Published` PRD version per project.
  * Unique `CreditEvent.eventKey` enforcing idempotent credit grants.
* **Private uploads:** Competence evidence files are validated by magic bytes (`PDF`/`PNG`/`JPEG`, ≤10 MB), stored outside `public/`, and streamed through [kinetix/src/app/evidence/[id]/route.ts](kinetix/src/app/evidence/%5Bid%5D/route.ts) with ownership/Admin checks and Admin read auditing.
* **AI Provider Boundary:** All AI invocations flow through `execute()` in [kinetix/src/server/ai-service.ts](kinetix/src/server/ai-service.ts) (strict Zod input minimization, per-owner cache, monthly token budget, 10/15m rate limit, 2 concurrent jobs max, 3 attempts with 2s/4s backoff, confidence gating). When `AI_API_KEY` is unset, [ai-provider.ts](kinetix/src/server/infra/ai-provider.ts) runs deterministic `offline-rules` and `offline-hash-512` embeddings and records the provider on every `AiCall`.

## 3. Ten-Module Domain Map

| # | Module | Status | Key Code Paths |
| :---: | --- | --- | --- |
| 1 | Identity & Verification | **Built** *(excl. completion awards)* | `account-service.ts`, `profile-service.ts`, `verification-service.ts`, `rules/account.ts`, `rules/reputation.ts` |
| 2 | Project Scoping (ScopeScribe) | **Built** | `scoping-service.ts`, `rules/scoping.ts`, `rules/screening.ts`, `app/(app)/projects/**` |
| 3 | Talent Matching | **Built** | `matching-service.ts`, `rules/matching.ts`, `app/(app)/opportunities/`, `app/(app)/projects/[id]/talent/` |
| 4 | Contracts & Proposals | **Designed** *(credit grants built)* | `credit-service.ts`, `rules/credits.ts` |
| 5 | Project Workspace | **Designed** | Planned for Increment 2 |
| 6 | Escrow & Payments | **Designed** | Planned for Increment 2 (simulated PKR ledger + Stripe test mode) |
| 7 | QA & Validation | **Designed** | Planned for Increment 2 (`AG-03`, `CAP-06`) |
| 8 | Analytics & Dashboard | **Partial** *(basic summary built)* | `app/(app)/dashboard/page.tsx` |
| 9 | Collaboration & Support | **Partial** *(in-app notices & outbox built)* | `infra/notify.ts`, `app/(app)/notifications/`, `app/(public)/outbox/` |
| 10 | AI Service Layer & Registry | **Built** *(6/12 functions runnable)* | `ai-service.ts`, `ai-functions.ts`, `audit-service.ts`, `app/(app)/admin/ai/` |

## 4. Documented Deviations from SRS Constraints (CON-03 / CON-04)

| SRS Baseline | Current Increment 1 Solution | Reason |
| --- | --- | --- |
| Auth.js (NextAuth) 5 | Opaque PostgreSQL sessions | Auth.js credentials uses JWT only; `FR-004`/`FR-005` require immediate revocation. |
| LangChain.js | Direct OpenAI-compatible HTTP (`ai-provider.ts`) | Increment 1 functions are single structured JSON calls or embeddings. |
| BullMQ 5 + Redis 7 | Synchronous in-request AI execution (120s cap) | Deferred until background jobs are needed (`NFR-PER-02` async latency gap tracked). |
| Socket.IO / SMTP / Stripe | Not connected yet | Belong to Modules 6 and 9 (emails currently write to `EmailMessage` outbox). |

## 5. Academic Documentation Pipeline (`fyp/` → `output/`)

* `fyp/phase1`–`fyp/phase5`: Policy baseline → 65 use cases → 22 interactive mockups → 133 FRs / 30 events / 31 NFRs / 12 IFs → assembled Chapter 2 SRS (`output/docx/Kinetix_SRS_v1.0.docx`).
* `fyp/phase6`: Class/activity/sequence/state/ERD diagram generators + automated evidence injector (`evidence.py` reading `vitest.json`, `playwright.json`, `mutation.txt`) + DOCX builders (`doc_build.py`, `short_build.py`) writing to `output/docx/`.
* `fyp/presentation`: 32-slide SRS presentation deck sources producing `output/pptx/Kinetix_SRS_Presentation_v2.pptx`.
