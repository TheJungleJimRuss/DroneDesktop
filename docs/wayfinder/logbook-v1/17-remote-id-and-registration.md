---
title: Remote ID method and registration shown per mode
labels: [wayfinder:grilling]
status: closed
assignee: claude
blocked_by: []
---

## Question

How does an aircraft record its Remote ID method (standard built-in, broadcast module with its serial, or flown only at a FRIA), and which number does a session show and carry into the record: the pilot registration in Recreational, the aircraft registration in Part 107? What happens when an aircraft lacks the registration its mode needs (warn, block Start, or nothing), and what shows on the 'show it to an officer' card?

## Resolution

Resolved 2026-11-30 with the user. New terms (**Papers**, **Papers card**, **Remote ID method**, **RID module**, **FRIA spot**, **Expiry line**) are in [GLOSSARY.md](../../../GLOSSARY.md). Builds on [Aircraft and gear setup](20-aircraft-and-gear-setup.md) and [Part 107 record-keeping](07-part-107-record-keeping.md).

- **Papers page** (under More) holds the pilot's own documents: **pilot registration** (number + expiry), **TRUST** (passed, optional certificate number) and the **Part 107 certificate** (number + recurrent training due). No photos.
- **On each aircraft**, two new fields:
  - an optional **aircraft registration** (Part 107 number + expiry). Every aircraft counts as covered by the pilot registration for Recreational, so only Part 107 needs this per aircraft; a dual-use aircraft simply has both.
  - a **Remote ID method**: Standard (built in), Module, or FRIA only. Module picks a **RID module**, a gear item in a new gear category "RID module" which adds one serial field to that category. Moving a module to another quad is one pick on the aircraft.
- **Spots** get an optional **FRIA** tick.
- **Nothing blocks flying.** At Start, the aircraft shows a quiet mark (same style as crash checks and flagged packs) with a tap to fix it, when: Part 107 and no aircraft registration; Recreational and no pilot registration; no Remote ID method set; Module with no module picked; FRIA only at a spot not marked FRIA; or the registration that applies (or, for Part 107, the certificate's recurrent training) has expired.
- **What a flight keeps:** each flight snapshots at Start the registration number used (pilot registration in Recreational, the aircraft registration in Part 107) and the Remote ID method with the module's serial, so re-registering or moving a module never rewrites history. The session page, Stats filter and flight export read this snapshot. Snapshots are editable like the rest of a flight (records only).
- **Part 107 setup no longer asks Remote ID status**: it comes from the aircraft (amends [Field session walkthrough](01-field-session-walkthrough.md) and [Preflight checklist design](10-preflight-checklist-design.md); the session page and CSV still show it, per flight). "Confirm the module works before takeoff" stays the existing checklist item (Remote ID on / broadcasting); no extra prompt.
- **Expiry lines:** pilot registration, each active aircraft's registration and Part 107 recurrent training show a quiet line in **needs attention** from 30 days before expiry, then "Expired"; they sit after Inspection due (amends [What a crash does to an aircraft](13-crash-effect-on-aircraft.md)'s list). No notifications. Retired aircraft never show.
- **Papers card:** a "Papers" button on Fly opens a full-screen, large-type, high-contrast card for the running (or about-to-start) session's mode, also reachable from the Papers page:
  - Recreational: pilot name, TRUST (passed / number), pilot registration number + expiry, aircraft name and Remote ID method (module serial, or FRIA + spot).
  - Part 107: pilot name, Part 107 certificate number + recurrent due, the aircraft's registration number + expiry, Remote ID method, and the session's LAANC/authorization if set.
  - Missing items show as "Not set" rather than hidden.
- **New gear category** "RID module" joins Radio, Goggles, Charger, Camera, Other (amends [Aircraft and gear setup](20-aircraft-and-gear-setup.md)).
