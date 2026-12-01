# DroneDesktop — project notes
> History: `.agents/NOTES_ARCHIVE.md`. Keep this file under ~100 lines; move finished work to the top of the archive.

## Status
2026-11-30 — Tickets 01–07, 14 and 18 merged on main (schema v6); `npm run check` (226 tests) and `npm run test:e2e` (24) green. Ticket 08 building in a worktree subagent. Nothing pushed or deployed.
## Current goal
Build v1 of the personal, phone-first, offline PWA drone logbook ticket by ticket, up to the MVP below.
## Active decisions
- The spec is the source of truth; each decision's reasoning is in the wayfinder ticket it cites (`docs/wayfinder/logbook-v1/`). Terms: `GLOSSARY.md`. Architecture: `docs/adr/` (Dexie only inside the logbook data module; Preact + signals).
- Stack: new-pwa template (Vite + TS, vite-plugin-pwa, GitHub Pages), plain CSS tokens + CSS Modules, hash routes.
- Test seams: the logbook data module (most tests, fake-indexeddb + injected clock), Testing Library for key sheets, Playwright e2e at phone width.
- Nothing ever blocks flying: warnings are quiet marks and lines; no notifications.
- Build tickets: local markdown beside the spec, frontmatter `status`, `assignee`, `blocked_by`; frontier = open, unassigned, all blockers closed. Implement each with `implement`, one ticket per subagent (`model: "sonnet"`).
- Backup must cover every record type: ticket 14 adds a coverage test, so later tickets extend backup when they add records.
## Gotchas
- iOS Safari can evict IndexedDB if unpersisted; the installed app requests `navigator.storage.persist()` at launch (`src/main.tsx`).
- Stop any `vite preview` (e.g. the browser pane's `app-preview`) before `npm run test:e2e`: Vite 8's command lock refuses a second preview server.
- The built-in browser pane can't register service workers; offline and install checks run in Playwright.
## Next steps
- MVP (user asked 2026-11-30 to build without input until an MVP): tickets 01–08, 14 and 18, ending with a green production build, unit tests and the Playwright field loop. Ticket branches get merged into main as they finish; nothing pushed or deployed.
- Left for MVP: merge 08 (schema v7 if it needs one; it extends backup itself), then the final Definition-of-done pass. Order and blockers in `docs/specs/logbook-v1/`.
- Backup: a new table goes in BACKUP_TABLES (`src/logbook/backup.ts`) plus a fixture row in `backup.test.ts`; new fields go in the existing fixture rows. The coverage test only catches tables.
- Prototypes: `prototypes/navigation-layout/` (A Tabs won), `prototypes/visual-direction/` (round 1, none won), `prototypes/visual-direction-r2/` (A Sunset bands won), `prototypes/desktop-layout/` (C Top bar + board won), `prototypes/night-theme/` (Ember won). Still on main; moving them to a throwaway branch is the user's call.
