# Kinetix Phase 2 Actors and Use Case Review

Prepared: 26 October 2026  
Status: Accepted for continuation on 26 October 2026 when the user requested Phase 3. The original PDF remains the historical review artifact.

Phase 1 was accepted for continuation when the user requested the next phase. This package uses that baseline without adding product features. Phase 2 supplies actors, permissions, actor-wise UML views, use case descriptions and coverage. The formal Chapter 2 SRS and the 22 planned mockups are still later phases.

## Review files

- [PDF review pack](/home/hamzah/university/FYP/srs/output/pdf/Kinetix_Phase_2_Review.pdf) - diagrams, notation, authority and critical gates.
- [Full use case catalogue](/home/hamzah/university/FYP/srs/phase2/Kinetix_Use_Case_Catalogue.md) - triggers, preconditions, success paths, exceptions and outcomes for all 65 cases.
- [Editable diagrams.net source](/home/hamzah/university/FYP/srs/phase2/Kinetix_Actor_Use_Cases.drawio) - ten editable pages; open in diagrams.net.
- [Source-feature coverage CSV](/home/hamzah/university/FYP/srs/phase2/Scope_Use_Case_Coverage.csv) and [actor-permission CSV](/home/hamzah/university/FYP/srs/phase2/Actor_Permissions.csv).
- [UML notation evidence](/home/hamzah/university/FYP/srs/phase2/UML_Notation_Research.md) and [machine-readable model](/home/hamzah/university/FYP/srs/phase2/use_case_model.json).

## 1 Actor catalogue

| ID | Actor | Meaning / boundary |
| --- | --- | --- |
| A01 | Visitor | Unauthenticated prospective marketplace user. Public registration creates Client and/or Freelancer access, never Admin access. |
| A02 | Account Holder (abstract) | Common account participant, including confirmation, sign-in, recovery and notifications. This role does not grant marketplace permissions. |
| A03 | Marketplace User (abstract) | Shared Client/Freelancer behavior. Project actions require membership in the relevant project, not merely a marketplace account. |
| A04 | Client | Owns a project and its PRD; selects one Freelancer, funds milestones and accepts work. Cannot apply to the account's own project. |
| A05 | Freelancer | Maintains competence evidence, applies to eligible matched projects and performs the hired project's milestones. |
| A06 | Admin | Privately provisioned, separate account class. Performs authorized verification, moderation, support, settlement and oversight; cannot act as Client or Freelancer. |
| A07 | AI Model Provider | External model/embedding interface. The three Agents, nine Capabilities and service registry remain inside Kinetix. |
| A08 | Stripe Test Service | Test-mode funding interface with verified, deduplicated callbacks. The Kinetix ledger owns simulated escrow; there is no live-bank payout actor. |
| A09 | Email Delivery Service | External delivery interface for account and project-event email. In-app notification storage is internal. |

Client and Freelancer specialize Marketplace User, which specializes Account Holder. Admin specializes Account Holder directly. This inheritance shares only genuinely common behavior. Abstract actors are modeling roles, not extra signup choices. One real account can play both Client and Freelancer; Admin is mutually exclusive.

The supervisor, university and committee are stakeholders, not application actors. The database, scheduler, queue, internal escrow ledger, all 3 Agents and all 9 Capabilities remain inside the Kinetix subject. Automatic behavior needs no invented System or Timer actor.

## 2 Authority matrix

