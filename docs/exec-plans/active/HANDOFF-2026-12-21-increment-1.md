# Handoff: Increment 1 rebuild (paused 21 Dec 2026)

Work was stopped on the owner's request. This page is everything a new session needs to resume.

## Where things live

- **Spec:** GitHub issue hamzafarooq6236/Kinetix#1. **Tickets:** its sub-issues #2–#27, labelled `ready-for-agent`, with native GitHub "blocked by" edges (`gh api repos/hamzafarooq6236/Kinetix/issues/N/dependencies/blocked_by`).
- **Locked decisions:** [2026-12-20-increment-1-rebuild.md](2026-12-20-increment-1-rebuild.md). Decisions 1–21, Part 3 (Q1–Q33), the Deviation Record D1–D8 and Part 4 amendments A1–A5.
- **Integration branch:** `increment-1/integration` (pushed). **Draft PR:** hamzafarooq6236/Kinetix#28 into `main`; it closes #1–#27 when merged.
- **Stack research notes (current APIs, trust over memory):** [docs/research/2026-12-21-stack/](../../research/2026-12-21-stack/README.md). The unpacked package sources mentioned in its README were not kept. Re-fetch with `npm pack` if needed.

## Branch rules (owner's instruction)

- Each ticket is built on its own `ticket/NN-<slug>` branch, cut from `increment-1/integration`, then merged back with `--no-ff`.
- Fixes (code-review findings, bugs) go on a separate dedicated `fix/<topic>` branch, never mixed into a ticket branch.

## Done

| Ticket | Result |
| --- | --- |
| #2 Repository prep | Closed. Restructure into `fyp/` committed (1a4b8a9); prototype code removed (d9419e7); agent-tool folders gitignored. |
| #22 Operate comps | Closed. Owner chose **Option B: Gate spine**. Comps, decision board and direction contract merged (9908c6a). Contract: `.impeccable/surfaces/kinetix-src-app-workspace-layout-tsx.md`. |

Owner decisions made during implementation (all recorded in Part 4):
- **A1:** SeaweedFS instead of MinIO, whose images were removed from Docker Hub.
- **A2:** Gemini defaults are `gemini-3.8-flash` (AG-01) and `gemini-3.5-flash-lite` (scoring); 2.5 Flash is shut down.
- **A3:** Prisma pinned to 7.10.1, with the TypeScript 7 fallback.

## In progress when stopped

- **#3 Latest-stack skeleton.** An implementer had just started and was stopped before it created its branch or committed anything. Restart it from scratch on `ticket/03-skeleton`. The prompt used: build only #3 with the `tdd` skill, read the research notes first, apply A1/A3, actually run the containers, get `make check` and the integration harness test passing, record the TypeScript outcome in Part 4 A3, merge `increment-1/integration` into the branch before reporting.

## Frontier when resumed

- **Startable now:** #3.
- **After #3:** #4 (register/confirm/sign-in), #10 (AI job runtime) and #23 (landing page) can start, though #10 also needs #4.
- **Critical path:** #3 → #4 → #7 → #12 → #14/#15 → #16 → #18 → #19 → #20 → #27.
- **Needs the owner:** #21, the AI eval suite. The owner reviews every fixture label.

## Process being followed

This is the `implement-spec` skill:
- Implementer subagents work in their own worktrees, in the background, one per frontier ticket, each using `tdd`.
- Merge each finished ticket into the integration branch, then start the newly unblocked tickets.
- When every ticket is done, run `code-review` on the integration branch and fix the findings on a `fix/` branch.
- Mark PR #28 ready for review and clean up the worktrees.

## Cleanup still owed

- The worktree `.claude/worktrees/agent-a98061c7c23778c02` (branch `ticket/22-operate-comps`, already merged) can be removed.
- The owner's main checkout still has the uncommitted restructure. It's identical to what was committed on the integration branch, so it can be discarded once PR #28 merges.
