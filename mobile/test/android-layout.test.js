// android.js: where the stacked windows go in landscape (two halves of the screen). A small
// stand-in page: windows with a height, shown or hidden; the layout writes where each one goes
// (--sx-x, --sx-y), which android.css uses.
const test = require('node:test');
const assert = require('node:assert/strict');
const { page } = require('./harness');

function el(id, { h = 0, hidden = false, cls = '' } = {}) {
  const classes = new Set(['win', ...cls.split(' ').filter(Boolean)]);
  if (hidden) classes.add('hidden');
  const props = {};
  const win = {
    id, offsetHeight: h, dataset: {},
    querySelector: () => null, appendChild() {}, matches: () => true,
    getBoundingClientRect: () => ({ top: parseInt(props['--sx-y'] || '0', 10), height: h }),
    classList: { contains: c => classes.has(c), add: c => classes.add(c), remove: c => classes.delete(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) },
    style: { setProperty: (k, v) => { props[k] = v; }, getPropertyValue: k => props[k] || '', removeProperty: k => { delete props[k]; } },
    props,
  };
  // its title bar, to hold and drag (android.js: reorder)
  win.title = { closest: sel => (sel === '.win.classic .title' ? win.title : sel === '.win' ? win : null) };
  return win;
}

// a tablet in landscape (1333 x 755): windows by id, and which are open
function layoutPage(wins, { W = 1333, H = 755, layout } = {}) {
  const byId = Object.fromEntries(wins.map(w => [w.id, w]));
  const rootProps = {}, rootClasses = {}, scrolls = [];
  const root = { clientWidth: W, clientHeight: H, classList: { add() {}, toggle: (c, on) => { rootClasses[c] = on; } }, style: { setProperty: (k, v) => { rootProps[k] = v; } } };
  byId.desktop = { scrollTop: 0, scrollTo(o) { scrolls.push(o); this.scrollTop = o.top; } };
  class Navigator {}
  const p = page({ globals: {
    Navigator, navigator: new Navigator(), innerWidth: W, innerHeight: H,
    document: {
      documentElement: root,
      getElementById: id => byId[id] || null,
      querySelector: s => (s.startsWith('#') && !s.includes(' ') ? byId[s.slice(1)] || null : null),
      querySelectorAll: s => (s === '.win.lib' ? wins.filter(w => w.classList.contains('lib')) : []),
      createElement: () => ({ addEventListener() {} }),
    },
  } });
  if (layout) p.window.localStorage.setItem('sx-layout', JSON.stringify(layout));
  p.load('android.js');
  const at = id => [parseInt(byId[id].props['--sx-x'], 10), parseInt(byId[id].props['--sx-y'], 10)];
  // a finger: held on a window's title bar, dragged, let go at (x, y)
  p.fireWhere('load', 'reorder()');
  const drag = async (id, x, y) => {
    const t = { closest: sel => byId[id].title.closest(sel) };
    p.fire('pointerdown', { target: t, clientX: 600, clientY: 10, pointerType: 'touch', pointerId: 1 });
    await new Promise(r => setTimeout(r, 450));   // (held: it lifts)
    p.fire('pointermove', { clientX: x, clientY: y, pointerType: 'touch' });
    p.fire('pointerup', { clientX: x, clientY: y, pointerType: 'touch' });
  };
  return { fit: () => p.window.sxFit(), at, byId, drag, rootProps, rootClasses, scrolls, layout: () => JSON.parse(p.window.localStorage.getItem('sx-layout') || '{}') };
}

const HALF = Math.round(1333 / 2);
const MIDDLE = Math.round((1333 - HALF) / 2);

test('landscape: the player\'s windows on the left half, the playlist on the right', () => {
  const l = layoutPage([el('w-main', { h: 281 }), el('w-eq', { h: 200 }), el('w-pl', { h: 400 })]);
  l.fit();
  assert.deepEqual(l.at('w-main'), [0, 0]);
  assert.deepEqual(l.at('w-eq'), [0, 281]);
  assert.deepEqual(l.at('w-pl'), [1333 - HALF, 0]);
});

test('landscape: every window on one half: the stack sits in the middle', () => {
  const l = layoutPage([el('w-main', { h: 281 }), el('w-vz', { h: 298 }), el('w-pl', { hidden: true })]);
  l.fit();
  assert.deepEqual(l.at('w-main'), [MIDDLE, 0]);
  assert.deepEqual(l.at('w-vz'), [MIDDLE, 281]);
});

