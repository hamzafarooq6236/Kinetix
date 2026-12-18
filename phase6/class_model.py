"""Single source for the class diagrams, class descriptions, sequence participants and data dictionary.

Entity: (name, module, built, "attribute: Type; ...", "operation(); ...", description)
`built` is True when the class exists in increment 1 of the source code (kinetix/prisma/schema.prisma or kinetix/src/server).
Sequence diagrams may only send a message to a class that declares the operation here.
"""

ENTITIES = [
    # Module 1 Identity and Verification
    ("Account", 1, True, "id: String; email: String; emailConfirmedAt: DateTime; displayName: String; timezone: String; passwordHash: String; status: AccountStatus; identityStatus: IdentityStatus; isAdmin: Boolean; activeRole: Role; passwordSetAt: DateTime; lockedUntil: DateTime", "isActive(); isVerified(); lock(); confirmEmail(); changePassword(); setStatus(status); setIdentityStatus(status)", "One person's shared identity for both marketplace roles. It holds the credentials, the email confirmation, the identity status and the enforcement status. Admin accounts are created separately and never hold a marketplace role."),
    ("ClientProfile", 1, True, "classification: String; organizationName: String; activatedAt: DateTime", "isComplete()", "The data that a person needs to act as a Client. The role becomes active when the profile is first completed. It is separate from Account because not every person is a Client."),
    ("FreelancerProfile", 1, True, "headline: String; description: String; skills: String[]; categories: String[]; availability: Availability; minBudget: Money; portfolioUrl: String; activatedAt: DateTime", "isComplete()", "The skills, categories, availability and minimum budget of a Freelancer. Eligibility and matching read this class. The role becomes active when the profile is first completed."),
    ("Session", 1, True, "tokenHash: String; createdAt: DateTime; lastSeenAt: DateTime; revokedAt: DateTime", "isValid(); revoke()", "One signed-in browser. It ends after 30 idle minutes, after 24 hours, at sign-out or after a password reset. Only the hash of its token is stored."),
    ("AccountToken", 1, True, "tokenHash: String; purpose: TokenPurpose; newEmail: String; expiresAt: DateTime; usedAt: DateTime", "consume()", "A single-use link for email confirmation, password reset or email change. An account receives at most three links of any purpose in 15 minutes. A password reset also cancels a pending email change."),
    ("LoginEvent", 1, True, "success: Boolean; at: DateTime", "", "One sign-in attempt, kept as login history. Five failures within the last 15 minutes lock sign-in for 15 minutes."),
    ("IdentityRequest", 1, True, "reference: String; status: IdentityStatus; reason: String; decidedAt: DateTime", "decide()", "A request to approve a mock identity, with the Admin's decision and reason. It stores a synthetic reference and never a real identity document."),
    ("CompetenceEvidence", 1, True, "title: String; issuer: String; skills: String[]; issueDate: Date; expiryDate: Date; issuerScore: String; storageKey: String; status: EvidenceStatus; reason: String", "decide(); isActive()", "An uploaded certificate with its issuer, dates and review result. It adds to the competency points only while it is approved and unexpired."),
    ("CompletionCertificate", 1, False, "reference: String; skills: String[]; completedOn: Date; acceptanceBasis: String; originalQaScore: Integer", "issue()", "Proof that one project was accepted, paid and completed in full. It is issued once for a contract and keeps the original QA score, even when the Client overrode the verdict."),
    # Module 2 Project Scoping
    ("Project", 2, True, "id: String; title: String; brief: Json; status: ProjectStatus", "publish(); cancel()", "A Client's project from the first brief to its closure. It keeps the brief that can still be edited, while every generated PRD is stored as a separate version."),
    ("PrdVersion", 2, True, "version: Integer; brief: Json; narrative: Json; coverage: Integer; clarity: Integer; creepScore: Float; creepFlags: String[]; budgetRating: String; status: PrdStatus; approvedAt: DateTime", "passesGate(); approve(); supersede()", "One numbered version of the Product Requirements Document with its scope indicators and approval. Its content never changes after generation, and only its status moves forward. An older version cannot be published after a newer one."),
    ("Milestone", 2, True, "title: String; amount: Money; date: Date; criteria: String", "", "A planned part of the project with an amount, a date and acceptance criteria. It is stored inside the PRD version. A draft may still lack milestones, but the PRD gate requires at least one."),
    ("Screening", 2, True, "risk: Integer; confidence: Float; reasons: String[]; status: ScreeningStatus; reviewReason: String", "hold(); review()", "The result of one fraud-risk check of a PRD version or a proposal version. The content is published only when the result is clear or an Admin accepts it with a reason."),
    ("CategoryRate", 2, True, "category: String; amount: Money; capturedOn: Date", "", "A seeded prototype price for one work category. The budget rating compares a budget with the median of these prices, so no stored link to a PRD version is needed."),
    # Module 3 Talent Matching
    ("MatchRun", 3, True, "run: Integer; confidence: Float; lowConfidence: Boolean; confirmedAt: DateTime", "confirm()", "One stored ranking of Freelancers for a published PRD version. The Client must confirm a ranking with low confidence before its priority invitations are sent."),
    ("MatchResult", 3, True, "position: Integer; relevance: Float; verification: Float; availability: Float; reputation: Float; budget: Float; total: Float; explanation: String; decision: MatchDecision", "decide()", "One ranked Freelancer with the score components, the explanation and the Client's decision. The decision is feedback and does not hire the Freelancer."),
    ("Invitation", 3, True, "creditExempt: Boolean; createdAt: DateTime", "", "Permission for one Freelancer to propose to one project. A project sends at most five priority invitations, and these cost no credit."),
    # Module 4 Contracts and Proposals
    ("CreditEvent", 4, True, "kind: String; amount: Integer; eventKey: String", "", "One grant, reservation, charge, release or refund of proposal credits. The balance is the sum of these events, and the unique event key prevents a repeated entry."),
    ("Proposal", 4, False, "status: ProposalStatus; creditState: CreditState", "submit(); withdraw(); select()", "A Freelancer's single application to a project. It keeps the current status and the credit treatment, while the offered terms are stored in its versions."),
    ("ProposalVersion", 4, False, "version: Integer; approach: String; amount: Money; deliveryDate: Date; revisions: Integer; score: Float; scoreParts: Json", "publish()", "One version of the offered approach, amount, date and revision rounds, with its CAP-04 score. The previous valid version stays visible while an edited version is checked."),
    ("CounterOffer", 4, False, "amount: Money; deliveryDate: Date; revisions: Integer; clarification: String; status: OfferStatus", "respond()", "Changed terms that the Client or the Freelancer proposes during negotiation. The other party accepts or declines them."),
    ("Contract", 4, False, "status: ContractStatus; signedAt: DateTime", "lock(); complete(); cancel()", "The agreement between one Client and one Freelancer for a whole project. A project has at most one contract that is not cancelled. The contract becomes active when both parties acknowledge its first version."),
    ("ContractVersion", 4, False, "version: Integer; terms: Json; reason: String; status: VersionStatus", "activate(); supersede()", "The initial terms or an amendment. A version takes effect only when both parties acknowledge exactly this text, and until then the earlier version stays in force."),
    ("Acknowledgment", 4, False, "party: Role; at: DateTime", "", "One party's acceptance of one exact contract version. Two acknowledgments, one from each role, make the version effective."),
    # Module 5 Project Workspace
    ("ContractMilestone", 5, False, "title: String; amount: Money; dueDate: Date; criteria: String; revisionLimit: Integer; state: MilestoneState", "start(); submit(); markChecked(); approve(); markPaid(); returnForRevision()", "The agreed milestone that is funded, delivered, checked and paid. It becomes a separate record when the contract is signed, because each milestone has its own funds and state."),
    ("Task", 5, False, "title: String; description: String; state: TaskState", "edit(); moveTo()", "A unit of work inside a milestone, shown on the six-column board. Editing a task cannot change the agreed amount, date or acceptance criteria."),
    ("TaskChange", 5, False, "field: String; previous: String; at: DateTime", "", "One recorded edit or movement of a task with the previous value. It lets both parties see how the work developed."),
    ("Submission", 5, False, "version: Integer; note: String; submittedAt: DateTime", "", "One formal delivery for a milestone, with a note and at most 20 files. Each new delivery receives the next version number."),
    ("ProjectFile", 5, False, "name: String; mime: String; size: Integer; storageKey: String", "", "A private file that belongs to one delivery or one chat message. Only the project parties and an authorized Admin can open it."),
    # Module 6 Escrow and Payments
    ("EscrowAllocation", 6, False, "base: Money; clientFee: Money; state: EscrowState; gatesMetAt: DateTime", "allocate(); hold(); liftHold(); release(); settle()", "The simulated funds reserved for one milestone. Its state shows whether the funds are available, held, released or settled."),
    ("LedgerEntry", 6, False, "kind: LedgerKind; amount: Money; eventKey: String; at: DateTime", "", "One movement of simulated money. Entries are added and never edited, so the balance can always be recalculated."),
    ("ProviderEvent", 6, False, "providerId: String; amount: Money; outcome: String; receivedAt: DateTime", "verify()", "One verified notification from Stripe test mode. Its unique identifier stops a repeated notification from funding a milestone twice."),
    ("Invoice", 6, False, "number: String; base: Money; fee: Money; net: Money; issuedAt: DateTime", "", "One party's record of a funding or settlement, with the base amount, the fee and the net amount."),
    ("Concern", 6, False, "kind: ConcernKind; reason: String; status: ConcernStatus; outcome: String; resolvedAt: DateTime", "resolve()", "A problem or a cancellation request raised by one party. It freezes all unsettled funds of the project until an Admin records an outcome."),
    ("Settlement", 6, False, "earnedBase: Money; net: Money; platformFee: Money; refund: Money; reason: String", "", "The Admin's final division of held funds between Freelancer, Client and platform. It records the earned base and the reason."),
    # Module 7 QA and Validation
    ("QaReport", 7, False, "score: Integer; verdict: Verdict; confidence: Float; warnings: String[]", "passes()", "The original evaluation of one delivery with its score, verdict and confidence. It is never changed, even when the Client overrides the verdict."),
    ("CriterionResult", 7, False, "criterion: String; mandatory: Boolean; met: Boolean; evidence: String; gap: String", "", "The finding for one acceptance criterion, with the evidence and the missing part. A failed mandatory criterion prevents a pass at any score."),
    ("DeliveryDecision", 7, False, "decision: DecisionKind; reason: String; override: Boolean; at: DateTime", "", "The Client's decision on one delivery: a revision request, an acceptance or an acceptance by override. A revision request and an override need a reason."),
    # Module 8 Analytics and Dashboard
    ("MetricSnapshot", 8, False, "progress: Float; health: Float; components: Json; at: DateTime", "", "The progress and health of one project at one time. Earlier snapshots are kept, so an amendment does not rewrite the history."),
    ("ReportExport", 8, False, "format: String; filter: Json; rowCount: Integer; at: DateTime", "", "The record of one PDF or CSV export with its filter and number of rows. An export contains at most 5,000 rows."),
    # Module 9 Collaboration and Support
    ("Notification", 9, True, "title: String; body: String; link: String; readAt: DateTime", "markRead()", "An in-app message to one account about an event. It is stored in the same transaction as the event."),
    ("EmailMessage", 9, True, "recipient: String; subject: String; body: String; status: String", "setStatus(status)", "An email that waits for delivery. It is addressed to a text address and not to an account, because some messages go to a new address that is not confirmed yet."),
    ("ChatMessage", 9, False, "body: String; kind: MessageKind; sentAt: DateTime", "", "One message in the private thread of a contract. System messages are marked by their kind and do not count towards a summary."),
    ("ThreadSummary", 9, False, "version: Integer; text: String; confidence: Float; pinned: Boolean", "pin()", "A CAP-09 summary of the messages of a contract. A summary with low confidence is shown only after one party approves it, and the original messages are always kept."),
    ("SupportTicket", 9, False, "subject: String; category: String; priority: Priority; state: TicketState; resolvedAt: DateTime; followUpOf: String", "triage(); reply(); resolve(); reopen()", "A private request for help with its category, priority and state. A ticket can be reopened for seven days. A later request refers to the earlier ticket."),
    ("TicketReply", 9, False, "body: String; at: DateTime", "", "One message in a ticket, written by the owner or an Admin."),
    ("Suggestion", 9, False, "title: String; body: String; status: SuggestionStatus", "", "A feature or policy idea that other users can vote for. An Admin sets its status."),
    ("Vote", 9, False, "at: DateTime", "", "The single vote of one account for one suggestion, independent of the role in use."),
    ("ContentReport", 9, False, "targetType: String; reason: String; outcome: String", "decide()", "A report of abusive content with the moderation outcome. A report alone never changes an account."),
    # Module 10 AI Service Layer and Registry
    ("AiFunction", 10, True, "id: String; name: String; tier: String; threshold: Float; model: String; configVersion: Integer; humanGate: String", "configure()", "One of the twelve registered AI functions with its threshold, model and required human action. Six of them can run in the current increment."),
    ("AiConfigVersion", 10, True, "version: Integer; threshold: Float; model: String; reason: String", "", "One saved configuration of an AI function with the reason for the change. Earlier versions are kept, so an old result can be traced to its settings."),
    ("AiCall", 10, True, "provider: String; status: AiCallStatus; attempts: Integer; confidence: Float; output: Json; inputTokens: Integer; outputTokens: Integer; costUsd: Decimal; cacheHit: Boolean; humanOutcome: String", "finish()", "The record of one AI job: function, configuration, provider, attempts, result, confidence, tokens and cost. A cached answer is recorded as a separate call."),
    ("AiBudget", 10, True, "monthlyTokens: Integer", "", "The shared token limit for one calendar month. It is a single record, and no new AI job starts when the limit is reached."),
    ("Embedding", 10, True, "textHash: String; model: String; embedding: Vector", "", "A cached vector for one text and one model. The same skill or profile text is therefore sent to the embedding service only once."),
    ("AuditEvent", 10, True, "action: String; targetType: String; targetId: String; outcome: String; reason: String; at: DateTime", "", "One record of a critical action with actor, target, outcome and reason. A database trigger rejects every change or deletion."),
]

