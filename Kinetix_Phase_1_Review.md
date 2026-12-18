# Kinetix Phase 1 Scope and Clarification Review

Review started: 25 October 2026  
Status: Phase 1 baseline accepted for continuation on 26 October 2026 when the user requested the next phase. Phase 2 uses this baseline.

Phase 1 now has a concrete baseline: all ten source modules, all 70 source feature statements, the fixed three Agents and nine Capabilities, 33 direct user decisions, and selected resolutions for all 21 clarification topics. The user instructed that the remaining details be resolved now using the scope and researched recommendations, rather than deferred or turned into another broad questionnaire.

This is the Phase 1 review record, not the formal SRS. Actor models are in the separate Phase 2 package. Actual screen mockups, the Chapter 2 requirements draft and SDS models are not part of Phase 1.

## 1 Review package and authority

| Document | Purpose |
| --- | --- |
| [Selected policy baseline](/home/hamzah/university/FYP/srs/Kinetix_Phase_1_Policy_Baseline.md) | R01 through R24 define the complete selected policy set, numeric defaults, 22-screen inventory, and clarification closure. Start here for the resulting behavior. |
| [Marketplace research](/home/hamzah/university/FYP/srs/Kinetix_Phase_1_Marketplace_Research.md) | Official Upwork/Fiverr evidence with direct citations; distinguishes observed competitor behavior from Kinetix choices. |
| [Revised Kinetix scope](/home/hamzah/university/FYP/srs/Kinetix_Revised_Scope_v2.docx) | Product feature, module, objective, and limitation authority, overridden by direct user instructions. |
| [Final report template](</home/hamzah/university/FYP/srs/Final Report Template_FA_26(BSSE Program).docx>) | Chapter 2 supplies the SRS structure and method. Referenced Appendix A examples inform the method; other report chapters are not authored. |
| [Influenza example SRS](/home/hamzah/university/FYP/srs/Influenza_SRS_v1.0.0.docx) | Presentation/depth reference only; its product features, actors, and provisional numeric values are not copied into Kinetix. |

**Source-stated** means specified in the supplied scope. **Direct user decision** means expressly answered in this chat. **Selected policy** means an engineering recommendation adopted under the user's delegated judgment; it is not mislabeled as a supplied fact or a measured result. The phase review can change any selected policy. Credentials, exact deployed endpoints, source-code design, and real test execution are later implementation work, not unresolved requirements-policy questions.

## 2 Direct user decisions

