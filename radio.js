/* Soranix: Radio Browser (https://www.radio-browser.info/) online radio in mint-teal (#2EE6A8).
   Reuses SC_LOCAL's <audio> element and hls.js so live MP3/AAC/OGG/HLS radio streams play directly
   without needing an account or external browser. Loaded after plex.js. */
const rbApi = (fn, ...args) => window.desktop.rbapi(fn, args);
const RB_TABS = [['all', 'Stations'], ['tag', 'By Genre/Tag'], ['country', 'By Country']];

/* A station has no end: when its connection drops after it really played, it's opened again instead
   of going on to the next one. If it doesn't come back (or drops right away), the next one plays. */
function rbAgain() {
  const a = SCP.a, id = SCP.id;
  if (!YT.on || YT.svc !== 'rb' || !a || a.currentTime < 10) return false;
  showMsg('RADIO: CONNECTING AGAIN...', 2500);
  setTimeout(() => { if (YT.svc === 'rb' && SCP.id === id && !S.stopped) RB_LOCAL.load(id).catch(e => { SCP.err = e.message; SCP.ended = true; }); }, 1000);
  return true;
}

const RB_LOCAL = {
  ...SC_LOCAL,
  async hello() {
    return { signedIn: true, hasPlayer: true };
  },
  async load(id) {
    const a = scAudio();
    const s = await rbApi('stream', String(id));
    SCP.hls?.destroy(); SCP.hls = null; SCP.cued = null;
    SCP.id = String(id); SCP.meta = s.track; SCP.ended = false; SCP.err = '';
    // asked as a cross-site read, so the equalizer gets the sound and not silence (main.js allows
    // it for every station)
    a.crossOrigin = 'anonymous';
    if (s.hls && window.Hls?.isSupported?.()) {
      const h = new Hls({ enableWorker: false });
      h.loadSource(s.url);
      h.attachMedia(a);
      SCP.hls = h;
      await new Promise((res, rej) => {
        h.once(Hls.Events.MANIFEST_PARSED, res);
        h.once(Hls.Events.ERROR, (_e, d) => { if (d.fatal) rej(new Error('Could not load HLS radio stream')); });
      });
    } else {
      a.src = s.url;
    }
    await a.play().catch(e => { if (!/interrupted|aborted/i.test(e.message)) throw e; });
    return true;
  },
  async cue() { return true; },
};
const rbRoute = (fn, args) => (fn in RB_LOCAL ? Promise.resolve().then(() => RB_LOCAL[fn](...args)) : window.desktop.rbapi(fn, args));