# Control classes: (name, module, built, "operation(parameters); ...", description). Built operations match exported functions in kinetix/src/server.
SERVICES = [
    ("AccountService", 1, True, "register(input); confirmEmail(token); requestLink(email, purpose); resetPassword(token, password); signIn(email, password); resolveSession(token); signOut(token); requestEmailChange(id, email, password); switchRole(id, role); enforce(adminId, id, action, reason)", "Controls registration, confirmation, sign-in, sessions, links, role switching and Admin enforcement."),
    ("ProfileService", 1, True, "saveClientProfile(id, input); saveFreelancerProfile(id, input)", "Validates both role profiles and activates a role when its profile is first completed."),
    ("VerificationService", 1, True, "requestIdentity(id, input); decideIdentity(adminId, requestId, approve, reason); submitEvidence(id, input, file); decideEvidence(adminId, evidenceId, decision, reason); openEvidence(viewer, evidenceId); passport(id); viewPassport(viewerId, freelancerId); awardCompletion(contractId)", "Controls identity requests, evidence files, evidence decisions and the Reputation Passport. awardCompletion is designed and not yet built."),
    ("ScopingService", 2, True, "createProject(id); saveBrief(id, projectId, brief); applySuggestion(id, projectId, field, value); generatePrd(id, projectId); approvePrd(id, projectId, versionId, acknowledged); screen(id, version); publish(versionId); reviewHeld(adminId, screeningId, accept, reason)", "Turns a brief into a PRD version and controls its approval, screening and publication. It refuses to publish a version when a newer one is already published."),
    ("MatchingService", 3, True, "runMatching(id, projectId); confirmShortlist(id, projectId, runId); decideCandidate(id, projectId, resultId, decision); opportunities(id); invite(project, accountId, creditExempt)", "Ranks eligible Freelancers, records the Client's decisions and sends invitations. It limits priority invitations to five for each project."),
    ("CreditService", 4, True, "balance(id); grant(id, kind, amount, eventKey); grantVerifiedProfile(id); reserve(proposalId); charge(proposalId); releaseReservation(proposalId); refund(proposalId, reason)", "Applies the Earn-to-Bid rules once for each event. Grants are built. Reservation, charge, release and refund are designed."),
    ("ProposalService", 4, False, "submitProposal(id, projectId, terms); listProposals(id, projectId, filter); counterOffer(id, proposalId, terms); respondToOffer(id, offerId, accept); withdraw(id, proposalId); selectProposal(id, proposalId)", "Controls the submission, checking, negotiation, withdrawal and selection of proposals."),
    ("ContractService", 4, False, "draftContract(proposalId); acknowledge(id, versionId); proposeAmendment(id, contractId, terms, reason); activateVersion(versionId); requestCancellation(id, contractId, reason)", "Controls contract drafts, acknowledgments, amendments and cancellation requests."),
    ("WorkspaceService", 5, False, "openWorkspace(contractId); createTask(id, milestoneId, input); editTask(id, taskId, input); moveTask(id, taskId, state); submitDelivery(id, milestoneId, files); context(id, contractId)", "Controls tasks and formal deliveries and returns the project context to its parties."),
    ("PaymentService", 6, False, "startFunding(id, milestoneId); confirmFunding(event); evaluateRelease(milestoneId); release(milestoneId); raiseConcern(id, contractId, reason); freeze(contractId); settle(adminId, allocationId, earnedBase, reason); resolveConcern(adminId, concernId, outcome); unfreeze(adminId, contractId)", "Controls funding, release, holds and settlement. It is the only class that moves simulated funds."),
    ("QaService", 7, False, "evaluate(submissionId); requestRevision(id, submissionId, reason); acceptDelivery(id, submissionId); overrideQa(id, submissionId, reason); reportHistory(id, milestoneId)", "Starts the evaluation of a delivery and records the Client's decision on it."),
    ("DashboardService", 8, False, "dashboard(id, role); projectHealth(contractId); exportReport(id, filter, format)", "Calculates progress and health and creates the exports that an account may receive."),
    ("CollaborationService", 9, False, "sendMessage(id, contractId, body, files); summarize(contractId); decideSummary(id, summaryId, accept)", "Controls the project chat and its summaries."),
    ("SupportService", 9, False, "openTicket(id, input); triage(ticketId); reply(id, ticketId, body); resolveTicket(adminId, ticketId); reopen(id, ticketId); submitSuggestion(id, input); vote(id, suggestionId); reportContent(id, target, reason); moderate(adminId, reportId, decision, reason)", "Controls tickets, suggestions, votes and the moderation of reported content."),
    ("NotificationService", 9, True, "notify(id, title, body, link); queueEmail(recipient, subject, body, link); deliver(messageId)", "Stores in-app notices and queued emails for all modules. deliver is designed and not yet built."),
    ("AiService", 10, True, "execute(functionId, accountId, input); configureFunction(adminId, functionId, change); setBudget(adminId, tokens, reason); usageReport(); monthlyUsage(); recordHumanOutcome(callId, outcome)", "The only route to an AI model. It validates input and output, reuses cached answers, applies the limits, retries and records every job."),
    ("AuditService", 10, True, "audit(entry); inspectAudit(adminId, purpose, action); exportAudit(adminId, purpose, action)", "Adds audit records and returns them to an Admin who states a purpose."),
    ("AiProvider", 10, True, "complete(request); embed(texts)", "The general model and embedding provider. AiService knows only this class, so the provider can be replaced."),
    ("RemoteAiProvider", 10, True, "complete(request); embed(texts)", "The provider that calls the configured OpenAI-compatible service."),
    ("OfflineAiProvider", 10, True, "complete(request); embed(texts)", "The rule-based provider that is used when no AI key is configured."),
]

