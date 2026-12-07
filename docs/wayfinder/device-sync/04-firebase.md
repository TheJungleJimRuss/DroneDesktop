---
title: Firebase sign-in and synced copy
labels: [wayfinder:task]
status: open
assignee:
blocked_by: [03]
---

Spec: [device-sync](../../specs/device-sync.md). Needs the pilot's Firebase project (spec, Further Notes).

Project set up 2026-12-07: Spark, Google sign-in on, authorised domains include `localhost` and `thejunglejimruss.github.io`, Firestore (Standard, `nam5`, production mode) with `firestore.rules` published; Analytics and Gemini off. Web config (public by design):

```ts
const firebaseConfig = {
  apiKey: 'AIzaSyC1nUxNeEo_vkcDH8S8aC1AgOmpJ9cXqz4',
  authDomain: 'dronedesktop.firebaseapp.com',
  projectId: 'dronedesktop',
  storageBucket: 'dronedesktop.firebasestorage.app',
  messagingSenderId: '484589395371',
  appId: '1:484589395371:web:fcdbb879dddf9603b8c6ee',
};
```

- [ ] Verify current Spark terms and popup sign-in in the installed Android app.
- [x] Google sign-in and one Firestore document per user, behind the remote copy interface; revision checked in a transaction. (Built 2026-12-07; tested with a fake SDK only.)
- [x] The Sync page shows the signed-in account; signing in with a different account counts as a first sync (asks before replacing). With no synced copy there, it asks before sending. (User, 2026-12-07.)
- [ ] Security rules in the repo allowing only the signed-in user. (`firestore.rules` written 2026-12-07: the document is `logbooks/{userId}`; not yet tested against Firebase.)
- [x] SDK loaded only when the Sync page is opened or sync is on; offline launch unaffected. (User, 2026-12-07: early load kept so the sign-in popup is not blocked.)
- [ ] Checked by hand on the Android phone and the Mac, phone first.
