/* D&D 3.5 rules layer. A character's 3.5 data lives in ch.d35 (race, classes, scores, ranks, misc and temp boxes, gear…).
   D35.sync(ch) turns it into the engine's stats, features, pools and attacks, so every number is calculated
   (BAB, saves, AC, skills, HP, speed, load, spells) and every number can show what adds up to it. */
(function () {
'use strict';
const E = window.Engine;
const D = (window.D35 = {});
const num = E.num;
const firstInt = (s) => { const m = /[+\-–−]?\s*\d+/.exec(String(s ?? '').replace(/[–−]/g, '-')); return m ? parseInt(m[0].replace(/\s+/g, ''), 10) : 0; };
D.firstInt = firstInt;
const sgn = (v) => (v >= 0 ? '+' : '−') + Math.abs(v);
D.sgn = sgn;

/* ---------- tables ---------- */
D.ABIL = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
D.ABIL_NAME = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
D.ABIL_ABBR = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' };
// name, AC/attack mod, special grapple mod, Hide mod, carry ×, space, reach (tall), quadruped carry ×
D.SIZES = [
  ['Fine', 8, -16, 16, 1 / 8, '½ ft.', 0, 1 / 4], ['Diminutive', 4, -12, 12, 1 / 4, '1 ft.', 0, 1 / 2], ['Tiny', 2, -8, 8, 1 / 2, '2½ ft.', 0, 3 / 4],
  ['Small', 1, -4, 4, 3 / 4, '5 ft.', 5, 1], ['Medium', 0, 0, 0, 1, '5 ft.', 5, 1.5], ['Large', -1, 4, -4, 2, '10 ft.', 10, 3],
  ['Huge', -2, 8, -8, 4, '15 ft.', 15, 6], ['Gargantuan', -4, 12, -12, 8, '20 ft.', 20, 12], ['Colossal', -8, 16, -16, 16, '30 ft.', 30, 24],
].map(([name, ac, grapple, hide, carry, space, reach, quad]) => ({ name, ac, grapple, hide, carry, space, reach, quad }));
D.size = (name) => D.SIZES.find((s) => s.name.toLowerCase() === String(name || 'Medium').toLowerCase()) || D.SIZES[4];
D.sizeStep = (name, steps) => { const i = D.SIZES.indexOf(D.size(name)); return D.SIZES[Math.max(0, Math.min(D.SIZES.length - 1, i + steps))].name; };
const HEAVY = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 115, 130, 150, 175, 200, 230, 260, 300, 350, 400, 460, 520, 600, 700, 800, 920, 1040, 1200, 1400];
D.heavyLoad = (str) => { str = Math.max(0, Math.floor(str)); if (str <= 29) return HEAVY[str]; return D.heavyLoad(str - 10) * 4; };
D.SKILLS = [
  ['Appraise', 'int'], ['Balance', 'dex', 0, 1], ['Bluff', 'cha'], ['Climb', 'str', 0, 1], ['Concentration', 'con'], ['Craft', 'int', 0, 0, 1], ['Decipher Script', 'int', 1],
  ['Diplomacy', 'cha'], ['Disable Device', 'int', 1], ['Disguise', 'cha'], ['Escape Artist', 'dex', 0, 1], ['Forgery', 'int'], ['Gather Information', 'cha'],
  ['Handle Animal', 'cha', 1], ['Heal', 'wis'], ['Hide', 'dex', 0, 1], ['Intimidate', 'cha'], ['Jump', 'str', 0, 1], ['Knowledge', 'int', 1, 0, 1], ['Listen', 'wis'],
  ['Move Silently', 'dex', 0, 1], ['Open Lock', 'dex', 1], ['Perform', 'cha', 0, 0, 1], ['Profession', 'wis', 1, 0, 1], ['Ride', 'dex'], ['Search', 'int'], ['Sense Motive', 'wis'],
  ['Sleight of Hand', 'dex', 1, 1], ['Spellcraft', 'int', 1], ['Spot', 'wis'], ['Survival', 'wis'], ['Swim', 'str', 0, 2], ['Tumble', 'dex', 1, 1], ['Use Magic Device', 'cha', 1], ['Use Rope', 'dex'],
  ['Autohypnosis', 'wis', 1, 0, 0, 1], ['Psicraft', 'int', 1, 0, 0, 1], ['Use Psionic Device', 'cha', 1, 0, 0, 1],
].map(([name, abil, trained, acp, family, psionic]) => ({ name, abil, trained: !!trained, acp: acp || 0, family: !!family, psionic: !!psionic, id: E.slug(name) }));
D.SCHOOLS = ['abjuration', 'conjuration', 'divination', 'enchantment', 'evocation', 'illusion', 'necromancy', 'transmutation'];
D.KNOWLEDGE = ['Arcana', 'Architecture and Engineering', 'Dungeoneering', 'Geography', 'History', 'Local', 'Nature', 'Nobility and Royalty', 'Religion', 'The Planes', 'Psionics'];
// unconditional synergies: 5 ranks in [from] → +2 on [to]
D.SYNERGY = [['bluff', 'diplomacy'], ['bluff', 'intimidate'], ['bluff', 'sleight_of_hand'], ['handle_animal', 'ride'], ['jump', 'tumble'], ['knowledge_arcana', 'spellcraft'],
  ['knowledge_local', 'gather_information'], ['knowledge_nobility_and_royalty', 'diplomacy'], ['sense_motive', 'diplomacy'], ['survival', 'knowledge_nature'],
  ['tumble', 'balance'], ['tumble', 'jump'], ['knowledge_psionics', 'psicraft']];
// situational synergies, shown in the conditional list
D.SYNERGY_SIT = [['bluff', 'disguise', 'when acting in character'], ['craft', 'appraise', 'related items'], ['decipher_script', 'use_magic_device', 'scrolls'], ['escape_artist', 'use_rope', 'bindings'],
  ['handle_animal', 'wild empathy'], ['knowledge_architecture_and_engineering', 'search', 'secret doors and compartments'], ['knowledge_dungeoneering', 'survival', 'underground'],
  ['knowledge_geography', 'survival', 'keeping from getting lost'], ['knowledge_history', 'bardic knowledge'], ['knowledge_nature', 'survival', 'aboveground natural environments'],
  ['knowledge_religion', 'turning checks against undead'], ['knowledge_the_planes', 'survival', 'on other planes'], ['search', 'survival', 'following tracks'],
  ['spellcraft', 'use_magic_device', 'scrolls'], ['use_magic_device', 'spellcraft', 'deciphering scrolls'], ['use_rope', 'climb', 'with a rope'], ['use_rope', 'escape_artist', 'escaping rope bonds'],
  ['tumble', 'AC when fighting defensively (+3 instead of +2) and total defense (+6 instead of +4)']];
D.BONUS_TYPES = [
  ['untyped', 'Untyped', 'stack'], ['alchemical', 'Alchemical'], ['armor', 'Armor'], ['circumstance', 'Circumstance', 'stack'], ['competence', 'Competence'], ['deflection', 'Deflection'],
  ['dodge', 'Dodge', 'stack'], ['enhancement', 'Enhancement'], ['inherent', 'Inherent'], ['insight', 'Insight'], ['luck', 'Luck'], ['morale', 'Morale'], ['natural', 'Natural Armor'],
  ['profane', 'Profane'], ['racial', 'Racial', 'stack'], ['resistance', 'Resistance'], ['sacred', 'Sacred'], ['shield', 'Shield'], ['size', 'Size'], ['synergy', 'Synergy', 'stack'],
  ['divine', 'Divine'], ['epic', 'Epic'], ['mythic', 'Mythic'],
].map(([id, name, stack]) => ({ id, name, stack: stack || 'highest' }));
D.ACTIONS = [
  { id: 'standard', name: 'Standard', abbr: 'Std', per: '1', shape: 'circle', color: '#4caf50' },
  { id: 'move', name: 'Move', abbr: 'Move', per: '1', shape: 'triangle', color: '#e6b422' },
  { id: 'swift', name: 'Swift', abbr: 'Swift', per: '1', shape: 'diamond', color: '#ef7d32' },
  { id: 'immediate', name: 'Immediate', abbr: 'Imm', per: '1', shape: 'hex', color: '#b05cd6', uses: ['swift'], carry: true },
  // the table's rule: a full-round action uses up the standard and the swift action (moving stays separate)
  { id: 'fullround', name: 'Full-round', abbr: 'Full', per: '1', shape: 'square', color: '#d64545', uses: ['standard', 'swift'], needs: ['standard', 'swift'] },
  { id: 'free', name: 'Free', abbr: 'Free', per: '', shape: 'star', color: '#4aa3df' },
  { id: 'aoo', name: 'Attack of Opportunity', abbr: 'AoO', per: '1', shape: 'shield', color: '#9aa5b1' },
];

/* ---------- the 3.5 data on a character ---------- */
const abilBlank = () => ({ base: 10, inc: 0, inherent: 0, misc: 0, temp: 0, damage: 0, drain: 0 });
D.blank = () => ({
  v: 1, race: null, size: '', classes: [], abil: Object.fromEntries(D.ABIL.map((a) => [a, abilBlank()])),
  hp: { misc: 0, nonlethal: 0, method: 'max' }, bab: { misc: 0 },
  saves: { fort: { misc: 0, temp: 0, abil: 'con' }, ref: { misc: 0, temp: 0, abil: 'dex' }, will: { misc: 0, temp: 0, abil: 'wis' } },
  ac: { misc: 0, temp: 0 }, init: { misc: 0, temp: 0 }, grapple: { misc: 0, temp: 0 }, atk: { melee: { misc: 0, temp: 0 }, ranged: { misc: 0, temp: 0 } },
  speed: { land: null, misc: 0, temp: 0, swim: 0, climb: 0, fly: 0, flyMan: 'average', burrow: 0 },
  skills: {}, sr: { base: 0, misc: 0 }, pr: { base: 0 }, dr: [], er: [], immune: [], senses: [], langs: [], profs: [], conditional: [], boons: [],
  negLevels: 0, xp: 0, info: {}, carry: { quadruped: false, misc: 0 }, adj: {}, gear: { items: [], coins: { pp: 0, gp: 0, sp: 0, cp: 0 }, bankCoins: { pp: 0, gp: 0, sp: 0, cp: 0 } },
  body: { parts: [], injuries: [] }, spells: {}, flags: {},
});
D.ensure = (d) => {
  const b = D.blank();
  for (const k of Object.keys(b)) if (d[k] === undefined) d[k] = b[k];
  for (const a of D.ABIL) d.abil[a] = Object.assign(abilBlank(), d.abil[a] || {});
  for (const s of ['fort', 'ref', 'will']) d.saves[s] = Object.assign({}, b.saves[s], d.saves[s] || {});
  for (const k of ['hp', 'bab', 'ac', 'init', 'grapple', 'speed', 'sr', 'carry', 'gear', 'body']) d[k] = Object.assign({}, b[k], d[k] || {});
  d.atk = { melee: Object.assign({ misc: 0, temp: 0 }, (d.atk || {}).melee), ranged: Object.assign({ misc: 0, temp: 0 }, (d.atk || {}).ranged) };
  for (const k of ['dr', 'er', 'immune', 'vuln', 'senses', 'langs', 'profs', 'conditional', 'boons']) if (!Array.isArray(d[k])) d[k] = [];
  if (!Array.isArray(d.gear.items)) d.gear.items = [];
  d.gear.coins = Object.assign({ pp: 0, gp: 0, sp: 0, cp: 0 }, d.gear.coins || {});
  d.gear.bankCoins = Object.assign({ pp: 0, gp: 0, sp: 0, cp: 0 }, d.gear.bankCoins || {});
  if (!Array.isArray(d.body.parts)) d.body.parts = [];
  if (!Array.isArray(d.body.injuries)) d.body.injuries = [];
  for (const c of d.classes) { c.level = Math.max(0, Math.floor(num(c.level))); c.def = c.def || {}; }
  return d;
};
D.is = (ch) => !!(ch && ch.d35);

/* ---------- classes: BAB, saves, hit dice, columns ---------- */
const progBAB = (p, L) => (p === 'good' ? L : p === 'average' ? Math.floor((3 * L) / 4) : Math.floor(L / 2));
const progSave = (p, L) => (L <= 0 ? 0 : p === 'good' ? 2 + Math.floor(L / 2) : Math.floor(L / 3));
D.progBAB = progBAB; D.progSave = progSave;
const rowAt = (def, lv) => (def.table || []).find((r) => num(r.lvl) === lv) || null;
D.rowAt = rowAt;
D.skillBase = def => Number.isFinite(Number(def?.skillPts))&&def?.skillPts!=null ? Number(def.skillPts) : 2;
// the row that applies at a level: that level's row, or the highest row below it (homebrew tables can be sparse)
const rowFor = (def, lv) => { let best = null; for (const r of def.table || []) { const l = num(r.lvl); if (l <= lv && (!best || l > num(best.lvl))) best = r; } return best; };
D.rowFor = rowFor;
function classVal(def, lv, key, homebrew) {
  if (lv <= 0) return 0;
  const r = rowAt(def, lv);
  if (r && r[key] != null && /\d/.test(String(r[key]))) return firstInt(r[key]);
  const prog = def[key === 'bab' ? 'babProg' : key + 'Prog'] || def[key];
  const p = ['good', 'average', 'poor', 'full', 'medium', 'low', 'high'].includes(prog) ? { full: 'good', high: 'good', medium: 'average', low: 'poor' }[prog] || prog : (key === 'bab' ? 'average' : 'poor');
  // past the end of a homebrew table: keep growing from its last row
  const rows = (def.table || []).filter((x) => /\d/.test(String(x[key] ?? '')));
  if (homebrew && rows.length) {
    const last = rows[rows.length - 1], lastLv = num(last.lvl);
    if (lv > lastLv) return firstInt(last[key]) + (key === 'bab' ? progBAB(p, lv) - progBAB(p, lastLv) : progSave(p, lv) - progSave(p, lastLv));
  }
  return key === 'bab' ? progBAB(p, lv) : progSave(p, lv);
}
D.classVal = classVal;
D.calcClasses = (d) => (d.flags && d.flags.gestalt ? calcGestalt(d) : calcNormal(d));
/* Gestalt (Unearthed Arcana): two class tracks. "Choose the better progression from the two classes": each side is
   worked out like a normal (multi)class character and the better BAB and each better save are used, so a
   fighter 4 // wizard 4 has Fort +4 and Will +4. Hit points take the bigger hit die at each level (list order). */
// one gestalt side worked out like a normal character: SRD classes split into levels 1-20 and epic levels
function sideTotals(arr) {
  let budget = 20, epic = 0; const rows = [];
  for (const { c, i } of arr) {
    const def = c.def || {}, L = Math.max(0, Math.floor(num(c.level))), len = (def.table || []).length;
    const rules = !c.homebrew && len > 0 && len <= 20;
    let pre = L, ep = 0;
    if (rules) { pre = Math.min(L, budget, len); budget -= pre; ep = L - pre; epic += ep; }
    const lv = rules ? pre : L;
    rows.push({ i, lv, ep, bab: classVal(def, lv, 'bab', c.homebrew), fort: classVal(def, lv, 'fort', c.homebrew), ref: classVal(def, lv, 'ref', c.homebrew), will: classVal(def, lv, 'will', c.homebrew) });
  }
  const sum = (k) => rows.reduce((s, x) => s + x[k], 0);
  return { rows, epic, bab: sum('bab'), fort: sum('fort'), ref: sum('ref'), will: sum('will'), epicAtk: Math.ceil(epic / 2), epicSave: Math.floor(epic / 2) };
}
function calcGestalt(d) {
  const side = (s) => d.classes.map((c, i) => ({ c, i })).filter((x) => (x.c.side === 'B' ? 'B' : 'A') === s);
  const steps = (arr) => { const out = []; for (const { c, i } of arr) { const L = Math.max(0, Math.floor(num(c.level))); for (let lv = 1; lv <= L; lv++) out.push({ c, i, lv }); } return out; };
  const sa = side('A'), sb = side('B');
  const A = steps(sa), B = steps(sb);
  const total = (arr, key) => arr.reduce((t, { c }) => t + classVal(c.def || {}, Math.max(0, Math.floor(num(c.level))), key, c.homebrew), 0);
  const n = Math.max(A.length, B.length);
  let hpDice = 0;
  const perLevel = [];
  for (let k = 0; k < n; k++) {
    const a = A[k], b = B[k];
    const hdA = a ? num((a.c.def || {}).hd) || 8 : 0, hdB = b ? num((b.c.def || {}).hd) || 8 : 0;
    hpDice += Math.max(hdA, hdB);
    perLevel.push({ k: k + 1, a: a ? (a.c.name + ' ' + a.lv) : '—', b: b ? (b.c.name + ' ' + b.lv) : '—', hd: Math.max(hdA, hdB) });
  }
  const SA = sideTotals(sa), SB = sideTotals(sb);
  // Choose the better progression at each paired level, not the better whole track.
  const totals = { bab: 0, fort: 0, ref: 0, will: 0 }, fractional = !!(window.App && window.App.settings && window.App.settings.fractional), good = {};
  const rowsByIndex = new Map(SA.rows.concat(SB.rows).map(r => [r.i, r]));
  const eligible = s => s && s.lv <= rowsByIndex.get(s.i).lv;
  const inc = (s, key) => { const def=s.c.def||{}; return classVal(def,s.lv,key,s.c.homebrew)-classVal(def,s.lv-1,key,s.c.homebrew); };
  let epic = 0;
  for (let k=0;k<n;k++) {
    const options=[A[k],B[k]].filter(eligible);
    if (!options.length) { epic++; continue; }
    for (const key of Object.keys(totals)) {
      const ranked=options.map(s=>({s,delta:inc(s,key),rate: s.c.homebrew ? null : fracRate(s.c.def||{},key)}));
      ranked.sort((a,b)=>a.rate!=null && b.rate!=null && a.rate!==b.rate ? b.rate-a.rate : b.delta-a.delta);
      const best=ranked[0];
      if (fractional && best.rate!=null) { totals[key]+=best.rate; if(key!=='bab' && best.rate===0.5) good[key]=true; }
      else totals[key]+=best.delta;
    }
  }
  if(fractional) for(const key of Object.keys(totals)) totals[key]=Math.floor(totals[key]+1e-9)+(good[key]?2:0);
  const epicAtk=Math.ceil(epic/2), epicSave=Math.floor(epic/2);
  const rowOf = (i) => SA.rows.find((r) => r.i === i) || SB.rows.find((r) => r.i === i) || { lv: 0, ep: 0 };
  const list = d.classes.map((c, i) => { const def = c.def || {}, L = Math.max(0, Math.floor(num(c.level))); const row = rowFor(def, L), sr = rowOf(i);
    return { c, i, def, L, lv: sr.lv, ep: sr.ep, row, side: c.side === 'B' ? 'B' : 'A', bab: sr.bab != null ? sr.bab : classVal(def, L, 'bab', c.homebrew), fort: sr.fort != null ? sr.fort : classVal(def, L, 'fort', c.homebrew), ref: sr.ref != null ? sr.ref : classVal(def, L, 'ref', c.homebrew), will: sr.will != null ? sr.will : classVal(def, L, 'will', c.homebrew), hd: num(def.hd) || 8 }; });
  return { list, level: n, gestalt: true, sideA: A.length, sideB: B.length, perLevel, epic, epicAtk, epicSave, epicSaves: { fort: epicSave, ref: epicSave, will: epicSave },
    bab: totals.bab, fort: totals.fort, ref: totals.ref, will: totals.will, hpDice,
    sides: { A: { bab: SA.bab + SA.epicAtk, fort: SA.fort + SA.epicSave, ref: SA.ref + SA.epicSave, will: SA.will + SA.epicSave }, B: { bab: SB.bab + SB.epicAtk, fort: SB.fort + SB.epicSave, ref: SB.ref + SB.epicSave, will: SB.will + SB.epicSave } } };
}
function calcNormal(d) {
  let budget = 20, epic = 0;
  const list = d.classes.map((c, i) => {
    const def = c.def || {}, L = Math.max(0, Math.floor(num(c.level)));
    const len = (def.table || []).length;
    const rules = !c.homebrew && len > 0 && len <= 20;
    let pre = L, ep = 0;
    if (rules) { pre = Math.min(L, budget, len); budget -= pre; ep = L - pre; epic += ep; }
    const lv = rules ? pre : L;
    const row = rowFor(def, L);
    return { c, i, def, L, lv, ep, row, bab: classVal(def, lv, 'bab', c.homebrew), fort: classVal(def, lv, 'fort', c.homebrew), ref: classVal(def, lv, 'ref', c.homebrew), will: classVal(def, lv, 'will', c.homebrew), hd: num(def.hd) || 8 };
  });
  const level = list.reduce((s, x) => s + x.L, 0);
  const out = { list, level, epic, epicAtk: Math.ceil(epic / 2), epicSave: Math.floor(epic / 2), hpDice: list.reduce((s, x) => s + x.hd * x.L, 0),
    bab: list.reduce((s, x) => s + x.bab, 0), fort: list.reduce((s, x) => s + x.fort, 0), ref: list.reduce((s, x) => s + x.ref, 0), will: list.reduce((s, x) => s + x.will, 0) };
  // Unearthed Arcana fractional base bonuses (a table option in Settings): add the fractions, round down once,
  // and a good save's +2 is only gained once
  if (window.App && window.App.settings && window.App.settings.fractional && list.length > 1) {
    for (const key of ['bab', 'fort', 'ref', 'will']) {
      let sum = 0, whole = 0, good = false;
      for (const x of list) {
        const r = x.c.homebrew && (x.def.table||[]).length ? null : fracRate(x.def, key);
        if (r == null) { whole += x[key]; continue; }
        sum += r * x.lv; if (key !== 'bab' && r === 0.5 && x.lv > 0) good = true;
      }
      out[key] = Math.floor(sum + 1e-9) + whole + (good ? 2 : 0);
    }
    out.fractional = true;
  }
  return out;
}
function fracRate(def, key) {
  const prog = def[key === 'bab' ? 'babProg' : key + 'Prog'] || def[key];
  const p = { full: 'good', high: 'good', medium: 'average', low: 'poor' }[prog] || prog;
  if (key === 'bab') return p === 'good' ? 1 : p === 'average' ? 0.75 : p === 'poor' ? 0.5 : null;
  return p === 'good' ? 0.5 : p === 'poor' ? 1 / 3 : null;
}
D.charLevel = (d) => D.calcClasses(d).level;
D.level = (d) => D.charLevel(d) + (d.race && num(d.race.hd) || 0);
const colKey = (name) => E.slug(String(name).replace(/\d+$/, '')).replace(/^_+|_+$/g, '');

/* ---------- skills ---------- */
D.skillDefs = (d) => {
  const out = [];
  for (const s of D.SKILLS) {
    if (!s.family) { out.push(Object.assign({}, s, { key: s.id, label: s.name })); continue; }
    const subs = Object.entries(d.skills).filter(([k, v]) => k.startsWith(s.id + '_') && v).map(([k, v]) => ({ k, sub: v.sub || k.slice(s.id.length + 1).replace(/_/g, ' ') }));
    if (s.id === 'knowledge') for (const k of D.KNOWLEDGE) { const key = 'knowledge_' + E.slug(k); if (!subs.some((x) => x.k === key)) subs.push({ k: key, sub: k }); }
    if (!subs.length) subs.push({ k: s.id, sub: '' });
    for (const x of subs) out.push(Object.assign({}, s, { key: x.k, label: s.name + (x.sub ? ' (' + x.sub.replace(/\b[a-z]/g, (m) => m.toUpperCase()).replace(/\b(And|The|Of)\b/g, (w) => w.toLowerCase()) + ')' : ''), sub: x.sub }));
  }
  for (const [k, v] of Object.entries(d.skills)) if (v && v.custom && !out.some((x) => x.key === k)) out.push({ name: v.name || k, label: v.name || k, abil: v.abil || 'int', trained: !!v.trained, acp: v.acp || 0, key: k, id: k, custom: true });
  return out;
};
const normSkill = (s) => String(s || '').toLowerCase().replace(/\(([^)]*)\)/g, ' $1').replace(/[^a-z]+/g, ' ').trim();
D.isClassSkill = (d, sk) => {
  const v = d.skills[sk.key] || {};
  if (v.cs === true || v.cs === false) return v.cs;
  const want = normSkill(sk.label), fam = normSkill(sk.name);
  for (const c of d.classes) {
    for (const cs of (c.def && c.def.classSkills) || []) {
      const n = normSkill(cs);
      if (n === want || n === fam) return true;
      if (n.startsWith(fam + ' ') && /all|any/.test(n)) return true; // "Knowledge (all skills, taken individually)"
      if (sk.sub && n === normSkill(sk.name + ' ' + sk.sub)) return true;
    }
  }
  // class skills a cleric domain adds (Knowledge for the Knowledge domain, Survival for Travel…)
  for (const cs of (window.Spells35 && window.Spells35.extraCS(d)) || []) { const n = normSkill(cs); if (n === want || n === fam || (n.startsWith(fam + ' ') && /all|any/.test(n))) return true; }
  return !!v.sheetCS;
};

