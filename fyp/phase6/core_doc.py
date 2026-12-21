"""Writes content/ch3_core.md. Class tables and the data dictionary are generated from class_model.py and the Prisma schema."""
import re

from class_model import ENTITIES, MODULES, RELATIONS, SERVICES
from core_class import ATTRS, BUILT, CONTROL, DESIGNED_OPS, REL, ENUMS, MODEL, OPS, columns_of_built, foreign_keys
from core_draw import OUT, ROOT

DESC = {e[0]: e[5] for e in ENTITIES} | {s[0]: s[4] for s in SERVICES}
used_figures, discussed = [], []


def fig(name, caption):
    assert (OUT / f"{name}.png").exists(), name
    used_figures.append(name)
    return f"![{caption}](../diagrams/core/{name}.png)\n"


def table(caption, head, rows):
    cell = lambda v: str(v).replace("|", "/").replace("\n", " ")
    return f"Table: {caption}\n\n| " + " | ".join(head) + " |\n|" + " --- |" * len(head) + "\n" + "\n".join("| " + " | ".join(map(cell, r)) + " |" for r in rows) + "\n"


INVERSE = {  # how the second class of a relation describes the first
    "has": "belongs to", "opens": "opened by", "receives": "belongs to", "records": "recorded for", "submits": "submitted by", "uploads": "uploaded by", "earns": "earned by", "accumulates": "held by", "owns": "owned by",
    "writes": "written by", "triggers": "started by", "posts": "posted by", "casts": "cast by", "files": "filed by", "causes": "caused by", "requests": "requested by", "contains": "contained in", "plans": "planned in", "is checked by": "checks",
    "is compared with": "compared with", "is ranked in": "ranks candidates for", "is the basis of": "based on", "lists": "listed in", "appears in": "describes", "offers": "offered for", "is sent": "sent to", "attracts": "addressed to",
    "negotiates": "changes the terms of", "leads to": "results from", "is governed by": "governs", "is accepted by": "accepts", "is locked by": "locks", "schedules": "scheduled in", "groups": "grouped under", "logs": "logged for",
    "collects": "collected in", "attaches": "attached to", "is funded by": "funds", "is recorded in": "records a movement of", "confirms": "confirmed by", "is billed by": "bills", "is disputed in": "raised against", "is closed by": "closes",
    "is evaluated in": "evaluates", "is decided by": "decides on", "is proven by": "proves the completion of", "is measured by": "measures", "hosts": "sent in", "is summarized in": "summarizes", "sends": "sent by", "raises": "raised by",
    "is configured by": "configures", "is run as": "runs", "produces": "produced by", "calls": "called by", "respects": "limits", "uses": "used by", "controls": "controlled by", "caches": "cached by", "queues": "queued by", "appends": "added by",
}
SERVICE = {x[0] for x in SERVICES}


def links(name, near=None):
    out = []
    for a, ma, b, mb, kind, label in [*RELATIONS, *(REL[c] for c in CONTROL)]:
        if near and not {a, b} <= near:
            continue
        tail = {"composition": " (composition)", "aggregation": " (aggregation)"}.get(kind, "")
        count = lambda m, c: c if c in SERVICE and m == "1" else f"{m} {c}"
        if kind == "generalization":
            if name in (a, b):
                out.append(f"is the general class of {b}" if name == a else f"is a specialization of {a}")
        elif name == a:
            out.append(f"{label} {count(mb, b)}{tail}")
        elif name == b:
            out.append(f"{INVERSE[label]} {count(ma, a)}{tail}")
    return "; ".join(out)


def classes(caption, names):
    discussed.extend(names)
    rows = []
    for n in names:
        l = links(n)
        if l.count(";") > 9:  # hub classes: list only this figure, the overview shows the rest
            l = links(n, set(names)) + "; its other relations are shown in the two overviews and in the figures of the related modules"
        rows.append((n, "Built" if BUILT[n] else "Designed", DESC[n], (l[:1].upper() + l[1:] + ".") if l else "No stored relation."))
    return table(caption, ["Class", "Status", "Discussion", "Relationships and multiplicity"], rows)


# ---------------------------------------------------------------- data dictionary
DESIGN_ENUMS = {
    "ProposalStatus": "Draft, PendingChecks, Held, Submitted, CounterOffer, Accepted, Rejected, Withdrawn, NeedsRevision", "CreditState": "None, Reserved, Charged, Exempt, Refunded", "OfferStatus": "Open, Accepted, Declined",
    "ContractStatus": "Pending, Active, Completed, Cancelled", "VersionStatus": "Draft, PartlyAcknowledged, Effective, Superseded, Voided", "MilestoneState": "Drafted, Active, Submitted, QaChecked, Approved, Paid, Cancelled, Settled",
    "TaskState": "ToDo, InProgress, Submitted, QaReview, Approved, Completed", "EscrowState": "Allocated, Held, Released, Settled", "LedgerKind": "Funding, FreelancerNet, PlatformFee, Refund", "ConcernKind": "Concern, CancellationRequest",
    "ConcernStatus": "Open, UnderReview, Resolved", "Verdict": "Pass, Fail", "DecisionKind": "Revision, Acceptance", "MessageKind": "Human, System", "Priority": "Low, Normal, High, Urgent",
    "TicketState": "Open, Triaged, InProgress, AwaitingUser, Resolved, Closed", "SuggestionStatus": "Submitted, UnderReview, Accepted, Rejected", "Role": "Client, Freelancer",
}
OPTIONAL = {"Concern.outcome", "Concern.resolvedAt", "SupportTicket.followUpOf", "CounterOffer.clarification", "Contract.signedAt", "ContractVersion.reason", "Task.description", "TaskChange.previous", "Submission.note", "EscrowAllocation.gatesMetAt", "CriterionResult.evidence", "CriterionResult.gap", "DeliveryDecision.reason",
            "ReportExport.filter", "SupportTicket.resolvedAt", "ContentReport.outcome", "ProposalVersion.score", "ProposalVersion.scoreParts"}
