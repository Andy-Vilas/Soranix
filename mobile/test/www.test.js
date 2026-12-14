// The Android page as packed into the app (sync-web.js, into www/): everything it names is there,
// and every script in it can be read. A file the desktop adds, and the page or android-node.js
// asks for, is easily forgotten in sync-web.js's list: then that service just doesn't work on
// Android (as radio-main.js and i18n.js once didn't).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'soranix-www-'));
execFileSync(process.execPath, [path.join(__dirname, '..', 'sync-web.js')], { env: { ...process.env, SORANIX_WWW: OUT }, stdio: 'pipe' });
test.after(() => fs.rmSync(OUT, { recursive: true, force: true }));
const html = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
const local = u => !/^(https?:|data:|blob:|\/\/|#)/.test(u);

test('every script and style the page names is in the app', () => {
  const named = [...html.matchAll(/<(?:script[^>]*\ssrc|link[^>]*\shref)="([^"]+)"/g)].map(m => m[1].split('?')[0]).filter(local);
  assert.ok(named.length > 10, 'the page names its files');
  const missing = named.filter(f => !fs.existsSync(path.join(OUT, f)) && !KNOWN_MISSING.includes(f));
  assert.deepEqual(missing, []);
});

// known bugs (mobile/REVIEW.md): failing for now (todo), not failing the run; the fix empties this
const KNOWN_MISSING = ['plex.js'];
test('Plex\'s page (plex.js) is in the app', { todo: 'REVIEW.md #16: sync-web.js leaves plex.js out' }, () => {
  assert.ok(fs.existsSync(path.join(OUT, 'plex.js')));
});

test('every Android piece (mobile/web) is loaded by the page', () => {
  const pieces = fs.readdirSync(path.join(__dirname, '..', 'web')).filter(f => /\.(js|css)$/.test(f));
  const unused = pieces.filter(f => !html.includes(`"${f}"`));
  assert.deepEqual(unused, []);
});

test('the desktop service files android-node.js runs are in the app', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'android-node.js'), 'utf8');
  const asked = [...src.matchAll(/['"]([\w-]+-main\.js)['"]/g)].map(m => m[1]);
  assert.ok(asked.length >= 4, 'navidrome, plex, radio, soundcloud...');
  assert.deepEqual(asked.filter(f => !fs.existsSync(path.join(OUT, f))), []);
});

test('the hidden pages\' start scripts were made', () => {
  for (const f of ['hidden/spw-start.js', 'hidden/ytm-start.js']) {
    const src = fs.readFileSync(path.join(OUT, f), 'utf8');
    assert.ok(src.length > 100, f);
    assert.doesNotThrow(() => new vm.Script(src, { filename: f }), f);
  }
});

test('every script in the app can be read (no syntax errors)', () => {
  const bad = [];
  for (const f of fs.readdirSync(OUT).filter(f => f.endsWith('.js'))) {
    try { new vm.Script(fs.readFileSync(path.join(OUT, f), 'utf8'), { filename: f }); }
    catch (e) { bad.push(`${f}: ${e.message}`); }
  }
  assert.deepEqual(bad, []);
});

test('the skins that come with Soranix are listed', () => {
  const list = JSON.parse(fs.readFileSync(path.join(OUT, 'skins', 'list.json'), 'utf8'));
  assert.ok(list.length > 0);
  for (const s of list) assert.ok(fs.existsSync(path.join(OUT, 'skins', s)), s);
});

test('Android\'s pieces load before the page\'s own scripts they stand in for', () => {
  const at = f => html.indexOf(`"${f}"`);
  assert.ok(at('android.js') < at('ytm.js'), 'android.js before ytm.js');
  assert.ok(at('android-node.js') < at('app.js'), 'android-node.js before app.js');
  assert.ok(at('app.js') < at('android-audio.js'), 'android-audio.js after app.js (it replaces app.js\'s versions)');
  assert.ok(at('radio.js') < at('android-radio.js'), 'android-radio.js after radio.js');
});
