---
title: Wide-screen layouts
labels: [ready-for-agent]
status: closed
assignee:
blocked_by: [12, 16]
spec: ../logbook-v1.md
---

# 17: Wide-screen layouts

**What to build:** From tablet width up the app uses a top bar with a Fly pill, a running-flight band, Today as a board of panels, Packs as a board by charge state, Flights as a session table with the page below, More as panels, and centred dialogs.

**Blocked by:** 12 (Flights tab, session pages and editing), 16 (Put away)

**Status:** ready-for-agent

**Spec user stories:** 110 (see [the v1 spec](../logbook-v1.md)).

- [x] Below 640px the phone layout is unchanged; from 640px the bottom tabs become a top bar with text tabs and a Fly pill at the right.
- [x] A running flight shows as a full-width band under the top bar (pack, aircraft, timer, Stop) on every view except Fly.
- [x] Today is a board: Fly panel largest, plus Ready to fly, Packs, Recent flights, Backup (and Put away line at the top); three columns from 1100px, Fly spanning above two columns on tablet.
- [x] Fly is a focus view with the session's flights beside the console on desktop; Flights is a session table with the picked session page below; Packs is a board with a column per charge state (two by two on tablet); More shows its sections as panels.
- [x] New session, Stop and pickers are centred dialogs instead of bottom sheets.
- [x] Checked with web-runtime-verification at phone, tablet and desktop widths: no horizontal overflow, zero console errors.
