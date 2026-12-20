# Kinetix Web Application

Increment 1 of the Kinetix freelance marketplace: **Identity and Verification**, **Project Scoping (ScopeScribe)**, **Talent Matching**, and the **AI Service Layer**. Proposals, contracts, workspace, simulated PKR escrow/payments, and QA are designed in Chapter 3 and planned for Increment 2 (see [../docs/implementation-status.md](../docs/implementation-status.md)).

## Run It

Prerequisites: Node.js 22+ and Docker (running).

1. `npm install`
2. Copy `.env.example` to `.env`
3. `npm run db:up`
4. `npm run db:migrate`
5. `npm run db:seed`
6. `npm run build`, then `npm start`
7. Open `http://localhost:3000`

Demonstration accounts use `SEED_PASSWORD` from `.env` (`kinetix demo passphrase`): `areeba@example.test` (Client), `sana@example.test` and seven more Freelancers, `nida@example.test` (Administrator). Emails are not sent; open `http://localhost:3000/outbox` for confirmation and password-reset links.

## AI Provider

Without `AI_API_KEY`, Kinetix uses a deterministic rule-based offline provider, and every AI record explicitly labels it (`offline-rules`). Set `AI_API_KEY`, `AI_BASE_URL`, and the model names in `.env` to call an OpenAI-compatible service.

## Test & Verify

* `npm run check` — fast zero-DB gate (`typecheck` + `lint` + pure rule unit tests)
* `npm run test:unit` — pure domain rules without a database
* `npm test` — full unit + PostgreSQL integration suite against `kinetix_test` (initialize once with `npm run db:test-init`)
* `npm run build && npm run test:e2e` — Playwright browser journey
* `npm run test:mutation` — injects 17 deliberate faults and confirms the test suite catches all 17

## Structure

* `src/app`, `src/components`: presentation layer (App Router pages, Server Actions, shadcn/ui)
* `src/server/*-service.ts`, `src/server/ai-functions.ts`: application services & governed AI definitions
* `src/server/rules/`: pure domain business rules
* `src/server/infra/`: database, crypto, private file storage, AI provider, audit, notifications
* See [AGENTS.md](AGENTS.md) and [../ARCHITECTURE.md](../ARCHITECTURE.md) for architecture rules and invariants.
