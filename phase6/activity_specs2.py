TEXT2 = """
@UC-28 Review and acknowledge initial contract | design
= Client | Freelancer | Kinetix*2
# This activity forms the contract. Both parties review the identical draft in parallel, and only two acknowledgments of the same version lock the contract, finalize the hire and create the workspace. A rejection leaves no active contract, and an edited draft clears earlier acknowledgments.
& a Review and decide on the contract version / b Review and decide on the contract version
c Compare both decisions and version numbers
c ? [both acknowledged the same version]
> d [rejected or edited] Clear acknowledgments and leave no active contract ; end
c Lock the contract and its PRD version
c Finalize the single hire
& c Close other applications without refund / d Create workspace and milestones
c Notify all affected applicants and parties
c .

@UC-29 Fund a simulated milestone | design
= Client | Kinetix*2 | Payment Test Service
# This activity funds one milestone with simulated money before work begins. The Client agrees to the base amount plus the eight percent Client fee, and Kinetix allocates escrow only after a verified confirmation from the payment test service. Failed, mismatched or repeated confirmations never create a balance.
a Agree to base amount, fees and total funding
b Check Client, contract, milestone and hold
b ? [milestone can be funded]
> c [not eligible] Refuse funding ; end
b Create one uniquely referenced funding request
d Process the test payment and confirm the result
b Verify authenticity, amount and reference
b ? [valid success]
> c [failed, canceled or mismatched] Leave the milestone unfunded ; end
b Look for an earlier confirmation
b ? [first confirmation]
> c [duplicate confirmation] Return the earlier outcome ; end
b Allocate the funds to milestone escrow
b Activate the milestone and notify both parties
b .

@UC-30 Review delivery and QA evidence | design
= Client*2 | Kinetix*2
# This activity supports the Client's informed decision about a delivery. Kinetix provides the submitted version, its effective criteria and the original QA result, including the limits of the automated inspection. The Client then requests a revision or proceeds to acceptance, which needs a reasoned override when QA failed or is uncertain. An absent QA result keeps the decision pending.
b Request the submitted delivery and its evidence
c Verify project ownership
c ? [QA result available]
> d [QA result absent] Keep the decision pending and allow a QA retry ; end
c Gather files, criteria, score, confidence and gaps
c Add warnings for evidence that could not be inspected
b Compare the delivery with the agreed criteria
b ? [criteria satisfied]
> a [criteria not satisfied] Request a delivery revision ; end
c ? [QA passed with sufficient confidence]
> d [failed or uncertain QA] Require a reasoned override before acceptance ; m
c Permit ordinary acceptance
c <m>
c .

@UC-31 Request delivery revision | design
= Client | Kinetix*2 | Freelancer
# This activity returns a delivery for correction within the agreed limits. The Client names the unmet criteria, and Kinetix preserves the earlier submission and QA report before reopening the milestone. Additional scope or an exhausted allowance requires an amendment, and silence never counts as a rejection or a release.
a Name the unmet agreed criteria and the reason
b Compare the request with the effective criteria
b ? [within agreed scope]
> c [additional scope requested] Require a mutual amendment ; end
b Check the remaining revision allowance
b ? [revision available]
> c [allowance used] Require a mutual amendment ; end
b Preserve the submission and its QA report
b Count the revision and return the milestone to Active
b Set affected tasks to In Progress
d Receive the findings and prepare a correction
d .

@UC-32 Accept milestone delivery | design
= Client | Kinetix*2
# This activity records the Client's explicit acceptance of one delivery version. A failed or uncertain QA result needs a separate recorded override, and payment is evaluated independently after acceptance. A project hold preserves the acceptance but blocks the release, and silence is never treated as acceptance.
a Accept the reviewed delivery version
b Check ownership, version and QA completion
b ? [QA result complete]
> c [QA result missing] Keep acceptance unavailable ; end
b Check the QA verdict, confidence and any override
b ? [QA passed with confidence, or override recorded]
> c [failed or uncertain without override] Refuse ordinary acceptance ; end
b Record acceptance with its basis
b Set the milestone to Approved
b Evaluate the release conditions
b ? [all conditions met]
> c [project hold active or a condition missing] Preserve acceptance and block the release ; end
b Start settlement of the milestone
b .

@UC-33 Override failed or uncertain QA | design
= Client | Kinetix*2
# This activity lets the Client accept a delivery despite a failed or uncertain QA result. The override needs a reason and is stored beside the original result, which is never altered. A missing QA result cannot be overridden, and funding and hold rules continue to apply.
a State the reason for overriding the QA result
b Check ownership, submission version and QA version
b ? [original QA result exists]
> c [result missing] Refuse the override ; end
b Examine the original verdict and confidence
b ? [result failed or uncertain]
> c [result passed with confidence] Continue with ordinary acceptance ; end
b Check the stated reason
b ? [reason supplied]
> c [reason missing] Refuse the override ; end
b Preserve the original score, verdict and confidence
b Record the override with Client identity and reason
b Resume acceptance of the delivery
b .

@UC-36 Submit competence evidence for review | done
= Freelancer | Kinetix*3
# This activity submits a certificate or similar evidence for Administrator review. Kinetix checks the credential details and identifies the file by its content, then stores it privately with the status Pending. Invalid details and unsupported or oversized files are refused until corrected, and an issuer score is recorded only when the issuer supplied one.
a <m>
a Supply credential details and an evidence file
b Check issuer, skills, issue date and expiry date
b ? [details valid]
> c [details invalid] Explain the correction needed ; m
b Check file size and identify its type from content
b ? [PDF, PNG or JPEG up to 10 MB]
> d [file not permitted] Refuse the file without storing it ; m
b Store the file privately
b Record the details and any supplied issuer score
b Queue the evidence as Pending
b Record the audit event
b .

@UC-39 Submit or update eligible proposal | design
= Freelancer | Kinetix*2 | AI Service
# This activity publishes a structured proposal after all required checks. A first ordinary proposal reserves one credit that is charged only on publication, while priority invitations and edits are free. Suspicious or uncertain results wait for an Administrator, unavailable checks stay pending, and the previous valid version remains visible during an update.
a Prepare approach, amount, dates and evidence
b Check eligibility, required fields and credit
b ? [proposal eligible]
> c [not eligible, incomplete or no credit] Explain why it is refused ; end
b ? [priority invitation or edit]
> c [first ordinary proposal] Reserve one available credit ; m
b <m>
& c Check blocking rules / d Assess risk and score the proposal
b ? [all required results returned]
> c [result unavailable] Keep the version pending for a retry ; end
b ? [clear and confident]
> c [suspicious or uncertain] Hold the version for an Administrator ; end
b Publish the version and charge any reserved credit
b .

@UC-41 Submit milestone deliverable | design
= Freelancer | Kinetix*2 | AI Service
# This activity submits evidence for one funded milestone. Kinetix checks file limits, stores an immutable submission version and starts the QA evaluation. Invalid files are corrected, and an unavailable evaluation leaves the submission pending without duplicating reports or payments.
a <m>
a Supply files and link the completed work
b Check file types, sizes and project storage
b ? [files valid]
> c [files invalid] Explain the correction needed ; m
b Verify Freelancer, funding and project hold
b ? [submission permitted]
> c [not permitted] Refuse the submission ; end
b Store an immutable submission version
b Set the milestone to Submitted
d Evaluate the submission against its criteria
b ? [valid QA result returned]
> c [QA unavailable] Keep it pending for a QA retry ; end
b Set the milestone to QA-checked
b Notify both parties
b .

@UC-43 Review uncertain conversation summary | design
= Project Party | Kinetix*2
# This activity applies human judgment to a low-confidence conversation summary. One project party compares the candidate with the original messages and approves or rejects it, and Kinetix pins only an approved version. An earlier decision is never overwritten, and a summary never creates tasks, changes terms or releases money.
a Compare the candidate with the original messages
a Decide whether the summary is accurate
b Verify project membership and candidate version
b ? [candidate still unreviewed]
> c [already reviewed] Keep the earlier decision ; end
b ? [approved]
> c [rejected] Record the rejection and keep it unpinned ; m
b Pin the approved summary version
b <m>
b Preserve all original messages
b Record the decision for AI monitoring
b .

@UC-44 Manage account access and enforcement | done
= Administrator | Kinetix*2
# This activity allows an Administrator to warn, restrict, suspend or restore a marketplace account. Every decision needs a reason and is recorded with its actor and time, and the account holder is notified. AI risk indicators are evidence only, so they never change an account automatically, and suspended users keep access to their own history.
a Examine account records and risk indicators
a Choose a measure and state the reason
b Check Administrator authority and target account
b ? [marketplace account and reason supplied]
> c [Administrator target or reason missing] Refuse the decision ; end
b ? [access change]
> c [warning only] Leave account access unchanged ; m
b Apply the restriction, suspension or restoration
b Preserve permitted history and support access
b <m>
b Notify the account holder of the reason
b Record the decision in the audit history
b .

@UC-45 Review mock identity request | done
= Administrator | Kinetix*3
# This activity decides a pending mock identity request. The Administrator approves or rejects it with a reason, and Kinetix updates marketplace eligibility and informs the owner. Approval grants a bonus of 2 credits once when the Freelancer profile is complete, while rejection permits a corrected request. The decision never claims real identity certification.
a Examine the synthetic reference and declaration
a Decide and state the reason
b Check that the request is still Pending
b ? [pending and reason supplied]
> c [already decided or reason missing] Refuse the decision ; end
b ? [approved]
> d [rejected] Record the rejection and permit a new request ; m
b Record the approved mock identity
b ? [Freelancer bonus due]
> c [profile incomplete or bonus already granted] Grant no bonus ; m
b Grant the one-time bonus of 2 credits
b <m>
b Notify the owner and record the audit event
b .

@UC-46 Review competence evidence | done
= Administrator | Kinetix*2
# This activity decides whether submitted evidence may support a Freelancer's competence record. The Administrator reads the private file, an access that is logged, and approves, rejects or later revokes it with a reason. Only approved and unexpired evidence contributes points, a repeated decision is refused, and raw files stay private after approval.
a Request the private evidence for review
b Log the access and provide the private file
a Examine issuer, skills, dates and content
a Decide and state the reason
b Check the decision against the current status
b ? [decision allowed and reason supplied]
> c [already decided or reason missing] Refuse the decision ; end
b ? [approved]
> c [rejected or revoked] Exclude it from the competency calculation ; m
b Publish approved metadata only
b Add the credential to the competency calculation
b <m>
b Notify the Freelancer and record the audit event
b .

@UC-47 Review held submissions and fraud flags | partial
= Administrator | Kinetix*3
# This activity resolves a submission that screening or scoring held. The Administrator judges the returned risk evidence and gives a reason, and Kinetix rechecks every publication condition, including that no newer version is already published, before it exposes the content. An absent result cannot be replaced by human approval. The review of held project postings exists, while the review of held proposals is designed only.
a Examine risk, reasons, confidence and content
b Check that a valid AI result was returned
b ? [result exists]
> c [result absent or malformed] Keep the submission pending for a retry ; end
a Decide and state the reason
b ? [accepted]
> d [rejected] Keep the content unpublished ; m
b Recheck newer versions, required fields and owner eligibility
b ? [all conditions hold]
> c [newer version published or condition failed] Refuse publication and name the cause ; end
b Publish the reviewed version
b <m>
b Notify the owner and record the human outcome
b .

@UC-48 Triage and respond to support tickets | design
= Administrator | Kinetix*2 | Ticket Owner
# This activity moves a ticket from triage to resolution. The Administrator confirms or corrects the suggested category and priority, then answers or asks for information until the problem is resolved. Tickets without an answer for 24 hours are flagged, and a payment concern is handled through held-fund review instead of through ticket text.
a Examine the ticket and any suggested triage
a Confirm or correct category and priority with a reason
b Record the ticket as Triaged
b ? [ordinary support]
> c [payment concern] Refer to held-fund review and preserve holds ; end
a <m>
a Respond or ask for information
b Update the ticket status and notify the owner
b ? [problem resolved]
> d [more information needed] Supply the requested information ; m
b Record the resolution and permit reopening for seven days
b .

@UC-49 Moderate reported content and feedback | design
= Administrator | Kinetix*2
# This activity handles reported messages and suggestions. The Administrator hides or restores content, or updates a suggestion's status, always with a reason, and Kinetix keeps the original. Measures against an account use the separate enforcement activity, and moderation can never remove financial, contract or audit records.
a Examine the reported content and its context
b Check the record type
b ? [content may be moderated]
> c [financial, contract or audit record] Refuse removal ; end
a Decide to hide, restore or update the status with a reason
b Record the moderation decision and keep the original
b ? [no account measure needed]
> c [account measure needed] Refer the account to enforcement ; m
b <m>
b Close the report
b Notify affected users where appropriate
b .

@UC-50 Inspect project records for authorized review | design
= Administrator | Kinetix*2
# This activity gives an Administrator controlled access to private project records. A stated support, fraud or payment purpose is recorded before any record is provided, and secrets are always withheld. A missing or unrelated purpose is refused, and inspection alone cannot change acceptance, QA results or balances.
a State the support, fraud or payment purpose
b Check Administrator authority and stated purpose
b ? [purpose valid]
> c [purpose missing or unrelated] Refuse access ; end
b Record the access before providing any record
b Withhold secrets and payment credentials
& b Provide PRD, contract and QA versions / c Provide chat, files and payment records
a Examine the permitted versions
a Record the review findings
b Store the findings without changing project state
b .

@UC-51 Resolve held funds and project concerns | design
= Administrator | Kinetix*2
# This activity settles a concern on a frozen project. A recently authenticated Administrator chooses release, refund or final partial settlement for the unsettled funds, and Kinetix divides them so that every rupee is accounted for. The project hold is lifted only when no other concern requires it, and settled payments are not reopened.
a Authenticate again and state outcome, earned base and reason
b Check authentication within five minutes, reason and earned base
b ? [request valid]
> c [stale authentication, no reason or invalid base] Refuse the settlement ; end
b Look for unsettled funded balances
b ? [unsettled balance exists]
> c [nothing to allocate] Record an outcome without money movement ; m
b Divide funds between Freelancer, platform and Client
b <m>
b Close the concern with its recorded outcome
b ? [no other concern requires the hold]
> c [another concern open] Keep the project frozen ; end
a Lift the project hold
b Recheck the release conditions of unaffected work
b .

@UC-52 Configure governed AI registry | done
= Administrator | Kinetix*2
# This activity changes the configuration of one of the twelve fixed AI functions or the shared token budget. Kinetix validates the change, stores the new configuration with its reason and applies it only to later jobs. Saved results keep the version that produced them, and no function can be added or exempted from human review.
a Examine the twelve registered functions
a <m>
a Propose a threshold, model or budget with a reason
b Check permitted ranges and the stated reason
b ? [change valid]
> c [value or reason invalid] Refuse the change and explain why ; m
b Store the new configuration
b Keep saved results and their versions unchanged
b Record the change in the audit history
b Apply the new configuration to later jobs only
b .

@UC-54 Inspect and export audit history | done
= Administrator | Kinetix*2
# This activity provides accountable access to the append-only audit history. The Administrator states a purpose, and Kinetix records the access itself before returning permitted events. An access without a purpose is refused, an export is limited to 5,000 rows without secrets, and no role can alter or delete a committed event.
a State the purpose and choose event filters
b Check Administrator authority and purpose
b ? [purpose supplied]
> c [purpose missing] Refuse access ; end
b Record this access as a new audit event
b Select permitted fields of matching events
b ? [inspection only]
> c [export requested] Limit to 5,000 rows and prepare a CSV file ; m
b Return the 100 most recent matching events
b <m>
a Examine the returned history
a .

@UC-55 Execute governed AI assistance | partial
= Kinetix*3 | AI Model Provider
# This supporting activity runs every AI function under the same controls. Kinetix validates the input, reuses a valid cached result, and otherwise applies budget, rate and concurrency limits before calling the provider at most three times within 120 seconds. An unusable answer ends in a failed job rather than an invented result, and low confidence is routed to a human. Six of the twelve functions run through this activity, and the other six are designed only.
b Validate the minimized input
b ? [no valid cached result]
> a [cached result found] Reuse the cached result ; end
b Check monthly budget, rate and concurrency
b ? [within limits]
> c [limit reached] Refuse the job and state the reason ; end
b <m>
d Produce a structured answer
b Check the answer against its schema
b ? [answer valid]
> a [invalid or no answer, retry allowed] Wait 2 or 4 seconds ; m
> c [no retry allowed] Record the failed job without output ; end
b Record output, confidence, tokens and version
b ? [confidence at or above threshold]
> c [confidence below threshold] Route the result to human review ; end
b Return the completed result
b .

@UC-56 Verify proposed posting or proposal | partial
= Kinetix*2 | AI Service
# This supporting activity screens content before publication. Kinetix checks eligibility and fixed rules, then obtains a risk assessment, and clears only content with a risk below 70, a confidence at or above the configured threshold and no rule signal. Any other returned result is held for an Administrator, and a missing result stays pending. The screening of project postings exists, while the screening of proposals is designed only.
a Check identity, role, ownership and required fields
a ? [eligible and complete]
> b [ineligible or incomplete] Return the content for correction ; end
a Detect duplicates, unsafe links and blocked terms
c Assess risk from content and rule signals
a ? [valid result returned]
> b [result unavailable] Keep the content pending for a retry ; end
a Record risk, confidence and reasons
a ? [risk below 70, sufficient confidence, no rule signal]
> b [risk 70 or more, low confidence or rule signal] Hold the content for an Administrator ; end
a Clear the content for publication
a .

@UC-57 Score proposed application | design
= Kinetix*2 | AI Service
# This supporting activity scores one proposal version before it becomes visible. Five components are combined with fixed weights, and the score is stored with the version that it describes. A low score never rejects a proposal automatically, a low-confidence score waits for an Administrator, and an unavailable score cannot be invented.
a Select the proposal version and approved PRD
c Rate relevance, budget, time, evidence and verification
a ? [valid ratings returned]
> b [scoring unavailable] Keep the version pending for a retry ; end
a Combine ratings with weights 40, 20, 20, 10 and 10
a Store component and total scores with the version
a ? [confidence at or above threshold]
> b [confidence below threshold] Hold the version for an Administrator ; end
a Release the score for publication without a cutoff
a .

@UC-58 Evaluate formal milestone submission | design
= Kinetix*2 | AI Service
# This supporting activity evaluates a submission against the contract version in force. The AI Service rates criteria and readable evidence, and Kinetix combines five weighted components and applies the mandatory gate. A pass needs a score of at least 80 and every mandatory item, failed jobs remain retryable, and uploaded code is never executed.
a Select the submission and its effective criteria
a Identify readable evidence without executing files
c Evaluate criteria and evidence
a ? [valid result returned]
> b [evaluation unavailable] Keep the submission pending for a retry ; end
a Combine completeness, coverage, files, deadline and revision
a ? [score at least 80 and all mandatory items met]
> b [score too low or mandatory item unmet] Record the verdict Fail ; m
a Record the verdict Pass
a <m>
c Describe the gaps for each criterion
a Store the original score, verdict, confidence and report
a Notify both project parties
a .

@UC-59 Settle an eligible milestone | design
= Kinetix*3
# This supporting activity pays an accepted milestone from simulated escrow. It starts when the last of four conditions becomes true and commits one internal transfer within 60 seconds. A hold blocks the release until it is removed, a failure leaves the milestone Approved for a retry, and repeated triggers cannot pay twice.
b Check funding, completed QA, acceptance and hold
b ? [all conditions hold]
> c [a condition is missing] Wait for the next relevant event ; end
b ? [not yet settled]
> a [already settled] Return the earlier outcome ; end
b Calculate Freelancer net and both platform fees
b Commit all ledger entries as one transfer
b ? [transfer committed]
> c [transfer failed] Keep the milestone Approved for a retry ; end
b Set the milestone to Paid and its tasks to Completed
& a Issue invoices to both parties / b Notify both parties / c Check for project completion
b .

@UC-60 Allocate a held escrow settlement | design
= Kinetix*3
# This supporting activity divides held funds according to an Administrator's decision. The earned base determines the Freelancer's net amount, the platform fees and the Client refund, which together always equal the original funding. An empty allocation moves no money, and an invalid or repeated request cannot change a settled allocation.
b Lock the unsettled allocation of the milestone
b ? [unsettled funds exist]
> c [no unsettled funds] Record an outcome without money movement ; end
b ? [earned base between zero and funded base]
> a [earned base outside these limits] Reject the request ; end
b Calculate the eight percent fee on the earned base
& a Assign net amount to Freelancer / b Assign two fees to platform / c Assign remainder to Client
b Verify that the parts equal the original funding
b Commit the allocation, reason and final disposition together
b Retain invoice and history references
b .

@UC-61 Award completion evidence and credits | design
= Kinetix*3
# This supporting activity rewards a successfully completed project. It requires every milestone to be accepted and fully paid with no project hold, and it records the awards only once. Partial, refunded or canceled work earns nothing, and an overridden QA result still contributes its original score.
b Check all milestones and project holds
b ? [all accepted, fully paid and not held]
> c [partial, refunded, canceled or held] Grant no award ; end
b ? [project not yet awarded]
> a [already awarded] Return the earlier awards ; end
b Record one verified completion
& a Issue a project-linked certificate / b Add points from original QA scores / c Grant up to 3 credits within the cap
b Recalculate badge and reputation
b Notify the Freelancer and record the audit event
b .

@UC-62 Deliver account and project notifications | partial
= Kinetix*3 | Email Delivery Service
# This supporting activity informs affected users about important events. Kinetix stores the in-app notice first and then requests email delivery, immediately for most events and as a digest for chat messages still unread after 15 minutes. A failed delivery is retried up to three times within ten minutes and then reported, and it never reverses the original event. In-app notices and queued email exist, while external delivery, retries and digests are designed only.
b Store the in-app notice with its event
b ? [event other than chat]
> c [chat message] Collect messages unread after 15 minutes in a digest ; m
b Prepare a minimal message and secure link
b <m>
d Attempt delivery
b ? [delivered]
> a [failed, retry remaining] Wait before the next retry ; m
> c [third retry failed] Report the failure to an Administrator ; end
b Record the delivery
b .

@UC-64 Apply proposal credit accounting | partial
= Kinetix*3
# This supporting activity keeps proposal credits correct for every originating event. A priority invitation or edit is free, while a first ordinary proposal reserves one credit that is charged once on publication. Missing credit blocks the proposal, and a refund above the cap of 20 stays owed until there is room. The one-time grants for role activation and a verified profile exist, while reservations, charges and refunds are designed only.
b Identify the originating event
b ? [event not yet processed]
> c [event already processed] Return the earlier result ; end
b ? [first ordinary proposal]
> a [priority invitation or edit] Record a zero-credit exemption ; end
b Check the available balance
b ? [credit available]
> c [no credit available] Block the proposal ; end
b Reserve one credit while checks run
b ? [version published]
> a [failed or withdrawn before publication] Release the reservation ; end
b Charge the reserved credit once
b ? [later invitation or cancellation before hiring]
> c [no refund event] Keep the charge in the credit history ; end
b ? [balance below the cap of 20]
> a [cap reached] Keep the refund owed ; end
b Return one credit once
b .

@UC-65 Withdraw own proposal | design
= Freelancer | Kinetix*2
# This activity lets a Freelancer withdraw a proposal that has not become a contract. Kinetix closes the application and keeps its full history, and it releases a credit only when the proposal was never published. Contracted work cannot be withdrawn in this way and uses the cancellation process.
a Request withdrawal of the proposal
b Verify ownership and proposal state
b ? [no contract exists]
> c [proposal already contracted] Refer to project cancellation ; end
b Close the application and retain all versions
b ? [never published]
> c [already published] Keep the charged credit without refund ; m
b Release any reserved credit
b <m>
b Record the withdrawal in the audit history
b .
"""
