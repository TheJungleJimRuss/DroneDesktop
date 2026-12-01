---
title: Press and state feedback
labels: [wayfinder:build]
status: closed
assignee: claude
blocked_by: [01]
---

**What to build:** taps and state changes feel responsive: buttons, tabs and rows press in, hover tints on pointer devices, charge-state chips change colour smoothly, checklist ticks scale in, the update banner slides up, the focus ring eases in, and changing numbers use tabular figures. Spec section 3.

- [x] Press scale and hover tints use the motion tokens; hover only under `(hover: hover)`.
- [x] Charge chip colour, check-tick and update-banner motion as specced; nothing animates layout properties.
- [x] Timer, stats and counts use tabular numerals.
- [x] `npm run check` and `npm run test:e2e` green.

## Resolution

- **Press and focus** (`src/styles/base.css`): one zero-specificity rule, `:where(button, a, input, select, textarea, summary)`, fades `color` / `background-color` over `--dur-quick`; under `no-preference` it adds `outline-offset` (`--dur-press`, the ring eases out from the control while its colour stays instant) and `scale` (`--dur-press`). Buttons that aren't disabled (or `aria-disabled`) and links with a class (tabs, rows, link buttons; plain inline text links have none) press to `scale: 0.97` on `:active`. The `scale` property composes with existing transforms (tab bar, BackLink's nudge), so nothing is clobbered. A module that sets its own `transition` must restate the list (Packs `.chip` does).
- **Hover tints**, each under `@media (hover: hover)`: two new tokens in `:root`, `--button-primary-hover-bg` (primary mixed 15% toward ink: more contrast in both themes) and `--row-hover-bg` (raised mixed 15% toward the selected-choice colour). `tokens.test.ts` now resolves `color-mix(in srgb, ...)` and checks the new pairings in Day and Night. Primary buttons in every module use the first; raised rows/cards (Flights cards and rows, filtered flights, Packs cards, Today packs/links, Put away line, Stats ranking, wide More panels) the second; flat list rows (More, Spots, Aircraft & gear) and non-current tabs take the title / active-tab colour. The Fly button has no hover tint.
- **Charge chips**: Packs `.chip` fades background and text colour over `--dur-quick`.
- **Preflight ticks** (`PreflightSheet.tsx`, `Field.module.css`): the checkbox is drawn (`appearance: none` input as the box, title colour when ticked) with an SVG tick over it that fades in, and under `no-preference` scales from 0.6. The checklists editor (`src/app/checklists/`) has no ticks, so nothing changed there.
- **Update banner**: fades in via `@starting-style`; under `no-preference` it also slides up `translate: 0 100%` (composes with its centring transform).
- **Tabular numerals** added to Packs counts, Today state counts, Maintenance totals and Stats' big number (the timers, Stats tables and flight times already had them).
- Checked: `npm run check` (437 tests), `npm run test:e2e` (51), and a throwaway motion-on Playwright run at 375 px in Day and Night (a held More row computes `scale: 0.97` with no overflow; ticked marks reach opacity 1 / scale 1, unticked stay 0 / 0.6; no console errors).
