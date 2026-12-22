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
  const link = async uri => {
    const S = { track: { id: '1', uri, name: 'Song', artists: [] }, now: [], pl: [], lib: [] };
    const known = { S, QU: { items: [] }, svcOfRow: t => kind[t.uri.split(':')[0]], ROW_SVC: {}, curRow: () => 'sp', songLinkOf: async () => 'link' };
    const any = new Proxy(known, { has: (_t, k) => typeof k === 'string' && !(k in globalThis), get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : () => 0) });
    return (await new Function('env', `with (env) { ${src}\nreturn apiStatus(); }`)(any)).track.link;
  };
  for (const u of ['ytm:1', 'sc:1', 'spotify:track:1']) assert.equal(await link(u), 'link', u);
  for (const u of ['rb:1', 'nd:1', 'file:1']) assert.equal(await link(u), null, u);
});
