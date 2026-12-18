# Chapter 3: Design and Architecture

This chapter describes the design of the complete Kinetix system. It presents the conceptual architecture, the internal architecture style, the design models and the data design. The design covers all ten modules that were specified in Chapter 2.

Part of this design is already implemented. Increment 1 contains Identity and Verification, Project Scoping, Talent Matching and the AI Service Layer, together with the notifications and credit grants that these modules need. Figures mark the remaining parts with a dashed border, and tables mark them as Designed. Chapter 4 describes what has been implemented and Chapter 5 describes how it was tested.

## System Architecture Overview

### Purpose

The system architecture overview gives stakeholders a view of the whole system before its internal structure is discussed. It shows the main components, their responsibilities, the technologies used and the way in which control and data move between them.

### Main Components

The line and box diagram names the main components of Kinetix and connects those that work together. A line states only that two components have a relationship. It does not state a direction or an order.

![Line and box diagram of Kinetix](../diagrams/core/arch_1_line_box.png)

Both interfaces reach the application through Identity, Verification and Access Control, because every request needs a known account and a permitted role. Project Scoping, Talent Matching, and Contracts and Proposals form the hiring part of the life cycle. Project Workspace, QA and Validation, and Escrow and Payments form the delivery part. The AI Service Layer is connected to the five modules that need AI assistance, so no module contacts a model directly. The dashboard reads the results of payments and collaboration. Access control also applies to the delivery modules, although the diagram does not repeat those lines.

### Conceptual Architecture

The conceptual architecture adds users, services, storage and external systems. Arrows show the flow of requests and data.

![Conceptual system architecture of Kinetix](../diagrams/core/arch_2_conceptual.png)

A user opens the web application in a browser. The application sends each request to the security services, which identify the session, check the role and validate the input. Only an authorized command reaches the application services. These services read and change records in PostgreSQL inside transactions and keep uploaded files in private storage. They send the AI model service only the text that the selected function needs and accept only a structured answer that passes validation.

Stripe test mode, email delivery and Redis are part of the design and are not connected in the current increment. Emails are stored in an outbox table, and AI jobs run during the request.

### Responsibilities of the Components

Table: Responsibilities of the system components

| Component | Responsibility | Status |
| --- | --- | --- |
| Web application | Presents the screens for Clients, Freelancers and Administrators and returns clear messages. | Built for Modules 1, 2, 3 and 10 |
| Security services | Identify the session, enforce roles and ownership, validate input and limit sign-in attempts, links and AI jobs. | Built, the general request limit is designed |
| Identity and Verification | Manages accounts, profiles, mock identity, competence evidence and the Reputation Passport. | Built, except completion awards |
| Project Scoping | Turns a guided brief into an approved and screened PRD. | Built |
| Talent Matching | Ranks eligible Freelancers, explains the ranking and sends invitations. | Built |
| Contracts and Proposals | Manages credits, proposals, negotiation, contracts and amendments. | Designed, credit grants built |
| Project Workspace | Manages milestones, tasks, deliveries and project context. | Designed |
| Escrow and Payments | Keeps the simulated ledger, releases payments and handles holds and settlements. | Designed |
| QA and Validation | Checks deliveries against agreed criteria and records Client decisions. | Designed |
| Analytics and Dashboard | Calculates progress, health and reports. | Designed |
| Collaboration and Support | Provides chat, notifications, tickets, suggestions and moderation. | Designed, in-app notifications built |
| AI Service Layer and Registry | Validates, limits, retries and records every AI job for the twelve registered functions. | Built, six of twelve functions can run |
| PostgreSQL with pgvector | Stores all records, the audit history and skill vectors. | Built |
| Private file storage | Stores evidence and project files outside the public web folder. | Built for evidence |

### Communication between Components

The browser and the application communicate over HTTP requests that carry an HTTP-only session cookie. A deployed installation must use HTTPS. Inside the application, modules communicate through direct function calls in the same process. This keeps a business action and its audit record in one database transaction. The application communicates with the database through the Prisma client, and with the AI model service through HTTPS requests that contain a fixed schema.

The delivery modules will receive Stripe events through a signed callback and will use Redis for background jobs and real-time messages. These channels follow the same rule: an external message is verified first and is then passed to one application service.

### Technologies and Services

Table: Technologies, components and security mechanisms used in the system architecture

| Component | Description | Technology Used | Security Mechanism |
| --- | --- | --- | --- |
| Web application | Screens for all three roles | Next.js 15.5.29, React 19.1.0, TypeScript 5, Tailwind CSS 4, shadcn/ui | Content Security Policy, escaped output, HTTP-only and SameSite cookie |
| Application services | Business logic of the modules | Node.js 22, Next.js server actions, Zod 3.25.76 | Session, role and ownership checks on every command, validated input |
| Authentication | Accounts, sessions and links | Node.js crypto module | Salted scrypt hashes, hashed tokens, sign-in cooldown, immediate revocation |
| Database | Records, audit and vectors | PostgreSQL 17, pgvector, Prisma 6.19.3 | Parameterized queries, unique keys, append-only audit trigger |
| File storage | Evidence and project files | Private server folder | Content check, size limit, random names, authorized download |
| AI service layer | Shared access to AI functions | OpenAI-compatible interface or offline rules | Minimized input, validated output, quotas, budget and human gates |
| Admin panel | Reviews, AI configuration and audit | Next.js, React | Separate private accounts, recorded reasons and purposes |
| Payment gateway (designed) | Test funding of milestones | Stripe Connect test mode | Signed events, duplicate check, internal ledger |
| Email delivery (designed) | Account and project emails | SMTP-compatible service | Minimal content, single-use links |
| Background work (designed) | Jobs and real-time messages | Redis 7, BullMQ 5, Socket.IO 4 | Authenticated channels, bounded retries |

## Architecture Style and Pattern

### Selected Style

Kinetix uses a layered architecture inside one deployable application, which is also called a modular monolith. Each layer has one kind of responsibility, and each module has its own services and rules within these layers.

![Layered architecture with the components of Kinetix](../diagrams/core/arch_3_layers.png)

The presentation layer contains pages, components and server actions. It reads form input, finds the signed-in account and shows results. It contains no business decision. Pages also read lists for display directly through the database client. The only change that they make themselves is marking a notice as read.

The application service layer contains the control classes. A service checks rights, loads records, asks the rule layer for a decision, stores the result and writes the audit record.

The domain rule layer contains pure functions, such as the PRD gate, the ranking formula and the competency formula. These functions receive values and return values. They do not use the database or the network.

The infrastructure layer contains technical services, such as the database client, file storage, hashing and the AI provider.

### Rationale

The style was selected because it meets the quality requirements of Chapter 2 with the least operational effort.

- The main quality need of Kinetix is correct business rules, such as financial integrity (NFR-REL-01) and credit integrity (NFR-REL-02). Pure rule functions can be tested at every boundary without a database.
- Several actions must succeed or fail as a whole, for example publication with its audit record and, later, payment release. One application with one database supports this with ordinary transactions.
- The acceptance target is thirty concurrent sessions and two hundred active projects. One application can serve this load and is simple to deploy and demonstrate.
- Three developers can work on separate modules, because each module has its own service and rule files with stable function names.
- The AI provider can be replaced by changing one infrastructure component.
- Every command passes the same session, role and ownership checks in the service layer, which supports role and ownership isolation (NFR-SEC-01).

The style also has costs. All modules are deployed together, so a fault in one module can affect the others, and the parts cannot be scaled separately. Both costs are acceptable at the specified load. The separate service and rule files also keep a later division possible if the load grows.

### Alternatives Considered

Table: Architecture alternatives and reasons for the decision

| Alternative | Strength | Reason for not selecting it |
| --- | --- | --- |
| Model View Controller only | Familiar separation of screens and control | It does not say where rules and technical services belong. Controllers would collect business rules. |
| Separate API server and client | Clear network boundary and support for other clients | The scope has one web client. Two applications would repeat validation, deployment and test work. |
| Microservices | Independent scaling and deployment | Publication, contracts and escrow need shared transactions. The expected load does not justify distributed coordination. |

### Interaction among the Layers

Calls go downward only. A typical request starts in a server action, continues in one service and returns a value or a safe message. The service may call the rule layer and the infrastructure layer. The rule layer calls no other layer. A service may call another service through its public operations, for example when ScopingService asks AiService to run a function. Apart from marking a notice as read, every change of a record goes through a service.

### Deviations from the Planned Technology Baseline

Constraints CON-03 and CON-04 in Chapter 2 list a technology baseline. The current increment differs from it in the following points. Each difference is limited to one layer and can be reviewed when the related module is built.

Table: Deviations from constraints CON-03 and CON-04

| Planned technology | Current solution | Reason |
| --- | --- | --- |
| Auth.js (NextAuth) 5 | Own sessions stored in PostgreSQL | The credentials provider of Auth.js supports only token sessions. FR-004 and FR-005 require that a session can be ended immediately. |
| LangChain.js | Direct calls through the AiProvider interface | The functions built so far are single structured calls or a vector comparison. LangChain can be added inside the provider when QA evaluation needs several steps. |
| BullMQ 5 and Redis 7 | AI jobs run during the request with a limit of 120 seconds | Quotas and job states are already stored in the database. The user waits for the answer, so NFR-PER-02 is not yet met for AI actions. Background jobs will close this gap. |
| Socket.IO | Not used yet | Real-time messages belong to Module 9. |

## Design Models

