# DroneDesktop — project notes
> History: `.agents/NOTES_ARCHIVE.md`. Keep this file under ~100 lines; move finished work to the top of the archive.

## Status
2026-11-28 — Checklist, maintenance and session end decided (tickets 10, 11, 14 closed); 9 tickets open (12, 13, 15–20). Map at `docs/wayfinder/logbook-v1/map.md`; no app code yet.
## Current goal
Reach an approved v1 spec (the map's destination) for a personal, phone-first, offline PWA drone logbook: flights, batteries, aircraft & gear, preflight checklists, with a new layout and look.
## Active decisions
- Single user (FPV/camera pilot), flying recreationally (default, minimal fields) and under Part 107 (per-day compliance details); phone first, desktop adapts.
- Stays a PWA; data on device with export/backup file. No cloud sync or accounts in v1.
- Nov 6 spec/wireframe is reference only (rejected look and structure); stack and design are reopened on the map.
- Phone layout: five tabs (Today, Flights, Fly, Packs, More); opens on Fly while a session runs; the checklist is reached from Fly.
- Look: Sunset bands, 70s retro in the user's palette on Wheatfield, Fraunces titles + Barlow Semi Condensed body, striped sunset arch around the flight timer (details in ticket 03).
- Desktop (tablet width and up): top bar with Fly pill, running flight as a band, Today as a board of panels (ticket 08).
- Stack: new-pwa template (Vite + TS, vite-plugin-pwa, GitHub Pages), Preact + signals, plain CSS tokens + CSS Modules, Dexie only inside a logbook data module, hash routes, Vitest + Testing Library + Playwright (ticket 06, ADRs in `docs/adr/`).
- Backup: versioned JSON in `drone-logbook-YYYY-MM-DD.txt`, restore replaces all (summary + safety copy), flights CSV export, Backup page under More, quiet 7-day nudge on Today (ticket 09).
- Checklist: one per flight mode, run once per session on first Start, "Start anyway" always offered (ticket 10).
- Maintenance: dated entries (Repair, Part swap, Firmware, Inspection, Other), no costs; Inspection due after 25 flights (ticket 11).
- Session end: End tap, a new spot, or a stale close (3h idle / new day); summary on Fly, then in Flights (ticket 14).
- Tracker: local markdown (`docs/agents/issue-tracker.md`).
## Gotchas
- iOS Safari can evict IndexedDB if unpersisted; request `navigator.storage.persist()`.
## Next steps
- Work the map's frontier with `/wayfinder docs/wayfinder/logbook-v1/map.md`, one ticket per session. Frontier: 12, 13, 16, 17, 18 (night theme prototype), 19, 20; 15 waits on 12 and 13. Remaining fog: assembling the v1 spec.
- Prototypes: `prototypes/navigation-layout/` (A Tabs won), `prototypes/visual-direction/` (round 1, none won), `prototypes/visual-direction-r2/` (A Sunset bands won), `prototypes/desktop-layout/` (C Top bar + board won). Capture them on a throwaway branch, out of main, when committing.
