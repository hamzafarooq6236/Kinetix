# Chapter 5: Testing and Evaluation

This chapter describes how increment 1 was tested. It covers the four implemented modules. Modules that are only designed were not tested. Every result in this chapter comes from an executed test of 15 December 2026.

In total 118 automated tests were executed. They cover 95 test cases, because some test cases run with several inputs. 118 tests passed and 0 test cases failed.

## Unit Testing

Unit tests check the business rules as isolated functions without a database. The tables below present the most important functions. All unit tests are part of the automated suite.

### Unit Testing 1: checkPassword() with lengths at the limits

**Testing objective:** To ensure that only passwords of permitted length are accepted and that a known compromised password is refused.

Table: Unit test of checkPassword()

| No. | Test case | Attribute and value | Expected result | Actual result |
| --- | --- | --- | --- | --- |
| 1 | Password below the minimum | 14 characters | Rejected | Rejected |
| 2 | Password at the minimum | 15 characters | Accepted | Accepted |
| 3 | Password at the maximum | 128 characters | Accepted | Accepted |
| 4 | Password above the maximum | 129 characters | Rejected | Rejected |
| 5 | Compromised password | passwordpassword | Rejected | Rejected |

### Unit Testing 2: gate() with complete and incomplete briefs

**Testing objective:** To ensure that a PRD passes only with all 14 core items and at least 16 of 20 items.

Table: Unit test of gate()

| No. | Test case | Attribute and value | Expected result | Actual result |
| --- | --- | --- | --- | --- |
| 1 | Complete brief | 14 core, 16 total | Passed, coverage 80 | Passed, coverage 80 |
| 2 | Too few items | 14 core, 15 total | Not passed | Not passed |
| 3 | Core item missing | 13 core, 16 total | Not passed, item named | Not passed, item named |
| 4 | Wrong milestone sum | Budget 30000.01, sum 30000 | Milestone item open | Milestone item open |
| 5 | Late milestone | One day after the deadline | Milestone item open | Milestone item open |

### Unit Testing 3: budgetRating() at the rating limits

**Testing objective:** To ensure that the budget rating changes exactly at 50 and 80 percent of the median.

Table: Unit test of budgetRating() with a median of 10,000

| No. | Test case | Attribute and value | Expected result | Actual result |
| --- | --- | --- | --- | --- |
| 1 | Just below 50 percent | 4,999 | Significantly Below Market | Significantly Below Market |
| 2 | Exactly 50 percent | 5,000 | Low | Low |
| 3 | Just below 80 percent | 7,999 | Low | Low |
| 4 | Exactly 80 percent | 8,000 | Realistic | Realistic |
| 5 | No samples | 5,000 without samples | Insufficient sample data | Insufficient sample data |

### Unit Testing 4: rank() with known component values

**Testing objective:** To ensure that the weights, the minimum total and the order of equal candidates are correct.

Table: Unit test of rank()

| No. | Test case | Attribute and value | Expected result | Actual result |
| --- | --- | --- | --- | --- |
| 1 | Newcomer | Relevance 80, verification 50, availability 100, reputation 50 | Total 75 | Total 75 |
| 2 | Best values | All components 100 | Total 100 | Total 100 |
| 3 | Weak candidate | Relevance 10, limited availability | Not listed | Not listed |
| 4 | Equal totals | References a and c | a before c | a before c |

### Unit Testing 5: competencyPoints() and badgeFor()

**Testing objective:** To ensure that points follow the approved formula and that certificates alone cannot earn a badge.

Table: Unit test of competencyPoints() and badgeFor()

| No. | Test case | Attribute and value | Expected result | Actual result |
| --- | --- | --- | --- | --- |
| 1 | SRS example | One project, QA 79, one certificate | 22 points | 22 points |
| 2 | Certificates only | No project, six certificates | 20 points, New | 20 points, New |
| 3 | Enough points, too few projects | Two projects, 45 points | Bronze | Bronze |
| 4 | Silver limit | Three projects, 45 points | Silver | Silver |

## Functional Testing

Functional tests check the features through the real interface in a browser. The tests use the production build and a separate test database.

### Functional Testing 1: Access for different roles

**Objective:** To ensure that each role reaches only its own pages.

Table: Functional test of role access

| No. | Test case | Attribute and value | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- | --- |
| 1 | Visitor opens protected pages | Four addresses without a session | Sign in page | Sign in page | Pass |
| 2 | Client signs in | Confirmed Client account | Client dashboard | Client dashboard | Pass |
| 3 | Administrator signs in | Administrator account | Review queues | Review queues | Pass |
| 4 | Freelancer opens an Administrator page | /admin/queue | Redirect to own dashboard | Redirect to own dashboard | Pass |
| 5 | Freelancer opens a Client's project | Address of the project | Page not found | Page not found | Pass |

### Functional Testing 2: Registration and verification

**Objective:** To ensure that a new user can complete every step before marketplace access.

