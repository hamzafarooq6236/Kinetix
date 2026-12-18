---
name: Kinetix Phase 3 mockups
description: Selected recommendation for a clear, compact marketplace workspace, subject to Phase 3 review.
colors:
  canvas: "#f5f8f7"
  surface: "#fff"
  sidebar: "#eef3f1"
  ink: "#193236"
  muted: "#4e6263"
  line: "#ccd8d5"
  accent: "#086b63"
  accent-hover: "#055a53"
  selected: "#e1f1ea"
  success: "#226246"
  success-surface: "#e8f3ec"
  warning: "#795000"
  warning-surface: "#fff3d6"
  danger: "#a12632"
  danger-surface: "#fcecef"
  information: "#245a79"
  information-surface: "#eaf2f8"
  nav-active-surface: "#d5e7df"
  nav-active-ink: "#124d43"
  field-line: "#789186"
  neutral-tag-surface: "#edf2f0"
  neutral-tag-ink: "#3c5552"
  row-line: "#dfe7e3"
  table-heading-surface: "#f0f5f2"
typography:
  display:
    fontFamily: '"Noto Sans", system-ui, sans-serif'
    fontSize: "43px"
    fontWeight: 700
    lineHeight: 1.18
    letterSpacing: "-1.5px"
  headline:
    fontFamily: '"Noto Sans", system-ui, sans-serif'
    fontSize: "27px"
    fontWeight: 730
    lineHeight: 1.25
    letterSpacing: "-0.65px"
  title:
    fontFamily: '"Noto Sans", system-ui, sans-serif'
    fontSize: "17px"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "-0.2px"
  body:
    fontFamily: '"Noto Sans", system-ui, sans-serif'
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.55
  prose:
    fontFamily: '"Noto Sans", system-ui, sans-serif'
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.7
  label:
    fontFamily: '"Noto Sans", system-ui, sans-serif'
    fontSize: "13px"
    fontWeight: 700
  button:
    fontFamily: '"Noto Sans", system-ui, sans-serif'
    fontSize: "14px"
    fontWeight: 650
    lineHeight: 1.35
  status:
    fontFamily: '"Noto Sans", system-ui, sans-serif'
    fontSize: "11px"
    fontWeight: 700
    lineHeight: 1.35
rounded:
  tag: "4px"
  control: "6px"
  notice: "7px"
  bubble: "8px"
  panel: "10px"
  circle: "50%"
spacing:
  compact: "4px"
  xs: "8px"
  control-gap: "10px"
  sm: "12px"
  control-inline: "15px"
  md: "16px"
  stack: "18px"
  column: "20px"
  panel: "22px"
  lg: "24px"
  workspace-block: "28px"
  workspace-inline: "30px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.surface}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "10px 15px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "10px 15px"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "10px 15px"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.accent}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "10px 15px"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "10px 11px"
  navigation:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    rounded: "{rounded.control}"
    padding: "12px 13px"
    width: "100%"
  navigation-active:
    backgroundColor: "{colors.nav-active-surface}"
    textColor: "{colors.nav-active-ink}"
  status-chip:
    backgroundColor: "{colors.neutral-tag-surface}"
    textColor: "{colors.neutral-tag-ink}"
    typography: "{typography.status}"
    rounded: "{rounded.tag}"
    padding: "5px 8px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
  alert-information:
    backgroundColor: "{colors.information-surface}"
    textColor: "{colors.information}"
    rounded: "{rounded.notice}"
    padding: "14px 16px"
  task-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "14px"
---

# Design System: Kinetix Phase 3 mockups

## Overview

**Creative North Star: "Operate"**

This is the selected visual recommendation for the Phase 3 requirements-review mockups, subject to Phase 3 review. It merges the provisional direction with the implemented offline prototype. It does not establish a previously approved brand identity or a production-wide product policy.

The interface uses a light, compact workspace: a stable navigation rail, clear forms, readable tables and restrained panels. Muted green surfaces support extended project review; teal marks primary actions and selected views. Dark text, explicit state labels and consistent numerical alignment keep contracts, delivery evidence and simulated amounts easy to compare. The wordmark pairs dark lettering with a simple teal line mark.

**Key Characteristics:**

- Light green-gray canvas with white work surfaces and a quieter navigation rail.
- Compact sans-serif hierarchy with tabular numerals and visible field labels.
- Flat panels, modest corners and tonal state indicators with readable text.
- Responsive workspace columns and contained scrolling for wide records.

## Colors

The palette combines a restrained teal action color, cool green neutrals and distinct semantic state pairs. Frontmatter values are extracted from `phase3/style.css` and are normative for this review artifact. The sidecar's eight-step tonal ramps are synthesized preview metadata, not additional implemented role colors.

