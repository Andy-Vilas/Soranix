// The library's Favorites and Recent (app.js): which rows can be kept, how kept things show as
// cards, the sidebar's entries, what's said when something can't play. Taken from app.js and run
// on their own (app.js only runs in the player's window).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { SERVICES, serviceInfo } = require('../services');

const APP = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const same = (a, b, msg) => assert.equal(JSON.stringify(a), JSON.stringify(b), msg);
// a top-level declaration from app.js, given what it uses
function take(re, name, deps = {}) {
  const m = re.exec(APP);
  assert.ok(m, name + ' in app.js');
  return new Function(...Object.keys(deps), `${m[0]}\nreturn ${name};`)(...Object.values(deps));
}
const window = { SxServices: { SERVICES, serviceInfo } };
const SX_KIND = take(/^const SX_KIND = .*;$/m, 'SX_KIND');
const sxSvcName = take(/^const sxSvcName = .*;$/m, 'sxSvcName', { window });
const SX_MARK = take(/^const SX_MARK = .*;$/m, 'SX_MARK');
const WEB = { ti: { logoColor: '#14D8CC' } };
const sxColor = take(/^const sxColor = .*;$/m, 'sxColor', { WEB });
const sxTile = take(/^const sxTile = [\s\S]*?<\/svg>`\);$/m, 'sxTile', { sxColor, sxSvcName, SX_MARK });
const sxCards = take(/^const sxCards = [\s\S]*?\}\)\);$/m, 'sxCards', { sxSvcName, SX_KIND, sxTile });
const svcOfRow = t => (/^rb:/.test(t.uri) ? 'rb' : /^ti:/.test(t.uri) ? 'ti' : 'sp');
const ROW_SVC = { rb: 'rb', ti: 'ti', sp: 'spotify' };
const itemOf = YT => take(/^function sxItemOf\(r\) \{[\s\S]*?\n\}/m, 'sxItemOf', { YT, svcOfRow, ROW_SVC });
const sxError = take(/^const sxError = [\s\S]*?\.toUpperCase\(\);$/m, 'sxError', { sxSvcName });

test('kept things as covers: the name, then the service and what it is', () => {
  same(sxCards([{ key: 'ti:station:s9', svc: 'ti', kind: 'station', id: 's9', name: 'NRJ', img: 'n.png' }, { key: 'pd:liked:liked', svc: 'pd', kind: 'liked', id: 'liked', name: '' }]),
    [{ type: 'sx', id: 'ti:station:s9', uri: 'sx:ti:station:s9', name: 'NRJ', artist: 'TuneIn · station', img: 'n.png', imgLarge: 'n.png', sx: { key: 'ti:station:s9', svc: 'ti', kind: 'station', id: 's9', name: 'NRJ', img: 'n.png' } },
      { type: 'sx', id: 'pd:liked:liked', uri: 'sx:pd:liked:liked', name: 'Pandora', artist: 'Pandora · liked list', img: sxTile({ svc: 'pd', kind: 'liked' }), imgLarge: sxTile({ svc: 'pd', kind: 'liked' }), sx: { key: 'pd:liked:liked', svc: 'pd', kind: 'liked', id: 'liked', name: '' } }]);
});

test('no cover of its own: a tile in the service\'s colour, with its name and a mark for what it is', () => {
  const svg = decodeURIComponent(sxTile({ svc: 'ti', kind: 'station' }).replace('data:image/svg+xml,', ''));
  assert.match(svg, /#14D8CC/); assert.match(svg, />TuneIn</); assert.match(svg, /\(\(•\)\)/);
  assert.match(decodeURIComponent(sxTile({ svc: 'spotify', kind: 'liked' })), /#1DB954[\s\S]*♥/);
  assert.match(decodeURIComponent(sxTile({ svc: 'zz', kind: 'odd' })), /#3f3[\s\S]*♪/, 'unknown: the player\'s green, a note');
});

test('what can be kept: playlists and albums of the playing service, radio stations', () => {
  const ytm = itemOf({ on: true, svc: 'ytm' });
  same(ytm({ type: 'playlist', id: 'PL1', name: 'Gym', owner: 'me', img: 's.jpg', imgLarge: 'b.jpg' }), { svc: 'ytm', kind: 'playlist', id: 'PL1', name: 'Gym', sub: 'me', img: 'b.jpg' });
  same(ytm({ type: 'album', id: 7, name: 'Takk', artist: 'Sigur Rós' }), { svc: 'ytm', kind: 'album', id: '7', name: 'Takk', sub: 'Sigur Rós', img: '' });
  assert.equal(ytm({ type: 'artist', id: 'a' }), null, 'an artist: not yet');
  assert.equal(ytm({ type: 'track', uri: 'ytm:x', id: 'x' }), null, 'a song: not a list');
  assert.equal(ytm(null), null);
  const ti = itemOf({ on: true, svc: 'ti' });
  same(ti({ type: 'track', uri: 'ti:s9', id: 's9', name: 'NRJ', img: 'n.png' }), { svc: 'ti', kind: 'station', id: 's9', name: 'NRJ', img: 'n.png' });
  same(itemOf({ on: false })({ type: 'playlist', id: 'p', name: 'Mine' }).svc, 'spotify');
});

test('when it can\'t play: why, in the player\'s words', () => {
  const it = { svc: 'ti', name: 'NRJ' };
  assert.equal(sxError({ error: 'not_set_up' }, it), 'TUNEIN IS NOT SET UP HERE');
  assert.equal(sxError({ error: 'could_not_load', message: 'offline' }, it), 'COULD NOT LOAD NRJ: OFFLINE');
  assert.equal(sxError({ error: 'nothing_to_play' }, it), 'NOTHING TO PLAY THERE');
  assert.equal(sxError({ error: 'player_not_ready' }, it), 'THE PLAYER IS STILL STARTING - TRY AGAIN IN A SECOND');
  assert.equal(sxError({ error: 'weird' }, it), 'COULD NOT PLAY IT: WEIRD');
});

test('the sidebar of every service starts with Favorites and Recent', () => {
  const nodes = take(/^const sxTreeNodes = .*;$/m, 'sxTreeNodes', { sxOn: () => true })();
  same(nodes.map(n => n[0]), ['grp', 'sxfav', 'sxrecent']);
  same(take(/^const sxTreeNodes = .*;$/m, 'sxTreeNodes', { sxOn: () => false })(), []);
  const ytm = fs.readFileSync(path.join(__dirname, '..', 'ytm.js'), 'utf8'), local = fs.readFileSync(path.join(__dirname, '..', 'local.js'), 'utf8');
  for (const [f, src] of [['app.js', APP], ['ytm.js', ytm], ['local.js', local]]) assert.match(src, /const nodes = [^\n]*\n\s*\.\.\.sxTreeNodes\(\),/, f);
});
