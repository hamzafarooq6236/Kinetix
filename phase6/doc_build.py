"""Assemble the Kinetix report: title page, lists, approved Chapter 2, then Markdown Chapters 3 to 5 and References.

Usage: python phase6/doc_build.py            merged report with Chapters 2 to 5
       python phase6/doc_build.py no4        merged report with a note in place of Chapter 4
       python phase6/doc_build.py 3          Chapter 3 as a separate document (also 4 or 5)
"""
import copy
import io
import re
import sys
import zipfile
from pathlib import Path

import docx
from docx.enum.text import WD_ALIGN_PARAGRAPH as ALIGN
from docx.opc.package import OpcPackage
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Emu, Inches, Pt
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
SRS = ROOT / "output/docx/Kinetix_SRS_v1.0.docx"
TEMPLATE = ROOT / "Final Report Template_FA_26(BSSE Program).docx"
CONTENT = HERE / "content"
CHAPTERS = {"3": "Design and Architecture", "4": "Implementation", "5": "Testing and Evaluation"}
NOTE4 = sys.argv[1:] == ["no4"]
ONLY = sys.argv[1] if len(sys.argv) > 1 and not NOTE4 else None
if ONLY and ONLY not in CHAPTERS:
    sys.exit(__doc__)
OUT = ROOT / "output/docx" / (f"Kinetix_Chapter_{ONLY}_{CHAPTERS[ONLY].replace(' ', '_')}.docx" if ONLY else "Kinetix_SDS_v1.0.docx")
WIDTH = 9360  # usable page width in twips
BLANK, TITLE = "", f"Chapter {ONLY}: {CHAPTERS[ONLY]}" if ONLY else "Software Requirements and Design Specification"
TITLE_PAGE = [  # text and point size, in the order of the template's title page
    ("COMSATS University Islamabad", 18), BLANK, ("Kinetix", 22), (TITLE, 18), ("Version 1.0", 16), BLANK, ("By", 18), BLANK,
    ("Hamza Farooq      CIIT/FA23-BSE-038/ISB", 16), ("Hamza Waqar      CIIT/FA23-BSE-037/ISB", 16), ("Abdul Moeed      CIIT/FA23-BSE-004/ISB", 16),
    BLANK, BLANK, ("Supervisor", 18), ("Ms. Saadia Maryam", 16), BLANK, BLANK,
    ("Bachelor of Science in Software Engineering (2023-2027)", 18), BLANK, BLANK,
    ("The candidates confirm that the work submitted is their own and appropriate credit has been given where reference has been made to the work of others.", 12),
]
PENDING4 = "# Chapter 4: Implementation\n\nThis chapter is in preparation. It will be added after the user interface has been finalized."
problems = []


def fail(message):
    problems.append(message)


def read(name):
    path = CONTENT / name
    if path.is_file():
        return path.read_text(encoding="utf-8-sig")
    fail(f"Missing content file: {path}")
    return ""


def field(paragraph, code, shown="0"):
    for kind, text in (("begin", None), (None, code), ("separate", None), ("shown", shown), ("end", None)):
        run = paragraph.add_run()
        if kind is None:
            node = OxmlElement("w:instrText")
            node.set(qn("xml:space"), "preserve")
            node.text = f" {text} "
            run._r.append(node)
        elif kind == "shown":
            run.text = text
        else:
            node = OxmlElement("w:fldChar")
            node.set(qn("w:fldCharType"), kind)
            run._r.append(node)


def inline(paragraph, text, size=None, bold=False):
    """Writes text with **bold** and `code`. A Markdown link keeps its label."""
    text = re.sub(r"(?<!!)\[([^\]]+)\]\([^)]+\)", r"\1", text)
    for part in re.split(r"(\*\*.+?\*\*|`[^`]+`)", text):
        if not part:
            continue
        code = part[0] == "`" and part[-1] == "`" and len(part) > 1
        strong = part.startswith("**") and part.endswith("**") and len(part) > 4
        run = paragraph.add_run(part[1:-1] if code else part[2:-2] if strong else part)
        run.bold = True if bold or strong else None
        if size:
            run.font.size = Pt(size)
        if code:
            run.font.name = "Consolas"
            run.font.size = Pt((size or 12) - 1.5)