/* ---------- gear helpers ---------- */
D.equipped = (d) => (d.gear.items || []).filter((it) => it.equipped && !it.broken);
D.armorWorn = (d) => D.equipped(d).find((it) => it.armor && it.armor.kind && it.armor.kind !== 'shield') || null;
D.shieldWorn = (d) => D.equipped(d).find((it) => it.armor && it.armor.kind === 'shield') || null;
D.itemWeight = (it) => {
  const w = num(it.weight) * Math.max(0, num(it.qty ?? 1) || (it.qty === 0 ? 0 : 1));
  if (it.holds && it.extradim) return num(it.weight);
  return w;
};
D.coinWeight = (c) => (num(c.pp) + num(c.gp) + num(c.sp) + num(c.cp)) / 50;
D.carried = (d) => {
  // weight you carry: everything not inside an extradimensional container (bags of holding weigh only themselves)
  const items = d.gear.items || [];
  const byId = Object.fromEntries(items.map((x) => [x.id, x]));
  const xd = (p) => !!(p.extradim || (p.container && (p.container.extradim || p.container.extradimensional)));
  const inExtradim = (it) => { let p = it.in ? byId[it.in] : null; let guard = 0; while (p && guard++ < 20) { if (xd(p)) return true; p = p.in ? byId[p.in] : null; } return false; };
  const gone = (it) => { let p = it, guard = 0; while (p && guard++ < 20) { if (p.stored || p.dropped) return true; p = p.in ? byId[p.in] : null; } return false; };
  let w = 0;
  for (const it of items) { if (gone(it) || inExtradim(it)) continue; w += num(it.weight) * (it.qty == null ? 1 : Math.max(0, num(it.qty))); }
  const coinsIn = d.gear.coinsIn ? byId[d.gear.coinsIn] : null;
  if (!(coinsIn && (xd(coinsIn) || inExtradim(coinsIn) || gone(coinsIn)))) w += D.coinWeight(d.gear.coins);
  for (const it of items) if (it.coins && !gone(it) && !xd(it) && !inExtradim(it)) w += D.coinWeight(it.coins);
  return Math.round(w * 100) / 100;
};
/* Taking damage the 3.5 way, every step recorded so the player can see why.
   type: untyped, slashing, piercing, bludgeoning, fire, cold, acid, electricity, sonic, force, positive, negative.
   bypass: what the weapon counts as (magic, silver, cold iron, adamantine, good, evil, lawful, chaotic, epic).
   Order: immunity, then damage reduction (physical damage only, the best one the weapon doesn't get past) or
   energy resistance (the best matching one; resistances don't stack), then vulnerability (+50% of what's left). */