| ID | Direct user decision | Governing policy |
| --- | --- | --- |
| D01 | Public signup offers Client and Freelancer. Admin accounts are created privately. | R02 |
| D02 | One account can act as both Client and Freelancer, using a role switcher. | R02/R03 |
| D03 | Eligible matched freelancers may submit proposals using credits. Top-5 invitees bypass credits. | R05/R07/R08 |
| D04 | Both Client and Freelancer must approve the same contract version before it locks and the workspace opens. | R09 |
| D05 | The Client may override a failed or low-confidence QA result when satisfied with the work. | R11/R13/R14 |
| D06 | The user approved the Earn-to-Bid policy in section 2.1. | R05 |
| D07 | Freelancers upload certificates or evidence for Admin review. Competency also increases through successful project delivery, for which the platform issues certificates or badges. | R04/R15 |
| D08 | Admin accounts cannot act as Clients or Freelancers. | R02 |
| D09 | Users cannot apply to their own projects. | R03/R07 |
| D10 | An existing Client or Freelancer activates the second role through self-service by completing that role's profile. | R02/R03 |
| D11 | Each project hires one Freelancer, who covers all of its milestones. | R09 |
| D12 | Competency includes a numeric score and badge tiers. Every successfully completed project also adds one verified completion and issues one project-linked completion certificate. | R04/R15 |
| D13 | Eligible matched Freelancers discover projects through a personalized Matched Opportunities feed. | R07 |
| D14 | Each milestone is funded before work on that milestone starts, with a separate allocated escrow balance. | R10/R11 |
| D15 | The prototype uses Rupees, displayed as Rs, for budgets, contracts, and payments. | R11 |
| D16 | The currency is Pakistani rupees (PKR). Both Client and Freelancer pay an 8-percent platform fee. | R11/R12 |
| D17 | For matching and proposal access, a Freelancer needs a complete profile and Admin-approved mock identity; skill certificates are optional. Clients must be verified before posting or hiring. | R02/R07 |
| D18 | Project postings and proposals also require real-time verification. | R08/R14 |
| D19 | A payment concern freezes the entire project's escrow. Admin may resolve it by releasing funds, refunding, or recording a partial settlement, with a recorded reason. | R12 |
| D20 | Both 8-percent fees use the agreed milestone amount as their base. For Rs 10,000, the Client pays Rs 10,800, the Freelancer receives Rs 9,200, and the platform retains Rs 1,600. | R11/R12 |
| D21 | Real-time posting/proposal verification combines account eligibility and required-field checks with automated scam/spam content checks before publication. Suspicious submissions are flagged and held for Admin review. | R08/R14 |
| D22 | MVP account access includes both email-address confirmation and forgotten-password recovery. | R02 |
| D23 | Real-time submission screening uses validation rules and the existing Fraud Risk Scorer, CAP-07, expanded to assess postings and proposals. No new AI function is added. | R08/R14 |
| D24 | Post-lock scope or milestone changes create an amendment version that requires approval from both parties before taking effect. | R09 |
| D25 | Before matching, all required core PRD fields must be present, at least 80 percent of the full checklist must be completed and structured, and the Client must approve the PRD. Only non-core items may remain missing. | R06 |
| D26 | If required scam/spam screening or proposal scoring is unavailable, keep the submission pending and allow retry. It cannot become visible until the required checks succeed. | R08/R14 |
| D27 | For support, fraud, or payment reviews, Admin may inspect the project's PRD, contract, chat, files, QA reports, and payment records, with the access logged. | R03/R19 |
| D28 | Completion certificates, verified-completion increments, and competency rewards are granted only after all project milestones are accepted and paid and no active escrow freeze remains, aligning with the completed-project credit reward. | R04/R05/R15 |
| D29 | Project-event notifications use both in-app notifications and email, including invitations, milestone events, payments, and support updates. | R18 |
| D30 | Both Client and Freelancer may create and edit workspace tasks. | R10 |
| D31 | Either Client or Freelancer may initiate a PRD/contract amendment; both must approve before it takes effect. | R09 |
| D32 | Resolve remaining Phase 1 details now using the scope. For gaps/conflicts, research relevant alternatives, select recommended behavior, and ask only material questions. Do not defer the remaining policy questionnaire to later phases. | R01/R24 |
| D33 | Interviews, questionnaires, usability tests, AI validation datasets, and their results are planned. Only supplied-document analysis is verified for those elicitation/evaluation claims; this session separately completes official-source desk research. | R23 |

The original 8-percent Client-only tariff is superseded. For an agreed Rs 10,000 milestone, the Client funds Rs 10,800, the Freelancer receives Rs 9,200, and platform fees total Rs 1,600. The selected proportional refund policy retains fees only on the earned amount; its exact minor-unit rounding and reconciliation are R11/R12. Credit amounts approved by the user remain unchanged.

## 3 Scope coverage

### 3.1 Product and actors

Kinetix is an English-language, web-based academic freelance-marketplace prototype. It has Client and Freelancer roles on a shared account where activated, with a separate privately provisioned Admin role. A project hires one Freelancer for all milestones. The lifecycle is verified access, guided brief/approved PRD, matching, proposals, mutual contracting, funded milestone work, QA and human acceptance, and simulated settlement.

The shared AI Service Layer and its registry are internal Kinetix components. The model provider is an external service. Stripe Connect is a test-mode dependency, while the internal ledger governs simulated escrow. Email is an external delivery interface. Production KYC, real banking, legal arbitration, and commercial deployment are not implied. The supervisor, team, university, and committee are stakeholders, not automatically application actors.

### 3.2 All source feature statements

