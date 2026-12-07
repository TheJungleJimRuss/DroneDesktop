/** Where the synced copy lives. The sync engine talks only to this; Firebase will be one adapter. */

export type DeviceKind = 'phone' | 'computer';

export interface SyncedCopy {
  /** 1 for the first write, then one more each time. */
  revision: number;
  /** ISO time the writing device sent it. */
  writtenAt: string;
  /** The kind of device that wrote it. */
  device: DeviceKind;
  /** Which device wrote it, so a device knows its own copy even when the reply to the write never arrived. */
  writer: string;
  /** The gzip-compressed backup document. */
  content: Uint8Array;
}

/** Who is signed in. */
export interface SyncAccount {
  id: string;
  email: string;
}

export interface RemoteCopy {
  /**
   * The id of the account this copy belongs to, fixed for the life of the object: its `read` and `write` never reach
   * another account's. What a device remembers of a sync counts only for the same account.
   */
  readonly account?: string;
  /** The synced copy, or null if there is none yet. Rejects when it can't be reached. */
  read(): Promise<SyncedCopy | null>;
  /**
   * Stores `copy` only if the stored revision is still `expected` (null: there is still no copy), as one atomic
   * step. Resolves false, changing nothing, when it has moved. Rejects when it can't be reached.
   */
  write(copy: SyncedCopy, expected: number | null): Promise<boolean>;
}

/** A remote copy held in memory, for tests: share one between two logbooks. */
export function memoryRemoteCopy(account?: string): RemoteCopy {
  let stored: SyncedCopy | null = null;
  const clone = (copy: SyncedCopy): SyncedCopy => ({ ...copy, content: copy.content.slice() });
  return {
    account,
    async read() {
      return stored && clone(stored);
    },
    async write(copy, expected) {
      if ((stored?.revision ?? null) !== expected) return false;
      stored = clone(copy);
      return true;
    },
  };
}