// The bug (seen on the tablet): one stack in the middle, then MilkDrop (or the library, lyrics...)
// opens over the right half and covers half of it. The stack goes to the left half instead.
test('landscape: a big window open (MilkDrop, library...): a one-half stack moves to the left half', () => {
  const md = el('w-md', { cls: 'lib mdwin' });
  const l = layoutPage([el('w-main', { h: 281 }), el('w-vz', { h: 298 }), el('w-pl', { hidden: true }), md]);
  l.fit();
  assert.deepEqual(l.at('w-main'), [0, 0]);
  assert.deepEqual(l.at('w-vz'), [0, 281]);
});

test('landscape: the big window closed again: back to the middle', () => {
  const md = el('w-md', { cls: 'lib mdwin' });
  const l = layoutPage([el('w-main', { h: 281 }), el('w-pl', { hidden: true }), md]);
  l.fit();
  assert.deepEqual(l.at('w-main'), [0, 0]);
  md.classList.add('hidden');
  l.fit();
  assert.deepEqual(l.at('w-main'), [MIDDLE, 0]);
});

test('landscape: a one-half stack the user put on the right also moves left for a big window', () => {
  const lib = el('w-lyr', { cls: 'lib' });
  const l = layoutPage([el('w-main', { h: 281 }), el('w-pl', { h: 300 }), lib], { layout: { side: { 'w-main': 'r' } } });
  l.fit();
  assert.deepEqual(l.at('w-main'), [0, 0], 'not under the library');
  assert.deepEqual(l.at('w-pl'), [0, 281]);
});

test('landscape: both halves in use: a big window changes nothing (it covers the right half, as before)', () => {
  const lib = el('w-lyr', { cls: 'lib' });
  const l = layoutPage([el('w-main', { h: 281 }), el('w-pl', { h: 400 }), lib]);
  l.fit();
  assert.deepEqual(l.at('w-main'), [0, 0]);
  assert.deepEqual(l.at('w-pl'), [1333 - HALF, 0]);
});

test('landscape: windows in the order kept (sx-layout)', () => {
  const l = layoutPage([el('w-main', { h: 281 }), el('w-eqz', { h: 120 }), el('w-eq', { h: 200 }), el('w-pl', { h: 400 })],
    { layout: { order: ['w-eq', 'w-main', 'w-eqz', 'w-pl'] } });
  l.fit();
  assert.deepEqual(l.at('w-eq'), [0, 0]);
  assert.deepEqual(l.at('w-main'), [0, 200]);
  assert.deepEqual(l.at('w-eqz'), [0, 481]);
});

// ---------------------------------------------------------------- dragging in landscape

test('a window dragged across from a stack splits the screen', async () => {
  const l = layoutPage([el('w-main', { h: 281 }), el('w-vz', { h: 298 }), el('w-pl', { hidden: true })]);
  l.fit();
  await l.drag('w-vz', 1150, 300);
  assert.deepEqual(l.at('w-main'), [0, 0]);
  assert.deepEqual(l.at('w-vz'), [1333 - HALF, 0]);
});

// The bug (seen on the tablet): one window alone, dragged to the right, snapped back to the
// middle. A window alone goes where it's let go: the left, middle or right third.
test('a window alone, dragged to the right: it stays on the right', async () => {
  const l = layoutPage([el('w-main', { h: 281 }), el('w-pl', { hidden: true })]);
  l.fit();
  assert.deepEqual(l.at('w-main'), [MIDDLE, 0]);
  await l.drag('w-main', 1200, 100);
  assert.deepEqual(l.at('w-main'), [1333 - HALF, 0]);
});

test('a window alone, dragged to the left, then back to the middle', async () => {
  const l = layoutPage([el('w-main', { h: 281 }), el('w-pl', { hidden: true })]);
  l.fit();
  await l.drag('w-main', 100, 100);
  assert.deepEqual(l.at('w-main'), [0, 0]);
  await l.drag('w-main', 660, 100);
  assert.deepEqual(l.at('w-main'), [MIDDLE, 0]);
});

