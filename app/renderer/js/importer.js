/* PDF importer: read a character sheet PDF, map what it can, parse ability blocks, optionally ask the local AI, review, create. */
(function () {
'use strict';
const E = window.Engine, UI = window.UI;
const esc = UI.esc, icon = UI.icon, glyph = UI.glyph;
const I = (window.Importer = { st: { phase: 'idle', tab: 'overview' } });
const st = I.st;
const N = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const num = (v) => { const m = String(v ?? '').replace(/,/g, '').match(/^\s*([+-]?\d+(?:\.\d+)?)\s*$/); return m ? parseFloat(m[1]) : null; };
const ABIL = [['str', 'Strength', 'STR'], ['dex', 'Dexterity', 'DEX'], ['con', 'Constitution', 'CON'], ['int', 'Intelligence', 'INT'], ['wis', 'Wisdom', 'WIS'], ['cha', 'Charisma', 'CHA']];
const MOD = 'floor((@value-10)/2)';
const dmod = (v) => Math.floor((v - 10) / 2);

/* ---------- pdf.js ---------- */
let libP = null;
const PDF_SOURCES = [['vendor/pdfjs/pdf.min.js', 'vendor/pdfjs/pdf.worker.min.js']];
const loadScript = (src) => new Promise((res, rej) => { const el = document.createElement('script'); el.src = src; el.onload = res; el.onerror = () => { el.remove(); rej(new Error('blocked: ' + src)); }; document.head.appendChild(el); });
function loadPdfJs() {
  if (window.pdfjsLib && window.pdfjsWorker) return Promise.resolve(window.pdfjsLib);
  if (libP) return libP;
  libP = (async () => {
    for (const [lib, worker] of PDF_SOURCES) {
      try {
        if (!window.pdfjsLib) await loadScript(lib);
        // loading the worker as a normal script makes pdf.js parse on the page itself (no separate worker file needed)
        if (!window.pdfjsWorker) await loadScript(worker);
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = worker;
        return window.pdfjsLib;
      } catch (e) { /* try the next source */ }
    }
    libP = null;
    throw new Error('Could not load the PDF reader');
  })();
  return libP;
}
async function readPdf(buf, onProg) {
  const lib = await loadPdfJs();
  const pdf = await lib.getDocument({ data: buf, isEvalSupported: false }).promise;
  onProg(0.15, 'Reading form fields…');
  let fields = {};
  try {
    const fo = (await pdf.getFieldObjects()) || {};
    for (const [k, arr] of Object.entries(fo)) {
      for (const w of arr || []) {
        let v = w.value ?? w.defaultValue;
        if (v == null || v === '' || v === 'Off') continue;
        if (Array.isArray(v)) v = v.join(', ');
        fields[k] = String(v); break;
      }
    }
  } catch (e) { fields = {}; }
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    onProg(0.15 + (0.55 * i) / pdf.numPages, 'Reading page ' + i + ' of ' + pdf.numPages + '…');
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    pages.push({ n: i, text: itemsToText(tc.items), layout: classLayoutText(tc.items) });
  }
  return { pdf, fields, pages };
}
// Preserve table columns, including PDF.js space glyphs, for the class reader.
function classLayoutText(items) {
  const rows=[];
  for(const it of items) { if(!it.str || !it.str.trim() || !it.transform) continue;
    const x=it.transform[4], y=it.transform[5]; let r=rows.find(a=>Math.abs(a.y-y)<2);
    if(!r){r={y,items:[]};rows.push(r);} r.items.push({x,w:it.width||0,s:it.str.replace(/[\u00a0\u202f]/g,' ').trim()});
  }
  return rows.sort((a,b)=>b.y-a.y).map(r=>{let text='',end=null; for(const it of r.items.sort((a,b)=>a.x-b.x)){
    text+=(end===null?'':it.x-end>8?'  ':' ')+it.s;end=Math.max(end??-Infinity,it.x+it.w);
  } return text;}).join('\n');
}
function itemsToText(items) {
  let out = '', lastY = null, lastX = null;
  for (const it of items) {
    if (!('str' in it)) continue;
    const x = it.transform[4], y = it.transform[5];
    if (lastY !== null && (Math.abs(y - lastY) > 3 || x < lastX - 40)) out += '\n';
    else if (out && !out.endsWith(' ') && !out.endsWith('\n') && it.str && !it.str.startsWith(' ')) out += ' ';
    out += it.str;
    if (it.hasEOL) { out += '\n'; lastY = null; lastX = null; continue; }
    lastY = y; lastX = x + (it.width || 0);
  }
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
}
async function pageImages(pdf, max, from = 1) {
  const blobs = [];
  for (let i = Math.max(1, from); i <= Math.min(pdf.numPages, max); i++) {
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale: 1.6 });
    const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
    await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    blobs.push(await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.82)));
  }
  return blobs;
}

/* the AI's answers for several parts of one sheet → one answer: first name and level found, lists joined without repeats */
function mergeAiSheets(list) {
  const ok = list.filter((x) => x && typeof x === 'object');
  if (!ok.length) return null;
  const key = (x, ...ks) => String(ks.map((k) => (x && x[k]) || '').join('|')).toLowerCase().replace(/\s+/g, ' ').trim();
  const join = (field, ...ks) => { const seen = new Map(); for (const a of ok) for (const x of Array.isArray(a[field]) ? a[field] : []) { const k = key(x, ...ks); if (!k) continue; const had = seen.get(k); if (!had) seen.set(k, x); else if (field === 'abilities_text' || field === 'notes') { if (String(x.text || '').length > String(had.text || '').length) seen.set(k, x); } else if (field === 'pools' && Number(x.max) > Number(had.max)) seen.set(k, x); } return [...seen.values()]; };
  const first = (k) => { for (const a of ok) if (a[k] != null && a[k] !== '') return a[k]; return null; };
  const abil = {}; for (const a of ok) for (const [k, v] of Object.entries(a.abilities || {})) if (abil[k] == null && v != null && v !== '') abil[k] = v;
  return { name: first('name') || '', subtitle: first('subtitle') || '', level: first('level'), abilities: abil, info: join('info', 'k'), stats: join('stats', 'name', 'abbr'), pools: join('pools', 'name'), attacks: join('attacks', 'name'), abilities_text: join('abilities_text', 'title'), notes: join('notes', 'title') };
}

/* ---------- draft helpers ---------- */
function newDraft() { const c = E.blankCharacter(''); c.notes = []; return { ch: c, unknown: [], blocks: [], format: 'unknown', vars: new Set() }; }
function addStat(dr, o) { if (dr.ch.stats.some((s) => s.id === o.id)) return dr.ch.stats.find((s) => s.id === o.id); const s = E.blankStat(o); dr.ch.stats.push(s); if (!dr.ch.sections.includes(s.section)) dr.ch.sections.push(s.section); return s; }
function addPool(dr, o) { const ex = dr.ch.pools.find((p) => p.id === o.id); if (ex) { if (o.max && (num(ex.max) || 0) < (num(o.max) || 0)) { ex.max = String(o.max); ex.cur = o.cur ?? num(o.max); } return ex; } const p = E.blankPool(o); dr.ch.pools.push(p); return p; }
function addInfo(dr, k, v) { v = String(v ?? '').trim(); if (!v || /^n\/?a$/i.test(v)) return; if (dr.ch.info.some((x) => x.k === k)) return; dr.ch.info.push({ k, v }); }
function addNote(dr, title, text) { text = String(text ?? '').trim(); if (!text) return; dr.ch.notes.push({ id: E.uid('n'), title, text }); }
function formulaFromSheet(dr, raw) {
  // "209-E" → "209 - @E" (letters become variables the player can set later)
  const s = String(raw ?? '').trim(); if (!s) return '';
  if (/^[+-]?\d+$/.test(s)) return String(parseInt(s, 10));
  const out = s.replace(/×/g, '*').replace(/\b([A-Za-z])\b/g, (m, v) => { dr.vars.add(v); return '@' + v; });
  return E.formulaError(out) ? String(num(s) ?? 0) : out.replace(/([+-])/g, ' $1 ').replace(/\s+/g, ' ').trim();
}
function baseRules(dr, fivee) {
  const c = dr.ch;
  const d20 = window.Kits.list.find((k) => k.id === (fivee ? 'd5e' : 'd20')).data;
  for (const b of d20.bonusTypes || []) if (!c.bonusTypes.some((x) => x.id === b.id)) c.bonusTypes.push(E.clone(b));
  for (const a of d20.actionTypes || []) c.actionTypes.push(E.clone(a));
  for (const r of d20.refreshes || []) c.refreshes.push(E.clone(r));
}

/* ---------- format: SSA-X2 (3.5e) ---------- */
const SSA_SKILLS = { app: 'Appraise', balance: 'Balance', bluff: 'Bluff', climb: 'Climb', concen: 'Concentration', craft1: 'Craft', craft2: 'Craft', craft3: 'Craft', deciph: 'Decipher Script', dipl: 'Diplomacy', disable: 'Disable Device', disg: 'Disguise', escape: 'Escape Artist', forge: 'Forgery', gatherinfo: 'Gather Information', handleanim: 'Handle Animal', heal: 'Heal', hide: 'Hide', intim: 'Intimidate', jump: 'Jump', know1: 'Knowledge', know2: 'Knowledge', know3: 'Knowledge', know4: 'Knowledge', know5: 'Knowledge', listen: 'Listen', movesilent: 'Move Silently', openlock: 'Open Lock', perform1: 'Perform', perform2: 'Perform', perform3: 'Perform', prof1: 'Profession', prof2: 'Profession', ride: 'Ride', search: 'Search', sensemot: 'Sense Motive', soh: 'Sleight of Hand', spellcraft: 'Spellcraft', spot: 'Spot', survival: 'Survival', swim: 'Swim', tumble: 'Tumble', umd: 'Use Magic Device', userope: 'Use Rope', autohip: 'Autohypnosis', psicraft: 'Psicraft', upd: 'Use Psionic Device' };
const SKILL_KEY = { Appraise: 'int', Balance: 'dex', Bluff: 'cha', Climb: 'str', Concentration: 'con', Craft: 'int', 'Decipher Script': 'int', Diplomacy: 'cha', 'Disable Device': 'int', Disguise: 'cha', 'Escape Artist': 'dex', Forgery: 'int', 'Gather Information': 'cha', 'Handle Animal': 'cha', Heal: 'wis', Hide: 'dex', Intimidate: 'cha', Jump: 'str', Knowledge: 'int', Listen: 'wis', 'Move Silently': 'dex', 'Open Lock': 'dex', Perform: 'cha', Profession: 'wis', Ride: 'dex', Search: 'int', 'Sense Motive': 'wis', 'Sleight of Hand': 'dex', Spellcraft: 'int', Spot: 'wis', Survival: 'wis', Swim: 'str', Tumble: 'dex', 'Use Magic Device': 'cha', 'Use Rope': 'dex', Autohypnosis: 'wis', Psicraft: 'int', 'Use Psionic Device': 'cha',
  Acrobatics: 'dex', 'Animal Handling': 'wis', Arcana: 'int', Athletics: 'str', Deception: 'cha', History: 'int', Insight: 'wis', Intimidation: 'cha', Investigation: 'int', Medicine: 'wis', Nature: 'int', Perception: 'wis', Performance: 'cha', Persuasion: 'cha', Religion: 'int', Stealth: 'dex' };
