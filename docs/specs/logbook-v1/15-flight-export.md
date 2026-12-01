---
title: Flight export CSV
labels: [ready-for-agent]
status: closed
assignee:
blocked_by: [06, 07, 11, 14]
spec: ../logbook-v1.md
---

# 15: Flight export CSV

**What to build:** From the Backup page the pilot exports chosen flights as a CSV for spreadsheets and clients.

**Blocked by:** 06 (Preflight checklist), 07 (Part 107 details, weather checks and spots), 11 (Papers, registrations and Remote ID), 14 (Backup, restore and the backup nudge)

**Status:** ready-for-agent

**Spec user stories:** 104 (see [the v1 spec](../logbook-v1.md)).

- [x] Export flights picks a date range (default all) and All / Recreational / Part 107.
- [x] Columns: date, spot, mode, aircraft, pack, start, stop, duration, crash, note, checklist status (done / partial / skipped); Part 107 rows add authorization, purpose or client, Remote ID (from the flight snapshot) and weather.
- [x] Saved with the same save / share / download fallbacks as the backup, as a `.csv` with a text MIME type.
- [x] Data-module tests check headers, escaping and Part 107 columns on fixtures.
