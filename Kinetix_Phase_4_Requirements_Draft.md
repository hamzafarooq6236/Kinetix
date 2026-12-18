# Kinetix Software Requirements Specification

Chapter 2 content draft | Version 0.4 | 26 October 2026

Kinetix connects Clients, individual Freelancers and separate Administrators through verified profiles, structured scoping, semantic matching, mutual contracting, milestone work, governed QA and simulated PKR settlement. This chapter specifies observable required behavior and acceptance targets across ten modules. The requirements support review before final Word assembly.

Requirement status: specified for review. Quality and AI evaluation targets are planned acceptance conditions, not achieved results. Mock identity, Stripe test payments and all mockup examples are simulations. This document does not report interviews, participant recruitment, measurements, production integrations or supervisor approval.

Authority: direct user decisions supersede the revised scope where documented; the accepted Phase 1 policy baseline governs detailed rules, followed by approved Phase 2 use cases and Phase 3 field/state specifications. The supplied report template contributes Chapter 2 structure only; its example technologies and unrelated report chapters do not prescribe Kinetix behavior. The Influenza SRS is a presentation reference, not a source of Kinetix features.

| Item | Meaning |
| --- | --- |
| shall | A required observable behavior or acceptance condition. |
| FR / NFR / IF / EV | Functional requirement / quality requirement / external interface / backend event analysis. |
| UC / M / R | Approved use case / distinct mockup / accepted Phase 1 rule section. |
| PRD / QA | Product Requirements Document / quality assurance evaluation. |
| PKR / f(M) | Simulated Pakistani rupees / eight-percent fee rounded half-up to two decimals. |
| Human gate | Explicit authorized review of the returned output; never permission to invent a missing mandatory result. |
| Verification scenario | Planned observable check, not an existing automated test or a claimed passing application result. |

## 2.1 User Classes and Characteristics

| Class | Characteristics and required work | Authority boundary |
| --- | --- | --- |
| Visitor | Ordinary browser/form skills; registration and sign-in/recovery entry. | May request marketplace access; cannot create Admin. |
| Client | Expected to describe needs, review PRD/criteria, choose one worker, fund and review deliveries. | Own project only; final acceptance; cannot apply to own project via another role. |
| Freelancer | Expected to maintain skills/evidence and prepare digital deliverables; discovers matched work and submits proposals/deliveries. | Own applications and hired projects; cannot approve own delivery or self-award credentials. |
| Administrator | Expected to interpret verification queues, evidence, support, audit and payment records. | Separate privately provisioned account; reasoned enforcement and held-fund decisions; review reads need purpose and audit. |
| Dual-role marketplace account | Client and Freelancer independently activated by profile completion; one shared email and identity. | Role switching changes view, not ownership; Admin never gains marketplace roles. |
| External services | Model/embedding, Stripe Test and email delivery participate through controlled interfaces. | Internal Agents, Capabilities, ledger and scheduler are system components, not independent human actors. |

User characteristics are anticipated task needs, not survey findings. Marketplace users see only authorized profile summaries and their project-party records. Suspended users retain permitted own history and support; credentials, raw evidence, private contacts and risk/payment identifiers are not public.

| Action | Client | Freelancer | Admin |
| --- | --- | --- | --- |
| Edit workspace tasks | Own project | Hired project | Purpose-authorized review; no party impersonation |
| Propose / approve amendment | Yes / own acknowledgment | Yes / own acknowledgment | No replacement of mutual approval |
| Submit / accept delivery | Accept only | Submit only | Reasoned financial exception; not fabricated Client acceptance |
| Fund / normal release | Initiate test funding | View own net | Internal ledger releases; Admin resolves held allocations |
| Read private project context | Project party | Project party | Support/fraud/payment purpose, logged |
| Account/identity/evidence decisions | Request / own profile | Request / own evidence | Review with reason |

## 2.2 Operating Environment

OE-01. Kinetix shall operate as an English-language responsive web application on the supported browser snapshot: the latest two major releases of Chrome, Firefox, Edge and Safari at the frozen acceptance-test date, including Chrome Android and Safari iOS. User operating-system support follows these browsers. Native apps and a guest-searchable Freelancer directory are outside the MVP.

OE-02. The acceptance reference shall use Linux x86-64 with 4 vCPU and 8 GB server capacity, thirty concurrent authenticated sessions, two concurrently active AI jobs, two hundred active projects and five hundred Freelancer profiles. Reference clients shall have at least 10 Mbps network access and at most 150 ms network RTT. Exact installed versions, test browser snapshot, model/cache conditions and deployment configuration shall be recorded at implementation/evaluation.

OE-03. The environment shall provide a Node runtime, relational/vector persistence, Redis-backed transient work, private file storage, configured model/embedding service, email delivery and Stripe test-mode interfaces. Hosting provider, region, endpoints and credentials are replaceable deployment configuration subject to these contracts; this specification does not claim they have been provisioned.

## 2.3 Design and Implementation Constraints

| ID | Constraint and rationale | Source |
| --- | --- | --- |
| CON-01 | Web-only English academic prototype, simulated PKR, mock identity and Stripe test mode. No production KYC, banking, crypto, tax filing or legal escrow/enforcement. | R01 R20 |
| CON-02 | Exactly three multi-step/multi-source Agents and nine single-call structured-output Capabilities behind one shared AI service; no additional AI for moderation, creep, notification, competency or health. | R01 R14 |
| CON-03 | Source client stack: Next.js 15, React 19, TypeScript 5, Tailwind 3.4+; server/persistence: Node.js 22, PostgreSQL 17, Prisma 6, Redis 7, pgvector 0.8+. | R20 |
| CON-04 | Source service/tool baseline: Auth.js/NextAuth 5, LangChain.js 0.3+, BullMQ 5, Socket.IO 4.7+, Zod 3.23+, Jest/Vitest 29+/2+, Playwright 1.48+. Select compatible patched releases in the agreed source version lines during implementation; these are not claims of latest releases. | R20 |
| CON-05 | No full dispute reconstruction/recommendation/jury, pods or multi-worker payouts, generic workflow automation or third-party workflow integrations, continuously reranked proposals, portfolio intelligence, task-context retrieval AI, narrative analytics AI or translation. Lightweight concern hold/settlement, ordinary portfolio links, stored context and structured metrics remain required. | R01 |
| CON-06 | No in-app skill-test engine, fabricated assessment score, real identity evidence collection or autonomous external modification; no required second self-hosted model deployment. | R04 R14 R20 |
| CON-07 | AI is decision support. Client acceptance, mutual contract approval and reasoned Admin enforcement/settlement remain human gates; a returned reviewable result is different from an unavailable required result. | R09 R11 R14 |
| CON-08 | Seeded category rates and transparent score formulas are prototype choices. No competitor tariff, private algorithm, inactivity auto-payment or validated commercial accuracy is imported. | R01 R06 R23 |

## 2.4 Use case Diagram

The approved actor model defines nine actors (including abstract shared roles and three external services), sixty-five use cases and nine view diagrams. Solid associations indicate participation rather than workflow order. Include denotes mandatory supporting behavior; extend denotes conditional behavior at an extension point. Internal AI functions, ledger and scheduler remain inside the Kinetix boundary. The diagrams and actor permissions are reproduced by reference from the approved Phase 2 package; functional requirements below retain its complete main, alternate and exception behavior.

![P01 System overview](phase2/diagrams/P01.png)
P01 System overview

![P02 Shared account and role access](phase2/diagrams/P02.png)
P02 Shared account and role access

![P03 Shared project collaboration and support](phase2/diagrams/P03.png)
P03 Shared project collaboration and support

![P04 Client scoping, matching and hiring](phase2/diagrams/P04.png)
P04 Client scoping, matching and hiring

![P05 Client delivery decisions and payments](phase2/diagrams/P05.png)
P05 Client delivery decisions and payments

![P06 Freelancer evidence, opportunities and proposals](phase2/diagrams/P06.png)
P06 Freelancer evidence, opportunities and proposals

![P07 Freelancer project execution and earnings](phase2/diagrams/P07.png)
P07 Freelancer project execution and earnings

![P08 Admin verification, moderation and support](phase2/diagrams/P08.png)
P08 Admin verification, moderation and support

![P09 Admin oversight, audit and held-fund settlement](phase2/diagrams/P09.png)
P09 Admin oversight, audit and held-fund settlement

The detailed use case catalogue remains phase2/Kinetix_Use_Case_Catalogue.md and editable UML remains phase2/Kinetix_Actor_Use_Cases.drawio. The Phase 4 traceability tables connect every UC-01 through UC-65 to requirements. No architecture, sequence, activity or database-design chapter is introduced here.

## 2.5 Requirement Identifying Technique

Mockup-Based Requirement Analysis identifies feature obligations from approved screen controls, field validations, visible data, state transitions and role boundaries. Event-Response analysis supplements it for backend-only processes, provider callbacks, timers, retries and accounting. Completed elicitation consists of supplied-document analysis, recorded user decisions and the prior official-source policy research. Interviews, questionnaires, usability studies and evaluation datasets remain planned.

### 2.5.1 Derivation and traceability

For each source feature, preserve its Phase 2 use cases; connect each use case to its Phase 3 screens and fields or backend event; write a feature-level shall statement and observable scenarios; retain its R-rule IDs and source feature identifiers; then check coverage in both directions. All requirements in this draft are MVP requirements. Alternate and failure behavior is part of the requirement, not an optional enhancement. Phase 4 corrects one trace omission: existing UC-31 revision requests are explicitly linked to scope 7.7 FE-5 and FE-6 (recommended revisions and QA history); the approved behavior is unchanged.

Scope_Requirement_Traceability.csv contains all seventy source feature statements and their UC, screen, event and FR links. Requirement_Traceability.csv provides reverse FR provenance. Field_Requirement_Traceability.csv links every field to its screen-validation requirement and applicable feature requirements. Event_Response.csv and Quality_Interface_Traceability.csv retain backend and non-functional/interface links. Coverage proves trace presence, not implemented correctness or achieved performance.

### 2.5.2 Proposed mockups and field requirements

Twenty-two distinct mockups were approved for continuation to this phase, exceeding the minimum ten. They contain 130 field/control groups and 112 reviewable states. Mockups illustrate behavior and layout; exact production pixel placement remains a design concern. Required fields are conditional on the selected role, state and action. Read-only groups specify display and access behavior rather than writable inputs. The offline interactive file is Kinetix_Phase_3_Mockups.html; full desktop/mobile/variant artwork remains in phase3/screens and the Phase 3 PDF.

#### M01 Account access

Role: Visitor / Account Holder. Primary action: Sign in / create marketplace account. Validation requirement: FR-UI-01. Use cases: UC-01, UC-02, UC-03, UC-04, UC-05, UC-09.

States: sign-in: Sign in; register: Public registration; confirmation: Email confirmation; recovery: Password recovery; invalid: Inline validation / invalid credentials; expired: Expired confirmation link.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M01-F01 | Email address (Email) | For applicable action: Normalized unique email at registration; neutral recovery response. |
| M01-F02 | Password (Password) | For applicable action: 15-128 characters; reject compromised values at the service boundary. |
| M01-F03 | Starting role (Choice) | For applicable action: Client or Freelancer only; no Admin option. |
| M01-F04 | Display name (Text) | For applicable action: Required for registration; saved to the shared profile. |

#### M02 Role profiles and mock identity

Role: Client / Freelancer. Primary action: Save profile / activate second role. Validation requirement: FR-UI-02. Use cases: UC-01, UC-06, UC-07, UC-08, UC-35.

States: profile: Client profile and shared identity; activate: Activate Freelancer role; activate-client: Activate Client role; freelancer: Freelancer profile; pending: Mock verification pending; incomplete: Second-role fields incomplete.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M02-F01 | Display name (Text) | For applicable action: Own shared profile only. |
| M02-F02 | Contact email (Read-only) | For applicable action: Confirmation status cannot be self-awarded. |
| M02-F03 | Timezone (Choice) | For applicable action: Default Asia/Karachi; dates are labeled PKT. |
| M02-F04 | Skills (Text) | For applicable action: Required for Freelancer activation; normalized skill terms. |
| M02-F05 | Availability (Choice) | For applicable action: Available, Limited or Unavailable. |
| M02-F06 | Minimum project budget (PKR) (Money) | Optional/display: Nonnegative decimal; affects eligibility. |
| M02-F07 | Synthetic verification reference (Text) | For applicable action: Synthetic reference and declaration only. |
| M02-F08 | Mock identity declaration (Checkbox) | For applicable action: Required before request; no real identity document upload. |
| M02-F09 | Freelancer headline (Text) | For applicable action: Required for Freelancer profile completion. |
| M02-F10 | Freelancer description (Long text) | For applicable action: Required role description. |
| M02-F11 | Supported work category (Choice) | For applicable action: At least one supported category for Freelancer activation. |
| M02-F12 | Client classification (Choice) | For applicable action: Individual or Organization. |
| M02-F13 | Organization name (Text) | Optional/display: Optional for an Organization Client. |
| M02-F14 | Portfolio reference (Text) | Optional/display: Optional; raw private credentials are separate. |

#### M03 Reputation Passport and competence

Role: Freelancer / permitted Client summary. Primary action: Submit competence evidence / view completion certificate. Validation requirement: FR-UI-03. Use cases: UC-36, UC-37, UC-61.

States: passport: Owner Passport; evidence: Submit certificate evidence; client-summary: Permitted Client summary; pending: Evidence pending review; completion: Completed-project certificate.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M03-F01 | Skill or credential title (Text) | For applicable action: Identify the competence evidence. |
| M03-F02 | Issuer (Text) | For applicable action: Record the supplied issuer; do not invent test scores. |
| M03-F03 | Issue date (Date) | For applicable action: Valid date not after expiry. |
| M03-F04 | Expiry date (Date) | Optional/display: Optional; expired evidence loses its separate contribution. |
| M03-F05 | Evidence file (File) | For applicable action: PDF/PNG/JPEG, at most 10 MB; private raw file. |
| M03-F06 | Credential reference (Text) | Optional/display: Optional issuer/reference information. |
| M03-F07 | Relevant skills (Text) | For applicable action: Identify the skills supported by the evidence. |
| M03-F08 | Issuer assessment score (Text) | Optional/display: Only if explicitly evidenced by the external issuer; otherwise Not Assessed. |

#### M04 Client dashboard

Role: Client. Primary action: Create a project / open next decision. Validation requirement: FR-UI-04. Use cases: UC-09, UC-17, UC-18.

States: overview: Projects and next decisions; notifications: In-app notifications; empty: No projects yet; loading: Loading project data; error: Project data unavailable.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M04-F01 | Project status filter (Choice) | Optional/display: Filter the Client's own projects. |
| M04-F02 | Report format (Choice) | For applicable action: PDF or CSV; at most 5,000 permitted rows. |
| M04-F03 | Notification state (Read-only) | Optional/display: Unread/read state belongs to the current account. |

#### M05 Freelancer dashboard

Role: Freelancer. Primary action: Open funded work / browse matched opportunities. Validation requirement: FR-UI-05. Use cases: UC-09, UC-17, UC-18, UC-40, UC-61.

States: overview: Work, proposals and earnings; credits: Earn-to-Bid history; empty: No active work; loading: Loading role data; error: Role data unavailable.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M05-F01 | Work status filter (Choice) | Optional/display: Own hired projects only. |
| M05-F02 | Report format (Choice) | For applicable action: Own permitted PDF/CSV data. |
| M05-F03 | Credit history type (Choice) | Optional/display: Charges, reservations, rewards and refunds are distinct. |

#### M06 Matched Opportunities

Role: Freelancer. Primary action: Open an eligible matched project. Validation requirement: FR-UI-06. Use cases: UC-38.

States: feed: Eligible personalized feed; empty: No eligible matches; loading: Matching in progress; unavailable: Matching service unavailable; ineligible: Verification/profile gate.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M06-F01 | Search matched projects (Search) | Optional/display: Search only the existing eligible feed. |
| M06-F02 | Work category (Choice) | Optional/display: Filter eligible items; does not expand visibility. |
| M06-F03 | Invitation filter (Choice) | Optional/display: All eligible or priority invitations only. |

#### M07 ScopeScribe guided brief

Role: Client. Primary action: Save draft / generate reviewable PRD. Validation requirement: FR-UI-07. Use cases: UC-20, UC-21.

States: brief: Guided brief editor; milestones: Milestone and acceptance details; missing: Required-field validation; generating: PRD generation queued; unavailable: Generation unavailable / retry.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M07-F01 | Project title (Text) | For applicable action: Required core PRD item. |
| M07-F02 | Work category (Choice) | For applicable action: Supported work category. |
| M07-F03 | Problem and goals (Long text) | For applicable action: Required; actual Client input. |
| M07-F04 | Project budget (PKR) (Money) | For applicable action: Positive base budget; milestone bases must sum to it. |
| M07-F05 | Delivery deadline (PKT) (Date) | For applicable action: Milestone dates fit this deadline. |
| M07-F06 | Target users (Text) | For applicable action: Required core PRD item. |
| M07-F07 | Deliverables (Long text) | For applicable action: Named outputs; no open-ended invented scope. |
| M07-F08 | Constraints and exclusions (Long text) | For applicable action: Explicit None is allowed when confirmed. |
| M07-F09 | Required skills (Text) | For applicable action: Normalized required skill terms. |
| M07-F10 | Revisions per milestone (Integer) | For applicable action: Initial visible default 2; mutually agreed later. |
| M07-F11 | Milestone title (Text) | For applicable action: Named milestone deliverable. |
| M07-F12 | Milestone base (PKR) (Money) | For applicable action: All milestone bases sum to project budget. |
| M07-F13 | Milestone date (PKT) (Date) | For applicable action: Within project deadline. |
| M07-F14 | Milestone acceptance criteria (Long text) | For applicable action: Observable mandatory pass conditions. |
| M07-F15 | Explicit exclusions (Long text) | For applicable action: Confirmed None is permitted; do not invent exclusions. |
| M07-F16 | Overall success criteria (Long text) | For applicable action: Required core PRD item. |
| M07-F17 | Technical preferences (Text) | Optional/display: Optional checklist item 15. |
| M07-F18 | Reference assets (Text) | Optional/display: Optional checklist item 16. |
| M07-F19 | Dependencies (Text) | Optional/display: Optional checklist item 17. |
| M07-F20 | Risks and assumptions (Text) | Optional/display: Optional checklist item 18. |
| M07-F21 | Communication preferences (Text) | Optional/display: Optional checklist item 19. |
| M07-F22 | Preferred start window (Text) | Optional/display: Optional checklist item 20. |

#### M08 PRD review and approval

Role: Client. Primary action: Approve version and submit posting checks. Validation requirement: FR-UI-08. Use cases: UC-21, UC-22.

States: review: Ready for Client review; pending: Posting checks pending / not published; approved: Approved and checks cleared; incomplete: Core/checklist gate failed; unavailable: Required screening unavailable.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M08-F01 | PRD version (Read-only) | For applicable action: The exact version is retained with approval. |
| M08-F02 | Checklist coverage (Read-only) | For applicable action: All 14 core; at least 16 of 20 total. |
| M08-F03 | Client approval acknowledgment (Checkbox) | For applicable action: Explicit review/approval of the shown version. |
| M08-F04 | Posting screening status (Read-only) | For applicable action: No missing-output or pending-screening bypass. |

#### M09 Ranked talent and explanations

Role: Client. Primary action: Review candidate / confirm shortlist or invite. Validation requirement: FR-UI-09. Use cases: UC-23, UC-24.

States: matches: Stored eligible ranking; low-confidence: Shortlist human confirmation; empty: No eligible candidates; unavailable: Matching unavailable / retry.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M09-F01 | Candidate filter (Choice) | Optional/display: Only stored eligible candidates. |
| M09-F02 | Candidate decision (Choice) | For applicable action: Shortlist, reject or invite; no contract award here. |
| M09-F03 | Shortlist confirmation (Checkbox) | For applicable action: Required when the returned shortlist is below threshold. |

#### M10 Project details and proposal

Role: Freelancer. Primary action: Submit version for required checks. Validation requirement: FR-UI-10. Use cases: UC-39, UC-40, UC-65.

States: invited: Priority invitation, zero credits; credit-cost: Wider eligible application, one credit; pending: Pending checks and scoring; unavailable: Required scoring unavailable; submitted: Published proposal; withdrawn: Withdrawn application; invalid: Required proposal field missing.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M10-F01 | Proposed approach (Long text) | For applicable action: Relevant approach against the approved PRD. |
| M10-F02 | Proposed base amount (PKR) (Money) | For applicable action: Positive amount; both 8% fee effects are disclosed. |
| M10-F03 | Delivery date (PKT) (Date) | For applicable action: Valid date consistent with offered terms. |
| M10-F04 | Relevant evidence links (Text) | Optional/display: Permitted portfolio/evidence references. |
| M10-F05 | Revision allowance (Integer) | For applicable action: Visible offered count; initial example 2. |
| M10-F06 | Proposal visibility (Read-only) | For applicable action: Only after valid required checks/scoring. |

#### M11 Proposal review and negotiation

Role: Client / own applicant. Primary action: Review offer / select one proposal for draft contract. Validation requirement: FR-UI-11. Use cases: UC-25, UC-26, UC-27.

