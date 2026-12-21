# Kinetix

**Kinetix** is an AI-assisted freelance marketplace prototype developed as a COMSATS University Islamabad BSSE (2023–2027) Final Year Project by **Hamza Farooq** (`FA23-BSE-038`), **Hamza Waqar** (`FA23-BSE-037`), and **Abdul Moeed** (`FA23-BSE-004`), supervised by **Ms. Saadia Maryam**.

## Current Status

* **Application (Increment 1):** 4 of 10 modules implemented and verified end-to-end (**45 / 133 FRs complete**, **21 partial**, **67 planned**): Identity & Verification, Project Scoping (ScopeScribe), Talent Matching, and the AI Service Layer.
* **Tests:** 118 automated tests across 95 test cases (`ATC-01`–`ATC-95`) plus 17/17 mutation checks.
* **Documentation:** Complete SRS (Chapter 2), full 10-module SDS design models (Chapter 3), Increment 1 implementation narrative & screenshots (Chapter 4), testing & RTM (Chapter 5), and SRS presentation decks. See [docs/implementation-status.md](docs/implementation-status.md) and [docs/exec-plans/tech-debt.md](docs/exec-plans/tech-debt.md) for current details and open items.

## Quick Start (Run the Web App)

Prerequisites: **Node.js 22+** and **Docker**.

```bash
cp kinetix/.env.example kinetix/.env
npm --prefix kinetix install
make db-up
make db-init        # runs Prisma migrations + seeds reference data & demo accounts
make build
make start          # opens http://localhost:3000
```

* **Local email outbox** (for registration/password-reset links): `http://localhost:3000/outbox`
* **Demo account password:** `kinetix demo passphrase`
  * Client (verified): `areeba@example.test`
  * Administrator: `nida@example.test`
  * Freelancers (verified): `sana@example.test` (plus `haris`, `maryam`, `bilal`, `eman`, `usman`, `zara`, `omar` `@example.test`)
* **AI mode:** Without `AI_API_KEY`, Kinetix uses a deterministic offline rule provider and labels every AI record accordingly. Set `AI_API_KEY`, `AI_BASE_URL`, and model names in `kinetix/.env` to use an OpenAI-compatible provider.

## Repository Layout

```text
Kinetix/
├── AGENTS.md           # Entry point for AI coding agents
├── ARCHITECTURE.md     # System layers, domain map, and technical decisions
├── Makefile            # Unified dev, test, DB, and doc verification commands
├── kinetix/            # Next.js 15 + Prisma + PostgreSQL/pgvector web app
├── docs/               # Curated engineering specs, invariants, status, and execution plans
├── output/             # Compiled FYP deliverables (.docx, .pdf, .pptx)
└── fyp/                # Academic phase 1–6 authoring pipeline, diagrams, mockups, references
```

## Common Commands

```bash
make check          # Fast gate: typecheck + ESLint + zero-DB unit tests
make test           # Full Vitest suite (requires kinetix_test DB; run `make db-test-init` once)
make test-e2e       # Playwright browser journey against production build
make mutation       # Runs 17 deliberate fault injections against the test suite
make doc-check      # Fast zero-dependency doc-link + UML sequence/class check
make doc-verify     # Full FYP artifact audit (needs pip install -r fyp/requirements.txt)
make db-stop        # Stops the PostgreSQL container (preserves data volume)
```

## Key Deliverables & Specs

* **Interactive UI Mockups (all 22 screens, offline):** [fyp/phase3/Kinetix_Phase_3_Mockups.html](fyp/phase3/Kinetix_Phase_3_Mockups.html)
* **Approved SRS (Chapter 2):** [output/docx/Kinetix_SRS_v1.0.docx](output/docx/Kinetix_SRS_v1.0.docx)
* **SDS Reports:** [output/docx/Kinetix_SDS_v1.0.docx](output/docx/Kinetix_SDS_v1.0.docx) · [output/docx/Kinetix_SDS_Short_v1.0.docx](output/docx/Kinetix_SDS_Short_v1.0.docx)
* **SRS Presentation (v2, 32 slides):** [output/pptx/Kinetix_SRS_Presentation_v2.pptx](output/pptx/Kinetix_SRS_Presentation_v2.pptx)
* **Engineering Index:** [docs/index.md](docs/index.md)
