# Kinetix Domain Invariants

Concise, machine-readable reference of non-negotiable business rules from `fyp/phase1/Kinetix_Phase_1_Policy_Baseline.md` (`R01`–`R24`) and `output/docx/Kinetix_SRS_v1.0.docx`. Every rule here must be enforced at the service/rule boundary—never UI-only.

## 1. Accounts, Roles & Sessions (Module 1 — Implemented)

* **Unique email:** Trimmed and lowercased (`normalizeEmail`). One account per normalized email.
* **Roles:** Public signup allows `Client` or `Freelancer` only; `Admin` accounts are created exclusively via `npm run admin:create` and cannot hold marketplace roles.
* **Self-application block:** An account can never match or apply to a project it owns (`accountId === project.ownerId`).
* **Passwords:** 15–128 characters, hashed with `scrypt` (`N=131072, r=8, p=1`), rejecting known compromised passwords.
* **Login protection:** 5 failed sign-ins within a rolling 15-minute window lock login for 15 minutes; unknown emails return the same generic message and take comparable time.
* **Sessions:** 256-bit random opaque tokens (only SHA-256 hash stored in `Session`), `HttpOnly` + `SameSite=Lax`. Expire after **30 idle minutes** or **24 hours absolute**, on sign-out, and on password reset (revokes all sessions).
* **Account tokens:** Single-use (`ConfirmEmail` / `ChangeEmail`: 24 h; `ResetPassword`: 30 min). Max **3 links of any purpose per 15 minutes**. Issuing a new link invalidates earlier unused links of the same purpose; password reset cancels pending email changes.
* **Mock identity:** Synthetic reference matching `/^MOCK-[A-Z0-9-]{3,40}$/` plus explicit synthetic declaration. Admin approve/reject requires a non-empty reason.
* **Competence evidence:** `PDF`, `PNG`, or `JPEG` verified by magic bytes (never extension), ≤10 MB, stored privately outside `public/`. Only `Approved` and unexpired evidence contributes points. Every Admin file read is audited.
* **Competency & badges:** `10` pts per completed project + QA bonus + `5` pts per distinct approved unexpired certificate (capped at 4 certificates = 20 pts). Badge tiers (`Bronze` ≥1 proj & ≥10 pts, `Silver` ≥3 & ≥45, `Gold` ≥5 & ≥90, `Platinum` ≥10 & ≥180) **never** unlock from certificates alone without delivered projects. Neutral reputation without delivery observations = `50`.

## 2. Project Scoping & Publication Gate (Module 2 — Implemented)

* **20-item PRD checklist:** **14 core items** required + **6 optional items**.
* **Approval gate:** Passes iff all **14 core items** are complete AND **≥16 of 20** total items are complete (80% coverage), milestone amounts sum **exactly** to budget in minor units (paisa), and no milestone date exceeds project deadline.
* **AI suggestions:** Never count toward checklist coverage until the Client explicitly accepts/applies them and generates a new PRD version.
* **Advisory indicators:**
  * Clarity (0–100): `round(0.8 * coverage + 0.2 * pctSpecificCriteria)` (from `CAP-01`).
  * Creep risk (0–10): `min(10, 2.5 * flagCount)`.
  * Budget realism (`CAP-02`): `<50%` of category median = `Significantly Below Market`; `50%–<80%` = `Low`; `≥80%` = `Realistic`; 0 samples = `Insufficient sample data`.
* **Publication & screening (`CAP-07`):** Requires verified active Client + explicit acknowledgment of the latest version + advisory lock. If `CAP-07` fails → `PendingRetry` (never publishes). If `risk >= 70`, `confidence < threshold (0.85)`, or any rule/duplicate signal fires → `Held` for Admin review with mandatory reason. At most one `Published` version per project; an older held version can never supersede a newer published version.

## 3. Talent Matching & Credits (Modules 3 & 4 — Implemented / Partial)

* **Eligibility exclusions:** Inactive/unconfirmed/unapproved/incomplete/unavailable Freelancers, project owner, `minBudget > project.budget`, or any required skill lacking both exact match and semantic similarity `>= 0.50`.
* **Weighted ranking (0–100):** `0.50 * relevance + 0.15 * verification + 0.10 * availability + 0.15 * reputation + 0.10 * budgetFit`. Candidates with `total < 50` are excluded. Ties break by `relevance` desc, then account reference asc.
* **Priority invitations:** Up to **5 credit-exempt invitations per project** total (never sent to rejected candidates; held for Client confirmation when `AG-02` confidence `< threshold`).
* **Earn-to-Bid credits:** Ledger of `CreditEvent` with unique `eventKey` (idempotent). Starting activation grant `+10`, verified complete profile bonus `+2`, hard cap `20`.

## 4. AI Service Layer & Audit (Module 10 — Implemented)

* **Fixed 12-function registry:**
  * *Runnable in Increment 1 (6):* `AG-01` (PRD Gen, 0.80), `AG-02` (Semantic Match, 0.80), `CAP-01` (Scope Clarity, 0.75), `CAP-02` (Budget Realism, 0.75), `CAP-03` (Match Explanation, 0.75), `CAP-07` (Fraud Risk, 0.85).
  * *Planned for Increment 2 (6):* `AG-03` (QA Eval, 0.85), `CAP-04` (Proposal Scorer, 0.80), `CAP-05` (Contract Draft, 0.85), `CAP-06` (QA Gap Writer, 0.80), `CAP-08` (Ticket Triage, 0.75), `CAP-09` (Conversation Summarizer, 0.75).
* **Execution guardrails:** Strict Zod input/output schemas (extra fields rejected), per-owner cache (`accountId + functionId + configVersion + model + provider + input`), monthly token ceiling (`1,000,000` default), max **10 new jobs / 15 min** and **2 concurrent** per account, **3 attempts** (delays `0s, 2s, 4s`, `30s`/attempt, `120s` total deadline), `confidence < threshold` → `NeedsHumanReview`.
* **Config & Audit:** Registry changes require a reason and create a new `AiConfigVersion` without mutating historical results. `AuditEvent` is DB-trigger append-only; viewing/exporting requires a stated purpose (itself audited), and CSV cells neutralize formula injection (`=`, `+`, `-`, `@`).

## 5. Increment 2 Invariants (Modules 4–9 — Designed, Not Built Yet)

* **Contracts & Amendments (Module 4):** One Freelancer per project. Both parties must acknowledge the **exact same version**; pending amendments leave the current version effective.
* **Simulated PKR Escrow & Fees (Module 6):** Milestone-specific funding before work starts. Half-up rounding to paisa (`0.01`). Client pays `base + fee(base)`, Freelancer receives `base - fee(base)`, platform retains `2 * fee(base)` where `fee = 8%` (e.g., Rs `10,000` → Client pays `10,800`, Freelancer receives `9,200`, fees `1,600`). Full refund returns Client's 8% fee (`10,800`). Concerns freeze **all** unsettled project escrow; Admin partial settlements must conserve `net + fees + refund == funded` with a recorded reason.
* **QA & Override (Module 7):** Client may explicitly override a returned failed/uncertain `AG-03` result with a reason, but original QA score/verdict stays immutable. Missing QA can never be overridden.
* **Completion Awards (Modules 1, 4, 6):** Certificates, verified completions, and completion credit rewards trigger only when **all** milestones are accepted and paid with **no** active escrow hold.