States: proposals: Client proposal list; counteroffer: Versioned counter-offer; freelancer: Own counter-offer review; pending-update: Previous valid version / edit pending.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M11-F01 | Proposal sort (Choice) | Optional/display: Stored score, amount, date, verification or status. |
| M11-F02 | Counter-offer base (PKR) (Money) | For applicable action: Positive agreed base; versioned offer. |
| M11-F03 | Counter-offer date (PKT) (Date) | For applicable action: Within mutually proposed terms. |
| M11-F04 | Revision allowance (Integer) | For applicable action: Explicit versioned term. |
| M11-F05 | Deliverable clarification (Long text) | Optional/display: Material PRD changes require Client reapproval. |

#### M12 Contract and amendment review

Role: Both project parties. Primary action: Acknowledge exact version / propose amendment. Validation requirement: FR-UI-12. Use cases: UC-14, UC-15, UC-27, UC-28.

States: review: Initial version review; awaiting-other: One acknowledgment only; freelancer: Selected Freelancer acknowledgment; locked: Both acknowledged same version; amendment: Proposed amendment / old version effective; held-amendment: Held funds prevent activation.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M12-F01 | Contract version (Read-only) | For applicable action: Same version for both acknowledgments. |
| M12-F02 | Review acknowledgment (Checkbox) | For applicable action: Explicit party acknowledgment; never impersonate the other party. |
| M12-F03 | Amendment reason (Long text) | For applicable action: Explain changed unaccepted scope/terms. |
| M12-F04 | Revised milestone base (PKR) (Money) | For applicable action: Only eligible unaccepted work; preserve paid amounts. |
| M12-F05 | Amendment acknowledgment (Checkbox) | For applicable action: Both parties on the same new version. |

#### M13 Workspace and task board

Role: Client / hired Freelancer. Primary action: Create task / start funded work / submit work. Validation requirement: FR-UI-13. Use cases: UC-12, UC-16.

States: board: Contracted workspace; unfunded: Funding gate blocks work start; add-task: Create/edit task description; client: Client task management.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M13-F01 | Milestone filter (Choice) | For applicable action: Tasks belong to an effective milestone. |
| M13-F02 | Task title (Text) | For applicable action: Create/edit description only. |
| M13-F03 | Task description (Long text) | Optional/display: Cannot silently amend contractual terms. |
| M13-F04 | Task state (Read-only / action) | For applicable action: Role/state gates control transitions. |

#### M14 Delivery, QA and acceptance

Role: Client / hired Freelancer. Primary action: Submit delivery / accept or request revision. Validation requirement: FR-UI-14. Use cases: UC-30, UC-31, UC-32, UC-33, UC-41, UC-42.

States: failed: Client review of returned failed QA; override: Reasoned Client QA override; pending: QA output unavailable / pending; passed: Returned pass / explicit Client acceptance; low-confidence: Returned pass with uncertain QA; freelancer: Freelancer upload/submission; accepted: Approved, payment eligibility rechecked; accepted-held: Accepted but escrow remains held; revision: Revision requested.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M14-F01 | Delivery files (File) | For applicable action: Allowed project formats; 50 MB/file, 20 files/submission, 500 MB/project. |
| M14-F02 | Submission notes (Long text) | Optional/display: Refer to agreed acceptance evidence. |
| M14-F03 | QA verdict and confidence (Read-only) | For applicable action: Preserve original result and version. |
| M14-F04 | Client override reason (Long text) | For applicable action: Required only for failed/uncertain QA acceptance. |
| M14-F05 | Override confirmation (Checkbox) | For applicable action: Acknowledge known result; cannot bypass funding/hold. |
| M14-F06 | Revision reason (Long text) | For applicable action: Identify unmet agreed criteria and allowed round. |

#### M15 Milestone escrow and payments

Role: Client / Freelancer as permitted. Primary action: Confirm simulated funding / raise project concern. Validation requirement: FR-UI-15. Use cases: UC-19, UC-29, UC-34.

States: funding: Client funding preview; funded: Verified simulated funding; held: Project-wide escrow hold; freelancer: Freelancer financial view; failed: Test funding failed / retry.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M15-F01 | Milestone allocation (Choice) | For applicable action: Fund the selected effective milestone only. |
| M15-F02 | Agreed base (PKR) (Read-only) | For applicable action: Both 8% fees use this base. |
| M15-F03 | Funding confirmation (Checkbox) | For applicable action: Explicit simulated total/fee acknowledgment. |
| M15-F04 | Concern reason (Long text) | For applicable action: Required for project-wide hold request. |
| M15-F05 | Financial history (Read-only) | For applicable action: Own/party-permitted invoices and states only. |

#### M16 Project chat and summaries

Role: Both project parties. Primary action: Send a message / review uncertain summary. Validation requirement: FR-UI-16. Use cases: UC-13, UC-43.

States: summary-review: Below-threshold summary review; pinned: Party-approved summary; rejected: Unpinned rejected summary; summary-unavailable: Summary unavailable, chat usable.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M16-F01 | Message (Long text) | For applicable action: Nonempty human message; authenticated project thread. |
| M16-F02 | File reference (Text) | Optional/display: Only permitted project file references. |
| M16-F03 | Summary confidence (Read-only) | For applicable action: Operational heuristic, not proof of correctness. |
| M16-F04 | Summary decision (Choice) | For applicable action: Approve/pin or reject; project parties only. |

#### M17 Support ticket and responses

Role: Marketplace user / Admin. Primary action: Send reply / create ticket / record Admin resolution. Validation requirement: FR-UI-17. Use cases: UC-10, UC-19, UC-48.

States: ticket: Owner ticket history; new: New support request; admin: Admin triage and response; untriaged: AI triage unavailable; reopen: Reopen within seven days.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M17-F01 | Ticket subject (Text) | For applicable action: Account, technical or payment request. |
| M17-F02 | Category (Choice) | For applicable action: Account, technical, payment or policy feedback. |
| M17-F03 | Description or reply (Long text) | For applicable action: Relevant permitted context; no secrets. |
| M17-F04 | Admin priority (Choice) | For applicable action: Admin only; correction needs a reason. |
| M17-F05 | Admin decision reason (Long text) | For applicable action: For corrected priority/resolution. |

#### M18 Feedback and policy suggestions

Role: Marketplace user / Admin. Primary action: Submit suggestion / vote once per account. Validation requirement: FR-UI-18. Use cases: UC-11, UC-49.

States: feedback: Suggestion list; voted: One account vote already recorded; suggestion: Create suggestion; admin: Admin moderation and status.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M18-F01 | Suggestion title (Text) | For applicable action: Feature or policy suggestion. |
| M18-F02 | Suggestion details (Long text) | For applicable action: Describe the proposed improvement. |
| M18-F03 | Suggestion type (Choice) | For applicable action: Feature or policy; issues use support. |
| M18-F04 | Moderation reason (Long text) | For applicable action: Admin only for hide/restore/status decision. |

#### M19 Platform and AI operations

Role: Admin. Primary action: Open review queue / inspect permitted report. Validation requirement: FR-UI-19. Use cases: UC-09, UC-17, UC-18, UC-53.

States: overview: Synthetic operational dashboard; budget-warning: 80% monthly token warning; loading: Metrics loading; error: Metrics unavailable.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M19-F01 | Reporting period (Choice) | For applicable action: Label the period and denominators. |
| M19-F02 | Report format (Choice) | For applicable action: Authorized PDF/CSV, at most 5,000 rows. |
| M19-F03 | AI budget usage (Read-only) | For applicable action: Warn at 80%; hold new external calls at 100%. |

#### M20 Verification and moderation queue

Role: Admin. Primary action: Record a reasoned Admin review decision. Validation requirement: FR-UI-20. Use cases: UC-44, UC-45, UC-46, UC-47, UC-49.

States: identity: Mock declaration/reference review; evidence: Private competence evidence; proposal: Returned suspicious/uncertain result; unavailable: Missing required score: publication blocked; account: Reasoned account enforcement.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M20-F01 | Review queue (Choice) | For applicable action: Identity, evidence, submissions or account flags. |
| M20-F02 | Synthetic verification reference (Read-only) | For applicable action: No real ID image/biometric collection. |
| M20-F03 | Existing risk/score output (Read-only) | For applicable action: Returned provenance/confidence; absent output stays pending. |
| M20-F04 | Admin review reason (Long text) | For applicable action: Required for approve/reject/enforcement decisions. |

#### M21 Held-project review and settlement

Role: Admin. Primary action: Confirm held-fund disposition / explicitly unfreeze. Validation requirement: FR-UI-21. Use cases: UC-50, UC-51.

States: settlement: Final partial allocation preview; settled-held: Allocation recorded; another concern remains; ready-unfreeze: All holding concerns resolved; invalid: Missing reason / invalid earned base.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M21-F01 | Review purpose (Choice) | For applicable action: Support, fraud or payment; access is logged. |
| M21-F02 | Settlement outcome (Choice) | For applicable action: Full earned release, full refund or final partial settlement. |
| M21-F03 | Earned base E (PKR) (Money) | For applicable action: 0 <= E <= funded base M; no duplicate disposition. |
| M21-F04 | Settlement reason (Long text) | For applicable action: Required and retained with outcome. |
| M21-F05 | Allocation confirmation (Checkbox) | For applicable action: Acknowledge conserved amounts and final disposition. |

#### M22 AI registry, call history and audit

Role: Admin. Primary action: Review configuration / save a future version. Validation requirement: FR-UI-22. Use cases: UC-52, UC-53, UC-54.

States: registry: Fixed 3 Agents / 9 Capabilities; call-history: Versioned output/approval history; audit: Purpose-based append-only audit inspection; budget-hold: Token ceiling blocks new external AI calls; configuration: Versioned configuration draft.

| Field ID | Element and type | Required and behavior |
| --- | --- | --- |
| M22-F01 | Registry function (Choice) | For applicable action: Fixed 12 functions; cannot add a thirteenth. |
| M22-F02 | Confidence threshold (Decimal) | For applicable action: 0-1; human gates remain in force. |
| M22-F03 | Monthly provider token budget (Integer) | For applicable action: Initial 1,000,000; audited configuration change. |
| M22-F04 | Configuration reason (Long text) | For applicable action: Required; versioned future effect. |
| M22-F05 | Audit purpose (Text) | For applicable action: Required operational purpose for authorized inspection/export. |
| M22-F06 | Module (Read-only) | For applicable action: Selected function module. |
| M22-F07 | Tier / identifier (Read-only) | For applicable action: Agent or Capability, using the fixed registry ID. |
| M22-F08 | Trigger (Read-only) | For applicable action: Explicit event requesting the selected function. |
| M22-F09 | Output type (Read-only) | For applicable action: Validated returned output type. |
| M22-F10 | Human gate (Read-only) | For applicable action: Required acknowledgment or review; cannot bypass mandatory output. |

### 2.5.3 Backend event-response analysis

The following event tables specify required outcomes without choosing database schemas, endpoint routes or queue implementation. Supporting events share the initiating use-case requirements; they do not imply a new actor or function. Failures shall preserve committed state and the approved human gates.

#### EV-01 Account confirmation and recovery

| Element | Required event behavior |
| --- | --- |
| Trigger | Account registration, resend or recovery request |
| Conditions | Normalized account identity and request rate are validated. |
| Response / state | Persist the single-use purpose-specific token and notification; consume only a valid token. Reset invalidates sessions. |
| Exception / retry | Invalid, expired, used or replaced token changes nothing; recovery response remains neutral. |
| Trace | R02 R18 \| UC-01, UC-02, UC-05, UC-62 \| FR-001, FR-002, FR-005, FR-062 |

#### EV-02 Session and restriction enforcement

| Element | Required event behavior |
| --- | --- |
| Trigger | Authenticated action, session expiry or Admin restriction |
| Conditions | Current role, account status, project ownership and session bounds apply. |
| Response / state | Permit only authorized action; expire access at idle or absolute boundary, retaining permitted history and support. |
| Exception / retry | Cross-role or cross-project request is denied without a partial side effect. |
| Trace | R02 R03 R19 \| UC-03, UC-04, UC-44 \| FR-003, FR-004, FR-044 |

#### EV-03 Freelancer activation grants

| Element | Required event behavior |
| --- | --- |
| Trigger | First Freelancer profile completion or first conjunction with identity approval |
| Conditions | The corresponding once-only grant has not been recorded. |
| Response / state | Grant initial ten or profile-verification two credits subject to cap; record the originating event. |
| Exception / retry | Role reactivation and repeated verification do not regrant; reward overflow is not accrued. |
| Trace | R02 R05 \| UC-07, UC-40, UC-45, UC-64 \| FR-007, FR-040, FR-045, FR-064 |

#### EV-04 Evidence validity

| Element | Required event behavior |
| --- | --- |
| Trigger | Admin evidence decision, revocation or certificate expiry |
| Conditions | Evidence belongs to the Freelancer and decision authority is valid. |
| Response / state | Update effective evidence status, retain reason/history and recalculate active evidence and competency contribution. |
| Exception / retry | Expired or revoked evidence does not suspend an account or delete completion history. |
| Trace | R04 R15 R19 \| UC-36, UC-37, UC-46 \| FR-036, FR-037, FR-046 |

#### EV-05 PRD generation and approval

| Element | Required event behavior |
| --- | --- |
| Trigger | Client requests AG-01 or approves edited PRD |
| Conditions | Validated brief; all 14 core and at least 16/20 structured fields for approval. |
| Response / state | Generate a versioned draft; obtain Client approval and mandatory posting screening before matching eligibility. |
| Exception / retry | Preserve draft and pending state on failure; advisory clarity does not create another matching lock. |
| Trace | R06 R08 R14 \| UC-20, UC-21, UC-22, UC-55, UC-56 \| FR-020, FR-021, FR-022, FR-055, FR-056 |

#### EV-06 Posting or proposal safety screening

| Element | Required event behavior |
| --- | --- |
| Trigger | A publication version is submitted or changed |
| Conditions | Account, required fields, ownership and eligibility are valid. |
| Response / state | Run rules and CAP-07; clear only a valid clean or reasoned Admin-reviewed returned result. |
| Exception / retry | Suspicious or low-confidence output is Held; absent required output is Pending Retry; invalid fields require correction. |
| Trace | R02 R03 R08 R14 \| UC-22, UC-39, UC-47, UC-56 \| FR-022, FR-039, FR-047, FR-056 |

#### EV-07 Matching and invitations

| Element | Required event behavior |
| --- | --- |
| Trigger | New approved PRD or explicit matching retry |
| Conditions | Publication gates hold; exclude owner and ineligible profiles. |
| Response / state | Rank and snapshot eligible profiles, expose wider feed, invite up to five; obtain confirmation before low-confidence priority invites. |
| Exception / retry | No filler candidates; zero matches yields empty state. Missing required matching output remains pending. |
| Trace | R05 R07 R14 \| UC-23, UC-24, UC-38, UC-55 \| FR-023, FR-024, FR-038, FR-055 |

#### EV-08 Proposal credit reservation

| Element | Required event behavior |
| --- | --- |
| Trigger | First ordinary proposal enters required checks |
| Conditions | One proposal per account/project; sufficient available credits or priority exemption. |
| Response / state | Reserve one credit or record exemption; finalize one charge on first successful publication. |
| Exception / retry | Technical failure, prepublication withdrawal or rejection releases reservation; concurrent retry creates no duplicate spend. |
| Trace | R05 R08 \| UC-39, UC-40, UC-64, UC-65 \| FR-039, FR-040, FR-064, FR-065 |

#### EV-09 Proposal scoring and publication

| Element | Required event behavior |
| --- | --- |
| Trigger | CAP-04 completes for a pending proposal version |
| Conditions | Screening, eligibility, score output and credit gates are satisfied. |
| Response / state | Save component scores, review below-confidence output and publish the checked version. |
| Exception / retry | Old valid version remains visible while its edit awaits checks; no score bypass or hidden relevance cutoff. |
| Trace | R05 R08 R14 \| UC-25, UC-39, UC-47, UC-57, UC-64 \| FR-025, FR-039, FR-047, FR-057, FR-064 |

#### EV-10 Proposal credit refund

| Element | Required event behavior |
| --- | --- |
| Trigger | Technical publication failure, precontract cancellation/removal or later priority invitation |
| Conditions | Charged proposal qualifies and that refund was not recorded. |
| Response / state | Return one charge or retain an owed pending-refund entitlement at cap; apply when capacity opens. |
| Exception / retry | Published rejection or voluntary withdrawal, inactivity or another hire does not qualify. |
| Trace | R05 R12 \| UC-19, UC-24, UC-40, UC-64, UC-65 \| FR-019, FR-024, FR-040, FR-064, FR-065 |

#### EV-11 Published PRD change

| Element | Required event behavior |
| --- | --- |
| Trigger | Client approves a changed pre-hire PRD |
| Conditions | Changed terms affect published proposals. |
| Response / state | Mark affected proposals Needs Revision, notify applicants, rescreen and rescore edited versions without a new charge. |
| Exception / retry | An obsolete unacknowledged proposal cannot generate a contract. |
| Trace | R05 R08 R09 \| UC-22, UC-25, UC-26, UC-39 \| FR-022, FR-025, FR-026, FR-039 |

#### EV-12 Hire and contract lock

| Element | Required event behavior |
| --- | --- |
| Trigger | Client selects proposal; each party acknowledges draft |
| Conditions | One project selection slot; both approvals reference identical current version. |
| Response / state | Generate CAP-05 draft, reset acknowledgments on edits, lock on both approvals and open one Freelancer workspace. |
| Exception / retry | Switching pending selection voids prior draft; concurrent selection cannot create a second hire. |
| Trace | R09 R14 \| UC-27, UC-28, UC-55 \| FR-027, FR-028, FR-055 |

#### EV-13 Amendment activation

| Element | Required event behavior |
| --- | --- |
| Trigger | Either party proposes and both acknowledge amendment |
| Conditions | Same version; no rewriting accepted/paid history; hold and funding constraints checked. |
| Response / state | Activate eligible new terms; retain prior versions and request additional funding or fresh QA where needed. |
| Exception / retry | Pending/rejected amendment leaves existing terms effective; held-fund changes cannot activate. |
| Trace | R09 R11 R12 \| UC-14, UC-15 \| FR-014, FR-015 |

#### EV-14 Test-provider funding callback

| Element | Required event behavior |
| --- | --- |
| Trigger | Stripe test funding confirmation arrives |
| Conditions | Verify source, event identity, success state, expected account/milestone and amount. |
| Response / state | Record one allocated simulated funding event and enable that milestone to start. |
| Exception / retry | Canceled, failed, invalid, mismatched or duplicate callback cannot increase funds. |
| Trace | R11 R19 \| UC-29 \| FR-029 |

#### EV-15 Milestone work transition

| Element | Required event behavior |
| --- | --- |
| Trigger | Hired Freelancer starts or submits work |
| Conditions | Effective contract, funded milestone and applicable work permissions hold. |
| Response / state | Move Drafted to Active or Active to Submitted; retain submission version/evidence and enter task QA Review. |
| Exception / retry | Task editing cannot amend contractual criteria or start unfunded work. |
| Trace | R09 R10 R13 \| UC-12, UC-16, UC-41 \| FR-012, FR-016, FR-041 |

#### EV-16 Submission QA

| Element | Required event behavior |
| --- | --- |
| Trigger | Formal submission is persisted |
| Conditions | Effective criteria and readable evidence are referenced. |
| Response / state | Run AG-03 and CAP-06; retain original component score, verdict, confidence, warnings and gaps, reaching QA-checked on valid completion. |
| Exception / retry | Failed job remains Pending QA; do not execute uploads or require prior payment-dependent task completion. |
| Trace | R10 R13 R14 R19 \| UC-30, UC-41, UC-42, UC-55, UC-58 \| FR-030, FR-041, FR-042, FR-055, FR-058 |

#### EV-17 Client delivery decision

| Element | Required event behavior |
| --- | --- |
| Trigger | Client accepts or requests agreed revision |
| Conditions | Returned QA refers to current submission; failed/uncertain acceptance has reasoned override. |
| Response / state | Record Approved and acceptance basis, or revision reason and Active work state while preserving old QA. |
| Exception / retry | Absent QA cannot be overridden; a project hold survives acceptance. |
| Trace | R09 R10 R11 R13 R14 \| UC-30, UC-31, UC-32, UC-33 \| FR-030, FR-031, FR-032, FR-033 |

#### EV-18 Normal release eligibility

| Element | Required event behavior |
| --- | --- |
| Trigger | Funding, QA, acceptance or unfreeze changes the last required gate |
| Conditions | Funded allocation, completed original QA, explicit accepted version and no project hold. |
| Response / state | Record eligibility time and commit one conserved simulated transfer within sixty seconds; then Paid and completed tasks. |
| Exception / retry | Failure remains Approved/retryable; retries cannot reset clock or double-release. |
| Trace | R10 R11 R12 R19 \| UC-59 \| FR-059 |

#### EV-19 Concern and project hold

| Element | Required event behavior |
| --- | --- |
| Trigger | Either project party raises a concern |
| Conditions | Contracted project and reason are recorded; any unsettled escrow is considered. |
| Response / state | Immediately hold all unsettled project escrow, retain concern and notify relevant parties. |
| Exception / retry | A late concern cannot claw back settled money; multiple concerns keep hold until all requiring it resolve. |
| Trace | R12 R18 \| UC-19, UC-50, UC-51 \| FR-019, FR-050, FR-051 |

#### EV-20 Admin disposition