class Writer:
    compact = False  # the short report uses smaller table text

    def __init__(self, document, base):
        self.d, self.base = document, base
        self.chapter, self.levels, self.counts = 0, [0, 0, 0], {}

    def heading(self, level, text):
        p = self.d.add_paragraph(style=f"Heading {level}")
        # The style's own list numbering is switched off, as in Chapter 2, because numbers are typed.
        num = p._p.get_or_add_pPr().get_or_add_numPr()
        num.get_or_add_ilvl().val, num.get_or_add_numId().val = 0, 0
        p.alignment = ALIGN.LEFT
        if level == 1:
            p.paragraph_format.page_break_before = True
            m = re.match(r"Chapter (\d+):? *(.+)", text)
            self.chapter, self.levels, self.counts = int(m[1]) if m else 0, [0, 0, 0], {}
            text = f"Chapter {m[1]} {m[2]}" if m else text
        elif self.chapter:
            i = level - 2
            if i and not self.levels[i - 1]:
                fail(f"Heading level skipped before: {text}")
            self.levels[i] += 1
            self.levels[i + 1:] = [0] * (2 - i)
            text = ".".join(str(n) for n in [self.chapter, *self.levels[:i + 1]]) + " " + text
        p.add_run(text)

    def caption(self, kind, text, keep):
        p = self.d.add_paragraph(style="Caption")
        p.paragraph_format.keep_with_next = keep
        if not self.chapter:
            fail(f"Caption outside a numbered chapter: {text}")
        n = self.counts[kind] = self.counts.get(kind, 0) + 1
        p.add_run(f"{kind} {self.chapter}.")
        # The first caption of a chapter restarts the shared sequence, so Chapter 2 and the document lists keep working.
        field(p, f"SEQ {kind} \\* ARABIC" + (" \\r 1" if n == 1 else ""), str(n))
        p.add_run(" " + text)

    def image(self, caption, target):
        path = (self.base / target).resolve()
        if not path.is_file():
            return fail(f"Missing image: {target}")
        with Image.open(path) as im:
            w, h = im.size
        # The heading, the description and the figure stay on one page, so a long description leaves less height.
        space, before = 8.3, list(self.d.element.body)[-2:-1]
        if before and before[0].tag == qn("w:p"):
            last = docx.text.paragraph.Paragraph(before[0], self.d)
            if last.style.name == "Normal" and last.text.strip():
                last.paragraph_format.keep_with_next = last.paragraph_format.keep_together = True
                space -= 0.45 + 0.24 * -(-len(last.text) // 88)
        width = min(6.5, w / 110, space * w / h)
        p = self.d.add_paragraph()
        p.alignment, p.paragraph_format.keep_with_next = ALIGN.CENTER, True
        p.paragraph_format.line_spacing, p.paragraph_format.space_after = 1.0, Pt(4)
        p.add_run().add_picture(str(path), width=Inches(width))
        props = p._p.xpath(".//wp:docPr")[0]
        props.set("descr", caption)
        props.set("title", caption)
        self.caption("Figure", caption, False)

    def table(self, caption, rows):
        self.caption("Table", caption, True)
        columns = len(rows[0])
        for row in rows:
            if len(row) != columns:
                fail(f"Table '{caption}': row has {len(row)} cells, expected {columns}: {row[0][:50]}")
                return
        size = 8.5 if self.compact else 10 if columns <= 5 else 9
        # Widths follow the content, but never drop below the longest word or a readable minimum.
        char = 110 if size == 10 else 100 if size == 9 else 95
        plain = [[re.sub(r"\*\*|`|<br>", " ", c) for c in col] for col in zip(*rows)]
        floor = [min(2600, max(700, 200 + char * max((len(w) for c in col for w in c.split()), default=1))) for col in plain]
        weight = [max(1, sum(min(len(c), 400) for c in col) / len(col)) for col in plain]
        if sum(floor) >= WIDTH:
            widths = [int(WIDTH * f / sum(floor)) for f in floor]
        else:
            spare = WIDTH - sum(floor)
            widths = [int(f + spare * w / sum(weight)) for f, w in zip(floor, weight)]
        t = self.d.add_table(rows=0, cols=columns)
        t.style, t.autofit, t.alignment = "Table Grid", False, 1
        for grid, w in zip(t._tbl.tblGrid.findall(qn("w:gridCol")), widths):
            grid.set(qn("w:w"), str(w))
        for r, row in enumerate(rows):
            cells, tr = (line := t.add_row()).cells, line._tr.get_or_add_trPr()
            if r == 0 or sum(map(len, row)) < 1500:
                tr.append(OxmlElement("w:cantSplit"))
            if r == 0:
                tr.append(OxmlElement("w:tblHeader"))
            for cell, value, w in zip(cells, row, widths):
                pr = cell._tc.get_or_add_tcPr()
                cell.width = Emu(w * 635)
                edges = "".join(f'<w:{e} w:val="single" w:sz="4" w:space="0" w:color="D9D9D9"/>' for e in ("top", "left", "bottom", "right"))
                pr.append(parse_xml(f"<w:tcBorders {nsdecls('w')}>{edges}</w:tcBorders>"))
                if r == 0:
                    pr.append(parse_xml(f'<w:shd {nsdecls("w")} w:val="clear" w:color="auto" w:fill="E7E6E6"/>'))
                pr.append(parse_xml(f'<w:tcMar {nsdecls("w")}><w:top w:w="{30 if self.compact else 60}" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="{30 if self.compact else 60}" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tcMar>'))
                for i, line_text in enumerate(re.split(r"<br ?/?>", value)):
                    p = cell.paragraphs[0] if i == 0 else cell.add_paragraph()
                    p.alignment, p.paragraph_format.space_after, p.paragraph_format.line_spacing = ALIGN.LEFT, Pt(0 if self.compact else 2), 1.0
                    p.paragraph_format.keep_with_next = r == 0 or None
                    inline(p, line_text.strip(), size, r == 0)
        gap = self.d.add_paragraph()
        gap.paragraph_format.space_after, gap.paragraph_format.line_spacing = Pt(3), Pt(2)

    def code(self, lines):
        p = self.d.add_paragraph()
        p.alignment, p.paragraph_format.line_spacing, p.paragraph_format.space_after = ALIGN.LEFT, 1.0, Pt(8)
        p.paragraph_format.keep_together = len(lines) <= 45
        p._p.get_or_add_pPr().insert_element_before(
            parse_xml(f'<w:shd {nsdecls("w")} w:val="clear" w:color="auto" w:fill="F5F5F5"/>'), "w:tabs", "w:spacing", "w:ind", "w:jc")
        for i, text in enumerate(lines):
            run = p.add_run(text.replace("\t", "    "))
            run.font.name, run.font.size = "Consolas", Pt(8.5)
            if i < len(lines) - 1:
                run.add_break()

    def markdown(self, text):
        lines, i, pending = text.splitlines(), 0, None
        special = re.compile(r"#{1,4} |- |\d+\. |\||!\[|```|Table: ")
        while i < len(lines):
            line = lines[i].rstrip()
            i += 1
            if not line.strip():
                continue
            if pending and not line.startswith("|"):
                fail(f"No table follows the caption: {pending}")
                pending = None
            if m := re.match(r"(#{1,4}) +(.+)", line):
                self.heading(len(m[1]), m[2].strip())
            elif line.startswith("Table: "):
                pending = line[7:].strip()
            elif line.startswith("|"):
                block = [line]
                while i < len(lines) and lines[i].startswith("|"):
                    block.append(lines[i].rstrip())
                    i += 1
                rows = [[c.strip().replace("\\|", "|") for c in re.split(r"(?<!\\)\|", b.strip()[1:].removesuffix("|"))] for b in block]
                if len(rows) < 3 or not all(re.fullmatch(r":?-+:?", c) for c in rows[1]):
                    fail(f"Not a valid table: {line[:80]}")
                elif not pending:
                    fail(f"Table without a 'Table: ' caption: {line[:80]}")
                else:
                    self.table(pending, [rows[0], *rows[2:]])
                pending = None
            elif m := re.fullmatch(r"!\[(.+?)\]\((.+?)\)", line.strip()):
                self.image(m[1], m[2])
            elif line.startswith("```"):
                start = i
                while i < len(lines) and not lines[i].startswith("```"):
                    i += 1
                self.code(lines[start:i])
                i += 1
            else:
                item = re.match(r"(- |\d+\. +)(.+)", line)
                body = [item[2] if item else line.strip()]
                while i < len(lines) and lines[i].strip() and not special.match(lines[i].lstrip()):
                    body.append(lines[i].strip())
                    i += 1
                p = self.d.add_paragraph()
                if item:
                    p.alignment = None if self.chapter else ALIGN.LEFT  # long addresses in References do not justify well
                    p.paragraph_format.left_indent, p.paragraph_format.first_line_indent = Inches(0.35), Inches(-0.25)
                    p.paragraph_format.tab_stops.add_tab_stop(Inches(0.35))
                    p.paragraph_format.space_after = Pt(3)
                    p.add_run(("\u2022" if line.startswith("- ") else item[1].strip()) + "\t")
                inline(p, " ".join(body))


def front_matter(document):
    """Adds the title page and document lists before Chapter 2, in a section with roman page numbers."""
    body = document.element.body
    first = body[0]
    made = []

    def para(text="", size=None, style="Normal"):
        p = document.add_paragraph(style=style)
        made.append(p._p)
        if text:
            r = p.add_run(text)
            if size:
                r.bold, r.font.size = True, Pt(size)
        return p

    logo = OpcPackage.open(str(TEMPLATE))
    blob = next(p.blob for p in logo.iter_parts() if str(p.partname) == "/word/media/image1.jpeg")
    p = para()
    p.alignment = ALIGN.CENTER
    p.add_run().add_picture(io.BytesIO(blob), width=Inches(1.25))
    p._p.xpath(".//wp:docPr")[0].set("descr", "COMSATS University Islamabad logo")
    for item in TITLE_PAGE:
        p = para(*item) if item else para()
        p.alignment, p.paragraph_format.space_after, p.paragraph_format.line_spacing = ALIGN.CENTER, Pt(4), 1.0
    for title, code in (("Table of Contents", 'TOC \\o "1-3" \\h \\z \\u'), ("List of Figures", 'TOC \\h \\z \\c "Figure"'), ("List of Tables", 'TOC \\h \\z \\c "Table"')):
        para(title, style="Title1").paragraph_format.page_break_before = True
        field(para(), code, "Run doc_refresh.py to fill this list.")
    section = copy.deepcopy(body.sectPr)
    number = section.find(qn("w:pgNumType"))
    number.set(qn("w:fmt"), "lowerRoman")
    section.find(qn("w:cols")).addnext(OxmlElement("w:titlePg"))
    # The section ends in the last list's own closing line, kept tiny so that it cannot start a blank page.
    last = docx.text.paragraph.Paragraph(made[-1], document)
    last.paragraph_format.space_after, last.paragraph_format.line_spacing = Pt(0), Pt(1)
    made[-1].get_or_add_pPr().append(section)
    for element in made:
        first.addprevious(element)


def design_models(core):
    """Inserts the use case diagrams, moves single diagrams one heading level down and adds the traceability table."""
    for marker, name in (("<<ACTIVITY>>", "ch3_activity.md"), ("<<SEQUENCE>>", "ch3_sequence.md")):
        if core and core.count(marker) != 1:
            fail(f"ch3_core.md must contain {marker} exactly once")
        core = core.replace(marker, "\n\n" + re.sub(r"(?m)^### ", "#### ", read(name)) + "\n\n")
    core = re.sub(r"(?m)^#{3,4} (?:Activity Diagram|Sequence Diagram|Class Diagram|State Diagram|Data Dictionary): ", "#### ", core)
    if core.count("\n## Data Design\n") != 1:
        fail("ch3_core.md must contain the heading Data Design exactly once")
    return core.replace("\n## Data Design\n", "\n" + trace_table(core) + "\n\n## Data Design\n")


# Classes of the use cases that need no sequence diagram.
EXEMPT_CLASSES = {
    3: "AccountService, Account, Session", 4: "AccountService, Session", 6: "ProfileService, AccountService, ClientProfile, FreelancerProfile", 9: "NotificationService, Notification",
    16: "WorkspaceService, Contract, ContractMilestone", 17: "DashboardService, MetricSnapshot", 20: "ScopingService, Project", 25: "ProposalService, Proposal, ProposalVersion",
    34: "PaymentService, EscrowAllocation, Invoice", 35: "ProfileService, FreelancerProfile", 37: "VerificationService, CompetenceEvidence, CompletionCertificate",
    38: "MatchingService, MatchResult, Invitation", 40: "CreditService, CreditEvent", 42: "QaService, QaReport, CriterionResult", 53: "AiService, AiFunction, AiCall", 63: "AuditService, AuditEvent",
}


def trace_table(text):
    """Links every use case to its requirement, diagrams and classes. Figure numbers follow the order of the images."""
    from evidence import COMPLETE, PARTIAL
    from sequence_check import CLASSES, TRIVIAL, parse
    from sequence_specs import SPECS
    figures = {Path(target).parent.name + "/" + Path(target).stem: f"Figure 3.{n}" for n, target in enumerate(re.findall(r"(?m)^!\[.+?\]\((.+?)\)", text), 1)}
    cases = re.findall(r"(?m)^\| \[(UC-\d+)\]\([^)]*\) \| ([^|]+?) \|", (ROOT / "phase2/Kinetix_Use_Case_Catalogue.md").read_text(encoding="utf-8"))
    if len(cases) != 65:
        fail(f"The catalogue lists {len(cases)} use cases, expected 65")
    used, rows = {spec[0]: [c for c in parse(spec)[0] if c in CLASSES] for spec in SPECS}, []
    assert set(EXEMPT_CLASSES) == TRIVIAL
    for uc, name in cases:
        n = int(uc[3:])
        status = "Built" if f"{n:03}" in COMPLETE else "Partly built" if f"{n:03}" in PARTIAL else "Designed"
        about = re.search(rf"\n\n([^\n]+)\n\n!\[Sequence diagram for {uc} ", text)
        if about and ("This use case is designed only" in about[1]) != (status == "Designed"):
            fail(f"{uc}: the description and the requirement status disagree ({status})")
        find = lambda kind: figures.get(f"{kind}/{uc}") or ("Exempt" if n in TRIVIAL else fail(f"{uc} has no {kind} diagram"))
        rows.append(f"| {uc} {name} | FR-{n:03} | {find('activity')} | {find('sequence')} | {EXEMPT_CLASSES.get(n) or ', '.join(used[uc])} | {status} |")
    return "\n".join([
        "### Traceability of the Design Models", "",
        "The table below connects every use case of Chapter 2 with its primary functional requirement, its activity and sequence diagrams and the classes that take part in it. It shows that each non-trivial use case has both behavioral models and that these models use the classes of the class diagrams. Exempt means that the use case is a simple login, logout, view or edit operation, for which the template requires no diagram.", "",
        "Table: Traceability from use cases to design models", "", "| Use case | Requirement | Activity diagram | Sequence diagram | Main classes | Status |", "| --- | --- | --- | --- | --- | --- |", *rows])


def main():
    document = docx.Document(SRS)
    body = document.element.body
    if ONLY:
        for e in list(body)[:-1]:
            body.remove(e)
        for key in [k for k, rel in document.part.rels.items() if rel.reltype.endswith("/image")]:
            del document.part.rels[key]
        body.insert(0, OxmlElement("w:p"))
        blank = body[0]
        front_matter(document)
        body.remove(blank)
        text = design_models(read("ch3_core.md")) if ONLY == "3" else read(f"ch{ONLY}.md")
        Writer(document, CONTENT).markdown(text)
        return save(document)
    kids = list(body)
    text = lambda e: "".join(t.text or "" for t in e.iter(qn("w:t")))
    at = lambda title: next(i for i, e in enumerate(kids) if text(e) == title)
    # The whole-document lists replace Chapter 2's own contents page and its two index sections.
    for e in kids[at("Chapter Contents"):at("Terms and Requirement Conventions")] + kids[at("Figure Index"):-1]:
        body.remove(e)
    front_matter(document)

    writer = Writer(document, CONTENT)
    for part in (design_models(read("ch3_core.md")), PENDING4 if NOTE4 else read("ch4.md"), read("ch5.md"), read("references.md")):
        writer.markdown(part)
    save(document)


def save(document):
    if problems:
        sys.exit("Build stopped:\n- " + "\n- ".join(problems))
    p = document.core_properties
    p.title, p.author, p.subject = f"Kinetix {TITLE}", "Hamza Farooq, Hamza Waqar, Abdul Moeed", "Final Year Project report"
    OUT.parent.mkdir(parents=True, exist_ok=True)
    document.save(OUT)
    print(f"Built {OUT}")


if __name__ == "__main__":
    # The university template holds an image with a wrong checksum. Only its logo is read here.
    zipfile.ZipExtFile._update_crc = lambda self, data: None
    main()
