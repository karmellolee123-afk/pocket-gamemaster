/* The 3.5 SRD, built in (data/srd/*.js, made from dndsrd.net). Loads on demand and matches names from
   character sheets ("Imp. Initiative", "Weapon Focus (Ruyi)", "Cloak of Resistance +3") to SRD entries. */
(function () {
'use strict';
const S = (window.SRD = {});
const TYPES = ['feats', 'spells', 'powers', 'classes', 'races', 'skills', 'weapons', 'armor', 'goods', 'magicItems', 'conditions', 'domains', 'monsters', 'rules', 'martial', 'sourcebooks', 'sourceSections', 'specialMagic'];
S.TYPES = TYPES;
const loading = {};
const store = () => (window.__SRD = window.__SRD || {});
function loadOne(name) {
  if (store()[name]) return Promise.resolve(store()[name]);
  if (loading[name]) return loading[name];
  loading[name] = new Promise((res, rej) => {
    const el = document.createElement('script');
    el.src = 'data/srd/' + name + '.js';
    el.onload = () => { indexes[name] = null; delete loading[name]; if (!Array.isArray(store()[name]) || !store()[name].length) { delete store()[name]; el.remove(); rej(new Error('No entries in SRD ' + name)); } else res(store()[name]); };
    el.onerror = () => { delete loading[name]; el.remove(); rej(new Error('Could not load the SRD ' + name)); };
    document.head.appendChild(el);
  });
  return loading[name];
}
S.load = (...names) => Promise.all(names.flat().filter((n) => TYPES.includes(n)).map(loadOne));
S.loadCore = () => S.load('feats', 'spells', 'classes', 'races', 'skills', 'weapons', 'armor', 'magicItems', 'conditions', 'domains', 'powers');
S.ready = (name) => !!store()[name];
const normalized = new WeakSet();
S.list = (name) => {
  const a=store()[name] || [];
  if(name==='rules' && !normalized.has(a)){const ids=new Set(a.map(e=>e.id)),seen=new Set();for(const e of a){if(seen.has(e.id)){e.sourceId=e.id;let i=2;while(ids.has(e.sourceId+'--'+i))i++;e.id=e.sourceId+'--'+i;ids.add(e.id);}seen.add(e.id);}normalized.add(a);}
  return a;
};
S.get = (name, id) => S.list(name).find((x) => x.id === id) || null;

/* ---------- name matching ---------- */
const ABBR = [
  [/\bimp\b\.?/g, 'improved'], [/\bimpr\b\.?/g, 'improved'], [/\bgr\b\.?/g, 'greater'], [/\bgrt\b\.?/g, 'greater'], [/\bgtr\b\.?/g, 'greater'],
  [/\bspec\b\.?/g, 'specialization'], [/\bwpn\b\.?/g, 'weapon'], [/\bweap\b\.?/g, 'weapon'], [/\bw\.?\s*focus\b/g, 'weapon focus'], [/\binit\b\.?/g, 'initiative'],
  [/\bcrit\b\.?/g, 'critical'], [/\btwf\b/g, 'two weapon fighting'], [/\bitwf\b/g, 'improved two weapon fighting'], [/\bgtwf\b/g, 'greater two weapon fighting'],
  [/\bprof\b\.?/g, 'proficiency'], [/\bunarmed\b(?! strike)/g, 'unarmed strike'], [/\bsf\b/g, 'spell focus'], [/\bsp\b\.?\s*pen\b\.?/g, 'spell penetration'],
  [/\bpa\b/g, 'power attack'], [/\bpbs\b/g, 'point blank shot'], [/\bmw\b/g, 'masterwork'], [/\bcom\b\.?\s*ref\b\.?/g, 'combat reflexes'], [/\bcombat ref\b\.?/g, 'combat reflexes'],
  [/\bsupr?\b\.?/g, 'superior'], [/\bref\b\.?(?=\s*$)/g, 'reflexes'],
];
const norm = (s) => {
  let t = String(s || '').toLowerCase().replace(/[’'`]/g, '').replace(/&/g, ' and ').replace(/[–—]/g, '-');
  for (const [re, rep] of ABBR) t = t.replace(re, rep);
  return t.replace(/[^a-z0-9()+/ -]+/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
};
S.norm = norm;
const key = (s) => norm(s).replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
const indexes = {};
function index(name) {
  if (indexes[name]) return indexes[name];
  const m = new Map();
  for (const e of S.list(name)) {
    const k = key(e.name);
    if (!m.has(k)) m.set(k, e);
    // "Dagger, punching" also matches "punching dagger"; "Ring of Protection" also "protection ring"
    const comma = /^(.+?),\s*(.+)$/.exec(e.name);
    if (comma) { const k2 = key(comma[2] + ' ' + comma[1]); if (!m.has(k2)) m.set(k2, e); }
  }
  return (indexes[name] = m);
}
/* Find an SRD entry by a name as written on a sheet. Returns { entry, choice, bonus, name } or null. */
// Unearthed Arcana feats, traits and flaws only count when the table turns them on (Settings › Table rules)
const optionalOff = (e) => !!(e && e.src === 'ua' && !(window.App && window.App.settings && window.App.settings.uaFeats));
S.optionalOff = optionalOff;
S.find = (type, raw) => {
  if (!raw || !S.ready(type)) return null;
  let s = String(raw).trim().replace(/\s+/g, ' ');
  const full = index(type), idx = { get: (k) => { const e = full.get(k); return optionalOff(e) ? undefined : e; } };
  let bonus = null;
  const pm = /\s*([+-]\d+)\s*$/.exec(s) || /^\s*([+-]\d+)\s+/.exec(s);
  if (pm && type !== 'feats' && type !== 'spells') { bonus = parseInt(pm[1], 10); s = s.replace(pm[0], ' ').trim(); }
  let e = idx.get(key(s));
  if (e) return { entry: e, choice: '', bonus, name: e.name };
  // "Weapon Focus (Ruyi)" → Weapon Focus, choice Ruyi
  const par = /^(.+?)\s*\(([^)]*)\)\s*(.*)$/.exec(s);
  if (par) {
    e = idx.get(key(par[1] + ' ' + par[3]));
    if (e) return { entry: e, choice: par[2].trim(), bonus, name: e.name + ' (' + par[2].trim() + ')' };
  }
  // "Weapon Focus: longsword" / "Skill Focus - Hide"
  const col = /^(.+?)\s*[:–-]\s+(.+)$/.exec(s);
  if (col) { e = idx.get(key(col[1])); if (e) return { entry: e, choice: col[2].trim(), bonus, name: e.name + ' (' + col[2].trim() + ')' }; }
  // ring names written without "Ring of"
  if (type === 'magicItems') {
    for (const pre of ['ring of ', 'rod of ', 'staff of ', 'wand of ']) { e = idx.get(key(pre + s)); if (e) return { entry: e, choice: '', bonus, name: e.name }; }
  }
  return null;
};
/* A misspelled name ("Powr Atack", "Improved Critcal (longsword)") finds the closest entry.
   The part in brackets or after a colon is kept as the choice. Returns
   { entry, choice, name, score, sure, alts:[{entry, score}] } or null when nothing is close enough,
   so unrelated homebrew is never turned into an SRD entry. sure=false means two entries are about
   equally close and the player should pick. */
const dl = (a, b) => { // Damerau–Levenshtein distance (adjacent swaps count as one edit)
  const n = a.length, m = b.length; if (!n) return m; if (!m) return n;
  const d = []; for (let i = 0; i <= n; i++) { d[i] = [i]; } for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const c = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[n][m];
};
const simOf = (a, b) => { if (a === b) return 1; const L = Math.max(a.length, b.length); if (!L) return 0; let s = 1 - dl(a, b) / L;
  // same words in a different order ("Critical Improved") still count
  const ta = a.split(' ').sort().join(' '), tb = b.split(' ').sort().join(' '); if (ta === tb) s = Math.max(s, 0.95);
  return s; };
S.similarity = simOf;
S.fuzzy = (type, raw, opts = {}) => {
  if (!raw || !S.ready(type)) return null;
  const exact = S.find(type, raw); if (exact) return Object.assign({ score: 1, sure: true, alts: [] }, exact);
  let s = String(raw).trim().replace(/\s+/g, ' '), choice = '';
  const par = /^(.+?)\s*\(([^)]*)\)\s*$/.exec(s) || /^(.+?)\s*[:–]\s+(.+)$/.exec(s);
  if (par) { s = par[1]; choice = par[2].trim(); }
  const k = key(s); if (k.length < 4) return null;
  // compare plain spellings too: the normaliser expands some short forms, which can add words to a typo
  const plain = (x) => String(x).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(), pk = plain(s);
  const min = opts.min || 0.78, scored = [];
  for (const [ek, e] of index(type)) {
    if (optionalOff(e)) continue;
    const pe = plain(e.name);
    if (Math.abs(ek.length - k.length) > Math.max(3, k.length * 0.35) && Math.abs(pe.length - pk.length) > Math.max(3, pk.length * 0.35)) continue;
    const sc = Math.max(simOf(k, ek), simOf(pk, pe)); if (sc >= min - 0.1) scored.push({ entry: e, score: sc });
  }
  scored.sort((a, b) => b.score - a.score);
  const uniq = scored.filter((x, i) => scored.findIndex((y) => y.entry === x.entry) === i);
  const best = uniq[0]; if (!best || best.score < min) return null;
  const second = uniq[1], sure = best.score >= 0.86 && (!second || best.score - second.score >= 0.06);
  return { entry: best.entry, choice, name: best.entry.name + (choice ? ' (' + choice + ')' : ''), score: Math.round(best.score * 100) / 100, sure, alts: uniq.slice(1, 4).filter((x) => x.score >= min - 0.05) };
};
/* Split a sheet line like "Dodge / Mobility / Mythic Mobility" or "NEW 45: Power Attack" into names. */
S.splitNames = (line) => {
  let t = String(line || '').trim();
  if (!t || /\b(not owned|future|planned|wishlist)\b/i.test(t)) return [];
  t = t.replace(/^(new|lvl|level)\s*\d+\s*[:.-]\s*/i, '').replace(/^\d+(st|nd|rd|th)?\s*[:.-]\s*/i, '');
  return t.split(/\s+\/\s+|\s*;\s*|,\s+(?=[A-Z])/).map((x) => x.replace(/\((recorded|from|via|bonus)[^)]*\)/ig, '').trim()).filter(Boolean);
};
S.search = (q, types, limit = 40) => {
  const k = key(q); if (!k) return [];
  const out = [];
  for (const t of types || ['feats', 'spells', 'magicItems', 'weapons', 'armor', 'goods', 'classes', 'races', 'skills', 'conditions', 'powers', 'monsters', 'domains']) {
    for (const e of S.list(t)) {
      const nk = key(e.name);
      const score = nk === k ? 100 : nk.startsWith(k) ? 80 : nk.includes(k) ? 60 : 0;
      if (score) out.push({ type: t, e, score });
    }
  }
  return out.sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name)).slice(0, limit);
};
/* Rules text search for the gamemaster's open-book answers. */
S.rulesSearch = (q, limit = 6) => {
  const words = key(q).split(' ').filter((w) => w.length > 2 && !['the', 'and', 'how', 'what', 'does', 'can', 'you', 'for', 'with', 'are', 'when', 'this', 'that', 'work', 'works'].includes(w));
  if (!words.length || !S.ready('rules')) return [];
  const out = [];
  for (const r of S.list('rules')) {
    const title = key(r.title + ' ' + (r.path || []).join(' '));
    let sc = 0;
    for (const w of words) { if (title.includes(w)) sc += 5; }
    if (!sc) continue;
    const body = (r.doc || []).map((d) => d.p || d.h || (d.li || []).join(' ') || '').join(' ').toLowerCase();
    for (const w of words) if (body.includes(w)) sc += 1;
    out.push({ r, sc });
  }
  return out.sort((a, b) => b.sc - a.sc).slice(0, limit).map((x) => x.r);
};
S.docText = (doc) => (doc || []).map((d) => d.p || (d.h ? d.h.toUpperCase() : '') || (d.li ? d.li.map((x) => '• ' + x).join('\n') : '') || (d.t ? d.t.map((r) => r.join(' | ')).join('\n') : '')).filter(Boolean).join('\n');
})();
