# Android review: findings to work through

Each item says whether the desktop app has the same bug (**Desktop too**) or not.

From a review of the Android build (December 2026). Worked on one at a time; each is ticked off
with the commit that fixed it.

## Security

- [x] **1. The audio relay has no password.** *Fixed: a 128-bit secret starts every address (new each start; checked in constant time), refusals carry no cross-site header, answers only for `https://127.0.0.1`. 7 relay tests. Checked on a Galaxy Tab S6 Lite: radio plays through the relay. Still to check there: a song from the tablet, and an outside request refused.* `AudioRelay.java` listens on `127.0.0.1` and anyone
  on the phone can ask it for things: every other app (no permission needed), and maybe web pages
  in the phone's browser, since every answer says `Access-Control-Allow-Origin: *`. It serves the
  phone's whole music library and its covers at `/lf/<id>` and `/lf-art/<id>`, ids counting up
  from 1. That gets around Android's music permission (`READ_MEDIA_AUDIO`), which only Soranix was
  given. Fix: a random secret, made each time the app starts, needed in every relay address; and
  answers that only Soranix's own page (`https://127.0.0.1`) may read.
  - **Tested on the emulator (Android 16, Chrome 158), before the fix:**
    - Another user on the phone (`adb shell`, with `nc`) found the song by trying ids 1 to 60 and
      downloaded all of it (3.5 MB of a WAV file).
    - A web page in Chrome (an app without the music permission), served from the computer
      (10.0.2.2, a home-network address), did the same: found id 41 and read all 3,528,044 bytes.
      A site on the internet may get Chrome's newer "local network" permission question first;
      not tested.
    - It only works while Soranix is running: in the background, not playing, Android freezes it
      and the relay doesn't answer. Playing music, or open on screen, it does.
    - The port changes each time the app starts, but a page or app can try them all.
  - The desktop's page server (`main.js`, port 8888, `/lf/` and `/lf-art/`) has no password
    either, but matters less: programs on a computer can read your music folders anyway, and its
    answers carry no `Access-Control-Allow-Origin`, so web pages can't read them. A website could
    still find out Soranix is running. A secret there too would be cheap tidying, not urgent.
- [x] **2. Remote debugging is always on** *Fixed: left to Capacitor, on in debug builds only; a test keeps it so. Android only (the desktop's debugger needs SORANIX_DEBUG=1).* (`webContentsDebuggingEnabled: true` in
  `capacitor.config.json`). Anyone with the phone on USB can read the page and its sign-ins
  (Spotify, YouTube Music, Plex...). Should be for debug builds only.
- [x] **3. The relay follows any redirect.** *Fixed: a public server's redirect into this phone or a private network (home, carrier, link-local; a name that can't be looked up counts as private) is refused; your own server at home may still redirect within it; public to public still followed. 4 tests. Limit: the name is looked up again to connect, so a server changing its DNS answer in between (rebinding) isn't caught. Android only (the desktop has no relay).* An allowed address (a radio station's) can send it on
  to any http(s) address, your home network's too, and the relay fetches it. Refuse private
  addresses after a redirect.
- [x] **4. Backups** *Fixed: `allowBackup="false"` (no cloud backups; moving to a new phone still copies, Android 12+). Test: test/android-config.test.js. Android only.* (`allowBackup="true"`) copy the page's storage (sign-ins) into Android's
  backups. Passwords kept with `keep` are locked by the keystore; the page's own storage isn't.
- [ ] **5. Spotify's sign-in pages run in the main web view** (`allowNavigation`), where
  Capacitor's bridge (cookies, kept secrets) is reachable. It's Spotify, but worth knowing.

## Robustness

- [x] **6. The relay's seeking** *Fixed: the last N bytes, 416 past the end or for nonsense; 7 range tests. **Desktop too** (`main.js` lfServe): `bytes=-N` gives the first bytes there as well (past the end is already 416).*: `bytes=-500` (the last 500 bytes) gives the first ones instead;
  a start past the end gives a negative length (should be 416).