| Action | Client | Freelancer | Admin | Guard / use cases |
| --- | --- | --- | --- | --- |
| Public registration / Admin provisioning constraint | Client/Freelancer only via Visitor | Client/Freelancer only via Visitor | Project-team authenticated maintenance; no assumed Admin creation screen | UC-01; R02; Admin never publicly selectable |
| Common access, confirmation, recovery, notifications | Own account | Own account | Own account | UC-02..05/09; common inheritance grants no business permission |
| Activate/switch marketplace roles | Self-service other profile | Self-service other profile | Prohibited | UC-06/07; one shared account; ownership checked by account ID |
| Request mock verification | Own request | Own request | Review, approve/reject/revoke | UC-08/45; identity evidence stays private |
| Maintain Freelancer skills / credentials | Only when switched to own Freelancer role | Own profile/evidence | Review evidence, no fabricated awards | UC-35..37/46; approved metadata only to permitted Clients |
| Author/edit/approve pre-hire PRD | Own projects | Propose clarification through negotiation | Purpose-authorized review only | UC-20..22/26/50; no silent Freelancer edit |
| Match, shortlist, invite and select | Own approved project | Browse eligible personalized feed; own applications | Review held submissions only | UC-23..27/38/39/47; self-application blocked |
| Counter-offer and initial contract approval | Own project; acknowledge own side | Own proposal; acknowledge own side | Purpose-authorized review only | UC-26/28; both same version; one Freelancer per project |
| Create/edit tasks / review project context | As owning party | As hired party | Purpose-based logged review | UC-12/16/50; tasks cannot change contract terms |
| Start funded tasks / submit delivery | Cannot act as Freelancer on own project | Sole hired Freelancer only | No ordinary delivery authority | UC-12/41; work starts only after milestone funding |
| Propose/approve amendment | Initiate; approve own side | Initiate; approve own side | Review held-fund conflict; no party impersonation | UC-14/15; current terms effective until mutual approval |
| Fund milestone | Verified owning Client | Read permitted funding status | No ordinary Client funding action | UC-29/34; verified deduplicated sandbox callback required |
| Request revision / accept / QA override | Owning Client only | Read original QA; submit allowed revision | No impersonated Client acceptance | UC-30..33/41/42; override never rewrites original QA |
| Normal release / completion award | Acceptance is one gate; no self-release | Beneficiary; no self-award | Cannot fabricate normal completion | UC-59/61; automatic stored gates; no hold bypass |
| Concern, cancellation and refund request | Own project; pre-hire cancellation allowed | Own hired project; post-contract request | Review records; dispose held funds; explicit unfreeze | UC-19/50/51/60; whole unsettled project held; no auto-clawback |
| Chat / approve uncertain summary | Project party | Project party | Logged access for authorized review | UC-13/43/50; one party can approve summary; no contract effect |
| Tickets, suggestions and votes | Own tickets; one vote/account | Own tickets; same account vote limit | Triage/respond/moderate | UC-10/11/48/49; role switching grants no second vote |
| Dashboard, invoices and exports | Own/party-permitted Client view | Own/party-permitted Freelancer view | Authorized aggregate/review view | UC-17/18/34/54; no raw private evidence/secrets in export |
| Account/content enforcement | Report via support/moderation | Report via support/moderation | Reasoned warning/restrict/restore/hide | UC-44/49; risk score alone does not enforce status |
| AI configuration and operational audit | No authority | No authority | Version/configure/inspect with audit | UC-52..55/63; fixed 3 Agents + 9 Capabilities; past scores immutable |

Actor associations show participation, not full permission inheritance through use-case arrows. Each request still enforces role, account ownership/project membership and state. A dashboard shared by roles is a different filtered view for each role.

## 3 UML views

All nine use case views use **Kinetix** as the boundary. They are partial views of the same model, with one definition per UC ID. P00 is a supporting actor hierarchy, not an additional use case diagram.

Solid undirected lines mean participation. Dashed open arrows labeled «include» point from the including case to required factored behavior. «extend» points from the extension to its meaningful base, with a named extension point and explicit condition. A hollow triangle points to the general actor. Sign-in is its own case and a session precondition elsewhere; arrows do not represent lifecycle sequence. [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF), clauses 18.1 and 9.2.4.2; exact evidence is in the notation research note.

### P00 Actor hierarchy

![Actor hierarchy](/home/hamzah/university/FYP/srs/phase2/diagrams/P00_Actors.png)

### P01 System overview

![System overview](/home/hamzah/university/FYP/srs/phase2/diagrams/P01.png)

Representative goals only; detailed coverage is in P02-P09 and the catalogue. Associations show participation, not chronological workflow or authority over another party's actions. Internal Agents, Capabilities, ledger, queue and scheduler remain inside Kinetix.

