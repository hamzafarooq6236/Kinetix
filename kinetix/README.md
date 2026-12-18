# Kinetix

Increment 1 of the Kinetix freelance marketplace: Identity and Verification, Project Scoping, Talent Matching, and the AI Service Layer. Proposals, contracts, workspace, payments and QA are designed in the SDS and not built yet.

## Run it

Needs Node.js 22 and Docker Desktop (running).

1. `npm install`
2. Copy `.env.example` to `.env`
3. `npm run db:up`
4. `npm run db:migrate`
5. `npm run db:seed`
6. `npm run build`, then `npm start`
7. Open http://localhost:3000

Demonstration accounts use the `SEED_PASSWORD` from `.env`: `areeba@example.test` (Client), `sana@example.test` and seven more Freelancers, `nida@example.test` (Administrator). Emails are not sent; open http://localhost:3000/outbox to use confirmation links.

## AI provider

Without `AI_API_KEY` the application uses a rule-based offline provider, and every AI record says so. Set `AI_API_KEY`, `AI_BASE_URL` and the model names in `.env` to use an OpenAI-compatible service.

## Test it

- `npm test` runs unit and integration tests against the `kinetix_test` database. Create it once with `docker exec kinetix-db createdb -U kinetix kinetix_test`.
- `npm run build && npm run test:e2e` runs the browser journey.
- `node scripts/mutation-check.mjs` breaks one rule at a time and confirms that a test notices.

## Structure

- `src/app`, `src/components`: presentation
- `src/server/*-service.ts`: application services
- `src/server/rules`: business rules as pure functions
- `src/server/infra`: database, files, AI provider, audit, notifications
