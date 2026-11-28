# PWA storage and backup facts (as of 2026-11-20)

Research for wayfinder ticket `docs/wayfinder/logbook-v1/04-pwa-storage-and-backup-facts.md`. Scope: what an offline, phone-first, single-user logbook PWA can rely on for on-device storage, and how it can write and read a backup file on iOS, Android and desktop.

## Bottom line

- **Store data in IndexedDB.** It is the one structured store with full, long-standing support everywhere. OPFS is also available everywhere now, but it adds nothing for small records, and Safari only gained `createWritable()` in Safari 26.
- **Installed PWAs are the safe path on both platforms.** On iOS, Home Screen web apps are outside Safari's 7-day script-storage deletion. On both iOS and Android, being installed is a stated input to granting `navigator.storage.persist()`.
- **Some eviction risk remains.** `persist()` is granted silently by heuristics and can be refused. Users can always clear data, and on iOS the in-browser (Safari tab) copy and the Home Screen copy are separate stores. The backup file is the real safety net.
- **Backup write:** Use Web Share with a file on iOS and Android, and `showSaveFilePicker()` on Chromium desktop and Chrome Android 132+. `<a download>` is the fallback everywhere. Chromium will **not** share a `.json` file, so the backup needs a `.txt` or `.csv` extension and a `text/plain` or `text/csv` type to go through the share sheet.
- **Backup read:** `<input type="file">` works on every platform. `showOpenFilePicker()` is an optional extra on Chromium.

## 1. Storage APIs and quotas

| | Chrome (desktop and Android) | Safari / iOS (17+) |
|---|---|---|
| Per-origin quota | up to 60% of disk, in both best-effort and persistent modes | up to ~60% of disk for browser apps; 15% for non-browser apps (WKWebView) |
| Overall cap | 80% of disk | 80% (browser apps) / 20% (other apps) |
| Home Screen / installed app | same origin as the browser | "same origin and overall quotas" as in the browser app |

Sources: MDN, Storage quotas and eviction criteria, https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria; WebKit, "Updates to Storage Policy" (Safari 17, 2023-08-10), https://webkit.org/blog/14403/updates-to-storage-policy/.

A logbook's data (a few MB at most) is nowhere near any quota. The quota does not decide anything here; eviction does.

