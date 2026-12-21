"""Class diagrams and entity relationship diagrams, drawn from class_model.py."""
import re

from class_model import ENTITIES, MODULES, RELATIONS, SERVICES, check
from core_draw import ROOT, TEAL, Diagram, text_width, wrap

check()
BUILT = {e[0]: e[2] for e in ENTITIES} | {s[0]: s[2] for s in SERVICES}
ATTRS = {e[0]: [a.strip() for a in e[3].split(";") if a.strip()] for e in ENTITIES}
OPS = {e[0]: [a.strip() for a in e[4].split(";") if a.strip()] for e in ENTITIES} | {s[0]: [a.strip() for a in s[3].split(";")] for s in SERVICES}
DESIGNED_OPS = {"awardCompletion", "reserve", "charge", "releaseReservation", "refund", "deliver", "cancel"}
INTERNAL = {"screen(id, version)", "publish(versionId)", "invite(project, accountId, creditExempt)"}  # not exported by the services
REL = {(r[0], r[2]): r for r in RELATIONS}
S = 12
STEP = 15
shown = set()

# Main entity controlled by each service. These links complete the contract in class_model.py for drawing only.
CONTROL = [("AccountService", "Account"), ("ProfileService", "FreelancerProfile"), ("VerificationService", "CompetenceEvidence"), ("ScopingService", "PrdVersion"), ("MatchingService", "MatchRun"),
           ("CreditService", "CreditEvent"), ("ProposalService", "Proposal"), ("ContractService", "Contract"), ("WorkspaceService", "Task"), ("PaymentService", "EscrowAllocation"), ("QaService", "QaReport"),
           ("DashboardService", "MetricSnapshot"), ("CollaborationService", "ChatMessage"), ("SupportService", "SupportTicket"), ("NotificationService", "EmailMessage"), ("AuditService", "AuditEvent"), ("AiService", "Embedding")]
for s, e in CONTROL:
    REL[(s, e)] = (s, "1", e, "0..*", "association", "caches" if e == "Embedding" else "queues" if e == "EmailMessage" else "appends" if e == "AuditEvent" else "controls")


def rows_of(name, w):
    """(attribute lines, operation lines) wrapped to the box width, each with a continuation indent."""
    def fit(items, sign):
        out = []
        for i in items:
            star = "*" if i.split("(")[0] in DESIGNED_OPS and BUILT[name] else ""
            lines = wrap(f"{'-' if i in INTERNAL else sign} {i}{star}", w - 16, S)
            out += [lines[0]] + ["\u00a0" * 4 + t for t in lines[1:]]
        return out
    return fit(ATTRS.get(name, []), "-"), fit(OPS.get(name, []), "+")


def height(name, w, ref, keys=None):
    if ref:
        return 30
    if keys is not None:
        return 26 + STEP * len(keys) + 8
    a, o = rows_of(name, w)
    return 26 + (STEP * len(a) + 8 if name in ATTRS else 0) + (STEP * len(o) + 8 if o else 8)


def draw(d, name, x, y, w, h, ref, keys=None):
    d.box(name, x, y, w, h, dashed=not BUILT[name])
    size = min(S + 0.5, (S + 0.5) * (w - 8) / text_width(name, S + 0.5, True))
    d.text(x + w / 2, y + (19 if ref else 17.5), name, size, True, "middle", TEAL, owner=name)
    if ref:
        return
    y += 26
    d.line([(x, y), (x + w, y)], not BUILT[name], owner=f"rule {name}")
    d.segs.pop()
    blocks = [[(k, v) for k, v in keys]] if keys is not None else [b for b in rows_of(name, w) if b or name in ATTRS][:2]
    for i, b in enumerate(blocks):
        if i:
            d.line([(x, y), (x + w, y)], not BUILT[name])
            d.segs.pop()
        for j, t in enumerate(b):
            if keys is not None:
                d.text(x + 8, y + 15 + j * STEP, t[0], S, True, owner=name)
                d.text(x + 8 + max(text_width(k_, S, True) for k_, _ in b) + 8, y + 15 + j * STEP, t[1], S, owner=name)
            else:
                d.text(x + 8, y + 15 + j * STEP, t, S, owner=name)
        y += STEP * len(b) + 8


