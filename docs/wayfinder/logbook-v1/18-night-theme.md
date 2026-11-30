---
title: Night theme for Sunset bands
labels: [wayfinder:prototype]
status: closed
assignee: claude
blocked_by: []
---

## Question

Does v1 need a dark or night variant of the Sunset bands look (dusk flying, dark-adapted eyes, OLED glare)? Prototype a night palette for Fly and the running-flight band at phone width and decide: ship it in v1 following the system setting, a manual toggle, or light only.

## Resolution

Resolved 2026-11-30 with the user, who picked **C · Ember** over B (Dusk, navy base with full-bright bands) and D (Red light, OLED black in reds only), and over A (Day only, no night theme). Prototype: [prototypes/night-theme/index.html](../../../prototypes/night-theme/index.html) (`?variant=A|B|C|D`, `&tab=today|packs|...`; run `prototype-night-theme` from `.claude/launch.json`, port 5177). It opens on Fly with a flight running; other tabs show the running-flight band.

- **v1 ships a night theme, Ember**: warm and dim, low blue light. It is a token override block only; layout, type, shapes and the sunset arch are unchanged from Sunset bands (Visual direction prototypes).
- **Switching: manual only.** A Day / Night choice under More › Appearance, default Day; the app ignores the system light/dark setting. Saved on the device with the other settings.
- **Ember tokens** (prototype values): background `#1A0B0A`, raised surface `#27130F`, body ink `#E8D3AE`, secondary `#A98F74`, titles and big numbers `#F0A030`, sparkle `#C85604`, dotted lines `#3E2219`, outlines `#7A4A35`, warnings `#EE6E50`.
- **The arch at night loses its blues**: bands `#C85604`, `#D6992A`, `#8E2A1E`, `#5E0A16` (an all-warm sunset); the timer pill is the background colour with amber digits `#F2B640`; the tab-bar stripe and section-head markers use the same bands.
- **Buttons and band**: Start `#D6992A` with a `#C85604` base and dark ink; Stop `#8E0A1C` with ink text; the running-flight band `#5E0614` with an ink-coloured Stop pill; the Fly button `#C85604` ringed `#D6992A`.
- **Charge states**: Charged a muted teal `#2A6E8A` (the one blue left, kept so Charged stays distinct), Used `#C85604`, Storage `#D6992A`, Retired dashed; the state word is always shown.
- Not decided here: a quick night toggle on Fly (not chosen; More only), dimming photos or charts, and exact contrast of every Ember pairing, which gets checked when the design tokens are written.
