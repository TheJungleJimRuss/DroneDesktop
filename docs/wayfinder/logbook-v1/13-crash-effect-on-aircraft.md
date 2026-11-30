---
title: What a crash does to an aircraft
labels: [wayfinder:grilling]
status: closed
assignee: claude
blocked_by: [11]
---

## Question

When Stop is flagged as a crash, what happens to that aircraft: nothing, a 'needs check' flag, or grounded until a maintenance entry clears it? Does a crash also mark the pack (check or retire)? Define 'aircraft needing attention' for the before-leaving-home view and Today, and how a Part 107 crash prompts the reportable-accident test and its 10-day deadline.

## Resolution

Resolved 2026-11-28 with the user. New terms (**Crash check**, **Needs attention**) are in [GLOSSARY.md](../../../GLOSSARY.md).

- **A crash sets a Crash check** on the aircraft and on the pack that were flying. Nothing is grounded or blocked:
  - Start still suggests them, with a small "Crash check" mark in the picker; no question is asked.
  - Another crash before the check is cleared adds to it: one line reading "Crash check · 2 crashes". Clearing clears all of that item's open crash checks.
  - Unflagging a crash later (editing the flight) removes the checks it set.
- **Clearing an aircraft's Crash check:** any maintenance entry linked to that crash (e.g. via "Log repair"), or a "Checked, it's fine" tap with no entry, recorded on the crash with its date.
- **Clearing a pack's Crash check:** "Looks fine", or setting the pack Retired. The crash never changes charge state (Stop still sets Used). The mark shows on the pack in Packs as well as on Today.
- **Part 107 crash → reportable-accident test:** on a Part 107 session, flagging a crash on Stop adds one question: "Anyone hurt, or over $500 damage to other property?", default No. Recreational sessions don't ask.
  - Yes makes it a **reportable accident** with a line on Today: "Report by <date>" (10 days), reading **Overdue** after that.
  - "Mark reported" ends the line and records the date reported and an optional reference (e.g. DroneZone number).
  - The Yes/No answer can be changed later on the flight's detail.
- **Needs attention** (Today and the before-leaving-home view), top to bottom:
  1. Reportable accidents (days left, or Overdue)
  2. Aircraft Crash check
  3. Pack Crash check
  4. Aircraft Inspection due (from Maintenance log depth)
  5. Expiry lines: registrations and Part 107 recurrent training, 30 days out *(added by ticket 17)*
  Retired aircraft and packs never show.
- **For Pack health and charge-state reminders:** a pack's Crash check is the crash-related health signal; that ticket decides any other health notes and reminders, and where they sit relative to this list.
- **For The after-flying routine at home:** open Crash checks and an unreported accident are candidates for its steps.
