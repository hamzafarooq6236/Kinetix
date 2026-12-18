"""Fills ch4.md and ch5.md from templates with requirement status and real test results.

Run after the test suites: python phase6/evidence.py
Reads vitest.json, playwright.json and the approved SRS. Fails when a listed test did not run or a requirement is unknown.
"""
import json
import re
import sys
from pathlib import Path

import docx

HERE = Path(__file__).parent
SRS = HERE.parent / "output/docx/Kinetix_SRS_v1.0.docx"

COMPLETE = """001 002 003 004 005 006 007 008 035 036 044 045 046 066 067 068 069 070 UI-01 UI-02
020 021 022 075 076 077 078 UI-07 UI-08
023 024 038 079 080 081 UI-06 UI-09
009
052 053 054 108 109 110 UI-22""".split()
PARTIAL = {
    "037": "Passport works for owner and matched Client. Completion certificates need Modules 5 to 7.",
    "071": "Formula and certificate part work. Project and QA inputs need Modules 5 to 7.",
    "072": "Tier rule works. No project can be completed yet.",
    "073": "Formula and neutral value work. Delivery observations need Modules 5 to 7.",
    "074": "Evidence lifecycle works. Completion certificates need Modules 5 to 7.",
    "UI-03": "All evidence fields work. Completion states are not present.",
    "UI-20": "Identity, evidence, posting and account queues work. Proposal scores need Module 4.",
    "040": "Balance and grant history work. Reservations and refunds need Module 4.",
    "064": "Idempotent grants work. Reservation, charge and refund need Module 4.",
    "082": "Starting and verified-profile grants work. The completion reward needs Modules 5 to 7.",
    "062": "In-app notices work. Emails are queued but not sent.",
    "105": "Notices are stored before delivery. Email sending, retries and digests are not built.",
    "017": "Project and credit summaries work. Health metrics need Modules 5 to 7.",
    "UI-04": "Project list and next steps work. Financial and health fields are not built.",
    "UI-05": "Opportunities and credits work. Work and earnings fields are not built.",
    "047": "Held postings can be reviewed. Held proposals need Module 4.",
    "055": "Six of twelve functions run through the shared service.",
    "056": "Postings are verified. Proposals need Module 4.",
    "063": "Every critical action of the built modules is recorded immutably.",
    "107": "The posting gate works. The proposal gate needs Module 4.",
    "111": "Built modules are covered. Financial, contract and delivery events do not exist yet.",
}

