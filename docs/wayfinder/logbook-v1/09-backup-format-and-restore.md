---
title: Backup file format and restore flow
labels: [wayfinder:grilling]
status: closed
assignee: claude
blocked_by: [04, 06]
---

## Question

What exactly is a backup and how does it come back? Settle: the file's shape (a versioned JSON written by the logbook data module, saved as `.txt` with a text MIME type so Chromium's Web Share accepts it, per the storage research), its name, and whether a separate CSV export of flights is wanted; whether restore replaces everything or merges, and how it confirms first; how a file from an older schema version is upgraded on restore; where Back up and Restore live (More, the after-flying routine) and whether the app reminds you to back up and shows the `persist()` result.

## Resolution

Decided with the user on 2026-11-28. Terms **Backup**, **Restore** and **Flight export** are in [GLOSSARY.md](../../../GLOSSARY.md). No ADR: none of these choices is hard to reverse beyond what [Dexie behind a logbook data module](../../adr/0001-dexie-behind-a-logbook-data-module.md) already records (the backup is the data module's own format, not Dexie's).

- **File**: one JSON document written and read only by the logbook data module, carrying a `format` marker, its own format version (independent of Dexie's schema version), the app version and the save time. Saved as `drone-logbook-YYYY-MM-DD.txt` with `text/plain`; a second backup on the same day adds the time (`-1430`).
- **Contents**: everything the pilot set up: sessions, flights (a running flight is saved as running), spots, packs, aircraft, gear, maintenance entries, checklist templates and completed checklists, registrations and app settings. Device-local facts (persistence status, last-backup date) are left out.
- **Writing it**: `showSaveFilePicker()` where available, else Web Share with the file (after `canShare`), else `<a download>`. It counts as backed up (resets Last backup and the nudge) only when the save or share succeeds; a cancelled share doesn't count. The download fallback counts when it starts and says "Check your Downloads folder".
- **Restore replaces everything**; there is no merge. Picking a file (`<input type=file>`) first shows a summary of the file against this device (counts and dates, e.g. "File: 212 flights, saved 3 Nov · This device: 230 flights") and warns when the device holds newer flights. Before Replace, one tap saves a safety copy of the current data as a normal backup. Replace is one transaction: on any failure nothing changes.
- **Versions**: older formats are upgraded step by step on restore, each format change shipping its upgrade and a test. A file from a newer format is refused ("Update the app first"); a corrupt or non-logbook file is refused with nothing changed.
- **Mid-flight**: Back up works while a flight runs; Restore is disabled until it is stopped.
- **Flight export**: a separate CSV of flights for spreadsheets and clients, never restored. Pick a date range (default all) and All / Recreational / Part 107. Columns: date, spot, mode, aircraft, pack, start, stop, duration, crash, note; Part 107 rows add the session's LAANC/airspace, purpose or client, Remote ID and weather.
- **Where**: a Backup page under More holds Back up, Export flights, Restore, the last backup date and a storage status line ("Storage: protected" / "Storage: not protected, back up often", from `persist()`/`persisted()`; in an iOS Safari tab, "Install to Home Screen first"). Restore lives only there and on the first-run empty state ("Starting fresh? Or restore from a backup"), which disappears once any data exists.
- **Reminder**: a quiet nudge on Today, linking to Back up, when there are flights newer than the last backup and it is older than 7 days (3 days if storage is not protected). No notifications.

Graduated from the map's fog (all of it was now sharp enough): [Preflight checklist design](10-preflight-checklist-design.md), [Maintenance log depth](11-maintenance-log-depth.md), [Pack health and charge-state reminders](12-pack-health-and-reminders.md), [What a crash does to an aircraft](13-crash-effect-on-aircraft.md), [How a session ends and its summary](14-session-end-and-summary.md), [The after-flying routine at home](15-after-flying-routine.md), [Part 107 weather record](16-part-107-weather-record.md), [Remote ID method and registration shown per mode](17-remote-id-and-registration.md), [Night theme for Sunset bands](18-night-theme.md).
