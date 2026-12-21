# Handoff: Increment 1 — Wave 3 (21 Dec 2026, paused on owner request)

Supersedes the wave2 handoff for status. Older handoffs remain the reference for owner rules, infra and gotchas.

## Status
- `increment-1/integration` (worktree `.claude/worktrees/kinetix-implementation-grill-8097ef`) holds all merged work incl. #18 (`fc4a774`) and fix `7617486` (Intl `dateStyle`+`timeZoneName` crash on /profile). `make check` 272/272.
- Closed: everything except **#19, #20, #21, #25, #26, #27**.
- Owner rule: parallelise wherever `blocked_by` allows; fixes on `fix/<topic>` branches; never merge to `main`; Draft PR #28 stays draft.

## WIP branches (pushed, untested)
| Branch / worktree | State |
| --- | --- |
| `ticket/20-demo-seed` (`ticket-20-demo-seed`) | Agent stopped before committing anything; restart from scratch. DBs `kinetix_test_20`, `kinetix_demo_20` exist. Brief: rich seed (≥6 freelancers, published + held project, queues, AI history), offline fixture embeddings generated once with the real key, `SEED_PASSWORD` env. |
| `ticket/21-ai-eval-suite` | Eval rules, promotion schema, drafted UNREVIEWED fixtures, draft `ai-eval-service.ts`. Owner must review every label (Q33). Recall@5 / AG-02 / CAP-03 parts still to add. |
| `ticket/26-craft-admin-passport` | Admin rail/queue/AI registry/job monitor/audit log restyled; public Passport mid-restyle. Opportunities part waits for #19. |

## OPEN BUG — top priority: Gemini calls hang (all AI features time out)
- Symptom: AG-01 job in app → `TIMEOUT` after 3×30 s. Repro with AI SDK directly: some calls hang to the abort (plain `generateText`, `streamText`+`Output.object`) while others return instantly; raw `curl` to the same endpoints/key answers in ~1 s.
- Hypothesis (unverified): Node fetch (undici) connection issue to `generativelanguage.googleapis.com` — e.g. IPv6 route black-holing / happy-eyeballs. Try `NODE_OPTIONS=--dns-result-order=ipv4first` or `--network-family-autoselection-attempt-timeout`, and compare with a plain `fetch` loop. Fix on `fix/gemini-provider-hang`.
- Keys: `GEMINI_API_KEY` and `RESEND_API_KEY` were copied from the root checkout's `kinetix/.env` into the integration worktree's `.env` (gitignored). Models `gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gemini-embedding-001` (1536-d) verified via curl.

## Email (Resend) — working
Resend account has **no verified domain**, so it only delivers to the owner address. Integration `.env` sets `RESEND_DEV_REDIRECT_TO="hamzawaqar2210@gmail.com"`: every app email arrives there with an `[Intended for: …]` prefix (verified "delivered"). Permanent fix (owner): verify a domain at resend.com/domains and set `EMAIL_FROM` to it, then clear the redirect.

## Next order
1. Fix Gemini hang. 2. #19 opportunities (APIs in #18 issue comment / matching-service). 3. #20 seed, #25 Dossier craft, finish #21/#26 in parallel. 4. #27.