D.DAMAGE_TYPES = ['untyped', 'slashing', 'piercing', 'bludgeoning', 'fire', 'cold', 'acid', 'electricity', 'sonic', 'force', 'positive', 'negative'];
D.PHYSICAL = ['slashing', 'piercing', 'bludgeoning'];
D.ENERGY = ['fire', 'cold', 'acid', 'electricity', 'sonic'];
D.BYPASS = ['magic', 'silver', 'cold iron', 'adamantine', 'good', 'evil', 'lawful', 'chaotic', 'epic'];
D.resolveDamage = (ch, amount, opts = {}) => {
  const d = ch.d35 || {}, auto = d.auto || {}, type = String(opts.type || 'untyped').toLowerCase();
  const n0 = Math.max(0, Math.floor(Number(amount) || 0)), steps = [{ label: n0 + ' ' + (type === 'untyped' ? 'damage' : type + ' damage'), v: n0 }];
  const low = (x) => String(typeof x === 'string' ? x : (x && (x.text || x.type)) || '').toLowerCase();
  const immune = (d.immune || []).concat(auto.immune || []).map(low);
  const isImmune = immune.some((t) => new RegExp('\\b' + type + '\\b').test(t) || (D.ENERGY.includes(type) && /\ball energy\b|\benergy\b(?! drain)/.test(t)));
  if (type !== 'untyped' && isImmune) { steps.push({ label: 'Immune to ' + type, v: -n0 }); return { taken: 0, steps }; }
  let n = n0;
  if (D.PHYSICAL.includes(type) || type === 'physical') {
    const has = new Set((opts.bypass || []).map((x) => String(x).toLowerCase()).concat([type]));
    if (has.has('epic')) has.add('magic');
    const beats = (by) => { by = String(by || '—').toLowerCase().trim(); if (!by || by === '—' || by === '-') return false; const parts = by.split(/\s+(and|or)\s+/); const words = parts.filter((x, i) => i % 2 === 0).map((x) => x.trim()); return / or /.test(by) ? words.some((w) => has.has(w)) : words.every((w) => has.has(w)); };
    const lines = (d.dr || []).concat(auto.dr || []).filter((x) => !beats(x.by)).sort((a, b) => (Number(b.amt) || 0) - (Number(a.amt) || 0));
    if (lines.length && n > 0) { const cut = Math.min(n, Number(lines[0].amt) || 0); if (cut) { steps.push({ label: 'Damage reduction ' + lines[0].amt + '/' + (lines[0].by || '—'), v: -cut }); n -= cut; } }
  } else if (type !== 'untyped') {
    const res = (d.er || []).concat(auto.er || []).filter((x) => { const t = String(x.type || '').toLowerCase(); return t === type || t === 'all' || t === 'energy' || t === 'all energy'; }).sort((a, b) => (Number(b.amt) || 0) - (Number(a.amt) || 0));
    if (res.length && n > 0) { const cut = Math.min(n, Number(res[0].amt) || 0); if (cut) { steps.push({ label: 'Resistance to ' + type + ' ' + res[0].amt, v: -cut }); n -= cut; } }
  }
  const vuln = (d.vuln || []).concat(auto.vuln || []).map(low);
  if (type !== 'untyped' && n > 0 && vuln.some((t) => new RegExp('\\b' + type + '\\b').test(t))) { const add = Math.floor(n / 2); steps.push({ label: 'Vulnerable to ' + type + ' (+50%)', v: add }); n += add; }
  return { taken: Math.max(0, n), steps };
};
D.loadInfo = (ch, V) => {
  const d = ch.d35;
  const str = V && V.stats.str ? V.stats.str.value : num(d.abil.str.base);
  const sz = D.size(D.sizeName(d));
  const mult = (d.carry.quadruped ? sz.quad : sz.carry) * (1 + num(d.carry.misc) / 100);
  const heavy = Math.floor(D.heavyLoad(str) * mult), light = Math.floor(heavy / 3), medium = Math.floor((2 * heavy) / 3);
  const w = D.carried(d);
  const cat = w <= light ? 'light' : w <= medium ? 'medium' : w <= heavy ? 'heavy' : 'over';
  return { str, light, medium, heavy, liftOver: heavy, liftOff: heavy * 2, push: heavy * 5, weight: w, cat, maxDex: cat === 'medium' ? 3 : cat === 'heavy' || cat === 'over' ? 1 : null, acp: cat === 'medium' ? -3 : cat === 'heavy' || cat === 'over' ? -6 : 0, run: cat === 'heavy' || cat === 'over' ? 3 : 4 };
};
D.sizeName = (d) => d.size || (d.race && d.race.size) || 'Medium';

