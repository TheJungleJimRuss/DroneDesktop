---
title: Sync engine against an in-memory remote copy
labels: [wayfinder:task]
status: closed
assignee:
blocked_by: []
---

Spec: [device-sync](../../specs/device-sync.md).

Two logbooks sharing one remote copy stay in step, in the logbook data module. No screens, no Firebase.

- [x] A remote copy interface (read; write only if the revision is still the expected one) and an in-memory implementation.
- [x] One "sync now" command covering the spec's change table: nothing, send, apply, ask.
- [x] The synced content is the gzip-compressed backup document without theme, last backup date, sync state or safety copy.
- [x] No synced copy: send. Empty never-synced device: apply. Never-synced device with data meeting a synced copy: report "confirm replace" and change nothing until told.
- [x] Conflict: report both sides' summaries (as the restore preview does) and change nothing until told which to keep.
- [x] Safety copy saved before any replacement; it can be read as a backup file and brought back.
- [x] Running flight: nothing sent or applied. Newer format: refused. Over 900 KB compressed: refused, local data untouched.
- [x] Applying keeps theme and last backup date; restore and backup behave as before and never include sync state or the safety copy.
- [x] A write rejected because the revision moved is re-evaluated, never forced.

## Resolution

Closed 2026-12-07. `src/logbook/sync.ts` (engine) and `src/logbook/remote-copy.ts` (interface, `memoryRemoteCopy()`), tested in `sync.test.ts`. No schema change, no new dependency. Sync state and the safety copy are the device-local settings rows `syncState` and `safetyCopy`.

Public interface, all exported from `src/logbook`:

```ts
logbook.syncNow(remote: RemoteCopy, { device: 'phone' | 'computer', choice?: { keep: 'device' | 'synced', revision } }): Promise<SyncResult>
logbook.syncStatus(): Promise<{ lastSyncAt?: string }>
logbook.safetyCopy(): Promise<BackupFile | undefined>   // { fileName, text, savedAt }
logbook.restoreSafetyCopy(): Promise<void>              // BackupError 'flight-running'; Error when there is none

type SyncResult =
  | { outcome: 'nothing' | 'sent' | 'applied' | 'flight-running' }
  | { outcome: 'refused'; reason: 'newer-format' | 'too-large' | 'corrupt' }
  | { outcome: 'confirm-replace' | 'conflict'; revision: number;
      synced: BackupSummary & { writtenAt: string; device: DeviceKind }; device: BackupSummary };

interface RemoteCopy {
  read(): Promise<SyncedCopy | null>;                                    // { revision, writtenAt, device, content: Uint8Array }
  write(copy: SyncedCopy, expected: number | null): Promise<boolean>;    // false: the revision moved
}
```

For the caller:
- A question changes nothing; calling `syncNow` again without a choice asks again. Answer with the question's `revision`; if the synced copy has moved since, it asks again. `confirm-replace` accepts `keep: 'synced'` only; Cancel is just not calling again.
- `syncNow` rejects when the remote copy can't be reached or keeps moving (three tries).
- `syncStatus` records only syncs that sent, applied or first found both sides identical; `nothing` writes nothing, so a sync cannot retrigger itself through `subscribe`.
- Sign-out needs no call here: the logbook and sync state stay.

Decided while building:
- "Empty" means no synced rows at all (papers and checklists count), not `hasData()`.
- Identical content on both sides is in step, never a question.
- A synced copy with a table this app does not know is refused as `newer-format`.
- No safety copy is made when the device held nothing. Bringing one back swaps it with what it replaces.
- Keeping this device in a conflict makes no safety copy here (nothing on this device is replaced); the other device makes its own when it applies.
- 900 KB is 900,000 bytes.