Kinetix was designed with an object-oriented approach. The following models describe the same system from different views. Activity diagrams show the actions in each non-trivial use case. Class diagrams show the structure. Sequence diagrams show how objects of these classes cooperate in each use case. State diagrams show the life cycle of the objects that change through events.

Data flow diagrams are not included. The project template assigns them to the procedural approach, in which processes are separated from data. In Kinetix, the operations and the data that they change belong to the same classes, and the movement of data is already shown by the conceptual architecture and the sequence diagrams.

### Activity Diagrams

Each activity diagram is derived from one use case in Chapter 2. It shows the actions of the process and the participant that performs each action in a separate swimlane. Decisions use empty UML decision nodes, and the condition of each outgoing path is written as a guard in square brackets. The diagrams do not describe screens or navigation.

<<ACTIVITY>>

### Class Diagrams

The class model contains 55 entity classes and 20 control and provider classes. It is divided into two overviews and fifteen detailed diagrams, so that each diagram remains readable. Entity classes hold data. Control classes hold the operations that the interface may request. A minus sign marks an operation that only the class itself uses.

The notation follows UML. A filled diamond shows composition, in which the part cannot exist without the whole. A hollow diamond shows aggregation, in which the part can be handled separately. A plain line shows a simple association, and a hollow triangle shows generalization. Every association has a name, and the small triangle beside the name shows the direction in which it is read. The numbers at both ends give the multiplicity. A class that is shown by its name only is detailed in another figure. The figures list the main attributes, and the data dictionary lists every column.

The operations in the entity classes state which behaviour belongs to each object. In the current source code, records are plain database objects, and the control class in charge carries out these operations.

The first overview shows the marketplace side, from the account to the proposal. Account and Project are its two centres. Profiles, sessions and requests belong to the account, while PRD versions, rankings, invitations and proposals belong to the project. The AI classes are included because a screening must be traceable to the AI job that produced it.

![Class diagram: overview of the marketplace side](../diagrams/core/class_00_overview_marketplace.png)

The second overview shows the delivery side, which is designed and not yet built. It starts where the first one ends: a selected proposal leads to a contract. The contract milestone then connects tasks, deliveries, quality reports and escrow. Account, Project, Proposal and PrdVersion appear in both overviews because they connect the two sides.

![Class diagram: overview of the delivery side](../diagrams/core/class_00_overview_delivery.png)

EmailMessage, AiBudget and Embedding have no stored relation to another entity. They are therefore left out of the overviews and appear in the detailed figures.

### Class Diagram: Account and access

The Account class is the root of Module 1. It owns its profiles, sessions, links and login history by composition, because none of them has a meaning without the account. The two role profiles are optional, which allows one person to hold one or both marketplace roles with a single identity.

![Class diagram: account and access](../diagrams/core/class_01_account.png)

Table: Discussion of the classes: account and access

| Class | Status | Discussion | Relationships and multiplicity |
| --- | --- | --- | --- |
| Account | Built | One person's shared identity for both marketplace roles. It holds the credentials, the email confirmation, the identity status and the enforcement status. Admin accounts are created separately and never hold a marketplace role. | Has 0..1 ClientProfile (composition); has 0..1 FreelancerProfile (composition); opens 0..* Session (composition); receives 0..* AccountToken (composition); records 0..* LoginEvent (composition); its other relations are shown in the two overviews and in the figures of the related modules. |
| ClientProfile | Built | The data that a person needs to act as a Client. The role becomes active when the profile is first completed. It is separate from Account because not every person is a Client. | Belongs to 1 Account (composition). |
| FreelancerProfile | Built | The skills, categories, availability and minimum budget of a Freelancer. Eligibility and matching read this class. The role becomes active when the profile is first completed. | Belongs to 1 Account (composition); controlled by ProfileService. |
| Session | Built | One signed-in browser. It ends after 30 idle minutes, after 24 hours, at sign-out or after a password reset. Only the hash of its token is stored. | Opened by 1 Account (composition). |
| AccountToken | Built | A single-use link for email confirmation, password reset or email change. An account receives at most three links of any purpose in 15 minutes. A password reset also cancels a pending email change. | Belongs to 1 Account (composition). |
| LoginEvent | Built | One sign-in attempt, kept as login history. Five failures within the last 15 minutes lock sign-in for 15 minutes. | Recorded for 1 Account (composition). |

### Class Diagram: Verification, awards and credits

These classes record how an account earns trust. Identity requests, evidence, certificates and credit events are linked to the account by simple associations, because each is an independent historical record that remains after the account changes. The completion certificate is linked to the contract whose completion it proves.

![Class diagram: verification, awards and credits](../diagrams/core/class_02_verification.png)

Table: Discussion of the classes: verification, awards and credits

| Class | Status | Discussion | Relationships and multiplicity |
| --- | --- | --- | --- |
| IdentityRequest | Built | A request to approve a mock identity, with the Admin's decision and reason. It stores a synthetic reference and never a real identity document. | Submitted by 1 Account. |
| CompetenceEvidence | Built | An uploaded certificate with its issuer, dates and review result. It adds to the competency points only while it is approved and unexpired. | Uploaded by 1 Account; controlled by VerificationService. |
| CompletionCertificate | Designed | Proof that one project was accepted, paid and completed in full. It is issued once for a contract and keeps the original QA score, even when the Client overrode the verdict. | Earned by 1 Account; proves the completion of 1 Contract. |
| CreditEvent | Built | One grant, reservation, charge, release or refund of proposal credits. The balance is the sum of these events, and the unique event key prevents a repeated entry. | Held by 1 Account; caused by 0..1 Proposal; controlled by CreditService. |
| Notification | Built | An in-app message to one account about an event. It is stored in the same transaction as the event. | Belongs to 1 Account. |

### Class Diagram: Project scoping

A project is composed of numbered PRD versions, and each version is composed of its milestones. A PRD version or a milestone has no meaning outside its project. Screenings are associated with the version that they checked. The same Screening class also serves proposal versions, so each record uses exactly one of the two links. The link to a proposal version is designed.

![Class diagram: project scoping](../diagrams/core/class_03_scoping.png)

Table: Discussion of the classes: project scoping

| Class | Status | Discussion | Relationships and multiplicity |
| --- | --- | --- | --- |
| Project | Built | A Client's project from the first brief to its closure. It keeps the brief that can still be edited, while every generated PRD is stored as a separate version. | Owned by 1 Account; contains 0..* PrdVersion (composition); is ranked in 0..* MatchRun; offers 0..* Invitation; attracts 0..* Proposal; is governed by 0..* Contract. |
| PrdVersion | Built | One numbered version of the Product Requirements Document with its scope indicators and approval. Its content never changes after generation, and only its status moves forward. An older version cannot be published after a newer one. | Contained in 1 Project (composition); plans 0..20 Milestone (composition); is checked by 0..* Screening; is compared with 0..* CategoryRate; is the basis of 0..* MatchRun; is locked by 0..* ContractVersion; controlled by ScopingService. |
| Milestone | Built | A planned part of the project with an amount, a date and acceptance criteria. It is stored inside the PRD version. A draft may still lack milestones, but the PRD gate requires at least one. | Planned in 1 PrdVersion (composition). |
| Screening | Built | The result of one fraud-risk check of a PRD version or a proposal version. The content is published only when the result is clear or an Admin accepts it with a reason. | Checks 0..1 PrdVersion; checks 0..1 ProposalVersion; produced by 1 AiCall. |
| CategoryRate | Built | A seeded prototype price for one work category. The budget rating compares a budget with the median of these prices, so no stored link to a PRD version is needed. | Compared with 0..* PrdVersion. |

### Class Diagram: Talent matching

A match run stores one ranking for one published PRD version and is composed of its results. Results are never recalculated in place, so the Client can see why a person was recommended at that time. Invitations are kept apart from results because a person is invited only once for a project, while rankings can be repeated. A project sends at most five priority invitations in total.

![Class diagram: talent matching](../diagrams/core/class_04_matching.png)

Table: Discussion of the classes: talent matching

| Class | Status | Discussion | Relationships and multiplicity |
| --- | --- | --- | --- |
| MatchRun | Built | One stored ranking of Freelancers for a published PRD version. The Client must confirm a ranking with low confidence before its priority invitations are sent. | Ranks candidates for 1 Project; based on 1 PrdVersion; lists 0..* MatchResult (composition); controlled by MatchingService. |
| MatchResult | Built | One ranked Freelancer with the score components, the explanation and the Client's decision. The decision is feedback and does not hire the Freelancer. | Listed in 1 MatchRun (composition); describes 1 Account. |
| Invitation | Built | Permission for one Freelancer to propose to one project. A project sends at most five priority invitations, and these cost no credit. | Offered for 1 Project; sent to 1 Account. |

### Class Diagram: Proposals and negotiation

One proposal per Freelancer and project is composed of its versions and counter-offers. Credit events refer to the proposal that caused them, which lets the system charge and refund each proposal at most once. A selected proposal leads to at most one contract.

![Class diagram: proposals and negotiation](../diagrams/core/class_05_proposal.png)

Table: Discussion of the classes: proposals and negotiation

| Class | Status | Discussion | Relationships and multiplicity |
| --- | --- | --- | --- |
| Proposal | Designed | A Freelancer's single application to a project. It keeps the current status and the credit treatment, while the offered terms are stored in its versions. | Written by 1 Account; addressed to 1 Project; contains 1..* ProposalVersion (composition); negotiates 0..* CounterOffer (composition); causes 0..* CreditEvent; leads to 0..1 Contract; controlled by ProposalService. |
| ProposalVersion | Designed | One version of the offered approach, amount, date and revision rounds, with its CAP-04 score. The previous valid version stays visible while an edited version is checked. | Is checked by 0..* Screening; contained in 1 Proposal (composition). |
| CounterOffer | Designed | Changed terms that the Client or the Freelancer proposes during negotiation. The other party accepts or declines them. | Changes the terms of 1 Proposal (composition). |