Table: Functional test of registration and verification

| No. | Test case | Attribute and value | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- | --- |
| 1 | Register as Client | Valid data | Request to check email | Request to check email | Pass |
| 2 | Confirm email | Link from the outbox | Email confirmed | Email confirmed | Pass |
| 3 | Activate Freelancer role | Complete profile | Profile saved | Profile saved | Pass |
| 4 | Request mock identity | MOCK-CLIENT-014 | Status Pending | Status Pending | Pass |
| 5 | Upload a false PDF | Text file named certificate.pdf | Error, entries kept | Error, entries kept | Pass |
| 6 | Upload a valid PDF | certificate.pdf | Evidence submitted | Evidence submitted | Pass |

### Functional Testing 3: From brief to ranked talent

**Objective:** To ensure that a Client can complete the main workflow of this increment.

Table: Functional test of scoping and matching

| No. | Test case | Attribute and value | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- | --- |
| 1 | Generate PRD | Brief with two milestones | PRD with 15 of 20 items | PRD with 15 of 20 items | Pass |
| 2 | Use a suggestion | Reference assets | Version 2 with 16 of 20 items | Version 2 with 16 of 20 items | Pass |
| 3 | Approve PRD | Acknowledgment selected | Published | Published | Pass |
| 4 | Run matching | Three suitable and one unsuitable profile | Three candidates | Three candidates | Pass |
| 5 | Shortlist a candidate | First candidate | Shortlisted | Shortlisted | Pass |
| 6 | Open the invitation as Freelancer | Matched opportunities | Project visible, no credit needed | Project visible, no credit needed | Pass |

## Business Rules Testing

Decision tables were used for rules with several conditions. Each column is one rule and is covered by the stated automated test. Y means yes, N means no and a dash means that the condition does not matter.

### Decision Table 1: Publication of a PRD

Table: Decision table for the publication gate

| Conditions and actions | R1 | R2 | R3 | R4 | R5 | R6 | R7 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Client identity approved | N | Y | Y | Y | Y | Y | Y |
| Client acknowledged the version | - | N | Y | Y | Y | Y | Y |
| 14 core items and 16 of 20 items | - | - | N | Y | Y | Y | Y |
| Version is the latest and not submitted | - | - | - | N | Y | Y | Y |
| Screening returned a valid result | - | - | - | - | N | Y | Y |
| Risk below 70, confidence at least 0.85, no signal | - | - | - | - | - | N | Y |
| **Action:** Refuse with a message | X | X | X | X | | | |
| **Action:** Keep pending for retry | | | | | X | | |
| **Action:** Hold for Administrator | | | | | | X | |
| **Action:** Publish | | | | | | | X |
| Automated test | ATC-59 | ATC-59 | ATC-58 | ATC-66, ATC-67 | ATC-62 | ATC-63 | ATC-62 |
| Result | Pass | Pass | Pass | Pass | Pass | Pass | Pass |

### Decision Table 2: Eligibility for matching

Table: Decision table for matching eligibility

| Conditions and actions | R1 | R2 | R3 | R4 | R5 | R6 |
| --- | --- | --- | --- | --- | --- | --- |
| Account active, confirmed, approved and complete | N | Y | Y | Y | Y | Y |
| Freelancer is not the project owner | - | N | Y | Y | Y | Y |
| Available or limited availability | - | - | N | Y | Y | Y |
| Minimum budget within project budget | - | - | - | N | Y | Y |
| Each skill matches or similarity at least 0.50 | - | - | - | - | N | Y |
| **Action:** Exclude | X | X | X | X | X | |
| **Action:** Rank | | | | | | X |
| Automated test | ATC-18 | ATC-18, ATC-69 | ATC-18, ATC-69 | ATC-18, ATC-69 | ATC-18 | ATC-19, ATC-69 |
| Result | Pass | Pass | Pass | Pass | Pass | Pass |

### Decision Table 3: Sign in

Table: Decision table for sign in

| Conditions and actions | R1 | R2 | R3 | R4 |
| --- | --- | --- | --- | --- |
| Account is locked | Y | N | N | N |
| Password is correct | - | N | N | Y |
| Fifth failure within 15 minutes | - | N | Y | - |
| **Action:** Refuse | X | X | X | |
| **Action:** Lock for 15 minutes | | | X | |
| **Action:** Open a session | | | | X |
| Automated test | ATC-30 | ATC-30 | ATC-30 | ATC-29 |
| Result | Pass | Pass | Pass | Pass |

## Integration Testing

Integration tests run the real services together with PostgreSQL. They check that the modules of the three team members exchange data correctly.

### Integration Testing 1: Verification and credits

**Testing objective:** To ensure that an identity decision reaches the profile, credit, notification and audit functions.

Table: Integration test of verification and credits

