# Kinetix Phase 3 Screen and State Specifications

Version 1.0 | 26 October 2026 | Phase review artifact

Every name, project, file, score, status, date, metric and transaction below is a synthetic UI example. Screens show independent workflow snapshots, not a claim that every view exists at one instant. No provider, payment, email, verification or real account operation runs. These are interface origins for Phase 4 requirements, not implementation evidence.

Numbered markers 1-4 correspond to each screen's annotations. Field IDs identify controls or read-only values/groups. A field marked required may be conditionally required for its specific role/state/action; the validation column supplies that condition. Native controls and local transitions demonstrate selected behavior; service authorization, persistence and NFR acceptance remain future implementation work.

The standalone HTML includes all screen/state choices in a review toolbar outside the product UI. Role navigation stays within the illustrated persona; the toolbar can choose another synthetic persona for inspection. Mobile exports show the first 390x1000 viewport; inner content, tables and boards remain scrollable.

## Navigation and role boundaries

- Client: dashboard → project scope/PRD → talent/proposals → contract → workspace/QA/payments.
- Freelancer: dashboard → matched opportunities → own proposal/contract → funded workspace/submission/earnings.
- Admin: overview → review queues/held projects/support → governed registry and audit. No marketplace role switcher.
- Common: own profile, in-app notifications, own support and governance participation as authorized.
- Either project party can propose an amendment and edit task descriptions. Only the Client accepts delivery; only the hired Freelancer formally submits it.

## M01 Account access

**Role:** Visitor / Account Holder. **Primary action:** Sign in / create marketplace account.

**Use cases:** UC-01, UC-02, UC-03, UC-04, UC-05, UC-09. **Rules:** R02/R03/R18/R19.

![M01 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M01_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M01_mobile.png) · [State variant: Inline validation / invalid credentials](/home/hamzah/university/FYP/srs/phase3/screens/M01_variant.png)

**Annotations:**

1. Public registration offers Client or Freelancer only. Admin access uses the same sign-in entry after private provisioning.
2. Labeled email/password inputs support paste, keyboard focus and a visible password control; missing input stays beside its field.
3. Email confirmation and recovery are separate flows with single-use expiry and neutral recovery responses.
4. The role choice does not skip profile, email or mock-identity gates for marketplace actions.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M01-F01 | Email address | Email | Conditional / yes | Normalized unique email at registration; neutral recovery response. |
| M01-F02 | Password | Password | Conditional / yes | 15-128 characters; reject compromised values at the service boundary. |
| M01-F03 | Starting role | Choice | Conditional / yes | Client or Freelancer only; no Admin option. |
| M01-F04 | Display name | Text | Conditional / yes | Required for registration; saved to the shared profile. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| sign-in | Sign in |
| register | Public registration |
| confirmation | Email confirmation |
| recovery | Password recovery |
| invalid | Inline validation / invalid credentials |
| expired | Expired confirmation link |

**Source feature trace:** 7.1 FE-1, 7.9 FE-1.

## M02 Role profiles and mock identity

**Role:** Client / Freelancer. **Primary action:** Save profile / activate second role.

**Use cases:** UC-01, UC-06, UC-07, UC-08, UC-35. **Rules:** R02/R03/R05/R07/R15/R18/R19.

![M02 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M02_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M02_mobile.png) · [State variant: Activate Freelancer role](/home/hamzah/university/FYP/srs/phase3/screens/M02_variant.png)

**Annotations:**

1. Identity and email belong to one account; role-specific profiles and activation are separate.
2. An incomplete second role remains inactive. Activation is self-service after its required profile is complete.
3. Mock identity collects a declaration and synthetic reference, never a CNIC image, real ID or biometric.
4. Approval is an Admin decision. One-time credit grants are automatic/idempotent, not editable profile values.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M02-F01 | Display name | Text | Conditional / yes | Own shared profile only. |
| M02-F02 | Contact email | Read-only | Conditional / yes | Confirmation status cannot be self-awarded. |
| M02-F03 | Timezone | Choice | Conditional / yes | Default Asia/Karachi; dates are labeled PKT. |
| M02-F04 | Skills | Text | Conditional / yes | Required for Freelancer activation; normalized skill terms. |
| M02-F05 | Availability | Choice | Conditional / yes | Available, Limited or Unavailable. |
| M02-F06 | Minimum project budget (PKR) | Money | No | Nonnegative decimal; affects eligibility. |
| M02-F07 | Synthetic verification reference | Text | Conditional / yes | Synthetic reference and declaration only. |
| M02-F08 | Mock identity declaration | Checkbox | Conditional / yes | Required before request; no real identity document upload. |
| M02-F09 | Freelancer headline | Text | Conditional / yes | Required for Freelancer profile completion. |
| M02-F10 | Freelancer description | Long text | Conditional / yes | Required role description. |
| M02-F11 | Supported work category | Choice | Conditional / yes | At least one supported category for Freelancer activation. |
| M02-F12 | Client classification | Choice | Conditional / yes | Individual or Organization. |
| M02-F13 | Organization name | Text | No | Optional for an Organization Client. |
| M02-F14 | Portfolio reference | Text | No | Optional; raw private credentials are separate. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| profile | Client profile and shared identity |
| activate | Activate Freelancer role |
| activate-client | Activate Client role |
| freelancer | Freelancer profile |
| pending | Mock verification pending |
| incomplete | Second-role fields incomplete |

