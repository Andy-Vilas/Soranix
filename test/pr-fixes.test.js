// Two slips fixed when merging pull requests #101 and #114.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const take = (src, re) => { const m = re.exec(src); assert.ok(m, String(re)); return m[0]; };

test('YouTube Music lyrics: a song nobody has lyrics for answers null (no error)', async () => {
  const src = take(read('ytm.js'), /^async function ytLyrics\([\s\S]*?\n\}/m);
  const run = new Function('YT', 'fetchLyrics', 'S', 'QU', 'isVideoRow', 'ytAudioId', 'ytCached', 'YT_KEEP', 'window', 'videoSong', src + '\nreturn ytLyrics;')(
    { svc: 'ytm' }, async () => null, { now: [] }, { items: [] }, () => false, async () => null, (_k, _t, f) => f(), {}, { desktop: {} }, (name, artist) => ({ name, artist }));
  assert.equal(await run({ id: 'a' }, { name: 'Song', artist: 'Artist', dur: 1000 }), null);
});

test('Local API: only services with public song pages give a link', async () => {
  const src = take(read('api.js'), /^async function apiStatus\([\s\S]*?\n\}/m);
  const kind = { ytm: 'yt', sc: 'sc', spotify: 'sp', rb: 'rb', nd: 'nd', file: 'lf' };
  const link = async (uri, url = '/a/b') => {
    const S = { track: { id: '1', uri, name: 'Song', artists: [], url }, now: [], pl: [], lib: [] };
    const known = { S, QU: { items: [] }, svcOfRow: t => kind[t.uri.split(':')[0]], ROW_SVC: {}, curRow: () => 'sp', songLinkOf: async () => 'link' };
    const any = new Proxy(known, { has: (_t, k) => typeof k === 'string' && !(k in globalThis), get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : () => 0) });
    return (await new Function('env', `with (env) { ${src}\nreturn apiStatus(); }`)(any)).track.link;
  };
  for (const u of ['ytm:1', 'sc:1', 'spotify:track:1']) assert.equal(await link(u), 'link', u);
  for (const u of ['rb:1', 'nd:1', 'file:1']) assert.equal(await link(u), null, u);
  assert.equal(await link('sc:1', ''), null, 'a SoundCloud page not known yet is not looked up');
});

test('Local API: the cover is passed on, but not a huge or broken one', async () => {
  const http = require('http'), { createApi } = require('../api-main.js');
  const pics = http.createServer((q, r) => {
    r.writeHead(200, { 'Content-Type': 'image/png', ...(q.url === '/broken' ? { 'Content-Length': 1000 } : {}) });
    if (q.url === '/broken') { r.write('half'); return setTimeout(() => r.destroy(), 50); }
    r.end(q.url === '/huge' ? Buffer.alloc(6 * 1024 * 1024) : 'picture');
  });
  await new Promise(r => pics.listen(0, '127.0.0.1', r));
  let cover = '';
  const token = 'a'.repeat(64), srv = await createApi({ token: () => token, port: 0, ask: async () => ({ status: { track: { cover } } }) });
  const get = async p => {
    cover = `http://127.0.0.1:${pics.address().port}${p}`;
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/v1/cover`, { headers: { Authorization: 'Bearer ' + token } });
    return [r.status, await r.text()];
  };
  try {
    assert.deepEqual(await get('/ok'), [200, 'picture']);
    const huge = await get('/huge'); assert.equal(huge[0], 502); assert.match(huge[1], /cover_too_large/);
    const broken = await get('/broken'); assert.equal(broken[0], 502); assert.match(broken[1], /cover_fetch_failed/);
  } finally { for (const s of [srv, pics]) { s.closeAllConnections(); s.close(); } }
});
