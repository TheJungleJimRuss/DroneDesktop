# Living Project Notes: DroneDesktop

## 1. Project Overview & Scope
- **Project Name**: DroneDesktop (Flight Logbook PWA)
- **Target Platform & Engine**: Offline-First Responsive PWA (iOS, Android, macOS, Windows)
- **Status**: Stage 1 Minimalist Wireframe & Alignment
- **Core Concept**: Minimalist, field-ready drone flight logbook. Zero emojis, clean typography, neutral zinc palette, and accessible form semantics. Rapid 1-handed field logging on mobile with dense data views on desktop.

## 2. System Architecture & Components
- **Frontend / PWA**: Vite + React + TypeScript + Tailwind CSS (`vite-plugin-pwa`)
- **State Management**: Reactive UI binding to local IndexedDB via Dexie.js
- **Design System**: Monochromatic neutral zinc theme (`#09090b`), 1px borders (`#27272a`), system sans typography, accessible focus outlines (`focus-visible`), zero emojis.
- **Views**:
  - `Record Flight`: Streamlined field entry form with aircraft/battery radio grids and duration steppers
  - `Batteries`: Clean ledger for pack chemistry, cycle count, resting voltage, and IR
  - `Aircraft`: Fleet management with flight hours, maintenance log, and FAA IDs
  - `History`: Chronological tabular flight ledger with CSV export

## 3. Active Roadmap & Milestones
- [x] Auto-Grill Constraint Interview & Specification Draft ([drone_logbook_spec.md](file:///Users/alex/.gemini/antigravity/brain/e216eb9b-4df1-49e1-8b2a-28ae103c0099/drone_logbook_spec.md))
- [x] Stage 1 Minimalist Modern Web Wireframe ([drone_logbook_wireframe.html](file:///Users/alex/.gemini/antigravity/brain/e216eb9b-4df1-49e1-8b2a-28ae103c0099/drone_logbook_wireframe.html))
- [ ] User alignment confirmation on minimalist wireframe
- [ ] Milestone 1: PWA scaffold, Dexie.js local database & domain models
- [ ] Milestone 2: Battery lifecycle management & charge state tracking
- [ ] Milestone 3: Equipment & drone fleet management
- [ ] Milestone 4: Rapid field flight logging & auto-cycle increment
- [ ] Milestone 5: Preflight checklists
- [ ] Milestone 6: Cloud sync adapter (Supabase / Firebase)

## 4. Architectural Decisions & Conventions Log
- `2026-11-06`: Removed all emojis, neon glowing borders, and "AI-styled" tropes. Adopted a clean, restrained, modern web design inspired by Linear and Vercel.
- `2026-11-06`: Followed modern web standards: semantic `<form>`, `<fieldset>`, `<legend>`, accessible radio button groups for zero-click scanning, and WCAG-compliant non-text contrast ratios.

## 5. Known Gotchas & Quirks
- iOS Safari can evict IndexedDB if unpersisted; must request `navigator.storage.persist()`.
