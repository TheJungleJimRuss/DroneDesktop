---
title: Pack setup
labels: [wayfinder:grilling]
status: closed
assignee: claude
blocked_by: [12]
---

## Question

What does adding a pack ask for (a name or number label matching the sticker on it, cell count, capacity, bought date, starting cycle count for a pack already in use) and what does the Packs tab list per pack? Pack health and charge-state reminders settled no measurements, only cycles, age and dated pack notes, so setup only needs what those draw on. The fits link (which aircraft a pack fits) was settled in Aircraft and gear setup; decide where it sits in the add-pack form, and whether a pack can be added in a batch (e.g. four identical packs labelled 1–4).

## Resolution

Resolved 2026-11-30 with the user. New term (pack number) is in [GLOSSARY.md](../../../GLOSSARY.md). No earlier decision changes.

- **A pack is named by its pack number**, given by the app (1, 2, 3, …) and written on the pack's sticker. Numbers only go up: a Retired or deleted pack's number is never given out again, so an old sticker can't be mistaken for a new pack. The number is fixed once given. There is no free label or nickname.
- **Adding a pack** ("Add packs" in Packs) asks for:
  - **How many** (a stepper, default 1). With more than 1, the packs take the next numbers in a row (e.g. 5–8) and share everything below; each is edited on its own afterwards.
  - **Cells** (optional, one tap 1S–6S) and **capacity** in mAh (optional). Descriptive only: the card reads e.g. "6S 1300"; nothing is computed from them.
  - **Fits:** the active aircraft as ticks, grouped FPV then Camera. Preticked when there is only one aircraft, or with the aircraft whose "Packs that fit" opened the form. Saving with none ticked is allowed (the pack shows on Today's "No aircraft" line).
- **Every pack starts new:** 0 cycles, age counted from the day it is added (as Pack health and charge-state reminders already said), and the **Storage** charge state, which is how new packs arrive. There is no bought date, no starting cycle count and no starting-state field; a pack already in use simply starts counting from when it is added, and its first Charged or Storage tap follows the usual cycle rule.
- **Packs tab (phone):** sections by charge state, Charged, Used, Storage, with Retired hidden behind a "Show retired" row at the bottom (matching the desktop board by charge state in Desktop layout adaptation). Each card shows the pack number, cells and capacity, cycles, age and any reminder or hint badges, ordered by number. Tapping the charge state moves it on; tapping the card opens the pack's page (cycles, age, fits, pack notes).
- **Editing and deleting:** cells, capacity and fits can be changed anytime; the number cannot. Delete (with a confirm) is offered only while the pack has no flights, e.g. added by mistake; otherwise only Retire, which stays final for packs.
