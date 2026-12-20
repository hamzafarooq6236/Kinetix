"""Phase 2 requirements-model data; no application implementation."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
MODEL = {"project": "Kinetix", "phase": 2, "date": "26 October 2026", "actors": [], "use_cases": [], "relationships": [], "views": []}

def actor(id, name, kind, parent, description):
    MODEL["actors"].append(dict(id=id, name=name, kind=kind, parent=parent, description=description))

actor("A01", "Visitor", "human", None, "Unauthenticated prospective marketplace user. Public registration creates Client and/or Freelancer access, never Admin access.")
actor("A02", "Account Holder", "abstract", None, "Common account participant, including confirmation, sign-in, recovery and notifications. This role does not grant marketplace permissions.")
actor("A03", "Marketplace User", "abstract", "A02", "Shared Client/Freelancer behavior. Project actions require membership in the relevant project, not merely a marketplace account.")
actor("A04", "Client", "human", "A03", "Owns a project and its PRD; selects one Freelancer, funds milestones and accepts work. Cannot apply to the account's own project.")
actor("A05", "Freelancer", "human", "A03", "Maintains competence evidence, applies to eligible matched projects and performs the hired project's milestones.")
actor("A06", "Admin", "human", "A02", "Privately provisioned, separate account class. Performs authorized verification, moderation, support, settlement and oversight; cannot act as Client or Freelancer.")
actor("A07", "AI Model Provider", "external", None, "External model/embedding interface. The three Agents, nine Capabilities and service registry remain inside Kinetix.")
actor("A08", "Stripe Test Service", "external", None, "Test-mode funding interface with verified, deduplicated callbacks. The Kinetix ledger owns simulated escrow; there is no live-bank payout actor.")
actor("A09", "Email Delivery Service", "external", None, "External delivery interface for account and project-event email. In-app notification storage is internal.")

def u(n, name, actors, screens, rules, pre, flow, alt, post, kind="goal"):
    MODEL["use_cases"].append(dict(id=f"UC-{n:02d}", name=name, actors=actors.split(), screens=screens.split(), rules=rules.split(), preconditions=pre, main_flow=flow, alternatives=alt, postconditions=post, kind=kind))

u(1, "Register marketplace account", "A01", "M01 M02", "R02 R03 R18", "No account exists for the normalized email.",
  ["Visitor supplies identity/contact basics, password and initial Client or Freelancer role.", "Kinetix validates uniqueness and credentials, creates the inactive/unconfirmed account and role-profile draft, and persists the confirmation notification."],
  ["Duplicate email directs the person to sign-in/recovery without creating a second account.", "Admin is absent from public role choices; failed email delivery leaves a retryable notification."], "An unconfirmed marketplace account exists; marketplace privileges remain gated.")
u(2, "Confirm email address", "A02", "M01", "R02 R18", "An account has a pending email confirmation.",
  ["Account Holder follows the confirmation link.", "Kinetix validates the single-use token and 24-hour expiry, then confirms the email."],
  ["Expired/used/invalid tokens do not confirm another account; the user can request a replacement."], "Email confirmation is recorded; profile and mock-identity gates still apply.")
u(3, "Sign in", "A02", "M01", "R02 R19", "The person holds a Kinetix account.",
  ["Account Holder submits credentials.", "Kinetix checks credentials and account status, creates the bounded session, and opens permitted role access."],
  ["Invalid credentials are throttled after five failures in 15 minutes.", "Restricted accounts receive permitted recovery/support access; they gain no marketplace privilege."], "An authorized session and login-history/audit event exist.")
u(4, "Sign out", "A02", "M01", "R02 R19", "An authenticated session exists.",
  ["Account Holder requests sign-out.", "Kinetix invalidates the session and closes authenticated real-time access."],
  ["A repeated request is harmless; idle/absolute expiry also ends the session."], "The session no longer authorizes actions.")
u(5, "Recover account access", "A02", "M01", "R02 R18 R19", "The person has access to the account's email address.",
  ["Account Holder requests password recovery.", "Kinetix issues a single-use 30-minute link; the holder submits a valid replacement password and the reset is recorded."],
  ["Unknown addresses receive the same neutral response.", "Expired/invalid links cannot reset credentials; a new request is allowed."], "Valid recovery changes the password and invalidates prior sessions/reset tokens.")
u(6, "Manage profile and active role", "A03", "M02", "R02 R03 R05", "The marketplace account has an initial role-profile draft or an activated Client/Freelancer role.",
  ["Marketplace User edits permitted shared or role-specific profile fields and reviews own account status/login history.", "Kinetix validates and versions changes. Completing the initial role profile activates it; first Freelancer activation grants the initial 10-credit event. The user can switch between already activated roles."],
  ["Email/contact changes follow confirmation and privacy rules.", "An incomplete second role remains inactive; switching never changes ownership or historical authorship."], "Profile completeness and current role context reflect saved valid data.")
u(7, "Activate second marketplace role", "A03", "M02", "R02 R03 R05", "The account has exactly one marketplace role and is not Admin.",
  ["User requests the other role and completes its profile.", "Kinetix activates that role and enables the role switcher; first Freelancer activation grants the initial 10-credit event and, if shared mock identity is already approved, the qualifying one-time +2 verified-profile event."],
  ["Missing profile fields prevent activation; repeated activation cannot re-grant starting credits.", "Admin accounts cannot enter this flow."], "Both marketplace roles share one account, with separate role data.")
u(8, "Request mock identity verification", "A03", "M02", "R02 R03 R19", "Email is confirmed; the marketplace account is active.",
  ["User submits a declaration and synthetic verification reference through the clearly labeled academic/mock identity flow.", "Kinetix validates the required mock fields and queues the request for Admin; it collects no real government-ID image, biometric or CNIC upload."],
  ["Missing/invalid declaration or synthetic reference requires correction.", "Pending/rejected requests keep posting, hiring and proposal access gated; no production KYC claim is made."], "A private, auditable Pending verification request exists.")
u(9, "Read account and event notifications", "A02", "M01 M04 M05 M19", "R18", "An authenticated account exists.",
  ["Account Holder opens the in-app notification list, follows an authorized record link and marks items read.", "Kinetix shows delivery/read status without leaking unrelated records."],
  ["A stale link cannot override present record permissions; email failure does not erase the in-app event."], "Read/unread state is updated for that account only.")
u(10, "Manage own support ticket", "A03", "M17", "R17 R18 R19", "An authenticated marketplace account exists.",
  ["User opens an account, technical or payment ticket and supplies its permitted context.", "Kinetix records the ticket, requests CAP-08 triage and exposes it to Admin; the user can follow history and reply."],
  ["Unavailable triage leaves a visible untriaged ticket.", "Reopen is allowed within seven days of resolution; later requests create a linked follow-up.", "A payment concern also follows UC-19 so a hold is not merely inferred from ticket text."], "Ticket state/history and notifications are persisted.")
u(11, "Submit governance feedback and vote", "A03", "M18", "R17", "An authenticated marketplace account exists.",
  ["User submits a feature/policy suggestion or votes on an existing suggestion.", "Kinetix records one vote per account, shows status, and routes issue reports to support."],
  ["Switching roles cannot add another vote.", "Reported abusive content enters Admin moderation rather than a new AI function."], "Authorized suggestion/vote records are visible with moderated status.")
u(12, "Manage workspace tasks", "A03", "M13", "R09 R10 R19", "The user is the owning Client or hired Freelancer of a mutually contracted project.",
  ["Either party creates or edits milestone task descriptions and sees version history.", "The hired Freelancer starts funded work and marks tasks submitted; system QA and Client acceptance drive subsequent states."],
  ["Task edits cannot change contractual criteria, amounts or dates; UC-14 is required.", "Unfunded parent milestones cannot enter In Progress; Client cannot impersonate Freelancer submission."], "Valid task changes and their authors are retained without changing contract terms.")
u(13, "Use project chat and file references", "A03", "M16", "R17 R18 R19", "The user is a party to the contracted project.",
  ["Party sends/reads threaded messages, mentions and authorized file references over authenticated real-time access.", "Kinetix stores original messages and system events; after 50 new human messages it requests CAP-09 summary generation."],
  ["A high-confidence summary pins automatically; a low-confidence result awaits UC-43.", "Failed summary generation preserves chat; translation is deferred.", "Reported abusive content can be referred for moderation."], "Chat history and permitted notifications persist; summaries cannot alter tasks, terms or payments.")
u(14, "Propose contract or PRD amendment", "A03", "M12", "R09 R11 R12", "The user is a party to the effective mutually approved contract.",
  ["Either party proposes versioned changes to eligible unaccepted work and supplies reasons.", "Kinetix validates scope, milestone/fee changes and immutable history, obtains a CAP-05 draft, and requests both parties' review."],
  ["Accepted/paid work cannot be rewritten.", "Unavailable drafting leaves a retryable draft; a freeze prevents activation of changes to held funds."], "A proposed amendment exists; the prior version remains effective.")
u(15, "Review and acknowledge amendment", "A03", "M12", "R09 R11 R12 R14", "A versioned amendment is pending for this project's two parties.",
  ["Each party independently reviews the exact scope, amount, date, revision and fee changes and acknowledges the same version.", "Only when both acknowledge does Kinetix activate the eligible amendment and preserve the superseded version."],
  ["An edit invalidates acknowledgments for the new version; rejection leaves current terms effective.", "Held-fund conflicts block activation; increased work requires additional funding before starting."], "One effective version is recorded, or the previous contract remains in force.")
u(16, "Review project context and activity", "A03", "M13", "R09 R10 R19", "The user is a party to this project.",
  ["Party opens the workspace context, PRD/contract versions, timeline, authorized files and task history.", "Kinetix renders current effective terms alongside immutable historical references."],
  ["Access to another project's context is denied; archived records remain subject to retention and authorization."], "Authorized context is displayed without modifying history.")
u(17, "View role dashboard and project health", "A04 A05 A06", "M04 M05 M19", "R03 R15 R16", "An authenticated account has the selected role.",
  ["User opens the appropriate Client, Freelancer or Admin dashboard.", "Kinetix calculates authorized metrics, denominators, weighted progress and health; it separates funding, held balance, gross base, net earnings, fees and refunds."],
  ["A project freeze overrides its normal health label; missing observations are labeled/neutral as specified.", "A dual-role account sees the chosen role's data; Admin access is aggregate/review scoped."], "Permitted dashboards are displayed without implying unperformed quality evaluations.")
u(18, "Export permitted PDF or CSV report", "A04 A05 A06", "M04 M05 M19", "R16 R19", "A dashboard/report view is authorized for this actor.",
  ["Actor selects filters and PDF or CSV export.", "Kinetix applies the same row/field permissions, generates the report and logs the export."],
  ["More than 5,000 rows requires narrower filters.", "Private evidence, secrets, unrelated contacts and unauthorized financial views are excluded."], "An authorized export is delivered with an audit reference.")
u(19, "Raise project concern or cancellation request", "A03", "M15 M17", "R05 R12 R18", "The actor owns the project or is its hired Freelancer; a pre-hire cancellation is Client-only.",
  ["Party records a concern/cancellation/refund reason and affected work.", "For a contracted project Kinetix freezes all unsettled project escrow, retains records and alerts Admin and both parties."],
  ["Pre-hire Client cancellation closes applications and returns eligible proposal credits.", "Previously settled money is not automatically clawed back; unresolved additional concerns keep the hold.", "Post-contract cancellation requires mutual disposition or Admin review."], "The request and project-wide hold are recorded; normal acceptance cannot clear the hold.")
u(20, "Create and edit guided project brief", "A04", "M07", "R02 R06", "An active, email-confirmed Client has a role profile; verified identity is required before publication/hiring.",
  ["Client enters title, category, goals, PKR budget, dates, deliverables, skills and constraints.", "Kinetix saves a draft with explicit missing/invalid fields and version references."],
  ["Client may save an incomplete private draft; invented AI values never count as confirmed requirements.", "Post-lock changes use an amendment instead of rewriting this version."], "A private, versioned brief is ready for clarification.")
u(21, "Generate and clarify structured PRD", "A04", "M07 M08", "R06 R14", "The Client owns a saved brief.",
  ["Client requests guided clarification and answers missing-scope questions.", "AG-01 produces a structured PRD; CAP-01/02 provide advisory clarity/budget results, and deterministic creep flags are calculated."],
  ["Unavailable generation preserves the draft and permits retry.", "Low confidence is highlighted for Client review; absent comparable-rate data gives no invented budget rating."], "A reviewable PRD draft and advisory provenance exist, not an automatically approved project.")
u(22, "Approve PRD and publish eligible project", "A04", "M08", "R02 R06 R08 R14", "The Client owns a structured PRD and has confirmed email and approved mock identity.",
  ["Client reviews the exact version and acknowledges advisory uncertainty.", "Kinetix requires all 14 core fields and at least 16 of 20 checklist items, checks milestone totals/dates, and completes required posting screening.", "A clean or validly Admin-cleared result plus Client approval publishes the version and unlocks matching."],
  ["Missing fields prevent approval; suspicious output is held for Admin.", "Unavailable screening stays pending/invisible; no manual absent-check bypass.", "Pre-hire revised PRDs preserve history and mark affected proposals Needs Revision."], "Only the approved, complete-enough, screened version becomes eligible for matching.")
u(23, "Run and review talent matching", "A04", "M09", "R03 R07 R14", "UC-22 has approved and cleared the current PRD version.",
  ["Client requests matching or an explicit retry; AG-02 ranks only eligible profiles and CAP-03 explains matches.", "Kinetix stores a stable ranking version, exposes the eligible project to the personalized feed and sends up to five priority invitations."],
  ["Low-confidence shortlist waits for Client confirmation before priority invites; unavailable matching stays retryable.", "No results displays an empty state and revision/reapproval options, never ineligible filler.", "Page refresh does not perform live reranking."], "Versioned eligible matches, explanations and permitted invitations exist.")
u(24, "Shortlist, reject or invite matched talent", "A04", "M09", "R05 R07", "A stored eligible matching result exists for the Client's project.",
  ["Client reviews permitted profile/Passport summaries and shortlists, rejects or invites matched candidates.", "Kinetix retains selection feedback and invitation origin; priority Top-5 invitations carry the credit exemption."],
  ["An ordinary invitation cannot silently grant the Top-5 exemption.", "Removed/inactive/self profiles cannot be newly invited; selection feedback does not retrain AI automatically."], "Candidate decisions and valid invitations are recorded without awarding a contract.")
u(25, "Review and filter submitted proposals", "A04", "M11", "R08 R09", "The Client owns a published project.",
  ["Client views screened/scored published proposals, their stored versions and fields.", "Client sorts/filters by score, budget, time, verification and status, then rejects or proceeds to negotiation/selection."],
  ["Pending/held proposals are not exposed to the Client.", "A pending edit leaves its previous valid version visible with a marker; obsolete terms cannot be used for award."], "Proposal decisions are stored; viewing does not run a new scoring/ranking function.")
u(26, "Negotiate proposal counter-offer", "A04 A05", "M11", "R08 R09", "The Client owns the project; the Freelancer owns its eligible proposal.",
  ["Either party proposes changes to amount, date, revision allowance or deliverable clarification.", "Kinetix versions the counter-offer and records the other party's acceptance/rejection."],
  ["Material pre-hire PRD changes require Client reapproval and affected proposal revision.", "Accepted counter-offer terms are not an effective contract until both contract acknowledgments."], "A mutually understood proposal version is available for contract drafting.")
u(27, "Select proposal and request contract draft", "A04", "M11 M12", "R09 R14", "The Client is verified; a current eligible proposal/PRD is available and no finalized hire exists.",
  ["Client selects one proposal into the single pending-contract slot.", "CAP-05 drafts parties, locked-scope reference, milestone terms, acceptance rules and both fees; Kinetix presents the exact draft version."],
  ["Selecting another applicant before mutual approval voids the previous pending draft.", "Unavailable drafting remains pending; a finalized project cannot hire a second/per-milestone Freelancer."], "One pending contract exists; no workspace opens yet.")
u(28, "Review and acknowledge initial contract", "A04 A05", "M12", "R09 R14", "The actor is the owning Client or selected Freelancer of the pending contract.",
  ["Each party reviews and acknowledges the identical version, including scope, milestones, QA, revisions and fees.", "After both acknowledgments Kinetix locks the version, finalizes the sole hire, closes other applications and creates the workspace."],
  ["Editing resets acknowledgments for that version; rejection leaves no active contract.", "A first acknowledgment alone cannot open work or settle money; other applicants are not refunded merely because another was hired."], "One hired Freelancer covers every milestone under the effective contract.")
u(29, "Fund a simulated milestone", "A04 A08", "M15", "R11 R19", "A mutually contracted milestone exists; the Client is verified.",
  ["Client reviews base M, Client fee f(M), Freelancer net and total funding M+f(M), then confirms test-mode funding.", "Kinetix verifies a successful provider callback, deduplicates it and allocates the funds to that milestone."],
  ["Failure/cancellation/invalid callbacks leave funding unavailable.", "Duplicate callbacks cannot create extra balance; an amendment's added work cannot start before its extra funding."], "A separately allocated simulated funded balance exists; fees are not yet earned revenue.")
u(30, "Review delivery and QA evidence", "A04", "M14", "R10 R13 R14", "The Client owns the project and a formal milestone submission exists.",
  ["Client opens submitted files, effective criteria, original QA score/confidence and gap/history reports.", "Client evaluates the accepted version and chooses revision, ordinary acceptance or explicit override where permitted."],
  ["Unavailable QA stays pending; Client satisfaction does not invent an absent result.", "Unsupported evidence warns about inspection limits rather than claiming an automated proof of correctness."], "The Client sees the preserved QA result and available decisions.")
u(31, "Request delivery revision", "A04", "M14", "R09 R10 R13", "A submitted milestone is under Client review and is not accepted/paid.",
  ["Client records unmet agreed criteria and requests a permitted revision.", "Kinetix retains QA/submission history, increments the applicable revision record and returns eligible work to Active/In Progress."],
  ["Additional scope or exhausted revision allowance needs mutual amendment; it cannot silently expand work.", "No response/overdue date does not create an automatic rejection or release."], "Revision request and its unchanged effective acceptance criteria are recorded.")
u(32, "Accept milestone delivery", "A04", "M14", "R10 R11 R13 R14", "Client reviews the exact submitted version; a completed QA result exists.",
  ["Client explicitly accepts the reviewed version.", "Kinetix records the acceptance; failed/low-confidence QA requires the conditional UC-33 override, and normal release eligibility is independently evaluated."],
  ["Without the required override a failed/low-confidence result cannot receive normal acceptance.", "An escrow freeze preserves acceptance but blocks normal release; silence never accepts delivery."], "Milestone becomes Approved with its immutable acceptance/override reference, not necessarily Paid.")
u(33, "Override failed or uncertain QA", "A04", "M14", "R11 R13 R14 R19", "Client is accepting a completed failed or below-threshold QA result and is satisfied with that work.",
  ["Client explicitly selects override and supplies a reason linked to the submission and QA version.", "Kinetix records the original result plus the separate override and resumes acceptance."],
  ["Missing QA output cannot be overridden as a fabricated pass.", "Funding and project-wide holds still constrain release; the QA score itself remains unchanged."], "A logged human exception permits acceptance without rewriting QA or bypassing escrow gates.")
u(34, "Review escrow, earnings and invoices", "A04 A05", "M15", "R03 R11 R12 R16", "The actor is a party to this project.",
  ["Party views authorized milestone base, allocated funding, fees, net/earned amounts, hold/refund status and transaction history.", "Kinetix provides the party's invoices and permitted financial records with PKR labels."],
  ["Held funds are distinguished from settled earnings; simulated Paid is not represented as a real bank payout.", "Unrelated financial/private records are denied."], "The party can reconcile its permitted financial view without initiating another party's actions.")
u(35, "Maintain Freelancer skills and availability", "A05", "M02", "R03 R05 R07 R15", "The account has an activated Freelancer role.",
  ["Freelancer maintains normalized skills, portfolio references, minimum budget and Available/Limited/Unavailable status.", "Kinetix recalculates completeness and invalidates relevant cached match context on valid changes."],
  ["Incomplete, unverified or unavailable profiles do not appear in new matching results.", "A profile edit cannot self-award identity, competency points or certificates."], "A current role profile is available for later eligible matching; becoming complete and identity-approved triggers the one-time +2 credit event, never twice.")
u(36, "Submit competence evidence for review", "A05", "M03", "R04 R19", "The Freelancer owns the evidence and role profile.",
  ["Freelancer uploads permitted certificate/test evidence and issuer/skill/issue/expiry metadata.", "Kinetix validates private files and queues Pending evidence for Admin review."],
  ["Unsupported/oversized/unsafe files require correction; no in-app skill-test engine is implied.", "External issuer grades are recorded only if actually present, not invented."], "Private evidence awaits a decision; it is not yet verified competence.")
u(37, "Review Reputation Passport and awards", "A04 A05", "M03", "R03 R04 R15", "The Freelancer owns the Passport, or the Client is allowed the relevant marketplace summary.",
  ["Actor views permitted identity/competence status, verified completions, competency points/tier and reputation components.", "The owner can access project-linked completion certificates and evidence-decision history."],
  ["Clients receive approved metadata, not raw private identity/certificate uploads.", "No prior completion or optional certificate is required to qualify as a verified newcomer."], "Indicators and their provenance are visible without granting the viewer authority to modify awards.")
u(38, "Browse matched opportunities", "A05", "M06", "R03 R07", "Freelancer is active, email-confirmed, mock-identity approved and profile complete.",
  ["Freelancer opens eligible projects and priority invitations in the personalized feed.", "Kinetix shows relevant approved scope, fit/explanation and whether a proposal credit is needed."],
  ["Self-owned, closed and ineligible projects are excluded even after role switching.", "No eligible result produces an honest empty state; there is no general unrestricted public project board."], "Only eligible matched opportunities are discoverable for application.")
u(39, "Submit or update eligible proposal", "A05", "M10", "R03 R05 R07 R08 R14", "The Freelancer is eligible for the project, is not its owner and owns any proposal being edited.",
  ["Freelancer enters versioned approach, amount, delivery, evidence and milestone terms, or responds to an invitation.", "Kinetix applies credit eligibility/reservation, required-field/fraud screening and CAP-04 scoring before publishing the valid proposal.", "Freelancer can update the same proposal with state/history preserved."],
  ["Top-5 priority invitation costs zero; other eligible first submissions reserve one credit and charge it once on publication.", "Unavailable checks remain pending; suspicious/low-confidence results await Admin; nonpublished failures release reservations.", "Edits are free and checked again; post-publication voluntary withdrawal does not refund a charged credit."], "A checked proposal version becomes visible, or a nonvisible pending/held/draft state is preserved without duplicate charge.")
u(40, "Review Earn-to-Bid balance and history", "A05", "M05 M10", "R05", "The account has activated the Freelancer role.",
  ["Freelancer views available/reserved credits, charges, rewards, refunds and any cap-deferred refund entitlement.", "Kinetix explains starting 10, proposal cost 1, completed-project +3, one-time verified-profile +2 and balance cap 20."],
  ["Repeated activation/completion events do not grant twice; no purchases or expiry exist.", "Later priority invitation returns a prior eligible charge once; reward overflow is not accrued."], "An auditable balance history is displayed without a manual self-credit action.")
u(41, "Submit milestone deliverable", "A05", "M14", "R09 R10 R13 R19", "Actor is the sole hired Freelancer; the milestone is active/funded under effective terms.",
  ["Freelancer uploads permitted files/readable evidence and links completed required work to the milestone version.", "Kinetix validates submission limits, records immutable submission/revision references and initiates QA evaluation."],
  ["Invalid files or exceeded storage limits require correction.", "Unavailable QA leaves Submitted/Pending QA and a retry; the same attempt cannot duplicate reports or payment."], "A formal submission and QA job/reference exist, with no automatic Client acceptance.")
u(42, "Review QA gaps and revision history", "A05", "M14", "R10 R13 R14", "The Freelancer is hired on the project and a QA/submission history exists.",
  ["Freelancer reviews criteria-level pass/fail, confidence, required evidence, warnings and CAP-06 revision guidance.", "Freelancer prepares a permitted correction and resubmits through UC-41."],
  ["Failed QA is retained even if later overridden; new criteria require amendment.", "Low confidence is disclosed; no fabricated report is displayed during a failed job."], "The Freelancer understands the recorded outcome and remaining agreed work.")
u(43, "Review uncertain conversation summary", "A03", "M16", "R14 R17", "A below-threshold CAP-09 summary exists for a thread where the actor is a project party.",
  ["One project party compares the candidate summary with original messages and approves or rejects it.", "Kinetix records the decision and pins only the approved candidate/version."],
  ["Without approval the flagged summary remains unpinned.", "A summary cannot create tasks, change a contract or release money."], "Summary approval history preserves the original conversation.")
u(44, "Manage account access and enforcement", "A06", "M20", "R02 R17 R19", "Privately provisioned Admin has an authorized account-management purpose.",
  ["Admin inspects permitted account/status records and stored CAP-07 account-risk indicators, then records a warning, restriction or restoration.", "Kinetix requires reasons for enforcement and records actor/time/target/outcome."],
  ["CAP-07 flags alone do not enforce an account action.", "Admin provisioning is a separate authenticated project-team maintenance procedure, not a public/signup or assumed Admin UI action.", "Support-approved profile closure waits until no active contract/hold remains and preserves pseudonymous required history.", "No Admin account gains Client/Freelancer roles; critical history cannot be erased through account management."], "A reasoned, auditable access decision is effective.")
u(45, "Review mock identity request", "A06", "M20", "R02 R03 R05 R19", "A Pending marketplace verification request exists.",
  ["Admin reviews the private declaration, synthetic verification reference and account eligibility.", "Admin approves/rejects with a reason; Kinetix updates verification and notifies the owner."],
  ["Insufficient mock information returns a rejection/correction decision and permits resubmission, never a production-KYC certification.", "Account restrictions are separately reasoned and logged through UC-44."], "A traceable mock-identity decision controls marketplace gates; a complete newly verified Freelancer receives the one-time +2 credit event if not already granted.")
u(46, "Review competence evidence", "A06", "M20", "R04 R15 R19", "A Freelancer evidence request is available for authorized review.",
  ["Admin reviews permitted files, issuer/skill/expiry information and records approval or rejection.", "Kinetix updates approved metadata and the certificate contribution to competency with versioned provenance."],
  ["Revoked/expired evidence loses its separate contribution; decisions are auditable.", "Admin cannot fabricate issuer test scores or project-success certificates."], "The evidence status is recorded; raw files remain private.")
u(47, "Review held submissions and fraud flags", "A06", "M20", "R08 R14 R19", "A posting/proposal or account-risk event has a returned flagged/uncertain screening or scoring result.",
  ["Admin reviews rules, CAP-07 account/content risk and any low-confidence CAP-04 proposal score plus permitted context.", "Admin accepts/rejects the returned result with a reason; for content Kinetix rechecks publication gates before exposing the version. Account enforcement is a separate UC-44 decision."],
  ["Absent/malformed required results remain pending/retryable and cannot be manually invented.", "Invalid mandatory fields must be corrected, not waived; account enforcement is a separate human decision."], "A reviewed result is recorded; only fully eligible/check-complete content can publish, and account flags do not automatically restrict accounts.")
u(48, "Triage and respond to support tickets", "A06", "M17", "R14 R17 R18", "Admin can access the support queue.",
  ["Admin reviews CAP-08 category/priority or untriaged fallback, confirms/corrects it with a reason, and responds/requests information.", "Kinetix retains state transitions through resolution/closure and notifies the ticket owner."],
  ["An unanswered 24-hour ticket is flagged; no staffed commercial SLA is claimed.", "Payment review uses UC-50/51 and preserves holds instead of editing balances from ticket text."], "Support history, priority and recorded resolution are retained.")
u(49, "Moderate reported content and feedback", "A06", "M18 M20", "R17 R19", "Admin has a report/authorized moderation purpose.",
  ["Admin reviews reported chat/governance content or suggestion status and records hide/restore or governance decisions.", "Kinetix retains the reason and notifies affected users where appropriate."],
  ["A warning/restriction uses the separate account-enforcement authority; no extra AI moderator is added.", "Moderation cannot delete financial/contract/audit history."], "A reversible content/status action and immutable decision history exist.")
u(50, "Inspect project records for authorized review", "A06", "M21", "R03 R12 R19", "Admin selects a support, fraud or payment-review purpose and relevant project/concern.",
  ["Kinetix logs purpose-based access before Admin reads PRD, contract, chat, files, QA and payment records.", "Admin inspects permitted versions and records review findings."],
  ["Unrelated browsing is unauthorized; raw secrets/payment credentials are never exposed.", "Viewing alone cannot change acceptance, QA or balances."], "A purpose-linked review/access record exists.")
u(51, "Resolve held funds and project concerns", "A06", "M21", "R11 R12 R19", "A project is held and Admin has reviewed the relevant records and outstanding concerns.",
  ["Admin records outcome/reason and, where unsettled funded balances exist, selects full release, refund or final partial settlement.", "Kinetix reconciles the held allocations under UC-60, validates earned base E for each financial disposition and records the outcome; an empty allocation produces no money movement.", "Admin explicitly lifts the project hold only when all holding concerns are resolved."],
  ["No automatic clawback of previously settled funds is allowed.", "An unresolved additional concern keeps the project frozen; partial/canceled work does not earn success awards.", "A full settlement alone does not imply successful completion without acceptance/completion gates."], "Audited settlement/concern outcomes and any explicit unfreeze are recorded; no duplicated allocation occurs.")
u(52, "Configure governed AI registry", "A06", "M22", "R14 R19 R20", "Admin has configuration authority.",
  ["Admin reviews the fixed three-Agent/nine-Capability registry and edits allowed model/tier/threshold/budget configuration.", "Kinetix validates, versions and audits configuration; subsequent jobs record the applied version."],
  ["Past saved scores/results are not silently recomputed or changed.", "Configuration cannot introduce a thirteenth AI function or bypass human/payment/account gates."], "A traceable configuration version governs later jobs.")
u(53, "Monitor AI usage and human interventions", "A06", "M19 M22", "R14 R16", "Admin can access operational oversight.",
  ["Admin views per-function jobs, schema-valid success, confidence, human agreement where measured, intervention counts, tokens/cache/cost estimates and budget warnings.", "Kinetix distinguishes technical success from measured agreement and labels missing evaluation data."],
  ["At the configured budget ceiling new external calls are held; required-check workflows remain pending.", "No fabricated interview/test/dataset results are used as dashboard evidence."], "Operational metrics and review queues are visible without altering job history.")
u(54, "Inspect and export audit history", "A06", "M22", "R16 R19", "Admin has a security, support or governance audit purpose.",
  ["Admin filters permitted append-only event/AI-approval/access/configuration history.", "Kinetix logs access and applies authorized fields/row limits to any requested audit export."],
  ["No application role edits/removes committed audit events.", "Secrets and raw private evidence are excluded from logs and exports."], "Authorized audit evidence is available with an audit of the inspection/export.")
u(55, "Execute governed AI assistance", "A07", "", "R14 R19 R20", "A registered function has a valid authorized trigger and minimized schema-approved input.",
  ["Kinetix applies rate/concurrency/budget/version/cache controls, then invokes the configured provider when no valid cached result exists.", "Kinetix validates output, records provenance/confidence and routes the applicable human approval/pending outcome."],
  ["At most three attempts use configured timeouts; terminal pending/retry outcome occurs within 120 seconds.", "Missing required output blocks dependent progress; optional advice/triage/summary use their specifically approved fallback.", "Provider content cannot authorize external actions or override product rules."], "A valid versioned result or explicit pending/failure state exists; all 12 functions remain internal.", "support")
u(56, "Verify proposed posting or proposal", "", "", "R02 R03 R08 R14", "A proposed publication version and its account/project context exist.",
  ["Kinetix validates identity/role/ownership/required fields and requests CAP-07 rules-assisted risk screening.", "A valid clean result or reasoned Admin review clears screening; the system records provenance."],
  ["Suspicion or low confidence holds content; unavailable result leaves pending.", "No screening decision alone grants contract selection or account enforcement."], "The publication gate has an explicit clear/held/pending/correction result.", "support")
u(57, "Score proposed application", "", "", "R08 R14", "A valid proposal version is eligible for scoring.",
  ["CAP-04 scores relevance 40%, budget 20%, time 20%, evidence 10% and verification 10%.", "Kinetix saves the score/version and holds below-threshold confidence for Admin review."],
  ["Unavailable scoring cannot be replaced by a manual invented score.", "A low numeric fit score is not an undisclosed automatic rejection or award."], "A returned reviewed/normal score exists before the proposal becomes visible.", "support")
u(58, "Evaluate formal milestone submission", "", "", "R10 R13 R14", "A versioned formal submission and effective acceptance criteria exist.",
  ["AG-03 evaluates the five weighted QA components and category-specific readable evidence; CAP-06 writes criteria gaps.", "Kinetix saves original score/verdict/confidence/history and notifies both parties."],
  ["Pass requires score at least 80 plus every mandatory criterion/evidence item; incomplete required work is not confused with payment-dependent Completed labels.", "Failed jobs remain pending/retryable; untrusted uploads are never executed."], "A completed QA result or explicit Pending QA exists, never automatic acceptance/payment.", "support")
u(59, "Settle an eligible milestone", "", "", "R10 R11 R12 R19", "Every normal-release gate is true for the same effective milestone/submission: funded, completed QA, explicit acceptance or recorded override, and no project hold.",
  ["On the last gate becoming true, Kinetix commits one internal simulated transfer within the 60-second target.", "The ledger assigns Freelancer net M-f(M), platform fees 2f(M), marks Paid, updates task completion/history and requests notifications."],
  ["A hold blocks normal release even after acceptance; removal triggers a fresh eligibility check.", "Failures remain Approved/retryable; duplicate triggers cannot duplicate transfers."], "One reconciled simulated Paid event exists; it does not claim a live-bank payout.", "support")
u(60, "Allocate a held escrow settlement", "", "", "R11 R12 R19", "Admin supplies a reasoned held-project disposition; each unsettled funded milestone being disposed has base M and valid earned base 0<=E<=M.",
  ["Kinetix checks the unsettled allocations and, for each funded disposition, allocates Freelancer E-f(E), platform 2f(E), and Client refund M+f(M)-E-f(E).", "It commits allocation, reason and terminal disposition atomically and retains invoice/history references."],
  ["E=0 gives full refund; E=M gives full earned settlement; intermediate E closes a final partial allocation.", "If no unsettled funded allocation exists, record the no-money-movement outcome; already settled payments are not reopened.", "Invalid/concurrent/duplicate disposition is rejected or returns the prior outcome."], "Allocation exactly conserves funded money without rewriting previous settlements; an empty allocation creates no transfer/refund.", "support")
u(61, "Award completion evidence and credits", "", "M03 M05", "R04 R05 R15", "Every project milestone is accepted and fully paid and no project freeze remains; this successful project has not already been awarded.",
  ["Kinetix records one verified completion and project-linked completion certificate, adds the project QA-derived competency contribution, recalculates the badge/reputation and grants +3 credits subject to cap.", "It records each award event idempotently and notifies the Freelancer."],
  ["Partial/refunded/canceled work cannot satisfy the gate; Admin settlement alone is insufficient.", "A later unfreeze rechecks eligibility; original overridden QA still supplies the original score contribution."], "Exactly one successful-project award set exists with preserved provenance.", "support")
u(62, "Deliver account and project notifications", "A09", "", "R18 R19", "A persisted security/project lifecycle event identifies authorized recipients.",
  ["Kinetix creates in-app notices and dispatches minimal-content email through the delivery service.", "It records status; unread chat uses a 15-minute digest, while essential security/payment/contract events dispatch immediately."],
  ["Transient failures retry up to three times over ten minutes; failure remains visible to Admin.", "Email failure never rolls back committed contracts, acceptance or payments."], "Durable notices/delivery status exist without leaking private content.", "support")
u(63, "Record critical audit event", "", "", "R19", "A defined critical action/read/job/export/configuration event occurs.",
  ["Kinetix appends actor/target/time/outcome/reason/version/correlation references as required.", "It retains immutable history while excluding passwords, tokens and raw sensitive evidence."],
  ["Application roles cannot edit committed history; authorized Admin reads and exports are themselves recorded."], "A traceable append-only event exists under the retention policy.", "support")
u(64, "Apply proposal credit accounting", "", "", "R05", "A proposal/invitation lifecycle event exists for a Freelancer account.",
  ["Kinetix determines priority-invitation exemption or available-credit reservation, charging once only on first publication.", "It records qualifying refunds, reservation releases and idempotency keys; edits and priority invitations cost zero."],
  ["Insufficient available credits blocks nonexempt publication.", "Cap includes available+reserved; owed refunds wait for capacity, while reward overflow is not accrued."], "Credit balance, reservations and refund entitlements reconcile without duplicate charges.", "support")
u(65, "Withdraw own proposal", "A05", "M10", "R05 R08", "The Freelancer owns a noncontracted proposal or pending proposal draft.",
  ["Freelancer requests withdrawal of its own proposal.", "Kinetix closes the application, retains version/history and releases any unpublished credit reservation."],
  ["A published proposal's charged credit is not refunded for voluntary withdrawal.", "Contracted work cannot be withdrawn as a proposal; it uses cancellation/concern handling."], "The application is Withdrawn without requiring a fresh AI screening or score.")

def rel(kind, source, target, condition=""):
    MODEL["relationships"].append(dict(kind=kind, source=f"UC-{source:02d}", target=f"UC-{target:02d}", condition=condition))

for a,b in [(21,55),(22,56),(23,55),(27,55),(14,55),(10,55),(56,55),(57,55),(58,55),(39,56),(39,57),(39,64),(41,58),(51,60),(50,63),(52,63),(54,63)]: rel("include",a,b)
rel("extend",7,6,"At role management: the user requests the other marketplace role; Admin excluded. Profile completion is checked within the activation flow.")
rel("extend",18,17,"At dashboard report view: actor requests a permitted PDF/CSV export.")
rel("extend",31,30,"At delivery decision: Client requests an allowed revision before acceptance.")
rel("extend",33,32,"Before acceptance commits: completed QA failed or is below threshold, and Client chooses override acceptance. The override must record a reason.")
rel("extend",43,13,"At summary publication: a returned CAP-09 summary is below its confidence threshold and a project party requests review. Pinning still requires approval.")
rel("extend",61,59,"After a normal settlement: all project milestones are accepted/fully paid, no hold remains, and awards have not been issued.")
MODEL["extension_points"] = {"UC-06":"role activation", "UC-17":"report request", "UC-30":"delivery decision", "UC-32":"acceptance commit", "UC-13":"summary publication", "UC-59":"after settlement"}

def view(id,title,actor_ids,primary,aux,relations,notes,secondary=None):
    MODEL["views"].append(dict(id=id,title=title,actors=actor_ids.split(),primary=[f"UC-{x:02d}" for x in primary],aux=[f"UC-{x:02d}" for x in aux],relations=[(k,f"UC-{a:02d}",f"UC-{b:02d}") for k,a,b in relations],notes=notes,secondary=secondary or {}))

view("P01","System overview", "A04 A05 A06 A07 A08", [22,28,41,32,47,51], [55,29,59], [],
     ["Representative goals only; detailed coverage is in P02-P09 and the catalogue.","Associations show participation, not chronological workflow or authority over another party's actions.","Internal Agents, Capabilities, ledger, queue and scheduler remain inside Kinetix."],
     {"A04":[22,28,32,29],"A05":[28,41],"A06":[47,51],"A07":[55],"A08":[29]})
view("P02","Shared account and role access", "A01 A02 A03 A09", [1,2,3,4,5,6,8,9], [7,62], [("extend",7,6)],
     ["Account Holder covers common access; Marketplace User is its Client/Freelancer specialization.","Admin inherits account access only; public signup and second-role activation exclude Admin.","Notification delivery is asynchronous event behavior; email failure does not undo a business event."],
     {"A01":[1],"A02":[2,3,4,5,9],"A03":[6,8],"A09":[62]})
view("P03","Shared project collaboration and support", "A03 A07", [10,11,12,13,14,15,16], [55,43], [("include",10,55),("include",14,55),("extend",43,13)],
     ["Project actions require the owning Client or hired Freelancer; ordinary marketplace membership is insufficient.","Either party may edit tasks and propose amendments; both must acknowledge the same amendment version.","CAP-09 is an event-triggered internal function; only uncertain summary approval is an optional extension."],
     {"A03":[10,11,12,13,14,15,16,43],"A07":[55]})
view("P04","Client scoping, matching and hiring", "A04 A05 A07", [20,21,22,23,24,25,26,27,28], [55,56], [("include",21,55),("include",22,56),("include",23,55),("include",27,55),("include",56,55)],
     ["PRD gate: all 14 core fields, at least 16/20 total fields, Client approval and successful posting checks.","Up to five priority invites are free; the wider eligible group uses its matched feed and proposal credits.","One Freelancer per project; both acknowledge the identical contract version before workspace creation."],
     {"A04":[20,21,22,23,24,25,26,27,28],"A05":[26,28],"A07":[55]})
view("P05","Client delivery decisions and payments", "A04 A08", [17,29,30,32,34,19], [18,31,33,59,61], [("extend",18,17),("extend",31,30),("extend",33,32),("extend",61,59)],
     ["Accepting delivery records Approved; automatic release separately requires funding, completed QA and no project hold.","QA override requires a returned failed/uncertain result and a reason; absent QA cannot be overridden.","Completion awards require every milestone accepted/fully paid and an unfrozen project; unfreeze also rechecks."],
     {"A04":[17,29,30,32,34,19,18,31,33],"A08":[29]})
view("P06","Freelancer evidence, opportunities and proposals", "A05 A04 A07", [35,36,37,38,39,40,65,26,28], [56,57,64,55], [("include",39,56),("include",39,57),("include",39,64),("include",56,55),("include",57,55)],
     ["Eligible matched applicants may apply; own projects, inactive and unverified profiles are excluded.","All initial publication paths check screening, scoring and credit policy; priority invites/edits follow zero-charge branches.","Unavailable checks remain pending; low-confidence/flagged returned results need Admin review before publication."],
     {"A05":[35,36,37,38,39,40,65,26,28],"A04":[26,28],"A07":[55]})
view("P07","Freelancer project execution and earnings", "A05 A07", [17,12,16,41,42,34,19], [18,58,55,61], [("extend",18,17),("include",41,58),("include",58,55)],
     ["Only the hired Freelancer starts funded work and formally submits delivery; both parties can edit task descriptions.","QA checks submitted required work without demanding the payment-dependent Completed task label.","Automatic awards are shown as event behavior, not a Freelancer self-award action. Shared chat is detailed in P03."],
     {"A05":[17,12,16,41,42,34,19,18],"A07":[55]})
view("P08","Admin verification, moderation and support", "A06 A07", [44,45,46,47,48,49], [55,63], [],
     ["Admin is privately provisioned and has no Client/Freelancer role; CAP-07 does not automatically enforce account status.","Returned suspicious/uncertain results can be reviewed; absent required checks cannot be invented or bypassed.","AI triage/risk context and critical audit events are supporting internal behavior; reviews require recorded reasons."],
     {"A06":[44,45,46,47,48,49],"A07":[55]})
view("P09","Admin oversight, audit and held-fund settlement", "A06", [17,50,51,52,53,54], [18,60,63], [("extend",18,17),("include",50,63),("include",51,60),("include",52,63),("include",54,63)],
     ["Project record access requires support/fraud/payment purpose and is itself logged.","Full release, refund and final partial settlement are alternatives of one disposition, not mandatory included steps.","Only resolution of all holding concerns permits explicit unfreeze; past payments/QA/accepted contract history stay immutable."],
     {"A06":[17,50,51,52,53,54,18]})

# Complete source-feature traceability. Numbers restart within each source module.
mapping = {
"7.1":[[1,2,3,4,5,7,44],[6,8,44,45],[35,37,61],[36,37,46,61],[37],[47,55,56],[54,63]],
"7.2":[[20],[21],[21,22],[21],[21],[21],[14,15,22,28]],
"7.3":[[22,23,38],[23,55],[23,24,38,39,64],[23,24],[24],[24],[23,35,38,45]],
"7.4":[[39,56,57,65],[25],[26],[14,27,55],[7,39,40,61,64,65],[27,28],[14,15,28]],
"7.5":[[16,28],[12],[41],[16],[15,28,30,32,33,43,47,59],[17],[16,63]],
"7.6":[[29],[29,34],[32,33,59],[29,34,59,60],[34,59,60],[19,51,60],[19,50,51]],
"7.7":[[41,58],[58],[58],[12,41,58],[42,55,58],[30,42,58],[32,33,59]],
"7.8":[[17],[17,37,40],[53],[17,53],[17],[18,54],[17,53]],
"7.9":[[9,13,62],[10,48],[10,48,55],[13,43,55],[13],[11],[44,49]],
"7.10":[[52,55],[21,23,58],[10,13,21,23,27,48,55,56,57,58],[52],[15,28,32,33,43,44,47,51,59],[52,53],[54,55,63]]}
MODEL["source_coverage"] = [{"source":f"{section} FE-{i}","use_cases":[f"UC-{n:02d}" for n in ns]} for section,rows in mapping.items() for i,ns in enumerate(rows,1)]
MODEL["ai_coverage"] = {
"AG-01":[21],"AG-02":[23],"AG-03":[58],"CAP-01":[21],"CAP-02":[21],"CAP-03":[23,38],"CAP-04":[57,47],"CAP-05":[14,27],"CAP-06":[42,58],"CAP-07":[44,47,56],"CAP-08":[10,48],"CAP-09":[13,43]}
MODEL["permissions"] = [
 ["Public registration / Admin provisioning constraint","Client/Freelancer only via Visitor","Client/Freelancer only via Visitor","Project-team authenticated maintenance; no assumed Admin creation screen","UC-01; R02; Admin never publicly selectable"],
 ["Common access, confirmation, recovery, notifications","Own account","Own account","Own account","UC-02..05/09; common inheritance grants no business permission"],
 ["Activate/switch marketplace roles","Self-service other profile","Self-service other profile","Prohibited","UC-06/07; one shared account; ownership checked by account ID"],
 ["Request mock verification","Own request","Own request","Review, approve/reject/revoke","UC-08/45; identity evidence stays private"],
 ["Maintain Freelancer skills / credentials","Only when switched to own Freelancer role","Own profile/evidence","Review evidence, no fabricated awards","UC-35..37/46; approved metadata only to permitted Clients"],
 ["Author/edit/approve pre-hire PRD","Own projects","Propose clarification through negotiation","Purpose-authorized review only","UC-20..22/26/50; no silent Freelancer edit"],
 ["Match, shortlist, invite and select","Own approved project","Browse eligible personalized feed; own applications","Review held submissions only","UC-23..27/38/39/47; self-application blocked"],
 ["Counter-offer and initial contract approval","Own project; acknowledge own side","Own proposal; acknowledge own side","Purpose-authorized review only","UC-26/28; both same version; one Freelancer per project"],
 ["Create/edit tasks / review project context","As owning party","As hired party","Purpose-based logged review","UC-12/16/50; tasks cannot change contract terms"],
 ["Start funded tasks / submit delivery","Cannot act as Freelancer on own project","Sole hired Freelancer only","No ordinary delivery authority","UC-12/41; work starts only after milestone funding"],
 ["Propose/approve amendment","Initiate; approve own side","Initiate; approve own side","Review held-fund conflict; no party impersonation","UC-14/15; current terms effective until mutual approval"],
 ["Fund milestone","Verified owning Client","Read permitted funding status","No ordinary Client funding action","UC-29/34; verified deduplicated sandbox callback required"],
 ["Request revision / accept / QA override","Owning Client only","Read original QA; submit allowed revision","No impersonated Client acceptance","UC-30..33/41/42; override never rewrites original QA"],
 ["Normal release / completion award","Acceptance is one gate; no self-release","Beneficiary; no self-award","Cannot fabricate normal completion","UC-59/61; automatic stored gates; no hold bypass"],
 ["Concern, cancellation and refund request","Own project; pre-hire cancellation allowed","Own hired project; post-contract request","Review records; dispose held funds; explicit unfreeze","UC-19/50/51/60; whole unsettled project held; no auto-clawback"],
 ["Chat / approve uncertain summary","Project party","Project party","Logged access for authorized review","UC-13/43/50; one party can approve summary; no contract effect"],
 ["Tickets, suggestions and votes","Own tickets; one vote/account","Own tickets; same account vote limit","Triage/respond/moderate","UC-10/11/48/49; role switching grants no second vote"],
 ["Dashboard, invoices and exports","Own/party-permitted Client view","Own/party-permitted Freelancer view","Authorized aggregate/review view","UC-17/18/34/54; no raw private evidence/secrets in export"],
 ["Account/content enforcement","Report via support/moderation","Report via support/moderation","Reasoned warning/restrict/restore/hide","UC-44/49; risk score alone does not enforce status"],
 ["AI configuration and operational audit","No authority","No authority","Version/configure/inspect with audit","UC-52..55/63; fixed 3 Agents + 9 Capabilities; past scores immutable"]]

HERE.mkdir(parents=True,exist_ok=True)
(HERE/"use_case_model.json").write_text(json.dumps(MODEL,indent=2,ensure_ascii=False)+"\n")
print(f"Model written: {len(MODEL['actors'])} actors; {len(MODEL['use_cases'])} use cases; {len(MODEL['views'])} views; {len(MODEL['source_coverage'])} source features.")
