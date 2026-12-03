---
title: DroneDesktop logbook v1
labels: [spec, ready-for-agent]
status: open
approved: 2026-11-30
source: docs/wayfinder/logbook-v1/map.md
---

# DroneDesktop logbook v1

Assembled 2026-11-30 from the wayfinder map `docs/wayfinder/logbook-v1/map.md` and the Resolution of every ticket on it (01–21). Each decision links back to the ticket that holds the full reasoning. Terms follow `GLOSSARY.md`; architecture follows `docs/adr/0001` and `0002`. Approved by the user on 2026-11-30, including the three assumptions in Further Notes. Build tickets: [logbook-v1/](logbook-v1/) (01–18).

## Problem Statement

I fly FPV quads and camera drones, some days recreationally and some days under Part 107. My flights, packs, aircraft and paperwork are spread across memory, stickers and notes. At the field I can't tell quickly which packs are charged or have been flown, I lose track of cycles and puffed packs, and after a crash I forget to check the quad or report it when Part 107 asks me to. When someone asks for my papers I dig through my phone. Existing logbooks are generic, dense, need an account and the cloud, and are slow to use with cold hands at the field. An earlier spec (Nov 6) was rejected as plain, wrongly structured and too dense.

## Solution

A personal, phone-first, offline installable web app (PWA) that logs flying with one-tap Start and Stop per pack, tracks every pack's charge state and cycles, keeps aircraft and gear with maintenance, runs a preflight checklist per flight mode, and keeps the Part 107 records (authorization, weather checks, reportable accidents, registrations, Remote ID) without getting in the way. All data stays on the device with a backup file. It has a distinctive 70s "Sunset bands" look with an "Ember" night theme, five bottom tabs on the phone (Today, Flights, Fly, Packs, More) and a top bar with a board layout on wider screens. Nothing ever blocks flying: warnings are quiet marks and lines, and every gate has a way through.

## User Stories

### First run and setup
1. As the pilot, I want the first run to offer "Starting fresh? Or restore from a backup", so that a new phone can pick up my old logbook. (09)
2. As the pilot, I want Fly to show only "Add your first aircraft" until I have one, so that I'm never asked to start a flight with nothing to fly. (20)
3. As the pilot, I want to add an aircraft with just a name, a kind (FPV or Camera) and an optional note, so that setup takes seconds. (20)
4. As the pilot, I want to add gear with a name, a category (Radio, Goggles, Charger, Camera, RID module, Other) and a note, so that I can keep maintenance on non-flying equipment. (20, 17)
5. As the pilot, I want a RID module to carry a serial number, so that I can show which module is fitted. (17)
6. As the pilot, I want to add several packs at once with "how many", so that a new batch of eight packs is one form. (21)
7. As the pilot, I want the app to number packs 1, 2, 3… and never reuse a number, so that the number on a sticker always means one physical pack. (21)
8. As the pilot, I want to give packs optional cells (1S–6S) and capacity, so that the card reads "6S 1300". (21)
9. As the pilot, I want to tick which aircraft a pack fits while adding it, preticked when there is only one aircraft or when I came from that aircraft's page, so that suggestions work from the first flight. (21, 20)
10. As the pilot, I want new packs to start in Storage with 0 cycles and age counted from today, so that I don't have to enter a history I don't know. (21)
11. As the pilot, I want to edit a pack's cells, capacity and fits but not its number, so that stickers stay valid. (21)
12. As the pilot, I want to delete a pack, aircraft or gear item only while it has no history, otherwise retire it, so that a flight never loses its pack or aircraft. (20, 21)
13. As the pilot, I want to un-retire an aircraft or gear item but never a pack, so that a shelved quad can return while a dead pack stays dead. (20, 02)
14. As the pilot, I want the Aircraft & gear page to group aircraft FPV then Camera and gear by category, A–Z, with Retired behind "Show retired", so that the list stays short. (20)
15. As the pilot, I want to edit which packs fit an aircraft from either the pack's page or the aircraft's "Packs that fit" list, so that I can fix fits from wherever I notice. (20)
16. As the pilot, I want the app to ask the browser to persist storage and show whether storage is protected, so that I know how much to rely on backups. (04, 09)