### Class Diagram: Contracts and amendments

A contract is composed of versions, and a version of at most two acknowledgments, one for each party. The contract also owns the milestones that will be delivered and paid. Every version refers to the locked PRD version on which it is based.

![Class diagram: contracts and amendments](../diagrams/core/class_06_contract.png)

Table: Discussion of the classes: contracts and amendments

| Class | Status | Discussion | Relationships and multiplicity |
| --- | --- | --- | --- |
| Contract | Designed | The agreement between one Client and one Freelancer for a whole project. A project has at most one contract that is not cancelled. The contract becomes active when both parties acknowledge its first version. | Results from 1 Proposal; governs 1 Project; contains 1..* ContractVersion (composition); schedules 1..* ContractMilestone (composition); is disputed in 0..* Concern; is proven by 0..1 CompletionCertificate; is measured by 0..* MetricSnapshot; hosts 0..* ChatMessage (composition); is summarized in 0..* ThreadSummary; controlled by ContractService. |
| ContractVersion | Designed | The initial terms or an amendment. A version takes effect only when both parties acknowledge exactly this text, and until then the earlier version stays in force. | Contained in 1 Contract (composition); is accepted by 0..2 Acknowledgment (composition); locks 1 PrdVersion. |
| Acknowledgment | Designed | One party's acceptance of one exact contract version. Two acknowledgments, one from each role, make the version effective. | Accepts 1 ContractVersion (composition). |

### Class Diagram: Project workspace

The milestone groups its tasks by aggregation, because a task can be edited, moved and reported on its own, whereas deliveries belong to the milestone by composition. Files are aggregated by a delivery or by a chat message. Each file has exactly one of these parents.

![Class diagram: project workspace](../diagrams/core/class_07_workspace.png)

Table: Discussion of the classes: project workspace

| Class | Status | Discussion | Relationships and multiplicity |
| --- | --- | --- | --- |
| ContractMilestone | Designed | The agreed milestone that is funded, delivered, checked and paid. It becomes a separate record when the contract is signed, because each milestone has its own funds and state. | Scheduled in 1 Contract (composition); groups 0..* Task (aggregation); receives 0..* Submission (composition); is funded by 0..1 EscrowAllocation. |
| Task | Designed | A unit of work inside a milestone, shown on the six-column board. Editing a task cannot change the agreed amount, date or acceptance criteria. | Grouped under 1 ContractMilestone (aggregation); logs 0..* TaskChange (composition); controlled by WorkspaceService. |
| TaskChange | Designed | One recorded edit or movement of a task with the previous value. It lets both parties see how the work developed. | Logged for 1 Task (composition). |
| Submission | Designed | One formal delivery for a milestone, with a note and at most 20 files. Each new delivery receives the next version number. | Belongs to 1 ContractMilestone (composition); collects 1..20 ProjectFile (aggregation); is evaluated in 0..1 QaReport; is decided by 0..1 DeliveryDecision. |
| ProjectFile | Designed | A private file that belongs to one delivery or one chat message. Only the project parties and an authorized Admin can open it. | Collected in 0..1 Submission (aggregation); attached to 0..1 ChatMessage (aggregation). |

### Class Diagram: Escrow and payments

An escrow allocation belongs to one milestone and is composed of ledger entries that are never edited. A verified provider event creates it and at most one settlement closes it. Concerns are linked to the contract, because a concern freezes the whole project rather than one milestone.

![Class diagram: escrow and payments](../diagrams/core/class_08_payment.png)

Table: Discussion of the classes: escrow and payments

| Class | Status | Discussion | Relationships and multiplicity |
| --- | --- | --- | --- |
| EscrowAllocation | Designed | The simulated funds reserved for one milestone. Its state shows whether the funds are available, held, released or settled. | Funds 1 ContractMilestone; is recorded in 1..* LedgerEntry (composition); confirmed by 1 ProviderEvent; is billed by 0..* Invoice; is closed by 0..1 Settlement; controlled by PaymentService. |
| LedgerEntry | Designed | One movement of simulated money. Entries are added and never edited, so the balance can always be recalculated. | Records a movement of 1 EscrowAllocation (composition). |
| ProviderEvent | Designed | One verified notification from Stripe test mode. Its unique identifier stops a repeated notification from funding a milestone twice. | Confirms 0..1 EscrowAllocation. |
| Invoice | Designed | One party's record of a funding or settlement, with the base amount, the fee and the net amount. | Bills 1 EscrowAllocation. |
| Concern | Designed | A problem or a cancellation request raised by one party. It freezes all unsettled funds of the project until an Admin records an outcome. | Raised against 1 Contract; raised by 1 Account. |
| Settlement | Designed | The Admin's final division of held funds between Freelancer, Client and platform. It records the earned base and the reason. | Closes 1 EscrowAllocation. |

### Class Diagram: Quality assurance and analytics

Each delivery has at most one original quality report and one Client decision. Keeping them in separate classes preserves the original verdict when the Client overrides it. Metric snapshots and exports are independent records used by the dashboards.

![Class diagram: quality assurance and analytics](../diagrams/core/class_09_quality_analytics.png)

Table: Discussion of the classes: quality assurance and analytics

| Class | Status | Discussion | Relationships and multiplicity |
| --- | --- | --- | --- |
| QaReport | Designed | The original evaluation of one delivery with its score, verdict and confidence. It is never changed, even when the Client overrides the verdict. | Evaluates 1 Submission; contains 1..* CriterionResult (composition); controlled by QaService. |
| CriterionResult | Designed | The finding for one acceptance criterion, with the evidence and the missing part. A failed mandatory criterion prevents a pass at any score. | Contained in 1 QaReport (composition). |
| DeliveryDecision | Designed | The Client's decision on one delivery: a revision request, an acceptance or an acceptance by override. A revision request and an override need a reason. | Decides on 1 Submission. |
| MetricSnapshot | Designed | The progress and health of one project at one time. Earlier snapshots are kept, so an amendment does not rewrite the history. | Measures 1 Contract; controlled by DashboardService. |
| ReportExport | Designed | The record of one PDF or CSV export with its filter and number of rows. An export contains at most 5,000 rows. | Requested by 1 Account. |

### Class Diagram: Collaboration and support

Chat messages belong to the contract whose parties may read them. Summaries are associated with the contract and never replace the messages. Tickets, suggestions, votes and content reports belong to the account that created them.

![Class diagram: collaboration and support](../diagrams/core/class_10_collaboration.png)

Table: Discussion of the classes: collaboration and support

| Class | Status | Discussion | Relationships and multiplicity |
| --- | --- | --- | --- |
| ChatMessage | Designed | One message in the private thread of a contract. System messages are marked by their kind and do not count towards a summary. | Attaches 0..* ProjectFile (aggregation); sent in 1 Contract (composition); sent by 1 Account; controlled by CollaborationService. |
| ThreadSummary | Designed | A CAP-09 summary of the messages of a contract. A summary with low confidence is shown only after one party approves it, and the original messages are always kept. | Summarizes 1 Contract. |
| SupportTicket | Designed | A private request for help with its category, priority and state. A ticket can be reopened for seven days. A later request refers to the earlier ticket. | Opened by 1 Account; contains 0..* TicketReply (composition); controlled by SupportService. |
| TicketReply | Designed | One message in a ticket, written by the owner or an Admin. | Written by 1 Account; contained in 1 SupportTicket (composition). |
| Suggestion | Designed | A feature or policy idea that other users can vote for. An Admin sets its status. | Posted by 1 Account; collects 0..* Vote (composition). |
| Vote | Designed | The single vote of one account for one suggestion, independent of the role in use. | Cast by 1 Account; collected in 1 Suggestion (composition). |
| ContentReport | Designed | A report of abusive content with the moderation outcome. A report alone never changes an account. | Filed by 1 Account. |

### Class Diagram: AI service layer and audit

All AI work passes through AiService. It depends only on the general class AiProvider, which has two specializations: RemoteAiProvider calls an OpenAI-compatible service and OfflineAiProvider applies rules when no key is configured. Every job is stored as an AiCall that names the function, configuration and provider that were used.

![Class diagram: AI service layer and audit](../diagrams/core/class_11_ai.png)

Table: Discussion of the classes: AI service layer and audit

