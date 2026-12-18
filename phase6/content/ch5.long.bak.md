# Chapter 5: Testing and Evaluation

This chapter describes how increment 1 was tested. It covers the four implemented modules. Modules that are only designed were not tested. Every result in this chapter comes from an executed test of 15 December 2026.

In total {{TESTS}} automated tests were executed. They cover {{CASES}} test cases, because some test cases run with several inputs. {{PASSED}} tests passed and {{FAILED}} test cases failed.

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

**What remains manual:** Screenshots of all screens were inspected for layout and readability. Usability with participants, screen reader use and the quality of real AI output need human judgment. They have not been tested yet.

### Automation Tools and Environment

Table: Automated Testing Tools and Environment

| Tool / Framework | Purpose | Version | Test Type | Platform / Environment |
| --- | --- | --- | --- | --- |
| Vitest | Rules, services and database behavior | 3.2.7 | Unit and Integration | Node.js 22.23.5, PostgreSQL 17.12, Windows 11 |
| Playwright | User journeys in the browser | 1.66.0 | Functional, UI and End-to-End | Microsoft Edge, production build, Windows 11 |
| mutation-check.mjs | Inserts deliberate faults to check the tests | Project script | Test quality | Node.js 22.23.5 |

### Automated Test Cases

Each test case has a unique identifier. The same identifier is the first part of the test name in the source code, so a result can be traced to its script.

{{CASE_TABLE}}

### Automated Test Execution and Results

The following commands run the complete suites.

```
npm test
npm run build
npm run test:e2e
node scripts/mutation-check.mjs
```

Table: Results of the automated test execution

| Suite | Tests | Passed | Failed |
| --- | --- | --- | --- |
| Unit and integration (Vitest) | {{UNIT}} | {{UNIT}} | 0 |
| Browser journey (Playwright) | {{BROWSER}} | {{BROWSER}} | 0 |
| Total | {{TESTS}} | {{PASSED}} | {{FAILED}} |

The first figure shows the recorded output of the unit and integration suite. Only the last part of the list is visible.

![Automated test execution result of Vitest](img/run-vitest.png)

The second figure shows the recorded output of the browser suite.

![Automated test execution result of Playwright](img/run-playwright.png)

No test fails in the final run. During development, two browser tests failed because they expected a different message than the interface shows. The expectations were corrected, and no product fault was involved.

#### Test Script Example

The following script implements ATC-66. It connects requirement FR-022 with the automated test, the execution result and the traceability matrix.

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

#### Check of Test Quality

A passing test is useful only if it fails when the code is wrong. A script therefore inserts deliberate faults, one at a time, and runs the test that should detect each fault. Examples are a minimum password length of 14, a missing session revocation and a missing owner check.

In the first run, 15 of 16 faults were detected. The remaining fault removed one of two independent checks that exclude the project owner from matching, so the behavior did not change. It was replaced by a fault in the rule itself. {{MUTATION}}

#### Defects Found by Code Review

After the first complete test run, a separate AI-assisted code review found defects that the tests had not covered. The upload defect was found by reading the code. Every other defect was first reproduced with a failing test. All of them were then corrected and tested again.

Table: Defects found by review and corrected

| Defect | Effect | Correction | Test |
| --- | --- | --- | --- |
| A password reset did not cancel a pending email change. | An attacker could still take over the account. | Both link types cancel each other. | ATC-88 |
| The login counter used a fixed window. | More than five failures were possible in a short time. | Failures are counted over the last 15 minutes. | ATC-89 |
| An old held version could replace a newer published version. | Outdated terms became public. | Publication checks for a newer version. | ATC-90 |
| A raised risk threshold was ignored. | An uncertain posting was published. | Every result below the threshold is held. | ATC-91 |
| A skill made of punctuation matched everything. | An unsuitable Freelancer was ranked. | An undefined similarity counts as zero. | ATC-92 |
| A new ranking could send more invitations. | The limit of five was exceeded. | The limit applies to the project. | ATC-93 |
| Invitations used the title of an unpublished draft. | Text without screening reached Freelancers. | Invitations use the published title. | ATC-94 |
| Confirmation did not check eligibility again. | A suspended Freelancer was invited. | Eligibility is checked before sending. | ATC-95 |
| A very large upload broke the page. | Entries were lost. | The size is checked before sending. | ATC-79 |
| The link limit applied to each link type. | More than three links were sent. | The limit applies to the account. | ATC-28 |

### Requirement Traceability for Automated Testing

The matrix connects each tested requirement of Chapter 2 with its automated tests. Requirements that are only partially implemented appear with the tests of their implemented part.

{{RTM}}

## Known Limitations

- The AI functions were tested with the offline provider and with controlled stand-ins. A real AI model has not been tested.
- Response time, concurrent use and recovery after failure have not been measured against the targets of Chapter 2.
- The browser suite ran only in Microsoft Edge. Chrome, Firefox and Safari have not been tested.
- A usability study, an accessibility audit and an independent security assessment have not been carried out.
- Emails are stored but not delivered.