### Starting a session at the field
17. As the pilot, I want to start a session by picking a spot, with GPS suggesting the nearest saved spot, so that I don't type at the field. (01)
18. As the pilot, I want to create a new spot from session setup, so that a new field is one step. (01)
19. As the pilot, I want Recreational as the default flight mode with no extra fields, so that a fun session starts in two taps. (01)
20. As the pilot, I want Part 107 setup to collect airspace / LAANC authorization and purpose or client, so that the compliance details live on the session. (01, 17)
21. As the pilot, I want Part 107 setup to include a skippable weather check of one-tap picks, so that I have evidence of my weather assessment. (16)
22. As the pilot, I want Recreational setup to offer the same weather picks, optional and collapsed, so that I can record weather when I care to. (19)
23. As the pilot, I want a weather check to have wind (Calm, Light, Moderate, Strong + Gusty), visibility (3 SM or more / under), clouds (Clear, Scattered, Overcast, Low ceiling), temperature (Cold, Mild, Hot) and precipitation (None, Drizzle, Rain, Snow), so that it takes seconds. (16)
24. As the pilot, I want "Below 107.51 minimums" shown when I pick Under 3 SM or Low ceiling, without blocking me, so that I'm reminded but stay in charge. (16)
25. As the pilot, I want a spot with a METAR station code to show a link to aviationweather.gov for that station, so that I can check the real report when online. (16)
26. As the pilot, I want "Resume <spot> session" offered when my last session was at the same spot, in the same mode, on the same day, so that a lunch break doesn't split my day. (14)
27. As the pilot, I want starting a session at a different spot to end the running one, so that sessions never overlap. (14)

### Preflight checklist
28. As the pilot, I want the session's first Start to open the checklist for its flight mode when the preflight check isn't finished, so that I run it once per session. (10)
29. As the pilot, I want "Start anyway" always available, recording the check as partial or skipped, so that the checklist never stops me flying. (10)
30. As the pilot, I want "Done · Start" once every item is ticked, so that finishing the checklist launches the flight. (10)
31. As the pilot, I want to open the checklist from Fly before Start and reopen it from a "Checklist 5/8" chip until the session ends, so that I can tick the rest later. (10)
32. As the pilot, I want the preflight check saved as a snapshot with each tick's time and locked when the session ends, so that later checklist edits never change past records. (10)
33. As the pilot, I want to edit each mode's checklist under More (add, rename, drag to reorder, delete, Reset to default), applying from the next session, so that it fits how I fly. (10)
34. As the pilot, I want sensible default checklists (8 Recreational items, 12 Part 107 items), so that it is useful on day one. (10)

