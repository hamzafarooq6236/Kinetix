### Sequence Diagram: UC-01 Register marketplace account

The Visitor submits registration details and AccountService validates them. A valid request creates the Account, a single-use AccountToken and a queued confirmation email in one transaction. An invalid or duplicate request creates nothing. This use case is implemented in increment 1.

![Sequence diagram for UC-01 Register marketplace account](../diagrams/sequence/UC-01.png)

### Sequence Diagram: UC-02 Confirm email address

AccountService consumes the link token exactly once before the Account is confirmed. An invalid, used or expired token changes nothing, and the holder can ask for a replacement, which cancels the earlier link. A replacement is refused silently after three links of any purpose in 15 minutes, so the response never reveals whether the address exists. This use case is implemented in increment 1.

![Sequence diagram for UC-02 Confirm email address](../diagrams/sequence/UC-02.png)

### Sequence Diagram: UC-05 Recover account access

The response to a recovery request is the same for known and unknown addresses, and no link is issued after three links of any purpose in 15 minutes. A valid reset link changes the password, cancels a pending email-change link, revokes every session and notifies the holder. A weak password is refused before the link is used, and the audit record of the same transaction is omitted from the figure. This use case is implemented in increment 1.

![Sequence diagram for UC-05 Recover account access](../diagrams/sequence/UC-05.png)

### Sequence Diagram: UC-07 Activate second marketplace role

The figure shows a Client who activates the Freelancer role. ProfileService validates the profile, activates the role on the same account and asks CreditService for the one-time grants; each CreditEvent has a unique key, so a grant is never issued twice. An incomplete profile leaves the role inactive, and activating the Client role follows the same path without credits. The audit record is omitted from the figure. This use case is implemented in increment 1.

![Sequence diagram for UC-07 Activate second marketplace role](../diagrams/sequence/UC-07.png)

### Sequence Diagram: UC-08 Request mock identity verification

VerificationService first checks that the reference is synthetic and declared, then checks the Account and sets its identity status to Pending before it stores the request. An account without a confirmed email or active role profile, or with a request already pending or approved, is refused. Real identity numbers and documents are never collected. This use case is implemented in increment 1.

![Sequence diagram for UC-08 Request mock identity verification](../diagrams/sequence/UC-08.png)

### Sequence Diagram: UC-10 Manage own support ticket

SupportService stores the ticket before it asks CAP-08 for a category and priority. When triage is unavailable the ticket remains visible to the Admin as untriaged. The owner can reply, and can reopen the ticket within seven days of resolution. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-10 Manage own support ticket](../diagrams/sequence/UC-10.png)

### Sequence Diagram: UC-11 Submit governance feedback and vote

The user either posts a suggestion or votes for an existing one. SupportService permits one vote for each account and suggestion, so switching the active role cannot add another vote. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-11 Submit governance feedback and vote](../diagrams/sequence/UC-11.png)

### Sequence Diagram: UC-12 Manage workspace tasks

Both parties can create and edit task text, and every change is kept as a TaskChange. Movement on the board is checked against the role of the person and the funding state of the milestone. A task edit never changes a contractual amount, date or criterion. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-12 Manage workspace tasks](../diagrams/sequence/UC-12.png)

### Sequence Diagram: UC-13 Use project chat and file references

CollaborationService stores the original message and notifies the other party before it answers. After 50 new human messages it starts a CAP-09 summary in the background, which is pinned automatically only when its confidence reaches 0.75. A failed summary leaves the chat unchanged, and an uncertain one waits for UC-43. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-13 Use project chat and file references](../diagrams/sequence/UC-13.png)

### Sequence Diagram: UC-14 Propose contract or PRD amendment

Either party proposes changed terms with a reason. ContractService refuses changes to accepted or paid work, obtains a CAP-05 draft and stores it as a new contract version. The current terms stay effective until both parties acknowledge the new version. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-14 Propose contract or PRD amendment](../diagrams/sequence/UC-14.png)

### Sequence Diagram: UC-15 Review and acknowledge amendment

Each acknowledgment refers to one exact version. The amendment is activated only after both parties acknowledge it and no project hold affects the funds. The superseded version is preserved. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-15 Review and acknowledge amendment](../diagrams/sequence/UC-15.png)

### Sequence Diagram: UC-18 Export permitted PDF or CSV report

DashboardService applies the same row and field permissions as the dashboard before it creates a file. Requests above 5,000 rows are refused with a filtering message. Every export is recorded. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-18 Export permitted PDF or CSV report](../diagrams/sequence/UC-18.png)

### Sequence Diagram: UC-19 Raise project concern or cancellation request