| Element | Required event behavior |
| --- | --- |
| Trigger | Recently authenticated Admin commits release/refund/partial allocation |
| Conditions | Purpose and reason recorded; each allocation remains unsettled; 0<=E<=M. |
| Response / state | Commit net, fees and refund atomically, close disposition and lock financial controls; explicit unfreeze requires all holds resolved. |
| Exception / retry | Duplicate/concurrent request returns prior result or rejects; no funded allocation means recorded no-money-movement, not a fabricated transfer. |
| Trace | R11 R12 R19 \| UC-50, UC-51, UC-60 \| FR-050, FR-051, FR-060 |

#### EV-21 Successful completion awards

| Element | Required event behavior |
| --- | --- |
| Trigger | Last full accepted payment or subsequent project unfreeze |
| Conditions | All milestones accepted and fully paid; no hold; no previous project award. |
| Response / state | Issue one completion, certificate, QA-derived competency update, badge/reputation update and capped three-credit reward. |
| Exception / retry | Partial settlement, refunded remainder, cancellation or Admin payment without full acceptance cannot qualify. |
| Trace | R04 R05 R15 \| UC-37, UC-40, UC-61 \| FR-037, FR-040, FR-061 |

#### EV-22 Conversation summarization

| Element | Required event behavior |
| --- | --- |
| Trigger | Fifty new human messages since last summary |
| Conditions | Project thread and authorized minimized input; system/summary messages excluded. |
| Response / state | Run CAP-09; pin high-confidence output or request one party approval of uncertain output; retain originals. |
| Exception / retry | Failed generation leaves original chat usable; summary cannot alter tasks, terms or payments. |
| Trace | R14 R17 \| UC-13, UC-43, UC-55 \| FR-013, FR-043, FR-055 |

#### EV-23 Support triage

| Element | Required event behavior |
| --- | --- |
| Trigger | New support ticket or Admin triage correction |
| Conditions | Requester owns ticket or Admin has support authority. |
| Response / state | Run CAP-08, retain suggested category/priority and route to Admin; support reasoned correction and lifecycle. |
| Exception / retry | Failure creates a visible untriaged ticket; no commercial staffed-response SLA is implied. |
| Trace | R14 R17 \| UC-10, UC-48, UC-55 \| FR-010, FR-048, FR-055 |

#### EV-24 Durable notifications

| Element | Required event behavior |
| --- | --- |
| Trigger | An account, work, contract, support, security, credit or financial event commits |
| Conditions | Identify only affected authorized recipients. |
| Response / state | Persist in-app notice; send immediate essential email or fifteen-minute unread chat digest; record deliveries and retry transient failures. |
| Exception / retry | Email outage preserves in-app history and never rolls back business event; Admin sees failed delivery. |
| Trace | R18 R19 \| UC-09, UC-62 \| FR-009, FR-062 |

#### EV-25 Reminder and expiry clock

| Element | Required event behavior |
| --- | --- |
| Trigger | Review age, ticket age, retention or credential expiry boundary occurs |
| Conditions | Use stored UTC event time and applicable configured policy period. |
| Response / state | Send 24/72-hour review reminders; expose seven-day escalation; flag unanswered ticket at 24 hours; expire evidence or retained temporary data as specified. |
| Exception / retry | Time alone cannot approve, release, cancel or enforce an account penalty. |
| Trace | R04 R10 R17 R19 \| UC-09, UC-30, UC-46, UC-48, UC-62 \| FR-009, FR-030, FR-046, FR-048, FR-062 |

#### EV-26 AI retries and quota control

| Element | Required event behavior |
| --- | --- |
| Trigger | Job submission, transient provider error, queue deadline or budget threshold |
| Conditions | Authorized registered trigger; owner/version-scoped context. |
| Response / state | Apply per-user quotas, cache, at most three attempts, 30-second timeouts, 2/4-second delays and 120-second terminal visibility; enforce monthly token warning/hold. |
| Exception / retry | Absent mandatory output blocks advancement; optional advice unavailable, ticket untriaged and original chat retained are approved fallbacks. |
| Trace | R14 R19 R20 \| UC-52, UC-53, UC-55 \| FR-052, FR-053, FR-055 |

#### EV-27 Critical audit persistence

| Element | Required event behavior |
| --- | --- |
| Trigger | Defined critical action, review read, export or job outcome occurs |
| Conditions | Actor, target, outcome, time and required provenance/reason are known. |
| Response / state | Append immutable audit record covering the defined critical set without secrets or raw sensitive evidence. |
| Exception / retry | An application role cannot erase or rewrite the committed trail. |
| Trace | R19 \| UC-54, UC-63 \| FR-054, FR-063 |

#### EV-28 Dashboard and export refresh

| Element | Required event behavior |
| --- | --- |
| Trigger | Authorized role dashboard or report request |
| Conditions | Read only permitted records and approved metric/formula versions. |
| Response / state | Compute labeled financial/health/QA metrics and bounded PDF/CSV export; audit export. |
| Exception / retry | Do not represent deposits as revenue, overridden QA as original Pass, or partial completion as 100 percent success. |
| Trace | R03 R15 R16 R19 \| UC-17, UC-18, UC-53, UC-54 \| FR-017, FR-018, FR-053, FR-054 |

#### EV-29 Retention and deletion request

| Element | Required event behavior |
| --- | --- |
| Trigger | Closure retention period or authorized support deletion request |
| Conditions | No active contract or hold for deactivation/removal of unnecessary personal fields. |
| Response / state | Retain pseudonymous financial/audit history for 365 days after closure; expire temporary uploads, debug content and backups at selected limits. |
| Exception / retry | Do not erase committed project/payment/QA/credential history through an ordinary profile edit. |
| Trace | R19 \| UC-06, UC-10, UC-16, UC-54 \| FR-006, FR-010, FR-016, FR-054 |

#### EV-30 Recovery and reconciliation

| Element | Required event behavior |
| --- | --- |
| Trigger | Application restart or disaster restore |
| Conditions | Committed records and backup boundaries are known. |
| Response / state | Recover complete settlements; after disaster restore disable settlement until reconciliation confirms allocations. |
| Exception / retry | Do not repeat ledger or award events or expose a half-settled balance. |
| Trace | R11 R12 R19 R22 \| UC-59, UC-60, UC-61, UC-63, UC-64 \| FR-059, FR-060, FR-061, FR-063, FR-064 |

## 2.6 Functional Requirements

Each row group defines a feature-level requirement, originating screen/event, business rules and planned verification. FR-001 to FR-065 formalize the sixty-five approved use cases. The following numbered requirements expose detailed policy calculations and gates; FR-UI-01 to FR-UI-22 make the complete field/state rules in 2.5.2 obligatory. Rules and scenarios applying to an associated feature remain cumulative. Backend-only features use event origins instead of a fictitious mockup.

### 2.6.1 Identity and Verification

#### FR-001 Register marketplace account

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall create one marketplace account per normalized email with the selected Client or Freelancer profile draft and a confirmation notice; public registration shall never create an Admin. |
| Origin | Screens: M01, M02; events: EV-01 |
| Use case / business rule | UC-01 \| R02 / R03 / R18 |
| Scope feature | 7.1 FE-1 |
| Required behavior | Visitor supplies identity/contact basics, password and initial Client or Freelancer role. Kinetix validates uniqueness and credentials, creates the inactive/unconfirmed account and role-profile draft, and persists the confirmation notification. |
| Planned verification | Given: No account exists for the normalized email. Expected: An unconfirmed marketplace account exists; marketplace privileges remain gated. Duplicate email directs the person to sign-in/recovery without creating a second account. Admin is absent from public role choices; failed email delivery leaves a retryable notification. |

#### FR-002 Confirm email address

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall confirm the addressed account only after validating its unexpired single-use confirmation token. |
| Origin | Screens: M01; events: EV-01 |
| Use case / business rule | UC-02 \| R02 / R18 |
| Scope feature | 7.1 FE-1 |
| Required behavior | Account Holder follows the confirmation link. Kinetix validates the single-use token and 24-hour expiry, then confirms the email. |
| Planned verification | Given: An account has a pending email confirmation. Expected: Email confirmation is recorded; profile and mock-identity gates still apply. Expired/used/invalid tokens do not confirm another account; the user can request a replacement. |

#### FR-003 Sign in

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall authenticate an account, apply its status and session limits, and open only its authorized role views. |
| Origin | Screens: M01; events: EV-02 |
| Use case / business rule | UC-03 \| R02 / R19 |
| Scope feature | 7.1 FE-1 |
| Required behavior | Account Holder submits credentials. Kinetix checks credentials and account status, creates the bounded session, and opens permitted role access. |
| Planned verification | Given: The person holds a Kinetix account. Expected: An authorized session and login-history/audit event exist. Invalid credentials are throttled after five failures in 15 minutes. Restricted accounts receive permitted recovery/support access; they gain no marketplace privilege. |

#### FR-004 Sign out

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall invalidate the signed-out session and its authenticated real-time access. |
| Origin | Screens: M01; events: EV-02 |
| Use case / business rule | UC-04 \| R02 / R19 |
| Scope feature | 7.1 FE-1 |
| Required behavior | Account Holder requests sign-out. Kinetix invalidates the session and closes authenticated real-time access. |
| Planned verification | Given: An authenticated session exists. Expected: The session no longer authorizes actions. A repeated request is harmless; idle/absolute expiry also ends the session. |

#### FR-005 Recover account access

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall provide neutral-response password recovery and invalidate existing sessions after a valid reset. |
| Origin | Screens: M01; events: EV-01 |
| Use case / business rule | UC-05 \| R02 / R18 / R19 |
| Scope feature | 7.1 FE-1 |
| Required behavior | Account Holder requests password recovery. Kinetix issues a single-use 30-minute link; the holder submits a valid replacement password and the reset is recorded. |
| Planned verification | Given: The person has access to the account's email address. Expected: Valid recovery changes the password and invalidates prior sessions/reset tokens. Unknown addresses receive the same neutral response. Expired/invalid links cannot reset credentials; a new request is allowed. |

#### FR-006 Manage profile and active role

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow a marketplace user to maintain shared identity and role-specific profile data and switch only between activated roles. |
| Origin | Screens: M02; events: EV-29 |
| Use case / business rule | UC-06 \| R02 / R03 / R05 |
| Scope feature | 7.1 FE-2 |
| Required behavior | Marketplace User edits permitted shared or role-specific profile fields and reviews own account status/login history. Kinetix validates and versions changes. Completing the initial role profile activates it; first Freelancer activation grants the initial 10-credit event. The user can switch between already activated roles. |
| Planned verification | Given: The marketplace account has an initial role-profile draft or an activated Client/Freelancer role. Expected: Profile completeness and current role context reflect saved valid data. Email/contact changes follow confirmation and privacy rules. An incomplete second role remains inactive; switching never changes ownership or historical authorship. |

#### FR-007 Activate second marketplace role

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall activate an existing marketplace account's second role when that role's required profile is complete, preserving shared identity and excluding Admin. |
| Origin | Screens: M02; events: EV-03 |
| Use case / business rule | UC-07 \| R02 / R03 / R05 |
| Scope feature | 7.1 FE-1, 7.4 FE-5 |
| Required behavior | User requests the other role and completes its profile. Kinetix activates that role and enables the role switcher; first Freelancer activation grants the initial 10-credit event and, if shared mock identity is already approved, the qualifying one-time +2 verified-profile event. |
| Planned verification | Given: The account has exactly one marketplace role and is not Admin. Expected: Both marketplace roles share one account, with separate role data. Missing profile fields prevent activation; repeated activation cannot re-grant starting credits. Admin accounts cannot enter this flow. |

#### FR-008 Request mock identity verification

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall record a mock identity request as Pending from a declaration and synthetic reference and display the subsequent Admin decision. |
| Origin | Screens: M02; events: Authorized screen interaction |
| Use case / business rule | UC-08 \| R02 / R03 / R19 |
| Scope feature | 7.1 FE-2 |
| Required behavior | User submits a declaration and synthetic verification reference through the clearly labeled academic/mock identity flow. Kinetix validates the required mock fields and queues the request for Admin; it collects no real government-ID image, biometric or CNIC upload. |
| Planned verification | Given: Email is confirmed; the marketplace account is active. Expected: A private, auditable Pending verification request exists. Missing/invalid declaration or synthetic reference requires correction. Pending/rejected requests keep posting, hiring and proposal access gated; no production KYC claim is made. |

#### FR-035 Maintain Freelancer skills and availability

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow a Freelancer to maintain required skills, supported categories, availability and an optional minimum budget, without inventing competence evidence. |
| Origin | Screens: M02; events: Authorized screen interaction |
| Use case / business rule | UC-35 \| R03 / R05 / R07 / R15 |
| Scope feature | 7.1 FE-3, 7.3 FE-7 |
| Required behavior | Freelancer maintains normalized skills, portfolio references, minimum budget and Available/Limited/Unavailable status. Kinetix recalculates completeness and invalidates relevant cached match context on valid changes. |
| Planned verification | Given: The account has an activated Freelancer role. Expected: A current role profile is available for later eligible matching; becoming complete and identity-approved triggers the one-time +2 credit event, never twice. Incomplete, unverified or unavailable profiles do not appear in new matching results. A profile edit cannot self-award identity, competency points or certificates. |

#### FR-036 Submit competence evidence for review

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall accept valid Freelancer competence evidence for Admin review and retain Pending, Approved, Rejected, revoked and expired status history. |
| Origin | Screens: M03; events: EV-04 |
| Use case / business rule | UC-36 \| R04 / R19 |
| Scope feature | 7.1 FE-4 |
| Required behavior | Freelancer uploads permitted certificate/test evidence and issuer/skill/issue/expiry metadata. Kinetix validates private files and queues Pending evidence for Admin review. |
| Planned verification | Given: The Freelancer owns the evidence and role profile. Expected: Private evidence awaits a decision; it is not yet verified competence. Unsupported/oversized/unsafe files require correction; no in-app skill-test engine is implied. External issuer grades are recorded only if actually present, not invented. |

#### FR-037 Review Reputation Passport and awards

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall show permitted Reputation Passport indicators, completion certificates, competency points and reputation components without exposing raw private evidence. |
| Origin | Screens: M03; events: EV-04, EV-21 |
| Use case / business rule | UC-37 \| R03 / R04 / R15 |
| Scope feature | 7.1 FE-3, 7.1 FE-4, 7.1 FE-5, 7.8 FE-2 |
| Required behavior | Actor views permitted identity/competence status, verified completions, competency points/tier and reputation components. The owner can access project-linked completion certificates and evidence-decision history. |
| Planned verification | Given: The Freelancer owns the Passport, or the Client is allowed the relevant marketplace summary. Expected: Indicators and their provenance are visible without granting the viewer authority to modify awards. Clients receive approved metadata, not raw private identity/certificate uploads. No prior completion or optional certificate is required to qualify as a verified newcomer. |

#### FR-044 Manage account access and enforcement

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow only a separately provisioned Admin to enforce or restore account access with a reason, preserving permitted history and support access. |
| Origin | Screens: M20; events: EV-02 |
| Use case / business rule | UC-44 \| R02 / R17 / R19 |
| Scope feature | 7.1 FE-1, 7.1 FE-2, 7.10 FE-5, 7.9 FE-7 |
| Required behavior | Admin inspects permitted account/status records and stored CAP-07 account-risk indicators, then records a warning, restriction or restoration. Kinetix requires reasons for enforcement and records actor/time/target/outcome. |
| Planned verification | Given: Privately provisioned Admin has an authorized account-management purpose. Expected: A reasoned, auditable access decision is effective. CAP-07 flags alone do not enforce an account action. Admin provisioning is a separate authenticated project-team maintenance procedure, not a public/signup or assumed Admin UI action. Support-approved profile closure waits until no active contract/hold remains and preserves pseudonymous required history. No Admin account gains Client/Freelancer roles; critical history cannot be erased through account management. |

#### FR-045 Review mock identity request

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow Admin to approve or reject a mock identity request, record the reason and update the relevant marketplace eligibility. |
| Origin | Screens: M20; events: EV-03 |
| Use case / business rule | UC-45 \| R02 / R03 / R05 / R19 |
| Scope feature | 7.1 FE-2, 7.3 FE-7 |
| Required behavior | Admin reviews the private declaration, synthetic verification reference and account eligibility. Admin approves/rejects with a reason; Kinetix updates verification and notifies the owner. |
| Planned verification | Given: A Pending marketplace verification request exists. Expected: A traceable mock-identity decision controls marketplace gates; a complete newly verified Freelancer receives the one-time +2 credit event if not already granted. Insufficient mock information returns a rejection/correction decision and permits resubmission, never a production-KYC certification. Account restrictions are separately reasoned and logged through UC-44. |

#### FR-046 Review competence evidence

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow Admin to approve, reject or revoke uploaded competence evidence with a reason and recompute its active contribution. |
| Origin | Screens: M20; events: EV-04, EV-25 |
| Use case / business rule | UC-46 \| R04 / R15 / R19 |
| Scope feature | 7.1 FE-4 |
| Required behavior | Admin reviews permitted files, issuer/skill/expiry information and records approval or rejection. Kinetix updates approved metadata and the certificate contribution to competency with versioned provenance. |
| Planned verification | Given: A Freelancer evidence request is available for authorized review. Expected: The evidence status is recorded; raw files remain private. Revoked/expired evidence loses its separate contribution; decisions are auditable. Admin cannot fabricate issuer test scores or project-success certificates. |

#### FR-061 Award completion evidence and credits

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall award one completion increment, one project-linked certificate, competency updates and the capped credit reward only when every milestone is accepted and fully paid and no project hold remains. |
| Origin | Screens: M03, M05; events: EV-21, EV-30 |
| Use case / business rule | UC-61 \| R04 / R05 / R15 |
| Scope feature | 7.1 FE-3, 7.1 FE-4, 7.4 FE-5 |
| Required behavior | Kinetix records one verified completion and project-linked completion certificate, adds the project QA-derived competency contribution, recalculates the badge/reputation and grants +3 credits subject to cap. It records each award event idempotently and notifies the Freelancer. |
| Planned verification | Given: Every project milestone is accepted and fully paid and no project freeze remains; this successful project has not already been awarded. Expected: Exactly one successful-project award set exists with preserved provenance. Partial/refunded/canceled work cannot satisfy the gate; Admin settlement alone is insufficient. A later unfreeze rechecks eligibility; original overridden QA still supplies the original score contribution. |

#### FR-066 Account and session limits

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall expire confirmation links after 24 hours and reset links after 30 minutes; a resend shall replace previous outstanding links of the same purpose, sessions shall end after 30 idle minutes or 24 absolute hours, and recovery or confirmation requests shall be limited to three per account per 15 minutes. |
| Origin | Screens: M01; events: EV-01, EV-02 |
| Use case / business rule | UC-02, UC-03, UC-05 \| R02 |
| Scope feature | 7.1 FE-1 |
| Planned verification | Exercise expiry, token reuse, resend and both session boundaries; expired or replaced tokens shall make no account change. |

#### FR-067 Password and sensitive-action authentication

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall accept passwords of 15 to 128 characters with spaces and paste, reject known-compromised values, apply a 15-minute cooldown after five failed logins for an account, and require authentication within five minutes for email change or Admin settlement. |
| Origin | Screens: M01, M20, M21; events: EV-01, EV-02, EV-19, EV-20 |
| Use case / business rule | UC-03, UC-05, UC-44, UC-51 \| R02 |
| Scope feature | 7.1 FE-1, 7.1 FE-2, 7.10 FE-5, 7.6 FE-6, 7.6 FE-7, 7.9 FE-7 |
| Planned verification | Check lengths 14, 15, 128 and 129; test compromised values, cooldown and stale authentication. Confirm new email and notify the old address before applying an email change. |

#### FR-068 Profile completeness and activation

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall require display name, Individual or Organization classification and timezone for a Client profile, and display name, headline, description, at least one skill, supported category, availability and timezone for a Freelancer profile; shared email and identity confirmation shall survive role switching. |
| Origin | Screens: M02; events: EV-03, EV-29 |
| Use case / business rule | UC-06, UC-07, UC-35 \| R02 / R03 / R05 |
| Scope feature | 7.1 FE-1, 7.1 FE-2, 7.1 FE-3, 7.3 FE-7, 7.4 FE-5 |
| Planned verification | An incomplete second-role profile remains inactive. Activating Client after Freelancer shall not issue another Freelancer starting grant. |

#### FR-069 Verification prerequisites and indicators

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall require confirmed email and Admin-approved mock identity before Client posting or hiring and Freelancer matching or applying, and show identity status, skill-credential summaries, completed-project count and reputation as separate indicators. |
| Origin | Screens: M02, M03, M20; events: EV-03, EV-04, EV-21 |
| Use case / business rule | UC-08, UC-35, UC-37, UC-45 \| R02 / R03 / R04 |
| Scope feature | 7.1 FE-2, 7.1 FE-3, 7.1 FE-4, 7.1 FE-5, 7.3 FE-7, 7.8 FE-2 |
| Planned verification | An optional missing certificate or zero completed projects shall not exclude an otherwise eligible newcomer. Reject real ID or biometric collection in the mock flow. |

#### FR-070 Private profile and record visibility

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall expose only the approved public profile summary to authenticated eligible viewers and keep contact details, raw evidence, risk scores, login history and payment identifiers restricted to the owner or purpose-authorized Admin. |
| Origin | Screens: M02, M03, M13, M21; events: EV-04, EV-15, EV-19, EV-20, EV-21, EV-29 |
| Use case / business rule | UC-06, UC-16, UC-37, UC-50 \| R03 / R19 |
| Scope feature | 7.1 FE-2, 7.1 FE-3, 7.1 FE-4, 7.1 FE-5, 7.5 FE-1, 7.5 FE-4, 7.5 FE-7, 7.6 FE-7, 7.8 FE-2 |
| Planned verification | Check cross-project, cross-applicant and unauthenticated requests. An evidence approval shall expose metadata rather than a public raw-file download. |

