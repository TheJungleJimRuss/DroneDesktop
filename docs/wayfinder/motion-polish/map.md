---
title: Motion and polish
labels: [wayfinder:map]
---

## Destination

Quiet, quick motion across the logbook, built from the approved spec `docs/specs/motion-polish.md` (approved by the user 2026-12-01).

## Notes

- Tracker: local markdown, see `docs/agents/issue-tracker.md`.
- 01 gates everything; 02, 03 and 04 can follow in any order; 05 waits for 03 and 04.

## Decisions so far

- 01 (closed): motion tokens `--dur-press/quick/move` and `--ease-out/in` in `:root` of `tokens.css`; reduced motion in `base.css` caps transitions/animations at 100ms, one iteration, and turns view-transition animations off. Write movement only under `prefers-reduced-motion: no-preference`.
- 02 (closed): every `<dialog>` animates from `src/styles/dialogs.css` (element selectors, flat `@starting-style`); close sheets with `closeSheet()` (`src/app/field/close-sheet.ts`) or, inside a `Sheet`, `SheetCloseButton` / `useSheetClose()`, never `dialog.close()` or a bare `onClose`. Playwright runs with `reducedMotion: 'reduce'`; `e2e/motion.spec.ts` is the motion-on check (ticket 03 can add its tab-change check there).
- 03 (closed): the router wraps route changes in `startViewTransition` with type `forward` / `back` / `tab` (`directionOf` in `router.ts`), except at startup, without the API and under reduced motion (instant). Global view-transition CSS lives in `src/styles/transitions.css`. Named parts: `tabbar`, `running-band` (still), `tab-pill` (a decorative span on the current non-Fly tab, slides), and per-tab `tab-icon-*` / `tab-label-*` (class `tab-part`) so the pill passes behind them. After a `back` change focus goes to `main h1`. Ticket 05's band slide must keep the `running-band` name on one element.
- 04 (closed): press feedback is one `:where(button, a, …)` rule in `base.css`: colour fades always; `scale` (the property, so it composes with any `transform`) and `outline-offset` under `no-preference`; `:active` sets `scale: 0.97` on enabled buttons and links with a class. A module that sets its own `transition` restates that list (Packs `.chip`). Hover tints only under `(hover: hover)` from tokens `--button-primary-hover-bg` / `--row-hover-bg` (`color-mix` of theme tokens; `tokens.test.ts` resolves `color-mix` and checks them). Preflight ticks are drawn (input box plus SVG tick). Ticket 05: if Start and Stop are one `<button>` element, the global rule already fades its colours over `--dur-quick`; check before adding another transition.
- 05 (closed): Start and Stop are separate buttons, so Stop carries `data-from-start` only when it replaces Start in the same `FlySession` and `@starting-style` crossfades it from the `--start-*` colours. The band's entry is `@starting-style` under `:root:not(:active-view-transition)`, so route changes keep ticket 03's fade alone; its exit uses `useLeaving()` (`src/app/field/use-leaving.ts`) to stay mounted with `data-leaving` until its transition ends (300 ms cap). Recording dot `.recDot` (2 s opacity pulse, `no-preference` only); timer elements never animate. Summary lines carry `--i` inline; CSS staggers 40 ms × `min(--i, 6)`.