For a contracted project PaymentService stores the concern and immediately holds every unsettled allocation. Both parties and the Admin are notified, and settled payments are not reversed. A Client who cancels before hiring instead closes the project, which returns eligible proposal credits through UC-64. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-19 Raise project concern or cancellation request](../diagrams/sequence/UC-19.png)

### Sequence Diagram: UC-21 Generate and clarify structured PRD

The interface saves the brief and asks ScopingService to generate a version. AG-01 is mandatory: if it fails, no version is created and the saved brief is unchanged. CAP-01 and the optional CAP-02 budget advice only add advisory scores, and a suggestion enters the brief only when the Client chooses it. This use case is implemented in increment 1.

![Sequence diagram for UC-21 Generate and clarify structured PRD](../diagrams/sequence/UC-21.png)

### Sequence Diagram: UC-22 Approve PRD and publish eligible project

ScopingService accepts approval only for the latest version that passes the 14 core and 16 of 20 item gate, and then CAP-07 screening decides. Content is held when risk is 70 or more, confidence is below the configured threshold or a rule signal exists, and a missing result publishes nothing. publish() refuses when a newer version is already published. The human outcome of the AI call, the superseding of an earlier version, notification and audit belong to the same transactions and are omitted from the figure. This use case is implemented in increment 1.

![Sequence diagram for UC-22 Approve PRD and publish eligible project](../diagrams/sequence/UC-22.png)

### Sequence Diagram: UC-23 Run and review talent matching

AG-02 supplies semantic similarity, and MatchingService applies the eligibility rules and fixed weights and stores each ranking as a new MatchRun. A project receives at most five free priority invitations in total, only for candidates who are still eligible and were not rejected. A low-confidence ranking sends them only after the Client confirms the shortlist; if AG-02 fails, the earlier ranking is kept. This use case is implemented in increment 1.

![Sequence diagram for UC-23 Run and review talent matching](../diagrams/sequence/UC-23.png)

### Sequence Diagram: UC-24 Shortlist, reject or invite matched talent

The Client's decision is stored on the MatchResult as feedback and never awards a contract. An Invited decision creates one ordinary invitation per Freelancer and project, which still costs a proposal credit; only the five priority invitations of UC-23 are free. A candidate who is no longer eligible cannot be invited. This use case is implemented in increment 1.

![Sequence diagram for UC-24 Shortlist, reject or invite matched talent](../diagrams/sequence/UC-24.png)

### Sequence Diagram: UC-26 Negotiate proposal counter-offer

Either party sends a counter-offer that names the changed amount, date, revision allowance or clarification, and the other party answers it. Acceptance creates a new proposal version, while rejection keeps the earlier terms. Agreed terms are not a contract until both parties acknowledge one. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-26 Negotiate proposal counter-offer](../diagrams/sequence/UC-26.png)

### Sequence Diagram: UC-27 Select proposal and request contract draft

A project has one selection slot, so selecting another proposal voids the previous pending draft. CAP-05 writes the draft terms, which are stored as the first version inside the new Contract. Drafting failure keeps the selection and allows a retry. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-27 Select proposal and request contract draft](../diagrams/sequence/UC-27.png)

### Sequence Diagram: UC-28 Review and acknowledge initial contract

Both parties acknowledge the same contract version. The second acknowledgment activates the version, locks the contract and opens the workspace. The sole hire is then final and the other applications are closed. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-28 Review and acknowledge initial contract](../diagrams/sequence/UC-28.png)

### Sequence Diagram: UC-29 Fund a simulated milestone

The Client confirms the displayed base, fee and total before the Stripe test session starts. Funds are allocated only after a verified notification that has not been processed before. An invalid or failed notification leaves the milestone unfunded. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-29 Fund a simulated milestone](../diagrams/sequence/UC-29.png)

### Sequence Diagram: UC-30 Review delivery and QA evidence

The Client reads the delivered files and agreed criteria together with the original QA report. When the report is unavailable the interface shows that QA is pending and does not invent a result. The available decisions lead to UC-31, UC-32 or UC-33. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-30 Review delivery and QA evidence](../diagrams/sequence/UC-30.png)

### Sequence Diagram: UC-31 Request delivery revision

The Client names the unmet agreed criterion. Within the agreed allowance the milestone returns to Active and its tasks return to In Progress, while the earlier submission and report remain. Further revisions require an amendment. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-31 Request delivery revision](../diagrams/sequence/UC-31.png)

### Sequence Diagram: UC-32 Accept milestone delivery

Ordinary acceptance needs a completed and passing QA report. QaService records the decision, approves the milestone and asks PaymentService to evaluate the release conditions. A failed or uncertain result directs the Client to the override in UC-33. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-32 Accept milestone delivery](../diagrams/sequence/UC-32.png)

### Sequence Diagram: UC-33 Override failed or uncertain QA

