---
title: Preflight checklist design
labels: [wayfinder:grilling]
status: closed
assignee: claude
blocked_by: []
---

## Question

What does the preflight checklist reached from Fly hold and do? Settle the default items for Recreational and Part 107 sessions, whether there is one checklist per session or per flight, how templates are edited under More (add, reorder, per-aircraft or per-mode templates), and whether finishing it gates Start or only records that it was done (and what a skipped checklist leaves on the record).

## Resolution

Resolved 2026-11-28 with the user. New terms **Checklist** and **Preflight check** are in [GLOSSARY.md](../../../GLOSSARY.md).

- **One checklist per flight mode.** The session's mode picks it; there are no per-aircraft or free-named lists.
- **Run once per session**, not per flight.
- **Start is gated, with a way through.**
  - The session's first Start opens the checklist if its preflight check isn't finished.
  - "Start anyway" is always there and records the check as partial or skipped. "Done · Start" appears once every item is ticked.
  - Later Starts in the session are one tap.
  - It can also be opened from Fly before Start.
- **The preflight check is a full snapshot** of the items, saved on the session with each item's tick time, so later edits to the checklist never change past records.
  - Until the session ends, a "Checklist 5/8" chip on Fly reopens it to tick the rest. The session's end (End, a new spot, or a stale close) locks it.
- **Part 107 details stay separate** from the checklist. Session setup collects LAANC/authorization, purpose or client, Remote ID status and weather as data; checklist items are plain ticks, and overlap between them is fine. *(Amended by ticket 17: Remote ID is no longer a setup detail; it comes from the aircraft.)*
- **Editing under More**: add, rename, reorder (drag), delete, and Reset to default. Edits apply from the next session. No sections and no required items.
- **Where it shows**:
  - A Checklist row in the session detail opens the snapshot.
  - Skipped or partial sessions get a small mark in the Flights list.
  - The flights CSV export has a checklist status column (done / partial / skipped).
  - Checklists and preflight checks are in the backup, which holds everything set up.
- **Default Recreational checklist** (8): TRUST cert + registration on me · Airspace checked (B4UFLY / LAANC) · Wind and weather OK · Area clear of people · Props tight, frame intact · Radio, goggles, packs charged · Failsafe set / RTH home point · Remote ID on.
- **Default Part 107 checklist** (12): Remote pilot cert, ID, registration on me · Aircraft registration marked · Airspace + LAANC / waiver in hand · NOTAMs and TFRs checked · Weather meets 107.51 (3 SM, cloud clearance) · Area clear, no flight over people · Crew / visual observer briefed · Aircraft condition checked (107.15) · Props tight, frame intact · Radio, packs charged · Failsafe set / RTH home point · Remote ID broadcasting.
  - It says "checked", not "inspected", because **Inspection** is a maintenance entry kind (Maintenance log depth).
- **No new fog.** The Fly screen, the session detail and the CSV column fold into the existing tickets and the v1 spec.
