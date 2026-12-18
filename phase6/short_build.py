"""Build the short report (under 125 pages): condensed Chapter 2, core models of Chapter 3, a note for Chapter 4 and a short Chapter 5.

Usage: python phase6/short_build.py [4]     with 4: include content/ch4.md
"""
import io
import re
import sys
import zipfile

import docx
from docx.enum.text import WD_ALIGN_PARAGRAPH as ALIGN
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt
from PIL import Image

WITH4, sys.argv = "4" in sys.argv[1:], sys.argv[:1]
import class_model as model
import doc_build as b
import evidence

zipfile.ZipExtFile._update_crc = lambda self, data: None
b.OUT = b.ROOT / "output/docx/Kinetix_SDS_Short_v1.0.docx"
CORE_UC = ["UC-01", "UC-45", "UC-21", "UC-22", "UC-23", "UC-39", "UC-28", "UC-29", "UC-41", "UC-59"]
CLASS_FIGS = ["Account and access", "Project scoping", "Talent matching", "Contracts and amendments", "Escrow and payments", "AI service layer and audit"]
STATES = ["Account", "PRD Version", "Proposal", "Contract Milestone", "Escrow Allocation"]
TESTS = [1, 9, 11, 12, 14, 16, 18, 20, 23, 25, 27, 29, 30, 32, 35, 36, 38, 39, 40, 41, 42, 43, 46, 51, 54, 55, 56, 58, 59, 62, 63, 66, 68, 72, 73, 75, 77, 78, 80, 81, 82, 83]


class Short(b.Writer):
    compact = True

    def image(self, caption, target):
        """A height after # limits the figure. Pictures are reduced to the resolution that the page can show."""
        path, _, limit = target.partition("#")
        path = (self.base / path).resolve()
        if not path.is_file():
            return b.fail(f"Missing image: {target}")
        with Image.open(path) as im:
            w, h = im.size
            width = min(6.5, float(limit or 6.7) * w / h)
            im = im.convert("RGB")
            if w > width * 300:
                im = im.resize((int(width * 300), int(width * 300 * h / w)), Image.LANCZOS)
            data = io.BytesIO()
            im.save(data, "PNG", optimize=True)
        before = list(self.d.element.body)[-2]
        if before.tag == qn("w:p"):
            last = docx.text.paragraph.Paragraph(before, self.d)
            if last.style.name == "Normal" and last.text.strip():
                last.paragraph_format.keep_with_next = last.paragraph_format.keep_together = True
        p = self.d.add_paragraph()
        p.alignment, p.paragraph_format.keep_with_next = ALIGN.CENTER, True
        p.paragraph_format.line_spacing, p.paragraph_format.space_after = 1.0, Pt(2)
        data.seek(0)
        p.add_run().add_picture(data, width=Inches(width))
        props = p._p.xpath(".//wp:docPr")[0]
        props.set("descr", caption)
        props.set("title", caption)
        self.caption("Figure", caption, False)


def table(caption, head, rows):
    cell = lambda c: re.sub(r"\s*\n\s*", " ", str(c)).replace("|", "/").strip()
    return "\n".join([f"Table: {caption}", "", "| " + " | ".join(head) + " |", "|" + " --- |" * len(head), *("| " + " | ".join(map(cell, r)) + " |" for r in rows)])