FE numbers restart in each module, so each reference below includes the scope section. These are source coverage references, not final FR identifiers. Selected policy references close the original ambiguities; they do not claim that implementation or verification has happened.

| Source reference | Feature coverage | Selected policy |
| --- | --- | --- |
| 7.1 FE-1 | Email-based registration and authentication; Client, Freelancer, and Admin access. Apply D01/D02, D10 role activation, D17 verification gates, and D22 email confirmation/password recovery. | R02 |
| 7.1 FE-2 | Profiles, contact information, role attributes, account status, and login history. | R03 |
| 7.1 FE-3 | Freelancer skills, portfolio links, completed-project count, verification level, and reputation. D12 also requires a numeric competency score and badge tiers. | R03/R15 |
| 7.1 FE-4 | Source Proof-of-Competence fields include test status, certificate score, issue/expiry dates, and badge. D07 selects uploaded evidence with Admin review; D12 adds completion records/certificates and scored/tiered competency. D28 requires accepted/paid/unfrozen project completion before awards. Reconcile source test fields with that workflow. | R04/R15 |
| 7.1 FE-5 | Reputation Passport containing identity, competence, completion, and reliability information. | R04/R15/R16 |
| 7.1 FE-6 | Fraud-risk indicators and CAP-07 scoring; Admin review before enforcement. D21 requires real-time posting/proposal eligibility, required-field, and scam/spam checks with an Admin hold for suspicious submissions. D23 implements this using rules plus expanded CAP-07, without adding an AI function. | R08/R14 |
| 7.1 FE-7 | Append-only log of critical user events. | R19 |
| 7.2 FE-1 | Guided brief with title, category, goals, budget, deadline, deliverables, target users, and constraints. | R06 |
| 7.2 FE-2 | AG-01 clarification of missing acceptance criteria, technical requirements, and revision limits. | R06 |
| 7.2 FE-3 | Structured PRD with summary, objectives, deliverables, milestones, success criteria, and exclusions. | R06 |
| 7.2 FE-4 | CAP-01 clarity score from 0 to 100 and identification of ambiguity or missing information. | R06 |
| 7.2 FE-5 | Scope-creep risk score from 0 to 10. | R06 |
| 7.2 FE-6 | CAP-02 budget advice using seeded or manually collected rates and three named ratings. | R06 |
| 7.2 FE-7 | PRD version history and client approval before matching. D25 additionally requires all core fields and at least 80-percent completed/structured checklist coverage. D24 requires mutually approved amendment versions for later locked-scope changes. | R06/R09 |
| 7.3 FE-1 | Matching inputs from the approved PRD, skills, budget, category, deadline, and complexity. | R07 |
| 7.3 FE-2 | AG-02 semantic ranking using verification, availability, reputation, and budget; CAP-03 explanations. | R07 |
| 7.3 FE-3 | Top-5 recommendations and priority invites exempt from proposal credits. Apply D03; D13 provides the broader eligible group with a personalized Matched Opportunities feed. | R07 |
| 7.3 FE-4 | Candidate match explanations. | R07 |
| 7.3 FE-5 | Client shortlisting, rejection, and invitation of recommended candidates. | R07 |
| 7.3 FE-6 | Storage of client-selection feedback for future ranking improvement. | R07 |
| 7.3 FE-7 | Exclusion of unverified and inactive users from recommendations. D17 requires complete Freelancer profile and approved mock identity, with skill certificates optional. | R07 |
| 7.4 FE-1 | Structured matched-freelancer proposals and CAP-04 scoring against relevance, budget, time, evidence, and verification. D26 keeps unavailable-check/unscored submissions pending and invisible until required checks succeed. | R05/R08 |
| 7.4 FE-2 | Client proposal sorting and filtering by score, budget fit, delivery time, verification, and status. | R08 |
| 7.4 FE-3 | Counter-offers on milestone amount, delivery date, revision count, and deliverable clarification. | R08/R09 |
| 7.4 FE-4 | CAP-05 draft contracts with parties, scope, milestones, acceptance criteria, payments, and revision limits. | R09/R14 |
| 7.4 FE-5 | Earn-to-Bid credits earned through successful completion and platform activity. Apply D06 and the approved policy in section 2.1. | R05 |
| 7.4 FE-6 | Approval of the final proposal and contract before execution. | R09 |
| 7.4 FE-7 | Locking the approved PRD and contract version for QA and later reference. D24 permits subsequent amendment versions only after both parties approve them. | R09 |
| 7.5 FE-1 | Workspace creation after contract approval, containing milestones, tasks, files, messages, timeline, and progress. | R09/R10 |
| 7.5 FE-2 | Task board with To Do, In Progress, Submitted, QA Review, Approved, and Completed. | R10 |
| 7.5 FE-3 | Freelancer deliverable uploads against specific milestones. | R10/R13/R19 |
| 7.5 FE-4 | Project context containing approved PRD, contract, references, and task history. | R09/R10/R19 |
| 7.5 FE-5 | Human approval gates for payment and AI outputs below their configured confidence threshold. | R11/R14 |
| 7.5 FE-6 | Weighted progress using milestone value, completion, QA, and client approval. | R16 |
| 7.5 FE-7 | Auditable workspace activity timeline. | R19 |
| 7.6 FE-1 | Simulated escrow after contract approval. D14 selects separately allocated milestone balances, funded before work on the respective milestone starts. | R11 |
| 7.6 FE-2 | Milestone-linked amounts and escrow balances visible to Client and Freelancer. D15/D16 select Rs/PKR. | R03/R11 |
| 7.6 FE-3 | Automatic simulated release after the required client and QA decisions. | R11 |
| 7.6 FE-4 | The source originally proposes an 8-percent Client fee preserving the full Freelancer payout. D16/D20 supersede this: both fees use the agreed milestone amount, Client pays 108 percent, Freelancer receives 92 percent, and platform retains 16 percent. | R11/R12 |
| 7.6 FE-5 | Payment records, invoices, transaction IDs, and status history. | R11 |
| 7.6 FE-6 | Refund-request and partial-release records with reasons. | R12 |
| 7.6 FE-7 | Escrow freeze and milestone flag when either party raises a concern. D19 makes the escrow freeze project-wide and permits Admin release, refund, or partial settlement with a recorded reason. | R12 |
| 7.7 FE-1 | AG-03 evaluation against locked acceptance criteria, returning pass/fail and confidence. | R13/R14 |
| 7.7 FE-2 | QA score from 0 to 100 using completeness, coverage, file availability, deadline compliance, and revision count. | R13 |
| 7.7 FE-3 | Category checks for software, design, content, documentation, and data analysis. | R13 |
| 7.7 FE-4 | Detection of missing deliverables, incomplete evidence, unresolved tasks, and mismatched submissions. | R10/R13 |
| 7.7 FE-5 | CAP-06 gap reports with passed and failed criteria, warnings, and recommended revisions. | R13/R14 |
| 7.7 FE-6 | QA history for client decisions, revisions, and analytics. | R13/R16 |
| 7.7 FE-7 | Payment eligibility according to QA status and the client decision. | R11/R12/R13 |
| 7.8 FE-1 | Client dashboard for projects, spending, milestones, QA, approvals, and flagged or held milestones. | R16 |
| 7.8 FE-2 | Freelancer dashboard for proposals, work, earnings, reputation, QA, and completion trends. | R15/R16 |
| 7.8 FE-3 | Admin AI monitoring of usage, success or agreement, confidence, and interventions. | R14/R16 |
| 7.8 FE-4 | Admin metrics for users, projects, payments, QA failures, fraud, and flagged milestones. | R16 |
| 7.8 FE-5 | Project-health indicators using deadlines, unresolved tasks, QA, inactivity, and budget use. | R16 |
| 7.8 FE-6 | Exportable PDF or CSV reports for academic demonstration. | R16 |
| 7.8 FE-7 | Category QA benchmarks and milestone-approval-time comparisons. | R16 |
| 7.9 FE-1 | Real-time threaded project chat, file references, mentions, and system messages. D29 additionally specifies in-app and email delivery for project-event notifications. | R17/R18 |
| 7.9 FE-2 | Admin-moderated tickets for account, payment, and technical issues. | R17 |
| 7.9 FE-3 | CAP-08 ticket categorization, prioritization, and routing. | R14/R17 |
| 7.9 FE-4 | CAP-09 conversation summaries triggered by a configured message threshold. | R14/R17 |
| 7.9 FE-5 | Translation-ready message storage; translation itself remains deferred. | R17 |
| 7.9 FE-6 | Feature voting, issue reporting, and policy suggestions. | R17 |
| 7.9 FE-7 | Moderation of spam, abusive content, and account warnings. | R17/R19 |
| 7.10 FE-1 | One configurable AI client and shared service interface used by all modules. | R14/R20 |
| 7.10 FE-2 | The three named orchestrated Agents. | R14 |
| 7.10 FE-3 | The nine named single-call Capabilities. | R14 |
| 7.10 FE-4 | Registry metadata for module, tier, trigger, output, confidence threshold, and human approval. | R14 |
| 7.10 FE-5 | Human gates for outputs affecting payments, contract terms, or account status. | R09/R11/R12/R14 |
| 7.10 FE-6 | Admin registry visibility with usage, success or agreement, and intervention metrics. | R14/R16 |
| 7.10 FE-7 | Audit records of AI input references, function, output, and approval outcome. | R19 |

