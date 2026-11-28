---
title: Stack choice
labels: [wayfinder:grilling]
status: closed
assignee: claude
blocked_by: [04]
---

## Question

Given the storage and backup facts, which stack builds the PWA: UI framework, styling approach, local storage library (e.g. Dexie, raw IndexedDB, SQLite-WASM on OPFS), offline/service-worker tooling, and test setup? Record any hard-to-reverse choice as an ADR.

## Resolution

Decided with the user on 2026-11-28. Hard-to-reverse choices are ADRs: [Dexie behind a logbook data module](../../adr/0001-dexie-behind-a-logbook-data-module.md) and [Preact with signals](../../adr/0002-preact-with-signals.md).

- **Base**: the hub's new-pwa template (Vite + TypeScript, `vite-plugin-pwa`/Workbox, Vitest, GitHub Pages deploy, done gate). Its flat `Store`, store contract tests, demo UI and Supabase sync adapter are removed (sync is out of scope).
- **UI**: Preact + `@preact/signals`; the running flight and its timer are a signal every tab reads.
- **Styling**: plain CSS. One tokens file of custom properties lifted from the Sunset bands prototype, CSS Modules per component. Fraunces and Barlow Semi Condensed are self-hosted woff2 and precached so the look works offline.
- **Storage**: Dexie on IndexedDB, imported only by a logbook data module that screens call (start/stop flight, pack and session queries). Charge-state, cycle and session rules live there; backup reads and restores through it. Call `navigator.storage.persist()` from the installed app.
- **Routing**: hash routes (`#/packs/3`) via a tiny router over a signal, so back button and deep links work on a GitHub Pages sub-path without server fallback.
- **Offline and updates**: the template's prompt-style update banner, held back while a flight runs. A running flight is stored as its start timestamp, so a reload, update or killed app restores it.
- **Tests**: Vitest + fake-indexeddb for the data module (charge states, cycles, sessions, migrations); `@testing-library/preact` for key screens (Stop sheet, session setup); Playwright for the field loop end to end and the template's done gate.

Graduated: [Backup file format and restore flow](09-backup-format-and-restore.md).
