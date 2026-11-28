# Dexie behind a logbook data module, replacing the template's Store

The new-pwa template keeps all data in one flat `Store` of records over raw IndexedDB. The logbook has several linked record types (sessions, flights, packs, aircraft, gear) and needs indexed queries ("flights on this pack", "today's sessions"), multi-table transactions (Stop writes a flight and sets its pack to Used) and versioned schema migrations as v1 grows. We use Dexie on IndexedDB for that, and only a logbook data module imports it: screens call domain functions such as starting and stopping a flight, so the charge-state, cycle and session rules live in one tested place, and backup reads and restores through the same module. The template's `Store`, its contract tests and the Supabase sync adapter are removed.

## Considered Options

- **Raw IndexedDB** (extend the template wrapper to several object stores): no dependency, but we would hand-write migrations, queries and change notifications.
- **SQLite-WASM on OPFS**: real SQL, but ~1 MB of WASM and worker plumbing, and the storage research found it adds nothing at logbook scale.
- **Template Store, one per record type**: least new code, but every relational query means loading a whole collection and filtering.

## Consequences

- Dexie's schema version is the app's data version; every schema change is a Dexie `version(n).upgrade()` with a test against fake-indexeddb.
- The backup file is the data module's own format, not Dexie's export format, so it can outlive a storage swap.
