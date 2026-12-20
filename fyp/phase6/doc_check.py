"""Check the refreshed report and render its pages.

Usage: python phase6/doc_check.py [report.docx]
"""
import re
import sys
from pathlib import Path

import docx
import pymupdf
from docx.oxml.ns import qn

HERE = Path(__file__).resolve().parent
FYP = HERE.parent
REPO = FYP.parent
ROOT = FYP
DOCX = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO / "output/docx/Kinetix_SDS_v1.0.docx"
PDF, PAGES = HERE / "render" / DOCX.with_suffix(".pdf").name, HERE / "render/pages"
MERGED = "_SDS_v" in DOCX.name
bad = []


def check(ok, message):
    print(("PASS " if ok else "FAIL ") + message)
    if not ok:
        bad.append(message)


def blocks(document):
    """Visible text and image bytes of each body block."""
    for e in document.element.body:
        if e.tag == qn("w:sectPr"):
            continue
        pictures = [document.part.related_parts[b.get(qn("r:embed"))].blob for b in e.iter(qn("a:blip"))]
        yield "".join(t.text or "" for t in e.iter(qn("w:t"))), pictures


def cut(items, first, last):
    texts = [t for t, _ in items]
    start = texts.index(first)
    return items[start:next(i for i in range(start, len(texts)) if texts[i].startswith(last))]


report, srs = docx.Document(DOCX), docx.Document(REPO / "output/docx/Kinetix_SRS_v1.0.docx")
new, old = list(blocks(report)), list(blocks(srs))
chapter = "Chapter 2 Requirement Analysis"
starts = [i for i, (t, _) in enumerate(new) if t == chapter]
check(len(starts) <= 1, "At most one Chapter 2 heading")
check(not MERGED or cut(new, chapter, "Terms and Req") == cut(old, chapter, "Chapter Contents") and cut(new, "Terms and Requirement Conventions", "Chapter 3") == cut(old, "Terms and Requirement Conventions", "Figure Index"),
      "Chapter 2 text, tables and images are identical to the approved SRS")

body = report.element.body
check(all(report.part.related_parts[b.get(qn("r:embed"))].blob for b in body.iter(qn("a:blip"))), "Every image is embedded")
drawings = list(body.iter(qn("w:drawing")))
check(all(d.xpath("string(.//wp:docPr/@descr)") for d in drawings), f"All {len(drawings)} images have alternative text")
fields = " ".join(t.text or "" for t in body.iter(qn("w:instrText")))
marks = {m.get(qn("w:name")) for m in body.iter(qn("w:bookmarkStart"))}
check(set(re.findall(r"\b(?:REF|PAGEREF) (\S+)", fields)) <= marks, "Every internal reference has a target")
# Word may save a number inside a simple field, which Paragraph.text leaves out.
captions = ["".join(t.text or "" for t in p._p.iter(qn("w:t"))) for p in report.paragraphs if p.style.name == "Caption"]
for kind in ("Figure", "Table"):
    found = [tuple(map(int, m.groups())) for c in captions if (m := re.match(rf"{kind} (\d+)\.(\d+) ", c))]
    expected, last = [], (0, 0)
    for c, _ in found:
        last = (c, last[1] + 1 if c == last[0] else 1)
        expected.append(last)
    check(found == expected and [c for c, _ in found] == sorted(c for c, _ in found), f"{len(found)} {kind.lower()} captions are sequential")
check(all(re.match(r"(Figure|Table) \d+\.\d+ \S", c) for c in captions), "Every caption has a number and a title")
check(all(t._tbl.xpath("./w:tr[1]/w:trPr/w:tblHeader") for t in report.tables), f"All {len(report.tables)} tables repeat their header row")

pdf = pymupdf.open(PDF)
pages = [p.get_text() for p in pdf]
text = "\n".join(pages)
check(not re.search(r"Error!|not defined|Reference source|doc_refresh|<<[A-Z]+>>", text), "No field errors or leftover markers")
outside = [i + 1 for i, p in enumerate(pdf) for w in p.get_text("words") if w[4].strip() and not (p.rect + (36, 18, -36, -18)).contains(pymupdf.Rect(w[:4]))]
outside += [i + 1 for i, p in enumerate(pdf) for im in p.get_image_info() if not (p.rect + (-1, -1, 1, 1)).contains(pymupdf.Rect(im["bbox"]))]
check(not outside, f"No text or image outside the page {sorted(set(outside)) or ''}")
# A use case heading, the first and last words of its description and its own figure caption must share one page.
split, seen = [], 0
paragraphs = [(p.style.name, "".join(t.text or "" for t in p._p.iter(qn("w:t"))).strip()) for p in report.paragraphs]
squeeze = lambda t: re.sub(r"\s+", "", t)
flat = [squeeze(t) for t in pages]
for k, (style, words) in enumerate(paragraphs):
    if style == "Heading 4" and re.match(r"\d[\d.]+ UC-\d+ ", words) and k + 1 < len(paragraphs):
        about = next(t for _, t in paragraphs[k + 1:] if t)
        label = next(t for s, t in paragraphs[k + 1:] if s == "Caption")
        seen += 1
        if not any(all(squeeze(x) in page for x in (words, about[:40], about[-40:], label)) for page in flat):
            split.append(words)
check(not split, f"All {seen} use case descriptions are on the page of their own figure {split or ''}")
blank = [i + 1 for i, p in enumerate(pdf) if len(pages[i].split()) < 2 and not p.get_image_info()]
check(not blank, f"No blank page {blank or ''}")
check({(round(p.rect.width), round(p.rect.height)) for p in pdf} == {(612, 792)}, "All pages are Letter portrait")
PAGES.mkdir(parents=True, exist_ok=True)
for old_page in PAGES.glob("page-*.png"):
    old_page.unlink()
for i, p in enumerate(pdf, 1):
    p.get_pixmap(dpi=70).save(PAGES / f"page-{i:03}.png")
print(f"Rendered {len(pdf)} pages to {PAGES}")
sys.exit(f"{len(bad)} checks failed" if bad else None)
