---
title: Firebase sign-in and synced copy
labels: [wayfinder:task]
status: open
assignee:
blocked_by: [03]
---

Spec: [device-sync](../../specs/device-sync.md). Needs the pilot's Firebase project (spec, Further Notes).

- [ ] Verify current Spark terms and popup sign-in in the installed Android app.
- [ ] Google sign-in and one Firestore document per user, behind the remote copy interface; revision checked in a transaction.
- [ ] The Sync page shows the signed-in account; signing in with a different account counts as a first sync (asks before replacing). (User, 2026-12-07.)
- [ ] Security rules in the repo allowing only the signed-in user. (`firestore.rules` written 2026-12-07: the document is `logbooks/{userId}`; not yet tested against Firebase.)
- [ ] SDK loaded only when sync is turned on; offline launch unaffected.
- [ ] Checked by hand on the Android phone and the Mac, phone first.
