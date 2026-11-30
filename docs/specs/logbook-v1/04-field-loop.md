---
title: Field loop: session, Start, Stop, End
labels: [ready-for-agent]
status: open
assignee:
blocked_by: [03]
spec: ../logbook-v1.md
---

# 04: Field loop: session, Start, Stop, End

**What to build:** At the field the pilot starts a Recreational session at a spot, starts a flight with one tap (suggested aircraft and pack), watches the timer in the sunset arch, stops it with a crash flag and note, and ends the session. A running flight survives reloads and shows a Stop bar on every other tab.

**Blocked by:** 03 (Packs: add, charge states, cycles and fits)

**Status:** ready-for-agent

**Spec user stories:** 17–19, 27, 35–39, 41–46, 51 (see [the v1 spec](../logbook-v1.md)).

- [ ] Session setup picks a saved spot (GPS suggests the nearest when allowed) or creates a new one; Recreational is the default mode with no other fields.
- [ ] Start reuses the last aircraft and suggests the least recently flown Charged pack that fits it, falling back to a fitting Used pack; tapping either opens a picker with fitting packs first.
- [ ] Starting on a Used pack shows a light warning and adds no cycle; flying a pack that doesn't fit offers "Fits <aircraft> from now on".
- [ ] The running flight is stored as its start time, shown in the striped sunset arch on Fly, and as a Wine pill bar with timer and Stop above the tab bar on other tabs; a reload or killed app restores it; the update banner is held back while it runs.
- [ ] Stop records a crash flag and short note and sets the pack to Used in one transaction.
- [ ] Fly lists this session's flights; End opens the running flight's Stop sheet first (end time defaults to now, editable), then ends the session; starting a session at another spot ends the running one.
- [ ] Data-module tests cover suggestion order and fallbacks, Stop's side effects and the end rules; a Playwright test runs first aircraft → add packs → session → Start → Stop → End at phone width.