| Class | Status | Discussion | Relationships and multiplicity |
| --- | --- | --- | --- |
| AiService | Built | The only route to an AI model. It validates input and output, reuses cached answers, applies the limits, retries and records every job. | Calls AiProvider; records 0..* AiCall; respects 1 AiBudget; caches 0..* Embedding; its other relations are shown in the two overviews and in the figures of the related modules. |
| AiProvider | Built | The general model and embedding provider. AiService knows only this class, so the provider can be replaced. | Is the general class of RemoteAiProvider; is the general class of OfflineAiProvider; called by AiService. |
| RemoteAiProvider | Built | The provider that calls the configured OpenAI-compatible service. | Is a specialization of AiProvider. |
| OfflineAiProvider | Built | The rule-based provider that is used when no AI key is configured. | Is a specialization of AiProvider. |
| AiFunction | Built | One of the twelve registered AI functions with its threshold, model and required human action. Six of them can run in the current increment. | Is configured by 1..* AiConfigVersion (composition); is run as 0..* AiCall. |
| AiConfigVersion | Built | One saved configuration of an AI function with the reason for the change. Earlier versions are kept, so an old result can be traced to its settings. | Configures 1 AiFunction (composition). |
| AiCall | Built | The record of one AI job: function, configuration, provider, attempts, result, confidence, tokens and cost. A cached answer is recorded as a separate call. | Started by 1 Account; runs 1 AiFunction; produces 0..* Screening; recorded for AiService. |
| AiBudget | Built | The shared token limit for one calendar month. It is a single record, and no new AI job starts when the limit is reached. | Limits AiService. |
| Embedding | Built | A cached vector for one text and one model. The same skill or profile text is therefore sent to the embedding service only once. | Cached by AiService. |
| AuditService | Built | Adds audit records and returns them to an Admin who states a purpose. | Appends 0..* AuditEvent. |
| AuditEvent | Built | One record of a critical action with actor, target, outcome and reason. A database trigger rejects every change or deletion. | Caused by 0..1 Account; added by AuditService. |

### Class Diagram: Control classes of Modules 1 to 3

Control classes hold the operations that the interface may request. Each one checks the rights of the account, applies the rules and changes entities in one transaction. The figure links each control class to the main entity that it controls. ScopingService and MatchingService use the shared AI service.

![Class diagram: control classes of Modules 1 to 3](../diagrams/core/class_12_control_marketplace.png)

Table: Discussion of the classes: control classes of Modules 1 to 3

| Class | Status | Discussion | Relationships and multiplicity |
| --- | --- | --- | --- |
| AccountService | Built | Controls registration, confirmation, sign-in, sessions, links, role switching and Admin enforcement. | Controls 0..* Account. |
| ProfileService | Built | Validates both role profiles and activates a role when its profile is first completed. | Controls 0..* FreelancerProfile. |
| VerificationService | Built | Controls identity requests, evidence files, evidence decisions and the Reputation Passport. awardCompletion is designed and not yet built. | Controls 0..* CompetenceEvidence. |
| ScopingService | Built | Turns a brief into a PRD version and controls its approval, screening and publication. It refuses to publish a version when a newer one is already published. | Uses AiService; controls 0..* PrdVersion. |
| MatchingService | Built | Ranks eligible Freelancers, records the Client's decisions and sends invitations. It limits priority invitations to five for each project. | Uses AiService; controls 0..* MatchRun. |

### Class Diagram: Control classes of Module 4

These classes control credits, proposals and contracts. Only the credit grants are built in the current increment. ProposalService and ContractService ask the shared AI service for the proposal score and the contract draft, but a person makes every decision.

![Class diagram: control classes of Module 4](../diagrams/core/class_13_control_contract.png)

Table: Discussion of the classes: control classes of Module 4

| Class | Status | Discussion | Relationships and multiplicity |
| --- | --- | --- | --- |
| CreditService | Built | Applies the Earn-to-Bid rules once for each event. Grants are built. Reservation, charge, release and refund are designed. | Controls 0..* CreditEvent. |
| ProposalService | Designed | Controls the submission, checking, negotiation, withdrawal and selection of proposals. | Uses AiService; controls 0..* Proposal. |
| ContractService | Designed | Controls contract drafts, acknowledgments, amendments and cancellation requests. | Uses AiService; controls 0..* Contract. |

### Class Diagram: Control classes of Modules 5 to 7

These classes control the work after hiring. PaymentService is the only class that moves simulated funds, which keeps all release rules in one place. QaService uses the shared AI service to evaluate a delivery.

![Class diagram: control classes of Modules 5 to 7](../diagrams/core/class_14_control_delivery.png)

Table: Discussion of the classes: control classes of Modules 5 to 7

| Class | Status | Discussion | Relationships and multiplicity |
| --- | --- | --- | --- |
| WorkspaceService | Designed | Controls tasks and formal deliveries and returns the project context to its parties. | Controls 0..* Task. |
| PaymentService | Designed | Controls funding, release, holds and settlement. It is the only class that moves simulated funds. | Controls 0..* EscrowAllocation. |
| QaService | Designed | Starts the evaluation of a delivery and records the Client's decision on it. | Uses AiService; controls 0..* QaReport. |

### Class Diagram: Control classes of Modules 8 and 9

These classes serve dashboards, communication and support. NotificationService is already built, because the first modules need it. EmailMessage is detailed here because it has no relation to another entity.

![Class diagram: control classes of Modules 8 and 9](../diagrams/core/class_15_control_support.png)

Table: Discussion of the classes: control classes of Modules 8 and 9

| Class | Status | Discussion | Relationships and multiplicity |
| --- | --- | --- | --- |
| DashboardService | Designed | Calculates progress and health and creates the exports that an account may receive. | Controls 0..* MetricSnapshot. |
| CollaborationService | Designed | Controls the project chat and its summaries. | Uses AiService; controls 0..* ChatMessage. |
| SupportService | Designed | Controls tickets, suggestions, votes and the moderation of reported content. | Uses AiService; controls 0..* SupportTicket. |
| NotificationService | Built | Stores in-app notices and queued emails for all modules. deliver is designed and not yet built. | Queues 0..* EmailMessage. |
| EmailMessage | Built | An email that waits for delivery. It is addressed to a text address and not to an account, because some messages go to a new address that is not confirmed yet. | Queued by NotificationService. |

### Sequence Diagrams

Each sequence diagram shows one use case in terms of the classes above. Every participant is an actor, an interface or a class from the class diagrams, and every message to a class is an operation that the class declares.

<<SEQUENCE>>

### State Transition Diagrams

A state diagram is useful for an object whose permitted actions depend on earlier events. Twelve objects in Kinetix meet this condition. Objects that are only created and read, such as an audit event or a ledger entry, have no state diagram. Project and Contract have none either, because their status only follows the state of their versions and milestones. Account, IdentityRequest, CompetenceEvidence, PrdVersion and AiCall are built. The other seven objects are designed, and the name in the corner of their figures says so. Each transition is labelled with its event and, where needed, with a guard condition in square brackets.

### State Diagram: Account

An account needs a state model because confirmation, the sign-in cooldown, Admin enforcement and closure all decide what its owner may do.

![State transition diagram of Account](../diagrams/core/state_01_account.png)

A registration creates an unconfirmed account. A valid confirmation link makes it active. Five failed sign-ins within the last 15 minutes lock sign-in for 15 minutes without changing any marketplace record. Only an Administrator can restrict, suspend or restore an account, and every such decision needs a reason. Closure waits until no contract or hold remains. In the database, Unconfirmed is an empty emailConfirmedAt value and Locked is a future lockedUntil value, so both can be checked together with the stored account status. Closure is designed and not yet built.

### State Diagram: Identity Request

A mock identity request controls access to publishing and matching, so its decision must happen once and stay traceable.

![State transition diagram of Identity Request](../diagrams/core/state_02_identity_request.png)

A request starts as Pending and an Administrator approves or rejects it with a reason. Both results are final for that request. A rejected user submits a new request, which starts its own life cycle and keeps the earlier decision in the history.

### State Diagram: Competence Evidence

Evidence adds to the competency score only during part of its life, so its validity has to be modelled over time.

![State transition diagram of Competence Evidence](../diagrams/core/state_03_competence_evidence.png)

Accepted files wait as Pending. Approved evidence contributes to the score until an Administrator revokes it or its expiry date passes. The Expired state is calculated from the expiry date whenever the score is read, so no scheduled job is needed to remove the contribution.

### State Diagram: PRD Version

The PRD version is the central object of Module 2. It passes a checklist gate, Client approval and risk screening before other users can see it.

![State transition diagram of PRD Version](../diagrams/core/state_04_prd_version.png)

The Client approves an exact draft, which then waits for screening. A clear result publishes it. A suspicious or uncertain result is held for an Administrator. When the screening service is unavailable the version waits for a retry and is never published by default. Publishing a newer version supersedes the previous one, so a project has at most one published version. The reverse is refused: an older version, even one that an Administrator accepts late, is not published when a newer version is already published.

### State Diagram: AI Call

An AI job can retry, time out or return an uncertain answer, and later steps depend on which of these happened.

![State transition diagram of AI Call](../diagrams/core/state_05_ai_call.png)

A job runs after the quota and budget checks. A temporary error or an unusable answer causes another attempt, up to three attempts and 120 seconds. A valid answer is Completed or needs human review, depending on its confidence. A permanent error ends the job at once. A failed job returns no answer, so the calling service cannot continue as if it had one.

### State Diagram: Proposal

A proposal moves through checks, negotiation and selection, and each step has different effects on credits and visibility.

![State transition diagram of Proposal](../diagrams/core/state_06_proposal.png)

A submitted proposal stays hidden until risk screening and scoring return valid results. The parties can then exchange counter-offers. Selection moves one proposal to Accepted, and selecting another before both parties sign returns it to Submitted. A change to the published PRD asks the Freelancer for a revised version at no extra credit. A Freelancer can withdraw a proposal at any point before a contract is signed, and the figure shows the usual case. A withdrawn proposal can be reactivated before a contract exists. It passes the checks again and costs no second credit.

### State Diagram: Contract Version

Terms may take effect only when both parties accept the same text, so each version needs its own life cycle.

![State transition diagram of Contract Version](../diagrams/core/state_07_contract_version.png)

