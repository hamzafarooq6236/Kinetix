# Tech Debt, Known Shortcuts & Open Gaps

Explicit tracker of intentional shortcuts, SRS deviations, security caveats, and pending documentation tasks so agents and team members do not lose track of them.

## 1. Application Shortcuts (`kinetix/`)

| Area | Location | Current Shortcut | Target Fix |
| --- | --- | --- | --- |
| Breached password list | `kinetix/src/server/rules/account.ts` | Short bundled password list | Integrate a full breached-password corpus / k-anonymity check before production |
| Matching candidate load | `kinetix/src/server/matching-service.ts` | Loads all eligible Freelancer profiles in memory before ranking | Switch to a `pgvector` HNSW/IVFFlat index query above the 500-profile `OE-02` target |
| Email delivery | `kinetix/src/server/infra/notify.ts` | Queues rows in `EmailMessage`; exposed locally via `/outbox` when `MAIL_OUTBOX=1` | Add SMTP delivery worker with retry/dead-letter handling in Module 9 |
| Async AI jobs (`NFR-PER-02`) | `kinetix/src/server/ai-service.ts` | Synchronous in-request execution (120s deadline) | Move long-running AI jobs (`AG-01`, `AG-02`, `AG-03`) to BullMQ + Redis workers |
| AI provider evaluation | `kinetix/src/server/infra/ai-provider.ts` | All tests & evidence ran with `offline-rules` / `offline-hash-512` | Run labelled evaluation dataset with a live OpenAI-compatible model and measure human agreement |
| Security & dependencies | `kinetix/package.json` | `npm audit` reports known advisories; no HTTPS termination or formal OWASP ASVS audit yet | Upgrade affected packages, deploy behind HTTPS, complete ASVS checklist |

## 2. Documentation & Deliverable Gaps (`fyp/` & `output/`)

| Priority | Gap | Details & Action Needed |
| :---: | --- | --- |
| **High** | **Chapter 4 placeholder in compiled SDS files** | Both `output/docx/Kinetix_SDS_v1.0.docx` (p. 349) and `output/docx/Kinetix_SDS_Short_v1.0.docx` (p. 83) — and their PDFs — were compiled with `no4` / default omit-Ch4 mode, leaving *"This chapter is in preparation..."* even though `fyp/phase6/content/ch4.md` and all 20 screenshots are complete. Rebuild via `python3 fyp/phase6/doc_build.py`, `doc_build.py 4`, and `short_build.py 4`, then refresh TOC/captions/PDF in Word (`doc_refresh.py`) and run `doc_check.py`. |
| **Medium** | **Missing Final Report chapters** | Relative to `fyp/references/Final Report Template_FA_26(BSSE Program).docx`, the assembled SDS reports omit Abstract, Chapter 1 (Introduction & Problem Definition), Chapter 6 (Conclusion & Future Work), Chapter 8 (Plagiarism Report), and Appendices A–C. |
| **Medium** | **Archived divergent SRS draft** | `fyp/references/archive/Kinetix_SRS_v1.0_4.docx` contains a manually edited Abstract + Chapter 1 (1.1–1.11) + shortened Chapter 2 (27 tables vs. 237 in `output/docx/Kinetix_SRS_v1.0.docx`). Reconcile its Chapter 1 into the final report pipeline when preparing the final FYP submission. |
| **Low** | **No SRS PDF in `output/pdf/`** | The final 183-page SRS PDF sits at `fyp/phase5/render-delivery/Kinetix_SRS_v1.0.pdf` rather than `output/pdf/Kinetix_SRS_v1.0.pdf`. |
| **Low** | **Windows-only Office refresh scripts** | `fyp/phase6/doc_refresh.py`, `fyp/phase5/render_with_word.py`, and `fyp/presentation/{build_kinetix,finalize}.mjs` require Windows + Microsoft Office / machine-local tools. |
