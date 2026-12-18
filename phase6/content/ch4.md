# Chapter 4: Implementation

This chapter describes the first increment of Kinetix. It explains the method, the core algorithms, the security techniques, the external services, the user interface and the deployment. Source code is not reproduced. The application is available for demonstration in the project folder.

Increment 1 implements four of the ten modules: Identity and Verification, Project Scoping, Talent Matching, and the AI Service Layer. Together they form one complete path. A Client and a Freelancer register, an Administrator approves their mock identities, the Client turns a brief into an approved PRD, the system screens and publishes it, and verified Freelancers are ranked and invited.

## Implementation Status

A requirement is counted as complete only when all of its behavior runs in the current build and at least one automated test covers it. On this basis 45 of 133 functional requirements (33.8 percent) are complete and 21 are partially implemented. The remaining 67 have not been started.

Table: Implementation status by module

| Module | Requirements | Complete | Partial | Not started |
| --- | --- | --- | --- | --- |
| 1. Identity and Verification | 28 | 20 | 7 | 1 |
| 2. Project Scoping | 9 | 9 | 0 | 0 |
| 3. Talent Matching | 8 | 8 | 0 | 0 |
| 4. Contracts and Proposals | 21 | 0 | 3 | 18 |
| 5. Project Workspace | 7 | 0 | 0 | 7 |
| 6. Escrow and Payments | 14 | 0 | 0 | 14 |
| 7. QA and Validation | 10 | 0 | 0 | 10 |
| 8. Analytics and Dashboard | 5 | 0 | 1 | 4 |
| 9. Collaboration and Support | 18 | 1 | 4 | 13 |
| 10. AI Service Layer and Registry | 13 | 7 | 6 | 0 |
| Total | 133 | 45 | 21 | 67 |

Responsibility follows the approved scope document. The table below shows the part of each team member in this increment.

Table: Responsibility for the implemented modules

| Student | Registration No. | Modules in this increment |
| --- | --- | --- |
| Hamza Farooq | FA23-BSE-038 | Module 1: Identity and Verification |
| Hamza Waqar | FA23-BSE-037 | Module 2: Project Scoping; Module 3: Talent Matching |
| Abdul Moeed | FA23-BSE-004 | Module 10: AI Service Layer and Registry; integration testing |

Table: Requirements implemented completely

