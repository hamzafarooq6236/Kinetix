fix

## persistence

Independent read-only finish review of the existing Phase 3 artifact, screenshots, accepted product/policy sources and selected implementation paths. Contact sheets were inspected before the implementation narrative. No browser, rendering or capture was used for this review.

All 66 required files exist: 22 desktop, 22 mobile and 22 variants. PNG headers match 2160×1500 for desktop/variants and 780×2000 for mobile; there are no byte-identical captures. The three contact sheets show the expected M01–M22 subjects without an apparent blank, black or foreign-page capture. Full images sampled: M01 desktop, M05 variant, M09 desktop, M10 mobile, M12 variant, M14 variant/mobile, M20 variant and M21 desktop/variant. Mobile first-viewport cropping with internal scroll is intentional. M05's variant visibility needs the targeted correction below.

The existing [verification record](/home/hamzah/university/FYP/srs/phase3/Browser_Verification.json) reports 111 state renders, 88 responsive checks, 125 fields, 23 interaction checks and no reported errors. Those are local mockup checks, not implemented-system ACL, performance or empirical evaluation evidence. This review found two state-history inconsistencies outside the recorded successful scenarios.

## fidelity

**TYPE:** The consistent Noto Sans hierarchy, tabular numerals, labeled fields, line icons, restrained status colors and readable primary actions fit the precise, trustworthy technical workflow. Mobile stacking retains actor, context and the next action. File metadata and candidate score labels need the grouping fix below.

**MATERIAL:** Light canvas, white surfaces, quiet borders and teal actions follow the declared own-world contract. There is no unnecessary photographic imagery, decorative glass, physical simulation or marketing-page structure imposed on the workspace. Panels primarily contain real forms, records and decisions. Selection, caret and focus colors are authored in [style.css](/home/hamzah/university/FYP/srs/phase3/style.css:2). No entrance animation is appropriate to the explicit design contract.

**GROUND:** Screens cover the required sequence from account eligibility through scope, matching, proposals, mutual contract version, funded work, QA/Client decision and simulated settlement, with separate Admin oversight. Public signup offers Client/Freelancer only; Admin is separately identified as privately provisioned. Mock identity explicitly excludes real-ID uploads. Freelancer proposal views filter other applicants, missing required scoring/QA stays blocked, both 8% fees share the same PKR base, multiple concerns retain the project hold, and partial settlement excludes successful-project awards. The registry contains exactly three Agents and nine Capabilities. Synthetic operations and human evaluation being planned/not evaluated are disclosed. The accepted-state bugs below undermine otherwise explicit original-evidence and immutable-financial-history policies.

The disclosed launcher fallback and absence of a concept seed/quality-bar card are process limitations, not reasons to reopen the user's delegated presentation choices. No backend/authentication implementation is required to finish this mockup phase.

## ceiling

The visual direction is coherent enough to retain. A redesign or new branding approval would add little. The present ceiling is state fidelity: the mockup must preserve the same QA and financial facts after an action that it showed before that action. Fix those paths and the two localized presentation issues, then verify the affected transitions and captures. There is no need to repeat every state render without a new failure.

## material_fixes

1. **M14 — preserve the original QA result through ordinary acceptance and uncertain-result overrides.** In [app.js](/home/hamzah/university/FYP/srs/phase3/app.js:66), `pass` depends only on `passed`/`low-confidence`; the accepted view is hardcoded to Fail 71 and “Recorded Client override.” The ordinary `accept-delivery` handler transitions a Pass 92 example to generic `accepted` ([app.js](/home/hamzah/university/FYP/srs/phase3/app.js:120)), therefore changing its original report and acceptance basis. Entering `override` from a low-confidence Pass 92 also changes it to Fail 71. Retain score/verdict/confidence/criteria and actual acceptance basis independently of the view state. Verify passed → accepted and low-confidence pass → override → accepted, plus their held views. This is a policy-fidelity blocker; see [the M14 original-result requirement](/home/hamzah/university/FYP/srs/phase3/Screen_State_Specifications.md:558).

2. **M21 — lock the recorded disposition.** The `settled-held`/`ready-unfreeze` view still displays editable outcome, earned base, reason and confirmation ([app.js](/home/hamzah/university/FYP/srs/phase3/app.js:76)); changing outcome also recalculates its displayed financial allocation because the change handler does not exclude recorded states ([app.js](/home/hamzah/university/FYP/srs/phase3/app.js:95)). A disabled confirmation button does not make the recorded history visibly immutable. Render a read-only recorded summary or disable those controls, and prevent preview updates after commitment. Verify the Rs 3,680/6,480/640 recorded allocation and reason remain unchanged while the second concern stays open.