/* ---------- sync: build the engine's stats, features, pools and attacks ---------- */
const SYS_SECTIONS = ['Abilities', 'Combat', 'Saves', 'Defense', 'Movement', 'Skills', 'Casting'];
D.SYS_SECTIONS = SYS_SECTIONS;
const T = (label, o) => Object.assign({ label }, o);
let curD = null;
const adjT = (id) => T('From your sheet', { path: 'adj.' + id, hb: true, hint: ((curD && curD.adjNote) || {})[id] || '' });
/* the race + class line under the name: built from the sheet, so it can never drift from the real classes.
   Gestalt shows each side (A // B); a racial class with no side sits with side A. A line the player typed stays. */
D.classLine = (ch) => {
  const d = ch && ch.d35; if (!d) return ch ? ch.subtitle || '' : '';
  const cls = (d.classes || []).filter((c) => c && c.name && num(c.level) > 0);
  const lab = (list) => list.map((c) => c.name + ' ' + c.level).join(' / ');
  let txt;
  if (d.flags && d.flags.gestalt) { const a = cls.filter((c) => c.side !== 'B'), b = cls.filter((c) => c.side === 'B'); txt = [lab(a), lab(b)].filter(Boolean).join(' // '); }
  else txt = lab(cls);
  return [d.race && d.race.name ? d.race.name : '', txt].filter(Boolean).join(' ');
};
D.sync = (ch) => {
  if (!ch.d35) return;
  curD = ch.d35;
  const d = D.ensure(ch.d35);
  if (!ch.subtitleCustom) ch.subtitle = D.classLine(ch);
  const cc = D.calcClasses(d);
  if (window.FX35 && window.FX35.preflags) window.FX35.preflags(ch, d, cc);
  const charLevel = cc.level, hd = charLevel + num(d.race && d.race.hd);
  const sz = D.size(D.sizeName(d));
  const armor = D.armorWorn(d), shield = D.shieldWorn(d);
  const loadGuess = D.loadInfo(ch, null);
  const stats = [];
  const S = (o) => { stats.push(Object.assign({ base: 0, formula: '', mod: '', tags: [], display: 'num', suffix: '', pin: false, desc: '', sys: true }, o)); };
  // hidden numbers other formulas use
  S({ id: 'level', name: 'Character level', abbr: 'Lvl', base: charLevel, section: 'Hidden' });
  S({ id: 'hd', name: 'Hit dice', abbr: 'HD', base: hd, section: 'Hidden' });
  S({ id: 'monklevel', name: 'Monk level', base: d.classes.filter((c) => String(c.def && c.def.srdId || c.key || '').toLowerCase() === 'monk').reduce((t, c) => t + (Number(c.level) || 0), 0), section: 'Hidden', desc: 'Monk class levels (Stunning Fist uses).' });
  S({ id: 'neglevels', name: 'Negative levels', base: 0, terms: [T('Negative levels', { path: 'negLevels' })], section: 'Hidden' });
  S({ id: 'elevel', name: 'Effective level', formula: '@level - @neglevels', section: 'Hidden' });
  for (const x of cc.list) {
    const ck = 'c' + x.i;
    S({ id: ck + '_lvl', name: (x.c.name || 'Class') + ' level', base: x.L, section: 'Hidden' });
    const cols = (x.row && x.row.cols) || {};
    for (const [cn, cv] of Object.entries(cols)) { if (/\d/.test(cv) && !/d\d/.test(cv)) S({ id: ck + '_' + colKey(cn), name: (x.c.name || 'Class') + ': ' + cn, base: firstInt(cv), section: 'Hidden' }); }
  }
  // abilities
  const race = d.race || {};
  for (const a of D.ABIL) {
    const ra = num((race.abil || {})[a]);
    S({ id: a, name: D.ABIL_NAME[a], abbr: D.ABIL_ABBR[a], mod: 'floor((@value-10)/2)', tags: ['ability'], section: 'Abilities', display: 'score', pin: false,
      terms: [T('Base score', { path: 'abil.' + a + '.base', edit: true }), ra ? T('Race (' + (race.name || 'race') + ')', { v: ra }) : null, T('Level-up increases', { path: 'abil.' + a + '.inc', edit: true }),
        T('Inherent', { path: 'abil.' + a + '.inherent', edit: true }), num((d.autoInc || {})[a]) ? T('Feats', { v: num(d.autoInc[a]) }) : null, T('Misc', { path: 'abil.' + a + '.misc', edit: true }), adjT(a),
        T('Drain', { path: 'abil.' + a + '.drain', neg: true, edit: true }), T('Damage', { path: 'abil.' + a + '.damage', neg: true, temp: true, edit: true }), T('Temp', { path: 'abil.' + a + '.temp', temp: true, edit: true })].filter(Boolean) });
  }
  // AC parts that come from gear and load
  const lo = loadGuess;
  const caps = [armor && armor.armor.maxDex !== '' && armor.armor.maxDex != null && /\d/.test(armor.armor.maxDex) ? firstInt(armor.armor.maxDex) : null, shield && /\d/.test(shield.armor.maxDex || '') ? firstInt(shield.armor.maxDex) : null, lo.maxDex].filter((x) => x != null);
  S({ id: 'uncanny', name: 'Uncanny dodge', base: d.flags && d.flags.uncannyDodge ? 1 : 0, section: 'Hidden', desc: '1 when you keep your Dex bonus while flat-footed.' });
  S({ id: 'maxdex', name: 'Max Dex bonus', base: caps.length ? Math.min(...caps) : 99, section: 'Hidden', desc: 'From armor, shield and load.' });
  const acpArmor = (armor ? num(armor.armor.acp) : 0) + (shield ? num(shield.armor.acp) : 0);
  S({ id: 'acp', name: 'Armor check penalty', base: Math.min(acpArmor, lo.acp), section: 'Hidden', desc: 'The worse of your armor and shield penalty or your load penalty.' });
  S({ id: 'asf', name: 'Arcane spell failure', base: (armor ? firstInt(armor.armor.asf) : 0) + (shield ? firstInt(shield.armor.asf) : 0), suffix: '%', section: 'Casting' });
  const unarmored = !armor && !shield && lo.cat === 'light' ? 1 : 0;
  S({ id: 'unarmored', name: 'Unarmored and unencumbered', base: unarmored, section: 'Hidden' });
  const slowArmor = (armor && ['medium', 'heavy'].includes(armor.armor.kind)) || lo.cat !== 'light';
  S({ id: 'slowed', name: 'Slowed by armor or load', base: slowArmor && !(race.noArmorSlow || d.flags.noArmorSlow) ? 1 : 0, section: 'Hidden' });
  // combat
  // monsters as races: racial Hit Dice give base attack and base saves by creature type (SRD), natural armor goes on AC
  const rHD = num(race.hd), rTerm = (k) => {
    if (!rHD) return null;
    const v = k === 'bab' ? (race.rbab != null ? num(race.rbab) : Math.floor(rHD * 0.75)) : (race.rsaves && race.rsaves[k] != null ? num(race.rsaves[k]) : Math.floor(rHD / 3));
    return T('Racial Hit Dice (' + rHD + ' HD' + (race.ctype ? ' ' + race.ctype : '') + ')', { v, hint: race.name || '' });
  };
  const natT = () => (num(race.nat) ? [T('Natural armor (' + (race.name || 'race') + ')', { v: num(race.nat), hint: 'Racial natural armor; stacks with things that improve natural armor' })] : []);
  S({ id: 'bab', name: 'Base Attack Bonus', abbr: 'BAB', display: 'signed', section: 'Combat', terms: [rTerm('bab'), T('Classes', { v: cc.bab, hint: cc.list.map((x) => (x.c.name || 'Class') + ' ' + x.L + ': ' + sgn(x.bab)).join(' · ') }), cc.epicAtk ? T('Epic attack bonus', { v: cc.epicAtk }) : null, T('Misc', { path: 'bab.misc', edit: true }), adjT('bab')].filter(Boolean) });
  // Losing the Dex bonus is worked out once here, however many conditions cause it (SRD: you just don't get the bonus;
  // it isn't taken away again per condition). Dodge bonuses go with it. Penalties from low Dex always stay.
  const DEN = 'min(1, @nodex + @nodexff * (1 - @uncanny))', DENFF = 'min(1, @nodex)';
  const dexF = (den) => 'min(@dex.mod, @maxdex) - max(0, min(@dex.mod, @maxdex)) * ' + den;
  const acTerms = (ff) => [T('Base', { v: 10 }), T('Dex', { f: ff ? (d.flags.uncannyDodge ? dexF(DENFF) : 'min(0, @dex.mod)') : dexF(DEN) }), sz.ac ? T('Size (' + sz.name + ')', { v: sz.ac }) : null, T('Misc', { path: 'ac.misc', edit: true }), T('Temp', { path: 'ac.temp', temp: true, edit: true })].filter(Boolean);
  S({ id: 'nodex', name: 'Dex bonus denied', base: 0, section: 'Hidden', desc: 'Above 0 when a condition takes away your Dex bonus to AC (blinded, stunned, pinned, cowering).' });
  S({ id: 'nodexff', name: 'Flat-footed', base: 0, section: 'Hidden', desc: 'Above 0 when flat-footed; uncanny dodge keeps the Dex bonus.' });
  S({ id: 'acdodge', name: 'Dodge bonuses to AC', section: 'Hidden', alsoKeys: ['ac'], onlyBt: ['dodge'], terms: [], desc: 'Lost together with the Dex bonus.' });
  const dodgeT = (den) => T('Dodge lost with Dex', { f: '-@acdodge * ' + den });
  S({ id: 'ac', name: 'Armor Class', abbr: 'AC', tags: ['defense'], section: 'Defense', pin: true, terms: acTerms(false).concat(natT(), [dodgeT(DEN), adjT('ac')]) });
  S({ id: 'touch', name: 'Touch AC', abbr: 'Touch', tags: ['defense'], section: 'Defense', pin: true, alsoKeys: ['ac'], excludeBt: ['armor', 'shield', 'natural'], terms: acTerms(false).concat([dodgeT(DEN), adjT('touch')]) });
  S({ id: 'ff', name: 'Flat-Footed AC', abbr: 'Flat', tags: ['defense'], section: 'Defense', pin: true, alsoKeys: ['ac'], excludeBt: ['dodge'], terms: acTerms(true).concat(natT(), [adjT('ff')]) });
  for (const [k, name, abbr] of [['fort', 'Fortitude', 'Fort'], ['ref', 'Reflex', 'Ref'], ['will', 'Will', 'Will']]) {
    const ab = d.saves[k].abil || { fort: 'con', ref: 'dex', will: 'wis' }[k];
    S({ id: k, name, abbr, display: 'signed', tags: ['save'], section: 'Saves', pin: true,
      terms: [rTerm(k), T('Base (classes)', { v: cc[k], hint: cc.list.map((x) => (x.c.name || 'Class') + ' ' + x.L + ': ' + sgn(x[k])).join(' · ') }), (cc.epicSaves ? cc.epicSaves[k] : cc.epicSave) ? T('Epic save bonus', { v: cc.epicSaves ? cc.epicSaves[k] : cc.epicSave }) : null, T(D.ABIL_ABBR[ab], { f: '@' + ab + '.mod' }),
        T('Misc', { path: 'saves.' + k + '.misc', edit: true }), T('Temp', { path: 'saves.' + k + '.temp', temp: true, edit: true }), adjT(k), T('Negative levels', { f: '-@neglevels' })].filter(Boolean) });
  }
  S({ id: 'init', name: 'Initiative', abbr: 'Init', display: 'signed', section: 'Combat', pin: true, terms: [T('Dex', { f: '@dex.mod' }), T('Misc', { path: 'init.misc', edit: true }), T('Temp', { path: 'init.temp', temp: true, edit: true }), adjT('init')] });
  const atkLine = (id, name, abbr, ab, extra) => S(Object.assign({ id, name, abbr, display: 'signed', tags: ['attack', id === 'ranged' ? 'ranged-line' : 'melee-line'], section: 'Combat', pin: id !== 'grapple',
    terms: [T('BAB', { f: '@bab' }), T(D.ABIL_ABBR[ab], { f: '@' + ab + '.mod' }), sz.ac && id !== 'grapple' ? T('Size', { v: sz.ac }) : null, id === 'grapple' && sz.grapple ? T('Special size', { v: sz.grapple }) : null,
      T('Misc', { path: (id === 'grapple' ? 'grapple' : 'atk.' + (id === 'ranged' ? 'ranged' : 'melee')) + '.misc', edit: true }), T('Temp', { path: (id === 'grapple' ? 'grapple' : 'atk.' + (id === 'ranged' ? 'ranged' : 'melee')) + '.temp', temp: true, edit: true }), adjT(id), T('Negative levels', { f: '-@neglevels' })].filter(Boolean) }, extra || {}));
  atkLine('melee', 'Melee Attack', 'Melee', 'str');
  atkLine('finesse', 'Finesse Attack', 'Finesse', 'dex', { pin: false });
  atkLine('ranged', 'Ranged Attack', 'Ranged', 'dex');
  atkLine('grapple', 'Grapple', 'Grapple', 'str');
  S({ id: 'sr', name: 'Spell Resistance', abbr: 'SR', section: 'Defense', pin: true, terms: [T('Base', { path: 'sr.base', edit: true }), T('Misc', { path: 'sr.misc', edit: true })] });
  S({ id: 'pr', name: 'Power Resistance', abbr: 'PR', section: 'Defense', terms: [T('Base', { path: 'pr.base', edit: true })] });
  // movement
  S({ id: 'speed', name: 'Speed before armor', abbr: 'Spd', tags: ['speed'], section: 'Hidden', display: 'ft', terms: [T(d.speed.land != null ? 'Base (set by you)' : 'Base (' + (race.name || 'race') + ')', d.speed.land != null ? { path: 'speed.land', edit: true } : { v: num(race.speed) || 30 }), T('Misc', { path: 'speed.misc', edit: true })] });
  S({ id: 'land', name: 'Land Speed', abbr: 'Speed', section: 'Movement', display: 'ft', pin: true, terms: [T('Speed', { f: '@speed' }), T('Armor and load', { f: '@slowed ? slow(@speed) - @speed : 0' }), T('Temp', { path: 'speed.temp', temp: true, edit: true }), adjT('land')] });
  for (const [k, name] of [['swim', 'Swim Speed'], ['climb', 'Climb Speed'], ['fly', 'Fly Speed'], ['burrow', 'Burrow Speed']]) S({ id: k, name, abbr: name.split(' ')[0], section: 'Movement', display: 'ft', tags: ['speed-' + k], terms: [T('Base', { path: 'speed.' + k, edit: true })] });
  // hit points
  const hpDice = cc.hpDice + num(race.hd) * (num(race.hdSize) || 8);
  S({ id: 'hp_max', name: 'Max HP', abbr: 'HP', section: 'Hidden', terms: [T('Hit dice (max every level)', { v: hpDice, hint: cc.gestalt ? 'Gestalt: the bigger die each level' : cc.list.map((x) => (x.c.name || 'Class') + ' ' + x.L + ' × d' + x.hd).join(' · ') }), T('Con', { f: '@con.mod * @hd' }), T('Misc', { path: 'hp.misc', edit: true }), T('Negative levels', { f: '-5 * @neglevels', hint: 'SRD: −5 hit points per negative level' }), adjT('hp')] });
  // skills
  const defs = D.skillDefs(d);
  const ranksOf = (key) => num((d.skills[key] || {}).ranks);
  const syn = {};
  for (const [from, to] of D.SYNERGY) if (ranksOf(from) >= 5) syn[to] = (syn[to] || []).concat(from);
  for (const sk of defs) {
    if (sk.key === 'knowledge') continue;
    const id = 'sk_' + sk.key, v = d.skills[sk.key] || {};
    const ab = v.abil || sk.abil;
    const synFrom = syn[sk.key] || [];
    S({ id, name: sk.label, display: 'signed', tags: ['skill', 'skill-' + ab], section: 'Skills', desc: sk.trained ? 'Trained only.' : '',
      terms: [T('Ranks', { path: 'skills.' + sk.key + '.ranks', edit: true }), ranksOf(sk.key) % 1 ? T('Half rank (no bonus until it makes a full rank)', { v: -(ranksOf(sk.key) % 1) }) : null, ab !== 'none' ? T(D.ABIL_ABBR[ab] || ab, { f: '@' + ab + '.mod' }) : null, sk.key === 'hide' && sz.hide ? T('Size', { v: sz.hide }) : null,
        sk.acp ? T(sk.acp === 2 ? 'Armor check ×2' : 'Armor check', { f: (sk.acp === 2 ? '2*' : '') + '@acp' }) : null, synFrom.length ? T('Synergy', { v: 2 * synFrom.length, hint: synFrom.map((f) => '5+ ranks in ' + f.replace(/_/g, ' ')).join(', ') }) : null,
        T('Misc', { path: 'skills.' + sk.key + '.misc', edit: true }), T('Temp', { path: 'skills.' + sk.key + '.temp', temp: true, edit: true }), adjT(id), T('Negative levels', { f: '-@neglevels' })].filter(Boolean) });
  }
  // spellcasting numbers per casting class
  for (const x of cc.list) {
    const cast = x.def.cast; if (!cast || !cast.abil) continue;
    const ck = 'c' + x.i;
    S({ id: ck + '_cl', name: (x.c.name || 'Class') + ' caster level', abbr: 'CL', section: 'Casting', terms: [T('Class level', { v: (cast.clHalf || (num(cast.clAdj) === -3 && /^(Pal|Rgr)$/.test(cast.list || ''))) ? Math.floor(x.L / 2) : Math.max(0, x.L + num(cast.clAdj)) }), T('Misc', { path: 'spells.' + ck + '.clMisc', edit: true }), T('Negative levels', { f: '-@neglevels' })] });
    S({ id: ck + '_dc', name: (x.c.name || 'Class') + ' save DC base', section: 'Casting', terms: [T('Base', { v: 10 }), T(D.ABIL_ABBR[cast.abil], { f: '@' + cast.abil + '.mod' }), T('Misc', { path: 'spells.' + ck + '.dcMisc', edit: true })], desc: 'Add the spell level.' });
  }
  for (const sc of D.SCHOOLS) S({ id: 'dc_' + sc, name: 'DC bonus: ' + sc, base: 0, section: 'Hidden' });
  S({ id: 'dc_all', name: 'DC bonus: all spells', base: 0, section: 'Hidden' });
  S({ id: 'clsr', name: 'Caster level checks vs SR', base: 0, section: 'Hidden' });
  S({ id: 'heavy', name: 'Heavy armor or load', base: (armor && armor.armor.kind === 'heavy') || lo.cat === 'heavy' || lo.cat === 'over' ? 1 : 0, section: 'Hidden' });
  S({ id: 'medarmor', name: 'Medium or heavy armor', base: armor && ['medium', 'heavy'].includes(armor.armor.kind) ? 1 : 0, section: 'Hidden' });
  S({ id: 'shielded', name: 'Using a shield', base: shield ? 1 : 0, section: 'Hidden' });
  S({ id: 'armored', name: 'Wearing armor', base: armor ? 1 : 0, section: 'Hidden' });
  S({ id: 'turn_extra', name: 'Extra turning', base: 0, section: 'Hidden' });
  S({ id: 'tumble5', name: '5 ranks in Tumble', base: ranksOf('tumble') >= 5 ? 1 : 0, section: 'Hidden' });
  // a class save DC for non-casters whose features use one (10 + half the class level + ability), e.g. homebrew martial classes
  for(const x of cc.list)for(const rule of x.def.dcRules||[]){if(D.ABIL.includes(rule.ability))S({id:'c'+x.i+'_dc_'+E.slug(rule.name),name:rule.name+' DC',section:'Casting',terms:[T('Base',{v:rule.base}),T('Class level',{v:x.L}),T(D.ABIL_ABBR[rule.ability],{f:'@'+rule.ability+'.mod'})]});}
  for (const x of cc.list) if (x.def.dcAbil && !(x.def.cast && x.def.cast.abil) && D.ABIL.includes(x.def.dcAbil)) S({ id: 'c' + x.i + '_dc', name: (x.c.name || 'Class') + ' save DC', section: 'Hidden', terms: [T('Base', { v: 10 }), T('Half class level', { v: Math.floor(x.L / 2) }), T(D.ABIL_ABBR[x.def.dcAbil], { f: '@' + x.def.dcAbil + '.mod' })], desc: x.def.dcText || '' });
  // replace system stats, keep the player's own
  const ids = new Set(stats.map((s) => s.id));
  const keepUser = ch.stats.filter((s) => !s.sys && !ids.has(s.id));
  ch.stats = stats.map((s) => E.blankStat(s)).concat(keepUser);
  ch.sections = SYS_SECTIONS.concat(ch.sections.filter((s) => !SYS_SECTIONS.includes(s) && s !== 'Hidden'));
  if (!ch.sections.includes('Other')) ch.sections.push('Other');
  // rules: bonus types, actions, rests
  for (const b of D.BONUS_TYPES) if (!ch.bonusTypes.some((x) => x.id === b.id)) ch.bonusTypes.push(Object.assign({}, b));
  // 0.3.39: Stunning Fist saved before monks got 1 use per monk level. Only the untouched old formula is updated.
  for (const f of ch.features) if (f.origin && f.origin.type === 'feat' && f.origin.id === 'stunning-fist' && f.uses && f.uses.max === 'max(1, floor(@level/4))') f.uses.max = 'max(1, @monklevel + floor((@level - @monklevel)/4))';
  for (const a of D.ACTIONS) { const ex = ch.actionTypes.find((x) => x.id === a.id); if (!ex) ch.actionTypes.push(Object.assign({}, a)); else if (a.id === 'fullround') { ex.uses = a.uses.slice(); ex.needs = a.needs.slice(); } }
  for (const r of [{ id: 'rest', name: '8-Hour Rest', endTemp: true }, { id: 'dawn', name: 'New Day (Dawn)' }]) if (!ch.refreshes.some((x) => x.id === r.id)) ch.refreshes.push(r);
  // hit point pool
  let hp = ch.pools.find((p) => p.kind === 'health');
  if (!hp) { hp = E.blankPool({ id: 'hp', name: 'Hit Points', abbr: 'HP', kind: 'health', color: '#c0392b', refresh: { rest: '@level' } }); ch.pools.unshift(hp); }
  hp.max = '@hp_max';
  if(typeof d.flags.house?.fullRest==='boolean')hp.refresh.rest=d.flags.house.fullRest?'full':'@level';
  if(d.flags.house?.stacking)for(const b of ch.bonusTypes)if(typeof d.flags.house.stacking[b.id]==='boolean')b.stack=d.flags.house.stacking[b.id]?'stack':'highest';
  // spell slots and power points for each casting class (max follows the class level and casting ability)
  const wantPools = new Set();
  for(const x of cc.list)for(const r of x.def.resources||[]){
    const id='hb_'+E.slug(x.c.id||x.c.key||x.c.name)+'_'+E.slug(r.abbr||r.name),perm=x.L>=r.permanentAt;
    wantPools.add(id); let p=ch.pools.find(q=>q.id===id);
    if(!p){p=E.blankPool({id,cur:r.start,color:'#d9973e',display:'bar',hud:true});ch.pools.push(p);}
    const rank=r.ranges.find(z=>x.L>=z.min&&x.L<=z.max)||r.ranges.filter(z=>z.min<=x.L).at(-1);
    Object.assign(p,{name:r.name,abbr:r.abbr,max:String(r.max),sys:true,nonSpendable:true,progression:{level:x.L,roundCap:r.roundCap,permanent:perm,idleRounds:r.idleRounds,wounded:r.wounded},desc:'Confirmed qualifying events only. Not spent; see class document.'});
    if(perm)p.cur=r.max;
    if(r.recovery){const rr=r.recovery,rankRP=rr.ranks.filter(z=>z.level<=x.L).at(-1)||{extra:0,gain:0};const rid=id+'_rp';wantPools.add(rid);let q=ch.pools.find(v=>v.id===rid);if(!q){q=E.blankPool({id:rid,cur:99999,color:'#668dcc'});ch.pools.push(q);}Object.assign(q,{name:rr.name,abbr:rr.abbr,max:rr.mult+'*'+x.L+'+@int.mod+'+(rr.base+rankRP.extra),refresh:{rest:'full'},sys:true,hud:!rankRP.unlimited,desc:rankRP.unlimited?'Unlimited usage at this level':'Maximum follows class level; recovered on rest and qualifying sword hit.'});p.progression.recoveryPool=rid;p.progression.recovery=rankRP.gain;}
    p.progression.rank=rank;
    if(x.def.valtarranExpanded===1&&r.fightingSpiritTables){p.progression.fightingSpiritTables=r.fightingSpiritTables;p.progression.level3Reference=r.level3Reference;p.progression.start=r.start;p.progression.step=r.step;p.desc='Fighting Spirit — click to view the full threshold table. Not spent.';}
  }
  for(const x of cc.list){
    const key='hb_'+E.slug(x.c.id||x.c.key||x.c.name);
    for(const r of x.def.dailyPools||[]){
      if(!Number.isSafeInteger(r.factor)||r.factor<0||!Number.isSafeInteger(r.first)||r.first<0||!Number.isSafeInteger(r.perDay)||r.perDay<0)continue;
      const id=key+'_daily_'+E.slug(r.name),max=x.L===1?r.first:r.factor*x.L*(x.L-1);if(!Number.isSafeInteger(max)||max<0)continue;wantPools.add(id);
      let p=ch.pools.find(v=>v.id===id);if(!p){p=E.blankPool({id,cur:max,color:'#d9973e',hud:true});ch.pools.push(p);}
      if(r.refillOnLevel&&p.classPoolLevel!=null&&x.L>p.classPoolLevel)p.cur=max;
      p.cur=Math.min(max,Math.max(0,num(p.cur)));Object.assign(p,{name:r.name,abbr:r.abbr,max:String(max),classPoolLevel:x.L,sys:true,refresh:{dawn:String(r.perDay)},desc:'Separate from character XP. Confirm crafting expenditures manually.'});
    }
    const inf=x.def.infusionSlots;
    if(inf&&inf.ability==='int'&&Array.isArray(inf.rows)){
      const row=inf.rows[Math.min(x.L,inf.cap,inf.rows.length)-1]||[];
      for(let i=0;i<6;i++){const base=row[i],L=i+1;if(!Number.isInteger(base)||base<0)continue;const id=key+'_infusion_'+L;wantPools.add(id);let p=ch.pools.find(v=>v.id===id);if(!p){p=E.blankPool({id,cur:999,kind:'slots',display:'pips',color:'#6c5ce7',hud:true});ch.pools.push(p);}
      Object.assign(p,{name:x.c.name+' infusion '+L,abbr:'Inf '+L,max:'if(@int >= '+(10+L)+', '+base+' + if(@int.mod >= '+L+', 1 + floor((@int.mod - '+L+') / 4), 0), 0)',kind:'slots',refresh:{rest:'full'},sys:true,desc:'Daily infusion slots, separate from ordinary spellcasting. Confirm infusion use manually.'});}
    }
  }
  for (const x of cc.list) {
    const cast = x.def.cast, ck = 'c' + x.i;
    if (cast && cast.abil) {
      const lvAt = Math.min(x.L, (x.def.table || []).length || x.L);
      const row = rowAt(x.def, lvAt) || {};
      for (let L = 0; L <= 9; L++) {
        const raw = row.spd ? row.spd[String(L)] : undefined;
        if (raw == null || !/\d/.test(String(raw))) continue;
        const base = firstInt(raw), domain = /^\s*\d+\s*\+\s*1/.test(String(raw)) ? 1 : 0;
        const a = cast.abil, extra = num(((d.spells[ck] || {}).extra || {})[L]) + ((d.spells[ck] || {}).school ? 1 : 0);
        const max = L === 0 ? 'if(@' + a + ' >= 10, ' + (base + extra) + ', 0)' : 'if(@' + a + ' >= ' + (10 + L) + ', ' + (base + domain + extra) + ' + if(@' + a + '.mod >= ' + L + ', 1 + floor((@' + a + '.mod - ' + L + ') / 4), 0), 0)';
        const id = 'slot_' + ck + '_' + L;
        wantPools.add(id);
        let p = ch.pools.find((q) => q.id === id);
        if (!p) { p = E.blankPool({ id, cur: 99, kind: 'slots', display: 'pips', hud: L > 0, color: '#6c5ce7' }); ch.pools.push(p); }
        Object.assign(p, { name: (x.c.name || 'Class') + (L === 0 ? ' cantrips' : ' level ' + L), abbr: (x.c.name || 'C').slice(0, 3) + ' ' + L, max, kind: 'slots', refresh: { rest: '999' }, sys: true });
      }
    }
    if (x.def.psi && x.def.psi.abil) {
      const lvAt = Math.min(x.L, (x.def.table || []).length || x.L);
      const row = rowAt(x.def, lvAt) || {};
      const ppBase = row.pp != null ? firstInt(row.pp) : 0;
      const id = 'pp_' + ck; wantPools.add(id);
      let p = ch.pools.find((q) => q.id === id);
      if (!p) { p = E.blankPool({ id, cur: 999, kind: 'resource', color: '#8e44ad' }); ch.pools.push(p); }
      Object.assign(p, { name: (x.c.name || 'Class') + ' power points', abbr: 'PP', max: ppBase + ' + floor(max(0, @' + x.def.psi.abil + '.mod) * ' + x.L + ' / 2)', refresh: { rest: '999' }, sys: true });
    }
  }
  ch.pools = ch.pools.filter((p) => !p.sys || wantPools.has(p.id) || p.kind === 'health');
  // system features (race, classes, size, gear, conditions from body and load…)
  if (window.FX35) window.FX35.syncFeatures(ch, d, cc);
  // attacks from weapons and natural attacks
  if (window.FX35) window.FX35.syncAttacks(ch, d, cc);
  return ch;
};