### Primary

- **Deep Teal** (`accent`, `accent-hover`): primary actions, links, active tabs, progress and the line mark; the hover shade darkens primary buttons.
- **Pale Teal Selection** (`selected`): active tabs and selected votes.
- **Sage Navigation Selection** (`nav-active-surface`, `nav-active-ink`): the current sidebar item has a separate, slightly denser background and dark green text.

### Secondary

- **Forest Success** (`success`, `success-surface`): approved, accepted and successful state labels or notices.
- **Amber Caution** (`warning`, `warning-surface`): pending checks, uncertain results and held-fund notices.
- **Berry Danger** (`danger`, `danger-surface`): destructive or consequential actions, errors and failed states.
- **Slate Blue Information** (`information`, `information-surface`): explanatory notices and visible keyboard focus. These are semantic colors, not interchangeable decorative accents.

### Neutral

- **Cool Canvas**, **White Surface**, **Quiet Sage Rail** (`canvas`, `surface`, `sidebar`): page, panel and navigation layers.
- **Deep Ink**, **Muted Ink** (`ink`, `muted`): principal text and supporting descriptions.
- **Soft Boundary**, **Field Boundary**, **Row Divider** (`line`, `field-line`, `row-line`): container separation, stronger input strokes and repeated rows.
- **Neutral Tag** (`neutral-tag-surface`, `neutral-tag-ink`) and **Table Heading Surface** (`table-heading-surface`): quiet labels and table column headings.

**The State With Text Rule.** Pair semantic state color with a visible state name or explanatory message; color alone does not convey approval, pending status or failure.

## Typography

**Display and Body Font:** Noto Sans, then system-ui and sans-serif. The offline stylesheet names this stack without bundling a font file, so the locally available face determines rendering. There is no distinct display or monospaced family.

The type is compact and operational. A root size of (16px) establishes the browser base, but common interface copy and desktop fields use (14px); the root size is not the ordinary UI body size. Tabular numerals apply throughout the document.

### Hierarchy

- **Display:** public authentication copy uses `display`, constrained to (13ch). It is absent once that side of the authentication layout is hidden at the narrower breakpoint.
- **Headline:** workspace page titles use `headline`; below (500px) they reduce to (25px), with letter spacing of (-0.5px).
- **Title:** panel headings use `title`; below (500px) they reduce to (16px). List titles use (15px).
- **Body:** descriptions use `body` with a maximum width of (76ch); long project text uses `prose`. Table text and list descriptions commonly use (13px).
- **Label:** form labels use `label`; hints and metadata commonly use (12px), while table headers and status chips use (11px).
- **Button:** standard actions use `button`; below (500px), action text reduces to (13px). Field text increases to (16px) at that breakpoint.

## Layout

The desktop shell has a (212px) sidebar, a (72px) top bar and a scrolling main workspace with block padding of (28px) and inline padding of (30px). The requirements-review toolbar sits outside the product UI, occupies (58px), and is removed in capture mode. Main content scrolls independently; the shell fits the viewport.

Primary review columns use a (1.7fr / 1fr) split with a minimum secondary width of (280px) and a (20px) gap. Equal columns and a (1.6fr / 1fr) chat split also exist. Form grids use two columns with (16px / 18px) gaps. Stacks use (18px); panels use header, body and footer padding rather than one universal inset.

At (1050px), the sidebar narrows to (180px), main padding becomes (24px), and paired columns tighten. At (800px), the sidebar becomes a (235px) overlay opened by a menu button; primary content and chat columns stack, while metrics and role choices can still remain side by side. At (500px), forms, role choices, read-only grids and metrics stack; main padding becomes (20px 16px 30px), and the top bar reduces to (64px). These are CSS breakpoints; the review capture widths are separate test sizes.

Tables scroll inside labeled, focusable containers and normally retain a minimum width of (560px). The AI registry uses wider minimum widths of (780px / 790px) at narrower breakpoints. The six-column board preserves lanes of at least (190px) and scrolls within its own region. These regions must not expand the page width.

## Elevation & Depth

The workspace is flat at rest: white panels, pale surfaces and one-pixel borders establish grouping without panel shadows. Shadows are reserved for the modal dialog, toast and open mobile navigation overlay. The dialog also dims the backdrop. There are no entrance animations or authored transition durations; state changes are immediate. A reduced-motion media query removes transitions and animations and restores automatic scrolling.

### Shadow Vocabulary

