---
title: Pack health: notes, flags, Retire? hints and reminders
labels: [ready-for-agent]
status: closed
assignee:
blocked_by: [08]
spec: ../logbook-v1.md
---

# 09: Pack health: notes, flags, Retire? hints and reminders

**What to build:** Packs carry dated notes; a puffed or damaged pack is flagged until marked OK again; packs at 150 cycles or flagged get a Retire? hint; packs left Charged or Used too long get quiet lines on Today.

**Blocked by:** 08 (Crashes, reportable accidents and Today)

**Status:** ready-for-agent

**Spec user stories:** 36 (skip flagged), 38, 45 (Pack puffed), 66, 71 (badges), 73–75 (see [the v1 spec](../logbook-v1.md)).

- [x] The pack page has a newest-first timeline of pack notes (Puffed, Damaged, OK again, Other + text) with Add, edit and delete.
- [x] Stop has a "Pack puffed" toggle next to the crash flag that saves a Puffed note for that pack.
- [x] A pack is flagged while its latest Puffed/Damaged note has no OK again after it; Start warns lightly on it and the suggestion skips it.
- [x] A Retire? hint shows for a flagged pack or at 150 cycles; "Keep flying" hides the cycle hint until 50 more cycles; a flag's hint clears only with OK again.
- [x] Pack reminders fill their needs-attention slot: one line per reason ("4 packs charged 3+ days", Used 7 days), timed from entering the state, each opening Packs filtered to those packs; Storage and Retired get none.
- [x] Pack cards show badges for reminders, hints and crash checks.
- [x] Data-module tests cover flag logic, hint thresholds with Keep flying and reminder timing with the clock.
