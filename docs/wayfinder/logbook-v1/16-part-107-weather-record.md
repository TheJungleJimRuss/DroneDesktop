---
title: Part 107 weather record
labels: [wayfinder:grilling]
status: closed
assignee: claude
blocked_by: []
---

## Question

Part 107 requires weather to be assessed, not recorded. Does the logbook record weather for Part 107 sessions at all? If so, quick picks (wind, gusts, visibility, ceiling, temperature), a METAR link or fetched report when online, or both; once per session or per flight; and is it ever asked for Recreational sessions?

## Resolution

- **Part 107 records weather as quick picks; Recreational never does.** The law asks for an assessment (§ 107.49, § 107.51), not a record, so the picks are evidence of it. Recreational keeps only its checklist's "Wind and weather OK" tick. *(Amended by ticket 19: Recreational setup also offers the same picks, optional and collapsed by default.)*
- **A weather check** is one set of one-tap picks with the time it was taken:
  - Wind: Calm (under 5 mph), Light (5–10), Moderate (10–20), Strong (over 20), plus a Gusty toggle.
  - Visibility: 3 SM or more / Under 3 SM.
  - Clouds: Clear, Scattered, Overcast, Low ceiling.
  - Temperature: Cold, Mild, Hot.
  - Precipitation: None, Drizzle, Rain, Snow.
- **When:** the first weather check is part of Part 107 session setup. It is skippable and never blocks Start (like Start anyway). A session without one shows "Weather not recorded" and can add it from Fly until the session ends. A "Weather changed" action on Fly adds a later, timed weather check to the same session. Not asked per flight.
- **Below minimums is a quiet note, not a block:** Under 3 SM or Low ceiling shows "Below 107.51 minimums" on the weather check; nothing is stopped.
- **Source is the pilot.** Nothing is fetched or stored from the web. A spot may carry an optional METAR station code (for example KAUS); when it has one, setup shows a link that opens aviationweather.gov for that station. No code, no link.
- **Where it shows:** the session's page in Flights lists its weather checks with times, alongside the other Part 107 details; the Fly summary leaves them out (ticket 14). Weather checks are included in the backup file like other session data.