test('where a lone window was put is kept (sx-layout)', async () => {
  const l = layoutPage([el('w-main', { h: 281 }), el('w-pl', { hidden: true })]);
  l.fit();
  await l.drag('w-main', 1200, 100);
  assert.equal(l.layout().alone, 'r');
  const again = layoutPage([el('w-main', { h: 281 }), el('w-pl', { hidden: true })], { layout: l.layout() });
  again.fit();
  assert.deepEqual(again.at('w-main'), [1333 - HALF, 0]);
});

test('a lone window on the right goes left while a big window covers the right half', async () => {
  const md = el('w-md', { cls: 'lib mdwin', hidden: true });
  const l = layoutPage([el('w-main', { h: 281 }), el('w-pl', { hidden: true }), md]);
  l.fit();
  await l.drag('w-main', 1200, 100);
  md.classList.remove('hidden');
  l.fit();
  assert.deepEqual(l.at('w-main'), [0, 0]);
});

// The library, in landscape: a whole screen under the whole stack. You scroll down to it.
test('landscape: the library sits under the whole stack, a screen tall; opening it scrolls down to it', () => {
  const lib = el('w-lib', { cls: 'lib', hidden: true });
  const l = layoutPage([el('w-main', { h: 281 }), el('w-eq', { h: 200 }), el('w-pl', { h: 755 }), lib]);
  l.fit();
  assert.equal(l.rootProps['--sx-lib-y'], '755px', 'under the taller half (the playlist\'s)');
  assert.equal(l.rootProps['--sx-H'], '755px', 'a whole screen tall');
  assert.equal(l.scrolls.length, 0, 'closed: nothing scrolls');
  lib.classList.remove('hidden');
  l.fit();
  assert.equal(JSON.stringify(l.scrolls), JSON.stringify([{ top: 755, behavior: 'smooth' }]), 'opened: down to it');
  l.fit();
  assert.equal(l.scrolls.length, 1, 'not again for the same state');
  lib.classList.add('hidden');
  l.fit();
  assert.equal(JSON.stringify(l.scrolls[1]), JSON.stringify({ top: 0, behavior: 'smooth' }), 'closed: back up to the player');
});

test('landscape: the library open doesn\'t move the stack (it isn\'t over the right half)', () => {
  const l = layoutPage([el('w-main', { h: 281 }), el('w-pl', { hidden: true }), el('w-lib', { cls: 'lib' })]);
  l.fit();
  assert.deepEqual(l.at('w-main'), [MIDDLE, 0]);
});

test('landscape: a window opened above the library: the view stays on the library if you were on it, else the stack slots it in', () => {
  const lib = el('w-lib', { cls: 'lib', hidden: true }), qu = el('w-qu', { h: 342, hidden: true });
  const l = layoutPage([el('w-main', { h: 281 }), el('w-eq', { h: 200 }), qu, el('w-pl', { h: 755 }), lib]);
  l.fit();
  lib.classList.remove('hidden');
  l.fit();   // (scrolled down to the library: 755)
  l.byId.desktop.scrollTop = 755;
  qu.classList.remove('hidden');
  l.fit();
  assert.equal(l.rootProps['--sx-lib-y'], '823px', 'the library moved down: the left stack is now taller than the playlist');
  assert.equal(l.byId.desktop.scrollTop, 823, 'and the view went with it');
  // looking at the stack (the top) instead: the view stays put
  l.byId.desktop.scrollTop = 0;
  qu.classList.add('hidden');
  l.fit();
  assert.equal(l.byId.desktop.scrollTop, 0, 'not pulled down to the library');
});

test('landscape: Now Playing (a big window) opened with the library open goes beside it, not over it', () => {
  const lib = el('w-lib', { cls: 'lib' }), lyr = el('w-lyr', { cls: 'lib', hidden: true });
  const l = layoutPage([el('w-main', { h: 281 }), el('w-pl', { h: 755 }), lib, lyr]);
  l.fit();
  assert.equal(!!l.rootClasses['sx-lib-beside'], false, 'the library alone: the whole width');
  lyr.classList.remove('hidden');
  l.fit();
  assert.equal(l.rootClasses['sx-lib-beside'], true, 'both: side by side');
  lib.classList.add('hidden');
  l.fit();
  assert.equal(l.rootClasses['sx-lib-beside'], false, 'Now Playing alone: as always, over the right half beside the stack');
});
