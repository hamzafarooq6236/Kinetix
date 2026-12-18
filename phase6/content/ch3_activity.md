### Use Cases Without an Activity Diagram

The template exempts trivial login, logout, view and simple edit operations from activity diagrams. The following use cases fall under that exemption. Their behavior remains specified by the functional requirements in Chapter 2.

Table: Use cases without an activity diagram

| Use case | Reason no diagram is needed |
|---|---|
| UC-03 Sign in | Login |
| UC-04 Sign out | Logout |
| UC-06 Manage profile and active role | Simple edit of own profile |
| UC-09 Read account and event notifications | View and mark as read |
| UC-16 Review project context and activity | View of project records |
| UC-17 View role dashboard and project health | View of calculated metrics |
| UC-20 Create and edit guided project brief | Simple edit of a private draft |
| UC-25 Review and filter submitted proposals | View with filters |
| UC-34 Review escrow, earnings and invoices | View of financial records |
| UC-35 Maintain Freelancer skills and availability | Simple edit of own profile |
| UC-37 Review Reputation Passport and awards | View of calculated indicators |
| UC-38 Browse matched opportunities | View with filters |
| UC-40 Review Earn-to-Bid balance and history | View of credit events |
| UC-42 Review QA gaps and revision history | View of QA records |
| UC-53 Monitor AI usage and human interventions | View of calculated metrics |
| UC-63 Record critical audit event | Single supporting action included by other use cases |

### Activity Diagram: UC-01 Register marketplace account

This activity creates one unconfirmed marketplace account. The Visitor supplies identity details, a password and a Client or Freelancer role, and Kinetix validates them, stores the account with a role-profile draft and queues a confirmation message. Invalid details are corrected and resubmitted, while an email that already has an account ends the activity without creating a second one. This use case is implemented in increment 1.

![Activity diagram for UC-01 Register marketplace account](../diagrams/activity/UC-01.png)

### Activity Diagram: UC-02 Confirm email address

This activity proves that the Account Holder can read email at the registered address. Kinetix accepts the confirmation link only when it is unused, not replaced and no older than 24 hours, and then records the confirmed email. An unusable link changes nothing, and the Account Holder may request a replacement while fewer than three links of any purpose were issued in the last 15 minutes. This use case is implemented in increment 1.

![Activity diagram for UC-02 Confirm email address](../diagrams/activity/UC-02.png)

### Activity Diagram: UC-05 Recover account access

This activity restores access when a password is lost. Kinetix gives the same neutral response for known and unknown addresses, and a valid 30-minute link lets the holder set a new password, which cancels a pending email change and ends every existing session. No link is sent after three links of any purpose in 15 minutes, and an unusable link or an unacceptable password changes nothing. This use case is implemented in increment 1.

![Activity diagram for UC-05 Recover account access](../diagrams/activity/UC-05.png)

### Activity Diagram: UC-07 Activate second marketplace role

This activity adds the second marketplace role to an existing account without duplicating identity. Kinetix activates the role when its required profile is complete and, for a first Freelancer activation, grants 10 starting credits and, if identity is already approved, a bonus of 2 credits. Missing fields keep the role inactive, no grant is ever repeated, and Administrator accounts cannot perform this activity. This use case is implemented in increment 1.

![Activity diagram for UC-07 Activate second marketplace role](../diagrams/activity/UC-07.png)

### Activity Diagram: UC-08 Request mock identity verification

This activity places a mock identity request in the Administrator review queue. Kinetix accepts only a declaration and a synthetic reference, and never a real identity number, image or biometric. Invalid input is corrected, an unready account or a repeated request is refused, and the account remains restricted from publishing, hiring and proposing until a decision is made. This use case is implemented in increment 1.

![Activity diagram for UC-08 Request mock identity verification](../diagrams/activity/UC-08.png)

### Activity Diagram: UC-10 Manage own support ticket

This activity lets a Marketplace User obtain support and follow the conversation. Kinetix stores the ticket before the AI Service suggests a category and priority, so an unavailable suggestion leaves a visible untriaged ticket. A reply within seven days of resolution reopens the ticket, while a later reply creates a linked follow-up. A payment problem is also raised as a project concern, because a ticket alone never holds money. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-10 Manage own support ticket](../diagrams/activity/UC-10.png)

### Activity Diagram: UC-11 Submit governance feedback and vote

This activity collects suggestions and votes from marketplace accounts. Kinetix records a new suggestion as Submitted, or counts a vote when the account has not yet voted for that suggestion, whichever role is active. A repeated vote changes nothing, and an issue report is routed to support instead of being published as a suggestion. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-11 Submit governance feedback and vote](../diagrams/activity/UC-11.png)