The override needs a returned QA result and a written reason. It is stored as a separate DeliveryDecision, so the original score and verdict never change. Funding and hold conditions still apply before payment. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-33 Override failed or uncertain QA](../diagrams/sequence/UC-33.png)

### Sequence Diagram: UC-36 Submit competence evidence for review

VerificationService checks dates, size and the real file content before the file is stored privately. A valid submission creates Pending evidence. It does not affect competency points until an Admin approves it. This use case is implemented in increment 1.

![Sequence diagram for UC-36 Submit competence evidence for review](../diagrams/sequence/UC-36.png)

### Sequence Diagram: UC-39 Submit or update eligible proposal

The proposal is stored as a version and one credit is reserved unless a priority invitation applies. The version becomes visible only after CAP-07 screening and CAP-04 scoring return acceptable results. The credit is charged once, at first publication. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-39 Submit or update eligible proposal](../diagrams/sequence/UC-39.png)

### Sequence Diagram: UC-41 Submit milestone deliverable

WorkspaceService validates every file before it stores an immutable submission. The milestone moves to Submitted and QA starts automatically. If QA is unavailable the submission stays pending and can be evaluated again without a duplicate report. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-41 Submit milestone deliverable](../diagrams/sequence/UC-41.png)

### Sequence Diagram: UC-43 Review uncertain conversation summary

One project party compares the uncertain summary with the original messages. Only an approved version is pinned, and the human outcome is recorded against the AI call. A summary cannot change a task, contract or payment. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-43 Review uncertain conversation summary](../diagrams/sequence/UC-43.png)

### Sequence Diagram: UC-44 Manage account access and enforcement

The Admin records a warning, restriction, suspension or restoration with a reason. AccountService refuses to change an Admin account or to act without a reason. The status change, notice and audit record are committed together. This use case is implemented in increment 1.

![Sequence diagram for UC-44 Manage account access and enforcement](../diagrams/sequence/UC-44.png)

### Sequence Diagram: UC-45 Review mock identity request

A pending request can be decided once and only with a reason. Approval updates the shared identity status and may release the one-time verified-profile credits. The decision is also audited in the same transaction, which is omitted from the figure for readability. This use case is implemented in increment 1.

![Sequence diagram for UC-45 Review mock identity request](../diagrams/sequence/UC-45.png)

### Sequence Diagram: UC-46 Review competence evidence

Opening the private file is logged before its content is returned. Pending evidence can be approved or rejected, and approved evidence can later be revoked. Competency points are calculated from evidence that is approved and unexpired at that moment. This use case is implemented in increment 1.

![Sequence diagram for UC-46 Review competence evidence](../diagrams/sequence/UC-46.png)

### Sequence Diagram: UC-47 Review held submissions and fraud flags

The Admin reviews a held screening with its risk, confidence and reasons and decides with a reason; ScopingService records the human outcome and, on acceptance, repeats the publication checks. publish() refuses when a newer version is already published, the gate fails or the owner is no longer eligible, and then nothing changes. Increment 1 implements this review for held project postings, while held proposals follow when Module 4 is built. This use case is partly implemented in increment 1.

![Sequence diagram for UC-47 Review held submissions and fraud flags](../diagrams/sequence/UC-47.png)

### Sequence Diagram: UC-48 Triage and respond to support tickets

The Admin confirms or corrects the suggested category and priority and then replies. Each state change is kept on the ticket and the owner is notified. Ticket text never changes an escrow balance. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-48 Triage and respond to support tickets](../diagrams/sequence/UC-48.png)

### Sequence Diagram: UC-49 Moderate reported content and feedback

The Admin decides a content report with a reason and the affected user is notified. Account enforcement is a separate decision made through AccountService. Moderation cannot remove financial, contract or audit history. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-49 Moderate reported content and feedback](../diagrams/sequence/UC-49.png)

### Sequence Diagram: UC-50 Inspect project records for authorized review

The Admin must state a purpose, and the access is recorded before any project record is returned. The review reads the contract context and QA history only. It cannot change acceptance, QA results or balances. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-50 Inspect project records for authorized review](../diagrams/sequence/UC-50.png)

### Sequence Diagram: UC-51 Resolve held funds and project concerns

A recently authenticated Admin enters the earned base and reason for each held allocation, and PaymentService divides it as shown in UC-60. Each concern is resolved separately. The hold is lifted only when no unresolved concern remains, and settled payments are never reopened. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-51 Resolve held funds and project concerns](../diagrams/sequence/UC-51.png)

### Sequence Diagram: UC-52 Configure governed AI registry

Only the threshold, model and shared budget can be changed, always with a reason. A change raises the configuration version and applies to future calls. Saved results keep the version that produced them, and no thirteenth function can be added. This use case is implemented in increment 1.

