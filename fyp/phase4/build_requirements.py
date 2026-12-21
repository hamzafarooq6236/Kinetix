"""Build the Phase 4 content draft and traceability from approved phase models."""
from pathlib import Path
import csv
import hashlib
import json
import re
from decimal import Decimal, ROUND_HALF_UP
from html import escape

HERE = Path(__file__).resolve().parent
FYP = HERE.parent
REPO = FYP.parent
ROOT = FYP
U = json.loads((FYP / 'phase2/use_case_model.json').read_text(encoding='utf-8'))
S = json.loads((FYP / 'phase3/screen_model.json').read_text(encoding='utf-8'))
POLICY = (FYP / 'phase1/Kinetix_Phase_1_Policy_Baseline.md').read_text(encoding='utf-8')
RULES = dict(re.findall(r'^## (R\d{2}) ([\s\S]*?)(?=^## R\d{2}|\Z)', POLICY, re.M))
ACTORS = {a['id']: a['name'] for a in U['actors']}
SCREENS = {s['id']: s for s in S['screens']}
UC_SOURCES = {c['id']: [x['source'] for x in U['source_coverage'] if c['id'] in x['use_cases']] for c in U['use_cases']}
# Phase 2 omitted the already-defined revision goal from its source coverage rows.
UC_SOURCES['UC-31'] = ['7.7 FE-5', '7.7 FE-6']
MODULES = ['Identity and Verification', 'Project Scoping', 'Talent Matching',
           'Contracts and Proposals', 'Project Workspace', 'Escrow and Payments',
           'QA and Validation', 'Analytics and Dashboard', 'Collaboration and Support',
           'AI Service Layer and Registry']
MODULE_UCS = [[1,2,3,4,5,6,7,8,35,36,37,44,45,46,61], [20,21,22], [23,24,38],
              [14,15,25,26,27,28,39,40,57,64,65], [12,16,41], [19,29,34,50,51,59,60],
              [30,31,32,33,42,58], [17,18], [9,10,11,13,43,48,49,62], [47,52,53,54,55,56,63]]
UC_MODULE = {f'UC-{n:02}': i+1 for i, group in enumerate(MODULE_UCS) for n in group}

# Statements are feature-level obligations; the approved use cases supply scenarios.
STATEMENTS = [
 'create one marketplace account per normalized email with the selected Client or Freelancer profile draft and a confirmation notice; public registration shall never create an Admin',
 'confirm the addressed account only after validating its unexpired single-use confirmation token',
 'authenticate an account, apply its status and session limits, and open only its authorized role views',
 'invalidate the signed-out session and its authenticated real-time access',
 'provide neutral-response password recovery and invalidate existing sessions after a valid reset',
 'allow a marketplace user to maintain shared identity and role-specific profile data and switch only between activated roles',
 'activate an existing marketplace account\'s second role when that role\'s required profile is complete, preserving shared identity and excluding Admin',
 'record a mock identity request as Pending from a declaration and synthetic reference and display the subsequent Admin decision',
 'display only the account\'s authorized notifications, with readable event references and unread/read status',
 'allow a user to create, view, reply to and reopen its own support tickets under the ticket lifecycle',
 'record feature or policy suggestions and permit one vote per account per suggestion, routing issue reports to support',
 'allow both project parties to create and edit milestone tasks while enforcing role-specific transitions and preserving task history',
 'persist threaded project messages, mentions and authorized file references and expose them only to project parties or purpose-authorized Admin review',
 'allow either project party to propose a versioned PRD or contract amendment without changing effective terms before approval',
 'activate an amendment only after both project parties acknowledge its identical version and its funding, history and hold constraints are satisfied',
 'show project parties their effective PRD, contract, milestones, task context, shared files and retained activity history',
 'display role-authorized dashboard measures with their financial basis, sample counts and project-health components',
 'export filtered PDF or CSV reports containing only the requester\'s authorized records and record the export',
 'record either party\'s concern or post-contract cancellation request and immediately hold all unsettled project escrow pending resolution',
 'allow a verified Client to capture and edit a guided project brief, retaining drafts and identifying missing or invalid information',
 'generate and clarify a structured PRD from the Client\'s brief through AG-01, with separate CAP-01 clarity and CAP-02 budget advice',
 'make a project eligible for publication and matching only after the PRD core and coverage gates, explicit Client approval and required posting checks succeed',
 'rank only eligible Freelancer profiles for the approved PRD, return up to five priority recommendations and preserve the matching version and explanations',
 'allow the owning Client to shortlist, reject or invite eligible matched talent and record the feedback without automatically awarding a contract',
 'show the owning Client only publishable proposal versions and allow stored-score, status and terms filtering or sorting',
 'retain Client and Freelancer counter-offers with explicit changed terms until the relevant parties agree',
 'reserve one project selection slot and request a contract draft from the selected proposal and approved PRD without allowing simultaneous hires',
 'lock the initial contract and open its workspace only after both parties acknowledge the same version',
 'initiate a verified Client\'s test-mode milestone funding and allocate escrow only after a verified, deduplicated successful provider confirmation',
 'show the Client the submitted delivery, original criteria-level QA evidence, warnings, revision history and applicable terms',
 'record a Client revision request and its agreed criterion or reason, preserving the prior submission and agreed revision allowance',
 'record explicit Client acceptance of a completed passing QA delivery version and separately evaluate the normal payment gates',
 'record a reasoned Client override of a returned failed or uncertain QA result while preserving that original result and all funding and hold gates',
 'show each project party its permitted milestone escrow, fees, earnings or spending, refunds and invoice history with simulated-payment labels',
 'allow a Freelancer to maintain required skills, supported categories, availability and an optional minimum budget, without inventing competence evidence',
 'accept valid Freelancer competence evidence for Admin review and retain Pending, Approved, Rejected, revoked and expired status history',
 'show permitted Reputation Passport indicators, completion certificates, competency points and reputation components without exposing raw private evidence',
 'show each eligible Freelancer a personalized feed of approved matched opportunities, with an honest empty or unavailable state',
 'publish one versioned proposal per account and project only after eligibility, screening, scoring and credit checks succeed, repeating required checks on edits',
 'show available, reserved and pending-refund credits separately with the originating event history',
 'allow only the hired Freelancer to formally submit versioned milestone deliverables and required evidence against the effective contract',
 'show the Freelancer the original QA result, CAP-06 criterion gaps, warnings and retained revision history for its own submissions',
 'allow either project party to approve or reject a returned low-confidence summary before pinning, preserving original messages',
 'allow only a separately provisioned Admin to enforce or restore account access with a reason, preserving permitted history and support access',
 'allow Admin to approve or reject a mock identity request, record the reason and update the relevant marketplace eligibility',
 'allow Admin to approve, reject or revoke uploaded competence evidence with a reason and recompute its active contribution',
 'allow Admin to review returned suspicious or uncertain screening and scoring results with a reason while blocking publication when a required result is absent',
 'route support tickets through CAP-08-assisted triage and let Admin confirm or correct priority, respond and manage the ticket lifecycle',
 'allow Admin to moderate reported spam or abuse, account warnings and suggestion status with reasons and retained history',
 'allow Admin to inspect project PRD, contract, chat, files, QA and payment records only for an entered support, fraud or payment-review purpose and log that access',
 'allow recently authenticated Admin to record a conserved release, refund or final partial settlement of unsettled held funds and explicitly unfreeze only after all holding concerns resolve',
 'expose exactly twelve governed AI registry entries to Admin and version and audit authorized configuration changes',
 'show Admin per-function usage, schema-valid technical success, separately measured human agreement, intervention frequency and token or cost usage',
 'allow authorized Admin audit inspection or filtered export, recording the purpose and access without permitting modification of committed history',
 'execute every registered AI function through the shared service with validated inputs and outputs, applicable controls, provenance and human gates',
 'validate posting or proposal eligibility and apply deterministic rules plus CAP-07 before clearing, holding or leaving the publication pending',
 'save CAP-04 component and aggregate proposal scores against their version and require review of returned low-confidence scores before publication',
 'evaluate each formal submission against the effective version through AG-03 and CAP-06 and retain original score, verdict, confidence and criterion evidence',
 'commit one simulated milestone settlement only when funding, completed QA, explicit acceptance and no-hold conditions all hold for the accepted version',
 'allocate each authorized held-fund disposition atomically between Freelancer net, platform fees and Client refund without reopening settled allocations',
 'award one completion increment, one project-linked certificate, competency updates and the capped credit reward only when every milestone is accepted and fully paid and no project hold remains',
 'persist authorized account and project notifications before email delivery and retain in-app access and delivery status across email failures',
 'append an immutable audit record for each defined critical action, authorized review read, export and AI or configuration event',
 'reserve, charge, exempt or refund proposal credits exactly once per originating event while preserving the cap and pending refund entitlements',
 'allow a Freelancer to withdraw its own noncontracted proposal, retain its history and release only an unpublished reservation without requiring fresh AI checks',
]
assert len(STATEMENTS) == 65