| Requirement | Title | Evidence |
| --- | --- | --- |
| FR-001 | Register marketplace account | ATC-03, ATC-25, ATC-26, ATC-77 |
| FR-002 | Confirm email address | ATC-27, ATC-77 |
| FR-003 | Sign in | ATC-29, ATC-76 |
| FR-004 | Sign out | ATC-29, ATC-86 |
| FR-005 | Recover account access | ATC-32, ATC-33, ATC-88 |
| FR-006 | Manage profile and active role | ATC-77 |
| FR-007 | Activate second marketplace role | ATC-35, ATC-36 |
| FR-008 | Request mock identity verification | ATC-38, ATC-78 |
| FR-035 | Maintain Freelancer skills and availability | ATC-35, ATC-69, ATC-77 |
| FR-036 | Submit competence evidence for review | ATC-40, ATC-79 |
| FR-044 | Manage account access and enforcement | ATC-43, ATC-84 |
| FR-045 | Review mock identity request | ATC-37, ATC-39, ATC-78 |
| FR-046 | Review competence evidence | ATC-41, ATC-79 |
| FR-066 | Account and session limits | ATC-27, ATC-28, ATC-31, ATC-87 |
| FR-067 | Password and sensitive-action authentication | ATC-01, ATC-02, ATC-30, ATC-34, ATC-88, ATC-89 |
| FR-068 | Profile completeness and activation | ATC-35 |
| FR-069 | Verification prerequisites and indicators | ATC-59 |
| FR-070 | Private profile and record visibility | ATC-42, ATC-60, ATC-74, ATC-84, ATC-94 |
| FR-UI-01 | Account access screen rules | ATC-77 |
| FR-UI-02 | Role profiles and mock identity screen rules | ATC-77 |
| FR-020 | Create and edit guided project brief | ATC-58, ATC-80 |
| FR-021 | Generate and clarify structured PRD | ATC-56, ATC-61, ATC-80 |
| FR-022 | Approve PRD and publish eligible project | ATC-58, ATC-59, ATC-62, ATC-66, ATC-67, ATC-81, ATC-90 |
| FR-075 | PRD checklist and gate | ATC-09, ATC-10, ATC-11, ATC-57 |
| FR-076 | PRD amounts dates and revisions | ATC-12, ATC-13 |
| FR-077 | Advisory clarity and creep risk | ATC-14, ATC-15, ATC-56 |
| FR-078 | Seeded budget realism | ATC-16, ATC-17, ATC-56 |
| FR-UI-07 | ScopeScribe guided brief screen rules | ATC-80, ATC-85 |
| FR-UI-08 | PRD review and approval screen rules | ATC-81, ATC-85 |
| FR-023 | Run and review talent matching | ATC-68, ATC-70, ATC-82, ATC-94 |
| FR-024 | Shortlist, reject or invite matched talent | ATC-72, ATC-82 |
| FR-038 | Browse matched opportunities | ATC-73, ATC-82 |
| FR-079 | Matching eligibility and ownership | ATC-18, ATC-19, ATC-69, ATC-92, ATC-95 |
| FR-080 | Transparent weighted ranking | ATC-20, ATC-21, ATC-22 |
| FR-081 | Priority and rerun behavior | ATC-68, ATC-71, ATC-93, ATC-95 |
| FR-UI-06 | Matched Opportunities screen rules | ATC-82 |
| FR-UI-09 | Ranked talent and explanations screen rules | ATC-82, ATC-85 |
| FR-009 | Read account and event notifications | ATC-78 |
| FR-052 | Configure governed AI registry | ATC-54, ATC-91 |
| FR-053 | Monitor AI usage and human interventions | ATC-83 |
| FR-054 | Inspect and export audit history | ATC-75, ATC-83 |
| FR-108 | AI retry and visible deadline | ATC-46, ATC-47 |
| FR-109 | AI quotas caching and budget | ATC-50, ATC-51, ATC-52, ATC-53 |
| FR-110 | AI minimization and input authority | ATC-55 |
| FR-UI-22 | AI registry, call history and audit screen rules | ATC-83 |

Table: Requirements implemented partially

| Requirement | Title | Implemented and missing parts |
| --- | --- | --- |
| FR-037 | Review Reputation Passport and awards | Passport works for owner and matched Client. Completion certificates need Modules 5 to 7. |
| FR-071 | Competency points | Formula and certificate part work. Project and QA inputs need Modules 5 to 7. |
| FR-072 | Delivery-earned badges | Tier rule works. No project can be completed yet. |
| FR-073 | Reputation calculation | Formula and neutral value work. Delivery observations need Modules 5 to 7. |
| FR-074 | Evidence lifecycle and certificate content | Evidence lifecycle works. Completion certificates need Modules 5 to 7. |
| FR-UI-03 | Reputation Passport and competence screen rules | All evidence fields work. Completion states are not present. |
| FR-UI-20 | Verification and moderation queue screen rules | Identity, evidence, posting and account queues work. Proposal scores need Module 4. |
| FR-040 | Review Earn-to-Bid balance and history | Balance and grant history work. Reservations and refunds need Module 4. |
| FR-064 | Apply proposal credit accounting | Idempotent grants work. Reservation, charge and refund need Module 4. |
| FR-082 | Starting and earned credits | Starting and verified-profile grants work. The completion reward needs Modules 5 to 7. |
| FR-062 | Deliver account and project notifications | In-app notices work. Emails are queued but not sent. |
| FR-105 | Notification channels and delivery | Notices are stored before delivery. Email sending, retries and digests are not built. |
| FR-017 | View role dashboard and project health | Project and credit summaries work. Health metrics need Modules 5 to 7. |
| FR-UI-04 | Client dashboard screen rules | Project list and next steps work. Financial and health fields are not built. |
| FR-UI-05 | Freelancer dashboard screen rules | Opportunities and credits work. Work and earnings fields are not built. |
| FR-047 | Review held submissions and fraud flags | Held postings can be reviewed. Held proposals need Module 4. |
| FR-055 | Execute governed AI assistance | Six of twelve functions run through the shared service. |
| FR-056 | Verify proposed posting or proposal | Postings are verified. Proposals need Module 4. |
| FR-063 | Record critical audit event | Every critical action of the built modules is recorded immutably. |
| FR-107 | Risk publication gate | The posting gate works. The proposal gate needs Module 4. |
| FR-111 | Audit critical set | Built modules are covered. Financial, contract and delivery events do not exist yet. |