def build(fname, cols, links, refs=(), keys=None, note=True, top=0):
    """Pulls the columns closer until the figure is at most 800 units wide, so that 12-unit text stays at 7 points or more."""
    k = 1.0
    while True:
        bad = _build(fname, [(x * k, *c) for x, *c in cols], [(*l[:3], {**l[3], **({"via": _via(cols, l[3]["via"], k)} if "via" in l[3] else {})}) if len(l) > 3 else l for l in links], refs, keys, note, top)
        w = float(open(f"diagrams/core/{fname}.svg").read().split('width="')[1].split('"')[0])
        if w <= 800 or k < 0.6:
            return bad
        k *= 0.97


def _via(cols, v, k):
    """A vertical route keeps its relative place in the gap between the columns on its left and right."""
    left = [x + w for x, w, *_ in cols if x + w <= v]
    right = [x for x, *_ in cols if x >= v]
    if not left:
        return v * k
    L = max(left)
    x, w = next((x, w) for x, w, *_ in cols if x + w == L)
    L2 = x * k + w
    if not right:
        return L2 + (v - L) * k
    R = min(right)
    return L2 + (v - L) / (R - L) * (R * k - L2)


def _build(fname, cols, links, refs=(), keys=None, note=True, top=0):
    """cols: [(x, width, gap, [name or (name, extra height) or number as space])]. Links use the relation table."""
    d = Diagram(fname, S)
    for x, w, gap, names in cols:
        y = top
        for n in names:
            if isinstance(n, (int, float)):
                y += n
                continue
            n, extra = n if isinstance(n, tuple) else (n, 0)
            k = keys(n) if keys else None
            h = height(n, w, n in refs, k) + extra
            draw(d, n, x, y, w, h, n in refs, k)
            y += h + gap
    for item in links:
        a, b, sa = item[:3]
        opt = item[3] if len(item) > 3 else {}
        r = REL.get((a, b))
        flip = r is None
        r = r or REL[(b, a)]
        shown.add((r[0], r[2]))
        # the diamond and the triangle belong to the relation's first class, so always route from it
        if flip:
            opt = {**opt, "sb": sa, "sa": opt.get("sb") or {"E": "W", "W": "E", "N": "S", "S": "N"}[sa], "ta": opt.get("tb", opt.get("ta")), "tb": opt.get("ta")}
            a, b = b, a
        else:
            opt = {"sa": sa, **opt}
        if opt.get("pts") == "chat":
            A, B = d.boxes[a], d.boxes[b]
            ya, over, xb = (A[1] + A[3]) / 2, min(x[1] for x in d.boxes.values()) - 28, (B[0] + B[2]) / 2
            opt = {**opt, "pts": [(A[0], ya), (A[0] - 24, ya), (A[0] - 24, over), (xb, over), (xb, B[1])]}
        if keys:
            d.link(a, b, kind="crow", ma=r[1], mb=r[3], **opt)
        elif r[4] == "association":
            d.link(a, b, ma=r[1], mb=r[3], label=r[5], read=True, **opt)
        else:
            d.link(a, b, kind=r[4], ma=r[1], mb=r[3], label=r[5], read=r[4] != "generalization", **opt)
    bottom = max(b[3] for b in d.boxes.values()) + 26
    left = min(b[0] for b in d.boxes.values())
    if note:
        legend(d, left, bottom, any(not BUILT[n] for n in d.boxes), bool(refs) and not keys, any(o in DESIGNED_OPS for n in d.boxes if BUILT[n] and n not in refs for o in [q.split("(")[0] for q in OPS.get(n, [])]) and not keys, bool(keys))
    return d.save()


def legend(d, x, y, dashed, ref, star, er):
    items = []
    if dashed:
        items.append("Dashed border: designed, not yet built.")
    if ref:
        items.append("Name only: detailed in another figure.")
    if star:
        items.append("* Operation designed, not yet built.")
    if er:
        items.append("PK: primary key. FK: foreign key. REF: stored identifier without a database constraint. FK*: key added with the related module.")
        items.append("Line ends: bar means one, circle means zero, foot means many.")
    lines = 0
    for t in items:
        for j, line in enumerate(wrap(t, 760, 12)):
            d.text(x, y + lines * 15, line, 12, color="#333")
            lines += 1


