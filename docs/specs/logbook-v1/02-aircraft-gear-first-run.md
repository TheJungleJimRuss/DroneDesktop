---
title: Aircraft & gear setup and first run
labels: [ready-for-agent]
status: open
assignee:
blocked_by: [01]
spec: ../logbook-v1.md
---

# 02: Aircraft & gear setup and first run

**What to build:** The pilot can add, edit, retire, un-retire and (when unused) delete aircraft and gear from an Aircraft & gear page under More, and a first run shows "Add your first aircraft" on Fly.

**Blocked by:** 01 (App shell and data module skeleton)

**Status:** ready-for-agent

**Spec user stories:** 2, 3, 4, 12, 13, 14 (see [the v1 spec](../logbook-v1.md)).

- [ ] Add aircraft asks for name, kind (FPV / Camera, one tap) and an optional note; add gear asks for name, category (Radio, Goggles, Charger, Camera, RID module, Other) and note.
- [ ] Aircraft & gear lists aircraft grouped FPV then Camera, then gear by category, each group A–Z; Retired items sit behind "Show retired".
- [ ] Name, kind, category and note are editable anytime; retire and un-retire work for aircraft and gear.
- [ ] Delete (with a confirm) is offered only while an item has no flights and no maintenance entries; otherwise only Retire. (The rule is enforced in the data module, with a test.)
- [ ] With no aircraft, Fly's Start area is a single "Add your first aircraft" button that opens the form and returns to Fly.
- [ ] Data-module tests cover add, edit, retire/un-retire and the delete guard.
