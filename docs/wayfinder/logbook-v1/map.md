---
title: Drone logbook v1
labels: [wayfinder:map]
---

## Destination

An approved v1 spec for DroneDesktop: a personal, phone-first, offline installable web app (PWA) logbook for a single FPV/camera pilot flying recreationally and under Part 107, covering flight logging, batteries, aircraft & gear, and preflight checklists, with a new layout and visual direction. Ready to hand to `to-tickets`; no code is written on this map.

## Notes

- Clean-slate restart (2026-11-20). The Nov 6 spec and wireframe (`~/.gemini/antigravity/brain/e216eb9b-.../`) are reference only, not decisions. It was rejected as too plain and generic, wrongly structured, hard to use in the field, and too dense.
- Settled at charting: same product idea; single user (me); phone first, desktop adapts; data stays on device with an export/backup file; stays a PWA.
- Grilling tickets: use `grilling` + `domain-modeling` and keep `GLOSSARY.md` current. Prototype tickets: use `prototype` and `frontend-design:frontend-design`, viewed at phone width.
- Tracker: local markdown, see `docs/agents/issue-tracker.md`.

## Decisions so far

- [Field session walkthrough](01-field-session-walkthrough.md): the core loop is a per-day setup (spot, plus a Recreational default or Part 107 details), then one-tap Start and a Stop with crash flag and note for each pack; Part 107 is now in scope.
- [PWA storage and backup facts](04-pwa-storage-and-backup-facts.md): IndexedDB in an installed PWA (exempt from Safari's 7-day cap, best odds for persist()), plus a manual backup file via Web Share / showSaveFilePicker / <a download> (.txt or .csv, since Chromium won't share .json) and restore via <input type=file>.
- [Part 107 and recreational record-keeping requirements](07-part-107-record-keeping.md): no flight log or weather record is legally required in either mode; carry and show TRUST or the Part 107 certificate plus registration, register per mode (one number for the recreational inventory, one per aircraft for Part 107), comply with Remote ID, hold LAANC for controlled airspace, and report Part 107 accidents (injury, or over $500 third-party damage) within 10 days; weather can be quick picks.
- [Core terms: flight, session, cycle, charge state](02-core-terms.md): flight is one Start to Stop; session is one spot and one mode; packs are Charged, Used, Storage or Retired, and Stop sets Used; a cycle is one recharge; terms are in GLOSSARY.md.
- [Navigation and home screen layout](05-navigation-and-home-layout.md): five bottom tabs (Today, Flights, a raised Fly button, Packs, More); the app opens on Fly while a session runs, the preflight checklist is reached from Fly, and a running flight shows as a Stop bar on every tab.
- [Visual direction prototypes](03-visual-direction-prototypes.md): A · Sunset bands, full 70s retro in the user's palette on Wheatfield, Fraunces titles over Barlow Semi Condensed body, pill buttons, and a striped sunset arch around the flight timer as the signature element.
- [Desktop layout adaptation](08-desktop-layout-adaptation.md): from tablet width up, the tabs become a top bar with Fly as a pill button at its right end, a running flight is a full-width band under it, and Today becomes a board of panels with Fly as the biggest; Flights is a table, Packs a board by charge state, More shows its pages side by side.
- [Stack choice](06-stack-choice.md): new-pwa template (Vite + TS, vite-plugin-pwa, GitHub Pages) with Preact + signals, plain CSS tokens and CSS Modules, Dexie used only inside a logbook data module, hash routes, updates held during a flight, and Vitest + Testing Library + Playwright; sync adapter removed.
- [Backup file format and restore flow](09-backup-format-and-restore.md): versioned JSON in `drone-logbook-YYYY-MM-DD.txt` holding everything set up; restore replaces all after a summary and one-tap safety copy, upgrades older formats and refuses newer; a flights CSV export; a Backup page under More with last-backup date and storage status, a quiet 7-day nudge on Today, and restore on the first-run empty state.

## Not yet specified

- Flights tab beyond the list: totals (airtime per aircraft, per mode), search, and how a missed Start or Stop is fixed by hand; sharpens once How a session ends and its summary is settled.
- Assembling the v1 spec itself once the frontier is clear (the destination).

## Out of scope

- Cloud sync and accounts: settled at charting, data stays on device for v1.
- Blackbox or DJI telemetry import, live hardware telemetry.
- Multi-pilot teams, clubs, sharing.
