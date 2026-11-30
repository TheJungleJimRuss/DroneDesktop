---
title: Field session walkthrough
labels: [wayfinder:grilling]
status: closed
assignee: claude
blocked_by: []
---

## Question

Walk through a real flying day from packing the bag to getting home: when do you pick up the phone, what do you need to see or record at each moment (charge state, which packs are flown, which aircraft, crashes, spot), and under what conditions (gloves, sun, one hand, between packs)? The answer is the core loop and the job of the app's first screen.

## Resolution

Resolved 2026-11-20 with the user.

- **Flying days are mixed**: FPV days with many short packs, and camera days with a few long flights.
- **Before leaving home**, the app shows which packs are charged and which aircraft need attention.
- **At the spot**, a day starts with a spot (saved spots; GPS suggests the nearest) and a **flight mode** chosen per day:
  - **Recreational** is the default and asks for nothing more.
  - **Part 107** is opted into. It records airspace / LAANC authorization, purpose or client, Remote ID status and weather once per day, and shows the aircraft's FAA registration. *(Amended by ticket 17: Remote ID comes from the aircraft and is snapshotted per flight; setup no longer asks it.)*
- **Each pack** gets timed taps:
  - **Start** is one tap. It reuses the day's details and the last aircraft, and suggests the next ready pack; either can be changed with a tap.
  - **Stop** records a crash flag and a short note. Damage details come later as maintenance.
- **A missed Start or Stop** leaves the flight shown as running; its start/end times are edited by hand afterwards.
- **Part 107 moves into scope.** This redraws the destination; it was ruled out at charting.
- **Left open (moved to the map's fog):** what a crash does to an aircraft's state, how a day ends, what is done at home after flying, and where weather comes from.