### Activity Diagram: UC-12 Manage workspace tasks

This activity coordinates milestone tasks between both project parties. Either party may describe a task (the Client in this diagram), but only the hired Freelancer may start and submit it, and only after the parent milestone is funded. A delivery that needs revision returns to In Progress, and a change to contractual criteria, amounts or dates is refused because it requires an amendment. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-12 Manage workspace tasks](../diagrams/activity/UC-12.png)

### Activity Diagram: UC-13 Use project chat and file references

This activity supports authenticated conversation between the two project parties. Kinetix stores every original message and, after 50 new human messages, requests a summary from the AI Service. A confident summary is pinned automatically, an uncertain one waits for a project party, and a failed summary leaves the conversation unchanged. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-13 Use project chat and file references](../diagrams/activity/UC-13.png)

### Activity Diagram: UC-14 Propose contract or PRD amendment

This activity proposes a formal change to work that has not been accepted. Kinetix protects accepted and paid milestones, obtains a drafted amendment from the AI Service and asks both parties to review the same version. The current terms remain effective until both acknowledge, and an unavailable draft is kept for a retry. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-14 Propose contract or PRD amendment](../diagrams/activity/UC-14.png)

### Activity Diagram: UC-15 Review and acknowledge amendment

This activity makes an amendment effective only by mutual consent. Both parties review the identical version independently, and Kinetix activates it only when both acknowledge it. A rejection, an edited version or a conflict with held funds leaves the current terms in force, and added work waits for its additional funding. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-15 Review and acknowledge amendment](../diagrams/activity/UC-15.png)

### Activity Diagram: UC-18 Export permitted PDF or CSV report

This activity produces a report that contains only records the requesting account may read. Kinetix applies the same row and field permissions as for normal access, always excludes private evidence and secrets, and records the export. A request above 5,000 rows is refused until its filters are narrowed. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-18 Export permitted PDF or CSV report](../diagrams/activity/UC-18.png)

### Activity Diagram: UC-19 Raise project concern or cancellation request

This activity protects project funds as soon as a party reports a concern or asks to cancel. For a contracted project, Kinetix freezes all unsettled escrow at once and alerts the Administrator and both parties. A Client may cancel before hiring, which closes applications and returns eligible credits, and settled payments are never reversed automatically. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-19 Raise project concern or cancellation request](../diagrams/activity/UC-19.png)

### Activity Diagram: UC-21 Generate and clarify structured PRD

This activity turns the Client's brief into a versioned PRD draft. The AI Service structures the brief, judges the clarity of acceptance criteria and comments on the budget, while Kinetix calculates coverage, creep risk and the budget rating with fixed rules. If generation is unavailable the brief is preserved for a retry, and a missing advisory result is marked and never replaced by an invented value. This use case is implemented in increment 1.

![Activity diagram for UC-21 Generate and clarify structured PRD](../diagrams/activity/UC-21.png)

### Activity Diagram: UC-22 Approve PRD and publish eligible project

This activity controls the publication of a project. The verified Client approves one exact PRD version, and Kinetix publishes it only when the checklist (all 14 core items and at least 16 of 20) and the risk screening both succeed. Content with a risk of 70 or more, a confidence below the configured threshold or any rule signal is held for an Administrator. An unavailable screening leaves the version unpublished for a retry, and a version is never published over a newer published one. This use case is implemented in increment 1.

![Activity diagram for UC-22 Approve PRD and publish eligible project](../diagrams/activity/UC-22.png)

### Activity Diagram: UC-23 Run and review talent matching

This activity ranks eligible Freelancers for a published PRD. Kinetix filters out ineligible profiles, combines semantic similarity with fixed weights and stores a stable ranking with explanations. A project sends at most five free priority invitations in total, only to people who are still eligible and not rejected, and an uncertain shortlist sends none until the Client confirms it. Unavailable matching keeps earlier rankings, and an empty result is reported honestly. This use case is implemented in increment 1.

![Activity diagram for UC-23 Run and review talent matching](../diagrams/activity/UC-23.png)

### Activity Diagram: UC-24 Shortlist, reject or invite matched talent

This activity records the Client's judgment of each matched candidate. Shortlisting and rejection are stored as feedback, while an invitation is sent once to a candidate who is still eligible. An ordinary invitation does not carry the priority credit exemption, and no decision awards a contract or retrains the AI. This use case is implemented in increment 1.