RULE = {
    "Account.email": "normalized to lower case", "Account.displayName": "1 to 80 characters", "Account.isAdmin": "never set by registration", "FreelancerProfile.skills": "1 to 30 items", "FreelancerProfile.minBudget": "zero or more", "FreelancerProfile.portfolioUrl": "https only",
    "IdentityRequest.reference": "MOCK- pattern", "CompetenceEvidence.expiryDate": "not before issueDate", "CompetenceEvidence.fileSize": "at most 10 MB", "PrdVersion.coverage": "0 to 100", "PrdVersion.clarity": "0 to 100", "PrdVersion.creepScore": "0 to 10", "PrdVersion.version": "unique in project",
    "PrdVersion.status": "one Published per project", "Screening.prdVersionId": "becomes optional when Module 4 is built", "Screening.risk": "0 to 100", "Screening.confidence": "0 to 1", "MatchRun.run": "unique in project", "MatchRun.confidence": "0 to 1", "MatchResult.total": "50 to 100", "AiFunction.threshold": "0 to 1", "AiConfigVersion.version": "unique in function",
    "AiCall.attempts": "0 to 3", "AiCall.confidence": "0 to 1", "AiBudget.id": "always 1", "AiBudget.monthlyTokens": "zero or more", "Invitation.projectId": "unique with accountId", "MatchResult.runId": "unique with accountId", "Vote.accountId": "unique with suggestionId", "Proposal.accountId": "unique with projectId",
    "Acknowledgment.party": "unique in version", "ProviderEvent.providerId": "unique", "LedgerEntry.eventKey": "unique", "Invoice.number": "unique", "CompletionCertificate.reference": "unique", "CompletionCertificate.contractId": "unique", "Contract.projectId": "at most one contract per project that is not cancelled", "Contract.proposalId": "unique",
    "EscrowAllocation.contractMilestoneId": "unique", "Settlement.escrowAllocationId": "unique", "QaReport.submissionId": "unique", "DeliveryDecision.submissionId": "unique", "EscrowAllocation.base": "above zero", "EscrowAllocation.clientFee": "8 percent of base", "Settlement.earnedBase": "zero to base",
    "QaReport.score": "0 to 100", "QaReport.confidence": "0 to 1", "ProjectFile.size": "at most 50 MB", "ProjectFile.submissionId": "exactly one parent", "ProjectFile.chatMessageId": "exactly one parent", "ReportExport.rowCount": "at most 5,000", "ContractMilestone.amount": "above zero", "ContractMilestone.revisionLimit": "default 2",
    "Milestone.amount": "above zero, the sum equals the budget", "Milestone.date": "not after the deadline", "CreditEvent.amount": "balance at most 20", "DeliveryDecision.reason": "required for revision or override", "MetricSnapshot.progress": "0 to 100", "MetricSnapshot.health": "0 to 100", "ThreadSummary.confidence": "0 to 1", "ThreadSummary.version": "unique in contract",
    "ContractVersion.version": "unique in contract", "ProposalVersion.version": "unique in proposal", "Submission.version": "unique in milestone",
}
MEANING = {"followUpOf": "Earlier ticket that this ticket continues", 
    "id": "Generated identifier", "createdAt": "Time of creation in UTC", "updatedAt": "Time of the last change", "at": "Time of the event in UTC", "status": "Current state", "state": "Current state", "reason": "Recorded explanation", "title": "Short name", "body": "Message text", "version": "Sequence number", "confidence": "Model confidence",
    "accountId": "Related account", "projectId": "Related project", "prdVersionId": "Related PRD version", "proposalId": "Related proposal", "proposalVersionId": "Related proposal version", "contractId": "Related contract", "contractVersionId": "Related contract version", "contractMilestoneId": "Related milestone", "taskId": "Related task", "submissionId": "Related delivery",
    "chatMessageId": "Related chat message", "escrowAllocationId": "Related allocation", "providerEventId": "Confirming payment event", "qaReportId": "Related report", "supportTicketId": "Related ticket", "suggestionId": "Related suggestion", "functionId": "Related AI function", "runId": "Related ranking", "ownerId": "Client who owns the project",
    "decidedById": "Deciding Admin", "reviewerId": "Reviewing Admin", "decidedAt": "Decision time", "reviewedAt": "Review time", "aiCallId": "AI job that produced the data", "actorId": "Account that acted, empty for the system", "email": "Sign-in and contact address", "emailConfirmedAt": "Confirmation time, empty until confirmed",
    "displayName": "Name shown to others", "timezone": "Zone used to show dates", "passwordHash": "Salted scrypt hash", "identityStatus": "Mock identity result", "isAdmin": "Marks a privately provisioned Admin", "activeRole": "Role view in use", "passwordSetAt": "Time of the last password change", "lockedUntil": "End of the sign-in cooldown",
    "classification": "Individual or Organization", "organizationName": "Organization of the Client", "activatedAt": "Time the role became active", "headline": "Professional headline", "description": "Longer explanation", "skills": "Skill terms", "categories": "Supported work categories", "availability": "Readiness for work", "minBudget": "Lowest acceptable budget in PKR", "portfolioUrl": "Public portfolio link",
    "tokenHash": "SHA-256 of the secret token", "lastSeenAt": "Last activity, used for the idle limit", "revokedAt": "Time the session was ended", "purpose": "Action the link permits", "newEmail": "Requested new address", "expiresAt": "End of validity", "usedAt": "Time of use or replacement", "success": "Whether sign-in succeeded",
    "reference": "Supplied or issued reference", "issuer": "Organization that issued the credential", "issueDate": "Date of issue", "expiryDate": "Date the credential ends", "issuerScore": "Score stated by the issuer", "fileName": "Cleaned original name", "fileMime": "Type found from the content", "fileSize": "Size in bytes", "storageKey": "Random private storage name", "completedOn": "Completion date",
    "acceptanceBasis": "Normal acceptance or override", "originalQaScore": "Mean original QA score", "brief": "Client input with its milestones", "narrative": "Summary, objectives, questions and suggestions", "coverage": "Percentage of checklist items completed", "clarity": "Advisory clarity score", "creepScore": "Scope creep risk", "creepFlags": "Reasons for the creep score", "budgetRating": "Budget realism rating",
    "budgetAdvice": "Explanation of the rating", "sampleCount": "Number of comparable rates", "lowConfidence": "Marks an uncertain result", "approvedAt": "Time of Client approval", "publishedAt": "Time of publication", "amount": "Value in the unit of the record", "date": "Planned date", "criteria": "Acceptance criteria", "risk": "Risk score", "reasons": "Signals and reasons found", "reviewReason": "Admin explanation",
    "category": "Work or ticket category", "capturedOn": "Date of the sample", "run": "Ranking number", "confirmedAt": "Time the Client confirmed an uncertain list", "position": "Rank, starting at 1", "relevance": "Semantic relevance score", "verification": "Verification evidence score", "reputation": "Reputation score", "budget": "Budget fit score", "total": "Weighted total", "explanation": "Plain-language reason",
    "decision": "Recorded decision", "creditExempt": "Whether proposing is free", "kind": "Type of the record", "eventKey": "Key of the originating event", "creditState": "Credit treatment of the proposal", "approach": "Proposed way of working", "deliveryDate": "Offered delivery date", "revisions": "Offered revision rounds", "score": "Calculated score", "scoreParts": "Score components", "clarification": "Deliverable clarification",
    "signedAt": "Time both parties acknowledged", "terms": "Complete terms of this version", "party": "Acknowledging role", "dueDate": "Agreed delivery date", "revisionLimit": "Agreed revision rounds", "field": "Changed field", "previous": "Value before the change", "note": "Delivery note", "submittedAt": "Time of formal submission", "name": "Name", "mime": "Type found from the content", "size": "Size in bytes",
    "base": "Agreed milestone amount", "clientFee": "Fee paid by the Client", "gatesMetAt": "Time the last release gate was met", "providerId": "Identifier sent by Stripe", "outcome": "Result", "receivedAt": "Time of receipt", "number": "Invoice number", "fee": "Fee of this party", "net": "Amount after the fee", "issuedAt": "Time of issue", "earnedBase": "Part of the base that was earned", "platformFee": "Both fees on the earned base",
    "refund": "Amount returned to the Client", "verdict": "Original result", "warnings": "Limits of the inspection", "criterion": "Evaluated criterion", "mandatory": "Whether failure blocks a pass", "met": "Whether the criterion is met", "evidence": "Where the finding comes from", "gap": "What is missing", "override": "Whether a failed or uncertain result was accepted", "progress": "Weighted progress", "health": "Project health",
    "components": "Component values and formula version", "format": "PDF or CSV", "filter": "Applied filters", "rowCount": "Number of exported rows", "link": "Page to open", "readAt": "Time of reading, empty when unread", "recipient": "Destination address", "subject": "Subject line", "sentAt": "Time of sending", "text": "Summary text", "pinned": "Whether the summary is shown", "priority": "Handling priority", "resolvedAt": "Time of resolution",
    "targetType": "Type of the affected record", "targetId": "Identifier of the affected record", "module": "Owning module number", "tier": "Agent or Capability", "trigger": "Event that starts the function", "outputType": "Returned output", "humanGate": "Required human action", "threshold": "Confidence threshold", "model": "Configured model name", "configVersion": "Configuration in force", "implemented": "Whether this increment can run it",
    "cacheKey": "Hash of owner, configuration and input", "cacheHit": "Whether a stored result was reused", "provider": "Remote or offline provider", "attempts": "Provider attempts made", "output": "Validated result", "error": "Safe failure message", "inputTokens": "Tokens sent", "outputTokens": "Tokens received", "costUsd": "Estimated cost", "humanOutcome": "Recorded human decision", "startedAt": "Start time", "finishedAt": "End time",
    "monthlyTokens": "Shared monthly token ceiling", "textHash": "SHA-256 of the embedded text", "embedding": "Vector value", "action": "Name of the action", "detail": "Additional non-sensitive facts",
}


