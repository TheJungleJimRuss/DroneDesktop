---
title: Desktop layout adaptation
labels: [wayfinder:prototype]
status: closed
assignee: claude
blocked_by: []
---

## Question

How does the chosen phone layout (Tabs: Today, Flights, Fly, Packs, More, plus the running-flight bar) adapt at tablet and desktop widths? For example, a side rail in place of the tab bar, or Fly kept as a persistent side panel next to the other views. Prototype it as greyscale wireframes building on `prototypes/navigation-layout/` variant A, and pick one.

## Resolution

Resolved 2026-11-28 with the user, who picked **C · Top bar + board** over A (Side rail) and B (Fly dock). Prototype: [prototypes/desktop-layout/index.html](../../../prototypes/desktop-layout/index.html) (`?variant=A|B|C`; run `prototype-desktop-layout` from `.claude/launch.json`, port 5176). Breakpoints in the wireframe: phone below 640px, tablet 640–1099px, desktop from 1100px.

- **Phone stays as decided** in Navigation and home screen layout: below tablet width the five bottom tabs are unchanged.
- **Top bar**: from tablet width up, the bottom tab bar becomes a bar across the top with Today, Flights, Packs and More as text tabs, and **Fly as a pill button at its right end**.
- **Running flight**: a full-width band under the top bar with pack, aircraft, timer and Stop, on every view except Fly (replaces the phone's Stop bar).
- **Today becomes a board** of panels: Fly (session console, Start/Stop, this session's flights) as the biggest panel, plus Ready to fly, Packs (chips by charge state), Recent flights and Backup. Three columns on desktop; on tablet the Fly panel spans the full width above two columns.
- **Fly** is a focus view: the console, with this session's flights beside it on desktop. The preflight checklist is still reached from Fly.
- **Flights** is a table (date, spot, mode on desktop, aircraft, pack, time, crash) with the picked flight's detail below.
- **Packs** is a board with one column per charge state (Charged, Used, Storage, Retired; two by two on tablet); tapping a pack moves it on.
- **More** shows Aircraft & gear, Checklists and Backup side by side as panels instead of a list of rows.
- Dialogs (new session, Stop, pickers) are centred dialogs from tablet width up instead of bottom sheets.
- Greyscale only: Sunset bands styling goes on top when building.