![Activity diagram for UC-24 Shortlist, reject or invite matched talent](../diagrams/activity/UC-24.png)

### Activity Diagram: UC-26 Negotiate proposal counter-offer

This activity negotiates amount, date, revision allowance or deliverables before a contract exists. Kinetix stores each counter-offer as a version, and the other party accepts it, rejects it or answers with new terms; the diagram shows an offer from the Client, and the roles can be exchanged. A material change to the PRD needs a new Client approval, and agreed terms bind nobody until both parties acknowledge a contract. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-26 Negotiate proposal counter-offer](../diagrams/activity/UC-26.png)

### Activity Diagram: UC-27 Select proposal and request contract draft

This activity places one proposal in the project's single pending-contract position and obtains a contract draft. Choosing a different applicant before mutual approval voids the earlier draft. A project with a finalized hire cannot select again, and an unavailable draft remains pending for a retry. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-27 Select proposal and request contract draft](../diagrams/activity/UC-27.png)

### Activity Diagram: UC-28 Review and acknowledge initial contract

This activity forms the contract. Both parties review the identical draft in parallel, and only two acknowledgments of the same version lock the contract, finalize the hire and create the workspace. A rejection leaves no active contract, and an edited draft clears earlier acknowledgments. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-28 Review and acknowledge initial contract](../diagrams/activity/UC-28.png)

### Activity Diagram: UC-29 Fund a simulated milestone

This activity funds one milestone with simulated money before work begins. The Client agrees to the base amount plus the eight percent Client fee, and Kinetix allocates escrow only after a verified confirmation from the payment test service. Failed, mismatched or repeated confirmations never create a balance. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-29 Fund a simulated milestone](../diagrams/activity/UC-29.png)

### Activity Diagram: UC-30 Review delivery and QA evidence

This activity supports the Client's informed decision about a delivery. Kinetix provides the submitted version, its effective criteria and the original QA result, including the limits of the automated inspection. The Client then requests a revision or proceeds to acceptance, which needs a reasoned override when QA failed or is uncertain. An absent QA result keeps the decision pending. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-30 Review delivery and QA evidence](../diagrams/activity/UC-30.png)

### Activity Diagram: UC-31 Request delivery revision

This activity returns a delivery for correction within the agreed limits. The Client names the unmet criteria, and Kinetix preserves the earlier submission and QA report before reopening the milestone. Additional scope or an exhausted allowance requires an amendment, and silence never counts as a rejection or a release. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-31 Request delivery revision](../diagrams/activity/UC-31.png)

### Activity Diagram: UC-32 Accept milestone delivery

This activity records the Client's explicit acceptance of one delivery version. A failed or uncertain QA result needs a separate recorded override, and payment is evaluated independently after acceptance. A project hold preserves the acceptance but blocks the release, and silence is never treated as acceptance. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-32 Accept milestone delivery](../diagrams/activity/UC-32.png)

### Activity Diagram: UC-33 Override failed or uncertain QA

This activity lets the Client accept a delivery despite a failed or uncertain QA result. The override needs a reason and is stored beside the original result, which is never altered. A missing QA result cannot be overridden, and funding and hold rules continue to apply. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-33 Override failed or uncertain QA](../diagrams/activity/UC-33.png)

### Activity Diagram: UC-36 Submit competence evidence for review

This activity submits a certificate or similar evidence for Administrator review. Kinetix checks the credential details and identifies the file by its content, then stores it privately with the status Pending. Invalid details and unsupported or oversized files are refused until corrected, and an issuer score is recorded only when the issuer supplied one. This use case is implemented in increment 1.

![Activity diagram for UC-36 Submit competence evidence for review](../diagrams/activity/UC-36.png)

### Activity Diagram: UC-39 Submit or update eligible proposal

This activity publishes a structured proposal after all required checks. A first ordinary proposal reserves one credit that is charged only on publication, while priority invitations and edits are free. Suspicious or uncertain results wait for an Administrator, unavailable checks stay pending, and the previous valid version remains visible during an update. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-39 Submit or update eligible proposal](../diagrams/activity/UC-39.png)

### Activity Diagram: UC-41 Submit milestone deliverable

This activity submits evidence for one funded milestone. Kinetix checks file limits, stores an immutable submission version and starts the QA evaluation. Invalid files are corrected, and an unavailable evaluation leaves the submission pending without duplicating reports or payments. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-41 Submit milestone deliverable](../diagrams/activity/UC-41.png)

### Activity Diagram: UC-43 Review uncertain conversation summary