[Editable SVG](/home/hamzah/university/FYP/srs/phase2/diagrams/P01.svg). Cases: UC-22, UC-28, UC-41, UC-32, UC-47, UC-51, UC-55, UC-29, UC-59.

### P02 Shared account and role access

![Shared account and role access](/home/hamzah/university/FYP/srs/phase2/diagrams/P02.png)

Account Holder covers common access; Marketplace User is its Client/Freelancer specialization. Admin inherits account access only; public signup and second-role activation exclude Admin. Notification delivery is asynchronous event behavior; email failure does not undo a business event.

[Editable SVG](/home/hamzah/university/FYP/srs/phase2/diagrams/P02.svg). Cases: UC-01, UC-02, UC-03, UC-04, UC-05, UC-06, UC-08, UC-09, UC-07, UC-62.

### P03 Shared project collaboration and support

![Shared project collaboration and support](/home/hamzah/university/FYP/srs/phase2/diagrams/P03.png)

Project actions require the owning Client or hired Freelancer; ordinary marketplace membership is insufficient. Either party may edit tasks and propose amendments; both must acknowledge the same amendment version. CAP-09 is an event-triggered internal function; only uncertain summary approval is an optional extension.

[Editable SVG](/home/hamzah/university/FYP/srs/phase2/diagrams/P03.svg). Cases: UC-10, UC-11, UC-12, UC-13, UC-14, UC-15, UC-16, UC-55, UC-43.

### P04 Client scoping, matching and hiring

![Client scoping, matching and hiring](/home/hamzah/university/FYP/srs/phase2/diagrams/P04.png)

PRD gate: all 14 core fields, at least 16/20 total fields, Client approval and successful posting checks. Up to five priority invites are free; the wider eligible group uses its matched feed and proposal credits. One Freelancer per project; both acknowledge the identical contract version before workspace creation.

[Editable SVG](/home/hamzah/university/FYP/srs/phase2/diagrams/P04.svg). Cases: UC-20, UC-21, UC-22, UC-23, UC-24, UC-25, UC-26, UC-27, UC-28, UC-55, UC-56.

### P05 Client delivery decisions and payments

![Client delivery decisions and payments](/home/hamzah/university/FYP/srs/phase2/diagrams/P05.png)

Accepting delivery records Approved; automatic release separately requires funding, completed QA and no project hold. QA override requires a returned failed/uncertain result and a reason; absent QA cannot be overridden. Completion awards require every milestone accepted/fully paid and an unfrozen project; unfreeze also rechecks.

[Editable SVG](/home/hamzah/university/FYP/srs/phase2/diagrams/P05.svg). Cases: UC-17, UC-29, UC-30, UC-32, UC-34, UC-19, UC-18, UC-31, UC-33, UC-59, UC-61.

### P06 Freelancer evidence, opportunities and proposals

![Freelancer evidence, opportunities and proposals](/home/hamzah/university/FYP/srs/phase2/diagrams/P06.png)

Eligible matched applicants may apply; own projects, inactive and unverified profiles are excluded. All initial publication paths check screening, scoring and credit policy; priority invites/edits follow zero-charge branches. Unavailable checks remain pending; low-confidence/flagged returned results need Admin review before publication.

[Editable SVG](/home/hamzah/university/FYP/srs/phase2/diagrams/P06.svg). Cases: UC-35, UC-36, UC-37, UC-38, UC-39, UC-40, UC-65, UC-26, UC-28, UC-56, UC-57, UC-64, UC-55.

### P07 Freelancer project execution and earnings

![Freelancer project execution and earnings](/home/hamzah/university/FYP/srs/phase2/diagrams/P07.png)

Only the hired Freelancer starts funded work and formally submits delivery; both parties can edit task descriptions. QA checks submitted required work without demanding the payment-dependent Completed task label. Automatic awards are shown as event behavior, not a Freelancer self-award action. Shared chat is detailed in P03.

[Editable SVG](/home/hamzah/university/FYP/srs/phase2/diagrams/P07.svg). Cases: UC-17, UC-12, UC-16, UC-41, UC-42, UC-34, UC-19, UC-18, UC-58, UC-55, UC-61.

