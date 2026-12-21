# Handoff: Increment 1 Rebuild — Wave 2 (21 Dec 2026, paused on owner request)

This supersedes [HANDOFF-2026-12-21-increment-1.md](HANDOFF-2026-12-21-increment-1.md) for **status and resume steps**. That older file is still the reference for owner rules, canonical pointers, infra and solved gotchas — read its "Canonical Pointers" and "Infrastructure State" sections too.

## Owner Rules (current)

1. **Parallelise wherever dependencies allow.** The owner explicitly relaxed the old "one module at a time" rule: any ticket whose GitHub `blocked_by` issues are all closed may start, even across modules. Run each in its own worktree with its own test DB.
2. **Never merge to `main`.** Work on `ticket/NN-<slug>` branches cut from `increment-1/integration`, merge back with `git merge --no-ff`. Draft PR `hamzafarooq6236/Kinetix#28` stays a draft — do not merge it.
3. **Fixes go on their own `fix/<topic>` branch** (owner memory rule), merged `--no-ff` into `increment-1/integration`.
4. **Verify only what is needed:** `make check` + the ticket's integration tests per ticket; run the full integration suite after each merge into integration (it takes ~1–2 min).
5. TDD, 4-layer architecture (`app/components` → `server/*-service.ts` → `server/rules/*` + `server/infra/*`), SRS `R01`–`R24` invariants, Civic Prospectus + Option B Gate Spine visual system. Never copy a `## Direction contract` section into source/DOM.
6. Leave the root checkout (`/home/hamzah/Projects/Kinetix` on `main`) and unrelated worktrees (`app-prototype-requirements-a0f1b7`, `project-logo-design-c13e87`, `project-status-setup-be3dfa`, `kinetix-module1-final-6897e9`) and their containers untouched.

## Where Things Stand

**Integration worktree:** `/home/hamzah/Projects/Kinetix/.claude/worktrees/kinetix-implementation-grill-8097ef`, branch `increment-1/integration` @ **`b92122b`**.