## Project Methodology and Algorithms

### Project Methodology

The increment was built in small steps. Each step added one part of the path and was tested before the next step started.

#### Data Collection

**What:** The system works with data that users enter: profiles, skills, evidence metadata and project briefs. It also uses seeded reference data, namely the twelve AI registry entries and sample budgets for five work categories.

**How:** Users enter data through validated forms. A seed script loads the reference data and ten demonstration accounts.

**Why:** Matching and scoping need structured data. The sample budgets are demonstration values and are labelled as such in the interface. They are not market research.

#### Data Preprocessing

**Missing values:** Missing brief fields are not filled in automatically. The checklist reports them, and a suggestion counts only after the Client accepts it.

**Duplicates:** Email addresses are unique after normalization. Repeated skills in a list are removed. A posting that copies the title and goals of another project is held for review.

**Normalization:** Email addresses and skills are trimmed and compared in lower case. Money is compared in paisa to avoid rounding errors. Times are stored in UTC and shown in the user's timezone.

#### Feature Extraction and Selection

**What:** Matching uses five features: skill relevance, verification evidence, availability, reputation and budget fit. Scoping uses checklist coverage, specific acceptance criteria and four risk flags.

**How:** The work category and skills are converted to vectors, and cosine similarity is calculated in PostgreSQL with pgvector. The other features come directly from stored records.

**Why:** Each feature can be explained to the user. Private data such as the fraud score or contact details is not used for ranking.

#### Rule and Model Integration

**Algorithms:** Business decisions are made by deterministic rules. An AI model may write text, judge whether a criterion is specific, estimate risk or supply vectors. It cannot approve, publish or invite.

**Training:** No model was trained for this project. The AI service calls a pre-trained model through an OpenAI-compatible interface when a key is configured.

**Why:** Fixed rules give the same result for the same input and can be tested at their exact limits.

#### Deployment

**What:** The result is a responsive web application.

**How:** It currently runs on a development computer with PostgreSQL in a Docker container. It has not been deployed to a public server.

**Why:** A local installation is sufficient to demonstrate and test this increment and keeps test data private.

### Algorithms

Three algorithms carry the main rules of this increment.

Table: Algorithm 1, PublicationGate

| Item | Details |
| --- | --- |
| Purpose | Publishes a PRD only when it is complete, approved and screened. |
| Input | Account, project, PRD version, Client acknowledgment |
| Output | Published, Held, Pending Retry or an error message |

```
 1: procedure PublicationGate(account, project, version, acknowledged)
 2:   require account is active, confirmed and identity-approved
 3:   require acknowledged
 4:   begin transaction and lock project
 5:     require version is the latest version of project
 6:     items <- Checklist(version.brief)
 7:     require all 14 core items are complete
 8:     require number of complete items >= 16
 9:     require version.status is Draft or PendingRetry
10:     version.status <- PendingScreening
11:   end transaction
12:   signals <- RuleSignals(version.brief)
13:   result <- Execute(CAP-07, version.brief, signals)
14:   if result failed then
15:     version.status <- PendingRetry
16:     return PendingRetry
17:   if result.risk >= 70 or result.confidence < threshold or signals exist then
18:     version.status <- Held
19:     return Held
20:   begin transaction
21:     require no newer version is published; mark the earlier one Superseded
22:     version.status <- Published
23:     write audit event and notify Client
24:   end transaction
25:   return Published
26: end procedure
```

