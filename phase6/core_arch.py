"""Line-and-box, conceptual and layered architecture diagrams."""
from core_draw import Diagram


def box_line():
    d = Diagram("arch_1_line_box", 12.5)
    B = lambda n, x, y, w, h, t: d.label_box(n, x, y, w, h, t)
    c, w = (0, 270, 540), 200
    B("ui", 0, 0, 335, 46, "Client and Freelancer Web Interface")
    B("admin", 405, 0, 335, 46, "Administrator Panel")
    B("identity", 0, 96, 740, 46, "Identity, Verification and Access Control")
    B("scoping", c[0], 196, w, 54, "Project Scoping")
    B("matching", c[1], 196, w, 54, "Talent Matching")
    B("contracts", c[2], 196, w, 54, "Contracts and Proposals")
    B("ai", 0, 304, 430, 46, "AI Service Layer and Registry")
    B("qa", c[0], 410, w, 54, "QA and Validation")
    B("workspace", c[1], 410, w, 54, "Project Workspace")
    B("payments", c[2], 410, w, 54, "Escrow and Payments")
    B("support", c[1], 520, w, 54, "Collaboration and Support")
    B("dashboard", c[2], 520, w, 54, "Analytics and Dashboard")
    L = d.link
    L("ui", "identity", "S"); L("admin", "identity", "S")
    for n in ("scoping", "matching", "contracts"):
        L("identity", n, "S")
    L("scoping", "matching", "E"); L("matching", "contracts", "E"); L("scoping", "ai", "S"); L("matching", "ai", "S")
    L("contracts", "ai", "S", "E", ta=.12)
    L("contracts", "workspace", "S", "N", ta=.3, tb=.92, via=380)
    L("contracts", "payments", "S", ta=.65)
    L("ai", "qa", "S"); L("qa", "workspace", "E"); L("workspace", "payments", "E"); L("workspace", "support", "S"); L("payments", "dashboard", "S"); L("support", "dashboard", "E")
    L("support", "ai", "W", "W", via=-28)
    return d.save()


def conceptual():
    d = Diagram("arch_2_conceptual", 12)
    B = d.label_box
    for n, x in (("Client", 0), ("Freelancer", 155), ("Administrator", 310)):
        B(n, x, 0, 130, 36, n, radius=18)
    B("web", 0, 100, 440, 62, "Web Application", ["Next.js 15 and React 19: marketplace screens and Admin panel"])
    B("sec", 0, 232, 440, 80, "Security Services", ["Database sessions, role and ownership checks, input validation, sign-in, link and AI limits, security headers"])
    B("app", 0, 382, 440, 150, "Application Services", ["Built: Identity and Verification, Project Scoping, Talent Matching, AI Service Layer, Audit", "Designed: Contracts and Proposals, Project Workspace, Escrow and Payments, QA and Validation, Dashboard, Collaboration and Support"])
    B("db", 0, 612, 135, 84, "PostgreSQL 17 with pgvector", ["Records, audit, vectors"])
    B("files", 152, 612, 135, 84, "Private File Storage", ["Evidence files"])
    B("redis", 305, 612, 135, 84, "Redis 7 and BullMQ", ["Jobs and real-time events"], dashed=True)
    B("model", 585, 352, 165, 58, "AI Model Service", ["OpenAI-compatible"])
    B("stripe", 585, 440, 165, 50, "Stripe Test Mode", [], dashed=True)
    B("mail", 585, 530, 165, 50, "Email Delivery Service", [], dashed=True)
    L = lambda a, b, s, t, **k: d.link(a, b, s, label=t, **{"kind": "arrow", "lw": 120, **k})
    L("Client", "web", "S", "HTTPS"); L("Freelancer", "web", "S", "HTTPS"); L("Administrator", "web", "S", "HTTPS")
    L("web", "sec", "S", "request with session cookie", ta=.3); L("sec", "web", "N", "page or safe message", ta=.7)
    L("sec", "app", "S", "authorized command", ta=.3); L("app", "sec", "N", "result", ta=.7)
    L("app", "db", "S", "transactions", kind="both"); L("app", "files", "S", "private files", kind="both"); L("app", "redis", "S", "jobs", kind="both", dashed=True)
    L("app", "model", "E", "minimized text", ta=.1); L("model", "app", "W", "structured answer", ta=.9)
    L("app", "stripe", "E", "test funding", ta=.1, dashed=True); L("stripe", "app", "W", "verified event", ta=.9, dashed=True)
    d.link("app", "mail", "E", "W", pts=[(420, 532), (420, 555), (585, 555)], kind="arrow", label="queued message", dashed=True)
    for i, t in enumerate(["Dashed: designed, not yet connected. Without an AI key, a rule-based provider", "inside the application replaces the AI Model Service."]):
        d.text(0, 730 + i * 15, t, 12, color="#333")
    return d.save()