def chapter2():
    d = docx.Document(b.SRS)
    heads, texts, tables, caption = ["", "", "", ""], {}, [], ""
    for e in d.element.body:
        if e.tag == qn("w:p"):
            p, t = docx.text.paragraph.Paragraph(e, d), "".join(x.text or "" for x in e.iter(qn("w:t"))).strip()
            style = p.style.name
            if style.startswith("Heading"):
                n = int(style[-1])
                heads[n - 1:] = [t] + [""] * (4 - n)
            elif style == "Caption":
                caption = t
            elif t and style == "Normal":
                texts.setdefault(heads[2] or heads[1] or heads[0], []).append(t)
        elif e.tag == qn("w:tbl"):
            t = docx.table.Table(e, d)
            tables.append((re.sub(r"^Table 2\.\d+ ", "", caption), heads[2] or heads[1], heads[3], [[c.text for c in r.cells] for r in t.rows]))
    named = {c: rows for c, _, _, rows in tables}
    keep = lambda name: table(name, named[name][0], named[name][1:])
    out = ["# Chapter 2: Requirement Analysis", texts["Chapter 2 Requirement Analysis"][1],
           "This chapter is a condensed form of the approved Software Requirements Specification, Version 1.0, of 26 October 2026. All requirement identifiers and requirement statements are unchanged. Planned verification, scope traceability and mobile mockups are found in the approved document.",
           "## User Classes and Characteristics", keep("User classes and characteristics"), keep("Actor permission summary"),
           "## Operating Environment", *texts["2.2 Operating Environment"], "## Design and Implementation Constraints", keep("Design and implementation constraints"),
           "## Use case Diagram", "The model contains nine actors and sixty-five use cases, shown in nine views. UC-01 to UC-65 correspond to the functional requirements FR-001 to FR-065. Agents, Capabilities, the ledger and the scheduler are inside the system boundary."]
    views = ["System overview", "Shared account and role access", "Shared project collaboration and support", "Client scoping, matching and hiring", "Client delivery decisions and payments", "Freelancer evidence, opportunities and proposals",
             "Freelancer project execution and earnings", "Admin verification, moderation and support", "Admin oversight, audit and held-fund settlement"]
    for n, name in enumerate(views, 1):
        path = f"phase2/diagrams/P{n:02}.png"
        out += [f"{['This view gives the', 'This view covers'][n > 1]} {name if name.startswith(('Client', 'Freelancer', 'Admin')) else name[0].lower() + name[1:]}.", f"![Use case diagram: {name}](../../{path}#6.6)"]
    out += ["## Requirement Identifying Technique", *texts["2.5 Requirement Identifying Technique"],
            "### Mockups and Screen Requirements", "Each screen requirement obliges Kinetix to enforce the listed field rules for the applicable role, state and action at the service boundary as well as in the interface, and to show pending, empty, error, held and success states truthfully. The fields marked Optional may be left empty."]
    screens = [(s, rows) for c, _, s, rows in tables if c.endswith("field validation and visibility")]
    assert len(screens) == 22
    for s, _ in screens:
        out.append(f"![Mockup {s}](../../phase3/screens/{s[:3]}_desktop.png#2.45)")
    fields = lambda rows: "; ".join(f"{r[0][4:]} {r[1]}: " + r[2].replace("For applicable action: ", "").replace("Optional/display: Optional", "Optional").replace("Optional/display: ", "Optional. ").rstrip(".") for r in rows[1:]) + "."
    out.append(table("Screen requirements and field rules", ["ID", "Screen", "Fields and rules"], [[f"FR-UI-{s[1:3]}", s, fields(rows)] for s, rows in screens]))
    events = [(c, {r[0]: r[1] for r in rows[1:]}) for c, _, _, rows in tables if c.startswith("EV-")]
    assert len(events) == 30
    out += ["### Event-Response Analysis", "Backend processes, provider callbacks and timers are specified as events. A failure preserves the committed state and the human approval gates.",
            table("Event-response analysis", ["Event", "Trigger", "Response and resulting state", "Exception handling"], [[c, v["Trigger"], v["Response / state"], v["Exception / retry"]] for c, v in events]),
            "## Functional Requirements", "Each requirement has a unique identifier, a testable statement and its business rules. The screen requirements FR-UI-01 to FR-UI-22 are listed in the section on mockups."]
    modules = {}
    for c, section, _, rows in tables:
        if m := re.match(r"(FR-(?:UI-)?\d+) (.+)", c):
            modules.setdefault(section, [])
            if "UI" not in m[1]:
                body = re.search(r"FR-\d+: (.+?)(?:\n|$)", rows[1][1])[1]
                modules[section].append([m[1], f"**{m[2]}.** {body}", ", ".join(re.findall(r"R\d\d", rows[1][2].split("Scope")[0]))])
    for section, rows in modules.items():
        name = re.sub(r"^[\d.]+ ", "", section)
        out += [f"### {name}", table(f"Functional requirements: {name}", ["ID", "Requirement", "Rules"], rows)]
    prd = named["PRD checklist"][1:]
    out += ["### Fixed PRD and AI Policy Schedules",
            "Fourteen core items are required: " + "; ".join(r[1] for r in prd if r[2] == "Yes") + ". Six items are optional: " + "; ".join(r[1] for r in prd if r[2] != "Yes") + ". Approval needs all core items and at least 16 of the 20 items.",
            keep("AI registry and human approval gates"), "### Business Rule Key", "The rule numbers in the requirement tables refer to the following policy subjects: " + "; ".join(f"{r[0]} {r[1]}" for r in named["Business rule key"][1:]) + ".",
            "## Non-Functional Requirements"]
    quality = {}
    for c, section, _, rows in tables:
        if c.startswith("NFR-"):
            quality.setdefault(re.sub(r"^[\d.]+ ", "", section), []).append([c.split()[0], f"**{c.split(' ', 1)[1]}.** {rows[1][1]}"])
    for name, rows in quality.items():
        out += [f"### {name}", table(f"{name} requirements", ["ID", "Requirement"], rows)]
    links = [[c.split()[0], f"**{c.split(' ', 1)[1]}.** {rows[1][1]}", rows[3][1]] for c, _, _, rows in tables if c.startswith("IF-")]
    out += ["## External Interface Requirements", table("User, software, hardware and communications interfaces", ["ID", "Contract", "Failure behavior"], links)]
    text = "\n\n".join(out)
    count = lambda pattern: len(set(re.findall(pattern, text)))
    want = {r"\| FR-(?:UI-)?\d+ \|": 133, r"\| NFR-\w+-\d+ \|": 31, r"\| IF-\w+-\d+ \|": 12, r"\| EV-\d+ ": 30}
    assert all(count(k) == v for k, v in want.items()), {k: count(k) for k in want}
    return text