- **Dialog lift:** (0 18px 60px #102f3024), for the confirmation dialog.
- **Toast lift:** (0 6px 26px #19323620), for transient feedback.
- **Mobile rail separation:** (8px 0 28px #19323622), for the navigation overlay.
- **Modal backdrop:** (#122d3959), behind the open dialog.

**The Flat Surface Rule.** Keep ordinary panels flat; use the implemented overlay shadows for elements that sit above the workspace.

## Shapes

Panels and dialogs use the `panel` corner; controls, navigation and task cards use `control`; notices use `notice`; message bubbles and toasts use `bubble`; compact tags and progress tracks use `tag`. Initial avatars and small annotation markers are circular. The presentation is softly rectangular rather than pill-shaped.

Borders usually have a (1px) stroke. Inputs use a stronger field boundary than panels; invalid inputs use a (2px) danger stroke. The common keyboard focus treatment is a (3px) information-color outline with a (3px) offset. Scrollable tables inset the outline offset to (-3px). File-drop areas use a dashed boundary. Authored icons use line SVGs with (20px) dimensions and a (1.7px) stroke; letter avatars are synthetic identity placeholders.

## Components

### Buttons

Actions are compact rectangles with a clear distinction between primary, secondary, quiet and danger variants. Standard buttons have a minimum height of (44px), a one-pixel border and `control` corners. The primary and danger variants use solid semantic fills and white text; secondary uses a white surface and boundary; quiet uses a transparent background and teal text.

Hover applies brightness (.97) to enabled buttons, with primary buttons also changing to the darker accent. Keyboard focus uses the shared outline. Disabled buttons use opacity (.58) and a not-allowed cursor; nearby text explains the gate where the mockup supplies it. No separate pressed visual or transition timing is authored. Compact desktop actions are (40px) tall and board task actions are (36px); compact mobile buttons become (44px). These observed exceptions do not establish a universal minimum target rule.

### Inputs / Fields

Fields have persistent labels, stronger boundary strokes, `control` corners and a minimum height of (44px). Single-line controls use padding of (10px 11px); text areas start at (84px), with tall variants at (115px). Hints and errors sit below the field, and invalid fields combine an error message with the heavier danger border. Read-only fields use a quieter fill. Disabled fieldsets keep full-opacity content readable. Native inputs and selects retain their native behavior; focus uses the shared visible outline.

### Navigation

Sidebar actions have a minimum height of (46px), left-aligned icons and labels, a modest corner and a tinted active state. The active button exposes the current page. At the intermediate breakpoint text reduces from (14px) to (12px); mobile navigation uses the overlay behavior in Layout. In-page view buttons are a horizontal, scrollable group with a pale selected tab and a (44px) minimum height.

### Chips

Status tags use the `status-chip` primitive and semantic color pairs. They remain short, non-wrapping labels. Skill tags use a thin outline rather than a solid semantic fill. File metadata badges preserve their intrinsic width beside wrapping filenames. Status tags are descriptive labels, not buttons; voting and tabs have their own interactive components.

### Cards / Containers

Panels have a white surface, a one-pixel boundary and `panel` corners. Header and footer dividers structure each record; body padding is normally (20px 21px), with compact and mobile alternatives. Read-only values align labels left and emphasized values right; currency uses tabular numerals and does not wrap. Repeated rows and table dividers establish density without extra decorative card layers.

### Notices, dialogs and task cards

Notices combine an inline line icon, semantic fill, explicit heading and explanatory text. Dialogs separate heading, body and confirmation actions; their maximum width is (580px) within a viewport allowance of (32px). Task cards use white surfaces inside pale board lanes, a thin green boundary, `control` corners and a (14px) inset. Their compact action size is an observed review-prototype exception described under Buttons.

## Do's and Don'ts

### Do:

- **Do** use the documented teal, neutral and semantic state roles consistently across the Phase 3 screens.
- **Do** preserve persistent labels, visible keyboard focus and text alongside status color.
- **Do** keep amounts aligned with tabular numerals and contain wide tables and board lanes within scrolling regions.
- **Do** use the implemented responsive breakpoints and distinguish them from capture viewport sizes.
- **Do** treat this visual system as a selected recommendation subject to Phase 3 review.

### Don't:

- **Don't** describe the root text size as the size of all interface copy or promote compact control exceptions into universal target guidance.
- **Don't** add panel shadows to ordinary workspace containers; the implemented shadows belong to overlays.
- **Don't** let filenames or wide records force the full page beyond the viewport.
- **Don't** present synthetic avatars, demonstration data or simulated transaction states as real user evidence.
- **Don't** turn this mockup's page compositions or provisional visual choices into durable product policies.