**Source feature trace:** 7.1 FE-1, 7.1 FE-2, 7.1 FE-3, 7.3 FE-7, 7.4 FE-5.

## M03 Reputation Passport and competence

**Role:** Freelancer / permitted Client summary. **Primary action:** Submit competence evidence / view completion certificate.

**Use cases:** UC-36, UC-37, UC-61. **Rules:** R03/R04/R05/R15/R19.

![M03 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M03_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M03_mobile.png) · [State variant: Submit certificate evidence](/home/hamzah/university/FYP/srs/phase3/screens/M03_variant.png)

**Annotations:**

1. The owner sees the evidence history; Clients receive permitted verified metadata without raw private uploads.
2. Synthetic example: three qualifying completions, 59 competency points and Silver tier; score provenance is visible.
3. Optional uploaded certificates require Admin approval. There is no built-in test-taking engine or invented issuer grade.
4. A project-linked certificate, verified completion and credit reward require all milestones accepted/paid and no hold.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M03-F01 | Skill or credential title | Text | Conditional / yes | Identify the competence evidence. |
| M03-F02 | Issuer | Text | Conditional / yes | Record the supplied issuer; do not invent test scores. |
| M03-F03 | Issue date | Date | Conditional / yes | Valid date not after expiry. |
| M03-F04 | Expiry date | Date | No | Optional; expired evidence loses its separate contribution. |
| M03-F05 | Evidence file | File | Conditional / yes | PDF/PNG/JPEG, at most 10 MB; private raw file. |
| M03-F06 | Credential reference | Text | No | Optional issuer/reference information. |
| M03-F07 | Relevant skills | Text | Conditional / yes | Identify the skills supported by the evidence. |
| M03-F08 | Issuer assessment score | Text | No | Only if explicitly evidenced by the external issuer; otherwise Not Assessed. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| passport | Owner Passport |
| evidence | Submit certificate evidence |
| client-summary | Permitted Client summary |
| pending | Evidence pending review |
| completion | Completed-project certificate |

**Source feature trace:** 7.1 FE-3, 7.1 FE-4, 7.1 FE-5, 7.4 FE-5, 7.8 FE-2.

## M04 Client dashboard

**Role:** Client. **Primary action:** Create a project / open next decision.

**Use cases:** UC-09, UC-17, UC-18. **Rules:** R03/R15/R16/R18/R19.

![M04 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M04_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M04_mobile.png) · [State variant: In-app notifications](/home/hamzah/university/FYP/srs/phase3/screens/M04_variant.png)

**Annotations:**

1. The role dashboard shows only the Client account's permitted projects and financial view.
2. Progress and health are distinct. A held project overrides its normal health label.
3. Next decisions lead to PRD, contract, QA or funding screens without granting Freelancer submission authority.
4. PDF/CSV export uses the same permissions; in-app and email delivery are shown separately.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M04-F01 | Project status filter | Choice | No | Filter the Client's own projects. |
| M04-F02 | Report format | Choice | Conditional / yes | PDF or CSV; at most 5,000 permitted rows. |
| M04-F03 | Notification state | Read-only | No | Unread/read state belongs to the current account. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| overview | Projects and next decisions |
| notifications | In-app notifications |
| empty | No projects yet |
| loading | Loading project data |
| error | Project data unavailable |

**Source feature trace:** 7.5 FE-6, 7.8 FE-1, 7.8 FE-2, 7.8 FE-4, 7.8 FE-5, 7.8 FE-6, 7.8 FE-7, 7.9 FE-1.

## M05 Freelancer dashboard

**Role:** Freelancer. **Primary action:** Open funded work / browse matched opportunities.

**Use cases:** UC-09, UC-17, UC-18, UC-40, UC-61. **Rules:** R03/R04/R05/R15/R16/R18/R19.

![M05 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M05_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M05_mobile.png) · [State variant: Earn-to-Bid history](/home/hamzah/university/FYP/srs/phase3/screens/M05_variant.png)

**Annotations:**

1. Work and earnings are role/ownership scoped. Held or funded money is not counted as settled income.
2. Available credits and reserved credits are displayed separately; initial 10, cost 1, completion +3 and one-time profile +2 remain fixed.
3. Synthetic completion/QA metrics are examples, not completed evaluation results.
4. Credit history identifies free priority invites, pending reservations and qualifying refunds; credits cannot be purchased.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M05-F01 | Work status filter | Choice | No | Own hired projects only. |
| M05-F02 | Report format | Choice | Conditional / yes | Own permitted PDF/CSV data. |
| M05-F03 | Credit history type | Choice | No | Charges, reservations, rewards and refunds are distinct. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| overview | Work, proposals and earnings |
| credits | Earn-to-Bid history |
| empty | No active work |
| loading | Loading role data |
| error | Role data unavailable |

**Source feature trace:** 7.1 FE-3, 7.1 FE-4, 7.4 FE-5, 7.5 FE-6, 7.8 FE-1, 7.8 FE-2, 7.8 FE-4, 7.8 FE-5, 7.8 FE-6, 7.8 FE-7, 7.9 FE-1.

## M06 Matched Opportunities

**Role:** Freelancer. **Primary action:** Open an eligible matched project.

**Use cases:** UC-38. **Rules:** R03/R07.

