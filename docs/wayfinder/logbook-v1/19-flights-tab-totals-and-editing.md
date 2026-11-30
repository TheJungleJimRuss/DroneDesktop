---
title: Flights tab totals, search and editing
labels: [wayfinder:grilling]
status: closed
assignee: claude
blocked_by: []
---

## Question

What does the Flights tab hold beyond the plain list now that sessions end and have summaries (How a session ends and its summary)? Is the list grouped by session (each row opening its session page) or flat by flight? Which totals does it show (airtime per aircraft, per pack, per flight mode, per period), and where? What search or filters are there (spot, aircraft, mode, crashes, Stop missed)? How is a Stop missed flight fixed, how is a flight added by hand for a missed Start, and what else can be edited or deleted afterwards (times, pack, aircraft, crash flag, a session's spot or mode, merging or splitting sessions)?

## Resolution

Resolved 2026-11-30 with the user. Terms are in [GLOSSARY.md](../../../GLOSSARY.md) (**Stats**, **Flight filter**).

- **The list is sessions, then flights.** Each row in Flights is a session (date, spot, mode, flights, airtime, a crash or Stop missed mark); tapping it opens the session's page (its summary, ticket 14), which lists its flights; tapping a flight opens its detail.
  - **Desktop** (amends ticket 08's flight table): Flights is a table of sessions, and the picked session's page shows below it.
- **Flight filter**: one set of filters shared by Flights and Stats:
  - date range and flight mode (as in the flight export)
  - aircraft, aircraft kind (FPV / Camera), pack, spot
  - Crashes only, Stop missed only
  - weather (any recorded pick: wind, gusts, visibility, clouds, temperature, precipitation)
  - time of day by flight start (Morning 5–11, Midday 11–16, Evening 16–20, Night 20–5), flight length (shorter or longer than N minutes), weekday or weekend
  - a text search matching spot names and Stop notes
  - With any filter on, Flights switches to a flat list of matching flights under date headers, each linking to its session; clearing the filters returns to sessions.
- **Weather on Recreational** (amends ticket 16, which said Recreational never records it): Recreational session setup offers the same weather picks, optional and collapsed by default; Part 107 keeps them in setup as decided. Sessions without weather never match a weather filter.
- **Stats** is a page under More (not a strip on Flights) with the flight filter at the top; "Show these flights" opens Flights with the same filters on. It shows:
  - headline numbers: flights, airtime, sessions, flying days, crashes, average and longest flight, each split FPV / Camera and Recreational / Part 107
  - ranked lists per aircraft, per pack and per spot (flights, airtime, crashes), rows opening the item page
  - an airtime-over-time bar chart (per week or month across the range)
  - crash rate: crashes per 10 flights, overall and per aircraft
  - Aircraft and pack pages keep their own totals beside their timelines (tickets 11, 12).
- **Stop missed** flights count as flights with zero airtime until fixed; Stats notes "n Stop missed", linking to that filter. Its row says "Stop missed · Fix"; Fix asks for an end time or a duration, plus the usual crash flag and note.
- **Add flight**: a session's page (and Fly during a session) has Add flight: aircraft, pack, start and end or duration, crash, note; it joins that session. There is no adding a whole past session.
- **Editing a flight**: start and end time or duration, aircraft, pack, crash flag and note. Moving a flight to another session is done by merge or split, not per flight.
- **Edits correct records only; nothing ripples into current states.** A pack's charge state stays as it is. Derived counts (totals, inspection count, airtime) are recomputed. Adding a crash raises crash checks (and the Part 107 question) only when it is the aircraft's or pack's latest flight; removing a crash clears its open crash checks and an unreported reportable accident.
- **Editing a session**: its spot (saved or new), its flight mode and Part 107 details, including weather, can be changed or filled in afterwards.
  - **Merge**: two sessions on the same day merge into the earlier one; its spot, mode, Part 107 details and preflight check win, and the pilot is told what is dropped.
  - **Split**: a session splits at a chosen flight into two sessions with the same spot and mode; the preflight check and Part 107 details stay with the first.
- **Deleting**: Delete flight on its detail and Delete session on its page (with its flights, preflight check and Part 107 details), each after a confirm naming what goes. No undo bin; the backup is the safety net.
