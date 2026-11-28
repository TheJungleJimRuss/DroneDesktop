---
title: PWA storage and backup facts
labels: [wayfinder:research]
status: closed
assignee: claude
blocked_by: []
---

## Question

As of late 2026, how dependable is on-device storage for an installed PWA on iOS Safari and Android Chrome (IndexedDB/OPFS quotas, eviction rules, `navigator.storage.persist()` behaviour, installed vs. in-browser)? And what can a PWA use to write and read a backup file on each platform (File System Access API, `showSaveFilePicker`, Web Share with files, download/upload fallbacks)? Cite primary sources.

## Resolution

Findings: [docs/research/pwa-storage-and-backup.md](../../research/pwa-storage-and-backup.md)

- Use IndexedDB as the only store; quotas (~60% of disk per origin on Chrome and Safari 17+) are irrelevant at logbook scale. OPFS is supported everywhere but adds nothing here.
- Safari's 7-day script-storage deletion does not apply to iOS Home Screen web apps, which have their own usage counter. A Safari tab is exposed to it, and on iOS the tab and the Home Screen app have separate storage. Ask the user to install first.
- `persist()` is granted silently by heuristics on Chrome and Safari, and being installed or opened as a Home Screen app is a named factor. Call it from the installed app and show the result; users can still clear data, so the backup is the real safety net.
- Backup write: Web Share with files on iOS and Android, `showSaveFilePicker()` on Chromium desktop and Chrome Android 132+ (not Safari or Firefox), and `<a download>` as the universal fallback. Chromium will not share `.json` files; use `.txt`/`.csv` with a text MIME type.
- Restore: `<input type="file">` works on every platform.
- Unconfirmed: a Safari 26-era primary source reaffirming the Home Screen exemption, Safari's share file-type rules, and the details of Android's save picker.