The lock in line 4 prevents two approvals of the same version. A unique database index also allows only one published version for each project. A failed AI job never counts as a clear result.

Table: Algorithm 2, RankFreelancers

| Item | Details |
| --- | --- |
| Purpose | Ranks eligible Freelancers for a published project. |
| Input | Project skills and budget, Freelancer profiles |
| Output | Ordered candidates with component scores; at most five priority invitations |

```
 1: procedure RankFreelancers(project, profiles)
 2:   similarity <- Execute(AG-02, project.skills, profiles.skills)
 3:   ranking <- empty list
 4:   for each profile in profiles do
 5:     if profile is the owner, inactive, unverified, incomplete or unavailable then skip
 6:     if profile.minimumBudget > project.budget then skip
 7:     if any required skill has no match and similarity < 0.50 then skip
 8:     total <- 0.50 * relevance + 0.15 * verification + 0.10 * availability
 9:              + 0.15 * reputation + 0.10 * budgetFit
10:     if total >= 50 then add profile and total to ranking
11:   end for
12:   sort ranking by total, then relevance, then reference
13:   store ranking with the PRD version
14:   if similarity.confidence >= threshold then
15:     invite eligible candidates from the first five, at most five per project
16:   else wait for the Client to confirm the shortlist
17:   return ranking
18: end procedure
```

A newcomer without completed projects receives the neutral reputation value of 50. The algorithm returns an empty list when nobody is eligible. It does not add unsuitable people to fill five places.

Table: Algorithm 3, ExecuteAiFunction

| Item | Details |
| --- | --- |
| Purpose | Runs every AI function under the same controls. |
| Input | Function identifier, account, input |
| Output | Completed, Needs Human Review or Failed |

```
 1: procedure ExecuteAiFunction(function, account, input)
 2:   validate input against the approved schema of function
 3:   if a result for the same owner, input and version exists then return it
 4:   if monthly tokens are used up then return Failed
 5:   begin transaction and lock account
 6:     if 10 new jobs in 15 minutes or 2 running jobs then return Failed
 7:     create job record
 8:   end transaction
 9:   for attempt <- 1 to 3 do
10:     wait 0, 2 or 4 seconds
11:     answer <- call provider with a limit of 30 seconds
12:     if answer matches the output schema then leave loop
13:     if the error is permanent or 120 seconds have passed then leave loop
14:   end for
15:   store status, attempts, tokens, version and provider
16:   if no valid answer then return Failed
17:   if answer.confidence < function.threshold then return NeedsHumanReview
18:   return Completed
19: end procedure
```

## Training Results and Model Evaluation

This section is mandatory for projects that train a model. Kinetix does not train one, so there is no training data set, loss curve or confusion matrix.

All results in this report were produced with the built-in **offline provider**, because no key for an external AI service was configured during development. The offline provider is a set of fixed rules. It uses the same interface, limits and records as an AI model, and every screen that shows its output says that no AI model was used.

Table: AI functions in increment 1

| Function | Method with an AI key | Method of the offline provider | Threshold |
| --- | --- | --- | --- |
| AG-01 PRD Generation | Structured answer of a language model | Arranges the Client's own text and lists open questions | 0.80 |
| AG-02 Semantic Match | Embedding model and cosine similarity | Vectors from words and three-letter parts, with cosine similarity | 0.80 |
| CAP-01 Scope Clarity | Structured answer of a language model | Word patterns for observable and vague criteria | 0.75 |
| CAP-02 Budget Realism | Text of a language model for a fixed rating | Sentence template for the same rating | 0.75 |
| CAP-03 Match Explanation | Text of a language model | Sentence template from known factors | 0.75 |
| CAP-07 Fraud Risk | Structured answer of a language model with rule signals | Score from rule signals | 0.85 |