| No. | Test case | Attribute and value | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- | --- |
| 1 | Activate Freelancer role (Profile, Credit) | Complete profile saved twice | 10 credits once | 10 credits once | Pass |
| 2 | Approve identity (Verification, Credit) | Pending request | 2 more credits once | 2 more credits once | Pass |
| 3 | Suspend account (Account, Matching) | Matched Freelancer | No opportunities | No opportunities | Pass |

### Integration Testing 2: Scoping, AI service and matching

**Testing objective:** To ensure that a PRD moves from the AI service through screening to matching without an unsafe shortcut.

Table: Integration test of scoping, AI service and matching

| No. | Test case | Attribute and value | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- | --- |
| 1 | Generate PRD (Scoping, AI) | AI unavailable | Brief kept, no version | Brief kept, no version | Pass |
| 2 | Approve PRD (Scoping, Screening) | AI unavailable, then available | Pending, then published | Pending, then published | Pass |
| 3 | Approve twice (Scoping, Database) | Two requests at the same time | One publication | One publication | Pass |
| 4 | Run matching (Matching, AI, Notification) | Six eligible Freelancers, two runs | Five invitations in total | Five invitations in total | Pass |
| 5 | Match before publication (Scoping, Matching) | Held version | Refused | Refused | Pass |

## Automated Testing

### Automated Testing Strategy

**What is automated:** Unit tests cover the rules for accounts, scoping, matching, screening, credits and reputation. Integration tests cover the application services with a real database. Browser tests cover the main journey of all three roles.

**Why these features were selected:** They contain the critical business rules of the increment, use several input combinations and must continue to work when later modules are added. Positive, negative, boundary and exception cases are included.

**How and where they run:** Vitest runs the unit and integration tests. Playwright runs the browser tests against the production build in Microsoft Edge. Both use a separate database named kinetix_test, which is rebuilt before every run. The AI provider is replaced by a controlled stand-in where a test needs a failure or a certain confidence.

**AI functions:** No AI key was configured, so the AI functions were tested with the built-in offline rules and simulated provider responses, and not with a real AI model.

**What remains manual:** Screenshots of all screens were inspected for layout and readability. Usability with participants, screen reader use and the quality of real AI output need human judgment. They have not been tested yet.

### Automation Tools and Environment

Table: Automated Testing Tools and Environment

| Tool / Framework | Purpose | Version | Test Type | Platform / Environment |
| --- | --- | --- | --- | --- |
| Vitest | Rules, services and database behavior | 3.2.7 | Unit and Integration | Node.js 22.23.5, PostgreSQL 17.12, Windows 11 |
| Playwright | User journeys in the browser | 1.66.0 | Functional, UI and End-to-End | Microsoft Edge, production build, Windows 11 |

### Automated Test Cases

Each test case has a unique identifier. The same identifier is the first part of the test name in the source code, so a result can be traced to its script.

Table: Automated Test Cases