API support (MDN browser-compat-data, `main` branch, read 2026-11-20, https://github.com/mdn/browser-compat-data):

| API | Chrome | Chrome Android | Safari / iOS | Firefox |
|---|---|---|---|---|
| IndexedDB | long-standing | long-standing | long-standing | long-standing |
| `navigator.storage.persist()` / `persisted()` | 55 | 55 | 15.2 | 57 |
| `navigator.storage.estimate()` | 61 | 61 | 17 | 57 |
| OPFS `navigator.storage.getDirectory()` | 86 | 109 | 15.2 | 111 |
| OPFS `createSyncAccessHandle()` (worker) | 102 | 109 | 15.2 | 111 |
| `FileSystemFileHandle.createWritable()` | 86 | 109 | **26** | 111 |

web.dev recommends IndexedDB for app data and OPFS for file-shaped content: https://web.dev/articles/storage-for-the-web. Safari 26 shipped "File System WritableStream API" support: https://webkit.org/blog/17333/webkit-features-in-safari-26-0/.

## 2. Eviction rules

### All engines: best-effort and persistent

- Origins start in **best-effort** mode. Under storage pressure the browser evicts whole origins in least-recently-used order. **Persistent** origins are skipped. In WebKit, an origin with an active page is also skipped. (MDN, link above; WebKit 14403.)
- Persistent storage is still cleared if the **user** clears site data. There is no API to turn persistence off. (web.dev, Persistent storage, https://web.dev/articles/persistent-storage)

### Safari: the 7-day cap on script-writable storage

- With tracking prevention on (the default), if an origin has had **no user interaction in the last seven days of browser use**, Safari deletes the data it created from script (IndexedDB, Cache API, service worker registrations, localStorage, OPFS). Cookies set by the server are exempt. MDN still documents this as current behaviour. (MDN, link above; first announced in WebKit's "Full Third-Party Cookie Blocking and More", 2020-03-24, https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)
- **Home Screen web apps:** WebKit's 2020 post says such apps "are not part of Safari" and keep "their own counter of days of use". The counter matches actual use of the app, so the timer resets whenever the app is opened. WebKit adds: "We do not expect the first-party in such a web application to have its website data deleted." web.dev states the policy "does not apply to installed PWAs that have been added to the home screen." (https://web.dev/articles/storage-for-the-web)
- So a Home Screen install is not affected by the 7-day cap in normal use. Using the app in a Safari tab is exposed to it: a pilot who skips flying for over a week of Safari use could lose data.
- WebKit later exempted origins with push subscriptions from "time-based website data eviction" (bug 314872, fixed 2026-05-18, https://bugs.webkit.org/show_bug.cgi?id=314872). This shows the time-based eviction path is still live in WebKit in 2026. It does not change the Home Screen picture.

### iOS: separate storage for the Home Screen app

- A Home Screen web app has its own storage container, apart from Safari's. Data written in a Safari tab is not visible to the installed app, and the reverse is also true. (WebKit bug 181849, https://bugs.webkit.org/show_bug.cgi?id=181849; web.dev storage-for-the-web.) The app needs an import path anyway, for example the restore flow, and the docs should tell the user to install before logging.
- Safari 26: "By default, every website added to the Home Screen opens as a web app", even without a manifest (WebKit 17333).

## 3. `navigator.storage.persist()` behaviour

- **Chrome:** no prompt; the request is granted or denied automatically. The heuristics are site engagement, whether the site is **installed or bookmarked**, and whether it holds notification permission. A denial is silent, and later calls are re-evaluated. (web.dev persistent-storage; MDN)
- **Safari:** no prompt; granted by heuristics. WebKit names one: "whether the website is opened as a Home Screen Web App". (WebKit 14403)
- **Firefox:** shows a permission prompt to the user. (MDN)
- Takeaway: call `persist()` from the installed app (for example on first launch and again after the first saved flight), read `persisted()`, and show the result in the app. A false result means the backup reminder matters more.

## 4. Writing a backup file

| Mechanism | iOS Safari / Home Screen | Android Chrome | Desktop Chrome/Edge | Desktop Safari | Firefox |
|---|---|---|---|---|---|
| `showSaveFilePicker()` | **No** | Yes, from Chrome 132 | Yes, from 86 | No | No |
| Web Share with `files` (`navigator.share({files})`) | Yes (Safari 14+) | Yes (Chrome Android 76+) | Yes on Windows/ChromeOS (89+); all desktop from 128 | Yes (14+) | No (flag only) |
| `<a download>` with a Blob URL | Yes (iOS Safari 13+) | Yes | Yes | Yes (10.1+) | Yes |

Sources: MDN browser-compat-data (`api/Window.json`, `api/Navigator.json`, `html/elements/a.json`); Chrome 132 release post ("From Chrome 132, the API is now available on Android and in WebViews"), https://developer.chrome.com/blog/new-in-chrome-132; web.dev Web Share, https://web.dev/articles/web-share; caniuse, https://caniuse.com/web-share and https://caniuse.com/mdn-api_window_showsavefilepicker.

Constraints that matter:

- **Chromium's Web Share file-type allowlist excludes JSON.** On both Android and desktop, Chromium accepts only listed extensions and MIME types: images, audio, video, PDF, and the text types `.txt`, `.text`, `.csv`, `.css`, `.html` (`text/plain`, `text/csv`, `text/css`, `text/html`). `.json` and `application/json` are rejected. Sources: Chromium `chrome/browser/webshare/share_service_impl.cc` (desktop) and `components/browser_ui/webshare/android/java/.../ShareServiceImpl.java` (Android), https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/webshare/share_service_impl.cc. Always check with `navigator.canShare({files})` first.
- `navigator.share()` needs a user gesture, such as a tap. It cannot run on load. (web.dev Web Share)
- On iOS, Web Share is the user-friendly route: the share sheet offers "Save to Files", iCloud Drive, AirDrop, Mail and other apps. A download from `<a download>` on iOS goes to the Downloads folder in Files, which is less discoverable.
- With `showSaveFilePicker()` on Chromium, the app can keep the file handle (it can be stored in IndexedDB) and overwrite the same backup file later, after a permission re-prompt.
- The Android implementation of `showSaveFilePicker()` is new (Jan 2025). An early Intent-to-Ship report said save-as could only pick existing files, not create new ones (https://groups.google.com/a/chromium.org/g/blink-dev/c/x3IcFv2jY6c). See Unconfirmed.

## 5. Reading a backup file (restore)

- `<input type="file" accept="...">` works on every target. On iOS it opens the Files picker, on Android the system picker, on desktop the OS dialog. It is the baseline restore path.
- `showOpenFilePicker()` is available on Chrome desktop 86+ and Chrome Android 132+. It is not available in Safari or Firefox (MDN BCD). It is only worth adding to reopen a remembered handle.
- Incoming Web Share Target (sharing a file into the PWA) is a manifest feature. It was not researched here and is Chromium/Android-oriented. It is not needed for v1.

## 6. Recommendation inputs for the decision

1. IndexedDB, through a wrapper such as Dexie, as the only store. No need for OPFS.
2. Prompt the user to install before first use. On iOS, explain that the Safari tab and the Home Screen app do not share data.
3. Call `persist()` from the installed app and show whether it was granted.
4. Backup export: try `showSaveFilePicker` first, then Web Share with files (with a `canShare` check), then `<a download>`. Use a text MIME type and an allowlisted extension, for example JSON content in a `.txt` file, or CSV for a spreadsheet-friendly export. Note that Safari's file pickers and share sheet do not have Chromium's allowlist (unconfirmed, see below).
5. Restore: `<input type="file">`.
6. Add a "last backup" date and a reminder, since every store can still be wiped by the user or the OS.

## Unconfirmed / open

- **No primary source for Safari 26 that reaffirms the Home Screen exemption.** The exemption rests on WebKit's 2020 post plus web.dev; MDN's current text describes the 7-day rule without mentioning Home Screen apps. No later WebKit source contradicts it.
- **Exact Safari `persist()` heuristics** beyond "opened as a Home Screen Web App" are not documented. Whether a persisted origin is also excluded from the 7-day cap in a Safari tab is not stated.
- **Removing the Home Screen icon on iOS** likely deletes that app's storage. No primary source was found for this.
- **Safari's Web Share file-type rules:** no WebKit allowlist was found. It is assumed, not verified, that `.json` shares fine on iOS. Using `.txt` or `.csv` avoids the question.
- **Android `showSaveFilePicker()` details:** whether "create new file" and suggested names work in current Chrome was not verified on a device. Test before relying on it.
- **Android eviction specifics:** Chrome on Android uses the same quota and LRU rules as desktop according to MDN. No Android-only proactive eviction is documented. How Android's own "clear storage" and low-storage cleanup interact with an installed WebAPK was not researched.
- Caniuse lists only the latest Chrome Android version (157). Chrome Android support dates here come from MDN BCD.