#### FR-071 Competency points

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall compute competency as 10N + sum(floor(q(j)/10)) + 5 min(K,4), where N is successful completed projects, q(j) is each project's mean original milestone QA score, and K is distinct currently approved unexpired skill certificates. |
| Origin | Screens: M03, M05, M20; events: EV-04, EV-21, EV-25, EV-30 |
| Use case / business rule | UC-37, UC-46, UC-61 \| R04 / R15 |
| Scope feature | 7.1 FE-3, 7.1 FE-4, 7.1 FE-5, 7.4 FE-5, 7.8 FE-2 |
| Planned verification | N=1, original mean QA=79 and K=1 yields 22 points. An override shall preserve 79. Certificate expiry removes only its active certificate contribution; duplicate completion events add nothing. |

#### FR-072 Delivery-earned badges

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall assign the highest badge meeting both minimum completed projects and points: New (0,0), Bronze (1,10), Silver (3,45), Gold (5,90), Platinum (10,180). |
| Origin | Screens: M03, M05; events: EV-04, EV-21, EV-30 |
| Use case / business rule | UC-37, UC-61 \| R15 |
| Scope feature | 7.1 FE-3, 7.1 FE-4, 7.1 FE-5, 7.4 FE-5, 7.8 FE-2 |
| Planned verification | K=4 with N=0 yields 20 certificate points but remains New. Test both conditions at every tier boundary. |

#### FR-073 Reputation calculation

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall calculate reputation from successful-outcome rate 45 percent, on-time delivery rate 35 percent and first-pass QA rate 20 percent, using 50 for any component without observations and retaining counts and formula version. |
| Origin | Screens: M03, M04, M05, M19; events: EV-04, EV-21, EV-28, EV-30 |
| Use case / business rule | UC-17, UC-37, UC-61 \| R15 |
| Scope feature | 7.1 FE-3, 7.1 FE-4, 7.1 FE-5, 7.4 FE-5, 7.5 FE-6, 7.8 FE-1, 7.8 FE-2, 7.8 FE-4, 7.8 FE-5, 7.8 FE-7 |
| Planned verification | Use full completions and Admin-attributed Freelancer non-delivery for successful-outcome observations; exclude neutral cancellations and unresolved concerns. First-pass uses the original verdict and on-time uses evidence-complete submission against the effective date. |

#### FR-074 Evidence lifecycle and certificate content

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall retain evidence title, issuer, relevant skills, issue date and optional expiry or issuer score, mark unevidenced skill-test status Not Assessed, and issue completion certificates with project, skills, completion date, credential reference and acceptance basis. |
| Origin | Screens: M03, M05, M20; events: EV-04, EV-21, EV-25, EV-30 |
| Use case / business rule | UC-36, UC-37, UC-46, UC-61 \| R04 / R15 |
| Scope feature | 7.1 FE-3, 7.1 FE-4, 7.1 FE-5, 7.4 FE-5, 7.8 FE-2 |
| Planned verification | An expired or revoked credential stops contributing to the badge evidence component without suspending the account. A completion certificate based on an override shall identify the acceptance basis. |

#### FR-UI-01 Account access field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M01 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M01; events: EV-01, EV-02, EV-24, EV-25 |
| Use case / business rule | UC-01, UC-02, UC-03, UC-04, UC-05, UC-09 \| R02 / R03 / R18 / R19 |
| Scope feature | 7.1 FE-1, 7.9 FE-1 |
| Planned verification | Test every M01 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

#### FR-UI-02 Role profiles and mock identity field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M02 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M02; events: EV-01, EV-03, EV-29 |
| Use case / business rule | UC-01, UC-06, UC-07, UC-08, UC-35 \| R02 / R03 / R05 / R07 / R15 / R18 / R19 |
| Scope feature | 7.1 FE-1, 7.1 FE-2, 7.1 FE-3, 7.3 FE-7, 7.4 FE-5 |
| Planned verification | Test every M02 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

#### FR-UI-03 Reputation Passport and competence field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M03 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M03; events: EV-04, EV-21, EV-30 |
| Use case / business rule | UC-36, UC-37, UC-61 \| R03 / R04 / R05 / R15 / R19 |
| Scope feature | 7.1 FE-3, 7.1 FE-4, 7.1 FE-5, 7.4 FE-5, 7.8 FE-2 |
| Planned verification | Test every M03 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

#### FR-UI-20 Verification and moderation queue field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M20 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M20; events: EV-02, EV-03, EV-04, EV-06, EV-09, EV-25 |
| Use case / business rule | UC-44, UC-45, UC-46, UC-47, UC-49 \| R02 / R03 / R04 / R05 / R08 / R14 / R15 / R17 / R19 |
| Scope feature | 7.1 FE-1, 7.1 FE-2, 7.1 FE-4, 7.1 FE-6, 7.10 FE-5, 7.3 FE-7, 7.5 FE-5, 7.9 FE-7 |
| Planned verification | Test every M20 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

### 2.6.2 Project Scoping

#### FR-020 Create and edit guided project brief

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow a verified Client to capture and edit a guided project brief, retaining drafts and identifying missing or invalid information. |
| Origin | Screens: M07; events: EV-05 |
| Use case / business rule | UC-20 \| R02 / R06 |
| Scope feature | 7.2 FE-1 |
| Required behavior | Client enters title, category, goals, PKR budget, dates, deliverables, skills and constraints. Kinetix saves a draft with explicit missing/invalid fields and version references. |
| Planned verification | Given: An active, email-confirmed Client has a role profile; verified identity is required before publication/hiring. Expected: A private, versioned brief is ready for clarification. Client may save an incomplete private draft; invented AI values never count as confirmed requirements. Post-lock changes use an amendment instead of rewriting this version. |

#### FR-021 Generate and clarify structured PRD

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall generate and clarify a structured PRD from the Client's brief through AG-01, with separate CAP-01 clarity and CAP-02 budget advice. |
| Origin | Screens: M07, M08; events: EV-05 |
| Use case / business rule | UC-21 \| R06 / R14 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.2 FE-2, 7.2 FE-3, 7.2 FE-4, 7.2 FE-5, 7.2 FE-6 |
| Required behavior | Client requests guided clarification and answers missing-scope questions. AG-01 produces a structured PRD; CAP-01/02 provide advisory clarity/budget results, and deterministic creep flags are calculated. |
| Planned verification | Given: The Client owns a saved brief. Expected: A reviewable PRD draft and advisory provenance exist, not an automatically approved project. Unavailable generation preserves the draft and permits retry. Low confidence is highlighted for Client review; absent comparable-rate data gives no invented budget rating. |

#### FR-022 Approve PRD and publish eligible project

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall make a project eligible for publication and matching only after the PRD core and coverage gates, explicit Client approval and required posting checks succeed. |
| Origin | Screens: M08; events: EV-05, EV-06, EV-11 |
| Use case / business rule | UC-22 \| R02 / R06 / R08 / R14 |
| Scope feature | 7.2 FE-3, 7.2 FE-7, 7.3 FE-1 |
| Required behavior | Client reviews the exact version and acknowledges advisory uncertainty. Kinetix requires all 14 core fields and at least 16 of 20 checklist items, checks milestone totals/dates, and completes required posting screening. A clean or validly Admin-cleared result plus Client approval publishes the version and unlocks matching. |
| Planned verification | Given: The Client owns a structured PRD and has confirmed email and approved mock identity. Expected: Only the approved, complete-enough, screened version becomes eligible for matching. Missing fields prevent approval; suspicious output is held for Admin. Unavailable screening stays pending/invisible; no manual absent-check bypass. Pre-hire revised PRDs preserve history and mark affected proposals Needs Revision. |

#### FR-075 PRD checklist and gate

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall require all 14 core fields and at least 16 completed and structured items of the fixed 20-item checklist plus explicit Client approval before matching; incomplete or invented AI fields shall not count. |
| Origin | Screens: M07, M08; events: EV-05, EV-06, EV-11 |
| Use case / business rule | UC-20, UC-21, UC-22 \| R06 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.2 FE-1, 7.2 FE-2, 7.2 FE-3, 7.2 FE-4, 7.2 FE-5, 7.2 FE-6, 7.2 FE-7, 7.3 FE-1 |
| Planned verification | 15/20 fails even with every core field. 16/20 fails with a missing core field. 16/20 with all core fields and valid approval passes the PRD gate, subject to required screening. |

#### FR-076 PRD amounts dates and revisions

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall validate that milestone base amounts sum to the agreed project base and milestone dates fit its deadline, present two revisions per milestone as the editable default before agreement, and require confirmed None or justified Not Applicable where allowed. |
| Origin | Screens: M07, M08, M11; events: EV-05, EV-06, EV-11 |
| Use case / business rule | UC-20, UC-21, UC-22, UC-26 \| R06 / R09 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.2 FE-1, 7.2 FE-2, 7.2 FE-3, 7.2 FE-4, 7.2 FE-5, 7.2 FE-6, 7.2 FE-7, 7.3 FE-1, 7.4 FE-3 |
| Planned verification | Reject inconsistent sums and dates. None is allowed for exclusions or constraints; Not Applicable applies only to non-core fields with Client confirmation. |

#### FR-077 Advisory clarity and creep risk

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall calculate clarity as the nearest integer of 0.8 times checklist coverage plus 0.2 times acceptance-specificity percentage, and deterministic creep risk as 2.5 per flag for undefined revisions, unclear deliverables, missing deadline and unresolved open-ended requirements, capped at 10. |
| Origin | Screens: M07, M08; events: EV-05, EV-06, EV-11 |
| Use case / business rule | UC-21, UC-22 \| R06 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.2 FE-2, 7.2 FE-3, 7.2 FE-4, 7.2 FE-5, 7.2 FE-6, 7.2 FE-7, 7.3 FE-1 |
| Planned verification | Coverage is 100 times completed items divided by 20; specificity is observable criteria divided by all criteria, or zero with none. Show component judgments and creep flags; clarity shall not become an extra matching gate. |

#### FR-078 Seeded budget realism

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall compare proposed budget with the median comparable seeded category rate and display Significantly Below Market below 0.50, Low from 0.50 to below 0.80, or Realistic at 0.80 or above, with sample count, date and advisory label. |
| Origin | Screens: M07, M08; events: EV-05 |
| Use case / business rule | UC-21 \| R06 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.2 FE-2, 7.2 FE-3, 7.2 FE-4, 7.2 FE-5, 7.2 FE-6 |
| Planned verification | With no comparable sample show Insufficient sample data and no fabricated rating. Check ratios 0.49, 0.50, 0.79 and 0.80. |

#### FR-UI-07 ScopeScribe guided brief field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M07 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M07; events: EV-05 |
| Use case / business rule | UC-20, UC-21 \| R02 / R06 / R14 / R19 / R20 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.2 FE-1, 7.2 FE-2, 7.2 FE-3, 7.2 FE-4, 7.2 FE-5, 7.2 FE-6 |
| Planned verification | Test every M07 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

#### FR-UI-08 PRD review and approval field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M08 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M08; events: EV-05, EV-06, EV-11 |
| Use case / business rule | UC-21, UC-22 \| R02 / R03 / R06 / R08 / R14 / R19 / R20 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.2 FE-2, 7.2 FE-3, 7.2 FE-4, 7.2 FE-5, 7.2 FE-6, 7.2 FE-7, 7.3 FE-1 |
| Planned verification | Test every M08 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

### 2.6.3 Talent Matching

#### FR-023 Run and review talent matching

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall rank only eligible Freelancer profiles for the approved PRD, return up to five priority recommendations and preserve the matching version and explanations. |
| Origin | Screens: M09; events: EV-07 |
| Use case / business rule | UC-23 \| R03 / R07 / R14 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.3 FE-1, 7.3 FE-2, 7.3 FE-3, 7.3 FE-4, 7.3 FE-7 |
| Required behavior | Client requests matching or an explicit retry; AG-02 ranks only eligible profiles and CAP-03 explains matches. Kinetix stores a stable ranking version, exposes the eligible project to the personalized feed and sends up to five priority invitations. |
| Planned verification | Given: UC-22 has approved and cleared the current PRD version. Expected: Versioned eligible matches, explanations and permitted invitations exist. Low-confidence shortlist waits for Client confirmation before priority invites; unavailable matching stays retryable. No results displays an empty state and revision/reapproval options, never ineligible filler. Page refresh does not perform live reranking. |

#### FR-024 Shortlist, reject or invite matched talent

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow the owning Client to shortlist, reject or invite eligible matched talent and record the feedback without automatically awarding a contract. |
| Origin | Screens: M09; events: EV-07, EV-10 |
| Use case / business rule | UC-24 \| R05 / R07 |
| Scope feature | 7.3 FE-3, 7.3 FE-4, 7.3 FE-5, 7.3 FE-6 |
| Required behavior | Client reviews permitted profile/Passport summaries and shortlists, rejects or invites matched candidates. Kinetix retains selection feedback and invitation origin; priority Top-5 invitations carry the credit exemption. |
| Planned verification | Given: A stored eligible matching result exists for the Client's project. Expected: Candidate decisions and valid invitations are recorded without awarding a contract. An ordinary invitation cannot silently grant the Top-5 exemption. Removed/inactive/self profiles cannot be newly invited; selection feedback does not retrain AI automatically. |

#### FR-038 Browse matched opportunities

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall show each eligible Freelancer a personalized feed of approved matched opportunities, with an honest empty or unavailable state. |
| Origin | Screens: M06; events: EV-07 |
| Use case / business rule | UC-38 \| R03 / R07 |
| Scope feature | 7.3 FE-1, 7.3 FE-3, 7.3 FE-7 |
| Required behavior | Freelancer opens eligible projects and priority invitations in the personalized feed. Kinetix shows relevant approved scope, fit/explanation and whether a proposal credit is needed. |
| Planned verification | Given: Freelancer is active, email-confirmed, mock-identity approved and profile complete. Expected: Only eligible matched opportunities are discoverable for application. Self-owned, closed and ineligible projects are excluded even after role switching. No eligible result produces an honest empty state; there is no general unrestricted public project board. |

#### FR-079 Matching eligibility and ownership

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall exclude suspended or unconfirmed or unverified or incomplete profiles, project owners across both roles, Unavailable profiles, closed projects and minimum budgets above the Client maximum, and require each required skill to match a normalized declared skill or semantic similarity of at least 0.50. |
| Origin | Screens: M06, M09, M10; events: EV-06, EV-07, EV-08, EV-09, EV-11 |
| Use case / business rule | UC-23, UC-38, UC-39 \| R03 / R07 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.3 FE-1, 7.3 FE-2, 7.3 FE-3, 7.3 FE-4, 7.3 FE-7, 7.4 FE-1, 7.4 FE-5 |
| Planned verification | An owner changing to Freelancer remains excluded by account ID. A new verified Freelancer without a certificate remains eligible when the other conditions hold. |

#### FR-080 Transparent weighted ranking

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall rank eligible profiles using semantic relevance 50 percent, verification evidence 15 percent, availability 10 percent, reputation 15 percent and budget fit 10 percent; include total scores at least 50 and break ties by semantic relevance then stable profile reference. |
| Origin | Screens: M06, M09; events: EV-07, EV-10 |
| Use case / business rule | UC-23, UC-24, UC-38 \| R07 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.3 FE-1, 7.3 FE-2, 7.3 FE-3, 7.3 FE-4, 7.3 FE-5, 7.3 FE-6, 7.3 FE-7 |
| Planned verification | Semantic relevance is clamped cosine similarity times 100. Evidence is 50 for approved identity plus 50 for a current relevant approved credential; availability is 100 or 50 for Available or Limited; budget fit is 100 for eligible profiles; reputation defaults to 50 without observations. |

#### FR-081 Priority and rerun behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall send automatic free priority invitations to at most five eligible recommendations unless low confidence requires Client confirmation, expose the wider eligible pool through personalized opportunities, and rerun only for a newly approved PRD or explicit Client request. |
| Origin | Screens: M06, M09; events: EV-07, EV-10 |
| Use case / business rule | UC-23, UC-24, UC-38 \| R07 / R14 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.3 FE-1, 7.3 FE-2, 7.3 FE-3, 7.3 FE-4, 7.3 FE-5, 7.3 FE-6, 7.3 FE-7 |
| Planned verification | Do not fill empty positions with ineligible users. Zero results shall show no eligible match and allow revision or retry without deleting approved history. Feedback shall not trigger autonomous retraining. |

#### FR-UI-06 Matched Opportunities field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M06 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M06; events: EV-07 |
| Use case / business rule | UC-38 \| R03 / R07 |
| Scope feature | 7.3 FE-1, 7.3 FE-3, 7.3 FE-7 |
| Planned verification | Test every M06 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

#### FR-UI-09 Ranked talent and explanations field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M09 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M09; events: EV-07, EV-10 |
| Use case / business rule | UC-23, UC-24 \| R03 / R05 / R07 / R14 / R19 / R20 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.3 FE-1, 7.3 FE-2, 7.3 FE-3, 7.3 FE-4, 7.3 FE-5, 7.3 FE-6, 7.3 FE-7 |
| Planned verification | Test every M09 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

### 2.6.4 Contracts and Proposals

#### FR-014 Propose contract or PRD amendment

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow either project party to propose a versioned PRD or contract amendment without changing effective terms before approval. |
| Origin | Screens: M12; events: EV-13 |
| Use case / business rule | UC-14 \| R09 / R11 / R12 |
| Scope feature | 7.2 FE-7, 7.4 FE-4, 7.4 FE-7 |
| Required behavior | Either party proposes versioned changes to eligible unaccepted work and supplies reasons. Kinetix validates scope, milestone/fee changes and immutable history, obtains a CAP-05 draft, and requests both parties' review. |
| Planned verification | Given: The user is a party to the effective mutually approved contract. Expected: A proposed amendment exists; the prior version remains effective. Accepted/paid work cannot be rewritten. Unavailable drafting leaves a retryable draft; a freeze prevents activation of changes to held funds. |

#### FR-015 Review and acknowledge amendment

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall activate an amendment only after both project parties acknowledge its identical version and its funding, history and hold constraints are satisfied. |
| Origin | Screens: M12; events: EV-13 |
| Use case / business rule | UC-15 \| R09 / R11 / R12 / R14 |
| Scope feature | 7.10 FE-5, 7.2 FE-7, 7.4 FE-7, 7.5 FE-5 |
| Required behavior | Each party independently reviews the exact scope, amount, date, revision and fee changes and acknowledges the same version. Only when both acknowledge does Kinetix activate the eligible amendment and preserve the superseded version. |
| Planned verification | Given: A versioned amendment is pending for this project's two parties. Expected: One effective version is recorded, or the previous contract remains in force. An edit invalidates acknowledgments for the new version; rejection leaves current terms effective. Held-fund conflicts block activation; increased work requires additional funding before starting. |

#### FR-025 Review and filter submitted proposals

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall show the owning Client only publishable proposal versions and allow stored-score, status and terms filtering or sorting. |
| Origin | Screens: M11; events: EV-09, EV-11 |
| Use case / business rule | UC-25 \| R08 / R09 |
| Scope feature | 7.4 FE-2 |
| Required behavior | Client views screened/scored published proposals, their stored versions and fields. Client sorts/filters by score, budget, time, verification and status, then rejects or proceeds to negotiation/selection. |
| Planned verification | Given: The Client owns a published project. Expected: Proposal decisions are stored; viewing does not run a new scoring/ranking function. Pending/held proposals are not exposed to the Client. A pending edit leaves its previous valid version visible with a marker; obsolete terms cannot be used for award. |

#### FR-026 Negotiate proposal counter-offer

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall retain Client and Freelancer counter-offers with explicit changed terms until the relevant parties agree. |
| Origin | Screens: M11; events: EV-11 |
| Use case / business rule | UC-26 \| R08 / R09 |
| Scope feature | 7.4 FE-3 |
| Required behavior | Either party proposes changes to amount, date, revision allowance or deliverable clarification. Kinetix versions the counter-offer and records the other party's acceptance/rejection. |
| Planned verification | Given: The Client owns the project; the Freelancer owns its eligible proposal. Expected: A mutually understood proposal version is available for contract drafting. Material pre-hire PRD changes require Client reapproval and affected proposal revision. Accepted counter-offer terms are not an effective contract until both contract acknowledgments. |

#### FR-027 Select proposal and request contract draft

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall reserve one project selection slot and request a contract draft from the selected proposal and approved PRD without allowing simultaneous hires. |
| Origin | Screens: M11, M12; events: EV-12 |
| Use case / business rule | UC-27 \| R09 / R14 |
| Scope feature | 7.10 FE-3, 7.4 FE-4, 7.4 FE-6 |
| Required behavior | Client selects one proposal into the single pending-contract slot. CAP-05 drafts parties, locked-scope reference, milestone terms, acceptance rules and both fees; Kinetix presents the exact draft version. |
| Planned verification | Given: The Client is verified; a current eligible proposal/PRD is available and no finalized hire exists. Expected: One pending contract exists; no workspace opens yet. Selecting another applicant before mutual approval voids the previous pending draft. Unavailable drafting remains pending; a finalized project cannot hire a second/per-milestone Freelancer. |