![M06 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M06_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M06_mobile.png) · [State variant: No eligible matches](/home/hamzah/university/FYP/srs/phase3/screens/M06_variant.png)

**Annotations:**

1. This is a personalized eligible feed, not an unrestricted public project board.
2. Priority Top-5 invitations explicitly cost zero; other eligible first proposals use one credit.
3. Self-owned projects and inactive/unverified/ineligible profiles are excluded by account-level checks.
4. Empty and unavailable results stay honest; no ineligible profiles or projects are inserted to fill a list.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M06-F01 | Search matched projects | Search | No | Search only the existing eligible feed. |
| M06-F02 | Work category | Choice | No | Filter eligible items; does not expand visibility. |
| M06-F03 | Invitation filter | Choice | No | All eligible or priority invitations only. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| feed | Eligible personalized feed |
| empty | No eligible matches |
| loading | Matching in progress |
| unavailable | Matching service unavailable |
| ineligible | Verification/profile gate |

**Source feature trace:** 7.3 FE-1, 7.3 FE-3, 7.3 FE-7.

## M07 ScopeScribe guided brief

**Role:** Client. **Primary action:** Save draft / generate reviewable PRD.

**Use cases:** UC-20, UC-21. **Rules:** R02/R06/R14/R19/R20.

![M07 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M07_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M07_mobile.png) · [State variant: Milestone and acceptance details](/home/hamzah/university/FYP/srs/phase3/screens/M07_variant.png)

**Annotations:**

1. A private draft can be saved incomplete; generation never treats invented values as confirmed requirements.
2. Budgets use PKR, dates show PKT, and project milestones share one hired Freelancer.
3. Deliverables, measurable acceptance criteria and a visible revision allowance belong to the scope.
4. Generation can queue/fail without losing the brief. A generated PRD still needs Client approval and screening.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M07-F01 | Project title | Text | Conditional / yes | Required core PRD item. |
| M07-F02 | Work category | Choice | Conditional / yes | Supported work category. |
| M07-F03 | Problem and goals | Long text | Conditional / yes | Required; actual Client input. |
| M07-F04 | Project budget (PKR) | Money | Conditional / yes | Positive base budget; milestone bases must sum to it. |
| M07-F05 | Delivery deadline (PKT) | Date | Conditional / yes | Milestone dates fit this deadline. |
| M07-F06 | Target users | Text | Conditional / yes | Required core PRD item. |
| M07-F07 | Deliverables | Long text | Conditional / yes | Named outputs; no open-ended invented scope. |
| M07-F08 | Constraints and exclusions | Long text | Conditional / yes | Explicit None is allowed when confirmed. |
| M07-F09 | Required skills | Text | Conditional / yes | Normalized required skill terms. |
| M07-F10 | Revisions per milestone | Integer | Conditional / yes | Initial visible default 2; mutually agreed later. |
| M07-F11 | Milestone title | Text | Conditional / yes | Named milestone deliverable. |
| M07-F12 | Milestone base (PKR) | Money | Conditional / yes | All milestone bases sum to project budget. |
| M07-F13 | Milestone date (PKT) | Date | Conditional / yes | Within project deadline. |
| M07-F14 | Milestone acceptance criteria | Long text | Conditional / yes | Observable mandatory pass conditions. |
| M07-F15 | Explicit exclusions | Long text | Conditional / yes | Confirmed None is permitted; do not invent exclusions. |
| M07-F16 | Overall success criteria | Long text | Conditional / yes | Required core PRD item. |
| M07-F17 | Technical preferences | Text | No | Optional checklist item 15. |
| M07-F18 | Reference assets | Text | No | Optional checklist item 16. |
| M07-F19 | Dependencies | Text | No | Optional checklist item 17. |
| M07-F20 | Risks and assumptions | Text | No | Optional checklist item 18. |
| M07-F21 | Communication preferences | Text | No | Optional checklist item 19. |
| M07-F22 | Preferred start window | Text | No | Optional checklist item 20. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| brief | Guided brief editor |
| milestones | Milestone and acceptance details |
| missing | Required-field validation |
| generating | PRD generation queued |
| unavailable | Generation unavailable / retry |

**Source feature trace:** 7.1 FE-6, 7.2 FE-1, 7.2 FE-2, 7.2 FE-3, 7.2 FE-4, 7.2 FE-5, 7.2 FE-6, 7.3 FE-2, 7.4 FE-4, 7.7 FE-5, 7.9 FE-3, 7.9 FE-4, 7.10 FE-1, 7.10 FE-2, 7.10 FE-3, 7.10 FE-7.

## M08 PRD review and approval

**Role:** Client. **Primary action:** Approve version and submit posting checks.

**Use cases:** UC-21, UC-22. **Rules:** R02/R03/R06/R08/R14/R19/R20.

![M08 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M08_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M08_mobile.png) · [State variant: Posting checks pending / not published](/home/hamzah/university/FYP/srs/phase3/screens/M08_variant.png)

**Annotations:**

