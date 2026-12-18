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
})();