REQUIREMENTS = []
for c, statement in zip(U['use_cases'], STATEMENTS):
    assert int(c['id'][3:]) == len(REQUIREMENTS)+1
    REQUIREMENTS.append(dict(id=f'FR-{int(c["id"][3:]):03}', module=UC_MODULE[c['id']],
        title=c['name'], statement='Kinetix shall '+statement+'.',
        use_cases=[c['id']], screens=c['screens'], rules=c['rules'],
        acceptance=[f'Given: {c["preconditions"]}', f'Expected: {c["postconditions"]}']+c['alternatives'],
        behavior=c['main_flow'], origin='Approved use case'))

# Each group below formalizes quantitative policy that would otherwise be hidden
# behind a broad use-case reference. All values are from the accepted baseline.
DETAILS = []
def detail(module, title, rules, ucs, statement, acceptance):
    DETAILS.append(dict(module=module,title=title,rules=rules.split(),use_cases=[f'UC-{n:02}' for n in ucs],
        statement='Kinetix shall '+statement+'.',acceptance=acceptance,behavior=[],origin='Accepted policy'))

detail(1,'Account and session limits','R02',[2,3,5],
 'expire confirmation links after 24 hours and reset links after 30 minutes; a resend shall replace previous outstanding links of the same purpose, sessions shall end after 30 idle minutes or 24 absolute hours, and recovery or confirmation requests shall be limited to three per account per 15 minutes',
 ['Exercise expiry, token reuse, resend and both session boundaries; expired or replaced tokens shall make no account change.'])
detail(1,'Password and sensitive-action authentication','R02',[3,5,44,51],
 'accept passwords of 15 to 128 characters with spaces and paste, reject known-compromised values, apply a 15-minute cooldown after five failed logins for an account, and require authentication within five minutes for email change or Admin settlement',
 ['Check lengths 14, 15, 128 and 129; test compromised values, cooldown and stale authentication. Confirm new email and notify the old address before applying an email change.'])
detail(1,'Profile completeness and activation','R02 R03 R05',[6,7,35],
 'require display name, Individual or Organization classification and timezone for a Client profile, and display name, headline, description, at least one skill, supported category, availability and timezone for a Freelancer profile; shared email and identity confirmation shall survive role switching',
 ['An incomplete second-role profile remains inactive. Activating Client after Freelancer shall not issue another Freelancer starting grant.'])
detail(1,'Verification prerequisites and indicators','R02 R03 R04',[8,35,37,45],
 'require confirmed email and Admin-approved mock identity before Client posting or hiring and Freelancer matching or applying, and show identity status, skill-credential summaries, completed-project count and reputation as separate indicators',
 ['An optional missing certificate or zero completed projects shall not exclude an otherwise eligible newcomer. Reject real ID or biometric collection in the mock flow.'])
detail(1,'Private profile and record visibility','R03 R19',[6,16,37,50],
 'expose only the approved public profile summary to authenticated eligible viewers and keep contact details, raw evidence, risk scores, login history and payment identifiers restricted to the owner or purpose-authorized Admin',
 ['Check cross-project, cross-applicant and unauthenticated requests. An evidence approval shall expose metadata rather than a public raw-file download.'])
detail(1,'Competency points','R04 R15',[37,46,61],
 'compute competency as 10N + sum(floor(q(j)/10)) + 5 min(K,4), where N is successful completed projects, q(j) is each project\'s mean original milestone QA score, and K is distinct currently approved unexpired skill certificates',
 ['N=1, original mean QA=79 and K=1 yields 22 points. An override shall preserve 79. Certificate expiry removes only its active certificate contribution; duplicate completion events add nothing.'])
detail(1,'Delivery-earned badges','R15',[37,61],
 'assign the highest badge meeting both minimum completed projects and points: New (0,0), Bronze (1,10), Silver (3,45), Gold (5,90), Platinum (10,180)',
 ['K=4 with N=0 yields 20 certificate points but remains New. Test both conditions at every tier boundary.'])
detail(1,'Reputation calculation','R15',[17,37,61],
 'calculate reputation from successful-outcome rate 45 percent, on-time delivery rate 35 percent and first-pass QA rate 20 percent, using 50 for any component without observations and retaining counts and formula version',
 ['Use full completions and Admin-attributed Freelancer non-delivery for successful-outcome observations; exclude neutral cancellations and unresolved concerns. First-pass uses the original verdict and on-time uses evidence-complete submission against the effective date.'])
detail(1,'Evidence lifecycle and certificate content','R04 R15',[36,37,46,61],
 'retain evidence title, issuer, relevant skills, issue date and optional expiry or issuer score, mark unevidenced skill-test status Not Assessed, and issue completion certificates with project, skills, completion date, credential reference and acceptance basis',
 ['An expired or revoked credential stops contributing to the badge evidence component without suspending the account. A completion certificate based on an override shall identify the acceptance basis.'])

detail(2,'PRD checklist and gate','R06',[20,21,22],
 'require all 14 core fields and at least 16 completed and structured items of the fixed 20-item checklist plus explicit Client approval before matching; incomplete or invented AI fields shall not count',
 ['15/20 fails even with every core field. 16/20 fails with a missing core field. 16/20 with all core fields and valid approval passes the PRD gate, subject to required screening.'])
detail(2,'PRD amounts dates and revisions','R06 R09',[20,21,22,26],
 'validate that milestone base amounts sum to the agreed project base and milestone dates fit its deadline, present two revisions per milestone as the editable default before agreement, and require confirmed None or justified Not Applicable where allowed',
 ['Reject inconsistent sums and dates. None is allowed for exclusions or constraints; Not Applicable applies only to non-core fields with Client confirmation.'])
detail(2,'Advisory clarity and creep risk','R06',[21,22],
 'calculate clarity as the nearest integer of 0.8 times checklist coverage plus 0.2 times acceptance-specificity percentage, and deterministic creep risk as 2.5 per flag for undefined revisions, unclear deliverables, missing deadline and unresolved open-ended requirements, capped at 10',
 ['Coverage is 100 times completed items divided by 20; specificity is observable criteria divided by all criteria, or zero with none. Show component judgments and creep flags; clarity shall not become an extra matching gate.'])
detail(2,'Seeded budget realism','R06',[21],
 'compare proposed budget with the median comparable seeded category rate and display Significantly Below Market below 0.50, Low from 0.50 to below 0.80, or Realistic at 0.80 or above, with sample count, date and advisory label',
 ['With no comparable sample show Insufficient sample data and no fabricated rating. Check ratios 0.49, 0.50, 0.79 and 0.80.'])

detail(3,'Matching eligibility and ownership','R03 R07',[23,38,39],
 'exclude suspended or unconfirmed or unverified or incomplete profiles, project owners across both roles, Unavailable profiles, closed projects and minimum budgets above the Client maximum, and require each required skill to match a normalized declared skill or semantic similarity of at least 0.50',
 ['An owner changing to Freelancer remains excluded by account ID. A new verified Freelancer without a certificate remains eligible when the other conditions hold.'])
detail(3,'Transparent weighted ranking','R07',[23,24,38],
 'rank eligible profiles using semantic relevance 50 percent, verification evidence 15 percent, availability 10 percent, reputation 15 percent and budget fit 10 percent; include total scores at least 50 and break ties by semantic relevance then stable profile reference',
 ['Semantic relevance is clamped cosine similarity times 100. Evidence is 50 for approved identity plus 50 for a current relevant approved credential; availability is 100 or 50 for Available or Limited; budget fit is 100 for eligible profiles; reputation defaults to 50 without observations.'])