### Flying
35. As the pilot, I want Start to be one tap that reuses the session details and the last aircraft and suggests a pack, so that I'm in the air fast. (01)
36. As the pilot, I want the suggested pack to be the least recently flown Charged pack that fits the aircraft, skipping flagged packs, falling back to a fitting Used pack, so that I rotate packs evenly and safely. (20, 12)
37. As the pilot, I want to tap the aircraft or pack to change it, with fitting packs listed first, so that I can override the suggestion. (01, 20)
38. As the pilot, I want a light warning (never a block) when I start on a Used or flagged pack, so that I notice without being stopped. (02, 12)
39. As the pilot, I want a one-tap "Fits <aircraft> from now on" when I fly a pack that doesn't fit, so that fits learn from what I do. (20)
40. As the pilot, I want quiet marks on the aircraft at Start for a crash check, missing registration, missing or mismatched Remote ID (no method, Module with none picked, FRIA only at a non-FRIA spot) or expired papers, each with a tap to fix, so that I see problems without being blocked. (13, 17)
41. As the pilot, I want a running flight timer inside the striped sunset arch on Fly, so that airtime is easy to read at a glance. (03)
42. As the pilot, I want a bar with the timer and Stop on every other tab while a flight runs (a band under the top bar on wider screens), so that I can stop from anywhere. (05, 08)
43. As the pilot, I want a running flight to survive a reload, an app update or a killed app, so that I never lose a flight. (06)
44. As the pilot, I want app updates held back while a flight runs, so that an update never interrupts flying. (06)
45. As the pilot, I want Stop to record a crash flag, a short note and a "Pack puffed" toggle, so that what happened is captured in seconds. (01, 12)
46. As the pilot, I want Stop to set the pack to Used automatically, so that I never have to track that by hand. (02)
47. As the pilot, I want a Part 107 crash to ask "Anyone hurt, or over $500 damage to other property?" (default No), so that reportable accidents are caught. (13)
48. As the pilot, I want "Weather changed" on Fly to add a later, timed weather check, and "Weather not recorded" to let me add one until the session ends, so that conditions are recorded as they change. (16)
49. As the pilot, I want each flight to keep the registration number and Remote ID method (with module serial) in force at Start, so that re-registering or moving a module never rewrites history. (17)
50. As the pilot, I want to add a flight on Fly during a session, so that I can log a flight I forgot to start. (19)
51. As the pilot, I want this session's flights listed on Fly, so that I can see how the day is going. (05)
52. As the pilot, I want a "Papers" button on Fly that opens a full-screen, large-type card with the papers for this mode and aircraft, missing items shown as "Not set", so that I can show an officer quickly. (17)

### Ending a session and putting away
53. As the pilot, I want End to open the running flight's Stop sheet first (end time defaulting to now and editable), then end the session, so that nothing is left running. (14)
54. As the pilot, I want a forgotten session to close itself at its last Stop after 3 hours with no Start or Stop or when the day changes, saying once on Fly that it ended, so that sessions never carry overnight. (14)
55. As the pilot, I want a flight still running at a stale close to be kept as Stop missed with its pack set to Used, so that I can fix its end time later. (14)
56. As the pilot, I want a session summary on Fly after End (flights, total and longest airtime, start and end, packs and aircraft with airtime each, crashes, Stop notes, Stop missed flights), so that I see what the session amounted to. (14)
57. As the pilot, I want a Put away list under the summary: fix Stop missed flights, Mark reported, crash checks with inline actions, "Charge all / Store all" for Used packs, then Back up, so that the after-flying chores are in one place. (15)
58. As the pilot, I want each Put away row to tick itself when its item is resolved anywhere in the app, so that I never do a chore twice. (15)
59. As the pilot, I want one quiet Put away line on Today above needs attention, combining every ended session since the last put-away, so that I can finish at home. (15)
60. As the pilot, I want "Done for now" to clear Put away while open items keep their usual needs-attention lines and nudges, so that skipping never loses anything. (15)
61. As the pilot, I want setting a Used pack to Charged or Storage to add one cycle, and Storage to Charged to add none, so that cycles mean real recharges. (15, 02)

