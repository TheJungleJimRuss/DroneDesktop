---
title: Flight filter and Stats
labels: [ready-for-agent]
status: open
assignee:
blocked_by: [12]
spec: ../logbook-v1.md
---

# 13: Flight filter and Stats

**What to build:** One flight filter finds any flight in the Flights tab and drives a Stats page under More with headline numbers, rankings, an airtime chart and crash rate.

**Blocked by:** 12 (Flights tab, session pages and editing)

**Status:** ready-for-agent

**Spec user stories:** 90, 97, 98 (see [the v1 spec](../logbook-v1.md)).

- [ ] The filter covers date range, mode, aircraft, aircraft kind, pack, spot, crashes only, Stop missed only, weather picks, time of day (Morning 5–11, Midday 11–16, Evening 16–20, Night 20–5), length shorter/longer than N minutes, weekday/weekend and text in spot names and Stop notes.
- [ ] With any filter on, Flights shows a flat list of matching flights under date headers, each linking to its session; clearing returns to sessions; sessions without weather never match a weather filter.
- [ ] Stats (under More) shows the filter, headline numbers (flights, airtime, sessions, flying days, crashes, average and longest) split FPV / Camera and Recreational / Part 107, ranked lists per aircraft, pack and spot, an airtime bar chart per week or month, and crashes per 10 flights overall and per aircraft; "Show these flights" opens Flights with the same filter.
- [ ] Stop missed flights count with zero airtime; Stats notes "n Stop missed" linking to that filter.
- [ ] Data-module tests cover each filter dimension and the Stats numbers on a fixture logbook.