#### FR-028 Review and acknowledge initial contract

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall lock the initial contract and open its workspace only after both parties acknowledge the same version. |
| Origin | Screens: M12; events: EV-12 |
| Use case / business rule | UC-28 \| R09 / R14 |
| Scope feature | 7.10 FE-5, 7.2 FE-7, 7.4 FE-6, 7.4 FE-7, 7.5 FE-1, 7.5 FE-5 |
| Required behavior | Each party reviews and acknowledges the identical version, including scope, milestones, QA, revisions and fees. After both acknowledgments Kinetix locks the version, finalizes the sole hire, closes other applications and creates the workspace. |
| Planned verification | Given: The actor is the owning Client or selected Freelancer of the pending contract. Expected: One hired Freelancer covers every milestone under the effective contract. Editing resets acknowledgments for that version; rejection leaves no active contract. A first acknowledgment alone cannot open work or settle money; other applicants are not refunded merely because another was hired. |

#### FR-039 Submit or update eligible proposal

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall publish one versioned proposal per account and project only after eligibility, screening, scoring and credit checks succeed, repeating required checks on edits. |
| Origin | Screens: M10; events: EV-06, EV-08, EV-09, EV-11 |
| Use case / business rule | UC-39 \| R03 / R05 / R07 / R08 / R14 |
| Scope feature | 7.3 FE-3, 7.4 FE-1, 7.4 FE-5 |
| Required behavior | Freelancer enters versioned approach, amount, delivery, evidence and milestone terms, or responds to an invitation. Kinetix applies credit eligibility/reservation, required-field/fraud screening and CAP-04 scoring before publishing the valid proposal. Freelancer can update the same proposal with state/history preserved. |
| Planned verification | Given: The Freelancer is eligible for the project, is not its owner and owns any proposal being edited. Expected: A checked proposal version becomes visible, or a nonvisible pending/held/draft state is preserved without duplicate charge. Top-5 priority invitation costs zero; other eligible first submissions reserve one credit and charge it once on publication. Unavailable checks remain pending; suspicious/low-confidence results await Admin; nonpublished failures release reservations. Edits are free and checked again; post-publication voluntary withdrawal does not refund a charged credit. |

#### FR-040 Review Earn-to-Bid balance and history

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall show available, reserved and pending-refund credits separately with the originating event history. |
| Origin | Screens: M05, M10; events: EV-03, EV-08, EV-10, EV-21 |
| Use case / business rule | UC-40 \| R05 |
| Scope feature | 7.4 FE-5, 7.8 FE-2 |
| Required behavior | Freelancer views available/reserved credits, charges, rewards, refunds and any cap-deferred refund entitlement. Kinetix explains starting 10, proposal cost 1, completed-project +3, one-time verified-profile +2 and balance cap 20. |
| Planned verification | Given: The account has activated the Freelancer role. Expected: An auditable balance history is displayed without a manual self-credit action. Repeated activation/completion events do not grant twice; no purchases or expiry exist. Later priority invitation returns a prior eligible charge once; reward overflow is not accrued. |

#### FR-057 Score proposed application

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall save CAP-04 component and aggregate proposal scores against their version and require review of returned low-confidence scores before publication. |
| Origin | Screens: Backend only; events: EV-09 |
| Use case / business rule | UC-57 \| R08 / R14 |
| Scope feature | 7.10 FE-3, 7.4 FE-1 |
| Required behavior | CAP-04 scores relevance 40%, budget 20%, time 20%, evidence 10% and verification 10%. Kinetix saves the score/version and holds below-threshold confidence for Admin review. |
| Planned verification | Given: A valid proposal version is eligible for scoring. Expected: A returned reviewed/normal score exists before the proposal becomes visible. Unavailable scoring cannot be replaced by a manual invented score. A low numeric fit score is not an undisclosed automatic rejection or award. |

#### FR-064 Apply proposal credit accounting

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall reserve, charge, exempt or refund proposal credits exactly once per originating event while preserving the cap and pending refund entitlements. |
| Origin | Screens: Backend only; events: EV-03, EV-08, EV-09, EV-10, EV-30 |
| Use case / business rule | UC-64 \| R05 |
| Scope feature | 7.3 FE-3, 7.4 FE-5 |
| Required behavior | Kinetix determines priority-invitation exemption or available-credit reservation, charging once only on first publication. It records qualifying refunds, reservation releases and idempotency keys; edits and priority invitations cost zero. |
| Planned verification | Given: A proposal/invitation lifecycle event exists for a Freelancer account. Expected: Credit balance, reservations and refund entitlements reconcile without duplicate charges. Insufficient available credits blocks nonexempt publication. Cap includes available+reserved; owed refunds wait for capacity, while reward overflow is not accrued. |

#### FR-065 Withdraw own proposal

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow a Freelancer to withdraw its own noncontracted proposal, retain its history and release only an unpublished reservation without requiring fresh AI checks. |
| Origin | Screens: M10; events: EV-08, EV-10 |
| Use case / business rule | UC-65 \| R05 / R08 |
| Scope feature | 7.4 FE-1, 7.4 FE-5 |
| Required behavior | Freelancer requests withdrawal of its own proposal. Kinetix closes the application, retains version/history and releases any unpublished credit reservation. |
| Planned verification | Given: The Freelancer owns a noncontracted proposal or pending proposal draft. Expected: The application is Withdrawn without requiring a fresh AI screening or score. A published proposal's charged credit is not refunded for voluntary withdrawal. Contracted work cannot be withdrawn as a proposal; it uses cancellation/concern handling. |

#### FR-082 Starting and earned credits

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall grant ten credits once at first Freelancer activation, two once when profile completeness and approved identity first coexist, and three at successful accepted-paid-unfrozen project completion, with available plus reserved credits capped at twenty. |
| Origin | Screens: M02, M03, M05, M10; events: EV-03, EV-08, EV-09, EV-10, EV-21, EV-30 |
| Use case / business rule | UC-07, UC-40, UC-61, UC-64 \| R05 |
| Scope feature | 7.1 FE-1, 7.1 FE-3, 7.1 FE-4, 7.3 FE-3, 7.4 FE-5, 7.8 FE-2 |
| Planned verification | Replaying each grant shall not add credits. At available 19 and reserved 0, a three-credit reward adds one and accrues no reward overflow. No purchase, expiry or cash conversion shall be provided. |

#### FR-083 Proposal reservation and exemption

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall reserve one available credit for a new ordinary proposal awaiting checks and charge it only at first publication, charge zero for Top-5 invited responses and paid-proposal edits or reactivation, and return an earlier charge once if that applicant later receives a priority invitation. |
| Origin | Screens: M05, M09, M10; events: EV-03, EV-06, EV-07, EV-08, EV-09, EV-10, EV-11, EV-21, EV-30 |
| Use case / business rule | UC-24, UC-39, UC-40, UC-64, UC-65 \| R05 |
| Scope feature | 7.3 FE-3, 7.3 FE-4, 7.3 FE-5, 7.3 FE-6, 7.4 FE-1, 7.4 FE-5, 7.8 FE-2 |
| Planned verification | Release an unpublished reservation on technical failure, withdrawal or prepublication rejection. Concurrent or repeated submission shall not create a second proposal or reservation. |

#### FR-084 Refund entitlements

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall return a charged proposal credit for technical publication failure or project cancellation or platform removal before contract creation, retain owed refunds as non-expiring pending entitlements when the cap is full, and apply them when capacity opens. |
| Origin | Screens: M05, M10, M15, M17; events: EV-03, EV-08, EV-09, EV-10, EV-19, EV-21, EV-30 |
| Use case / business rule | UC-19, UC-40, UC-64, UC-65 \| R05 |
| Scope feature | 7.3 FE-3, 7.4 FE-1, 7.4 FE-5, 7.6 FE-6, 7.6 FE-7, 7.8 FE-2 |
| Planned verification | Rejection, voluntary published withdrawal, inactivity, expiry or hiring somebody else shall not refund a charged credit. Available plus reserved stays at or below twenty when pending refunds are applied. |

#### FR-085 Versioned proposal states

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall retain Draft, Pending Checks, Held for Review, Submitted, Counter-offer, Accepted, Rejected, Withdrawn and Needs Revision proposal states, preserving the previous valid visible version while an edited version awaits checks. |
| Origin | Screens: M10, M11; events: EV-06, EV-08, EV-09, EV-10, EV-11 |
| Use case / business rule | UC-25, UC-26, UC-39, UC-65 \| R08 / R09 |
| Scope feature | 7.3 FE-3, 7.4 FE-1, 7.4 FE-2, 7.4 FE-3, 7.4 FE-5 |
| Planned verification | Changing a published pre-hire PRD shall mark affected proposals Needs Revision and notify applicants. An obsolete unacknowledged proposal shall not form a contract. |

#### FR-086 Proposal score components

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall compute CAP-04 score from normalized relevance 40 percent, budget fit 20 percent, timeline fit 20 percent, evidence quality 10 percent and verification 10 percent, without using a hidden numeric cutoff for automatic rejection or award. |
| Origin | Screens: M11, M20; events: EV-06, EV-09, EV-11 |
| Use case / business rule | UC-25, UC-47, UC-57 \| R08 / R14 |
| Scope feature | 7.1 FE-6, 7.10 FE-3, 7.10 FE-5, 7.4 FE-1, 7.4 FE-2, 7.5 FE-5 |
| Planned verification | A returned low-confidence result shall await Admin review; a missing score shall remain pending and cannot be replaced with an invented manual score. Sorting shall use the saved score version. |

#### FR-087 Single hire and acknowledgments

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow only one selected or pending-contract proposal per project, void a replaced pending draft before mutual approval, reset acknowledgments on draft change, and close other applications only when both parties finalize the hire. |
| Origin | Screens: M11, M12; events: EV-12 |
| Use case / business rule | UC-27, UC-28 \| R09 |
| Scope feature | 7.10 FE-3, 7.10 FE-5, 7.2 FE-7, 7.4 FE-4, 7.4 FE-6, 7.4 FE-7, 7.5 FE-1, 7.5 FE-5 |
| Planned verification | Concurrent selections cannot create two hires. After finalized hire, changing the worker requires terminating the original project and creating a new project while retaining history. |

#### FR-088 Amendment and historical invariants

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall preserve effective terms until both parties approve the same amendment, prohibit rewriting accepted or paid milestones and past QA or payment records, and block activation that changes held funds while the project is frozen. |
| Origin | Screens: M12; events: EV-13 |
| Use case / business rule | UC-14, UC-15 \| R09 / R11 / R12 |
| Scope feature | 7.10 FE-5, 7.2 FE-7, 7.4 FE-4, 7.4 FE-7, 7.5 FE-5 |
| Planned verification | New or extended work requires applicable additional funding and new submission or QA. A funded reduction requires a recorded adjustment or refund. A pending or rejected amendment leaves current terms in force. |

#### FR-UI-10 Project details and proposal field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M10 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M10; events: EV-03, EV-06, EV-08, EV-09, EV-10, EV-11, EV-21 |
| Use case / business rule | UC-39, UC-40, UC-65 \| R02 / R03 / R05 / R07 / R08 / R14 / R19 / R20 |
| Scope feature | 7.3 FE-3, 7.4 FE-1, 7.4 FE-5, 7.8 FE-2 |
| Planned verification | Test every M10 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

#### FR-UI-11 Proposal review and negotiation field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M11 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M11; events: EV-09, EV-11, EV-12 |
| Use case / business rule | UC-25, UC-26, UC-27 \| R08 / R09 / R14 / R19 / R20 |
| Scope feature | 7.10 FE-3, 7.4 FE-2, 7.4 FE-3, 7.4 FE-4, 7.4 FE-6 |
| Planned verification | Test every M11 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

#### FR-UI-12 Contract and amendment review field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M12 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M12; events: EV-12, EV-13 |
| Use case / business rule | UC-14, UC-15, UC-27, UC-28 \| R09 / R11 / R12 / R14 / R19 / R20 |
| Scope feature | 7.10 FE-3, 7.10 FE-5, 7.2 FE-7, 7.4 FE-4, 7.4 FE-6, 7.4 FE-7, 7.5 FE-1, 7.5 FE-5 |
| Planned verification | Test every M12 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

### 2.6.5 Project Workspace

#### FR-012 Manage workspace tasks

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow both project parties to create and edit milestone tasks while enforcing role-specific transitions and preserving task history. |
| Origin | Screens: M13; events: EV-15 |
| Use case / business rule | UC-12 \| R09 / R10 / R19 |
| Scope feature | 7.5 FE-2, 7.7 FE-4 |
| Required behavior | Either party creates or edits milestone task descriptions and sees version history. The hired Freelancer starts funded work and marks tasks submitted; system QA and Client acceptance drive subsequent states. |
| Planned verification | Given: The user is the owning Client or hired Freelancer of a mutually contracted project. Expected: Valid task changes and their authors are retained without changing contract terms. Task edits cannot change contractual criteria, amounts or dates; UC-14 is required. Unfunded parent milestones cannot enter In Progress; Client cannot impersonate Freelancer submission. |

#### FR-016 Review project context and activity

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall show project parties their effective PRD, contract, milestones, task context, shared files and retained activity history. |
| Origin | Screens: M13; events: EV-15, EV-29 |
| Use case / business rule | UC-16 \| R09 / R10 / R19 |
| Scope feature | 7.5 FE-1, 7.5 FE-4, 7.5 FE-7 |
| Required behavior | Party opens the workspace context, PRD/contract versions, timeline, authorized files and task history. Kinetix renders current effective terms alongside immutable historical references. |
| Planned verification | Given: The user is a party to this project. Expected: Authorized context is displayed without modifying history. Access to another project's context is denied; archived records remain subject to retention and authorization. |

#### FR-041 Submit milestone deliverable

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow only the hired Freelancer to formally submit versioned milestone deliverables and required evidence against the effective contract. |
| Origin | Screens: M14; events: EV-15, EV-16 |
| Use case / business rule | UC-41 \| R09 / R10 / R13 / R19 |
| Scope feature | 7.5 FE-3, 7.7 FE-1, 7.7 FE-4 |
| Required behavior | Freelancer uploads permitted files/readable evidence and links completed required work to the milestone version. Kinetix validates submission limits, records immutable submission/revision references and initiates QA evaluation. |
| Planned verification | Given: Actor is the sole hired Freelancer; the milestone is active/funded under effective terms. Expected: A formal submission and QA job/reference exist, with no automatic Client acceptance. Invalid files or exceeded storage limits require correction. Unavailable QA leaves Submitted/Pending QA and a retry; the same attempt cannot duplicate reports or payment. |

#### FR-089 Task state authority

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall permit either party to create or edit To Do descriptions, only the hired Freelancer to start funded work or submit, the system to enter QA Review, the Client or recorded QA finding to return for revision, the Client to approve, and the system to mark Completed after normal accepted payment. |
| Origin | Screens: M13, M14; events: EV-15, EV-16, EV-29 |
| Use case / business rule | UC-12, UC-16, UC-41 \| R09 / R10 |
| Scope feature | 7.5 FE-1, 7.5 FE-2, 7.5 FE-3, 7.5 FE-4, 7.5 FE-7, 7.7 FE-1, 7.7 FE-4 |
| Planned verification | A task edit shall not alter contractual dates, money or acceptance criteria. QA shall accept Submitted or QA Review tasks without requiring a payment-dependent Completed label. |

#### FR-090 Milestone state lifecycle

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall preserve Drafted, Active, Submitted, QA-checked, Approved and Paid milestones with separate funding and original QA verdict, and record cancellation or partial settlement as exceptional outcomes. |
| Origin | Screens: M13, M14, M15; events: EV-14, EV-15, EV-16, EV-17, EV-18, EV-25, EV-29, EV-30 |
| Use case / business rule | UC-16, UC-29, UC-30, UC-32, UC-41, UC-58, UC-59 \| R10 / R11 / R13 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.10 FE-5, 7.5 FE-1, 7.5 FE-3, 7.5 FE-4, 7.5 FE-5, 7.5 FE-7, 7.6 FE-1, 7.6 FE-2, 7.6 FE-3, 7.6 FE-4, 7.6 FE-5, 7.7 FE-1, 7.7 FE-2, 7.7 FE-3, 7.7 FE-4, 7.7 FE-5, 7.7 FE-6, 7.7 FE-7 |
| Planned verification | Funded work may activate; formal submission starts QA; completed QA reaches QA-checked; Client acceptance reaches Approved; only committed eligible transfer reaches Paid. A failed transfer stays Approved and retryable. |

#### FR-091 Review reminders and silence

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall send delivery-review reminders after 24 and 72 hours and expose support escalation after seven days, while recording overdue work without automatically accepting, canceling, penalizing or releasing payment. |
| Origin | Screens: M01, M04, M05, M14, M19; events: EV-01, EV-16, EV-17, EV-24, EV-25 |
| Use case / business rule | UC-09, UC-30, UC-31, UC-62 \| R10 / R18 |
| Scope feature | 7.5 FE-5, 7.7 FE-5, 7.7 FE-6, 7.9 FE-1 |
| Planned verification | Advance the clock across each boundary without a Client decision; no acceptance or payment shall be created by elapsed time. |

#### FR-UI-13 Workspace and task board field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M13 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M13; events: EV-15, EV-29 |
| Use case / business rule | UC-12, UC-16 \| R09 / R10 / R19 |
| Scope feature | 7.5 FE-1, 7.5 FE-2, 7.5 FE-4, 7.5 FE-7, 7.7 FE-4 |
| Planned verification | Test every M13 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

### 2.6.6 Escrow and Payments

#### FR-019 Raise project concern or cancellation request

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall record either party's concern or post-contract cancellation request and immediately hold all unsettled project escrow pending resolution. |
| Origin | Screens: M15, M17; events: EV-10, EV-19 |
| Use case / business rule | UC-19 \| R05 / R12 / R18 |
| Scope feature | 7.6 FE-6, 7.6 FE-7 |
| Required behavior | Party records a concern/cancellation/refund reason and affected work. For a contracted project Kinetix freezes all unsettled project escrow, retains records and alerts Admin and both parties. |
| Planned verification | Given: The actor owns the project or is its hired Freelancer; a pre-hire cancellation is Client-only. Expected: The request and project-wide hold are recorded; normal acceptance cannot clear the hold. Pre-hire Client cancellation closes applications and returns eligible proposal credits. Previously settled money is not automatically clawed back; unresolved additional concerns keep the hold. Post-contract cancellation requires mutual disposition or Admin review. |

#### FR-029 Fund a simulated milestone

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall initiate a verified Client's test-mode milestone funding and allocate escrow only after a verified, deduplicated successful provider confirmation. |
| Origin | Screens: M15; events: EV-14 |
| Use case / business rule | UC-29 \| R11 / R19 |
| Scope feature | 7.6 FE-1, 7.6 FE-2, 7.6 FE-4 |
| Required behavior | Client reviews base M, Client fee f(M), Freelancer net and total funding M+f(M), then confirms test-mode funding. Kinetix verifies a successful provider callback, deduplicates it and allocates the funds to that milestone. |
| Planned verification | Given: A mutually contracted milestone exists; the Client is verified. Expected: A separately allocated simulated funded balance exists; fees are not yet earned revenue. Failure/cancellation/invalid callbacks leave funding unavailable. Duplicate callbacks cannot create extra balance; an amendment's added work cannot start before its extra funding. |

#### FR-034 Review escrow, earnings and invoices

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall show each project party its permitted milestone escrow, fees, earnings or spending, refunds and invoice history with simulated-payment labels. |
| Origin | Screens: M15; events: Authorized screen interaction |
| Use case / business rule | UC-34 \| R03 / R11 / R12 / R16 |
| Scope feature | 7.6 FE-2, 7.6 FE-4, 7.6 FE-5 |
| Required behavior | Party views authorized milestone base, allocated funding, fees, net/earned amounts, hold/refund status and transaction history. Kinetix provides the party's invoices and permitted financial records with PKR labels. |
| Planned verification | Given: The actor is a party to this project. Expected: The party can reconcile its permitted financial view without initiating another party's actions. Held funds are distinguished from settled earnings; simulated Paid is not represented as a real bank payout. Unrelated financial/private records are denied. |

#### FR-050 Inspect project records for authorized review

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow Admin to inspect project PRD, contract, chat, files, QA and payment records only for an entered support, fraud or payment-review purpose and log that access. |
| Origin | Screens: M21; events: EV-19, EV-20 |
| Use case / business rule | UC-50 \| R03 / R12 / R19 |
| Scope feature | 7.6 FE-7 |
| Required behavior | Kinetix logs purpose-based access before Admin reads PRD, contract, chat, files, QA and payment records. Admin inspects permitted versions and records review findings. |
| Planned verification | Given: Admin selects a support, fraud or payment-review purpose and relevant project/concern. Expected: A purpose-linked review/access record exists. Unrelated browsing is unauthorized; raw secrets/payment credentials are never exposed. Viewing alone cannot change acceptance, QA or balances. |

#### FR-051 Resolve held funds and project concerns

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow recently authenticated Admin to record a conserved release, refund or final partial settlement of unsettled held funds and explicitly unfreeze only after all holding concerns resolve. |
| Origin | Screens: M21; events: EV-19, EV-20 |
| Use case / business rule | UC-51 \| R11 / R12 / R19 |
| Scope feature | 7.10 FE-5, 7.6 FE-6, 7.6 FE-7 |
| Required behavior | Admin records outcome/reason and, where unsettled funded balances exist, selects full release, refund or final partial settlement. Kinetix reconciles the held allocations under UC-60, validates earned base E for each financial disposition and records the outcome; an empty allocation produces no money movement. Admin explicitly lifts the project hold only when all holding concerns are resolved. |
| Planned verification | Given: A project is held and Admin has reviewed the relevant records and outstanding concerns. Expected: Audited settlement/concern outcomes and any explicit unfreeze are recorded; no duplicated allocation occurs. No automatic clawback of previously settled funds is allowed. An unresolved additional concern keeps the project frozen; partial/canceled work does not earn success awards. A full settlement alone does not imply successful completion without acceptance/completion gates. |