/* ---------- make a character 3.5-native ---------- */
D.newCharacter = (name) => {
  const ch = E.blankCharacter(name || 'New Hero');
  ch.d35 = D.blank();
  const h=window.App?.settings?.houseRules;if(h){window.CampaignRules35?.apply(ch,h);if(h.variants?.gestalt===true)ch.d35.flags.gestalt=true;}
  ch.sections = SYS_SECTIONS.concat(['Other']);
  ch.bonusTypes = D.BONUS_TYPES.map((b) => Object.assign({}, b));
  ch.actionTypes = D.ACTIONS.map((a) => Object.assign({}, a));
  ch.refreshes = [{ id: 'rest', name: '8-Hour Rest', endTemp: true }, { id: 'dawn', name: 'New Day (Dawn)' }];
  D.sync(ch);
  return ch;
};
/* Copy an SRD class into a character's class entry (so the character works even if the SRD isn't loaded). */
const CAST = { bard: ['cha', 'spontaneous', 'Brd'], cleric: ['wis', 'prepared', 'Clr'], druid: ['wis', 'prepared', 'Drd'], paladin: ['wis', 'prepared', 'Pal', 'half'], ranger: ['wis', 'prepared', 'Rgr', 'half'],
  sorcerer: ['cha', 'spontaneous', 'Sor/Wiz'], wizard: ['int', 'prepared', 'Sor/Wiz'], adept: ['wis', 'prepared', 'Adp'], assassin: ['int', 'spontaneous', 'Asn'], blackguard: ['wis', 'prepared', 'Blk'] };
