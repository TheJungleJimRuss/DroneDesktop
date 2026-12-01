---
title: Papers, registrations and Remote ID
labels: [ready-for-agent]
status: closed
assignee:
blocked_by: [02, 07, 08]
spec: ../logbook-v1.md
---

# 11: Papers, registrations and Remote ID

**What to build:** The pilot keeps their papers in the app, each aircraft carries its registration and Remote ID method, Start shows quiet marks when something is missing or expired, flights remember what was in force, expiries show on Today, and Fly can show a full-screen Papers card.

**Blocked by:** 02 (Aircraft & gear setup and first run), 07 (Part 107 details, weather checks and spots), 08 (Crashes, reportable accidents and Today)

**Status:** ready-for-agent

**Spec user stories:** 5, 40, 49, 52, 67, 83, 84, 86, 87 (see [the v1 spec](../logbook-v1.md)).

- [x] A Papers page under More holds pilot name, pilot registration (number + expiry), TRUST (passed, optional number) and Part 107 certificate (number + recurrent training due).
- [x] Each aircraft has an optional aircraft registration (number + expiry) and a Remote ID method: Standard, Module (pick an RID module gear item with a serial) or FRIA only; moving a module is one pick.
- [x] At Start the aircraft shows a quiet mark with a tap to fix when: Part 107 and no aircraft registration; Recreational and no pilot registration; no Remote ID method; Module with none picked; FRIA only at a spot not marked FRIA; or the applicable registration or recurrent training has expired.
- [x] Each flight snapshots at Start the registration number used and the Remote ID method with module serial; later changes don't alter past flights.
- [x] Expiry lines fill their needs-attention slot from 30 days before expiry, then "Expired"; retired aircraft never show.
- [x] A Papers button on Fly opens a full-screen, large-type, high-contrast card for the session's mode with "Not set" for missing items; also reachable from the Papers page.
- [x] Data-module tests cover every Start-mark condition, snapshots and expiry timing.
