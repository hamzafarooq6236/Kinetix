# Kinetix Phase 2 Use Case Catalogue

Version 1.0 | 26 October 2026 | Phase 2 review baseline

This catalogue models requirements; it does not claim implementation or participant validation. IDs are stable across partial actor views. UC-01 through UC-54 and UC-65 are user goals; UC-55 through UC-64 factor supporting/event behavior. A support case is not an additional product module or AI function.

Unless a case is registration, sign-in, confirmation or recovery, a valid session and permission for the action are implicit preconditions. Limited profile/confirmation/support access for an unconfirmed or restricted account does not grant marketplace access. Market actions additionally enforce active status, confirmed email and identity approval where required. Project membership and state guards still apply to each request. Shared actor participation never grants permission on an unrelated project. A user can play both marketplace roles, but cannot apply to their own project.

## Index

| ID | Use case | Participants | Planned screens | Policy |
| --- | --- | --- | --- | --- |
| [UC-01](#uc-01) | Register marketplace account | Visitor | M01, M02 | R02/R03/R18 |
| [UC-02](#uc-02) | Confirm email address | Account Holder | M01 | R02/R18 |
| [UC-03](#uc-03) | Sign in | Account Holder | M01 | R02/R19 |
| [UC-04](#uc-04) | Sign out | Account Holder | M01 | R02/R19 |
| [UC-05](#uc-05) | Recover account access | Account Holder | M01 | R02/R18/R19 |
| [UC-06](#uc-06) | Manage profile and active role | Marketplace User | M02 | R02/R03/R05 |
| [UC-07](#uc-07) | Activate second marketplace role | Marketplace User | M02 | R02/R03/R05 |
| [UC-08](#uc-08) | Request mock identity verification | Marketplace User | M02 | R02/R03/R19 |
| [UC-09](#uc-09) | Read account and event notifications | Account Holder | M01, M04, M05, M19 | R18 |
| [UC-10](#uc-10) | Manage own support ticket | Marketplace User | M17 | R17/R18/R19 |
| [UC-11](#uc-11) | Submit governance feedback and vote | Marketplace User | M18 | R17 |
| [UC-12](#uc-12) | Manage workspace tasks | Marketplace User | M13 | R09/R10/R19 |
| [UC-13](#uc-13) | Use project chat and file references | Marketplace User | M16 | R17/R18/R19 |
| [UC-14](#uc-14) | Propose contract or PRD amendment | Marketplace User | M12 | R09/R11/R12 |
| [UC-15](#uc-15) | Review and acknowledge amendment | Marketplace User | M12 | R09/R11/R12/R14 |
| [UC-16](#uc-16) | Review project context and activity | Marketplace User | M13 | R09/R10/R19 |
| [UC-17](#uc-17) | View role dashboard and project health | Client, Freelancer, Admin | M04, M05, M19 | R03/R15/R16 |
| [UC-18](#uc-18) | Export permitted PDF or CSV report | Client, Freelancer, Admin | M04, M05, M19 | R16/R19 |
| [UC-19](#uc-19) | Raise project concern or cancellation request | Marketplace User | M15, M17 | R05/R12/R18 |
| [UC-20](#uc-20) | Create and edit guided project brief | Client | M07 | R02/R06 |
| [UC-21](#uc-21) | Generate and clarify structured PRD | Client | M07, M08 | R06/R14 |
| [UC-22](#uc-22) | Approve PRD and publish eligible project | Client | M08 | R02/R06/R08/R14 |
| [UC-23](#uc-23) | Run and review talent matching | Client | M09 | R03/R07/R14 |
| [UC-24](#uc-24) | Shortlist, reject or invite matched talent | Client | M09 | R05/R07 |
| [UC-25](#uc-25) | Review and filter submitted proposals | Client | M11 | R08/R09 |
| [UC-26](#uc-26) | Negotiate proposal counter-offer | Client, Freelancer | M11 | R08/R09 |
| [UC-27](#uc-27) | Select proposal and request contract draft | Client | M11, M12 | R09/R14 |
| [UC-28](#uc-28) | Review and acknowledge initial contract | Client, Freelancer | M12 | R09/R14 |
| [UC-29](#uc-29) | Fund a simulated milestone | Client, Stripe Test Service | M15 | R11/R19 |
| [UC-30](#uc-30) | Review delivery and QA evidence | Client | M14 | R10/R13/R14 |
| [UC-31](#uc-31) | Request delivery revision | Client | M14 | R09/R10/R13 |
| [UC-32](#uc-32) | Accept milestone delivery | Client | M14 | R10/R11/R13/R14 |
| [UC-33](#uc-33) | Override failed or uncertain QA | Client | M14 | R11/R13/R14/R19 |
| [UC-34](#uc-34) | Review escrow, earnings and invoices | Client, Freelancer | M15 | R03/R11/R12/R16 |
| [UC-35](#uc-35) | Maintain Freelancer skills and availability | Freelancer | M02 | R03/R05/R07/R15 |
| [UC-36](#uc-36) | Submit competence evidence for review | Freelancer | M03 | R04/R19 |
| [UC-37](#uc-37) | Review Reputation Passport and awards | Client, Freelancer | M03 | R03/R04/R15 |
| [UC-38](#uc-38) | Browse matched opportunities | Freelancer | M06 | R03/R07 |
| [UC-39](#uc-39) | Submit or update eligible proposal | Freelancer | M10 | R03/R05/R07/R08/R14 |
| [UC-40](#uc-40) | Review Earn-to-Bid balance and history | Freelancer | M05, M10 | R05 |
| [UC-41](#uc-41) | Submit milestone deliverable | Freelancer | M14 | R09/R10/R13/R19 |
| [UC-42](#uc-42) | Review QA gaps and revision history | Freelancer | M14 | R10/R13/R14 |
| [UC-43](#uc-43) | Review uncertain conversation summary | Marketplace User | M16 | R14/R17 |
| [UC-44](#uc-44) | Manage account access and enforcement | Admin | M20 | R02/R17/R19 |
| [UC-45](#uc-45) | Review mock identity request | Admin | M20 | R02/R03/R05/R19 |
| [UC-46](#uc-46) | Review competence evidence | Admin | M20 | R04/R15/R19 |
| [UC-47](#uc-47) | Review held submissions and fraud flags | Admin | M20 | R08/R14/R19 |
| [UC-48](#uc-48) | Triage and respond to support tickets | Admin | M17 | R14/R17/R18 |
| [UC-49](#uc-49) | Moderate reported content and feedback | Admin | M18, M20 | R17/R19 |
| [UC-50](#uc-50) | Inspect project records for authorized review | Admin | M21 | R03/R12/R19 |
| [UC-51](#uc-51) | Resolve held funds and project concerns | Admin | M21 | R11/R12/R19 |
| [UC-52](#uc-52) | Configure governed AI registry | Admin | M22 | R14/R19/R20 |
| [UC-53](#uc-53) | Monitor AI usage and human interventions | Admin | M19, M22 | R14/R16 |
| [UC-54](#uc-54) | Inspect and export audit history | Admin | M22 | R16/R19 |
| [UC-55](#uc-55) | Execute governed AI assistance | AI Model Provider | Backend event | R14/R19/R20 |
| [UC-56](#uc-56) | Verify proposed posting or proposal |  | Backend event | R02/R03/R08/R14 |
| [UC-57](#uc-57) | Score proposed application |  | Backend event | R08/R14 |
| [UC-58](#uc-58) | Evaluate formal milestone submission |  | Backend event | R10/R13/R14 |
| [UC-59](#uc-59) | Settle an eligible milestone |  | Backend event | R10/R11/R12/R19 |
| [UC-60](#uc-60) | Allocate a held escrow settlement |  | Backend event | R11/R12/R19 |
| [UC-61](#uc-61) | Award completion evidence and credits |  | M03, M05 | R04/R05/R15 |
| [UC-62](#uc-62) | Deliver account and project notifications | Email Delivery Service | Backend event | R18/R19 |
| [UC-63](#uc-63) | Record critical audit event |  | Backend event | R19 |
| [UC-64](#uc-64) | Apply proposal credit accounting |  | Backend event | R05 |
| [UC-65](#uc-65) | Withdraw own proposal | Freelancer | M10 | R05/R08 |

## Actor and relationship interpretation

Actors are defined in the Phase 2 review. Internal automatic cases have no invented Timer/System actor. External AI, Stripe test funding and email services participate only at their actual boundary. Payment release remains an internal simulated ledger action.

A successful path can pause for an external job or human review; pending states are explicit outcomes, never fake success. Includes factor required behavior during the corresponding publication/submission execution; withdrawal is UC-65 and does not execute a new proposal score.

## Relationships

| Kind | Source | Target | Extension point / condition |
| --- | --- | --- | --- |
| include | UC-21 | UC-55 | Required behavior, not a prerequisite/chronology arrow. |
| include | UC-22 | UC-56 | Required behavior, not a prerequisite/chronology arrow. |
| include | UC-23 | UC-55 | Required behavior, not a prerequisite/chronology arrow. |
| include | UC-27 | UC-55 | Required behavior, not a prerequisite/chronology arrow. |
| include | UC-14 | UC-55 | Required behavior, not a prerequisite/chronology arrow. |
| include | UC-10 | UC-55 | Required behavior, not a prerequisite/chronology arrow. |
| include | UC-56 | UC-55 | Required behavior, not a prerequisite/chronology arrow. |
| include | UC-57 | UC-55 | Required behavior, not a prerequisite/chronology arrow. |
| include | UC-58 | UC-55 | Required behavior, not a prerequisite/chronology arrow. |
| include | UC-39 | UC-56 | Required behavior, not a prerequisite/chronology arrow. |
| include | UC-39 | UC-57 | Required behavior, not a prerequisite/chronology arrow. |
| include | UC-39 | UC-64 | Required behavior, not a prerequisite/chronology arrow. |
| include | UC-41 | UC-58 | Required behavior, not a prerequisite/chronology arrow. |
| include | UC-51 | UC-60 | Required behavior, not a prerequisite/chronology arrow. |
| include | UC-50 | UC-63 | Required behavior, not a prerequisite/chronology arrow. |
| include | UC-52 | UC-63 | Required behavior, not a prerequisite/chronology arrow. |
| include | UC-54 | UC-63 | Required behavior, not a prerequisite/chronology arrow. |
| extend | UC-07 | UC-06 | **role activation**: At role management: the user requests the other marketplace role; Admin excluded. Profile completion is checked within the activation flow. |
| extend | UC-18 | UC-17 | **report request**: At dashboard report view: actor requests a permitted PDF/CSV export. |
| extend | UC-31 | UC-30 | **delivery decision**: At delivery decision: Client requests an allowed revision before acceptance. |
| extend | UC-33 | UC-32 | **acceptance commit**: Before acceptance commits: completed QA failed or is below threshold, and Client chooses override acceptance. The override must record a reason. |
| extend | UC-43 | UC-13 | **summary publication**: At summary publication: a returned CAP-09 summary is below its confidence threshold and a project party requests review. Pinning still requires approval. |
| extend | UC-61 | UC-59 | **after settlement**: After a normal settlement: all project milestones are accepted/fully paid, no hold remains, and awards have not been issued. |

## UC-01

**Register marketplace account**

**Level:** User goal.

**Participants:** A01 Visitor.

**Trigger:** The authorized actor chooses “Register marketplace account” in the relevant permitted view.

**Preconditions:** No account exists for the normalized email.

**Main success path:**

1. Visitor supplies identity/contact basics, password and initial Client or Freelancer role.
2. Kinetix validates uniqueness and credentials, creates the inactive/unconfirmed account and role-profile draft, and persists the confirmation notification.

**Alternatives and failures:**

- Duplicate email directs the person to sign-in/recovery without creating a second account.
- Admin is absent from public role choices; failed email delivery leaves a retryable notification.

**Postconditions:** An unconfirmed marketplace account exists; marketplace privileges remain gated.

**Trace:** R02/R03/R18; M01, M02.

## UC-02

**Confirm email address**

**Level:** User goal.

**Participants:** A02 Account Holder.

**Trigger:** The authorized actor chooses “Confirm email address” in the relevant permitted view.

**Preconditions:** An account has a pending email confirmation.

**Main success path:**

1. Account Holder follows the confirmation link.
2. Kinetix validates the single-use token and 24-hour expiry, then confirms the email.

**Alternatives and failures:**

- Expired/used/invalid tokens do not confirm another account; the user can request a replacement.

**Postconditions:** Email confirmation is recorded; profile and mock-identity gates still apply.

**Trace:** R02/R18; M01.

## UC-03

**Sign in**

**Level:** User goal.

**Participants:** A02 Account Holder.

**Trigger:** The authorized actor chooses “Sign in” in the relevant permitted view.

**Preconditions:** The person holds a Kinetix account.

**Main success path:**

1. Account Holder submits credentials.
2. Kinetix checks credentials and account status, creates the bounded session, and opens permitted role access.

**Alternatives and failures:**

- Invalid credentials are throttled after five failures in 15 minutes.
- Restricted accounts receive permitted recovery/support access; they gain no marketplace privilege.

**Postconditions:** An authorized session and login-history/audit event exist.

**Trace:** R02/R19; M01.

## UC-04

**Sign out**

**Level:** User goal.

**Participants:** A02 Account Holder.

**Trigger:** The authorized actor chooses “Sign out” in the relevant permitted view.

**Preconditions:** An authenticated session exists.

**Main success path:**

1. Account Holder requests sign-out.
2. Kinetix invalidates the session and closes authenticated real-time access.

**Alternatives and failures:**

- A repeated request is harmless; idle/absolute expiry also ends the session.

**Postconditions:** The session no longer authorizes actions.

**Trace:** R02/R19; M01.

## UC-05

**Recover account access**

**Level:** User goal.

**Participants:** A02 Account Holder.

**Trigger:** The authorized actor chooses “Recover account access” in the relevant permitted view.

**Preconditions:** The person has access to the account's email address.

**Main success path:**

1. Account Holder requests password recovery.
2. Kinetix issues a single-use 30-minute link; the holder submits a valid replacement password and the reset is recorded.

**Alternatives and failures:**

- Unknown addresses receive the same neutral response.
- Expired/invalid links cannot reset credentials; a new request is allowed.

**Postconditions:** Valid recovery changes the password and invalidates prior sessions/reset tokens.

**Trace:** R02/R18/R19; M01.

## UC-06

**Manage profile and active role**

**Level:** User goal.

**Participants:** A03 Marketplace User.

**Trigger:** The authorized actor chooses “Manage profile and active role” in the relevant permitted view.

**Preconditions:** The marketplace account has an initial role-profile draft or an activated Client/Freelancer role.

**Main success path:**

1. Marketplace User edits permitted shared or role-specific profile fields and reviews own account status/login history.
2. Kinetix validates and versions changes. Completing the initial role profile activates it; first Freelancer activation grants the initial 10-credit event. The user can switch between already activated roles.

**Alternatives and failures:**

- Email/contact changes follow confirmation and privacy rules.
- An incomplete second role remains inactive; switching never changes ownership or historical authorship.

**Postconditions:** Profile completeness and current role context reflect saved valid data.

**Trace:** R02/R03/R05; M02.

**Relationships:** UC-07 «extend» UC-06 [At role management: the user requests the other marketplace role; Admin excluded. Profile completion is checked within the activation flow.].

**Extension point:** role activation.

## UC-07

**Activate second marketplace role**

**Level:** User goal.

**Participants:** A03 Marketplace User.

**Trigger:** The authorized actor chooses “Activate second marketplace role” in the relevant permitted view.

**Preconditions:** The account has exactly one marketplace role and is not Admin.

**Main success path:**

1. User requests the other role and completes its profile.
2. Kinetix activates that role and enables the role switcher; first Freelancer activation grants the initial 10-credit event and, if shared mock identity is already approved, the qualifying one-time +2 verified-profile event.

**Alternatives and failures:**

- Missing profile fields prevent activation; repeated activation cannot re-grant starting credits.
- Admin accounts cannot enter this flow.

**Postconditions:** Both marketplace roles share one account, with separate role data.

**Trace:** R02/R03/R05; M02.

**Relationships:** UC-07 «extend» UC-06 [At role management: the user requests the other marketplace role; Admin excluded. Profile completion is checked within the activation flow.].

## UC-08

**Request mock identity verification**

**Level:** User goal.

**Participants:** A03 Marketplace User.

**Trigger:** The authorized actor chooses “Request mock identity verification” in the relevant permitted view.

**Preconditions:** Email is confirmed; the marketplace account is active.

**Main success path:**

1. User submits a declaration and synthetic verification reference through the clearly labeled academic/mock identity flow.
2. Kinetix validates the required mock fields and queues the request for Admin; it collects no real government-ID image, biometric or CNIC upload.

**Alternatives and failures:**

- Missing/invalid declaration or synthetic reference requires correction.
- Pending/rejected requests keep posting, hiring and proposal access gated; no production KYC claim is made.

**Postconditions:** A private, auditable Pending verification request exists.

**Trace:** R02/R03/R19; M02.

## UC-09

**Read account and event notifications**

**Level:** User goal.

**Participants:** A02 Account Holder.

**Trigger:** The authorized actor chooses “Read account and event notifications” in the relevant permitted view.

**Preconditions:** An authenticated account exists.

**Main success path:**

1. Account Holder opens the in-app notification list, follows an authorized record link and marks items read.
2. Kinetix shows delivery/read status without leaking unrelated records.

**Alternatives and failures:**

- A stale link cannot override present record permissions; email failure does not erase the in-app event.

**Postconditions:** Read/unread state is updated for that account only.

**Trace:** R18; M01, M04, M05, M19.

## UC-10

**Manage own support ticket**

**Level:** User goal.

**Participants:** A03 Marketplace User.

**Trigger:** The authorized actor chooses “Manage own support ticket” in the relevant permitted view.

**Preconditions:** An authenticated marketplace account exists.

**Main success path:**

1. User opens an account, technical or payment ticket and supplies its permitted context.
2. Kinetix records the ticket, requests CAP-08 triage and exposes it to Admin; the user can follow history and reply.

**Alternatives and failures:**

- Unavailable triage leaves a visible untriaged ticket.
- Reopen is allowed within seven days of resolution; later requests create a linked follow-up.
- A payment concern also follows UC-19 so a hold is not merely inferred from ticket text.

**Postconditions:** Ticket state/history and notifications are persisted.

**Trace:** R17/R18/R19; M17.

**Relationships:** UC-10 «include» UC-55.

## UC-11

**Submit governance feedback and vote**

**Level:** User goal.

**Participants:** A03 Marketplace User.

**Trigger:** The authorized actor chooses “Submit governance feedback and vote” in the relevant permitted view.

**Preconditions:** An authenticated marketplace account exists.

**Main success path:**

1. User submits a feature/policy suggestion or votes on an existing suggestion.
2. Kinetix records one vote per account, shows status, and routes issue reports to support.

**Alternatives and failures:**

- Switching roles cannot add another vote.
- Reported abusive content enters Admin moderation rather than a new AI function.

**Postconditions:** Authorized suggestion/vote records are visible with moderated status.

**Trace:** R17; M18.

## UC-12

**Manage workspace tasks**

**Level:** User goal.

**Participants:** A03 Marketplace User.

**Trigger:** The authorized actor chooses “Manage workspace tasks” in the relevant permitted view.

**Preconditions:** The user is the owning Client or hired Freelancer of a mutually contracted project.

**Main success path:**

1. Either party creates or edits milestone task descriptions and sees version history.
2. The hired Freelancer starts funded work and marks tasks submitted; system QA and Client acceptance drive subsequent states.

**Alternatives and failures:**

- Task edits cannot change contractual criteria, amounts or dates; UC-14 is required.
- Unfunded parent milestones cannot enter In Progress; Client cannot impersonate Freelancer submission.

**Postconditions:** Valid task changes and their authors are retained without changing contract terms.

**Trace:** R09/R10/R19; M13.

## UC-13

**Use project chat and file references**

**Level:** User goal.

**Participants:** A03 Marketplace User.

**Trigger:** The authorized actor chooses “Use project chat and file references” in the relevant permitted view.

**Preconditions:** The user is a party to the contracted project.

**Main success path:**

1. Party sends/reads threaded messages, mentions and authorized file references over authenticated real-time access.
2. Kinetix stores original messages and system events; after 50 new human messages it requests CAP-09 summary generation.

**Alternatives and failures:**

- A high-confidence summary pins automatically; a low-confidence result awaits UC-43.
- Failed summary generation preserves chat; translation is deferred.
- Reported abusive content can be referred for moderation.

**Postconditions:** Chat history and permitted notifications persist; summaries cannot alter tasks, terms or payments.

**Trace:** R17/R18/R19; M16.

**Relationships:** UC-43 «extend» UC-13 [At summary publication: a returned CAP-09 summary is below its confidence threshold and a project party requests review. Pinning still requires approval.].

**Extension point:** summary publication.

## UC-14

**Propose contract or PRD amendment**

**Level:** User goal.

**Participants:** A03 Marketplace User.

**Trigger:** The authorized actor chooses “Propose contract or PRD amendment” in the relevant permitted view.

**Preconditions:** The user is a party to the effective mutually approved contract.

**Main success path:**

1. Either party proposes versioned changes to eligible unaccepted work and supplies reasons.
2. Kinetix validates scope, milestone/fee changes and immutable history, obtains a CAP-05 draft, and requests both parties' review.

**Alternatives and failures:**

- Accepted/paid work cannot be rewritten.
- Unavailable drafting leaves a retryable draft; a freeze prevents activation of changes to held funds.

**Postconditions:** A proposed amendment exists; the prior version remains effective.

**Trace:** R09/R11/R12; M12.

**Relationships:** UC-14 «include» UC-55.

## UC-15

**Review and acknowledge amendment**

**Level:** User goal.

**Participants:** A03 Marketplace User.

**Trigger:** The authorized actor chooses “Review and acknowledge amendment” in the relevant permitted view.

**Preconditions:** A versioned amendment is pending for this project's two parties.

**Main success path:**

1. Each party independently reviews the exact scope, amount, date, revision and fee changes and acknowledges the same version.
2. Only when both acknowledge does Kinetix activate the eligible amendment and preserve the superseded version.

**Alternatives and failures:**

- An edit invalidates acknowledgments for the new version; rejection leaves current terms effective.
- Held-fund conflicts block activation; increased work requires additional funding before starting.

**Postconditions:** One effective version is recorded, or the previous contract remains in force.

**Trace:** R09/R11/R12/R14; M12.

## UC-16

**Review project context and activity**

**Level:** User goal.

**Participants:** A03 Marketplace User.

**Trigger:** The authorized actor chooses “Review project context and activity” in the relevant permitted view.

**Preconditions:** The user is a party to this project.

**Main success path:**

1. Party opens the workspace context, PRD/contract versions, timeline, authorized files and task history.
2. Kinetix renders current effective terms alongside immutable historical references.

**Alternatives and failures:**

- Access to another project's context is denied; archived records remain subject to retention and authorization.

**Postconditions:** Authorized context is displayed without modifying history.

**Trace:** R09/R10/R19; M13.

## UC-17

**View role dashboard and project health**

**Level:** User goal.

**Participants:** A04 Client, A05 Freelancer, A06 Admin.

**Trigger:** The authorized actor chooses “View role dashboard and project health” in the relevant permitted view.

**Preconditions:** An authenticated account has the selected role.

**Main success path:**

1. User opens the appropriate Client, Freelancer or Admin dashboard.
2. Kinetix calculates authorized metrics, denominators, weighted progress and health; it separates funding, held balance, gross base, net earnings, fees and refunds.

**Alternatives and failures:**

- A project freeze overrides its normal health label; missing observations are labeled/neutral as specified.
- A dual-role account sees the chosen role's data; Admin access is aggregate/review scoped.

**Postconditions:** Permitted dashboards are displayed without implying unperformed quality evaluations.

**Trace:** R03/R15/R16; M04, M05, M19.

**Relationships:** UC-18 «extend» UC-17 [At dashboard report view: actor requests a permitted PDF/CSV export.].

**Extension point:** report request.

## UC-18

**Export permitted PDF or CSV report**

**Level:** User goal.

**Participants:** A04 Client, A05 Freelancer, A06 Admin.

**Trigger:** The authorized actor chooses “Export permitted PDF or CSV report” in the relevant permitted view.

**Preconditions:** A dashboard/report view is authorized for this actor.

**Main success path:**

1. Actor selects filters and PDF or CSV export.
2. Kinetix applies the same row/field permissions, generates the report and logs the export.

**Alternatives and failures:**

- More than 5,000 rows requires narrower filters.
- Private evidence, secrets, unrelated contacts and unauthorized financial views are excluded.

**Postconditions:** An authorized export is delivered with an audit reference.

**Trace:** R16/R19; M04, M05, M19.

**Relationships:** UC-18 «extend» UC-17 [At dashboard report view: actor requests a permitted PDF/CSV export.].

## UC-19

**Raise project concern or cancellation request**

**Level:** User goal.

**Participants:** A03 Marketplace User.

**Trigger:** The authorized actor chooses “Raise project concern or cancellation request” in the relevant permitted view.

**Preconditions:** The actor owns the project or is its hired Freelancer; a pre-hire cancellation is Client-only.

**Main success path:**

1. Party records a concern/cancellation/refund reason and affected work.
2. For a contracted project Kinetix freezes all unsettled project escrow, retains records and alerts Admin and both parties.

**Alternatives and failures:**

- Pre-hire Client cancellation closes applications and returns eligible proposal credits.
- Previously settled money is not automatically clawed back; unresolved additional concerns keep the hold.
- Post-contract cancellation requires mutual disposition or Admin review.

**Postconditions:** The request and project-wide hold are recorded; normal acceptance cannot clear the hold.

**Trace:** R05/R12/R18; M15, M17.

## UC-20

**Create and edit guided project brief**

**Level:** User goal.

**Participants:** A04 Client.

**Trigger:** The authorized actor chooses “Create and edit guided project brief” in the relevant permitted view.

**Preconditions:** An active, email-confirmed Client has a role profile; verified identity is required before publication/hiring.

**Main success path:**

1. Client enters title, category, goals, PKR budget, dates, deliverables, skills and constraints.
2. Kinetix saves a draft with explicit missing/invalid fields and version references.

**Alternatives and failures:**

- Client may save an incomplete private draft; invented AI values never count as confirmed requirements.
- Post-lock changes use an amendment instead of rewriting this version.

**Postconditions:** A private, versioned brief is ready for clarification.

**Trace:** R02/R06; M07.

## UC-21

**Generate and clarify structured PRD**

**Level:** User goal.

**Participants:** A04 Client.

**Trigger:** The authorized actor chooses “Generate and clarify structured PRD” in the relevant permitted view.

**Preconditions:** The Client owns a saved brief.

**Main success path:**

1. Client requests guided clarification and answers missing-scope questions.
2. AG-01 produces a structured PRD; CAP-01/02 provide advisory clarity/budget results, and deterministic creep flags are calculated.

**Alternatives and failures:**

- Unavailable generation preserves the draft and permits retry.
- Low confidence is highlighted for Client review; absent comparable-rate data gives no invented budget rating.

**Postconditions:** A reviewable PRD draft and advisory provenance exist, not an automatically approved project.

**Trace:** R06/R14; M07, M08.

**Relationships:** UC-21 «include» UC-55.

## UC-22

**Approve PRD and publish eligible project**

**Level:** User goal.

**Participants:** A04 Client.

**Trigger:** The authorized actor chooses “Approve PRD and publish eligible project” in the relevant permitted view.

**Preconditions:** The Client owns a structured PRD and has confirmed email and approved mock identity.

**Main success path:**

1. Client reviews the exact version and acknowledges advisory uncertainty.
2. Kinetix requires all 14 core fields and at least 16 of 20 checklist items, checks milestone totals/dates, and completes required posting screening.
3. A clean or validly Admin-cleared result plus Client approval publishes the version and unlocks matching.

**Alternatives and failures:**

- Missing fields prevent approval; suspicious output is held for Admin.
- Unavailable screening stays pending/invisible; no manual absent-check bypass.
- Pre-hire revised PRDs preserve history and mark affected proposals Needs Revision.

**Postconditions:** Only the approved, complete-enough, screened version becomes eligible for matching.

**Trace:** R02/R06/R08/R14; M08.

**Relationships:** UC-22 «include» UC-56.

## UC-23

**Run and review talent matching**

**Level:** User goal.

**Participants:** A04 Client.

**Trigger:** The authorized actor chooses “Run and review talent matching” in the relevant permitted view.

**Preconditions:** UC-22 has approved and cleared the current PRD version.

**Main success path:**

1. Client requests matching or an explicit retry; AG-02 ranks only eligible profiles and CAP-03 explains matches.
2. Kinetix stores a stable ranking version, exposes the eligible project to the personalized feed and sends up to five priority invitations.

**Alternatives and failures:**

- Low-confidence shortlist waits for Client confirmation before priority invites; unavailable matching stays retryable.
- No results displays an empty state and revision/reapproval options, never ineligible filler.
- Page refresh does not perform live reranking.

**Postconditions:** Versioned eligible matches, explanations and permitted invitations exist.

**Trace:** R03/R07/R14; M09.

**Relationships:** UC-23 «include» UC-55.

## UC-24

**Shortlist, reject or invite matched talent**

**Level:** User goal.

**Participants:** A04 Client.

**Trigger:** The authorized actor chooses “Shortlist, reject or invite matched talent” in the relevant permitted view.

**Preconditions:** A stored eligible matching result exists for the Client's project.

**Main success path:**

1. Client reviews permitted profile/Passport summaries and shortlists, rejects or invites matched candidates.
2. Kinetix retains selection feedback and invitation origin; priority Top-5 invitations carry the credit exemption.

**Alternatives and failures:**

- An ordinary invitation cannot silently grant the Top-5 exemption.
- Removed/inactive/self profiles cannot be newly invited; selection feedback does not retrain AI automatically.

**Postconditions:** Candidate decisions and valid invitations are recorded without awarding a contract.

**Trace:** R05/R07; M09.

## UC-25

**Review and filter submitted proposals**

**Level:** User goal.

**Participants:** A04 Client.

**Trigger:** The authorized actor chooses “Review and filter submitted proposals” in the relevant permitted view.

**Preconditions:** The Client owns a published project.

**Main success path:**

1. Client views screened/scored published proposals, their stored versions and fields.
2. Client sorts/filters by score, budget, time, verification and status, then rejects or proceeds to negotiation/selection.

**Alternatives and failures:**

- Pending/held proposals are not exposed to the Client.
- A pending edit leaves its previous valid version visible with a marker; obsolete terms cannot be used for award.

**Postconditions:** Proposal decisions are stored; viewing does not run a new scoring/ranking function.

**Trace:** R08/R09; M11.

## UC-26

**Negotiate proposal counter-offer**

**Level:** User goal.

**Participants:** A04 Client, A05 Freelancer.

**Trigger:** The authorized actor chooses “Negotiate proposal counter-offer” in the relevant permitted view.

**Preconditions:** The Client owns the project; the Freelancer owns its eligible proposal.

**Main success path:**

1. Either party proposes changes to amount, date, revision allowance or deliverable clarification.
2. Kinetix versions the counter-offer and records the other party's acceptance/rejection.

**Alternatives and failures:**

- Material pre-hire PRD changes require Client reapproval and affected proposal revision.
- Accepted counter-offer terms are not an effective contract until both contract acknowledgments.

**Postconditions:** A mutually understood proposal version is available for contract drafting.

**Trace:** R08/R09; M11.

## UC-27

**Select proposal and request contract draft**

**Level:** User goal.

**Participants:** A04 Client.

**Trigger:** The authorized actor chooses “Select proposal and request contract draft” in the relevant permitted view.

**Preconditions:** The Client is verified; a current eligible proposal/PRD is available and no finalized hire exists.

**Main success path:**

1. Client selects one proposal into the single pending-contract slot.
2. CAP-05 drafts parties, locked-scope reference, milestone terms, acceptance rules and both fees; Kinetix presents the exact draft version.

**Alternatives and failures:**

- Selecting another applicant before mutual approval voids the previous pending draft.
- Unavailable drafting remains pending; a finalized project cannot hire a second/per-milestone Freelancer.

**Postconditions:** One pending contract exists; no workspace opens yet.

**Trace:** R09/R14; M11, M12.

**Relationships:** UC-27 «include» UC-55.

## UC-28

**Review and acknowledge initial contract**

**Level:** User goal.

**Participants:** A04 Client, A05 Freelancer.

**Trigger:** The authorized actor chooses “Review and acknowledge initial contract” in the relevant permitted view.

**Preconditions:** The actor is the owning Client or selected Freelancer of the pending contract.

**Main success path:**

1. Each party reviews and acknowledges the identical version, including scope, milestones, QA, revisions and fees.
2. After both acknowledgments Kinetix locks the version, finalizes the sole hire, closes other applications and creates the workspace.

**Alternatives and failures:**

- Editing resets acknowledgments for that version; rejection leaves no active contract.
- A first acknowledgment alone cannot open work or settle money; other applicants are not refunded merely because another was hired.

**Postconditions:** One hired Freelancer covers every milestone under the effective contract.

**Trace:** R09/R14; M12.

## UC-29

**Fund a simulated milestone**

**Level:** User goal.

**Participants:** A04 Client, A08 Stripe Test Service.

**Trigger:** The authorized actor chooses “Fund a simulated milestone” in the relevant permitted view.

**Preconditions:** A mutually contracted milestone exists; the Client is verified.

**Main success path:**

1. Client reviews base M, Client fee f(M), Freelancer net and total funding M+f(M), then confirms test-mode funding.
2. Kinetix verifies a successful provider callback, deduplicates it and allocates the funds to that milestone.

**Alternatives and failures:**

- Failure/cancellation/invalid callbacks leave funding unavailable.
- Duplicate callbacks cannot create extra balance; an amendment's added work cannot start before its extra funding.

**Postconditions:** A separately allocated simulated funded balance exists; fees are not yet earned revenue.

**Trace:** R11/R19; M15.

## UC-30

**Review delivery and QA evidence**

**Level:** User goal.

**Participants:** A04 Client.

**Trigger:** The authorized actor chooses “Review delivery and QA evidence” in the relevant permitted view.

**Preconditions:** The Client owns the project and a formal milestone submission exists.

**Main success path:**

1. Client opens submitted files, effective criteria, original QA score/confidence and gap/history reports.
2. Client evaluates the accepted version and chooses revision, ordinary acceptance or explicit override where permitted.

**Alternatives and failures:**

- Unavailable QA stays pending; Client satisfaction does not invent an absent result.
- Unsupported evidence warns about inspection limits rather than claiming an automated proof of correctness.

**Postconditions:** The Client sees the preserved QA result and available decisions.

**Trace:** R10/R13/R14; M14.

**Relationships:** UC-31 «extend» UC-30 [At delivery decision: Client requests an allowed revision before acceptance.].

**Extension point:** delivery decision.

## UC-31

**Request delivery revision**

**Level:** User goal.

**Participants:** A04 Client.

**Trigger:** The authorized actor chooses “Request delivery revision” in the relevant permitted view.

**Preconditions:** A submitted milestone is under Client review and is not accepted/paid.

**Main success path:**

1. Client records unmet agreed criteria and requests a permitted revision.
2. Kinetix retains QA/submission history, increments the applicable revision record and returns eligible work to Active/In Progress.

**Alternatives and failures:**

- Additional scope or exhausted revision allowance needs mutual amendment; it cannot silently expand work.
- No response/overdue date does not create an automatic rejection or release.

**Postconditions:** Revision request and its unchanged effective acceptance criteria are recorded.

**Trace:** R09/R10/R13; M14.

**Relationships:** UC-31 «extend» UC-30 [At delivery decision: Client requests an allowed revision before acceptance.].

## UC-32

**Accept milestone delivery**

**Level:** User goal.

**Participants:** A04 Client.

**Trigger:** The authorized actor chooses “Accept milestone delivery” in the relevant permitted view.

**Preconditions:** Client reviews the exact submitted version; a completed QA result exists.

**Main success path:**

1. Client explicitly accepts the reviewed version.
2. Kinetix records the acceptance; failed/low-confidence QA requires the conditional UC-33 override, and normal release eligibility is independently evaluated.

**Alternatives and failures:**

- Without the required override a failed/low-confidence result cannot receive normal acceptance.
- An escrow freeze preserves acceptance but blocks normal release; silence never accepts delivery.

**Postconditions:** Milestone becomes Approved with its immutable acceptance/override reference, not necessarily Paid.

**Trace:** R10/R11/R13/R14; M14.

**Relationships:** UC-33 «extend» UC-32 [Before acceptance commits: completed QA failed or is below threshold, and Client chooses override acceptance. The override must record a reason.].

**Extension point:** acceptance commit.

## UC-33

**Override failed or uncertain QA**

**Level:** User goal.

**Participants:** A04 Client.

**Trigger:** The authorized actor chooses “Override failed or uncertain QA” in the relevant permitted view.

**Preconditions:** Client is accepting a completed failed or below-threshold QA result and is satisfied with that work.

**Main success path:**

1. Client explicitly selects override and supplies a reason linked to the submission and QA version.
2. Kinetix records the original result plus the separate override and resumes acceptance.

**Alternatives and failures:**

- Missing QA output cannot be overridden as a fabricated pass.
- Funding and project-wide holds still constrain release; the QA score itself remains unchanged.

**Postconditions:** A logged human exception permits acceptance without rewriting QA or bypassing escrow gates.

**Trace:** R11/R13/R14/R19; M14.

**Relationships:** UC-33 «extend» UC-32 [Before acceptance commits: completed QA failed or is below threshold, and Client chooses override acceptance. The override must record a reason.].

## UC-34

**Review escrow, earnings and invoices**

**Level:** User goal.

**Participants:** A04 Client, A05 Freelancer.

**Trigger:** The authorized actor chooses “Review escrow, earnings and invoices” in the relevant permitted view.

**Preconditions:** The actor is a party to this project.

**Main success path:**

1. Party views authorized milestone base, allocated funding, fees, net/earned amounts, hold/refund status and transaction history.
2. Kinetix provides the party's invoices and permitted financial records with PKR labels.

**Alternatives and failures:**

- Held funds are distinguished from settled earnings; simulated Paid is not represented as a real bank payout.
- Unrelated financial/private records are denied.

**Postconditions:** The party can reconcile its permitted financial view without initiating another party's actions.

**Trace:** R03/R11/R12/R16; M15.

## UC-35

**Maintain Freelancer skills and availability**

**Level:** User goal.

**Participants:** A05 Freelancer.

**Trigger:** The authorized actor chooses “Maintain Freelancer skills and availability” in the relevant permitted view.

**Preconditions:** The account has an activated Freelancer role.

**Main success path:**

1. Freelancer maintains normalized skills, portfolio references, minimum budget and Available/Limited/Unavailable status.
2. Kinetix recalculates completeness and invalidates relevant cached match context on valid changes.

**Alternatives and failures:**

- Incomplete, unverified or unavailable profiles do not appear in new matching results.
- A profile edit cannot self-award identity, competency points or certificates.

**Postconditions:** A current role profile is available for later eligible matching; becoming complete and identity-approved triggers the one-time +2 credit event, never twice.

**Trace:** R03/R05/R07/R15; M02.

## UC-36

**Submit competence evidence for review**

**Level:** User goal.

**Participants:** A05 Freelancer.

**Trigger:** The authorized actor chooses “Submit competence evidence for review” in the relevant permitted view.

**Preconditions:** The Freelancer owns the evidence and role profile.

**Main success path:**

1. Freelancer uploads permitted certificate/test evidence and issuer/skill/issue/expiry metadata.
2. Kinetix validates private files and queues Pending evidence for Admin review.

**Alternatives and failures:**

- Unsupported/oversized/unsafe files require correction; no in-app skill-test engine is implied.
- External issuer grades are recorded only if actually present, not invented.

**Postconditions:** Private evidence awaits a decision; it is not yet verified competence.

**Trace:** R04/R19; M03.

## UC-37

**Review Reputation Passport and awards**

**Level:** User goal.

**Participants:** A04 Client, A05 Freelancer.

**Trigger:** The authorized actor chooses “Review Reputation Passport and awards” in the relevant permitted view.

**Preconditions:** The Freelancer owns the Passport, or the Client is allowed the relevant marketplace summary.

**Main success path:**

1. Actor views permitted identity/competence status, verified completions, competency points/tier and reputation components.
2. The owner can access project-linked completion certificates and evidence-decision history.

**Alternatives and failures:**

- Clients receive approved metadata, not raw private identity/certificate uploads.
- No prior completion or optional certificate is required to qualify as a verified newcomer.

**Postconditions:** Indicators and their provenance are visible without granting the viewer authority to modify awards.

**Trace:** R03/R04/R15; M03.

## UC-38

**Browse matched opportunities**

**Level:** User goal.

**Participants:** A05 Freelancer.

**Trigger:** The authorized actor chooses “Browse matched opportunities” in the relevant permitted view.

**Preconditions:** Freelancer is active, email-confirmed, mock-identity approved and profile complete.

**Main success path:**

1. Freelancer opens eligible projects and priority invitations in the personalized feed.
2. Kinetix shows relevant approved scope, fit/explanation and whether a proposal credit is needed.

**Alternatives and failures:**

- Self-owned, closed and ineligible projects are excluded even after role switching.
- No eligible result produces an honest empty state; there is no general unrestricted public project board.

**Postconditions:** Only eligible matched opportunities are discoverable for application.

**Trace:** R03/R07; M06.

## UC-39

**Submit or update eligible proposal**

**Level:** User goal.

**Participants:** A05 Freelancer.

**Trigger:** The authorized actor chooses “Submit or update eligible proposal” in the relevant permitted view.

**Preconditions:** The Freelancer is eligible for the project, is not its owner and owns any proposal being edited.

**Main success path:**

1. Freelancer enters versioned approach, amount, delivery, evidence and milestone terms, or responds to an invitation.
2. Kinetix applies credit eligibility/reservation, required-field/fraud screening and CAP-04 scoring before publishing the valid proposal.
3. Freelancer can update the same proposal with state/history preserved.

**Alternatives and failures:**

- Top-5 priority invitation costs zero; other eligible first submissions reserve one credit and charge it once on publication.
- Unavailable checks remain pending; suspicious/low-confidence results await Admin; nonpublished failures release reservations.
- Edits are free and checked again; post-publication voluntary withdrawal does not refund a charged credit.

**Postconditions:** A checked proposal version becomes visible, or a nonvisible pending/held/draft state is preserved without duplicate charge.

**Trace:** R03/R05/R07/R08/R14; M10.

**Relationships:** UC-39 «include» UC-56; UC-39 «include» UC-57; UC-39 «include» UC-64.

## UC-40

**Review Earn-to-Bid balance and history**

**Level:** User goal.

**Participants:** A05 Freelancer.

**Trigger:** The authorized actor chooses “Review Earn-to-Bid balance and history” in the relevant permitted view.

**Preconditions:** The account has activated the Freelancer role.

**Main success path:**

1. Freelancer views available/reserved credits, charges, rewards, refunds and any cap-deferred refund entitlement.
2. Kinetix explains starting 10, proposal cost 1, completed-project +3, one-time verified-profile +2 and balance cap 20.

**Alternatives and failures:**

- Repeated activation/completion events do not grant twice; no purchases or expiry exist.
- Later priority invitation returns a prior eligible charge once; reward overflow is not accrued.

**Postconditions:** An auditable balance history is displayed without a manual self-credit action.

**Trace:** R05; M05, M10.

## UC-41

**Submit milestone deliverable**

**Level:** User goal.

**Participants:** A05 Freelancer.

**Trigger:** The authorized actor chooses “Submit milestone deliverable” in the relevant permitted view.

**Preconditions:** Actor is the sole hired Freelancer; the milestone is active/funded under effective terms.

**Main success path:**

1. Freelancer uploads permitted files/readable evidence and links completed required work to the milestone version.
2. Kinetix validates submission limits, records immutable submission/revision references and initiates QA evaluation.

**Alternatives and failures:**

- Invalid files or exceeded storage limits require correction.
- Unavailable QA leaves Submitted/Pending QA and a retry; the same attempt cannot duplicate reports or payment.

**Postconditions:** A formal submission and QA job/reference exist, with no automatic Client acceptance.

**Trace:** R09/R10/R13/R19; M14.

**Relationships:** UC-41 «include» UC-58.

## UC-42

**Review QA gaps and revision history**

**Level:** User goal.

**Participants:** A05 Freelancer.

**Trigger:** The authorized actor chooses “Review QA gaps and revision history” in the relevant permitted view.

**Preconditions:** The Freelancer is hired on the project and a QA/submission history exists.

**Main success path:**

1. Freelancer reviews criteria-level pass/fail, confidence, required evidence, warnings and CAP-06 revision guidance.
2. Freelancer prepares a permitted correction and resubmits through UC-41.

**Alternatives and failures:**

- Failed QA is retained even if later overridden; new criteria require amendment.
- Low confidence is disclosed; no fabricated report is displayed during a failed job.

**Postconditions:** The Freelancer understands the recorded outcome and remaining agreed work.

**Trace:** R10/R13/R14; M14.

## UC-43

**Review uncertain conversation summary**

**Level:** User goal.

**Participants:** A03 Marketplace User.

**Trigger:** The authorized actor chooses “Review uncertain conversation summary” in the relevant permitted view.

**Preconditions:** A below-threshold CAP-09 summary exists for a thread where the actor is a project party.

**Main success path:**

1. One project party compares the candidate summary with original messages and approves or rejects it.
2. Kinetix records the decision and pins only the approved candidate/version.

**Alternatives and failures:**

- Without approval the flagged summary remains unpinned.
- A summary cannot create tasks, change a contract or release money.

**Postconditions:** Summary approval history preserves the original conversation.

**Trace:** R14/R17; M16.

**Relationships:** UC-43 «extend» UC-13 [At summary publication: a returned CAP-09 summary is below its confidence threshold and a project party requests review. Pinning still requires approval.].

## UC-44

**Manage account access and enforcement**

**Level:** User goal.

**Participants:** A06 Admin.

**Trigger:** The authorized actor chooses “Manage account access and enforcement” in the relevant permitted view.

**Preconditions:** Privately provisioned Admin has an authorized account-management purpose.

**Main success path:**

1. Admin inspects permitted account/status records and stored CAP-07 account-risk indicators, then records a warning, restriction or restoration.
2. Kinetix requires reasons for enforcement and records actor/time/target/outcome.

**Alternatives and failures:**

- CAP-07 flags alone do not enforce an account action.
- Admin provisioning is a separate authenticated project-team maintenance procedure, not a public/signup or assumed Admin UI action.
- Support-approved profile closure waits until no active contract/hold remains and preserves pseudonymous required history.
- No Admin account gains Client/Freelancer roles; critical history cannot be erased through account management.

**Postconditions:** A reasoned, auditable access decision is effective.

**Trace:** R02/R17/R19; M20.

## UC-45

**Review mock identity request**

**Level:** User goal.

**Participants:** A06 Admin.

**Trigger:** The authorized actor chooses “Review mock identity request” in the relevant permitted view.

**Preconditions:** A Pending marketplace verification request exists.

**Main success path:**

1. Admin reviews the private declaration, synthetic verification reference and account eligibility.
2. Admin approves/rejects with a reason; Kinetix updates verification and notifies the owner.

**Alternatives and failures:**

- Insufficient mock information returns a rejection/correction decision and permits resubmission, never a production-KYC certification.
- Account restrictions are separately reasoned and logged through UC-44.

**Postconditions:** A traceable mock-identity decision controls marketplace gates; a complete newly verified Freelancer receives the one-time +2 credit event if not already granted.

**Trace:** R02/R03/R05/R19; M20.

## UC-46

**Review competence evidence**

**Level:** User goal.

**Participants:** A06 Admin.

**Trigger:** The authorized actor chooses “Review competence evidence” in the relevant permitted view.

**Preconditions:** A Freelancer evidence request is available for authorized review.

**Main success path:**

1. Admin reviews permitted files, issuer/skill/expiry information and records approval or rejection.
2. Kinetix updates approved metadata and the certificate contribution to competency with versioned provenance.

**Alternatives and failures:**

- Revoked/expired evidence loses its separate contribution; decisions are auditable.
- Admin cannot fabricate issuer test scores or project-success certificates.

**Postconditions:** The evidence status is recorded; raw files remain private.

**Trace:** R04/R15/R19; M20.

## UC-47

**Review held submissions and fraud flags**

**Level:** User goal.

**Participants:** A06 Admin.

**Trigger:** The authorized actor chooses “Review held submissions and fraud flags” in the relevant permitted view.

**Preconditions:** A posting/proposal or account-risk event has a returned flagged/uncertain screening or scoring result.

**Main success path:**

1. Admin reviews rules, CAP-07 account/content risk and any low-confidence CAP-04 proposal score plus permitted context.
2. Admin accepts/rejects the returned result with a reason; for content Kinetix rechecks publication gates before exposing the version. Account enforcement is a separate UC-44 decision.

**Alternatives and failures:**

- Absent/malformed required results remain pending/retryable and cannot be manually invented.
- Invalid mandatory fields must be corrected, not waived; account enforcement is a separate human decision.

**Postconditions:** A reviewed result is recorded; only fully eligible/check-complete content can publish, and account flags do not automatically restrict accounts.

**Trace:** R08/R14/R19; M20.

## UC-48

**Triage and respond to support tickets**

**Level:** User goal.

**Participants:** A06 Admin.

**Trigger:** The authorized actor chooses “Triage and respond to support tickets” in the relevant permitted view.

**Preconditions:** Admin can access the support queue.

**Main success path:**

1. Admin reviews CAP-08 category/priority or untriaged fallback, confirms/corrects it with a reason, and responds/requests information.
2. Kinetix retains state transitions through resolution/closure and notifies the ticket owner.

**Alternatives and failures:**

- An unanswered 24-hour ticket is flagged; no staffed commercial SLA is claimed.
- Payment review uses UC-50/51 and preserves holds instead of editing balances from ticket text.

**Postconditions:** Support history, priority and recorded resolution are retained.

**Trace:** R14/R17/R18; M17.

## UC-49

**Moderate reported content and feedback**

**Level:** User goal.

**Participants:** A06 Admin.

**Trigger:** The authorized actor chooses “Moderate reported content and feedback” in the relevant permitted view.

**Preconditions:** Admin has a report/authorized moderation purpose.

**Main success path:**

1. Admin reviews reported chat/governance content or suggestion status and records hide/restore or governance decisions.
2. Kinetix retains the reason and notifies affected users where appropriate.

**Alternatives and failures:**

- A warning/restriction uses the separate account-enforcement authority; no extra AI moderator is added.
- Moderation cannot delete financial/contract/audit history.

**Postconditions:** A reversible content/status action and immutable decision history exist.

**Trace:** R17/R19; M18, M20.

## UC-50

**Inspect project records for authorized review**

**Level:** User goal.

**Participants:** A06 Admin.

**Trigger:** The authorized actor chooses “Inspect project records for authorized review” in the relevant permitted view.

**Preconditions:** Admin selects a support, fraud or payment-review purpose and relevant project/concern.

**Main success path:**

1. Kinetix logs purpose-based access before Admin reads PRD, contract, chat, files, QA and payment records.
2. Admin inspects permitted versions and records review findings.

**Alternatives and failures:**

- Unrelated browsing is unauthorized; raw secrets/payment credentials are never exposed.
- Viewing alone cannot change acceptance, QA or balances.

**Postconditions:** A purpose-linked review/access record exists.

**Trace:** R03/R12/R19; M21.

**Relationships:** UC-50 «include» UC-63.

## UC-51

**Resolve held funds and project concerns**

**Level:** User goal.

**Participants:** A06 Admin.

**Trigger:** The authorized actor chooses “Resolve held funds and project concerns” in the relevant permitted view.

**Preconditions:** A project is held and Admin has reviewed the relevant records and outstanding concerns.

**Main success path:**

1. Admin records outcome/reason and, where unsettled funded balances exist, selects full release, refund or final partial settlement.
2. Kinetix reconciles the held allocations under UC-60, validates earned base E for each financial disposition and records the outcome; an empty allocation produces no money movement.
3. Admin explicitly lifts the project hold only when all holding concerns are resolved.

**Alternatives and failures:**

- No automatic clawback of previously settled funds is allowed.
- An unresolved additional concern keeps the project frozen; partial/canceled work does not earn success awards.
- A full settlement alone does not imply successful completion without acceptance/completion gates.

**Postconditions:** Audited settlement/concern outcomes and any explicit unfreeze are recorded; no duplicated allocation occurs.

**Trace:** R11/R12/R19; M21.

**Relationships:** UC-51 «include» UC-60.

## UC-52

**Configure governed AI registry**

**Level:** User goal.

**Participants:** A06 Admin.

**Trigger:** The authorized actor chooses “Configure governed AI registry” in the relevant permitted view.

**Preconditions:** Admin has configuration authority.

**Main success path:**

1. Admin reviews the fixed three-Agent/nine-Capability registry and edits allowed model/tier/threshold/budget configuration.
2. Kinetix validates, versions and audits configuration; subsequent jobs record the applied version.

**Alternatives and failures:**

- Past saved scores/results are not silently recomputed or changed.
- Configuration cannot introduce a thirteenth AI function or bypass human/payment/account gates.

**Postconditions:** A traceable configuration version governs later jobs.

**Trace:** R14/R19/R20; M22.

**Relationships:** UC-52 «include» UC-63.

## UC-53

**Monitor AI usage and human interventions**

**Level:** User goal.

**Participants:** A06 Admin.

**Trigger:** The authorized actor chooses “Monitor AI usage and human interventions” in the relevant permitted view.

**Preconditions:** Admin can access operational oversight.

**Main success path:**

1. Admin views per-function jobs, schema-valid success, confidence, human agreement where measured, intervention counts, tokens/cache/cost estimates and budget warnings.
2. Kinetix distinguishes technical success from measured agreement and labels missing evaluation data.

**Alternatives and failures:**

- At the configured budget ceiling new external calls are held; required-check workflows remain pending.
- No fabricated interview/test/dataset results are used as dashboard evidence.

**Postconditions:** Operational metrics and review queues are visible without altering job history.

**Trace:** R14/R16; M19, M22.

## UC-54

**Inspect and export audit history**

**Level:** User goal.

**Participants:** A06 Admin.

**Trigger:** The authorized actor chooses “Inspect and export audit history” in the relevant permitted view.

**Preconditions:** Admin has a security, support or governance audit purpose.

**Main success path:**

1. Admin filters permitted append-only event/AI-approval/access/configuration history.
2. Kinetix logs access and applies authorized fields/row limits to any requested audit export.

**Alternatives and failures:**

- No application role edits/removes committed audit events.
- Secrets and raw private evidence are excluded from logs and exports.

**Postconditions:** Authorized audit evidence is available with an audit of the inspection/export.

**Trace:** R16/R19; M22.

**Relationships:** UC-54 «include» UC-63.

## UC-55

**Execute governed AI assistance**

**Level:** Supporting / automatic behavior.

**Participants:** A07 AI Model Provider.

**Trigger:** A registered product operation requests governed AI behavior (including a valid cached-result path).

**Preconditions:** A registered function has a valid authorized trigger and minimized schema-approved input.

**Main success path:**

1. Kinetix applies rate/concurrency/budget/version/cache controls, then invokes the configured provider when no valid cached result exists.
2. Kinetix validates output, records provenance/confidence and routes the applicable human approval/pending outcome.

**Alternatives and failures:**

- At most three attempts use configured timeouts; terminal pending/retry outcome occurs within 120 seconds.
- Missing required output blocks dependent progress; optional advice/triage/summary use their specifically approved fallback.
- Provider content cannot authorize external actions or override product rules.

**Postconditions:** A valid versioned result or explicit pending/failure state exists; all 12 functions remain internal.

**Trace:** R14/R19/R20; backend event.

**Relationships:** UC-21 «include» UC-55; UC-23 «include» UC-55; UC-27 «include» UC-55; UC-14 «include» UC-55; UC-10 «include» UC-55; UC-56 «include» UC-55; UC-57 «include» UC-55; UC-58 «include» UC-55.

## UC-56

**Verify proposed posting or proposal**

**Level:** Supporting / automatic behavior.

**Participants:** No external initiator is required; the stored event/parent operation triggers this internal behavior..

**Trigger:** A posting/proposal version is proposed for publication.

**Preconditions:** A proposed publication version and its account/project context exist.

**Main success path:**

1. Kinetix validates identity/role/ownership/required fields and requests CAP-07 rules-assisted risk screening.
2. A valid clean result or reasoned Admin review clears screening; the system records provenance.

**Alternatives and failures:**

- Suspicion or low confidence holds content; unavailable result leaves pending.
- No screening decision alone grants contract selection or account enforcement.

**Postconditions:** The publication gate has an explicit clear/held/pending/correction result.

**Trace:** R02/R03/R08/R14; backend event.

**Relationships:** UC-22 «include» UC-56; UC-56 «include» UC-55; UC-39 «include» UC-56.

## UC-57

**Score proposed application**

**Level:** Supporting / automatic behavior.

**Participants:** No external initiator is required; the stored event/parent operation triggers this internal behavior..

**Trigger:** A proposal publication/update needs its versioned relevance score.

**Preconditions:** A valid proposal version is eligible for scoring.

**Main success path:**

1. CAP-04 scores relevance 40%, budget 20%, time 20%, evidence 10% and verification 10%.
2. Kinetix saves the score/version and holds below-threshold confidence for Admin review.

**Alternatives and failures:**

- Unavailable scoring cannot be replaced by a manual invented score.
- A low numeric fit score is not an undisclosed automatic rejection or award.

**Postconditions:** A returned reviewed/normal score exists before the proposal becomes visible.

**Trace:** R08/R14; backend event.

**Relationships:** UC-57 «include» UC-55; UC-39 «include» UC-57.

## UC-58

**Evaluate formal milestone submission**

**Level:** Supporting / automatic behavior.

**Participants:** No external initiator is required; the stored event/parent operation triggers this internal behavior..

**Trigger:** The hired Freelancer commits a formal milestone submission or an authorized retry.

**Preconditions:** A versioned formal submission and effective acceptance criteria exist.

**Main success path:**

1. AG-03 evaluates the five weighted QA components and category-specific readable evidence; CAP-06 writes criteria gaps.
2. Kinetix saves original score/verdict/confidence/history and notifies both parties.

**Alternatives and failures:**

- Pass requires score at least 80 plus every mandatory criterion/evidence item; incomplete required work is not confused with payment-dependent Completed labels.
- Failed jobs remain pending/retryable; untrusted uploads are never executed.

**Postconditions:** A completed QA result or explicit Pending QA exists, never automatic acceptance/payment.

**Trace:** R10/R13/R14; backend event.

**Relationships:** UC-58 «include» UC-55; UC-41 «include» UC-58.

## UC-59

**Settle an eligible milestone**

**Level:** Supporting / automatic behavior.

**Participants:** No external initiator is required; the stored event/parent operation triggers this internal behavior..

**Trigger:** The last normal-release eligibility gate becomes true, including an authorized unfreeze.

**Preconditions:** Every normal-release gate is true for the same effective milestone/submission: funded, completed QA, explicit acceptance or recorded override, and no project hold.

**Main success path:**

1. On the last gate becoming true, Kinetix commits one internal simulated transfer within the 60-second target.
2. The ledger assigns Freelancer net M-f(M), platform fees 2f(M), marks Paid, updates task completion/history and requests notifications.

**Alternatives and failures:**

- A hold blocks normal release even after acceptance; removal triggers a fresh eligibility check.
- Failures remain Approved/retryable; duplicate triggers cannot duplicate transfers.

**Postconditions:** One reconciled simulated Paid event exists; it does not claim a live-bank payout.

**Trace:** R10/R11/R12/R19; backend event.

**Relationships:** UC-61 «extend» UC-59 [After a normal settlement: all project milestones are accepted/fully paid, no hold remains, and awards have not been issued.].

**Extension point:** after settlement.

## UC-60

**Allocate a held escrow settlement**

**Level:** Supporting / automatic behavior.

**Participants:** No external initiator is required; the stored event/parent operation triggers this internal behavior..

**Trigger:** Admin confirms a reasoned held-fund disposition.

**Preconditions:** Admin supplies a reasoned held-project disposition; each unsettled funded milestone being disposed has base M and valid earned base 0<=E<=M.

**Main success path:**

1. Kinetix checks the unsettled allocations and, for each funded disposition, allocates Freelancer E-f(E), platform 2f(E), and Client refund M+f(M)-E-f(E).
2. It commits allocation, reason and terminal disposition atomically and retains invoice/history references.

**Alternatives and failures:**

- E=0 gives full refund; E=M gives full earned settlement; intermediate E closes a final partial allocation.
- If no unsettled funded allocation exists, record the no-money-movement outcome; already settled payments are not reopened.
- Invalid/concurrent/duplicate disposition is rejected or returns the prior outcome.

**Postconditions:** Allocation exactly conserves funded money without rewriting previous settlements; an empty allocation creates no transfer/refund.

**Trace:** R11/R12/R19; backend event.

**Relationships:** UC-51 «include» UC-60.

## UC-61

**Award completion evidence and credits**

**Level:** Supporting / automatic behavior.

**Participants:** No external initiator is required; the stored event/parent operation triggers this internal behavior..

**Trigger:** A settlement/completion or unfreeze event rechecks the full successful-project gate.

**Preconditions:** Every project milestone is accepted and fully paid and no project freeze remains; this successful project has not already been awarded.

**Main success path:**

1. Kinetix records one verified completion and project-linked completion certificate, adds the project QA-derived competency contribution, recalculates the badge/reputation and grants +3 credits subject to cap.
2. It records each award event idempotently and notifies the Freelancer.

**Alternatives and failures:**

- Partial/refunded/canceled work cannot satisfy the gate; Admin settlement alone is insufficient.
- A later unfreeze rechecks eligibility; original overridden QA still supplies the original score contribution.

**Postconditions:** Exactly one successful-project award set exists with preserved provenance.

**Trace:** R04/R05/R15; M03, M05.

**Relationships:** UC-61 «extend» UC-59 [After a normal settlement: all project milestones are accepted/fully paid, no hold remains, and awards have not been issued.].

## UC-62

**Deliver account and project notifications**

**Level:** Supporting / automatic behavior.

**Participants:** A09 Email Delivery Service.

**Trigger:** A persisted security/project event requires notification.

**Preconditions:** A persisted security/project lifecycle event identifies authorized recipients.

**Main success path:**

1. Kinetix creates in-app notices and dispatches minimal-content email through the delivery service.
2. It records status; unread chat uses a 15-minute digest, while essential security/payment/contract events dispatch immediately.

**Alternatives and failures:**

- Transient failures retry up to three times over ten minutes; failure remains visible to Admin.
- Email failure never rolls back committed contracts, acceptance or payments.

**Postconditions:** Durable notices/delivery status exist without leaking private content.

**Trace:** R18/R19; backend event.

## UC-63

**Record critical audit event**

**Level:** Supporting / automatic behavior.

**Participants:** No external initiator is required; the stored event/parent operation triggers this internal behavior..

**Trigger:** A critical operation or authorized Admin read/export requires an audit record.

**Preconditions:** A defined critical action/read/job/export/configuration event occurs.

**Main success path:**

1. Kinetix appends actor/target/time/outcome/reason/version/correlation references as required.
2. It retains immutable history while excluding passwords, tokens and raw sensitive evidence.

**Alternatives and failures:**

- Application roles cannot edit committed history; authorized Admin reads and exports are themselves recorded.

**Postconditions:** A traceable append-only event exists under the retention policy.

**Trace:** R19; backend event.

**Relationships:** UC-50 «include» UC-63; UC-52 «include» UC-63; UC-54 «include» UC-63.

## UC-64

**Apply proposal credit accounting**

**Level:** Supporting / automatic behavior.

**Participants:** No external initiator is required; the stored event/parent operation triggers this internal behavior..

**Trigger:** A proposal publication/update/invitation/refund event changes credit eligibility or allocation.

**Preconditions:** A proposal/invitation lifecycle event exists for a Freelancer account.

**Main success path:**

1. Kinetix determines priority-invitation exemption or available-credit reservation, charging once only on first publication.
2. It records qualifying refunds, reservation releases and idempotency keys; edits and priority invitations cost zero.

**Alternatives and failures:**

- Insufficient available credits blocks nonexempt publication.
- Cap includes available+reserved; owed refunds wait for capacity, while reward overflow is not accrued.

**Postconditions:** Credit balance, reservations and refund entitlements reconcile without duplicate charges.

**Trace:** R05; backend event.

**Relationships:** UC-39 «include» UC-64.

## UC-65

**Withdraw own proposal**

**Level:** User goal.

**Participants:** A05 Freelancer.

**Trigger:** The authorized actor chooses “Withdraw own proposal” in the relevant permitted view.

**Preconditions:** The Freelancer owns a noncontracted proposal or pending proposal draft.

**Main success path:**

1. Freelancer requests withdrawal of its own proposal.
2. Kinetix closes the application, retains version/history and releases any unpublished credit reservation.

**Alternatives and failures:**

- A published proposal's charged credit is not refunded for voluntary withdrawal.
- Contracted work cannot be withdrawn as a proposal; it uses cancellation/concern handling.

**Postconditions:** The application is Withdrawn without requiring a fresh AI screening or score.

**Trace:** R05/R08; M10.
