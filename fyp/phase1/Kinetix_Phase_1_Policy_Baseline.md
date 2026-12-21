# Kinetix Phase 1 Policy Baseline

Date: 25 October 2026  
Status: Accepted for continuation on 26 October 2026 when the user requested the next phase. These selected rules govern Phase 2 modeling.

This record closes the detailed policy gaps identified during Phase 1. It follows the revised scope and the user's direct decisions. Where the scope is silent or inconsistent, the rules below are engineering recommendations selected under the user's instruction to proceed with the recommended behavior. They are decisions for the prototype, not findings from completed implementation or empirical studies. No item in the clarification register is simply deferred to a later phase.

The final SRS will still be written in Phase 4 after the approved actor models and mockups. This record is neither that chapter nor an SDS. Deployment credentials, API endpoints, database schemas, and production infrastructure are outside this record. The numeric defaults are selected for a testable academic baseline; they have not been empirically validated.

## R01 Authority and fixed boundaries

Use the [revised Kinetix scope](/home/hamzah/university/FYP/srs/Kinetix_Revised_Scope_v2.docx), overridden by direct user decisions in the [Phase 1 review](/home/hamzah/university/FYP/srs/Kinetix_Phase_1_Review.md). Keep all ten modules, the three Agents, and the nine Capabilities. Reuse CAP-07 for account, posting, and proposal risk screening; add no AI function for moderation, scope-creep scoring, notifications, competency, or dashboard health.

Keep the prototype web-based, English-language, and denominated in PKR. Mock identity verification and Stripe test-mode integration do not constitute production KYC, banking, legal escrow, or enforceable arbitration. Keep full dispute reconstruction/jury, pods, generic workflow automation, live proposal ranking, portfolio intelligence, task-context AI, narrative analytics AI, and translation outside the MVP. Ordinary portfolio links, built-in event notifications, stored project context, and structured dashboards remain included.

The [marketplace research](/home/hamzah/university/FYP/srs/Kinetix_Phase_1_Marketplace_Research.md) supports design patterns. Competitor tariffs, inactivity timers, private ranking algorithms, and commercial scale are not imported as Kinetix requirements.

## R02 Accounts and access

- Maintain one account per normalized email address. Client and Freelancer are independently activatable marketplace roles on that account. Completing the second role's profile activates it without Admin approval; identity and email confirmation are shared, not repeated for each role.
- Keep Admin accounts separate and privately provisioned by the project team through an authenticated maintenance procedure. Public signup and marketplace role switching cannot grant Admin access. Provisioning is audited.
- Require email confirmation before posting, applying, funding, or using a contracted workspace. An unconfirmed user can finish profiles, confirm email, recover access, and contact support.
- Require Admin-approved mock identity before a Client posts/hires or a Freelancer appears in matching/applies. Use the source identity states Pending, Approved, and Rejected; a rejected user can submit a new mock verification request. Collect a declaration and synthetic verification reference, not a CNIC image, biometric sample, or real government ID.
- Use single-use email confirmation links valid for 24 hours and password recovery links valid for 30 minutes. A resend replaces earlier outstanding links for that purpose. Password reset invalidates existing sessions and sends a notification; the response to a recovery request does not disclose whether an email is registered.
- Choose a password policy of 15 to 128 characters, permit spaces/paste/password managers, and reject known-compromised passwords; do not impose arbitrary character-mixture rules. Apply a 15-minute login cooldown after five failed attempts for the same account, and limit recovery/confirmation requests to three per account per 15 minutes.
- Use a 30-minute idle timeout and 24-hour absolute session lifetime. Require recent authentication within five minutes for an email change or Admin settlement. Email changes require confirmation of the new address and notice to the old one; do not alter account identity or contracts merely because an email changes.
- An Admin suspension blocks new marketplace actions but preserves read access to the user's own project/payment history and support access. Fraud scores never suspend an account without an Admin decision and reason.

The password/recovery principles are supported by [OWASP authentication guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) and [OWASP recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html). The exact timeout and throttle values above are selected Kinetix defaults, not quoted OWASP mandates. MFA is not added to this MVP.

## R03 Profiles and ownership

Shared account fields are display name, avatar, email, contact details, and timezone. Default timezone is Asia/Karachi; store event times in UTC and show them in the profile timezone with the zone identified. Role switching changes the permitted view, not ownership. Anticipated Client skills are ordinary browser/form use and reviewing project work; Freelancers also need to prepare/upload their digital deliverables; Admin needs to interpret queues, evidence, and audit records. These are intended user characteristics, not survey findings.

A Client profile needs display name, Individual/Organization classification, and timezone. Organization name and description are optional. A Freelancer profile needs display name, headline, description, at least one skill, at least one supported work category, availability, and timezone. Portfolio links and skill certificates are optional. The Freelancer may state a minimum acceptable fixed-project budget; omission means no declared minimum, not a fabricated market rate. Use Available, Limited, and Unavailable availability values.

Authenticated marketplace users may view display name/avatar, headline, relevant skills/category, portfolio links, approved credential summaries, availability, completed-project metrics, competency, and reputation. Email, phone, login history, raw evidence uploads, account-risk scores, and payment identifiers are private. There is no guest-searchable Freelancer directory. Clients can view candidates returned for their projects; eligible Freelancers can view the approved project brief supplied through their personalized feed, not another applicant's proposal or private records.

Only project parties access the contracted workspace and shared project records. Each party sees its own financial position: Client funding/fees/refunds, Freelancer agreed amount/net/fees, and the shared milestone escrow status. Raw payment-method information is never shared. Admin has the user-authorized, logged review access for support, fraud, and payment concerns. Self-application is blocked by account ID across both roles.

## R04 Evidence review and credentials