This activity applies human judgment to a low-confidence conversation summary. One project party compares the candidate with the original messages and approves or rejects it, and Kinetix pins only an approved version. An earlier decision is never overwritten, and a summary never creates tasks, changes terms or releases money. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-43 Review uncertain conversation summary](../diagrams/activity/UC-43.png)

### Activity Diagram: UC-44 Manage account access and enforcement

This activity allows an Administrator to warn, restrict, suspend or restore a marketplace account. Every decision needs a reason and is recorded with its actor and time, and the account holder is notified. AI risk indicators are evidence only, so they never change an account automatically, and suspended users keep access to their own history. This use case is implemented in increment 1.

![Activity diagram for UC-44 Manage account access and enforcement](../diagrams/activity/UC-44.png)

### Activity Diagram: UC-45 Review mock identity request

This activity decides a pending mock identity request. The Administrator approves or rejects it with a reason, and Kinetix updates marketplace eligibility and informs the owner. Approval grants a bonus of 2 credits once when the Freelancer profile is complete, while rejection permits a corrected request. The decision never claims real identity certification. This use case is implemented in increment 1.

![Activity diagram for UC-45 Review mock identity request](../diagrams/activity/UC-45.png)

### Activity Diagram: UC-46 Review competence evidence

This activity decides whether submitted evidence may support a Freelancer's competence record. The Administrator reads the private file, an access that is logged, and approves, rejects or later revokes it with a reason. Only approved and unexpired evidence contributes points, a repeated decision is refused, and raw files stay private after approval. This use case is implemented in increment 1.

![Activity diagram for UC-46 Review competence evidence](../diagrams/activity/UC-46.png)

### Activity Diagram: UC-47 Review held submissions and fraud flags

This activity resolves a submission that screening or scoring held. The Administrator judges the returned risk evidence and gives a reason, and Kinetix rechecks every publication condition, including that no newer version is already published, before it exposes the content. An absent result cannot be replaced by human approval. The review of held project postings exists, while the review of held proposals is designed only. This use case is partly implemented in increment 1.

![Activity diagram for UC-47 Review held submissions and fraud flags](../diagrams/activity/UC-47.png)

### Activity Diagram: UC-48 Triage and respond to support tickets

This activity moves a ticket from triage to resolution. The Administrator confirms or corrects the suggested category and priority, then answers or asks for information until the problem is resolved. Tickets without an answer for 24 hours are flagged, and a payment concern is handled through held-fund review instead of through ticket text. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-48 Triage and respond to support tickets](../diagrams/activity/UC-48.png)

### Activity Diagram: UC-49 Moderate reported content and feedback

This activity handles reported messages and suggestions. The Administrator hides or restores content, or updates a suggestion's status, always with a reason, and Kinetix keeps the original. Measures against an account use the separate enforcement activity, and moderation can never remove financial, contract or audit records. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-49 Moderate reported content and feedback](../diagrams/activity/UC-49.png)

### Activity Diagram: UC-50 Inspect project records for authorized review

This activity gives an Administrator controlled access to private project records. A stated support, fraud or payment purpose is recorded before any record is provided, and secrets are always withheld. A missing or unrelated purpose is refused, and inspection alone cannot change acceptance, QA results or balances. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-50 Inspect project records for authorized review](../diagrams/activity/UC-50.png)

### Activity Diagram: UC-51 Resolve held funds and project concerns

This activity settles a concern on a frozen project. A recently authenticated Administrator chooses release, refund or final partial settlement for the unsettled funds, and Kinetix divides them so that every rupee is accounted for. The project hold is lifted only when no other concern requires it, and settled payments are not reopened. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-51 Resolve held funds and project concerns](../diagrams/activity/UC-51.png)

### Activity Diagram: UC-52 Configure governed AI registry

This activity changes the configuration of one of the twelve fixed AI functions or the shared token budget. Kinetix validates the change, stores the new configuration with its reason and applies it only to later jobs. Saved results keep the version that produced them, and no function can be added or exempted from human review. This use case is implemented in increment 1.

![Activity diagram for UC-52 Configure governed AI registry](../diagrams/activity/UC-52.png)

### Activity Diagram: UC-54 Inspect and export audit history

This activity provides accountable access to the append-only audit history. The Administrator states a purpose, and Kinetix records the access itself before returning permitted events. An access without a purpose is refused, an export is limited to 5,000 rows without secrets, and no role can alter or delete a committed event. This use case is implemented in increment 1.

![Activity diagram for UC-54 Inspect and export audit history](../diagrams/activity/UC-54.png)

