# DroneDesktop — notes archive
History moved out of PROJECT_NOTES.md. Newest first. Read only when past context is needed.

## 2026-12-07 — Device sync ticket 04: Firebase (built, not yet tried for real)
`src/app/sync/firebase-provider.ts` + `firebase-sdk.ts` (only Firebase importer; lazy chunk 61 kB gzip, precached). Sync state, writer id and pending choices are tagged with the account; new device-local row `syncAccount`. `npm run check` 664 tests, e2e 56. cross-spawn advisory accepted (AGENTS.md).
- Accepted limits: a sign-out landing while the network write is in flight can't be recalled; a hung (not failed) popup-helper load needs an app reload; a Restore picker that never fires `cancel` holds sync until leaving the page.
- Left from review (optional): `signed-out` checks repeated across screens, `account` optional though always supplied, `SYNC_DEVICE_KEY` name now holds the writer.

## 2026-12-07 — Device sync tickets 01–03 (pushed later with 04)
Engine in `src/logbook/sync.ts`, UI in `src/app/sync/`; no schema change (v7). Review found 10 data-loss risks, mostly two tabs; all fixed with tests. `npm run check` 590 tests, `npm run test:e2e` 54.
- Accepted limits: Restore isn't blocked by another tab's unsaved input; a background tab with unsaved input stops every tab applying; input begun at the instant another tab applies could be lost; a cloned browser profile shares the writer id.
- Not detected as unsaved input: Papers card pickers, inline delete/retire confirms, checklist drag, a focused unchanged field.
- Left from review (optional): duplicated `pad`, repeated question-outcome checks, two refusal message maps.

## 2026-12-01 — v1 complete: tickets 09–13, 15–17 on main, deployed
Batch run one Sonnet subagent per ticket, committed on main, deployed once at the end. 09 → schema v7 (`packNotes`, packs `stateSince`/`cycleHintAt`); 10–17 no schema change. `npm run check` 401 tests, `npm run test:e2e` 47 (6 new wide tests). Merge/integration notes:
- 12 delete-flight left 10's repair entries dangling: `unlinkRepairs` in `flights.ts`.
- 15 export: Registration column added after Checklist (user choice); formula guard kept.
- 12: split sessions get fractional ids (e.g. 1.5) to stay in order.
- 09: packs from before v7 count 3/7-day reminders from `addedAt`, so may show reminders at once.
- 16 decisions (not specced): done rows disappear rather than show a tick; Fly, Today and session page show the same combined list; on Fly the list sits below the summary's Done; tapping a pack chip flips it ("Charge 2, store 1"); no migration, so existing ended sessions with Used packs / unbacked flights show once after deploy (one Done for now clears it); splitting a put-away session reappears in Put away.
- 17 decisions (not specced): "Drone Log" brand text in the top bar; More panels are link cards; Today's Fly panel embeds the full console (band and panel both show the timer); Ready to fly = needs attention + Charged/Used chips; Packs board always shows Retired; Flights table row opens the session below and scrolls to it, Mode column from 1100 px; tablet Fly and non-board pages are a centred 760 px column; update banner bottom right on wide screens. Flights table date link is 37 px wide but the whole row is the tap target.
- Screenshots of 17 at 768/1440: `.agents/screenshots/ticket-17/` (not committed).

