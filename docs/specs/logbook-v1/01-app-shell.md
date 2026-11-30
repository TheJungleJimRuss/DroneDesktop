---
title: App shell and data module skeleton
labels: [ready-for-agent]
status: closed
assignee: claude-ticket-01
blocked_by: []
spec: ../logbook-v1.md
---

# 01: App shell and data module skeleton

**What to build:** The new-pwa template becomes the DroneDesktop shell: an installable, offline PWA in Preact with signals, hash routes, the five phone tabs (Today, Flights, Fly, Packs, More) in the Sunset bands Day look, and an empty logbook data module on Dexie that every later ticket builds on.

**Blocked by:** None (can start immediately)

**Status:** closed (2026-11-30)

**Spec user stories:** 106, 107, 111, 16 (see [the v1 spec](../logbook-v1.md)).

- [x] The template's flat Store, its contract tests, demo UI and Supabase sync adapter are gone; the template's done gate still passes.
- [x] Preact + `@preact/signals` render five bottom tabs with the raised Fly button and the banded tab-bar stripe; each tab is a hash route, and back and deep links work on the GitHub Pages sub-path.
- [x] A tokens file of CSS custom properties holds the Day palette from the spec; components use CSS Modules; Fraunces and Barlow Semi Condensed are self-hosted and precached, so the app renders correctly offline.
- [x] The logbook data module is the only importer of Dexie, takes an injected clock, has schema version 1 and a change-notification hook screens can subscribe to; Vitest + fake-indexeddb runs against it.
- [x] The installed app calls `navigator.storage.persist()` and the data module exposes the persisted status.
- [x] The prompt-style update banner is wired, with a hook to hold it back (used by the field loop ticket).
- [x] Playwright runs at phone width and checks the five tabs load offline after first visit.

## Done (2026-11-30)
- Evidence: `npm run check` (typecheck, 44 Vitest tests, build precaching 16 entries incl. 4 woff2) and `npm run test:e2e` (6 Playwright tests at 375 px under `/DroneDesktop/`: tabs as hash routes, deep link + back, offline load of all five tabs with both fonts, manifest + service worker scope, malformed deep link, overflow and tap targets) all pass. Browser pane check at 375/768/1440: no overflow, zero console errors.
- Data module: `openLogbook({ clock, name?, storage? })` in `src/logbook/`; schema v1 has a `settings` table (theme, default Day) so the change hook has something to observe. `subscribe()` rides on Dexie's `storagemutated`, so it also fires for other tabs. `storageStatus()` / `requestPersistence()` give `protected | not-protected | unsupported`.
- Update banner: `holdUpdates()` in `src/app/updates.ts` returns a release function; holds stack.
- If IndexedDB will not open, the app shows a "Can't open the logbook" screen instead of a blank page.
