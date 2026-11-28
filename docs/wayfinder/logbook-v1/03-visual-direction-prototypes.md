---
title: Visual direction prototypes
labels: [wayfinder:prototype]
status: open
assignee:
blocked_by: [05]
---

## Question

Which visual direction does the app take? Build 2–3 rough, clearly different directions on the layout chosen in Navigation and home screen layout, each readable outdoors in sun with big tap targets and less on screen at once than the old wireframe. Avoid the plain monochrome-zinc look. Pick one to carry forward, or a blend.

## Notes

- 2026-11-28, first round (not a resolution): three directions on the Session and Packs screens, A Placard (navy and safety yellow, condensed type, giant timer), B Sectional (chart green, blue and magenta, Atkinson Hyperlegible, flight strips) and C Tags (packs as colored charge-state tags, wide Archivo). Prototype: `prototypes/visual-direction/index.html` (`?variant=A|B|C`).
- The user didn't love any of them and wants the layout settled first, so this ticket now waits on Navigation and home screen layout. Start the next round by asking what did or didn't work in these three.
- 2026-11-28, palette reference from the user: [assets/palette-reference.jpeg](assets/palette-reference.jpeg), a warm retro palette. Every round-2 direction uses it: Blaze Orange `#F06B04`, Orange Yellow `#FBB728`, Wheatfield `#F5ECD2`, Curious Blue `#2C9FC7`, Nice Blue `#1570AC`, Wine `#A1081F`.
  - WCAG contrast: only Wine on Wheatfield (6.9:1) and Nice Blue on Wheatfield (4.5:1) pass for normal text; Orange Yellow / Wine is 4.6:1, Orange Yellow / Nice Blue 3.0:1 (large text only). Body text in sun needs a darker ink derived from the palette (e.g. a deep Wine or Nice Blue), with the brights used for fills, tags and big type.
  - The image's display typeface is not a decision; ignore the QR code on it.
  - Build round 2 on the Tabs layout from Navigation and home screen layout (`prototypes/navigation-layout/`, variant A).
