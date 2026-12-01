---
title: Preflight checklist
labels: [ready-for-agent]
status: closed
assignee:
blocked_by: [04]
spec: ../logbook-v1.md
---

# 06: Preflight checklist

**What to build:** Each flight mode has an editable checklist. The session's first Start opens it, "Start anyway" always gets through, a chip reopens it until the session ends, and the session keeps a locked snapshot.

**Blocked by:** 04 (Field loop: session, Start, Stop, End)

**Status:** ready-for-agent

**Spec user stories:** 28–34 (see [the v1 spec](../logbook-v1.md)).

- [x] Default checklists exist: 8 Recreational items and 12 Part 107 items, worded as in the spec's source ticket 10.
- [x] The session's first Start opens the checklist if its preflight check isn't finished; "Done · Start" appears once all items are ticked; "Start anyway" is always there and records partial or skipped. Later Starts are one tap.
- [x] The checklist can be opened from Fly before Start; a "Checklist 5/8" chip reopens it until the session ends, which locks the snapshot.
- [x] The preflight check stores a snapshot of the items with each tick time; editing the checklist never changes past snapshots.
- [x] Checklists under More: add, rename, drag to reorder, delete, Reset to default; edits apply from the next session.
- [x] A Testing Library test covers the gate and Start anyway; data-module tests cover snapshot locking and status (done / partial / skipped).
