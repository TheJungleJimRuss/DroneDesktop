---
title: Backup, restore and the backup nudge
labels: [ready-for-agent]
status: closed
assignee:
blocked_by: [04]
spec: ../logbook-v1.md
---

# 14: Backup, restore and the backup nudge

**What to build:** The pilot can back up everything to one file, restore it onto any device safely, and see storage protection and the last backup date; Today nudges quietly when a backup is overdue.

**Blocked by:** 04 (Field loop: session, Start, Stop, End)

**Status:** ready-for-agent

**Spec user stories:** 1, 99–103, 105, 68 (see [the v1 spec](../logbook-v1.md)).

- [x] Back up writes the data module's own JSON (format marker, backup format version, app version, save time, every record type, a running flight as running) as `drone-logbook-YYYY-MM-DD.txt` (`-HHMM` for a second same-day save) via save picker, else Web Share with files, else download.
- [x] A backup counts (resets Last backup and the nudge) only on a successful save or share, or when the download starts ("Check your Downloads folder").
- [x] Restore picks a file, shows a summary against this device with a warning when the device is newer, offers a safety backup, then replaces everything in one transaction; it's disabled while a flight runs.
- [x] Older formats upgrade step by step through a tested upgrade chain; newer, corrupt or non-logbook files are refused with nothing changed.
- [x] A test fails if any record type in the schema is missing from the backup round trip, so later tickets extend backup as they add records.
- [x] The Backup page under More shows Back up, Export flights (placeholder until the export ticket), Restore, last backup date and storage status (protected / not protected / "Install to Home Screen first" in an iOS Safari tab).
- [x] Today shows a quiet nudge when flights are newer than a backup older than 7 days (3 if unprotected); the first-run empty state offers restore until any data exists.
- [x] A Playwright test backs up, clears data and restores.