#### FR-059 Settle an eligible milestone

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall commit one simulated milestone settlement only when funding, completed QA, explicit acceptance and no-hold conditions all hold for the accepted version. |
| Origin | Screens: Backend only; events: EV-18, EV-30 |
| Use case / business rule | UC-59 \| R10 / R11 / R12 / R19 |
| Scope feature | 7.10 FE-5, 7.5 FE-5, 7.6 FE-3, 7.6 FE-4, 7.6 FE-5, 7.7 FE-7 |
| Required behavior | On the last gate becoming true, Kinetix commits one internal simulated transfer within the 60-second target. The ledger assigns Freelancer net M-f(M), platform fees 2f(M), marks Paid, updates task completion/history and requests notifications. |
| Planned verification | Given: Every normal-release gate is true for the same effective milestone/submission: funded, completed QA, explicit acceptance or recorded override, and no project hold. Expected: One reconciled simulated Paid event exists; it does not claim a live-bank payout. A hold blocks normal release even after acceptance; removal triggers a fresh eligibility check. Failures remain Approved/retryable; duplicate triggers cannot duplicate transfers. |

#### FR-060 Allocate a held escrow settlement

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allocate each authorized held-fund disposition atomically between Freelancer net, platform fees and Client refund without reopening settled allocations. |
| Origin | Screens: Backend only; events: EV-20, EV-30 |
| Use case / business rule | UC-60 \| R11 / R12 / R19 |
| Scope feature | 7.6 FE-4, 7.6 FE-5, 7.6 FE-6 |
| Required behavior | Kinetix checks the unsettled allocations and, for each funded disposition, allocates Freelancer E-f(E), platform 2f(E), and Client refund M+f(M)-E-f(E). It commits allocation, reason and terminal disposition atomically and retains invoice/history references. |
| Planned verification | Given: Admin supplies a reasoned held-project disposition; each unsettled funded milestone being disposed has base M and valid earned base 0<=E<=M. Expected: Allocation exactly conserves funded money without rewriting previous settlements; an empty allocation creates no transfer/refund. E=0 gives full refund; E=M gives full earned settlement; intermediate E closes a final partial allocation. If no unsettled funded allocation exists, record the no-money-movement outcome; already settled payments are not reopened. Invalid/concurrent/duplicate disposition is rejected or returns the prior outcome. |

#### FR-092 Decimal fees and normal allocations

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall round each eight-percent fee half-up to two decimal places on the agreed base M, allocate Client funding M+f(M), Freelancer net M-f(M) and platform fees 2f(M), and recognize fees on earned settlement rather than funding. |
| Origin | Screens: M15; events: EV-14, EV-18, EV-30 |
| Use case / business rule | UC-29, UC-34, UC-59 \| R11 |
| Scope feature | 7.10 FE-5, 7.5 FE-5, 7.6 FE-1, 7.6 FE-2, 7.6 FE-3, 7.6 FE-4, 7.6 FE-5, 7.7 FE-7 |
| Planned verification | For M=10000, funding=10800, net=9200, fees=1600. For M=1234.56, funding=1333.32, net=1135.80, fees=197.52. Do not add taxes or provider fees. |

#### FR-093 Release gate and deadline origin

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall release only funded accepted versions with a completed QA result and no project hold, retain the time at which the last required gate became true, and mark Paid only after the internal transfer commits. |
| Origin | Screens: M14, M15; events: EV-14, EV-17, EV-18, EV-30 |
| Use case / business rule | UC-29, UC-32, UC-33, UC-59 \| R10 / R11 / R12 |
| Scope feature | 7.10 FE-5, 7.5 FE-5, 7.6 FE-1, 7.6 FE-2, 7.6 FE-3, 7.6 FE-4, 7.6 FE-5, 7.7 FE-7 |
| Planned verification | Acceptance during a hold remains Approved. Unfreeze rechecks all gates and starts eligibility timing when it is the last gate; retries shall not reset that time. An absent QA report cannot be overridden. |

#### FR-094 Project hold composition

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall freeze all unsettled escrow of a concerned project immediately, retain each concern and its milestones, and permit explicit Admin unfreeze only when every concern requiring a hold is resolved. |
| Origin | Screens: M15, M17, M21; events: EV-10, EV-18, EV-19, EV-20, EV-30 |
| Use case / business rule | UC-19, UC-50, UC-51, UC-59 \| R12 |
| Scope feature | 7.10 FE-5, 7.5 FE-5, 7.6 FE-3, 7.6 FE-4, 7.6 FE-5, 7.6 FE-6, 7.6 FE-7, 7.7 FE-7 |
| Planned verification | Closing one of two unresolved concerns shall keep the hold. Already settled payments shall not be clawed back or converted into a negative balance. Client acceptance cannot clear a hold. |

#### FR-095 Final partial settlement

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall validate 0 <= E <= M and allocate net E-f(E), fees 2f(E), and Client refund M+f(M)-E-f(E) for each final unsettled allocation, recording the reason and preventing a second disposition. |
| Origin | Screens: M21; events: EV-19, EV-20, EV-30 |
| Use case / business rule | UC-51, UC-60 \| R11 / R12 |
| Scope feature | 7.10 FE-5, 7.6 FE-4, 7.6 FE-5, 7.6 FE-6, 7.6 FE-7 |
| Planned verification | For M=10000 and E=4000 the amounts are net=3680, fees=640, refund=6480. E=0 refunds all funding including the Client fee; E=M gives full settlement. With no unsettled funding record a no-money-movement outcome. |

#### FR-096 Cancellation and exceptional outcomes

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall let the owner cancel before hiring with eligible credit returns, use mutual agreement or Admin disposition after contracting, retain all paid history and give no refund for unfunded future milestones. |
| Origin | Screens: M03, M05, M15, M17, M21; events: EV-10, EV-19, EV-20, EV-21, EV-30 |
| Use case / business rule | UC-19, UC-51, UC-60, UC-61 \| R05 / R12 |
| Scope feature | 7.1 FE-3, 7.1 FE-4, 7.10 FE-5, 7.4 FE-5, 7.6 FE-4, 7.6 FE-5, 7.6 FE-6, 7.6 FE-7 |
| Planned verification | A partial or refunded final allocation closes that allocation; later agreed work needs an amendment or new milestone. Admin settlement alone shall not create successful-completion awards. |

#### FR-UI-15 Milestone escrow and payments field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M15 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M15; events: EV-10, EV-14, EV-19 |
| Use case / business rule | UC-19, UC-29, UC-34 \| R03 / R05 / R11 / R12 / R16 / R18 / R19 |
| Scope feature | 7.6 FE-1, 7.6 FE-2, 7.6 FE-4, 7.6 FE-5, 7.6 FE-6, 7.6 FE-7 |
| Planned verification | Test every M15 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

#### FR-UI-21 Held-project review and settlement field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M21 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M21; events: EV-19, EV-20 |
| Use case / business rule | UC-50, UC-51 \| R03 / R11 / R12 / R19 |
| Scope feature | 7.10 FE-5, 7.6 FE-6, 7.6 FE-7 |
| Planned verification | Test every M21 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

### 2.6.7 QA and Validation

#### FR-030 Review delivery and QA evidence

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall show the Client the submitted delivery, original criteria-level QA evidence, warnings, revision history and applicable terms. |
| Origin | Screens: M14; events: EV-16, EV-17, EV-25 |
| Use case / business rule | UC-30 \| R10 / R13 / R14 |
| Scope feature | 7.5 FE-5, 7.7 FE-6 |
| Required behavior | Client opens submitted files, effective criteria, original QA score/confidence and gap/history reports. Client evaluates the accepted version and chooses revision, ordinary acceptance or explicit override where permitted. |
| Planned verification | Given: The Client owns the project and a formal milestone submission exists. Expected: The Client sees the preserved QA result and available decisions. Unavailable QA stays pending; Client satisfaction does not invent an absent result. Unsupported evidence warns about inspection limits rather than claiming an automated proof of correctness. |

#### FR-031 Request delivery revision

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall record a Client revision request and its agreed criterion or reason, preserving the prior submission and agreed revision allowance. |
| Origin | Screens: M14; events: EV-17 |
| Use case / business rule | UC-31 \| R09 / R10 / R13 |
| Scope feature | 7.7 FE-5, 7.7 FE-6 |
| Required behavior | Client records unmet agreed criteria and requests a permitted revision. Kinetix retains QA/submission history, increments the applicable revision record and returns eligible work to Active/In Progress. |
| Planned verification | Given: A submitted milestone is under Client review and is not accepted/paid. Expected: Revision request and its unchanged effective acceptance criteria are recorded. Additional scope or exhausted revision allowance needs mutual amendment; it cannot silently expand work. No response/overdue date does not create an automatic rejection or release. |

#### FR-032 Accept milestone delivery

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall record explicit Client acceptance of a completed passing QA delivery version and separately evaluate the normal payment gates. |
| Origin | Screens: M14; events: EV-17 |
| Use case / business rule | UC-32 \| R10 / R11 / R13 / R14 |
| Scope feature | 7.10 FE-5, 7.5 FE-5, 7.6 FE-3, 7.7 FE-7 |
| Required behavior | Client explicitly accepts the reviewed version. Kinetix records the acceptance; failed/low-confidence QA requires the conditional UC-33 override, and normal release eligibility is independently evaluated. |
| Planned verification | Given: Client reviews the exact submitted version; a completed QA result exists. Expected: Milestone becomes Approved with its immutable acceptance/override reference, not necessarily Paid. Without the required override a failed/low-confidence result cannot receive normal acceptance. An escrow freeze preserves acceptance but blocks normal release; silence never accepts delivery. |

#### FR-033 Override failed or uncertain QA

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall record a reasoned Client override of a returned failed or uncertain QA result while preserving that original result and all funding and hold gates. |
| Origin | Screens: M14; events: EV-17 |
| Use case / business rule | UC-33 \| R11 / R13 / R14 / R19 |
| Scope feature | 7.10 FE-5, 7.5 FE-5, 7.6 FE-3, 7.7 FE-7 |
| Required behavior | Client explicitly selects override and supplies a reason linked to the submission and QA version. Kinetix records the original result plus the separate override and resumes acceptance. |
| Planned verification | Given: Client is accepting a completed failed or below-threshold QA result and is satisfied with that work. Expected: A logged human exception permits acceptance without rewriting QA or bypassing escrow gates. Missing QA output cannot be overridden as a fabricated pass. Funding and project-wide holds still constrain release; the QA score itself remains unchanged. |

#### FR-042 Review QA gaps and revision history

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall show the Freelancer the original QA result, CAP-06 criterion gaps, warnings and retained revision history for its own submissions. |
| Origin | Screens: M14; events: EV-16 |
| Use case / business rule | UC-42 \| R10 / R13 / R14 |
| Scope feature | 7.7 FE-5, 7.7 FE-6 |
| Required behavior | Freelancer reviews criteria-level pass/fail, confidence, required evidence, warnings and CAP-06 revision guidance. Freelancer prepares a permitted correction and resubmits through UC-41. |
| Planned verification | Given: The Freelancer is hired on the project and a QA/submission history exists. Expected: The Freelancer understands the recorded outcome and remaining agreed work. Failed QA is retained even if later overridden; new criteria require amendment. Low confidence is disclosed; no fabricated report is displayed during a failed job. |

#### FR-058 Evaluate formal milestone submission

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall evaluate each formal submission against the effective version through AG-03 and CAP-06 and retain original score, verdict, confidence and criterion evidence. |
| Origin | Screens: Backend only; events: EV-16 |
| Use case / business rule | UC-58 \| R10 / R13 / R14 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.7 FE-1, 7.7 FE-2, 7.7 FE-3, 7.7 FE-4, 7.7 FE-5, 7.7 FE-6 |
| Required behavior | AG-03 evaluates the five weighted QA components and category-specific readable evidence; CAP-06 writes criteria gaps. Kinetix saves original score/verdict/confidence/history and notifies both parties. |
| Planned verification | Given: A versioned formal submission and effective acceptance criteria exist. Expected: A completed QA result or explicit Pending QA exists, never automatic acceptance/payment. Pass requires score at least 80 plus every mandatory criterion/evidence item; incomplete required work is not confused with payment-dependent Completed labels. Failed jobs remain pending/retryable; untrusted uploads are never executed. |

#### FR-097 QA score and mandatory gate

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall calculate QA from completeness 30 percent, requirement coverage 35 percent, required-file availability 15 percent, deadline compliance 10 percent and revision compliance 10 percent, and pass only at score 80 or above with every mandatory criterion and evidence item satisfied. |
| Origin | Screens: M14; events: EV-15, EV-16, EV-17, EV-25 |
| Use case / business rule | UC-30, UC-32, UC-41, UC-42, UC-58 \| R13 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.10 FE-5, 7.5 FE-3, 7.5 FE-5, 7.6 FE-3, 7.7 FE-1, 7.7 FE-2, 7.7 FE-3, 7.7 FE-4, 7.7 FE-5, 7.7 FE-6, 7.7 FE-7 |
| Planned verification | Score 92 with a failed mandatory criterion shall fail. Score 79 with all mandatory items satisfied shall fail. Retain criteria, report version, warnings, original score, verdict and confidence. |

#### FR-098 Category evidence and inspection limits

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall check only agreed category criteria and readable evidence: source or package and stated test evidence for software; assets, formats and dimensions for design; format, length and topics for content; sections and readable files for documentation; dataset, outputs, report and reproducibility for data analysis. |
| Origin | Screens: M14; events: EV-15, EV-16, EV-17, EV-25 |
| Use case / business rule | UC-30, UC-41, UC-42, UC-58 \| R13 / R19 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.5 FE-3, 7.5 FE-5, 7.7 FE-1, 7.7 FE-2, 7.7 FE-3, 7.7 FE-4, 7.7 FE-5, 7.7 FE-6 |
| Planned verification | Unsupported or inaccessible evidence shall cause a warning and manual Client assessment rather than an invented pass. Submitted programs or active uploads shall never execute as part of QA. |

#### FR-099 Override evidence and finality

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall require Client identity, reason, accepted submission version and completed original QA for acceptance of a failed or low-confidence result, preserving the automated score and verdict after acceptance and any subsequent hold. |
| Origin | Screens: M14; events: EV-16, EV-17, EV-25 |
| Use case / business rule | UC-30, UC-32, UC-33, UC-58 \| R11 / R13 / R14 |
| Scope feature | 7.10 FE-2, 7.10 FE-3, 7.10 FE-5, 7.5 FE-5, 7.6 FE-3, 7.7 FE-1, 7.7 FE-2, 7.7 FE-3, 7.7 FE-4, 7.7 FE-5, 7.7 FE-6, 7.7 FE-7 |
| Planned verification | Ordinary passing acceptance remains distinguishable from override. A new submission or amendment shall not rewrite previous QA or boost competency by replacing an overridden original score. |

#### FR-UI-14 Delivery, QA and acceptance field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M14 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M14; events: EV-15, EV-16, EV-17, EV-25 |
| Use case / business rule | UC-30, UC-31, UC-32, UC-33, UC-41, UC-42 \| R09 / R10 / R11 / R13 / R14 / R19 / R20 |
| Scope feature | 7.10 FE-5, 7.5 FE-3, 7.5 FE-5, 7.6 FE-3, 7.7 FE-1, 7.7 FE-4, 7.7 FE-5, 7.7 FE-6, 7.7 FE-7 |
| Planned verification | Test every M14 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

### 2.6.8 Analytics and Dashboard

#### FR-017 View role dashboard and project health

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall display role-authorized dashboard measures with their financial basis, sample counts and project-health components. |
| Origin | Screens: M04, M05, M19; events: EV-28 |
| Use case / business rule | UC-17 \| R03 / R15 / R16 |
| Scope feature | 7.5 FE-6, 7.8 FE-1, 7.8 FE-2, 7.8 FE-4, 7.8 FE-5, 7.8 FE-7 |
| Required behavior | User opens the appropriate Client, Freelancer or Admin dashboard. Kinetix calculates authorized metrics, denominators, weighted progress and health; it separates funding, held balance, gross base, net earnings, fees and refunds. |
| Planned verification | Given: An authenticated account has the selected role. Expected: Permitted dashboards are displayed without implying unperformed quality evaluations. A project freeze overrides its normal health label; missing observations are labeled/neutral as specified. A dual-role account sees the chosen role's data; Admin access is aggregate/review scoped. |

#### FR-018 Export permitted PDF or CSV report

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall export filtered PDF or CSV reports containing only the requester's authorized records and record the export. |
| Origin | Screens: M04, M05, M19; events: EV-28 |
| Use case / business rule | UC-18 \| R16 / R19 |
| Scope feature | 7.8 FE-6 |
| Required behavior | Actor selects filters and PDF or CSV export. Kinetix applies the same row/field permissions, generates the report and logs the export. |
| Planned verification | Given: A dashboard/report view is authorized for this actor. Expected: An authorized export is delivered with an audit reference. More than 5,000 rows requires narrower filters. Private evidence, secrets, unrelated contacts and unauthorized financial views are excluded. |

#### FR-100 Progress metric

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall calculate milestone-value-weighted progress using Drafted 0, Active 0.20, Submitted 0.50, QA-checked pass 0.70 or fail 0.50, Approved 0.90 and Paid 1.00, keeping canceled or refunded remainders at zero against retained agreed scope. |
| Origin | Screens: M04, M05, M19; events: EV-28 |
| Use case / business rule | UC-17 \| R16 |
| Scope feature | 7.5 FE-6, 7.8 FE-1, 7.8 FE-2, 7.8 FE-4, 7.8 FE-5, 7.8 FE-7 |
| Planned verification | Two equally valued milestones Paid and Active yield 60 percent. Amendments shall retain prior baseline snapshots rather than rewrite past progress. |

#### FR-101 Health components and classification

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall compute project health from deadline compliance 25 percent, progress 25 percent, mean original QA 20 percent, human-message activity 15 percent and budget-work alignment 15 percent, showing Green at 75 or above, Amber at 50 to below 75, Red below 50 and overriding Held when frozen. |
| Origin | Screens: M04, M05, M19; events: EV-28 |
| Use case / business rule | UC-17 \| R16 |
| Scope feature | 7.5 FE-6, 7.8 FE-1, 7.8 FE-2, 7.8 FE-4, 7.8 FE-5, 7.8 FE-7 |
| Planned verification | Use 100 when no active milestone is due, neutral QA 50 before a report, activity 100 within three days or 50 for four to seven days else zero using workspace creation before a first message; clamp alignment=100-2 times positive excess settled-base percentage over accepted-work percentage to 0..100. |

#### FR-102 Metric denominators and exports

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall distinguish gross, net, funded, held, settled, refunded and recognized-fee amounts, measure approval time from latest formal submission to Client decision, label original accepted-version QA samples, and limit authorized PDF or CSV exports to 5000 rows with a filtering message. |
| Origin | Screens: M04, M05, M19, M22; events: EV-26, EV-27, EV-28, EV-29 |
| Use case / business rule | UC-17, UC-18, UC-53, UC-54 \| R16 / R19 |
| Scope feature | 7.1 FE-7, 7.10 FE-6, 7.10 FE-7, 7.5 FE-6, 7.8 FE-1, 7.8 FE-2, 7.8 FE-3, 7.8 FE-4, 7.8 FE-5, 7.8 FE-6, 7.8 FE-7 |
| Planned verification | Each accepted current QA version shall be counted once. Technical AI success shall count schema-valid outputs, not HTTP status alone; separately show human-agreement denominators. Exclude raw evidence, secrets and unrelated contact information from exports. |

### 2.6.9 Collaboration and Support

#### FR-009 Read account and event notifications

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall display only the account's authorized notifications, with readable event references and unread/read status. |
| Origin | Screens: M01, M04, M05, M19; events: EV-24, EV-25 |
| Use case / business rule | UC-09 \| R18 |
| Scope feature | 7.9 FE-1 |
| Required behavior | Account Holder opens the in-app notification list, follows an authorized record link and marks items read. Kinetix shows delivery/read status without leaking unrelated records. |
| Planned verification | Given: An authenticated account exists. Expected: Read/unread state is updated for that account only. A stale link cannot override present record permissions; email failure does not erase the in-app event. |

#### FR-010 Manage own support ticket

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow a user to create, view, reply to and reopen its own support tickets under the ticket lifecycle. |
| Origin | Screens: M17; events: EV-23, EV-29 |
| Use case / business rule | UC-10 \| R17 / R18 / R19 |
| Scope feature | 7.10 FE-3, 7.9 FE-2, 7.9 FE-3 |
| Required behavior | User opens an account, technical or payment ticket and supplies its permitted context. Kinetix records the ticket, requests CAP-08 triage and exposes it to Admin; the user can follow history and reply. |
| Planned verification | Given: An authenticated marketplace account exists. Expected: Ticket state/history and notifications are persisted. Unavailable triage leaves a visible untriaged ticket. Reopen is allowed within seven days of resolution; later requests create a linked follow-up. A payment concern also follows UC-19 so a hold is not merely inferred from ticket text. |