The first acknowledgment makes a version partly acknowledged and the second makes it effective. Any change to the text voids the version and its acknowledgments and creates a new draft. The policy requires mutual acknowledgment and the voiding of replaced drafts but names no states, so the state names are design decisions. An amendment follows the same path and supersedes the earlier terms only when it becomes effective.

### State Diagram: Contract Milestone

The milestone connects work, quality assurance and payment. Its state decides which action is permitted next.

![State transition diagram of Contract Milestone](../diagrams/core/state_08_contract_milestone.png)

Funding starts the work. A delivery is checked before the Client decides, and the Client can request a revision within the agreed allowance. Approval alone does not mean payment: the milestone becomes Paid only after the simulated release is committed. The composite state Funded work shows that an Administrator can settle held funds from any of its inner states. Settled and Cancelled are not successful completions.

### State Diagram: Task

Tasks appear on a six-column board, and each column change has a defined authority.

![State transition diagram of Task](../diagrams/core/state_09_task.png)

The hired Freelancer starts and submits work. The system moves a task to quality review after a formal delivery. A recorded finding returns it to progress, Client acceptance approves it, and the milestone payment completes it.

### State Diagram: Escrow Allocation

Simulated money must move exactly once, so every possible end of an allocation has to be explicit.

![State transition diagram of Escrow Allocation](../diagrams/core/state_10_escrow_allocation.png)

An allocation exists only after a verified test payment. The normal path releases it when the last gate is met. A concern holds it, after which it can return to the normal path or be settled finally by an Administrator. Released and Settled are final, which prevents a second payment. A settlement may return all, part or none of the funds to the Client, so a full refund is also Settled. The policy describes these rules without naming the states, and the names were chosen in this design.

### State Diagram: Concern

A concern freezes all unsettled funds of a project, so the system has to know when it is resolved.

![State transition diagram of Concern](../diagrams/core/state_11_concern.png)

A concern opens immediately and freezes the escrow. An Administrator reviews the records for a logged purpose and records the outcome. The outcome and the time of resolution are stored with the concern. The freeze is lifted separately and only when every concern that requires it is resolved. The policy distinguishes only resolved and unresolved concerns. UnderReview was added so that both parties can see that the review has started.

### State Diagram: Support Ticket

A ticket waits for different people at different times, and its state shows who must act.

![State transition diagram of Support Ticket](../diagrams/core/state_12_support_ticket.png)

An Administrator confirms the suggested category and priority before work starts. The ticket can wait for the user and return to progress. A resolved ticket can be reopened within seven days and is closed afterwards. A later problem needs a new ticket, which refers to the earlier one.

## Data Design

### Transformation of Information into Data Structures

The information domain of Kinetix is stored in a relational database. Each entity class except Milestone becomes one table, and each attribute becomes one column. An association becomes a foreign key in the table on its many side, or in the dependent table when both sides are single. Three kinds of links are stored without a foreign key constraint: the actor of an audit event, the PRD version of a match run and the AI job behind a result. They must stay readable as history. The following decisions complete this mapping.

- The brief and its milestones are stored as one JSON value inside the project and inside every PRD version. A PRD version is approved as a whole, so a complete copy protects the approved text from later edits. After a contract is signed, its milestones become separate records because they are funded and paid one by one.
- Lists of short terms, such as skills and categories, are stored as PostgreSQL arrays.
- Amounts in tables are stored as decimal numbers with two decimal places. Amounts inside the brief are JSON numbers that are rounded to two decimal places and compared in paisa. Only scores and confidence values use floating-point columns.
- Times are stored in UTC and are shown in the timezone of the account.
- History is added and not overwritten. New PRD versions, match runs, AI configurations, credit events and audit events are new rows.
- The credit balance is the sum of the credit events, so the balance and its history cannot disagree.

### Processing and Protection of Data

Every critical change runs in a database transaction together with its audit record. Conditional updates and unique keys stop an action from taking effect twice, for example when two browser tabs approve the same version. A partial unique index permits only one published PRD version for each project. A database trigger rejects every attempt to change or delete an audit event. Passwords and links are stored only as hashes, and uploaded files are stored under random names.

### Data Storage Items

Table: Data storage items

| Storage item | Content | Technology | Status |
| --- | --- | --- | --- |
| Main database | 24 tables for accounts, projects, matching, AI records and audit | PostgreSQL 17 | Built |
| Vector data | Cached skill and profile vectors in the Embedding table | pgvector extension | Built |
| Evidence files | PDF, PNG and JPEG credentials up to 10 MB | Private server folder | Built |
| Email outbox | Queued messages in the EmailMessage table | PostgreSQL 17 | Built, delivery designed |
| Delivery tables | Proposals, contracts, workspace, payments, QA and support | PostgreSQL 17 | Designed |
| Project files | Deliveries and chat files up to 50 MB each | Private storage | Designed |
| Job and message data | Short-lived background jobs and real-time events | Redis 7 | Designed |

### Entity Relationship Diagrams

The entity relationship diagrams show the tables, their primary keys and their foreign keys. The model is divided into four parts. Attributes are listed in the data dictionary. An identifier marked REF is stored for traceability without a database constraint. The identifiers of AI jobs and of deciding Admins are listed without a line, which keeps the figures readable. A key marked FK* will be added to an existing table when the related module is built.

The first part contains the account with the records that belong to it, together with the AI registry and the independent reference tables. A profile uses the account identifier as its own primary key, which guarantees at most one profile of each kind. EmailMessage, AiBudget, Embedding and CategoryRate have no foreign key.

![Entity relationship diagram: identity, AI and audit](../diagrams/core/erd_1_identity_ai.png)

The second part follows a project from its PRD versions to rankings, invitations and proposals. Milestone has no table of its own at this stage because it is part of the stored brief. A screening refers to a PRD version today. When Module 4 is built, this key becomes optional and a screening refers either to a PRD version or to a proposal version. A project can have several contract records, because a voided draft is kept as a cancelled contract.

![Entity relationship diagram: scoping, matching and proposals](../diagrams/core/erd_2_scoping_matching.png)

The third part starts at the contract. The milestone table connects tasks and deliveries with the escrow allocation. Quality reports, decisions and settlements are separate tables, so an original result or payment is never overwritten.

![Entity relationship diagram: contract, delivery, quality and payment](../diagrams/core/erd_3_contract_delivery.png)

The fourth part contains communication and support. Chat messages and summaries belong to a contract. Tickets, replies, suggestions, votes, content reports and concerns belong to an account.

![Entity relationship diagram: collaboration and support](../diagrams/core/erd_4_support.png)

### Data Dictionary

The data dictionary describes every entity. For built entities, the columns, types and constraints are taken from the database schema of the source code. For designed entities, they state the planned structure. Required means that a value must be present. PK is a primary key, FK is a foreign key and REF is a stored identifier without a database constraint. FK* is a foreign key that will be added to an existing table. Float is used for scores, and Decimal(14,2) is used for money.

### Data Dictionary: Module 1 Identity and Verification

Account: One person's shared identity for both marketplace roles. The table is part of the current database.

Table: Data dictionary of Account

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| email | String | None | Required; unique; normalized to lower case | Sign-in and contact address |
| emailConfirmedAt | DateTime | None | Optional | Confirmation time, empty until confirmed |
| displayName | String | None | Required; 1 to 80 characters | Name shown to others |
| timezone | String | None | Required; default "Asia/Karachi" | Zone used to show dates |
| passwordHash | String | None | Required | Salted scrypt hash |
| status | AccountStatus | None | Required; default Active; one of: Active, Restricted, Suspended | Current state |
| identityStatus | IdentityStatus | None | Required; default None; one of: None, Pending, Approved, Rejected | Mock identity result |
| isAdmin | Boolean | None | Required; default false; never set by registration | Marks a privately provisioned Admin |
| activeRole | Role | None | Optional; one of: Client, Freelancer | Role view in use |
| passwordSetAt | DateTime | None | Required | Time of the last password change |
| lockedUntil | DateTime | None | Optional | End of the sign-in cooldown |
| createdAt | DateTime | None | Required | Time of creation in UTC |

ClientProfile: The data that a person needs to act as a Client. The table is part of the current database.

Table: Data dictionary of ClientProfile

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| accountId | String | PK, FK | Required | Related account |
| classification | String | None | Required; default "Individual" | Individual or Organization |
| organizationName | String | None | Optional | Organization of the Client |
| activatedAt | DateTime | None | Optional | Time the role became active |

FreelancerProfile: The skills, categories, availability and minimum budget of a Freelancer. The table is part of the current database.

Table: Data dictionary of FreelancerProfile

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| accountId | String | PK, FK | Required | Related account |
| headline | String | None | Required; default "" | Professional headline |
| description | String | None | Required; default "" | Longer explanation |
| skills | String[] | None | Required; 1 to 30 items | Skill terms |
| categories | String[] | None | Required | Supported work categories |
| availability | Availability | None | Required; default Available; one of: Available, Limited, Unavailable | Readiness for work |
| minBudget | Decimal(14,2) | None | Optional; zero or more | Lowest acceptable budget in PKR |
| portfolioUrl | String | None | Optional; https only | Public portfolio link |
| activatedAt | DateTime | None | Optional | Time the role became active |

Session: One signed-in browser. The table is part of the current database.

Table: Data dictionary of Session

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| tokenHash | String | PK | Required | SHA-256 of the secret token |
| accountId | String | FK to Account | Required | Related account |
| createdAt | DateTime | None | Required | Time of creation in UTC |
| lastSeenAt | DateTime | None | Required | Last activity, used for the idle limit |
| revokedAt | DateTime | None | Optional | Time the session was ended |

