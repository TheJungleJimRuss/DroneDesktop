---
title: Crashes, reportable accidents and Today
labels: [ready-for-agent]
status: closed
assignee:
blocked_by: [04, 07]
spec: ../logbook-v1.md
---

# 08: Crashes, reportable accidents and Today

**What to build:** A crash puts quiet crash checks on the aircraft and pack; a Part 107 crash asks the reporting question and can create a reportable accident with a deadline. Today becomes the at-home view: charged packs split FPV / camera, Used packs, the running session, and needs attention in the spec's order.

**Blocked by:** 04 (Field loop: session, Start, Stop, End), 07 (Part 107 details, weather checks and spots)

**Status:** ready-for-agent

**Spec user stories:** 47, 62–65, 76–78 (checks and clearing), 69 (see [the v1 spec](../logbook-v1.md)).

- [x] Stop with a crash sets a crash check on the aircraft and pack; repeated crashes add up ("Crash check · 2 crashes"); Start shows a small mark on them, never a block.
- [x] An aircraft's check clears with "Checked, it's fine" (dated on the crash); a pack's with "Looks fine" or Retire. (Clearing by a linked maintenance entry arrives with the maintenance ticket.)
- [x] On Part 107 sessions a crash asks "Anyone hurt, or over $500 damage to other property?" (default No); Yes creates a reportable accident shown on Today as "Report by <date>" (10 days), then Overdue; Mark reported records a date and optional reference; the answer is editable on the flight.
- [x] Today shows charged packs split FPV / camera by fits (both when a pack fits both, a "No aircraft" line), Used packs, a card for the running session, and needs attention.
- [x] Needs attention is one ordered list built by the data module with slots for: reportable accidents, aircraft crash checks, pack crash checks, Retire? hints, Inspection due, expiry lines, pack reminders; retired items never show. Later tickets fill their slots.
- [x] No notifications of any kind.
- [x] Data-module tests cover crash-check counting and clearing, the accident deadline with the clock, and needs-attention order.