# entity relationship keys ----------------------------------------------------
SCHEMA = (ROOT.parent.parent / "kinetix" / "prisma" / "schema.prisma").read_text(encoding="utf-8")
MODEL = {m[1]: m[2] for m in re.finditer(r"^model (\w+) \{\n(.*?)^\}", SCHEMA, re.S | re.M)}
ENUMS = {m[1]: m[2].split() for m in re.finditer(r"^enum (\w+) \{\n(.*?)^\}", SCHEMA, re.S | re.M)}
NO_KEY = {("PrdVersion", "CategoryRate")}  # compared by category when a PRD is generated, no stored link


def foreign_keys(name):
    """Foreign keys implied by the relations: the key sits in the second class of every one-to-many relation."""
    ents = set(ATTRS)
    out = []
    for a, ma, b, mb, kind, label in RELATIONS:
        if b == name and a in ents and (a, b) not in NO_KEY:
            column = "actorId" if name == "AuditEvent" else a[0].lower() + a[1:] + "Id"
            out.append((column, a, ma.startswith("0")))
    return out


def columns_of_built(name):
    """(column, type, optional, unique, default, primary, target) read from the Prisma schema."""
    rows, rel = [], {}
    for line in MODEL[name].splitlines():
        m = re.search(r"^\s+\w+\s+(\w+)\??\s+@relation\(fields: \[(\w+)\]", line)
        if m:
            rel[m[2]] = m[1]
    pk = re.search(r"@@id\(\[(.*?)\]\)", MODEL[name])
    pks = [p.strip() for p in pk[1].split(",")] if pk else []
    for line in MODEL[name].splitlines():
        m = re.match(r"\s+(\w+)\s+(Unsupported\(\"(\w+)\"\)|\w+)(\[\])?(\?)?(.*)", line)
        if not m or m[2] in MODEL:
            continue
        col, typ, arr, opt, rest = m[1], m[3] or m[2], m[4], m[5], m[6]
        dec = re.search(r"@db\.Decimal\((\d+), (\d+)\)", rest)
        typ = f"Decimal({dec[1]},{dec[2]})" if dec else "Date" if "@db.Date" in rest else {"Int": "Integer", "vector": "Vector"}.get(typ, typ)
        default = re.search(r"@default\((.*?)\)(?=\s|$)", rest)
        rows.append((col, typ + (arr or ""), bool(opt), "@unique" in rest, default[1] if default else None, "@id" in rest or col in pks, rel.get(col)))
    return rows


def keys_for(name):
    if name in MODEL:
        cols = columns_of_built(name)
        out = [("PK, FK" if p and t else "PK" if p else "FK", c) for c, _, _, _, _, p, t in cols if p or t]
        for column, target, _ in foreign_keys(name):
            if target not in [t for *_, t in cols]:
                out.append(("REF" if column in [c[0] for c in cols] else "FK*", column))
        out += [("REF", c[0]) for c in cols if c[0] in ("aiCallId", "reviewerId", "decidedById", "actorId") and c[0] not in [o[1] for o in out]]
        return out
    if name == "Milestone":
        return [("JSON", "in PrdVersion.brief")]
    return [("PK", "id")] + [("FK", c) for c, _, _ in foreign_keys(name)]


def control(fname, services, first_ai):
    """Control classes with the entity each one controls and, on the left, the shared AI service."""
    d = Diagram(fname, S)
    y = top = 0
    for n in services:
        h = height(n, 350, False)
        draw(d, n, 160, y, 350, h, False)
        y += h + 20
    for n in services:
        for s_, e in CONTROL:
            if s_ == n:
                b = d.boxes[n]
                if e == "EmailMessage":  # has no other relation, so it is detailed here
                    draw(d, e, 610, b[1], 160, height(e, 160, False), False)
                    y = max(y, d.boxes[e][3] + 28)
                else:
                    draw(d, e, 610, (b[1] + b[3]) / 2 - 15, 160, 30, True)
                r = REL[(n, e)]
                d.link(n, e, "E", ma=r[1], mb=r[3], label=r[5], read=True)
                shown.add((n, e))
    users = [n for n in services if (n, "AiService") in REL]
    if users:
        top = d.boxes[users[0]][1]
        draw(d, "AiService", 0, top, 80, d.boxes[users[-1]][3] - top, True)
        for n in users:
            r = REL[(n, "AiService")]
            d.link(n, "AiService", "W", ma=r[1], mb=r[3], label=r[5], read=True)
            shown.add((n, "AiService"))
    legend(d, 0, y + 6, any(not BUILT[n] for n in d.boxes), True, any(BUILT[n] and o.split("(")[0] in DESIGNED_OPS for n in services for o in OPS[n]), False)
    return d.save()