AccountToken: A single-use link for email confirmation, password reset or email change. The table is part of the current database.

Table: Data dictionary of AccountToken

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| tokenHash | String | PK | Required | SHA-256 of the secret token |
| accountId | String | FK to Account | Required | Related account |
| purpose | TokenPurpose | None | Required; one of: ConfirmEmail, ResetPassword, ChangeEmail | Action the link permits |
| newEmail | String | None | Optional | Requested new address |
| expiresAt | DateTime | None | Required | End of validity |
| usedAt | DateTime | None | Optional | Time of use or replacement |
| createdAt | DateTime | None | Required | Time of creation in UTC |

LoginEvent: One sign-in attempt, kept as login history. The table is part of the current database.

Table: Data dictionary of LoginEvent

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| accountId | String | FK to Account | Required | Related account |
| success | Boolean | None | Required | Whether sign-in succeeded |
| at | DateTime | None | Required | Time of the event in UTC |

IdentityRequest: A request to approve a mock identity, with the Admin's decision and reason. The table is part of the current database.

Table: Data dictionary of IdentityRequest

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| accountId | String | FK to Account | Required | Related account |
| reference | String | None | Required; MOCK- pattern | Supplied or issued reference |
| status | IdentityStatus | None | Required; default Pending; one of: None, Pending, Approved, Rejected | Current state |
| reason | String | None | Optional | Recorded explanation |
| decidedById | String | REF | Optional | Deciding Admin |
| decidedAt | DateTime | None | Optional | Decision time |
| createdAt | DateTime | None | Required | Time of creation in UTC |

CompetenceEvidence: An uploaded certificate with its issuer, dates and review result. The table is part of the current database.

Table: Data dictionary of CompetenceEvidence

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| accountId | String | FK to Account | Required | Related account |
| title | String | None | Required | Short name |
| issuer | String | None | Required | Organization that issued the credential |
| skills | String[] | None | Required | Skill terms |
| issueDate | Date | None | Required | Date of issue |
| expiryDate | Date | None | Optional; not before issueDate | Date the credential ends |
| reference | String | None | Optional | Supplied or issued reference |
| issuerScore | String | None | Optional | Score stated by the issuer |
| fileName | String | None | Required | Cleaned original name |
| fileMime | String | None | Required | Type found from the content |
| fileSize | Integer | None | Required; at most 10 MB | Size in bytes |
| storageKey | String | None | Required; unique | Random private storage name |
| status | EvidenceStatus | None | Required; default Pending; one of: Pending, Approved, Rejected, Revoked | Current state |
| reason | String | None | Optional | Recorded explanation |
| decidedById | String | REF | Optional | Deciding Admin |
| decidedAt | DateTime | None | Optional | Decision time |
| createdAt | DateTime | None | Required | Time of creation in UTC |

CompletionCertificate: Proof that one project was accepted, paid and completed in full. The table is designed and not yet created.

Table: Data dictionary of CompletionCertificate

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| accountId | String | FK to Account | Required | Related account |
| contractId | String | FK to Contract | Required; unique | Related contract |
| reference | String | None | Required; unique | Supplied or issued reference |
| skills | String[] | None | Required | Skill terms |
| completedOn | Date | None | Required | Completion date |
| acceptanceBasis | String | None | Required | Normal acceptance or override |
| originalQaScore | Integer | None | Required | Mean original QA score |

### Data Dictionary: Module 2 Project Scoping

Project: A Client's project from the first brief to its closure. The table is part of the current database.

Table: Data dictionary of Project

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| ownerId | String | FK to Account | Required | Client who owns the project |
| title | String | None | Required; default "Untitled project" | Short name |
| brief | Json | None | Required | Client input with its milestones |
| status | ProjectStatus | None | Required; default Draft; one of: Draft, Published, Cancelled | Current state |
| createdAt | DateTime | None | Required | Time of creation in UTC |
| updatedAt | DateTime | None | Required | Time of the last change |

PrdVersion: One numbered version of the Product Requirements Document with its scope indicators and approval. The table is part of the current database.

Table: Data dictionary of PrdVersion

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| projectId | String | FK to Project | Required | Related project |
| version | Integer | None | Required; unique in project | Sequence number |
| brief | Json | None | Required | Client input with its milestones |
| narrative | Json | None | Required | Summary, objectives, questions and suggestions |
| coverage | Integer | None | Required; 0 to 100 | Percentage of checklist items completed |
| clarity | Integer | None | Optional; 0 to 100 | Advisory clarity score |
| creepScore | Float | None | Required; 0 to 10 | Scope creep risk |
| creepFlags | String[] | None | Required | Reasons for the creep score |
| budgetRating | String | None | Optional | Budget realism rating |
| budgetAdvice | String | None | Optional | Explanation of the rating |
| sampleCount | Integer | None | Required; default 0 | Number of comparable rates |
| lowConfidence | Boolean | None | Required; default false | Marks an uncertain result |
| status | PrdStatus | None | Required; default Draft; one of: Draft, PendingScreening, PendingRetry, Held, Published, Rejected, Superseded; one Published per project | Current state |
| approvedAt | DateTime | None | Optional | Time of Client approval |
| publishedAt | DateTime | None | Optional | Time of publication |
| aiCallId | String | REF | Optional | AI job that produced the data |
| createdAt | DateTime | None | Required | Time of creation in UTC |
| updatedAt | DateTime | None | Required | Time of the last change |

Milestone: A planned part of the project with an amount, a date and acceptance criteria. It is stored as JSON inside the brief of a project or PRD version.

Table: Data dictionary of Milestone

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| title | JSON text | None | Required before approval | Short name |
| amount | JSON number | None | Required before approval; above zero, the sum equals the budget | Milestone amount in PKR |
| date | JSON text | None | Required before approval; not after the deadline | Planned date |
| criteria | JSON text | None | Required before approval | Acceptance criteria |

Screening: The result of one fraud-risk check of a PRD version or a proposal version. The table is part of the current database.

Table: Data dictionary of Screening

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| prdVersionId | String | FK to PrdVersion | Required; becomes optional when Module 4 is built | Related PRD version |
| risk | Integer | None | Required; 0 to 100 | Risk score |
| confidence | Float | None | Required; 0 to 1 | Model confidence |
| reasons | String[] | None | Required | Signals and reasons found |
| status | ScreeningStatus | None | Required; one of: Clear, Held, Accepted, Rejected | Current state |
| aiCallId | String | REF | Required | AI job that produced the data |
| reviewerId | String | REF | Optional | Reviewing Admin |
| reviewReason | String | None | Optional | Admin explanation |
| reviewedAt | DateTime | None | Optional | Review time |
| createdAt | DateTime | None | Required | Time of creation in UTC |
| proposalVersionId | String | FK* to ProposalVersion | Optional; added with Module 4 | Related proposal version |

CategoryRate: A seeded prototype price for one work category. The table is part of the current database.

Table: Data dictionary of CategoryRate

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| category | String | None | Required | Work or ticket category |
| amount | Decimal(14,2) | None | Required | Sample price in PKR |
| capturedOn | Date | None | Required | Date of the sample |

### Data Dictionary: Module 3 Talent Matching

MatchRun: One stored ranking of Freelancers for a published PRD version. The table is part of the current database.

Table: Data dictionary of MatchRun

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| projectId | String | FK to Project | Required | Related project |
| prdVersionId | String | REF | Required | Related PRD version |
| run | Integer | None | Required; unique in project | Ranking number |
| confidence | Float | None | Required; 0 to 1 | Model confidence |
| lowConfidence | Boolean | None | Required | Marks an uncertain result |
| confirmedAt | DateTime | None | Optional | Time the Client confirmed an uncertain list |
| aiCallId | String | REF | Required | AI job that produced the data |
| createdAt | DateTime | None | Required | Time of creation in UTC |

MatchResult: One ranked Freelancer with the score components, the explanation and the Client's decision. The table is part of the current database.

Table: Data dictionary of MatchResult

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| runId | String | FK to MatchRun | Required; unique with accountId | Related ranking |
| accountId | String | FK to Account | Required | Related account |
| position | Integer | None | Required | Rank, starting at 1 |
| relevance | Float | None | Required | Semantic relevance score |
| verification | Float | None | Required | Verification evidence score |
| availability | Float | None | Required | Readiness for work |
| reputation | Float | None | Required | Reputation score |
| budget | Float | None | Required | Budget fit score |
| total | Float | None | Required; 50 to 100 | Weighted total |
| explanation | String | None | Optional | Plain-language reason |
| decision | MatchDecision | None | Required; default None; one of: None, Shortlisted, Rejected, Invited | Recorded decision |

Invitation: Permission for one Freelancer to propose to one project. The table is part of the current database.

Table: Data dictionary of Invitation

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| projectId | String | FK to Project | Required; unique with accountId | Related project |
| accountId | String | FK to Account | Required | Related account |
| creditExempt | Boolean | None | Required | Whether proposing is free |
| createdAt | DateTime | None | Required | Time of creation in UTC |

### Data Dictionary: Module 4 Contracts and Proposals

CreditEvent: One grant, reservation, charge, release or refund of proposal credits. The table is part of the current database.

Table: Data dictionary of CreditEvent

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| accountId | String | FK to Account | Required | Related account |
| kind | String | None | Required | Type of the record |
| amount | Integer | None | Required; balance at most 20 | Credits added or used |
| eventKey | String | None | Required; unique | Key of the originating event |
| createdAt | DateTime | None | Required | Time of creation in UTC |
| proposalId | String | FK* to Proposal | Optional; added with Module 4 | Related proposal |

