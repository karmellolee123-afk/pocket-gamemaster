/* Importing a character sheet straight into the 3.5 sheet. Everything the sheet names (feats, items, class
   features, race traits) is matched to the SRD and added with its effects working; anything not in the SRD is
   added with a homebrew mark. Numbers the rules don't explain are kept as "From your sheet" (they could be
   homebrew), so the totals always match the sheet. */
(function () {
'use strict';
const E = window.Engine, D = window.D35;
const IM = (window.Import35 = {});
const N = (s) => String(s ?? '').trim();
// a number at the start of a box ("+12", "101-E", "−3"); "n/a" and text give null
const numv = (v) => { const m = /^\s*([+\-−]?\s*\d+(?:\.\d+)?)/.exec(String(v ?? '').replace(/,/g, '')); return m ? parseFloat(m[1].replace(/\s/g, '').replace('−', '-')) : null; };
const yes = (v) => /^(yes|on|true|1|x)$/i.test(N(v).replace(/^\//, ''));

/* ---------- reading form values the way the file was last saved ----------
   Some PDF apps save filled-in values in a way that leaves the PDF's index pointing at the old, empty copies.
   Readers (including pdf.js) then show a blank sheet. Scanning the file and keeping the last copy of every
   object finds the real values. */
const PDFDOC = { 0x80: '•', 0x81: '†', 0x82: '‡', 0x83: '…', 0x84: '—', 0x85: '–', 0x86: 'ƒ', 0x87: '⁄', 0x88: '‹', 0x89: '›', 0x8a: '−', 0x8b: '‰', 0x8c: '„', 0x8d: '“', 0x8e: '”', 0x8f: '‘', 0x90: '’', 0x91: '‚', 0x92: '™', 0x93: 'ﬁ', 0x94: 'ﬂ', 0x95: 'Ł', 0x96: 'Œ', 0x97: 'Š', 0x98: 'Ÿ', 0x99: 'Ž', 0x9a: 'ı', 0x9b: 'ł', 0x9c: 'œ', 0x9d: 'š', 0x9e: 'ž', 0xa0: '€' };
const bin = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return s; };
function pstr(s, i) {
  let depth = 0; const out = []; i++;
  const MAP = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12, 40: 40, 41: 41, 92: 92 };
  while (i < s.length) {
    const c = s.charCodeAt(i);
    if (c === 92) {
      const n = s.charCodeAt(i + 1);
      if (MAP[n] !== undefined) { out.push(MAP[n]); i += 2; continue; }
      if (n === 10 || n === 13) { i += 2; if (n === 13 && s.charCodeAt(i) === 10) i++; continue; }
      if (n >= 48 && n <= 55) { let j = i + 1, v = 0, k = 0; while (k < 3 && j < s.length && s.charCodeAt(j) >= 48 && s.charCodeAt(j) <= 55) { v = v * 8 + s.charCodeAt(j) - 48; j++; k++; } out.push(v & 255); i = j; continue; }
      out.push(n); i += 2; continue;
    }
    if (c === 40) depth++;
    else if (c === 41) { if (depth === 0) return [out, i + 1]; depth--; }
    out.push(c); i++;
  }
  return [out, i];
}
function decodeStr(a) {
  if (a[0] === 0xfe && a[1] === 0xff) { let t = ''; for (let i = 2; i + 1 < a.length; i += 2) t += String.fromCharCode((a[i] << 8) | a[i + 1]); return t; }
  let t = ''; for (const x of a) t += PDFDOC[x] || String.fromCharCode(x); return t;
}
function valueAt(s, i) {
  while (i < s.length && /\s/.test(s[i])) i++;
  const c = s[i];
  if (c === '(') return decodeStr(pstr(s, i)[0]);
  if (c === '<' && s[i + 1] !== '<') { const j = s.indexOf('>', i); let h = s.slice(i + 1, j).replace(/\s/g, ''); if (h.length % 2) h += '0'; const a = []; for (let k = 0; k < h.length; k += 2) a.push(parseInt(h.substr(k, 2), 16)); return decodeStr(a); }
  if (c === '/') { const m = /^\/([^\s/<>[\]()]+)/.exec(s.slice(i, i + 80)); return m ? '/' + m[1] : null; }
  if (c === '[') { const j = s.indexOf(']', i); const inner = s.slice(i + 1, j); const parts = []; let k = 0; while (k < inner.length) { if (inner[k] === '(') { const [a, nx] = pstr(inner, k); parts.push(decodeStr(a)); k = nx; } else k++; } return parts.length ? parts.join(', ') : inner.trim(); }
  const m = /^(\d+) (\d+) R/.exec(s.slice(i, i + 24));
  if (m) return { ref: +m[1] };
  return null;
}
const keyPos = (d, key) => { const re = new RegExp('/' + key + '(?=[\\s(<\\[/])'); const m = re.exec(d); return m ? m.index + m[0].length : -1; };
function inflate(bytes) {
  const ff = window.fflate; if (!ff) return null;
  try { return ff.unzlibSync(bytes); } catch (e) { /* not zlib-wrapped */ }
  try { return ff.inflateSync(bytes); } catch (e) { return null; }
}
IM.rawFields = (bytes) => {
  const out = {};
  try {
    const s = bin(bytes);
    const entries = [];
    const re = /(\d+) (\d+) obj\b/g; let m;
    while ((m = re.exec(s))) {
      const st = re.lastIndex, en = s.indexOf('endobj', st); if (en < 0) break;
      const body = s.slice(st, en);
      entries.push([m.index, +m[1], body]);
      re.lastIndex = en;
      if (body.slice(0, 500).indexOf('/ObjStm') < 0) continue;
      let p = body.indexOf('stream'); if (p < 0) continue; p += 6;
      if (body[p] === '\r' && body[p + 1] === '\n') p += 2; else if (body[p] === '\n' || body[p] === '\r') p += 1;
      const e2 = body.lastIndexOf('endstream');
      const data = inflate(bytes.subarray(st + p, st + e2)); if (!data) continue;
      const ds = bin(data);
      const nM = /\/N (\d+)/.exec(body.slice(0, 500)), fM = /\/First (\d+)/.exec(body.slice(0, 500)); if (!nM || !fM) continue;
      const first = +fM[1], hdr = ds.slice(0, first).trim().split(/\s+/).map(Number);
      const pairs = []; for (let k = 0; k + 1 < hdr.length && pairs.length < +nM[1]; k += 2) pairs.push([hdr[k], hdr[k + 1]]);
      pairs.forEach(([on, off], k) => { const end = k + 1 < pairs.length ? pairs[k + 1][1] : ds.length - first; entries.push([m.index + 0.5 + k * 1e-6, on, ds.slice(first + off, first + end)]); });
    }
    entries.sort((a, b) => a[0] - b[0]);
    const objs = new Map();
    for (const [, n, body] of entries) objs.set(n, body);
    for (const [, d0] of objs) {
      if (d0.indexOf('/T') < 0 || d0.indexOf('/V') < 0) continue;
      const d = d0.indexOf('stream') > 0 && /\/Length/.test(d0.slice(0, 300)) ? d0.slice(0, d0.indexOf('stream')) : d0;
      const tp = keyPos(d, 'T'), vp = keyPos(d, 'V'); if (tp < 0 || vp < 0) continue;
      const t = valueAt(d, tp); let v = valueAt(d, vp);
      if (v && typeof v === 'object') v = objs.has(v.ref) ? valueAt(objs.get(v.ref), 0) : null;
      if (typeof t !== 'string' || v == null || typeof v === 'object') continue;
      if (v === '' || v === '/Off' || v === 'Off') continue;
      out[t] = v.charAt(0) === '/' ? v.slice(1) : v.replace(/\r\n?/g, '\n');
    }
  } catch (e) { console.warn('raw field scan', e); }
  return out;
};
IM.isSSA = (F) => /SSA-X2/i.test(F.data_product || '') || !!(F.ab_str && (F.sav_fort || F.sav_fort_base)) || !!(F.cbt_bab_1 && F.sk_tumble_tot);

/* ---------- small helpers ---------- */
const cleanFeat = (s) => { let t = N(s).replace(/\((?:recorded|from|bonus|granted|class)[^)]*\)/gi, '').replace(/\s*[-–—]\s*(?:from|via|granted|bonus|added|class|free)\b.*$/i, '').replace(/^[^\w(]+|[^\w)]+$/g, '').trim(); const o = (t.match(/\(/g) || []).length, c = (t.match(/\)/g) || []).length; if (o > c) t += ')'; return t; };
// a sheet's feat box: "Dodge / Mobility", "Imp. Crit/Mythic Critical", "NEW 45: Power Attack"; skips notes and future picks
const splitFeats = (line) => {
  const t = N(line).replace(/^\s*NEW\s*\d*\s*:\s*/i, '');
  if (/not owned|^future\b/i.test(t)) return [];
  const out = []; let depth = 0, cur = '';
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '(') depth++; else if (c === ')') depth = Math.max(0, depth - 1);
    if ((c === '/' || c === ';' || c === ',') && depth === 0 && !(/\d/.test(t[i - 1] || '') && /^\s*(\d|day|round|min|rd)/i.test(t.slice(i + 1, i + 6)))) { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  out.push(cur);
  return out.map((x) => x.replace(/^\s*(?:NEW\s*\d*\s*:|Future:)\s*/i, '').trim()).filter((x) => x && !/^(recorded|from|see|via|granted|bonus|added|per|as)\b/i.test(x) && !/not owned/i.test(x));
};
IM.splitFeats = splitFeats;
const titleCase = (s) => (/[a-z]/.test(s) ? s : s.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (m, a, b) => a + b.toUpperCase()));
const SLOT = { worn_head: 'head', worn_faceeyes: 'face', worn_neck: 'neck', worn_shoulders: 'shoulders', worn_torso: 'torso', worn_armswrists: 'wrists', worn_hands: 'hands', worn_fingerleft: 'ring', worn_fingerright: 'ring', worn_waist: 'waist', worn_feet: 'feet' };
const MONK_WEAPONS = /kama|nunchaku|quarterstaff|sai|shuriken|siangham|unarmed|staff|bo\b/i;
// an "ability" that is really a thing you carry (acid arrows ×20, a potion of cure light wounds…) becomes gear
// a misspelled feat goes to the closest SRD feat. Close calls are kept but flagged in the report so the
// player can pick the right one; nothing close enough means it stays homebrew.
const fuzzyFeat = (name, report) => {
  if (/^mythic\b/i.test(name)) return null;
  const r = S.fuzzy('feats', name); if (!r) return null;
  (report.fuzzy = report.fuzzy || []).push({ written: name, matched: r.name, entryId: r.entry.id, choice: r.choice, sure: r.sure, alts: r.alts.map((a) => ({ id: a.entry.id, name: a.entry.name })) });
  return r;
};
const gearFromBlock = (f) => {
  const IT = window.Items35, raw = String(f.name || '').trim();
  const q = /(?:[×x]\s*(\d+)|\((\d+)\)|^(\d+)\s+)/i.exec(raw), qty = q ? +(q[1] || q[2] || q[3]) : 1;
  const name = raw.replace(/\s*[×x]\s*\d+\s*$/i, '').replace(/\s*\(\d+\)\s*$/, '').replace(/^\d+\s+/, '').trim() || raw;
  const it = { id: E.uid('i'), name, qty: qty || 1, weight: 0, equipped: false, desc: f.desc || '' };
  if (/\b(arrows?|bolts?|bullets?|darts|shuriken)\b/i.test(name)) it.ammo = true;
  const c = IT && IT.castsOf(name); if (c) it.casts = c;
  return it;
};
function findText(big, name) {
  if (!name || name.length < 4) return '';
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp('(^|\\n)\\W*' + esc + '\\b[^\\n]*\\n?([\\s\\S]{0,900}?)(\\n\\s*\\n|$)', 'i').exec(big);
  return m ? (m[0].trim()).slice(0, 1200) : '';
}
const itemMods = (name, text) => {
  const fx = window.FX35.itemMods(name);
  if (fx) return fx;
  const par = /\(([^)]*[+-]\d+[^)]*)\)/.exec(name);
  const mods = window.FX35.parseMods(par ? par[1] : (/^[+-]\d+\s+\w/.test(name) ? '' : ''));
  for (const x of mods) if (x.bt === 'untyped') { if (D.ABIL.includes(x.t)) x.bt = 'enhancement'; else if (x.t === '#save') x.bt = 'resistance'; }
  return mods;
};