### Today and reminders
62. As the pilot, I want Today to show charged packs split FPV / camera (by what they fit, with a "No aircraft" line), packs left Used, and what needs attention, so that I know what to grab before leaving home. (05, 20)
63. As the pilot, I want Today to show a card for the running session, so that I can get back to it. (05)
64. As the pilot, I want needs attention ordered: reportable accidents, aircraft crash checks, pack crash checks, Retire? hints, Inspection due, expiry lines, pack reminders, with retired items never shown, so that the most serious things come first. (12, 13, 17)
65. As the pilot, I want a reportable accident to show "Report by <date>" (10 days) then "Overdue", until I tap Mark reported with a date and optional reference, so that I meet the reporting deadline. (13)
66. As the pilot, I want quiet lines for packs Charged 3 days without a flight ("store them") or Used 7 days ("charge or store them"), one line per reason that opens Packs filtered to them, so that packs are kept healthy. (12)
67. As the pilot, I want expiry lines 30 days before my pilot registration, an active aircraft's registration or Part 107 recurrent training is due, then "Expired", so that I renew in time. (17)
68. As the pilot, I want a quiet backup nudge on Today when there are flights newer than a backup older than 7 days (3 days if storage isn't protected), so that I back up often enough. (09)
69. As the pilot, I want no system notifications at all, so that the app stays quiet. (12, 13, 09)

### Packs
70. As the pilot, I want the Packs tab in sections Charged, Used, Storage, with Retired behind "Show retired", cards ordered by number, so that I find a pack by its sticker. (21)
71. As the pilot, I want each pack card to show number, cells and capacity, cycles, age, its charge state as a word and colour, and badges for reminders, hints and crash checks, so that a glance tells me its state. (21, 03, 12, 13)
72. As the pilot, I want to tap a pack's charge state to move it on, so that charging a pack is one tap. (21)
73. As the pilot, I want a pack page with cycles, age, fits and a newest-first timeline of pack notes (Puffed, Damaged, OK again, Other), so that I know its history. (12)
74. As the pilot, I want a pack with an unanswered Puffed or Damaged note to be flagged until an OK again note, so that I don't fly a bad pack by accident. (12)
75. As the pilot, I want a Retire? hint at a flag or 150 cycles, with "Keep flying" hiding the cycle hint for 50 more cycles, so that I'm reminded but decide myself. (12)
76. As the pilot, I want a pack's crash check cleared with "Looks fine" or by retiring it, so that a dropped pack gets looked at. (13)

### Aircraft, gear and maintenance
77. As the pilot, I want a crash to put a quiet crash check on the aircraft and pack, adding up if repeated ("Crash check · 2 crashes"), so that I remember to inspect them. (13)
78. As the pilot, I want to clear an aircraft's crash check with a maintenance entry linked to the crash or "Checked, it's fine", so that the check has a record. (13)
79. As the pilot, I want to add maintenance entries (date, kind Repair / Part swap / Firmware / Inspection / Other, note, optional parts line) to an aircraft or gear item, so that I have a maintenance log. (11)
80. As the pilot, I want "Log repair" on a crashed flight to open an entry already linked to that crash, so that repairs tie back to crashes. (11)
81. As the pilot, I want an aircraft to come due for inspection after 25 flights since its last Inspection entry, shown as a quiet line, so that I inspect regularly. (11)
82. As the pilot, I want an aircraft page with totals (flights, airtime, flights since inspection), "Add entry", "Packs that fit" and a timeline of entries and crashed flights, so that its history is in one place. (11, 20)
83. As the pilot, I want each aircraft to hold an optional Part 107 aircraft registration with expiry and a Remote ID method (Standard, Module with a picked RID module, FRIA only), so that the app knows what papers apply. (17)
84. As the pilot, I want to move a RID module to another aircraft with one pick, so that swapping modules is quick. (17)
85. As the pilot, I want to edit and delete maintenance entries, with deleting an Inspection restoring the previous count, so that mistakes can be fixed. (11)

### Papers
86. As the pilot, I want a Papers page under More for my name, pilot registration (number + expiry), TRUST (passed, optional number) and Part 107 certificate (number + recurrent training due), so that my documents are on my phone. (17)
87. As the pilot, I want to mark a spot as a FRIA, so that FRIA-only aircraft show no mark there. (17)

### Flights and Stats
88. As the pilot, I want Flights to list sessions (date, spot, mode, flights, airtime, crash, Stop missed or skipped-checklist marks), each opening the session's page, so that the logbook reads like my days. (19, 10)
89. As the pilot, I want a session page with its summary, flights, Part 107 details, weather checks with times, its preflight check and Put away while open, so that every record of the day is together. (14, 15, 16, 10)
90. As the pilot, I want a flight filter (dates, mode, aircraft, aircraft kind, pack, spot, crashes only, Stop missed only, weather picks, time of day, length, weekday/weekend, text in spot names and Stop notes) that switches Flights to a flat list of matching flights, so that I can find any flight. (19)
91. As the pilot, I want to fix a Stop missed flight by giving an end time or duration, crash flag and note, so that it gets its airtime. (19)
92. As the pilot, I want to add a flight to a past session, and edit a flight's times, aircraft, pack, crash flag, note and snapshots, so that the record matches what happened. (19, 17)
93. As the pilot, I want edits to correct records only (charge states unchanged, totals recomputed, crash checks raised only when it is the latest flight of that aircraft or pack, removed crashes clearing their checks and accidents), so that fixing history never scrambles today. (19)
94. As the pilot, I want to edit a session's spot, mode, Part 107 details and weather afterwards, so that I can fill in what I skipped. (19)
95. As the pilot, I want to merge two same-day sessions into the earlier one (told what is dropped) and split a session at a flight, so that sessions match reality. (19)
96. As the pilot, I want to delete a flight or a session after a confirm naming what goes, so that test or mistaken entries can go. (19)
97. As the pilot, I want a Stats page under More with the same filter: headline numbers split FPV / Camera and Recreational / Part 107, per aircraft / pack / spot rankings, an airtime bar chart, crash rate, and "Show these flights", so that I see how I fly. (19)
98. As the pilot, I want Stop missed flights counted with zero airtime and noted in Stats, so that totals are honest. (19)

### Backup and export
99. As the pilot, I want Back up to save one `drone-logbook-YYYY-MM-DD.txt` file holding everything I set up, through the best save method my device has, so that my data is safe outside the browser. (09, 04)
100. As the pilot, I want a backup to count only when the save or share actually succeeded, so that the nudge and Put away are honest. (09)
101. As the pilot, I want Restore to show the file against this device (counts, dates, a warning when the device is newer), offer a safety backup first, then replace everything in one go, so that a restore can't half-fail or surprise me. (09)
102. As the pilot, I want older backup files upgraded on restore and newer or broken files refused with nothing changed, so that any old backup still works. (09)
103. As the pilot, I want Back up to work while a flight runs and Restore to wait until it is stopped, so that a restore never eats a running flight. (09)
104. As the pilot, I want to export flights as CSV with a date range and mode, including Part 107 columns, Remote ID, weather and checklist status, so that I can hand records to a client. (09, 10, 17)
105. As the pilot, I want the Backup page to show the last backup date and storage status ("protected", "not protected, back up often", or "Install to Home Screen first" in an iOS Safari tab), so that I know my risk. (09)

### Look, layout and theme
106. As the pilot, I want the Sunset bands look (Wheatfield base, Fraunces titles, Barlow Semi Condensed body, wine ink, pill buttons, dotted dividers, banded arch and markers), so that the app feels like mine and not a generic form. (03)
107. As the pilot, I want charge states always shown as a word as well as a colour, so that colour is never the only signal. (03)
108. As the pilot, I want a Day / Night choice under More › Appearance, Day by default, with Night being the warm, low-blue Ember theme, so that I can fly at dusk without glare. (18)
109. As the pilot, I want the app to open on Fly while a session runs and on Today otherwise, so that it opens where I need it. (05, 14)
110. As the pilot, I want, from tablet width up, a top bar with text tabs and a Fly pill, Today as a board of panels, Packs as a board by charge state, Flights as a session table with the page below, More as side-by-side panels and dialogs instead of bottom sheets, so that the desktop is comfortable at home. (08, 19)
111. As the pilot, I want the whole app, fonts included, to work offline and deep links and the back button to work, so that it behaves like a native app at the field. (06)

## Implementation Decisions

### Architecture and stack (06, ADR 0001, ADR 0002)
- Start from the hub's new-pwa template (Vite + TypeScript, vite-plugin-pwa/Workbox, Vitest, GitHub Pages deploy, done gate). Remove its flat Store, its store contract tests, the demo UI and the Supabase sync adapter.
- UI in Preact with `@preact/signals`. The running flight and timer are one signal every tab reads.
- Hash routing over a small signal-based router (e.g. `#/packs/3`), so deep links and back work on a GitHub Pages sub-path.
- Plain CSS: one tokens file of custom properties lifted from the Sunset bands prototype, CSS Modules per component. The Ember night theme is a token override block keyed off a theme attribute on the root; nothing else changes between themes. Fraunces and Barlow Semi Condensed self-hosted as woff2 and precached.
- Prompt-style update banner, held back while a flight runs.
- Request `navigator.storage.persist()` from the installed app and surface `persisted()` on the Backup page.

### The logbook data module (the one deep module)
- The only importer of Dexie. Screens never touch tables; they call domain commands and read domain queries. All rules about charge states, cycles, sessions, crash checks, reminders, put-away, snapshots, edits and backup live here.
- It takes an injected clock (and optionally a geolocation function for the nearest spot), so stale close, reminders, expiry lines and the 10-day report date are testable.
- Every multi-record change is one Dexie transaction (e.g. Stop writes the flight, sets the pack Used, raises crash checks and a reportable accident).
- Exposes change notification (live queries or signals) so screens update when data changes.
- **Records** (shape, not schema): Spot (name, coordinates, optional METAR station, FRIA flag); Session (spot, flight mode, start/end, end reason, Part 107 details: authorization/LAANC and purpose/client, weather checks, preflight check snapshot, put-away state); Flight (session, aircraft, pack, start, end or none, crash flag, note, reportable-accident answer with reported date and reference, registration and Remote ID snapshot, crash-check clearance); Pack (number, cells, capacity, fits, charge state with the time it entered it, cycles, cycle-hint threshold, added date); Pack note (pack, date, kind, text); Aircraft (name, kind, note, aircraft registration and expiry, Remote ID method, RID module, retired); Gear (name, category, note, serial for RID modules, retired); Maintenance entry (aircraft or gear, date, kind, note, parts, optional linked crashed flight); Checklist per flight mode (ordered items); Papers (pilot name, pilot registration and expiry, TRUST, Part 107 certificate and recurrent due); Settings (theme, last pack number given, last put-away mark). Device-local facts (persist status, last backup date) are kept outside the backup.
- **Derived, not stored, where possible**: crash checks, flagged packs, Retire? hints, inspection due counts, pack reminders, expiry lines, totals and Stats come from queries over records, so edits recompute them. Stored state is limited to what a user tap sets (charge state, "Checked, it's fine", "Looks fine", "Keep flying", Mark reported, Done for now).
- **Commands** (names illustrative): start/resume/end session; set and edit Part 107 details; add weather check; tick checklist item; start flight (with chosen or suggested aircraft and pack, writing snapshots); stop flight (crash, note, pack puffed, accident answer); add/edit/delete flight; fix Stop missed; edit/merge/split/delete session; set charge state (applying the cycle rule); add/edit/delete pack, pack note, aircraft, gear, maintenance entry; set fits; retire/un-retire; clear crash check; mark reported; keep flying; done for now; edit checklist and reset; edit papers and spots; settings.
- **Queries**: today view (charged split by fits, used packs, running session); needs attention in the fixed order; put-away list; pack suggestion for an aircraft; Start marks for an aircraft at a spot and mode; session summary; flights matching a flight filter (session rows or flat flights); Stats for a filter; item pages with totals and timelines; papers card for a mode and aircraft.
- **Fixed numbers, no settings**: stale close after 3 hours idle or at a day change; inspection after 25 flights; Retire? hint at 150 cycles then every 50 after Keep flying; Charged 3 days and Used 7 days reminders; expiry lines 30 days out; report by 10 days; backup nudge after 7 days (3 if unprotected); time-of-day bands Morning 5–11, Midday 11–16, Evening 16–20, Night 20–5.
- **Cycle rule**: Used → Charged or Used → Storage adds one cycle; every other transition adds none; Stop sets Used. The pilot can correct a pack's count on its page (2026-12-03).
- **Pack numbers** come from a counter that only rises, including past deleted packs.
- **Schema migrations**: Dexie's schema version is the data version; every change is a versioned upgrade with a test.

### Backup and export (09)
- The backup is the data module's own JSON document, not Dexie's export: a `format` marker, a backup format version independent of the schema version, the app version and save time, and every record type above, a running flight saved as running.
- Saved as `drone-logbook-YYYY-MM-DD.txt` (`-HHMM` added for a second save that day) with `text/plain`. Write order: `showSaveFilePicker()`, else Web Share with files after `canShare`, else `<a download>` (counted when it starts, with "Check your Downloads folder").
- Restore: read via `<input type=file>`, validate, upgrade older formats step by step, refuse newer or broken files, show the comparison summary, offer a safety backup, then replace everything in one transaction. Disabled while a flight runs.
- Flight export: CSV of flights by date range and mode with date, spot, mode, aircraft, pack, start, stop, duration, crash, note, checklist status; Part 107 rows add authorization, purpose/client, Remote ID (from the flight snapshot) and weather.

### Screens
- **Phone tabs**: Today, Flights, Fly (raised centre), Packs, More; the running-flight bar above the tab bar on every tab except Fly. Launch on Fly while a session runs, else Today.
- **Fly**: session setup (spot with nearest suggestion, mode, Part 107 details, weather picks, METAR link, Resume offer), the Start area (suggested aircraft and pack, marks, warnings, "Fits … from now on"), the arch timer, Stop sheet, this session's flights, Add flight, Checklist chip, Weather changed, Papers button, End, then summary and Put away. First run shows "Add your first aircraft".
- **Today**: Put away line, needs attention, charged split, used packs, running session card, backup nudge, first-run restore offer.
- **Flights**: session rows or filtered flat flights, filter controls, session page, flight detail with edit, Fix, Log repair, delete.
- **Packs**: sections by charge state, Add packs, pack page.
- **More**: Aircraft & gear, Checklists, Papers, Stats, Backup, Appearance (and spots, see Further Notes).
- **Wide screens** (640px and up tablet, 1100px and up desktop): top bar with text tabs and a Fly pill; running flight as a full-width band; Today as a board with Fly as the largest panel plus Ready to fly, Packs, Recent flights, Backup (three columns on desktop, Fly spanning on tablet); Fly as a focus view with the session's flights beside; Flights as a session table with the page below; Packs as a board by charge state; More as panels; dialogs centred instead of bottom sheets.

### Visual tokens (03, 18)
- Day (Sunset bands): Wheatfield `#F5ECD2` base; ink `#4A0714`, Wine `#A1081F` for titles and warnings, secondary `#7A3A2E`; arch bands Blaze Orange, Orange Yellow, Curious Blue, Nice Blue; charge states Charged Nice Blue, Used Blaze Orange, Storage Orange Yellow, Retired dashed.
- Night (Ember, prototype values): background `#1A0B0A`, raised `#27130F`, ink `#E8D3AE`, secondary `#A98F74`, titles `#F0A030`, sparkle `#C85604`, dotted lines `#3E2219`, outlines `#7A4A35`, warnings `#EE6E50`; arch bands `#C85604`, `#D6992A`, `#8E2A1E`, `#5E0A16`, timer digits `#F2B640`; Start `#D6992A` on `#C85604`, Stop `#8E0A1C`, running band `#5E0614`; Charged `#2A6E8A`, Used `#C85604`, Storage `#D6992A`.
- Every text/background pairing in both themes is contrast-checked when the tokens file is written.

## Testing Decisions

- **Good tests check behavior through public seams**: call a command, then assert on what a query returns. No assertions on table layout, Dexie calls or component internals. Time comes from the injected clock, never the real one.
- **Seam 1, the logbook data module** (most tests): Vitest with fake-indexeddb and a fixed clock. Covers session start/resume/end and stale close; Stop missed; Stop side effects (Used, crash checks, accident); the cycle rule; pack suggestion order and fallbacks; Start marks (registration, Remote ID, FRIA, expiry); flagged packs and Retire? hints with Keep flying; pack reminders; inspection due and deleting an Inspection; needs-attention order; put-away rows, auto-ticking, combining sessions and Done for now; snapshots; edits with no ripple, crash added or removed on latest vs older flights; merge and split; deletes; pack number counter; flight filter and Stats numbers; papers card content; the backup round trip, format upgrades, refusals and the one-transaction restore; CSV columns; each schema migration.
- **Seam 2, key screens** with `@testing-library/preact` over the real data module on fake-indexeddb: session setup, the Stop sheet (crash, puffed, Part 107 question), the checklist gate with Start anyway, Put away.
- **Seam 3, end to end** with Playwright at phone width: the field loop (first aircraft, add packs, session, checklist, Start, Stop with crash, End, summary, Put away), a running flight surviving reload, backup then restore round trip, plus the template's done gate. A desktop-width smoke run of Today's board.
- **Prior art**: the template's Vitest setup and done gate; the template's store contract tests are removed rather than reused. Prototypes in `prototypes/` are visual references, not tests.

## Out of Scope

- Cloud sync, accounts, multiple devices kept in step (map). Backup files are the only way between devices.
- Multi-pilot teams, clubs or sharing (map).
- Blackbox or DJI telemetry import and live hardware telemetry (map).
- Fetching weather or METARs; only a link out (16).
- Pack measurements (internal resistance, voltage), cost tracking, photos, a parts inventory, firmware version fields (11, 12).
- Push or system notifications of any kind (12).
- Merging a backup into existing data; restore always replaces (09).
- Adding a whole past session; only flights can be added to a session (19).
- An undo bin for deletes (19).
- Following the system light/dark setting or a quick night toggle on Fly (18).
- Automatic accident reporting to the FAA; the app only reminds and records (13).

## Further Notes

- **Gaps the tickets left open, filled by assumption here** (confirm or correct at approval):
  - The pilot's name for the Papers card lives on the Papers page.
  - Spots are created at session setup and edited (name, METAR station, FRIA tick, delete only if unused) from a Spots row under More.
  - Needs-attention order merges tickets 12, 13 and 17: accidents, aircraft crash checks, pack crash checks, Retire? hints, Inspection due, expiry lines, pack reminders.
- **Amendments carried in**: 17 removed Remote ID from Part 107 setup (01, 10) and added the RID module gear category (20) and expiry lines (13); 19 replaced the desktop flight table (08) with a session table and gave Recreational optional weather (16).
- **Unconfirmed platform facts** from the storage research (04): Safari 26-era confirmation of the Home Screen storage exemption, Safari's share file-type rules, Android's save-picker details. The storage status line and download fallback cover these risks.
- **Prototypes** (`prototypes/` on main, ports 5173–5177 in `.claude/launch.json`) are the visual references: navigation-layout (A), visual-direction-r2 (A Sunset bands), desktop-layout (C), night-theme (C Ember). Whether they move to a throwaway branch is still the user's call.
- Suggested build order for `to-tickets`: template strip and data module skeleton → aircraft, packs and the field loop (session, Start, Stop, End) → checklist and Part 107 details → Today, needs attention and Put away → Flights, editing and Stats → backup, restore and export → papers and Remote ID → wide-screen layouts and Ember.
