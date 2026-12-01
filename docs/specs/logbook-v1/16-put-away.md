---
title: Put away
labels: [ready-for-agent]
status: closed
assignee:
blocked_by: [08, 09, 12, 14]
spec: ../logbook-v1.md
---

# 16: Put away

**What to build:** After a session ends, a skippable Put away list gathers the chores (fix Stop missed flights, report an accident, clear crash checks, charge or store Used packs, back up) on Fly, on Today and on the session page; rows tick themselves wherever the chore gets done.

**Blocked by:** 08 (Crashes, reportable accidents and Today), 09 (Pack health: notes, flags, Retire? hints and reminders), 12 (Flights tab, session pages and editing), 14 (Backup, restore and the backup nudge)

**Status:** ready-for-agent

**Spec user stories:** 57–60 (see [the v1 spec](../logbook-v1.md)).

- [x] Under the summary on Fly, Put away shows rows in order, each only when it has something to do: Stop missed (Fix end time), reportable accident (Mark reported), crash checks with inline actions, Used packs ("Charge all / Store all" with per-pack switch), Back up (when flights are newer than the last backup).
- [x] Rows tick themselves when the item is resolved anywhere in the app; Back up ticks only when the backup counts.
- [x] Today shows one quiet line above needs attention ("Put away <spot> session · 3 left" or "Put away 2 sessions · 5 left") combining every ended session since the last put-away; a resumed session adds nothing until it ends; the session page shows the list while open.
- [x] "Done for now" clears the line and list; open items keep their usual needs-attention lines and the backup nudge.
- [x] Data-module tests cover row derivation, auto-ticking, combining sessions and Done for now; the Playwright field loop extends to Put away.