# Test: (requirements, input or condition, expected result)
CASES = {
    1: ("067", "Passwords of 14, 15, 128 and 129 characters", "Only 15 and 128 are accepted"),
    2: ("067", "passwordpassword", "Rejected as compromised"),
    3: ("001", "Email with spaces and capitals", "One normalized address"),
    4: ("071", "N = 1, QA = 79, K = 1", "22 points"),
    5: ("071 072", "No projects, 6 certificates", "20 points and badge New"),
    6: ("072", "Eight project and point pairs at tier limits", "Correct badge for each pair"),
    7: ("073", "No observations; outcome rate 100 only", "50 and 72.5"),
    8: ("082", "Grants at balances 0, 18 and 20", "10, 2 and 0 credits"),
    9: ("075", "14 core items and 16 of 20", "Gate passes at 80 percent"),
    10: ("075", "All core items but 15 of 20", "Gate blocks"),
    11: ("075", "16 of 20 but one core item missing", "Gate blocks and names the item"),
    12: ("076", "Budget differs from milestone sum by 0.01", "Milestone item fails"),
    13: ("076", "Milestone one day after the deadline", "Milestone item fails"),
    14: ("077", "Coverage 80 with 2 of 2, 1 of 3 and no criteria", "Clarity 84, 71 and 64"),
    15: ("077", "No flags, three flags, four flags", "Risk 0, 7.5 and 10"),
    16: ("078", "Ratios 0.4999, 0.50, 0.7999 and 0.80", "Correct rating on each side"),
    17: ("078", "Category without samples", "Insufficient sample data"),
    18: ("079", "Eight ineligible candidates", "All excluded"),
    19: ("079", "Newcomer; similarity exactly 0.50", "Both accepted"),
    20: ("080", "Known component values", "Totals 75 and 100"),
    21: ("080", "Total below 50; equal totals", "Dropped; ordered by relevance then reference"),
    22: ("080", "Opposite, equal and zero vectors", "0, 1 and 0"),
    23: ("107", "Risk 69 and 70; confidence 0.84 and 0.85", "Held exactly at the limits"),
    24: ("056", "Shortened link, fee wording, normal text", "Signals only for unsafe text"),
    25: ("001", "Valid registration", "Unconfirmed account and one queued email"),
    26: ("001", "Same email again; role Admin", "Both refused"),
    27: ("002 066", "Expired, replaced, valid and reused link", "Only the valid link works, once"),
    28: ("066", "Four requests in 15 minutes", "Three links issued"),
    29: ("003 004", "Sign in, sign out twice", "Session works, then stops"),
    30: ("067", "Five wrong passwords, then the right one", "Locked for 15 minutes"),
    31: ("066", "Idle 29 and 31 minutes; age over 24 hours", "Valid, ended, ended"),
    32: ("005", "Reset link used twice", "One change; all sessions revoked"),
    33: ("005", "Unknown address", "Neutral answer and no email"),
    34: ("067", "Email change with wrong and right password", "Changed only after the new link is opened"),
    35: ("007 035 068", "Freelancer profile without skills", "Role stays inactive"),
    36: ("007 082", "Profile saved twice, then role switch", "12 credits once; switch works"),
    37: ("045 082", "Profile before and after approval", "10 credits, then 12"),
    38: ("008", "Real-format number, missing declaration, valid reference", "Only the declared synthetic reference is accepted"),
    39: ("045", "Decision without reason, second decision, new request", "Refused, refused, accepted"),
    40: ("036", "Program renamed to .pdf; file over 10 MB; bad dates", "All refused"),
    41: ("046 074", "Pending, approved, expired and revoked evidence", "5 points only while approved and current"),
    42: ("070", "Owner, stranger and Admin open a file", "Allowed, refused, allowed and logged"),
    43: ("044", "Suspend without reason, suspend, restore", "Refused, blocked, restored"),
    44: ("063", "Update and delete an audit row", "Database refuses both"),
    45: ("055", "Valid provider answer", "Completed with tokens and version stored"),
    46: ("108", "Provider unavailable", "Three attempts, waits of 2 and 4 seconds, then failed"),
    47: ("108", "First attempt fails, second succeeds", "Completed"),
    48: ("055", "Answer that is not JSON", "Failed; no output stored"),
    49: ("055", "Confidence 0.74 and 0.75 at threshold 0.75", "Human review, then completed"),
    50: ("109", "Same input by one owner, then another", "One call, then a second call"),
    51: ("109", "Eleven new jobs", "The eleventh is refused"),
    52: ("109", "Three jobs at once", "Two run, one is refused"),
    53: ("109", "Budget already used", "New job refused before any call"),
    54: ("052", "Threshold 1.1; threshold 0.95", "Refused; new version used, old result unchanged"),
    55: ("110", "Input with an extra password field", "Rejected before any call"),
    56: ("021 077 078", "Complete brief", "Version 1 with all indicators"),
    57: ("075", "Suggestion before and after use", "Coverage 80, then 85 percent"),
    58: ("020 022", "Draft without deadline and users", "Saved; approval refused"),
    59: ("022 069", "Unverified Client; no acknowledgment", "Both refused"),
    60: ("070", "Another Client saves, generates, approves", "Project not found each time"),
    61: ("021", "Generation unavailable", "Brief kept; no version created"),
    62: ("022 107", "Screening unavailable, then available", "Pending, then published"),
    63: ("047 056", "Suspicious posting and Admin review", "Held; published only after a reason"),
    64: ("047", "Admin rejects a held posting", "Project stays unpublished"),
    65: ("056", "Copied posting from another account", "Held"),
    66: ("022", "Two simultaneous approvals", "One publication"),
    67: ("022", "New version of a published project", "Old version replaced only on publication"),
    68: ("023 081", "Six eligible Freelancers, two runs", "Five invitations in total"),
    69: ("079 035", "Owner, unavailable and too expensive profiles", "Only the eligible profile is ranked"),
    70: ("023", "No matching skill", "Zero candidates and no invitation"),
    71: ("081", "Low-confidence ranking", "Invitations wait for confirmation"),
    72: ("024", "Shortlist by owner; reject by a stranger", "Stored; refused"),
    73: ("038", "Matched, unmatched and suspended Freelancers", "Own matches only; none; none"),
    74: ("070", "Passport before and after matching", "Closed, then open without the email address"),
    75: ("054", "Audit read without purpose; export with a formula", "Refused; formula neutralized"),
    76: ("003", "Visitor opens protected pages", "Sent to sign in"),
    77: ("001 002 006 035 UI-01 UI-02", "Two people register in the browser", "Both roles active"),
    78: ("008 045 009", "Admin approves two requests", "Queue empties; Client is notified"),
    79: ("036 046", "False PDF, then a valid PDF", "Error keeps the entries; evidence approved"),
    80: ("020 021 UI-07", "Brief with two milestones", "PRD shows 15 of 20"),
    81: ("022 UI-08", "Use a suggestion and approve", "16 of 20, then published"),
    82: ("023 024 038 UI-06 UI-09", "Run matching with four Freelancers", "Three ranked; invitation received"),
    83: ("053 054 UI-22", "Admin opens registry, calls and audit", "Offline calls labelled; purpose required"),
    84: ("070 044", "Freelancer opens a Client project and Admin page", "Not found; redirected"),
    85: ("UI-07 UI-08 UI-09", "Seven pages at 390 pixels wide", "No sideways scrolling"),
    86: ("004", "Sign out in the browser", "Protected page asks for sign in"),
    87: ("066", "Session idle for 31 minutes", "Sign in required"),
    88: ("005 067", "Password reset while an email change is pending", "The email change link stops working"),
    89: ("067", "Five failures spread over a window limit", "Locked after the fifth recent failure"),
    90: ("022 047", "Admin accepts an old held version", "Refused; the newer version stays published"),
    91: ("052 107", "Threshold raised to 0.95, confidence 0.92", "Posting is held"),
    92: ("079", "Skill that consists of a dash", "No match"),
    93: ("081", "Better Freelancer joins after five invitations", "Still five priority invitations"),
    94: ("023 070", "Draft title changed after publication", "Invitation shows the published title"),
    95: ("079 081", "Candidate suspended before confirmation", "No invitation"),
}