Proposal: A Freelancer's single application to a project. The table is designed and not yet created.

Table: Data dictionary of Proposal

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| accountId | String | FK to Account | Required; unique with projectId | Related account |
| projectId | String | FK to Project | Required | Related project |
| status | ProposalStatus | None | Required; one of: Draft, PendingChecks, Held, Submitted, CounterOffer, Accepted, Rejected, Withdrawn, NeedsRevision | Current state |
| creditState | CreditState | None | Required; one of: None, Reserved, Charged, Exempt, Refunded | Credit treatment of the proposal |

ProposalVersion: One version of the offered approach, amount, date and revision rounds, with its CAP-04 score. The table is designed and not yet created.

Table: Data dictionary of ProposalVersion

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| proposalId | String | FK to Proposal | Required | Related proposal |
| version | Integer | None | Required; unique in proposal | Sequence number |
| approach | String | None | Required | Proposed way of working |
| amount | Decimal(14,2) | None | Required | Value in the unit of the record |
| deliveryDate | Date | None | Required | Offered delivery date |
| revisions | Integer | None | Required | Offered revision rounds |
| score | Float | None | Optional | Calculated score |
| scoreParts | Json | None | Optional | Score components |

CounterOffer: Changed terms that the Client or the Freelancer proposes during negotiation. The table is designed and not yet created.

Table: Data dictionary of CounterOffer

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| proposalId | String | FK to Proposal | Required | Related proposal |
| amount | Decimal(14,2) | None | Required | Value in the unit of the record |
| deliveryDate | Date | None | Required | Offered delivery date |
| revisions | Integer | None | Required | Offered revision rounds |
| clarification | String | None | Optional | Deliverable clarification |
| status | OfferStatus | None | Required; one of: Open, Accepted, Declined | Current state |

Contract: The agreement between one Client and one Freelancer for a whole project. The table is designed and not yet created.

Table: Data dictionary of Contract

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| proposalId | String | FK to Proposal | Required; unique | Related proposal |
| projectId | String | FK to Project | Required; at most one contract per project that is not cancelled | Related project |
| status | ContractStatus | None | Required; one of: Pending, Active, Completed, Cancelled | Current state |
| signedAt | DateTime | None | Optional | Time both parties acknowledged |

ContractVersion: The initial terms or an amendment. The table is designed and not yet created.

Table: Data dictionary of ContractVersion

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| contractId | String | FK to Contract | Required | Related contract |
| prdVersionId | String | FK to PrdVersion | Required | Related PRD version |
| version | Integer | None | Required; unique in contract | Sequence number |
| terms | Json | None | Required | Complete terms of this version |
| reason | String | None | Optional | Recorded explanation |
| status | VersionStatus | None | Required; one of: Draft, PartlyAcknowledged, Effective, Superseded, Voided | Current state |

Acknowledgment: One party's acceptance of one exact contract version. The table is designed and not yet created.

Table: Data dictionary of Acknowledgment

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| contractVersionId | String | FK to ContractVersion | Required | Related contract version |
| party | Role | None | Required; one of: Client, Freelancer; unique in version | Acknowledging role |
| at | DateTime | None | Required | Time of the event in UTC |

### Data Dictionary: Module 5 Project Workspace

ContractMilestone: The agreed milestone that is funded, delivered, checked and paid. The table is designed and not yet created.

Table: Data dictionary of ContractMilestone

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| contractId | String | FK to Contract | Required | Related contract |
| title | String | None | Required | Short name |
| amount | Decimal(14,2) | None | Required; above zero | Value in the unit of the record |
| dueDate | Date | None | Required | Agreed delivery date |
| criteria | String | None | Required | Acceptance criteria |
| revisionLimit | Integer | None | Required; default 2 | Agreed revision rounds |
| state | MilestoneState | None | Required; one of: Drafted, Active, Submitted, QaChecked, Approved, Paid, Cancelled, Settled | Current state |

Task: A unit of work inside a milestone, shown on the six-column board. The table is designed and not yet created.

Table: Data dictionary of Task

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| contractMilestoneId | String | FK to ContractMilestone | Required | Related milestone |
| title | String | None | Required | Short name |
| description | String | None | Optional | Longer explanation |
| state | TaskState | None | Required; one of: ToDo, InProgress, Submitted, QaReview, Approved, Completed | Current state |

TaskChange: One recorded edit or movement of a task with the previous value. The table is designed and not yet created.

Table: Data dictionary of TaskChange

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| taskId | String | FK to Task | Required | Related task |
| field | String | None | Required | Changed field |
| previous | String | None | Optional | Value before the change |
| at | DateTime | None | Required | Time of the event in UTC |

Submission: One formal delivery for a milestone, with a note and at most 20 files. The table is designed and not yet created.

Table: Data dictionary of Submission

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| contractMilestoneId | String | FK to ContractMilestone | Required | Related milestone |
| version | Integer | None | Required; unique in milestone | Sequence number |
| note | String | None | Optional | Delivery note |
| submittedAt | DateTime | None | Required | Time of formal submission |

ProjectFile: A private file that belongs to one delivery or one chat message. The table is designed and not yet created.

Table: Data dictionary of ProjectFile

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| submissionId | String | FK to Submission | Optional; exactly one parent | Related delivery |
| chatMessageId | String | FK to ChatMessage | Optional; exactly one parent | Related chat message |
| name | String | None | Required | Name |
| mime | String | None | Required | Type found from the content |
| size | Integer | None | Required; at most 50 MB | Size in bytes |
| storageKey | String | None | Required | Random private storage name |

### Data Dictionary: Module 6 Escrow and Payments

EscrowAllocation: The simulated funds reserved for one milestone. The table is designed and not yet created.

Table: Data dictionary of EscrowAllocation

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| contractMilestoneId | String | FK to ContractMilestone | Required; unique | Related milestone |
| providerEventId | String | FK to ProviderEvent | Required | Confirming payment event |
| base | Decimal(14,2) | None | Required; above zero | Agreed milestone amount |
| clientFee | Decimal(14,2) | None | Required; 8 percent of base | Fee paid by the Client |
| state | EscrowState | None | Required; one of: Allocated, Held, Released, Settled | Current state |
| gatesMetAt | DateTime | None | Optional | Time the last release gate was met |

LedgerEntry: One movement of simulated money. The table is designed and not yet created.

Table: Data dictionary of LedgerEntry

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| escrowAllocationId | String | FK to EscrowAllocation | Required | Related allocation |
| kind | LedgerKind | None | Required; one of: Funding, FreelancerNet, PlatformFee, Refund | Type of the record |
| amount | Decimal(14,2) | None | Required | Value in the unit of the record |
| eventKey | String | None | Required; unique | Key of the originating event |
| at | DateTime | None | Required | Time of the event in UTC |

ProviderEvent: One verified notification from Stripe test mode. The table is designed and not yet created.

Table: Data dictionary of ProviderEvent

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| providerId | String | None | Required; unique | Identifier sent by Stripe |
| amount | Decimal(14,2) | None | Required | Value in the unit of the record |
| outcome | String | None | Required | Result |
| receivedAt | DateTime | None | Required | Time of receipt |

Invoice: One party's record of a funding or settlement, with the base amount, the fee and the net amount. The table is designed and not yet created.

Table: Data dictionary of Invoice

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| escrowAllocationId | String | FK to EscrowAllocation | Required | Related allocation |
| number | String | None | Required; unique | Invoice number |
| base | Decimal(14,2) | None | Required | Agreed milestone amount |
| fee | Decimal(14,2) | None | Required | Fee of this party |
| net | Decimal(14,2) | None | Required | Amount after the fee |
| issuedAt | DateTime | None | Required | Time of issue |

Concern: A problem or a cancellation request raised by one party. The table is designed and not yet created.

Table: Data dictionary of Concern

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| contractId | String | FK to Contract | Required | Related contract |
| accountId | String | FK to Account | Required | Related account |
| kind | ConcernKind | None | Required; one of: Concern, CancellationRequest | Type of the record |
| reason | String | None | Required | Recorded explanation |
| status | ConcernStatus | None | Required; one of: Open, UnderReview, Resolved | Current state |
| outcome | String | None | Optional | Result |
| resolvedAt | DateTime | None | Optional | Time of resolution |

Settlement: The Admin's final division of held funds between Freelancer, Client and platform. The table is designed and not yet created.

Table: Data dictionary of Settlement

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| escrowAllocationId | String | FK to EscrowAllocation | Required; unique | Related allocation |
| earnedBase | Decimal(14,2) | None | Required; zero to base | Part of the base that was earned |
| net | Decimal(14,2) | None | Required | Amount after the fee |
| platformFee | Decimal(14,2) | None | Required | Both fees on the earned base |
| refund | Decimal(14,2) | None | Required | Amount returned to the Client |
| reason | String | None | Required | Recorded explanation |

### Data Dictionary: Module 7 QA and Validation

QaReport: The original evaluation of one delivery with its score, verdict and confidence. The table is designed and not yet created.

Table: Data dictionary of QaReport

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| submissionId | String | FK to Submission | Required; unique | Related delivery |
| score | Integer | None | Required; 0 to 100 | Calculated score |
| verdict | Verdict | None | Required; one of: Pass, Fail | Original result |
| confidence | Float | None | Required; 0 to 1 | Model confidence |
| warnings | String[] | None | Required | Limits of the inspection |

CriterionResult: The finding for one acceptance criterion, with the evidence and the missing part. The table is designed and not yet created.

