---
title: Screen and tab transitions
labels: [wayfinder:build]
status: closed
assignee: claude
blocked_by: [01]
---

**What to build:** route changes animate with the View Transitions API: a crossfade between tabs, a short slide into a detail page and back, the active tab pill sliding to the new tab, while the tab bar and running band stay still. Browsers without the API change instantly, as now. Spec section 2.

- [x] Route changes are wrapped in `startViewTransition` with `forward`/`back` types from path depth; the update callback waits for Preact to render.
- [x] The tab bar, the running band and the active tab pill have their own view-transition names; exactly one element carries each name at a time.
- [x] After a back-link transition finishes, focus goes to the screen heading.
- [x] Router unit tests still pass, plus a test that the route still updates when `startViewTransition` is missing.
- [x] `npm run check` and `npm run test:e2e` green.

## Resolution

Built 2026-12-01.
- `src/app/router.ts`: `directionOf(from, to)` (pure, exported) gives `forward` / `back` / `tab` (another tab, or a sibling at the same depth). After the first sync, a real route change goes through `startViewTransition({ update, types: [direction] })`; the update sets the route and waits one task (`setTimeout 0`) so Preact has rendered the new screen into the "new" snapshot. If the options form throws (older Safari) it falls back to the callback form. `transition.ready` rejections (skipped transitions) are swallowed so nothing is logged. Without the API, **or under `prefers-reduced-motion: reduce`**, the route changes at once as before: base.css turns the animations off anyway, and a transition would only delay the screen a frame (that delay broke a reduced-motion e2e that checks the screen straight after a hash change). previousHash / `returnTo` are unchanged; the router tracks the latest target so rapid changes compare against it, not the not-yet-rendered route.
- Focus: after a `back` change (once `transition.finished` resolves, or a task later without a transition) focus goes to `main h1` (given `tabindex="-1"`, `preventScroll`). Focus still on a live element outside `main` (tab bar, running band) stays. The existing `:focus-visible` ring rule means no ring after a tap.
- `src/styles/transitions.css` (imported after dialogs.css): root crossfade at `--dur-quick`; under `no-preference`, `forward` slides the new page in 24px from the right (`--dur-move`, `--ease-out`) while the old fades (`--ease-in`), `back` mirrors it. `tabbar` and `running-band` don't animate (the band fades with `--dur-quick` when only one side has it, i.e. to or from Fly).
- Tab pill: the active highlight is now a decorative `<span class=pill>` (`view-transition-name: tab-pill`) inside the current tab's `.icon` on the phone, and filling the whole tab in the ≥640px top bar (`.icon` is `display: contents` there). Fly has no pill (its own button in both layouts). The pill group is drawn above the tab bar's picture, so each tab's icon and label carry their own names (`tab-icon-<tab>`, `tab-label-<tab>`, class `tab-part`, inline styles in TabBar.tsx); Fly's whole raised button is its icon part. The pill therefore slides behind icons, labels and the Fly button (checked in mid-transition screenshots at 375 and 768px).
- Tests: `src/app/router-transitions.test.ts` (direction, no API, first sync, types for forward/back/tab, unchanged route, Safari fallback, reduced motion, focus after back with and without the API). `e2e/motion.spec.ts`: at 375 and 768px with motion on, a tab change and a drill-down and back land on the right screen, the new screen is in the new snapshot, focus lands on the heading, and `root` / `tabbar` / `tab-pill` are each carried by exactly one element (none on Fly).