def describe(name, col):
    return {"CreditEvent.amount": "Credits added or used", "Milestone.amount": "Milestone amount in PKR", "CategoryRate.amount": "Sample price in PKR", "EmailMessage.status": "Delivery state, Queued in this increment", "AuditEvent.reason": "Recorded explanation where required"}.get(f"{name}.{col}") or MEANING[col]


def dictionary(name):
    rows = []
    built = name in MODEL
    if built:
        cols = columns_of_built(name)
        targets = {t for *_, t in cols}
        refs = {c for c, t, _ in foreign_keys(name) if t not in targets}
        for col, typ, opt, uniq, default, pk, target in cols:
            key = "PK, FK" if pk and target else "PK" if pk else f"FK to {target}" if target else "REF" if col in refs or col in ("aiCallId", "reviewerId", "decidedById", "actorId") else ""
            rule = [] if pk else ["Optional" if opt else "Required"]
            rule += (["unique"] if uniq else []) + ([f"default {default}"] if default and default not in ("now()", "cuid()") else [])
            base = typ.replace("[]", "")
            rule += ["one of: " + ", ".join(ENUMS[base])] if base in ENUMS else []
            rows.append([col, typ, key, rule, col])
        for col, target, _ in foreign_keys(name):
            if target not in targets and col not in [c[0] for c in cols]:
                rows.append([col, "String", f"FK* to {target}", ["Optional", "added with Module 4"], col])
    else:
        if name != "Milestone":
            rows.append(["id", "String", "PK", [], "id"])
            rows += [[c, "String", f"FK to {t}", ["Optional" if o else "Required"], c] for c, t, o in foreign_keys(name)]
        for a in ATTRS[name]:
            col, typ = [p.strip() for p in a.split(":")]
            typ_ = ({"Money": "JSON number"}.get(typ, "JSON text") if name == "Milestone" else {"Money": "Decimal(14,2)"}.get(typ, typ))
            rule = ["Required before approval"] if name == "Milestone" else ["Optional" if f"{name}.{col}" in OPTIONAL else "Required"] + (["one of: " + DESIGN_ENUMS[typ]] if typ in DESIGN_ENUMS else [])
            rows.append([col, typ_, "", rule, col])
    out = []
    for col, typ, key, rule, m in rows:
        extra = RULE.get(f"{name}.{col}")
        parts = rule + ([extra] if extra else [])
        out.append((col, typ, key or "None", "; ".join(parts) or "Required", describe(name, m)))
    return table(f"Data dictionary of {name}", ["Attribute", "Type", "Key", "Constraint", "Description"], out)


