"""State machine diagrams. States come from class_model.py and the Phase 1 policy baseline."""
from core_draw import Diagram

H = 36


def machine(name, obj, states, moves, group=None, k=1.0):
    """Retries with the x positions pulled closer until the figure is narrow enough for 7-point text at 6.5 inches."""
    while True:
        bad, w = _machine(name, obj, states, moves, group, k)
        if w <= 800 or k < 0.6:
            return bad
        k *= 0.97


def _machine(name, obj, states, moves, group, k):
    orig = dict(states)
    edges = {v[0] + v[2] for v in orig.values() if len(v) > 2}
    X = lambda v: v * k
    XE = lambda v: v * k if v not in edges else (v - next(s[2] for s in orig.values() if len(s) > 2 and s[0] + s[2] == v)) * k + next(s[2] for s in orig.values() if len(s) > 2 and s[0] + s[2] == v)
    far = max(orig.values(), key=lambda b: b[0] + b[2] if len(b) > 2 else -1e9)
    XP = lambda v: X(far[0]) + far[2] + v - far[0] - far[2] if v > far[0] + far[2] else X(v)
    def place(n, v):
        """A final node keeps its distance from the state box on its left."""
        if n[0] != "@":
            return (X(v[0]), *v[1:])
        left = [b for b in orig.values() if len(b) > 2 and b[0] + b[2] <= v[0] and b[1] <= v[1] <= b[1] + (b[3] if len(b) > 3 else H)]
        if not left:
            return (X(v[0]), *v[1:])
        b = max(left, key=lambda b: b[0] + b[2])
        return (X(b[0]) + b[2] + v[0] - b[0] - b[2], *v[1:])
    states = {n: place(n, v) for n, v in states.items()}
    fix = lambda o: {**o, **({"pts": [(XE(a) if i in (0, len(o["pts"]) - 1) else XP(a), b) for i, (a, b) in enumerate(o["pts"])]} if "pts" in o else {}), **({"x": X(o["x"])} if "x" in o else {}), **({"via": X(o["via"])} if "via" in o and o.get("sa", "E") in "EW" else {})}
    moves = [(*m[:4], fix(dict(m[4]))) if len(m) > 4 else m for m in moves]
    if group:
        group = (group[0], X(group[1]), group[2], max(v[0] + v[2] for v in states.values() if len(v) > 2) + 20 - X(group[1]), group[4])
    """states: name -> (x, y, w[, h]); names starting with * are initial nodes and with @ final nodes.
    moves: (from, to, label, side[, options]); side "loop" draws a self transition below the state."""
    d = Diagram(f"state_{name}", 12, pad=28 if group else 16)
    if group:
        title, x, y, w, h = group
        d.parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="none" stroke="#000" stroke-width="1.1"/>')
        d.text(x + 12, y + 17, title, 12, True)
    for n, (x, y, *wh) in states.items():
        if n[0] in "*@":
            d.boxes[n] = (x - 8, y - 8, x + 8, y + 8)
            d.parts.append(f'<circle cx="{x}" cy="{y}" r="7" fill="#000"/>' if n[0] == "*" else f'<circle cx="{x}" cy="{y}" r="8" fill="#fff" stroke="#000" stroke-width="1.2"/><circle cx="{x}" cy="{y}" r="4.5" fill="#000"/>')
        else:
            d.label_box(n, x, y, wh[0], wh[1] if len(wh) > 1 else H, n, radius=10, stroke="#086b63", width=1.4)
    for a, b, label, side, *opt in moves:
        o = dict(opt[0]) if opt else {}
        if side == "loop":
            x0, _, x1, y1 = d.boxes[a]
            m = o.get("x", (x0 + x1) / 2)
            o = {"pts": [(m - 24, y1), (m - 24, y1 + 26), (m + 24, y1 + 26), (m + 24, y1)], "lw": 190}
            side = "S"
        d.link(a, b, side, kind="arrow", label=label, **{"lw": 135, **o})
    from class_model import ENTITIES
    built = next(e[2] for e in ENTITIES if e[0] == obj)
    bad = d.save(frame=f"stm {obj}" + ("" if built else " (designed)"))
    return bad, float(open(f"diagrams/core/state_{name}.svg").read().split('width="')[1].split('"')[0])


