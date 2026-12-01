---
title: Part 107 details, weather checks and spots
labels: [ready-for-agent]
status: closed
assignee:
blocked_by: [04]
spec: ../logbook-v1.md
---

# 07: Part 107 details, weather checks and spots

**What to build:** Session setup offers Part 107 with its authorization and purpose details and a weather check of one-tap picks; weather can be added or updated from Fly; Recreational can record weather optionally; spots can be edited with a METAR station.

**Blocked by:** 04 (Field loop: session, Start, Stop, End)

**Status:** ready-for-agent

**Spec user stories:** 20–25, 48, 87 (FRIA tick), 18 (see [the v1 spec](../logbook-v1.md)).

- [x] Session setup offers Recreational (default) or Part 107; Part 107 asks airspace / LAANC authorization and purpose or client.
- [x] A weather check has the spec's picks (wind band + Gusty, visibility, clouds, temperature, precipitation) and a time; it is skippable in Part 107 setup and optional and collapsed in Recreational setup.
- [x] Under 3 SM or Low ceiling shows "Below 107.51 minimums"; nothing is blocked.
- [x] A session without weather shows "Weather not recorded" on Fly with a way to add it until the session ends; "Weather changed" adds a later timed check.
- [x] A Spots page under More edits a spot's name, optional METAR station and FRIA tick, and deletes only unused spots; with a station set, setup shows a link to aviationweather.gov for it.
- [x] Data-module tests cover weather checks per session, the minimums note and the spot delete guard.
