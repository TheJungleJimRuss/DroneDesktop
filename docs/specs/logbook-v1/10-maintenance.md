---
title: Maintenance log and Inspection due
labels: [ready-for-agent]
status: closed
assignee:
blocked_by: [08]
spec: ../logbook-v1.md
---

# 10: Maintenance log and Inspection due

**What to build:** Aircraft and gear get a maintenance log; a repair linked to a crash clears its crash check; aircraft come due for inspection every 25 flights; item pages show totals and a timeline.

**Blocked by:** 08 (Crashes, reportable accidents and Today)

**Status:** ready-for-agent

**Spec user stories:** 78 (linked entry), 79–82, 85 (see [the v1 spec](../logbook-v1.md)).

- [x] Add entry on an aircraft or gear page: date, kind (Repair, Part swap, Firmware, Inspection, Other), note, optional parts line; entries are editable and deletable with a confirm.
- [x] "Log repair" on a crashed flight opens a new entry linked to that crash; the flight shows its linked entry; any linked entry clears that aircraft's crash check.
- [x] An aircraft is Inspection due after 25 flights since its last Inspection entry or since it was added, filling its needs-attention slot; only Inspection entries reset the count, and deleting one restores the previous count.
- [x] The aircraft page shows totals (flights, airtime, flights since inspection), Add entry, Packs that fit, and a newest-first timeline of entries and crashed flights; the gear page shows entries only.
- [x] Data-module tests cover the inspection count, delete-restores-count and crash-check clearing by link.