# ---------------------------------------------------------------- text
STATES = [
    ("state_01_account", "Account", "An account needs a state model because confirmation, the sign-in cooldown, Admin enforcement and closure all decide what its owner may do.",
     "A registration creates an unconfirmed account. A valid confirmation link makes it active. Five failed sign-ins within the last 15 minutes lock sign-in for 15 minutes without changing any marketplace record. Only an Administrator can restrict, suspend or restore an account, and every such decision needs a reason. Closure waits until no contract or hold remains. In the database, Unconfirmed is an empty emailConfirmedAt value and Locked is a future lockedUntil value, so both can be checked together with the stored account status. Closure is designed and not yet built."),
    ("state_02_identity_request", "Identity Request", "A mock identity request controls access to publishing and matching, so its decision must happen once and stay traceable.",
     "A request starts as Pending and an Administrator approves or rejects it with a reason. Both results are final for that request. A rejected user submits a new request, which starts its own life cycle and keeps the earlier decision in the history."),
    ("state_03_competence_evidence", "Competence Evidence", "Evidence adds to the competency score only during part of its life, so its validity has to be modelled over time.",
     "Accepted files wait as Pending. Approved evidence contributes to the score until an Administrator revokes it or its expiry date passes. The Expired state is calculated from the expiry date whenever the score is read, so no scheduled job is needed to remove the contribution."),
    ("state_04_prd_version", "PRD Version", "The PRD version is the central object of Module 2. It passes a checklist gate, Client approval and risk screening before other users can see it.",
     "The Client approves an exact draft, which then waits for screening. A clear result publishes it. A suspicious or uncertain result is held for an Administrator. When the screening service is unavailable the version waits for a retry and is never published by default. Publishing a newer version supersedes the previous one, so a project has at most one published version. The reverse is refused: an older version, even one that an Administrator accepts late, is not published when a newer version is already published."),
    ("state_05_ai_call", "AI Call", "An AI job can retry, time out or return an uncertain answer, and later steps depend on which of these happened.",
     "A job runs after the quota and budget checks. A temporary error or an unusable answer causes another attempt, up to three attempts and 120 seconds. A valid answer is Completed or needs human review, depending on its confidence. A permanent error ends the job at once. A failed job returns no answer, so the calling service cannot continue as if it had one."),
    ("state_06_proposal", "Proposal", "A proposal moves through checks, negotiation and selection, and each step has different effects on credits and visibility.",
     "A submitted proposal stays hidden until risk screening and scoring return valid results. The parties can then exchange counter-offers. Selection moves one proposal to Accepted, and selecting another before both parties sign returns it to Submitted. A change to the published PRD asks the Freelancer for a revised version at no extra credit. A Freelancer can withdraw a proposal at any point before a contract is signed, and the figure shows the usual case. A withdrawn proposal can be reactivated before a contract exists. It passes the checks again and costs no second credit."),
    ("state_07_contract_version", "Contract Version", "Terms may take effect only when both parties accept the same text, so each version needs its own life cycle.",
     "The first acknowledgment makes a version partly acknowledged and the second makes it effective. Any change to the text voids the version and its acknowledgments and creates a new draft. The policy requires mutual acknowledgment and the voiding of replaced drafts but names no states, so the state names are design decisions. An amendment follows the same path and supersedes the earlier terms only when it becomes effective."),
    ("state_08_contract_milestone", "Contract Milestone", "The milestone connects work, quality assurance and payment. Its state decides which action is permitted next.",
     "Funding starts the work. A delivery is checked before the Client decides, and the Client can request a revision within the agreed allowance. Approval alone does not mean payment: the milestone becomes Paid only after the simulated release is committed. The composite state Funded work shows that an Administrator can settle held funds from any of its inner states. Settled and Cancelled are not successful completions."),
    ("state_09_task", "Task", "Tasks appear on a six-column board, and each column change has a defined authority.",
     "The hired Freelancer starts and submits work. The system moves a task to quality review after a formal delivery. A recorded finding returns it to progress, Client acceptance approves it, and the milestone payment completes it."),
    ("state_10_escrow_allocation", "Escrow Allocation", "Simulated money must move exactly once, so every possible end of an allocation has to be explicit.",
     "An allocation exists only after a verified test payment. The normal path releases it when the last gate is met. A concern holds it, after which it can return to the normal path or be settled finally by an Administrator. Released and Settled are final, which prevents a second payment. A settlement may return all, part or none of the funds to the Client, so a full refund is also Settled. The policy describes these rules without naming the states, and the names were chosen in this design."),
    ("state_11_concern", "Concern", "A concern freezes all unsettled funds of a project, so the system has to know when it is resolved.",
     "A concern opens immediately and freezes the escrow. An Administrator reviews the records for a logged purpose and records the outcome. The outcome and the time of resolution are stored with the concern. The freeze is lifted separately and only when every concern that requires it is resolved. The policy distinguishes only resolved and unresolved concerns. UnderReview was added so that both parties can see that the review has started."),
    ("state_12_support_ticket", "Support Ticket", "A ticket waits for different people at different times, and its state shows who must act.",
     "An Administrator confirms the suggested category and priority before work starts. The ticket can wait for the user and return to progress. A resolved ticket can be reopened within seven days and is closed afterwards. A later problem needs a new ticket, which refers to the earlier one."),
]