1. The gate needs all 14 core fields, at least 16/20 structured checklist items, explicit Client approval and successful posting screening.
2. Clarity, budget realism and scope-creep are separately labeled advice/indicators; they do not replace the checklist gate.
3. The Client reviews the exact PRD version. Later locked changes use a mutually approved amendment.
4. Pending/held/unavailable screening prevents publication and matching; retries preserve the draft.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M08-F01 | PRD version | Read-only | Conditional / yes | The exact version is retained with approval. |
| M08-F02 | Checklist coverage | Read-only | Conditional / yes | All 14 core; at least 16 of 20 total. |
| M08-F03 | Client approval acknowledgment | Checkbox | Conditional / yes | Explicit review/approval of the shown version. |
| M08-F04 | Posting screening status | Read-only | Conditional / yes | No missing-output or pending-screening bypass. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| review | Ready for Client review |
| pending | Posting checks pending / not published |
| approved | Approved and checks cleared |
| incomplete | Core/checklist gate failed |
| unavailable | Required screening unavailable |

**Source feature trace:** 7.1 FE-6, 7.2 FE-2, 7.2 FE-3, 7.2 FE-4, 7.2 FE-5, 7.2 FE-6, 7.2 FE-7, 7.3 FE-1, 7.3 FE-2, 7.4 FE-1, 7.4 FE-4, 7.7 FE-5, 7.9 FE-3, 7.9 FE-4, 7.10 FE-1, 7.10 FE-2, 7.10 FE-3, 7.10 FE-7.

## M09 Ranked talent and explanations

**Role:** Client. **Primary action:** Review candidate / confirm shortlist or invite.

**Use cases:** UC-23, UC-24. **Rules:** R03/R05/R07/R14/R19/R20.

![M09 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M09_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M09_mobile.png) · [State variant: Shortlist human confirmation](/home/hamzah/university/FYP/srs/phase3/screens/M09_variant.png)

**Annotations:**

1. A stored ranking is tied to the approved PRD/configuration version; refresh is not continuous live reranking.
2. Up to five eligible candidates receive priority invitations. Low-confidence shortlists require Client confirmation first.
3. A match explanation shows relevant public evidence and score factors, not private risk/contact data.
4. Shortlist/reject/invite feedback is recorded without automatically retraining or awarding a contract.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M09-F01 | Candidate filter | Choice | No | Only stored eligible candidates. |
| M09-F02 | Candidate decision | Choice | Conditional / yes | Shortlist, reject or invite; no contract award here. |
| M09-F03 | Shortlist confirmation | Checkbox | Conditional / yes | Required when the returned shortlist is below threshold. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| matches | Stored eligible ranking |
| low-confidence | Shortlist human confirmation |
| empty | No eligible candidates |
| unavailable | Matching unavailable / retry |

**Source feature trace:** 7.1 FE-6, 7.3 FE-1, 7.3 FE-2, 7.3 FE-3, 7.3 FE-4, 7.3 FE-5, 7.3 FE-6, 7.3 FE-7, 7.4 FE-4, 7.7 FE-5, 7.9 FE-3, 7.9 FE-4, 7.10 FE-1, 7.10 FE-2, 7.10 FE-3, 7.10 FE-7.

## M10 Project details and proposal

**Role:** Freelancer. **Primary action:** Submit version for required checks.

**Use cases:** UC-39, UC-40, UC-65. **Rules:** R02/R03/R05/R07/R08/R14/R19/R20.

![M10 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M10_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M10_mobile.png) · [State variant: Required scoring unavailable](/home/hamzah/university/FYP/srs/phase3/screens/M10_variant.png)

**Annotations:**

1. Proposal access checks the active verified profile, current project eligibility and account-level self-application ban.
2. The invitation origin shows zero or one-credit cost before submission; edits do not charge again.
3. Required scam/spam screening and proposal scoring finish before visibility. Missing output stays pending without manual-score bypass.
4. Withdrawal is separate from submission, preserves history, and does not run a new score or refund a published voluntary withdrawal.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M10-F01 | Proposed approach | Long text | Conditional / yes | Relevant approach against the approved PRD. |
| M10-F02 | Proposed base amount (PKR) | Money | Conditional / yes | Positive amount; both 8% fee effects are disclosed. |
| M10-F03 | Delivery date (PKT) | Date | Conditional / yes | Valid date consistent with offered terms. |
| M10-F04 | Relevant evidence links | Text | No | Permitted portfolio/evidence references. |
| M10-F05 | Revision allowance | Integer | Conditional / yes | Visible offered count; initial example 2. |
| M10-F06 | Proposal visibility | Read-only | Conditional / yes | Only after valid required checks/scoring. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| invited | Priority invitation, zero credits |
| credit-cost | Wider eligible application, one credit |
| pending | Pending checks and scoring |
| unavailable | Required scoring unavailable |
| submitted | Published proposal |
| withdrawn | Withdrawn application |
| invalid | Required proposal field missing |

**Source feature trace:** 7.1 FE-6, 7.3 FE-2, 7.3 FE-3, 7.4 FE-1, 7.4 FE-4, 7.4 FE-5, 7.7 FE-5, 7.8 FE-2, 7.9 FE-3, 7.9 FE-4, 7.10 FE-1, 7.10 FE-3, 7.10 FE-7.

## M11 Proposal review and negotiation

**Role:** Client / own applicant. **Primary action:** Review offer / select one proposal for draft contract.

**Use cases:** UC-25, UC-26, UC-27. **Rules:** R08/R09/R14/R19/R20.

![M11 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M11_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M11_mobile.png) · [State variant: Versioned counter-offer](/home/hamzah/university/FYP/srs/phase3/screens/M11_variant.png)

**Annotations:**