const PSI = { psion: 'int', 'psychic-warrior': 'wis', wilder: 'cha' };
D.setGoodSaves = (def, good) => {
  const n = def.chooseSaves || 1, g = good.filter((k) => ['fort', 'ref', 'will'].includes(k)).slice(-n);
  def.goodSaves = g; for (const k of ['fort', 'ref', 'will']) def[k + 'Prog'] = g.includes(k) ? 'good' : 'poor';
  return g;
};
D.classFromSRD = (e, level) => {
  const def = { hd: num(e.hd) || 8, skillPts: num(e.skillPts) || 2, classSkills: (e.classSkills || []).slice(), babProg: e.bab || 'average', fortProg: e.fort || 'poor', refProg: e.ref || 'poor', willProg: e.will || 'poor',
    table: (e.table || []).map((r) => ({ lvl: r.lvl, bab: r.bab, fort: r.fort, ref: r.ref, will: r.will, special: r.special || '', spd: r.spd || null, cols: r.cols || null, pp: r.pp || null })),
    features: (e.features || []).map((f) => ({ name: f.name, text: f.text })), kind: e.kind, srdId: e.id };
  const kn = (e.tables || []).find((t) => t.header && t.header.some((h) => /known/i.test(h)) && t.levels);
  if (kn) for (const r of def.table) { const k = kn.levels.find((x) => x.lvl === r.lvl); if (k && k.known) r.known = k.known; }
  if (CAST[e.id]) def.cast = { abil: CAST[e.id][0], type: CAST[e.id][1], list: CAST[e.id][2], clAdj: CAST[e.id][3] === 'half' ? 0 : (CAST[e.id][3] || 0), clHalf: CAST[e.id][3] === 'half' };
  // Unearthed Arcana generic classes: the player picks which saves are good (and the spellcaster picks arcane or divine)
  if (e.chooseSaves) { def.chooseSaves = e.chooseSaves; D.setGoodSaves(def, e.goodSaves || []); }
  if (e.chooseSkills) def.chooseSkills = e.chooseSkills;
  if (e.race && e.ua) def.race = e.race; // racial paragon classes
  if (e.id === 'generic-spellcaster') def.cast = { abil: 'cha', type: 'spontaneous', list: 'Clr/Drd/Sor/Wiz', clAdj: 0, arcane: true };
  if (PSI[e.id]) def.psi = { abil: PSI[e.id] };
  return { id: E.uid('cl'), key: e.id, name: e.name, level: Math.max(1, Math.floor(num(level) || 1)), homebrew: false, src: 'srd', def, note: '' };
};
D.raceFromSRD = (e) => ({ id: e.id, name: e.name, size: e.size || 'Medium', speed: num(e.speed) || 30, abil: Object.assign({}, e.abil || {}), traits: (e.traits || []).slice(), favored: e.favored || '', la: num(e.la), hd: num(e.hd), hdSize: num(e.hdSize) || 8, nat: num(e.nat), ctype: e.ctype || '', rbab: e.rbab != null ? num(e.rbab) : null, rsaves: e.rsaves ? Object.assign({}, e.rsaves) : null, rsp: num(e.rsp) || 0, monster: e.monster || '', parent: e.parent || '', drop: (e.drop || []).slice(), homebrew: false, src: e.src === 'Monsters as races' ? 'srd-monster' : 'srd', noArmorSlow: e.id === 'dwarf' || e.parent === 'dwarf' });