| Test Case ID | Related Requirement | Test Objective | Test Input / Condition | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- | --- | --- |
| ATC-01 | FR-067 | Accepts only passwords of permitted length | Passwords of 14, 15, 128 and 129 characters | Only 15 and 128 are accepted | Only 15 and 128 are accepted | Pass |
| ATC-02 | FR-067 | Rejects a known compromised password | passwordpassword | Rejected as compromised | Rejected as compromised | Pass |
| ATC-03 | FR-001 | Normalizes email so one person has one account | Email with spaces and capitals | One normalized address | One normalized address | Pass |
| ATC-04 | FR-071 | Gives 22 points for one project, QA 79 and one certificate | N = 1, QA = 79, K = 1 | 22 points | 22 points | Pass |
| ATC-05 | FR-071, FR-072 | Counts at most four certificates and never awards a tier without delivery | No projects, 6 certificates | 20 points and badge New | 20 points and badge New | Pass |
| ATC-06 | FR-072 | Assigns the highest badge that meets both limits | Eight project and point pairs at tier limits | Correct badge for each pair | Correct badge for each pair | Pass |
| ATC-07 | FR-073 | Uses the neutral value 50 when a component has no observations | No observations; outcome rate 100 only | 50 and 72.5 | 50 and 72.5 | Pass |
| ATC-08 | FR-082 | Limits a grant to the space left under the cap of 20 | Grants at balances 0, 18 and 20 | 10, 2 and 0 credits | 10, 2 and 0 credits | Pass |
| ATC-09 | FR-075 | Passes the gate with all 14 core items and 16 of 20 | 14 core items and 16 of 20 | Gate passes at 80 percent | Gate passes at 80 percent | Pass |
| ATC-10 | FR-075 | Blocks the gate at 15 items even when every core item is present | All core items but 15 of 20 | Gate blocks | Gate blocks | Pass |
| ATC-11 | FR-075 | Blocks the gate when a core item is missing even at 16 items | 16 of 20 but one core item missing | Gate blocks and names the item | Gate blocks and names the item | Pass |
| ATC-12 | FR-076 | Rejects milestones whose amounts do not sum to the budget | Budget differs from milestone sum by 0.01 | Milestone item fails | Milestone item fails | Pass |
| ATC-13 | FR-076 | Rejects a milestone dated after the deadline | Milestone one day after the deadline | Milestone item fails | Milestone item fails | Pass |
| ATC-14 | FR-077 | Rounds clarity from coverage and criterion specificity | Coverage 80 with 2 of 2, 1 of 3 and no criteria | Clarity 84, 71 and 64 | Clarity 84, 71 and 64 | Pass |
| ATC-15 | FR-077 | Adds 2.5 creep points per flag and never exceeds 10 | No flags, three flags, four flags | Risk 0, 7.5 and 10 | Risk 0, 7.5 and 10 | Pass |
| ATC-16 | FR-078 | Rates the budget against the median | Ratios 0.4999, 0.50, 0.7999 and 0.80 | Correct rating on each side | Correct rating on each side | Pass |
| ATC-17 | FR-078 | Invents no budget rating without comparable samples | Category without samples | Insufficient sample data | Insufficient sample data | Pass |
| ATC-18 | FR-079 | Excludes candidates who do not meet one condition | Eight ineligible candidates | All excluded | All excluded | Pass |
| ATC-19 | FR-079 | Accepts a newcomer and the exact similarity boundary | Newcomer; similarity exactly 0.50 | Both accepted | Both accepted | Pass |
| ATC-20 | FR-080 | Applies the 50/15/10/15/10 weights | Known component values | Totals 75 and 100 | Totals 75 and 100 | Pass |
| ATC-21 | FR-080 | Drops totals below 50 and breaks ties by relevance then reference | Total below 50; equal totals | Dropped; ordered by relevance then reference | Dropped; ordered by relevance then reference | Pass |
| ATC-22 | FR-080 | Clamps cosine similarity to the range 0 to 1 | Opposite, equal and zero vectors | 0, 1 and 0 | 0, 1 and 0 | Pass |
| ATC-23 | FR-107 | Holds risky or uncertain content | Risk 69 and 70; confidence 0.84 and 0.85 | Held exactly at the limits | Held exactly at the limits | Pass |
| ATC-24 | FR-056 | Detects unsafe links and blocked terms but not ordinary text | Shortened link, fee wording, normal text | Signals only for unsafe text | Signals only for unsafe text | Pass |
| ATC-25 | FR-001 | Registers an unconfirmed account and queues one confirmation email | Valid registration | Unconfirmed account and one queued email | Unconfirmed account and one queued email | Pass |
| ATC-26 | FR-001 | Refuses a duplicate email and an Admin role | Same email again; role Admin | Both refused | Both refused | Pass |
| ATC-27 | FR-002, FR-066 | Accepts a confirmation link once and only before it expires | Expired, replaced, valid and reused link | Only the valid link works, once | Only the valid link works, once | Pass |
| ATC-28 | FR-066 | Limits links to three in 15 minutes | Four requests in 15 minutes | Three links issued | Three links issued | Pass |
| ATC-29 | FR-003, FR-004 | Opens and ends a session | Sign in, sign out twice | Session works, then stops | Session works, then stops | Pass |
| ATC-30 | FR-067 | Locks login for 15 minutes after five failures | Five wrong passwords, then the right one | Locked for 15 minutes | Locked for 15 minutes | Pass |
| ATC-31 | FR-066 | Ends idle sessions after 30 minutes and all sessions after 24 hours | Idle 29 and 31 minutes; age over 24 hours | Valid, ended, ended | Valid, ended, ended | Pass |
| ATC-32 | FR-005 | Resets the password once and revokes every session | Reset link used twice | One change; all sessions revoked | One change; all sessions revoked | Pass |
| ATC-33 | FR-005 | Answers recovery for an unknown address without an error or an email | Unknown address | Neutral answer and no email | Neutral answer and no email | Pass |
| ATC-34 | FR-067 | Changes the email only after password and link confirmation, and tells the old address | Email change with wrong and right password | Changed only after the new link is opened | Changed only after the new link is opened | Pass |
| ATC-35 | FR-007, FR-035, FR-068 | Keeps an incomplete Freelancer role inactive | Freelancer profile without skills | Role stays inactive | Role stays inactive | Pass |
| ATC-36 | FR-007, FR-082 | Grants 10 and 2 credits once across repeated activation | Profile saved twice, then role switch | 12 credits once; switch works | 12 credits once; switch works | Pass |
| ATC-37 | FR-045, FR-082 | Grants the verified bonus when approval follows the profile | Profile before and after approval | 10 credits, then 12 | 10 credits, then 12 | Pass |
| ATC-38 | FR-008 | Accepts only a declared synthetic reference | Real-format number, missing declaration, valid reference | Only the declared synthetic reference is accepted | Only the declared synthetic reference is accepted | Pass |
| ATC-39 | FR-045 | Requires a reason, decides once and lets a rejected user try again | Decision without reason, second decision, new request | Refused, refused, accepted | Refused, refused, accepted | Pass |
| ATC-40 | FR-036 | Rejects a file whose content is not PDF, PNG or JPEG | Program renamed to .pdf; file over 10 MB; bad dates | All refused | All refused | Pass |
| ATC-41 | FR-046, FR-074 | Counts evidence only while it is approved and unexpired | Pending, approved, expired and revoked evidence | 5 points only while approved and current | 5 points only while approved and current | Pass |
| ATC-42 | FR-070 | Keeps evidence files private and logs Admin reads | Owner, stranger and Admin open a file | Allowed, refused, allowed and logged | Allowed, refused, allowed and logged | Pass |
| ATC-43 | FR-044 | Enforces account access only with a reason and never on an Admin | Suspend without reason, suspend, restore | Refused, blocked, restored | Refused, blocked, restored | Pass |
| ATC-44 | FR-063 | Prevents changes to committed audit history | Update and delete an audit row | Database refuses both | Database refuses both | Pass |
| ATC-45 | FR-055 | Records provenance, tokens and completion | Valid provider answer | Completed with tokens and version stored | Completed with tokens and version stored | Pass |
| ATC-46 | FR-108 | Retries a transient failure after 2 and 4 seconds, then fails without an output | Provider unavailable | Three attempts, waits of 2 and 4 seconds, then failed | Three attempts, waits of 2 and 4 seconds, then failed | Pass |
| ATC-47 | FR-108 | Recovers when a later attempt succeeds | First attempt fails, second succeeds | Completed | Completed | Pass |
| ATC-48 | FR-055 | Never accepts malformed output | Answer that is not JSON | Failed; no output stored | Failed; no output stored | Pass |
| ATC-49 | FR-055 | Routes confidence below the threshold to a human | Confidence 0.74 and 0.75 at threshold 0.75 | Human review, then completed | Human review, then completed | Pass |
| ATC-50 | FR-109 | Reuses a result for the same owner only | Same input by one owner, then another | One call, then a second call | One call, then a second call | Pass |
| ATC-51 | FR-109 | Allows ten new jobs in 15 minutes and refuses the eleventh | Eleven new jobs | The eleventh is refused | The eleventh is refused | Pass |
| ATC-52 | FR-109 | Runs at most two jobs at the same time for one user | Three jobs at once | Two run, one is refused | Two run, one is refused | Pass |
| ATC-53 | FR-109 | Holds new calls when the monthly budget is used | Budget already used | New job refused before any call | New job refused before any call | Pass |
| ATC-54 | FR-052 | Versions configuration and leaves saved results unchanged | Threshold 1.1; threshold 0.95 | Refused; new version used, old result unchanged | Refused; new version used, old result unchanged | Pass |
| ATC-55 | FR-110 | Rejects fields outside the approved input schema | Input with an extra password field | Rejected before any call | Rejected before any call | Pass |
| ATC-56 | FR-021, FR-077, FR-078 | Creates a PRD version with coverage, clarity, risk and budget advice | Complete brief | Version 1 with all indicators | Version 1 with all indicators | Pass |
| ATC-57 | FR-075 | Keeps suggestions out of coverage until the Client uses one | Suggestion before and after use | Coverage 80, then 85 percent | Coverage 80, then 85 percent | Pass |
| ATC-58 | FR-020, FR-022 | Saves an incomplete draft but refuses to approve it | Draft without deadline and users | Saved; approval refused | Saved; approval refused | Pass |
| ATC-59 | FR-022, FR-069 | Needs the acknowledgement and an approved identity | Unverified Client; no acknowledgment | Both refused | Both refused | Pass |
| ATC-60 | FR-070 | Hides a project from every other account | Another Client saves, generates, approves | Project not found each time | Project not found each time | Pass |
| ATC-61 | FR-021 | Preserves the brief when PRD generation is unavailable | Generation unavailable | Brief kept; no version created | Brief kept; no version created | Pass |
| ATC-62 | FR-022, FR-107 | Publishes nothing when screening is unavailable, then succeeds on retry | Screening unavailable, then available | Pending, then published | Pending, then published | Pass |
| ATC-63 | FR-047, FR-056 | Holds a suspicious posting until an Admin accepts it with a reason | Suspicious posting and Admin review | Held; published only after a reason | Held; published only after a reason | Pass |
| ATC-64 | FR-047 | Keeps a rejected posting unpublished | Admin rejects a held posting | Project stays unpublished | Project stays unpublished | Pass |
| ATC-65 | FR-056 | Holds a duplicate posting from another account | Copied posting from another account | Held | Held | Pass |
| ATC-66 | FR-022 | Publishes once when two tabs approve the same version | Two simultaneous approvals | One publication | One publication | Pass |
| ATC-67 | FR-022 | Supersedes the old version only when the new one is published | New version of a published project | Old version replaced only on publication | Old version replaced only on publication | Pass |
| ATC-68 | FR-023, FR-081 | Ranks eligible Freelancers and invites no more than five, once | Six eligible Freelancers, two runs | Five invitations in total | Five invitations in total | Pass |
| ATC-69 | FR-079, FR-035 | Never ranks the owner, an unavailable profile or one above the budget | Owner, unavailable and too expensive profiles | Only the eligible profile is ranked | Only the eligible profile is ranked | Pass |
| ATC-70 | FR-023 | Reports an honest empty result | No matching skill | Zero candidates and no invitation | Zero candidates and no invitation | Pass |
| ATC-71 | FR-081 | Waits for the Client when confidence is low | Low-confidence ranking | Invitations wait for confirmation | Invitations wait for confirmation | Pass |
| ATC-72 | FR-024 | Stores shortlist, rejection and ordinary invitation as feedback | Shortlist by owner; reject by a stranger | Stored; refused | Stored; refused | Pass |
| ATC-73 | FR-038 | Shows a Freelancer only matched projects and their credit cost | Matched, unmatched and suspended Freelancers | Own matches only; none; none | Own matches only; none; none | Pass |
| ATC-74 | FR-070 | Opens a Passport to the matched Client and to nobody else | Passport before and after matching | Closed, then open without the email address | Closed, then open without the email address | Pass |
| ATC-75 | FR-054 | Needs a purpose and records each read and export | Audit read without purpose; export with a formula | Refused; formula neutralized | Refused; formula neutralized | Pass |
| ATC-76 | FR-003 | Protected pages send a visitor to sign in | Visitor opens protected pages | Sent to sign in | Sent to sign in | Pass |
| ATC-77 | FR-001, FR-002, FR-006, FR-035, FR-UI-01, FR-UI-02 | A Client and a Freelancer register, confirm and activate their roles | Two people register in the browser | Both roles active | Both roles active | Pass |
| ATC-78 | FR-008, FR-045, FR-009 | An Admin approves both identities with a reason | Admin approves two requests | Queue empties; Client is notified | Queue empties; Client is notified | Pass |
| ATC-79 | FR-036, FR-046 | A Freelancer submits evidence and an Admin approves it | False PDF, then a valid PDF | Error keeps the entries; evidence approved | Error keeps the entries; evidence approved | Pass |
| ATC-80 | FR-020, FR-021, FR-UI-07 | A Client shapes a brief and generates a PRD | Brief with two milestones | PRD shows 15 of 20 | PRD shows 15 of 20 | Pass |
| ATC-81 | FR-022, FR-UI-08 | A suggestion completes the checklist and the PRD is published | Use a suggestion and approve | 16 of 20, then published | 16 of 20, then published | Pass |
| ATC-82 | FR-023, FR-024, FR-038, FR-UI-06, FR-UI-09 | Matching ranks the verified Freelancer and sends an invitation | Run matching with four Freelancers | Three ranked; invitation received | Three ranked; invitation received | Pass |
| ATC-83 | FR-053, FR-054, FR-UI-22 | An Admin sees AI calls labelled as offline and must state an audit purpose | Admin opens registry, calls and audit | Offline calls labelled; purpose required | Offline calls labelled; purpose required | Pass |
| ATC-84 | FR-070, FR-044 | One account cannot open another account's project or the Admin pages | Freelancer opens a Client project and Admin page | Not found; redirected | Not found; redirected | Pass |
| ATC-85 | FR-UI-07, FR-UI-08, FR-UI-09 | Main pages fit a phone without sideways scrolling | Seven pages at 390 pixels wide | No sideways scrolling | No sideways scrolling | Pass |
| ATC-86 | FR-004 | Signing out ends the session | Sign out in the browser | Protected page asks for sign in | Protected page asks for sign in | Pass |
| ATC-87 | FR-066 | An account left idle for 31 minutes must sign in again | Session idle for 31 minutes | Sign in required | Sign in required | Pass |
| ATC-88 | FR-005, FR-067 | Cancels a pending email change when the password is reset | Password reset while an email change is pending | The email change link stops working | The email change link stops working | Pass |
| ATC-89 | FR-067 | Counts login failures over the last 15 minutes, not from the first one | Five failures spread over a window limit | Locked after the fifth recent failure | Locked after the fifth recent failure | Pass |
| ATC-90 | FR-022, FR-047 | Refuses to publish an old held version over a newer published one | Admin accepts an old held version | Refused; the newer version stays published | Refused; the newer version stays published | Pass |
| ATC-91 | FR-052, FR-107 | Holds a posting below a raised CAP-07 threshold | Threshold raised to 0.95, confidence 0.92 | Posting is held | Posting is held | Pass |
| ATC-92 | FR-079 | Does not match a skill that contains only punctuation | Skill that consists of a dash | No match | No match | Pass |
| ATC-93 | FR-081 | Sends five priority invitations per project even when new people join | Better Freelancer joins after five invitations | Still five priority invitations | Still five priority invitations | Pass |
| ATC-94 | FR-023, FR-070 | Names the published title in an invitation, not an unscreened draft | Draft title changed after publication | Invitation shows the published title | Invitation shows the published title | Pass |
| ATC-95 | FR-079, FR-081 | Invites nobody who became ineligible before confirmation | Candidate suspended before confirmation | No invitation | No invitation | Pass |

