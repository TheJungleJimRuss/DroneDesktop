# DroneDesktop — project notes
> History: `.agents/NOTES_ARCHIVE.md`. Keep this file under ~100 lines; move finished work to the top of the archive.

## Status
2026-11-30 — All wayfinder tickets closed; v1 spec drafted at `docs/specs/logbook-v1.md`, awaiting approval. Map at `docs/wayfinder/logbook-v1/map.md`; no app code yet.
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
- Weather check: one-tap picks (wind + Gusty, visibility, clouds, temp, precip); Part 107 at setup, skippable; Recreational optional and collapsed; nothing fetched, optional METAR link per spot (tickets 16, 19).
- After flying: a skippable Put away checklist on Fly and one quiet Today line; Used → Charged/Storage adds a cycle (ticket 15).
- Flights: sessions list, flat flights when the shared flight filter is on; Stats page under More; flights and sessions editable (merge/split), records only, no ripple to charge states (ticket 19).
- Papers & Remote ID: Papers page under More (pilot registration, TRUST, Part 107 cert); per-aircraft registration and Remote ID method (Standard / Module / FRIA only, RID module is gear); quiet marks at Start, expiry lines in needs attention, a Papers card on Fly; flights snapshot registration and RID (ticket 17).
- Night theme: one, Ember (wine-brown, amber ink, warm arch), token override, Day / Night by hand under More › Appearance (ticket 18; prototype `prototypes/night-theme/`, port 5177).
- Pack setup: app-assigned pack numbers for stickers (never reused), Add packs in bulk with optional cells and capacity and fits ticks (ticket 21).
- Tracker: local markdown (`docs/agents/issue-tracker.md`).
## Gotchas
- iOS Safari can evict IndexedDB if unpersisted; request `navigator.storage.persist()`.
## Next steps
- Get "Approved" on `docs/specs/logbook-v1.md` (check its three assumptions in Further Notes), then set its label to `ready-for-agent` and run `to-tickets`. Test seams: data module (most), Testing Library for key sheets, Playwright e2e.
- Prototypes: `prototypes/navigation-layout/` (A Tabs won), `prototypes/visual-direction/` (round 1, none won), `prototypes/visual-direction-r2/` (A Sunset bands won), `prototypes/desktop-layout/` (C Top bar + board won), `prototypes/night-theme/` (Ember won). Capture them on a throwaway branch, out of main, when committing.