/* ---------- spells per day ---------- */
D.bonusSpells = (mod, L) => (L <= 0 || mod < L ? 0 : 1 + Math.floor((mod - L) / 4));
D.spellInfo = (ch, V) => {
  const d = ch.d35, cc = D.calcClasses(d), out = [];
  for (const x of cc.list) {
    const cast = x.def.cast; if (!cast || !cast.abil) continue;
    const ck = 'c' + x.i;
    const lvAt = Math.min(x.L, (x.def.table || []).length || x.L);
    const row = rowAt(x.def, lvAt) || {};
    const mod = V && V.stats[cast.abil] ? V.stats[cast.abil].mod : 0;
    const score = V && V.stats[cast.abil] ? V.stats[cast.abil].value : 10;
    const levels = [];
    for (let L = 0; L <= 9; L++) {
      const raw = row.spd ? row.spd[String(L)] : undefined;
      if (raw == null) continue;
      const has = /\d/.test(String(raw));
      const base = has ? firstInt(raw) : null;
      const domain = /\+\s*1/.test(String(raw)) && /^\s*\d+\s*\+\s*1/.test(String(raw)) ? 1 : 0;
      const canCast = score >= 10 + L;
      const bonus = has ? D.bonusSpells(mod, L) : 0;
      const known = row.known && row.known[String(L)] != null && /\d/.test(String(row.known[String(L)])) ? firstInt(row.known[String(L)]) : null;
      const extra = num(((d.spells[ck] || {}).extra || {})[L]);
      const spec = base != null && (d.spells[ck] || {}).school ? 1 : 0; // a specialist wizard's extra slot for their school
      levels.push({ L, base, bonus, domain, extra, spec, perDay: base == null || !canCast ? 0 : base + bonus + domain + extra + spec, known, canCast, dc: (V && V.stats[ck + '_dc'] ? V.stats[ck + '_dc'].value : 10 + mod) + L });
    }
    out.push({ ck, cls: x.c, def: x.def, cast, level: x.L, cl: V && V.stats[ck + '_cl'] ? V.stats[ck + '_cl'].value : x.L, mod, levels });
  }
  return out;
};