### 3.3 Fixed AI inventory

The function inventory comes from the source. CAP-07's posting/proposal role is the user's confirmed expansion. The confidence thresholds are selected defaults in R14; they are operational heuristics, not measured probabilities of correctness. Human gates also cover low-confidence exceptions without inventing a thirteenth function.

| ID | Function | Tier | Human gate | Selected threshold |
| --- | --- | --- | --- | --- |
| AG-01 | PRD Generation | Agent | Client approves PRD | 0.80 |
| AG-02 | Semantic Match | Agent | Client chooses; reviews low-confidence shortlist | 0.80 |
| AG-03 | QA Evaluation | Agent | Client final acceptance/override | 0.85 |
| CAP-01 | Scope Clarity | Capability | Advisory; low-confidence Client acknowledgment | 0.75 |
| CAP-02 | Budget Realism | Capability | Advisory; low-confidence Client acknowledgment | 0.75 |
| CAP-03 | Match Explanation | Capability | Low-confidence Client acknowledgment | 0.75 |
| CAP-04 | Proposal Scorer | Capability | Admin reviews returned low-confidence score | 0.80 |
| CAP-05 | Contract Draft | Capability | Both parties approve effective version | 0.85 |
| CAP-06 | QA Gap Writer | Capability | Client QA review | 0.80 |
| CAP-07 | Fraud Risk Scorer | Capability | Admin reviews suspicious/low-confidence risk | 0.85 |
| CAP-08 | Ticket Triage | Capability | Admin reviews uncertain triage | 0.75 |
| CAP-09 | Conversation Summarizer | Capability | One project party approves low-confidence summary | 0.75 |

