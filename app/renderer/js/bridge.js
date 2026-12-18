/* PG: one interface to the computer. In the desktop app it wraps window.pg (see main/preload.js);
   opened in a plain browser (for testing) it falls back to localStorage and has no AI. */
(function () {
'use strict';
const real = window.pg;
const LS = 'pg.';
const ls = {
  get: (k) => { try { return localStorage.getItem(LS + k); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem(LS + k, v); return true; } catch (e) { return false; } },
  del: (k) => { try { localStorage.removeItem(LS + k); } catch (e) { /* ignore */ } },
};
const fallback = {
  info: async () => ({ version: 'browser', dataDir: '', platform: 'web', dev: true }),
  zoom: { set: (f) => { document.documentElement.style.zoom = String(f); }, get: () => Number(document.documentElement.style.zoom) || 1 },
  bridge: { status: async () => ({ listening: false, connected: false, token: '', port: 0, error: 'Foundry linking needs the desktop app.' }), send: async () => 0, config: async () => ({}), publish: async () => ({ ok: false, error: 'Needs the desktop app.' }), installUpdate: async () => ({ ok: false }), onMsg: () => () => {}, onStatus: () => () => {} },
  store: {
    list: async () => { let ids = []; try { ids = JSON.parse(ls.get('index') || '[]'); } catch (e) { ids = []; } return ids.map((id) => ls.get('c.' + id)).filter(Boolean); },
    recovered: async () => [], backup: async () => null,
    save: async (id, json) => {
      if (!ls.set('c.' + id, json)) throw Object.assign(new Error('Browser storage is full'), { code: 'full' });
      let ids = []; try { ids = JSON.parse(ls.get('index') || '[]'); } catch (e) { ids = []; }
      if (!ids.includes(id)) { ids.push(id); ls.set('index', JSON.stringify(ids)); }
      return true;
    },
    remove: async (id) => { ls.del('c.' + id); let ids = []; try { ids = JSON.parse(ls.get('index') || '[]'); } catch (e) { ids = []; } ls.set('index', JSON.stringify(ids.filter((x) => x !== id))); return true; },
  },
  settings: {
    get: async () => { try { return JSON.parse(ls.get('settings') || '{}'); } catch (e) { return {}; } },
    set: async (patch) => { let s = {}; try { s = JSON.parse(ls.get('settings') || '{}'); } catch (e) { s = {}; } Object.assign(s, patch); if (!ls.set('settings', JSON.stringify(s))) throw new Error('Browser settings storage is full or unavailable'); return s; },
  },
  files: {
    saveText: async ({ name, text }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name || 'export.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return { ok: true }; },
    openText: () => new Promise((resolve) => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.onchange = async () => { const f = inp.files && inp.files[0]; resolve(f ? { name: f.name, text: await f.text() } : null); }; inp.click(); }),
    openFolder: async () => false,
  },
  // in a plain browser, imported characters only last until the page is closed
  mascots: (() => {
    const mem = new Map();
    const toUrl = (bytes, name) => URL.createObjectURL(new Blob([bytes], { type: /\.png$/i.test(name) ? 'image/png' : /\.webp$/i.test(name) ? 'image/webp' : /\.gif$/i.test(name) ? 'image/gif' : 'image/jpeg' }));
    return {
      list: async () => [...mem.entries()].map(([id, p]) => ({ id, name: p.name, type: p.type, role: p.role || (p.type === 'home' ? 'home' : 'gm'), credit: p.credit || '', facesLeft: !!p.facesLeft, actions: p.actions || null, files: Object.keys(p.urls), thumb: p.urls[p.thumb] || Object.values(p.urls)[0], added: p.added })),
      save: async (pack) => { const id = 'm' + Date.now().toString(36); const urls = {}; for (const [n, b] of Object.entries(pack.files || {})) urls[n] = toUrl(b, n); mem.set(id, Object.assign({}, pack, { urls, added: Date.now() })); return id; },
      load: async (id) => { const p = mem.get(id); if (!p) throw new Error('Character not found'); return { id, name: p.name, type: p.type, facesLeft: !!p.facesLeft, fps: Number(p.fps) || 0, actions: p.actions || null, images: p.urls }; },
      remove: async (id) => mem.delete(id),
    };
  })(),
  ai: {
    status: async () => (window.__PG_MOCK_AI ? window.__PG_MOCK_AI.status() : { unavailable: true, power: 'off', models: [], ready: false }),
    configure: async (p) => (window.__PG_MOCK_AI ? window.__PG_MOCK_AI.configure(p) : { unavailable: true }),
    download: async () => { throw Object.assign(new Error('The AI only runs in the desktop app.'), { code: 'no_desktop' }); },
    cancelDownload: async () => true,
    ask: async (req) => { if (window.__PG_MOCK_AI) return window.__PG_MOCK_AI.ask(req); throw Object.assign(new Error('The AI only runs in the desktop app.'), { code: 'no_desktop' }); },
    cancel: async () => false,
    pickModelFile: async () => null,
    onEvent: (fn) => { (window.__PG_AI_LISTENERS = window.__PG_AI_LISTENERS || new Set()).add(fn); return () => window.__PG_AI_LISTENERS.delete(fn); },
  },
};
window.PG = Object.assign({ desktop: !!real }, real || fallback);
})();
