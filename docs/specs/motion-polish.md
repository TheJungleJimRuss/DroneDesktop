# Spec: motion and polish

Status: draft, awaiting approval (2026-12-01)

## Goal
Add quiet, quick motion to the logbook so that sheets, screens and state changes read as continuous instead of
snapping, without ever slowing down flying. Settled with the user: **quiet and quick** character; scope covers sheets
and dialogs, screen and tab changes, press and state feedback, and the running flight.

## Rules
- **Nothing waits on motion.** No animation is longer than 260 ms. Taps act at once, and a view transition never
  delays a data write.
- **Motion tokens** in `src/styles/tokens.css` (theme-independent, so they're in `:root` only):
  `--dur-press: 100ms`, `--dur-quick: 160ms` (state changes, crossfades), `--dur-move: 240ms` (sheets, slides),
  `--ease-out: cubic-bezier(0.2, 0.8, 0.2, 1)` (entering), `--ease-in: cubic-bezier(0.4, 0, 1, 1)` (leaving).
  Components use only these tokens, never raw durations.
- **Animate only `transform` and `opacity`** (plus colour on chips and buttons). Never animate layout properties.
- **Reduced motion** replaces the blanket `* { transition: none !important }` in `base.css`: under
  `prefers-reduced-motion: reduce`, movement (translate, scale) is dropped and a fade of at most 100 ms remains, so
  state changes are still visible. All transforms are written inside `@media (prefers-reduced-motion: no-preference)`.
- No new dependencies and no animation library: CSS transitions, `@starting-style` and the View Transitions API.
  Every one of these is progressive: a browser without support shows today's instant behaviour.

## 1. Sheets and dialogs
- One shared stylesheet for every `<dialog>` (Field sheet, Papers card and the other sheets that reuse `Sheet`).
- **Phone (< 640 px):** the sheet slides up from the bottom (`translateY(100%)` to `0`, `--dur-move`, `--ease-out`)
  and the backdrop fades in. Closing reverses it with `--ease-in`.
- **From 640 px (centred dialog):** fade plus scale from 0.96.
- Entry uses `@starting-style`. Exit uses `transition-behavior: allow-discrete` with `display` and `overlay`.
  iOS Safari and Firefox can't animate a top-layer exit, so a small `closeSheet(dialog)` helper sets `data-closing`,
  waits for the running animations (capped at 300 ms), then calls `close()`. Escape (`cancel` event), a tap outside,
  and the sheet's own Close and Cancel buttons all go through it.
- Paths that close a sheet by unmounting it after a save (e.g. Stop then save) may close instantly. That's
  acceptable: the next screen is the feedback.

## 2. Screen and tab changes
- The router wraps each route change in `document.startViewTransition` and waits for Preact to render inside the
  update callback. Without the API, the route changes at once, as today.
- **Tab to tab:** a 160 ms crossfade of the page content.
- **Into a detail page** (`#/packs` to `#/packs/3`, more path segments): the new page slides in 24 px from the right
  and fades; going back reverses it. Directions are passed as view-transition `types` (`forward` / `back`).
- The tab bar and the running band carry their own `view-transition-name`, so they stay still while content changes.
- The active tab's highlight pill gets `view-transition-name: tab-pill`, so it **slides** to the new tab instead of
  jumping (phone and top bar).
- Focus is unchanged: tab links persist through the transition. Back links focus the screen heading after the
  transition finishes, as the guidance requires for drill-down.

## 3. Press and state feedback
- Buttons, tabs and list rows: `:active` scales to 0.97 (`--dur-press`). Hover tints only under `@media (hover: hover)`.
- Charge-state chips (Charged / Used / Storage) transition colour when the state changes.
- Checklist ticks: the check mark scales in from 0.6 with a fade.
- The update banner slides up from the bottom (`@starting-style`).
- The focus ring appears with a short outline-offset transition instead of popping in.
- Number displays (timer, stats, counts) use `font-variant-numeric: tabular-nums`, so digits don't shift as they tick.

## 4. Running flight
- Start to Stop: the button crossfades colour (orange-yellow to wine) instead of swapping instantly.
- The running band on other tabs slides down into place when a flight starts and up away when it stops.
- A small recording dot beside the timer pulses slowly (opacity, 2 s cycle). The timer digits themselves never
  animate, so they stay readable. Under reduced motion the dot is steady.
- Session summary: its lines fade up in sequence (40 ms stagger, at most 6 lines staggered).

## Out of scope
Spring physics, swipe-to-dismiss gestures, page-wide parallax or scroll effects, new illustrations, copy changes.

## Verification
- A Testing Library test for `closeSheet`: sets `data-closing`, then closes; `cancel` (Escape) goes through it;
  with reduced motion it closes straight away.
- `npm run check` and `npm run test:e2e` green. Playwright runs with `reducedMotion: 'reduce'` so the suites stay
  fast and stable, plus one e2e check with motion on that a sheet opens and closes and a tab change lands.
- Definition of done on a `npm run preview` build with `web-runtime-verification`: 375 / 768 / 1440 px, no
  horizontal overflow (a sliding sheet must not create one), zero console errors, Day and Night themes.
- Accessibility Auditor pass on reduced-motion behaviour and focus after transitions.

## Build order (one ticket per section, each shippable alone)
1. Motion tokens + reduced-motion rewrite in `base.css`.
2. Sheets and dialogs (`closeSheet` helper, shared styles, test).
3. Screen transitions (router, tab pill, persistent bar and band).
4. Press and state feedback.
5. Running flight.