detail(3,'Priority and rerun behavior','R07 R14',[23,24,38],
 'send automatic free priority invitations to at most five eligible recommendations unless low confidence requires Client confirmation, expose the wider eligible pool through personalized opportunities, and rerun only for a newly approved PRD or explicit Client request',
 ['Do not fill empty positions with ineligible users. Zero results shall show no eligible match and allow revision or retry without deleting approved history. Feedback shall not trigger autonomous retraining.'])

detail(4,'Starting and earned credits','R05',[7,40,61,64],
 'grant ten credits once at first Freelancer activation, two once when profile completeness and approved identity first coexist, and three at successful accepted-paid-unfrozen project completion, with available plus reserved credits capped at twenty',
 ['Replaying each grant shall not add credits. At available 19 and reserved 0, a three-credit reward adds one and accrues no reward overflow. No purchase, expiry or cash conversion shall be provided.'])
detail(4,'Proposal reservation and exemption','R05',[24,39,40,64,65],
 'reserve one available credit for a new ordinary proposal awaiting checks and charge it only at first publication, charge zero for Top-5 invited responses and paid-proposal edits or reactivation, and return an earlier charge once if that applicant later receives a priority invitation',
 ['Release an unpublished reservation on technical failure, withdrawal or prepublication rejection. Concurrent or repeated submission shall not create a second proposal or reservation.'])
detail(4,'Refund entitlements','R05',[19,40,64,65],
 'return a charged proposal credit for technical publication failure or project cancellation or platform removal before contract creation, retain owed refunds as non-expiring pending entitlements when the cap is full, and apply them when capacity opens',
 ['Rejection, voluntary published withdrawal, inactivity, expiry or hiring somebody else shall not refund a charged credit. Available plus reserved stays at or below twenty when pending refunds are applied.'])
detail(4,'Versioned proposal states','R08 R09',[25,26,39,65],
 'retain Draft, Pending Checks, Held for Review, Submitted, Counter-offer, Accepted, Rejected, Withdrawn and Needs Revision proposal states, preserving the previous valid visible version while an edited version awaits checks',
 ['Changing a published pre-hire PRD shall mark affected proposals Needs Revision and notify applicants. An obsolete unacknowledged proposal shall not form a contract.'])
detail(4,'Proposal score components','R08 R14',[25,47,57],
 'compute CAP-04 score from normalized relevance 40 percent, budget fit 20 percent, timeline fit 20 percent, evidence quality 10 percent and verification 10 percent, without using a hidden numeric cutoff for automatic rejection or award',
 ['A returned low-confidence result shall await Admin review; a missing score shall remain pending and cannot be replaced with an invented manual score. Sorting shall use the saved score version.'])
detail(4,'Single hire and acknowledgments','R09',[27,28],
 'allow only one selected or pending-contract proposal per project, void a replaced pending draft before mutual approval, reset acknowledgments on draft change, and close other applications only when both parties finalize the hire',
 ['Concurrent selections cannot create two hires. After finalized hire, changing the worker requires terminating the original project and creating a new project while retaining history.'])
detail(4,'Amendment and historical invariants','R09 R11 R12',[14,15],
 'preserve effective terms until both parties approve the same amendment, prohibit rewriting accepted or paid milestones and past QA or payment records, and block activation that changes held funds while the project is frozen',
 ['New or extended work requires applicable additional funding and new submission or QA. A funded reduction requires a recorded adjustment or refund. A pending or rejected amendment leaves current terms in force.'])

detail(5,'Task state authority','R09 R10',[12,16,41],
 'permit either party to create or edit To Do descriptions, only the hired Freelancer to start funded work or submit, the system to enter QA Review, the Client or recorded QA finding to return for revision, the Client to approve, and the system to mark Completed after normal accepted payment',
 ['A task edit shall not alter contractual dates, money or acceptance criteria. QA shall accept Submitted or QA Review tasks without requiring a payment-dependent Completed label.'])
detail(5,'Milestone state lifecycle','R10 R11 R13',[16,29,30,32,41,58,59],
 'preserve Drafted, Active, Submitted, QA-checked, Approved and Paid milestones with separate funding and original QA verdict, and record cancellation or partial settlement as exceptional outcomes',
 ['Funded work may activate; formal submission starts QA; completed QA reaches QA-checked; Client acceptance reaches Approved; only committed eligible transfer reaches Paid. A failed transfer stays Approved and retryable.'])
detail(5,'Review reminders and silence','R10 R18',[9,30,31,62],
 'send delivery-review reminders after 24 and 72 hours and expose support escalation after seven days, while recording overdue work without automatically accepting, canceling, penalizing or releasing payment',
 ['Advance the clock across each boundary without a Client decision; no acceptance or payment shall be created by elapsed time.'])

detail(6,'Decimal fees and normal allocations','R11',[29,34,59],
 'round each eight-percent fee half-up to two decimal places on the agreed base M, allocate Client funding M+f(M), Freelancer net M-f(M) and platform fees 2f(M), and recognize fees on earned settlement rather than funding',
 ['For M=10000, funding=10800, net=9200, fees=1600. For M=1234.56, funding=1333.32, net=1135.80, fees=197.52. Do not add taxes or provider fees.'])
detail(6,'Release gate and deadline origin','R10 R11 R12',[29,32,33,59],
 'release only funded accepted versions with a completed QA result and no project hold, retain the time at which the last required gate became true, and mark Paid only after the internal transfer commits',
 ['Acceptance during a hold remains Approved. Unfreeze rechecks all gates and starts eligibility timing when it is the last gate; retries shall not reset that time. An absent QA report cannot be overridden.'])
detail(6,'Project hold composition','R12',[19,50,51,59],
 'freeze all unsettled escrow of a concerned project immediately, retain each concern and its milestones, and permit explicit Admin unfreeze only when every concern requiring a hold is resolved',
 ['Closing one of two unresolved concerns shall keep the hold. Already settled payments shall not be clawed back or converted into a negative balance. Client acceptance cannot clear a hold.'])
detail(6,'Final partial settlement','R11 R12',[51,60],
 'validate 0 <= E <= M and allocate net E-f(E), fees 2f(E), and Client refund M+f(M)-E-f(E) for each final unsettled allocation, recording the reason and preventing a second disposition',
 ['For M=10000 and E=4000 the amounts are net=3680, fees=640, refund=6480. E=0 refunds all funding including the Client fee; E=M gives full settlement. With no unsettled funding record a no-money-movement outcome.'])
detail(6,'Cancellation and exceptional outcomes','R05 R12',[19,51,60,61],
 'let the owner cancel before hiring with eligible credit returns, use mutual agreement or Admin disposition after contracting, retain all paid history and give no refund for unfunded future milestones',
 ['A partial or refunded final allocation closes that allocation; later agreed work needs an amendment or new milestone. Admin settlement alone shall not create successful-completion awards.'])

detail(7,'QA score and mandatory gate','R13',[30,32,41,42,58],
 'calculate QA from completeness 30 percent, requirement coverage 35 percent, required-file availability 15 percent, deadline compliance 10 percent and revision compliance 10 percent, and pass only at score 80 or above with every mandatory criterion and evidence item satisfied',
 ['Score 92 with a failed mandatory criterion shall fail. Score 79 with all mandatory items satisfied shall fail. Retain criteria, report version, warnings, original score, verdict and confidence.'])
detail(7,'Category evidence and inspection limits','R13 R19',[30,41,42,58],
 'check only agreed category criteria and readable evidence: source or package and stated test evidence for software; assets, formats and dimensions for design; format, length and topics for content; sections and readable files for documentation; dataset, outputs, report and reproducibility for data analysis',
 ['Unsupported or inaccessible evidence shall cause a warning and manual Client assessment rather than an invented pass. Submitted programs or active uploads shall never execute as part of QA.'])
detail(7,'Override evidence and finality','R11 R13 R14',[30,32,33,58],
 'require Client identity, reason, accepted submission version and completed original QA for acceptance of a failed or low-confidence result, preserving the automated score and verdict after acceptance and any subsequent hold',
 ['Ordinary passing acceptance remains distinguishable from override. A new submission or amendment shall not rewrite previous QA or boost competency by replacing an overridden original score.'])

