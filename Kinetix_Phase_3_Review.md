# Kinetix Phase 3 Mockup Review

Prepared: 26 October 2026  
Status: Phase 3 mockup package prepared for the user's review. Phase 4 is not started.

The user approved continuation from Phase 2. This package illustrates the fixed policy and actor/use case baseline in 22 distinct screens, with responsive desktop/mobile captures and state variants. It exceeds the requested minimum of ten mockups; variants do not count as additional distinct screens.

## Review files

- [PDF review pack](/home/hamzah/university/FYP/srs/output/pdf/Kinetix_Phase_3_Review.pdf).
- [Offline interactive mockups](/home/hamzah/university/FYP/srs/Kinetix_Phase_3_Mockups.html). Open in a browser; use the review toolbar to choose a screen/state.
- [Detailed field/state specifications](/home/hamzah/university/FYP/srs/phase3/Screen_State_Specifications.md) and [field/use case CSV](/home/hamzah/university/FYP/srs/phase3/Field_Use_Case_Mapping.csv).
- [Screen coverage CSV](/home/hamzah/university/FYP/srs/phase3/Screen_Coverage.csv), [structured screen model](/home/hamzah/university/FYP/srs/phase3/screen_model.json), and [visual system](/home/hamzah/university/FYP/srs/DESIGN.md).
- [Verification evidence](/home/hamzah/university/FYP/srs/phase3/Verification_Report.json), [local browser checks](/home/hamzah/university/FYP/srs/phase3/Browser_Verification.json), and [independent review with resolved findings](/home/hamzah/university/FYP/srs/phase3/Independent_Review.md).
- Governing [policy baseline](/home/hamzah/university/FYP/srs/Kinetix_Phase_1_Policy_Baseline.md) and [approved use case review](/home/hamzah/university/FYP/srs/Kinetix_Phase_2_Review.md).

## What is shown

Desktop captures use 1440x1000; mobile captures use the first 390x1000 viewport. The HTML adapts at 320, 390, 768 and 1440 pixels. Tall mobile forms scroll; wide data/kanban containers have their own labeled scrolling region. Screen/state selection and the synthetic-data notice sit outside the product interface.

All examples are synthetic. The local prototype demonstrates selected UI transitions and confirmation gates, without executing real authentication, identity review, provider calls, messaging, email or transfers. The screenshots are not implementation, research, usability or AI-accuracy results. Screen snapshots can illustrate different moments of the same example workflow.

## Screen inventory

| ID | Distinct mockup | Main role | Captured state variant |
| --- | --- | --- | --- |
| M01 | Account access | Visitor / Account Holder | Inline validation / invalid credentials |
| M02 | Role profiles and mock identity | Client / Freelancer | Activate Freelancer role |
| M03 | Reputation Passport and competence | Freelancer / permitted Client summary | Submit certificate evidence |
| M04 | Client dashboard | Client | In-app notifications |
| M05 | Freelancer dashboard | Freelancer | Earn-to-Bid history |
| M06 | Matched Opportunities | Freelancer | No eligible matches |
| M07 | ScopeScribe guided brief | Client | Milestone and acceptance details |
| M08 | PRD review and approval | Client | Posting checks pending / not published |
| M09 | Ranked talent and explanations | Client | Shortlist human confirmation |
| M10 | Project details and proposal | Freelancer | Required scoring unavailable |
| M11 | Proposal review and negotiation | Client / own applicant | Versioned counter-offer |
| M12 | Contract and amendment review | Both project parties | Proposed amendment / old version effective |
| M13 | Workspace and task board | Client / hired Freelancer | Funding gate blocks work start |
| M14 | Delivery, QA and acceptance | Client / hired Freelancer | Reasoned Client QA override |
| M15 | Milestone escrow and payments | Client / Freelancer as permitted | Project-wide escrow hold |
| M16 | Project chat and summaries | Both project parties | Party-approved summary |
| M17 | Support ticket and responses | Marketplace user / Admin | Admin triage and response |
| M18 | Feedback and policy suggestions | Marketplace user / Admin | One account vote already recorded |
| M19 | Platform and AI operations | Admin | 80% monthly token warning |
| M20 | Verification and moderation queue | Admin | Missing required score: publication blocked |
| M21 | Held-project review and settlement | Admin | Allocation recorded; another concern remains |
| M22 | AI registry, call history and audit | Admin | Token ceiling blocks new external AI calls |

## Important behavior preserved

- Public signup is Client/Freelancer; Admin is private and has no marketplace switcher. Own-project application is blocked by the account rule.
- A role profile must be complete before activation. Mock identity uses a declaration/synthetic reference, without real ID upload.
- PRD approval requires 14 core fields, 16/20 overall, explicit Client approval and valid posting screening before matching.
- Eligible wider proposals reserve one credit; priority Top-5 invitations/edits are free. Unavailable required checks stay pending and invisible.
- Both parties acknowledge the same initial contract/amendment. Pending amendments leave the effective version unchanged.
- Client QA override needs a returned result and reason; original QA stays intact. Missing QA cannot be overridden.
- Funding is milestone-specific. Both 8% fees use the same base. Acceptance remains separate from a committed simulated release.
- Concern holds are project-wide; Admin records purpose/reason, conserves allocations, and explicitly unfreezes only after all holding concerns resolve.
- Certificates/competency/credits follow accepted, fully paid, unfrozen project completion; partial/canceled work does not qualify.
- AI registry stays exactly 3 Agents and 9 Capabilities. Admin cannot invent a missing required output or silently edit historical scores.

## Phase 3 checkpoint

- [x] Draw all 22 distinct planned screens with meaningful data and role context.
- [x] Provide desktop/mobile exports and one captured state variant per screen.
- [x] Specify fields, actions, validation, alternative states and trace references.
- [x] Complete artifact/interaction/responsive verification and independent review.
- [ ] User reviews Phase 3 and requests changes or approves Phase 4.

After this review, Phase 4 writes the formal Chapter 2 requirements, backend event-response analysis, NFRs and interface requirements. Final Word assembly and rendered layout checks remain Phase 5.
