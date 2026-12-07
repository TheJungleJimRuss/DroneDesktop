/**
 * The only file that imports Firebase. Imported dynamically (`firebase-provider.ts`), so it is its own chunk and
 * nothing of it runs until sync is wanted.
 */
import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  signInWithPopup,
  signOut,
  type PopupRedirectResolver,
} from 'firebase/auth';
import { Bytes, doc, getDoc, getFirestore, runTransaction } from 'firebase/firestore/lite';
import type { SyncAccount, SyncedCopy } from '../../logbook';

/** Public by design: `firestore.rules` is what keeps each account's copy private. */
const CONFIG = {
  apiKey: 'AIzaSyC1nUxNeEo_vkcDH8S8aC1AgOmpJ9cXqz4',
  authDomain: 'dronedesktop.firebaseapp.com',
  projectId: 'dronedesktop',
  storageBucket: 'dronedesktop.firebasestorage.app',
  messagingSenderId: '484589395371',
  appId: '1:484589395371:web:fcdbb879dddf9603b8c6ee',
};

export interface FirebaseSdk {
  /** Resolves once the session the browser kept has been restored. */
  ready(): Promise<void>;
  user(): SyncAccount | null;
  /** Loads the helper the Google window needs, so that `signInWithPopup` can open it within the tap. */
  preparePopup(): Promise<void>;
  /** Opens the Google window, at once after `preparePopup`. */
  signInWithPopup(): Promise<void>;
  signOut(): Promise<void>;
  readCopy(userId: string): Promise<SyncedCopy | null>;
  writeCopy(userId: string, copy: SyncedCopy, expected: number | null): Promise<boolean>;
}

/**
 * The SDK's sign-in helper comes from apis.google.com, and its script has no time limit. On phones and Safari the SDK
 * loads it before restoring the session, so an unreachable host would stop sync there; elsewhere it loads it only
 * after the tap. So the SDK is told never to load it early, and `preparePopup` asks for it. Both lean on internal
 * names: should a later SDK rename them, sign-in still works, the SDK's own way.
 */
let helper: { _initialize?(auth: unknown): Promise<unknown> } | undefined;

class OwnTimingResolver extends (browserPopupRedirectResolver as unknown as new () => object) {
  constructor() {
    super();
    helper = this as typeof helper; // the SDK makes one, and signs in with it
  }

  get _shouldInitProactively() {
    return false;
  }
}

function build(): FirebaseSdk {
  const app = initializeApp(CONFIG);
  const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    popupRedirectResolver: OwnTimingResolver as unknown as PopupRedirectResolver,
  });
  const google = new GoogleAuthProvider();
  // always offer the account list, so the pilot can pick a different one
  google.setCustomParameters({ prompt: 'select_account' });
  const db = getFirestore(app);
  const copyOf = (userId: string) => doc(db, 'logbooks', userId);

  return {
    ready: () => auth.authStateReady(),
    user: () => (auth.currentUser ? { id: auth.currentUser.uid, email: auth.currentUser.email ?? 'your Google account' } : null),
    preparePopup: async () => void (await helper?._initialize?.(auth)),
    signInWithPopup: () => signInWithPopup(auth, google).then(() => {}),
    signOut: () => signOut(auth),

    async readCopy(userId) {
      const found = await getDoc(copyOf(userId));
      if (!found.exists()) return null;
      const { revision, writtenAt, device, writer, content } = found.data();
      // content of the wrong type reads as empty, which sync then refuses as unreadable
      return { revision, writtenAt, device, writer, content: content instanceof Bytes ? content.toUint8Array() : new Uint8Array() };
    },

    writeCopy: (userId, { revision, writtenAt, device, writer, content }, expected) =>
      runTransaction(db, async (transaction) => {
        const found = await transaction.get(copyOf(userId));
        if ((found.exists() ? found.data().revision : null) !== expected) return false;
        transaction.set(copyOf(userId), { revision, writtenAt, device, writer, content: Bytes.fromUint8Array(content) });
        return true;
      }),
  };
}

let made: FirebaseSdk | undefined;
/** One per page: Firebase can't be set up twice. */
export const createSdk = (): FirebaseSdk => (made ??= build());
