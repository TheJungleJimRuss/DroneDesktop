---
title: Packs: add, charge states, cycles and fits
labels: [ready-for-agent]
status: open
assignee:
blocked_by: [02]
spec: ../logbook-v1.md
---

# 03: Packs: add, charge states, cycles and fits

**What to build:** The pilot can add packs in batches, see them in the Packs tab by charge state, move a pack's charge state with a tap (counting cycles correctly), open a pack page, and edit which aircraft a pack fits from either side.

**Blocked by:** 02 (Aircraft & gear setup and first run)

**Status:** ready-for-agent

**Spec user stories:** 6–11, 15, 61, 70–72 (see [the v1 spec](../logbook-v1.md)).

- [ ] Add packs asks how many (stepper, default 1), optional cells (1S–6S) and capacity, and fits ticks grouped FPV then Camera, preticked with the only aircraft or the aircraft whose page opened the form.
- [ ] Packs get numbers from a counter that only rises (never reused, even after delete); a batch takes consecutive numbers; the number can't be edited.
- [ ] New packs start in Storage with 0 cycles and age from today.
- [ ] The Packs tab shows sections Charged, Used, Storage, with Retired behind "Show retired"; cards show number, cells and capacity, cycles, age and the charge state as a word and colour, ordered by number.
- [ ] Tapping the charge state moves the pack on; Used → Charged and Used → Storage add one cycle; Storage → Charged and other moves add none; Retired is final.
- [ ] The pack page shows cycles, age and fits; an aircraft page has a "Packs that fit" list; fits edited on either side show on both.
- [ ] Delete (with a confirm) only while the pack has no flights.
- [ ] Data-module tests cover the number counter, the cycle rule for every transition and fits editing.
