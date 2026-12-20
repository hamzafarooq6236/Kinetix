"""Zero-dependency documentation integrity check for agents and CI.

Verifies:
1. All relative Markdown links resolve across root guides, docs/, kinetix/, and fyp/ reviews.
2. Required agent/doc entry points and SHA-verified provenance files exist.
"""
from pathlib import Path
from urllib.parse import unquote
import re
import sys

REPO = Path(__file__).resolve().parent.parent

REQUIRED = [
    "AGENTS.md",
    "CLAUDE.md",
    "ARCHITECTURE.md",
    "README.md",
    "Makefile",
    "kinetix/AGENTS.md",
    "fyp/AGENTS.md",
    "docs/index.md",
    "docs/product.md",
    "docs/domain-invariants.md",
    "docs/implementation-status.md",
    "docs/design-system.md",
    "docs/exec-plans/tech-debt.md",
    "fyp/references/Final Report Template_FA_26(BSSE Program).docx",
    "fyp/references/Kinetix_Revised_Scope_v2.docx",
    "fyp/phase1/Kinetix_Phase_1_Policy_Baseline.md",
    "output/docx/Kinetix_SRS_v1.0.docx",
]

MD_FILES = [
    REPO / "AGENTS.md",
    REPO / "CLAUDE.md",
    REPO / "ARCHITECTURE.md",
    REPO / "README.md",
    REPO / "kinetix/AGENTS.md",
    REPO / "kinetix/README.md",
    REPO / "fyp/AGENTS.md",
    *sorted((REPO / "docs").rglob("*.md")),
    REPO / "fyp/phase1/Kinetix_Phase_1_Review.md",
    REPO / "fyp/phase2/Kinetix_Phase_2_Review.md",
    REPO / "fyp/phase3/Kinetix_Phase_3_Review.md",
    REPO / "fyp/phase4/Kinetix_Phase_4_Review.md",
    REPO / "fyp/phase5/Kinetix_Phase_5_Completion.md",
]

errors = []
for rel in REQUIRED:
    if not (REPO / rel).exists():
        errors.append(f"Missing required file: {rel}")

for md in MD_FILES:
    if not md.exists():
        continue
    text = md.read_text(encoding="utf-8")
    for m in re.finditer(r"\]\((?:<([^>]+)>|([^)#\s]+))(?:#[^)]*)?\)", text):
        target = m.group(1) or m.group(2)
        if not target or target.startswith(("http://", "https://", "mailto:", "file://")):
            continue
        if not (md.parent / unquote(target)).resolve().exists():
            errors.append(f"Broken link in {md.relative_to(REPO)}: {target}")

if errors:
    sys.exit("Doc check failed:\n- " + "\n- ".join(errors))

print(f"Doc check passed: {len(REQUIRED)} required files present, 0 broken links across {len(MD_FILES)} docs.")
