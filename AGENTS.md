# DroneDesktop — project rules (global rules live in ~/.claude/CLAUDE.md)

## Stack
- From the hub's new-pwa template: Vite + TypeScript, `vite-plugin-pwa` (Workbox) with `registerType: 'prompt'`, GitHub Pages. The template's `Store`, sync adapter and demo UI are gone (ADR 0001).
- UI: Preact + `@preact/signals` (ADR 0002). Components in `src/app/`, one screen per tab in `src/app/screens/`.
- Routing: signal-based hash router (`src/app/router.ts`, `#/packs/3`). Links use `hrefFor()`; never build absolute paths, the app lives under `/<repo>/` on Pages.
- Styling: plain CSS. Tokens are CSS custom properties in `src/styles/tokens.css`; components use CSS Modules (`*.module.css`) and read only tokens, never raw colours. New text/background pairings go in the contrast list in `src/styles/tokens.test.ts`. The night theme overrides the same tokens under `:root[data-theme='night']`.
- Fonts: Fraunces and Barlow Semi Condensed are self-hosted in `src/assets/fonts/` and precached; never load fonts from a CDN.
- Data: only the logbook data module (`src/logbook/`) imports Dexie. Screens get it with `useLogbook()` and call its commands and queries; they never touch tables. It takes an injected `Clock`; never call `new Date()` for logbook rules inside it. Each schema change is a new `version(n)` in `src/logbook/db.ts` with a test.
- Backup must cover every record type (ticket 14 adds the coverage test); a ticket that adds a record extends backup.
- Sync holds: incoming synced data reloads the open screen, so an inline form holds it while it has unsaved input (`useUnsavedInput` or `useHoldSync` from `src/app/sync/holds.ts`). Sheets built on `Sheet` already do.
- Updates: the update banner is held back with `holdUpdates()` from `src/app/updates.ts` (the running flight holds it).
- Deploy: `.github/workflows/deploy.yml`. `BASE_PATH` (`/<repo>/`) sets Vite's `base` and the manifest `scope`/`start_url`; a build without it targets `/`.

## Commands
- `npm run dev`; `npm run check` (typecheck + Vitest + build); `npm run preview` (the service worker only runs in a build).
- `npm run test:e2e`: Playwright at 375 px against a build served under `/DroneDesktop/` (port 4183), including the offline check.
- Data module tests use `fake-indexeddb/auto` and a fixed clock; give each test its own database name.

## Known advisories
`npm audit` reports moderate advisories in workbox-build (glob/minimatch). Build-time only: nothing ships in the app. Accepted on 2026-11-26; `npm audit fix --force` downgrades vite-plugin-pwa, so don't run it.

`firebase` pulls `@grpc/grpc-js` (high) through `@firebase/firestore`'s Node build. The browser bundle uses `firestore/lite` over `fetch` and ships none of it (checked in `dist/` on 2026-12-07).

`cross-spawn` (critical) comes through vite-plugin-pwa's build tools (workbox-build, glob). Build-time and Windows-only. Accepted on 2026-12-07.

## Definition of done (on a build via `npm run preview`, with `web-runtime-verification`)
1. Installability: manifest has name, icons (192, 512, maskable), `start_url`, `scope`, `display: standalone`; the service worker is active.
2. Offline: load once, go offline, reload: the app opens and keeps its data (`npm run test:e2e` covers the tabs).
3. Phone width (375 px): no horizontal overflow, tap targets at least 44 px.
4. Backup then restore: the data is identical (from ticket 14 on).
5. Zero console errors.

## Advisor agents (`.claude/agents/`, Sonnet)
- **UX Architect**: before a new screen or flow. Ignore its forced light/dark/system toggle (the app has a Day / Night sun/moon button at the top right of every screen) and its references to `ai/memory-bank/*` and `ai/agents/*`.
- **Frontend Developer**: a second opinion on component structure, performance and browser APIs.
- **Accessibility Auditor**: before calling a screen done (labels, focus order, contrast, touch targets).

## Multi-agent (several sessions may share this folder)
- Changes to files you didn't edit are another agent's: don't revert, overwrite or "clean up" them.
- Edit files with the edit/write tools, not `sed -i` or shell redirects.
- Commit only your own files: `git add <paths>`, never `git add -A` / `git add .` / `git commit -a`. Don't run `git stash`, `git checkout -- .`, `git reset --hard` or branch switches.
