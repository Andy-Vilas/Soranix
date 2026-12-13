/* Soranix: Radio Browser (https://www.radio-browser.info/) online radio in mint-teal (#2EE6A8).
   Reuses SC_LOCAL's <audio> element and hls.js so live MP3/AAC/OGG/HLS radio streams play directly
   without needing an account or external browser. Loaded after plex.js. */
const rbApi = (fn, ...args) => window.desktop.rbapi(fn, args);
const RB_TABS = [['all', 'Stations'], ['tag', 'By Genre/Tag'], ['country', 'By Country']];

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
    // Radio stations often lack CORS headers; avoid crossOrigin so playback is never blocked.
    a.removeAttribute('crossorigin');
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