## 2026-11-30 — MVP built: tickets 01–08, 14, 18 merged on main
Built ticket by ticket in worktree sessions/subagents (Sonnet), each merged with `--no-ff` into main. Final state: schema v6 (05 none, 06 → v5 checklists, 07 → v6 weatherChecks, 08 none: optional flight fields); `npm run check` 243 tests, `npm run test:e2e` 27, both green. Definition of done: installability, offline, 375 px and backup→restore are covered by Playwright; a browser pass at 375/768/1440 found no overflow, tap targets at least 44 px (checkbox tap targets are their 48 px labels) and no console errors. Merge notes:
- 14 ↔ 05: Stop missed flights don't count as running for restore.
- 07: weather `<summary>` class renamed `.weatherSummary` (clashed with 05's session summary); its e2e taps Done on the session summary and clicks spots with `exact: true` (Resume button shares the name).
- 06: More order is Aircraft & gear, Checklists, Spots, Backup; preflight list follows the session's mode.
- Backup covers checklists, weatherChecks, sessions.preflight/authorization/purpose, spots.metar/fria and 08's flight fields (accident, reportedOn, reportRef, aircraftCheckedAt, packCheckedAt).
- 08 a11y items left open: focus after clearing / on the Mark reported sheet, unique "Change to Yes/No" labels per flight, shared live region instead of persistent `role="alert"`, busy states, year on dates across a new year, Retire link labelled as navigation, whether the accident question should require an answer instead of defaulting to No.
- Ticket 08 decisions: accident answer editable from Fly's flight list and the session summary (no flight page until 12); pack "Retire" on a crash check links to the pack page; changing the answer drops the reported date and reference.

## 2026-11-30 — Wayfinder map done; v1 spec approved and ticketed
All 21 wayfinder tickets on `docs/wayfinder/logbook-v1/map.md` closed in four batches of side sessions; the v1 spec `docs/specs/logbook-v1.md` was approved and split into 18 build tickets under `docs/specs/logbook-v1/`. Active decisions as they stood (verbatim):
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


## 2026-11-20 — Clean-slate restart; Nov 6 plan superseded
The user rejected the Nov 6 spec and wireframe direction: too plain and generic, wrong tab structure, hard to use in the field, too dense. It was replaced by the wayfinder map `docs/wayfinder/logbook-v1/map.md`. Superseded PROJECT_NOTES content (verbatim):
- Stack: Vite + React + TypeScript + Tailwind CSS (`vite-plugin-pwa`); local IndexedDB via Dexie.js with reactive UI binding.
- Design: monochrome neutral zinc (`#09090b`), 1px borders (`#27272a`), system sans, accessible `focus-visible` outlines, zero emojis, no neon/"AI-styled" tropes (Linear/Vercel-inspired).
- Semantic forms: `<form>`, `<fieldset>`, `<legend>`, accessible radio groups, WCAG non-text contrast.
- Views: Record Flight, Batteries, Aircraft, History (tabular ledger, CSV export).
- Next steps were M1 scaffold through M6 cloud sync (Supabase / Firebase).

## 2026-11-11 — Full notes before the split (verbatim)
# Living Project Notes: DroneDesktop

## 1. Project Overview & Scope
- **Project Name**: DroneDesktop (Flight Logbook PWA)
- **Target Platform & Engine**: Offline-First Responsive PWA (iOS, Android, macOS, Windows)
- **Status**: Stage 1 Minimalist Wireframe & Alignment
- **Core Concept**: Minimalist, field-ready drone flight logbook. Zero emojis, clean typography, neutral zinc palette, and accessible form semantics. Rapid 1-handed field logging on mobile with dense data views on desktop.

## 2. System Architecture & Components
- **Frontend / PWA**: Vite + React + TypeScript + Tailwind CSS (`vite-plugin-pwa`)
- **State Management**: Reactive UI binding to local IndexedDB via Dexie.js
- **Design System**: Monochromatic neutral zinc theme (`#09090b`), 1px borders (`#27272a`), system sans typography, accessible focus outlines (`focus-visible`), zero emojis.
- **Views**:
  - `Record Flight`: Streamlined field entry form with aircraft/battery radio grids and duration steppers
  - `Batteries`: Clean ledger for pack chemistry, cycle count, resting voltage, and IR
  - `Aircraft`: Fleet management with flight hours, maintenance log, and FAA IDs
  - `History`: Chronological tabular flight ledger with CSV export

## 3. Active Roadmap & Milestones
- [x] Auto-Grill Constraint Interview & Specification Draft ([drone_logbook_spec.md](file:///Users/alex/.gemini/antigravity/brain/e216eb9b-4df1-49e1-8b2a-28ae103c0099/drone_logbook_spec.md))
- [x] Stage 1 Minimalist Modern Web Wireframe ([drone_logbook_wireframe.html](file:///Users/alex/.gemini/antigravity/brain/e216eb9b-4df1-49e1-8b2a-28ae103c0099/drone_logbook_wireframe.html))
- [ ] User alignment confirmation on minimalist wireframe
- [ ] Milestone 1: PWA scaffold, Dexie.js local database & domain models
- [ ] Milestone 2: Battery lifecycle management & charge state tracking
- [ ] Milestone 3: Equipment & drone fleet management
- [ ] Milestone 4: Rapid field flight logging & auto-cycle increment
- [ ] Milestone 5: Preflight checklists
- [ ] Milestone 6: Cloud sync adapter (Supabase / Firebase)

## 4. Architectural Decisions & Conventions Log
- `2026-11-06`: Removed all emojis, neon glowing borders, and "AI-styled" tropes. Adopted a clean, restrained, modern web design inspired by Linear and Vercel.
- `2026-11-06`: Followed modern web standards: semantic `<form>`, `<fieldset>`, `<legend>`, accessible radio button groups for zero-click scanning, and WCAG-compliant non-text contrast ratios.

## 5. Known Gotchas & Quirks
- iOS Safari can evict IndexedDB if unpersisted; must request `navigator.storage.persist()`.
