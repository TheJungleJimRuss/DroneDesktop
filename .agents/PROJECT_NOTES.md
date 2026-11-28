# DroneDesktop — project notes
> History: `.agents/NOTES_ARCHIVE.md`. Keep this file under ~100 lines; move finished work to the top of the archive.

## Status
2026-11-28 — Pack health, crash effect and aircraft setup decided (tickets 12, 13, 20 closed); 6 tickets open (15–19, 21). Map at `docs/wayfinder/logbook-v1/map.md`; no app code yet.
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
- Packs: no measurements; cycles, age, dated pack notes; Puffed/Damaged flags; Retire? hint at 150 cycles; quiet Today lines for Charged 3 days / Used 7 days, no notifications (ticket 12).
- Crash: a quiet Crash check on aircraft and pack, nothing blocked; Part 107 crash asks the reportable-accident question with a 10-day line on Today (ticket 13).
- Aircraft & gear setup: name, kind/category, note; packs list the aircraft they fit; first run asks for a first aircraft (ticket 20).
- Tracker: local markdown (`docs/agents/issue-tracker.md`).
## Gotchas
- iOS Safari can evict IndexedDB if unpersisted; request `navigator.storage.persist()`.
## Next steps
- Work the map's frontier with `/wayfinder docs/wayfinder/logbook-v1/map.md`, one ticket per session. Frontier: 15 (after-flying routine), 16, 17, 18 (night theme prototype), 19, 21 (pack setup); batches of three in side sessions. Remaining fog: assembling the v1 spec.
- Prototypes: `prototypes/navigation-layout/` (A Tabs won), `prototypes/visual-direction/` (round 1, none won), `prototypes/visual-direction-r2/` (A Sunset bands won), `prototypes/desktop-layout/` (C Top bar + board won). Capture them on a throwaway branch, out of main, when committing.
