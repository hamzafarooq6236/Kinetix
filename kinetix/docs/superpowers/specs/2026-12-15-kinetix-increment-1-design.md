# Kinetix increment 1: design

**Why.** The FYP evaluation needs a full SDS plus at least 30 percent of the system working, with honest implementation and testing chapters. Upload is 16 December 2026.

**Goal.** One demonstrable path: register, confirm email, complete a profile, get identity approved by an Admin, write a brief, generate and approve a PRD, pass risk screening, publish, and see ranked Freelancers with invitations.

**Scope.** Module 1 Identity & Verification, Module 2 Project Scoping, Module 3 Talent Matching, Module 10 AI Service Layer. In-app notifications and the credit balance are included only where these modules need them.

**Non-goals.** Proposals, contracts, workspace, payments, QA, chat, tickets, exports to PDF, SMTP delivery. They are designed in Chapter 3 and labelled not implemented.

**Anti-goal.** Reporting anything as working, tested or AI-generated when it is not.

## Approaches considered

| Approach | Trade-off |
| --- | --- |
| A. Layered modular monolith in Next.js (chosen) | One process to run at the demo; the SRS already fixes this stack. Modules share a database, so boundaries are kept by service files, not by the network. |
| B. Separate API server and React client | Clearer network boundary, but doubles validation, deployment and test setup for no SRS requirement. |
| C. Microservices per module | Independent scaling nobody needs at 30 concurrent users; distributed transactions would complicate escrow. |

## Decisions

- Four layers: presentation (`src/app`, `src/components`), application services (`src/server/*-service.ts`), domain rules (`src/server/rules/*`, pure functions), infrastructure (`src/server/infra/*`, Prisma, files, AI provider). Calls go downward only.
- Opaque database sessions instead of Auth.js: its credentials provider supports only JWT sessions, while FR-004 and FR-005 need immediate revocation.
- Direct OpenAI-compatible HTTP call instead of LangChain, and in-request execution instead of BullMQ/Redis, until multi-step Agents or background jobs need them. Recorded as deviations from CON-04.
- A rule-based offline provider runs when no AI key is configured. Every record stores the provider name so the two can never be confused.
- Audit rows are protected from update and delete by a database trigger.
- Emails are stored in an outbox table. A local page shows them only when `MAIL_OUTBOX=1`.
- UI: shadcn/ui components themed with the tokens already approved in `DESIGN.md`.
