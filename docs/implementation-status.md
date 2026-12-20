# Implementation Status & Roadmap

*Last verified against `kinetix/` and `fyp/phase6/evidence.py`: 20 Dec 2026.*

A functional requirement is counted **Complete** only when all specified behavior runs in `kinetix/` and is covered by at least one automated test (`ATC-01`–`ATC-95`).

## 1. Module Progress (133 Functional Requirements)

| # | Module | Total | Complete | Partial | Not Started | Increment |
| :---: | --- | :---: | :---: | :---: | :---: | --- |
| 1 | Identity and Verification | 28 | 20 | 7 | 1 | Increment 1 *(completion awards in Inc. 2)* |
| 2 | Project Scoping (ScopeScribe) | 9 | 9 | 0 | 0 | **Increment 1 Complete** |
| 3 | Talent Matching | 8 | 8 | 0 | 0 | **Increment 1 Complete** |
| 4 | Contracts and Proposals | 21 | 0 | 3 | 18 | Increment 2 *(credit grants built)* |
| 5 | Project Workspace | 7 | 0 | 0 | 7 | Increment 2 |
| 6 | Escrow and Payments | 14 | 0 | 0 | 14 | Increment 2 |
| 7 | QA and Validation | 10 | 0 | 0 | 10 | Increment 2 |
| 8 | Analytics and Dashboard | 5 | 0 | 1 | 4 | Increment 2 *(basic dashboard built)* |
| 9 | Collaboration and Support | 18 | 1 | 4 | 13 | Increment 2 *(in-app notices & outbox built)* |
| 10 | AI Service Layer and Registry | 13 | 7 | 6 | 0 | Increment 1 *(6/12 functions runnable)* |
| | **Total** | **133** | **45 (33.8%)** | **21 (15.8%)** | **67 (50.4%)** | |

## 2. Screen Coverage (`M01`–`M22`)

* **Built (11 screens + utility routes):** `M01` Account access (`/signin`, `/register`, `/confirm`, `/recover`, `/reset`), `M02` Profile & mock identity (`/profile`), `M03` Reputation Passport (`/passport`, `/passport/[id]`), `M04`/`M05` Client & Freelancer dashboards (`/dashboard`, partial), `M06` Matched Opportunities (`/opportunities`), `M07` ScopeScribe Brief (`/projects/[id]`), `M08` PRD Review (`/projects/[id]/prd`), `M09` Ranked Talent (`/projects/[id]/talent`), `M20` Verification & moderation queue (`/admin/queue`, partial), `M22` AI registry, calls & audit (`/admin/ai`), plus `/notifications`, `/outbox`, `/evidence/[id]`, `/audit-export`.
* **Not Built Yet (11 screens):** `M10` Project details & proposal, `M11` Proposal review & negotiation, `M12` Contract & amendment review, `M13` Workspace & task board, `M14` Delivery, QA & acceptance, `M15` Milestone escrow & payments, `M16` Project chat & summaries, `M17` Support tickets, `M18` Feedback & suggestions, `M19` Platform/AI operations overview, `M21` Held-project review & settlement.

## 3. Recommended Increment 2 Build Sequence

Follow the dependency order already modeled in `fyp/phase6/class_model.py`:

1. **Module 4 (Proposals & Contracts):** `Proposal`, `ProposalVersion`, `CounterOffer`, `Contract`, `ContractVersion`, `Acknowledgment`, credit reservation/refund (`credit-service.ts`), `CAP-04` proposal scoring, `CAP-07` proposal screening, `CAP-05` contract drafting, screens `M10`–`M12`.
2. **Module 5 (Project Workspace):** `ContractMilestone`, `Task`, `Delivery`, funding-gate lock on work start, screen `M13`.
3. **Module 6 (Escrow & Payments):** Simulated PKR ledger (`EscrowAllocation`, `Invoice`, `Concern`), 8%+8% minor-unit conservation pure rules, Stripe Connect test-mode webhook handler, whole-project holds & Admin settlement (`M15`, `M21`).
4. **Module 7 (QA & Validation):** `QaReport`, `CriterionResult`, `AG-03` + `CAP-06`, Client acceptance & reasoned override preserving original QA (`M14`), plus completion certificates/badges backfilling Modules 1 & 4.
5. **Modules 8 & 9 (Analytics, Chat, Support, SMTP, Background Jobs):** `MetricSnapshot`, PDF/CSV exports, `ChatMessage`, `ThreadSummary` (`CAP-09`), `SupportTicket` (`CAP-08`), governance feedback/votes, SMTP delivery, BullMQ/Redis + Socket.IO (`M16`–`M19`).
6. **Live AI Validation & Deployment:** Configure OpenAI-compatible API key, run SRS human-agreement validation dataset, resolve `npm audit` advisories, and deploy behind HTTPS.