def overview(fname, boxes, links, note):
    """Entity overview: names only, every association named and with both multiplicities."""
    d = Diagram(fname, S)
    for n, x, y, w, h in boxes:
        d.box(n, x, y, w, h, dashed=not BUILT[n])
        parts = [n] if text_width(n, S, True) <= w - 8 else re.findall(r"[A-Z][a-z]+", n)
        lines = [parts[0] + "".join(parts[1:len(parts) // 2])] + (["".join(parts[len(parts) // 2:])] if len(parts) > 1 else []) if len(parts) > 1 else parts
        for i, t in enumerate(lines):
            d.text(x + w / 2, y + h / 2 + 4.5 + (i - (len(lines) - 1) / 2) * 14, t, S, True, "middle", TEAL, owner=n)
    for a, b, sa, *rest in links:
        o = dict(rest[0]) if rest else {}
        r = REL.get((a, b))
        if r is None:  # draw from the relation's first class, so the diamond sits at the whole
            r = REL[(b, a)]
            a, b = b, a
            sa, o["sb"] = o.get("sb") or {"E": "W", "W": "E", "N": "S", "S": "N"}[sa], sa
            if "pts" in o:
                o["pts"] = o["pts"][::-1]
            o["ta"], o["tb"] = o.pop("tb", None), o.pop("ta", None)
        shown.add((r[0], r[2]))
        d.link(a, b, sa, kind=r[4] if r[4] != "association" else "none", ma=r[1], mb=r[3], label=r[5], read=True, **{"lw": 80 if sa in "EW" else 56, **o})
    y = max(v[3] for v in d.boxes.values()) + 26
    for i, t in enumerate(wrap(note, 760, 12)):
        d.text(0, y + i * 15, t, 12, color="#333")
    return d.save()


def overviews():
    bad = []
    left = ["ClientProfile", "FreelancerProfile", "Session", "AccountToken", "LoginEvent", "IdentityRequest", "CompetenceEvidence", "Notification", "AuditEvent"]
    boxes = [(n, 0, i * 68, 132, 26) for i, n in enumerate(left)] + [("Account", 212, 0, 60, 660),
             ("MatchResult", 352, 0, 90, 26), ("Invitation", 352, 70, 90, 26), ("Project", 352, 150, 90, 110), ("Proposal", 352, 370, 90, 150), ("CreditEvent", 362, 610, 80, 26),
             ("MatchRun", 525, 0, 85, 26), ("CategoryRate", 662, 0, 95, 26), ("PrdVersion", 525, 200, 232, 40), ("Screening", 525, 310, 72, 60), ("Milestone", 677, 290, 80, 26), ("AiCall", 670, 344, 75, 26),
             ("ProposalVersion", 520, 440, 115, 26), ("CounterOffer", 520, 500, 105, 26), ("AiFunction", 662, 440, 95, 26), ("AiConfigVersion", 642, 530, 115, 26)]
    links = [("Account", n, "W") for n in left] + [("Account", n, "E") for n in ("MatchResult", "Invitation", "Project", "Proposal", "CreditEvent")] + [
        ("MatchRun", "MatchResult", "W"), ("Project", "Invitation", "N"), ("Project", "Proposal", "S"), ("Proposal", "CreditEvent", "S"), ("Project", "PrdVersion", "E"),
        ("Project", "MatchRun", "E", {"pts": [(442, 165), (545, 165), (545, 26)]}), ("PrdVersion", "MatchRun", "N", {"ta": .3, "tb": .82}), ("PrdVersion", "CategoryRate", "N", {"ta": .8, "lw": 60}),
        ("PrdVersion", "Screening", "S", {"ta": .15}), ("PrdVersion", "Milestone", "S", {"ta": .85}), ("AiCall", "Screening", "W"), ("ProposalVersion", "Screening", "N", {"ta": .3, "tb": .4}),
        ("Proposal", "ProposalVersion", "E"), ("Proposal", "CounterOffer", "E"), ("AiFunction", "AiCall", "N"), ("AiFunction", "AiConfigVersion", "S", {"ta": .7, "tb": .8}),
        ("Account", "AiCall", "N", {"pts": [(242, 0), (242, -34), (768, -34), (768, 357), (745, 357)]})]
    bad += overview("class_00_overview_marketplace", boxes, links, "Dashed border: designed, not yet built. Attributes and operations are given in the detailed figures.")
    left = ["SupportTicket", "TicketReply", "Suggestion", "Vote", "ContentReport", "ReportExport"]
    boxes = [(n, 0, i * 70, 110, 26) for i, n in enumerate(left)] + [("Account", 190, 0, 60, 380),
             ("ThreadSummary", 330, 0, 105, 26), ("MetricSnapshot", 330, 60, 105, 26), ("CompletionCertificate", 330, 120, 105, 40), ("Concern", 330, 200, 105, 26), ("ChatMessage", 330, 270, 105, 26),
             ("Contract", 512, 0, 62, 330), ("Project", 650, 0, 115, 26), ("Proposal", 650, 60, 115, 26), ("PrdVersion", 650, 130, 115, 26), ("ContractVersion", 650, 215, 115, 26), ("Acknowledgment", 650, 300, 115, 26),
             ("ContractMilestone", 486, 430, 114, 26), ("Task", 690, 430, 75, 26), ("TaskChange", 680, 520, 85, 26), ("Submission", 325, 420, 80, 90), ("ProjectFile", 160, 430, 90, 26), ("DeliveryDecision", 138, 482, 112, 26),
             ("QaReport", 325, 570, 80, 26), ("CriterionResult", 150, 570, 110, 26), ("EscrowAllocation", 486, 560, 114, 160), ("ProviderEvent", 310, 640, 95, 26), ("Settlement", 310, 700, 95, 26), ("LedgerEntry", 680, 580, 85, 26), ("Invoice", 680, 660, 85, 26)]
    links = [("Account", n, "W") for n in left] + [("Account", n, "E") for n in ("CompletionCertificate", "Concern", "ChatMessage")] + [
        ("SupportTicket", "TicketReply", "S"), ("Suggestion", "Vote", "S")] + [("Contract", n, "W") for n in ("ThreadSummary", "MetricSnapshot", "CompletionCertificate", "Concern", "ChatMessage")] + [
        ("Contract", n, "E") for n in ("Project", "Proposal", "ContractVersion")] + [("PrdVersion", "ContractVersion", "S"), ("ContractVersion", "Acknowledgment", "S"), ("Contract", "ContractMilestone", "S"),
        ("ContractMilestone", "Task", "E"), ("Task", "TaskChange", "S"), ("ContractMilestone", "Submission", "W"), ("Submission", "ProjectFile", "W", {"ta": .25}), ("Submission", "DeliveryDecision", "W", {"ta": .85}),
        ("Submission", "QaReport", "S", {"lw": 90}), ("QaReport", "CriterionResult", "W"), ("ContractMilestone", "EscrowAllocation", "S"), ("ProviderEvent", "EscrowAllocation", "E"), ("EscrowAllocation", "Settlement", "W", {"sb": "E"}),
        ("EscrowAllocation", "LedgerEntry", "E"), ("EscrowAllocation", "Invoice", "E"), ("ChatMessage", "ProjectFile", "S", {"pts": [(350, 296), (350, 400), (205, 400), (205, 430)]})]
    bad += overview("class_00_overview_delivery", boxes, links, "Dashed border: designed, not yet built. Account, Project, Proposal and PrdVersion are detailed in the marketplace overview.")
    return bad


def erds():
    bad = []
    k = dict(keys=keys_for)
    bad += build("erd_1_identity_ai", [(0, 170, 24, ["ClientProfile", "FreelancerProfile", "Session", "AccountToken", "LoginEvent", "IdentityRequest", "CompetenceEvidence"]), (250, 130, 0, [("Account", 500)]), (460, 160, 24, ["Notification", "CreditEvent", "ReportExport", "AuditEvent", "AiCall"]),
                 (690, 160, 24, ["EmailMessage", "AiBudget", "Embedding", "CategoryRate", "AiFunction", 20, "AiConfigVersion"])],
                 [("Account", n, "W") for n in ("ClientProfile", "FreelancerProfile", "Session", "AccountToken", "LoginEvent", "IdentityRequest", "CompetenceEvidence")] + [("Account", n, "E") for n in ("Notification", "CreditEvent", "ReportExport", "AuditEvent", "AiCall")]
                 + [("AiFunction", "AiCall", "W"), ("AiFunction", "AiConfigVersion", "S")], **k)
    bad += build("erd_2_scoping_matching", [(0, 70, 60, [("Account", 600)]), (130, 145, 40, ["MatchResult", "Invitation", "Project", ("Proposal", 100), 25, "CreditEvent"]), (345, 145, 40, ["MatchRun", 90, "PrdVersion", 30, "ProposalVersion", "CounterOffer"]), (565, 158, 26, ["AiCall", 144, "Milestone", ("Screening", 45)])],
                 [("Account", "MatchResult", "E"), ("Account", "Invitation", "E"), ("Account", "Project", "E"), ("Account", "Proposal", "E"), ("Account", "CreditEvent", "E"), ("MatchRun", "MatchResult", "W"), ("Project", "Invitation", "N"), ("Project", "PrdVersion", "E", {"ta": .7}), ("Project", "Proposal", "S"), ("PrdVersion", "MatchRun", "N"),
                  ("Project", "MatchRun", "E", {"sb": "W", "ta": .1, "tb": .85, "via": 310}), ("Proposal", "ProposalVersion", "E"), ("Proposal", "CounterOffer", "E"), ("Proposal", "CreditEvent", "S"), ("PrdVersion", "Milestone", "E"), ("PrdVersion", "Screening", "E"), ("ProposalVersion", "Screening", "E"), ("AiCall", "Screening", "E", {"sb": "E", "via": 748})],
                 refs=("Account", "AiCall"), **k)
    bad += build("erd_3_contract_delivery", [(0, 150, 34, ["CompletionCertificate", "MetricSnapshot", "Concern", 30, "Task", 12, "TaskChange", "ProviderEvent", "Settlement"]), (195, 155, 45, [("Contract", 190), "ContractMilestone", ("EscrowAllocation", 170)]), (398, 155, 34, ["ContractVersion", 12, "Acknowledgment", 45, "Submission", 12, "ProjectFile", "LedgerEntry", "Invoice"]), (618, 140, 34, ["PrdVersion", 205, "DeliveryDecision", "QaReport", 12, "CriterionResult"])],
                 [("Contract", "CompletionCertificate", "W"), ("Contract", "MetricSnapshot", "W"), ("Contract", "Concern", "W"), ("Contract", "ContractVersion", "E"), ("ContractVersion", "Acknowledgment", "S"), ("PrdVersion", "ContractVersion", "W"), ("Contract", "ContractMilestone", "S"), ("ContractMilestone", "Task", "W", {"sb": "E"}), ("Task", "TaskChange", "S"),
                  ("ContractMilestone", "Submission", "E", {"sb": "W"}), ("Submission", "ProjectFile", "S"), ("Submission", "DeliveryDecision", "E", {"sb": "W"}), ("Submission", "QaReport", "E", {"sb": "W", "ta": .88, "via": 580}), ("QaReport", "CriterionResult", "S"), ("ContractMilestone", "EscrowAllocation", "S"), ("ProviderEvent", "EscrowAllocation", "E"), ("EscrowAllocation", "Settlement", "W"),
                  ("EscrowAllocation", "LedgerEntry", "E"), ("EscrowAllocation", "Invoice", "E")], refs=("PrdVersion",), **k)
    bad += build("erd_4_support", [(0, 170, 45, ["ThreadSummary", "ChatMessage", "ContentReport", "Concern"]), (290, 160, 45, [("Contract", 70), ("Account", 370)]), (570, 170, 46, ["ProjectFile", 60, "SupportTicket", "TicketReply", "Suggestion", "Vote"])],
                 [("Contract", "ThreadSummary", "W"), ("Contract", "ChatMessage", "W"), ("Account", "ChatMessage", "W"), ("Account", "ContentReport", "W"), ("Account", "Concern", "W"), ("Account", "SupportTicket", "E"), ("SupportTicket", "TicketReply", "S"), ("Account", "TicketReply", "E"), ("Account", "Suggestion", "E"), ("Suggestion", "Vote", "S"), ("Account", "Vote", "E"),
                  ("ChatMessage", "ProjectFile", "W", {"pts": "chat"})], refs=("Contract", "Account", "Concern"), **k)
    return bad


def main():
    bad = []
    R = bad.extend
    E = {}
    # detailed entity diagrams
    R(build("class_01_account", [(0, 200, 34, ["ClientProfile", "Session", "LoginEvent"]), (300, 210, 0, [("Account", 70)]), (610, 200, 34, ["FreelancerProfile", "AccountToken"])],
            [("Account", "ClientProfile", "W"), ("Account", "Session", "W"), ("Account", "LoginEvent", "W"), ("Account", "FreelancerProfile", "E"), ("Account", "AccountToken", "E")]))
    R(build("class_02_verification", [(0, 180, 40, ["IdentityRequest", "CompetenceEvidence"]), (290, 100, 0, [("Account", 330)]), (500, 220, 40, ["CreditEvent", "Notification", "CompletionCertificate", 20, "Contract"])],
            [("Account", "IdentityRequest", "W"), ("Account", "CompetenceEvidence", "W"), ("Account", "CompletionCertificate", "E"), ("Account", "CreditEvent", "E"), ("Account", "Notification", "E"),
             ("Contract", "CompletionCertificate", "N")], refs=("Account", "Contract")))
    R(build("class_03_scoping", [(0, 170, 0, ["Account", 190, "CategoryRate"]), (285, 215, 60, ["Project", "PrdVersion", "ProposalVersion"]), (610, 190, 45, [190, "Milestone", "Screening", "AiCall"])],
            [("Account", "Project", "E"), ("Project", "PrdVersion", "S"), ("PrdVersion", "CategoryRate", "W"), ("PrdVersion", "Milestone", "E"), ("PrdVersion", "Screening", "E"), ("AiCall", "Screening", "N"),
             ("ProposalVersion", "Screening", "E", {"sb": "W", "tb": .9, "via": 570})], refs=("Account", "AiCall", "ProposalVersion")))
    R(build("class_04_matching", [(0, 150, 0, [60, ("Account", 260)]), (275, 200, 60, [60, "MatchResult", "Invitation"]), (600, 200, 60, ["PrdVersion", "MatchRun", 40, "Project"])],
            [("Account", "MatchResult", "E"), ("Account", "Invitation", "E"), ("MatchRun", "MatchResult", "W"), ("PrdVersion", "MatchRun", "S"), ("Project", "MatchRun", "N"), ("Project", "Invitation", "W")],
            refs=("Account", "PrdVersion", "Project")))
    R(build("class_05_proposal", [(0, 150, 130, [90, "Account", "Project"]), (270, 190, 60, [50, ("Proposal", 350), "CreditEvent"]), (580, 210, 50, ["Screening", "ProposalVersion", "CounterOffer", "Contract"])],
            [("Account", "Proposal", "E"), ("Project", "Proposal", "E"), ("Proposal", "ProposalVersion", "E"), ("Proposal", "CounterOffer", "E"), ("ProposalVersion", "Screening", "N"), ("Proposal", "CreditEvent", "S"),
             ("Proposal", "Contract", "E")], refs=("Account", "Project", "Screening", "Contract", "CreditEvent")))
    R(build("class_06_contract", [(0, 110, 60, ["Project", "Proposal"]), (230, 185, 70, [("Contract", 60), "ContractMilestone"]), (530, 210, 50, ["PrdVersion", "ContractVersion", "Acknowledgment"])],
            [("Project", "Contract", "E"), ("Proposal", "Contract", "E"), ("Contract", "ContractVersion", "E"), ("ContractVersion", "Acknowledgment", "S"), ("Contract", "ContractMilestone", "S"),
             ("PrdVersion", "ContractVersion", "S")], refs=("Project", "Proposal", "ContractMilestone", "PrdVersion")))
    R(build("class_07_workspace", [(0, 200, 60, ["Task", "TaskChange"]), (310, 200, 60, ["Contract", "ContractMilestone", "ChatMessage"]), (620, 190, 70, [80, "Submission", "ProjectFile"])],
            [("Contract", "ContractMilestone", "S"), ("ContractMilestone", "Task", "W"), ("Task", "TaskChange", "S"), ("ContractMilestone", "Submission", "E"), ("Submission", "ProjectFile", "S"), ("ChatMessage", "ProjectFile", "E", {"sb": "W"})],
            refs=("Contract", "ChatMessage")))
    R(build("class_08_payment", [(0, 200, 50, ["ContractMilestone", "ProviderEvent", "Concern", "Contract"]), (320, 200, 60, [("EscrowAllocation", 60), "Settlement", "Account"]), (640, 180, 60, ["LedgerEntry", "Invoice"])],
            [("ContractMilestone", "EscrowAllocation", "E", {"sb": "W"}), ("ProviderEvent", "EscrowAllocation", "E"), ("EscrowAllocation", "LedgerEntry", "E"), ("EscrowAllocation", "Invoice", "E"), ("EscrowAllocation", "Settlement", "S"), ("Contract", "Concern", "N"),
             ("Account", "Concern", "W", {"sb": "E", "tb": .5, "via": 260})], refs=("ContractMilestone", "Contract", "Account")))
    R(build("class_09_quality_analytics", [(0, 190, 0, [0, "DeliveryDecision", 220, "Contract", 110, "Account"]), (310, 190, 60, ["Submission", "QaReport"]), (620, 190, 70, ["CriterionResult", 60, "MetricSnapshot", "ReportExport"])],
            [("Submission", "DeliveryDecision", "W", {"sb": "E"}), ("Submission", "QaReport", "S", {"lw": 90}), ("QaReport", "CriterionResult", "E", {"sb": "W"}), ("Contract", "MetricSnapshot", "E", {"sb": "W"}), ("Account", "ReportExport", "E", {"sb": "W"})],
            refs=("Submission", "Contract", "Account")))
    R(build("class_10_collaboration", [(0, 175, 50, [60, "ThreadSummary", "ChatMessage", "ContentReport"]), (300, 110, 60, [60, ("Contract", 130), ("Account", 405)]), (515, 200, 50, ["ProjectFile", 80, "SupportTicket", "TicketReply", "Suggestion", "Vote"])],
            [("Contract", "ChatMessage", "W", {"ta": .7}), ("Contract", "ThreadSummary", "W"), ("Account", "ChatMessage", "W"), ("Account", "ContentReport", "W"), ("Account", "SupportTicket", "E"), ("SupportTicket", "TicketReply", "S"), ("Account", "TicketReply", "E"), ("Account", "Suggestion", "E"),
             ("Suggestion", "Vote", "S"), ("Account", "Vote", "E"), ("ChatMessage", "ProjectFile", "W", {"sb": "N", "pts": "chat"})], refs=("Contract", "Account", "ProjectFile")))
    R(build("class_11_ai", [(0, 180, 50, ["AiProvider", "RemoteAiProvider", "OfflineAiProvider", "Account", "AuditEvent", "AuditService"]), (285, 200, 60, [("AiService", 30), "AiCall"]), (590, 185, 50, ["AiBudget", "Embedding", "AiFunction", "AiConfigVersion"])],
            [("AiService", "AiProvider", "W"), ("AiProvider", "RemoteAiProvider", "S"), ("AiProvider", "OfflineAiProvider", "W", {"sb": "W", "via": -25}), ("AiService", "AiCall", "S"), ("AiService", "AiBudget", "E"), ("AiService", "Embedding", "E"), ("AiFunction", "AiCall", "W"),
             ("AiFunction", "AiConfigVersion", "S"), ("Account", "AiCall", "E"), ("Account", "AuditEvent", "S"), ("AuditService", "AuditEvent", "N")], refs=("Account",)))
    R(control("class_12_control_marketplace", ["AccountService", "ProfileService", "VerificationService", "ScopingService", "MatchingService"], 3))
    R(control("class_13_control_contract", ["CreditService", "ProposalService", "ContractService"], 1))
    R(control("class_14_control_delivery", ["WorkspaceService", "PaymentService", "QaService"], 1))
    R(control("class_15_control_support", ["DashboardService", "CollaborationService", "SupportService", "NotificationService"], 1))
    R(overviews())
    missing = [r for r in REL if r not in shown]
    assert not missing, missing
    R(erds())
    return bad


if __name__ == "__main__":
    from core_draw import rasterize
    main()
    rasterize()