### 3.4 Simulation and exclusion checklist

| Source area | Retained boundary |
| --- | --- |
| LI-1, section 6.2 | Web prototype; no native mobile application. |
| LI-2, section 10.4 | Mock identity states controlled by Admin; no real biometric/government-ID collection. Skill-certificate uploads are competence evidence, not production KYC. |
| LI-3, LI-8, source technology table | Stripe test-mode interfaces and internal simulated escrow; no real banking, crypto, tax filing, or legal escrow. |
| LI-4, LI-10 | Twelve governed AI functions; human decisions for impactful outputs; no autonomous external modifications. |
| LI-5 | Seeded/manually collected budget-rate samples, not fabricated current commercial market rates. |
| LI-6 | English and translation-ready storage; no translation capability. |
| LI-7, LI-9, LI-11 | Academic scale and basic security assessment; no enterprise certification, income/employment guarantee, or legal enforcement. |
| Sections 6.1 and 9.1 | Full dispute/evidence reconstruction/recommendation/jury deferred. Concern reporting, project-wide escrow freeze, and reasoned Admin settlement remain included. |
| Section 9.2 | Pods, multiple-worker project assignment and team payout splitting deferred. |
| Section 9.3 | Generic automation builder and Slack/GitHub/Drive/Notion workflow integrations deferred; ordinary built-in events/notifications remain. |
| Section 9.4 | Live continuous proposal ranking/competitiveness feed deferred; static scoring/filtering and real-time safety checks remain. |
| Sections 9.5 and 9.6 | Semantic portfolio vault, Task Context Retrieval AI, natural-language analytics insight AI, and Translation deferred. Ordinary portfolio links, stored project context, and structured metrics remain. |