def section(text, title):
    """Text of one heading up to the next heading of the same or a higher level, without the heading."""
    m = re.search(rf"(?m)^(#+) {re.escape(title)}$", text)
    assert m, title
    rest = text[m.end():]
    end = re.search(rf"(?m)^#{{1,{len(m[1])}}} ", rest)
    return rest[:end.start() if end else None].strip()


def chapter3():
    core, act, seq = b.read("ch3_core.md"), b.read("ch3_activity.md"), b.read("ch3_sequence.md")
    figure = lambda text, h: re.sub(r"(?m)^(!\[.+\]\(.+?)\)$", rf"\1#{h})", text)
    first = lambda text: re.split(r"\n\nTable: ", text)[0]
    out = ["# Chapter 3: Design and Architecture", "This chapter describes the design of Kinetix: the conceptual architecture, the architecture style, the design models and the data design. The architecture, class and data models cover all ten modules. The behavioral models concentrate on ten core workflows, in line with the focus of the project template. Modules 1, 2, 3 and 10 are built, and the other modules are designed.",
           "## System Architecture Overview"]
    for t, h in (("Main Components", 3.9), ("Conceptual Architecture", 5.2), ("Technologies and Services", 4)):
        out += [f"### {t}", figure(section(core, t), h)]
    out += ["## Architecture Style and Pattern", figure(section(core, "Selected Style"), 4.6), "### Rationale", section(core, "Rationale"), "### Alternatives Considered", section(core, "Alternatives Considered"),
            "## Design Models", "Kinetix was designed with an object-oriented approach and is developed in increments. Activity diagrams show the actions of a workflow, sequence diagrams show the cooperation of objects, class diagrams show the structure, and state diagrams show the life cycle of objects. Data flow diagrams belong to the procedural approach and are therefore not used.",
            "### Activity Diagrams", "Decisions use empty UML nodes, and every outgoing path has a guard in square brackets. Simple login, view and edit operations need no diagram."]
    for uc in CORE_UC:
        out.append(figure(section(act, re.search(rf"(?m)^### (Activity Diagram: {uc} .+)$", act)[1]), 6.9))
    marketplace = re.findall(r"(?ms)^The (?:first|second) overview.+?\n\n!\[.+?\)$", section(core, "Class Diagrams"))
    assert len(marketplace) == 2, len(marketplace)
    out += ["### Class Diagrams", "A filled diamond shows composition, a hollow diamond shows aggregation, a plain line shows an association and a hollow triangle shows generalization. Each association has a name and multiplicity at both ends. A dashed border marks a class that is designed and not yet built. Two overviews show all related entity classes, and six detailed diagrams show the attributes and operations of the core modules.",
            *(figure(m, 6.6) for m in marketplace)]
    for t in CLASS_FIGS:
        out.append(figure(first(section(core, f"Class Diagram: {t}")), 6.2))
    short = lambda t: " ".join(re.split(r"(?<=[.]) (?=[A-Z])", t)[:2])
    out += ["The table discusses every class of the model. Control classes carry the operations that the interface requests.",
            table("Discussion of the classes", ["Class", "Module", "Status", "Discussion"], [[e[0], e[1], "Built" if e[2] else "Designed", short(e[5])] for e in model.ENTITIES] + [[s[0], s[1], "Built" if s[2] else "Designed", short(s[4])] for s in model.SERVICES]),
            "### Sequence Diagrams", "Every participant is an actor, the interface or a class of the class model, and every message to a class is an operation that the class declares."]
    for uc in CORE_UC:
        out.append(figure(section(seq, re.search(rf"(?m)^### (Sequence Diagram: {uc} .+)$", seq)[1]), 6.9))
    out += ["### State Transition Diagrams", "State diagrams are used for objects whose permitted actions depend on earlier events. The five most important objects are shown."]
    for t in STATES:
        out.append(figure(section(core, f"State Diagram: {t}"), 4.7))
    out += ["## Data Design", section(core, "Transformation of Information into Data Structures"), section(core, "Processing and Protection of Data"), section(core, "Data Storage Items"), "### Entity Relationship Diagrams", figure(section(core, "Entity Relationship Diagrams"), 5.4),
            "### Data Dictionary", "The table lists the attributes and types of every entity. The keys are shown in the entity relationship diagrams.",
            table("Data dictionary", ["Entity", "Attributes and types"], [[e[0], e[3]] for e in model.ENTITIES])]
    return "\n\n".join(out)


def chapter5():
    """Fills the short template with the recorded test results and puts the long version back."""
    template = b.CONTENT / "ch5.template.md"
    long = template.read_text(encoding="utf-8")
    try:
        template.write_text(b.read("ch5.short.bak.md"), encoding="utf-8")
        evidence.CORE = TESTS
        evidence.main()
        return b.read("ch5.md")
    finally:
        template.write_text(long, encoding="utf-8")
        evidence.CORE = list(evidence.CASES)
        evidence.main()


document = docx.Document(b.SRS)
body = document.element.body
for e in list(body)[:-1]:
    body.remove(e)
for key in [k for k, rel in document.part.rels.items() if rel.reltype.endswith("/image")]:
    del document.part.rels[key]
blank = OxmlElement("w:p")
body.insert(0, blank)
b.front_matter(document)
body.remove(blank)
writer = Short(document, b.CONTENT)
for part in (chapter2(), chapter3(), b.read("ch4.md") if WITH4 else b.PENDING4, chapter5(), b.read("references.md")):
    writer.markdown(part)
b.save(document)