# Test names that carry one input each are replaced by a general objective.
OBJECTIVES = {
    1: "Accepts only passwords of permitted length", 6: "Assigns the highest badge that meets both limits", 16: "Rates the budget against the median",
    18: "Excludes candidates who do not meet one condition", 23: "Holds risky or uncertain content",
}


# Test cases documented in Chapter 5: all of them. A shorter list must still cover every complete requirement.
CORE = list(CASES)


def fr(code):
    return f"FR-{code}"


def requirements():
    found = {}
    module = None
    for p in docx.Document(SRS).paragraphs:
        if p.style.name == "Heading 3":
            m = re.match(r"2\.6\.(\d+) (.+)", p.text)
            module = m and (int(m[1]), m[2])
        elif p.style.name == "Heading 4" and module and (m := re.match(r"FR-(UI-\d+|\d+) (.+)", p.text)):
            found[m[1]] = (m[2].replace(" field and state behavior", " screen rules"), module)
    assert len(found) == 133, len(found)
    return found


def results():
    """ATC number -> (objective, passed, tool)."""
    out = {}

    def add(title, ok, tool):
        m = re.match(r"ATC-(\d+) (.+)", title)
        assert m, title
        n = int(m[1])
        before = out.get(n)
        out[n] = (before[0] if before else m[2], ok and (before[1] if before else True), tool)

    unit = json.loads((HERE / "vitest.json").read_text(encoding="utf-8"))
    for f in unit["testResults"]:
        for t in f["assertionResults"]:
            add(t["title"], t["status"] == "passed", "Vitest")
    browser = json.loads((HERE / "playwright.json").read_text(encoding="utf-8"))
    for s in browser["suites"]:
        for spec in s["specs"]:
            add(spec["title"], spec["ok"], "Playwright")
    return out, unit, browser


def table(caption, head, rows):
    clean = lambda c: str(c).replace("|", "/")
    return "\n".join([f"Table: {caption}", "", "| " + " | ".join(head) + " |", "|" + " --- |" * len(head)] + ["| " + " | ".join(map(clean, r)) + " |" for r in rows])


