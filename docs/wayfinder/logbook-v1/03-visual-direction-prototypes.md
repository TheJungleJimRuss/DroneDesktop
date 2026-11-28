---
title: Visual direction prototypes
labels: [wayfinder:prototype]
status: closed
assignee: claude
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
- 2026-11-28, round 2 kickoff: the user said round 1 missed on colour (now replaced by the palette) and on layout (now settled as Tabs); unsure whether any round-1 element was worth keeping. Asked for a range from hard retro to modern flat, on a light Wheatfield base (dark mode can come later).

## Resolution

Resolved 2026-11-28 with the user, who picked **A · Sunset bands** over B (Signal blocks, modern flat colour blocks) and C (Trail patch, outlined badges with hard shadows). Prototype: [prototypes/visual-direction-r2/index.html](../../../prototypes/visual-direction-r2/index.html) (`?variant=A|B|C`; run `prototype-visual-direction-r2` from `.claude/launch.json`, port 5175).

- **Look**: full 70s retro in the user's palette on a light Wheatfield `#F5ECD2` base.
- **Type**: Fraunces (soft, "wonky" axes, weight 900) for titles, section heads, big numbers and the main buttons; Barlow Semi Condensed for body text and labels.
- **Ink**: a deep wine `#4A0714` for body text, Wine `#A1081F` for titles and warnings, a muted brown `#7A3A2E` for secondary text. Brights are fills, not text.
- **Signature element, kept explicitly by the user**: the **sunset timer arch**, a rounded arch of four horizontal bands (Blaze Orange, Orange Yellow, Curious Blue, Nice Blue) with the running timer in a Wheatfield pill. The same bands appear small as section-head markers and as a stripe on top of the tab bar.
- **Shapes**: pill buttons and chips with thick ink outlines; the big Start button is Orange Yellow with an orange band at its base, Stop is Wine with Wheatfield text; dotted dividers between rows instead of cards; a ✦ sparkle as the only decoration.
- **Pack charge-state colours**: Charged Nice Blue (Wheatfield text), Used Blaze Orange, Storage Orange Yellow, Retired dashed outline. The state word is always shown, so colour is never the only signal.
- **Tab bar**: Wheatfield with a three-band stripe on top; the raised Fly button is a Blaze Orange circle ringed in Orange Yellow. A running flight shows as a Wine pill bar with the timer and Stop.
- Not decided here: a dark/night theme, motion, icons beyond the rough line set. Contrast of every pairing gets checked when the design tokens are written.