CLASS_FIGS = [
    ("class_01_account", "Class diagram: account and access", "The Account class is the root of Module 1. It owns its profiles, sessions, links and login history by composition, because none of them has a meaning without the account. The two role profiles are optional, which allows one person to hold one or both marketplace roles with a single identity.",
     ["Account", "ClientProfile", "FreelancerProfile", "Session", "AccountToken", "LoginEvent"]),
    ("class_02_verification", "Class diagram: verification, awards and credits", "These classes record how an account earns trust. Identity requests, evidence, certificates and credit events are linked to the account by simple associations, because each is an independent historical record that remains after the account changes. The completion certificate is linked to the contract whose completion it proves.",
     ["IdentityRequest", "CompetenceEvidence", "CompletionCertificate", "CreditEvent", "Notification"]),
    ("class_03_scoping", "Class diagram: project scoping", "A project is composed of numbered PRD versions, and each version is composed of its milestones. A PRD version or a milestone has no meaning outside its project. Screenings are associated with the version that they checked. The same Screening class also serves proposal versions, so each record uses exactly one of the two links. The link to a proposal version is designed.",
     ["Project", "PrdVersion", "Milestone", "Screening", "CategoryRate"]),
    ("class_04_matching", "Class diagram: talent matching", "A match run stores one ranking for one published PRD version and is composed of its results. Results are never recalculated in place, so the Client can see why a person was recommended at that time. Invitations are kept apart from results because a person is invited only once for a project, while rankings can be repeated. A project sends at most five priority invitations in total.",
     ["MatchRun", "MatchResult", "Invitation"]),
    ("class_05_proposal", "Class diagram: proposals and negotiation", "One proposal per Freelancer and project is composed of its versions and counter-offers. Credit events refer to the proposal that caused them, which lets the system charge and refund each proposal at most once. A selected proposal leads to at most one contract.",
     ["Proposal", "ProposalVersion", "CounterOffer"]),
    ("class_06_contract", "Class diagram: contracts and amendments", "A contract is composed of versions, and a version of at most two acknowledgments, one for each party. The contract also owns the milestones that will be delivered and paid. Every version refers to the locked PRD version on which it is based.",
     ["Contract", "ContractVersion", "Acknowledgment"]),
    ("class_07_workspace", "Class diagram: project workspace", "The milestone groups its tasks by aggregation, because a task can be edited, moved and reported on its own, whereas deliveries belong to the milestone by composition. Files are aggregated by a delivery or by a chat message. Each file has exactly one of these parents.",
     ["ContractMilestone", "Task", "TaskChange", "Submission", "ProjectFile"]),
    ("class_08_payment", "Class diagram: escrow and payments", "An escrow allocation belongs to one milestone and is composed of ledger entries that are never edited. A verified provider event creates it and at most one settlement closes it. Concerns are linked to the contract, because a concern freezes the whole project rather than one milestone.",
     ["EscrowAllocation", "LedgerEntry", "ProviderEvent", "Invoice", "Concern", "Settlement"]),
    ("class_09_quality_analytics", "Class diagram: quality assurance and analytics", "Each delivery has at most one original quality report and one Client decision. Keeping them in separate classes preserves the original verdict when the Client overrides it. Metric snapshots and exports are independent records used by the dashboards.",
     ["QaReport", "CriterionResult", "DeliveryDecision", "MetricSnapshot", "ReportExport"]),
    ("class_10_collaboration", "Class diagram: collaboration and support", "Chat messages belong to the contract whose parties may read them. Summaries are associated with the contract and never replace the messages. Tickets, suggestions, votes and content reports belong to the account that created them.",
     ["ChatMessage", "ThreadSummary", "SupportTicket", "TicketReply", "Suggestion", "Vote", "ContentReport"]),
    ("class_11_ai", "Class diagram: AI service layer and audit", "All AI work passes through AiService. It depends only on the general class AiProvider, which has two specializations: RemoteAiProvider calls an OpenAI-compatible service and OfflineAiProvider applies rules when no key is configured. Every job is stored as an AiCall that names the function, configuration and provider that were used.",
     ["AiService", "AiProvider", "RemoteAiProvider", "OfflineAiProvider", "AiFunction", "AiConfigVersion", "AiCall", "AiBudget", "Embedding", "AuditService", "AuditEvent"]),
    ("class_12_control_marketplace", "Class diagram: control classes of Modules 1 to 3", "Control classes hold the operations that the interface may request. Each one checks the rights of the account, applies the rules and changes entities in one transaction. The figure links each control class to the main entity that it controls. ScopingService and MatchingService use the shared AI service.",
     ["AccountService", "ProfileService", "VerificationService", "ScopingService", "MatchingService"]),
    ("class_13_control_contract", "Class diagram: control classes of Module 4", "These classes control credits, proposals and contracts. Only the credit grants are built in the current increment. ProposalService and ContractService ask the shared AI service for the proposal score and the contract draft, but a person makes every decision.",
     ["CreditService", "ProposalService", "ContractService"]),
    ("class_14_control_delivery", "Class diagram: control classes of Modules 5 to 7", "These classes control the work after hiring. PaymentService is the only class that moves simulated funds, which keeps all release rules in one place. QaService uses the shared AI service to evaluate a delivery.",
     ["WorkspaceService", "PaymentService", "QaService"]),
    ("class_15_control_support", "Class diagram: control classes of Modules 8 and 9", "These classes serve dashboards, communication and support. NotificationService is already built, because the first modules need it. EmailMessage is detailed here because it has no relation to another entity.",
     ["DashboardService", "CollaborationService", "SupportService", "NotificationService", "EmailMessage"]),
]


