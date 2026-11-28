# DroneDesktop — project notes
> History: `.agents/NOTES_ARCHIVE.md`. Keep this file under ~100 lines; move finished work to the top of the archive.

## Status
2026-11-28 — Layout decided: A · Tabs (Navigation and home screen layout closed). Map at `docs/wayfinder/logbook-v1/map.md`; no app code yet.
## Current goal
Reach an approved v1 spec (the map's destination) for a personal, phone-first, offline PWA drone logbook: flights, batteries, aircraft & gear, preflight checklists, with a new layout and look.
## Active decisions
- Single user (FPV/camera pilot), flying recreationally (default, minimal fields) and under Part 107 (per-day compliance details); phone first, desktop adapts.
- Stays a PWA; data on device with export/backup file. No cloud sync or accounts in v1.
- Nov 6 spec/wireframe is reference only (rejected look and structure); stack and design are reopened on the map.
- Phone layout: five tabs (Today, Flights, Fly, Packs, More); opens on Fly while a session runs; the checklist is reached from Fly.
- Tracker: local markdown (`docs/agents/issue-tracker.md`).
## Gotchas
- iOS Safari can evict IndexedDB if unpersisted; request `navigator.storage.persist()`.
## Next steps
- Work the map's frontier with `/wayfinder docs/wayfinder/logbook-v1/map.md`, one ticket per session: Visual direction prototypes (round 2, on the Tabs layout, with the palette reference in the ticket; start by asking what did or didn't work in round 1), Stack choice, Desktop layout adaptation.
- Layout prototype: `prototypes/navigation-layout/` (variant A won). Not yet committed; the repo has no commits, so capture both prototypes on a throwaway branch when you commit.