detail(8,'Progress metric','R16',[17],
 'calculate milestone-value-weighted progress using Drafted 0, Active 0.20, Submitted 0.50, QA-checked pass 0.70 or fail 0.50, Approved 0.90 and Paid 1.00, keeping canceled or refunded remainders at zero against retained agreed scope',
 ['Two equally valued milestones Paid and Active yield 60 percent. Amendments shall retain prior baseline snapshots rather than rewrite past progress.'])
detail(8,'Health components and classification','R16',[17],
 'compute project health from deadline compliance 25 percent, progress 25 percent, mean original QA 20 percent, human-message activity 15 percent and budget-work alignment 15 percent, showing Green at 75 or above, Amber at 50 to below 75, Red below 50 and overriding Held when frozen',
 ['Use 100 when no active milestone is due, neutral QA 50 before a report, activity 100 within three days or 50 for four to seven days else zero using workspace creation before a first message; clamp alignment=100-2 times positive excess settled-base percentage over accepted-work percentage to 0..100.'])
detail(8,'Metric denominators and exports','R16 R19',[17,18,53,54],
 'distinguish gross, net, funded, held, settled, refunded and recognized-fee amounts, measure approval time from latest formal submission to Client decision, label original accepted-version QA samples, and limit authorized PDF or CSV exports to 5000 rows with a filtering message',
 ['Each accepted current QA version shall be counted once. Technical AI success shall count schema-valid outputs, not HTTP status alone; separately show human-agreement denominators. Exclude raw evidence, secrets and unrelated contact information from exports.'])

detail(9,'Ticket states and priority','R17 R14',[10,48],
 'support Open, Triaged, In Progress, Awaiting User, Resolved and Closed tickets and Low, Normal, High and Urgent priority, allowing reopening within seven days of resolution and a linked follow-up afterward',
 ['Compromise or exposure is Urgent; blocked active work or payment High; ordinary help Normal; suggestions Low. Admin changes need a reason; failed triage leaves a visible untriaged ticket and unanswered tickets are flagged at 24 hours.'])
detail(9,'Summary trigger and approval','R14 R17',[13,43],
 'request CAP-09 after fifty new human messages since the thread\'s last summary, exclude system and summary messages from the count, pin high-confidence summaries automatically and require one project party\'s approval for a low-confidence summary',
 ['Original chat remains available when generation fails or a summary is rejected. No summary shall create tasks, alter terms or authorize payment; retain summary versions, original language and a future translation reference without translating.'])
detail(9,'Notification channels and delivery','R18',[9,62],
 'create in-app and email notices for relevant verification, invitation, proposal, contract, work, payment, support and award events; essential security, contract and payment notices shall dispatch immediately, and unread chat shall use immediate in-app notice plus a fifteen-minute email digest',
 ['Send only minimal context and authenticated links to affected parties. Retry transient delivery up to three times over ten minutes; retain delivery failures for Admin and never roll back a committed business event.'])
detail(9,'Moderation authority','R17 R19',[11,44,49],
 'let Admin hide or restore reported content, warn or restrict accounts and review suggestion status as Submitted, Under Review, Accepted or Rejected, with reasons and history',
 ['One account cannot vote twice by changing roles. CAP-07 flags alone cannot enforce an account restriction or label fraud as proven.'])

detail(10,'Risk publication gate','R08 R14',[22,39,47,56,57],
 'hold content for CAP-07 risk at least 70, confidence below 0.85 or a deterministic blocking validation issue, and require valid returned screening and applicable proposal-scoring output before publication',
 ['Duplicate submissions, repeated unsafe links, blocked terms and more than ten proposal submissions per hour are review signals. Admin may clear returned suspicion with a reason but cannot waive invalid required fields or absent checks.'])
detail(10,'AI retry and visible deadline','R14',[21,23,27,55,56,57,58],
 'use at most three provider attempts per job, thirty-second attempt timeouts and two- then four-second transient-retry delays, reaching Completed, Needs Human Review or Failed/Pending Retry within 120 seconds including queue time',
 ['Keep drafts and last valid versions; retries shall not duplicate invitations, charges, messages, contracts or reports. Missing or malformed required output is a failed job, not invented content or confidence zero.'])
detail(10,'AI quotas caching and budget','R14',[52,53,55],
 'limit a user to ten new AI jobs per fifteen minutes and two concurrent jobs, cache by owner and relevant data, model and configuration versions, and track provider token usage, cache hits and configured-price cost estimates',
 ['At 80 percent of the selected shared 1000000-token calendar-month budget warn Admin; at 100 percent hold new external calls until the next period or an audited budget change. A hold shall preserve mandatory pending gates; relevant changes shall invalidate cached results.'])
detail(10,'AI minimization and input authority','R14 R19 R20',[50,52,55],
 'send the provider only schema-approved brief, skill, deliverable or authorized-summary text for the function, excluding raw identity or certificate evidence, payment records, secrets, private contact data and unrelated chat, while recording the external-processing boundary',
 ['Scope budget fields are allowed brief data, distinct from payment transactions. Embedded instructions in uploads or model output shall not override product rules or authorize external actions. Provider capability and schema eligibility shall be checked before actual calls.'])
detail(10,'Audit critical set','R19',[54,55,63],
 'audit account and role changes, verification and evidence decisions, PRD and contract versions, screening and ranking, invites and proposals, task and delivery changes, every AI call and human outcome, QA overrides, all financial and credit events, awards, Admin reads, exports, moderation and configuration',
 ['Each record shall contain actor, target, time, outcome, required reason and version or correlation reference, excluding secrets and raw payment data; application roles shall not alter committed records.'])

for i, d in enumerate(DETAILS, 66):
    d['id'] = f'FR-{i:03}'
    d['screens'] = sorted({x for c in U['use_cases'] if c['id'] in d['use_cases'] for x in c['screens']})
    REQUIREMENTS.append(d)

for s in S['screens']:
    REQUIREMENTS.append(dict(id=f'FR-UI-{s["id"][1:]}',module=UC_MODULE[s['use_cases'][0]],
        title=s['title']+' field and state behavior',
        statement=f'Kinetix shall enforce the field validation and visibility rules for {s["id"]} in section 2.5.2 for the applicable role, state and action, and represent its defined pending, empty, error, held or success states truthfully.',
        use_cases=s['use_cases'],screens=[s['id']],rules=s['rules'],
        acceptance=[f'Test every {s["id"]} field\'s applicable rule at the service boundary as well as the interface; conditional controls need only be required for the relevant action.',
                    'A hidden, disabled or read-only control shall not grant extra authority through a direct request; saved historical values shall remain unchanged by preview actions.'],
        behavior=[],origin='Approved mockup fields and states'))

def csv_write(name, header, rows):
    with (HERE/name).open('w',newline='',encoding='utf-8-sig') as f:
        w=csv.writer(f);w.writerow(header);w.writerows(rows)

def fee(value):
    return (Decimal(str(value))*Decimal('.08')).quantize(Decimal('.01'),rounding=ROUND_HALF_UP)

def allocation(m,e):
    m,e=Decimal(str(m)),Decimal(str(e))
    if not Decimal(0)<=e<=m:raise ValueError('Earned base must be between zero and funded base')
    return (e-fee(e),2*fee(e),m+fee(m)-e-fee(e))

from quality_and_events import EVENTS, NFRS, INTERFACES

AI = [
 ('AG-01','PRD Generation',2,'Agent','Client brief / clarification','Structured PRD',.80,'Client approves every PRD; highlight uncertainty'),
 ('AG-02','Semantic Match',3,'Agent','Approved PRD / explicit retry','Ranked eligible candidates',.80,'Client confirms uncertain shortlist before priority invites'),
 ('AG-03','QA Evaluation',7,'Agent','Formal milestone submission','Criteria, score, verdict and confidence',.85,'Client final acceptance; reasoned failed/uncertain override'),
 ('CAP-01','Scope Clarity',2,'Capability','PRD draft','Score and gap list',.75,'Client acknowledges uncertainty with approval'),
 ('CAP-02','Budget Realism',2,'Capability','Budget provided','Advisory rating and sample basis',.75,'Client acknowledges advisory uncertainty'),
 ('CAP-03','Match Explanation',3,'Capability','Ranked candidate','Plain language factors',.75,'Client acknowledges uncertainty before relying on explanation'),
 ('CAP-04','Proposal Scorer',4,'Capability','Proposal version','Versioned component and total score',.80,'Admin reviews returned low-confidence score before publication'),
 ('CAP-05','Contract Draft',4,'Capability','Proposal selection / amendment','Draft terms',.85,'Both parties approve identical effective version'),
 ('CAP-06','QA Gap Writer',7,'Capability','AG-03 output','Criteria-level gaps',.80,'Client reviews uncertainty with QA decision'),
 ('CAP-07','Fraud Risk Scorer',1,'Capability','Behavior threshold / posting / proposal','Risk, reasons and confidence',.85,'Admin reviews flagged/uncertain results; no automatic enforcement'),
 ('CAP-08','Ticket Triage',9,'Capability','Ticket submitted','Suggested category and priority',.75,'Admin confirms/corrects; uncertain ticket untriaged'),
 ('CAP-09','Conversation Summarizer',9,'Capability','50 new human messages','Versioned thread summary',.75,'One project party approves uncertain summary before pinning'),
]

