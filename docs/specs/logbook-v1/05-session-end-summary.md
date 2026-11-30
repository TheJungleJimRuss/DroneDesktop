---
title: Session end rules and summary
labels: [ready-for-agent]
status: open
assignee:
blocked_by: [04]
spec: ../logbook-v1.md
---

# 05: Session end rules and summary

**What to build:** Sessions end cleanly however the day goes: a forgotten session closes itself, a flight left running becomes Stop missed, a same-day return to the spot offers Resume, and End shows a session summary on Fly. The app opens on Fly while a session runs and on Today otherwise.

**Blocked by:** 04 (Field loop: session, Start, Stop, End)

**Status:** ready-for-agent

**Spec user stories:** 26, 53–56, 109 (see [the v1 spec](../logbook-v1.md)).

- [ ] Stale close: with no Start or Stop for 3 hours, or after the calendar day changes, the session ends at its last Stop and Fly says once "Session at <spot> ended at <time>".
- [ ] A flight running at a stale close is kept with no end time, marked Stop missed, and its pack goes to Used.
- [ ] Starting a session at the same spot, same mode, same day as the last one offers "Resume <spot> session".
- [ ] After End, Fly shows the summary: flight count, total and longest airtime, start and end time, packs and aircraft with airtime each, crashes, Stop notes, Stop missed flights; Done returns to start-session.
- [ ] The app launches on Fly while a session runs and on Today otherwise.
- [ ] Data-module tests with the injected clock cover both stale-close triggers, Stop missed and Resume eligibility; the summary query is tested.
