---
title: Running flight motion
labels: [wayfinder:build]
status: closed
assignee: claude
blocked_by: [03, 04]
---

**What to build:** the running flight reads as alive without distracting: Start crossfades to Stop, the running band on other tabs slides in when a flight starts and away when it stops, a recording dot beside the timer pulses slowly (steady under reduced motion), and the session summary lines fade up in sequence. Spec section 4.

- [x] The timer digits never animate.
- [x] The band's slide doesn't fight the screen transition from ticket 03.
- [x] Summary stagger is 40 ms per line, capped at 6 lines.
- [x] `npm run check` and `npm run test:e2e` green.

## Resolution

- **Start to Stop** (`FlySession.tsx`, `Field.module.css`): Start (in `Ready`) and Stop (in `Running`) are different buttons in different sections, so the global colour fade can't run between them. `FlySession` notes when a flight appears while it is mounted (a ref of "was flying") and passes `fromStart` to `Running`, which puts `data-from-start` on Stop. `@starting-style` on `.stop[data-from-start]` starts it in Start's colours (`--start-bg/-fg/-base`) and it crossfades to `--stop-*` over `--dur-quick` (`color`, `background-color`, `box-shadow`; Stop now has Start's two shadow layers, so only colours change). Opening Fly on a running flight shows Stop in its own colours at once. `.stop`'s own `transition` restates base.css's list (`outline-offset`, `scale` under `no-preference`).
- **Running band** (`RunningBar.tsx`, `use-leaving.ts`, `App.tsx`): the band appears outside a screen change when a flight starts from Today's wide Fly panel (and at launch on a running flight); then `@starting-style` fades it in and, under `no-preference`, slides it down 16 px into place (`--dur-move`, `--ease-out`). The entry is written as `:root:not(:active-view-transition) .bar`, so during a route change the band gets no entry of its own and ticket 03's view-transition fade is the only motion (checked: no transitions on the band after a Fly to Today change). A flight can stop while the band shows (its own Stop button, or Stop on Today's Fly panel), so the exit is built: `useLeaving(flight)` keeps the last flight while `leaving`; the band gets `data-leaving` and `inert`, fades and slides up 16 px with `--ease-in`, then unmounts after its transitions finish (capped at 300 ms). Its Stop sheet isn't kept open while leaving. A stop seen on Fly (band not shown) clears at once. Direction is the spec's ("down into place, up away") at every width.
- **Recording dot** (`.recDot`): aria-hidden, beside the timer in the arch pill (absolutely placed in the pill's left padding, `--color-warn`, so the digits don't move and nothing crowds at 375 px, including the long `1:02:03` form) and in the band (inline before the time, `--color-sparkle`, decorative). Opacity pulse 1 to 0.3, 2 s, `ease-in-out`, infinite, only under `no-preference`: steady otherwise. 2 s and `ease-in-out` are spec values (a rhythm, not a state change), not tokens. The timer elements have no animation (e2e checks `animation-name: none`).
- **Session summary** (`SessionSummary.tsx`): each top-level line gets `--i` inline in order (heading, times, stats, then each block, a heading and its list sharing one, then Done). One-shot keyframes with `animation-fill-mode: both`, `--dur-move`, `--ease-out`: opacity, plus `translate: 0 6px` and `animation-delay: calc(min(var(--i, 0), 6) * 40ms)` under `no-preference` (40 ms is the spec's stagger). Under reduced motion the lines fade together (100 ms cap from base.css).
- **Tests**: `src/app/field/running-flight.test.tsx` (Stop marked only after Start; dot only while running and adds no timer text; band gets `data-leaving`/`inert` on stop then unmounts; summary `--i` order). `e2e/motion.spec.ts`: a motion-on check that the arch timer and band timer have no animation, both dots run `rec-pulse`, the band shows on Today and leaves after Stop with no overflow.
- Checked: `npm run check` (442 unit tests), `npm run test:e2e` (52), and a throwaway motion-on Playwright run at 375 px in Day and Night, freezing each motion mid-way: Stop's crossfade (background-color, box-shadow, color), the band's entry on a reload on Today (opacity, translate), none on a route change, its exit after Stop (opacity, translate), summary delays 0 / 40 / 80 / 120 / 120 / 160 / 160 / 200 ms; no overflow, no console errors.