3. **M05 — make the named Earn-to-Bid variant visible in its capture.** [M05_variant.png](/home/hamzah/university/FYP/srs/phase3/screens/M05_variant.png) shows the ordinary dashboard; the “Credit history filter” begins beyond the lower boundary. The source inserts history below the proposal table ([app.js](/home/hamzah/university/FYP/srs/phase3/app.js:47)), so the named credit events cannot be reviewed from the variant image. Put credit history first in this state or capture the internal main region scrolled to that panel. Preserve the intentionally first-viewport mobile convention. Confirm the corrected variant visibly shows reservations, grants and their event records.

4. **M14/M03/M13 file rows and M09 candidate rows — separate record text from its metadata and badge.** [M14_mobile.png](/home/hamzah/university/FYP/srs/phase3/screens/M14_mobile.png) joins `portal-source-r1.zip` directly to `18.2 MB` and gives the generic “Project file” badge roughly half the row, forcing unnecessary filename wraps. [M09_desktop.png](/home/hamzah/university/FYP/srs/phase3/screens/M09_desktop.png) similarly joins `95.0 / 100` to “Match score.” Give the file text a specific flex child, display its metadata on a separate line, and keep badges at intrinsic width; stack or gap the score label. Update [File()](/home/hamzah/university/FYP/srs/phase3/app.js:26), the candidate markup in [m09()](/home/hamzah/university/FYP/srs/phase3/app.js:59), and the `.fileline`/`.listrow .right` rules in [style.css](/home/hamzah/university/FYP/srs/phase3/style.css:2). Verify both a long filename on mobile and a candidate row on desktop.

## keep

Keep the 22-screen coverage, stable role shells, explicit version acknowledgments, ordinary-versus-priority credit distinction, original-QA presentation, reasoned override affordance, separate Approved/Paid states, project-wide hold explanations, conserved settlement arithmetic, fixed AI registry and synthetic-evidence disclosures. Keep the field/state annotations and accepted policy/use-case traceability. Finish Phase 3 review only; do not advance into final FR/NFR, SRS or SDS drafting until the phase is accepted.

---

**Bounded confirmation verdict — 26 October 2026: ship, within the four-finding fix-list scope.**

The initial `fix` disposition above records the pre-correction review. This appended verdict supersedes it for the four findings. This pass inspected only pertinent refreshed captures, corrected source and existing verification evidence; it used no browser, rendering or capture and did not begin a new general polish review.

| Original finding | Status | Confirmation evidence |
| --- | --- | --- |
| 1. M14 original QA and acceptance basis | **Resolved** | [Ordinary accepted pass](/home/hamzah/university/FYP/srs/phase3/qa/QA_Accepted_Pass.png) retains Pass 92, confidence 0.91 and Ordinary Client acceptance. [Accepted uncertain result](/home/hamzah/university/FYP/srs/phase3/qa/QA_Accepted_LowConfidence.png) retains Pass 92, confidence 0.71, Reasoned Client QA override and the entered reason. `qaExample` now holds these facts independently of view state; same-screen action transitions retain it. Recorded local checks also cover the held ordinary-acceptance follow-on and override entry. |
| 2. M21 committed financial history | **Resolved** | [Refreshed recorded disposition](/home/hamzah/university/FYP/srs/phase3/screens/M21_variant.png) shows locked controls and explicit read-only-history copy while the second concern remains open. The disabled fieldset, change/input guards and settlement guard in [app.js](/home/hamzah/university/FYP/srs/phase3/app.js:91) prevent the identified update paths. Recorded checks attempt recalculation and confirm the original reason and Rs 3,680 net / Rs 6,480 refund / Rs 640 fees remain intact. |
| 3. M05 credit-history variant visibility | **Resolved** | [Refreshed M05 variant](/home/hamzah/university/FYP/srs/phase3/screens/M05_variant.png) visibly presents the history filter and four event records, including reservation and one-time grants, within the captured viewport. |
| 4. File and candidate record grouping | **Resolved** | [Refreshed M14 mobile](/home/hamzah/university/FYP/srs/phase3/screens/M14_mobile.png) separates filenames from size/version metadata and keeps badges at intrinsic width. [Refreshed M09 desktop](/home/hamzah/university/FYP/srs/phase3/screens/M09_desktop.png) separates each numerical score, label and action. The shared `File()` component uses a specific `filetext` child. |

The refreshed [verification record](/home/hamzah/university/FYP/srs/phase3/Browser_Verification.json) reports 66/66 captures, 112 state renders, 88 width checks, 130 fields and 36 successful interaction checks, with no reported errors, missing fields or uncontained horizontal overflow. This remains mockup-level verification. No original finding is partial or unresolved; no further fix-list action is required before presenting Phase 3 for the user's review.
