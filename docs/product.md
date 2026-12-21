# Kinetix Product Context

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

* **Clients** (individuals or organizations) who need to turn rough project ideas into clear, structured PRDs, discover genuinely eligible talent, and eventually hire one Freelancer per project with transparent milestones.
* **Freelancers** (individual verified professionals) who maintain a Reputation Passport with skills, availability, portfolio, and Admin-reviewed competence certificates, and browse personalized matched opportunities rather than noisy open bid boards.
* **Administrators** (separate, privately provisioned project-team accounts) who review mock identity requests, competence evidence, held postings, AI registry configuration, live AI jobs, and purpose-gated audit logs.

One marketplace account can activate both Client and Freelancer roles via guided self-service onboarding. Admin accounts are mutually exclusive and never publicly selectable; no account can apply to its own project.

## Product Purpose

Kinetix is an academic AI-assisted freelance marketplace prototype developed as a COMSATS University Islamabad BSSE Final Year Project. Its purpose is to eliminate vague briefs, spam postings, opaque rankings, and unverified talent by pairing strict deterministic business gates with a governed, transparent AI Service Layer.

## Positioning

Unlike conventional freelance boards where clients write ambiguous posts and freelancers race to spam bids, Kinetix enforces a **20-item ScopeScribe PRD gate (14 core + ≥16/20)** with real AI clarification and pre-publication fraud screening (`CAP-07`), ranks only verified eligible talent via **transparent 5-factor `pgvector` matching (`AG-02`)** with plain-language explanations (`CAP-03`), and runs all AI through a **single governed, async BullMQ + Gemini Service Layer** where human acknowledgment always owns consequential decisions.

## Operating Context

* Governed by the approved FYP SRS ([output/docx/Kinetix_SRS_v1.0.docx](../output/docx/Kinetix_SRS_v1.0.docx)), Phase 1 policy baseline (`R01`–`R24`), and Chapter 3 SDS.
* Active rebuild target: **Increment 1** (Modules 1 Identity & Verification, 2 Project Scoping, 3 Talent Matching, and 10 AI Service Layer — 45+ FRs complete, 6 live Gemini AI functions, 6 registered Planned functions). Modules 4–9 remain Increment 2.
* Local infrastructure: Next.js 15 + React 19 + Prisma 6 + PostgreSQL 17 (`pgvector`) + Redis 7 (`BullMQ`) + MinIO (S3-compatible private file storage) + Better Auth + Resend (React Email) + Vercel AI SDK (`@ai-sdk/google`, Gemini-first).

## Capabilities and Constraints

* **Strict SRS `R01`–`R24` fidelity:** 15–128 char passwords, 5-failure/15m rolling lockout, 30m idle / 24h absolute DB sessions with immediate revocation, real Resend verification/reset/change-email links, synthetic `MOCK-*` identity declaration (never real CNIC/biometrics), magic-byte evidence validation (`PDF`/`PNG`/`JPEG`, ≤10 MB), Earn-to-Bid credit cap of 20 (+10 activation, +2 verified profile).
* **Fixed 12-function AI registry:** Exactly 3 Agents (`AG-01`–`AG-03`) and 9 Capabilities (`CAP-01`–`CAP-09`). No runtime fake `offline-rules` fallback; real Gemini calls via async BullMQ workers with live SSE progress, retries (3 attempts, 2s/4s, 120s deadline), quotas (10/15m, 2 concurrent), monthly token budget, and confidence gating.
* **Immutable audit history:** Database triggers block `UPDATE`/`DELETE`/`TRUNCATE` on `AuditEvent`; viewing/exporting requires a stated purpose.
* **Explicitly deferred (Increment 2 & out-of-scope):** Proposals, contracts, workspace, simulated PKR escrow/Stripe test mode, QA evaluation (`AG-03`/`CAP-06`), chat/tickets, multi-freelancer pods, dispute juries, real banking/KYC.

## Evidence on Hand

* Approved SRS, SDS, use-case catalogue, policy baseline, and synthetic demonstration data in `fyp/`.
* Real user research, usability studies, and live AI accuracy benchmarks remain planned and must never be fabricated as completed claims.

## Product Principles

* Human acknowledgment governs publication, invitations, configuration, and enforcement—AI advises and never bypasses gates.
* Original evidence, PRD versions, AI call provenance, and audit records remain traceable and immutable.
* Pending, queued, held, empty, and provider-unavailable states are communicated honestly in real time.
* Server-verified roles and project membership authorize every page, Server Action, and API route.

## Accessibility & Inclusion

English web UI targeting WCAG 2.2 AA: persistent labels, visible keyboard focus, semantic status paired with text (never color alone), consistent PKR and timezone (`Asia/Karachi` default) formatting, and full responsiveness across 320 / 390 / 768 / 1440 px.
