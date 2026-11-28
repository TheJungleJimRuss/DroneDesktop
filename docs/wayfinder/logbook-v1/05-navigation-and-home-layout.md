---
title: Navigation and home screen layout
labels: [wayfinder:prototype]
status: closed
assignee: claude
blocked_by: [01, 02]
---

## Question

What is the app's structure on a phone: the first screen, how you get to flights, batteries, aircraft & gear and checklists, and how logging a flight is reached from anywhere? Prototype 2–3 layouts as neutral greyscale wireframes, built around the core loop from Field session walkthrough, and pick one. The visual direction comes after, on top of the chosen layout (reordered 2026-11-28 at the user's request).

## Resolution

Resolved 2026-11-28 with the user, who picked layout **A · Tabs** over B (One home) and C (Two modes). Prototype: [prototypes/navigation-layout/index.html](../../../prototypes/navigation-layout/index.html) (`?variant=A|B|C`; run `prototype-navigation-layout` from `.claude/launch.json`, port 5174).

- **Five bottom tabs**: Today, Flights, **Fly** (raised centre button), Packs, More.
- **Today** is the at-home view: packs charged (FPV / camera), packs left Used, and aircraft or gear needing attention. While a session runs, it also shows a card for that session.
- **Fly** holds the core loop: start a session (spot, flight mode), then Start with a suggested aircraft and pack (tap either to change it), and Stop with crash flag and note. It also lists this session's flights and has an End button.
- **The preflight checklist is reached from the Fly screen**, not from More. Its contents and whether it gates Start are still open (checklist fog on the map).
- **More** holds Aircraft & gear, checklist templates and Backup, each as a list row that opens a page.
- **Logging from anywhere**: the Fly tab is always one tap away. While a flight runs, a bar with the timer and Stop sits above the tab bar on every other tab.
- **Launch tab**: Today when no session is running; Fly while one is.
- Greyscale only: the visual direction goes on top of this layout in Visual direction prototypes.
