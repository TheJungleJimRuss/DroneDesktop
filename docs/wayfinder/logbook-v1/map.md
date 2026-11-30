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
- [How a session ends and its summary](14-session-end-and-summary.md): End on Fly, a session at another spot, or a stale close (3h idle or a new day) ends it; End stops a running flight first, stale close marks it Stop missed; same-day same-spot offers Resume; the summary (flights, airtime, packs and aircraft, crashes and notes) shows on Fly after End, then as the session's page in Flights with Part 107 details.
- [Maintenance log depth](11-maintenance-log-depth.md): an entry is a date, a kind (Repair, Part swap, Firmware, Inspection, Other), a note, an optional parts line and an optional link to one crashed flight; no cost or photos; every aircraft is quietly Inspection due on Today after 25 flights since its last Inspection; item pages show one timeline with totals; aircraft and gear can be Retired.
- [Preflight checklist design](10-preflight-checklist-design.md): one checklist per flight mode (8 Recreational, 12 Part 107 default items), run once per session; the first Start opens it with Start anyway always offered; the session keeps a preflight check snapshot with tick times, finishable from Fly until the session ends; Part 107 details stay separate; edited under More (add, rename, reorder, delete, reset).
- [What a crash does to an aircraft](13-crash-effect-on-aircraft.md): a crash puts a quiet Crash check on its aircraft and pack (counted if repeated, nothing blocked, a mark at Start), cleared by a linked maintenance entry or "Checked, it's fine" (aircraft) and "Looks fine" or Retired (pack); a Part 107 crash asks one Stop question and Yes makes a reportable accident with a 10-day "Report by" line on Today until Mark reported; needs attention lists reportable accidents, aircraft and pack crash checks, then Inspection due.
- [Pack health and charge-state reminders](12-pack-health-and-reminders.md): no measurements; packs show cycles, age and dated pack notes (Puffed, Damaged, OK again, Other; "Pack puffed" at Stop); a Puffed or Damaged pack is flagged (Start warns, suggestion skips it); a Retire? hint at flagged or 150 cycles ("Keep flying" adds 50); quiet Today lines per reason for packs Charged 3 days or Used 7 days, plus a badge in Packs; no notifications.
- [Aircraft and gear setup](20-aircraft-and-gear-setup.md): an aircraft is a name, a kind (FPV or Camera) and a note, gear a name, a category (Radio, Goggles, Charger, Camera, Other) and a note, no photos; More lists them grouped with Retired hidden; delete only without history, un-retire allowed; packs list the aircraft they fit, which drives Today's FPV / camera split and Start's least-recently-flown fitting pack; first run asks for a first aircraft.
- [Part 107 weather record](16-part-107-weather-record.md): Part 107 sessions record weather checks as one-tap picks (wind band + Gusty, visibility 3 SM, clouds, temperature, precipitation) at setup, skippable and never blocking, fillable from Fly, with "Weather changed" adding a timed one; below 107.51 minimums is a quiet note; nothing fetched, an optional METAR station on the spot gives an aviationweather.gov link; Recreational gets the picks optional and collapsed (amended by 19).
- [The after-flying routine at home](15-after-flying-routine.md): a skippable **Put away** checklist on the ended session(s), shown under the summary on Fly and as one quiet line above needs attention on Today (combined across sessions, nothing pops up): Stop missed fixes, Mark reported, crash checks with inline actions, Charge all / Store all for Used packs, then Back up; "Done for now" clears it while open items keep their usual lines; Used → Charged or Storage adds one cycle.
- [Flights tab totals, search and editing](19-flights-tab-totals-and-editing.md): Flights lists sessions (desktop: a session table with the page below), switching to flat matching flights when a flight filter is on (dates, mode, aircraft and kind, pack, spot, crashes, Stop missed, weather, time of day, length, weekday, text); a Stats page under More shares the filter (headlines split FPV/Camera and Rec/107, per aircraft/pack/spot, airtime chart, crash rate); Stop missed counts zero airtime until Fix; Add flight on a session page; flights, sessions (spot, mode, details, merge same-day, split) are editable and deletable with a confirm, records only with no ripple to charge states; Recreational gets optional weather picks (amends 16).

## Not yet specified

- Assembling the v1 spec itself once the frontier is clear (the destination).

## Out of scope

- Cloud sync and accounts: settled at charting, data stays on device for v1.
- Blackbox or DJI telemetry import, live hardware telemetry.
- Multi-pilot teams, clubs, sharing.
