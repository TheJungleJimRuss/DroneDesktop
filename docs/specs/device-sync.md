# Spec: sync between phone and computer

Status: approved (2026-12-07). Label: ready-for-agent.

## Problem Statement
The logbook on the Android phone and the one on the Mac are separate. The only way between them is saving a backup
and restoring it by hand.

## Solution
An optional **sync**: sign in with Google under More, and the whole logbook follows the pilot between devices through
a **synced copy** held in Firebase. It happens by itself while the app is open and online. The pilot edits on one
device at a time; if both changed anyway, the app asks which to keep. Whatever gets replaced is kept as a
**safety copy**.

## User Stories
1. As the pilot, I want to turn sync on with my Google account, so that I have no new password.
2. As the pilot, I want the app to work exactly as before when I haven't signed in, so that sync is never required.
3. As the pilot, I want flights recorded on my phone to appear on my Mac without tapping anything.
4. As the pilot, I want setup and edits made on my Mac to appear on my phone.
5. As the pilot, I want to fly offline and have changes sent when I'm back online.
6. As the pilot, I want sync to never block or delay Start and Stop.
7. As the pilot, I want a newer synced copy to wait while a flight is running, so that the flight isn't disturbed.
8. As the pilot, I want to turn sync on from my phone first, so that the phone's data becomes the shared logbook.
9. As the pilot, I want a confirmation before a device's own data is replaced the first time, so that turning sync on
   in the wrong order loses nothing.
10. As the pilot, I want an empty device to download the logbook with no questions.
11. As the pilot, when both devices changed, I want to see counts and dates for each and choose which to keep.
12. As the pilot, I want to put off that choice, so that I can keep using the app (sync pauses until I choose).
13. As the pilot, I want the replaced data kept as a safety copy that I can bring back or save as a backup file.
14. As the pilot, I want Day / Night to stay per device.
15. As the pilot, I want to see when the last sync happened and whether something is waiting or failed.
16. As the pilot, I want a quiet line, never a notification, when sync needs me.
17. As the pilot, I want to sign out and keep the logbook on the device.
18. As the pilot, I want only my account able to read my synced copy.
19. As the pilot, I want an out-of-date app to refuse a newer synced copy and ask me to update.
20. As the pilot, I want backup, restore and flight export to keep working as they do now.

## Implementation Decisions
- **Whole-logbook snapshot, not record merge** (ADR 0003). The synced copy is the backup document, gzip-compressed,
  with a revision number, the time and the kind of device that wrote it. No Dexie schema change.
- **Firebase** (Spark plan): Authentication with Google popup sign-in, and one Firestore document per user.
  Security rules allow only that user. The SDK is loaded when the Sync page is opened or sync is on, never at launch
  with sync off (user, 2026-12-07).
- **A sync engine inside the logbook data module**, talking to a small **remote copy** interface (read; write only if
  the revision is still the one expected). Firebase is one adapter; tests use an in-memory one.
- **Change detection**: a hash of the synced content compared with the hash at the last sync.

| This device since last sync | Synced copy since last sync | Action |
|---|---|---|
| unchanged | unchanged | nothing |
| changed | unchanged | send |
| unchanged | newer | apply (safety copy first) |
| changed | newer | ask which to keep |

- **First sync**: with no synced copy, this device's data is sent; a device holding nothing sends nothing and waits. A device that has never synced and holds data,
  meeting an existing synced copy, shows what will replace it (source device, date, counts) with Replace / Cancel.
  Cancel leaves sync off. A device that has synced with one account, signing in to another that has no synced copy,
  asks before sending, naming the account; Cancel leaves sync off and signs out. A first-ever sign-in sends with no
  question (user, 2026-12-07).
- **When it runs**: at launch, on return to the app, on coming back online, and a few seconds after a change.
- **Running flight**: nothing is sent or applied until Stop.
- **Device-only facts**: theme, last backup date, sync state and the safety copy are never synced. Theme stays in
  backup files as today. Sync state and the safety copy stay out of backup files and survive a restore.
- **Safety copy**: two slots on the device (user, 2026-12-07). One holds what the pilot discarded by choosing (first
  Replace, or Keep synced copy) and only another such choice overwrites it; the other holds what a routine update
  replaced. Applying a synced copy does not
  change the last backup date.
- **Size**: a Firestore document holds 1 MiB. Over 900 KB compressed, sync stops with a line saying so; local data
  and backup are unaffected.
- **Screens**: a Sync section under More (sign in / out, last sync, state, safety copy, the which-to-keep choice) and a
  quiet line on Today only when sync needs the pilot or has failed repeatedly.

## Testing Decisions
- Seams: the logbook data module with fake-indexeddb, the injected clock and an in-memory remote copy (two logbooks
  sharing one remote covers the table above and the first-sync cases); Testing Library for the choice sheet; one
  Playwright check that the signed-out app works offline unchanged.
- Test behaviour: what each device holds afterwards, never internal calls.
- The Firebase adapter and the security rules are checked by hand on the two real devices.

## Out of Scope
Record-by-record merging, live updates while both devices are open, several users or sharing, other sign-in methods,
deleting the synced copy from inside the app, background sync while the app is closed.

## Further Notes
- Needs from the pilot before the Firebase slice: create a Firebase project, enable Google sign-in and Firestore,
  add `thejunglejimruss.github.io` as an authorised domain, paste the rules, and give the web config (it is public
  by design and may be committed).
- To verify before building that slice: current Spark terms (inactivity, Google sign-in) and popup sign-in in the
  installed Android app.
