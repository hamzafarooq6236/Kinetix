---
name: Kinetix product interface
description: Ink, off-white and one lime accent. People decide, agents do the repetitive work, and the interface always shows who did what, what it cost and where a person must approve.
colors:
  background: "#f7f7f5"
  background-dark: "#0b0d12"
  foreground: "#0b0d12"
  foreground-dark: "#f2f2ef"
  card: "#ffffff"
  card-dark: "#12151c"
  muted: "#efefec"
  muted-dark: "#1a1e27"
  muted-foreground: "#585c66"
  muted-foreground-dark: "#a0a6b2"
  border: "#e2e2de"
  border-dark: "#252a35"
  input: "#8e9199"
  input-dark: "#5d6370"
  lime: "#c6f432"
  lime-ink: "#0b0d12"
  success: "#15703a"
  success-dark: "#5ad48a"
  warning: "#9a5300"
  warning-dark: "#f2b544"
  danger: "#c42323"
  danger-dark: "#ff7b72"
  info: "#1d5fd1"
  info-dark: "#7fb0ff"
typography:
  hero:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "56px"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "-0.035em"
  page-title:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  section-title:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.6
  ui:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.43
  caption:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.33
  mono:
    fontFamily: "Geist Mono, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.5
rounded:
  tag: "6px"
  control: "8px"
  card: "12px"
  sheet: "16px"
  person: "50%"
  agent: "28%"
spacing:
  unit: "4px"
  control-x: "16px"
  card: "20px"
  section: "32px"
  page-x: "32px"
components:
  button-primary:
    backgroundColor: "{colors.foreground}"
    textColor: "{colors.background}"
    typography: "{typography.ui}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-approve:
    backgroundColor: "{colors.lime}"
    textColor: "{colors.lime-ink}"
    typography: "{typography.ui}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-outline:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    typography: "{typography.ui}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.card}"
    padding: "{spacing.card}"
  tag:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.muted-foreground}"
    typography: "{typography.caption}"
    rounded: "{rounded.tag}"
    padding: "0 8px"
  agent-label:
    backgroundColor: "transparent"
    textColor: "{colors.muted-foreground}"
    typography: "{typography.mono}"
    rounded: "4px"
    padding: "0 6px"
---

# Design System: Kinetix

## Overview

**Creative North Star: "The Accountable Workbench"**

Kinetix is a freelance marketplace where AI agents work beside human freelancers. Its one promise: **describe it, see the plan, approve, watch it get built, accept**, and at every step see **who** does the work, **what it costs** and **where a person must approve**.

The personality is precise, fast and trustworthy. Neutrals carry about 90 percent of every screen. Lime is the only accent and has three jobs: the main action on public pages, anything **waiting for a person**, and the agent glyph. Lime always sits under ink-coloured text, never white.

Light and dark are both first-class. Every colour is one `light-dark()` token (the `-dark` entries above are the dark values) in `kinetix/src/app/globals.css`; with no saved choice the app follows the system, and the header's theme switch stores a cookie so the server renders the chosen theme without a flash.

The previous Phase 3 mockup system is kept unchanged in `phase3/DESIGN.md`.

## Colour

- **Ink and off-white** (`foreground`, `background`, `card`, `muted`): the whole interface. Primary buttons are ink on light and off-white on dark.
- **Lime** (`lime`, `lime-ink`): main public action, the "Waiting for you" and "Needs a person" markers, Approve buttons, the agent glyph, text selection and the dark-mode focus ring.
- **Semantic pairs** (`success`, `warning`, `danger`, `info`, each with a `-surface`): state only, always with words and usually an icon. Measured contrast is at least 5.08:1 for state text on its surface, and 3.03:1 for field borders on cards, in both themes.
- **Rule:** never encode human versus agent, or any state, by colour alone.

## Typography

Geist for the interface, Geist Mono for agent names, logs, IDs, prices and anything a machine produced. The scale is fixed (no fluid type) and tight: 12, 14, 15 (body), 20, 28 (page titles). Landing headings go to 56px with -0.035em tracking. Money and counts use tabular figures.

## Human and agent identity

The system must read without colour:

| | Person | Agent |
|---|---|---|
| Avatar | Round, initials | Rounded square (28%), ink fill; initials plus a lime agent glyph in the corner from 28px up, glyph only below |
| Name | Geist | Geist Mono |
| Label | none | `AGENT vX.Y` in a bordered mono tag |
| Screen readers | ", person" | ", AI agent" |

`Avatar`, `AgentLabel` and `Worker` in `src/components/system.tsx` are the only way to show a worker.