function mapSSA(F, dr) {
  const c = dr.ch, g = (k) => F[k];
  dr.format = 'SSA-X2 (3.5e)';
  baseRules(dr, false);
  c.name = (g('char_name') || '').trim() || 'Imported hero';
  const lvl = num(g('char_lvl')) ?? num(g('class_lvl_1'));
  const cls = [1, 2, 3, 4].map((i) => g('class_' + i) ? (g('class_' + i).trim() + (g('class_lvl_' + i) ? ' ' + g('class_lvl_' + i).trim() : '')) : '').filter(Boolean).join(' / ');
  c.subtitle = [lvl ? 'Level ' + lvl : '', cls ? cls.replace(/\b([A-Z])([A-Z]+)\b/g, (m, a, b) => a + b.toLowerCase()) : ''].filter(Boolean).join(' · ');
  addInfo(dr, 'Race', g('info_race')); addInfo(dr, 'Class', cls); addInfo(dr, 'Alignment', g('info_alignment')); addInfo(dr, 'Deity', g('info_deity'));
  addInfo(dr, 'Size', g('info_sizecat')); addInfo(dr, 'Gender', g('info_gender')); addInfo(dr, 'Player', g('info_player'));
  const langs = Object.keys(F).filter((k) => /^lang_\d+$/.test(k)).sort().map((k) => F[k].trim()).filter(Boolean);
  if (langs.length) addInfo(dr, 'Languages', langs.join(', '));
  if (lvl != null) addStat(dr, { id: 'level', name: 'Level', base: lvl, section: 'Other' });
  const mods = {};
  for (const [id, name, abbr] of ABIL) {
    const v = num(g('ab_' + id)); if (v == null) continue;
    addStat(dr, { id, name, abbr, base: v, mod: MOD, tags: ['ability'], section: 'Abilities', display: 'score' });
    mods[id] = dmod(v);
  }
  const link = (total, keys) => { let b = total; const f = []; for (const k of keys) if (mods[k] != null) { b -= mods[k]; f.push('@' + k + '.mod'); } return { base: b, formula: f.join(' + ') }; };
  const wisAC = num(g('arm_mod_wis')) != null && num(g('arm_mod_wis')) > 0;
  const acKeys = ['dex'].concat(wisAC ? ['wis'] : []);
  const acT = num(g('arm_ac_shield')) ?? num(g('arm_ac_noshield'));
  if (acT != null) addStat(dr, Object.assign({ id: 'ac', name: 'Armor Class', abbr: 'AC', tags: ['defense'], section: 'Defense', pin: true }, link(acT, acKeys)));
  const touch = num(g('arm_ac_touch')); if (touch != null) addStat(dr, Object.assign({ id: 'touch', name: 'Touch AC', abbr: 'Touch', tags: ['defense'], section: 'Defense', pin: true }, link(touch, acKeys)));
  const ff = num(g('arm_ac_ff')); if (ff != null) addStat(dr, Object.assign({ id: 'ff', name: 'Flat-Footed AC', abbr: 'Flat', tags: ['defense'], section: 'Defense', pin: true }, link(ff, (/yes/i.test(g('arm_uncannydodge') || '') ? ['dex'] : []).concat(wisAC ? ['wis'] : []))));
  for (const [k, name, abbr, key] of [['fort', 'Fortitude', 'Fort', 'con'], ['ref', 'Reflex', 'Ref', 'dex'], ['will', 'Will', 'Will', 'wis']]) {
    const t = num(g('sav_' + k)); if (t == null) continue;
    const s = addStat(dr, Object.assign({ id: k, name, abbr, tags: ['save'], section: 'Saves', display: 'signed', pin: true }, link(t, [key])));
    if (g('sav_' + k + '_misc_breakdown')) s.desc = g('sav_' + k + '_misc_breakdown');
  }
  const init = num(g('cbt_init_tot')); if (init != null) addStat(dr, Object.assign({ id: 'init', name: 'Initiative', abbr: 'Init', section: 'Offense', display: 'signed', pin: true }, link(init, ['dex'])));
  const bab = num(g('cbt_bab_1')); if (bab != null) addStat(dr, { id: 'bab', name: 'Base Attack Bonus', abbr: 'BAB', base: bab, section: 'Offense', display: 'signed' });
  const atkStat = (key, id, name, abbr, ab) => { const t = num(g(key)); if (t != null) addStat(dr, Object.assign({ id, name, abbr, tags: ['attack'], section: 'Offense', display: 'signed', pin: id !== 'grapple' }, link(t, [ab]))); };
  atkStat('cbt_melee_tot_1', 'melee', 'Melee Attack', 'Melee', 'str');
  atkStat('cbt_finesse_tot_1', 'finesse', 'Finesse Attack', 'Finesse', 'dex');
  atkStat('cbt_range_tot_1', 'ranged', 'Ranged Attack', 'Ranged', 'dex');
  atkStat('cbt_grapple_tot_1', 'grapple', 'Grapple', 'Grapple', 'str');
  const spd = num(g('move_tot')) ?? num(g('move_walk_speed')); if (spd != null) addStat(dr, { id: 'speed', name: 'Speed', abbr: 'Speed', base: spd, section: 'Movement', display: 'ft', pin: true });
  const sr = num(g('sav_spellresist')); if (sr != null) addStat(dr, { id: 'sr', name: 'Spell Resistance', abbr: 'SR', base: sr, section: 'Defense', pin: true });
  // DR / resistances / conditions
  const drer = [1, 2, 3, 4, 5, 6].map((i) => g('hp_drer_' + i)).filter(Boolean);
  for (const t of drer) {
    let m;
    if ((m = /^\s*DR\s+(\d+)\s*(\/\s*\S+)?/i.exec(t))) addStat(dr, { id: 'dr', name: 'Damage Reduction', abbr: 'DR', base: +m[1], suffix: (m[2] || '/—').replace(/\s/g, '').replace('/-', '/—'), section: 'Defense', pin: true });
    else if ((m = /fast\s*heal(?:ing)?\s*(\d+)/i.exec(t))) dr.fastHeal = +m[1];
    else if ((m = /regen(?:eration)?\s*(\d+)/i.exec(t))) dr.regen = +m[1];
    else if ((m = /(?:all\s+)?res(?:ist(?:ance)?)?\s*(\d+)/i.exec(t))) addStat(dr, { id: 'resist', name: 'Energy Resistance', abbr: 'Resist', base: +m[1], section: 'Defense', pin: true, desc: t });
    else addInfo(dr, 'Defense note', t);
  }
  const conds = [1, 2, 3, 4, 5, 6].map((i) => g('hp_cond_' + i)).filter(Boolean);
  if (conds.length) addInfo(dr, 'Immunities & conditions', conds.join(' · '));
  // hit points: link to Con so Con buffs change max HP
  const hp = num(g('hp'));
  if (hp != null) {
    const max = lvl != null && mods.con != null ? (hp - lvl * mods.con) + ' + @level*@con.mod' : String(hp);
    const cur = num(g('hp_current'));
    addPool(dr, { id: 'hp', name: 'Hit Points', abbr: 'HP', kind: 'health', max, cur: cur ?? hp, color: '#c0392b', refresh: { rest: '@level' } });
  }
  // skills
  for (const [k, name] of Object.entries(SSA_SKILLS)) {
    const t = num(g('sk_' + k + '_tot')); if (t == null) continue;
    const type = g('sk_' + k + '_type'); const nm = name + (type ? ' (' + type.trim() + ')' : '');
    const key = (g('sk_' + k + '_keyab') || SKILL_KEY[name] || '').toLowerCase();
    const id = 'sk_' + k;
    addStat(dr, Object.assign({ id, name: nm, tags: ['skill'], section: 'Skills', display: 'signed', desc: g('sk_' + k + '_ranks') ? 'Ranks: ' + g('sk_' + k + '_ranks') : '' }, mods[key] != null ? link(t, [key]) : { base: t }));
  }
  // weapons
  for (let i = 1; i <= 12; i++) {
    const nm = g('weap_' + i); if (!nm) continue;
    const atts = [1, 2, 3, 4, 5, 6].map((j) => g('weap_att' + j + '_' + i)).filter((x) => x && /[+-]?\d+/.test(String(x)));
    if (!atts.length) continue;
    const n0 = num(String(atts[0]).match(/[+-]?\d+/)[0]), n1 = atts[1] ? num(String(atts[1]).match(/[+-]?\d+/)[0]) : null;
    const dmg = g('weap_dmg_' + i) || '';
    const dm = /^\s*(\d+d\d+)\s*(.*)$/i.exec(dmg);
    const tags = /bow|crossbow|sling|javelin|dart|shuriken|gun|thrown|ranged/i.test(nm + ' ' + (g('weap_type_' + i) || '')) ? ['ranged'] : ['melee'];
    dr.ch.attacks.push(E.blankAttack({ id: 'atk' + i, name: nm.trim(), icon: tags[0] === 'ranged' ? 'bow-arrow' : /staff|bo\b|quarterstaff/i.test(nm) ? 'bo' : /unarmed|fist|strike/i.test(nm) ? 'punch' : 'broadsword', tags, hit: formulaFromSheet(dr, atts[0]), iter: n1 != null ? String(n0 - n1) : '5', count: String(atts.length), dice: dm ? [{ d: dm[1], type: '' }] : [], flat: dm ? formulaFromSheet(dr, dm[2].replace(/^\+/, '')) || '0' : '0', crit: (g('weap_crit_' + i) || '').replace(/x/i, '/×').replace(/\/\//, '/'), reach: g('weap_range_' + i) || '' }));
  }
  // feats, proficiencies, gear
  const feats = Object.keys(F).filter((k) => /^feats?_\d+$/.test(k)).sort().map((k) => F[k].trim()).filter(Boolean);
  for (const f of feats) {
    if (/not owned|future/i.test(f)) continue;
    for (const part of f.replace(/^NEW \d+:\s*/i, '').split(/\s+\/\s+/)) { const nm = part.replace(/\(recorded class\)/i, '').trim(); dr.ch.features.push(E.blankFeature({ name: nm.charAt(0).toUpperCase() + nm.slice(1), kind: 'feat', cat: 'Feats', mode: 'passive', icon: 'upgrade', desc: 'From your sheet’s feat list: ' + f })); }
  }
  const profs = Object.keys(F).filter((k) => /^prof_\d+$/.test(k)).sort().map((k) => F[k].trim()).filter(Boolean);
  if (profs.length) addInfo(dr, 'Proficiencies', profs.join(', '));
  const gear = [['arm_arm', 'Armor / robe'], ['arm_shield', 'Shield'], ['worn_head', 'Head'], ['worn_face', 'Face'], ['worn_neck', 'Neck'], ['worn_torso', 'Torso'], ['worn_body', 'Body'], ['worn_waist', 'Waist'], ['worn_shoulders', 'Shoulders'], ['worn_arms', 'Arms'], ['worn_hands', 'Hands'], ['worn_fingerleft', 'Ring (left)'], ['worn_fingerright', 'Ring (right)'], ['worn_feet', 'Feet']];
  for (const [k, slot] of gear) if (g(k)) dr.gear = (dr.gear || []).concat([{ name: g(k).trim(), slot }]);
  for (let i = 1; i <= 40; i++) { const it = g('ce_item_' + (i < 10 ? '0' + i : i)); if (it) dr.gear = (dr.gear || []).concat([{ name: it.trim(), slot: 'Carried' + (g('ce_quant_' + (i < 10 ? '0' + i : i)) ? ' ×' + g('ce_quant_' + (i < 10 ? '0' + i : i)) : '') }]); }
  if (g('wealth_net')) addInfo(dr, 'Wealth', Number(num(g('wealth_net')) || 0).toLocaleString('en-US') + ' gp');
  // notes and long text blocks
  addNote(dr, 'Quick reference', g('key_notes'));
  addNote(dr, 'Background', g('notes_background'));
  addNote(dr, 'Notes', g('notes_notes'));
  for (const k of Object.keys(F).sort()) if (/^notes_chardesc_\d+$/.test(k)) addNote(dr, 'Character details', F[k]);
  for (const k of Object.keys(F).sort()) if (/^notes_notes_ins\d+$/.test(k)) addNote(dr, 'History', F[k]);
  const blockKeys = Object.keys(F).filter((k) => /^(SAD|SAD\d*_ins|notes_itemdetails\d*(_ins)?)_?\d*$/i.test(k) || /^SAD/i.test(k)).filter((k) => !/^font_/i.test(k) && F[k].length > 40).sort();
  for (const k of blockKeys) dr.blocks.push({ src: k, text: F[k] });
  // remember other fields with values we did not use
  const used = new Set(Object.keys(F).filter((k) => /^(ab_|sav_|arm_|cbt_|sk_|weap_|hp|char_|class_|info_|lang_|feats?_|prof_|worn_|ce_|wealth_|notes|key_notes|SAD|move_|cc_|mod_|font_|data_|pagevis|date_|exp_|weight_)/i.test(k)));
  for (const [k, v] of Object.entries(F)) if (!used.has(k) && num(v) != null) dr.unknown.push({ k, v });
}

/* ---------- format: fuzzy (WotC 3.5, 5e, D&D Beyond, anything with fields) ---------- */
const SYN = {
  name: ['charactername', 'charname', 'name', 'character'], level: ['level', 'charlevel', 'characterlevel', 'lvl', 'ecl', 'totallevel'],
  race: ['race', 'species', 'race2'], class: ['classlevel', 'class', 'classes', 'classandlevel', 'classlevel2'], alignment: ['alignment'], deity: ['deity', 'god'], background: ['background'], player: ['playername', 'player'],
  str: ['str', 'strength', 'strscore', 'strengthscore', 'abilitystr', 'strtotal'], dex: ['dex', 'dexterity', 'dexscore', 'dexterityscore', 'abilitydex', 'dextotal'], con: ['con', 'constitution', 'conscore', 'constitutionscore', 'abilitycon', 'contotal'],
  int: ['int', 'intelligence', 'intscore', 'intelligencescore', 'abilityint', 'inttotal'], wis: ['wis', 'wisdom', 'wisscore', 'wisdomscore', 'abilitywis', 'wistotal'], cha: ['cha', 'charisma', 'chascore', 'charismascore', 'abilitycha', 'chatotal'],
  hp: ['hpmax', 'maxhp', 'hp', 'hitpoints', 'hptotal', 'totalhp', 'hitpointsmax', 'maxhitpoints', 'hpmaximum'], hpcur: ['hpcurrent', 'currenthp', 'curhp', 'hpcur', 'currenthitpoints', 'hitpointscurrent'], hptemp: ['hptemp', 'temphp', 'temporaryhp', 'temporaryhitpoints'],
  ac: ['ac', 'armorclass', 'actotal', 'totalac', 'armourclass'], touch: ['touchac', 'actouch', 'touch'], ff: ['flatfooted', 'acflatfooted', 'ffac', 'flatfootedac', 'acff'],
  fort: ['fort', 'fortitude', 'fortsave', 'fortitudesave', 'forttotal', 'savefort', 'fortitudetotal'], ref: ['ref', 'reflex', 'refsave', 'reflexsave', 'reftotal', 'saveref', 'reflextotal'], will: ['will', 'willsave', 'willtotal', 'savewill'],
  init: ['init', 'initiative', 'inittotal', 'initiativemod', 'initiativetotal'], bab: ['bab', 'baseattack', 'baseattackbonus'], speed: ['speed', 'basespeed', 'landspeed', 'movement', 'speedtotal'],
  prof: ['profbonus', 'proficiencybonus', 'proficiency'], sr: ['spellresistance', 'sr'], grapple: ['grapple', 'grappletotal'], melee: ['melee', 'meleeattack', 'meleetotal'], ranged: ['ranged', 'rangedattack', 'rangedtotal'],
  spelldc: ['spellsavedc', 'spellsavedc2', 'spelldc'], spellatk: ['spellatkbonus', 'spellatkbonus2', 'spellattackbonus'], passive: ['passive', 'passiveperception', 'passivewisdomperception'],
};
const SKILL5 = ['Acrobatics', 'Animal Handling', 'Arcana', 'Athletics', 'Deception', 'History', 'Insight', 'Intimidation', 'Investigation', 'Medicine', 'Nature', 'Perception', 'Performance', 'Persuasion', 'Religion', 'Sleight of Hand', 'Stealth', 'Survival'];
function mapFuzzy(F, dr) {
  const c = dr.ch;
  const byN = {}; for (const [k, v] of Object.entries(F)) { const n = N(k); if (!(n in byN)) byN[n] = { k, v }; }
  const used = new Set();
  const pick = (key) => { for (const s of SYN[key] || [key]) if (byN[s]) { used.add(byN[s].k); return byN[s].v; } return null; };
  const five = !!(byN.profbonus || byN.ststrength || byN.dexmod || byN.deathsavesuccess || byN.hdtotal || byN.featuresandtraits || byN.featurestraits);
  dr.format = five ? '5e sheet' : Object.keys(F).length ? 'Fillable sheet' : 'Unknown';
  baseRules(dr, five);
  c.name = String(pick('name') || '').trim() || 'Imported hero';
  const clsRaw = pick('class');
  let lvl = num(pick('level'));
  if (lvl == null && clsRaw) { const m = String(clsRaw).match(/(\d+)/g); if (m) lvl = m.map(Number).reduce((a, b) => a + b, 0); }
  c.subtitle = [lvl ? 'Level ' + lvl : '', clsRaw && isNaN(Number(clsRaw)) ? String(clsRaw).trim() : ''].filter(Boolean).join(' · ');
  for (const [k, l] of [['race', 'Race'], ['class', 'Class'], ['alignment', 'Alignment'], ['deity', 'Deity'], ['background', 'Background'], ['player', 'Player']]) { const v = pick(k); if (v && isNaN(Number(v))) addInfo(dr, l, v); }
  if (lvl != null) addStat(dr, { id: 'level', name: 'Level', base: lvl, section: 'Other' });
  const mods = {};
  for (const [id, name, abbr] of ABIL) {
    const v = num(pick(id)); if (v == null) continue;
    addStat(dr, { id, name, abbr, base: v, mod: MOD, tags: ['ability'], section: 'Abilities', display: 'score' }); mods[id] = dmod(v);
    for (const s of [id + 'mod', N(name) + 'mod', id + 'modifier']) if (byN[s]) used.add(byN[s].k);
  }
  const link = (total, keys) => { let b = total; const f = []; for (const k of keys) if (mods[k] != null) { b -= mods[k]; f.push('@' + k + '.mod'); } return { base: b, formula: f.join(' + ') }; };
  const profV = num(pick('prof')); if (profV != null) addStat(dr, { id: 'prof', name: 'Proficiency Bonus', abbr: 'Prof', base: profV, section: 'Other', display: 'signed', pin: true });
  const acT = num(pick('ac')); if (acT != null) addStat(dr, { id: 'ac', name: 'Armor Class', abbr: 'AC', base: acT, tags: ['defense'], section: 'Defense', pin: true });
  const touch = num(pick('touch')); if (touch != null) addStat(dr, { id: 'touch', name: 'Touch AC', abbr: 'Touch', base: touch, tags: ['defense'], section: 'Defense', pin: true });
  const ffv = num(pick('ff')); if (ffv != null) addStat(dr, { id: 'ff', name: 'Flat-Footed AC', abbr: 'Flat', base: ffv, tags: ['defense'], section: 'Defense', pin: true });
  for (const [k, name, abbr, key] of [['fort', 'Fortitude', 'Fort', 'con'], ['ref', 'Reflex', 'Ref', 'dex'], ['will', 'Will', 'Will', 'wis']]) { const t = num(pick(k)); if (t != null) addStat(dr, Object.assign({ id: k, name, abbr, tags: ['save'], section: 'Saves', display: 'signed', pin: true }, link(t, [key]))); }
  if (five) for (const [id, name] of ABIL) { const v = byN['st' + N(name)]; if (v && num(v.v) != null) { used.add(v.k); addStat(dr, Object.assign({ id: 'save_' + id, name: id.toUpperCase() + ' save', abbr: id.toUpperCase(), tags: ['save'], section: 'Saves', display: 'signed' }, link(num(v.v), [id]))); } }
  const init = num(pick('init')); if (init != null) addStat(dr, Object.assign({ id: 'init', name: 'Initiative', abbr: 'Init', section: 'Offense', display: 'signed', pin: true }, link(init, ['dex'])));
  const bab = num(pick('bab')); if (bab != null) addStat(dr, { id: 'bab', name: 'Base Attack Bonus', abbr: 'BAB', base: bab, section: 'Offense', display: 'signed' });
  for (const [k, name, abbr, ab] of [['melee', 'Melee Attack', 'Melee', 'str'], ['ranged', 'Ranged Attack', 'Ranged', 'dex'], ['grapple', 'Grapple', 'Grapple', 'str']]) { const t = num(pick(k)); if (t != null) addStat(dr, Object.assign({ id: k, name, abbr, tags: ['attack'], section: 'Offense', display: 'signed', pin: true }, link(t, [ab]))); }
  const spd = num(String(pick('speed') || '').replace(/[^\d.]/g, '')); if (spd) addStat(dr, { id: 'speed', name: 'Speed', abbr: 'Speed', base: spd, section: 'Movement', display: 'ft', pin: true });
  const srv = num(pick('sr')); if (srv != null) addStat(dr, { id: 'sr', name: 'Spell Resistance', abbr: 'SR', base: srv, section: 'Defense', pin: true });
  const dc = num(pick('spelldc')); if (dc != null) addStat(dr, { id: 'spelldc', name: 'Spell Save DC', abbr: 'DC', base: dc, section: 'Offense', pin: true });
  const sa = num(pick('spellatk')); if (sa != null) addStat(dr, { id: 'spellatk', name: 'Spell Attack', abbr: 'Spell', base: sa, tags: ['attack'], section: 'Offense', display: 'signed' });
  for (const s of SKILL5) { const e = byN[N(s)] || byN[N(s.split(' ')[0])]; if (!e || num(e.v) == null) continue; used.add(e.k); const key = SKILL_KEY[s]; addStat(dr, Object.assign({ id: 's5_' + E.slug(s), name: s, tags: ['skill'], section: 'Skills', display: 'signed' }, link(num(e.v), [key]))); }
  const pas = num(pick('passive')); if (pas != null) addStat(dr, { id: 'passive', name: 'Passive Perception', abbr: 'Passive', base: pas, section: 'Skills', pin: true });
  const hp = num(pick('hp'));
  if (hp != null) { const cur = num(pick('hpcur')); addPool(dr, { id: 'hp', name: 'Hit Points', abbr: 'HP', kind: 'health', max: lvl != null && mods.con != null && !five ? (hp - lvl * mods.con) + ' + @level*@con.mod' : String(hp), cur: cur ?? hp, temp: num(pick('hptemp')) || 0, color: '#c0392b', refresh: five ? { long: 'full' } : { rest: '@level' } }); }
  // 5e weapons
  for (const [nk, ak, dk] of [['wpnname', 'wpn1atkbonus', 'wpn1damage'], ['wpnname2', 'wpn2atkbonus', 'wpn2damage'], ['wpnname3', 'wpn3atkbonus', 'wpn3damage']]) {
    const n = byN[nk], a = byN[ak], d = byN[dk]; if (!n || !n.v.trim()) continue;
    [n, a, d].forEach((x) => x && used.add(x.k));
    const dm = d ? /(\d+d\d+)\s*([+-]\s*\d+)?\s*(.*)$/i.exec(d.v) : null;
    c.attacks.push(E.blankAttack({ id: 'w' + c.attacks.length, name: n.v.trim(), icon: /bow|crossbow|sling|dart|javelin/i.test(n.v) ? 'bow-arrow' : 'broadsword', tags: [/bow|crossbow|sling|dart/i.test(n.v) ? 'ranged' : 'melee'], hit: String(num(String(a ? a.v : '0').replace(/[^0-9+-]/g, '')) ?? 0), count: '1', iter: '0', dice: dm ? [{ d: dm[1], type: (dm[3] || '').trim() }] : [], flat: dm && dm[2] ? String(num(dm[2].replace(/\s/g, ''))) : '0', crit: '20/×2' }));
  }
  // 5e spell slots
  for (let L = 1; L <= 9; L++) { const t = byN['slotstotal' + (18 + L)]; if (t && num(t.v)) { used.add(t.k); const r = byN['slotsremaining' + (18 + L)]; addPool(dr, { id: 'slot' + L, name: 'Level ' + L + ' slots', abbr: 'L' + L, max: String(num(t.v)), cur: r && num(r.v) != null ? num(r.v) : num(t.v), color: '#6c5ce7', display: 'pips', refresh: { long: 'full' } }); } }
  // long text → notes or ability blocks
  for (const [k, v] of Object.entries(F)) {
    if (used.has(k) || String(v).length < 3) continue;
    const n = N(k);
    if (/featuresandtraits|featurestraits|features|traits|attacksspellcasting|specialabilities|classfeatures|feats|abilities|racialtraits/.test(n) && String(v).length > 20) { dr.blocks.push({ src: k, text: v }); used.add(k); }
    else if (/personality|ideals|bonds|flaws|backstory|background|notes|allies|appearance|treasure|equipment|proficiencieslang|languages/.test(n) && String(v).length > 2) { addNote(dr, k.replace(/([a-z])([A-Z])/g, '$1 $2').trim(), v); used.add(k); }
  }
  for (const [k, v] of Object.entries(F)) if (!used.has(k) && num(v) != null && !/mod$|^check|^box/i.test(k)) dr.unknown.push({ k, v });
}

/* ---------- free text: pools, passives, ability blocks ---------- */
const POOL_WORDS = [[/\bki(?: points?)?\b/i, 'ki', 'Ki', '#2e86de'], [/\bmythic power\b/i, 'mythic', 'Mythic Power', '#e0a92e'], [/\bpower points?\b/i, 'pp', 'Power Points', '#8e44ad'], [/\binspiration(?: points?)?\b/i, 'inspiration', 'Inspiration', '#f1c40f'], [/\bsword coins?\b/i, 'coins', 'Sword Coins', '#c0a060'], [/\bgrit\b/i, 'grit', 'Grit', '#a0522d'], [/\bpanache\b/i, 'panache', 'Panache', '#e84393'], [/\bmana\b/i, 'mana', 'Mana', '#3a7bd5'], [/\bsorcery points?\b/i, 'sorcery', 'Sorcery Points', '#9b59b6'], [/\bchakra\b/i, 'chakra', 'Chakra', '#1abc9c']];
function poolFor(word) { for (const [re, id, name, color] of POOL_WORDS) if (re.test(word)) return { id, name, color }; return null; }
function detectPools(dr, text) {
  const rid = (dr.ch.refreshes.find((r) => r.endTemp) || { id: 'rest' }).id;
  const dawn = (dr.ch.refreshes.find((r) => /dawn|day/i.test(r.name + r.id)) || { id: rid }).id;
  for (const [re, id, name, color] of POOL_WORDS) {
    const src = re.source.replace(/\\b/g, '');
    const m1 = new RegExp('(?:^|[|\\n;,])\\s*' + src + '[:\\s]+(\\d+)\\b(?!\\s*(?:ki|rounds?|ft|d\\d))', 'i').exec(text) || new RegExp('\\b(\\d+)\\s+' + src + '\\b(?!\\s*(?:cost|per))', 'i').exec(text);
    const m2 = new RegExp(src + '\\s+(\\d+)\\s*/\\s*day', 'i').exec(text);
    if (m2) addPool(dr, { id, name, abbr: name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 3) === 'KI' ? 'Ki' : name, max: m2[1], cur: +m2[1], color, display: +m2[1] <= 12 ? 'pips' : 'bar', refresh: { [dawn]: 'full' } });
    else if (m1 && +m1[1] > 0 && +m1[1] < 100000) addPool(dr, { id, name, abbr: id === 'ki' ? 'Ki' : name.length > 8 ? name.split(' ')[0] : name, max: m1[1], cur: +m1[1], color, display: +m1[1] <= 12 ? 'pips' : 'bar', refresh: id === 'ki' || id === 'pp' || id === 'mana' || id === 'chakra' || id === 'sorcery' ? { [rid]: 'full' } : {} });
  }
}
const ACTION_WORDS = [[/\bfull[- ]?round\b/i, 'fullround'], [/\bimmediate\b/i, 'immediate'], [/\bswift\b/i, 'swift'], [/\bbonus action\b/i, 'bonus'], [/\breaction\b/i, 'reaction'], [/\bstandard\b/i, 'standard'], [/\bmove(?:ment)? action\b|^move\b|\|\s*move\s*\|/i, 'move'], [/\bfree action\b|^free\b/i, 'free']];
const BT_WORDS = ['enhancement', 'dodge', 'deflection', 'insight', 'sacred', 'profane', 'luck', 'morale', 'competence', 'natural armor', 'size', 'resistance', 'circumstance', 'alchemical', 'armor', 'shield', 'racial', 'divine', 'inherent'];
const STAT_WORDS = { str: /^(str|strength)$/i, dex: /^(dex|dexterity)$/i, con: /^(con|constitution)$/i, int: /^(int|intelligence)$/i, wis: /^(wis|wisdom)$/i, cha: /^(cha|charisma)$/i };
function isTitle(line) {
  const l = line.trim(); if (l.length < 3 || l.length > 64) return false;
  if (/\||\(\+\d|\b\d+ OF \d+\b|^[A-Z]{2,4} \d+|GRANDMASTER RECORD|^OHGONG\b/.test(l)) return false;
  const letters = l.replace(/[^A-Za-z]/g, ''); if (letters.length < 3) return false;
  const up = letters.replace(/[^A-Z]/g, '').length;
  return up / letters.length >= 0.85 && !/[.;]$/.test(l) && !/^\d/.test(l);
}
function splitBlocks(text) {
  const lines = String(text).replace(/\r/g, '').split('\n').map((s) => s.trim());
  const blocks = []; let cur = null;
  for (const l of lines) {
    if (!l) { if (cur) cur.body.push(''); continue; }
    if (isTitle(l)) { if (cur && !cur.body.join('').trim() && blocks.length && cur.title.length < 30) { cur.title += ' ' + l; continue; } cur = { title: l, body: [] }; blocks.push(cur); }
    else if (cur) cur.body.push(l);
  }
  return blocks.map((b) => ({ title: b.title, text: b.body.join('\n').replace(/\n{3,}/g, '\n\n').trim() })).filter((b) => b.text.length > 0);
}
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Of|The|And|To|In|On|A|An|Vs)\b/g, (w, x, i) => (i ? w.toLowerCase() : w)).replace(/\b(Iv|Iii|Ii|Vi|Vii|Viii|Ix)\b/g, (w) => w.toUpperCase());
const ICON_RULES = [
  [/colossus|giant|titan/, ['gorilla', 'strong', 'muscle-up']], [/\bape\b|monkey/, ['monkey', 'gorilla']],
  [/stance/, ['ninja-heroic-stance', 'body-balance', 'dodging', 'meditation']], [/pillar|column/, ['ionic-column', 'ancient-columns', 'djed-pillar', 'stone-tower']],
  [/burial|bury/, ['mountain-cave', 'stone-block']], [/split|fissure|fault/, ['earth-crack', 'quake-stomp']], [/mountain|earth|stone|quake|rock/, ['mountains', 'quake-stomp', 'stone-sphere', 'rock', 'stone-wall', 'crystal-cluster']],
  [/staff|ruyi|\brod\b/, ['bo', 'crescent-staff', 'wizard-staff']], [/sweep|spin|whirl/, ['spinning-sword', 'whirlwind', 'tornado']],
  [/pierc|thrust|spear|lance/, ['piercing-sword', 'sun-spear', 'thrown-spear', 'spear-hook']], [/smash|crush|slam|blow|breaker|break/, ['hammer-drop', 'anvil-impact', 'punch-blast', 'flat-hammer', 'thor-hammer']],
  [/double|clone|copy/, ['two-shadows', 'doubled', 'shadow-follower']], [/mirror|substitut|hair/, ['mirror-mirror', 'hair-strands', 'shadow-grasp']], [/swap|exchange/, ['swap-bag', 'teleport', 'portal']],
  [/intercept|body shield|guard/, ['shield-bash', 'checked-shield', 'shield-reflect']], [/dodge|evasion|evade/, ['dodge', 'dodging', 'wingfoot']],
  [/cloud|sky|air|fly|road|step/, ['fluffy-cloud', 'wingfoot', 'footsteps', 'sun-cloud']], [/heaven|divine|celestial/, ['sun', 'sunbeams', 'heraldic-sun', 'holy-symbol', 'angel-wings']],
  [/moon|eclipse|dark|shadow/, ['eclipse', 'moon', 'evil-moon']], [/form|ascension|transform|awaken/, ['aura', 'beams-aura', 'glowing-hands', 'star-swirl']],
  [/gourd|potion|drink|brew/, ['round-bottom-flask', 'health-potion', 'beer-stein']], [/heal|mend|recovery|regenerat/, ['healing', 'health-increase', 'regeneration', 'heart-plus']],
  [/death|fall|refuse|undying/, ['death-skull', 'crowned-skull', 'skull-crack']], [/time stop|time|hourglass/, ['hourglass', 'sands-of-time', 'stopwatch']],
  [/rebellion|defiance|freedom|chain/, ['breaking-chain', 'crossed-chains']], [/fire|flame|burn/, ['fire', 'flame', 'fireball']], [/ice|frost|cold/, ['ice-bolt', 'snowflake-1', 'frozen-orb']],
  [/lightning|thunder|storm|shakes/, ['lightning-arc', 'lightning-storm', 'lightning-trio', 'bolt-drop']], [/resilien|protect|ward|barrier/, ['magic-shield', 'energy-shield', 'barrier', 'bubble-field']],
  [/rampage|strikes|flurry|thousand/, ['punch-blast', 'fist', 'spiky-explosion']], [/fist|unarmed|punch|stun/, ['punch', 'fist', 'mailed-fist']], [/kick/, ['high-kick', 'boot-kick']],
  [/speed|run|sprint|haste|movement/, ['sprint', 'run', 'wingfoot']], [/power attack/, ['hammer-drop']], [/rage|fury/, ['gorilla']], [/aim|precision|focus/, ['bullseye', 'target-arrows', 'eye-target']],
  [/ring/, ['ring']], [/robe|cloak|armor|armour/, ['cloak', 'cape', 'armor-vest']], [/circlet|crown|head/, ['crown', 'laurel-crown']], [/fur|golden/, ['laurel-crown', 'star-medal']],
  [/golem|construct/, ['stone-tower', 'strong']], [/favor|record|note|reference|reminder|limit|training|point/, ['scroll-unfurled', 'open-book', 'tied-scroll', 'quill-ink']],
  [/crescent/, ['crescent-staff', 'moon-claws']], [/slam|impact|crater/, ['meteor-impact', 'anvil-impact']], [/launch|throw/, ['thrown-spear', 'falling']],
];
const FALLBACK_ICONS = ['magic-swirl', 'star-swirl', 'sparkles', 'aura', 'rune-stone', 'crystal-ball', 'spiral-shell', 'swirl-ring', 'explosion-rays', 'bright-explosion'];
function iconCandidates(name, text) {
  const n = name.toLowerCase(), t = (name + ' ' + text.slice(0, 300)).toLowerCase(), out = [];
  for (const [re, ics] of ICON_RULES) if (re.test(n)) out.push(...ics);
  for (const [re, ics] of ICON_RULES) if (re.test(t)) out.push(...ics);
  return out.concat(FALLBACK_ICONS).filter((x) => UI.hasIcon(x));
}
function guessIcon(name, text) { return iconCandidates(name, text)[0] || 'magic-swirl'; }
function diversifyIcons(feats) {
  const used = new Map();
  for (const f of feats) {
    if (f.kind === 'feat' || f.cat === 'Reference') continue;
    const c = iconCandidates(f.name, f.desc || '');
    const pick = c.find((x) => !used.has(UI.resolveIcon(x))) || c[0] || f.icon;
    f.icon = pick; used.set(UI.resolveIcon(pick), (used.get(UI.resolveIcon(pick)) || 0) + 1);
  }
}
function statByWord(dr, w) {
  w = w.trim().toLowerCase();
  for (const [id, re] of Object.entries(STAT_WORDS)) if (re.test(w)) return id;
  if (/^(ac|armor class|armour class)$/.test(w)) return 'ac';
  if (/^(saves?|saving throws?|all saves)$/.test(w)) return '#save';
  if (/^(attacks?|attack rolls?|melee attacks?|to hit)$/.test(w)) return 'hit:*';
  if (/^(speed|land speed|movement)$/.test(w)) return 'speed';
  if (/^(init|initiative)$/.test(w)) return 'init';
  if (/^(fort|fortitude)$/.test(w)) return 'fort';
  if (/^(ref|reflex)$/.test(w)) return 'ref';
  if (/^will$/.test(w)) return 'will';
  if (/^(reach)$/.test(w)) return 'reach';
  const s = dr.ch.stats.find((x) => x.name.toLowerCase() === w || (x.abbr || '').toLowerCase() === w);
  return s ? s.id : null;
}
function parseMods(dr, text, ongoing) {
  const mods = []; const t = text.replace(/−/g, '-');
  const push = (target, v, bt, extra) => { if (!target) return; if (target === 'reach' && !dr.ch.stats.some((s) => s.id === 'reach')) addStat(dr, { id: 'reach', name: 'Reach', abbr: 'Reach', base: 5, section: 'Movement', display: 'ft', desc: 'Added by the importer because an ability changes reach. Set your real base reach.' }); mods.push(Object.assign({ t: target, v: String(v), bt: bt || 'untyped', op: 'add' }, extra || {})); if (target === 'ac') { if (dr.ch.stats.some((s) => s.id === 'touch') && !/natural|armor$|shield/.test(bt || '')) mods.push(Object.assign({ t: 'touch', v: String(v), bt: bt || 'untyped', op: 'add' }, extra || {})); } if (target === 'hit:*' && dr.ch.stats.some((s) => (s.tags || []).includes('attack'))) mods.push({ t: '#attack', v: String(v), bt: bt || 'untyped', op: 'add' }); };
  const btRe = '(' + BT_WORDS.join('|') + ')';
  let m;
  const reA = new RegExp('\\+(\\d+)\\s+((?:str|dex|con|int|wis|cha)(?:\\s*/\\s*(?:str|dex|con|int|wis|cha))*)\\b(?:\\s+' + btRe + ')?', 'gi');
  while ((m = reA.exec(t))) for (const a of m[2].split('/')) push(statByWord(dr, a), m[1], bt(m[3]));
  const reB = new RegExp('\\+(\\d+)\\s+' + btRe + '\\s+(ac|armor class|saves?|saving throws|attacks?|attack rolls|initiative|reflex|fortitude|will)\\b', 'gi');
  while ((m = reB.exec(t))) push(statByWord(dr, m[3]), m[1], bt(m[2]));
  const reN = /\+(\d+)\s+natural armor\b/gi;
  while ((m = reN.exec(t))) push('ac', m[1], 'natural');
  const reC = /\+(\d+)\s+(?:to\s+)?(?:all\s+)?(ac|saves|saving throws|attacks|attack rolls|melee attack rolls|initiative)\b(?!\s+(?:vs|against))/gi;
  while ((m = reC.exec(t))) { const tg = statByWord(dr, m[2].replace(/^melee /, '')); if (!mods.some((x) => x.t === tg && x.v === m[1])) push(tg, m[1]); }
  const reD = /\+(\d+)[- ]?ft\.?\s+(?:land\s+)?(speed|reach)/gi;
  while ((m = reD.exec(t))) push(m[2].toLowerCase() === 'reach' ? 'reach' : 'speed', m[1], m[2].toLowerCase() === 'speed' ? 'enhancement' : 'untyped');
  const baseOf = (id) => { const x = dr.ch.stats.find((s) => s.id === id); return x ? Number(x.base) || 0 : null; };
  const reE = /\b(SR)\s+(\d+)\b/g; while ((m = reE.exec(t))) { const b0 = baseOf('sr'); if (b0 !== null && +m[2] > b0 && !mods.some((x) => x.t === 'sr' && x.v === m[2])) mods.push({ t: 'sr', v: m[2], bt: 'untyped', op: 'max' }); }
  const reF = /\bDR\s+(\d+)\s*\/\s*([a-z-]+)/gi; while ((m = reF.exec(t))) { const b0 = baseOf('dr'); if (b0 !== null && +m[1] > b0 && !mods.some((x) => x.t === 'dr' && x.v === m[1])) mods.push({ t: 'dr', v: m[1], bt: 'untyped', op: 'max', note: 'DR ' + m[1] + '/' + m[2] }); }
  const reV = /\+(\d+)\s+(?:to\s+)?(?:saves?|saving throws?)\s+(vs\.?|against)\s+([^.;,]+)/gi; while ((m = reV.exec(t))) push('#save', m[1], 'untyped', { sit: true, note: 'vs ' + m[3].trim() });
  if (ongoing) {
    const atkWords = dr.ch.attacks.map((a) => ({ id: a.id, w: a.name.toLowerCase().split(/\s+/)[0] })).filter((x) => x.w.length > 2);
    for (const clause0 of t.split(/[.;\n]/)) {
      const clause = clause0.replace(/\([^)]*\)/g, ' ');
      const reG = /\+(\d+)d(\d+)\s*([A-Za-z]+)?/g; let mm;
      while ((mm = reG.exec(clause))) {
        const before = clause.slice(0, mm.index).toLowerCase();
        const hitA = atkWords.filter((x) => before.includes(x.w));
        if (!hitA.length && !/\b(weapon|unarmed|melee|attacks?|hits?|strikes?|damage|staff)\b/.test(before)) continue;
        if (/\b(adds?|also|instead|old|original)\b/.test(before)) continue;
        const ty = (mm[3] || '').toLowerCase();
        const target = hitA.length === 1 && !/unarmed|all|melee/.test(before) ? 'dice:' + hitA[0].id : 'dice:*';
        const dice = mm[1] + 'd' + mm[2];
        if (mods.some((x) => x.dice === dice && x.t === target)) continue;
        const x = { t: target, dice, v: dice, bt: 'untyped', op: 'add' };
        if (ty && !/^(on|to|per|damage|bonus|dice|and|for|when|if|vs|in|at|old|new)$/.test(ty)) x.dtype = ty;
        mods.push(x);
      }
    }
  }
  const seen = new Set();
  return mods.filter((x) => { const k = x.t + '|' + (x.dice || x.v) + '|' + x.bt + '|' + x.op + '|' + (x.note || ''); if (seen.has(k)) return false; seen.add(k); return true; });
}
function bt(w) { if (!w) return 'untyped'; w = w.toLowerCase(); if (w === 'natural armor') return 'natural'; return w; }
function parseBlock(dr, title, text, src, inline) {
  const name = titleCase(title.replace(/\s*-\s*(LEVEL \d+|REVISED|INSERT [A-Z]|CARRIED RECORD|RETAINED REFERENCE|CAMPAIGN NOTE)\b.*$/i, '').replace(/\s+-\s+MAXIMUM\s+\d+$/i, '').replace(/\s*-\s*[\d,]+\s*GP\b.*$/i, '').trim());
  const lines = text.split('\n').map((x) => x.trim()).filter(Boolean);
  const first = lines[0] || '';
  const pipe = /\|/.test(first);
  const head8 = lines.slice(0, 8).join('\n');
  const all = title + '\n' + text;
  const f = E.blankFeature({ name, desc: text, cat: '', icon: guessIcon(name, text), mode: 'passive', kind: 'ability' });
  const lowT = title.toLowerCase();
  const startsAct = /^(standard|swift|immediate|free action|move action|full[- ]round|reaction|bonus action)\b/i.test(first);
  const labelBlock = !pipe && !startsAct && /^[A-Z][\w' -]{1,30}:\s/.test(first) && !/^(passive|action|ki|uses?|trigger|duration|cost|range|area|activation)\b/i.test(first);
  let m;
  // action
  const actSrc = (pipe || startsAct ? first : '') + '\n' + ((/\baction:\s*([^\n.|]+)/i.exec(head8) || [])[1] || '') + '\n' + (inline ? text : '');
  for (const [re, id] of ACTION_WORDS) if (re.test(actSrc)) { if (dr.ch.actionTypes.some((a) => a.id === id)) f.action = id; break; }
  // costs
  const costRe = /(?<!(?:regain|recover|restore|gain|refund|regains)\s{1,3})\b(\d+)\s*(ki(?: points?)?|power points?|pp|mythic power|mana|sorcery points?|chakra)\b/i;
  const lab = /\b(ki|power points|mana)(?:\s+cost)?:\s*(\d+)/i.exec(head8);
  const costSrc = (pipe || startsAct || inline ? first : '') + (lab ? '\n' + lab[2] + ' ' + lab[1] : '');
  if ((m = costRe.exec(costSrc)) || (m = /\bspend\s+(\d+)\s+(ki|power points?|mythic power|mana)\b/i.exec(text))) {
    const p = poolFor(m[2]); if (p) { addPool(dr, { id: p.id, name: p.name, abbr: p.id === 'ki' ? 'Ki' : p.name, max: '0', cur: 0, color: p.color }); f.costs.push({ pool: p.id, amt: m[1] }); }
  }
  // uses
  const dawn = (dr.ch.refreshes.find((r) => /dawn|day/i.test(r.name + r.id)) || dr.ch.refreshes.find((r) => r.endTemp) || { id: '' }).id;
  const rest = (dr.ch.refreshes.find((r) => r.endTemp) || { id: dawn }).id;
  const perOf = (per) => { per = per.toLowerCase(); return per === 'round' ? 'round' : per === 'encounter' ? 'encounter' : per === 'short rest' ? (dr.ch.refreshes.find((r) => /short/i.test(r.name)) || { id: rest }).id : /rest|8h|8 hours/.test(per) ? rest : dawn; };
  const usesRe = /(\d+|once|twice)\s*(?:uses?\s*)?\/\s*(day|encounter|round|long rest|short rest|rest|dawn)|(\d+|once|twice)\s+(?:per|each)\s+(day|encounter|round|long rest|short rest|rest)/i;
  const usesSrc = (pipe ? first : first.slice(0, 48)) + '\n' + ((/\buses?:\s*([^\n|]+)/i.exec(head8) || [])[1] || '');
  if ((m = usesRe.exec(usesSrc))) {
    const nRaw = (m[1] || m[3]).toLowerCase(); f.uses = { max: String(nRaw === 'once' ? 1 : nRaw === 'twice' ? 2 : +nRaw), per: perOf(m[2] || m[4]) };
    f._usesFromHeader = pipe || /\buses?:/i.test(head8) || /^\s*(\d+|once|twice)\s*\//i.test(first);
  } else if ((m = /^(\d+)\s+uses?\b[^\n]*?(long rest|short rest|rest|8h|day|dawn|encounter)/i.exec(first))) { f.uses = { max: m[1], per: perOf(m[2]) }; f._usesFromHeader = true; }
  // duration and cooldown
  const durSrc = (pipe ? first : '') + '\n' + ((/\bduration:\s*([^\n|]+)/i.exec(head8) || [])[1] || '');
  if ((m = /(?:^|\||\n|:)\s*(\d+)\s*(rounds?|minutes?|mins?|hours?|hrs?)\b/i.exec(durSrc))) f.dur = { v: m[1], u: /^m/i.test(m[2]) ? 'minutes' : /^h/i.test(m[2]) ? 'hours' : 'rounds' };
  if ((m = /cooldown:?\s*(\d+)\s*rounds?/i.exec(all))) f.cd = { v: m[1], after: 'use' };
  if ((m = /wait\s+(\d+)\s+rounds?\s+to\s+reactivate/i.exec(all))) f.cd = { v: m[1], after: 'end' };
  // what kind of thing is it
  const isStance = !inline && /\bstance\b/i.test(lowT) && !/\bstances\b/i.test(lowT);
  const isForm = !inline && /\b(form|ascension|transformation|shape)\b/i.test(lowT);
  const condM = /^([A-Z]+ED)\s*-\s*(\d+)\s*ROUNDS?$/i.exec(title.trim());
  const passiveLine = (/PASSIVE:\s*([\s\S]*?)(?:\n\n|$)/i.exec(text) || [])[1] || '';
  if (condM) { f.kind = 'condition'; f.mode = 'toggle'; f.color = '#b5483b'; f.name = titleCase(condM[1]); f.dur = { v: condM[2], u: 'rounds' }; f.cat = 'Conditions'; }
  else if (isStance) { f.kind = 'stance'; f.mode = 'toggle'; f.cat = 'Stances'; dr.hasStances = true; f.group = 'stances'; }
  else if (isForm) { f.kind = 'form'; f.mode = 'toggle'; f.cat = 'Forms'; dr.forms = (dr.forms || 0) + 1; }
  else if (labelBlock) { f.mode = 'passive'; f.kind = 'trait'; f.cat = 'Reference'; f.action = ''; f.costs = []; f.uses = { max: '', per: '' }; }
  else if (f.dur.v) { f.mode = 'toggle'; f.kind = 'buff'; }
  else if (f.action || f.costs.length || f.uses.max || f.cd.v) { f.mode = 'action'; }
  else { f.mode = 'passive'; f.kind = 'trait'; f.cat = 'Reference'; }
  const pa = /[-−](\d+)\s*(?:to\s+)?attacks?[^:\n]{0,20}:\s*\+(\d+)\s*damage/i.exec(text) || /[-−](\d+)\s*attack\s+for\s+\+(\d+)\s*damage/i.exec(text);
  if (pa && (/power attack|trade|penalty/i.test(all) || f.mode === 'passive')) {
    const ratio = Math.max(1, Math.round(+pa[2] / Math.max(1, +pa[1])));
    Object.assign(f, { mode: 'toggle', kind: 'feat', cat: 'Combat options', icon: 'hammer-drop', action: '', costs: [], uses: { max: '', per: '' }, dur: { v: '', u: 'rounds' },
      param: { label: 'Attack penalty', min: '0', max: dr.ch.stats.some((x) => x.id === 'bab') ? '@bab' : '20', step: '1', def: pa[1] },
      mods: [{ t: 'hit:#melee', v: '-@n', bt: 'untyped', op: 'add' }, { t: 'dmg:#melee', v: (ratio === 1 ? '' : ratio + '*') + '@n', bt: 'untyped', op: 'add' }], n: +pa[1] });
    return Object.assign(f, { _head: first, _ends: '', _src: src });
  }
  if (f.mode === 'toggle' && f.uses.max && !f._usesFromHeader) f.uses = { max: '', per: '' };
  delete f._usesFromHeader;
  // bonuses only for things that switch on (permanent passives are already counted in the sheet's totals)
  if (f.mode === 'toggle') f.mods = parseMods(dr, isStance && passiveLine ? passiveLine : text, true);
  // automation
  if ((m = /fast healing\s*(\d+)/i.exec(text)) && f.mode !== 'action') f.trig.push({ on: 'roundStart', fx: 'heal', pool: 'hp', amt: m[1] });
  if (f.mode === 'action') {
    if ((m = /\bheal(?:s)?\s+(\d+)\s*(?:hp|hit points)/i.exec(text))) f.trig.push({ on: 'use', fx: 'heal', pool: 'hp', amt: m[1] });
    if ((m = /\bregain\s+(\d+)\s+(ki|power points?|mana)/i.exec(text))) { const p = poolFor(m[2]); if (p) f.trig.push({ on: 'use', fx: 'restore', pool: p.id, amt: m[1] }); }
    if (/at 0 hp|0 hp or below|drop(?:s|ped)? to 0/i.test(text) && /remain(?:s)? at 1 hp/i.test(text)) { f.trig.push({ on: 'zero', fx: 'set', pool: 'hp', amt: '1' }); if ((m = /(\d+)\s+temporary\s+hp/i.exec(text))) f.trig.push({ on: 'zero', fx: 'temp', pool: 'hp', amt: m[1] }); }
    else if ((m = /gain\s+(\d+)\s+temporary\s+hp/i.exec(text))) f.trig.push({ on: 'use', fx: 'temp', pool: 'hp', amt: m[1] });
  }
  // summons and separate-HP forms
  if ((m = /maximum\s+(\d+)/i.exec(title)) && /double|clone|summon|copy/i.test(all)) { const hpm = /(\d{2,})\s*hp/i.exec(text); f.summon = { name: name.replace(/s\b/, ''), count: '1', max: m[1], hp: hpm ? hpm[1] : '1', overflow: false, endAtZero: false, persist: false }; }
  else if ((m = /(\d{2,})\s+separate\s+hp/i.exec(text)) || /separate\s+hp/i.test(text)) { f.summon = { name, count: '1', max: '1', hp: m && m[1] ? m[1] : '@hp.max', overflow: /excess|carries|carry/i.test(text), endAtZero: /at 0 hp,?\s*(it\s+)?ends|ends at 0/i.test(text), persist: false }; const hpP = dr.ch.pools.find((p) => p.id === 'hp'); if (hpP && m && m[1] && Number(hpP.cur) === +m[1]) f.summon.hp = '@hp.max'; }
  f._head = first; f._ends = (/(\b[A-Z][a-z]+)\s+ends\./.exec(text) || [])[1] || '';
  f._src = src;
  return f;
}
function inlineAbilities(dr, text, blockNames) {
  // "Cloud Step: move action, 1 ki; move up to speed…" style lines
  const out = [];
  const small = /^(of|to|the|and|a|an|in|on|vs)$/;
  for (const line of String(text).split('\n')) {
    const m = /^([A-Z][A-Za-z'-]*(?:\s+[A-Za-z'-]+){0,3}):\s*(.{6,})$/.exec(line.trim()); if (!m) continue;
    const nm = m[1].trim(), rest = m[2];
    if (!nm.split(/\s+/).every((w, i) => /^[A-Z]/.test(w) || (i > 0 && small.test(w)))) continue;
    if (/^(passive|action|ki|uses?|trigger|duration|cost|range|area|curse|oaths?|minor|major|severe|note|allowed)$/i.test(nm)) continue;
    if (!/^(standard|swift|immediate|move action|full[- ]round|free action|once\s*\/\s*round|\d+\s*ki\b|\d+\s*\/\s*(day|round|encounter))/i.test(rest)) continue;
    const key = N(nm);
    if (blockNames.some((b) => b !== key && (b.includes(key) || key.includes(b)))) continue;
    const f = parseBlock(dr, nm.toUpperCase(), rest.replace(/,\s*/g, ' | ').replace(/;\s*/, '\n'), 'inline', true);
    f.name = nm; f.desc = rest; f.cat = 'Techniques';
    if (f.mode === 'passive') f.mode = 'action';
    out.push(f);
  }
  return out;
}
function postProcess(dr, feats) {
  // groups
  if (dr.hasStances) { if (!dr.ch.groups.some((g) => g.id === 'stances')) dr.ch.groups.push({ id: 'stances', name: 'Stances', max: '1', full: 'swap' }); }
  const forms = feats.filter((f) => f.kind === 'form');
  if (forms.length >= 2) { if (!dr.ch.groups.some((g) => g.id === 'forms')) dr.ch.groups.push({ id: 'forms', name: 'Forms', max: '1', full: 'swap' }); for (const f of forms) f.group = 'forms'; }
  for (const f of feats) if (/maintain(?:s)? two (?:stance )?passives|two stance/i.test(f.desc) && f.mode === 'toggle' && dr.hasStances) f.mods.push({ t: 'group:stances', v: '1', bt: 'untyped', op: 'add' });
  // requires and ends by name
  const byWord = (w) => feats.find((x) => x !== undefined && x.name.toLowerCase().split(/\s+/).includes(w.toLowerCase()) && x.mode === 'toggle');
  for (const f of feats) {
    const toks = String(f._head || '').split('|').map((s) => s.trim());
    for (const tk of toks) { if (/^[A-Z][a-z]+$/.test(tk) && !/^(standard|swift|immediate|move|free|passive|full)$/i.test(tk)) { const r = byWord(tk); if (r && r !== f) f.requires.push(r.id); } }
    if (f._ends) { const r = byWord(f._ends); if (r && r !== f) f.ends.push(r.id); }
    delete f._head; delete f._ends; delete f._src;
  }
  // pools discovered via costs but with no maximum: keep, the player can set it
  return feats;
}
function dedupe(feats) {
  const seen = new Map();
  for (const f of feats) { const k = N(f.name); const ex = seen.get(k); if (!ex || (f.desc || '').length > (ex.desc || '').length * 1.2 || (ex.mode === 'passive' && f.mode !== 'passive')) seen.set(k, f); }
  return [...seen.values()];
}
function parseAllText(dr, extraText) {
  const big = dr.blocks.map((b) => b.text).join('\n\n') + '\n\n' + (extraText || '');
  detectPools(dr, (dr.ch.notes.map((n) => n.text).join('\n') + '\n' + big));
  let feats = dr.ch.features.splice(0);
  for (const b of dr.blocks) for (const x of splitBlocks(b.text)) feats.push(parseBlock(dr, x.title, x.text, b.src));
  if (extraText) for (const x of splitBlocks(extraText)) feats.push(parseBlock(dr, x.title, x.text, 'page'));
  const blockNames = feats.map((f) => N(f.name));
  for (const b of dr.blocks) feats.push(...inlineAbilities(dr, b.text, blockNames));
  if (dr.fastHeal && !feats.some((f) => f.trig.some((t) => t.on === 'roundStart' && t.fx === 'heal' && f.mode === 'passive'))) feats.push(E.blankFeature({ name: 'Fast Healing ' + dr.fastHeal, icon: 'regeneration', kind: 'trait', cat: 'Defenses', mode: 'passive', desc: 'Heals ' + dr.fastHeal + ' hit points at the start of each round (from your sheet).', trig: [{ on: 'roundStart', fx: 'heal', pool: 'hp', amt: String(dr.fastHeal) }] }));
  if (dr.regen) feats.push(E.blankFeature({ name: 'Regeneration ' + dr.regen, icon: 'regeneration', kind: 'trait', cat: 'Defenses', mode: 'passive', desc: 'Regenerates ' + dr.regen + ' hit points each round.', trig: [{ on: 'roundStart', fx: 'heal', pool: 'hp', amt: String(dr.regen) }] }));
  for (const g of dr.gear || []) feats.push(E.blankFeature({ name: g.name.replace(/\s*\(.*?\)\s*$/, ''), icon: guessIcon(g.name, ''), kind: 'item', cat: 'Gear', mode: 'passive', desc: g.slot + (/\(/.test(g.name) ? ' · ' + g.name : '') }));
  feats = dedupe(feats);
  feats = postProcess(dr, feats);
  diversifyIcons(feats);
  // a pool referenced by costs but never given a size: guess from the biggest cost × 10, flag it
  for (const p of dr.ch.pools) if (p.kind !== 'health' && !(num(p.max) > 0)) { p.max = '10'; p.cur = 10; p.desc = 'The importer found costs using this pool but no maximum. Set the real maximum.'; dr.warn = (dr.warn || []).concat([p.name + ' has no maximum on the sheet; set it in Sheet → Pools.']); }
  dr.feats = feats;
}

/* ---------- AI ---------- */
async function aiBlocks(dr, onProg, signal) {
  const ai = App.ai; if (!ai) return;
  const blocks = [];
  for (const b of dr.blocks) for (const x of splitBlocks(b.text)) blocks.push(x);
  if (!blocks.length) return;
  const tmp = E.clone(dr.ch); tmp.features = dr.feats.map((f) => E.clone(f));
  const ctx = App.ctxSummary(E.normalize(tmp), false);
  const out = [];
  const size = 7;
  for (let i = 0; i < blocks.length; i += size) {
    if (signal && signal.aborted) throw { code: 'cancelled' };
    const part = blocks.slice(i, i + size);
    onProg(i / blocks.length, 'The AI is reading abilities ' + (i + 1) + '–' + Math.min(blocks.length, i + size) + ' of ' + blocks.length + '…');
    const prompt = 'You convert rules text from a character sheet into ability objects for a rules-free tracker.\nThe sheet\'s stat totals ALREADY include permanent bonuses: for abilities that are always on, keep the rules in desc and leave mods empty. For things that switch on (forms, stances, buffs with durations, toggled techniques), add mods for their bonuses so the app can apply them. Stance PASSIVE lines apply while that stance is on. Put one-shot attack damage in desc, not mods. Use only ids that exist.\n\n' + ctx + '\n\n' + App.FEATURE_SCHEMA + '\n\nBlocks:\n' + part.map((b, j) => '=== ' + (j + 1) + ': ' + b.title + ' ===\n' + b.text.slice(0, 3500)).join('\n\n') + '\n\nReply with ONLY a JSON array of ' + part.length + ' feature objects, in the same order.';
    const arr = await ai.json(prompt, { modelTier: 'default', signal });
    if (Array.isArray(arr)) arr.forEach((o, j) => { if (o && typeof o === 'object') { const f = App.cleanFeature(o, E.normalize(tmp)); if (!f.desc) f.desc = (part[j] || {}).text || ''; out.push(f); } });
  }
  if (out.length) {
    const map = new Map(dr.feats.map((f) => [N(f.name), f]));
    for (const f of out) { map.set(N(f.name), f); }
    dr.feats = postProcess(dr, dedupe([...map.values()]));
    dr.aiUsed = true;
  }
}
async function aiWholeSheet(dr, data, onProg, signal) {
  const ai = App.ai; if (!ai) return;
  // no length cap: long documents are read in parts below
  const text = data.pages.map((p) => '--- page ' + p.n + ' ---\n' + p.text).join('\n');
  const fieldsText = Object.entries(data.fields).map(([k, v]) => k + ': ' + String(v)).join('\n');
  const hasText = text.replace(/\s|---|page \d+/g, '').length > 400 || fieldsText.length > 200;
  const ask = 'Read this tabletop RPG character sheet and extract it for a rules-free tracker. Reply with ONLY one JSON object: {"name":string,"subtitle":string,"info":[{"k":string,"v":string}],"level":number|null,"abilities":{"str":n,"dex":n,"con":n,"int":n,"wis":n,"cha":n} (scores, omit unknown),"stats":[{"name":string,"abbr":string,"value":number,"section":"Defense"|"Saves"|"Offense"|"Movement"|"Skills"|"Other","tags":[...],"key":"str"|"dex"|"con"|"int"|"wis"|"cha"|null}],"pools":[{"name":string,"abbr":string,"max":number,"current":number,"kind":"health"|"resource","refresh":"rest"|"dawn"|"encounter"|""}],"attacks":[{"name":string,"hits":[numbers],"dice":[{"d":"1d8","type":string}],"flat":number,"crit":string,"tags":["melee"|"ranged"|...]}],"abilities_text":[{"title":string,"text":string}] (every feat, class feature, spell-like ability, item power and homebrew technique, with its full rules text),"notes":[{"title":string,"text":string}]}. Use tags save, skill, attack, defense where they fit.';
  // every page gets read: long text goes in parts that fit the AI's context, scanned pages go in batches of the
  // images it accepts, and the parts' answers are merged into one sheet
  let core;
  const parts = [];
  if (hasText) {
    const CH = 9000, pieces = [];
    for (const pg of text.split(/\n(?=-{3,}\s*page \d+)/i)) for (let i = 0; i < pg.length || i === 0; i += CH) pieces.push(pg.slice(i, i + CH)); // a page longer than a part is cut into several
    let cur = '';
    for (const pc of pieces) { if (cur && cur.length + pc.length + 1 > CH) { parts.push(cur); cur = ''; } cur += (cur ? '\n' : '') + pc; }
    if (cur.trim() || !parts.length) parts.push(cur);
    const fieldChunks = []; for (let i = 0; i < fieldsText.length; i += 12000) fieldChunks.push(fieldsText.slice(i, i + 12000));
    const n = Math.max(parts.length, fieldChunks.length), answers = [];
    for (let i = 0; i < n; i++) {
      if (signal && signal.aborted) throw { code: 'cancelled' };
      onProg(0.2 + (0.5 * i) / n, n > 1 ? 'The AI is reading part ' + (i + 1) + ' of ' + n + '…' : 'The AI is reading the sheet…');
      const head = n > 1 ? '\n\nThis is part ' + (i + 1) + ' of ' + n + ' of the sheet. Extract only what appears in this part; leave out anything not shown here.' : '';
      answers.push(await ai.json(ask + head + (fieldChunks[i] ? '\n\nForm fields:\n' + fieldChunks[i] : '') + (parts[i] ? '\n\nPage text:\n' + parts[i] : ''), { modelTier: 'default', signal }));
    }
    core = mergeAiSheets(answers);
  } else if (App.aiImages) {
    const lim = await ai.limits().catch(() => null);
    const per = Math.max(1, (lim && lim.images && lim.images.maxCount) || 4), total = data.pdf.numPages, answers = [];
    for (let from = 1; from <= total; from += per) {
      if (signal && signal.aborted) throw { code: 'cancelled' };
      const to = Math.min(total, from + per - 1);
      onProg(0.2 + (0.5 * (from - 1)) / total, 'The AI is looking at pages ' + from + (to > from ? '–' + to : '') + ' of ' + total + '…');
      const imgs = await pageImages(data.pdf, to, from);
      answers.push(await ai.json(ask + '\n\nThe images are pages ' + from + (to > from ? '–' + to : '') + ' of ' + total + ' of the sheet, in order. Extract only what these pages show.', { modelTier: 'default', images: imgs, signal }));
    }
    core = mergeAiSheets(answers);
  } else throw { code: 'images_unavailable' };
  if (!core || typeof core !== 'object') throw { code: 'invalid_json' };
  const fresh = newDraft(); baseRules(fresh, false); fresh.format = (dr.format !== 'Unknown' ? dr.format + ' + ' : '') + 'read by the AI';
  const c = fresh.ch;
  c.name = String(core.name || dr.ch.name || 'Imported hero'); c.subtitle = String(core.subtitle || '');
  for (const it of core.info || []) addInfo(fresh, String(it.k || ''), it.v);
  if (core.level != null && num(core.level) != null) addStat(fresh, { id: 'level', name: 'Level', base: num(core.level), section: 'Other' });
  const mods = {};
  for (const [id, name, abbr] of ABIL) { const v = core.abilities && num(core.abilities[id]); if (v != null) { addStat(fresh, { id, name, abbr, base: v, mod: MOD, tags: ['ability'], section: 'Abilities', display: 'score' }); mods[id] = dmod(v); } }
  for (const s of core.stats || []) {
    const v = num(s.value); if (v == null || !s.name) continue;
    const id = UI.uniqueId(c.stats, E.slug(s.abbr && s.abbr.length <= 6 ? s.abbr : s.name));
    const key = s.key && mods[s.key] != null ? s.key : null;
    addStat(fresh, { id, name: String(s.name), abbr: String(s.abbr || ''), base: key ? v - mods[key] : v, formula: key ? '@' + key + '.mod' : '', section: ['Defense', 'Saves', 'Offense', 'Movement', 'Skills', 'Other'].includes(s.section) ? s.section : 'Other', tags: (s.tags || []).map((t) => E.slug(t)).filter(Boolean), display: /save|skill|attack|init/i.test((s.tags || []).join(' ') + s.name) ? 'signed' : 'num', pin: /defense|save/.test((s.tags || []).join(' ')) || /^(ac|armor class|initiative|speed)$/i.test(s.name) });
  }
  const rid = (c.refreshes.find((r) => r.endTemp) || { id: 'rest' }).id, dawn = (c.refreshes.find((r) => /dawn/i.test(r.id)) || { id: rid }).id;
  for (const p of core.pools || []) {
    const mx = num(p.max); if (mx == null || !p.name) continue;
    const health = p.kind === 'health' || /hit points|^hp$/i.test(p.name);
    const id = health ? 'hp' : UI.uniqueId(c.pools, E.slug(p.abbr || p.name));
    addPool(fresh, { id, name: health ? 'Hit Points' : String(p.name), abbr: String(p.abbr || (health ? 'HP' : p.name)).slice(0, 8), kind: health ? 'health' : 'resource', max: String(mx), cur: num(p.current) ?? mx, color: health ? '#c0392b' : '#2e86de', display: !health && mx <= 12 ? 'pips' : 'bar', refresh: p.refresh === 'rest' ? { [rid]: health ? '@level' : 'full' } : p.refresh === 'dawn' ? { [dawn]: 'full' } : p.refresh === 'encounter' ? { encounter: 'full' } : {} });
  }
  for (const a of core.attacks || []) {
    const hits = (a.hits || []).map(num).filter((x) => x != null); if (!a.name) continue;
    c.attacks.push(E.blankAttack({ id: UI.uniqueId(c.attacks, E.slug(a.name)), name: String(a.name), icon: (a.tags || []).includes('ranged') ? 'bow-arrow' : 'broadsword', tags: (a.tags || ['melee']).map((t) => E.slug(t)), hit: String(hits[0] ?? 0), count: String(Math.max(1, hits.length)), iter: hits.length > 1 ? String(hits[0] - hits[1]) : '5', dice: (a.dice || []).filter((d) => E.parseDice(d.d)).map((d) => ({ d: String(d.d), type: String(d.type || '') })), flat: String(num(a.flat) ?? 0), crit: String(a.crit || '') }));
  }
  for (const n of core.notes || []) addNote(fresh, String(n.title || 'Notes'), n.text);
  fresh.blocks = (core.abilities_text || []).filter((b) => b && b.text).map((b, i) => ({ src: 'ai' + i, text: String(b.title || 'Ability').toUpperCase() + '\n' + String(b.text) }));
  parseAllText(fresh, '');
  Object.assign(dr, fresh);
  await aiBlocks(dr, (p, msg) => onProg(0.5 + p * 0.5, msg), signal);
}

/* ---------- flow ---------- */
I.handleFile = async (file) => {
  if (!file) return;
  if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) { UI.toast({ text: 'That isn’t a PDF', kind: 'warn', sub: 'Pick a .pdf character sheet.' }); return; }
  Object.assign(st, { phase: 'reading', progress: 0.05, msg: 'Opening ' + file.name + '…', file: file.name, draft: null, err: '' });
  rerender();
  try {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf.slice(0));
    const data = await readPdf(buf, (p, msg) => { st.progress = p; st.msg = msg; tick(); });
    if (window.Import35 && window.D35) {
      st.progress = 0.8; st.msg = 'Building your 3.5 sheet…'; tick();
      const res = await window.Import35.fromPdf(data, bytes, (p, msg) => { st.progress = p; st.msg = msg; tick(); });
      const c = res.ch;
      c.theme = E.clone((App.ch && App.ch.theme) || { skin: 'gilded' });
      c.hotbar = []; App.autoHotbar(c); c.touched = true; c.sample = false;
      Object.assign(st, { phase: 'idle', draft: null, data: null, tab: 'overview' });
      App.addChar(c);
      UI.state.tab = 'sheet'; UI.state.s35 = 'overview'; App.render();
      window.Import35.showReport(c, res.report);
      return;
    }
    st.data = data;
    st.progress = 0.8; st.msg = 'Building the character…'; tick();
    const dr = newDraft();
    const F = data.fields;
    if (F.data_product && /SSA-X2/i.test(F.data_product) || (F.ab_str && F.sav_fort)) mapSSA(F, dr); else mapFuzzy(F, dr);
    const pageText = data.pages.map((p) => p.text).join('\n\n');
    const extra = dr.format.startsWith('SSA') ? data.pages.filter((p) => /INSERT [E-Z]\b/i.test(p.text)).map((p) => p.text).join('\n\n') : (Object.keys(F).length < 10 ? pageText : '');
    parseAllText(dr, extra);
    dr.textChars = pageText.replace(/\s/g, '').length;
    dr.inc = { feats: new Set(dr.feats.map((f) => f.id)), stats: new Set(dr.ch.stats.map((s) => s.id)), pools: new Set(dr.ch.pools.map((p) => p.id)), attacks: new Set(dr.ch.attacks.map((a) => a.id)), unknown: new Set() };
    for (const v of dr.vars) addStat(dr, { id: v, name: 'Sheet value ' + v, abbr: v, base: 0, section: 'Variables', desc: 'Your sheet uses “' + v + '” in a formula without giving its value. Set it here and every formula that uses it updates.' }), dr.inc.stats.add(v);
    st.draft = dr; st.phase = 'review'; st.tab = 'overview';
  } catch (e) { console.error(e); st.phase = 'idle'; st.err = 'Couldn’t read that PDF: ' + (e && e.message ? e.message : 'unknown problem') + '. If it is a scan or image, try “Read the whole sheet with the AI”.'; }
  rerender();
};
I.runAI = async (whole) => {
  if (!App.ai || !st.draft) return;
  const ctl = new AbortController(); st.ctl = ctl;
  st.phase = 'ai'; st.progress = 0.05; st.msg = 'Asking the AI…'; rerender();
  try {
    if (whole) await aiWholeSheet(st.draft, st.data, (p, m) => { st.progress = p; st.msg = m; tick(); }, ctl.signal);
    else await aiBlocks(st.draft, (p, m) => { st.progress = p; st.msg = m; tick(); }, ctl.signal);
    const dr = st.draft;
    dr.inc = { feats: new Set(dr.feats.map((f) => f.id)), stats: new Set(dr.ch.stats.map((s) => s.id)), pools: new Set(dr.ch.pools.map((p) => p.id)), attacks: new Set(dr.ch.attacks.map((a) => a.id)), unknown: new Set() };
    UI.toast({ text: 'The AI finished reading', kind: 'gold', icon: 'crystal-ball', sub: dr.feats.length + ' abilities ready to review' });
  } catch (e) { if (!(e && e.code === 'cancelled')) UI.toast({ text: App.aiError(e), kind: 'warn' }); }
  st.phase = 'review'; st.ctl = null; rerender();
};
I.create = (merge) => {
  const dr = st.draft; if (!dr) return;
  const inc = dr.inc;
  const c = merge ? App.ch : E.clone(dr.ch);
  if (!merge) { c.id = E.uid('c'); c.stats = []; c.pools = []; c.attacks = []; c.features = []; }
  const takeStat = dr.ch.stats.filter((s) => inc.stats.has(s.id));
  for (const s of takeStat) if (!c.stats.some((x) => x.id === s.id)) c.stats.push(E.clone(s));
  for (const u of dr.unknown) if (inc.unknown.has(u.k)) c.stats.push(E.blankStat({ id: UI.uniqueId(c.stats, E.slug(u.k)), name: u.k, base: num(u.v) || 0, section: 'Other' }));
  for (const p of dr.ch.pools.filter((p) => inc.pools.has(p.id))) if (!c.pools.some((x) => x.id === p.id)) c.pools.push(E.clone(p));
  for (const a of dr.ch.attacks.filter((a) => inc.attacks.has(a.id))) c.attacks.push(Object.assign(E.clone(a), { id: c.attacks.some((x) => x.id === a.id) ? E.uid('a') : a.id }));
  const feats = dr.feats.filter((f) => inc.feats.has(f.id)).map((f) => E.clone(f));
  const keepIds = new Set(feats.map((f) => f.id));
  for (const f of feats) { f.requires = (f.requires || []).filter((x) => keepIds.has(x)); f.ends = (f.ends || []).filter((x) => keepIds.has(x)); if (f.group && !dr.ch.groups.some((g) => g.id === f.group)) f.group = ''; }
  if (merge) {
    for (const g of dr.ch.groups) if (!c.groups.some((x) => x.id === g.id)) c.groups.push(E.clone(g));
    for (const b of dr.ch.bonusTypes) if (!c.bonusTypes.some((x) => x.id === b.id)) c.bonusTypes.push(E.clone(b));
    for (const a of dr.ch.actionTypes) if (!c.actionTypes.some((x) => x.id === a.id)) c.actionTypes.push(E.clone(a));
    for (const r of dr.ch.refreshes) if (!c.refreshes.some((x) => x.id === r.id)) c.refreshes.push(E.clone(r));
    for (const n of dr.ch.notes) c.notes.push(E.clone(n));
    for (const it of dr.ch.info) if (!c.info.some((x) => x.k === it.k)) c.info.push(E.clone(it));
  }
  c.features.push(...feats);
  if (!merge) {
    if (!c.notes.length) c.notes.push({ id: E.uid('n'), title: 'Notes', text: '' });
    c.theme = E.clone((App.ch && App.ch.theme) || { skin: 'gilded' });
    c.hotbar = []; App.autoHotbar(c); c.touched = true; c.sample = false;
    App.addChar(c);
  } else { App.edit(() => { E.normalize(c); App.autoHotbar(c); }); }
  UI.toast({ text: (merge ? 'Added to ' : 'Created ') + c.name, kind: 'gold', icon: 'crown', big: !merge, sub: feats.length + ' abilities · ' + c.stats.length + ' stats' });
  Object.assign(st, { phase: 'idle', draft: null, data: null, tab: 'overview' });
  UI.state.tab = 'battle'; App.render();
};