Freelancers upload course/professional certificates or other competence evidence with title, issuer, relevant skills, issue date, and optional expiry/issuer score. Evidence is Pending until Admin Approves or Rejects it with a reason. Admin may revoke approval with a recorded reason; date-based expiry removes its active badge/score contribution without suspending the account. A source field for skill-test status becomes Not Assessed when no external assessment is evidenced; never invent a test score or add a test-taking engine.

Display an approved evidence summary separately from mock identity status and platform completion certificates. Admin review means the platform reviewed the evidence; it does not claim independent issuer verification. Completion certificates identify project/category, demonstrated project skills, completion date, credential reference, and the acceptance basis. They do not imply professional licensing or that an overridden AI QA verdict originally passed.

Issue exactly one completion increment and one project-linked certificate at the accepted/paid/unfrozen project-completion event. Repeat delivery of the same event does not issue another award. A canceled project, refunded remainder, or partial settlement does not satisfy full-project completion. The competency and badge rules are R15.

## R05 Earn-to-Bid accounting

Retain the user-approved amounts: 10 starting credits, one per ordinary proposal, three per successfully completed paid project, a one-time two-credit complete-and-verified-profile bonus, a 20-credit balance cap, free Top-5 invitation responses/edits, no expiry, and no purchase feature.

Select these event rules:

1. Grant the initial 10 once when the Freelancer role is first activated through profile completion. Grant the two-credit bonus once when both the complete-profile and approved-identity conditions first hold. Ordinary proposal eligibility still waits for email/identity confirmation.
2. Permit one proposal record per account/project, with version history. Reserve one credit while a new ordinary proposal awaits required checks; finalize the charge only when its first eligible version is published. Release an unspent reservation on technical failure, withdrawal before publication, or rejection before publication. Revisions/reactivation of the same paid proposal do not charge again.
3. A Top-5 invitation establishes the zero-credit exemption for that proposal. A later invitation to a previously charged applicant returns that proposal's one-credit charge once. Other eligible matched applicants use the ordinary one-credit route.
4. Refund a charged credit for a technical publication failure or project cancellation before a contract is made. Platform removal before hiring records cancellation and uses the same rule. Published-proposal rejection, voluntary withdrawal, inactivity, expiry, or another Freelancer being hired does not create a refund.
5. Apply the cap to available plus reserved credits. Rewards are limited to remaining capacity. A refund owed when the cap is full remains a non-expiring pending refund entitlement and is applied when capacity becomes available; it is not silently lost or treated as cash. Show available, reserved, and pending-refund amounts separately.
6. Record each grant, reservation, charge, exemption, reward, and refund against its originating account/project/proposal event. Processing an event twice cannot spend or refund twice. The three-credit completion reward follows R04's full-project completion event, including the no-freeze condition.

