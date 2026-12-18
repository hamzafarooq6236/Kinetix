from activity_specs2 import TEXT2

TRIVIAL = """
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
"""

TEXT = """
@UC-01 Register marketplace account | done
= Visitor | Kinetix*2
# This activity creates one unconfirmed marketplace account. The Visitor supplies identity details, a password and a Client or Freelancer role, and Kinetix validates them, stores the account with a role-profile draft and queues a confirmation message. Invalid details are corrected and resubmitted, while an email that already has an account ends the activity without creating a second one.
a <m>
a Supply name, email, password and starting role
b Normalize email and check password policy
b ? [details valid]
> c [details invalid] Explain the correction needed ; m
b Look up the normalized email
b ? [email is new]
> c [email already registered] Direct the person to sign-in or recovery ; end
b Create unconfirmed account and role-profile draft
b Issue single-use confirmation link valid for 24 hours
b Queue confirmation message and record audit event
b .

@UC-02 Confirm email address | done
= Account Holder | Kinetix*2
# This activity proves that the Account Holder can read email at the registered address. Kinetix accepts the confirmation link only when it is unused, not replaced and no older than 24 hours, and then records the confirmed email. An unusable link changes nothing, and the Account Holder may request a replacement while fewer than three links of any purpose were issued in the last 15 minutes.
a Follow the confirmation link
c Check purpose, use and 24-hour expiry of the link
c ? [link usable]
> b [link used, replaced or expired] Refuse confirmation and keep the account unchanged ; @a Request a replacement link ; :r
c Mark the link as used
c Record the confirmed email and the audit event
c .
: r
b Count links of any purpose issued in the last 15 minutes
b ? [fewer than three]
> c [three already issued] Send no further link ; end
b Cancel the earlier link and send a new one
b .

@UC-05 Recover account access | done
= Account Holder | Kinetix*2
# This activity restores access when a password is lost. Kinetix gives the same neutral response for known and unknown addresses, and a valid 30-minute link lets the holder set a new password, which cancels a pending email change and ends every existing session. No link is sent after three links of any purpose in 15 minutes, and an unusable link or an unacceptable password changes nothing.
a Request password recovery for an email address
b Give the same neutral response for every address
b ? [account exists, fewer than three links in 15 minutes]
> c [unknown address or three links already issued] Send no link ; end
b Replace any earlier recovery link with a 30-minute link
a <m>
a Supply a replacement password through the link
b Check password policy
b ? [password acceptable]
> c [password not acceptable] Explain the correction needed ; m
b Check purpose, use and expiry of the link
b ? [link usable]
> c [link used, replaced or expired] Refuse the reset ; end
b Store the new password and cancel any pending email-change link
b End all sessions, notify the holder and audit
b .

@UC-07 Activate second marketplace role | done
= Marketplace User | Kinetix*2
# This activity adds the second marketplace role to an existing account without duplicating identity. Kinetix activates the role when its required profile is complete and, for a first Freelancer activation, grants 10 starting credits and, if identity is already approved, a bonus of 2 credits. Missing fields keep the role inactive, no grant is ever repeated, and Administrator accounts cannot perform this activity.
a <m>
a Supply the required profile of the other role
b Check the required profile fields
b ? [profile complete]
> c [fields missing] Keep the role inactive and name the missing fields ; m
b Activate the role on the same account
b Record the activation in the audit history
b ? [first Freelancer activation]
> c [Client role or repeated activation] Leave the credit balance unchanged ; end
b Grant 10 starting credits once
b ? [identity already approved]
> c [identity not approved] Leave the verified bonus pending ; end
b Grant the one-time bonus of 2 credits
b .

@UC-08 Request mock identity verification | done
= Marketplace User | Kinetix*2
# This activity places a mock identity request in the Administrator review queue. Kinetix accepts only a declaration and a synthetic reference, and never a real identity number, image or biometric. Invalid input is corrected, an unready account or a repeated request is refused, and the account remains restricted from publishing, hiring and proposing until a decision is made.
a <m>
a Declare a synthetic identity reference
b Check declaration and synthetic reference format
b ? [request valid]
> c [request invalid] Refuse the value and ask for correction ; m
b Check confirmed email, active role profile and earlier requests
b ? [account ready]
> c [email unconfirmed or no active role] Explain the missing prerequisite ; end
b ? [no pending or approved request]
> c [request already pending or approved] Keep the existing request ; end
b Record the private request as Pending with an audit event
b Keep publishing, hiring and proposing restricted
b .

@UC-10 Manage own support ticket | design
= Marketplace User | Kinetix*2 | AI Service
# This activity lets a Marketplace User obtain support and follow the conversation. Kinetix stores the ticket before the AI Service suggests a category and priority, so an unavailable suggestion leaves a visible untriaged ticket. A reply within seven days of resolution reopens the ticket, while a later reply creates a linked follow-up. A payment problem is also raised as a project concern, because a ticket alone never holds money.
a Describe a new problem or reply to an own ticket
c Check the state of any earlier ticket
c ? [new problem or late reply]
> b [ticket open, or resolved within seven days] Add the reply and reopen the ticket if resolved ; Notify the Administrator ; end
c Record the ticket and link any earlier one
d Suggest a category and priority
c ? [valid suggestion returned]
> b [no valid suggestion] Mark the ticket as untriaged ; m
c Attach the suggestion for confirmation
c <m>
c Queue the ticket for an Administrator
c Notify the owner
a Follow the responses and supply further information
a .

@UC-11 Submit governance feedback and vote | design
= Marketplace User | Kinetix*3
# This activity collects suggestions and votes from marketplace accounts. Kinetix records a new suggestion as Submitted, or counts a vote when the account has not yet voted for that suggestion, whichever role is active. A repeated vote changes nothing, and an issue report is routed to support instead of being published as a suggestion.
a Submit a suggestion, a vote or an issue report
c Check the contribution and earlier votes
c ? [suggestion or vote]
> d [issue report] Create a support ticket ; end
c ? [vote]
> b [new suggestion] Record the suggestion as Submitted ; m
c ? [first vote of this account]
> d [account already voted] Keep the earlier vote ; m
c Count the vote for the suggestion
c <m>
c Inform the user of the current status
c .

@UC-12 Manage workspace tasks | design
= Client | Freelancer | Kinetix*2
# This activity coordinates milestone tasks between both project parties. Either party may describe a task (the Client in this diagram), but only the hired Freelancer may start and submit it, and only after the parent milestone is funded. A delivery that needs revision returns to In Progress, and a change to contractual criteria, amounts or dates is refused because it requires an amendment.
a Describe or edit a task
c Check the change against the contract
c ? [descriptive change only]
> d [criteria, amount or date affected] Refuse the edit and require an amendment ; end
c Store the task version
b Request to start the task
c ? [parent milestone funded]
> d [milestone not funded] Keep the task in To Do ; end
c <w>
c Set the task to In Progress
b Submit the completed task
c Set the task to QA Review
a Evaluate the delivery
c ? [delivery accepted]
> d [revision requested] Return the task for revision ; w
c Mark the task Approved, then Completed when paid
c .

@UC-13 Use project chat and file references | design
= Project Party | Kinetix*2 | AI Service
# This activity supports authenticated conversation between the two project parties. Kinetix stores every original message and, after 50 new human messages, requests a summary from the AI Service. A confident summary is pinned automatically, an uncertain one waits for a project party, and a failed summary leaves the conversation unchanged.
a Send a message or an authorized file reference
b Verify session and project membership
b ? [authorized]
> c [not authorized] Reject the message ; end
b Store the original message and notify the other party
b ? [50 new human messages]
> c [fewer than 50] Keep counting new messages ; end
d Summarize the new messages
b ? [valid summary returned]
> c [no valid summary] Keep the conversation unchanged ; end
b Store the summary version
b ? [confidence at or above threshold]
> c [confidence below threshold] Hold the summary for review by a project party ; end
b Pin the summary version
b .

@UC-14 Propose contract or PRD amendment | design
= Project Party | Kinetix*2 | AI Service
# This activity proposes a formal change to work that has not been accepted. Kinetix protects accepted and paid milestones, obtains a drafted amendment from the AI Service and asks both parties to review the same version. The current terms remain effective until both acknowledge, and an unavailable draft is kept for a retry.
a Propose changed terms with a reason
b Identify affected milestones and fee changes
b ? [only unaccepted work affected]
> c [accepted or paid work affected] Refuse the change and preserve history ; end
b Create a versioned amendment proposal
d Draft the amended terms
b ? [valid draft returned]
> c [drafting unavailable] Keep a retryable draft ; end
b Request review of the identical version from both parties
b Keep the current terms effective until both acknowledge
b .

@UC-15 Review and acknowledge amendment | design
= Client | Freelancer | Kinetix*2
# This activity makes an amendment effective only by mutual consent. Both parties review the identical version independently, and Kinetix activates it only when both acknowledge it. A rejection, an edited version or a conflict with held funds leaves the current terms in force, and added work waits for its additional funding.
& a Review and decide on the amendment / b Review and decide on the amendment
c Compare decisions and version numbers
c ? [both acknowledged the same version]
> d [rejected or version changed] Keep the current terms effective ; end
c Check the change against project holds
c ? [no held-fund conflict]
> d [funds on hold] Block activation until the hold ends ; end
c Activate the amendment and keep the old version
c ? [no additional funding needed]
> d [added work needs funding] Block the added work until it is funded ; m
c Permit work under the new terms
c <m>
c Notify both parties and record the audit event
c .

@UC-18 Export permitted PDF or CSV report | design
= Account Holder | Kinetix*2
# This activity produces a report that contains only records the requesting account may read. Kinetix applies the same row and field permissions as for normal access, always excludes private evidence and secrets, and records the export. A request above 5,000 rows is refused until its filters are narrowed.
a <m>
a State the report filters and format
b Apply role, ownership and field permissions
b Count the permitted rows
b ? [at most 5,000 rows]
> c [more than 5,000 rows] Ask for narrower filters ; m
b Remove private evidence, secrets and unrelated contacts
b Generate the report in PDF or CSV format
b Record the export in the audit history
a Receive the report
a .

@UC-19 Raise project concern or cancellation request | design
= Project Party | Kinetix*2
# This activity protects project funds as soon as a party reports a concern or asks to cancel. For a contracted project, Kinetix freezes all unsettled escrow at once and alerts the Administrator and both parties. A Client may cancel before hiring, which closes applications and returns eligible credits, and settled payments are never reversed automatically.
a State the concern or cancellation, its reason and the affected work
b Verify membership and project state
b ? [contract exists]
> c [Client cancels before hiring] Cancel the project and close applications ; Return eligible proposal credits ; m
b Record the concern with its reason and milestones
b Freeze all unsettled project escrow
b Preserve settled payments and all project records
b Alert the Administrator
b <m>
b Notify the affected parties
b .

@UC-21 Generate and clarify structured PRD | done
= Client | Kinetix*2 | AI Service
# This activity turns the Client's brief into a versioned PRD draft. The AI Service structures the brief, judges the clarity of acceptance criteria and comments on the budget, while Kinetix calculates coverage, creep risk and the budget rating with fixed rules. If generation is unavailable the brief is preserved for a retry, and a missing advisory result is marked and never replaced by an invented value.
a Answer open scope questions and request the PRD
b Save the brief and check its minimum content
b ? [title and goals supplied]
> c [title or goals missing] Ask for a title and goals ; end
d Structure the brief and list open questions
b ? [valid PRD returned]
> c [generation unavailable] Keep the brief for a later retry ; end
& c Calculate coverage, creep risk and budget rating / d Judge criterion clarity and comment on the budget
b Mark missing and low-confidence advice
b Store the next PRD version
a Examine the PRD, its questions and suggestions
a .

@UC-22 Approve PRD and publish eligible project | done
= Client | Kinetix*2 | AI Service
# This activity controls the publication of a project. The verified Client approves one exact PRD version, and Kinetix publishes it only when the checklist (all 14 core items and at least 16 of 20) and the risk screening both succeed. Content with a risk of 70 or more, a confidence below the configured threshold or any rule signal is held for an Administrator. An unavailable screening leaves the version unpublished for a retry, and a version is never published over a newer published one.
a Approve the exact PRD version
b Check eligibility and the PRD checklist
b ? [all conditions met]
> c [a condition is not met] Name the missing items and keep the draft ; end
b Record approval and detect rule signals
d Assess scam and spam risk
b ? [valid risk result returned]
> c [screening unavailable] Keep the version unpublished for a retry ; end
b ? [clear result]
> c [high risk, low confidence or rule signal] Hold the version for an Administrator ; end
b Check for a newer published version
b ? [none found]
> c [newer version published] Refuse publication ; end
b Publish this version and supersede the earlier one
b Notify the Client and record the audit event
b .

@UC-23 Run and review talent matching | done
= Client | Kinetix*2 | AI Service
# This activity ranks eligible Freelancers for a published PRD. Kinetix filters out ineligible profiles, combines semantic similarity with fixed weights and stores a stable ranking with explanations. A project sends at most five free priority invitations in total, only to people who are still eligible and not rejected, and an uncertain shortlist sends none until the Client confirms it. Unavailable matching keeps earlier rankings, and an empty result is reported honestly.
a Request matching for the published PRD
b Select active, verified and available profiles
d Measure semantic similarity of skills
b ? [valid result returned]
> c [matching unavailable] Keep earlier rankings for a retry ; end
b Apply skill, budget and weight rules
b ? [candidate with total of 50 or more]
> c [no such candidate] Store and report an empty ranking ; end
d Explain the leading candidates
b Store the ranking version
b ? [confidence at or above threshold]
> a [confidence below threshold] Confirm the uncertain shortlist ; m
b <m>
b Invite top candidates still eligible and not rejected, at most five per project
b .

@UC-24 Shortlist, reject or invite matched talent | done
= Client | Kinetix*3
# This activity records the Client's judgment of each matched candidate. Shortlisting and rejection are stored as feedback, while an invitation is sent once to a candidate who is still eligible. An ordinary invitation does not carry the priority credit exemption, and no decision awards a contract or retrains the AI.
a Review the permitted candidate summary
a Decide to shortlist, reject or invite
b Verify project ownership and the stored ranking
b ? [invitation requested]
> d [shortlist or rejection] Store the decision as feedback only ; m
b ? [candidate still eligible]
> c [candidate no longer eligible] Refuse the invitation ; end
b Record one ordinary invitation without credit exemption
b Notify the Freelancer
b <m>
b Record the decision in the audit history
b .

@UC-26 Negotiate proposal counter-offer | design
= Client | Freelancer | Kinetix*2
# This activity negotiates amount, date, revision allowance or deliverables before a contract exists. Kinetix stores each counter-offer as a version, and the other party accepts it, rejects it or answers with new terms; the diagram shows an offer from the Client, and the roles can be exchanged. A material change to the PRD needs a new Client approval, and agreed terms bind nobody until both parties acknowledge a contract.
a Propose changed proposal terms
c <m>
c Compare the terms with the published PRD
c ? [proposal terms only]
> d [material PRD change] Require Client reapproval and mark proposals Needs Revision ; end
c Store the versioned counter-offer and notify the other party
b Evaluate the counter-offer
b ? [accepted or rejected]
> a [answered with new terms] Consider and revise the terms ; m
c ? [accepted]
> d [rejected] Record the rejection and keep the earlier terms ; end
c Record the agreed terms for contract drafting
c .

@UC-27 Select proposal and request contract draft | design
= Client | Kinetix*2 | AI Service
# This activity places one proposal in the project's single pending-contract position and obtains a contract draft. Choosing a different applicant before mutual approval voids the earlier draft. A project with a finalized hire cannot select again, and an unavailable draft remains pending for a retry.
a Select one published proposal
b Check ownership, proposal version and existing hires
b ? [current proposal, no finalized hire]
> c [obsolete proposal or Freelancer already hired] Refuse the selection ; end
b Look for a pending contract draft
b ? [no pending draft]
> c [another draft pending] Void the earlier draft ; m
b <m>
b Reserve the single pending-contract position
d Draft parties, scope, milestones, acceptance rules and both fees
b ? [valid draft returned]
> c [drafting unavailable] Keep the selection pending for a retry ; end
b Store the exact draft version
b Request review from both parties
b .
""" + TEXT2
