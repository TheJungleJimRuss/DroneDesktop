# DroneDesktop — project notes
> History: `.agents/NOTES_ARCHIVE.md`. Keep this file under ~100 lines; move finished work to the top of the archive.

## Status
2026-11-30 — MVP done: tickets 01–08, 14 and 18 merged on main (schema v6); `npm run check` (243 tests) and `npm run test:e2e` (27) green; Definition of done checked. Pushed to github.com/TheJungleJimRuss/DroneDesktop (public) and live at https://thejunglejimruss.github.io/DroneDesktop/ (Pages source: GitHub Actions, `deploy.yml` only).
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
- Pages must stay on Source "GitHub Actions" with no second Pages workflow: GitHub's suggested Jekyll workflow deployed raw source over the build (removed in 9823b1f).
- `npm run test:e2e` leaves a `/DroneDesktop/`-based build in `dist/`; run `npm run build` before `app-preview` (served at `/`) or the page is blank (404 on the JS).
## Next steps
- MVP reached 2026-11-30 (archive has the details and 08's open a11y items). Deployed 2026-11-30. Waiting on the user: whether to continue with the remaining tickets (09–13, 15–17; order and blockers in `docs/specs/logbook-v1/`).
- Schema is v6; the next schema change is `version(7)`.
- Backup: a new table goes in BACKUP_TABLES (`src/logbook/backup.ts`) plus a fixture row in `backup.test.ts`; new fields go in the existing fixture rows. The coverage test only catches tables.
- Prototypes: `prototypes/navigation-layout/` (A Tabs won), `prototypes/visual-direction/` (round 1, none won), `prototypes/visual-direction-r2/` (A Sunset bands won), `prototypes/desktop-layout/` (C Top bar + board won), `prototypes/night-theme/` (Ember won). Still on main; moving them to a throwaway branch is the user's call.