BLOCKS=[]
def h(text,level=2): BLOCKS.append(('heading',level,text))
def p(text): BLOCKS.append(('paragraph',text))
def table(headers,rows,widths=None):BLOCKS.append(('table',headers,[[str(v) for v in row] for row in rows],widths))
def picture(file,caption,large=False):BLOCKS.append(('image',file,caption,large))

def requirements_for_uc(uc):
    return [r['id'] for r in REQUIREMENTS if uc in r['use_cases']]

def make_content():
    h('Kinetix Software Requirements Specification',1)
    p('Chapter 2 content draft | Version 0.4 | 26 October 2026')
    p('Kinetix connects Clients, individual Freelancers and separate Administrators through verified profiles, structured scoping, semantic matching, mutual contracting, milestone work, governed QA and simulated PKR settlement. This chapter specifies observable required behavior and acceptance targets across ten modules. The requirements support review before final Word assembly.')
    p('Requirement status: specified for review. Quality and AI evaluation targets are planned acceptance conditions, not achieved results. Mock identity, Stripe test payments and all mockup examples are simulations. This document does not report interviews, participant recruitment, measurements, production integrations or supervisor approval.')
    p('Authority: direct user decisions supersede the revised scope where documented; the accepted Phase 1 policy baseline governs detailed rules, followed by approved Phase 2 use cases and Phase 3 field/state specifications. The supplied report template contributes Chapter 2 structure only; its example technologies and unrelated report chapters do not prescribe Kinetix behavior. The Influenza SRS is a presentation reference, not a source of Kinetix features.')
    table(['Item','Meaning'],[
        ['shall','A required observable behavior or acceptance condition.'],
        ['FR / NFR / IF / EV','Functional requirement / quality requirement / external interface / backend event analysis.'],
        ['UC / M / R','Approved use case / distinct mockup / accepted Phase 1 rule section.'],
        ['PRD / QA','Product Requirements Document / quality assurance evaluation.'],
        ['PKR / f(M)','Simulated Pakistani rupees / eight-percent fee rounded half-up to two decimals.'],
        ['Human gate','Explicit authorized review of the returned output; never permission to invent a missing mandatory result.'],
        ['Verification scenario','Planned observable check, not an existing automated test or a claimed passing application result.']],[1,3])
    h('2.1 User Classes and Characteristics')
    table(['Class','Characteristics and required work','Authority boundary'],[
        ['Visitor','Ordinary browser/form skills; registration and sign-in/recovery entry.','May request marketplace access; cannot create Admin.'],
        ['Client','Expected to describe needs, review PRD/criteria, choose one worker, fund and review deliveries.','Own project only; final acceptance; cannot apply to own project via another role.'],
        ['Freelancer','Expected to maintain skills/evidence and prepare digital deliverables; discovers matched work and submits proposals/deliveries.','Own applications and hired projects; cannot approve own delivery or self-award credentials.'],
        ['Administrator','Expected to interpret verification queues, evidence, support, audit and payment records.','Separate privately provisioned account; reasoned enforcement and held-fund decisions; review reads need purpose and audit.'],
        ['Dual-role marketplace account','Client and Freelancer independently activated by profile completion; one shared email and identity.','Role switching changes view, not ownership; Admin never gains marketplace roles.'],
        ['External services','Model/embedding, Stripe Test and email delivery participate through controlled interfaces.','Internal Agents, Capabilities, ledger and scheduler are system components, not independent human actors.']],[1,2,2])
    p('User characteristics are anticipated task needs, not survey findings. Marketplace users see only authorized profile summaries and their project-party records. Suspended users retain permitted own history and support; credentials, raw evidence, private contacts and risk/payment identifiers are not public.')
    table(['Action','Client','Freelancer','Admin'],[
        ['Edit workspace tasks','Own project','Hired project','Purpose-authorized review; no party impersonation'],
        ['Propose / approve amendment','Yes / own acknowledgment','Yes / own acknowledgment','No replacement of mutual approval'],
        ['Submit / accept delivery','Accept only','Submit only','Reasoned financial exception; not fabricated Client acceptance'],
        ['Fund / normal release','Initiate test funding','View own net','Internal ledger releases; Admin resolves held allocations'],
        ['Read private project context','Project party','Project party','Support/fraud/payment purpose, logged'],
        ['Account/identity/evidence decisions','Request / own profile','Request / own evidence','Review with reason']],[2,1,1,2])
    h('2.2 Operating Environment')
    p('OE-01. Kinetix shall operate as an English-language responsive web application on the supported browser snapshot: the latest two major releases of Chrome, Firefox, Edge and Safari at the frozen acceptance-test date, including Chrome Android and Safari iOS. User operating-system support follows these browsers. Native apps and a guest-searchable Freelancer directory are outside the MVP.')
    p('OE-02. The acceptance reference shall use Linux x86-64 with 4 vCPU and 8 GB server capacity, thirty concurrent authenticated sessions, two concurrently active AI jobs, two hundred active projects and five hundred Freelancer profiles. Reference clients shall have at least 10 Mbps network access and at most 150 ms network RTT. Exact installed versions, test browser snapshot, model/cache conditions and deployment configuration shall be recorded at implementation/evaluation.')
    p('OE-03. The environment shall provide a Node runtime, relational/vector persistence, Redis-backed transient work, private file storage, configured model/embedding service, email delivery and Stripe test-mode interfaces. Hosting provider, region, endpoints and credentials are replaceable deployment configuration subject to these contracts; this specification does not claim they have been provisioned.')
    h('2.3 Design and Implementation Constraints')
    table(['ID','Constraint and rationale','Source'],[
        ['CON-01','Web-only English academic prototype, simulated PKR, mock identity and Stripe test mode. No production KYC, banking, crypto, tax filing or legal escrow/enforcement.','R01 R20'],
        ['CON-02','Exactly three multi-step/multi-source Agents and nine single-call structured-output Capabilities behind one shared AI service; no additional AI for moderation, creep, notification, competency or health.','R01 R14'],
        ['CON-03','Source client stack: Next.js 15, React 19, TypeScript 5, Tailwind 3.4+; server/persistence: Node.js 22, PostgreSQL 17, Prisma 6, Redis 7, pgvector 0.8+.','R20'],
        ['CON-04','Source service/tool baseline: Auth.js/NextAuth 5, LangChain.js 0.3+, BullMQ 5, Socket.IO 4.7+, Zod 3.23+, Jest/Vitest 29+/2+, Playwright 1.48+. Select compatible patched releases in the agreed source version lines during implementation; these are not claims of latest releases.','R20'],
        ['CON-05','No full dispute reconstruction/recommendation/jury, pods or multi-worker payouts, generic workflow automation or third-party workflow integrations, continuously reranked proposals, portfolio intelligence, task-context retrieval AI, narrative analytics AI or translation. Lightweight concern hold/settlement, ordinary portfolio links, stored context and structured metrics remain required.','R01'],
        ['CON-06','No in-app skill-test engine, fabricated assessment score, real identity evidence collection or autonomous external modification; no required second self-hosted model deployment.','R04 R14 R20'],
        ['CON-07','AI is decision support. Client acceptance, mutual contract approval and reasoned Admin enforcement/settlement remain human gates; a returned reviewable result is different from an unavailable required result.','R09 R11 R14'],
        ['CON-08','Seeded category rates and transparent score formulas are prototype choices. No competitor tariff, private algorithm, inactivity auto-payment or validated commercial accuracy is imported.','R01 R06 R23']],[1,5,1])
    h('2.4 Use case Diagram')
    p('The approved actor model defines nine actors (including abstract shared roles and three external services), sixty-five use cases and nine view diagrams. Solid associations indicate participation rather than workflow order. Include denotes mandatory supporting behavior; extend denotes conditional behavior at an extension point. Internal AI functions, ledger and scheduler remain inside the Kinetix boundary. The diagrams and actor permissions are reproduced by reference from the approved Phase 2 package; functional requirements below retain its complete main, alternate and exception behavior.')
    for v in U['views']:
        picture(f'phase2/diagrams/{v["id"]}.png',f'{v["id"]} {v["title"]}',True)
    p('The detailed use case catalogue remains phase2/Kinetix_Use_Case_Catalogue.md and editable UML remains phase2/Kinetix_Actor_Use_Cases.drawio. The Phase 4 traceability tables connect every UC-01 through UC-65 to requirements. No architecture, sequence, activity or database-design chapter is introduced here.')
    h('2.5 Requirement Identifying Technique')
    p('Mockup-Based Requirement Analysis identifies feature obligations from approved screen controls, field validations, visible data, state transitions and role boundaries. Event-Response analysis supplements it for backend-only processes, provider callbacks, timers, retries and accounting. Completed elicitation consists of supplied-document analysis, recorded user decisions and the prior official-source policy research. Interviews, questionnaires, usability studies and evaluation datasets remain planned.')
    h('2.5.1 Derivation and traceability',3)
    p('For each source feature, preserve its Phase 2 use cases; connect each use case to its Phase 3 screens and fields or backend event; write a feature-level shall statement and observable scenarios; retain its R-rule IDs and source feature identifiers; then check coverage in both directions. All requirements in this draft are MVP requirements. Alternate and failure behavior is part of the requirement, not an optional enhancement. Phase 4 corrects one trace omission: existing UC-31 revision requests are explicitly linked to scope 7.7 FE-5 and FE-6 (recommended revisions and QA history); the approved behavior is unchanged.')
    p('Scope_Requirement_Traceability.csv contains all seventy source feature statements and their UC, screen, event and FR links. Requirement_Traceability.csv provides reverse FR provenance. Field_Requirement_Traceability.csv links every field to its screen-validation requirement and applicable feature requirements. Event_Response.csv and Quality_Interface_Traceability.csv retain backend and non-functional/interface links. Coverage proves trace presence, not implemented correctness or achieved performance.')
    h('2.5.2 Proposed mockups and field requirements',3)
    p('Twenty-two distinct mockups were approved for continuation to this phase, exceeding the minimum ten. They contain 130 field/control groups and 112 reviewable states. Mockups illustrate behavior and layout; exact production pixel placement remains a design concern. Required fields are conditional on the selected role, state and action. Read-only groups specify display and access behavior rather than writable inputs. The offline interactive file is Kinetix_Phase_3_Mockups.html; full desktop/mobile/variant artwork remains in phase3/screens and the Phase 3 PDF.')
    for s in S['screens']:
        h(f'{s["id"]} {s["title"]}',4)
        p(f'Role: {s["role"]}. Primary action: {s["primary_action"]}. Validation requirement: FR-UI-{s["id"][1:]}. Use cases: '+', '.join(s['use_cases'])+'.')
        p('States: '+'; '.join(f'{k}: {v}' for k,v in s['states'].items())+'.')
        table(['Field ID','Element and type','Required and behavior'],[
            [f['id'],f['label']+' ('+f['type']+')',('For applicable action: ' if f['required'] else 'Optional/display: ')+f['validation']]
            for f in s['fields']],[1,2,4])
    h('2.5.3 Backend event-response analysis',3)
    p('The following event tables specify required outcomes without choosing database schemas, endpoint routes or queue implementation. Supporting events share the initiating use-case requirements; they do not imply a new actor or function. Failures shall preserve committed state and the approved human gates.')
    for e in EVENTS:
        eid,title,trigger,condition,response,error,rules,ucs=e
        h(eid+' '+title,4)
        table(['Element','Required event behavior'],[
            ['Trigger',trigger],['Conditions',condition],['Response / state',response],['Exception / retry',error],
            ['Trace',rules+' | '+', '.join(f'UC-{n:02}' for n in ucs)+' | '+', '.join(f'FR-{n:03}' for n in ucs)]],[1,5])
    h('2.6 Functional Requirements')
    p('Each row group defines a feature-level requirement, originating screen/event, business rules and planned verification. FR-001 to FR-065 formalize the sixty-five approved use cases. The following numbered requirements expose detailed policy calculations and gates; FR-UI-01 to FR-UI-22 make the complete field/state rules in 2.5.2 obligatory. Rules and scenarios applying to an associated feature remain cumulative. Backend-only features use event origins instead of a fictitious mockup.')
    for mod,name in enumerate(MODULES,1):
        h(f'2.6.{mod} {name}',3)
        for r in [x for x in REQUIREMENTS if x['module']==mod]:
            source=sorted({source for uc in r['use_cases'] for source in UC_SOURCES[uc]})
            events=[e[0] for e in EVENTS if set(f'UC-{n:02}' for n in e[7]) & set(r['use_cases'])]
            r['sources']=source;r['events']=events
            h(r['id']+' '+r['title'],4)
            table(['Attribute','Specification'],[
                ['Requirement',r['statement']],
                ['Origin','Screens: '+(', '.join(r['screens']) or 'Backend only')+'; events: '+(', '.join(events) or 'Authorized screen interaction')],
                ['Use case / business rule',', '.join(r['use_cases'])+' | '+' / '.join(r['rules'])],
                ['Scope feature',', '.join(source)],
                *([['Required behavior',' '.join(r['behavior'])]] if r['behavior'] else []),
                ['Planned verification',' '.join(r['acceptance'])]],[1,5])
    h('2.6.11 Fixed PRD and AI policy schedules',3)
    p('The fixed PRD checklist below supplies the item semantics for the coverage gate. Completion means a nonempty, type-valid value that passes its applicable validation; AI-invented values never count. Explicit None for exclusions/constraints and justified Not Applicable for non-core fields require Client confirmation.')
    checklist=['Project title','Supported work category','Goals and problem to solve','Budget or budget range in PKR','Delivery deadline','Named deliverables','Required skills','Milestones with amounts and dates','Observable acceptance criteria per milestone','Revision allowance per milestone','Out-of-scope items','Constraints','Target users or beneficiaries','Overall success criteria','Preferred technical environment','Reference assets or links','Dependencies and required access','Risks and assumptions','Communication/update preferences','Preferred start window']
    table(['Item','PRD field','Core'],[[i,v,'Yes' if i<=14 else 'No'] for i,v in enumerate(checklist,1)],[1,5,1])
    p('Confidence is an operational heuristic, not a calibrated probability. The registry below fixes all twelve function thresholds and human gates. Missing or malformed required output remains failed/pending rather than a returned result that a reviewer can waive. Optional explanation/advice may display unavailable; triage failure leaves an untriaged ticket and summary failure preserves chat.')
    table(['Function','Module / tier / trigger','Output and confidence threshold','Human gate'],[
        [f'{a[0]} {a[1]}',f'{a[2]} / {a[3]} / {a[4]}',f'{a[5]}; {a[6]:.2f}',a[7]] for a in AI],[2,3,3,3])
    h('2.7 Non-Functional Requirements')
    p('All quality targets apply to the section 2.2 reference environment unless a different condition is stated. Ordinary operations are measured separately from AI; third-party outages count as affected-operation failures rather than disappearing into unrelated averages. These values were selected or retained in the accepted baseline and remain unmeasured until implementation and planned evaluation.')
    for i,(group,title) in enumerate([('REL','Reliability'),('USE','Usability'),('PER','Performance'),('SEC','Security')],1):
        h(f'2.7.{i} {title}',3)
        for idx,row in enumerate([n for n in NFRS if n[0]==group],1):
            _,name,statement,verification,rules=row
            table(['ID and quality','Requirement and planned verification'],[
                [f'NFR-{group}-{idx:02} {name}',statement],['Verification',verification],['Business rule',rules]],[2,5])
    h('2.8 External Interface Requirements')
    p('Interface requirements state exchanged information, authorization and failure behavior. Hosting/email/storage/model provider names, actual URLs, credentials, region choices and deployed schemas shall be recorded before integration but are not silently chosen here. The source major-version baseline is retained in 2.3; compatible installed snapshots belong to implementation records.')
    for i,(group,title) in enumerate([('UI','User Interfaces Requirements'),('SW','Software interfaces'),('HW','Hardware interfaces'),('COM','Communications interfaces')],1):
        h(f'2.8.{i} {title}',3)
        for idx,row in enumerate([x for x in INTERFACES if x[0]==group],1):
            _,name,statement,exchange,failure,rules=row
            table(['ID and interface','Contract'],[
                [f'IF-{group}-{idx:02} {name}',statement],['Data exchange',exchange],['Failure behavior',failure],['Business rule',rules]],[2,5])
    h('Referenced source records',3)
    table(['Record','Role in this draft'],[
        ['Kinetix_Revised_Scope_v2.docx','Feature scope, constraints, objectives and planned evaluation.'],
        ['Final Report Template_FA_26(BSSE Program).docx Chapter 2','Section sequence and mockup/event-response requirement method. Instructional cross-references to other section numbers are corrected here.'],
        ['Kinetix_Phase_1_Review.md and Kinetix_Phase_1_Policy_Baseline.md','Direct decisions and selected detailed policy defaults R01-R24.'],
        ['phase2/use_case_model.json and Kinetix_Use_Case_Catalogue.md','Actors, all sixty-five use cases, nine diagrams and seventy-feature source coverage.'],
        ['phase3/screen_model.json and Screen_State_Specifications.md','Twenty-two mockups, 130 fields and 112 states; synthetic examples do not set numeric policy.'],
        ['Kinetix_Phase_1_Marketplace_Research.md','Historical official-source research supporting selected policies; competitor choices do not override Kinetix decisions.']],[2,4])

