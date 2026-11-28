---
title: Pack health and charge-state reminders
labels: [wayfinder:grilling]
status: closed
assignee: claude
blocked_by: []
---

## Question

Beyond cycles, what pack health does the logbook track (resting voltage, internal resistance, puffing or damage notes, age), when and where is it entered, and does any of it suggest retiring a pack? Then: which charge-state reminders fire (e.g. a pack left Used or Charged for N days, Storage overdue before a long gap), with what thresholds, and where do they show (Today, Packs) given the backup nudge is a quiet in-app line, not a notification?

## Resolution

Resolved 2026-11-28 with the user. New terms (pack note, flagged pack, Retire? hint, pack reminder) are in [GLOSSARY.md](../../../GLOSSARY.md).

- **Health data is light.** A pack's page shows its cycles, its age (from the date it was added) and a newest-first timeline of **pack notes**. There are no measurements: no internal resistance and no resting voltage.
- **A pack note** is a date, a one-tap kind (**Puffed, Damaged, OK again, Other**) and free text. It is added with "Add note" on the pack's page in Packs, or with a **"Pack puffed"** toggle next to the crash flag at Stop, which saves a Puffed note for that flight's pack. Notes can be edited and deleted.
- **Flagged pack:** a pack whose latest Puffed or Damaged note has no OK again note after it. Start on a flagged pack shows a light warning (the same as a Used pack) but is not blocked, and Start's pack suggestion skips it.
- **Retire? hint:** a quiet line for a pack that is flagged or has reached **150 cycles**. That one number applies to every pack, with no setting, like the 25-flight Inspection due.
  - "Keep flying" hides the cycle hint until 50 more cycles (200, 250, …).
  - A flag's hint clears only with an OK again note.
  - Retiring is always the pilot's tap.
- **Pack reminders** (charge state), counted from when the pack entered the state:
  - **Charged for 3 days** without a flight: "store them".
  - **Used for 7 days**: "charge or store them".
  - Storage and Retired packs get no reminder.
- **Separate from a pack's Crash check** ([What a crash does to an aircraft](13-crash-effect-on-aircraft.md)). That check comes from a crash and clears with "Looks fine". A flag comes from a Puffed or Damaged note and clears with OK again.
- **Where they show:** no notifications. Quiet lines go under "needs attention" on Today (and the before-leaving-home view), one line per reason, e.g. "4 packs charged 3+ days". Tapping that line opens Packs filtered to those packs. Retire? hints are one line per pack. The pack's card in Packs carries a small badge for any reminder or hint.
  - Order in needs attention: 1 Reportable accidents, 2 Aircraft Crash check, 3 Pack Crash check, **4 Retire? hints**, 5 Inspection due, **6 Pack reminders**.
- **For The after-flying routine at home (15):** the Used and Charged reminders are the at-home prompts for setting packs to Charged or Storage. That ticket decides whether its routine replaces them or links to them.
