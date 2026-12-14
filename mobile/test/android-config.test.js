// The Android app's own settings (AndroidManifest.xml, build.gradle): what it may do, and what
// Android keeps of it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const MANIFEST = fs.readFileSync(path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');

// (REVIEW.md #4: Android's cloud backups copied the page's storage, sign-ins included)
test('the app\'s data (sign-ins) isn\'t copied into Android\'s cloud backups', () => {
  assert.match(MANIFEST, /android:allowBackup="false"/);
});

test('only the player itself can be started by other apps (no other part is open to them)', () => {
  const exported = [...MANIFEST.matchAll(/<(activity|service|receiver|provider)\b[^>]*android:name="([^"]+)"[^>]*android:exported="true"/g)].map(m => m[2]);
  assert.deepEqual(exported.sort(), ['.MainActivity', 'androidx.media.session.MediaButtonReceiver'].sort());
});