/* ---------- conditional bonuses: everything '+X vs Y' in one list ---------- */
D.conditionals = (ch, V) => {
  const out = [];
  for (const f of ch.features) {
    if (!E.isOn(f) || (V && Array.isArray(V.active) && !V.active.includes(f.id))) continue;
    for (const m of f.mods || []) if (m.sit) out.push({ src: f.name, fid: f.id, text: (m.dice ? '+'+m.dice : (m.v >= 0 || !/^-/.test(String(m.v)) ? '+' : '') + m.v) + ' ' + targetLabel(ch, m.t) + (m.note ? ' ' + m.note : ''), note: m.note || '' });
  }
  const d = ch.d35;
  for (const [from, to, when] of D.SYNERGY_SIT) if (num((d.skills[from] || {}).ranks) >= 5) out.push({ src: 'Synergy: ' + from.replace(/_/g, ' '), text: '+2 ' + (when ? to.replace(/_/g, ' ') + ' ' + when : to) });
  for (const c of d.conditional || []) out.push({ src: c.src || 'You', text: c.text });
  return out;
};
const targetLabel = (ch, t) => {
  if (!t) return '';
  if (t === '#save') return 'saves'; if (t === '#skill') return 'skill checks'; if (t === '#attack' || t === 'hit:*') return 'attack rolls';
  if (t.startsWith('dmg:') || t.startsWith('dice:')) return 'damage'; if (t.startsWith('hit:')) return 'attacks';
  const s = ch.stats.find((x) => x.id === t); return s ? s.name : t.replace(/^#/, '');
};
})();
