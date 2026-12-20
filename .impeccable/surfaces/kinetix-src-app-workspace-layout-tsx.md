---
version: 1
slug: "kinetix-src-app-workspace-layout-tsx"
primary_target: "kinetix/src/app/(workspace)/layout.tsx"
related_targets: ["kinetix/src/app/(workspace)/projects/[id]/prd/page.tsx","kinetix/src/app/(workspace)/dashboard/page.tsx","kinetix/src/app/onboarding/page.tsx","kinetix/src/app/(workspace)/projects/[id]/talent/page.tsx","kinetix/src/app/admin/queue/page.tsx"]
---

# Surface Brief — Kinetix Operate Workspace

- **Target:** `kinetix/src/app/(workspace)/layout.tsx` (shell) with related routes: ScopeScribe Studio `/projects/[id]/prd`, `/dashboard`, `/onboarding`, Talent Dossier `/projects/[id]/talent`, Admin `/admin/queue`.
- **Mode:** Operate
- **Audience:** Clients scoping PRDs, Freelancers onboarding and inspecting matches, privately provisioned Admins reviewing evidence, identity and held postings.
- **Job:** Let each role finish its gated task (pass the 20-item PRD gate and the CAP-07 screening, finish the 4-step soft-gate setup, inspect the 5-axis ranking, decide a review-queue item) while always seeing where they stand in that gate.
- **Approved Comp (code-led sketch):** `.impeccable/mocks/decision/operate-b-spine-*.html` (Studio, Dashboard, Onboarding, Dossier, Admin at 1440 and 390). Owner chose "B · Gate spine" on 21 Dec 2026. Options A (Folio & rail) and C (Status docket) were not chosen; they remain on the board only as exploration.
- **World:** Civic Prospectus (`civic-bureau-prospectus-late-modern`), inherited from `/`.
- **Constraints:** Exact R14 weights `50/15/15/10/10`. Default Reputation 50 and Budget fit 100 are labelled as defaults, never shown as measured. Unadopted AG-01 suggestions never count toward readiness. Passport hides email, private files and pending items. Every evidence view records `EVIDENCE_VIEWED`. Every Admin decision needs a reason. All demo data is labelled synthetic. Self-hosted Albert Sans 400/500 only. Standard web controls only.

## Direction contract

- **THESIS:** Every Operate screen owns its gate. A vertical spine lists the gate's items, and one silk thread runs through it as the meter. This refuses the category default of a grey dashboard with a progress chip tucked into a header.
- **OWN-WORLD:** 76px midnight-indigo `#1B1547` icon rail with `#C9C4EE` labels. Active item on a translucent white tile. The page ground is `#F7F7FA` and the 268px spine is white. A 3px thread runs along the spine: `#ECEDF3` track, filled by the silk gradient `#7FD8D0 -> #C9B8F0 -> #5B4FD6`. Done items show violet `#6B5CE7` nodes; open items show hollow `#D7D9E3` nodes. The current item has a `#EFEDFD` tint. 12px cards, 8px buttons, 1px `#E6E7EE` hairlines, no nested cards. Semantic red, amber and green appear only on states and always with text.
- **STORY:**
  - **Client:** reads the spine to see which items stop the gate. Edits the canvas, adopts AG-01 cards, and forks v3 or waits for Admin review when CAP-07 holds a version.
  - **New user:** sees "Setup 2/4", which says why drafting is locked, and continues setup.
  - **Admin:** walks the queue spine item by item and decides each one, with a reason, beside the audited viewer.
- **FIRST VIEWPORT:** Rail on the left, then a spine whose header shows "<Gate> n/N" and its qualifier, then the work area. The spine and the thread are the same on all five screens:
  - **Studio:** spine holds the 20 readiness items, 14 core then 6 marked optional; thread at 18/20. Work area holds the CAP-07 remediation banner, the Canvas / v1→v2 tabs with CAP-01/CAP-02 badges, the canvas, and the AG-01 chat card (with a checklist tab) as a 360px right column.
  - **Dashboard:** spine holds the 4 setup steps with "Continue setup". Work area holds the verify-email banner, a Projects card with Draft PRD locked and the reason, and Activity.
  - **Onboarding:** spine holds the wizard steps. Work area holds the current step with Save & finish later / Back / Continue.
  - **Dossier:** spine holds the ranked candidates with scores (invited ones filled) and the formula. Work area holds the 5-axis bars with default labels and the CAP-03 rationale, and the Passport slides over from the right.
  - **Admin:** spine holds the review queue. Work area holds the audit notice, the evidence viewer, and the reason-required decision panel.
  - **Phone:** the rail becomes a bottom tab bar, and the spine collapses to a one-line progress header (gate label, n/N, status chip, then a horizontal silk meter or 20-tick strip) above the work area. Side panels become tabs.
- **FORM:** Gate spine, dealt structure (ordered-list position 6 of 7, second card on the board), `seed:85ec27eabb3cbef3`.
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