The quality of real model output has therefore not been measured. The evaluation plan of the approved scope document, with labelled samples and human agreement, remains to be carried out after a provider has been selected. The remaining six functions are registered and shown as Planned.

## Security Techniques

Table: Security techniques in increment 1

| Area | Technique |
| --- | --- |
| Passwords | Hashed with scrypt (N = 131072, r = 8, p = 1) and a random salt. Length is 15 to 128 characters. A short list of compromised passwords is refused. |
| Login protection | Five failed attempts within 15 minutes lock login for 15 minutes. Unknown addresses take the same time and return the same message. |
| Sessions | Random 256-bit tokens in HTTP-only, SameSite cookies. Only the hash is stored. Sessions end after 30 idle minutes, after 24 hours, on sign out and after a password reset. |
| Account links | Single-use links that expire after 24 hours or 30 minutes. A new link replaces the earlier one. |
| Authorization | Every page and action identifies the account on the server. Projects, rankings and evidence are always selected together with their owner. |
| Input validation | All input is checked with Zod schemas on the server. Database access uses parameterized queries, which prevents SQL injection. |
| Cross-site scripting | React escapes output. A Content Security Policy restricts scripts, frames and form targets. |
| File upload | Files are identified by content, limited to 10 MB, renamed to a random key and stored outside the public folder. |
| AI boundary | Strict schemas reject fields that a function does not need. Model output is validated before use. |
| Audit | A database trigger rejects every update or deletion of audit records. |

Four limits remain. HTTPS must be provided by the hosting environment. The list of compromised passwords is short. A formal assessment against the OWASP Application Security Verification Standard has not been done. The dependency check of 15 December 2026 also reported known issues in some third-party packages, which must be updated before public deployment.

## External APIs and SDKs

Table: Details of APIs and libraries used in the project

| Name and version | Description | Purpose of usage | Where it is used |
| --- | --- | --- | --- |
| OpenAI-compatible API (optional) | Language model and embedding service | AI functions when a key is configured | POST /chat/completions and POST /embeddings in ai-provider.ts |
| Next.js 15.5.29 and React 19.1.0 | Web framework and interface library | Pages, server actions and routes | src/app |
| Prisma 6.19.3 | Database client and migrations | Access to PostgreSQL | src/server, prisma/schema.prisma |
| pgvector 1.0.0 | Vector extension of PostgreSQL | Cosine similarity of skills | Function AG-02 in ai-functions.ts |
| Zod 3.25.76 | Schema validation | Form input, AI input and AI output | Application services |
| shadcn/ui with Base UI 1.9.0 | Accessible interface components | Buttons, cards, tables and menus | src/components/ui |
| Tailwind CSS 4.3.5 | Styling framework | Colors, spacing and layout | src/app/globals.css |

Stripe test mode and an email delivery service belong to the approved design. They are not integrated in this increment.

## User Interface

The interface follows the mockups of Chapter 2 and uses their colors, labels and layout. Every screen adapts to desktop and mobile width. The screenshots below were taken automatically from the running application during the browser test. Names and projects are demonstration data.

### Account Access

#### Sign In Screen

A user signs in with email and password. Links lead to registration, password recovery and a new confirmation link. The note about the local outbox appears only in demonstration mode.

![Sign in screen](img/signin.png)

#### Registration Screen

A visitor enters a name, email address and password and chooses Client or Freelancer as the first role. An Administrator account cannot be created here.

![Registration screen](img/register-client.png)

### Freelancer Interface

#### Profile and Roles

One account can hold both marketplace roles. A role becomes active when its required fields are complete. The right column contains the mock identity request, the email change and recent sign-ins.

![Profile and roles screen](img/profile-freelancer.png)

#### Reputation Passport

The Passport shows identity status, badge, competency points and reputation. The Freelancer submits evidence here. Only approved and current evidence adds points, and the raw file stays private.

![Reputation Passport screen](img/passport.png)