- [x] **7. A thread for every relay connection, no limit** *Fixed: at most 24 at once (a pool), past that "503 busy" (the request read first, so the answer isn't lost to a reset); a connection that hasn't asked within 5 s is let go (it was 30). 3 tests. Android only (the desktop's server is Node's).*: skipping fast through a stream's
  pieces could pile them up. A small thread pool.
- [x] **8. The page reloads itself forever** *Fixed: again after 0.3, 1 and 3 s, then no more (PageRetry, 3 tests); a real load starts the count again, the web view's error page doesn't. Android only.* when it fails to load (`MainActivity.onReceivedError`),
  with no pause or limit. Maybe related to the tablet's white screen.
- [x] **9. Errors silently swallowed** *Fixed where it matters (window.sxWarn: the log and __errs): settings not kept in the keystore, the lock screen not updated, first start's windows, equalizer/balance/lean not reaching YouTube Music, YouTube Music not warming up, a hidden page's owner failing. Left quiet on purpose: audio resume refusals, scripts inside the hidden pages, optional settings. 5 tests. Android only.* (about 15 `catch {}` / `.catch(() => {})` in `mobile/web`):
  failures on a device leave nothing in the log.
- [x] **10. `versionCode 1` / `versionName "1.0"` never change** *Fixed: Soranix's version from package.json (1.0.347, code 1000347: major × 1,000,000 + minor × 1,000 + patch), checked in the built app. Note: Android won't install a lower code over a higher one. Android only.*: take them from `package.json`.
- [ ] **11. Spotify and YouTube Music run their real web players in hidden pages**: when those
  sites change, it breaks quietly. Something should notice and say so.

- [x] **16. Plex's page code isn't in the app.** *Fixed: `plex.js` is packed (Android only). Still to try Plex on a device.* `sync-web.js` leaves `plex.js` out, so Plex's
  library (songs, albums, playlists) can't work on Android; only the sign-in part (`pxapi`) is
  there. Found by the new page check (`test/www.test.js`).

## Tests

`cd mobile && npm test` (JavaScript, no install needed), `npm run test:java` (the relay), `npm run test:all`.
Known bugs have tests already, marked to be skipped (`@Ignore`, `todo`) until their fix turns them on.

- [x] **12. Node unit tests for `android-node.js`** (`node --test`, nothing to install): its Buffer
  and MD5 against known answers, relay link rewriting, `fixLinks`, the `fs` stand-in.
- [x] **13. A check that the Android page is complete**: after `sync-web.js`, every script and file
  the page names is in `www/` (would have caught the missing `radio-main.js` and `i18n.js`; found #16).
  Also `android-radio.js` (HLS through the relay) and `android-audio.js` (balance, equalizer,
  Premium's meter, quiet moments), `android-hidden.js` (the hidden YouTube Music and Spotify
  pages: bridge, sign-ins, Back, words passed as data not code), `android-local.js`,
  `android-pandora.js`, `android-skins.js`, and `android.js`'s lock screen and startup sound.
- [x] **17. Tests for `android.js`'s touch and layout** *Done without jsdom: test/mini-dom.js, a small stand-in DOM; test/android-touch.test.js (19: Back's order, long-press, one tap to play, Pandora's one-tap stations, the library's sections and ◀), test/android-layout.test.js (12). Checked they catch breakage: 4 deliberate breaks, 6 failures.* (Back, long-press, one tap to play, the
  stacked windows): they need a real page (jsdom, a development-only package); not added yet.
- [x] **14. Java unit tests for `AudioRelay`**: allowed addresses, relaying, seeking, redirects;
  tests waiting for #1 and #6. #3's test comes with its fix (it needs a way to tell a test server
  apart from a home-network one).
- [x] **15. CI** *`.github/workflows/android-tests.yml`: on pushes (your fork) and pull requests touching the Android app or the page: the JavaScript tests, the Java tests, the debug app built (kept 14 days). The repo's owner decides whether to keep it.*: build the app (`gradle assembleDebug`) and run 12 to 14 on every pull request.

Not automated: Spotify, YouTube Music and Bluetooth playback (real accounts, devices and protected
audio); those stay checks by hand.
