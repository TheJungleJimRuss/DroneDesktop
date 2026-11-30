---
title: Aircraft and gear setup
labels: [wayfinder:grilling]
status: closed
assignee: claude
blocked_by: []
---

## Question

What does adding an aircraft or a piece of gear ask for (name, kind such as FPV or camera, photo or none, a gear category), and what does the Aircraft & gear page under More list (grouping, retired items hidden or shown)? Which packs fit which aircraft, so Start suggests a fitting pack and Today can split charged packs into FPV and camera? Registration and Remote ID fields belong to Remote ID and registration on each aircraft; maintenance and the item page's history were settled in Maintenance log depth.

## Resolution

Resolved 2026-11-28 with the user. New terms (aircraft kind, gear category, fits) are in [GLOSSARY.md](../../../GLOSSARY.md).

- **Adding an aircraft** asks for a **name**, a **kind** (FPV or Camera, one tap) and an optional free **note** (make/model, build specs, anything else). No photo, no structured make, model, serial or weight. Registration and Remote ID fields come from Remote ID method and registration shown per mode.
- **Adding gear** asks for a **name**, a **category** from a fixed list (Radio, Goggles, Charger, Camera, Other) and an optional **note**. No photo, no link to aircraft. *(Amended by ticket 17: adds the category RID module, for broadcast Remote ID modules.)*
- **Aircraft & gear page** (under More): aircraft first, grouped FPV then Camera, then gear grouped by category; each group A–Z. Retired items are hidden behind a "Show retired" row at the bottom. "Add aircraft" and "Add gear" sit on this page.
- **Editing:** name, kind, category and note can be changed anytime; past flights show the current name. A Retired aircraft or gear item can be un-retired, which puts it back in the Start pickers and on Today (unlike a pack, whose Retired is final).
- **Delete** (with a confirm) is offered only while an item has no flights and no maintenance entries, e.g. a typo. Otherwise only Retire is offered, so a flight never loses its aircraft.
- **Fits:** each pack lists the aircraft it fits (one or many). The link is edited from either side: a pack's page ticks aircraft, and an aircraft's page has a "Packs that fit" list to add to or remove from.
  - Today's charged split comes from fits: a pack counts under FPV or camera by the kinds of the aircraft it fits, under both if it fits both (the sums may then exceed the pack count). A pack that fits no active aircraft (just added, or its aircraft all Retired) shows on a "No aircraft" line.
- **Start's pack suggestion:** the least recently flown Charged pack that fits the chosen aircraft, skipping flagged packs as Pack health and charge-state reminders settled; if none, a fitting Used pack (with the existing light warning, no cycle added); if no pack fits at all, the pack picker opens with fitting packs first and the others below. A pack that fits nothing is never suggested but can be picked from the others.
  - Flying a pack that doesn't fit the aircraft is allowed; Fly then shows a one-tap "Fits [aircraft] from now on" that can be ignored.
- **First run:** with no aircraft set up, Fly's Start area is one "Add your first aircraft" button, which opens the add-aircraft form and comes straight back. Restore from a backup stays offered on the first-run empty state.
- **Graduated:** adding a pack itself (label, cells, capacity, bought date) is the new ticket Pack setup, which builds on Pack health and charge-state reminders (cycles, age, pack notes).