# (class A, multiplicity A, class B, multiplicity B, kind, label). In composition and aggregation, A is the whole.
RELATIONS = [
    ("Account", "1", "ClientProfile", "0..1", "composition", "has"),
    ("Account", "1", "FreelancerProfile", "0..1", "composition", "has"),
    ("Account", "1", "Session", "0..*", "composition", "opens"),
    ("Account", "1", "AccountToken", "0..*", "composition", "receives"),
    ("Account", "1", "LoginEvent", "0..*", "composition", "records"),
    ("Account", "1", "IdentityRequest", "0..*", "association", "submits"),
    ("Account", "1", "CompetenceEvidence", "0..*", "association", "uploads"),
    ("Account", "1", "CompletionCertificate", "0..*", "association", "earns"),
    ("Account", "1", "CreditEvent", "0..*", "association", "accumulates"),
    ("Account", "1", "Notification", "0..*", "association", "receives"),
    ("Account", "1", "Project", "0..*", "association", "owns"),
    ("Account", "1", "Proposal", "0..*", "association", "writes"),
    ("Account", "1", "AiCall", "0..*", "association", "triggers"),
    ("Account", "1", "SupportTicket", "0..*", "association", "opens"),
    ("Account", "1", "Suggestion", "0..*", "association", "posts"),
    ("Account", "1", "Vote", "0..*", "association", "casts"),
    ("Account", "1", "ContentReport", "0..*", "association", "files"),
    ("Account", "0..1", "AuditEvent", "0..*", "association", "causes"),
    ("Account", "1", "ReportExport", "0..*", "association", "requests"),
    ("Project", "1", "PrdVersion", "0..*", "composition", "contains"),
    ("PrdVersion", "1", "Milestone", "0..20", "composition", "plans"),
    ("PrdVersion", "0..1", "Screening", "0..*", "association", "is checked by"),
    ("ProposalVersion", "0..1", "Screening", "0..*", "association", "is checked by"),
    ("PrdVersion", "0..*", "CategoryRate", "0..*", "association", "is compared with"),
    ("Project", "1", "MatchRun", "0..*", "association", "is ranked in"),
    ("PrdVersion", "1", "MatchRun", "0..*", "association", "is the basis of"),
    ("MatchRun", "1", "MatchResult", "0..*", "composition", "lists"),
    ("Account", "1", "MatchResult", "0..*", "association", "appears in"),
    ("Project", "1", "Invitation", "0..*", "association", "offers"),
    ("Account", "1", "Invitation", "0..*", "association", "is sent"),
    ("Project", "1", "Proposal", "0..*", "association", "attracts"),
    ("Proposal", "1", "ProposalVersion", "1..*", "composition", "contains"),
    ("Proposal", "1", "CounterOffer", "0..*", "composition", "negotiates"),
    ("Proposal", "0..1", "CreditEvent", "0..*", "association", "causes"),
    ("Proposal", "1", "Contract", "0..1", "association", "leads to"),
    ("Project", "1", "Contract", "0..*", "association", "is governed by"),
    ("Contract", "1", "ContractVersion", "1..*", "composition", "contains"),
    ("ContractVersion", "1", "Acknowledgment", "0..2", "composition", "is accepted by"),
    ("PrdVersion", "1", "ContractVersion", "0..*", "association", "is locked by"),
    ("Contract", "1", "ContractMilestone", "1..*", "composition", "schedules"),
    ("ContractMilestone", "1", "Task", "0..*", "aggregation", "groups"),
    ("Task", "1", "TaskChange", "0..*", "composition", "logs"),
    ("ContractMilestone", "1", "Submission", "0..*", "composition", "receives"),
    ("Submission", "0..1", "ProjectFile", "1..20", "aggregation", "collects"),
    ("ChatMessage", "0..1", "ProjectFile", "0..*", "aggregation", "attaches"),
    ("ContractMilestone", "1", "EscrowAllocation", "0..1", "association", "is funded by"),
    ("EscrowAllocation", "1", "LedgerEntry", "1..*", "composition", "is recorded in"),
    ("ProviderEvent", "1", "EscrowAllocation", "0..1", "association", "confirms"),
    ("EscrowAllocation", "1", "Invoice", "0..*", "association", "is billed by"),
    ("Contract", "1", "Concern", "0..*", "association", "is disputed in"),
    ("EscrowAllocation", "1", "Settlement", "0..1", "association", "is closed by"),
    ("Submission", "1", "QaReport", "0..1", "association", "is evaluated in"),
    ("QaReport", "1", "CriterionResult", "1..*", "composition", "contains"),
    ("Submission", "1", "DeliveryDecision", "0..1", "association", "is decided by"),
    ("Contract", "1", "CompletionCertificate", "0..1", "association", "is proven by"),
    ("Contract", "1", "MetricSnapshot", "0..*", "association", "is measured by"),
    ("Contract", "1", "ChatMessage", "0..*", "composition", "hosts"),
    ("Contract", "1", "ThreadSummary", "0..*", "association", "is summarized in"),
    ("Account", "1", "ChatMessage", "0..*", "association", "sends"),
    ("Account", "1", "TicketReply", "0..*", "association", "writes"),
    ("Account", "1", "Concern", "0..*", "association", "raises"),
    ("SupportTicket", "1", "TicketReply", "0..*", "composition", "contains"),
    ("Suggestion", "1", "Vote", "0..*", "composition", "collects"),
    ("AiFunction", "1", "AiConfigVersion", "1..*", "composition", "is configured by"),
    ("AiFunction", "1", "AiCall", "0..*", "association", "is run as"),
    ("AiCall", "1", "Screening", "0..*", "association", "produces"),
    ("AiProvider", "", "RemoteAiProvider", "", "generalization", ""),
    ("AiProvider", "", "OfflineAiProvider", "", "generalization", ""),
    ("AiService", "1", "AiProvider", "1", "association", "calls"),
    ("AiService", "1", "AiCall", "0..*", "association", "records"),
    ("AiService", "1", "AiBudget", "1", "association", "respects"),
    ("ScopingService", "1", "AiService", "1", "association", "uses"),
    ("MatchingService", "1", "AiService", "1", "association", "uses"),
    ("ProposalService", "1", "AiService", "1", "association", "uses"),
    ("ContractService", "1", "AiService", "1", "association", "uses"),
    ("QaService", "1", "AiService", "1", "association", "uses"),
    ("SupportService", "1", "AiService", "1", "association", "uses"),
    ("CollaborationService", "1", "AiService", "1", "association", "uses"),
]

