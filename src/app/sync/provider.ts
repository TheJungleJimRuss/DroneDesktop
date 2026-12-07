import type { RemoteCopy } from '../../logbook';

/** Where sync signs in and keeps the synced copy. Firebase will be one; tests use an in-memory one. */
export interface SyncProvider {
  /**
   * Signs the pilot in. Called straight from a tap, so a popup is allowed. Resolves false if the pilot closed it;
   * rejects if it failed.
   */
  signIn(): Promise<boolean>;
  signOut(): Promise<void>;
  /** The signed-in pilot's synced copy. Rejects when it can't be reached, signed out included. */
  remote: RemoteCopy;
}

/** The app's provider. None yet, so the Sync section is hidden. */
export function configuredProvider(): SyncProvider | undefined {
  return undefined;
}