### Activity Diagram: UC-55 Execute governed AI assistance

This supporting activity runs every AI function under the same controls. Kinetix validates the input, reuses a valid cached result, and otherwise applies budget, rate and concurrency limits before calling the provider at most three times within 120 seconds. An unusable answer ends in a failed job rather than an invented result, and low confidence is routed to a human. Six of the twelve functions run through this activity, and the other six are designed only. This use case is partly implemented in increment 1.

![Activity diagram for UC-55 Execute governed AI assistance](../diagrams/activity/UC-55.png)

### Activity Diagram: UC-56 Verify proposed posting or proposal

This supporting activity screens content before publication. Kinetix checks eligibility and fixed rules, then obtains a risk assessment, and clears only content with a risk below 70, a confidence at or above the configured threshold and no rule signal. Any other returned result is held for an Administrator, and a missing result stays pending. The screening of project postings exists, while the screening of proposals is designed only. This use case is partly implemented in increment 1.

![Activity diagram for UC-56 Verify proposed posting or proposal](../diagrams/activity/UC-56.png)

### Activity Diagram: UC-57 Score proposed application

This supporting activity scores one proposal version before it becomes visible. Five components are combined with fixed weights, and the score is stored with the version that it describes. A low score never rejects a proposal automatically, a low-confidence score waits for an Administrator, and an unavailable score cannot be invented. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-57 Score proposed application](../diagrams/activity/UC-57.png)

### Activity Diagram: UC-58 Evaluate formal milestone submission

This supporting activity evaluates a submission against the contract version in force. The AI Service rates criteria and readable evidence, and Kinetix combines five weighted components and applies the mandatory gate. A pass needs a score of at least 80 and every mandatory item, failed jobs remain retryable, and uploaded code is never executed. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-58 Evaluate formal milestone submission](../diagrams/activity/UC-58.png)

### Activity Diagram: UC-59 Settle an eligible milestone

This supporting activity pays an accepted milestone from simulated escrow. It starts when the last of four conditions becomes true and commits one internal transfer within 60 seconds. A hold blocks the release until it is removed, a failure leaves the milestone Approved for a retry, and repeated triggers cannot pay twice. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-59 Settle an eligible milestone](../diagrams/activity/UC-59.png)

### Activity Diagram: UC-60 Allocate a held escrow settlement

This supporting activity divides held funds according to an Administrator's decision. The earned base determines the Freelancer's net amount, the platform fees and the Client refund, which together always equal the original funding. An empty allocation moves no money, and an invalid or repeated request cannot change a settled allocation. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-60 Allocate a held escrow settlement](../diagrams/activity/UC-60.png)

### Activity Diagram: UC-61 Award completion evidence and credits

This supporting activity rewards a successfully completed project. It requires every milestone to be accepted and fully paid with no project hold, and it records the awards only once. Partial, refunded or canceled work earns nothing, and an overridden QA result still contributes its original score. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-61 Award completion evidence and credits](../diagrams/activity/UC-61.png)

### Activity Diagram: UC-62 Deliver account and project notifications

This supporting activity informs affected users about important events. Kinetix stores the in-app notice first and then requests email delivery, immediately for most events and as a digest for chat messages still unread after 15 minutes. A failed delivery is retried up to three times within ten minutes and then reported, and it never reverses the original event. In-app notices and queued email exist, while external delivery, retries and digests are designed only. This use case is partly implemented in increment 1.

![Activity diagram for UC-62 Deliver account and project notifications](../diagrams/activity/UC-62.png)

### Activity Diagram: UC-64 Apply proposal credit accounting

This supporting activity keeps proposal credits correct for every originating event. A priority invitation or edit is free, while a first ordinary proposal reserves one credit that is charged once on publication. Missing credit blocks the proposal, and a refund above the cap of 20 stays owed until there is room. The one-time grants for role activation and a verified profile exist, while reservations, charges and refunds are designed only. This use case is partly implemented in increment 1.

![Activity diagram for UC-64 Apply proposal credit accounting](../diagrams/activity/UC-64.png)

### Activity Diagram: UC-65 Withdraw own proposal

This activity lets a Freelancer withdraw a proposal that has not become a contract. Kinetix closes the application and keeps its full history, and it releases a credit only when the proposal was never published. Contracted work cannot be withdrawn in this way and uses the cancellation process. This use case is designed only and is not implemented in increment 1.

![Activity diagram for UC-65 Withdraw own proposal](../diagrams/activity/UC-65.png)