### P08 Admin verification, moderation and support

![Admin verification, moderation and support](/home/hamzah/university/FYP/srs/phase2/diagrams/P08.png)

Admin is privately provisioned and has no Client/Freelancer role; CAP-07 does not automatically enforce account status. Returned suspicious/uncertain results can be reviewed; absent required checks cannot be invented or bypassed. AI triage/risk context and critical audit events are supporting internal behavior; reviews require recorded reasons.

[Editable SVG](/home/hamzah/university/FYP/srs/phase2/diagrams/P08.svg). Cases: UC-44, UC-45, UC-46, UC-47, UC-48, UC-49, UC-55, UC-63.

### P09 Admin oversight, audit and held-fund settlement

![Admin oversight, audit and held-fund settlement](/home/hamzah/university/FYP/srs/phase2/diagrams/P09.png)

Project record access requires support/fraud/payment purpose and is itself logged. Full release, refund and final partial settlement are alternatives of one disposition, not mandatory included steps. Only resolution of all holding concerns permits explicit unfreeze; past payments/QA/accepted contract history stay immutable.

[Editable SVG](/home/hamzah/university/FYP/srs/phase2/diagrams/P09.svg). Cases: UC-17, UC-50, UC-51, UC-52, UC-53, UC-54, UC-18, UC-60, UC-63.

## 4 Critical behavior checks

### Publication and proposal safety

A private brief may be incomplete. Publication/matching require Client verification, all 14 PRD core items, at least 16/20 total structured items, explicit Client approval and successful posting screening. Proposals require eligibility, credit policy, CAP-07 screening and CAP-04 scoring. Suspicious/uncertain returned results await Admin; absent required outputs stay pending and invisible. Admin cannot invent a score or waive missing mandatory fields.

### One hire and mutual version approval

One project has one Freelancer for every milestone. Only one pending selected contract is allowed; switching before mutual approval voids the prior pending draft. Both parties acknowledge the identical contract before workspace creation. Either party can propose an amendment; both must approve the same new version before it applies. Paid/accepted history stays immutable, and added work needs funding.

### QA, acceptance and ordinary release

Submission initiates QA without requiring tasks already marked Completed. Client reviews the original QA. A completed failed or low-confidence result can be accepted only through a reasoned override, preserving the original score. Missing QA cannot be overridden. Acceptance records Approved; normal Paid requires funded escrow, completed QA, acceptance/override and no project hold. The 60-second release target starts at the last gate becoming true. No silence-based acceptance exists.

### Concern, settlement and completion rewards

Either party can raise a concern, which freezes all unsettled project escrow. Admin reads relevant project records with a logged purpose and can release, refund or finally partially settle with a reason. All holding concerns must be resolved before explicit unfreeze. Past releases are not automatically clawed back. A successful-project certificate, verified completion, competency contribution and +3 credit event occur once only after all milestones are accepted and fully paid and no hold remains; partial/canceled work does not qualify.

### PKR fees and credit integrity

For agreed base M, each fee f(M) is 8% rounded half-up to two decimals. Client funds M+f(M); Freelancer receives M-f(M); platform fees are 2f(M). For Rs 10,000 these are Rs 10,800, Rs 9,200 and Rs 1,600. A final held-fund allocation with earned base E refunds M+f(M)-E-f(E), pays E-f(E), and retains 2f(E). Credits start at 10, cost 1 for nonexempt first publication, reward +3 per successful project and one-time +2 for a complete verified Freelancer profile, cap at 20, with no purchases/expiry. Top-5 priority invitations and edits are free.

### Scope, privacy and evidence limits

Admin has purpose-based logged access for support, fraud and payment reviews; it does not inherit marketplace roles. Parties see their own/permitted project data. AI receives minimized authorized context. All 3 Agents and 9 Capabilities remain internal and fixed. Stripe is test mode; Paid is an internal simulated ledger result. Interviews, questionnaires, usability tests and AI validation datasets/results remain planned. This phase validates document/model consistency and rendered artifacts, not implemented-system performance.