def md_cell(text):
    return str(text).replace('|','\\|').replace('\n','<br>')

def render_markdown():
    lines=[]
    for b in BLOCKS:
        if b[0]=='heading':lines+=['#'*b[1]+' '+b[2],'']
        elif b[0]=='paragraph':lines += [b[1],'']
        elif b[0]=='image':lines += [f'![{b[2]}]({b[1]})',b[2],'']
        else:
            lines += ['| '+' | '.join(map(md_cell,b[1]))+' |','| '+' | '.join('---' for _ in b[1])+' |']
            lines += ['| '+' | '.join(map(md_cell,row))+' |' for row in b[2]]
            lines += ['']
    (HERE/'Kinetix_Phase_4_Requirements_Draft.md').write_text('\n'.join(lines),encoding='utf-8')

def render_html():
    body=[];nav=[]
    for b in BLOCKS:
        if b[0]=='heading':
            anchor=re.sub('[^a-z0-9]+','-',b[2].lower()).strip('-')
            body.append(f'<h{b[1]} id="{anchor}">{escape(b[2])}</h{b[1]}>')
            if b[1]==2:nav.append(f'<a href="#{anchor}">{escape(b[2])}</a>')
        elif b[0]=='paragraph':body.append('<p>'+escape(b[1])+'</p>')
        elif b[0]=='image':body.append(f'<figure><img src="{b[1]}" alt="{escape(b[2])}"><figcaption>{escape(b[2])}</figcaption></figure>')
        else:
            body.append('<div class="table-wrap"><table><thead><tr>'+''.join('<th scope="col">'+escape(v)+'</th>' for v in b[1])+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+escape(v)+'</td>' for v in row)+'</tr>' for row in b[2])+'</tbody></table></div>')
    css='''body{margin:0;background:#f5f5f2;color:#182c32;font:16px/1.55 "Segoe UI",Arial,sans-serif}nav{position:sticky;top:0;padding:12px 5%;background:#17373b;display:flex;gap:16px;flex-wrap:wrap;z-index:2}nav a{color:white;font-size:13px}main{max-width:1080px;background:white;margin:24px auto;padding:48px}h1{font-size:36px;line-height:1.15}h2{margin-top:60px;font-size:27px;scroll-margin-top:140px}h3{margin-top:36px}h4{margin-top:28px;color:#075f5a}table{border-collapse:collapse;width:100%;font-size:14px;margin:14px 0 22px}th{background:#e7eeeb;text-align:left}th,td{padding:10px 12px;vertical-align:top;border:1px solid #c9d5d1;overflow-wrap:anywhere}td:first-child{font-weight:600;min-width:100px}figure{margin:28px 0}img{max-width:100%;height:auto}figcaption{font-size:13px;color:#486064}.table-wrap{overflow:auto}@media(max-width:650px){main{margin:0;padding:22px}h1{font-size:29px}nav{position:relative}table{font-size:12px}th,td{padding:7px}}@media print{nav{display:none}main{max-width:none;margin:0;padding:0}h2{break-before:page}tr,figure{break-inside:avoid}}'''
    html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kinetix Phase 4 Requirements Draft</title><style>'+css+'</style></head><body><nav aria-label="Chapter sections">'+''.join(nav)+'</nav><main>'+''.join(body)+'</main></body></html>'
    (HERE/'Kinetix_Phase_4_Requirements_Draft.html').write_text(html,encoding='utf-8')

