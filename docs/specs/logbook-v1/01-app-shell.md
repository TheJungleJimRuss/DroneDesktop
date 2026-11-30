---
title: App shell and data module skeleton
labels: [ready-for-agent]
status: open
assignee:
blocked_by: []
spec: ../logbook-v1.md
---

# 01: App shell and data module skeleton

**What to build:** The new-pwa template becomes the DroneDesktop shell: an installable, offline PWA in Preact with signals, hash routes, the five phone tabs (Today, Flights, Fly, Packs, More) in the Sunset bands Day look, and an empty logbook data module on Dexie that every later ticket builds on.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec user stories:** 106, 107, 111, 16 (see [the v1 spec](../logbook-v1.md)).

- [ ] The template's flat Store, its contract tests, demo UI and Supabase sync adapter are gone; the template's done gate still passes.
- [ ] Preact + `@preact/signals` render five bottom tabs with the raised Fly button and the banded tab-bar stripe; each tab is a hash route, and back and deep links work on the GitHub Pages sub-path.
- [ ] A tokens file of CSS custom properties holds the Day palette from the spec; components use CSS Modules; Fraunces and Barlow Semi Condensed are self-hosted and precached, so the app renders correctly offline.
- [ ] The logbook data module is the only importer of Dexie, takes an injected clock, has schema version 1 and a change-notification hook screens can subscribe to; Vitest + fake-indexeddb runs against it.
- [ ] The installed app calls `navigator.storage.persist()` and the data module exposes the persisted status.
- [ ] The prompt-style update banner is wired, with a hook to hold it back (used by the field loop ticket).
- [ ] Playwright runs at phone width and checks the five tabs load offline after first visit.