def main():
    bad = []
    R = bad.extend
    R(machine("01_account", "Account", {"*": (60, 20), "Unconfirmed": (0, 90, 120), "Active": (330, 80, 130, 270), "Locked": (0, 285, 120), "Restricted": (680, 90, 120), "Suspended": (680, 285, 120), "Closed": (335, 450, 120), "@": (600, 468)}, [
        ("*", "Unconfirmed", "registration accepted", "S"), ("Unconfirmed", "Active", "confirmation link used [valid and within 24 hours]", "E"), ("Unconfirmed", "Unconfirmed", "new link requested [fewer than three links of any purpose in 15 minutes]", "loop"),
        ("Active", "Locked", "fifth failed sign-in [within 15 minutes]", "W", {"ta": .1}), ("Locked", "Active", "15 minutes pass or password is reset", "E", {"ta": .9}),
        ("Active", "Restricted", "Admin restricts [reason given]", "E", {"ta": .1}), ("Restricted", "Active", "Admin restores [reason given]", "W", {"ta": .9}), ("Restricted", "Suspended", "Admin suspends [reason given]", "S"),
        ("Active", "Suspended", "Admin suspends [reason given]", "E", {"ta": .1}), ("Suspended", "Active", "Admin restores [reason given]", "W", {"ta": .9}), ("Active", "Closed", "closure approved [no active contract or hold]", "S"), ("Closed", "@", "retention period ends", "E")]))
    R(machine("02_identity_request", "IdentityRequest", {"*": (10, 100), "Pending": (230, 40, 120, 120), "Approved": (560, 45, 120), "Rejected": (560, 119, 120), "@1": (760, 63), "@2": (760, 137)}, [
        ("*", "Pending", "request submitted [email confirmed, profile complete, synthetic reference declared]", "E", {"lw": 180}), ("Pending", "Approved", "Admin approves [reason given]", "E"), ("Pending", "Rejected", "Admin rejects [reason given]", "E"), ("Approved", "@1", "", "E"), ("Rejected", "@2", "", "E")]))
    R(machine("03_competence_evidence", "CompetenceEvidence", {"*": (10, 60), "Pending": (190, 42, 120), "Approved": (470, 30, 120, 130), "Rejected": (190, 160, 120), "Revoked": (740, 36, 110), "Expired": (740, 116, 110), "@1": (250, 250), "@2": (900, 54), "@3": (900, 134)}, [
        ("*", "Pending", "file accepted [PDF, PNG or JPEG, at most 10 MB]", "E"), ("Pending", "Approved", "Admin approves [reason given]", "E"), ("Pending", "Rejected", "Admin rejects [reason given]", "S"), ("Approved", "Revoked", "Admin revokes [reason given]", "E"),
        ("Approved", "Expired", "expiry date passes", "E"), ("Rejected", "@1", "", "S"), ("Revoked", "@2", "", "E"), ("Expired", "@3", "", "E")]))
    R(machine("04_prd_version", "PrdVersion", {"*": (60, -50), "Draft": (0, 20, 120), "PendingScreening": (310, 10, 150, 190), "PendingRetry": (0, 150, 120), "Held": (325, 310, 120), "Rejected": (325, 420, 120), "Published": (660, 20, 120, 60), "Superseded": (660, -110, 120), "@1": (560, 438), "@2": (560, -92)}, [
        ("*", "Draft", "PRD generated", "S"), ("Draft", "PendingScreening", "Client approves [gate passed and identity approved]", "E"), ("PendingScreening", "PendingRetry", "screening unavailable", "W", {"ta": .15}), ("PendingRetry", "PendingScreening", "Client retries", "E", {"ta": .85}),
        ("PendingScreening", "Published", "screening clear [risk below 70, confidence at least 0.85, no newer version published]", "E", {"lw": 180}), ("PendingScreening", "Held", "screening not clear", "S"), ("Held", "Published", "Admin accepts [reason given, no newer version published]", "E", {"sb": "S"}), ("Held", "Rejected", "Admin rejects [reason given]", "S"),
        ("Published", "Superseded", "newer version published", "N"), ("Superseded", "@2", "", "W"), ("Rejected", "@1", "", "E")]))
    R(machine("05_ai_call", "AiCall", {"*": (10, 120), "Running": (190, 30, 120, 180), "Completed": (580, 34, 160), "NeedsHumanReview": (580, 104, 160), "Failed": (580, 174, 160), "@1": (830, 52), "@2": (930, 122), "@3": (830, 192)}, [
        ("*", "Running", "job accepted [quota and budget available]", "E"), ("Running", "Running", "transient error or unusable answer [fewer than three attempts, within 120 seconds]", "loop", {"lw": 250}), ("Running", "Completed", "valid answer [confidence at least threshold]", "E", {"lw": 240}),
        ("Running", "NeedsHumanReview", "valid answer [confidence below threshold]", "E", {"lw": 240}), ("Running", "Failed", "attempts or time used up, or permanent error", "E", {"lw": 240}), ("Completed", "@1", "", "E"), ("NeedsHumanReview", "@2", "human outcome recorded", "E"), ("Failed", "@3", "", "E")]))
    R(machine("06_proposal", "Proposal", {"*": (45, -70), "Draft": (0, 10, 90), "PendingChecks": (183, 0, 107, 150), "Submitted": (398, 0, 90, 400), "NeedsRevision": (270, -120, 115), "Held": (183, 330, 107), "CounterOffer": (602, 20, 100), "Accepted": (602, 140, 100), "Withdrawn": (602, 260, 100), "Rejected": (602, 350, 100), "@1": (737, 278), "@2": (737, 368), "@3": (652, 226)}, [
        ("*", "Draft", "proposal started", "S"), ("Draft", "PendingChecks", "submit [eligible, invited or credit available]", "E", {"lw": 120}), ("PendingChecks", "PendingChecks", "required check unavailable, retry", "loop", {"x": 212}), ("PendingChecks", "Submitted", "checks clear and score saved", "E", {"ta": .3}),
        ("PendingChecks", "Held", "risk or low confidence", "S", {"ta": .85, "tb": .85, "lw": 80}), ("Held", "Submitted", "Admin accepts [reason given]", "E", {"ta": .2}), ("Held", "Rejected", "Admin rejects [reason given]", "S", {"pts": [(237, 366), (237, 430), (652, 430), (652, 386)]}),
        ("Submitted", "CounterOffer", "either party counter-offers", "E", {"ta": .1}), ("CounterOffer", "Submitted", "offer answered", "W", {"ta": .9}), ("Submitted", "Accepted", "Client selects [no other pending contract]", "E", {"ta": .1}), ("Accepted", "Submitted", "another proposal is selected", "W", {"ta": .95}),
        ("Submitted", "Withdrawn", "Freelancer withdraws", "E"), ("Submitted", "Rejected", "Client rejects or another hire is final", "E", {"ta": .6}), ("Submitted", "NeedsRevision", "published PRD changes", "N", {"sb": "E"}), ("NeedsRevision", "PendingChecks", "revised version submitted", "W", {"sb": "N"}),
        ("Withdrawn", "PendingChecks", "Freelancer reactivates [before contract]", "N", {"pts": [(702, 264), (760, 264), (760, -150), (197, -150), (197, 0)], "lw": 300}), ("Withdrawn", "@1", "", "E"), ("Rejected", "@2", "", "E"), ("Accepted", "@3", "contract signed", "S", {"lw": 120})]))
    R(machine("07_contract_version", "ContractVersion", {"*": (50, -70), "Draft": (0, 10, 100), "PartlyAcknowledged": (270, 10, 160), "Effective": (640, 10, 110), "Voided": (295, 150, 110), "Superseded": (640, 150, 110), "@1": (350, 250), "@2": (695, 250), "@3": (900, 28)}, [
        ("*", "Draft", "terms drafted", "S"), ("Draft", "PartlyAcknowledged", "first party acknowledges this version", "E"), ("PartlyAcknowledged", "Effective", "second party acknowledges [no blocking hold, funding rules met]", "E", {"lw": 180}), ("Draft", "Voided", "terms change or another proposal is selected", "S", {"sb": "W", "tb": .5}),
        ("PartlyAcknowledged", "Voided", "terms change, a party declines or another proposal is selected", "S"), ("Effective", "Superseded", "approved amendment takes effect", "S"), ("Effective", "@3", "contract completed or cancelled", "E", {"lw": 110}), ("Voided", "@1", "", "S"), ("Superseded", "@2", "", "S")]))
    R(machine("08_contract_milestone", "ContractMilestone", {"*": (55, -45), "Drafted": (0, 40, 110), "Active": (290, 40, 110), "Submitted": (600, 40, 110), "QaChecked": (600, 170, 110), "Approved": (290, 290, 110), "Paid": (0, 290, 110), "Cancelled": (0, 160, 110), "Settled": (290, 420, 110), "@1": (-70, 308), "@2": (-70, 178), "@3": (500, 438)}, [
        ("*", "Drafted", "contract signed", "S"), ("Drafted", "Active", "funding confirmed, work starts", "E", {"lw": 84}), ("Active", "Submitted", "Freelancer submits delivery [required files present]", "E", {"lw": 170}), ("Submitted", "QaChecked", "QA report completed", "S", {"lw": 70}),
        ("QaChecked", "Active", "Client requests revision [within allowance]", "W", {"sb": "S"}), ("QaChecked", "Approved", "Client accepts [QA passed or override reason given]", "S", {"sb": "E"}), ("Approved", "Paid", "release committed [no hold]", "W", {"lw": 84}),
        ("Drafted", "Cancelled", "cancellation agreed [not funded]", "S", {"lw": 110}), ("Approved", "Settled", "Admin settles held funds [reason given]", "S", {"pts": [(345, 358), (345, 420)], "lw": 190}), ("Paid", "@1", "", "W"), ("Cancelled", "@2", "", "W"), ("Settled", "@3", "", "E")], group=("Funded work", 265, 6, 512, 352)))
    R(machine("09_task", "Task", {"*": (10, 28), "ToDo": (130, 10, 100), "InProgress": (430, 10, 110), "Submitted": (720, 10, 110), "QaReview": (720, 140, 110), "Approved": (430, 260, 110), "Completed": (130, 260, 110), "@": (60, 278)}, [
        ("*", "ToDo", "party creates task", "E", {"lw": 70}), ("ToDo", "InProgress", "Freelancer starts work [milestone funded]", "E"), ("InProgress", "Submitted", "Freelancer submits", "E"), ("Submitted", "QaReview", "formal delivery received", "S"),
        ("QaReview", "InProgress", "returned for revision [finding recorded]", "W", {"sb": "S"}), ("QaReview", "Approved", "Client accepts milestone", "S", {"sb": "E"}), ("Approved", "Completed", "milestone payment completes", "W"), ("Completed", "@", "", "W")]))
    R(machine("10_escrow_allocation", "EscrowAllocation", {"*": (10, 60), "Allocated": (230, 30, 110, 90), "Released": (650, 42, 110), "Held": (230, 230, 110), "Settled": (650, 230, 110), "@1": (830, 60), "@2": (830, 248)}, [
        ("*", "Allocated", "test payment verified [amount matches, not a duplicate]", "E", {"lw": 170}), ("Allocated", "Released", "last release gate is met [QA complete, delivery accepted, no hold]", "E", {"lw": 210}), ("Allocated", "Held", "concern raised", "S", {"ta": .25}), ("Held", "Allocated", "Admin unfreezes [all concerns resolved]", "N", {"ta": .75}),
        ("Held", "Settled", "Admin settles [earned base from zero to the milestone amount, reason given]", "E", {"lw": 230}), ("Released", "@1", "", "E"), ("Settled", "@2", "", "E")]))
    R(machine("11_concern", "Concern", {"*": (10, 28), "Open": (180, 10, 100), "UnderReview": (440, 10, 120), "Resolved": (740, 10, 110), "@": (920, 28)}, [
        ("*", "Open", "party raises concern, escrow is frozen", "E", {"lw": 120}), ("Open", "UnderReview", "Admin opens records [purpose logged]", "E"), ("UnderReview", "Resolved", "outcome recorded [reason given]", "E"), ("Resolved", "@", "", "E")]))
    R(machine("12_support_ticket", "SupportTicket", {"*": (10, 28), "Open": (130, 10, 100), "Triaged": (400, 10, 110), "InProgress": (690, 10, 110), "AwaitingUser": (690, 150, 110), "Resolved": (400, 150, 110), "Closed": (130, 150, 100), "@": (60, 168)}, [
        ("*", "Open", "user submits ticket", "E", {"lw": 80}), ("Open", "Triaged", "Admin confirms category and priority", "E"), ("Triaged", "InProgress", "Admin starts work", "E"), ("InProgress", "AwaitingUser", "Admin asks for details", "S", {"ta": .35, "tb": .35, "lw": 60}), ("AwaitingUser", "InProgress", "user replies", "N", {"ta": .85, "lw": 50}),
        ("InProgress", "Resolved", "Admin resolves", "W", {"pts": [(700, 46), (700, 98), (455, 98), (455, 150)], "lw": 180}), ("Resolved", "InProgress", "user reopens [within seven days]", "S", {"pts": [(455, 186), (455, 235), (850, 235), (850, 28), (800, 28)], "lw": 220}), ("Resolved", "Closed", "seven days pass", "W"), ("Closed", "@", "", "W")]))
    return bad


if __name__ == "__main__":
    main()