1. Only screened/scored published proposals appear to the owning Client; viewing uses stored scores.
2. Filters distinguish proposal score, price, delivery, verification and status.
3. A counter-offer versions amount/date/revisions/clarification. It is not yet an effective contract.
4. Only one pending selected contract is allowed; one Freelancer covers the whole project.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M11-F01 | Proposal sort | Choice | No | Stored score, amount, date, verification or status. |
| M11-F02 | Counter-offer base (PKR) | Money | Conditional / yes | Positive agreed base; versioned offer. |
| M11-F03 | Counter-offer date (PKT) | Date | Conditional / yes | Within mutually proposed terms. |
| M11-F04 | Revision allowance | Integer | Conditional / yes | Explicit versioned term. |
| M11-F05 | Deliverable clarification | Long text | No | Material PRD changes require Client reapproval. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| proposals | Client proposal list |
| counteroffer | Versioned counter-offer |
| freelancer | Own counter-offer review |
| pending-update | Previous valid version / edit pending |

**Source feature trace:** 7.1 FE-6, 7.3 FE-2, 7.4 FE-2, 7.4 FE-3, 7.4 FE-4, 7.4 FE-6, 7.7 FE-5, 7.9 FE-3, 7.9 FE-4, 7.10 FE-1, 7.10 FE-3, 7.10 FE-7.

## M12 Contract and amendment review

**Role:** Both project parties. **Primary action:** Acknowledge exact version / propose amendment.

**Use cases:** UC-14, UC-15, UC-27, UC-28. **Rules:** R09/R11/R12/R14/R19/R20.

![M12 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M12_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M12_mobile.png) · [State variant: Proposed amendment / old version effective](/home/hamzah/university/FYP/srs/phase3/screens/M12_variant.png)

**Annotations:**

1. Both parties must acknowledge the identical version before it locks and opens the workspace.
2. Changing a draft invalidates acknowledgments for the new version; one acknowledgment is insufficient.
3. Either party can propose an amendment. Current terms remain effective until mutual approval.
4. Accepted/paid history is immutable; extra work needs funding, and held funds cannot be altered through an amendment.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M12-F01 | Contract version | Read-only | Conditional / yes | Same version for both acknowledgments. |
| M12-F02 | Review acknowledgment | Checkbox | Conditional / yes | Explicit party acknowledgment; never impersonate the other party. |
| M12-F03 | Amendment reason | Long text | Conditional / yes | Explain changed unaccepted scope/terms. |
| M12-F04 | Revised milestone base (PKR) | Money | Conditional / yes | Only eligible unaccepted work; preserve paid amounts. |
| M12-F05 | Amendment acknowledgment | Checkbox | Conditional / yes | Both parties on the same new version. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| review | Initial version review |
| awaiting-other | One acknowledgment only |
| freelancer | Selected Freelancer acknowledgment |
| locked | Both acknowledged same version |
| amendment | Proposed amendment / old version effective |
| held-amendment | Held funds prevent activation |

**Source feature trace:** 7.1 FE-6, 7.2 FE-7, 7.3 FE-2, 7.4 FE-4, 7.4 FE-6, 7.4 FE-7, 7.5 FE-1, 7.5 FE-5, 7.7 FE-5, 7.9 FE-3, 7.9 FE-4, 7.10 FE-1, 7.10 FE-3, 7.10 FE-5, 7.10 FE-7.

## M13 Workspace and task board

**Role:** Client / hired Freelancer. **Primary action:** Create task / start funded work / submit work.

**Use cases:** UC-12, UC-16. **Rules:** R09/R10/R19.

![M13 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M13_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M13_mobile.png) · [State variant: Funding gate blocks work start](/home/hamzah/university/FYP/srs/phase3/screens/M13_variant.png)

**Annotations:**

1. Both project parties may create/edit task descriptions; task edits do not change contractual criteria, amount or dates.
2. Only the hired Freelancer starts work or formally submits delivery, with milestone funding required first.
3. Six task states remain distinct from milestone states. QA can evaluate submitted tasks before payment-dependent completion.
4. Versioned PRD/contract context and activity are visible; progress uses milestone value, QA and Client acceptance.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M13-F01 | Milestone filter | Choice | Conditional / yes | Tasks belong to an effective milestone. |
| M13-F02 | Task title | Text | Conditional / yes | Create/edit description only. |
| M13-F03 | Task description | Long text | No | Cannot silently amend contractual terms. |
| M13-F04 | Task state | Read-only / action | Conditional / yes | Role/state gates control transitions. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| board | Contracted workspace |
| unfunded | Funding gate blocks work start |
| add-task | Create/edit task description |
| client | Client task management |

**Source feature trace:** 7.5 FE-1, 7.5 FE-2, 7.5 FE-4, 7.5 FE-7, 7.7 FE-4.

## M14 Delivery, QA and acceptance

**Role:** Client / hired Freelancer. **Primary action:** Submit delivery / accept or request revision.

**Use cases:** UC-30, UC-31, UC-32, UC-33, UC-41, UC-42. **Rules:** R09/R10/R11/R13/R14/R19/R20.

![M14 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M14_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M14_mobile.png) · [State variant: Reasoned Client QA override](/home/hamzah/university/FYP/srs/phase3/screens/M14_variant.png)

**Annotations:**

