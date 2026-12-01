---
title: Sheets and dialogs animate in and out
labels: [wayfinder:build]
status: closed
assignee: claude
blocked_by: [01]
---

**What to build:** every bottom sheet and the Papers card slide up (phone) or fade and scale in (from 640 px) with a fading backdrop, and play the reverse when closed by Escape, a tap outside or their own Close/Cancel buttons, including on iOS Safari. Spec section 1.

- [x] Entry via `@starting-style`; exit via `allow-discrete` on `display` and `overlay`, written as a separate `transition-behavior` declaration.
- [x] A `closeSheet(dialog)` helper sets `data-closing`, waits for running animations (capped at 300 ms), then closes; the `cancel` event and outside taps route through it.
- [x] Testing Library test: `data-closing` is set before close; Escape goes through the helper; the dialog ends closed and `onClose` fires once.
- [x] No horizontal overflow at 375 px while a sheet is mid-slide.
- [x] `npm run check` and `npm run test:e2e` green.

## Resolution

- `src/styles/dialogs.css` (imported in `main.tsx` after `base.css`) styles every `<dialog>` by element selector: closed state holds exit values, `:is(dialog[open]):where(:not([data-closing]))` the resting values, flat `@starting-style` the entry (flat, no nesting, so the minifier keeps it). Phone: solid sheet slides `translateY(100%)`; from 640 px fade + `scale(0.96)`; backdrop fades; transforms only under `no-preference`, `--dur-move`, `--ease-out` in / `--ease-in` out.
- `src/app/field/close-sheet.ts`: `closeSheet(dialog)` closes at once where `overlay` + discrete `display` transitions work (Chromium); otherwise sets `data-closing`, awaits the subtree's animations (cap 300 ms), bails if `data-closing` was removed, closes, then clears the attribute. Under reduced motion the fallback closes at once. A second call while closing returns the same promise.
- `Sheet` routes `cancel` (Escape, preventDefault), outside taps and a new `SheetCloseButton` (context `useSheetClose()`) through it; `onClose` runs once from the dialog's `close` event. All Sheet Cancel / Back / Close / Keep flying buttons now use `SheetCloseButton`. `PapersCard` uses the helper for Close and Escape. Save paths still unmount at once (spec allows it).
- Tests: `src/app/field/close-sheet.test.tsx` (6). Playwright runs with `reducedMotion: 'reduce'`; `e2e/motion.spec.ts` keeps motion on for a sheet (Escape and Keep flying) and the Papers card, with overflow checks mid-slide. 409 unit, 49 e2e green.
- Not verified: the `data-closing` path in a real iOS Safari / Firefox (no WebKit/Firefox Playwright browsers installed); unit-tested in jsdom only.
