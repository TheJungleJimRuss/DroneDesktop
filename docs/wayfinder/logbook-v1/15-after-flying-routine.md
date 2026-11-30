---
title: The after-flying routine at home
labels: [wayfinder:grilling]
status: closed
assignee: claude
blocked_by: [12, 13, 14]
---

## Question

What does the app offer once you are home after a session: a guided list (set used packs to Charged or Storage, turn crash notes into maintenance entries, fix missed Starts or Stops, back up) or separate prompts on Today? Settle its order, which steps are skippable, whether it appears by itself after a session ends, and how it uses the Back up action and nudge already decided in Backup file format and restore flow.

## Resolution

Resolved 2026-11-30 with the user. New term **Put-away** is in [GLOSSARY.md](../../../GLOSSARY.md); it also settles when a storage charge counts as a cycle.

- **Shape:** a short checklist on the session, called **Put away**, not a wizard and not separate prompts. Each row ticks itself off as soon as what it points at is resolved, wherever that happens (e.g. a pack set to Charged from Packs).
- **Where it shows, nothing pops up:**
  - On Fly, under the session summary right after End, so it can be done at the field.
  - On Today, as one quiet line **above** needs attention: "Put away <spot> session · 3 left". It opens the same list. On desktop it is a line at the top of the Today board.
  - On the session's page in Flights while it is open.
- **One combined list:** when several sessions end before put-away, the Today line and list cover every ended session since the last put-away ("Put away 2 sessions · 5 left"), with their packs merged and one backup row. A resumed session is not ended and adds nothing until it ends.
- **Rows, in order** (a row shows only when it has something to do):
  1. **Stop missed** flights: "Fix end time" opens the flight.
  2. **Reportable accident** from these sessions: Mark reported.
  3. **Crash checks** on aircraft (Log repair / Checked, it's fine) and on packs (Looks fine / Retire), as inline actions; tapping the row opens the item.
  4. **Used packs:** "4 packs used: Charge all / Store all", with each pack listed so one can be switched to the other before confirming. Packs already set elsewhere drop out.
  5. **Back up**, last so the file holds the fixes, whenever the sessions added flights since the last backup. It ticks only when the backup counts (as in [Backup file format and restore flow](09-backup-format-and-restore.md)).
- **Skipping:** every row is optional. "Done for now" clears the Put away line and list. The line also clears when every row is done. Anything still open keeps its usual line: needs attention (accident, crash checks, Inspection due, pack reminders) and the 7-day backup nudge. The put-away does not replace them, so a skipped item is never lost.
- **Cycles:** setting a Used pack to Charged or to Storage adds one cycle (both are a charge after use). Storage → Charged later adds none. This holds everywhere a pack's charge state is set, not only in Put away.
