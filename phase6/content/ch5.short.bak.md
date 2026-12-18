# Chapter 5: Testing and Evaluation

This chapter presents the testing of increment 1, which contains Identity and Verification, Project Scoping, Talent Matching and the AI Service Layer. Modules that are only designed were not tested.

## Unit Testing

Unit tests check single functions without the database. Three representative functions are shown.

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

### Functional Testing 2: From brief to ranked talent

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
| Automated test | ATC-59 | ATC-59 | ATC-58 | ATC-66 | ATC-62 | ATC-63 | ATC-62 |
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
| Automated test | ATC-18 | ATC-18 | ATC-18 | ATC-18 | ATC-18 | ATC-20 |
| Result | Pass | Pass | Pass | Pass | Pass | Pass |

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

Unit, integration and browser tests are automated. They cover account security, identity approval, PRD approval and publishing, talent matching and the AI service. These features were selected because they contain the main business rules and must keep working when later modules are added. Positive, negative, boundary and exception cases are included.

Vitest runs the unit and integration tests, and Playwright runs the main user journey in Microsoft Edge. Both use a separate test database. Because no AI key was configured, the AI functions were tested with the built-in offline rules and simulated provider responses, and not with a real AI model.

Layout and readability were checked manually, because they need human judgment.

### Automation Tools and Environment

Table: Automated Testing Tools and Environment

| Tool / Framework | Purpose | Version | Test Type | Platform / Environment |
| --- | --- | --- | --- | --- |
| Vitest | Rules, services and database behavior | 3.2.7 | Unit and Integration | Node.js 22.23.5, PostgreSQL 17.12, Windows 11 |
| Playwright | User journeys in the browser | 1.66.0 | Functional, UI and End-to-End | Microsoft Edge, production build, Windows 11 |

### Automated Test Cases

The table lists the {{CORE}} core test cases. The test case ID is also the first part of the test name in the source code. The complete suite is available for demonstration.

{{CASE_TABLE}}

### Automated Test Execution and Results

**Test execution commands:** `npm test` and `npm run test:e2e`

**Total automated tests:** {{TESTS}} ({{UNIT}} unit and integration, {{BROWSER}} browser)

**Passed:** {{PASSED}}

**Failed:** {{FAILED}}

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

The matrix links the functional requirements of Chapter 2 to the automated test cases listed above. For a partially implemented requirement, the tests cover its implemented part.

{{RTM}}