The scope's post-FYP “Phase 2” roadmap is distinct from **SRS Phase 2**, which means actor/use case modeling in our document workflow.

## 4 Targets and measurement status

| Target | Basis and status |
| --- | --- |
| All core PRD fields plus at least 80-percent checklist completion/structuring and Client approval | Source BO-1 clarified by direct D25; selected checklist has 14 core fields and 20 total, requiring at least 16 completed/structured. |
| At least four Freelancer verification indicators; Admin fraud-enforcement review | Source BO-2. Newcomers need not have certificates or prior completions. |
| Up to five priority recommendations, plus wider eligible opportunities | Source BO-3/AG-02 registry and direct user decisions. No ineligible filler candidates. |
| Six normal milestone states and distinct task-board states | Source BO-4/7.5; selected transitions in R10. |
| QA 0–100; at least 85-percent human agreement on at least 30 submissions | Source BO-5/11.2. Original automated verdict is measured before Client override. Planned, not achieved. |
| Simulated release within 60 seconds after all normal gates hold | Source BO-6/11.5 with explicit last-gate timing R11. Correctness/invariants also required. |
| Exactly three Agents plus nine Capabilities; all metadata registered | Source BO-7 and user confirmation. |
| Three role dashboards and 100-percent critical-action audit coverage | Source BO-8; critical set selected in R19. |
| At least 85-percent PRD completeness on at least 15 briefs | Source 11.2. Distinct from the 80-percent matching gate; evaluation planned. |
| At least 20 labelled matching briefs and 50 seeded profiles | Source 11.2/12; selected mean recall@5 target 0.80 with disclosed relevance labels R23. Dataset creation/evaluation planned. |
| SUS at least 68 with 10 Freelancers and 5 Clients | Source 11.3; participants/tests planned, not already recruited or measured. |
| No unresolved High/Critical security findings at demonstration | Source 11.4; selected relevant ASVS 5.0.0 Level 1 assessment. Not certification. |
| 30 concurrent sessions, 200 active projects, 500 profiles; explicit latency/recovery conditions | Selected prototype benchmark and targets R22, concretizing source approximate scale. Not observed performance. |

The user confirmed that interviews, questionnaires, usability tests, and AI datasets/results are planned. Completed work here consists of supplied-document analysis, this chat's decisions, and official-source desk research. No participant quote, accuracy result, benchmark pass, deployed integration, or supervisor signoff has been invented.

## 5 Chapter 2 outline

The template's table of contents establishes sections 2.1 through 2.8. Preserve that sequence while correcting stale instructional cross-references and inconsistent Word heading levels during final assembly. Keep the other report chapters outside this assignment.

