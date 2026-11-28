---
title: "Core terms: flight, session, cycle, charge state"
labels: [wayfinder:grilling]
status: closed
assignee: claude
blocked_by: []
---

## Question

Pin down the domain language in `GLOSSARY.md`. Is a flight one pack, or can one pack span several flights? Is there a session (a day at a spot) that groups flights? What counts as a battery cycle, and who changes a pack's charge state (ready / storage / needs charge / retired) and when? What is the difference between aircraft and gear? Name the per-day grouping (session, day, outing) and the flight mode (recreational vs Part 107), now that Field session walkthrough has made both real.

## Resolution

Resolved 2026-11-20 with the user. The terms are defined in [GLOSSARY.md](../../../GLOSSARY.md); these are the choices behind them.

- **Flight** is one Start to Stop on one pack. **Session** groups flights by one spot and one flight mode, and a new spot starts a new session. The places are called **spots**.
- **Pack** replaces "battery". Its charge state is one of **Charged, Used, Storage, Retired**, and damage retires a pack rather than being its own state.
  - Stop sets a pack to Used automatically. The pilot sets Charged, Storage and Retired.
  - The app also sends reminders (e.g. a pack left Used for days).
- A **cycle** is one recharge after use. Starting a flight on a Used pack is allowed, with a light warning, and adds no cycle.
- **Aircraft** is anything that flies. **Gear** is non-flying equipment and only has maintenance.
- A **crash** is any flagged impact. A **reportable accident** is a crash that meets the Part 107 reporting test.
- A **pilot registration** is the one recreational number. An **aircraft registration** is a Part 107 number per aircraft.