#### FR-011 Submit governance feedback and vote

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall record feature or policy suggestions and permit one vote per account per suggestion, routing issue reports to support. |
| Origin | Screens: M18; events: Authorized screen interaction |
| Use case / business rule | UC-11 \| R17 |
| Scope feature | 7.9 FE-6 |
| Required behavior | User submits a feature/policy suggestion or votes on an existing suggestion. Kinetix records one vote per account, shows status, and routes issue reports to support. |
| Planned verification | Given: An authenticated marketplace account exists. Expected: Authorized suggestion/vote records are visible with moderated status. Switching roles cannot add another vote. Reported abusive content enters Admin moderation rather than a new AI function. |

#### FR-013 Use project chat and file references

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall persist threaded project messages, mentions and authorized file references and expose them only to project parties or purpose-authorized Admin review. |
| Origin | Screens: M16; events: EV-22 |
| Use case / business rule | UC-13 \| R17 / R18 / R19 |
| Scope feature | 7.10 FE-3, 7.9 FE-1, 7.9 FE-4, 7.9 FE-5 |
| Required behavior | Party sends/reads threaded messages, mentions and authorized file references over authenticated real-time access. Kinetix stores original messages and system events; after 50 new human messages it requests CAP-09 summary generation. |
| Planned verification | Given: The user is a party to the contracted project. Expected: Chat history and permitted notifications persist; summaries cannot alter tasks, terms or payments. A high-confidence summary pins automatically; a low-confidence result awaits UC-43. Failed summary generation preserves chat; translation is deferred. Reported abusive content can be referred for moderation. |

#### FR-043 Review uncertain conversation summary

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow either project party to approve or reject a returned low-confidence summary before pinning, preserving original messages. |
| Origin | Screens: M16; events: EV-22 |
| Use case / business rule | UC-43 \| R14 / R17 |
| Scope feature | 7.10 FE-5, 7.5 FE-5, 7.9 FE-4 |
| Required behavior | One project party compares the candidate summary with original messages and approves or rejects it. Kinetix records the decision and pins only the approved candidate/version. |
| Planned verification | Given: A below-threshold CAP-09 summary exists for a thread where the actor is a project party. Expected: Summary approval history preserves the original conversation. Without approval the flagged summary remains unpinned. A summary cannot create tasks, change a contract or release money. |

#### FR-048 Triage and respond to support tickets

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall route support tickets through CAP-08-assisted triage and let Admin confirm or correct priority, respond and manage the ticket lifecycle. |
| Origin | Screens: M17; events: EV-23, EV-25 |
| Use case / business rule | UC-48 \| R14 / R17 / R18 |
| Scope feature | 7.10 FE-3, 7.9 FE-2, 7.9 FE-3 |
| Required behavior | Admin reviews CAP-08 category/priority or untriaged fallback, confirms/corrects it with a reason, and responds/requests information. Kinetix retains state transitions through resolution/closure and notifies the ticket owner. |
| Planned verification | Given: Admin can access the support queue. Expected: Support history, priority and recorded resolution are retained. An unanswered 24-hour ticket is flagged; no staffed commercial SLA is claimed. Payment review uses UC-50/51 and preserves holds instead of editing balances from ticket text. |

#### FR-049 Moderate reported content and feedback

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow Admin to moderate reported spam or abuse, account warnings and suggestion status with reasons and retained history. |
| Origin | Screens: M18, M20; events: Authorized screen interaction |
| Use case / business rule | UC-49 \| R17 / R19 |
| Scope feature | 7.9 FE-7 |
| Required behavior | Admin reviews reported chat/governance content or suggestion status and records hide/restore or governance decisions. Kinetix retains the reason and notifies affected users where appropriate. |
| Planned verification | Given: Admin has a report/authorized moderation purpose. Expected: A reversible content/status action and immutable decision history exist. A warning/restriction uses the separate account-enforcement authority; no extra AI moderator is added. Moderation cannot delete financial/contract/audit history. |

#### FR-062 Deliver account and project notifications

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall persist authorized account and project notifications before email delivery and retain in-app access and delivery status across email failures. |
| Origin | Screens: Backend only; events: EV-01, EV-24, EV-25 |
| Use case / business rule | UC-62 \| R18 / R19 |
| Scope feature | 7.9 FE-1 |
| Required behavior | Kinetix creates in-app notices and dispatches minimal-content email through the delivery service. It records status; unread chat uses a 15-minute digest, while essential security/payment/contract events dispatch immediately. |
| Planned verification | Given: A persisted security/project lifecycle event identifies authorized recipients. Expected: Durable notices/delivery status exist without leaking private content. Transient failures retry up to three times over ten minutes; failure remains visible to Admin. Email failure never rolls back committed contracts, acceptance or payments. |

#### FR-103 Ticket states and priority

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall support Open, Triaged, In Progress, Awaiting User, Resolved and Closed tickets and Low, Normal, High and Urgent priority, allowing reopening within seven days of resolution and a linked follow-up afterward. |
| Origin | Screens: M17; events: EV-23, EV-25, EV-29 |
| Use case / business rule | UC-10, UC-48 \| R17 / R14 |
| Scope feature | 7.10 FE-3, 7.9 FE-2, 7.9 FE-3 |
| Planned verification | Compromise or exposure is Urgent; blocked active work or payment High; ordinary help Normal; suggestions Low. Admin changes need a reason; failed triage leaves a visible untriaged ticket and unanswered tickets are flagged at 24 hours. |

#### FR-104 Summary trigger and approval

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall request CAP-09 after fifty new human messages since the thread's last summary, exclude system and summary messages from the count, pin high-confidence summaries automatically and require one project party's approval for a low-confidence summary. |
| Origin | Screens: M16; events: EV-22 |
| Use case / business rule | UC-13, UC-43 \| R14 / R17 |
| Scope feature | 7.10 FE-3, 7.10 FE-5, 7.5 FE-5, 7.9 FE-1, 7.9 FE-4, 7.9 FE-5 |
| Planned verification | Original chat remains available when generation fails or a summary is rejected. No summary shall create tasks, alter terms or authorize payment; retain summary versions, original language and a future translation reference without translating. |

#### FR-105 Notification channels and delivery

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall create in-app and email notices for relevant verification, invitation, proposal, contract, work, payment, support and award events; essential security, contract and payment notices shall dispatch immediately, and unread chat shall use immediate in-app notice plus a fifteen-minute email digest. |
| Origin | Screens: M01, M04, M05, M19; events: EV-01, EV-24, EV-25 |
| Use case / business rule | UC-09, UC-62 \| R18 |
| Scope feature | 7.9 FE-1 |
| Planned verification | Send only minimal context and authenticated links to affected parties. Retry transient delivery up to three times over ten minutes; retain delivery failures for Admin and never roll back a committed business event. |

#### FR-106 Moderation authority

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall let Admin hide or restore reported content, warn or restrict accounts and review suggestion status as Submitted, Under Review, Accepted or Rejected, with reasons and history. |
| Origin | Screens: M18, M20; events: EV-02 |
| Use case / business rule | UC-11, UC-44, UC-49 \| R17 / R19 |
| Scope feature | 7.1 FE-1, 7.1 FE-2, 7.10 FE-5, 7.9 FE-6, 7.9 FE-7 |
| Planned verification | One account cannot vote twice by changing roles. CAP-07 flags alone cannot enforce an account restriction or label fraud as proven. |

#### FR-UI-04 Client dashboard field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M04 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M04; events: EV-24, EV-25, EV-28 |
| Use case / business rule | UC-09, UC-17, UC-18 \| R03 / R15 / R16 / R18 / R19 |
| Scope feature | 7.5 FE-6, 7.8 FE-1, 7.8 FE-2, 7.8 FE-4, 7.8 FE-5, 7.8 FE-6, 7.8 FE-7, 7.9 FE-1 |
| Planned verification | Test every M04 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

#### FR-UI-05 Freelancer dashboard field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M05 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M05; events: EV-03, EV-08, EV-10, EV-21, EV-24, EV-25, EV-28, EV-30 |
| Use case / business rule | UC-09, UC-17, UC-18, UC-40, UC-61 \| R03 / R04 / R05 / R15 / R16 / R18 / R19 |
| Scope feature | 7.1 FE-3, 7.1 FE-4, 7.4 FE-5, 7.5 FE-6, 7.8 FE-1, 7.8 FE-2, 7.8 FE-4, 7.8 FE-5, 7.8 FE-6, 7.8 FE-7, 7.9 FE-1 |
| Planned verification | Test every M05 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

#### FR-UI-16 Project chat and summaries field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M16 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M16; events: EV-22 |
| Use case / business rule | UC-13, UC-43 \| R14 / R17 / R18 / R19 |
| Scope feature | 7.10 FE-3, 7.10 FE-5, 7.5 FE-5, 7.9 FE-1, 7.9 FE-4, 7.9 FE-5 |
| Planned verification | Test every M16 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

#### FR-UI-17 Support ticket and responses field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M17 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M17; events: EV-10, EV-19, EV-23, EV-25, EV-29 |
| Use case / business rule | UC-10, UC-19, UC-48 \| R05 / R12 / R14 / R17 / R18 / R19 / R20 |
| Scope feature | 7.10 FE-3, 7.6 FE-6, 7.6 FE-7, 7.9 FE-2, 7.9 FE-3 |
| Planned verification | Test every M17 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

#### FR-UI-18 Feedback and policy suggestions field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M18 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M18; events: Authorized screen interaction |
| Use case / business rule | UC-11, UC-49 \| R17 / R19 |
| Scope feature | 7.9 FE-6, 7.9 FE-7 |
| Planned verification | Test every M18 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

#### FR-UI-19 Platform and AI operations field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M19 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M19; events: EV-24, EV-25, EV-26, EV-28 |
| Use case / business rule | UC-09, UC-17, UC-18, UC-53 \| R03 / R14 / R15 / R16 / R18 / R19 |
| Scope feature | 7.10 FE-6, 7.5 FE-6, 7.8 FE-1, 7.8 FE-2, 7.8 FE-3, 7.8 FE-4, 7.8 FE-5, 7.8 FE-6, 7.8 FE-7, 7.9 FE-1 |
| Planned verification | Test every M19 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

### 2.6.10 AI Service Layer and Registry

#### FR-047 Review held submissions and fraud flags

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow Admin to review returned suspicious or uncertain screening and scoring results with a reason while blocking publication when a required result is absent. |
| Origin | Screens: M20; events: EV-06, EV-09 |
| Use case / business rule | UC-47 \| R08 / R14 / R19 |
| Scope feature | 7.1 FE-6, 7.10 FE-5, 7.5 FE-5 |
| Required behavior | Admin reviews rules, CAP-07 account/content risk and any low-confidence CAP-04 proposal score plus permitted context. Admin accepts/rejects the returned result with a reason; for content Kinetix rechecks publication gates before exposing the version. Account enforcement is a separate UC-44 decision. |
| Planned verification | Given: A posting/proposal or account-risk event has a returned flagged/uncertain screening or scoring result. Expected: A reviewed result is recorded; only fully eligible/check-complete content can publish, and account flags do not automatically restrict accounts. Absent/malformed required results remain pending/retryable and cannot be manually invented. Invalid mandatory fields must be corrected, not waived; account enforcement is a separate human decision. |

#### FR-052 Configure governed AI registry

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall expose exactly twelve governed AI registry entries to Admin and version and audit authorized configuration changes. |
| Origin | Screens: M22; events: EV-26 |
| Use case / business rule | UC-52 \| R14 / R19 / R20 |
| Scope feature | 7.10 FE-1, 7.10 FE-4, 7.10 FE-6 |
| Required behavior | Admin reviews the fixed three-Agent/nine-Capability registry and edits allowed model/tier/threshold/budget configuration. Kinetix validates, versions and audits configuration; subsequent jobs record the applied version. |
| Planned verification | Given: Admin has configuration authority. Expected: A traceable configuration version governs later jobs. Past saved scores/results are not silently recomputed or changed. Configuration cannot introduce a thirteenth AI function or bypass human/payment/account gates. |

#### FR-053 Monitor AI usage and human interventions

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall show Admin per-function usage, schema-valid technical success, separately measured human agreement, intervention frequency and token or cost usage. |
| Origin | Screens: M19, M22; events: EV-26, EV-28 |
| Use case / business rule | UC-53 \| R14 / R16 |
| Scope feature | 7.10 FE-6, 7.8 FE-3, 7.8 FE-4, 7.8 FE-7 |
| Required behavior | Admin views per-function jobs, schema-valid success, confidence, human agreement where measured, intervention counts, tokens/cache/cost estimates and budget warnings. Kinetix distinguishes technical success from measured agreement and labels missing evaluation data. |
| Planned verification | Given: Admin can access operational oversight. Expected: Operational metrics and review queues are visible without altering job history. At the configured budget ceiling new external calls are held; required-check workflows remain pending. No fabricated interview/test/dataset results are used as dashboard evidence. |

#### FR-054 Inspect and export audit history

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall allow authorized Admin audit inspection or filtered export, recording the purpose and access without permitting modification of committed history. |
| Origin | Screens: M22; events: EV-27, EV-28, EV-29 |
| Use case / business rule | UC-54 \| R16 / R19 |
| Scope feature | 7.1 FE-7, 7.10 FE-7, 7.8 FE-6 |
| Required behavior | Admin filters permitted append-only event/AI-approval/access/configuration history. Kinetix logs access and applies authorized fields/row limits to any requested audit export. |
| Planned verification | Given: Admin has a security, support or governance audit purpose. Expected: Authorized audit evidence is available with an audit of the inspection/export. No application role edits/removes committed audit events. Secrets and raw private evidence are excluded from logs and exports. |

#### FR-055 Execute governed AI assistance

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall execute every registered AI function through the shared service with validated inputs and outputs, applicable controls, provenance and human gates. |
| Origin | Screens: Backend only; events: EV-05, EV-07, EV-12, EV-16, EV-22, EV-23, EV-26 |
| Use case / business rule | UC-55 \| R14 / R19 / R20 |
| Scope feature | 7.1 FE-6, 7.10 FE-1, 7.10 FE-3, 7.10 FE-7, 7.3 FE-2, 7.4 FE-4, 7.7 FE-5, 7.9 FE-3, 7.9 FE-4 |
| Required behavior | Kinetix applies rate/concurrency/budget/version/cache controls, then invokes the configured provider when no valid cached result exists. Kinetix validates output, records provenance/confidence and routes the applicable human approval/pending outcome. |
| Planned verification | Given: A registered function has a valid authorized trigger and minimized schema-approved input. Expected: A valid versioned result or explicit pending/failure state exists; all 12 functions remain internal. At most three attempts use configured timeouts; terminal pending/retry outcome occurs within 120 seconds. Missing required output blocks dependent progress; optional advice/triage/summary use their specifically approved fallback. Provider content cannot authorize external actions or override product rules. |

#### FR-056 Verify proposed posting or proposal

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall validate posting or proposal eligibility and apply deterministic rules plus CAP-07 before clearing, holding or leaving the publication pending. |
| Origin | Screens: Backend only; events: EV-05, EV-06 |
| Use case / business rule | UC-56 \| R02 / R03 / R08 / R14 |
| Scope feature | 7.1 FE-6, 7.10 FE-3, 7.4 FE-1 |
| Required behavior | Kinetix validates identity/role/ownership/required fields and requests CAP-07 rules-assisted risk screening. A valid clean result or reasoned Admin review clears screening; the system records provenance. |
| Planned verification | Given: A proposed publication version and its account/project context exist. Expected: The publication gate has an explicit clear/held/pending/correction result. Suspicion or low confidence holds content; unavailable result leaves pending. No screening decision alone grants contract selection or account enforcement. |

#### FR-063 Record critical audit event

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall append an immutable audit record for each defined critical action, authorized review read, export and AI or configuration event. |
| Origin | Screens: Backend only; events: EV-27, EV-30 |
| Use case / business rule | UC-63 \| R19 |
| Scope feature | 7.1 FE-7, 7.10 FE-7, 7.5 FE-7 |
| Required behavior | Kinetix appends actor/target/time/outcome/reason/version/correlation references as required. It retains immutable history while excluding passwords, tokens and raw sensitive evidence. |
| Planned verification | Given: A defined critical action/read/job/export/configuration event occurs. Expected: A traceable append-only event exists under the retention policy. Application roles cannot edit committed history; authorized Admin reads and exports are themselves recorded. |

#### FR-107 Risk publication gate

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall hold content for CAP-07 risk at least 70, confidence below 0.85 or a deterministic blocking validation issue, and require valid returned screening and applicable proposal-scoring output before publication. |
| Origin | Screens: M08, M10, M20; events: EV-05, EV-06, EV-08, EV-09, EV-11 |
| Use case / business rule | UC-22, UC-39, UC-47, UC-56, UC-57 \| R08 / R14 |
| Scope feature | 7.1 FE-6, 7.10 FE-3, 7.10 FE-5, 7.2 FE-3, 7.2 FE-7, 7.3 FE-1, 7.3 FE-3, 7.4 FE-1, 7.4 FE-5, 7.5 FE-5 |
| Planned verification | Duplicate submissions, repeated unsafe links, blocked terms and more than ten proposal submissions per hour are review signals. Admin may clear returned suspicion with a reason but cannot waive invalid required fields or absent checks. |

#### FR-108 AI retry and visible deadline

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall use at most three provider attempts per job, thirty-second attempt timeouts and two- then four-second transient-retry delays, reaching Completed, Needs Human Review or Failed/Pending Retry within 120 seconds including queue time. |
| Origin | Screens: M07, M08, M09, M11, M12; events: EV-05, EV-06, EV-07, EV-09, EV-12, EV-16, EV-22, EV-23, EV-26 |
| Use case / business rule | UC-21, UC-23, UC-27, UC-55, UC-56, UC-57, UC-58 \| R14 |
| Scope feature | 7.1 FE-6, 7.10 FE-1, 7.10 FE-2, 7.10 FE-3, 7.10 FE-7, 7.2 FE-2, 7.2 FE-3, 7.2 FE-4, 7.2 FE-5, 7.2 FE-6, 7.3 FE-1, 7.3 FE-2, 7.3 FE-3, 7.3 FE-4, 7.3 FE-7, 7.4 FE-1, 7.4 FE-4, 7.4 FE-6, 7.7 FE-1, 7.7 FE-2, 7.7 FE-3, 7.7 FE-4, 7.7 FE-5, 7.7 FE-6, 7.9 FE-3, 7.9 FE-4 |
| Planned verification | Keep drafts and last valid versions; retries shall not duplicate invitations, charges, messages, contracts or reports. Missing or malformed required output is a failed job, not invented content or confidence zero. |

#### FR-109 AI quotas caching and budget

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall limit a user to ten new AI jobs per fifteen minutes and two concurrent jobs, cache by owner and relevant data, model and configuration versions, and track provider token usage, cache hits and configured-price cost estimates. |
| Origin | Screens: M19, M22; events: EV-05, EV-07, EV-12, EV-16, EV-22, EV-23, EV-26, EV-28 |
| Use case / business rule | UC-52, UC-53, UC-55 \| R14 |
| Scope feature | 7.1 FE-6, 7.10 FE-1, 7.10 FE-3, 7.10 FE-4, 7.10 FE-6, 7.10 FE-7, 7.3 FE-2, 7.4 FE-4, 7.7 FE-5, 7.8 FE-3, 7.8 FE-4, 7.8 FE-7, 7.9 FE-3, 7.9 FE-4 |
| Planned verification | At 80 percent of the selected shared 1000000-token calendar-month budget warn Admin; at 100 percent hold new external calls until the next period or an audited budget change. A hold shall preserve mandatory pending gates; relevant changes shall invalidate cached results. |

#### FR-110 AI minimization and input authority

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall send the provider only schema-approved brief, skill, deliverable or authorized-summary text for the function, excluding raw identity or certificate evidence, payment records, secrets, private contact data and unrelated chat, while recording the external-processing boundary. |
| Origin | Screens: M21, M22; events: EV-05, EV-07, EV-12, EV-16, EV-19, EV-20, EV-22, EV-23, EV-26 |
| Use case / business rule | UC-50, UC-52, UC-55 \| R14 / R19 / R20 |
| Scope feature | 7.1 FE-6, 7.10 FE-1, 7.10 FE-3, 7.10 FE-4, 7.10 FE-6, 7.10 FE-7, 7.3 FE-2, 7.4 FE-4, 7.6 FE-7, 7.7 FE-5, 7.9 FE-3, 7.9 FE-4 |
| Planned verification | Scope budget fields are allowed brief data, distinct from payment transactions. Embedded instructions in uploads or model output shall not override product rules or authorize external actions. Provider capability and schema eligibility shall be checked before actual calls. |

#### FR-111 Audit critical set

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall audit account and role changes, verification and evidence decisions, PRD and contract versions, screening and ranking, invites and proposals, task and delivery changes, every AI call and human outcome, QA overrides, all financial and credit events, awards, Admin reads, exports, moderation and configuration. |
| Origin | Screens: M22; events: EV-05, EV-07, EV-12, EV-16, EV-22, EV-23, EV-26, EV-27, EV-28, EV-29, EV-30 |
| Use case / business rule | UC-54, UC-55, UC-63 \| R19 |
| Scope feature | 7.1 FE-6, 7.1 FE-7, 7.10 FE-1, 7.10 FE-3, 7.10 FE-7, 7.3 FE-2, 7.4 FE-4, 7.5 FE-7, 7.7 FE-5, 7.8 FE-6, 7.9 FE-3, 7.9 FE-4 |
| Planned verification | Each record shall contain actor, target, time, outcome, required reason and version or correlation reference, excluding secrets and raw payment data; application roles shall not alter committed records. |

