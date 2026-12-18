"""Sequence diagram texts. `A>B op` call, `A*B` create, `A~B text` return, `alt/opt/loop [guard]`, `else [guard]`, `end`.
An operation without brackets is expanded to the signature declared in class_model.py."""
ALIAS = dict(AC="AccountService", PF="ProfileService", VF="VerificationService", SC="ScopingService", MT="MatchingService", CR="CreditService", PR="ProposalService",
             CT="ContractService", WS="WorkspaceService", PY="PaymentService", QA="QaService", DB="DashboardService", CO="CollaborationService", SP="SupportService",
             NT="NotificationService", AI="AiService", AU="AuditService", PV="AiProvider")
EXTERNAL = dict(XAI="AI Model Provider", XST="Stripe Test Service", XEM="Email Delivery Service")

# id, name, built, human actor or "", description, messages
SPECS = [
("UC-01", "Register marketplace account", True, "Visitor", "The Visitor submits registration details and AccountService validates them. A valid request creates the Account, a single-use AccountToken and a queued confirmation email in one transaction. An invalid or duplicate request creates nothing.", """
A>U submit name, email, password, role
U>AC register
alt [input invalid or email already used]
AC~U reason
U~A show correction
else [input valid]
AC*Account
AC*AccountToken
AC>NT queueEmail
AC>AU audit
AC~U account id
U~A ask for email confirmation
end"""),
("UC-02", "Confirm email address", True, "Account Holder", "AccountService consumes the link token exactly once before the Account is confirmed. An invalid, used or expired token changes nothing, and the holder can ask for a replacement, which cancels the earlier link. A replacement is refused silently after three links of any purpose in 15 minutes, so the response never reveals whether the address exists.", """
A>U open confirmation link
U>AC confirmEmail
AC>AccountToken consume
alt [token valid, unused and not expired]
AccountToken~AC account
AC>Account confirmEmail
AC>AU audit
AC~U confirmed
U~A show sign-in page
else [token refused]
AccountToken~AC refused
AC~U link is invalid
U~A offer a new link
end
opt [holder requests a new link]
A>U enter email address
U>AC requestLink(email, ConfirmEmail)
opt [unconfirmed account, fewer than 3 links of any purpose in 15 minutes]
AC>AccountToken consume
AC*AccountToken_new
AC>NT queueEmail
end
AC~U neutral response
U~A show neutral message
end"""),
("UC-05", "Recover account access", True, "Account Holder", "The response to a recovery request is the same for known and unknown addresses, and no link is issued after three links of any purpose in 15 minutes. A valid reset link changes the password, cancels a pending email-change link, revokes every session and notifies the holder. A weak password is refused before the link is used, and the audit record of the same transaction is omitted from the figure.", """
A>U enter email address
U>AC requestLink(email, ResetPassword)
opt [address registered, fewer than 3 links of any purpose in 15 minutes]
AC*AccountToken
AC>NT queueEmail
end
AC~U neutral response
U~A show neutral message
A>U open link, enter new password
U>AC resetPassword
AC>AccountToken consume
alt [password strong and token valid]
AC>Account changePassword
AC>AccountToken_change consume
AC>Session revoke
AC>NT notify
AC~U password changed
U~A show sign-in page
else [weak password or token refused]
AC~U reason
U~A offer a new request
end"""),
("UC-07", "Activate second marketplace role", True, "Marketplace User", "The figure shows a Client who activates the Freelancer role. ProfileService validates the profile, activates the role on the same account and asks CreditService for the one-time grants; each CreditEvent has a unique key, so a grant is never issued twice. An incomplete profile leaves the role inactive, and activating the Client role follows the same path without credits. The audit record is omitted from the figure.", """
A>U complete second role profile
U>PF saveFreelancerProfile
alt [a required field is missing or invalid]
PF~U missing field
U~A keep role inactive
else [profile complete]
PF*FreelancerProfile
PF>AU audit
PF>CR grant(id, kind, 10, eventKey)
CR*CreditEvent_start
PF>CR grantVerifiedProfile
opt [identity approved and bonus not yet granted]
CR>CR grant(id, kind, 2, eventKey)
CR*CreditEvent_bonus
end
PF~U role active
U~A show role switch
end"""),
("UC-08", "Request mock identity verification", True, "Marketplace User", "VerificationService first checks that the reference is synthetic and declared, then checks the Account and sets its identity status to Pending before it stores the request. An account without a confirmed email or active role profile, or with a request already pending or approved, is refused. Real identity numbers and documents are never collected.", """
A>U enter synthetic reference, declare
U>VF requestIdentity
alt [reference not synthetic or not declared]
VF~U reason
U~A show correction
else [reference acceptable]
VF>Account isActive
alt [email unconfirmed, no role active, or request pending or approved]
VF~U refused
U~A show reason
else [account eligible]
VF>Account setIdentityStatus(Pending)
VF*IdentityRequest
VF>AU audit
VF~U pending
U~A show Pending status
end
end"""),
("UC-10", "Manage own support ticket", False, "Marketplace User", "SupportService stores the ticket before it asks CAP-08 for a category and priority. When triage is unavailable the ticket remains visible to the Admin as untriaged. The owner can reply, and can reopen the ticket within seven days of resolution.", """
A>U describe the problem
U>SP openTicket
SP*SupportTicket
SP>SP triage
SP>AI execute(CAP-08, accountId, input)
alt [valid suggestion returned]
AI~SP category and priority
SP>SupportTicket triage
else [triage unavailable]
AI~SP failed, keep untriaged
end
SP>NT notify
SP~U ticket reference
U~A show ticket
opt [owner adds information]
A>U write reply
U>SP reply
SP*TicketReply
SP>SupportTicket reply
end
opt [resolved less than 7 days ago]
A>U reopen
U>SP reopen
SP>SupportTicket reopen
end"""),
("UC-11", "Submit governance feedback and vote", False, "Marketplace User", "The user either posts a suggestion or votes for an existing one. SupportService permits one vote for each account and suggestion, so switching the active role cannot add another vote.", """
alt [new suggestion]
A>U enter title and description
U>SP submitSuggestion
SP*Suggestion
SP~U status Submitted
U~A show suggestion
else [vote on existing suggestion]
A>U choose vote
U>SP vote
alt [account has not voted]
SP*Vote
SP~U vote counted
else [account already voted]
SP~U vote refused
end
U~A show current count
end"""),
("UC-12", "Manage workspace tasks", False, "Client or Freelancer", "Both parties can create and edit task text, and every change is kept as a TaskChange. Movement on the board is checked against the role of the person and the funding state of the milestone. A task edit never changes a contractual amount, date or criterion.", """
A>U enter task details
U>WS createTask
WS*Task
WS~U task in To Do
opt [description changed]
A>U edit task
U>WS editTask
WS>Task edit
WS*TaskChange_edit
WS~U task updated
end
A>U move task
U>WS moveTask
alt [role may make this move and milestone is funded]
opt [first task started]
WS>ContractMilestone start
end
WS>Task moveTo
WS*TaskChange_move
WS~U new state
else [move not permitted]
WS~U reason
end
U~A refresh board"""),
("UC-13", "Use project chat and file references", False, "Client or Freelancer", "CollaborationService stores the original message and notifies the other party before it answers. After 50 new human messages it starts a CAP-09 summary in the background, which is pinned automatically only when its confidence reaches 0.75. A failed summary leaves the chat unchanged, and an uncertain one waits for UC-43.", """
A>U write message with file reference
U>CO sendMessage
CO*ChatMessage
CO>NT notify
CO~U message stored
U~A show message
opt [50 new human messages since last summary]
CO>CO summarize
CO>AI execute(CAP-09, accountId, input)
alt [no valid summary]
AI~CO failed, chat kept
else [summary returned]
AI~CO summary and confidence
CO*ThreadSummary
opt [confidence at or above 0.75]
CO>ThreadSummary pin
end
end
end"""),
("UC-14", "Propose contract or PRD amendment", False, "Client or Freelancer", "Either party proposes changed terms with a reason. ContractService refuses changes to accepted or paid work, obtains a CAP-05 draft and stores it as a new contract version. The current terms stay effective until both parties acknowledge the new version.", """
A>U enter changed terms and reason
U>CT proposeAmendment
alt [work already accepted or paid]
CT~U change refused
else [change permitted]
CT>AI execute(CAP-05, accountId, input)
alt [draft returned]
AI~CT draft terms
CT*ContractVersion
CT>AU audit
CT>NT notify
CT~U version awaiting review
else [drafting unavailable]
AI~CT failed
CT~U request kept for retry
end
end
U~A show amendment state"""),
("UC-15", "Review and acknowledge amendment", False, "Client or Freelancer", "Each acknowledgment refers to one exact version. The amendment is activated only after both parties acknowledge it and no project hold affects the funds. The superseded version is preserved.", """
A>U review terms and acknowledge
U>CT acknowledge
CT*Acknowledgment
alt [both parties acknowledged and no hold applies]
CT>CT activateVersion
CT>ContractVersion supersede
CT>ContractVersion activate
CT>AU audit
CT>NT notify
CT~U amendment effective
else [other party pending]
CT>NT notify
CT~U waiting for other party
else [project funds are held]
CT~U activation blocked
end
U~A show effective terms"""),
("UC-18", "Export permitted PDF or CSV report", False, "Client, Freelancer or Admin", "DashboardService applies the same row and field permissions as the dashboard before it creates a file. Requests above 5,000 rows are refused with a filtering message. Every export is recorded.", """
A>U choose filters and format
U>DB exportReport
alt [5,000 rows or fewer]
DB*ReportExport
DB>AU audit
DB~U PDF or CSV file
U~A download report
else [more than 5,000 rows]
DB~U narrower filter needed
U~A show filtering message
end"""),
("UC-19", "Raise project concern or cancellation request", False, "Client or Freelancer", "For a contracted project PaymentService stores the concern and immediately holds every unsettled allocation. Both parties and the Admin are notified, and settled payments are not reversed. A Client who cancels before hiring instead closes the project, which returns eligible proposal credits through UC-64.", """
A>U enter reason and affected work
U>PY raiseConcern
PY*Concern
PY>PY freeze
loop [each unsettled allocation of the project]
PY>EscrowAllocation hold
end
PY>AU audit
PY>NT notify
PY~U concern open, funds held
U~A show hold and concern"""),
("UC-21", "Generate and clarify structured PRD", True, "Client", "The interface saves the brief and asks ScopingService to generate a version. AG-01 is mandatory: if it fails, no version is created and the saved brief is unchanged. CAP-01 and the optional CAP-02 budget advice only add advisory scores, and a suggestion enters the brief only when the Client chooses it.", """
A>U complete brief, choose Generate
U>SC saveBrief
SC~U brief saved
U>SC generatePrd
SC>AI execute(AG-01, accountId, brief)
alt [AG-01 failed]
AI~SC failed
SC~U brief saved, no version
U~A offer retry
else [structured draft returned]
AI~SC summary, questions, suggestions
SC>AI execute(CAP-01, accountId, criteria)
AI~SC criterion judgements
opt [budget given and category samples exist]
SC>AI execute(CAP-02, accountId, budget)
AI~SC budget advice
end
SC*PrdVersion
SC>AU audit
SC~U version number
U~A show PRD and gaps
end
opt [Client uses a suggestion]
A>U choose suggestion
U>SC applySuggestion
SC~U brief updated
end"""),
("UC-22", "Approve PRD and publish eligible project", True, "Client", "ScopingService accepts approval only for the latest version that passes the 14 core and 16 of 20 item gate, and then CAP-07 screening decides. Content is held when risk is 70 or more, confidence is below the configured threshold or a rule signal exists, and a missing result publishes nothing. publish() refuses when a newer version is already published. The human outcome of the AI call, the superseding of an earlier version, notification and audit belong to the same transactions and are omitted from the figure.", """
A>U acknowledge and approve version
U>SC approvePrd
alt [not the latest version, gate not passed or already submitted]
SC~U reason or missing items
else [gate passed]
SC>PrdVersion approve
SC>SC screen
SC>AI execute(CAP-07, accountId, input)
alt [no valid result]
AI~SC failed
SC~U pending retry
else [result returned]
AI~SC risk and confidence
SC*Screening
alt [clear and no newer version published]
SC>SC publish
SC>Project publish
SC~U published
else [clear, but a newer version is published]
SC~U publish refused
else [risk 70 or more, low confidence or rule signal]
SC>Screening hold
SC~U held for Admin
end
end
end
U~A show publication state"""),
("UC-23", "Run and review talent matching", True, "Client", "AG-02 supplies semantic similarity, and MatchingService applies the eligibility rules and fixed weights and stores each ranking as a new MatchRun. A project receives at most five free priority invitations in total, only for candidates who are still eligible and were not rejected. A low-confidence ranking sends them only after the Client confirms the shortlist; if AG-02 fails, the earlier ranking is kept.", """
A>U request matching
U>MT runMatching
MT>AI execute(AG-02, accountId, input)
AI~MT similarities
MT>AI execute(CAP-03, accountId, input)
AI~MT explanations
MT*MatchRun
loop [each eligible Freelancer scoring 50 or more]
MT*MatchResult
end
opt [confidence below 0.80]
MT~U ranking needs confirmation
U~A show uncertain shortlist
A>U confirm shortlist
U>MT confirmShortlist
MT>MatchRun confirm
end
loop [top five, still eligible, not rejected, under 5 free per project]
MT>MT invite
MT*Invitation
end
MT~U ranking and invitations
U~A show ranking and reasons"""),
("UC-24", "Shortlist, reject or invite matched talent", True, "Client", "The Client's decision is stored on the MatchResult as feedback and never awards a contract. An Invited decision creates one ordinary invitation per Freelancer and project, which still costs a proposal credit; only the five priority invitations of UC-23 are free. A candidate who is no longer eligible cannot be invited.", """
A>U choose decision for candidate
U>MT decideCandidate
alt [candidate not found, or invited but no longer eligible]
MT~U reason
else [decision permitted]
MT>MatchResult decide
opt [decision is Invited and no invitation exists]
MT>MT invite
MT*Invitation
MT>NT notify
MT>NT queueEmail
end
MT>AU audit
MT~U decision stored
end
U~A show updated candidate"""),
("UC-26", "Negotiate proposal counter-offer", False, "Client or Freelancer", "Either party sends a counter-offer that names the changed amount, date, revision allowance or clarification, and the other party answers it. Acceptance creates a new proposal version, while rejection keeps the earlier terms. Agreed terms are not a contract until both parties acknowledge one.", """
A>U enter changed terms
U>PR counterOffer
PR*CounterOffer
PR>NT notify
PR~U offer sent
U~A show pending offer
A>U other party accepts or rejects
U>PR respondToOffer
PR>CounterOffer respond
opt [offer accepted]
PR*ProposalVersion
end
PR>AU audit
PR>NT notify
PR~U new version or earlier terms
U~A show negotiation history"""),
("UC-27", "Select proposal and request contract draft", False, "Client", "A project has one selection slot, so selecting another proposal voids the previous pending draft. CAP-05 writes the draft terms, which are stored as the first version inside the new Contract. Drafting failure keeps the selection and allows a retry.", """
A>U select proposal
U>PR selectProposal
alt [another contract is already signed]
PR~U selection refused
else [slot available]
PR>Proposal select
PR>CT draftContract
CT>AI execute(CAP-05, accountId, input)
alt [draft returned]
AI~CT draft terms
CT*ContractVersion
CT~PR version ready
PR~U draft for both parties
else [drafting unavailable]
AI~CT failed
CT~PR retry later
PR~U selection kept
end
end
U~A show contract state"""),
("UC-28", "Review and acknowledge initial contract", False, "Client or Freelancer", "Both parties acknowledge the same contract version. The second acknowledgment activates the version, locks the contract and opens the workspace. The sole hire is then final and the other applications are closed.", """
A>U review and acknowledge version
U>CT acknowledge
CT*Acknowledgment
alt [both parties acknowledged this version]
CT>CT activateVersion
CT>ContractVersion activate
CT>Contract lock
CT>WS openWorkspace
WS~CT workspace ready
CT~U contract locked
U~A open workspace
else [one acknowledgment missing]
CT~U waiting for other party
U~A show acknowledgment state
end"""),
("UC-29", "Fund a simulated milestone", False, "Client", "The Client confirms the displayed base, fee and total before the Stripe test session starts. Funds are allocated only after a verified notification that has not been processed before. An invalid or failed notification leaves the milestone unfunded.", """
A>U confirm base, fee and total
U>PY startFunding
PY>XST create test payment
XST~PY payment reference
PY~U open test payment
XST>PY confirmFunding
PY*ProviderEvent
PY>ProviderEvent verify
alt [verified success, first delivery]
PY>EscrowAllocation allocate
PY*LedgerEntry
PY~U milestone funded
else [invalid, failed or repeated]
PY~U funding unchanged
end
U~A show funding state"""),
("UC-30", "Review delivery and QA evidence", False, "Client", "The Client reads the delivered files and agreed criteria together with the original QA report. When the report is unavailable the interface shows that QA is pending and does not invent a result. The available decisions lead to UC-31, UC-32 or UC-33.", """
A>U open delivery
U>WS context
WS~U files and effective criteria
U>QA reportHistory
alt [report available]
QA>QaReport passes
QaReport~QA original verdict
QA~U score, gaps and history
U~A offer revision, accept or override
else [QA pending]
QA~U no result yet
U~A show pending state
end"""),
("UC-31", "Request delivery revision", False, "Client", "The Client names the unmet agreed criterion. Within the agreed allowance the milestone returns to Active and its tasks return to In Progress, while the earlier submission and report remain. Further revisions require an amendment.", """
A>U name unmet criterion
U>QA requestRevision
alt [revision allowance remains]
QA*DeliveryDecision
QA>ContractMilestone returnForRevision
loop [each submitted task of the milestone]
QA>Task moveTo(In Progress)
end
QA>NT notify
QA~U revision requested
else [allowance exhausted or scope added]
QA~U amendment required
end
U~A show milestone state"""),
("UC-32", "Accept milestone delivery", False, "Client", "Ordinary acceptance needs a completed and passing QA report. QaService records the decision, approves the milestone and asks PaymentService to evaluate the release conditions. A failed or uncertain result directs the Client to the override in UC-33.", """
A>U accept reviewed version
U>QA acceptDelivery
QA>QaReport passes
alt [passed with sufficient confidence]
QaReport~QA true
QA*DeliveryDecision
QA>ContractMilestone approve
QA>PY evaluateRelease
PY~QA release state
QA~U accepted
else [failed or uncertain]
QaReport~QA false
QA~U override reason required
end
U~A show acceptance state"""),
("UC-33", "Override failed or uncertain QA", False, "Client", "The override needs a returned QA result and a written reason. It is stored as a separate DeliveryDecision, so the original score and verdict never change. Funding and hold conditions still apply before payment.", """
A>U enter override reason
U>QA overrideQa
alt [result exists and reason given]
QA*DeliveryDecision
QA>ContractMilestone approve
QA>AU audit
QA>PY evaluateRelease
PY~QA release state
QA~U accepted by override
else [no QA result or no reason]
QA~U override refused
end
U~A show result and decision"""),
("UC-36", "Submit competence evidence for review", True, "Freelancer", "VerificationService checks dates, size and the real file content before the file is stored privately. A valid submission creates Pending evidence. It does not affect competency points until an Admin approves it.", """
A>U enter details, choose file
U>VF submitEvidence
alt [invalid date, type or size above 10 MB]
VF~U reason
U~A show correction
else [file and details valid]
VF*CompetenceEvidence
VF>AU audit
VF~U pending review
U~A show Pending evidence
end"""),
("UC-39", "Submit or update eligible proposal", False, "Freelancer", "The proposal is stored as a version and one credit is reserved unless a priority invitation applies. The version becomes visible only after CAP-07 screening and CAP-04 scoring return acceptable results. The credit is charged once, at first publication.", """
A>U enter proposal terms
U>PR submitProposal
PR*Proposal
PR*ProposalVersion
opt [first submission without priority invitation]
PR>CR reserve
end
PR>AI execute(CAP-07, accountId, input)
PR>AI execute(CAP-04, accountId, input)
alt [both results clear]
AI~PR risk and score
PR>ProposalVersion publish
opt [credit is reserved]
PR>CR charge
end
PR~U submitted
else [suspicious or uncertain]
AI~PR flagged result
PR~U held for Admin
else [a required result is missing]
AI~PR failed
PR~U pending retry
end
U~A show proposal state"""),
("UC-41", "Submit milestone deliverable", False, "Freelancer", "WorkspaceService validates every file before it stores an immutable submission. The milestone moves to Submitted and QA starts automatically. If QA is unavailable the submission stays pending and can be evaluated again without a duplicate report.", """
A>U choose files and note
U>WS submitDelivery
alt [file type, count or storage limit exceeded]
WS~U reason
U~A show correction
else [files valid]
WS*Submission
loop [each file, at most 20]
WS*ProjectFile
end
WS>ContractMilestone submit
WS>QA evaluate
QA~WS QA started or pending
WS~U submission version
U~A show Submitted state
end"""),
("UC-43", "Review uncertain conversation summary", False, "Client or Freelancer", "One project party compares the uncertain summary with the original messages. Only an approved version is pinned, and the human outcome is recorded against the AI call. A summary cannot change a task, contract or payment.", """
A>U compare summary with messages
A>U approve or reject
U>CO decideSummary
CO>AI recordHumanOutcome
CO>AU audit
alt [approved]
CO>ThreadSummary pin
CO~U summary pinned
else [rejected]
CO~U summary not pinned
end
U~A show thread"""),
("UC-44", "Manage account access and enforcement", True, "Admin", "The Admin records a warning, restriction, suspension or restoration with a reason. AccountService refuses to change an Admin account or to act without a reason. The status change, notice and audit record are committed together.", """
A>U choose decision, enter reason
U>AC enforce
alt [reason missing or target is an Admin]
AC~U refused
else [decision permitted]
opt [decision is not a warning]
AC>Account setStatus
end
AC>NT notify
AC>AU audit
AC~U decision recorded
end
U~A show account status"""),
("UC-45", "Review mock identity request", True, "Admin", "A pending request can be decided once and only with a reason. Approval updates the shared identity status and may release the one-time verified-profile credits. The decision is also audited in the same transaction, which is omitted from the figure for readability.", """
A>U approve or reject with reason
U>VF decideIdentity
VF>IdentityRequest decide
alt [request was already decided]
VF~U decision refused
else [request was pending]
VF>Account setIdentityStatus
VF>CR grantVerifiedProfile
VF>NT notify
VF>NT queueEmail
VF~U decision stored
end
U~A refresh review queue"""),
("UC-46", "Review competence evidence", True, "Admin", "Opening the private file is logged before its content is returned. Pending evidence can be approved or rejected, and approved evidence can later be revoked. Competency points are calculated from evidence that is approved and unexpired at that moment.", """
A>U open evidence file
U>VF openEvidence
VF>AU audit
VF~U private file
U~A download file
A>U decide with reason
U>VF decideEvidence
VF>CompetenceEvidence decide
alt [evidence is in the required state]
VF>NT notify
VF>NT queueEmail
VF>AU audit
VF~U decision stored
else [already decided]
VF~U decision refused
end
U~A refresh review queue"""),
("UC-47", "Review held submissions and fraud flags", 'part', "Admin", "The Admin reviews a held screening with its risk, confidence and reasons and decides with a reason; ScopingService records the human outcome and, on acceptance, repeats the publication checks. publish() refuses when a newer version is already published, the gate fails or the owner is no longer eligible, and then nothing changes. Increment 1 implements this review for held project postings, while held proposals follow when Module 4 is built.", """
A>U accept or reject with reason
U>SC reviewHeld
SC>Screening review
alt [reason missing or already reviewed]
SC~U decision refused
else [accepted]
SC>AI recordHumanOutcome
SC>SC publish
alt [newer version published, gate fails or owner ineligible]
SC~U refused, still held
else [checks pass]
SC>Project publish
SC>NT notify
SC>AU audit
SC~U published
end
else [rejected]
SC>AI recordHumanOutcome
SC>NT notify
SC>AU audit
SC~U rejection recorded
end
U~A refresh review queue"""),
("UC-48", "Triage and respond to support tickets", False, "Admin", "The Admin confirms or corrects the suggested category and priority and then replies. Each state change is kept on the ticket and the owner is notified. Ticket text never changes an escrow balance.", """
A>U confirm or correct priority
U>SP triage
SP>SupportTicket triage
SP>AU audit
A>U write response
U>SP reply
SP*TicketReply
SP>SupportTicket reply
SP>NT notify
opt [problem solved]
A>U resolve ticket
U>SP resolveTicket
SP>SupportTicket resolve
SP>NT notify
end
SP~U ticket state
U~A show ticket history"""),
("UC-49", "Moderate reported content and feedback", False, "Admin", "The Admin decides a content report with a reason and the affected user is notified. Account enforcement is a separate decision made through AccountService. Moderation cannot remove financial, contract or audit history.", """
A>U choose outcome, enter reason
U>SP moderate
alt [reason missing]
SP~U reason required
else [decision valid]
SP>ContentReport decide
SP>NT notify
SP>AU audit
SP~U outcome recorded
end
opt [account action is also needed]
A>U choose account decision
U>AC enforce
AC~U decision recorded
end
U~A refresh reports"""),
("UC-50", "Inspect project records for authorized review", False, "Admin", "The Admin must state a purpose, and the access is recorded before any project record is returned. The review reads the contract context and QA history only. It cannot change acceptance, QA results or balances.", """
A>U enter review purpose
U>WS context
alt [purpose is support, fraud or payment review]
WS>AU audit
WS~U PRD, contract, chat and files
U>QA reportHistory
QA~U original QA reports
U~A show authorized records
else [no valid purpose]
WS~U access refused
U~A request a purpose
end"""),
("UC-51", "Resolve held funds and project concerns", False, "Admin", "A recently authenticated Admin enters the earned base and reason for each held allocation, and PaymentService divides it as shown in UC-60. Each concern is resolved separately. The hold is lifted only when no unresolved concern remains, and settled payments are never reopened.", """
A>U enter earned base and reason
U>PY settle
opt [an unsettled allocation exists]
PY>EscrowAllocation settle
PY*Settlement
end
PY>AU audit
PY~U disposition recorded
U~A show amounts
A>U resolve concern
U>PY resolveConcern
PY>Concern resolve
PY~U concern resolved
U~A show open concerns
A>U lift project hold
U>PY unfreeze
alt [every concern resolved]
PY>EscrowAllocation liftHold
PY~U project active
else [another concern is open]
PY~U hold remains
end
U~A show project state"""),
("UC-52", "Configure governed AI registry", True, "Admin", "Only the threshold, model and shared budget can be changed, always with a reason. A change raises the configuration version and applies to future calls. Saved results keep the version that produced them, and no thirteenth function can be added.", """
A>U edit threshold, model, reason
U>AI configureFunction
alt [threshold outside 0 to 1 or reason missing]
AI~U correction needed
else [change valid]
AI>AiFunction configure
AI*AiConfigVersion
AI>AU audit
AI~U new version in force
end
opt [monthly budget changed]
A>U enter token ceiling and reason
U>AI setBudget
AI>AU audit
AI~U budget updated
end
U~A show registry"""),
("UC-54", "Inspect and export audit history", True, "Admin", "Every view and export needs a purpose, and AuditService records the access as its own AuditEvent before any record is returned. An export uses the same inspection operation and writes at most 5,000 rows to CSV, while a view shows the latest 100. A request without a purpose is refused, and a database trigger prevents changes to committed records.", """
A>U enter purpose and filter
alt [view]
U>AU inspectAudit
AU>AU audit
AU*AuditEvent_read
AU~U latest 100 records
U~A show audit history
else [export]
U>AU exportAudit
AU>AU inspectAudit
AU>AU audit
AU*AuditEvent_export
AU~U CSV text
U~A download file
end"""),
("UC-55", "Execute governed AI assistance", 'part', "", "The calling service, here ScopingService, asks AiService to execute a registered function; AiService checks the cache, budget and quotas, makes at most three attempts and validates the answer. Every job, including a cache hit, is recorded as an AiCall, and the AI Model Provider is contacted only when a key is configured, otherwise OfflineAiProvider answers through the same interface. Increment 1 implements six of the twelve registered functions.", """
SC>AI execute
alt [valid cached result for this owner]
AI*AiCall_hit
AI~SC stored result
else [budget or quota reached]
AI>AU audit
AI~SC refused with retry advice
else [new job permitted]
AI*AiCall_job
loop [until valid, at most 3 attempts in 120 seconds]
AI>PV complete
opt [AI key configured]
PV>XAI minimized request
XAI~PV answer and token usage
end
PV~AI text
end
AI>AiCall_job finish
AI>AU audit
alt [confidence at or above threshold]
AI~SC completed
else [below threshold]
AI~SC needs human review
else [no valid answer]
AI~SC failed
end
end"""),
("UC-56", "Verify proposed posting or proposal", 'part', "", "The posting path is started by UC-22: ScopingService combines rule signals with the CAP-07 result and stores a Screening. Content is held when risk is 70 or more, confidence is below the configured threshold or a rule signal exists, and a missing result leaves the version pending a retry. Increment 1 implements the checks for project postings; the proposal path of UC-39 is designed only.", """
SC>SC screen
SC>AI execute(CAP-07, accountId, input)
alt [no valid result]
AI~SC failed, keep version for retry
else [result returned]
AI~SC risk, reasons, confidence
SC*Screening
SC>AU audit
alt [risk below 70, confidence at threshold, no rule signal]
SC>SC publish
SC>Project publish
else [held]
SC>Screening hold
end
SC>NT notify
end"""),
("UC-57", "Score proposed application", False, "", "CAP-04 returns the five component scores, which are stored with the proposal version. A low-confidence score waits for an Admin, and a missing score blocks publication. The score never rejects or awards a proposal.", """
U>PR submitProposal
PR*ProposalVersion
PR>AI execute(CAP-04, accountId, input)
alt [confidence at or above 0.80]
AI~PR components and total
PR>ProposalVersion publish
PR>NT notify
PR~U published with score
else [low confidence]
AI~PR uncertain score
PR~U held for Admin review
else [no valid score]
AI~PR failed
PR~U pending retry
end"""),
("UC-58", "Evaluate formal milestone submission", False, "", "A formal submission starts the evaluation without a human actor. AG-03 evaluates the effective criteria and CAP-06 writes the gaps. The original report is stored unchanged, and a failed job leaves the milestone in Submitted for a retry.", """
WS>QA evaluate
QA>AI execute(AG-03, accountId, input)
alt [evaluation returned]
AI~QA components, verdict, confidence
QA>AI execute(CAP-06, accountId, input)
AI~QA criterion gaps
QA*QaReport
loop [each acceptance criterion]
QA*CriterionResult
end
QA>ContractMilestone markChecked
QA>NT notify
QA~WS report ready
else [evaluation unavailable]
AI~QA failed
QA~WS pending retry
end"""),
("UC-59", "Settle an eligible milestone", False, "", "The release is evaluated whenever the last condition may have become true. For base M and rounded fee f(M), the ledger assigns M - f(M) to the Freelancer and 2f(M) to the platform. The milestone becomes Paid only after the transfer commits, and unique event keys prevent a second transfer.", """
QA>PY evaluateRelease
alt [funded, QA complete, accepted and no hold]
PY>PY release
PY>EscrowAllocation release
loop [Freelancer net and platform fees]
PY*LedgerEntry
end
PY>ContractMilestone markPaid
PY>NT notify
opt [every milestone is paid and no hold remains]
PY>VF awardCompletion
end
PY~QA paid
else [a condition is missing]
PY~QA milestone stays Approved
end"""),
("UC-60", "Allocate a held escrow settlement", False, "", "The Admin decision in UC-51 reaches PaymentService through the interface. For earned base E, the allocation is E - f(E) to the Freelancer, 2f(E) to the platform and the remainder to the Client, which equals the original funding. All entries commit together or none does.", """
U>PY settle
alt [E outside 0 to M or already settled]
PY~U disposition refused
else [held allocation is unsettled]
PY>EscrowAllocation settle
PY*Settlement
loop [net, platform fees and refund]
PY*LedgerEntry
end
PY*Invoice
PY>AU audit
PY~U amounts and reference
end"""),
("UC-61", "Award completion evidence and credits", False, "", "PaymentService requests the award after the last milestone is paid. VerificationService completes the contract and issues one certificate, which supplies the original QA score for competency. A repeated event finds the existing award and adds nothing.", """
PY>VF awardCompletion
alt [all milestones accepted and paid, no hold, not yet awarded]
VF>Contract complete
VF*CompletionCertificate
VF>CR grant(id, kind, 3, eventKey)
VF>NT notify
VF>AU audit
VF~PY award recorded
else [condition missing or already awarded]
VF~PY no award
end"""),
("UC-62", "Deliver account and project notifications", 'part', "", "A business service, here PaymentService, asks NotificationService to store the in-app notice and the email before delivery starts. A background delivery job then tries at most three times within ten minutes, and a final failure is shown to the Admin without undoing the business event. Increment 1 implements the stored in-app notices and the queued email; delivery to the external service is designed only.", """
PY>NT notify
NT*Notification
NT~PY notice stored
PY>NT queueEmail
NT*EmailMessage
NT~PY email queued
NT>NT deliver
loop [until sent, at most 3 attempts in 10 minutes]
NT>XEM send minimal email
XEM~NT delivery result
end
alt [sent]
NT>EmailMessage setStatus(Sent)
else [all attempts failed]
NT>EmailMessage setStatus(Failed)
end"""),
("UC-64", "Apply proposal credit accounting", 'part', "", "ProposalService asks CreditService to reserve a credit before the checks and to charge it at first publication, while a priority invitation is recorded as a free exemption. A failed or withdrawn publication releases the reservation, and every CreditEvent has a unique key, so a repeated event never charges or refunds twice. Increment 1 implements the credit grants; reservation, charge and refund are designed.", """
alt [priority invitation]
PR>CR charge
CR*CreditEvent_exempt
CR~PR exempt, cost 0
else [ordinary first submission]
PR>CR reserve
CR*CreditEvent_reserved
CR~PR one credit reserved
alt [version published]
PR>CR charge
CR*CreditEvent_charged
CR~PR charged
else [publication failed or withdrawn]
PR>CR releaseReservation
CR*CreditEvent_released
CR~PR released
end
end
opt [credit charged and project cancelled before contract]
PR>CR refund
CR*CreditEvent_refund
CR~PR refunded, or owed at cap
end"""),
("UC-65", "Withdraw own proposal", False, "Freelancer", "The Freelancer can withdraw a proposal that has not become a contract. An unpublished proposal releases its reserved credit, while a charged credit is not returned. The proposal versions are preserved.", """
A>U withdraw proposal
U>PR withdraw
alt [proposal already contracted]
PR~U use cancellation instead
else [proposal open]
PR>Proposal withdraw
opt [credit reserved and not charged]
PR>CR releaseReservation
end
PR>AU audit
PR~U withdrawn
end
U~A show proposal history"""),
]
