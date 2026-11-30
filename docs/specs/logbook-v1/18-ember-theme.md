---
title: Ember night theme
labels: [ready-for-agent]
status: closed
assignee: claude (ticket-18 session)
blocked_by: [01]
spec: ../logbook-v1.md
---

# 18: Ember night theme

**What to build:** A Day / Night choice under More › Appearance switches the app to the warm, low-blue Ember theme.

**Blocked by:** 01 (App shell and data module skeleton)

**Status:** ready-for-agent

**Spec user stories:** 108 (see [the v1 spec](../logbook-v1.md)).

- [x] Appearance under More offers Day / Night, default Day, saved in settings (and so in the backup); the system light/dark setting is ignored.
- [x] Night applies the Ember token override from the spec (background, ink, titles, arch bands without blues, timer digits, buttons, running band, charge-state colours); layout, type and shapes are unchanged.
- [x] Every text/background pair in both themes meets WCAG AA contrast, checked when the tokens are written.
- [x] Verified at phone width with screenshots of Fly (running flight), Today and Packs in both themes.

## Build notes (2026-11-30)

- `src/styles/tokens.css` carries the Night block under `:root[data-theme='night']`; `src/app/theme.ts` (`followTheme`) sets `data-theme` from settings before the first render and follows changes from other tabs or a restore. Appearance is a section on More (`src/app/screens/Appearance.tsx`).
- Tokens for the running flight (`--timer-*`, `--start-*`, `--stop-*`, `--running-*`) are defined in both themes and contrast-checked, ready for ticket 04. Day values come from prototypes/visual-direction-r2 (A).
- Two Night foregrounds differ from the prototype to reach AA: Charged chip text is Wheatfield `#F5ECD2` (prototype ink gave 3.9:1 on `#2A6E8A`) and Used chip text is `#0C0505` (prototype night gave 4.4:1 on `#C85604`). Backgrounds are the spec's.
- Ember outlines (`#7A4A35`) are 2.4–2.6:1 on the Night backgrounds; they're decorative borders (cards are also set apart by fill), so they aren't in the contrast list.
- Screenshots: Fly, Today, Packs and More at 375 px in both themes. Fly is still a placeholder: there is no running flight until ticket 04, which should screenshot its arch, timer, Start/Stop and running band in Night too.