1. The original returned QA score, verdict, confidence and criteria gaps are retained against the submitted version.
2. Failed or low-confidence QA can be accepted only with an explicit Client override and reason; missing QA cannot be overridden.
3. Acceptance records Approved, not Paid. Funding and project-wide holds independently gate release.
4. Freelancer uploads follow file/storage limits. Allowed revisions preserve prior reports; extra scope uses an amendment.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M14-F01 | Delivery files | File | Conditional / yes | Allowed project formats; 50 MB/file, 20 files/submission, 500 MB/project. |
| M14-F02 | Submission notes | Long text | No | Refer to agreed acceptance evidence. |
| M14-F03 | QA verdict and confidence | Read-only | Conditional / yes | Preserve original result and version. |
| M14-F04 | Client override reason | Long text | Conditional / yes | Required only for failed/uncertain QA acceptance. |
| M14-F05 | Override confirmation | Checkbox | Conditional / yes | Acknowledge known result; cannot bypass funding/hold. |
| M14-F06 | Revision reason | Long text | Conditional / yes | Identify unmet agreed criteria and allowed round. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| failed | Client review of returned failed QA |
| override | Reasoned Client QA override |
| pending | QA output unavailable / pending |
| passed | Returned pass / explicit Client acceptance |
| low-confidence | Returned pass with uncertain QA |
| freelancer | Freelancer upload/submission |
| accepted | Approved, payment eligibility rechecked |
| accepted-held | Accepted but escrow remains held |
| revision | Revision requested |

**Source feature trace:** 7.1 FE-6, 7.3 FE-2, 7.4 FE-4, 7.5 FE-3, 7.5 FE-5, 7.6 FE-3, 7.7 FE-1, 7.7 FE-2, 7.7 FE-3, 7.7 FE-4, 7.7 FE-5, 7.7 FE-6, 7.7 FE-7, 7.9 FE-3, 7.9 FE-4, 7.10 FE-1, 7.10 FE-2, 7.10 FE-3, 7.10 FE-5, 7.10 FE-7.

## M15 Milestone escrow and payments

**Role:** Client / Freelancer as permitted. **Primary action:** Confirm simulated funding / raise project concern.

**Use cases:** UC-19, UC-29, UC-34. **Rules:** R03/R05/R11/R12/R16/R18/R19.

![M15 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M15_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M15_mobile.png) · [State variant: Project-wide escrow hold](/home/hamzah/university/FYP/srs/phase3/screens/M15_variant.png)

**Annotations:**

1. Separate milestone allocations show base, funding, held, paid and refunded values in PKR.
2. For Rs 10,000 base: Client funds 10,800, Freelancer receives 9,200, platform fees total 1,600.
3. A valid deduplicated test-provider confirmation funds work; a failed/canceled callback does not.
4. Either project party can raise a reasoned concern. All unsettled project escrow freezes; normal approval cannot unfreeze it.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M15-F01 | Milestone allocation | Choice | Conditional / yes | Fund the selected effective milestone only. |
| M15-F02 | Agreed base (PKR) | Read-only | Conditional / yes | Both 8% fees use this base. |
| M15-F03 | Funding confirmation | Checkbox | Conditional / yes | Explicit simulated total/fee acknowledgment. |
| M15-F04 | Concern reason | Long text | Conditional / yes | Required for project-wide hold request. |
| M15-F05 | Financial history | Read-only | Conditional / yes | Own/party-permitted invoices and states only. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| funding | Client funding preview |
| funded | Verified simulated funding |
| held | Project-wide escrow hold |
| freelancer | Freelancer financial view |
| failed | Test funding failed / retry |

**Source feature trace:** 7.6 FE-1, 7.6 FE-2, 7.6 FE-4, 7.6 FE-5, 7.6 FE-6, 7.6 FE-7.

## M16 Project chat and summaries

**Role:** Both project parties. **Primary action:** Send a message / review uncertain summary.

**Use cases:** UC-13, UC-43. **Rules:** R14/R17/R18/R19.

![M16 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M16_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M16_mobile.png) · [State variant: Party-approved summary](/home/hamzah/university/FYP/srs/phase3/screens/M16_variant.png)

**Annotations:**

1. Chat, mentions, original messages and file references remain inside the authorized project thread.
2. A summary trigger counts 50 new human messages, excluding generated/system entries.
3. One party reviews a low-confidence summary before pinning. High-confidence results may pin automatically.
4. Summary decisions preserve original chat and cannot create tasks, change terms, translate messages or release money.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M16-F01 | Message | Long text | Conditional / yes | Nonempty human message; authenticated project thread. |
| M16-F02 | File reference | Text | No | Only permitted project file references. |
| M16-F03 | Summary confidence | Read-only | Conditional / yes | Operational heuristic, not proof of correctness. |
| M16-F04 | Summary decision | Choice | Conditional / yes | Approve/pin or reject; project parties only. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| summary-review | Below-threshold summary review |
| pinned | Party-approved summary |
| rejected | Unpinned rejected summary |
| summary-unavailable | Summary unavailable, chat usable |

**Source feature trace:** 7.5 FE-5, 7.9 FE-1, 7.9 FE-4, 7.9 FE-5, 7.10 FE-3, 7.10 FE-5.

## M17 Support ticket and responses

**Role:** Marketplace user / Admin. **Primary action:** Send reply / create ticket / record Admin resolution.

**Use cases:** UC-10, UC-19, UC-48. **Rules:** R05/R12/R14/R17/R18/R19/R20.