## 5 Coverage and consistency

All 70 source feature statements map to one or more cases. These links show modeling coverage, not proof that the software is implemented. Internal registry/audit functions map to supporting cases as well as human goals; creating 70 unrelated human goals would misrepresent their nature.

| Source | Feature | Use cases | Phase 1 rules |
| --- | --- | --- | --- |
| 7.1 FE-1 | Email-based registration and authentication; Client, Freelancer, and Admin access. Apply D01/D02, D10 role activation, D17 verification gates, and D22 email confirmation/password recovery. | UC-01, UC-02, UC-03, UC-04, UC-05, UC-07, UC-44 | R02 |
| 7.1 FE-2 | Profiles, contact information, role attributes, account status, and login history. | UC-06, UC-08, UC-44, UC-45 | R03 |
| 7.1 FE-3 | Freelancer skills, portfolio links, completed-project count, verification level, and reputation. D12 also requires a numeric competency score and badge tiers. | UC-35, UC-37, UC-61 | R03/R15 |
| 7.1 FE-4 | Source Proof-of-Competence fields include test status, certificate score, issue/expiry dates, and badge. D07 selects uploaded evidence with Admin review; D12 adds completion records/certificates and scored/tiered competency. D28 requires accepted/paid/unfrozen project completion before awards. Reconcile source test fields with that workflow. | UC-36, UC-37, UC-46, UC-61 | R04/R15 |
| 7.1 FE-5 | Reputation Passport containing identity, competence, completion, and reliability information. | UC-37 | R04/R15/R16 |
| 7.1 FE-6 | Fraud-risk indicators and CAP-07 scoring; Admin review before enforcement. D21 requires real-time posting/proposal eligibility, required-field, and scam/spam checks with an Admin hold for suspicious submissions. D23 implements this using rules plus expanded CAP-07, without adding an AI function. | UC-47, UC-55, UC-56 | R08/R14 |
| 7.1 FE-7 | Append-only log of critical user events. | UC-54, UC-63 | R19 |
| 7.2 FE-1 | Guided brief with title, category, goals, budget, deadline, deliverables, target users, and constraints. | UC-20 | R06 |
| 7.2 FE-2 | AG-01 clarification of missing acceptance criteria, technical requirements, and revision limits. | UC-21 | R06 |
| 7.2 FE-3 | Structured PRD with summary, objectives, deliverables, milestones, success criteria, and exclusions. | UC-21, UC-22 | R06 |
| 7.2 FE-4 | CAP-01 clarity score from 0 to 100 and identification of ambiguity or missing information. | UC-21 | R06 |
| 7.2 FE-5 | Scope-creep risk score from 0 to 10. | UC-21 | R06 |
| 7.2 FE-6 | CAP-02 budget advice using seeded or manually collected rates and three named ratings. | UC-21 | R06 |
| 7.2 FE-7 | PRD version history and client approval before matching. D25 additionally requires all core fields and at least 80-percent completed/structured checklist coverage. D24 requires mutually approved amendment versions for later locked-scope changes. | UC-14, UC-15, UC-22, UC-28 | R06/R09 |
| 7.3 FE-1 | Matching inputs from the approved PRD, skills, budget, category, deadline, and complexity. | UC-22, UC-23, UC-38 | R07 |
| 7.3 FE-2 | AG-02 semantic ranking using verification, availability, reputation, and budget; CAP-03 explanations. | UC-23, UC-55 | R07 |
| 7.3 FE-3 | Top-5 recommendations and priority invites exempt from proposal credits. Apply D03; D13 provides the broader eligible group with a personalized Matched Opportunities feed. | UC-23, UC-24, UC-38, UC-39, UC-64 | R07 |
| 7.3 FE-4 | Candidate match explanations. | UC-23, UC-24 | R07 |
| 7.3 FE-5 | Client shortlisting, rejection, and invitation of recommended candidates. | UC-24 | R07 |
| 7.3 FE-6 | Storage of client-selection feedback for future ranking improvement. | UC-24 | R07 |
| 7.3 FE-7 | Exclusion of unverified and inactive users from recommendations. D17 requires complete Freelancer profile and approved mock identity, with skill certificates optional. | UC-23, UC-35, UC-38, UC-45 | R07 |
| 7.4 FE-1 | Structured matched-freelancer proposals and CAP-04 scoring against relevance, budget, time, evidence, and verification. D26 keeps unavailable-check/unscored submissions pending and invisible until required checks succeed. | UC-39, UC-56, UC-57, UC-65 | R05/R08 |
| 7.4 FE-2 | Client proposal sorting and filtering by score, budget fit, delivery time, verification, and status. | UC-25 | R08 |
| 7.4 FE-3 | Counter-offers on milestone amount, delivery date, revision count, and deliverable clarification. | UC-26 | R08/R09 |
| 7.4 FE-4 | CAP-05 draft contracts with parties, scope, milestones, acceptance criteria, payments, and revision limits. | UC-14, UC-27, UC-55 | R09/R14 |
| 7.4 FE-5 | Earn-to-Bid credits earned through successful completion and platform activity. Apply D06 and the approved policy in section 2.1. | UC-07, UC-39, UC-40, UC-61, UC-64, UC-65 | R05 |
| 7.4 FE-6 | Approval of the final proposal and contract before execution. | UC-27, UC-28 | R09 |
| 7.4 FE-7 | Locking the approved PRD and contract version for QA and later reference. D24 permits subsequent amendment versions only after both parties approve them. | UC-14, UC-15, UC-28 | R09 |
| 7.5 FE-1 | Workspace creation after contract approval, containing milestones, tasks, files, messages, timeline, and progress. | UC-16, UC-28 | R09/R10 |
| 7.5 FE-2 | Task board with To Do, In Progress, Submitted, QA Review, Approved, and Completed. | UC-12 | R10 |
| 7.5 FE-3 | Freelancer deliverable uploads against specific milestones. | UC-41 | R10/R13/R19 |
| 7.5 FE-4 | Project context containing approved PRD, contract, references, and task history. | UC-16 | R09/R10/R19 |
| 7.5 FE-5 | Human approval gates for payment and AI outputs below their configured confidence threshold. | UC-15, UC-28, UC-30, UC-32, UC-33, UC-43, UC-47, UC-59 | R11/R14 |
| 7.5 FE-6 | Weighted progress using milestone value, completion, QA, and client approval. | UC-17 | R16 |
| 7.5 FE-7 | Auditable workspace activity timeline. | UC-16, UC-63 | R19 |
| 7.6 FE-1 | Simulated escrow after contract approval. D14 selects separately allocated milestone balances, funded before work on the respective milestone starts. | UC-29 | R11 |
| 7.6 FE-2 | Milestone-linked amounts and escrow balances visible to Client and Freelancer. D15/D16 select Rs/PKR. | UC-29, UC-34 | R03/R11 |
| 7.6 FE-3 | Automatic simulated release after the required client and QA decisions. | UC-32, UC-33, UC-59 | R11 |
| 7.6 FE-4 | The source originally proposes an 8-percent Client fee preserving the full Freelancer payout. D16/D20 supersede this: both fees use the agreed milestone amount, Client pays 108 percent, Freelancer receives 92 percent, and platform retains 16 percent. | UC-29, UC-34, UC-59, UC-60 | R11/R12 |
| 7.6 FE-5 | Payment records, invoices, transaction IDs, and status history. | UC-34, UC-59, UC-60 | R11 |
| 7.6 FE-6 | Refund-request and partial-release records with reasons. | UC-19, UC-51, UC-60 | R12 |
| 7.6 FE-7 | Escrow freeze and milestone flag when either party raises a concern. D19 makes the escrow freeze project-wide and permits Admin release, refund, or partial settlement with a recorded reason. | UC-19, UC-50, UC-51 | R12 |
| 7.7 FE-1 | AG-03 evaluation against locked acceptance criteria, returning pass/fail and confidence. | UC-41, UC-58 | R13/R14 |
| 7.7 FE-2 | QA score from 0 to 100 using completeness, coverage, file availability, deadline compliance, and revision count. | UC-58 | R13 |
| 7.7 FE-3 | Category checks for software, design, content, documentation, and data analysis. | UC-58 | R13 |
| 7.7 FE-4 | Detection of missing deliverables, incomplete evidence, unresolved tasks, and mismatched submissions. | UC-12, UC-41, UC-58 | R10/R13 |
| 7.7 FE-5 | CAP-06 gap reports with passed and failed criteria, warnings, and recommended revisions. | UC-42, UC-55, UC-58 | R13/R14 |
| 7.7 FE-6 | QA history for client decisions, revisions, and analytics. | UC-30, UC-42, UC-58 | R13/R16 |
| 7.7 FE-7 | Payment eligibility according to QA status and the client decision. | UC-32, UC-33, UC-59 | R11/R12/R13 |
| 7.8 FE-1 | Client dashboard for projects, spending, milestones, QA, approvals, and flagged or held milestones. | UC-17 | R16 |
| 7.8 FE-2 | Freelancer dashboard for proposals, work, earnings, reputation, QA, and completion trends. | UC-17, UC-37, UC-40 | R15/R16 |
| 7.8 FE-3 | Admin AI monitoring of usage, success or agreement, confidence, and interventions. | UC-53 | R14/R16 |
| 7.8 FE-4 | Admin metrics for users, projects, payments, QA failures, fraud, and flagged milestones. | UC-17, UC-53 | R16 |
| 7.8 FE-5 | Project-health indicators using deadlines, unresolved tasks, QA, inactivity, and budget use. | UC-17 | R16 |
| 7.8 FE-6 | Exportable PDF or CSV reports for academic demonstration. | UC-18, UC-54 | R16 |
| 7.8 FE-7 | Category QA benchmarks and milestone-approval-time comparisons. | UC-17, UC-53 | R16 |
| 7.9 FE-1 | Real-time threaded project chat, file references, mentions, and system messages. D29 additionally specifies in-app and email delivery for project-event notifications. | UC-09, UC-13, UC-62 | R17/R18 |
| 7.9 FE-2 | Admin-moderated tickets for account, payment, and technical issues. | UC-10, UC-48 | R17 |
| 7.9 FE-3 | CAP-08 ticket categorization, prioritization, and routing. | UC-10, UC-48, UC-55 | R14/R17 |
| 7.9 FE-4 | CAP-09 conversation summaries triggered by a configured message threshold. | UC-13, UC-43, UC-55 | R14/R17 |
| 7.9 FE-5 | Translation-ready message storage; translation itself remains deferred. | UC-13 | R17 |
| 7.9 FE-6 | Feature voting, issue reporting, and policy suggestions. | UC-11 | R17 |
| 7.9 FE-7 | Moderation of spam, abusive content, and account warnings. | UC-44, UC-49 | R17/R19 |
| 7.10 FE-1 | One configurable AI client and shared service interface used by all modules. | UC-52, UC-55 | R14/R20 |
| 7.10 FE-2 | The three named orchestrated Agents. | UC-21, UC-23, UC-58 | R14 |
| 7.10 FE-3 | The nine named single-call Capabilities. | UC-10, UC-13, UC-21, UC-23, UC-27, UC-48, UC-55, UC-56, UC-57, UC-58 | R14 |
| 7.10 FE-4 | Registry metadata for module, tier, trigger, output, confidence threshold, and human approval. | UC-52 | R14 |
| 7.10 FE-5 | Human gates for outputs affecting payments, contract terms, or account status. | UC-15, UC-28, UC-32, UC-33, UC-43, UC-44, UC-47, UC-51, UC-59 | R09/R11/R12/R14 |
| 7.10 FE-6 | Admin registry visibility with usage, success or agreement, and intervention metrics. | UC-52, UC-53 | R14/R16 |
| 7.10 FE-7 | Audit records of AI input references, function, output, and approval outcome. | UC-54, UC-55, UC-63 | R19 |

