---
title: Maintenance log depth
labels: [wayfinder:grilling]
status: closed
assignee: claude
blocked_by: []
---

## Question

What is a maintenance entry for an aircraft or gear? Settle which events exist (repair, part swap, firmware update, inspection, prop change), whether parts, costs or photos are recorded, whether an entry can link to the crash or flight that caused it, and what an aircraft's or gear's page shows of its history.

## Resolution

Resolved 2026-11-28 with the user. New terms (maintenance entry, inspection, inspection due) are in [GLOSSARY.md](../../../GLOSSARY.md).

- **A maintenance entry** belongs to one aircraft or one piece of gear and records:
  - a **date**,
  - a **kind**, picked with one tap from a fixed list: Repair, Part swap, Firmware, Inspection, Other (a prop change is a Part swap),
  - a free **note**,
  - an optional free-text **parts** line (e.g. "2× 5" props, new XT60"). There is no parts inventory.
- **Not recorded:** cost, photos (they would bloat the backup) and a firmware version field. A firmware version goes in the note.
- **Crash link:** an aircraft's entry of any kind may link to one of that aircraft's crashed flights. The crashed flight then shows the linked entry. Gear entries have no link, since gear has no flights. What a link does to the crash (clears a check flag or not) is left to What a crash does to an aircraft.
- **Adding an entry:** "Add entry" on the aircraft or gear page under More, and "Log repair" on a crashed flight's detail, which opens a new entry already linked to that crash.
- **Editing:** entries can be edited and deleted (with a confirm). Deleting an Inspection brings the count back to the previous one.
- **Inspection due:** every aircraft comes due for an inspection after **25 flights** since its last Inspection entry, or since it was added. Only an Inspection entry resets the count, not a Repair or anything else. There's no setting and no per-aircraft switch. Gear has no schedule.
  - Once due, the aircraft shows a quiet "Inspection due" line under "needs attention" on Today (and the before-leaving-home view). Start isn't blocked and shows no warning.
- **Item page:** an aircraft's page shows totals at the top (flights, airtime, flights since inspection) and an "Add entry" button. Below them is one newest-first timeline of its maintenance entries and crashed flights; a linked crash shows its entry. A gear page shows the same timeline with entries only.
- **Retired aircraft and gear:** either can be marked Retired, which hides it from the Start pickers and from Today. Its page, entries and flights are kept, the same way a pack's Retired state works.
- **For What a crash does to an aircraft:** "needs attention" now includes "Inspection due". That ticket still decides what a crash adds to it and whether a linked entry clears it.
