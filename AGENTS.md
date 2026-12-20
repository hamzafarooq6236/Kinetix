# AGENTS.md — Kinetix Repository Guide

Kinetix is an academic AI-assisted freelance marketplace (Next.js 15 + React 19 + Prisma + PostgreSQL/`pgvector`) developed alongside its BSSE Final Year Project SRS/SDS documentation.

**Read this first, then load deeper docs only when relevant to your task.**

## Golden Commands (Run from repo root)

* **Fast engineering gate (zero DB, <5s):** `make check` (`typecheck` + `lint` + pure unit tests)
* **Unit tests only (zero DB):** `make test-unit`
* **Full test suite (needs PostgreSQL `kinetix_test`):** `make test`
* **Single Vitest case by ATC ID:** `npm --prefix kinetix exec vitest -- run -t "ATC-01"`
* **Mutation check (17 deliberate faults):** `make mutation`
* **Start / stop PostgreSQL container:** `make db-up` / `make db-stop`
* **Migrate & seed demo DB:** `make db-init`
* **Production build / start / dev:** `make build` / `make start` / `make dev`
* **Browser E2E journey:** `make test-e2e`
* **Verify doc links & UML sequence/class consistency (zero Python deps):** `make doc-check`
* **Full FYP artifact verification (needs `fyp/requirements.txt`):** `make doc-verify`

## Repository Map

| Path | Role | Scoped Instructions |
| --- | --- | --- |
| `kinetix/` | Active Next.js web application (Increment 1: Modules 1, 2, 3, 10) | [kinetix/AGENTS.md](kinetix/AGENTS.md) |
| `docs/` | Curated engineering knowledge base (invariants, status, design, plans) | [docs/index.md](docs/index.md) |
| `output/` | Compiled FYP deliverables (`.docx`, `.pdf`, `.pptx`) — **generated, do not hand-edit** | [fyp/AGENTS.md](fyp/AGENTS.md) |
| `fyp/` | Academic SRS/SDS authoring sources, scripts, diagrams, and references | [fyp/AGENTS.md](fyp/AGENTS.md) |

## Progressive Disclosure — Where to Look Next

* System layers, module boundaries, data flow, and tech deviations → [ARCHITECTURE.md](ARCHITECTURE.md)
* Fixed business rules (PRD gate, matching weights, 8%+8% PKR fees, 12 AI functions) → [docs/domain-invariants.md](docs/domain-invariants.md)
* What is built vs. planned (Increment 1 & 2 roadmap) → [docs/implementation-status.md](docs/implementation-status.md)
* Visual tokens & UI standards → [docs/design-system.md](docs/design-system.md)
* Known shortcuts, deviations, and open doc gaps → [docs/exec-plans/tech-debt.md](docs/exec-plans/tech-debt.md)

## Hard Rules & Boundaries

1. **Always run `make check` before finishing any change under `kinetix/`.** Run `make test` when modifying services, Prisma schema, or DB queries.
2. **Never claim unbuilt or untested behavior as working.** Only 45 / 133 FRs (Modules 1, 2, 3, 10) are complete; AI runs with `offline-rules` unless `AI_API_KEY` is set.
3. **Avoid scanning heavy binary directories** unless explicitly asked: `output/` (189 MB), `fyp/phase5/render-*/` (279 MB of page PNGs), `fyp/presentation/render*`, and `fyp/references/`.
4. **Never commit secrets or real identity data.** `.env` is gitignored; identity verification is strictly synthetic (`MOCK-*`).
5. **Preserve historical provenance under `fyp/references/` and `fyp/phase1/Kinetix_Phase_1_Policy_Baseline.md`** — verification scripts validate their exact SHA-256 hashes.
6. **Follow the 4-layer architecture inside `kinetix/src/`:** calls go strictly downward (`app/components` → `server/*-service.ts` → `server/rules/*` + `server/infra/*`).