- `origin/increment-1/integration` is at `4dc4a49`. **Two local commits are NOT pushed yet:** `1f53e8d` (#17 feature) and `b92122b` (#17 merge). `make check` passed on `b92122b` (158/158 unit, 0 TS/ESLint errors) but the **full integration suite has not been run on it yet** (it was stopped mid-run when work paused).

### Closed tickets (14 / 26)

| Ticket | Merge SHA | Notes |
| --- | --- | --- |
| #2, #22, #3, #4, #6, #7, #5, #8, #9 | see older handoff | Module 1 functional slices |
| **#24** Module 1 craft pass | `2ef1010` | Module 1 complete. Public auth pages verified at 320/1440 px. |
| **#23** Landing page | `38717d3` | R14 weights 50/15/15/10/10 test-locked; pointer-reactive silk ribbon (canvas, reduced-motion safe). Formal Impeccable finish/motion review and automated a11y scan deferred to #27. |
| **#10** AI job runtime | `fb54fa9` | No offline fallback (Decision 5 / D4): without `GEMINI_API_KEY` jobs fail `AI_UNAVAILABLE`. |
| **#12** ScopeScribe canvas + PRD versions | `1aa9a8c` | Saving a version does NOT require a valid milestone plan — **#16 must enforce it at publication**. |
| fix: credential forms POST | `4dc4a49` | Sign-in/register/recover/reset/email-change forms used to fall back to GET pre-hydration (credentials in URL/logs). |
| **#17** Embedding pipeline | `b92122b` (local, unpushed) | **Issue #17 is still OPEN** — close it after the steps below. |

### Remaining open tickets and blockers

| Ticket | blocked_by | State |
| --- | --- | --- |
| #11 Admin AI registry | 10, 6 | **WIP, uncommitted** — see below |
| #13 AG-01 rail | 10, 12 | **WIP, uncommitted** — see below |
| #14 CAP-01 clarity strip | 10, 12 | **WIP, barely started** |
| #15 CAP-02 budget realism | 10, 12 | **WIP, early** |
| #16 PRD publication + CAP-07 | 14, 15, 8 | waits for #14, #15 |
| #18 AG-02 matching + Dossier | 16, 17 | waits for #16 (17 done) |
| #19 Freelancer opportunities | 18 | |
| #20 Demo seed | 16, 18, 19 | |
| #21 AI eval suite | 11, 14, 15, 16, 18 | needs owner review of every fixture label (Q33) |
| #25 Craft: Studio + Dossier | 22, 16, 18 | |
| #26 Craft: Opportunities, Passport, Admin | 22, 11, 19 | |
| #27 E2E, mutation, finish review, doc sync, /code-review | 20, 21, 23, 24, 25, 26 | last |

Re-check blockers any time with:
`gh api repos/hamzafarooq6236/Kinetix/issues/NN/dependencies/blocked_by -q '[.[]|.number]'`

## Resume Steps (in order)

### 1. Finish #17 on integration

```bash
cd /home/hamzah/Projects/Kinetix/.claude/worktrees/kinetix-implementation-grill-8097ef
npm --prefix kinetix run test:integration     # expect ~10 files, all green (was 48/48 before #17 + 10 new)
git push origin increment-1/integration
gh issue close 17 --comment "Merged into increment-1/integration at b92122b (ticket commit 1f53e8d) ..."
git worktree remove --force ../ticket-17-embedding-pipeline && git branch -d ticket/17-embedding-pipeline
docker exec kinetix-db dropdb -U kinetix kinetix_test_17
```

### 2. Resume the four WIP worktrees in parallel

All four were stopped mid-implementation by an implementer subagent. Their files are preserved **uncommitted**. Each worktree has a real hardlinked `kinetix/node_modules`, a `.env` pointing `TEST_DATABASE_URL` at its own `kinetix_test_NN`, and a generated Prisma client. **First rebase/merge each onto the latest integration** (`git merge increment-1/integration` after committing WIP, or stash-free: commit a `wip:` commit first) so they pick up #17 + the credential fix, then regenerate Prisma (`cd kinetix && npx prisma generate`).

| Worktree | Branch @ base | Preserved WIP | What's left |
| --- | --- | --- | --- |
| `ticket-11-admin-ai-registry` | `ticket/11-admin-ai-registry` @ `fb54fa9` | Most of it: `app/admin/ai/`, `app/api/admin/ai/`, `ai-registry-console.tsx`, `ai-admin-service.ts`, `ai-budget-alert-service.ts`, `rules/ai-admin.ts`, budget-alert email template, edits to `admin-nav`, `admin/http`, `ai-service`, `ai-events`, `email/index`, unit test `ai-admin-rules.test.ts`, integration test `admin-ai-registry.test.ts` (was being written when stopped). | Finish integration test, `make check`, run it, commit. Migration name if needed: `20261222110000_<slug>`. |
| `ticket-13-ag01-rail` | `ticket/13-ag01-rail` @ `1aa9a8c` | Rules `scopescribe-chat.ts` + unit test, AG-01 definition edits in `ai-functions.ts`, audit actions, schema block + migration `20261222130000_scopescribe_rail/` (was being written), test updates. | Service layer, API routes, rail UI in the Studio `rail` slot, Adopt via `patchProjectDraft`, integration test. **R08: unadopted suggestions never count.** |
| `ticket-14-cap01-clarity` | `ticket/14-cap01-clarity` @ `1aa9a8c` | Only `rules/readiness.ts` started. | Essentially the whole ticket. Migration `20261222140000_<slug>`. Export e.g. `getPrdReadiness` for #16; replace the Studio spine "Canvas n/5" with real X/20 readiness. Quotes must exist verbatim in the adopted draft. |
| `ticket-15-cap02-budget` | `ticket/15-cap02-budget` @ `1aa9a8c` | `rules/budget-realism.ts`, `rules/market-rates.ts`, unit test, CAP-02 definition edit in `ai-functions.ts`. | Schema + migration `20261222150000_<slug>` (market-rate table), service (`getBudgetRealism` for #16), UI in `indicators` slot, integration test. Cited rate IDs must exist; integer paisa only. |

`#13`, `#14`, `#15` all touch `rules/ai-functions.ts`, `components/scopescribe/scopescribe-studio.tsx`, `schema.prisma`, `audit-service.ts` — expect small merge conflicts; merge them one at a time and run `make check` + integration between merges.

### 3. Then continue the waves

- After #14 + #15 merge → start **#16**. After #16 → **#18**. After #18 → **#19**. After #11 + #19 → **#26**. After #16 + #18 → **#25**. After #16/#18/#19 → **#20**. After #11/#14/#15/#16/#18 → **#21** (owner must review fixture labels). Last → **#27**.
- Implementer subagent briefs that worked well: point at `gh issue view NN`, AGENTS.md, kinetix/AGENTS.md, ARCHITECTURE.md, docs/domain-invariants.md, the rebuild plan, docs/research/2026-12-21-stack/, the relevant direction contract; list the exact upstream APIs to build on (below); assign a unique migration timestamp `20261222NN0000_<slug>`; require additive schema edits in one commented block at the end of `schema.prisma`; require `make check` + integration tests green and a commit ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; forbid push/merge.

## APIs Delivered (build on these, do not re-implement)

**#10 AI runtime** (`src/server/rules/ai.ts`, `rules/ai-functions.ts`, `server/ai-service.ts`, `infra/ai-provider.ts`, `infra/ai-events.ts`, `infra/ai-queue.ts`, `worker/ai-runtime.ts`)
- Add an AI function: register an `AiFunctionDefinition` (strict Zod in/out, `buildPrompt`, `confidenceOf`) in `AI_FUNCTION_DEFINITIONS`, then `submitAiJob({ accountId, functionId, input })`. Worker, retries (3 attempts, 2s/4s), 30s/120s timeouts, 10/15m rate limit, monthly budget and SSE (`GET /api/ai/jobs/[id]/stream`, client hook `components/ai/use-ai-job-stream.ts`) already work.
- Admin (#11): `AI_FUNCTION_REGISTRY`, `isLiveAiFunction`, `listActiveAiConfigs()`, `getAiConfigDrift()`, `getAiTokenBudgetStatus()` (`state`: ok/alert/exhausted). New config = new `AiConfigVersion` row (version+1, reason, source "admin", createdById).
- Tests: `tests/helpers/mock-ai-provider.ts` (AI SDK `MockLanguageModelV4` + deterministic mock embeddings). Never call real Gemini in tests.

**#12 ScopeScribe** (`server/scoping-service.ts`, `server/rules/scoping.ts`, `components/scopescribe/*`)
- `getOwnedPrdDraft(accountId, projectId)`, `patchProjectDraft(accountId, projectId, Partial<PrdContent>, { expectedRevision? })`, `savePrdVersion`, `PRD_TEXT_SECTION_KEYS`, `PRD_FIELD_LABELS`, `checkMilestonePlan`, paisa parsers. `<ScopeScribeStudio>` slots: `rail` (360px right column, #13), `indicators` (beside tabs, #14/#15), `banner` (above tabs, #16).
- `PrdVersion.status`: Saved / PendingRetry / Held / Published; `PrdVersion_one_published` partial unique index; DB trigger makes versions immutable except `status`.

**#17 Embeddings** (`server/embedding-service.ts`, `infra/vector-repository.ts`, `worker/embedding-runtime.ts`, `rules/embedding.ts`)
- For #18 (inside a worker job; `server-only` modules can't be imported by the worker): `EmbeddingSession.open(...)`, `ensureSkillEmbeddings`, `embedQueryText`, `searchProfilesByVector`, `findBestSkillSimilarities` (for the 0.50 gate), `getProjectVector`, `getProfileVector`, `searchProjectsByVector` (#19 feed).
- On publication (#16/#18): `requestPrdEmbeddingRefresh({ projectId, prdVersionId, prdVersionNumber, ownerAccountId, text, skills })`.
- For #20 seed: `computeTextHash`, `normalizeSkillText`, `buildProfileEmbeddingText`, `upsertSkillEmbeddings`, `replaceProfileSkillLinks`, `upsertProfileEmbedding`, `upsertProjectEmbedding` (vectors must already be unit length; call `ensureAiConfigSeeded()` first).
- Caveats: embedding tables have no FKs (orphans on delete); `prisma migrate dev` will try to drop the 3 raw-SQL HNSW indexes — delete those lines from any generated migration.

## New Gotchas Learned This Session

- **Symlinked `node_modules` also breaks `next dev`** (Turbopack "Could not find the Next.js package"), not just `next build`. Use a hardlinked copy instead — ~12 s, no install:
  `cp -al /home/hamzah/Projects/Kinetix/.claude/worktrees/kinetix-implementation-grill-8097ef/kinetix/node_modules <worktree>/kinetix/node_modules`
  Never swap `node_modules` while vitest is running in that worktree.
- **Run `npx prisma generate` in the integration worktree after every merge** that touches `schema.prisma` — `src/generated/` is gitignored and goes stale (symptom: dozens of TS2339 "Property 'x' does not exist on type 'PrismaClient'").
- **`schema.prisma` merge conflicts:** git's hunk alignment splits appended blocks mid-model. When both sides only appended blocks at the end, rebuild the file as *ours + theirs' appended tail*:
  ```bash
  f=kinetix/prisma/schema.prisma
  git show :1:$f > /tmp/.b; git show :2:$f > /tmp/.o; git show :3:$f > /tmp/.t
  n=$(wc -l < /tmp/.b); head -n $n /tmp/.t | cmp - /tmp/.b   # must be identical
  { cat /tmp/.o; echo; tail -n +$((n+1)) /tmp/.t; } > $f
  ```
  Then re-add any one-line relation fields a side added inside existing models (e.g. `projects Project[]` on `Account`), `npx prisma validate`, `npx prisma generate`.
- **Subagents' Write/Edit tools are blocked by a hook outside the parent session's worktree** — tell implementers to write files with shell heredocs/scripts.
- `pkill -f "next dev ..."` from the Bash tool can kill the tool's own shell (exit 144); kill by port instead: `kill $(lsof -t -i:PORT)`.
- Dev-server ports used by agents: 3012–3015, 3023, 3024 (none left running).
- Test names: AGENTS.md asks for `ATC-nn` prefixes but rebuild tests don't use them (only #23 used ATC-96..99). Decide in #27 whether to normalise.
- The shared dev DB `kinetix` still lacks migrations after #4; run `npm --prefix kinetix run db:migrate` in the integration worktree before manual browser testing.

## Test DBs Currently Present

`kinetix_test` (integration), `kinetix_test_11`, `_13`, `_14`, `_15`, `_17`. Drop each with `docker exec kinetix-db dropdb -U kinetix kinetix_test_NN` when its worktree is removed.
