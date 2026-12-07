import type { RemoteCopy, SyncAccount } from '../../logbook';

export interface SyncSession {
  account: SyncAccount;
  /** This account's synced copy; `remote.account` is `account.id`, and it never reaches another account's. */
  remote: RemoteCopy;
}

/** Where sync signs in and keeps the synced copy. Firebase is one; tests use an in-memory one. */
export interface SyncProvider {
  /** Fetches what signing in needs, so that `signIn` can open its window within the tap. Safe to repeat. */
  prepare?(): Promise<void>;
  /**
   * Signs the pilot in. Called straight from a tap, so a popup is allowed. Resolves false if the pilot closed it;
   * rejects if it failed.
   */
  signIn(): Promise<boolean>;
  signOut(): Promise<void>;
  /**
   * Who is signed in, once any earlier session has been restored, and their synced copy. Rejects with SignedOutError
   * when nobody is, and otherwise when that can't be found out.
   */
  session(): Promise<SyncSession>;
}

/** The browser would not open the sign-in window. Another tap usually does. */
export class PopupBlockedError extends Error {
  constructor() {
    super('The sign-in window was blocked');
    this.name = 'PopupBlockedError';
  }
}

export class SignedOutError extends Error {
  constructor() {
    super('Not signed in');
    this.name = 'SignedOutError';
  }
}