def source_text():
    from zipfile import ZipFile
    from lxml import etree
    with ZipFile(FYP/'references/Kinetix_Revised_Scope_v2.docx') as z:xml=etree.fromstring(z.read('word/document.xml'))
    ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
    found={};module=None
    for para in xml.xpath('//w:body/w:p',namespaces=ns):
        t=''.join(para.xpath('.//w:t/text()',namespaces=ns)).strip()
        m=re.match(r'7\.(\d+)\s+Module',t)
        if m:module=int(m[1])
        m=re.match(r'FE-(\d+)\s+(.*)',t)
        if m and module is not None:found[f'7.{module} FE-{m[1]}']=m[2]
    assert len(found)==70, len(found)
    return found

def traceability():
    feature_text=source_text()
    csv_write('Requirement_Traceability.csv',['Requirement','Module','Title','Statement','Origin','Use cases','Screens','Events','Rules','Scope features'],[
        [r['id'],r['module'],r['title'],r['statement'],r['origin'],'; '.join(r['use_cases']),'; '.join(r['screens']),'; '.join(r['events']),'; '.join(r['rules']),'; '.join(r['sources'])] for r in REQUIREMENTS])
    scope=[]
    for x in U['source_coverage']:
        req=[r for r in REQUIREMENTS if x['source'] in r['sources']]
        linked_ucs=sorted(c for c,sources in UC_SOURCES.items() if x['source'] in sources)
        scope.append([x['source'],feature_text[x['source']],'; '.join(linked_ucs),'; '.join(sorted({s for r in req for s in r['screens']})),'; '.join(sorted({s for r in req for s in r['events']})),'; '.join(r['id'] for r in req)])
    csv_write('Scope_Requirement_Traceability.csv',['Source feature','Source statement','Use cases','Screens','Events','Requirements'],scope)
    fields=[]
    for s in S['screens']:
        for f in s['fields']:
            fields.append([s['id'],f['id'],f['label'],f['type'],f['required'],f['validation'],f'FR-UI-{s["id"][1:]}','; '.join(f'FR-{int(u[3:]):03}' for u in s['use_cases'])])
    csv_write('Field_Requirement_Traceability.csv',['Screen','Field','Label','Type','Conditional required','Validation or visibility','Validation requirement','Feature requirements'],fields)
    csv_write('Event_Response.csv',['Event','Title','Trigger','Conditions','Response','Exception','Rules','Use cases','Requirements'],[
        list(e[:7])+['; '.join(f'UC-{n:02}' for n in e[7]),'; '.join(r['id'] for r in REQUIREMENTS if e[0] in r['events'])] for e in EVENTS])
    csv_write('Use_Case_Requirement_Traceability.csv',['Use case','Title','Requirement IDs'],[[u['id'],u['name'],'; '.join(requirements_for_uc(u['id']))] for u in U['use_cases']])
    rows=[]
    for prefix,data in [('NFR',NFRS),('IF',INTERFACES)]:
        counts={}
        for row in data:
            group=row[0];counts[group]=counts.get(group,0)+1
            rows.append([f'{prefix}-{group}-{counts[group]:02}',row[1],row[2],row[-1]])
    csv_write('Quality_Interface_Traceability.csv',['Requirement','Title','Statement','Business rules'],rows)
    (HERE/'requirements_model.json').write_text(json.dumps({'project':'Kinetix','phase':4,'date':'2026-10-26','functional':REQUIREMENTS,'events':EVENTS,'quality':NFRS,'interfaces':INTERFACES,'ai_registry':AI},indent=2,ensure_ascii=False),encoding='utf-8')