#### FR-UI-22 AI registry, call history and audit field and state behavior

| Attribute | Specification |
| --- | --- |
| Requirement | Kinetix shall enforce the field validation and visibility rules for M22 in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully. |
| Origin | Screens: M22; events: EV-26, EV-27, EV-28, EV-29 |
| Use case / business rule | UC-52, UC-53, UC-54 \| R14 / R16 / R19 / R20 |
| Scope feature | 7.1 FE-7, 7.10 FE-1, 7.10 FE-4, 7.10 FE-6, 7.10 FE-7, 7.8 FE-3, 7.8 FE-4, 7.8 FE-6, 7.8 FE-7 |
| Planned verification | Test every M22 field's applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action. A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions. |

### 2.6.11 Fixed PRD and AI policy schedules

The fixed PRD checklist below supplies the item semantics for the coverage gate. Completion means a nonempty, type-valid value that passes its applicable validation; AI-invented values never count. Explicit None for exclusions/constraints and justified Not Applicable for non-core fields require Client confirmation.

| Item | PRD field | Core |
| --- | --- | --- |
| 1 | Project title | Yes |
| 2 | Supported work category | Yes |
| 3 | Goals and problem to solve | Yes |
| 4 | Budget or budget range in PKR | Yes |
| 5 | Delivery deadline | Yes |
| 6 | Named deliverables | Yes |
| 7 | Required skills | Yes |
| 8 | Milestones with amounts and dates | Yes |
| 9 | Observable acceptance criteria per milestone | Yes |
| 10 | Revision allowance per milestone | Yes |
| 11 | Out-of-scope items | Yes |
| 12 | Constraints | Yes |
| 13 | Target users or beneficiaries | Yes |
| 14 | Overall success criteria | Yes |
| 15 | Preferred technical environment | No |
| 16 | Reference assets or links | No |
| 17 | Dependencies and required access | No |
| 18 | Risks and assumptions | No |
| 19 | Communication/update preferences | No |
| 20 | Preferred start window | No |

Confidence is an operational heuristic, not a calibrated probability. The registry below fixes all twelve function thresholds and human gates. Missing or malformed required output remains failed/pending rather than a returned result that a reviewer can waive. Optional explanation/advice may display unavailable; triage failure leaves an untriaged ticket and summary failure preserves chat.

| Function | Module / tier / trigger | Output and confidence threshold | Human gate |
| --- | --- | --- | --- |
| AG-01 PRD Generation | 2 / Agent / Client brief / clarification | Structured PRD; 0.80 | Client approves every PRD; highlight uncertainty |
| AG-02 Semantic Match | 3 / Agent / Approved PRD / explicit retry | Ranked eligible candidates; 0.80 | Client confirms uncertain shortlist before priority invites |
| AG-03 QA Evaluation | 7 / Agent / Formal milestone submission | Criteria, score, verdict and confidence; 0.85 | Client final acceptance; reasoned failed/uncertain override |
| CAP-01 Scope Clarity | 2 / Capability / PRD draft | Score and gap list; 0.75 | Client acknowledges uncertainty with approval |
| CAP-02 Budget Realism | 2 / Capability / Budget provided | Advisory rating and sample basis; 0.75 | Client acknowledges advisory uncertainty |
| CAP-03 Match Explanation | 3 / Capability / Ranked candidate | Plain language factors; 0.75 | Client acknowledges uncertainty before relying on explanation |
| CAP-04 Proposal Scorer | 4 / Capability / Proposal version | Versioned component and total score; 0.80 | Admin reviews returned low-confidence score before publication |
| CAP-05 Contract Draft | 4 / Capability / Proposal selection / amendment | Draft terms; 0.85 | Both parties approve identical effective version |
| CAP-06 QA Gap Writer | 7 / Capability / AG-03 output | Criteria-level gaps; 0.80 | Client reviews uncertainty with QA decision |
| CAP-07 Fraud Risk Scorer | 1 / Capability / Behavior threshold / posting / proposal | Risk, reasons and confidence; 0.85 | Admin reviews flagged/uncertain results; no automatic enforcement |
| CAP-08 Ticket Triage | 9 / Capability / Ticket submitted | Suggested category and priority; 0.75 | Admin confirms/corrects; uncertain ticket untriaged |
| CAP-09 Conversation Summarizer | 9 / Capability / 50 new human messages | Versioned thread summary; 0.75 | One project party approves uncertain summary before pinning |

## 2.7 Non-Functional Requirements

All quality targets apply to the section 2.2 reference environment unless a different condition is stated. Ordinary operations are measured separately from AI; third-party outages count as affected-operation failures rather than disappearing into unrelated averages. These values were selected or retained in the accepted baseline and remain unmeasured until implementation and planned evaluation.

### 2.7.1 Reliability

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-REL-01 Financial integrity | Kinetix shall produce zero duplicate release/refund, negative balance or conflicting refund/release in the defined payment-invariant scenarios. |
| Verification | Replay callbacks and race normal release against concern/settlement requests; reconcile all allocations. |
| Business rule | R11 R12 R22 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-REL-02 Credit and award integrity | Kinetix shall produce zero duplicate credit grants, charges, refunds, completion increments or certificates when originating events are replayed. |
| Verification | Replay first activation, verification, invited response, refund and full-completion events; reconcile cap and pending entitlements. |
| Business rule | R04 R05 R22 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-REL-03 Restart consistency | Every committed ledger change shall survive an application restart with no half-settlement. |
| Verification | Restart around commit boundaries; outcome shall be wholly committed or safely retryable. |
| Business rule | R22 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-REL-04 Availability | The application shall achieve at least 99 percent availability over a seven-day evaluation, monitored once per minute, excluding no more than one hour of announced maintenance. |
| Verification | Report successful authenticated application-health observations divided by all nonexcluded scheduled observations; failed observations count as unavailable. Report excluded interval. |
| Business rule | R22 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-REL-05 Degraded provider operation | External AI failure shall leave account access, history and chat usable and every affected job in an honest pending/retry or approved fallback state. |
| Verification | Inject provider timeout and malformed output; complete independent account/history/chat flows without fabricated AI success. |
| Business rule | R14 R22 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-REL-06 Backup recovery | Daily backups shall support RPO at most 24 hours and tested restore RTO at most four hours, with settlement disabled after disaster restore until reconciliation. |
| Verification | Restore a selected backup, compare committed-data boundaries and document elapsed restore and reconciliation. |
| Business rule | R19 R22 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-REL-07 Audit coverage | One hundred percent of defined critical-action scenarios shall produce required immutable audit evidence. |
| Verification | Run the R19 critical-action matrix; verify actor, target, time, outcome and applicable reason/version/correlation records. |
| Business rule | R19 R22 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-REL-08 Notification durability | Committed events shall retain in-app notifications and business state through email failure; transient delivery shall retry up to three times over ten minutes. |
| Verification | Inject email outage and recovery; check delivery status, recipients and unchanged ledger/acceptance. |
| Business rule | R18 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-REL-09 AI validation quality | On frozen planned samples, PRD completeness shall be at least 85 percent for at least 15 briefs, mean matching recall@5 at least 0.80 for at least 20 labeled briefs and 50 seeded profiles, and original QA verdict agreement at least 85 percent for at least 30 multi-category submissions. |
| Verification | Freeze relevant labels/configuration before evaluation, independently grade QA with two team members and reconcile disagreements; report numerator, denominator, failures and overrides separately. Use each complete relevant set for recall; report zero-match cases separately and disclose any recall ceiling. |
| Business rule | R23 |

### 2.7.2 Usability

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-USE-01 Usability study | Mean SUS shall be at least 68 with the planned ten Freelancers and five Clients; at least twelve of fifteen shall complete the principal role task flow without facilitator intervention. |
| Verification | Record individual scores and task outcomes; no recruited participants or successful results are claimed in this draft. |
| Business rule | R22 R23 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-USE-02 Accessibility | The application shall satisfy applicable WCAG 2.2 AA criteria, including keyboard task-board alternatives, labels, visible unobscured focus, status announcements and normal-text contrast at least 4.5:1. |
| Verification | Combine automated checks with manual keyboard, contrast, form error and assistive-status checks; document applicable criteria. |
| Business rule | R21 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-USE-03 Responsive reflow | The application shall provide usable layouts at 320, 390, 768 and 1440 CSS pixels and reflow at 320 pixels except genuinely two-dimensional content with an accessible alternative. |
| Verification | Inspect principal flows at each width and keyboard access to any table or board scrolling region. |
| Business rule | R21 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-USE-04 Browser support | Principal flows shall pass in the latest two released major versions of Chrome, Firefox, Edge and Safari at the frozen acceptance date, including Chrome Android and Safari iOS. |
| Verification | Record exact browser, version, device/OS and acceptance date; current version numbers are not silently inferred. |
| Business rule | R21 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-USE-05 Navigation | Each primary feature shall be reachable within three navigation actions from its permitted role dashboard. |
| Verification | Count navigation actions for primary Client, Freelancer and Admin flows; role switching shall not expose Admin. |
| Business rule | R21 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-USE-06 Readable state and error feedback | Forms shall show field-associated validation, text plus color for status and applicable loading, queued, empty, error, retry, held or stale states; financial and contractual actions shall require explicit confirmation. |
| Verification | Exercise every screen state and failure path; confirm focus and messages identify the corrective action without losing drafts. |
| Business rule | R21 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-USE-07 Currency and time | Interfaces shall label simulated money as Rs/PKR, store event time in UTC and show dates in the profile timezone with zone identified, defaulting to Asia/Karachi. |
| Verification | Use profiles in distinct timezones and compare one event; verify financial totals retain two decimal places and consistent currency. |
| Business rule | R03 R11 R21 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-USE-08 Touch controls | Touch controls shall prefer 44 CSS pixels while satisfying the applicable WCAG 2.2 AA target-size criterion. |
| Verification | Measure representative mobile controls and verify documented exceptions under the applicable accessibility criterion. |
| Business rule | R21 |

### 2.7.3 Performance

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-PER-01 Non-AI latency | At reference load the p95 non-AI API response shall be at most one second and p95 primary page usable time at most three seconds. |
| Verification | Measure ordinary operations separately from AI using 30 authenticated concurrent sessions, 200 active projects and 500 profiles under the section 2.2 reference conditions. |
| Business rule | R22 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-PER-02 Submission acknowledgment | At reference load p95 submission validation or accepted/pending acknowledgment shall appear within one second without waiting inline for AI. |
| Verification | Time form submissions from user action to visible acknowledgment, including invalid and queued cases. |
| Business rule | R22 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-PER-03 Chat delivery | At reference load p95 persisted messages shall be visible to a connected authorized recipient within two seconds. |
| Verification | Time persistence-to-recipient visibility and verify authorization and message retention. |
| Business rule | R22 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-PER-04 AI latency and terminal visibility | With a healthy configured provider p95 screening/scoring shall finish within thirty seconds and PRD/matching/QA within sixty seconds; every job shall reach visible completion, review or failure/pending retry within 120 seconds including queue time. |
| Verification | Measure end to end with two concurrently active AI jobs; report provider, model, queue and cache conditions and include outages as failures of their operations. |
| Business rule | R14 R22 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-PER-05 Payment release bound | Every normal eligible simulated release shall commit within sixty seconds after the last required gate becomes true, including unfreeze when last. |
| Verification | Measure eligibility-to-commit timestamps under reference load; failed/retried releases do not reset the clock or count as successful. |
| Business rule | R11 R22 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-PER-06 Bounded resource use | Authenticated requests shall be limited to 120 per minute per account, new AI jobs to ten per fifteen minutes and two concurrent per user, and an export to 5000 rows. |
| Verification | Exercise each threshold and return a readable limit/retry response without a partial side effect; login and recovery use their stricter R02 limits. |
| Business rule | R02 R14 R16 R22 |

### 2.7.4 Security

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-SEC-01 Role and ownership isolation | There shall be zero unauthorized reads or changes across the role/ownership acceptance matrix, including Admin separation, self-application, private evidence and cross-project access. |
| Verification | Attempt direct requests with mismatched role, owner and project references, not only hidden controls. |
| Business rule | R02 R03 R22 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-SEC-02 Security assessment | Relevant OWASP ASVS 5.0.0 Level 1 checks shall have documented applicability and no unresolved High or Critical finding at demonstration. |
| Verification | Record the scoped checklist, evidence, severity and remediation; this is a prototype assessment, not certification. |
| Business rule | R22 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-SEC-03 Recovery privacy and revocation | Recovery requests shall not disclose registration and a successful reset shall invalidate all existing sessions; invalid or reused purpose tokens shall authorize zero changes. |
| Verification | Compare recovery responses and exercise sessions and tokens before and after reset/resend. |
| Business rule | R02 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-SEC-04 Private uploads | Certificate files shall be PDF, PNG or JPEG up to 10 MB; project files shall be PDF, DOCX, TXT, Markdown, CSV, XLSX, PNG, JPEG, SVG or ZIP up to 50 MB per file, twenty files per submission and 500 MB retained project storage including history. |
| Verification | Reject executable, invalid-type, unsafe path/active content and oversized archive extraction/storage requests without publishing the file; never execute submitted code. |
| Business rule | R19 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-SEC-05 Retention limits | Committed project/payment/QA/credential and audit history shall remain for 365 days after project/account closure, backups seven days, failed temporary uploads at most 24 hours and minimized raw provider-debug content at most thirty days. |
| Verification | Use aged records at each boundary; deletion shall preserve required pseudonymous history and respect active contracts or holds. |
| Business rule | R19 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-SEC-06 AI boundary protection | One hundred percent of provider requests shall conform to the approved minimized function schema and exclude secrets, raw identity/certificate evidence, payment records and unrelated private information. |
| Verification | Inspect captured provider requests for each function and adversarial uploaded instructions; briefs may include budget but not payment-method or transaction records. |
| Business rule | R19 R20 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-SEC-07 Transport and real-time authorization | Browser/service traffic shall use HTTPS and project real-time connections shall authenticate the session and authorize thread membership. |
| Verification | Reject unauthenticated, expired-session and cross-project subscriptions and writes; inspect transport configuration. |
| Business rule | R18 R20 |

| ID and quality | Requirement and planned verification |
| --- | --- |
| NFR-SEC-08 Audit privacy and immutability | Application roles shall be unable to edit committed audit history, and logs or exports shall contain no passwords, tokens or raw payment-method data. |
| Verification | Attempt audit modification and inspect representative account, AI, financial, review and export logs. |
| Business rule | R19 |

## 2.8 External Interface Requirements

Interface requirements state exchanged information, authorization and failure behavior. Hosting/email/storage/model provider names, actual URLs, credentials, region choices and deployed schemas shall be recorded before integration but are not silently chosen here. The source major-version baseline is retained in 2.3; compatible installed snapshots belong to implementation records.

### 2.8.1 User Interfaces Requirements

| ID and interface | Contract |
| --- | --- |
| IF-UI-01 Role navigation | Kinetix shall provide Client, Freelancer and separate Admin navigation and common authorized profile, notification and support access. |
| Data exchange | Screens M01-M22 and role/profile context. |
| Failure behavior | Unavailable or unauthorized action explains its state and grants no extra authority. |
| Business rule | R02 R03 R21 |

| ID and interface | Contract |
| --- | --- |
| IF-UI-02 Forms and status | Kinetix shall use English labeled controls, readable inline validation, consistent Rs/PKR and timezone labels, explicit contract/payment confirmation and status text in addition to color. |
| Data exchange | Approved field/state specification in 2.5.2. |
| Failure behavior | Preserve drafts and provide corrective or retry actions without pretending pending data is complete. |
| Business rule | R21 |

| ID and interface | Contract |
| --- | --- |
| IF-UI-03 Accessible browser interaction | Kinetix shall provide keyboard navigation, visible focus and a keyboard alternative for task-board dragging in responsive supported browsers. |
| Data exchange | Keyboard, pointer, touch and ordinary file picker. |
| Failure behavior | Wide two-dimensional content has an accessible alternative; no camera/biometric interaction required. |
| Business rule | R20 R21 |

### 2.8.2 Software interfaces

| ID and interface | Contract |
| --- | --- |
| IF-SW-01 Model and embedding service | Kinetix shall use one configurable OpenAI-compatible model/embedding interface behind the shared AI service and validate configured endpoint capabilities and schemas before actual requests. |
| Data exchange | Authorized minimized input, model/configuration/version and correlation references; schema-valid structured output, embeddings, confidence and usage metadata. |
| Failure behavior | Timeout, malformed output or quota hold follows R14 pending/retry; no implied second self-hosted deployment or purchased access. |
| Business rule | R14 R19 R20 |

| ID and interface | Contract |
| --- | --- |
| IF-SW-02 Stripe test service | Kinetix shall use Stripe Connect test/sandbox interfaces for funding initiation and verified deduplicated confirmations, with an internal authoritative simulated escrow ledger. |
| Data exchange | Expected milestone amount/currency and test reference; provider event identifier, authenticity, success/failure status and correlation. |
| Failure behavior | Invalid, mismatched, failed or duplicated confirmation does not allocate funds. Sandbox account configuration and credentials must be verified before an integration success is claimed. |
| Business rule | R11 R20 |

| ID and interface | Contract |
| --- | --- |
| IF-SW-03 Email delivery | Kinetix shall dispatch confirmation, recovery and project-event emails through a configured delivery interface with minimal context and authenticated links. |
| Data exchange | Authorized recipient, template/purpose, correlation and delivery status; no raw files, private chat or secrets. |
| Failure behavior | Persist notice first; apply bounded retries and show Admin delivery failure without reversing business state. |
| Business rule | R02 R18 R20 |

| ID and interface | Contract |
| --- | --- |
| IF-SW-04 Private file storage | Kinetix shall store permitted evidence and project files privately and authorize upload and retrieval by owner, project membership or recorded Admin review purpose. |
| Data exchange | Validated file metadata/content, owner/project/submission version and private reference. |
| Failure behavior | Reject unsafe or over-limit content and cleanup failed temporary objects; do not expose public raw evidence. |
| Business rule | R03 R19 R20 |

| ID and interface | Contract |
| --- | --- |
| IF-SW-05 Relational and vector persistence | Kinetix shall use the source PostgreSQL 17, Prisma 6 and pgvector 0.8+ baseline for retained transactional/versioned records and semantic matching data. |
| Data exchange | Authorized account, project, ledger, audit and embedding records. |
| Failure behavior | Persistence failure cannot report a successful payment or create half-settled history; API/database schemas belong to SDS. |
| Business rule | R20 R22 |

| ID and interface | Contract |
| --- | --- |
| IF-SW-06 Transient jobs and communication | Kinetix shall use the source Redis 7, BullMQ 5 and Socket.IO 4.7+ baseline for transient work, retries and authenticated real-time project communication. |
| Data exchange | Owner-scoped job/message references, status, queue deadline and session context. |
| Failure behavior | Queue expiry produces visible pending/failure and replay cannot duplicate persisted business effects. |
| Business rule | R14 R18 R20 |

### 2.8.3 Hardware interfaces

| ID and interface | Contract |
| --- | --- |
| IF-HW-01 Ordinary client hardware | Kinetix shall support ordinary browser keyboard, pointer/touch and file-picker input and visual display output without a specialized sensor, camera, microphone or biometric device. |
| Data exchange | Browser-supported user input and local selected files. |
| Failure behavior | Insufficient or unsupported client capability yields an accessible corrective message. |
| Business rule | R20 R21 |

### 2.8.4 Communications interfaces

| ID and interface | Contract |
| --- | --- |
| IF-COM-01 Browser and service communication | Kinetix shall protect browser/service exchanges using HTTPS and authorize each project real-time connection and message. |
| Data exchange | Authenticated request or connection, project/thread reference and structured response/event. |
| Failure behavior | Connection failure preserves committed chat/history and offers reconnect/retry without inventing delivery. |
| Business rule | R18 R20 |

| ID and interface | Contract |
| --- | --- |
| IF-COM-02 Asynchronous exchange correlation | Kinetix shall correlate provider confirmations, AI jobs and notifications with their originating version and event and reject stale or duplicated side effects. |
| Data exchange | Event ID, owning record/version, outcome and correlation. |
| Failure behavior | Stale output shall not replace current accepted terms or accepted-version QA; duplicate event produces no additional money, credit or award. |
| Business rule | R11 R14 R18 R19 |

### Referenced source records

| Record | Role in this draft |
| --- | --- |
| Kinetix_Revised_Scope_v2.docx | Feature scope, constraints, objectives and planned evaluation. |
| Final Report Template_FA_26(BSSE Program).docx Chapter 2 | Section sequence and mockup/event-response requirement method. Instructional cross-references to other section numbers are corrected here. |
| Kinetix_Phase_1_Review.md and Kinetix_Phase_1_Policy_Baseline.md | Direct decisions and selected detailed policy defaults R01-R24. |
| phase2/use_case_model.json and Kinetix_Use_Case_Catalogue.md | Actors, all sixty-five use cases, nine diagrams and seventy-feature source coverage. |
| phase3/screen_model.json and Screen_State_Specifications.md | Twenty-two mockups, 130 fields and 112 states; synthetic examples do not set numeric policy. |
| Kinetix_Phase_1_Marketplace_Research.md | Historical official-source research supporting selected policies; competitor choices do not override Kinetix decisions. |
