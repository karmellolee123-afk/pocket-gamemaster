/* App.ai: the local AI, with the same call shape the rest of the app already uses.
     await App.ai(prompt, { system, onText, maxTokens })   -> { text }
     await App.ai.json(prompt, { schema })                 -> parsed object
   Every call wakes the helper process, which answers and then shuts off again (unless "stay ready" is on). */
(function () {
'use strict';
const PG = window.PG;
let seq = 0;
const tokenSinks = new Map();
const statusSubs = new Set();
let last = null;

PG.ai.onEvent((ev) => {
  if (!ev) return;
  if (ev.type === 'token') { const fn = tokenSinks.get(ev.id); if (fn) fn(ev.text); return; }
  for (const fn of statusSubs) { try { fn(ev); } catch (e) { /* ignore */ } }
});

function extractJSON(text) {
  const t = String(text || '');
  try { return JSON.parse(t); } catch (e) { /* try to find the object inside */ }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { /* fall through */ } }
  const c = t.indexOf('['), d = t.lastIndexOf(']');
  if (c >= 0 && d > c) { try { return JSON.parse(t.slice(c, d + 1)); } catch (e) { /* fall through */ } }
  throw Object.assign(new Error('Garbled answer'), { code: 'invalid_json' });
}

async function call(prompt, opts = {}) {
  const id = 'q' + Date.now() + '-' + (++seq);
  let acc = '';
  if (opts.onText) tokenSinks.set(id, (chunk) => { acc += chunk; try { opts.onText({ text: acc.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim() }); } catch (e) { /* ignore */ } });
  if(opts.signal?.aborted)throw new Error('Cancelled');
  const abort=()=>PG.ai.cancel(id);if(opts.signal)opts.signal.addEventListener('abort',abort,{once:true});
  try {
    const r = await PG.ai.ask({ id, prompt, system: opts.system || '', schema: opts.schema || null, jsonMode: !!opts.jsonMode, maxTokens: opts.maxTokens || 700, temperature: opts.temperature, contextSize: opts.contextSize });
    if(opts.signal?.aborted||r.stopped)throw new Error('Cancelled');return r;
  } finally { tokenSinks.delete(id);if(opts.signal)opts.signal.removeEventListener('abort',abort); }
}

const ai = async (prompt, opts = {}) => { const r = await call(prompt, opts); return { text: r.text || '', stopped: !!r.stopped }; };
ai.json = async (prompt, opts = {}) => {
  const r = await call(prompt, Object.assign({}, opts, { jsonMode: !opts.schema, maxTokens: opts.maxTokens || 1500, temperature: opts.temperature ?? 0.3 }));
  if (r.json && typeof r.json === 'object') return r.json;
  return extractJSON(r.text);
};
ai.limits = async () => ({ images: false, tools: false, local: true });
ai.status = async () => { try { last = await PG.ai.status(); } catch (e) { last = { unavailable: true }; } return last; };
ai.onStatus = (fn) => { statusSubs.add(fn); return () => statusSubs.delete(fn); };
ai.last = () => last;
ai.available = () => !!(PG.desktop || window.__PG_MOCK_AI);
ai.extractJSON = extractJSON;
window.LocalAI = ai;
// the automatic first download says what it's doing, quietly
let autoShown = -1;
ai.onStatus((ev) => {
  if (!ev || ev.type !== 'download' || !window.UI || !UI.toast) return;
  if (ev.state === 'auto') { autoShown = 0; UI.toast({ sticky: true, text: 'Downloading the AI brain', sub: 'About 0.6–3 GB, in the background, one time only. You can keep playing.', kind: 'fade', icon: 'crystal-ball', actions: [{ label: 'OK', go: () => {} }, { label: 'Cancel — not now', go: () => { autoShown = -1; try { PG.ai.configure({ autoDownload: false }); PG.ai.cancelDownload(); } catch (e) { /* not desktop */ } UI.toast({ text: 'AI download stopped', sub: 'Download it any time in Settings → AI brain.', kind: 'fade' }); } }] }); }
  else if (ev.state === 'progress' && autoShown >= 0 && ev.total) { const pct = Math.floor(ev.done / ev.total * 100); const step = Math.floor(pct / 25) * 25; if (step > autoShown && step < 100) { autoShown = step; UI.toast({ text: 'AI brain ' + step + '% downloaded', kind: 'fade', icon: 'crystal-ball' }); } }
  else if (ev.state === 'done' && autoShown >= 0) { autoShown = -1; UI.toast({ text: 'AI ready', sub: 'Right-click anything to ask about it.', kind: 'gold', icon: 'crystal-ball' }); }
});
})();
