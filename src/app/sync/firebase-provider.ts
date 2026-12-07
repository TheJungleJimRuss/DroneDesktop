/**
 * Sync through Firebase. The SDK (`firebase-sdk.ts`) is loaded only when first needed. Every call but the sign-in
 * popup is timed out: a hung one would hold the sync lock in every tab.
 */
import type { FirebaseSdk } from './firebase-sdk';
import { PopupBlockedError, SignedOutError, type SyncProvider } from './provider';

/** How long a call may take. Generous: the synced copy can be most of a megabyte on a slow connection. */
export const TIMEOUT_MS = 30_000;

/** Sign-in errors that only mean the pilot backed out. */
const BACKED_OUT = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];

export function firebaseProvider(load: () => Promise<FirebaseSdk>, timeoutMs = TIMEOUT_MS): SyncProvider {
  let sdk: FirebaseSdk | undefined;
  let loading: Promise<FirebaseSdk> | undefined;

  function timed<T>(call: Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('Firebase took too long to answer')), timeoutMs)));
    return Promise.race([call, late]).finally(() => clearTimeout(timer));
  }

  /** The SDK, loading it first if need be. A load that fails or hangs is forgotten, so the next call tries again. */
  function loaded(): Promise<FirebaseSdk> {
    if (sdk) return Promise.resolve(sdk);
    loading ??= load().then((made) => (sdk = made));
    const attempt = loading;
    return timed(attempt).catch((error: unknown) => {
      if (loading === attempt) loading = undefined;
      throw error;
    });
  }

  const popup = (from: FirebaseSdk) =>
    from.signInWithPopup().then(
      () => true,
      (error: unknown) => {
        const code = (error as { code?: string } | null)?.code ?? '';
        if (BACKED_OUT.includes(code)) return false;
        throw code === 'auth/popup-blocked' ? new PopupBlockedError() : error;
      },
    );

  return {
    async prepare() {
      const from = await loaded();
      await timed(from.ready());
      await timed(from.preparePopup());
    },

    // not async: with the SDK already here the popup must open within the tap, or the browser blocks it
    signIn: () => (sdk ? popup(sdk) : loaded().then(popup)),

    async signOut() {
      await timed((await loaded()).signOut());
    },

    async session() {
      const from = await loaded();
      await timed(from.ready());
      const account = from.user();
      if (!account) throw new SignedOutError();
      /** Only while that account is still the signed-in one. */
      const call = async <T>(task: () => Promise<T>): Promise<T> => {
        if (from.user()?.id !== account.id) throw new SignedOutError();
        return timed(task());
      };
      return {
        account,
        remote: {
          account: account.id,
          read: () => call(() => from.readCopy(account.id)),
          write: (copy, expected) => call(() => from.writeCopy(account.id, copy, expected)),
        },
      };
    },
  };
}

/** The app's provider. */
export function configuredProvider(): SyncProvider | undefined {
  return firebaseProvider(() => import('./firebase-sdk').then((module) => module.createSdk()));
}