![M17 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M17_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M17_mobile.png) · [State variant: Admin triage and response](/home/hamzah/university/FYP/srs/phase3/screens/M17_variant.png)

**Annotations:**

1. Users see their own ticket history; Admin handles category, priority, response and state.
2. Unavailable triage leaves an untriaged visible ticket. Admin can correct returned suggestions with a reason.
3. Reopen within seven days; later requests become linked follow-ups. The 24-hour unanswered flag is not a staffed SLA.
4. A payment concern uses its explicit action and project hold flow; ticket text alone does not move funds.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M17-F01 | Ticket subject | Text | Conditional / yes | Account, technical or payment request. |
| M17-F02 | Category | Choice | Conditional / yes | Account, technical, payment or policy feedback. |
| M17-F03 | Description or reply | Long text | Conditional / yes | Relevant permitted context; no secrets. |
| M17-F04 | Admin priority | Choice | Conditional / yes | Admin only; correction needs a reason. |
| M17-F05 | Admin decision reason | Long text | Conditional / yes | For corrected priority/resolution. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| ticket | Owner ticket history |
| new | New support request |
| admin | Admin triage and response |
| untriaged | AI triage unavailable |
| reopen | Reopen within seven days |

**Source feature trace:** 7.1 FE-6, 7.3 FE-2, 7.4 FE-4, 7.6 FE-6, 7.6 FE-7, 7.7 FE-5, 7.9 FE-2, 7.9 FE-3, 7.9 FE-4, 7.10 FE-1, 7.10 FE-3, 7.10 FE-7.

## M18 Feedback and policy suggestions

**Role:** Marketplace user / Admin. **Primary action:** Submit suggestion / vote once per account.

**Use cases:** UC-11, UC-49. **Rules:** R17/R19.

![M18 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M18_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M18_mobile.png) · [State variant: One account vote already recorded](/home/hamzah/university/FYP/srs/phase3/screens/M18_variant.png)

**Annotations:**

1. Feature and policy suggestions have visible Submitted/Under Review/Accepted/Rejected status.
2. One account gets one vote, even when it holds both marketplace roles.
3. Issue reporting routes to support rather than becoming a public dispute forum.
4. Admin moderation records a reason; no extra AI moderation function is added.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M18-F01 | Suggestion title | Text | Conditional / yes | Feature or policy suggestion. |
| M18-F02 | Suggestion details | Long text | Conditional / yes | Describe the proposed improvement. |
| M18-F03 | Suggestion type | Choice | Conditional / yes | Feature or policy; issues use support. |
| M18-F04 | Moderation reason | Long text | Conditional / yes | Admin only for hide/restore/status decision. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| feedback | Suggestion list |
| voted | One account vote already recorded |
| suggestion | Create suggestion |
| admin | Admin moderation and status |

**Source feature trace:** 7.9 FE-6, 7.9 FE-7.

## M19 Platform and AI operations

**Role:** Admin. **Primary action:** Open review queue / inspect permitted report.

**Use cases:** UC-09, UC-17, UC-18, UC-53. **Rules:** R03/R14/R15/R16/R18/R19.

![M19 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M19_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M19_mobile.png) · [State variant: 80% monthly token warning](/home/hamzah/university/FYP/srs/phase3/screens/M19_variant.png)

**Annotations:**

1. Admin metrics separate funding/held/recognized fees and never call deposits revenue.
2. Technical schema-valid completion and human agreement use separate labels and denominators.
3. Human agreement remains Not evaluated; all visible operational numbers are synthetic examples.
4. Usage, confidence, interventions, fraud, QA and held-fund queues lead to purpose-authorized review.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M19-F01 | Reporting period | Choice | Conditional / yes | Label the period and denominators. |
| M19-F02 | Report format | Choice | Conditional / yes | Authorized PDF/CSV, at most 5,000 rows. |
| M19-F03 | AI budget usage | Read-only | Conditional / yes | Warn at 80%; hold new external calls at 100%. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| overview | Synthetic operational dashboard |
| budget-warning | 80% monthly token warning |
| loading | Metrics loading |
| error | Metrics unavailable |

**Source feature trace:** 7.5 FE-6, 7.8 FE-1, 7.8 FE-2, 7.8 FE-3, 7.8 FE-4, 7.8 FE-5, 7.8 FE-6, 7.8 FE-7, 7.9 FE-1, 7.10 FE-6.

## M20 Verification and moderation queue

**Role:** Admin. **Primary action:** Record a reasoned Admin review decision.

**Use cases:** UC-44, UC-45, UC-46, UC-47, UC-49. **Rules:** R02/R03/R04/R05/R08/R14/R15/R17/R19.

![M20 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M20_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M20_mobile.png) · [State variant: Missing required score: publication blocked](/home/hamzah/university/FYP/srs/phase3/screens/M20_variant.png)

**Annotations:**

