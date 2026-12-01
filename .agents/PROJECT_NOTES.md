# DroneDesktop — project notes
> History: `.agents/NOTES_ARCHIVE.md`. Keep this file under ~100 lines; move finished work to the top of the archive.

## Status
2026-12-01 — v1 complete: all tickets 01–18 closed on main (schema v7); `npm run check` (401 tests) and `npm run test:e2e` (47, incl. 768/1440 px) green. Live at https://thejunglejimruss.github.io/DroneDesktop/ (Pages source: GitHub Actions, `deploy.yml` only).
2026-12-01 — Motion and polish built (spec `docs/specs/motion-polish.md`, tickets `docs/wayfinder/motion-polish/` 01–05 closed): 442 unit, 52 e2e green.
## Current goal
v1 of the personal, phone-first, offline PWA drone logbook is built. Next: whatever the user picks (polish, a11y follow-ups, v2).
## Active decisions
- The spec is the source of truth; each decision's reasoning is in the wayfinder ticket it cites (`docs/wayfinder/logbook-v1/`). Terms: `GLOSSARY.md`. Architecture: `docs/adr/` (Dexie only inside the logbook data module; Preact + signals).
- Stack: new-pwa template (Vite + TS, vite-plugin-pwa, GitHub Pages), plain CSS tokens + CSS Modules, hash routes.
- Test seams: the logbook data module (most tests, fake-indexeddb + injected clock), Testing Library for key sheets, Playwright e2e at 375 px plus `e2e/wide.spec.ts` at 768/1440.
- Nothing ever blocks flying: warnings are quiet marks and lines; no notifications.
- Motion: durations/easings only from `--dur-*` / `--ease-*` tokens; movement only under `prefers-reduced-motion: no-preference`. base.css has a zero-specificity control transition rule: a module setting its own `transition` restates it. Sheets close via `closeSheet` / `SheetCloseButton`. Playwright runs with `reducedMotion: 'reduce'`; motion-on checks live in `e2e/motion.spec.ts`.
- Wide layouts (ticket 17): CSS media queries at 640 / 1100 px; one shared `viewport` signal (`src/app/viewport.ts`) only where structure changes. Below 640 px the phone layout is unchanged.
- Put away (ticket 16) state is one settings row `putAway = { through, at }`; rows are derived, never stored, so they tick off wherever the chore is done.
- CSV export: Registration column from the flight snapshot (user, 2026-12-01); formula-guard apostrophe kept (user).
- Ticket 13 Stats behaviours confirmed by the user: weather picks ANDed, average excludes Stop missed, filter resets on reload.
## Gotchas
- iOS Safari can evict IndexedDB if unpersisted; the installed app requests `navigator.storage.persist()` at launch (`src/main.tsx`).
- Stop any `vite preview` (e.g. the browser pane's `app-preview`) before `npm run test:e2e`, or run Playwright with a temp config adding `--bypass-lock`: Vite 8's command lock refuses a second preview server.
- The built-in browser pane can't register service workers; offline and install checks run in Playwright.
- Pages must stay on Source "GitHub Actions" with no second Pages workflow (removed in 9823b1f).
- `npm run test:e2e` leaves a `/DroneDesktop/`-based build in `dist/`; run `npm run build` before `app-preview` (served at `/`) or the page is blank.
- Worktree subagents branch from origin/main, not local main: have them `git merge --ff-only main` first. Merge conflicts land in `src/logbook/index.ts` (keep both sides' command lines).
- Subagents have used `sed -i`/python on files despite AGENTS.md; remind them in each brief.
## Next steps
- Schema is v7; the next schema change is `version(8)`. A new table goes in BACKUP_TABLES and LATER_TABLES (`src/logbook/backup.ts`) plus a fixture row in `backup.test.ts`.
- Open: ticket 08's a11y items (archive, 2026-11-30); ticket 16/17 decisions listed in the archive (2026-12-01) await the user's review.
- 9 merged agent worktrees remain under `.claude/worktrees/`; removing them is the user's call.
- Prototypes still on main; moving them to a throwaway branch is the user's call.