### Automated Test Execution and Results

**Test execution commands:** `npm test` and `npm run test:e2e`

**Total automated tests:** 118 (106 unit and integration, 12 browser)

**Passed:** 118

**Failed:** 0

![Unit and integration test execution result](img/run-vitest.png)

![Browser test execution result](img/run-playwright.png)

No test failed in the final run.

**Representative test script (ATC-66)**

The script verifies FR-022. It approves the same PRD version twice at the same time and expects one publication.

```
it("ATC-66 publishes once when two tabs approve the same version", async () => {
  const { id } = await makeMember("Client");
  const { projectId, version } = await draft(id);
  const results = await Promise.allSettled(
    [1, 2].map(() => Scoping.approvePrd(id, projectId, version.id, true)));
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(await db.auditEvent.count({
    where: { action: "PROJECT_PUBLISHED", targetId: version.id } })).toBe(1);
});
```

### Requirement Traceability for Automated Testing

The matrix connects each tested requirement of Chapter 2 with its automated tests. Requirements that are only partially implemented appear with the tests of their implemented part.

Table: Requirement Traceability Matrix for Automated Testing

| Requirement ID | Requirement Description | Use Case / Feature | Automated Test Case ID | Tool | Automated | Status |
| --- | --- | --- | --- | --- | --- | --- |
| FR-001 | Register marketplace account | Identity and Verification | ATC-03, ATC-25, ATC-26, ATC-77 | Playwright and Vitest | Yes | Pass |
| FR-002 | Confirm email address | Identity and Verification | ATC-27, ATC-77 | Playwright and Vitest | Yes | Pass |
| FR-003 | Sign in | Identity and Verification | ATC-29, ATC-76 | Playwright and Vitest | Yes | Pass |
| FR-004 | Sign out | Identity and Verification | ATC-29, ATC-86 | Playwright and Vitest | Yes | Pass |
| FR-005 | Recover account access | Identity and Verification | ATC-32, ATC-33, ATC-88 | Vitest | Yes | Pass |
| FR-006 | Manage profile and active role | Identity and Verification | ATC-77 | Playwright | Yes | Pass |
| FR-007 | Activate second marketplace role | Identity and Verification | ATC-35, ATC-36 | Vitest | Yes | Pass |
| FR-008 | Request mock identity verification | Identity and Verification | ATC-38, ATC-78 | Playwright and Vitest | Yes | Pass |
| FR-035 | Maintain Freelancer skills and availability | Identity and Verification | ATC-35, ATC-69, ATC-77 | Playwright and Vitest | Yes | Pass |
| FR-036 | Submit competence evidence for review | Identity and Verification | ATC-40, ATC-79 | Playwright and Vitest | Yes | Pass |
| FR-044 | Manage account access and enforcement | Identity and Verification | ATC-43, ATC-84 | Playwright and Vitest | Yes | Pass |
| FR-045 | Review mock identity request | Identity and Verification | ATC-37, ATC-39, ATC-78 | Playwright and Vitest | Yes | Pass |
| FR-046 | Review competence evidence | Identity and Verification | ATC-41, ATC-79 | Playwright and Vitest | Yes | Pass |
| FR-066 | Account and session limits | Identity and Verification | ATC-27, ATC-28, ATC-31, ATC-87 | Playwright and Vitest | Yes | Pass |
| FR-067 | Password and sensitive-action authentication | Identity and Verification | ATC-01, ATC-02, ATC-30, ATC-34, ATC-88, ATC-89 | Vitest | Yes | Pass |
| FR-068 | Profile completeness and activation | Identity and Verification | ATC-35 | Vitest | Yes | Pass |
| FR-069 | Verification prerequisites and indicators | Identity and Verification | ATC-59 | Vitest | Yes | Pass |
| FR-070 | Private profile and record visibility | Identity and Verification | ATC-42, ATC-60, ATC-74, ATC-84, ATC-94 | Playwright and Vitest | Yes | Pass |
| FR-071 | Competency points | Identity and Verification | ATC-04, ATC-05 | Vitest | Yes | Pass |
| FR-072 | Delivery-earned badges | Identity and Verification | ATC-05, ATC-06 | Vitest | Yes | Pass |
| FR-073 | Reputation calculation | Identity and Verification | ATC-07 | Vitest | Yes | Pass |
| FR-074 | Evidence lifecycle and certificate content | Identity and Verification | ATC-41 | Vitest | Yes | Pass |
| FR-UI-01 | Account access screen rules | Identity and Verification | ATC-77 | Playwright | Yes | Pass |
| FR-UI-02 | Role profiles and mock identity screen rules | Identity and Verification | ATC-77 | Playwright | Yes | Pass |
| FR-020 | Create and edit guided project brief | Project Scoping | ATC-58, ATC-80 | Playwright and Vitest | Yes | Pass |
| FR-021 | Generate and clarify structured PRD | Project Scoping | ATC-56, ATC-61, ATC-80 | Playwright and Vitest | Yes | Pass |
| FR-022 | Approve PRD and publish eligible project | Project Scoping | ATC-58, ATC-59, ATC-62, ATC-66, ATC-67, ATC-81, ATC-90 | Playwright and Vitest | Yes | Pass |
| FR-075 | PRD checklist and gate | Project Scoping | ATC-09, ATC-10, ATC-11, ATC-57 | Vitest | Yes | Pass |
| FR-076 | PRD amounts dates and revisions | Project Scoping | ATC-12, ATC-13 | Vitest | Yes | Pass |
| FR-077 | Advisory clarity and creep risk | Project Scoping | ATC-14, ATC-15, ATC-56 | Vitest | Yes | Pass |
| FR-078 | Seeded budget realism | Project Scoping | ATC-16, ATC-17, ATC-56 | Vitest | Yes | Pass |
| FR-UI-07 | ScopeScribe guided brief screen rules | Project Scoping | ATC-80, ATC-85 | Playwright | Yes | Pass |
| FR-UI-08 | PRD review and approval screen rules | Project Scoping | ATC-81, ATC-85 | Playwright | Yes | Pass |
| FR-023 | Run and review talent matching | Talent Matching | ATC-68, ATC-70, ATC-82, ATC-94 | Playwright and Vitest | Yes | Pass |
| FR-024 | Shortlist, reject or invite matched talent | Talent Matching | ATC-72, ATC-82 | Playwright and Vitest | Yes | Pass |
| FR-038 | Browse matched opportunities | Talent Matching | ATC-73, ATC-82 | Playwright and Vitest | Yes | Pass |
| FR-079 | Matching eligibility and ownership | Talent Matching | ATC-18, ATC-19, ATC-69, ATC-92, ATC-95 | Vitest | Yes | Pass |
| FR-080 | Transparent weighted ranking | Talent Matching | ATC-20, ATC-21, ATC-22 | Vitest | Yes | Pass |
| FR-081 | Priority and rerun behavior | Talent Matching | ATC-68, ATC-71, ATC-93, ATC-95 | Vitest | Yes | Pass |
| FR-UI-06 | Matched Opportunities screen rules | Talent Matching | ATC-82 | Playwright | Yes | Pass |
| FR-UI-09 | Ranked talent and explanations screen rules | Talent Matching | ATC-82, ATC-85 | Playwright | Yes | Pass |
| FR-082 | Starting and earned credits | Contracts and Proposals | ATC-08, ATC-36, ATC-37 | Vitest | Yes | Pass |
| FR-009 | Read account and event notifications | Collaboration and Support | ATC-78 | Playwright | Yes | Pass |
| FR-047 | Review held submissions and fraud flags | AI Service Layer | ATC-63, ATC-64, ATC-90 | Vitest | Yes | Pass |
| FR-052 | Configure governed AI registry | AI Service Layer | ATC-54, ATC-91 | Vitest | Yes | Pass |
| FR-053 | Monitor AI usage and human interventions | AI Service Layer | ATC-83 | Playwright | Yes | Pass |
| FR-054 | Inspect and export audit history | AI Service Layer | ATC-75, ATC-83 | Playwright and Vitest | Yes | Pass |
| FR-055 | Execute governed AI assistance | AI Service Layer | ATC-45, ATC-48, ATC-49 | Vitest | Yes | Pass |
| FR-056 | Verify proposed posting or proposal | AI Service Layer | ATC-24, ATC-63, ATC-65 | Vitest | Yes | Pass |
| FR-063 | Record critical audit event | AI Service Layer | ATC-44 | Vitest | Yes | Pass |
| FR-107 | Risk publication gate | AI Service Layer | ATC-23, ATC-62, ATC-91 | Vitest | Yes | Pass |
| FR-108 | AI retry and visible deadline | AI Service Layer | ATC-46, ATC-47 | Vitest | Yes | Pass |
| FR-109 | AI quotas caching and budget | AI Service Layer | ATC-50, ATC-51, ATC-52, ATC-53 | Vitest | Yes | Pass |
| FR-110 | AI minimization and input authority | AI Service Layer | ATC-55 | Vitest | Yes | Pass |
| FR-UI-22 | AI registry, call history and audit screen rules | AI Service Layer | ATC-83 | Playwright | Yes | Pass |