def layered():
    from core_draw import wrap
    d = Diagram("arch_3_layers", 12)
    W, H, G = 700, 118, 48
    layers = [
        ("Presentation layer", "src/app, src/components", [("Public pages", "register, sign in, confirm, recover"), ("Client screens", "brief, PRD, talent"), ("Freelancer screens", "Passport, opportunities"), ("Admin screens", "queues, AI, audit"), ("Server actions", "session check, form input")]),
        ("Application service layer", "src/server/*-service.ts", [("Account, Profile, Verification", "services"), ("Scoping, Matching", "services"), ("Credit, Audit, Ai", "services"), ("Proposal, Contract, Workspace", "services", True), ("Payment, Qa, Dashboard, Collaboration, Support", "", True)]),
        ("Domain rule layer", "src/server/rules", [("account", "password, email"), ("scoping", "checklist, clarity, creep, budget"), ("matching", "eligibility, ranking"), ("screening, reputation, credits", ""), ("fees, release, QA score", "", True)]),
        ("Infrastructure layer", "src/server/infra, prisma", [("db", "Prisma client, locks"), ("ai-provider", "remote and offline"), ("files, crypto", "storage, hashes"), ("audit, notify", "append, queue"), ("payment, email", "adapters", True)]),
    ]
    y = 0
    for i, (title, path, parts) in enumerate(layers):
        name = f"L{i}"
        d.box(name, 0, y, W, H, stroke="#086b63", width=1.4)
        d.text(10, y + 18, title, 12.5, True, color="#086b63", owner=name)
        d.text(W - 10, y + 18, path, 12, anchor="end", color="#333", owner=name)
        for j, p in enumerate(parts):
            x = 10 + j * 137
            d.parts.append(f'<rect x="{x}" y="{y + 28}" width="131" height="80" fill="#fff" stroke="#000"{" stroke-dasharray=" + chr(34) + "5 3" + chr(34) if len(p) > 2 else ""}/>')
            rows = [(t, True) for t in wrap(p[0], 123, 12, True)] + [(t, False) for t in wrap(p[1], 123, 12) if t]
            assert len(rows) <= 5, p
            top = y + 28 + (80 - 14 * len(rows)) / 2 + 11
            for k, (t, b) in enumerate(rows):
                d.text(x + 65.5, top + k * 14, t, 12, b, "middle", owner=name)
        y += H + G
    for i, label in enumerate(["validated command", "values to decide on"]):
        d.link(f"L{i}", f"L{i + 1}", "S", kind="arrow", label=label, ta=.4, lw=240)
    y3 = 3 * (H + G)
    d.link("L1", "L3", "E", "N", kind="arrow", pts=[(W, H + G + 60), (W + 22, H + G + 60), (W + 22, y3 - 22), (480, y3 - 22), (480, y3)])
    d.text(715, y3 - 27, "database and provider access", 12, anchor="end")
    for i, t in enumerate(["Calls go downward only, and the rule layer calls no other layer. Pages also read", "lists for display through the database client. Dashed: designed, not yet built."]):
        d.text(0, y - G + 24 + i * 15, t, 12, color="#333")
    return d.save()


if __name__ == "__main__":
    box_line(); conceptual(); layered()