![Sequence diagram for UC-52 Configure governed AI registry](../diagrams/sequence/UC-52.png)

### Sequence Diagram: UC-54 Inspect and export audit history

Every view and export needs a purpose, and AuditService records the access as its own AuditEvent before any record is returned. An export uses the same inspection operation and writes at most 5,000 rows to CSV, while a view shows the latest 100. A request without a purpose is refused, and a database trigger prevents changes to committed records. This use case is implemented in increment 1.

![Sequence diagram for UC-54 Inspect and export audit history](../diagrams/sequence/UC-54.png)

### Sequence Diagram: UC-55 Execute governed AI assistance

The calling service, here ScopingService, asks AiService to execute a registered function; AiService checks the cache, budget and quotas, makes at most three attempts and validates the answer. Every job, including a cache hit, is recorded as an AiCall, and the AI Model Provider is contacted only when a key is configured, otherwise OfflineAiProvider answers through the same interface. Increment 1 implements six of the twelve registered functions. This use case is partly implemented in increment 1.

![Sequence diagram for UC-55 Execute governed AI assistance](../diagrams/sequence/UC-55.png)

### Sequence Diagram: UC-56 Verify proposed posting or proposal

The posting path is started by UC-22: ScopingService combines rule signals with the CAP-07 result and stores a Screening. Content is held when risk is 70 or more, confidence is below the configured threshold or a rule signal exists, and a missing result leaves the version pending a retry. Increment 1 implements the checks for project postings; the proposal path of UC-39 is designed only. This use case is partly implemented in increment 1.

![Sequence diagram for UC-56 Verify proposed posting or proposal](../diagrams/sequence/UC-56.png)

### Sequence Diagram: UC-57 Score proposed application

CAP-04 returns the five component scores, which are stored with the proposal version. A low-confidence score waits for an Admin, and a missing score blocks publication. The score never rejects or awards a proposal. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-57 Score proposed application](../diagrams/sequence/UC-57.png)

### Sequence Diagram: UC-58 Evaluate formal milestone submission

A formal submission starts the evaluation without a human actor. AG-03 evaluates the effective criteria and CAP-06 writes the gaps. The original report is stored unchanged, and a failed job leaves the milestone in Submitted for a retry. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-58 Evaluate formal milestone submission](../diagrams/sequence/UC-58.png)

### Sequence Diagram: UC-59 Settle an eligible milestone

The release is evaluated whenever the last condition may have become true. For base M and rounded fee f(M), the ledger assigns M - f(M) to the Freelancer and 2f(M) to the platform. The milestone becomes Paid only after the transfer commits, and unique event keys prevent a second transfer. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-59 Settle an eligible milestone](../diagrams/sequence/UC-59.png)

### Sequence Diagram: UC-60 Allocate a held escrow settlement

The Admin decision in UC-51 reaches PaymentService through the interface. For earned base E, the allocation is E - f(E) to the Freelancer, 2f(E) to the platform and the remainder to the Client, which equals the original funding. All entries commit together or none does. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-60 Allocate a held escrow settlement](../diagrams/sequence/UC-60.png)

### Sequence Diagram: UC-61 Award completion evidence and credits

PaymentService requests the award after the last milestone is paid. VerificationService completes the contract and issues one certificate, which supplies the original QA score for competency. A repeated event finds the existing award and adds nothing. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-61 Award completion evidence and credits](../diagrams/sequence/UC-61.png)

### Sequence Diagram: UC-62 Deliver account and project notifications

A business service, here PaymentService, asks NotificationService to store the in-app notice and the email before delivery starts. A background delivery job then tries at most three times within ten minutes, and a final failure is shown to the Admin without undoing the business event. Increment 1 implements the stored in-app notices and the queued email; delivery to the external service is designed only. This use case is partly implemented in increment 1.

![Sequence diagram for UC-62 Deliver account and project notifications](../diagrams/sequence/UC-62.png)

### Sequence Diagram: UC-64 Apply proposal credit accounting

ProposalService asks CreditService to reserve a credit before the checks and to charge it at first publication, while a priority invitation is recorded as a free exemption. A failed or withdrawn publication releases the reservation, and every CreditEvent has a unique key, so a repeated event never charges or refunds twice. Increment 1 implements the credit grants; reservation, charge and refund are designed. This use case is partly implemented in increment 1.

![Sequence diagram for UC-64 Apply proposal credit accounting](../diagrams/sequence/UC-64.png)

### Sequence Diagram: UC-65 Withdraw own proposal

The Freelancer can withdraw a proposal that has not become a contract. An unpublished proposal releases its reserved credit, while a charged credit is not returned. The proposal versions are preserved. This use case is designed only and is not yet implemented.

![Sequence diagram for UC-65 Withdraw own proposal](../diagrams/sequence/UC-65.png)
