# Sync the whole logbook as one copy through Firebase

Status: accepted (2026-12-07)

The pilot wants phone and computer to stay in step, but edits on one device at a time. We sync the whole logbook as one versioned copy (the backup document) held in Firebase, and ask the pilot when both devices changed. Records use per-device auto-increment ids, so merging them would first mean re-keying every table; one copy needs no schema change.

## Considered Options

- **Record-level merge** (own protocol or Dexie Cloud): survives edits on both devices, but needs global ids, deletion tracking and a risky migration, for a case the pilot says they don't have.
- **Supabase**: its free plan pauses projects after about 7 days of low activity, which a quiet flying month would trigger.
- **A file in Google Drive**: no database, but browser sign-in expires often, so sync would not stay automatic.

## Consequences

- Choosing a side in a conflict discards the other side's changes (kept only as a safety copy).
- The synced copy is limited to 1 MiB compressed.
- Moving to record-level merge later means re-keying the data.