| SRS section | Planned content | Basis |
| --- | --- | --- |
| Chapter 2 introduction | Introduce the approved MVP and requirement coverage. | R01 |
| 2.1 User Classes and Characteristics | Client/Freelancer roles, separate Admin, anticipated skills, permissions, and dual-role account behavior. | R02/R03/R09/R10 |
| 2.2 Operating Environment | Web/browser/device support and the source technology baseline. | R20/R21/R22 |
| 2.3 Design and Implementation Constraints | Prototype/simulation limits, fixed AI inventory, language, governing constraints and exclusions. | R01/R14/R20 |
| 2.4 Use case Diagram | Readable actor-wise Client, Freelancer, and Admin diagrams, shared account interactions, and supported external service interactions. | Modeled in the separate Phase 2 review package. |
| 2.5 Requirement Identifying Technique | Mockup analysis plus backend event-response analysis. | Template Chapter 2 and referenced Appendix A examples. |
| 2.5.1 Process and coverage mapping | Link source feature, actor/use case, planned screen/event, and later FR group. | 70-feature checklist; Phase 2/3 outputs. |
| 2.5.2 Proposed mockups | 22 planned distinct annotated screens and relevant states; minimum user requirement is 10. | R21 screen inventory; artwork in Phase 3. |
| 2.5.3 Backend event-response analysis | Triggers, conditions, responses, state changes, and exceptions. | R05/R08/R10/R11/R12/R14/R17/R18/R19 |
| 2.6 Functional Requirements | Feature-level, uniquely identified, testable requirements with screen/event origin and business rules, grouped by the ten modules. | Approved source plus direct decisions and selected policies; writing in Phase 4. |
| 2.7.1 Reliability | Integrity, retry/failure behavior, availability and recovery conditions. | R11/R12/R14/R18/R22 |
| 2.7.2 Usability | Role navigation, accessibility, device/browser coverage and measurable usability acceptance. | R21/R22/R23 |
| 2.7.3 Performance | Defined benchmark load and platform/AI/chat/payment timing. | R22 |
| 2.7.4 Security | Role/ownership protections, authentication outcomes, data controls and assessment baseline. | R02/R03/R19/R22 |
| 2.8.1 User Interfaces Requirements | Role navigation, shared screen conventions, validation, readable status and financial/contract confirmation. | R21 |
| 2.8.2 Software interfaces | Model/embedding service, Stripe test mode, email/private storage and scoped software dependencies. | R14/R18/R20 |
| 2.8.3 Hardware interfaces | Ordinary browser keyboard/pointer/file interaction; no special sensor/GPU interface requirement. | R20 |
| 2.8.4 Communications interfaces | HTTPS, authenticated real-time chat, provider and notification exchanges. | R18/R20 |

The SRS will not include the template's architecture, class/sequence/activity diagrams, database design, implementation, or test-result chapters. The final artifact remains a Word SRS assembled in Phase 5, with actor-wise diagrams and the planned mockups inserted at the required sections.

## 6 Clarification register closed for Phase 1

The earlier proposal to defer details to later phases was rejected by the user. Each item now has a concrete source/direct-decision or selected-policy resolution. Later phases illustrate and formalize these rules; they do not silently choose unresolved defaults. Changes are reviewed as changes to this baseline.

| ID | Topic | Resolution |
| --- | --- | --- |
| Q01 | Admin provisioning | Direct D01; R02 |
| Q02 | Dual-role accounts | Direct D02/D10; R02/R03 |
| Q03 | Top-5 and wider matched applications | Direct D03/D13; R05/R07/R08 |
| Q04 | Contract approvals | Direct D04; R09 |
| Q05 | QA override | Direct D05; R11/R13/R14 |
| Q06 | Credit amounts and event handling | Direct D06; selected accounting/cap rules R05 |
| Q07 | Verification, recovery, completion | Direct D17/D22/D28; remaining timing/limits selected R02/R04/R14 |
| Q08 | Role profiles and visibility | Direct dual-role constraints; selected R03/R19 |
| Q09 | Matching eligibility and no-match case | Selected transparent eligibility/weights R07; unavailable-score rule D26/R08 |
| Q10 | PRD core/full checklist and gate | Direct D25; selected 14-core/20-item checklist and advisory rules R06 |
| Q11 | Task permissions, work states, amendments | Direct D24/D30/D31; selected state/change rules R09/R10/R12 |
| Q12 | Funding, fee rounding and release timing | Direct D14/D16/D20; selected R11 |
| Q13 | Refund, concern, cancellation and unfreeze | Direct D19; selected proportional settlement rules R12 |
| Q14 | Scoring, risk and quality formulas | Selected R06/R07/R08/R13/R14/R15/R16, no added AI function |
| Q15 | Confidence thresholds and AI failures | Selected R14, preserving direct D26 |
| Q16 | Competency, dashboard metrics, reports | Direct D12/D28; selected formulas, badge tiers and PDF/CSV access R15/R16 |
| Q17 | Support, summaries, notification details | Direct D29; selected R17/R18 |
| Q18 | Privacy, uploads, retention and audit | Direct D27; selected R03/R19/R22 |
| Q19 | Technology and environment | Source lines preserved; interface/vendor-configuration boundary selected R20 |
| Q20 | Measurable non-functional targets | Selected reference conditions and targets R02/R19/R21/R22 |
| Q21 | Research evidence and evaluation | Direct D33 planned status; source targets retained and matching threshold selected R23 |

