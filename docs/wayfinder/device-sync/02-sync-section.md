---
title: Sync section under More, with the choices
labels: [wayfinder:task]
status: closed
assignee:
blocked_by: [01]
---

Spec: [device-sync](../../specs/device-sync.md).

- [x] A Sync section under More: turn on (sign in) / sign out, last sync, current state.
- [x] Sign-in and the remote copy are injected into the app, so tests run on the in-memory one. With no provider configured the section is hidden, so shipped builds are unchanged until ticket 04.
- [x] Replace / Cancel sheet for a first replacement (source device, date, counts); Cancel leaves sync off.
- [x] Which-to-keep sheet for a conflict; it can be put off, and sync pauses until chosen.
- [x] Safety copy: bring back, or save as a backup file.
- [x] Sign out keeps the logbook on the device.
- [x] Testing Library tests for both sheets; tokens only, 44 px targets, no overflow at 375 px.

## Resolution

Closed 2026-12-07. `src/app/sync/`: `provider.ts` (interface), `sync-controller.ts`, `SyncPage.tsx` (`#/more/sync`), `SyncSheet.tsx`, `device-kind.ts`. Whether sync is on is the device-local settings row `syncOn` (`logbook.syncEnabled()` / `setSyncEnabled()`), never backed up. No schema change, no new dependency, no new colour pairing.

**Ticket 03, triggering a sync:** `main.tsx` creates the one `Sync` (null without a provider). Call `sync.run()` from the triggers. It does nothing when off, runs after any run in progress (never two at once), and resolves `{ outcome: 'failed' }` instead of rejecting when the synced copy can't be reached. A question changes nothing and opens no sheet by itself; the Sync page offers it. The Today line can read `sync.last`. `last` is not kept across reloads, so a waiting choice reappears on the first run after launch. Counting repeated failures and delaying changes by a few seconds are not built.

**Ticket 04, plugging in a provider:** return a `SyncProvider` from `configuredProvider()` in `provider.ts`: `signIn()` (false when the pilot closes it), `signOut()`, and `remote` (the `RemoteCopy`). Import the SDK dynamically inside those methods. `signIn` is called straight from the tap, so check that loading the SDK there doesn't get the popup blocked. After a reload with sync on, `remote` must restore the session itself, and rejects if it can't. The signed-in account's name is not shown.

Decided while building:
- A "Sync now" button, which also reopens a waiting choice with fresh counts.
- If the first sync after sign-in fails, sync is on; a replacement it later needs is still asked first, and Cancel turns sync off.
- Phone or computer comes from `navigator.userAgentData.mobile`, else the user agent (an Android tablet may count as a computer).
- The safety copy shows whether sync is on or off. Saving it as a file does not count as a backup.
