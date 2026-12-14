// Loads Soranix's Android page scripts (mobile/web/*.js) in Node, the way the app's web view runs
// them, with stand-ins for what Android gives them:
//   - Capacitor.Plugins.SoranixNative: the app's Java side (the relay, the keystore...), as a
//     record of what was asked of it;
//   - Capacitor.Plugins.CapacitorHttp: the network, answered by the test (http);
//   - fetch: the page's own files (the desktop's *-main.js...), from this repository, or the
//     test's own (files).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const nodeCrypto = require('crypto');

const ROOT = path.join(__dirname, '..', '..');
const WEB = path.join(__dirname, '..', 'web');

function page({ files = {}, http = null, globals = {} } = {}) {
  const calls = [];                       // what the page asked of the Java side, in order
  const kept = new Map();                 // the keystore (SoranixNative.keep / read / forget)
  const requests = [];                    // what it asked of the network (CapacitorHttp)
  const RELAY = 'http://127.0.0.1:4321/a?u=';
  const native = new Proxy({
    relay: async () => ({ base: RELAY }),
    relayAllow: async () => ({}),
    keep: async ({ name, value }) => { kept.set(name, value); },
    read: async ({ name }) => (kept.has(name) ? { value: kept.get(name) } : {}),
    forget: async ({ name }) => { kept.delete(name); },
    openUrl: async () => ({}),
  }, {
    get(t, k) {
      if (typeof k !== 'string' || k === 'then') return undefined;
      return async (arg) => { calls.push([k, arg]); return t[k] ? t[k](arg || {}) : {}; };
    },
  });
  const capacitorHttp = {
    async request(req) {
      requests.push(req);
      if (!http) throw new Error('no network in this test');
      return http(req);
    },
  };
  const sandbox = {
    console, URL, URLSearchParams, AbortSignal, AbortController, TextEncoder, TextDecoder, atob, btoa, setTimeout, clearTimeout,
    setInterval: () => 0, clearInterval: () => {}, performance,
    crypto: nodeCrypto.webcrypto, navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 16) Chrome/140.0.0.0 Mobile Safari/537.36' },
    Capacitor: { Plugins: { SoranixNative: native, CapacitorHttp: capacitorHttp } },
    async fetch(name) {
      const n = String(name);
      const src = n in files ? files[n] : fs.readFileSync(path.join(ROOT, n), 'utf8');
      return { ok: true, text: async () => src };
    },
    ...globals,
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  return {
    window: sandbox, calls, kept, requests, RELAY,
    /** runs one of mobile/web's files in this page */
    load(file) { vm.runInContext(fs.readFileSync(path.join(WEB, file), 'utf8'), sandbox, { filename: file }); return this; },
    run(code) { return vm.runInContext(code, sandbox); },
  };
}

/** A desktop service file (what loadMain runs) that hands the test what it was given: its
 *  require, Buffer, fetch and process, and answers each call with what it was asked (so the links in it are fixed as a
 *  service's answer would be). */
const PROBE = `
  function register(ipcMain) {
    ipcMain.handle('rbapi', async (_e, fn, args) => args);
  }
  globalThis.__given = { require, Buffer, fetch, process };
  module.exports = { register };`;

const md5 = s => nodeCrypto.createHash('md5').update(s).digest('hex');

module.exports = { page, PROBE, md5, ROOT, WEB };