def render_pdf():
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image, PageBreak, KeepTogether
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from PIL import Image as PILImage
    fonts=Path('C:/Windows/Fonts')
    pdfmetrics.registerFont(TTFont('Body',str(fonts/'arial.ttf')))
    pdfmetrics.registerFont(TTFont('BodyBold',str(fonts/'arialbd.ttf')))
    pdfmetrics.registerFontFamily('Body',normal='Body',bold='BodyBold',italic='Body',boldItalic='BodyBold')
    styles={
        'body':ParagraphStyle('body',fontName='Body',fontSize=9,leading=12.5,spaceAfter=8),
        'cell':ParagraphStyle('cell',fontName='Body',fontSize=8.2,leading=11),
        'header':ParagraphStyle('header',fontName='BodyBold',fontSize=8.2,leading=11),
        'caption':ParagraphStyle('caption',fontName='Body',fontSize=8.5,leading=12,spaceAfter=10),
    }
    for level,size in [(1,25),(2,18),(3,13),(4,10.5)]:
        styles[f'h{level}']=ParagraphStyle(f'h{level}',fontName='BodyBold',fontSize=size,leading=size*1.24,spaceBefore=14,spaceAfter=8,keepWithNext=True,textColor=colors.HexColor('#183d40'))
    outfile=REPO/'output/pdf/Kinetix_Phase_4_Requirements_Draft.pdf';outfile.parent.mkdir(parents=True,exist_ok=True)
    class ReviewDocument(SimpleDocTemplate):
        def afterFlowable(self,flowable):
            if isinstance(flowable,Paragraph) and flowable.style.name in ['h2','h3']:
                text=flowable.getPlainText()
                key='heading-'+hashlib.sha256(text.encode()).hexdigest()[:12]
                self.canv.bookmarkPage(key)
                self.canv.addOutlineEntry(text,key,level=0 if flowable.style.name=='h2' else 1,closed=False)
    width=A4[0]-84
    story=[]
    for b in BLOCKS:
        if b[0]=='heading':
            if b[1]==2:story.append(PageBreak())
            story.append(Paragraph(escape(b[2]),styles[f'h{b[1]}']))
        elif b[0]=='paragraph':story.append(Paragraph(escape(b[1]),styles['body']))
        elif b[0]=='image':
            with PILImage.open(ROOT/b[1]) as im:w,h=im.size
            scale=min(width/w,600/h)
            image=Image(str(ROOT/b[1]),width=w*scale,height=h*scale)
            story.append(KeepTogether([image,Paragraph(escape(b[2]),styles['caption'])]))
        else:
            headers,rows,ratios=b[1:]
            ratios=ratios or [1]*len(headers);colwidth=[width*v/sum(ratios) for v in ratios]
            cells=[[Paragraph(escape(v),styles['header']) for v in headers]]+[[Paragraph(escape(v),styles['cell']) for v in row] for row in rows]
            t=Table(cells,colWidths=colwidth,repeatRows=1,hAlign='LEFT')
            t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#e6efec')),('VALIGN',(0,0),(-1,-1),'TOP'),('GRID',(0,0),(-1,-1),.35,colors.HexColor('#bdcbc7')),('LEFTPADDING',(0,0),(-1,-1),7),('RIGHTPADDING',(0,0),(-1,-1),7),('TOPPADDING',(0,0),(-1,-1),6),('BOTTOMPADDING',(0,0),(-1,-1),6)]))
            if len(rows)<=6:
                headings=[]
                while story and isinstance(story[-1],Paragraph) and story[-1].style.name in ['h3','h4']:
                    headings.insert(0,story.pop())
                story.extend([KeepTogether(headings+[t]),Spacer(1,9)])
            else:
                story.extend([t,Spacer(1,9)])
    def footer(canvas,doc):
        canvas.setFont('Body',8);canvas.setFillColor(colors.HexColor('#526361'))
        canvas.drawString(42,27,'Kinetix | Phase 4 requirements review | 26 October 2026')
        canvas.drawRightString(A4[0]-42,27,str(doc.page))
    ReviewDocument(str(outfile),pagesize=A4,leftMargin=42,rightMargin=42,topMargin=38,bottomMargin=42,title='Kinetix Phase 4 Requirements Draft',author='Kinetix Project Team',allowSplitting=1).build(story,onFirstPage=footer,onLaterPages=footer)
    print('PDF',outfile)

def review():
    text=f'''# Kinetix Phase 4 Review

Prepared 26 October 2026

Status: Complete content draft prepared for review. Phase 3 accepted for continuation when the user requested Phase 4. Phase 5 has not begun.

The draft follows Chapter 2 sections 2.1 through 2.8 only. It formalizes the accepted policies and approved use cases and mockups without changing selected numeric defaults. Review behavior, business rules and acceptance targets before final Word assembly.

## Review files

- [Requirements draft](Kinetix_Phase_4_Requirements_Draft.md)
- [Browser reading copy](Kinetix_Phase_4_Requirements_Draft.html)
- [PDF reading copy](output/pdf/Kinetix_Phase_4_Requirements_Draft.pdf)
- [Source feature traceability](phase4/Scope_Requirement_Traceability.csv)
- [Reverse requirement traceability](phase4/Requirement_Traceability.csv)
- [Field requirements](phase4/Field_Requirement_Traceability.csv)
- [Backend event analysis](phase4/Event_Response.csv)
- [Use case traceability](phase4/Use_Case_Requirement_Traceability.csv)
- [Quality and interface traceability](phase4/Quality_Interface_Traceability.csv)

## Coverage

- {len(REQUIREMENTS)} functional requirements, including all 65 use cases and 22 screen validation groups.
- {len(EVENTS)} backend event-response analyses.
- {len(NFRS)} measurable quality requirements and {len(INTERFACES)} external interface requirements.
- All 70 original feature statements, 22 distinct screens, 130 field/control groups, 112 states and 12 AI functions retain traceability.
- Nine approved actor/use-case diagrams appear in the reading copies; complete field/state rules are included. Full mockup artwork remains in the approved Phase 3 pack for insertion during Phase 5.

## Review priorities

1. Check that the requirements preserve the confirmed dual roles, Admin separation, self-application block and one Freelancer per project.
2. Check PRD core and coverage gates; mandatory screening/scoring pending behavior; versioned mutual contract and amendment approval.
3. Check credit grants/reservations/refunds, cap and pending entitlements.
4. Check original QA and reasoned overrides; project-wide holds; atomic normal and Admin allocations; successful-completion award conditions.
5. Check planned quality targets, data limits, privacy, retention and controlled service interfaces.

## Evidence and limits

Verification evidence is recorded in [the artifact report](phase4/Verification_Report.json); PDF layout review is recorded in [QA notes](phase4/QA_Notes.md). These records describe this document package only.

Artifact checks validate the written package, source links, unique identifiers, coverage and selected arithmetic; they are not implementation tests. Interviews, surveys, participants, AI labels/accuracy, performance, security and provider/payment integration remain planned. No credentials, paid calls or external messages were used. The stack is a preserved source baseline, not a claim about newest supported releases.

The report template contains the previously documented damaged embedded images; only its readable Chapter 2 structure is used. Final Word formatting, captions, cross-references and insertion of all mockups belong to Phase 5 after this review.

## Checkpoint

- [x] Populate every required Chapter 2 section.
- [x] Specify feature requirements, backend events, quality targets and interfaces.
- [x] Preserve direct decisions and selected policies, with original QA and financial history.
- [x] Provide forward and reverse source/use-case/screen/field/event traces.
- [ ] User reviews Phase 4 and requests corrections or continuation to Phase 5.
'''
    (HERE/'Kinetix_Phase_4_Review.md').write_text(text,encoding='utf-8')

def build():
    make_content();render_markdown();render_html();traceability();render_pdf();review()
    print(json.dumps({'functional':len(REQUIREMENTS),'events':len(EVENTS),'quality':len(NFRS),'interfaces':len(INTERFACES)}))

if __name__ == '__main__':build()
