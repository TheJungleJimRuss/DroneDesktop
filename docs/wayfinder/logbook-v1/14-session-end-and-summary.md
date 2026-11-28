---
title: How a session ends and its summary
labels: [wayfinder:grilling]
status: closed
assignee: claude
blocked_by: []
---

## Question

How does a session end: an explicit End session tap on Fly, automatically after a gap with no flights, at midnight, or by starting a session at another spot? What happens to a running flight or a missed Stop when it ends, and what does the session summary show (flights, airtime, packs used, crashes, Part 107 details) and where (Fly after End, Flights)?

## Resolution

Resolved 2026-11-28 with the user. Terms are in [GLOSSARY.md](../../../GLOSSARY.md) (**Session summary**, **Stale close**, **Stop missed**).

- **Three ways a session ends:**
  - The **End** tap on Fly (the normal way).
  - **Starting a session at another spot** ends the running one.
  - **Stale close**: no Start or Stop for 3 hours, or the calendar day has changed. The app ends the session at its last Stop and says once on Fly: "Session at <spot> ended at <time>". A session never carries overnight, and the app stops opening on Fly.
- **A running flight at the end:**
  - End opens that flight's Stop sheet first (crash flag, note, end time defaulting to now and editable), then ends the session.
  - Stale close keeps the flight with no end time and marks it **Stop missed**. Its pack still goes to Used. It is fixed by hand in Flights.
- **Resume**: when the last session was at the same spot, in the same mode, on the same day, starting a session on Fly offers "Resume <spot> session" instead of a new one.
- **Session summary** shows:
  - the number of flights, total and longest airtime, and the session's start and end time
  - the packs and aircraft flown, with airtime each
  - crashes and Stop notes
  - any Stop missed flights
- **Where it shows:**
  - On Fly right after End. Done returns to start-session. On desktop this is in the Fly panel or view.
  - Afterwards, as the session's page in Flights. That page also shows the Part 107 details (airspace/LAANC, purpose or client, Remote ID, weather). The Fly summary leaves them out.
- **Left to After-flying routine at home**: whether the summary leads into the at-home steps (charging packs, crash notes into maintenance, backup).