## 7 Material source conflicts and selected resolution

| Issue | Resolution |
| --- | --- |
| Source signup wording included Admin | Private provision only; no public Admin registration. |
| Source did not define multi-role accounts | Shared Client/Freelancer account with self-service role profiles; Admin excluded and self-application blocked. |
| Top-5 and Earn-to-Bid relation unclear | Priority invitation exemption plus personalized wider eligible feed; fixed approved credit amounts and explicit event accounting. |
| Contract module named Client approval, registry named both | Both parties approve the same effective version. Either initiates mutually approved amendments; paid history is immutable. |
| QA completion/pass/human finality wording varied | Completed QA plus Client acceptance or explicit override for normal release; original verdict retained, funds/hold gates remain. |
| Source Client-only fee preserved Freelancer payout | Direct user decision supersedes it with two 8-percent fees on the same agreed base; R11/R12 define rounding/refunds. |
| Real-time verification could imply new AI or live ranking | Rules plus expanded CAP-07; suspicious-content Admin hold; unavailable checks pending/retry. No new AI or live-ranking feature. |
| Task/milestone state lists differed | Separate state sets and permissions R10; no circular requirement that work be paid before QA can approve it. |
| Scope-creep score lacked an AI registry entry | Deterministic 0-to-10 flag calculation, not an additional AI capability. |
| Missing confidence thresholds/formulas/NFR conditions | Explicit selected R06–R22 values, labeled initial engineering decisions and targets awaiting real validation. |
| Local-model fallback referenced but not specified | Preserve provider interchangeability; do not require a second self-hosted deployment. Hosting/vendor credentials/endpoints are deployment configuration under the selected interface contracts. |
| Gathering/evaluation wording mixed completed and planned | Direct user confirmation: participant/data/evaluation activities planned; no fabricated evidence. |

## 8 Practical verification notes

Source/package inspection found no ZIP checksum errors in the scope or example DOCX. The report template has embedded-media checksum errors involving `word/media/image60.jpeg` and `word/media/image62.jpeg`; its text/styles/Chapter 2 outline were readable. Original DOCX files have not been edited. Final assembly must retain Chapter 2 formatting without blindly copying damaged media, and render the resulting Word document for visual QA. No visual-layout conclusion is claimed from XML text extraction.

The benchmark/scoring defaults are now selected, but actual empirical quality, provider access, deployed environment, and rendered SRS layout must still be demonstrated in their proper implementation/artifact stages. That future work is not presented as completed evidence.

## 9 Phase 1 checkpoint

- [x] Inspect the three source documents for scope, structure, and presentation guidance.
- [x] Account for ten modules, all 70 source features, and the complete 12-function inventory.
- [x] Record 33 direct user decisions, including the revised decision-making instruction.
- [x] Research relevant marketplace policies using official sources with citations.
- [x] Resolve every clarification topic with direct decisions or expressly labeled selected policies.
- [x] Define 22 planned mockups and preserve the minimum of 10 distinct screens.
- [x] Keep empirical studies/results explicitly planned.
- [x] Check policy references, fee reconciliation, and scope/decision consistency.
- [x] User accepts the Phase 1 baseline for continuation by requesting the next phase on 26 October 2026.
- [x] Begin SRS Phase 2 after that approval.

**Next step:** Review the separate Phase 2 actor and use case package. The baseline remains the authority unless a reviewed correction changes it. No further broad clarification questionnaire is pending.
