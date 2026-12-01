# DroneDesktop — project notes
> History: `.agents/NOTES_ARCHIVE.md`. Keep this file under ~100 lines; move finished work to the top of the archive.

## Status
2026-11-30 — Tickets 01, 18, 02, 03, 04, 05 and 14 merged on main; `npm run check` (205 tests) and `npm run test:e2e` (19) green. 06 and 07 being finished in their worktrees (`.claude/worktrees/agent-ac68…` and `agent-a7d2…`). Nothing pushed or deployed.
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
- 01, 18, 02, 03, 04 closed and merged. Ticket 14 must back up `packs`, `counters`, `spots`, `sessions` and the new flight fields. Schema numbers reserved for the parallel batch: 06 → v5, 07 → v6, 05 → v7 if needed, 14 → none (settings only). Merge 14 first, then extend backup when merging 05/06/07. Then 08. Project rules for the app live in `AGENTS.md`. Order and blockers in `docs/specs/logbook-v1/`.
- Prototypes: `prototypes/navigation-layout/` (A Tabs won), `prototypes/visual-direction/` (round 1, none won), `prototypes/visual-direction-r2/` (A Sunset bands won), `prototypes/desktop-layout/` (C Top bar + board won), `prototypes/night-theme/` (Ember won). Still on main; moving them to a throwaway branch is the user's call.