/* ---------- rendering ---------- */
let host = null;
function rerender() { if (host && UI.state.tab === 'import') I.render(host); }
function tick() { const p = host && host.querySelector('#impProg'); if (p) { p.style.width = Math.round(st.progress * 100) + '%'; const m = host.querySelector('#impMsg'); if (m) m.textContent = st.msg; } }
I.render = (board) => {
  host = board;
  if (!board._impWired) { wireBoard(board); board._impWired = true; }
  let h = '<div class="imp">';
  if (st.phase === 'idle') {
    h += '<label class="drop" id="impDrop" tabindex="0"><input type="file" accept="application/pdf,.pdf" id="impFile" hidden><span class="big">' + icon('scroll-unfurled') + '</span><h3>Drop a character sheet PDF here</h3><p>Fillable sheets are read field by field: SSA-X2 3.5e sheets, the official 3.5e sheet, 5e sheets and D&D Beyond exports. Ability text like “Swift | 6 ki | 5 rounds” becomes working abilities. ' + (App.ai ? 'Anything else with readable text, the AI can read for you.' : '') + '</p><span class="btn primary">' + glyph('upload') + ' Choose a PDF</span></label>';
    if (st.err) h += '<section class="panel"><p class="empty" style="color:var(--warn)">' + esc(st.err) + '</p></section>';
    h += '<section class="panel"><h2>' + icon('crystal-ball') + 'What happens next</h2><p class="empty" style="padding:0">You get a review screen first. Untick anything you don’t want, then create a new character or add it to the current one. Nothing leaves your computer: even the AI runs right here.</p></section>';
  } else if (st.phase === 'reading' || st.phase === 'ai') {
    h += '<section class="panel"><h2>' + icon('hourglass') + esc(st.phase === 'ai' ? 'The AI is reading' : 'Reading ' + (st.file || 'your sheet')) + '</h2><div class="progress"><i id="impProg" style="width:' + Math.round(st.progress * 100) + '%"></i></div><p class="empty" id="impMsg">' + esc(st.msg || '') + '</p>' + (st.phase === 'ai' ? '<button type="button" class="btn sm" data-imp="stop">Stop</button>' : '') + '</section>';
  } else if (st.phase === 'review') h += review(st.draft);
  h += '</div>';
  board.innerHTML = h;
};
function review(dr) {
  const c = dr.ch, inc = dr.inc;
  const tabs = [['overview', 'Overview'], ['feats', 'Abilities (' + dr.feats.length + ')'], ['stats', 'Stats (' + c.stats.length + ')'], ['pools', 'Pools (' + c.pools.length + ')'], ['attacks', 'Attacks (' + c.attacks.length + ')']].concat(dr.unknown.length ? [['unknown', 'Other fields (' + dr.unknown.length + ')']] : []);
  let h = '<section class="panel"><h2>' + icon('scroll-unfurled') + 'Review: ' + esc(c.name || 'Imported hero') + '<span class="grow"></span><small>' + esc(dr.format) + (dr.aiUsed ? ' · read by the AI' : '') + '</small></h2>';
  h += '<div class="chips" style="margin-bottom:10px">' + '<button type="button" class="btn primary" data-imp="create">' + glyph('plus') + ' Create character</button>' + (App.ch && !App.ch.sample ? '<button type="button" class="btn" data-imp="merge">Add to ' + esc(App.ch.name) + '</button>' : '') +
    (App.ai ? '<button type="button" class="btn" data-imp="ai">' + glyph('spark') + (dr.aiUsed ? ' Re-read abilities with the AI' : ' Improve abilities with the AI') + '</button>' : '') + (App.ai ? '<button type="button" class="btn ghost" data-imp="aiall">' + glyph('spark') + ' Read the whole sheet with the AI</button>' : '') + '<button type="button" class="btn ghost" data-imp="reset">Start over</button></div>';
  if (dr.warn && dr.warn.length) h += dr.warn.map((w) => '<p class="empty" style="color:var(--warn);padding:2px 0">' + esc(w) + '</p>').join('');
  if (dr.textChars < 200 && !Object.keys((st.data || {}).fields || {}).length) h += '<p class="empty" style="color:var(--warn)">This PDF has almost no readable text (probably a scan). ' + (App.ai ? 'Use “Read the whole sheet with the AI” if the text is there, or fill it in by hand.' : 'Fill it in by hand or use a fillable PDF.') + '</p>';
  h += '<div class="rev-tabs">' + tabs.map(([k, l]) => '<button type="button" class="chip' + (st.tab === k ? ' on buff' : '') + '" data-imp="tab" data-id="' + k + '">' + esc(l) + '</button>').join('') + '</div>';
  if (st.tab === 'overview') {
    h += '<div class="grid2"><label class="fld"><span>Name</span><input class="in" data-impch="name" value="' + esc(c.name) + '"></label><label class="fld"><span>Subtitle</span><input class="in" data-impch="subtitle" value="' + esc(c.subtitle) + '"></label></div>';
    h += '<div class="tiles" style="margin-top:12px">' + [['Stats', c.stats.length], ['Abilities', dr.feats.length], ['Toggles', dr.feats.filter((f) => f.mode === 'toggle').length], ['Actions', dr.feats.filter((f) => f.mode === 'action').length], ['Pools', c.pools.length], ['Attacks', c.attacks.length], ['Notes', c.notes.length]].map(([k, v]) => '<div class="tile"><span class="k">' + k + '</span><span class="v">' + v + '</span></div>').join('') + '</div>';
    if (c.info.length) h += '<div class="info-grid" style="margin-top:12px">' + c.info.map((it) => '<div class="preview-line" style="display:block"><small style="color:var(--ink3)">' + esc(it.k) + '</small><br>' + esc(it.v) + '</div>').join('') + '</div>';
    h += '<p class="empty">Totals were linked to ability modifiers where the sheet made it clear (saves, skills, AC, attacks, HP from Con), so buffs to an ability flow through. Permanent bonuses already in your totals were <b>not</b> added again; only abilities that switch on got bonuses.</p>';
  }
  if (st.tab === 'feats') {
    h += '<div class="chips" style="margin-bottom:8px"><button type="button" class="mini-btn" data-imp="all" data-id="feats">Select all</button><button type="button" class="mini-btn" data-imp="none" data-id="feats">Select none</button><button type="button" class="mini-btn" data-imp="noref">Untick reference-only</button></div><div class="rev-list">';
    for (const f of dr.feats) {
      const bits = [({ passive: 'passive', toggle: 'toggle', action: 'use' })[f.mode]];
      if (f.action) bits.push(f.action); for (const k of f.costs) bits.push(k.amt + ' ' + k.pool); if (f.uses.max) bits.push(f.uses.max + '/' + (f.uses.per || '')); if (f.dur.v) bits.push(f.dur.v + ' ' + f.dur.u); if (f.cd.v) bits.push('cd ' + f.cd.v); if (f.mods.length) bits.push(f.mods.length + ' bonus' + (f.mods.length > 1 ? 'es' : '')); if (f.trig.length) bits.push('auto'); if (f.summon) bits.push('summons'); if (f.group) bits.push(f.group);
      h += '<label class="rev-item' + (inc.feats.has(f.id) ? '' : ' off') + '"><input type="checkbox" data-inc="feats" value="' + esc(f.id) + '"' + (inc.feats.has(f.id) ? ' checked' : '') + '><span class="ico">' + icon(f.icon) + '</span><span><span class="nm">' + esc(f.name) + '</span> <span class="meta">' + esc(f.cat || f.kind) + '</span><br><span class="meta">' + esc(bits.join(' · ')) + '</span></span><button type="button" class="mini-btn" data-imp="peek" data-id="' + esc(f.id) + '">Details</button></label>';
    }
    h += '</div>';
  }
  if (st.tab === 'stats') {
    h += '<div class="rev-list">';
    for (const s of c.stats) h += '<label class="rev-item' + (inc.stats.has(s.id) ? '' : ' off') + '"><input type="checkbox" data-inc="stats" value="' + esc(s.id) + '"' + (inc.stats.has(s.id) ? ' checked' : '') + '><span class="meta">' + esc(s.section) + '</span><span><span class="nm">' + esc(s.name) + '</span> <span class="meta">' + esc(s.base + (s.formula ? ' + ' + s.formula : '')) + '</span></span><span class="meta">@' + esc(s.id) + '</span></label>';
    h += '</div>';
  }
  if (st.tab === 'pools') { h += '<div class="rev-list">'; for (const p of c.pools) h += '<label class="rev-item' + (inc.pools.has(p.id) ? '' : ' off') + '"><input type="checkbox" data-inc="pools" value="' + esc(p.id) + '"' + (inc.pools.has(p.id) ? ' checked' : '') + '><span class="meta">' + esc(p.kind) + '</span><span><span class="nm">' + esc(p.name) + '</span> <span class="meta">max ' + esc(p.max) + '</span></span><span class="meta">' + esc(Object.keys(p.refresh || {}).join(', ')) + '</span></label>'; h += '</div>'; }
  if (st.tab === 'attacks') { h += '<div class="rev-list">'; for (const a of c.attacks) h += '<label class="rev-item' + (inc.attacks.has(a.id) ? '' : ' off') + '"><input type="checkbox" data-inc="attacks" value="' + esc(a.id) + '"' + (inc.attacks.has(a.id) ? ' checked' : '') + '><span class="ico">' + icon(a.icon) + '</span><span><span class="nm">' + esc(a.name) + '</span><br><span class="meta">hit ' + esc(a.hit) + ' ×' + esc(a.count) + ' · ' + esc(a.dice.map((d) => d.d).join(' + ') + (a.flat && a.flat !== '0' ? ' + ' + a.flat : '')) + ' · ' + esc(a.crit) + '</span></span><span></span></label>'; if (!c.attacks.length) h += '<p class="empty">No weapons found.</p>'; h += '</div>'; }
  if (st.tab === 'unknown') { h += '<p class="empty" style="padding-top:0">Numbers on the sheet that didn’t match anything. Tick any to bring them in as stats.</p><div class="rev-list">'; for (const u of dr.unknown) h += '<label class="rev-item' + (inc.unknown.has(u.k) ? '' : ' off') + '"><input type="checkbox" data-inc="unknown" value="' + esc(u.k) + '"' + (inc.unknown.has(u.k) ? ' checked' : '') + '><span></span><span><span class="nm">' + esc(u.k) + '</span></span><span class="meta">' + esc(u.v) + '</span></label>'; h += '</div>'; }
  return h + '</section>';
}
function wireBoard(board) {
  board.addEventListener('click', (e) => {
    if (UI.state.tab !== 'import') return;
    const drop = e.target.closest('#impDrop'); if (drop && !e.target.closest('input')) { const f = board.querySelector('#impFile'); if (f && e.target !== f) { e.preventDefault(); f.click(); } return; }
    const b = e.target.closest('[data-imp]'); if (!b) return;
    const a = b.dataset.imp, dr = st.draft;
    if (a === 'tab') { st.tab = b.dataset.id; rerender(); }
    if (a === 'create') I.create(false);
    if (a === 'merge') I.create(true);
    if (a === 'ai') I.runAI(false);
    if (a === 'aiall') I.runAI(true);
    if (a === 'stop' && st.ctl) st.ctl.abort();
    if (a === 'reset') { Object.assign(st, { phase: 'idle', draft: null, data: null, err: '' }); rerender(); }
    if (a === 'all' || a === 'none') { const key = b.dataset.id; const list = key === 'feats' ? dr.feats.map((f) => f.id) : []; dr.inc[key] = new Set(a === 'all' ? list : []); rerender(); }
    if (a === 'noref') { for (const f of dr.feats) if (f.cat === 'Reference') dr.inc.feats.delete(f.id); rerender(); }
    if (a === 'peek') { e.preventDefault(); const f = dr.feats.find((x) => x.id === b.dataset.id); if (!f) return; UI.modal({ title: f.name, icon: f.icon, body: '<div class="preview-line" style="display:block;white-space:pre-wrap">' + esc(f.desc || '(no text)') + '</div>' + (f.mods.length ? '<div class="sec-title">Bonuses while on<span class="grow"></span></div>' + f.mods.map((m) => '<div style="font-size:14px">' + esc(E.modText(dr.ch, m)) + '</div>').join('') : '') + (f.trig.length ? '<div class="sec-title">Automation<span class="grow"></span></div>' + f.trig.map((t) => '<div style="font-size:14px">' + esc(UI.trigText(dr.ch, t)) + '</div>').join('') : ''), footer: '<span class="grow"></span><button type="button" class="btn primary" data-close>Close</button>' }); }
  });
  board.addEventListener('change', (e) => {
    if (UI.state.tab !== 'import') return;
    if (e.target.id === 'impFile') { I.handleFile(e.target.files && e.target.files[0]); return; }
    const inc = e.target.closest('[data-inc]'); if (inc && st.draft) { const set = st.draft.inc[inc.dataset.inc]; if (inc.checked) set.add(inc.value); else set.delete(inc.value); inc.closest('.rev-item').classList.toggle('off', !inc.checked); }
    const ch = e.target.closest('[data-impch]'); if (ch && st.draft) st.draft.ch[ch.dataset.impch] = ch.value;
  });
  board.addEventListener('dragover', (e) => { if (UI.state.tab !== 'import') return; const d = board.querySelector('#impDrop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
  board.addEventListener('dragleave', (e) => { const d = board.querySelector('#impDrop'); if (d && !d.contains(e.relatedTarget)) d.classList.remove('over'); });
  board.addEventListener('drop', (e) => { if (UI.state.tab !== 'import') return; const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) { e.preventDefault(); e.stopPropagation(); I.handleFile(f); } });
}
// expose parsing pieces for testing
I._test = { mapSSA, mapFuzzy, parseAllText, newDraft, splitBlocks, parseBlock, itemsToText, classLayoutText, readPdf, mergeAiSheets, aiWholeSheet };
})();