### Fixed AI inventory

| Function | Primary use case behavior | Supporting controls |
| --- | --- | --- |
| AG-01 | UC-21 | UC-55 governance; UC-52 registry; UC-53 oversight; UC-63 audit |
| AG-02 | UC-23 | UC-55 governance; UC-52 registry; UC-53 oversight; UC-63 audit |
| AG-03 | UC-58 | UC-55 governance; UC-52 registry; UC-53 oversight; UC-63 audit |
| CAP-01 | UC-21 | UC-55 governance; UC-52 registry; UC-53 oversight; UC-63 audit |
| CAP-02 | UC-21 | UC-55 governance; UC-52 registry; UC-53 oversight; UC-63 audit |
| CAP-03 | UC-23, UC-38 | UC-55 governance; UC-52 registry; UC-53 oversight; UC-63 audit |
| CAP-04 | UC-57, UC-47 | UC-55 governance; UC-52 registry; UC-53 oversight; UC-63 audit |
| CAP-05 | UC-14, UC-27 | UC-55 governance; UC-52 registry; UC-53 oversight; UC-63 audit |
| CAP-06 | UC-42, UC-58 | UC-55 governance; UC-52 registry; UC-53 oversight; UC-63 audit |
| CAP-07 | UC-44, UC-47, UC-56 | UC-55 governance; UC-52 registry; UC-53 oversight; UC-63 audit |
| CAP-08 | UC-10, UC-48 | UC-55 governance; UC-52 registry; UC-53 oversight; UC-63 audit |
| CAP-09 | UC-13, UC-43 | UC-55 governance; UC-52 registry; UC-53 oversight; UC-63 audit |

