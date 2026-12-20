# AGENTS.md — FYP Documentation Pipeline (`fyp/`)

Scoped instructions for the academic BSSE SRS/SDS/diagram/presentation pipeline under `fyp/` and compiled deliverables under `output/`. Root rules in [../AGENTS.md](../AGENTS.md) also apply.

## Directory Layout

| Path | Contents |
| --- | --- |
| `fyp/references/` | University report template (`Final Report Template_FA_26(BSSE Program).docx`), scope v2, Influenza reference SRS, and `archive/Kinetix_SRS_v1.0_4.docx` |
| `fyp/phase1/` | Policy baseline (`R01`–`R24`), marketplace research, Phase 1 review |
| `fyp/phase2/` | 9 actors, 65 use cases, 10 UML views (`.svg`/`.png`/`.drawio`), `use_case_model.json`, verification |
| `fyp/phase3/` | 22 mockups (`M01`–`M22`), offline `Kinetix_Phase_3_Mockups.html`, 66 screen PNGs, `.impeccable/`, verification |
| `fyp/phase4/` | 133 FRs, 30 events, 31 NFRs, 12 IFs, 6 traceability CSVs, `requirements_model.json`, verification |
| `fyp/phase5/` | Final Chapter 2 SRS assembly (`assemble_srs.py`), Word PDF/PNG renders (**279 MB**), 531-check verifier |
| `fyp/phase6/` | Chapter 3–5 markdown & diagram generators (`class_model.py`, `sequence_check.py`, `evidence.py`, `doc_build.py`, `short_build.py`) |
| `fyp/presentation/` | SRS presentation sources, renders, and validation receipts for `output/pptx/` |

## Verification & Build Commands (Run from repo root)

Always pass `PYTHONDONTWRITEBYTECODE=1` to avoid cluttering folders with `__pycache__/`. For full PDF/DOCX verification and builds, install `fyp/requirements.txt` into a local virtualenv.

```bash
# Fast zero-dependency checks (doc links + 49 UML sequence diagrams / 849 steps)
make doc-check

# Verify Phases 2, 3, and 4 artifact integrity (requires fyp/requirements.txt)
make doc-verify

# Regenerate Chapter 4 & 5 markdown from recorded Vitest/Playwright/mutation outputs
PYTHONDONTWRITEBYTECODE=1 python3 fyp/phase6/evidence.py

# Assemble SDS DOCX outputs into output/docx/
PYTHONDONTWRITEBYTECODE=1 python3 fyp/phase6/doc_build.py        # Full Chapters 2–5 + References
PYTHONDONTWRITEBYTECODE=1 python3 fyp/phase6/doc_build.py 4      # Standalone Chapter 4
PYTHONDONTWRITEBYTECODE=1 python3 fyp/phase6/short_build.py 4    # Short report including Chapter 4
```

## Guardrails & Known Constraints

1. **Preserve SHA-256 provenance:** Do **not** edit `fyp/references/Final Report Template_FA_26(BSSE Program).docx`, `fyp/references/Kinetix_Revised_Scope_v2.docx`, or `fyp/phase1/Kinetix_Phase_1_Policy_Baseline.md` — `phase4/verify_artifacts.py` and `phase5/verify_final.py` hash-verify them.
2. **Preserve `mtime` order in `fyp/phase3/`:** `phase3/verify_artifacts.py` checks that all 66 PNGs in `phase3/screens/` are at least as recent as `Kinetix_Phase_3_Mockups.html`.
3. **Never hand-edit `output/` binaries:** Regenerate `.docx`/`.pdf` through `fyp/phase5/` or `fyp/phase6/` builders.
4. **Windows-only steps:** `fyp/phase6/doc_refresh.py` (Word COM TOC/caption refresh + PDF export), `fyp/phase5/render_with_word.py`, and `fyp/presentation/{build_kinetix,finalize}.mjs` target a Windows host with Microsoft Office / local runtime tools.
5. **Known open task:** Currently `output/docx/Kinetix_SDS_v1.0.docx` and `Kinetix_SDS_Short_v1.0.docx` were built with the Chapter 4 placeholder (`no4`). Running `doc_build.py` and `short_build.py 4` + refreshing fields in Word will include the completed `fyp/phase6/content/ch4.md`.