Table: Data dictionary of CriterionResult

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| qaReportId | String | FK to QaReport | Required | Related report |
| criterion | String | None | Required | Evaluated criterion |
| mandatory | Boolean | None | Required | Whether failure blocks a pass |
| met | Boolean | None | Required | Whether the criterion is met |
| evidence | String | None | Optional | Where the finding comes from |
| gap | String | None | Optional | What is missing |

DeliveryDecision: The Client's decision on one delivery: a revision request, an acceptance or an acceptance by override. The table is designed and not yet created.

Table: Data dictionary of DeliveryDecision

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| submissionId | String | FK to Submission | Required; unique | Related delivery |
| decision | DecisionKind | None | Required; one of: Revision, Acceptance | Recorded decision |
| reason | String | None | Optional; required for revision or override | Recorded explanation |
| override | Boolean | None | Required | Whether a failed or uncertain result was accepted |
| at | DateTime | None | Required | Time of the event in UTC |

### Data Dictionary: Module 8 Analytics and Dashboard

MetricSnapshot: The progress and health of one project at one time. The table is designed and not yet created.

Table: Data dictionary of MetricSnapshot

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| contractId | String | FK to Contract | Required | Related contract |
| progress | Float | None | Required; 0 to 100 | Weighted progress |
| health | Float | None | Required; 0 to 100 | Project health |
| components | Json | None | Required | Component values and formula version |
| at | DateTime | None | Required | Time of the event in UTC |

ReportExport: The record of one PDF or CSV export with its filter and number of rows. The table is designed and not yet created.

Table: Data dictionary of ReportExport

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| accountId | String | FK to Account | Required | Related account |
| format | String | None | Required | PDF or CSV |
| filter | Json | None | Optional | Applied filters |
| rowCount | Integer | None | Required; at most 5,000 | Number of exported rows |
| at | DateTime | None | Required | Time of the event in UTC |

### Data Dictionary: Module 9 Collaboration and Support

Notification: An in-app message to one account about an event. The table is part of the current database.

Table: Data dictionary of Notification

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| accountId | String | FK to Account | Required | Related account |
| title | String | None | Required | Short name |
| body | String | None | Required | Message text |
| link | String | None | Optional | Page to open |
| readAt | DateTime | None | Optional | Time of reading, empty when unread |
| createdAt | DateTime | None | Required | Time of creation in UTC |

EmailMessage: An email that waits for delivery. The table is part of the current database.

Table: Data dictionary of EmailMessage

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| recipient | String | None | Required | Destination address |
| subject | String | None | Required | Subject line |
| body | String | None | Required | Message text |
| link | String | None | Optional | Page to open |
| status | String | None | Required; default "Queued" | Delivery state, Queued in this increment |
| createdAt | DateTime | None | Required | Time of creation in UTC |

ChatMessage: One message in the private thread of a contract. The table is designed and not yet created.

Table: Data dictionary of ChatMessage

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| contractId | String | FK to Contract | Required | Related contract |
| accountId | String | FK to Account | Required | Related account |
| body | String | None | Required | Message text |
| kind | MessageKind | None | Required; one of: Human, System | Type of the record |
| sentAt | DateTime | None | Required | Time of sending |

ThreadSummary: A CAP-09 summary of the messages of a contract. The table is designed and not yet created.

Table: Data dictionary of ThreadSummary

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| contractId | String | FK to Contract | Required | Related contract |
| version | Integer | None | Required; unique in contract | Sequence number |
| text | String | None | Required | Summary text |
| confidence | Float | None | Required; 0 to 1 | Model confidence |
| pinned | Boolean | None | Required | Whether the summary is shown |

SupportTicket: A private request for help with its category, priority and state. The table is designed and not yet created.

Table: Data dictionary of SupportTicket

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| accountId | String | FK to Account | Required | Related account |
| subject | String | None | Required | Subject line |
| category | String | None | Required | Work or ticket category |
| priority | Priority | None | Required; one of: Low, Normal, High, Urgent | Handling priority |
| state | TicketState | None | Required; one of: Open, Triaged, InProgress, AwaitingUser, Resolved, Closed | Current state |
| resolvedAt | DateTime | None | Optional | Time of resolution |
| followUpOf | String | None | Optional | Earlier ticket that this ticket continues |

TicketReply: One message in a ticket, written by the owner or an Admin. The table is designed and not yet created.

Table: Data dictionary of TicketReply

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| accountId | String | FK to Account | Required | Related account |
| supportTicketId | String | FK to SupportTicket | Required | Related ticket |
| body | String | None | Required | Message text |
| at | DateTime | None | Required | Time of the event in UTC |

Suggestion: A feature or policy idea that other users can vote for. The table is designed and not yet created.

Table: Data dictionary of Suggestion

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| accountId | String | FK to Account | Required | Related account |
| title | String | None | Required | Short name |
| body | String | None | Required | Message text |
| status | SuggestionStatus | None | Required; one of: Submitted, UnderReview, Accepted, Rejected | Current state |

Vote: The single vote of one account for one suggestion, independent of the role in use. The table is designed and not yet created.

Table: Data dictionary of Vote

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| accountId | String | FK to Account | Required; unique with suggestionId | Related account |
| suggestionId | String | FK to Suggestion | Required | Related suggestion |
| at | DateTime | None | Required | Time of the event in UTC |

ContentReport: A report of abusive content with the moderation outcome. The table is designed and not yet created.

Table: Data dictionary of ContentReport

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| accountId | String | FK to Account | Required | Related account |
| targetType | String | None | Required | Type of the affected record |
| reason | String | None | Required | Recorded explanation |
| outcome | String | None | Optional | Result |

### Data Dictionary: Module 10 AI Service Layer and Registry

AiFunction: One of the twelve registered AI functions with its threshold, model and required human action. The table is part of the current database.

Table: Data dictionary of AiFunction

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| name | String | None | Required | Name |
| module | Integer | None | Required | Owning module number |
| tier | String | None | Required | Agent or Capability |
| trigger | String | None | Required | Event that starts the function |
| outputType | String | None | Required | Returned output |
| humanGate | String | None | Required | Required human action |
| threshold | Float | None | Required; 0 to 1 | Confidence threshold |
| model | String | None | Required | Configured model name |
| configVersion | Integer | None | Required; default 1 | Configuration in force |
| implemented | Boolean | None | Required | Whether this increment can run it |

AiConfigVersion: One saved configuration of an AI function with the reason for the change. The table is part of the current database.

Table: Data dictionary of AiConfigVersion

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| functionId | String | FK to AiFunction | Required | Related AI function |
| version | Integer | None | Required; unique in function | Sequence number |
| threshold | Float | None | Required | Confidence threshold |
| model | String | None | Required | Configured model name |
| reason | String | None | Required | Recorded explanation |
| actorId | String | REF | Optional | Account that acted, empty for the system |
| createdAt | DateTime | None | Required | Time of creation in UTC |

AiCall: The record of one AI job: function, configuration, provider, attempts, result, confidence, tokens and cost. The table is part of the current database.

Table: Data dictionary of AiCall

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| functionId | String | FK to AiFunction | Required | Related AI function |
| configVersion | Integer | None | Required | Configuration in force |
| accountId | String | FK to Account | Required | Related account |
| cacheKey | String | None | Required | Hash of owner, configuration and input |
| cacheHit | Boolean | None | Required; default false | Whether a stored result was reused |
| provider | String | None | Required | Remote or offline provider |
| model | String | None | Required | Configured model name |
| status | AiCallStatus | None | Required; default Running; one of: Running, Completed, NeedsHumanReview, Failed | Current state |
| attempts | Integer | None | Required; default 0; 0 to 3 | Provider attempts made |
| threshold | Float | None | Required | Confidence threshold |
| confidence | Float | None | Optional; 0 to 1 | Model confidence |
| output | Json | None | Optional | Validated result |
| error | String | None | Optional | Safe failure message |
| inputTokens | Integer | None | Required; default 0 | Tokens sent |
| outputTokens | Integer | None | Required; default 0 | Tokens received |
| costUsd | Decimal(12,6) | None | Required; default 0 | Estimated cost |
| humanOutcome | String | None | Optional | Recorded human decision |
| startedAt | DateTime | None | Required | Start time |
| finishedAt | DateTime | None | Optional | End time |

AiBudget: The shared token limit for one calendar month. The table is part of the current database.

Table: Data dictionary of AiBudget

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | Integer | PK | default 1; always 1 | Generated identifier |
| monthlyTokens | Integer | None | Required; default 1000000; zero or more | Shared monthly token ceiling |

Embedding: A cached vector for one text and one model. The table is part of the current database.

Table: Data dictionary of Embedding

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| textHash | String | PK | Required | SHA-256 of the embedded text |
| model | String | PK | Required | Configured model name |
| embedding | Vector | None | Required | Vector value |

AuditEvent: One record of a critical action with actor, target, outcome and reason. The table is part of the current database.

Table: Data dictionary of AuditEvent

| Attribute | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| id | String | PK | Required | Generated identifier |
| actorId | String | REF | Optional | Account that acted, empty for the system |
| action | String | None | Required | Name of the action |
| targetType | String | None | Required | Type of the affected record |
| targetId | String | None | Required | Identifier of the affected record |
| outcome | String | None | Required; default "Success" | Result |
| reason | String | None | Optional | Recorded explanation where required |
| detail | Json | None | Optional | Additional non-sensitive facts |
| at | DateTime | None | Required | Time of the event in UTC |
