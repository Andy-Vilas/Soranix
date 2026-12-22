// jellyfin-main.js (Jellyfin): login, lists, playlists, streams and lyrics, asked from a stand-in server.
// Electron is a stand-in too (no keyring: the login is kept unlocked).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), Module = require('module');

const realLoad = Module._load;
Module._load = function (req, ...rest) {
  if (req === 'electron') return { safeStorage: { isEncryptionAvailable: () => false } };
  return realLoad.call(this, req, ...rest);
};
const jellyfin = require('../jellyfin-main.js');
Module._load = realLoad;

const audio = (id, more) => ({ Id: id, Type: 'Audio', Name: 'Song ' + id, Artists: ['Artist'], Album: 'Album', AlbumId: 'al1', AlbumPrimaryImageTag: 'tag',
  RunTimeTicks: 1800000000, UserData: { IsFavorite: id === 's1' }, PlaylistItemId: 'entry-' + id, ...more });
const ALBUM = { Id: 'al1', Type: 'MusicAlbum', Name: 'Album', AlbumArtist: 'Artist', ProductionYear: 1999, ImageTags: { Primary: 'tag' } };

let server, base, asked, handler, dir, order;
test.before(async () => {
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', d => { body += d; });
    req.on('end', () => {
      const u = new URL(req.url, 'http://x'), p = u.pathname, q = Object.fromEntries(u.searchParams), at = `${req.method} ${p}`;
      asked.push({ at, q, body: body ? JSON.parse(body) : null, auth: req.headers.authorization });
      const say = (o, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(o == null ? '' : JSON.stringify(o)); };
      if (at === 'GET /System/Info/Public') return say({ Id: 'srv', Version: '10.10.0' });
      if (at === 'POST /Users/AuthenticateByName') return JSON.parse(body).Pw === 'good' ? say({ AccessToken: 'tok', User: { Id: 'u1', Name: 'Jo' } }) : say({}, 401);
      if (!/Token="tok"/.test(req.headers.authorization || '')) return say({}, 401);
      const move = /^\/Playlists\/p1\/Items\/(entry-\w+)\/Move\/(\d+)$/.exec(p);
      if (move) { const id = move[1].slice(6); order = order.filter(x => x !== id); order.splice(Number(move[2]), 0, id); return say(null, 204); }
      if (at === 'GET /Playlists/p1/Items') return say({ Items: order.map(id => audio(id)) });
      if (at === 'POST /Playlists') return say({ Id: 'p2' });
      if (at === 'GET /Audio/s1/Lyrics') return say({ Metadata: { Title: 'Song s1' }, Lyrics: [{ Text: 'one', Start: 0 }, { Text: 'two', Start: 615000000 }] });
      if (at === 'GET /Audio/s2/Lyrics') return say({}, 404);
      if (at === 'GET /Artists') return say({ Items: [{ Id: 'ar1', Name: 'Artist', AlbumCount: 1 }] });
      if (at === 'GET /Items/p1') return say({ Id: 'p1', Name: 'Mix', ChildCount: 3 });
      if (p.startsWith('/Items/')) return say(audio(p.split('/')[2], { MediaSources: [{ Container: 'flac', Size: 42 }] }));
      if (at === 'GET /Items') {
        if (q.IncludeItemTypes === 'MusicAlbum') return say({ Items: [ALBUM] });
        if (q.IncludeItemTypes === 'Playlist') return say({ Items: [{ Id: 'p1', Name: 'Mix', ChildCount: 3 }] });
        const n = Math.min(Number(q.Limit) || 2, 60);
        return say({ Items: Array.from({ length: n }, (_, i) => audio('s' + (i + 1))) });
      }
      say(null, 204);
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => { server.closeAllConnections(); server.close(); });
test.beforeEach(() => {
  asked = []; order = ['s1', 's2', 's3'];
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soranix-jellyfin-'));
  jellyfin.register({ handle: (_n, fn) => { handler = fn; } }, { getPath: () => dir, getVersion: () => '1.0' });
});
const call = (fn, ...args) => handler(null, fn, args);
const login = () => call('setLogin', base + '/web/#/home', 'jo', 'good');
const did = at => asked.filter(a => a.at === at);

test('login: the address as the browser shows it, a token kept and the password not', async () => {
  assert.equal(await call('signedIn'), false);
  const a = await login();
  assert.equal(a.base, base); assert.equal(a.name, 'Jo');
  assert.equal(await call('signedIn'), true);
  const kept = fs.readFileSync(path.join(dir, 'jellyfin.json'), 'utf8');
  assert.match(kept, /tok/); assert.doesNotMatch(kept, /good/);
  await call('logout');
  assert.equal(await call('signedIn'), false); assert.equal(fs.existsSync(path.join(dir, 'jellyfin.json')), false);
});

test('login: a wrong password, no server and a wrong address say so, and nothing is kept', async () => {
  await assert.rejects(call('setLogin', base, 'jo', 'bad'), /Wrong user name or password/);
  await assert.rejects(call('setLogin', base, ' ', 'x'), /give the user name/);
  await assert.rejects(call('setLogin', 'http://127.0.0.1:1', 'jo', 'good'), /no Jellyfin server/);
  assert.equal(await call('signedIn'), false);
  await assert.rejects(call('liked'), /Connect to your Jellyfin server first/);
  await assert.rejects(call('constructor'), /unknown Jellyfin call/);
});

test('search, Discover and lists come in the shapes the player uses', async () => {
  await login();
  const r = await call('findPage', 'song', '', null);
  assert.equal(r.items.length, 40); assert.equal(r.next, '40');
  const s = r.items[0];
  assert.deepEqual([s.kind, s.videoId, s.title, s.artists, s.dur, s.albumId, s.starred], ['track', 's1', 'Song s1', ['Artist'], 180000, 'al1', true]);
  assert.match(s.img, /\/Items\/al1\/Images\/Primary\?/);
  assert.deepEqual((await call('findPage', 'a', 'albums', null)).items.map(x => [x.type, x.id, x.sub]), [['album', 'al1', 'Album • Artist • 1999']]);
  assert.equal((await call('findPage', 'a', 'artists', null)).items[0].type, 'artist');
  const home = await call('home');
  assert.equal(home.length, 6); assert.equal((await call('shelfMore', 'recent', null, null)).next, 'recent:120');
  await assert.rejects(call('shelfMore', 'nope'), /unknown section/);
  for (const [fn, id] of [['album', 'al1'], ['artist', 'ar1'], ['liked'], ['playlist', 'p1']]) assert.ok((await call(fn, id)).length, fn);
  assert.equal((await call('playlists'))[0].name, 'Mix');
  const more = await call('starredMore'); assert.equal(more.albums.length + more.artists.length, 2);
});

test('playlists: new, add only what is missing, rename, move, remove, delete', async () => {
  await login();
  assert.equal((await call('newPlaylist', 'New', ['s1'])).id, 'p2');
  await assert.rejects(call('newPlaylist', ' ', []), /a name/);
  await call('addToPlaylist', 'p1', ['s1', 's9']); assert.equal(did('POST /Playlists/p1/Items')[0].q.ids, 's9');
  assert.equal((await call('editPlaylist', 'p1', { title: 'Renamed', sharing: 'public' })).name, 'Renamed');
  assert.deepEqual(did('POST /Playlists/p1')[0].body, { Name: 'Renamed', IsPublic: true });
  for (const [where, want] of [['top', 's3 s1 s2'], ['down', 's1 s3 s2'], ['bottom', 's1 s2 s3'], ['up', 's1 s3 s2'], [{ before: 's1' }, 's3 s1 s2']]) {
    assert.equal((await call('moveInPlaylist', 'p1', ['s3'], where)).join(' '), want); assert.equal(order.join(' '), want, 'on the server');
  }
  await assert.rejects(call('moveInPlaylist', 'p1', ['s3'], 'x'), /bad move/);
  assert.equal(await call('removeFromPlaylist', 'p1', ['s2']), 1); assert.equal(did('DELETE /Playlists/p1/Items')[0].q.entryIds, 'entry-s2');
  await call('deletePlaylist', 'p1'); assert.equal(did('DELETE /Items/p1').length, 1);
});

test('playing: the stream link, favorites, play counts, lyrics and the original file', async () => {
  await login();
  const s = await call('stream', 's1'), u = new URL(s.url);
  assert.equal(u.pathname, '/Audio/s1/universal'); assert.equal(u.searchParams.get('ApiKey'), 'tok'); assert.equal(s.track.title, 'Song s1');
  await call('like', ['s1']); await call('unlike', ['s1']); await call('starItem', 'album', 'al1', true);
  assert.deepEqual([did('POST /UserFavoriteItems/s1').length, did('DELETE /UserFavoriteItems/s1').length, did('POST /UserFavoriteItems/al1').length], [1, 1, 1]);
  await assert.rejects(call('starItem', 'song', 's1', true), /only albums and artists/);
  await call('scrobble', 's1', false); await call('scrobble', 's1', true);
  assert.deepEqual([did('POST /Sessions/Playing').length, did('POST /UserPlayedItems/s1').length], [1, 1]);
  assert.equal((await call('lyrics', 's1')).syncedLyrics, '[00:00.00]one\n[01:01.50]two'); assert.equal(await call('lyrics', 's2'), null);
  const f = await jellyfin.fileFor('s1'); assert.deepEqual([f.suffix, f.size], ['flac', 42]); assert.match(f.url, /\/Items\/s1\/Download\?ApiKey=tok/);
});