### Planned screen coverage

| Screen | Cases using the planned interface |
| --- | --- |
| M01 | UC-01, UC-02, UC-03, UC-04, UC-05, UC-09 |
| M02 | UC-01, UC-06, UC-07, UC-08, UC-35 |
| M03 | UC-36, UC-37, UC-61 |
| M04 | UC-09, UC-17, UC-18 |
| M05 | UC-09, UC-17, UC-18, UC-40, UC-61 |
| M06 | UC-38 |
| M07 | UC-20, UC-21 |
| M08 | UC-21, UC-22 |
| M09 | UC-23, UC-24 |
| M10 | UC-39, UC-40, UC-65 |
| M11 | UC-25, UC-26, UC-27 |
| M12 | UC-14, UC-15, UC-27, UC-28 |
| M13 | UC-12, UC-16 |
| M14 | UC-30, UC-31, UC-32, UC-33, UC-41, UC-42 |
| M15 | UC-19, UC-29, UC-34 |
| M16 | UC-13, UC-43 |
| M17 | UC-10, UC-19, UC-48 |
| M18 | UC-11, UC-49 |
| M19 | UC-09, UC-17, UC-18, UC-53 |
| M20 | UC-44, UC-45, UC-46, UC-47, UC-49 |
| M21 | UC-50, UC-51 |
| M22 | UC-52, UC-53, UC-54 |

The M01-M22 labels refer to the approved Phase 1 screen inventory. They are trace references, not completed artwork. Automatic cases without a screen are identified as backend events in the catalogue and are carried into Phase 4 event-response analysis.

## 6 Phase 2 checkpoint

- [x] Nine actor-organized use case diagrams plus one supporting actor hierarchy.
- [x] Client/Freelancer dual roles and separate Admin inheritance/permissions preserved.
- [x] Sixty-five descriptions: 55 user goals and 10 supporting/event behaviors.
- [x] All 70 source features, all 12 fixed AI functions and all 22 planned screens traced.
- [x] Conditions and failure paths preserve screening, approval, QA, escrow and completion gates.
- [x] Editable local sources, PNG/SVG exports and a rendered PDF review pack supplied.
- [x] User approved continuation to Phase 3 on 26 October 2026.

After Phase 2 approval, Phase 3 creates the 22 planned mockups and their screen-state/field annotations. Formal requirements and NFRs follow in Phase 4; Chapter 2 Word assembly and final layout verification follow in Phase 5. No empirical interviews, usability results or AI validation measurements are claimed here.
