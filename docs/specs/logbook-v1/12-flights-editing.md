---
title: Flights tab, session pages and editing
labels: [ready-for-agent]
status: closed
assignee:
blocked_by: [05, 07, 08]
spec: ../logbook-v1.md
---

# 12: Flights tab, session pages and editing

**What to build:** The Flights tab lists sessions; each session has a page with its summary, flights and Part 107 details; flights and sessions can be fixed, added, edited, merged, split and deleted without scrambling current pack or aircraft states.

**Blocked by:** 05 (Session end rules and summary), 07 (Part 107 details, weather checks and spots), 08 (Crashes, reportable accidents and Today)

**Status:** ready-for-agent

**Spec user stories:** 50, 88, 89, 91–96 (see [the v1 spec](../logbook-v1.md)).

- [ ] Flights lists sessions newest first (date, spot, mode, flights, airtime, crash / Stop missed / skipped-checklist marks); a session page shows the summary, flights, Part 107 details, weather checks with times and the preflight check; a flight opens its detail.
- [ ] Stop missed rows read "Stop missed · Fix"; Fix asks for an end time or duration, crash flag and note.
- [ ] Add flight (session page, and Fly during a session): aircraft, pack, start and end or duration, crash, note.
- [ ] Edit a flight's times, aircraft, pack, crash flag, note and snapshots; edit a session's spot, mode, Part 107 details and weather.
- [ ] Edits never change charge states; derived counts recompute; adding a crash raises checks (and the Part 107 question) only if it is that aircraft's or pack's latest flight; removing a crash clears its open checks and an unreported accident.
- [ ] Merge two same-day sessions into the earlier (its spot, mode, details and preflight check win; the pilot is told what is dropped); split a session at a flight (preflight check and details stay with the first).
- [ ] Delete flight / Delete session after a confirm naming what goes.
- [ ] Data-module tests cover every no-ripple rule, merge and split.
