# DroneDesktop — project notes
> History: `.agents/NOTES_ARCHIVE.md`. Keep this file under ~100 lines; move finished work to the top of the archive.

## Status
2026-11-30 — v1 spec approved (`docs/specs/logbook-v1.md`) and split into 18 build tickets (`docs/specs/logbook-v1/`); no app code yet.
## Current goal
Build v1 of the personal, phone-first, offline PWA drone logbook ticket by ticket, starting with 01 (app shell and data module skeleton).
## Active decisions
- The spec is the source of truth; each decision's reasoning is in the wayfinder ticket it cites (`docs/wayfinder/logbook-v1/`). Terms: `GLOSSARY.md`. Architecture: `docs/adr/` (Dexie only inside the logbook data module; Preact + signals).
- Stack: new-pwa template (Vite + TS, vite-plugin-pwa, GitHub Pages), plain CSS tokens + CSS Modules, hash routes.
- Test seams: the logbook data module (most tests, fake-indexeddb + injected clock), Testing Library for key sheets, Playwright e2e at phone width.
- Nothing ever blocks flying: warnings are quiet marks and lines; no notifications.
- Build tickets: local markdown beside the spec, frontmatter `status`, `assignee`, `blocked_by`; frontier = open, unassigned, all blockers closed. Implement each with `implement`, one ticket per subagent (`model: "sonnet"`).
- Backup must cover every record type: ticket 14 adds a coverage test, so later tickets extend backup when they add records.
## Gotchas
- iOS Safari can evict IndexedDB if unpersisted; request `navigator.storage.persist()`.
## Next steps
- Build ticket 01 (no blockers); after it, 02 and 18 open up. Order and blockers in `docs/specs/logbook-v1/`.
- Prototypes: `prototypes/navigation-layout/` (A Tabs won), `prototypes/visual-direction/` (round 1, none won), `prototypes/visual-direction-r2/` (A Sunset bands won), `prototypes/desktop-layout/` (C Top bar + board won), `prototypes/night-theme/` (Ember won). Still on main; moving them to a throwaway branch is the user's call.