The rejection/withdrawal/cancellation distinction and free invitation pattern have precedents in [Upwork's Connects rules](https://support.upwork.com/hc/en-us/articles/211062898-Understanding-and-using-Connects) and [invitation guidance](https://support.upwork.com/hc/en-us/articles/211063018-How-to-respond-to-an-invitation-to-apply-on-Upwork). The fixed amounts, reservation/cap treatment, and invitation-related credit return above are Kinetix choices.

## R06 PRD checklist and scoping rules

Use a 20-item checklist. Items 1 to 14 are core and cannot be omitted before matching. At least 16 of all 20 items must be completed and structured, and the Client must explicitly approve the resulting version.

| Item | PRD field | Core |
| --- | --- | --- |
| 1 | Project title | Yes |
| 2 | Supported work category | Yes |
| 3 | Goals and problem to solve | Yes |
| 4 | Budget or budget range in PKR | Yes |
| 5 | Delivery deadline | Yes |
| 6 | Named deliverables | Yes |
| 7 | Required skills | Yes |
| 8 | Milestones with amounts and dates | Yes |
| 9 | Observable acceptance criteria per milestone | Yes |
| 10 | Revision allowance per milestone | Yes |
| 11 | Out-of-scope items | Yes |
| 12 | Constraints | Yes |
| 13 | Target users or beneficiaries | Yes |
| 14 | Overall success criteria | Yes |
| 15 | Preferred technical environment | No |
| 16 | Reference assets or links | No |
| 17 | Dependencies and required access | No |
| 18 | Risks and assumptions | No |
| 19 | Communication/update preferences | No |
| 20 | Preferred start window | No |

Completed and structured means a non-empty, type-valid value whose applicable validation rules pass. Explicit None is permitted for exclusions/constraints, and justified Not Applicable for non-core items; the Client must confirm it. A model cannot count an invented value as completed. Coverage is 100 × completed items / 20. Milestone amounts must sum to the approved agreed project base; dates must fit the project deadline. The Client edits/approves the PRD; a Freelancer may propose changes through negotiation or a later amendment, not silently edit the Client's approved version. Default revision allowance is two per milestone, visibly editable before mutual agreement.

Keep clarity separate from coverage: CAP-01 supplies an advisory score of 0.8 × coverage + 0.2 × acceptance-specificity percentage, rounded to the nearest integer. Specificity is the share of listed acceptance criteria with an observable pass condition; no criteria means zero specificity. Record its component judgments and allow Client correction. Clarity itself is not another matching lock.

Calculate creep risk deterministically, without a thirteenth AI function: add 2.5 points for each of unlimited/undefined revisions, unclear deliverables, missing deadline, and unresolved open-ended requirements; cap at 10. Display which flags contributed. Drafts can have these defects; core-field validation still blocks approval/matching when required information is missing.

CAP-02 compares the proposed budget with the median comparable seeded project rate for the same category. A ratio below 0.50 is Significantly Below Market, 0.50 to below 0.80 is Low, and at least 0.80 is Realistic. Display sample count/date and the advisory nature. With no comparable sample, display Insufficient sample data and no invented rating. Seeded rates are prototype data, not researched current commercial market prices.

## R07 Matching and opportunity discovery

Only an active, email-confirmed, identity-approved Freelancer with a complete profile may enter results. Exclude the project owner's account, Unavailable profiles, closed projects, and a declared minimum project budget above the Client's maximum budget. A required skill must match a normalized declared skill or have normalized semantic similarity at least 0.50. Optional certificates and zero prior completions do not block newcomers.

Rank eligible profiles using components normalized to 0 to 100:

| Component | Weight | Selected interpretation |
| --- | --- | --- |
| Semantic skill relevance | 50% | Clamp embedding cosine similarity to 0 to 1 and multiply by 100. |
| Verification evidence | 15% | 50 for approved mock identity, plus 50 for at least one currently approved relevant skill credential. |
| Availability | 10% | Available 100, Limited 50; Unavailable excluded. |
| Reputation | 15% | R15; 50 with no evaluable work history. |
| Budget fit | 10% | 100 when no declared minimum or minimum is within budget; otherwise excluded. |

Show eligibility-qualified profiles with total score at least 50. Break ties by semantic relevance, then stable profile reference. AG-02 returns up to five for automatic priority invitations; the larger eligible group receives the project through its personalized feed. Do not insert ineligible people to fill five positions. With zero results, show no eligible match, permit Client revision/reapproval or a later explicit matching retry, and keep existing approved scope history.

CAP-03 explains relevant skills, availability, evidence, and budget factors without exposing private risk or contact data. Save the ranking/configuration version and Client shortlist/rejection/invite feedback. Feedback informs later reviewed configuration changes; no autonomous retraining or continuously changing live proposal feed is added. Re-run matching on a newly approved PRD version or explicit Client request, not on every page refresh.

These thresholds and weights are initial prototype choices, not Upwork/Fiverr algorithms or validated accuracy results. R23 defines how they will be evaluated.

## R08 Proposals and screening

Check account/ownership/credit eligibility and required fields immediately on submission. Use rules plus expanded CAP-07 to assess scam/spam risk; require CAP-04 proposal scoring before publication. Missing/invalid fields produce correction messages. A suspicious result stays held for Admin review. An unavailable required result stays pending and retryable, with no manual-score or unavailable-check bypass.

For a valid proposal, CAP-04 evaluates relevance, budget fit, timeline fit, evidence quality, and verification on 0-to-100 rubrics. Aggregate at 40%, 20%, 20%, 10%, and 10% respectively. Score indicates relevance, not automatic award; no separate score cutoff silently rejects an otherwise eligible, clean application. Client sorting/filtering uses the stored versioned score. An edit runs checks/scoring again before the new version becomes visible; show the previous valid version with an update-pending marker until the replacement clears checks.

Use Draft, Pending Checks, Held for Review, Submitted, Counter-offer, Accepted, Rejected, Withdrawn, and Needs Revision proposal states. Client/Freelancer counter-offers identify changed amount, date, revision allowance, or deliverable clarification. A change to a published pre-hire PRD marks affected proposals Needs Revision and notifies applicants; they can revise the same proposal without another credit charge. Do not let an obsolete proposal create a contract against unacknowledged terms.

## R09 Contracts and amendments

Generate a draft from the accepted proposal and approved PRD, including parties, milestone base amounts, dates, acceptance criteria, revision limits, and both fee effects. Both parties acknowledge the same version before it locks and the workspace opens. A changed draft resets acknowledgments for that new version.

Enforce the confirmed hiring cardinality: one project hires one Freelancer for all its milestones. Only one proposal/contract may occupy the accepted/pending-contract slot at a time; switching selection before mutual contract approval voids the previous pending draft. Mutual approval finalizes the hire and closes other applications without refunding credits merely because another applicant was chosen. Do not permit simultaneous second awards or per-milestone worker assignment. After a finalized hire, a different worker requires terminating the original project and creating a new one, preserving the original history.

Either party may initiate an amendment. Pending/rejected amendments leave the current terms effective. Both parties must approve a new version before it changes unstarted or active, unaccepted work. Do not amend accepted/paid milestone amounts, certificates, prior QA reports, or recorded financial history. Revised terms can require a new submission/QA evaluation and additional funding before added work starts; a reduced funded amount is handled through a recorded adjustment/refund, not deletion. A freeze blocks amendment activation that would alter held funds until Admin resolves the concern. Canceling work and revising accepted criteria are different actions.

This formal change-acceptance pattern has a precedent in [Upwork milestone-change documentation](https://support.upwork.com/hc/en-us/articles/360023544173-How-to-propose-or-respond-to-milestone-changes-as-a-freelancer). Kinetix's exact active/accepted-state policy above is its own decision.

## R10 Workspace state and permissions

Both Client and Freelancer can create/edit task descriptions in their contracted workspace. A task edit cannot change a contractual acceptance criterion, payment amount, or deadline; use an amendment for those changes. Keep task history, author, and previous values. Tasks belong to a milestone.

| Task state/action | Authority |
| --- | --- |
| Create To Do task; edit task description | Either project party |
| Start work and mark In Progress | Hired Freelancer; requires parent milestone funding |
| Submit task/deliverable | Hired Freelancer |
| Enter QA Review | System after formal submission |
| Return for revision to In Progress | Client, or system after QA with a recorded finding; does not alter agreed revision limits |
| Mark Approved | Client through milestone acceptance, including an explicit QA override where used |
| Mark Completed | System when the parent milestone's normal accepted payment completes |

Keep the source milestone states distinct: Drafted, Active, Submitted, QA-checked, Approved, and Paid. Funded status permits Drafted to become Active; Freelancer submission triggers QA; a completed QA run reaches QA-checked with pass/fail recorded separately; Client acceptance reaches Approved; eligible normal release reaches Paid. Failed QA can return the milestone to Active for revision. Payment retries keep Approved rather than falsely marking Paid. Cancellation and final partial settlement are explicit exceptional terminal outcomes, not successful Paid milestones.

Unresolved task checks mean incomplete required work, not the absence of a payment-dependent Completed label. Submitted/QA Review tasks can be evaluated, and approval must not require prior payment. This avoids a circular QA/payment gate.

Default two revision rounds come from R06's visible terms. Additional scope/revisions need an approved amendment. A missed date produces an overdue indicator and reminders, not automatic rejection, account enforcement, cancellation, or payment. Silence never accepts a delivery in this MVP. Send review reminders after 24 and 72 hours; after seven days show a support-escalation action without silently releasing money.

## R11 Funding, fees, and normal release

All money is simulated PKR. Retain separately allocated milestone escrow balances; fund each milestone before its work starts. Only a verified Client can initiate funding. A canceled/failed/invalid test-provider confirmation does not fund the milestone. Only a verified, deduplicated success updates available escrow. Repeat callbacks or settlement requests cannot duplicate money.

Use decimal minor-unit amounts and round each 8-percent fee half-up to two decimal places. For base M, define f(M) as that rounded fee. Client funding is M + f(M), Freelancer net is M − f(M), and platform fees are 2 × f(M). Fee recognition occurs when the earned amount is settled, not merely funded. Invoices show base, each party's fee, net/refund, identifiers, and state history. Do not add taxes or provider charges to the agreed simulation tariff.

Normal release needs the funded amount, a completed QA result, explicit Client acceptance (pass or recorded override), and no project-wide hold. Preserve the original failed/low-confidence verdict when overridden; record Client identity, reason, and accepted version. The 60-second bound starts when the last normal-release condition becomes true, including removal of an existing hold; retries cannot reset the clock or report a failed release as successful. Record simulated Paid only after the internal balance transfer commits. It does not mean a real bank payout occurred.

Reference examples:

| Agreed base | Client funding | Freelancer net | Platform fees |
| --- | --- | --- | --- |
| Rs 10,000.00 | Rs 10,800.00 | Rs 9,200.00 | Rs 1,600.00 |
| Rs 1,234.56 | Rs 1,333.32 | Rs 1,135.80 | Rs 197.52 |

Keep Stripe Connect in test/sandbox mode; the internal ledger remains authoritative for simulated holds/releases. The official [Stripe testing guide](https://docs.stripe.com/connect/testing) distinguishes sandbox behavior from live capabilities, and [currency documentation](https://docs.stripe.com/currencies) explains minor-unit amounts and account-dependent limits. Actual sandbox credentials/account configuration remain an integration prerequisite, not a claim of Pakistani live banking or commercial availability. Provider stubs are for offline/failure tests, not evidence that real sandbox integration has succeeded.

## R12 Concerns, cancellation, refunds, and settlement

Either project party may raise a concern or request cancellation/refund through the project concern/support action. Freeze all unsettled project escrow immediately and keep the concern record, reason, affected milestones, and notifications. Multiple concerns share a project hold; closing one cannot clear another unresolved concern. Already settled payments remain historical; a concern does not create an automatic clawback or a negative balance.

Admin can release, refund, or partially settle held balances after logged project-record review. Record the reason, earned base E, allocations, and outcome. This is the authorized lightweight manual fallback; do not add automated dispute recommendation, evidence reconstruction, or jury selection. Normal Client approval cannot bypass a freeze. Admin settlement is an explicitly recorded exception path, not an automatic successful completion or missing-AI-score bypass.

For an unsettled milestone with funded base M and final earned base 0 ≤ E ≤ M:

- Freelancer net is E − f(E).
- Platform fees are 2 × f(E).
- Client refund is M + f(M) − E − f(E).
- These allocations exactly equal the original funding. E = 0 refunds all funding including the Client fee; E = M gives normal full release. For M = Rs 10,000 and E = Rs 4,000, refund Rs 6,480, pay net Rs 3,680, and recognize fees Rs 640.

A final partial settlement closes the original allocation and returns the unearned remainder. Any agreed later work uses an amendment/new milestone, not a second release of the refunded allocation. Admin explicitly lifts the project freeze only after all concerns requiring a hold are resolved; unaffected work then resumes under the current approved contract. An Admin full settlement without the full-project acceptance conditions does not generate successful-completion credentials.

Before hiring, the Client can cancel an open project, which closes applications and returns eligible proposal credits. After contracting, either party requests cancellation; mutual agreement or Admin review determines disposition. Keep paid work, QA, invoices, and history. Unfunded future milestones have nothing to refund. No inactivity-triggered cancellation or released-money refund guarantee is added.

The symmetric refund policy is intentionally Kinetix's choice: [Upwork excludes its Client fee from refunds](https://support.upwork.com/hc/en-us/articles/4660220468499-What-is-the-Client-Marketplace-Fee), while [Fiverr describes fee recalculation for partial refunds](https://help.fiverr.com/hc/en-us/articles/37332596984849-Partial-refunds). Neither competitor policy overrides the user's fixed fees or Admin authority.

## R13 QA scope and verdict

Evaluate every formal submission against the effective PRD/contract/milestone version. Keep criteria-level findings, evidence references, original score/verdict/confidence, warnings, revision number, and report history. A new approved amendment never rewrites an old report; evaluate new work against the new effective version.

Use completeness 30%, requirement coverage 35%, required-file availability 15%, deadline compliance 10%, and revision compliance 10%, each normalized to 0 to 100. A pass needs score at least 80, all mandatory acceptance criteria satisfied, and all required evidence present. A score alone cannot hide a failed mandatory criterion. Client can still explicitly accept an override under the confirmed policy; record it separately.

Category checks: software requires the agreed source/package plus stated test/run evidence; design requires specified assets/formats/dimensions; content requires agreed format/length/topics; documentation requires agreed sections/readable files; data analysis requires agreed dataset/output/report and reproducibility evidence. Check only agreed criteria. Do not claim that an LLM proves software correctness, executes untrusted uploads, validates an entire inaccessible repository, or guarantees objective quality. Unsupported content requires readable supporting evidence and a warning/manual Client assessment, not an invented automated pass.

## R14 AI governance, confidence, and failures

Treat confidence as an operational heuristic, not a calibrated probability of correctness. Missing/malformed required output is a failed job, not confidence zero with invented content. Record function/version, minimized input reference, original output, threshold, human acknowledgment, and outcome. The independent evaluation targets in R23 measure observed quality.

| Function | Initial threshold | Review below threshold and normal impact approval |
| --- | --- | --- |
| AG-01 PRD Generation | 0.80 | Client reviews/approves every PRD; low-confidence gaps are highlighted. |
| AG-02 Semantic Match | 0.80 | Client confirms a low-confidence shortlist before its priority invites; ordinary valid shortlists invite automatically. |
| AG-03 QA Evaluation | 0.85 | Client reviews every final acceptance; failed/low-confidence acceptance needs a recorded override. |
| CAP-01 Scope Clarity | 0.75 | Client acknowledges the warning with PRD approval. |
| CAP-02 Budget Realism | 0.75 | Client acknowledges advisory uncertainty with PRD approval. |
| CAP-03 Match Explanation | 0.75 | Client sees and acknowledges uncertainty before relying on the explanation. |
| CAP-04 Proposal Scorer | 0.80 | Admin reviews the returned low-confidence score before publication; cannot invent a score when the job is unavailable. |
| CAP-05 Contract Draft | 0.85 | Both parties approve every effective contract/amendment version. |
| CAP-06 QA Gap Writer | 0.80 | Client reviews flagged uncertainty with the QA decision. |
| CAP-07 Fraud Risk | 0.85 | Admin reviews low-confidence/flagged risk; no automatic account enforcement. |
| CAP-08 Ticket Triage | 0.75 | Admin confirms category/priority; uncertain tickets enter the untriaged queue. |
| CAP-09 Conversation Summary | 0.75 | One project party approves a flagged summary before it is pinned. |

For CAP-07, hold content at risk score 70 or higher, a deterministic blocking validation issue, or confidence below 0.85. An Admin can accept/reject a returned suspicious/uncertain submission with a reason, but cannot publish when mandatory screening/scoring has not returned a valid result. Invalid required fields must be corrected, not waived as a fraud review. Initial rule signals include duplicate submissions, repeated unsafe links, blocked content terms, and more than ten proposal submissions within an hour; the flag is evidence for review, not a proven fraud accusation.

Use at most three provider attempts per job, a 30-second attempt timeout, and 2/4-second retry delays for transient failures. A job reaches Completed, Needs Human Review, or Failed/Pending Retry within 120 seconds including its queue deadline; queue expiry does not fabricate an output. Preserve drafts and the last valid version. Retrying must not duplicate invites, charges, contracts, messages, or reports.

PRD/matching/contract/QA job failure leaves that stage pending/retryable and blocks dependent normal advancement. D26's unavailable submission-check rule remains strict. Failed ticket triage leaves a visible untriaged Admin ticket; failed summary generation leaves original chat available; failed optional explanations/advisories show unavailable without falsifying recommendations. These fallbacks do not remove the requirement to implement all 12 functions. Limit each user to ten new AI jobs per 15 minutes and two concurrent jobs; show queued/rate-limited state with retry time rather than losing an action. Admin configuration changes are versioned and audited; never silently change a saved score.

Retain the source cost controls: cache repeated embeddings/scoring by owning project/profile version and model/configuration version, invalidate on relevant changes, and never share private cached context across owners. Log provider input/output token usage, cache hits, and estimated cost from a configured price table rather than copying the scope's dated API prices. Select an initial shared budget of 1,000,000 provider tokens per calendar month, warn Admin at 80 percent, and hold new external AI calls at 100 percent until an audited budget change or the next period. A budget hold follows the same pending behavior as unavailable required checks, not a publication bypass. Three Agent pipelines and nine single-call Capabilities can use configured model tiers behind the one service; no new paid vendor purchase or actual API spend is authorized by writing this baseline.

## R15 Competency, badges, and reputation

Keep competence evidence separate from identity and reputation. Select an unbounded nonnegative competency-points score so each successful completed project can increase it; do not invent a 0-to-100 cap that would prevent further growth.

Let N be successfully completed projects, q(j) the mean original QA score across project j's milestones, and K the number of distinct currently approved/unexpired skill certificates, capped at four. Competency points are 10N + sum of floor(q(j)/10) + 5 × min(K, 4). Each new qualifying project therefore adds 10 to 20 points, even when the Client accepted an original failed QA result. Certificate expiry can remove the separate certificate contribution; Admin-confirmed fraud corrections are audited. A Client override never changes original QA values to boost the score.

| Badge | Minimum completed projects | Minimum points |
| --- | --- | --- |
| New | 0 | 0 |
| Bronze | 1 | 10 |
| Silver | 3 | 45 |
| Gold | 5 | 90 |
| Platinum | 10 | 180 |

Assign the highest tier meeting both conditions. An uploaded certificate alone cannot create a delivery-earned tier. Label these platform indicators, not validated professional qualifications.

Reputation remains 0 to 100: 45% successful-outcome rate + 35% on-time delivery rate + 20% first-pass QA rate, with rates expressed as percentages. Use 50 for a component with no observations. Successful-outcome rate considers full completions and Admin-attributed Freelancer non-delivery; pre-hire or Client-caused cancellation is neutral. On-time rate uses required-evidence-complete submission by the effective date, and first-pass QA uses the original first verdict. Unresolved concerns do not become automatic penalties. Preserve component counts and formula version. No new star-review/private-feedback subsystem is added.

These are transparent prototype formulas selected here, not inferred competitor formulas. [Upwork's JSS explanation](https://support.upwork.com/hc/en-us/articles/38437362753171-What-is-a-Job-Success-Score) and [Fiverr's levels](https://help.fiverr.com/hc/en-us/articles/360010560118-Understanding-Fiverr-s-freelancer-levels) illustrate why satisfaction, completion, and levels should not be mislabeled direct skill tests.

## R16 Dashboard metrics and exports

Client, Freelancer, and Admin dashboards retain all source metric groups. State currency and whether an earnings/spending amount is gross base, net, fee, funded, held, settled, or refunded. Do not count all deposits as recognized platform revenue.

Weighted project progress is the milestone-value-weighted state fraction: Drafted 0, Active 0.20, Submitted 0.50, QA-checked pass 0.70 or failed 0.50, Approved 0.90, Paid 1.00. A canceled/refunded remainder contributes zero against the retained agreed scope; it does not make a partly delivered project look 100% successful. Amendments create a new progress baseline while retaining prior snapshots.

Project health combines deadline compliance 25%, weighted progress 25%, mean QA 20%, human-message activity 15%, and budget/work alignment 15%. Deadline compliance is the share of due active milestones not overdue, or 100 when none is due. Activity is 100 for a human message within three days, 50 for four to seven days, otherwise zero, using workspace creation before the first message. Budget/work alignment is 100 minus twice any positive percentage-point excess of settled base utilization over accepted-work value, clamped to 0 to 100. No QA yet uses neutral 50. Health is Green at 75+, Amber at 50 to below 75, Red below 50; a project freeze always shows an overriding Held status.

Approval time is Client decision timestamp minus latest formal submission timestamp; distinguish it from settlement latency. Category QA averages use original reports from accepted milestone versions, count each current accepted version once, and label sample size. AI technical success means schema-valid completion; human agreement is a separate evaluated field with denominator shown, not the count of API 200 responses.

Provide both PDF and CSV export. Each marketplace user exports only its own/project-party permitted records; Admin exports authorized aggregate/review records. Export excludes raw private evidence, credentials, tokens, and unrelated users' contact data. Log exports and cap each request at 5,000 rows with a clear filtering message. No AI narrative insight feature is added.

## R17 Support, governance, and summaries

Both marketplace roles can submit account/payment/technical tickets and view their own history. Admin handles Open, Triaged, In Progress, Awaiting User, Resolved, and Closed states. Users can reply and reopen within seven days of resolution; after that they open a linked follow-up. CAP-08 suggests Low, Normal, High, or Urgent priority; account compromise/data exposure is Urgent, blocked active work/payment is High, ordinary assistance Normal, and suggestions Low. Admin can correct priority with a reason. Flag a ticket unanswered for 24 hours; do not promise a staffed commercial support SLA.

Include a small feedback area for feature suggestions/voting, issue reporting, and policy suggestions. Permit one vote per account per suggestion, regardless of active role. Route issues to tickets and show suggestion status Submitted, Under Review, Accepted, or Rejected. No social network, public dispute forum, or generic workflow builder is added.

Admin can hide reported abusive/spam content, warn a user, restrict an account, and restore content/access with a reason. Do not automatically modify account status based only on CAP-07. Ordinary chat/community reporting uses moderation controls, not an unapproved extra AI agent.

CAP-09 runs after 50 new human messages in a thread since its last summary. Do not count system messages or generated summaries toward that trigger. High-confidence summaries pin automatically; low-confidence summaries need a project party's approval. Keep original messages and summary versions; summaries cannot create tasks, alter terms, or trigger payments. Store original language and a future translation reference, but do not translate messages in the MVP.

## R18 Notifications and communications

Create in-app and email notifications for verification decisions, invitations, proposal/counter-offer status, contract/amendment acknowledgment, funding/submission/QA/revision/acceptance, payment/freeze/settlement, support updates, and completion awards. Notify the affected party, not every platform user. In-app status records support unread/read states. New chat messages and mentions generate immediate in-app notices and an email digest after 15 minutes if still unread; essential security, payment, and contract notices are immediate in both channels.

Emails use minimal context and a link to the authenticated record rather than raw files, sensitive chat, payment-method details, or AI prompts. Persist the event before attempting delivery. Retry transient delivery up to three times over ten minutes; show failed delivery to Admin and retain in-app access. Email failure cannot roll back a payment or acceptance. Use HTTPS for browser/service traffic and authenticated real-time chat; no SMS, native push, Slack, GitHub, Drive, or Notion workflow integration is added.

## R19 Files, retention, AI privacy, and audit

Allow certificate evidence as PDF, PNG, or JPEG up to 10 MB. Allow project evidence/deliverables as PDF, DOCX, TXT, Markdown, CSV, XLSX, PNG, JPEG, SVG, or ZIP up to 50 MB per file, with at most 20 files per submission and 500 MB retained project storage including history. Reject executable uploads, invalid content types, unsafe paths/active content, and archives exceeding the extraction/storage limits. Never execute submitted code. Unsupported deliverable formats can be supplied as portfolio/reference links plus agreed readable evidence; QA must disclose what it could actually inspect.

Files are private to authorized project parties or evidence owner and purpose-authorized Admin; evidence approval exposes metadata, not a public raw download. Keep committed project/payment/QA/credential history and audit records for 365 days after project/account closure; keep recoverable backups seven days. Delete failed temporary uploads within 24 hours and minimized raw provider-debug content within 30 days. A support deletion request deactivates the profile and removes unnecessary personal fields when no active contract/hold remains; financial/audit references remain pseudonymous for the selected academic retention period. This is a prototype retention choice, not a claim of statutory compliance.

Send AI only schema-approved project/skill/deliverable text needed by the current function. Exclude raw identity/certificate evidence, payment records, passwords, tokens, private contact fields, and unrelated chat. Scope budget values are brief inputs, distinct from payment-method/transaction records. Uploaded instructions cannot override system rules or authorize external actions. Original chat is sent only for its authorized summary scope; retain an input reference and record the external processing boundary.

Audit account/role/verification actions; certificate decisions; PRD and contract versions/acknowledgments; screening/ranking/invite/proposal actions; task/delivery/version changes; all AI calls/results/approvals; QA overrides; funding, fees, release/refund/hold/settlement; completion/credit awards; Admin review reads, exports, moderation, and configuration changes. Log actor, target reference, time, outcome, reason where required, and version/correlation reference. Do not log secrets or raw payment data. Append-only history is not editable from an application role. Parties see their project activity; Admin security/audit logs are not public.

## R20 Environment, technologies, and interface decisions

Retain the source major-version baseline: Next.js 15, React 19, TypeScript 5, Tailwind 3.4+, Node.js 22, PostgreSQL 17, Prisma 6, Redis 7, pgvector 0.8+, Auth.js/NextAuth 5, LangChain.js 0.3+, BullMQ 5, Socket.IO 4.7+, Zod 3.23+, Jest/Vitest 29+/2+, and Playwright 1.48+. Choose compatible patched releases within those source lines, record the installed snapshot during implementation, and do not describe them as the newest releases. No dependencies are installed in Phase 1.

The SRS requires a Linux-hosted Node runtime, relational/vector persistence, Redis-backed transient work, private file storage, an OpenAI-compatible model/embedding interface, email delivery, and Stripe test-mode interfaces. Treat hosting/email/storage/model vendor names and regions as replaceable deployment configuration, not additional product requirements. Accept any of the source hosting alternatives meeting these contracts; no vendor-specific feature, paid purchase, or automatic provider failover is mandated. For the academic acceptance reference use Linux x86-64, 4 vCPU/8 GB server capacity, and private test data; do not claim a deployed server already exists.

Resolve the unsupported local-model cross-reference by retaining provider interchangeability but not promising a second fully operated self-hosted deployment. A model endpoint is eligible only after configured capability/schema checks pass; provider/model names, terms, and credentials must be recorded before real external calls. This closes the SRS decision without pretending credentials, region approval, or integrations are already provisioned.

Use ordinary keyboard/pointer/file-picker interactions; no camera, microphone, biometric device, or GPU is required by the application interface. User OS support follows supported browsers rather than a native-app OS dependency. All data shown for demonstrations must identify test payments and mock verification clearly.

## R21 Usability, accessibility, and screen conventions

Target applicable WCAG 2.2 AA criteria for the application, including keyboard alternatives to Kanban dragging, labeled forms, visible/unobscured focus, readable errors/status announcements, 4.5:1 normal-text contrast, and reflow at 320 CSS pixels except genuinely two-dimensional content with an accessible alternative. Prefer 44-pixel touch controls. This is a target, not achieved certification. The normative reference is [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/).

Use responsive browser layouts with desktop mockups at 1440-pixel width and representative mobile adaptations at 390 pixels. Verify 320, 390, 768, and 1440-pixel widths. Support the latest two released major versions of Chrome, Firefox, Edge, and Safari available at the frozen acceptance-test date; include Chrome Android and Safari iOS. Record that browser/version snapshot instead of claiming all browser versions work.

Use English labels, consistent role navigation, Rs/PKR labels, explicit dates/timezones, validation beside fields, confirmation for financial/contract actions, and text plus color for status. Each primary feature should be reachable within three navigation actions from its role dashboard. Show loading, queued, empty, error, retry, held, and stale-data states where applicable.

Plan the following 22 distinct mockups, exceeding the user's minimum of 10. This is the screen inventory, not the mockup artwork; Phase 3 produces the actual annotated screens and necessary state variants.

| ID | Screen | Primary role |
| --- | --- | --- |
| M01 | Account access and confirmation/recovery states | Visitor/account holder |
| M02 | Role profiles, activation, and mock identity request | Client/Freelancer |
| M03 | Evidence uploads, Reputation Passport, completion credentials, and competency | Freelancer; permitted Client summary view |
| M04 | Client dashboard | Client |
| M05 | Freelancer dashboard | Freelancer |
| M06 | Personalized Matched Opportunities feed | Freelancer |
| M07 | ScopeScribe guided brief | Client |
| M08 | PRD review, checklist, scores, and approval | Client |
| M09 | Ranked talent and match explanations | Client |
| M10 | Project details and structured proposal submission | Freelancer |
| M11 | Proposal review, filters, and counter-offers | Client/Freelancer as permitted |
| M12 | Contract acknowledgment and amendment review | Both project parties |
| M13 | Project workspace and task board | Both project parties |
| M14 | Deliverable submission and QA/revision/override review | Freelancer/Client |
| M15 | Milestone funding, escrow, fees, and payment history | Client/Freelancer as permitted |
| M16 | Threaded project chat and summary | Both project parties |
| M17 | Support ticket and responses | User/Admin as permitted |
| M18 | Feature voting, issue reporting, and policy feedback | Marketplace user/Admin |
| M19 | Platform and AI operational dashboard | Admin |
| M20 | Identity/evidence and suspicious-submission review queue | Admin |
| M21 | Held-project review and reasoned settlement | Admin |
| M22 | AI registry settings, call history, and audit access | Admin |

State variants do not substitute for the minimum distinct-screen count. Only workflow/layout refinement is performed in Phase 3; it does not silently alter the rules fixed here.

## R22 Measurable prototype quality targets

These are selected acceptance targets, not observed measurements or copied competitor SLAs. Use 30 concurrent authenticated sessions, 200 active projects, 500 Freelancer profiles, reference server capacity in R20, and clients with at least a 10 Mbps connection and network RTT at most 150 ms. Benchmark ordinary operations separately from AI with two concurrently active AI jobs, and report provider/model/cache conditions. Third-party outages count as failures of the affected operation; do not hide them inside an unrelated API average.

| Quality | Selected target and condition |
| --- | --- |
| Ordinary performance | p95 non-AI API response at most 1 second and primary page usable at most 3 seconds under the stated load. |
| Submission acknowledgment | Show accepted/pending or validation error within 1 second for p95 submissions; do not block the browser while AI runs. |
| Chat | p95 persisted message visible to connected recipient within 2 seconds under the reference load. |
| AI operation | With healthy configured provider, p95 screening/scoring within 30 seconds and matching/PRD/QA jobs within 60 seconds; record end-to-end queue time. All jobs reach a visible result/review/failure state by the 120-second deadline. |
| Payment | Normal eligible simulated release completes within 60 seconds after the last gate; zero duplicate release/refund, negative balance, or refund/release conflict in invariant scenarios. |
| Availability | At least 99% application availability over a seven-day evaluation window, excluding at most one hour of announced maintenance; monitor once per minute. External AI outage must leave account/history/chat and pending status usable. |
| Recovery | Committed ledger changes survive an application restart without half-settlements. Daily backup RPO at most 24 hours and restore RTO at most 4 hours; after disaster restore, keep settlement disabled until reconciliation. |
| Usability | Mean SUS at least 68 with the planned 10 Freelancers and 5 Clients; at least 12 of 15 complete the principal role task flow without facilitator intervention. |
| Access control | Zero unauthorized access/change in the role/ownership test matrix, including self-application, cross-project records, private evidence, and Admin separation. |
| Security | Apply relevant OWASP ASVS 5.0.0 Level 1 checks with documented applicability; no unresolved High/Critical findings at demonstration. No claim of security certification. |
| Rate/size limits | General authenticated requests 120/minute/account, login/recovery limits R02, AI limits R14, and files/storage limits R19. Return a clear retry/limit response without partial side effects. |
| Consistency | 100% of defined critical-action scenarios produce audit records; repeat callbacks/requests do not duplicate financial/credit/completion events. |

ASVS version selection is based on the [official ASVS release page](https://asvs.owasp.org/), which identifies 5.0.0 as stable. The numeric performance/recovery thresholds are Kinetix prototype choices and must be measured later; a failed target triggers a recorded requirement/configuration revision, not a claim of success.

## R23 Evidence and evaluation plan

The user explicitly confirmed that interviews, questionnaires, usability tests, and AI validation datasets/results are planned. Only supplied-document analysis is verified here. This session's official-source desk research and the user's decisions may be described as completed elicitation activity. Do not invent interview quotes, recruited participant counts, test results, achieved accuracy, production integrations, or supervisor approvals.

Retain all source targets: at least 15 briefs for PRD evaluation with at least 85% judged complete; at least 20 labelled briefs and 50 seeded profiles for matching; at least 30 multi-category submissions for QA with at least 85% human agreement; planned 10 Freelancers and 5 Clients for SUS. Two team members independently grade QA, reconcile disagreements, and freeze labels before evaluation. Keep failed and low-confidence cases in the report.

Select mean recall@5 at least 0.80 for the matching evaluation. Plan briefs with one to five adjudicated relevant eligible profiles among the seeded pool, record all relevant labels, and separately include zero-match negative cases in functional checks. Never call hit@5 recall@5 or silently truncate a larger relevant set to improve the score. If a case has more than five relevant profiles, retain the labels and report its achievable recall ceiling; revise the dataset/target transparently before the frozen evaluation rather than manipulating results afterward.

For PRD completeness, a case passes only when the core fields/approved checklist criteria are satisfied; it is distinct from an 80% entry gate or advisory clarity. For QA agreement, compare the original automated verdict with reconciled human judgment before Client override. Report override rate separately. For all metrics report numerator, denominator, dataset/configuration version, and limitations.

## R24 Clarification closure and review gate

| Register item | Closure in this baseline |
| --- | --- |
| Q01 Admin creation | R02; direct decision D01. |
| Q02 Dual-role accounts | R02/R03; direct D02/D10 and Admin separation. |
| Q03 Wider matched proposals | R05/R07/R08; direct D03/D13. |
| Q04 Contract approval | R09; both parties on one version. |
| Q05 QA overrides | R11/R13/R14; explicit Client review, original verdict retained. |
| Q06 Credit policy/events | R05; approved amounts plus selected event/cap rules. |
| Q07 Verification/account/completion | R02/R04/R14; direct prerequisites and award event. |
| Q08 Role profiles/visibility | R02/R03/R19. |
| Q09 Eligibility/no-match behavior | R07/R08. |
| Q10 PRD checklist/gate | R06; 14 core, 20 total, at least 16 completed/structured and Client approval. |
| Q11 Work states/amendments | R09/R10/R12; both parties manage tasks and initiate amendments. |
| Q12 Funding/fees/timing | R11; confirmed 8%+8%, rounding and last-gate timing defined. |
| Q13 Cancellation/refund/freeze | R12; pro-rata allocation and explicit Admin resolution. |
| Q14 Scoring | R06/R07/R08/R13/R14/R15/R16. |
| Q15 AI governance/failure | R14; thresholds, reviewers, deadlines, and fallbacks selected. |
| Q16 Competency/metrics/exports | R15/R16. |
| Q17 Support/notifications | R17/R18. |
| Q18 Data/privacy/audit | R03/R19/R22. |
| Q19 Environment/interfaces | R20; source versions preserved, vendor configuration distinguished from SRS behavior. |
| Q20 Measurable qualities | R02/R19/R21/R22. |
| Q21 Evidence/evaluation | R23; user confirms planned status, missing quality target selected. |

No substantive policy question remains parked for automatic later resolution. Phase 2 will model this baseline; Phase 3 will draw screens illustrating it; Phase 4 will formalize it into Chapter 2. Each phase still has the review gate the user requested. A newly discovered material conflict will be raised; routine details can be resolved under the user's delegated judgment without reopening this entire questionnaire.
