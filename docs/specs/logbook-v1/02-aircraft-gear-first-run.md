---
title: Aircraft & gear setup and first run
labels: [ready-for-agent]
status: closed
assignee: claude
blocked_by: [01]
spec: ../logbook-v1.md
---

# 02: Aircraft & gear setup and first run

**What to build:** The pilot can add, edit, retire, un-retire and (when unused) delete aircraft and gear from an Aircraft & gear page under More, and a first run shows "Add your first aircraft" on Fly.

**Blocked by:** 01 (App shell and data module skeleton)

**Status:** closed (2026-11-30)

**Spec user stories:** 2, 3, 4, 12, 13, 14 (see [the v1 spec](../logbook-v1.md)).

- [x] Add aircraft asks for name, kind (FPV / Camera, one tap) and an optional note; add gear asks for name, category (Radio, Goggles, Charger, Camera, RID module, Other) and note.
- [x] Aircraft & gear lists aircraft grouped FPV then Camera, then gear by category, each group A–Z; Retired items sit behind "Show retired".
- [x] Name, kind, category and note are editable anytime; retire and un-retire work for aircraft and gear.
- [x] Delete (with a confirm) is offered only while an item has no flights and no maintenance entries; otherwise only Retire. (The rule is enforced in the data module, with a test.)
- [x] With no aircraft, Fly's Start area is a single "Add your first aircraft" button that opens the form and returns to Fly.
- [x] Data-module tests cover add, edit, retire/un-retire and the delete guard.

## Build notes (2026-11-30)

- Decided without the user (spec-consistent): "no aircraft" for the first run means no **active** aircraft, so retiring the last one brings "Add your first aircraft" back. Ticket 04's Start area follows the same count (`aircraftCount()`).
- Schema version 2 adds `aircraft` and `gear`, plus `flights` (index `aircraftId`) and `maintenance` (indexes `aircraftId`, `gearId`) with only the fields the delete guard reads. Tickets 04 and 10 add their fields and indexes in a new `version(n)`; they don't redefine version 2. The guard's tests write those rows directly until the flight and maintenance commands exist.
- Ticket 14's backup must cover the `aircraft` and `gear` tables.
- Routes: `#/more/gear` (page), `#/more/gear/new-aircraft`, `#/more/gear/new-gear`, `#/more/gear/aircraft/<id>`, `#/more/gear/gear/<id>`, `#/fly/new-aircraft`. Forms leave with `returnTo()` from `src/app/router.ts`.
- New tokens `--choice-selected-bg/fg` (one-tap choices) need Ember values in ticket 18.