/* ---------- SSA-X2 → 3.5 sheet ---------- */
IM.buildSSA = async (F, pages, onProg) => {
  const S = window.SRD, FX = window.FX35;
  await S.load('classes', 'races', 'feats', 'magicItems', 'weapons', 'armor', 'goods', 'spells');
  if (onProg) onProg(0.85, 'Matching feats and items to the SRD…');
  const g = (k) => F[k];
  const report = { srd: [], hb: [], items: [], hbItems: [], abilities: 0, kept: [], missing: [], notes: [] };
  let charName = N(g('char_name'));
  if (!charName) { const t = Object.keys(F).filter((k) => /^(SAD|notes)/i.test(k)).map((k) => F[k]).join('\n'); const m = /^#\s*([A-Z][\w'’-]{2,24})\s+[—–-]\s/m.exec(t); if (m) { charName = m[1]; report.notes.push('Your sheet has no name filled in, so I used “' + m[1] + '” from your notes.'); } else report.missing.push({ kind: 'name', text: 'Your sheet has no character name.' }); }
  const ch = D.newCharacter(charName || 'Imported hero');
  const d = ch.d35;
  // who
  d.info = { player: N(g('info_player')), alignment: N(g('info_alignment')), deity: N(g('info_deity')), gender: N(g('info_gender')), age: N(g('desc_age')), height: N(g('desc_height')), weight: N(g('desc_weight')), eyes: N(g('desc_eyecolor')), hair: N(g('desc_haircolor')), skin: N(g('desc_skincolor')), homeland: N(g('desc_hometown')) };
  d.langs = Object.keys(F).filter((k) => /^lang_\d+$/.test(k)).sort().map((k) => N(F[k])).filter(Boolean);
  d.profs = Object.keys(F).filter((k) => /^prof_\d+$/.test(k)).sort().map((k) => N(F[k])).filter(Boolean);
  d.xp = numv(g('exp_tot')) || 0;
  // race
  const raceName = N(g('info_race'));
  if (raceName) {
    const hit = S.find('races', raceName);
    if (hit && hit.entry && hit.entry.traits && hit.entry.traits.length > 2) { d.race = D.raceFromSRD(hit.entry); report.srd.push('Race: ' + hit.entry.name); }
    else { d.race = { id: 'hb-' + E.slug(raceName), name: titleCase(raceName), size: N(g('info_sizecat')) || 'Medium', speed: numv(g('move_base')) || 30, la: numv(g('class_race_la')) || 0, abil: {}, traits: [], homebrew: true, src: 'sheet' }; report.hb.push('Race: ' + d.race.name); }
    if (numv(g('class_race_hd'))) d.race.hd = numv(g('class_race_hd'));
  }
  const sizeName = N(g('info_sizecat'));
  if (sizeName && D.SIZES.some((x) => x.name.toLowerCase() === sizeName.toLowerCase()) && (!d.race || (d.race.size || 'Medium').toLowerCase() !== sizeName.toLowerCase())) d.size = D.SIZES.find((x) => x.name.toLowerCase() === sizeName.toLowerCase()).name;
  // classes
  const babSheet = numv(g('cbt_bab_1')), baseSave = { fort: numv(g('sav_fort_base')), ref: numv(g('sav_ref_base')), will: numv(g('sav_will_base')) };
  const hbClasses = [];
  for (let i = 1; i <= 8; i++) {
    const nm = N(g('class_' + i)), lv = numv(g('class_lvl_' + i));
    if (!nm && !lv) continue;
    const L = Math.max(1, lv || 1);
    const lib = window.Homebrew && nm ? window.Homebrew.find('classes', nm) : null;
    const hit = nm && !lib ? S.find('classes', nm) : null;
    if (lib) { d.classes.push({ id: E.uid('cl'), key: lib.key || 'hb-' + E.slug(lib.name), name: lib.name, level: L, homebrew: true, src: 'library', def: E.clone(lib.def), note: lib.note || '' }); report.hb.push('Class: ' + lib.name + ' ' + L + ' (from your homebrew library)'); }
    else if (hit && hit.entry) { d.classes.push(D.classFromSRD(hit.entry, L)); report.srd.push('Class: ' + hit.entry.name + ' ' + L); }
    else {
      const c = { id: E.uid('cl'), key: 'hb-' + E.slug(nm || 'class-' + i), name: nm ? titleCase(nm) : 'Class ' + i + ' (not named on the sheet)', level: L, homebrew: true, src: 'sheet', placeholder: !nm, def: { hd: 8, skillPts: 2, babProg: 'average', fortProg: 'poor', refProg: 'poor', willProg: 'poor', classSkills: [], table: [], features: [] }, note: '' };
      d.classes.push(c); hbClasses.push(c);
      if (nm) report.hb.push('Class: ' + c.name + ' ' + L); else report.missing.push({ kind: 'class', i: d.classes.length - 1, text: 'Your sheet has a level ' + L + ' class without a name.' });
    }
  }
  // homebrew classes: make their numbers match the sheet (BAB and base saves; Wisdom/monk AC; hit die from HP)
  if (hbClasses.length) {
    const others = (key) => d.classes.filter((c) => !hbClasses.includes(c)).reduce((t, c) => t + D.classVal(c.def || {}, c.level, key, c.homebrew), 0);
    const share = (v) => (v == null ? null : Math.round(v / hbClasses.length));
    const bab = share(babSheet != null ? babSheet - others('bab') : null);
    const sv = Object.fromEntries(['fort', 'ref', 'will'].map((k) => [k, share(baseSave[k] != null ? baseSave[k] - others(k) : null)]));
    const conMod = numv(g('ab_con_basemod')) ?? (numv(g('ab_con')) != null ? Math.floor((numv(g('ab_con')) - 10) / 2) : 0);
    const totalLv = d.classes.reduce((t, c) => t + c.level, 0);
    const hp = numv(g('hp'));
    for (const c of hbClasses) {
      const L = c.level, def = c.def;
      if (bab != null) def.babProg = bab >= L ? 'good' : bab >= Math.floor((3 * L) / 4) ? 'average' : 'poor';
      for (const k of ['fort', 'ref', 'will']) if (sv[k] != null) def[k + 'Prog'] = sv[k] >= 2 + Math.floor(L / 2) ? 'good' : 'poor';
      const row = { lvl: L, bab: bab != null ? D.sgn(bab) : '', fort: sv.fort != null ? D.sgn(sv.fort) : '', ref: sv.ref != null ? D.sgn(sv.ref) : '', will: sv.will != null ? D.sgn(sv.will) : '', special: '', cols: {} };
      if (yes(g('arm_mod_monkcheck')) && numv(g('arm_mod_monk'))) row.cols['AC Bonus'] = D.sgn(numv(g('arm_mod_monk')));
      if (numv(g('move_class'))) row.cols['Speed Bonus'] = '+' + numv(g('move_class')) + ' ft.';
      def.table = [row];
      if (yes(g('arm_mod_monkcheck')) && numv(g('arm_mod_wis')) > 0) def.wisAC = true;
      if (hp && totalLv) { const per = (hp - conMod * totalLv) / totalLv; def.hd = [4, 6, 8, 10, 12].reduce((b, x) => (Math.abs(x - per) < Math.abs(b - per) ? x : b), 8); }
      def.classSkills = Object.keys(F).filter((k) => /^sk_[a-z0-9]+_cs$/.test(k) && yes(F[k])).map((k) => SSA_SKILLS[k.slice(3, -3)]).filter(Boolean);
    }
  }
  if (!d.classes.length && numv(g('char_lvl'))) { d.classes.push({ id: E.uid('cl'), key: 'hb-class', name: 'Class (not named on the sheet)', level: numv(g('char_lvl')), homebrew: true, placeholder: true, src: 'sheet', def: { hd: 8, skillPts: 2, babProg: 'average', fortProg: 'poor', refProg: 'poor', willProg: 'poor', classSkills: [], table: [] } }); report.missing.push({ kind: 'class', i: 0, text: 'Your sheet doesn’t name a class.' }); }

  // text from the sheet's notes (used to find what homebrew feats and items do)
  const bigText = Object.keys(F).filter((k) => /^(SAD|notes|key_notes)/i.test(k)).map((k) => F[k]).join('\n\n');
  // feats
  const featLines = Object.keys(F).filter((k) => /^feats?_\d+$/.test(k)).sort((a, b) => numv(a.split('_')[1]) - numv(b.split('_')[1])).map((k) => N(F[k])).filter(Boolean);
  const seenFeat = new Set();
  for (const line of featLines) {
    for (const raw of splitFeats(line)) {
      const name = cleanFeat(raw); if (!name || name.length < 3) continue;
      const key = S.norm(name); if (seenFeat.has(key)) continue; seenFeat.add(key);
      const hit = S.find('feats', name) || fuzzyFeat(name, report);
      if (hit && hit.entry && !/^mythic\b/i.test(name)) { ch.features.push(FX.featFeature(hit.entry, hit.choice || '', { sheetText: findText(bigText, name) ? 'From your sheet: ' + findText(bigText, name) : '' })); report.srd.push(hit.entry.name + (hit.choice ? ' (' + hit.choice + ')' : '')); }
      else { const f = FX.homebrewFeature(titleCase(name), findText(bigText, name) || 'From your sheet’s feat list: ' + line, 'feat'); f.mods = []; ch.features.push(f); report.hb.push(f.name); }
    }
  }
  // gear: armor, shield, worn, weapons, carried, coins
  const addItem = (o) => { const it = Object.assign({ id: E.uid('i'), qty: 1, weight: 0 }, o); d.gear.items.push(it); return it; };
  const armName = N(g('arm_arm')), armType = N(g('arm_arm_type'));
  if (armName) {
    const hit = S.find('armor', armName);
    const kind = /heavy/i.test(armType) ? 'heavy' : /medium/i.test(armType) ? 'medium' : /light/i.test(armType) ? 'light' : (hit && hit.entry && hit.entry.kind) || null;
    const bonus = numv(g('arm_arm_bonus'));
    const it = addItem({ name: armName, equipped: yes(g('arm_arm_equip')) || !g('arm_arm_equip'), slot: 'body', weight: numv(g('arm_arm_weight')) || (hit && hit.entry ? numv(hit.entry.weight) || 0 : 0), srdId: hit && hit.entry ? hit.entry.id : '' });
    if (kind && bonus) it.armor = { kind, bonus, maxDex: N(g('arm_arm_maxdex')) || (hit && hit.entry ? hit.entry.maxDex : ''), acp: numv(g('arm_arm_check')) || 0, asf: N(g('arm_arm_spellfail')) || '' };
    (it.srdId ? report.items : report.hbItems).push(armName);
  }
  const shName = N(g('arm_shield'));
  if (shName && !/^shield$/i.test(shName)) {
    const bonus = numv(g('arm_shield_bonus'));
    const it = addItem({ name: shName, equipped: yes(g('arm_shield_equip')) || !g('arm_shield_equip'), slot: 'offhand', weight: numv(g('arm_shield_weight')) || 0 });
    if (bonus) it.armor = { kind: 'shield', bonus, maxDex: N(g('arm_shield_maxdex')), acp: numv(g('arm_shield_check')) || 0, asf: N(g('arm_shield_spellfail')) };
    report.items.push(shName);
  }
  for (const [k, slot] of Object.entries(SLOT)) {
    const nm = N(g(k)); if (!nm) continue;
    const hit = S.find('magicItems', nm);
    const it = addItem({ name: nm, equipped: true, slot, weight: numv(g(k.replace('worn_', 'worn_weight_'))) || 0, srdId: hit && hit.entry ? hit.entry.id : '', bonus: hit && hit.bonus != null ? hit.bonus : undefined });
    const mods = itemMods(nm, ''); if (mods && mods.length && !window.FX35.itemMods(nm)) it.mods = mods;
    const txt = findText(bigText, nm.replace(/\s*\(.*$/, '')); if (txt) it.desc = txt;
    (it.srdId || window.FX35.itemMods(nm) ? report.items : report.hbItems).push(nm);
  }
  const weaponItems = [];
  const mkWeapon = (i, unarmed) => {
    const sfx = unarmed ? 'unarmed' : String(i);
    const atts = [1, 2, 3, 4, 5, 6].map((j) => numv(g('weap_att' + j + '_' + sfx))).filter((x) => x != null);
    const nm = unarmed ? 'Unarmed strike' : N(g('weap_' + i)) || (atts.length || g('weap_dmg_' + sfx) ? 'Weapon ' + i + ' (not named on the sheet)' : ''); if (!nm) return;
    if (unarmed && !atts.length && !g('weap_dmg_unarmed')) return;
    const isUnarmed = unarmed || /unarmed|fist|punch/i.test(nm);
    const hit = isUnarmed ? null : S.find('weapons', nm);
    const base = hit && hit.entry ? hit.entry : null;
    const dmgTxt = N(g('weap_dmg_' + sfx)), dm = /(\d+d\d+(?:\s*\+\s*\d+d\d+)*)\s*([+\-−]\s*\d+)?/i.exec(dmgTxt.replace(/\s+/g, ''));
    const ranged = yes(g('weap_ranged_' + sfx)) || (base && /ranged|projectile|thrown/i.test(base.kind || base.cat || '')) || /bow|crossbow|sling|javelin|dart|shuriken/i.test(nm);
    const typ = N(g('weap_type_' + sfx));
    const it = addItem({ name: nm, equipped: unarmed ? true : (g('weap_equip_' + sfx) ? yes(g('weap_equip_' + sfx)) : true), slot: 'hand', weight: numv(g('weap_weight_' + sfx)) || (base ? numv(base.weight) || 0 : 0), srdId: base ? base.id : '',
      hand: yes(g('weap_off_' + sfx)) ? 'off' : 'main', critFixed: !!g('weap_crit_' + sfx), sheet: { atts, dmg: dmgTxt },
      weapon: { base: base ? base.name : nm, dmg: dm ? dm[1] : (base ? base.dmgM || base.dmg || '1d6' : isUnarmed ? '1d3' : '1d6'), crit: N(g('weap_crit_' + sfx)) || (base ? base.crit : '×2'), type: typ || (base ? base.type : isUnarmed ? 'bludgeoning' : ''),
        ranged: !!ranged, light: isUnarmed || (base ? /light/i.test(base.cat || base.kind || '') : false), twoHanded: base ? /two-handed/i.test(base.cat || base.kind || '') : false, unarmed: isUnarmed, monk: isUnarmed || MONK_WEAPONS.test(nm), range: N(g('weap_increment_' + sfx)) || (base ? base.range || '' : '') } });
    const ench = /[+](\d+)/.exec(nm); if (ench && !isUnarmed) it.enh = +ench[1];
    const txt = findText(bigText, nm); if (txt) it.desc = txt;
    weaponItems.push(it);
    (base || isUnarmed ? report.items : report.hbItems).push(nm);
  };
  for (let i = 1; i <= 12; i++) mkWeapon(i);
  mkWeapon(0, true);
  for (let i = 1; i <= 8; i++) { const nm = N(g('ammo_' + i)); if (nm) addItem({ name: nm, qty: numv(g('ammo_quant_' + i)) || 1, weight: numv(g('ammo_weight_' + i)) || 0, ammo: true }); }
  for (let i = 1; i <= 72; i++) {
    const k = i < 10 ? '0' + i : String(i);
    const nm = N(g('ce_item_' + k)); if (!nm) continue;
    const hit = S.find('magicItems', nm) || S.find('goods', nm);
    const it = addItem({ name: nm, qty: numv(g('ce_quant_' + k)) || 1, weight: numv(g('ce_weight_' + k)) || 0, loc: N(g('ce_loc_' + k)), srdId: hit && hit.entry ? hit.entry.id : '' });
    if (/bag of holding|portable hole|handy haversack|heward/i.test(nm)) it.container = { cap: /portable hole/i.test(nm) ? 9999 : /type iv/i.test(nm) ? 500 : /type iii/i.test(nm) ? 1000 : /type ii/i.test(nm) ? 250 : 250, extradim: true };
    else if (/backpack|sack|pouch|chest|bag\b/i.test(nm)) it.container = { cap: /backpack/i.test(nm) ? 60 : /chest/i.test(nm) ? 100 : 30 };
  }
  for (const it of d.gear.items) if (it.loc) { const box = d.gear.items.find((x) => x.container && x !== it && x.name.toLowerCase().includes(it.loc.toLowerCase())); if (box) it.in = box.id; }
  for (const c of ['pp', 'gp', 'sp', 'cp']) { d.gear.coins[c] = numv(g('wealth_coins_' + c)) || 0; d.gear.bankCoins[c] = numv(g('wealth_coins_banked_' + c)) || 0; }
  for (let i = 1; i <= 12; i++) { const nm = N(g('wealth_val_' + i)); if (nm) addItem({ name: nm, qty: numv(g('wealth_val_quant_' + i)) || 1, weight: numv(g('wealth_val_weight_' + i)) || 0, value: N(g('wealth_val_value_' + i)) }); }

  // skills
  const skillKey = (abbr) => {
    const fam = /^(craft|know|perform|prof)(\d)$/.exec(abbr);
    if (fam) { const type = N(g('sk_' + abbr + '_type')); const famName = { craft: 'craft', know: 'knowledge', perform: 'perform', prof: 'profession' }[fam[1]]; return type ? famName + '_' + E.slug(type) : famName + (fam[2] === '1' ? '' : '_' + fam[2]); }
    return SSA_SKILLS[abbr] ? E.slug(SSA_SKILLS[abbr]) : null;
  };
  const skillTotals = {};
  for (const abbr of Object.keys(SSA_SKILLS).concat(['1', '2', '3', '4', '5', '6'])) {
    const p = 'sk_' + abbr + '_';
    const has = ['ranks', 'misc', 'temp', 'tot', 'cs', 'type'].some((x) => g(p + x) != null && N(g(p + x)) !== '');
    if (!has) continue;
    let key = skillKey(abbr), entry = {};
    if (/^\d$/.test(abbr)) {
      const type = N(g(p + 'type')); if (!type) continue;
      const std = D.SKILLS.find((x) => x[0].toLowerCase() === type.toLowerCase());
      key = std ? E.slug(std[0]) : E.slug(type);
      if (!std) entry = { name: type, custom: true, abil: (N(g(p + 'keyab')) || 'int').toLowerCase().slice(0, 3) };
    } else {
      const fam = /^(craft|know|perform|prof)(\d)$/.exec(abbr), type = fam ? N(g(p + 'type')) : '';
      if (type) entry.sub = type;
      const ka = N(g(p + 'keyab')).toLowerCase().slice(0, 3);
      if (ka && D.ABIL.includes(ka)) { const defA = (D.SKILLS.find((x) => E.slug(x[0]) === key.split('_')[0]) || [])[1]; if (defA && defA !== ka) entry.abil = ka; }
    }
    if (!key) continue;
    const ranks = numv(g(p + 'ranks')) ?? numv(g(p + 'ranks_breakdown'));
    Object.assign(entry, { ranks: ranks || 0, misc: numv(g(p + 'misc')) || 0, temp: numv(g(p + 'temp')) || 0 });
    if (yes(g(p + 'cs'))) entry.sheetCS = true;
    d.skills[key] = Object.assign(d.skills[key] || {}, entry);
    const tot = numv(g(p + 'tot')); if (tot != null) skillTotals['sk_' + key] = tot;
    const note = N(g(p + 'misc_breakdown')); if (note) (d.adjNote = d.adjNote || {})['sk_' + key] = note;
  }
  // saves, combat, speed, HP, defenses
  for (const k of ['fort', 'ref', 'will']) { d.saves[k].misc = numv(g('sav_' + k + '_misc')) || 0; d.saves[k].temp = numv(g('sav_' + k + '_temp')) || 0; const nb = N(g('sav_' + k + '_misc_breakdown')); if (nb) (d.adjNote = d.adjNote || {})[k] = nb; }
  d.init.misc = numv(g('cbt_init_misc')) || 0; d.init.temp = numv(g('cbt_init_temp')) || 0;
  d.grapple.misc = numv(g('cbt_grapple_misc')) || 0; d.grapple.temp = numv(g('cbt_grapple_temp')) || 0;
  d.atk.melee.misc = numv(g('cbt_melee_misc')) || 0; d.atk.melee.temp = numv(g('cbt_melee_temp')) || 0;
  d.atk.ranged.misc = numv(g('cbt_range_misc')) || 0; d.atk.ranged.temp = numv(g('cbt_range_temp')) || 0;
  if (numv(g('move_base')) != null && (!d.race || numv(g('move_base')) !== (d.race.speed || 30))) d.speed.land = numv(g('move_base'));
  d.speed.misc = (numv(g('move_misc')) || 0) + (hbClasses.length ? 0 : numv(g('move_class')) || 0); d.speed.temp = numv(g('move_temp')) || 0;
  d.sr.base = numv(g('sav_spellresist')) || 0; d.pr.base = numv(g('sav_powerresist')) || 0;
  if (yes(g('arm_uncannydodge'))) d.flags.sheetUncanny = true;
  // AC parts from the sheet, with their bonus types (typed bonuses don't double up with items of the same type)
  d.sheetMods = [];
  const acPart = (k, bt, label) => { const v = numv(g(k)); if (v) d.sheetMods.push({ t: 'ac', v: String(v), bt, op: 'add', note: label }); };
  acPart('arm_mod_deflection', 'deflection', 'deflection'); acPart('arm_mod_dodge', 'dodge', 'dodge'); acPart('arm_mod_nat', 'natural', 'natural armor'); acPart('arm_mod_other', 'untyped', N(g('arm_mod_other_breakdown')) || 'other');
  if (!hbClasses.length && !d.classes.some((c) => /monk/i.test(c.key || '')) && yes(g('arm_mod_monkcheck'))) { acPart('arm_mod_wis', 'untyped', 'Wisdom (from your sheet)'); acPart('arm_mod_monk', 'untyped', 'class AC bonus (from your sheet)'); }
  if (N(g('arm_mod_dodge_breakdown'))) (d.adjNote = d.adjNote || {}).ac = N(g('arm_mod_dodge_breakdown'));
  for (let i = 1; i <= 8; i++) {
    const t = N(g('hp_drer_' + i)); if (!t) continue; let m;
    if ((m = /^\s*DR\s*(\d+)\s*\/?\s*(.*)$/i.exec(t))) d.dr.push({ amt: +m[1], by: (m[2] || '—').replace(/^-$/, '—').trim() || '—' });
    else if ((m = /^\s*(\d+)\s*\/\s*(.+)$/.exec(t))) d.dr.push({ amt: +m[1], by: m[2].trim() });
    else if ((m = /^vulnerab(?:le|ility)(?: to)?\s*[:\-]?\s*(.+)$/i.exec(t))) (d.vuln = d.vuln || []).push(m[1].trim().toLowerCase());
    else if ((m = /fast\s*heal(?:ing)?\s*(\d+)/i.exec(t))) d.fastHeal = +m[1];
    else if ((m = /regen(?:eration)?\s*(\d+)/i.exec(t))) d.regen = +m[1];
    else if ((m = /^(all|fire|cold|acid|electricity|sonic|force|negative|positive)?\s*(?:energy\s*)?res(?:ist(?:ance)?)?\s*(\d+)/i.exec(t))) d.er.push({ type: (m[1] || 'all').toLowerCase(), amt: +m[2] });
    else if ((m = /^(.+?)\s+(?:res(?:ist(?:ance)?)?)\s*(\d+)$/i.exec(t))) d.er.push({ type: m[1].toLowerCase(), amt: +m[2] });
    else d.conditional.push({ text: t, src: 'Your sheet' });
  }
  for (let i = 1; i <= 8; i++) {
    const t = N(g('hp_cond_' + i)); if (!t) continue;
    const v = /^vulnerab(?:le|ility)(?: to)?\s*[:\-]?\s*(.+)$/i.exec(t) || /^(.+?)\s+vulnerab(?:le|ility)$/i.exec(t);
    if (v) { (d.vuln = d.vuln || []).push(v[1].trim().toLowerCase()); continue; }
    const m = /^(.+?)\s+immun(?:e|ity)$/i.exec(t) || /^immun(?:e|ity)(?: to)?\s+(.+)$/i.exec(t);
    if (m) d.immune.push(m[1].trim().toLowerCase()); else d.conditional.push({ text: t, src: 'Your sheet' });
  }
  if (yes(g('sav_evasion')) && !d.classes.some((c) => /monk|rogue|ranger/i.test(c.key || ''))) { const f = FX.homebrewFeature(yes(g('sav_impevasion')) ? 'Improved evasion' : 'Evasion', yes(g('sav_impevasion')) ? 'No damage on a successful Reflex save for half; half damage on a failure.' : 'No damage on a successful Reflex save for half.', 'feat'); f.mods = []; f.cat = 'Class features'; ch.features.push(f); }
  // special abilities, notes, pools and stance groups (read with the general text reader)
  const T = window.Importer && window.Importer._test;
  if (T) {
    try {
      const dr = T.newDraft(); T.mapSSA(F, dr);
      const extra = (pages || []).filter((p) => /INSERT [E-Z]\b/i.test(p.text)).map((p) => p.text).join('\n\n');
      T.parseAllText(dr, extra);
      const known = new Set(ch.features.map((f) => S.norm(f.name.replace(/\s*\(.*\)$/, ''))));
      for (const p of dr.ch.pools) if (p.kind !== 'health' && !ch.pools.some((q) => q.id === p.id)) ch.pools.push(Object.assign(E.clone(p), { cur: numv(p.cur) ?? p.cur }));
      for (const gp of dr.ch.groups || []) if (!ch.groups.some((x) => x.id === gp.id)) ch.groups.push(E.clone(gp));
      const NOTEY = /\b(reminders?|set ?up|totals?|limits?|statistics|stats|spent|increases|new feats|updated|additions|notes?|summary|recap|record|changelog|insert [a-z])\b/i;
      const extraNotes = [];
      for (const f of dr.feats || []) {
        if (f.kind === 'feat' || f.kind === 'item' || f.cat === 'Gear' || f.cat === 'Feats') continue;
        if (known.has(S.norm(f.name))) continue;
        const gearHit = d.gear.items.find((it) => { const a = S.norm(it.name.replace(/\s*\(.*$/, '')), b = S.norm(f.name); return a && b && (a === b || a.startsWith(b) || b.startsWith(a)); });
        if (gearHit) { if (!gearHit.desc && f.desc) gearHit.desc = f.desc; continue; }
        if (window.Items35 && window.Items35.looksLikeItem(f.name, f.desc)) { d.gear.items.push(gearFromBlock(f)); continue; }
        if (f.mode === 'passive' && NOTEY.test(f.name)) { extraNotes.push({ id: E.uid('n'), title: f.name, text: f.desc || '' }); continue; }
        const nf = E.clone(f); nf.origin = { type: 'ability', hb: true, sheet: true };
        nf.mods = nf.mode === 'passive' ? [] : (nf.mods || []).filter((x) => !/^(dr|resist|level)$/.test(x.t));
        if (nf.mode === 'passive' && f.mods && f.mods.length) nf.desc = (nf.desc || '') + '\n\n(Its bonuses are already part of your sheet’s numbers.)';
        ch.features.push(nf); known.add(S.norm(f.name)); report.abilities++;
      }
      ch.notes = (dr.ch.notes || []).map((n) => E.clone(n)).concat(extraNotes);
      if (dr.fastHeal && !d.fastHeal) d.fastHeal = dr.fastHeal;
    } catch (e) { console.warn('text reader', e); }
  }
  if (!ch.notes.length) ch.notes = [{ id: E.uid('n'), title: 'Notes', text: '' }];
  if (d.fastHeal && !ch.features.some((f) => /fast heal/i.test(f.name))) ch.features.push(Object.assign(FX.homebrewFeature('Fast Healing ' + d.fastHeal, 'Heals ' + d.fastHeal + ' hit points at the start of each of your turns.', 'feat'), { mods: [], trig: [{ on: 'roundStart', fx: 'heal', pool: 'hp', amt: String(d.fastHeal) }] }));

  // abilities, then everything else lines up with the sheet
  if (onProg) onProg(0.92, 'Checking every number against your sheet…');
  D.sync(ch); E.normalize(ch); D.sync(ch);
  IM.reconcile(ch, {
    abil: Object.fromEntries(D.ABIL.map((a) => { const bm = numv(g('ab_' + a + '_basemod')), tm = numv(g('ab_' + a + '_temp_mod')); const score = numv(g('ab_' + a)) ?? (bm != null ? 10 + 2 * bm : null); let temp = numv(g('ab_' + a + '_temp')); if (temp == null && tm != null && bm != null && tm !== bm) temp = (score ?? 10 + 2 * bm) + 2 * (tm - bm); return [a, { score, temp }]; })),
    bab: babSheet,
    totals: Object.assign({ fort: numv(g('sav_fort')), ref: numv(g('sav_ref')), will: numv(g('sav_will')), ac: numv(g('arm_ac_shield')) ?? numv(g('arm_ac_noshield')), touch: numv(g('arm_ac_touch')), ff: numv(g('arm_ac_ff')), init: numv(g('cbt_init_tot')),
      melee: numv(g('cbt_melee_tot_1')), ranged: numv(g('cbt_range_tot_1')), finesse: numv(g('cbt_finesse_tot_1')), grapple: numv(g('cbt_grapple_tot_1')), land: numv(g('move_tot')), hp_max: numv(g('hp')), sr: numv(g('sav_spellresist')) }, skillTotals),
    misc: { fort: 'saves.fort.misc', ref: 'saves.ref.misc', will: 'saves.will.misc', init: 'init.misc', grapple: 'grapple.misc', melee: 'atk.melee.misc', ranged: 'atk.ranged.misc', speed: 'speed.misc' },
    weapons: weaponItems,
  }, report);
  d.sheetTotals = { bab: babSheet, totals: Object.fromEntries(Object.entries(Object.assign({ fort: numv(g('sav_fort')), ref: numv(g('sav_ref')), will: numv(g('sav_will')), ac: numv(g('arm_ac_shield')) ?? numv(g('arm_ac_noshield')), touch: numv(g('arm_ac_touch')), ff: numv(g('arm_ac_ff')), init: numv(g('cbt_init_tot')), melee: numv(g('cbt_melee_tot_1')), ranged: numv(g('cbt_range_tot_1')), finesse: numv(g('cbt_finesse_tot_1')), grapple: numv(g('cbt_grapple_tot_1')), land: numv(g('move_tot')), hp_max: numv(g('hp')), sr: numv(g('sav_spellresist')) }, skillTotals)).filter(([, v]) => v != null)) };
  // HP now
  const hpPool = E.healthPool(ch);
  if (hpPool) { const V = E.compute(ch); const max = V.pools[hpPool.id].max; const cur = numv(g('hp_current')); hpPool.cur = cur != null ? cur : max; hpPool.temp = numv(g('hp_temp')) || 0; }
  d.hp.nonlethal = numv(g('hp_nonlethal')) || 0;
  ch.subtitle = [d.race ? d.race.name : '', d.classes.map((c) => c.name + ' ' + c.level).join(' / ')].filter(Boolean).join(' · ');
  return { ch, report };
};

/* ---------- making the numbers match the sheet ---------- */
IM.reconcile = (ch, want, report) => {
  const d = ch.d35;
  const V0 = () => E.compute(ch);
  const sync = () => { D.sync(ch); };
  d.adj = d.adj || {};
  // 1. ability scores: the base absorbs whatever the sheet's score has beyond race, feats and items
  let V = V0();
  for (const a of D.ABIL) {
    const w = want.abil[a]; if (!w || w.score == null) continue;
    const perm = V.stats[a] ? V.stats[a].perm : 10;
    d.abil[a].base = (Number(d.abil[a].base) || 0) + (w.score - perm);
    if (w.temp != null && w.temp !== w.score) d.abil[a].temp = w.temp - w.score;
  }
  sync(); V = V0();
  // 2. BAB
  if (want.bab != null && V.stats.bab && V.stats.bab.value !== want.bab) { d.adj.bab = (Number(d.adj.bab) || 0) + (want.bab - V.stats.bab.value); sync(); V = V0(); }
  // 3. a sheet's Misc box usually already includes item and feat bonuses that are now added for you: take them out of Misc
  // bonuses that come from the sheet's own class columns are not inside its Misc box
  const fromSheetCols = (p) => { const f = ch.features.find((x) => x.id === p.fid); return !!(f && f.origin && ((f.origin.type === 'class' && f.origin.hb) || f.origin.type === 'sheet')); };
  const takeOut = (cur, amounts) => { for (const a of amounts.filter((x) => x > 0).sort((x, y) => x - y)) if (cur >= a) cur -= a; return cur; };
  for (const [sid, path] of Object.entries(want.misc)) {
    const sv = V.stats[sid]; if (!sv) continue;
    const parts = (sv.parts || []).filter((p) => p.applied && !p.temp && !p.sit && p.op === 'add' && !fromSheetCols(p)).map((p) => p.v);
    const cur = Number(E.getPath(d, path)) || 0;
    if (cur > 0 && parts.length) E.setPath(d, path, takeOut(cur, parts));
  }
  for (const [key, sv0] of Object.entries(d.skills)) {
    const sid = 'sk_' + key, sv = V.stats[sid]; if (!sv || !sv0.misc) continue;
    const parts = (sv.parts || []).filter((p) => p.applied && !p.temp && !p.sit && p.op === 'add' && !fromSheetCols(p)).map((p) => p.v).concat((sv.terms || []).filter((t) => /synergy|size/i.test(t.label)).map((x) => x.v || 0));
    if (sv0.misc > 0 && parts.length) sv0.misc = takeOut(sv0.misc, parts);
  }
  sync(); V = V0();
  // 4. whatever is left over is kept as "From your sheet"
  const label = (sid) => { const s = ch.stats.find((x) => x.id === sid); return s ? s.name : sid; };
  for (const [sid, total] of Object.entries(want.totals)) {
    if (total == null) continue;
    const sv = V.stats[sid]; if (!sv) continue;
    const diff = Math.round((total - sv.value) * 100) / 100;
    const t = (sv.terms || []).find((x) => x.hb && x.path && /^adj\./.test(x.path)), path = t ? t.path : 'adj.' + sid;
    if (diff) { E.setPath(d, path, (Number(E.getPath(d, path)) || 0) + diff); report.kept.push({ id: sid, name: label(sid), diff }); }
  }
  sync(); V = V0();
  // 5. weapons: exact to-hit, number of attacks and damage from the sheet
  for (const it of want.weapons || []) {
    const s = it.sheet; if (!s) continue;
    const aid = 'atk_' + it.id, av = V.attacks[aid]; if (!av) continue;
    if (s.atts.length) {
      if (s.atts.length !== av.hits.length) it.attacks = s.atts.length;
      const diff = s.atts[0] - av.hits[0]; if (diff) it.hitMisc = (Number(it.hitMisc) || 0) + diff;
      if (s.atts.length > 1) { const step = s.atts[0] - s.atts[1]; if (step > 0 && step !== 5) it.iter = step; }
    }
    const m = /([+\-−]\s*\d+)\s*(?:[^\d]|$)/.exec(String(s.dmg).replace(/^\s*\d+d\d+(\s*\+\s*\d+d\d+)*/i, ''));
    if (m) { const flat = parseFloat(m[1].replace(/\s|−/g, (c) => (c === '−' ? '-' : ''))); const diff = flat - (av.flat || 0); if (diff) it.dmgMisc = (Number(it.dmgMisc) || 0) + diff; }
  }
  sync();
};
/* after a class is swapped in (or picked for an unnamed one): keep the sheet's totals, with only what's still
   unexplained left in "From your sheet" */
IM.rebalance = (ch) => {
  const d = ch.d35, st = d && d.sheetTotals; if (!st) return;
  const pathOf = (V, sid) => { const t = ((V.stats[sid] || {}).terms || []).find((x) => x.hb && x.path && /^adj\./.test(x.path)); return t ? t.path : 'adj.' + sid; };
  const fix = (sid, total) => { D.sync(ch); const V = E.compute(ch); const sv = V.stats[sid]; if (!sv || total == null) return; const p = pathOf(V, sid); const cur = Number(E.getPath(d, p)) || 0; const diff = Math.round((total - sv.value) * 100) / 100; if (diff) E.setPath(d, p, cur + diff); };
  if (st.bab != null) fix('bab', st.bab);
  D.sync(ch); const V = E.compute(ch);
  for (const [sid, total] of Object.entries(st.totals || {})) { const sv = V.stats[sid]; if (!sv) continue; const p = pathOf(V, sid); const cur = Number(E.getPath(d, p)) || 0; const diff = Math.round((total - sv.value) * 100) / 100; if (diff) E.setPath(d, p, cur + diff); }
  D.sync(ch);
};
const SSA_SKILLS = { app: 'Appraise', balance: 'Balance', bluff: 'Bluff', climb: 'Climb', concen: 'Concentration', craft1: 'Craft', craft2: 'Craft', craft3: 'Craft', deciph: 'Decipher Script', dipl: 'Diplomacy', disable: 'Disable Device', disg: 'Disguise', escape: 'Escape Artist', forge: 'Forgery', gatherinfo: 'Gather Information', handleanim: 'Handle Animal', heal: 'Heal', hide: 'Hide', intim: 'Intimidate', jump: 'Jump', know1: 'Knowledge', know2: 'Knowledge', know3: 'Knowledge', know4: 'Knowledge', know5: 'Knowledge', listen: 'Listen', movesilent: 'Move Silently', openlock: 'Open Lock', perform1: 'Perform', perform2: 'Perform', perform3: 'Perform', prof1: 'Profession', prof2: 'Profession', ride: 'Ride', search: 'Search', sensemot: 'Sense Motive', soh: 'Sleight of Hand', spellcraft: 'Spellcraft', spot: 'Spot', survival: 'Survival', swim: 'Swim', tumble: 'Tumble', umd: 'Use Magic Device', userope: 'Use Rope', autohip: 'Autohypnosis', psicraft: 'Psicraft', upd: 'Use Psionic Device' };
IM.SSA_SKILLS = SSA_SKILLS;

/* ---------- any other sheet: read what the general reader found into the 3.5 sheet ---------- */
IM.buildOther = async (F, pages, onProg) => {
  const S = window.SRD, FX = window.FX35, T = window.Importer._test;
  await S.load('classes', 'races', 'feats', 'magicItems', 'weapons', 'armor', 'spells');
  const report = { srd: [], hb: [], items: [], hbItems: [], abilities: 0, kept: [], missing: [], notes: [] };
  const dr = T.newDraft();
  if (Object.keys(F).length >= 10) T.mapFuzzy(F, dr);
  const pageText = (pages || []).map((p) => p.text).join('\n\n');
  T.parseAllText(dr, Object.keys(F).length < 10 ? pageText : '');
  const st = (id) => { const s = dr.ch.stats.find((x) => x.id === id); if (!s) return null; const raw = Number(s.base) || 0; return raw; };
  const ch = D.newCharacter(dr.ch.name || 'Imported hero'); const d = ch.d35;
  const info = Object.fromEntries((dr.ch.info || []).map((x) => [x.k.toLowerCase(), x.v]));
  if (info.race) { const hit = S.find('races', info.race); if (hit && hit.entry && hit.entry.traits && hit.entry.traits.length > 2) { d.race = D.raceFromSRD(hit.entry); report.srd.push('Race: ' + hit.entry.name); } else { d.race = { id: 'hb-' + E.slug(info.race), name: titleCase(info.race), size: 'Medium', speed: 30, abil: {}, traits: [], homebrew: true }; report.hb.push('Race: ' + d.race.name); } }
  d.info.alignment = info.alignment || ''; d.info.deity = info.deity || ''; d.info.player = info.player || '';
  const clsText = info.class || dr.ch.subtitle || '';
  const re = /([A-Za-z][A-Za-z' -]+?)\s*(\d{1,2})\b/g; let m;
  while ((m = re.exec(clsText))) { const hit = S.find('classes', m[1].trim()); if (hit && hit.entry) { d.classes.push(D.classFromSRD(hit.entry, +m[2])); report.srd.push('Class: ' + hit.entry.name + ' ' + m[2]); } else if (!/level/i.test(m[1])) { d.classes.push({ id: E.uid('cl'), key: 'hb-' + E.slug(m[1]), name: titleCase(m[1].trim()), level: +m[2], homebrew: true, src: 'sheet', def: { hd: 8, skillPts: 2, babProg: 'average', fortProg: 'poor', refProg: 'poor', willProg: 'poor', classSkills: [], table: [] } }); report.hb.push('Class: ' + m[1].trim() + ' ' + m[2]); } }
  if (!d.classes.length) report.missing.push({ kind: 'class', i: -1, text: 'I couldn’t tell the class and level from this sheet.' });
  for (const f of dr.feats || []) {
    if (f.kind === 'feat' || f.cat === 'Feats') { const hit = S.find('feats', cleanFeat(f.name)) || fuzzyFeat(cleanFeat(f.name), report); if (hit && hit.entry) { ch.features.push(FX.featFeature(hit.entry, hit.choice || '')); report.srd.push(hit.entry.name); continue; } }
    if (f.kind === 'item' || f.cat === 'Gear' || (window.Items35 && window.Items35.looksLikeItem(f.name, f.desc))) { const hit = S.find('magicItems', f.name), it = gearFromBlock(f); if (hit && hit.entry && S.norm(hit.entry.name) === S.norm(it.name)) { it.srdId = hit.entry.id; it.srdKind = hit.entry.kind || ''; } d.gear.items.push(it); (it.srdId ? report.items : report.hbItems).push(f.name); continue; }
    const nf = E.clone(f); nf.origin = { type: f.kind === 'feat' ? 'feat' : 'ability', hb: true, sheet: true }; ch.features.push(nf); if (f.kind === 'feat') report.hb.push(f.name); else report.abilities++;
  }
  for (const p of dr.ch.pools) if (p.kind !== 'health') ch.pools.push(E.clone(p));
  ch.notes = (dr.ch.notes || []).map((n) => E.clone(n)); if (!ch.notes.length) ch.notes = [{ id: E.uid('n'), title: 'Notes', text: '' }];
  D.sync(ch); E.normalize(ch); D.sync(ch);
  const skillTotals = {};
  for (const s of dr.ch.stats) if (/^sk_/.test(s.id)) { const std = D.SKILLS.find((x) => E.slug(x[0]) === E.slug(s.name)); if (std) skillTotals['sk_' + E.slug(std[0])] = (Number(s.base) || 0) + (s.formula ? 0 : 0); }
  IM.reconcile(ch, { abil: Object.fromEntries(D.ABIL.map((a) => [a, { score: st(a) }])), bab: st('bab'), totals: { fort: null, ref: null, will: null, ac: null, hp_max: null }, misc: {}, weapons: [] }, report);
  ch.subtitle = [d.race ? d.race.name : '', d.classes.map((c) => c.name + ' ' + c.level).join(' / ')].filter(Boolean).join(' · ');
  return { ch, report };
};

/* ---------- after importing: what was added ---------- */
IM.showReport = (ch, r) => {
  const UI = window.UI, esc = UI.esc;
  const list = (arr, cls) => arr.length ? '<div class="dl35">' + arr.map((x) => '<span class="chip35' + (cls ? ' ' + cls : '') + '">' + esc(x) + '</span>').join('') + '</div>' : '<p class="hint">None.</p>';
  const kept = r.kept.filter((k) => Math.abs(k.diff) >= 1);
  const body = '<p style="margin:0 0 10px">' + esc(ch.name) + ' is ready. Everything below was added straight away; the numbers add themselves up now.</p>' +
    (r.notes.length ? r.notes.map((x) => '<p class="hint">' + esc(x) + '</p>').join('') : '') +
    (r.missing.length ? '<div class="imp35-miss">' + r.missing.map((m, i) => '<div><b>' + esc(m.text) + '</b>' + (m.kind === 'name' ? '<div class="row35"><button type="button" class="btn sm primary" data-r35="name">Name your character</button></div>' : '') + (m.kind === 'class' ? '<div class="row35"><button type="button" class="btn sm primary" data-r35="cls-pick" data-v="' + m.i + '">Pick the class</button><button type="button" class="btn sm" data-r35="cls-doc" data-v="' + m.i + '">Read it from a PDF or Word file</button><button type="button" class="btn sm" data-r35="cls-name" data-v="' + m.i + '">Just name it</button></div>' : '') + '</div>').join('') + '</div>' : '') +
    ((r.fuzzy || []).length ? '<div class="sec-title">Spelling fixed (' + r.fuzzy.length + ')</div><div class="fz35">' + r.fuzzy.map((z, i) => '<div class="' + (z.sure ? '' : 'unsure') + '"><span>“' + esc(z.written) + '” → <b>' + esc(z.matched) + '</b>' + (z.sure ? '' : ' <small>close call</small>') + '</span>' + (z.sure && !z.alts.length ? '' : '<select class="in sm" data-fz="' + i + '"><option value="' + esc(z.entryId) + '">' + esc(z.matched) + '</option>' + z.alts.map((a) => '<option value="' + esc(a.id) + '">' + esc(a.name + (z.choice ? ' (' + z.choice + ')' : '')) + '</option>').join('') + '<option value="hb">Keep “' + esc(z.written) + '” as homebrew</option></select>') + '</div>').join('') + '</div>' : '') +
    '<div class="sec-title">From the SRD, working (' + r.srd.length + ')</div>' + list(r.srd, '') +
    '<div class="sec-title">Homebrew, marked HB (' + r.hb.length + ')</div>' + list(r.hb, 'hb') +
    '<div class="sec-title">Items (' + (r.items.length + r.hbItems.length) + ')</div>' + list(r.items.concat(r.hbItems.map((x) => x + ' (HB)')), '') +
    (r.abilities ? '<p class="hint">' + r.abilities + ' special abilities were read from your sheet’s text and added to Abilities.</p>' : '') +
    ((r.unread || []).length ? '<div class="sec-title">Lines I couldn’t place (' + r.unread.length + ')</div><p class="hint">These are on your sheet but didn’t end up anywhere on the character. Keep what matters as a note or turn it into an ability.</p><div class="unr35">' +
      r.unread.map((t, i) => '<div class="unr35-l" data-ul="' + i + '"><span>' + esc(t) + '</span><span class="unr35-b"><button type="button" class="mini-btn" data-r35="un-note" data-v="' + i + '">Note</button><button type="button" class="mini-btn" data-r35="un-ab" data-v="' + i + '">Ability</button><button type="button" class="mini-btn" data-r35="un-skip" data-v="' + i + '">Ignore</button></span></div>').join('') +
      '</div><div class="row35"><button type="button" class="btn sm" data-r35="un-allnotes">Keep all as notes</button></div>' : (r.source && r.source.length ? '<p class="hint">Every line of your sheet ended up somewhere on the character.</p>' : '')) +
    '<div class="sec-title">Kept from your sheet (' + kept.length + ')</div>' + (kept.length ? '<p class="hint">These numbers are different from what the rules give. They’re kept exactly as your sheet has them (they could be homebrew or a bonus I can’t see). Hover them on the Sheet to see the “From your sheet” part.</p>' + list(kept.map((k) => k.name + ' ' + (k.diff > 0 ? '+' : '−') + Math.abs(k.diff)), 'auto') : '<p class="hint">Every number matched the rules.</p>');
  const m = UI.modal({ title: 'Imported ' + ch.name, icon: 'scroll-unfurled', cls: 'wide', body, footer: '<span class="grow"></span><button type="button" class="btn primary" data-close>Open the sheet</button>' });
  m.addEventListener('change', (e) => {
    const sel = e.target.closest('[data-fz]'); if (!sel) return;
    const z = r.fuzzy[+sel.dataset.fz], App = window.App, FX = window.FX35, S2 = window.SRD; if (!z) return;
    App.edit((c) => {
      let at = z.entryId ? c.features.findIndex((f) => f.origin && f.origin.type === 'feat' && f.origin.id === z.entryId && (f.origin.choice || '') === (z.choice || '')) : -1;
      if (at < 0) at = c.features.findIndex((f) => f.name === z.matched);
      const nf = sel.value === 'hb' ? Object.assign(FX.homebrewFeature(z.written, 'From your sheet’s feat list.', 'feat'), { mods: [] }) : FX.featFeature(S2.get('feats', sel.value), z.choice || '');
      if (at >= 0) c.features[at] = nf; else c.features.push(nf);
      z.entryId = sel.value === 'hb' ? '' : sel.value; z.matched = nf.name;
    });
    UI.toast({ text: 'Changed to ' + (sel.value === 'hb' ? z.written + ' (homebrew)' : z.matched), kind: 'gold' });
  });
  m.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-r35]'); if (!b) return;
    const i = +b.dataset.v, App = window.App;
    if (/^un-/.test(b.dataset.r35)) {
      const line = (r.unread || [])[i], done = (ix) => { const row = m.querySelector('[data-ul="' + ix + '"]'); if (row) row.classList.add('done'); };
      const addNote = (txt) => App.edit((c) => {
        c.notes = Array.isArray(c.notes) ? c.notes : [];
        let n = c.notes.find((x) => x.title === 'From my imported sheet');
        if (!n) { n = { id: window.Engine.uid('n'), title: 'From my imported sheet', text: '' }; c.notes.push(n); }
        n.text = (n.text ? n.text.replace(/\s+$/, '') + '\n' : '') + txt;
      });
      if (b.dataset.r35 === 'un-note' && line) { addNote(line); done(i); }
      if (b.dataset.r35 === 'un-skip') done(i);
      if (b.dataset.r35 === 'un-ab' && line) {
        const nm = await UI.prompt('Ability name', line.slice(0, 200), (line.split(/[:.(]/)[0] || 'From my sheet').trim().slice(0, 60));
        if (nm) { App.edit((c) => { const f = window.FX35.homebrewFeature(nm, line, 'feat'); c.features.push(f); }); done(i); }
      }
      if (b.dataset.r35 === 'un-allnotes') { const left = (r.unread || []).filter((_, ix) => { const row = m.querySelector('[data-ul="' + ix + '"]'); return row && !row.classList.contains('done'); }); if (left.length) addNote(left.join('\n')); m.querySelectorAll('[data-ul]').forEach((x) => x.classList.add('done')); }
      return;
    }
    if (b.dataset.r35 === 'name') { const nm = await UI.prompt('Character name', '', ''); if (nm) App.edit((c) => { c.name = nm; }); UI.closeModal(); }
    if (b.dataset.r35 === 'cls-name') { const nm = await UI.prompt('Class name', 'What is this class called?', ''); if (nm) App.edit((c) => { const k = c.d35.classes[i]; if (k) { k.name = nm; k.placeholder = false; } }); UI.closeModal(); }
    if (b.dataset.r35 === 'cls-pick') { UI.closeModal(); const e2 = await window.Sheet35.pickFromSRD('classes', 'Which class is it?', { icon: 'crown' }); if (e2) App.edit((c) => { const k = c.d35.classes[i]; if (k) { const n = D.classFromSRD(e2, k.level); n.side = k.side; c.d35.classes[i] = n; } }); }
    if (b.dataset.r35 === 'cls-doc') { UI.closeModal(); if (window.ClassDoc) window.ClassDoc.pick({ replace: i }); }
  });
};

/* ---------- the whole import, from a PDF file ---------- */
IM.fromPdf = async (data, bytes, onProg) => {
  const F = Object.assign({}, data.fields || {});
  const raw = bytes ? IM.rawFields(bytes) : {};
  const rawCount = Object.keys(raw).length;
  for (const [k, v] of Object.entries(raw)) F[k] = v;
  const res = IM.isSSA(F) ? await IM.buildSSA(F, data.pages, onProg) : await IM.buildOther(F, data.pages, onProg);
  res.report.fieldCount = Object.keys(F).length; res.report.rawCount = rawCount;
  // what the sheet said, line by line, so the report can show what didn't land anywhere
  const fieldLines = Object.entries(F).filter(([k, v]) => typeof v === 'string' && /[a-z]{3}/i.test(v) && v.trim().split(/\s+/).length >= 2 && !/^(data_|ssa|_)/i.test(k)).map(([k, v]) => v.trim());
  res.report.source = IM.isSSA(F) || Object.keys(F).length >= 10 ? fieldLines : (data.pages || []).map((pp) => pp.text || '').join('\n').split(/\n+/);
  try { res.report.unread = IM.unread(res.ch, res.report.source); } catch (e) { console.error('unread', e); res.report.unread = []; }
  return res;
};

/* lines of the sheet that didn't end up anywhere on the character. A line counts as placed when most of its
   meaningful words show up in the character (names, descriptions, items, notes), or it is a plain number line. */
const STOP = new Set('the and for with that this from your you are have has per each one two all any can not but its into when then than they them their also only more less such may must will gets get use uses used made make level levels bonus check checks save saves against round rounds day days time times feet ft'.split(' '));
const words = (t) => (String(t || '').toLowerCase().replace(/[’']/g, '').match(/[a-z]{3,}/g) || []).filter((w) => !STOP.has(w));
IM.unread = (ch, lines) => {
  const known = new Set();
  const take = (t) => { for (const w of words(t)) { known.add(w); if (w.length > 5) known.add(w.slice(0, 5)); } };
  const d = ch.d35 || {};
  take(ch.name); take(ch.subtitle); for (const f of ch.features || []) { take(f.name); take(f.desc); take((f.tags || []).join(' ')); }
  for (const it of ch.items || []) { take(it.name); take(it.desc || it.notes); }
  for (const s of ch.stats || []) take(s.name);
  if (d.race) { take(d.race.name); take((d.race.traits || []).join(' ')); }
  for (const c of d.classes || []) take(c.name);
  for (const v of Object.values(d.info || {})) take(v);
  for (const n of Array.isArray(ch.notes) ? ch.notes : [ch.notes]) take(n && (n.text || n.title) || n);
  for (const sp of (d.spells && Object.values(d.spells).flatMap((x) => (x && x.known) || [])) || []) take(sp.name || sp);
  const seen = new Set(), out = [];
  for (const raw of lines || []) {
    const line = String(raw || '').replace(/\s+/g, ' ').trim();
    if (line.length < 12 || seen.has(line.toLowerCase())) continue; seen.add(line.toLowerCase());
    const w = words(line); if (w.length < 3) continue; // labels, numbers and short bits
    if (/^[A-Z0-9 :/().,+\-–]+$/.test(line) && line.length < 60) continue; // form labels in capitals
    const hit = w.filter((x) => known.has(x) || (x.length > 5 && known.has(x.slice(0, 5)))).length;
    if (hit / w.length < 0.5) out.push(line);
  }
  return out.slice(0, 200);
};
})();