1. Separate queues distinguish mock identity, private skill evidence, content screening and account enforcement.
2. Returned suspicious/uncertain outputs can be reviewed with a reason, while mandatory fields still need correction.
3. An unavailable required screen/score cannot be invented or bypassed by Admin approval.
4. Account restriction is an explicit human decision; a CAP-07 score alone never enforces it.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M20-F01 | Review queue | Choice | Conditional / yes | Identity, evidence, submissions or account flags. |
| M20-F02 | Synthetic verification reference | Read-only | Conditional / yes | No real ID image/biometric collection. |
| M20-F03 | Existing risk/score output | Read-only | Conditional / yes | Returned provenance/confidence; absent output stays pending. |
| M20-F04 | Admin review reason | Long text | Conditional / yes | Required for approve/reject/enforcement decisions. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| identity | Mock declaration/reference review |
| evidence | Private competence evidence |
| proposal | Returned suspicious/uncertain result |
| unavailable | Missing required score: publication blocked |
| account | Reasoned account enforcement |

**Source feature trace:** 7.1 FE-1, 7.1 FE-2, 7.1 FE-4, 7.1 FE-6, 7.3 FE-7, 7.5 FE-5, 7.9 FE-7, 7.10 FE-5.

## M21 Held-project review and settlement

**Role:** Admin. **Primary action:** Confirm held-fund disposition / explicitly unfreeze.

**Use cases:** UC-50, UC-51. **Rules:** R03/R11/R12/R19.

![M21 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M21_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M21_mobile.png) · [State variant: Allocation recorded; another concern remains](/home/hamzah/university/FYP/srs/phase3/screens/M21_variant.png)

**Annotations:**

1. Admin first records a support/fraud/payment purpose before reading project PRD, contract, chat, files, QA or payments.
2. Release, refund and partial settlement are alternative dispositions; paid history cannot be clawed back automatically.
3. With M=10,000 and E=4,000: Freelancer net 3,680, Client refund 6,480, fees 640; total equals funded 10,800.
4. All holding concerns must be resolved before explicit unfreeze. Partial settlement is not a successful-project award.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M21-F01 | Review purpose | Choice | Conditional / yes | Support, fraud or payment; access is logged. |
| M21-F02 | Settlement outcome | Choice | Conditional / yes | Full earned release, full refund or final partial settlement. |
| M21-F03 | Earned base E (PKR) | Money | Conditional / yes | 0 <= E <= funded base M; no duplicate disposition. |
| M21-F04 | Settlement reason | Long text | Conditional / yes | Required and retained with outcome. |
| M21-F05 | Allocation confirmation | Checkbox | Conditional / yes | Acknowledge conserved amounts and final disposition. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| settlement | Final partial allocation preview |
| settled-held | Allocation recorded; another concern remains |
| ready-unfreeze | All holding concerns resolved |
| invalid | Missing reason / invalid earned base |

**Source feature trace:** 7.1 FE-7, 7.5 FE-7, 7.6 FE-4, 7.6 FE-5, 7.6 FE-6, 7.6 FE-7, 7.10 FE-5, 7.10 FE-7.

## M22 AI registry, call history and audit

**Role:** Admin. **Primary action:** Review configuration / save a future version.

**Use cases:** UC-52, UC-53, UC-54. **Rules:** R14/R16/R19/R20.

![M22 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M22_desktop.png)

[Mobile first viewport](/home/hamzah/university/FYP/srs/phase3/screens/M22_mobile.png) · [State variant: Token ceiling blocks new external AI calls](/home/hamzah/university/FYP/srs/phase3/screens/M22_variant.png)

**Annotations:**

1. The registry contains exactly AG-01..03 and CAP-01..09, with threshold, trigger, human gate and usage metadata.
2. Configuration edits apply to future jobs under an audited version; saved historical scores remain unchanged.
3. At the 1,000,000-token monthly ceiling, required-check workflows stay pending while ordinary account/history/chat remain usable.
4. AI input references, outputs, acknowledgments and authorized Admin reads/exports are audited without raw secrets or identity files.

**Field/control specification:**

| Field ID | Label | Type | Required | Validation / visibility |
| --- | --- | --- | --- | --- |
| M22-F01 | Registry function | Choice | Conditional / yes | Fixed 12 functions; cannot add a thirteenth. |
| M22-F02 | Confidence threshold | Decimal | Conditional / yes | 0-1; human gates remain in force. |
| M22-F03 | Monthly provider token budget | Integer | Conditional / yes | Initial 1,000,000; audited configuration change. |
| M22-F04 | Configuration reason | Long text | Conditional / yes | Required; versioned future effect. |
| M22-F05 | Audit purpose | Text | Conditional / yes | Required operational purpose for authorized inspection/export. |
| M22-F06 | Module | Read-only | Conditional / yes | Selected function module. |
| M22-F07 | Tier / identifier | Read-only | Conditional / yes | Agent or Capability, using the fixed registry ID. |
| M22-F08 | Trigger | Read-only | Conditional / yes | Explicit event requesting the selected function. |
| M22-F09 | Output type | Read-only | Conditional / yes | Validated returned output type. |
| M22-F10 | Human gate | Read-only | Conditional / yes | Required acknowledgment or review; cannot bypass mandatory output. |

**Reviewable states:**

| State key | Meaning |
| --- | --- |
| registry | Fixed 3 Agents / 9 Capabilities |
| call-history | Versioned output/approval history |
| audit | Purpose-based append-only audit inspection |
| budget-hold | Token ceiling blocks new external AI calls |
| configuration | Versioned configuration draft |

**Source feature trace:** 7.1 FE-7, 7.5 FE-7, 7.8 FE-3, 7.8 FE-4, 7.8 FE-6, 7.8 FE-7, 7.10 FE-1, 7.10 FE-4, 7.10 FE-6, 7.10 FE-7.