MODULES = {1: "Identity and Verification", 2: "Project Scoping", 3: "Talent Matching", 4: "Contracts and Proposals", 5: "Project Workspace", 6: "Escrow and Payments", 7: "QA and Validation", 8: "Analytics and Dashboard", 9: "Collaboration and Support", 10: "AI Service Layer and Registry"}


def check():
    names = [e[0] for e in ENTITIES] + [s[0] for s in SERVICES]
    assert len(names) == len(set(names)), "duplicate class"
    for a, _, b, _, kind, label in RELATIONS:
        assert a in names and b in names, (a, b)
        assert kind == "generalization" or label, (a, b)
    linked = {n for r in RELATIONS for n in (r[0], r[2])}
    assert all(e[0] in linked or e[0] in ("Embedding", "EmailMessage") for e in ENTITIES), "unlinked entity"


def operations(name):
    for e in ENTITIES:
        if e[0] == name:
            return [o.strip() for o in e[4].split(";") if o.strip()]
    for s in SERVICES:
        if s[0] == name:
            return [o.strip() for o in s[3].split(";") if o.strip()]
    raise KeyError(name)


if __name__ == "__main__":
    check()
    print(len(ENTITIES), "entities,", len(SERVICES), "control classes,", len(RELATIONS), "relations")