#### Freelancer Dashboard

The dashboard lists matched opportunities, the credit balance and the history of credit grants. Reserved and pending credits remain zero until proposals are implemented.

![Freelancer dashboard](img/dashboard-freelancer.png)

#### Matched Opportunities

A Freelancer sees only published projects that match the verified profile. Each entry shows the budget, deadline, skills, reason for the match and credit cost. Invitations appear first.

![Matched opportunities screen](img/opportunities.png)

### Client Interface

#### Client Dashboard

The Client sees all own projects with their current state and opens the next step from here.

![Client dashboard](img/dashboard-client.png)

#### Guided Brief

The brief collects goals, deliverables, skills, limits and success criteria. Incomplete drafts can be saved.

![Guided brief, project details](img/brief-1.png)

The second part contains milestones and optional details. The form compares the milestone total with the project budget while the Client types.

![Guided brief, milestones and optional details](img/brief-2.png)

#### PRD Review and Approval

The Client reviews one exact PRD version. The checklist shows which of the 20 items are complete. The notice states that the offline rules wrote this draft.

![PRD review, scope and checklist](img/prd-1.png)

The lower part contains open questions, suggested wording and the scope indicators. A suggestion counts only after the Client adds it and creates a new version.

![PRD review, suggestions and indicators](img/prd-2.png)

#### Ranked Talent

Candidates are ordered by total score. Each entry shows the five components, an explanation and the current decision. The Client can shortlist, invite or reject a candidate. None of these actions hires anyone.

![Ranked talent screen](img/talent.png)

#### Notifications

Notifications report decisions and events that affect the account. They can be marked as read.

![Notifications screen](img/notifications.png)

### Administrator Interface

#### Mock Identity Queue

The Administrator checks the synthetic reference and approves or rejects it. A reason is required and is shown to the user.

![Mock identity review queue](img/admin-identity.png)

#### Evidence Queue

The evidence queue shows the credential details and a private download. Each download by an Administrator is recorded.

![Evidence review queue](img/admin-evidence.png)

#### AI Registry

The registry lists the twelve fixed functions with their state, threshold, use and success rate. The Administrator can change the threshold, model and monthly budget with a reason. Every change creates a new version.

![AI registry screen](img/ai-registry.png)

#### AI Call History

The call history shows the provider, outcome, confidence, attempts and tokens of each job. Results of the offline rules are labelled.

![AI call history screen](img/ai-calls.png)

#### Audit History

Audit history opens only after the Administrator states a purpose. Viewing and exporting are recorded as well. The figure shows the first part of the list.

![Audit history screen](img/audit.png)

### Mobile Views

On a phone the navigation moves into a menu and all columns are stacked. The first figure shows the Client screens for the brief, PRD and talent.

![Mobile views of brief, PRD and ranked talent](img/mobile-1.png)

The second figure shows the opportunities, the Passport and the AI registry. Wide tables scroll inside their own panel.

![Mobile views of opportunities, Passport and AI registry](img/mobile-2.png)

## Deployment

The increment was installed and tested on one development computer. No cloud hosting is used yet.

Table: Deployment environment of increment 1

| Element | Configuration |
| --- | --- |
| Operating system | Windows 11 Pro |
| Runtime | Node.js 22.23.5 |
| Application | Next.js 15.5.29 production build, port 3000 |
| Database | PostgreSQL 17.12 with pgvector 1.0.0 in a Docker container, reachable only from the same computer |
| File storage | Private local folder outside the public folder |
| Browser used in tests | Microsoft Edge |
| Settings | Environment file with database address, demonstration password and optional AI key |

The installation consists of five steps: install the packages, start the database container, apply the migrations, load the seed data, and build and start the application. The README file in the source folder lists the commands. A new Administrator is created with a separate maintenance script and never through the public interface.

The approved target environment is a Linux server with four virtual CPUs and 8 GB of memory behind HTTPS. Deployment to this environment, load tests and email delivery are planned for a later increment.
