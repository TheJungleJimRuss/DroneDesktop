---
title: Automatic sync, status and the Today line
labels: [wayfinder:task]
status: closed
assignee:
blocked_by: [02]
---

Spec: [device-sync](../../specs/device-sync.md).

- [x] Sync runs at launch, on return to the app, on coming back online, and a few seconds after a change; never two at once.
- [x] Never delays Start or Stop; held while a flight runs, then runs after Stop.
- [x] Screens show applied data without a reload.
- [x] A quiet line on Today only when a choice is waiting or sync has failed repeatedly; no notifications.
- [x] Signed-out app unchanged and works offline (existing e2e stays green).

## Resolution

Closed 2026-12-07. Triggers are in `src/app/sync/auto-sync.ts`, the Today line in `src/app/sync/TodaySync.tsx`. `npm run check` (563 tests) and `npm run test:e2e` (54) passed. Checked with fake providers only; neither the Today line nor the waiting-while-typing behaviour has been viewed in a real browser.

Decided while building:

- The only automatic write found is `closeStale()` (launch, return to the app, every 60 s). The first sync runs before it at launch, waiting at most 800 ms, and not at all when offline or sync is off.
- `closeStale()` alone never counts as the pilot's change, whenever the sync lands: it is still sent if the synced copy has not moved, and a newer copy replaces it without a question. This is recorded in a device-local settings row, `syncAutoChange` (no schema change).
- A change is synced after 4 s. Offline triggers are skipped and do not count as failures. "Repeatedly" is 3 failures in a row.
- The Today line also shows when sync has stopped (newer format, too large, unreadable copy).
- After a sync applies data, the open screen starts over. So incoming data waits while a sheet or dialog is open or a form holds unsaved input (user, 2026-12-07), and is applied once that is gone. This is checked as the data is about to be written, not only when the sync starts. Sending is not affected, and the pilot's own answer to a sync question is carried out at once.
- A form declares its unsaved input with `useHoldSync` or `useUnsavedInput` (`src/app/sync/holds.ts`); `Sheet` and the Papers card already do. A new inline form must do the same, or a sync can drop what is typed in it.
- Saving what was held back changes this device while the synced copy is newer, so it then asks which to keep.
- Not detected: the Papers card's mode and aircraft pickers, inline delete / retire / reset confirms, a checklist drag, and an open system file picker.
- For ticket 04: the provider's calls must time out, or one that never answers holds up every later sync.

Review fixes, 2026-12-07:

- Several tabs: syncs are serialised with Web Locks (`src/logbook/locks.ts`; in-page only where there are none) and each run rechecks what it read before sending or applying. A sheet or unsaved input in any tab holds incoming data, the pilot's answer included. Every tab starts its screen over after a replacement and follows sign-out.
- Safety copies are two slots (spec): `safetyCopies()` / `restoreSafetyCopy('chosen' | 'routine')`. Bringing either back keeps what was there in the routine slot and never writes the chosen one.
- The synced copy now carries `writer` (a per-device id) and `schemaVersion`. Ticket 04's provider must store `writer`; without it a write whose reply is lost is reported as a conflict.
- New device-local settings rows, none in backups: `safetyCopyChosen`, `syncDevice`, `replacedMark` (no schema change).
- Restore is not held by another tab's open input; that tab just starts over.
- Checked in Chromium at 375 px with a throwaway local provider: layout, two-tab hold, sign-out across tabs. Not checked: Firebase, Safari. `npm run check` (590 tests) and `npm run test:e2e` (54) passed.
- For ticket 04: a call that never answers now holds up syncs in every tab.