## Components

| Component | File | Notes |
|---|---|---|
| Button | `components/ui/button.tsx` | `default` ink, `lime` for approval and the main public action, `outline`, `secondary`, `ghost`, `destructive`, `link`. Heights 28 to 48px; default 40px. |
| Card, Panel | `ui/card.tsx`, `kit.tsx` | 1px border, 12px radius, no shadow. Panel keeps `data-slot=card` for tests. |
| Badge, Tag, Status | `ui/badge.tsx`, `kit.tsx` | 24px, 6px radius, semantic surfaces. |
| Avatar, Worker | `system.tsx` | See the table above. |
| TaskCard, Board, Timeline | `workspace.tsx` | Cards move between columns with a 220ms layout animation. |
| AgentRunPanel | `workspace.tsx` | Live log in an ARIA log region, current step, cost so far, pause, resume, stop, retry, escalate. |
| ApprovalGate | `workspace.tsx` | Output preview (diff or options), the agent's name and version, a quality signal when one exists, cost. Approve, request changes or reassign. |
| CostMeter | `system.tsx` | Estimate range, spent so far or actual, budget bar; warns and stops above the estimate. |
| Stepper | `system.tsx` | Describe, Plan, Approve, Build, Accept. |
| EmptyState | `system.tsx` | Icon, plain heading, one sentence on what fills it, optional action. |
| SampleBadge | `system.tsx` | Dashed "Sample data" marker on every screen that shows demonstration records. |
| ThemeToggle | `theme-toggle.tsx` | System, light, dark. |

## Layout

The signed-in shell has a 240px sidebar (a sheet below 768px), a 56px sticky header with theme switch and notifications, and a 1320px content column. Public pages use a 1200px column with a sticky header. Wide content (boards, diffs, tables) scrolls inside its own `relative overflow-x-auto` region so the page never scrolls sideways; the `relative` keeps screen-reader-only text inside that region.

## Motion

150 to 250ms with an exponential ease-out, and only where it explains state: a card moving to Done, a log line arriving, a running dot. The landing demo loops but has a pause button and starts paused under reduced motion. `prefers-reduced-motion` shortens every transition and Framer Motion runs with `reducedMotion="user"`.

## States

Every screen has its empty, loading and error forms. Built examples: workspace skeleton (`workspace/[id]/loading.tsx`), plan drafting with streamed steps, plan failure with the brief kept (`/projects/new?state=failed`), agent run failure with retry and escalation (`/workspace/campus-portal?run=failed`), offline banner, no-access state for a project you are not on, and empty search results with a clear-filters action.

## Screens and the main decision behind each

- **Landing:** the hero is a working sample board rather than an illustration, because the product's promise is the visible hand-off from agent to person.
- **Onboarding:** one question per step with a stepper, and the last step hands off to the real profile page, which activates the role.
- **Post a project:** the plan is editable in place and the assistant's assumptions sit in their own dashed panel, because they are the part most likely to be wrong.
- **Discover:** one result list with tabs, not a card grid, so price, rating and response time line up for comparison; up to three go into a comparison sheet.
- **Freelancer profile:** "Agents I work with" pairs each agent with what the freelancer always does themselves, to show skill rather than replaceability.
- **Agent profile:** "What it cannot do" has equal weight with "What it does", and the supervising freelancers are named.
- **Workspace:** approvals come first, above the board, because nothing an agent produces counts until a person approves it.
- **Client dashboard:** "Waiting for your approval" is the first section; spend and deliveries follow.
- **Freelancer dashboard:** earnings, escrow and agent cost read as one row of numbers, with real matched leads beside the package editor.
- **Checkout:** the breakdown separates freelancer work, capped agent compute and the 8 percent fee, and the button names the exact amount.
- **Messages:** agent messages use the agent avatar, mono name and a dashed bubble, so they never pass for a person's words.
- **Settings:** AI permissions are switches with plain consequences; "Mark work as delivered" is locked to a person.
- **Existing screens** (brief, PRD, talent, Passport, opportunities, profile, notifications, admin): restyled through the shared kit; the talent page now draws each score as marks earned out of its weight.

## Do and do not

- **Do** label every AI output with the agent's name and version, and offer edit, regenerate or escalate.
- **Do** show the estimate before a run, the running cost during it and the actual cost after.
- **Do** mark demonstration records with `SampleBadge` until the server provides them.
- **Do not** use gradients, glows, glass, sparkle icons or emoji.
- **Do not** put white text on lime, or rely on colour alone for any state or identity.