def main():
    reqs, (ran, unit, browser) = requirements(), results()
    assert set(CASES) == set(ran), (set(CASES) ^ set(ran))
    used = {c for v in CASES.values() for c in v[0].split()}
    for code in [*COMPLETE, *PARTIAL, *used]:
        assert code in reqs, code
    assert not set(COMPLETE) & set(PARTIAL)
    untested = [c for c in COMPLETE if c not in used]
    if untested:
        sys.exit(f"Complete requirements without an automated test: {untested}")

    missing = [c for c in COMPLETE if not any(c in CASES[n][0].split() for n in CORE)]
    assert not missing, f"CORE leaves complete requirements out: {missing}"
    total, done, part = len(reqs), len(COMPLETE), len(PARTIAL)
    names = {}
    for code, (title, (no, name)) in reqs.items():
        row = names.setdefault(no, [name, 0, 0, 0])
        row[1] += 1
        row[2] += code in COMPLETE
        row[3] += code in PARTIAL
    tests = unit["numTotalTests"] + len([1 for s in browser["suites"] for _ in s["specs"]])
    failed = sum(not v[1] for v in ran.values())
    values = {
        "TOTAL": total, "DONE": done, "PART": part, "PERCENT": f"{100 * done / total:.1f}", "OPEN": total - done - part,
        "UNIT": unit["numTotalTests"], "BROWSER": sum(len(s["specs"]) for s in browser["suites"]), "TESTS": tests, "CASES": len(CASES), "FAILED": failed,
        "PASSED": unit["numPassedTests"] + sum(spec["ok"] for s in browser["suites"] for spec in s["specs"]),
        "MODULES": table("Implementation status by module", ["Module", "Requirements", "Complete", "Partial", "Not started"],
                         [[f"{n}. {r[0]}", r[1], r[2], r[3], r[1] - r[2] - r[3]] for n, r in sorted(names.items())] + [["Total", total, done, part, total - done - part]]),
        "COMPLETE_TABLE": table("Requirements implemented completely", ["Requirement", "Title", "Evidence"],
                                [[fr(c), reqs[c][0], ", ".join(f"ATC-{n:02d}" for n, v in CASES.items() if c in v[0].split())] for c in COMPLETE]),
        "PARTIAL_TABLE": table("Requirements implemented partially", ["Requirement", "Title", "Implemented and missing parts"], [[fr(c), reqs[c][0], why] for c, why in PARTIAL.items()]),
        "CASE_TABLE": table("Automated Test Cases", ["Test Case ID", "Related Requirement", "Test Objective", "Test Input / Condition", "Expected Result", "Actual Result", "Status"],
                            [[f"ATC-{n:02d}", ", ".join(map(fr, v[0].split())), OBJECTIVES.get(n) or ran[n][0][0].upper() + ran[n][0][1:], v[1], v[2], v[2] if ran[n][1] else "Different result", "Pass" if ran[n][1] else "Fail"] for n, v in sorted(CASES.items()) if n in CORE]),
        "CORE": len(CORE),
        "RTM": table("Requirement Traceability Matrix for Automated Testing", ["Requirement ID", "Requirement Description", "Use Case / Feature", "Automated Test Case ID", "Tool", "Automated", "Status"],
                     [[fr(c), reqs[c][0], re.sub(r" and Registry$", "", reqs[c][1][1]), ", ".join(f"ATC-{n:02d}" for n in ids), " and ".join(sorted({ran[n][2] for n in ids})), "Yes", "Pass" if all(ran[n][1] for n in ids) else "Fail"]
                      for c in reqs if (ids := [n for n, v in sorted(CASES.items()) if n in CORE and c in v[0].split()])]),
    }
    faults = (HERE / "mutation.txt").read_text(encoding="utf-8")
    caught, inserted = re.search(r"(\d+) of (\d+) deliberate faults were caught", faults).groups()
    assert caught == inserted, faults
    values["MUTATION"] = f"The final run inserted {inserted} faults, and all {caught} were detected."
    for name in ("ch4", "ch5"):
        text = (HERE / f"content/{name}.template.md").read_text(encoding="utf-8")
        text = re.sub(r"\{\{(\w+)\}\}", lambda m: str(values[m[1]]), text)
        (HERE / f"content/{name}.md").write_text(text, encoding="utf-8")
    print({k: v for k, v in values.items() if isinstance(v, (int, str)) and len(str(v)) < 12})


if __name__ == "__main__":
    main()