def main():
    t = []
    W = t.append
    W("""# Chapter 3: Design and Architecture

This chapter describes the design of the complete Kinetix system. It presents the conceptual architecture, the internal architecture style, the design models and the data design. The design covers all ten modules that were specified in Chapter 2.

Part of this design is already implemented. Increment 1 contains Identity and Verification, Project Scoping, Talent Matching and the AI Service Layer, together with the notifications and credit grants that these modules need. Figures mark the remaining parts with a dashed border, and tables mark them as Designed. Chapter 4 describes what has been implemented and Chapter 5 describes how it was tested.

## System Architecture Overview

### Purpose

The system architecture overview gives stakeholders a view of the whole system before its internal structure is discussed. It shows the main components, their responsibilities, the technologies used and the way in which control and data move between them.

### Main Components

The line and box diagram names the main components of Kinetix and connects those that work together. A line states only that two components have a relationship. It does not state a direction or an order.
""")
    W(fig("arch_1_line_box", "Line and box diagram of Kinetix"))
    W("""Both interfaces reach the application through Identity, Verification and Access Control, because every request needs a known account and a permitted role. Project Scoping, Talent Matching, and Contracts and Proposals form the hiring part of the life cycle. Project Workspace, QA and Validation, and Escrow and Payments form the delivery part. The AI Service Layer is connected to the five modules that need AI assistance, so no module contacts a model directly. The dashboard reads the results of payments and collaboration. Access control also applies to the delivery modules, although the diagram does not repeat those lines.

### Conceptual Architecture

The conceptual architecture adds users, services, storage and external systems. Arrows show the flow of requests and data.
""")
    W(fig("arch_2_conceptual", "Conceptual system architecture of Kinetix"))
    W("""A user opens the web application in a browser. The application sends each request to the security services, which identify the session, check the role and validate the input. Only an authorized command reaches the application services. These services read and change records in PostgreSQL inside transactions and keep uploaded files in private storage. They send the AI model service only the text that the selected function needs and accept only a structured answer that passes validation.

Stripe test mode, email delivery and Redis are part of the design and are not connected in the current increment. Emails are stored in an outbox table, and AI jobs run during the request.

### Responsibilities of the Components

""")
    W(table("Responsibilities of the system components", ["Component", "Responsibility", "Status"], [
        ("Web application", "Presents the screens for Clients, Freelancers and Administrators and returns clear messages.", "Built for Modules 1, 2, 3 and 10"),
        ("Security services", "Identify the session, enforce roles and ownership, validate input and limit sign-in attempts, links and AI jobs.", "Built, the general request limit is designed"),
        ("Identity and Verification", "Manages accounts, profiles, mock identity, competence evidence and the Reputation Passport.", "Built, except completion awards"),
        ("Project Scoping", "Turns a guided brief into an approved and screened PRD.", "Built"),
        ("Talent Matching", "Ranks eligible Freelancers, explains the ranking and sends invitations.", "Built"),
        ("Contracts and Proposals", "Manages credits, proposals, negotiation, contracts and amendments.", "Designed, credit grants built"),
        ("Project Workspace", "Manages milestones, tasks, deliveries and project context.", "Designed"),
        ("Escrow and Payments", "Keeps the simulated ledger, releases payments and handles holds and settlements.", "Designed"),
        ("QA and Validation", "Checks deliveries against agreed criteria and records Client decisions.", "Designed"),
        ("Analytics and Dashboard", "Calculates progress, health and reports.", "Designed"),
        ("Collaboration and Support", "Provides chat, notifications, tickets, suggestions and moderation.", "Designed, in-app notifications built"),
        ("AI Service Layer and Registry", "Validates, limits, retries and records every AI job for the twelve registered functions.", "Built, six of twelve functions can run"),
        ("PostgreSQL with pgvector", "Stores all records, the audit history and skill vectors.", "Built"),
        ("Private file storage", "Stores evidence and project files outside the public web folder.", "Built for evidence"),
    ]))
    W("""### Communication between Components

The browser and the application communicate over HTTP requests that carry an HTTP-only session cookie. A deployed installation must use HTTPS. Inside the application, modules communicate through direct function calls in the same process. This keeps a business action and its audit record in one database transaction. The application communicates with the database through the Prisma client, and with the AI model service through HTTPS requests that contain a fixed schema.

The delivery modules will receive Stripe events through a signed callback and will use Redis for background jobs and real-time messages. These channels follow the same rule: an external message is verified first and is then passed to one application service.

### Technologies and Services

""")
    import json
    pkg = json.loads((ROOT.parent.parent / "kinetix" / "package.json").read_text(encoding="utf-8"))
    ver = {**pkg["dependencies"], **pkg["devDependencies"]}
    v = lambda n: ver[n].lstrip("^")
    W(table("Technologies, components and security mechanisms used in the system architecture", ["Component", "Description", "Technology Used", "Security Mechanism"], [
        ("Web application", "Screens for all three roles", f"Next.js {v('next')}, React {v('react')}, TypeScript 5, Tailwind CSS 4, shadcn/ui", "Content Security Policy, escaped output, HTTP-only and SameSite cookie"),
        ("Application services", "Business logic of the modules", f"Node.js 22, Next.js server actions, Zod {v('zod')}", "Session, role and ownership checks on every command, validated input"),
        ("Authentication", "Accounts, sessions and links", "Node.js crypto module", "Salted scrypt hashes, hashed tokens, sign-in cooldown, immediate revocation"),
        ("Database", "Records, audit and vectors", f"PostgreSQL 17, pgvector, Prisma {v('prisma')}", "Parameterized queries, unique keys, append-only audit trigger"),
        ("File storage", "Evidence and project files", "Private server folder", "Content check, size limit, random names, authorized download"),
        ("AI service layer", "Shared access to AI functions", "OpenAI-compatible interface or offline rules", "Minimized input, validated output, quotas, budget and human gates"),
        ("Admin panel", "Reviews, AI configuration and audit", "Next.js, React", "Separate private accounts, recorded reasons and purposes"),
        ("Payment gateway (designed)", "Test funding of milestones", "Stripe Connect test mode", "Signed events, duplicate check, internal ledger"),
        ("Email delivery (designed)", "Account and project emails", "SMTP-compatible service", "Minimal content, single-use links"),
        ("Background work (designed)", "Jobs and real-time messages", "Redis 7, BullMQ 5, Socket.IO 4", "Authenticated channels, bounded retries"),
    ]))
    W("""## Architecture Style and Pattern

### Selected Style

Kinetix uses a layered architecture inside one deployable application, which is also called a modular monolith. Each layer has one kind of responsibility, and each module has its own services and rules within these layers.
""")
    W(fig("arch_3_layers", "Layered architecture with the components of Kinetix"))
    W("""The presentation layer contains pages, components and server actions. It reads form input, finds the signed-in account and shows results. It contains no business decision. Pages also read lists for display directly through the database client. The only change that they make themselves is marking a notice as read.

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

""")
    W(table("Architecture alternatives and reasons for the decision", ["Alternative", "Strength", "Reason for not selecting it"], [
        ("Model View Controller only", "Familiar separation of screens and control", "It does not say where rules and technical services belong. Controllers would collect business rules."),
        ("Separate API server and client", "Clear network boundary and support for other clients", "The scope has one web client. Two applications would repeat validation, deployment and test work."),
        ("Microservices", "Independent scaling and deployment", "Publication, contracts and escrow need shared transactions. The expected load does not justify distributed coordination."),
    ]))
    W("""### Interaction among the Layers

Calls go downward only. A typical request starts in a server action, continues in one service and returns a value or a safe message. The service may call the rule layer and the infrastructure layer. The rule layer calls no other layer. A service may call another service through its public operations, for example when ScopingService asks AiService to run a function. Apart from marking a notice as read, every change of a record goes through a service.

### Deviations from the Planned Technology Baseline

Constraints CON-03 and CON-04 in Chapter 2 list a technology baseline. The current increment differs from it in the following points. Each difference is limited to one layer and can be reviewed when the related module is built.

""")
    W(table("Deviations from constraints CON-03 and CON-04", ["Planned technology", "Current solution", "Reason"], [
        ("Auth.js (NextAuth) 5", "Own sessions stored in PostgreSQL", "The credentials provider of Auth.js supports only token sessions. FR-004 and FR-005 require that a session can be ended immediately."),
        ("LangChain.js", "Direct calls through the AiProvider interface", "The functions built so far are single structured calls or a vector comparison. LangChain can be added inside the provider when QA evaluation needs several steps."),
        ("BullMQ 5 and Redis 7", "AI jobs run during the request with a limit of 120 seconds", "Quotas and job states are already stored in the database. The user waits for the answer, so NFR-PER-02 is not yet met for AI actions. Background jobs will close this gap."),
        ("Socket.IO", "Not used yet", "Real-time messages belong to Module 9."),
    ]))
    W("""## Design Models

Kinetix was designed with an object-oriented approach. The following models describe the same system from different views. Activity diagrams show the actions in each non-trivial use case. Class diagrams show the structure. Sequence diagrams show how objects of these classes cooperate in each use case. State diagrams show the life cycle of the objects that change through events.

Data flow diagrams are not included. The project template assigns them to the procedural approach, in which processes are separated from data. In Kinetix, the operations and the data that they change belong to the same classes, and the movement of data is already shown by the conceptual architecture and the sequence diagrams.

### Activity Diagrams

Each activity diagram is derived from one use case in Chapter 2. It shows the actions of the process and the participant that performs each action in a separate swimlane. Decisions use empty UML decision nodes, and the condition of each outgoing path is written as a guard in square brackets. The diagrams do not describe screens or navigation.

<<ACTIVITY>>

### Class Diagrams

The class model contains """ + f"{len(ENTITIES)} entity classes and {len(SERVICES)} control and provider classes" + """. It is divided into two overviews and """ + {15: "fifteen"}[len(CLASS_FIGS)] + """ detailed diagrams, so that each diagram remains readable. Entity classes hold data. Control classes hold the operations that the interface may request. A minus sign marks an operation that only the class itself uses.

The notation follows UML. A filled diamond shows composition, in which the part cannot exist without the whole. A hollow diamond shows aggregation, in which the part can be handled separately. A plain line shows a simple association, and a hollow triangle shows generalization. Every association has a name, and the small triangle beside the name shows the direction in which it is read. The numbers at both ends give the multiplicity. A class that is shown by its name only is detailed in another figure. The figures list the main attributes, and the data dictionary lists every column.

The operations in the entity classes state which behaviour belongs to each object. In the current source code, records are plain database objects, and the control class in charge carries out these operations.
""")
    W("""The first overview shows the marketplace side, from the account to the proposal. Account and Project are its two centres. Profiles, sessions and requests belong to the account, while PRD versions, rankings, invitations and proposals belong to the project. The AI classes are included because a screening must be traceable to the AI job that produced it.
""")
    W(fig("class_00_overview_marketplace", "Class diagram: overview of the marketplace side"))
    W("""The second overview shows the delivery side, which is designed and not yet built. It starts where the first one ends: a selected proposal leads to a contract. The contract milestone then connects tasks, deliveries, quality reports and escrow. Account, Project, Proposal and PrdVersion appear in both overviews because they connect the two sides.
""")
    W(fig("class_00_overview_delivery", "Class diagram: overview of the delivery side"))
    W("""EmailMessage, AiBudget and Embedding have no stored relation to another entity. They are therefore left out of the overviews and appear in the detailed figures.
""")
    for name, caption, text, names in CLASS_FIGS:
        W(f"### Class Diagram: {caption.split(': ')[1][0].upper() + caption.split(': ')[1][1:]}\n\n{text}\n")
        W(fig(name, caption))
        W(classes(f"Discussion of the classes: {caption.split(': ')[1]}", names))
    W("""### Sequence Diagrams

Each sequence diagram shows one use case in terms of the classes above. Every participant is an actor, an interface or a class from the class diagrams, and every message to a class is an operation that the class declares.

<<SEQUENCE>>

### State Transition Diagrams

A state diagram is useful for an object whose permitted actions depend on earlier events. Twelve objects in Kinetix meet this condition. Objects that are only created and read, such as an audit event or a ledger entry, have no state diagram. Project and Contract have none either, because their status only follows the state of their versions and milestones. Account, IdentityRequest, CompetenceEvidence, PrdVersion and AiCall are built. The other seven objects are designed, and the name in the corner of their figures says so. Each transition is labelled with its event and, where needed, with a guard condition in square brackets.
""")
    for name, title, why, text in STATES:
        W(f"### State Diagram: {title}\n\n{why}\n")
        W(fig(name, f"State transition diagram of {title}"))
        W(text + "\n")
    W("""## Data Design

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

""")
    W(table("Data storage items", ["Storage item", "Content", "Technology", "Status"], [
        ("Main database", f"{len(MODEL)} tables for accounts, projects, matching, AI records and audit", "PostgreSQL 17", "Built"),
        ("Vector data", "Cached skill and profile vectors in the Embedding table", "pgvector extension", "Built"),
        ("Evidence files", "PDF, PNG and JPEG credentials up to 10 MB", "Private server folder", "Built"),
        ("Email outbox", "Queued messages in the EmailMessage table", "PostgreSQL 17", "Built, delivery designed"),
        ("Delivery tables", "Proposals, contracts, workspace, payments, QA and support", "PostgreSQL 17", "Designed"),
        ("Project files", "Deliveries and chat files up to 50 MB each", "Private storage", "Designed"),
        ("Job and message data", "Short-lived background jobs and real-time events", "Redis 7", "Designed"),
    ]))
    W("""### Entity Relationship Diagrams

The entity relationship diagrams show the tables, their primary keys and their foreign keys. The model is divided into four parts. Attributes are listed in the data dictionary. An identifier marked REF is stored for traceability without a database constraint. The identifiers of AI jobs and of deciding Admins are listed without a line, which keeps the figures readable. A key marked FK* will be added to an existing table when the related module is built.
""")
    for name, cap, text in [
        ("erd_1_identity_ai", "Entity relationship diagram: identity, AI and audit", "The first part contains the account with the records that belong to it, together with the AI registry and the independent reference tables. A profile uses the account identifier as its own primary key, which guarantees at most one profile of each kind. EmailMessage, AiBudget, Embedding and CategoryRate have no foreign key."),
        ("erd_2_scoping_matching", "Entity relationship diagram: scoping, matching and proposals", "The second part follows a project from its PRD versions to rankings, invitations and proposals. Milestone has no table of its own at this stage because it is part of the stored brief. A screening refers to a PRD version today. When Module 4 is built, this key becomes optional and a screening refers either to a PRD version or to a proposal version. A project can have several contract records, because a voided draft is kept as a cancelled contract."),
        ("erd_3_contract_delivery", "Entity relationship diagram: contract, delivery, quality and payment", "The third part starts at the contract. The milestone table connects tasks and deliveries with the escrow allocation. Quality reports, decisions and settlements are separate tables, so an original result or payment is never overwritten."),
        ("erd_4_support", "Entity relationship diagram: collaboration and support", "The fourth part contains communication and support. Chat messages and summaries belong to a contract. Tickets, replies, suggestions, votes, content reports and concerns belong to an account."),
    ]:
        W(text + "\n")
        W(fig(name, cap))
    W("""### Data Dictionary

The data dictionary describes every entity. For built entities, the columns, types and constraints are taken from the database schema of the source code. For designed entities, they state the planned structure. Required means that a value must be present. PK is a primary key, FK is a foreign key and REF is a stored identifier without a database constraint. FK* is a foreign key that will be added to an existing table. Float is used for scores, and Decimal(14,2) is used for money.
""")
    for m, title in MODULES.items():
        ents = [e for e in ENTITIES if e[1] == m]
        W(f"### Data Dictionary: Module {m} {title}\n")
        for e in ents:
            where = "It is stored as JSON inside the brief of a project or PRD version." if e[0] == "Milestone" else "The table is part of the current database." if e[2] else "The table is designed and not yet created."
            W(f"{e[0]}: {e[5].split('. ')[0].rstrip('.')}. {where}\n")
            W(dictionary(e[0]))
    text = "\n".join(t)
    text = re.sub(r"\n{3,}", "\n\n", text)
    # self-check: nothing missing, nothing said twice, house style respected
    assert sorted(discussed) == sorted(DESC), set(DESC) ^ set(discussed)
    assert set(used_figures) == {p.stem for p in OUT.glob("*.png")}, set(used_figures) ^ {p.stem for p in OUT.glob("*.png")}
    assert "—" not in text and "–" not in text
    (ROOT / "content").mkdir(exist_ok=True)
    (ROOT / "content" / "ch3_core.md").write_text(text, encoding="utf-8")
    print(len(used_figures), "figures,", text.count("\nTable: "), "tables,", len(text.split()), "words")


if __name__ == "__main__":
    main()
