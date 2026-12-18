/* Monster advancement for the DM, following the SRD's "Improving Monsters" rules:
   more racial Hit Dice (with the size changes from the Advancement line), a target CR, templates,
   class levels, and homebrew boss scaling. Everything is a preview first; applying it changes only the
   encounter copy, never the SRD monster. */
(function () {
'use strict';
const MA = (window.MonAdv35 = {});
const fi = (s) => { const m = /[+\-]?\d+/.exec(String(s || '').replace(/[–−]/g, '-')); return m ? parseInt(m[0], 10) : 0; };
const mod = (x) => Math.floor((x - 10) / 2);
const SIZES = ['Fine', 'Diminutive', 'Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan', 'Colossal'];
const SIZE_MOD = { Fine: 8, Diminutive: 4, Tiny: 2, Small: 1, Medium: 0, Large: -1, Huge: -2, Gargantuan: -4, Colossal: -8 };
const GRAPPLE_MOD = { Fine: -16, Diminutive: -12, Tiny: -8, Small: -4, Medium: 0, Large: 4, Huge: 8, Gargantuan: 12, Colossal: 16 };
// Changes to Statistics by Size (going up one step from the named size)
const UP = { Fine: [0, -2, 0, 0], Diminutive: [2, -2, 0, 0], Tiny: [4, -2, 0, 0], Small: [4, -2, 2, 0], Medium: [8, -2, 4, 2], Large: [8, -2, 4, 3], Huge: [8, 0, 4, 4], Gargantuan: [8, 0, 4, 5] }; // Str, Dex, Con, natural armor
const SPACE = { Fine: '½ ft./0 ft.', Diminutive: '1 ft./0 ft.', Tiny: '2½ ft./0 ft.', Small: '5 ft./5 ft.', Medium: '5 ft./5 ft.', Large: '10 ft./10 ft.', Huge: '15 ft./15 ft.', Gargantuan: '20 ft./20 ft.', Colossal: '30 ft./30 ft.' };
// Increased Damage by Size
const DMG_UP = { '1d2': '1d3', '1d3': '1d4', '1d4': '1d6', '1d6': '1d8', '1d8': '2d6', '1d10': '2d8', '1d12': '3d6', '2d4': '2d6', '2d6': '3d6', '2d8': '3d8', '2d10': '4d8', '3d6': '4d6', '3d8': '4d8', '4d6': '6d6', '4d8': '6d8', '6d6': '8d6', '6d8': '8d8', '8d6': '12d6', '8d8': '12d8', '12d6': '16d6', '12d8': '16d8' };
// Creature improvement by type: BAB per HD, good saves, CR +1 per this many added HD
const TYPES = {
  aberration: { bab: 0.75, good: ['will'], cr: 4 }, animal: { bab: 0.75, good: ['fort', 'ref'], cr: 3 }, construct: { bab: 0.75, good: [], cr: 4 }, dragon: { bab: 1, good: ['fort', 'ref', 'will'], cr: 2 },
  elemental: { bab: 0.75, good: ['ref'], cr: 4 }, fey: { bab: 0.5, good: ['ref', 'will'], cr: 4 }, giant: { bab: 0.75, good: ['fort'], cr: 4 }, humanoid: { bab: 0.75, good: ['ref'], cr: 4 },
  'magical beast': { bab: 1, good: ['fort', 'ref'], cr: 3 }, 'monstrous humanoid': { bab: 1, good: ['ref', 'will'], cr: 3 }, ooze: { bab: 0.75, good: [], cr: 4 }, outsider: { bab: 1, good: ['fort', 'ref', 'will'], cr: 2 },
  plant: { bab: 0.75, good: ['fort'], cr: 4 }, undead: { bab: 0.5, good: ['will'], cr: 4 }, vermin: { bab: 0.75, good: ['fort'], cr: 4 },
};
MA.TYPES = TYPES;
const typeOf = (t) => { const s = String(t || '').toLowerCase(); return Object.keys(TYPES).sort((a, b) => b.length - a.length).find((k) => s.includes(k)) || 'magical beast'; };
const sizeOf = (t) => SIZES.find((z) => new RegExp('\\b' + z + '\\b', 'i').test(t || '')) || 'Medium';
const babOf = (rate, hd) => Math.floor(rate * hd);
const saveOf = (good, hd) => (good ? 2 + Math.floor(hd / 2) : Math.floor(hd / 3));
MA.crNum = (s) => { const t = String(s == null ? '' : s).trim(); const f = /^(\d+)\s*\/\s*(\d+)/.exec(t); return f ? +f[1] / +f[2] : parseFloat(t) || 0; };
MA.crText = (n) => (n >= 1 ? String(Math.round(n * 10) / 10) : n >= 0.49 ? '1/2' : n >= 0.32 ? '1/3' : n >= 0.24 ? '1/4' : n >= 0.16 ? '1/6' : n > 0 ? '1/8' : '0');

/* the numbers we can change, read from an SRD entry */
MA.parse = (e) => {
  const s = {}; for (const [k, v] of Object.entries(e.stats || {})) s[k] = String(v).replace(/[–−]/g, '-').replace(/(?<=\d),(?=\d{3}\b)/g, '');
  const rawHD = (s['Hit Dice'] || '').split('(')[0].replace(/\bplus\b/gi,'+').trim();
  const hdm = /^(\d+(?:\/\d+)?)\s*d\s*(\d+)\s*([+\-]\s*\d+)?$/i.exec(rawHD);
  const valid = !!hdm && !/\/0$/.test(hdm[1]); const dice = valid ? hdm : [0,1,8,0]; const count = dice[1].toString().split('/').map(Number); const hd = count[0]/(count[1]||1);
  const ab = {}; for (const a of ['Str', 'Dex', 'Con', 'Int', 'Wis', 'Cha']) { const m = new RegExp(a + '\\s+(\\d+|-)').exec(s.Abilities || ''); ab[a.toLowerCase()] = m && m[1] !== '-' ? +m[1] : null; }
  const acm = /(\d+)/.exec(s['Armor Class'] || ''), nat = /([+\-]\d+)\s*natural/.exec(s['Armor Class'] || '');
  const bg = /([+\-]\d+)\s*\/\s*([+\-]\d+|-)/.exec(s['Base Attack/Grapple'] || '');
  const adv = [];
  for (const m of (s.Advancement || '').matchAll(/(\d+)(?:\s*-\s*(\d+)|(\+))?\s*HD\s*\(([A-Za-z]+)\)/g)) { if (SIZES.includes(m[4])) adv.push({ from: +m[1], to: m[3] ? 999 : +(m[2] || m[1]), size: m[4] }); }
  const sv = (k) => fi((new RegExp(k + '\\s*([+\\-]\\d+)').exec(s.Saves || '') || [])[1]);
  return { name: e.name, type: typeOf(e.type), typeText: e.type || '', size: sizeOf(e.type), hd, die: +dice[2], hpBonus: fi(String(dice[3]||'').replace(/\s/g,'')), validHD: valid, hp: fi((/\((\d+)\s*hp\)/.exec(s['Hit Dice'] || '') || [])[1]) || 0,
    ab, ac: acm ? +acm[1] : 10, nat: nat ? fi(nat[1]) : 0, bab: bg ? fi(bg[1]) : 0, grapple: bg && bg[2] !== '-' ? fi(bg[2]) : null, fort: sv('Fort'), ref: sv('Ref'), will: sv('Will'),
    init: fi(s.Initiative), attack: s.Attack || '', full: s['Full Attack'] || '', cr: MA.crNum(s['Challenge Rating']), crText: s['Challenge Rating'] || '', adv, space: s['Space/Reach'] || '', feats: s.Feats || '', sa: s['Special Attacks'] || '', sq: s['Special Qualities'] || '' };
};

// "2 claws +9 melee (1d6+5)": change the attack bonuses and the damage, keep the words
const reAttack = (txt, dHit, dmg) => String(txt || '').replace(/([+\-]\d+(?:\/[+\-]\d+)*)(\s+(?:melee|ranged)(?: touch)?\s*\()([^)]*)\)/gi, (all, hits, mid, inner) => {
  const nh = hits.split('/').map((h) => { const v = fi(h) + dHit; return (v >= 0 ? '+' : '') + v; }).join('/');
  return nh + mid + dmg(inner) + ')';
});
const dmgChange = (steps, dStr, primaryOnly) => (inner) => inner.replace(/^(\d+d\d+)([+\-]\d+)?/, (all, dice, bonus) => {
  let d = dice; for (let i = 0; i < steps; i++) d = DMG_UP[d] || d.replace(/^(\d+)d/, (x, n) => (Math.ceil(+n * 1.5)) + 'd');
  const b = fi(bonus) + dStr; return d + (b ? (b > 0 ? '+' : '') + b : '');
});

/* more racial Hit Dice: everything that follows from them */
MA.advanceHD = (b, newHD, opts = {}) => {
  const T = TYPES[b.type] || TYPES['magical beast'], dHD = newHD - b.hd, notes = [];
  if (!b.validHD || !Number.isFinite(newHD) || newHD<0.125 || newHD>999 || (!Number.isInteger(newHD)&&newHD!==b.hd)) throw Error('Mixed or unsupported Hit Dice: use the editable sheet and verify racial/class HD separately.');
  const useMax = opts.maxHp ?? (window.App?.settings?.dmState?.house?.maxHp !== false);
  if(dHD<0) notes.push('Reducing HD is a custom adjustment; size, feat choices and special powers need manual review.');
  if(dHD!==0) notes.push('Review special attack DCs, feat and skill choices, attack damage multipliers, and creature-specific progression.');
  let size = b.size; const band = b.adv.find((x) => newHD >= x.from && newHD <= x.to) || (newHD > b.hd && b.adv.length ? b.adv[b.adv.length - 1] : null);
  if (band && SIZES.indexOf(band.size) > SIZES.indexOf(size)) size = band.size;
  if (b.adv.length && newHD > b.adv[b.adv.length - 1].to) notes.push('Past the SRD’s advancement range (' + b.adv[b.adv.length - 1].to + ' HD): epic/custom advancement.');
  const ab = Object.assign({}, b.ab); let nat = b.nat, steps = 0;
  for (let i = SIZES.indexOf(b.size); i < SIZES.indexOf(size); i++) { const u = UP[SIZES[i]] || [8, 0, 4, 5]; if (ab.str != null) ab.str += u[0]; if (ab.dex != null) ab.dex = Math.max(1, ab.dex + u[1]); if (ab.con != null) ab.con += u[2]; nat += u[3]; steps++; }
  // +1 to an ability every 4 HD (to the highest physical score)
  const incs = Math.floor(newHD / 4) - Math.floor(b.hd / 4);
  if (incs > 0) { const k = ['str', 'dex', 'con'].filter((x) => ab[x] != null).sort((x, y) => ab[y] - ab[x])[0]; if (k) ab[k] += incs; notes.push('+' + incs + ' to ' + k.toUpperCase() + ' from the extra Hit Dice.'); }
  const dStr = ab.str != null && b.ab.str != null ? mod(ab.str) - mod(b.ab.str) : 0, dDex = ab.dex != null && b.ab.dex != null ? mod(ab.dex) - mod(b.ab.dex) : 0, dCon = ab.con != null && b.ab.con != null ? mod(ab.con) - mod(b.ab.con) : 0;
  const conMod = ab.con != null ? mod(ab.con) : 0;
  const bab = b.bab + (babOf(T.bab, newHD) - babOf(T.bab, b.hd)), dBab = bab - b.bab, dSize = SIZE_MOD[size] - SIZE_MOD[b.size];
  const constructBonus = { Fine:0, Diminutive:0, Tiny:0, Small:10, Medium:20, Large:30, Huge:40, Gargantuan:60, Colossal:80 };
  const sizeHP = b.type === 'construct' && b.ab.con == null ? (constructBonus[size] - constructBonus[b.size]) : 0;
  const hpBonus = (ab.con != null ? conMod * newHD : b.hpBonus) + (b.hpBonus - (b.ab.con != null ? mod(b.ab.con) * b.hd : b.hpBonus)) + sizeHP;
  const hp = Math.max(1, Math.floor(newHD * (useMax ? b.die : (b.die + 1) / 2) + hpBonus));
  const ac = b.ac + dSize + dDex + (nat - b.nat);
  const save = (k, a) => b[k] + (saveOf(T.good.includes(k), newHD) - saveOf(T.good.includes(k), b.hd)) + a;
  const grapple = b.grapple == null ? null : b.grapple + dBab + dStr + (GRAPPLE_MOD[size] - GRAPPLE_MOD[b.size]);
  let cr = b.cr + Math.floor(Math.max(0, dHD) / T.cr) + (SIZES.indexOf(size) >= SIZES.indexOf('Large') && SIZES.indexOf(size) > SIZES.indexOf(b.size) ? 1 : 0);
  const featsAdded = (1 + Math.floor(newHD / 3)) - (1 + Math.floor(b.hd / 3));
  if (featsAdded > 0) notes.push(featsAdded + ' more feat' + (featsAdded > 1 ? 's' : '') + ' to pick.');
  if (dHD > 0) notes.push('Skill points: add (' + (b.type === 'dragon' || b.type === 'outsider' ? 8 : b.type === 'fey' ? 6 : 2) + ' + Int) for each new Hit Die.');
  const meleeHit = dBab + dStr + dSize, rangedHit = dBab + dDex + dSize;
  const re = (txt) => reAttack(txt, 0, (x) => x).replace(/([+\-]\d+(?:\/[+\-]\d+)*)(\s+(melee|ranged)(?: touch)?\s*\()([^)]*)\)/gi, (all, hits, mid, kind, inner) => {
    const dh = kind.toLowerCase() === 'ranged' ? rangedHit : meleeHit; const nh = hits.split('/').map((h) => { const v = fi(h) + dh; return (v >= 0 ? '+' : '') + v; }).join('/');
    return nh + mid + (kind.toLowerCase() === 'melee' ? dmgChange(steps, dStr)(inner) : dmgChange(steps, 0)(inner)) + ')'; });
  return { hd: newHD, die: b.die, hp, size, ab, nat, ac, bab, grapple, fort: save('fort', dCon), ref: save('ref', dDex), will: save('will', 0), init: b.init + dDex, attack: re(b.attack), full: re(b.full),
    cr, space: size !== b.size ? SPACE[size] : b.space, notes, featsAdded };
};

/* the fewest extra Hit Dice that reach a CR (it keeps going past the SRD range for epic play) */
MA.forCR = (b, target) => {
  target = MA.crNum(target); if (target <= b.cr) return Object.assign(MA.advanceHD(b, b.hd), { notes: ['Already at CR ' + b.crText + ' or more. To make it weaker, use a different monster or lower its numbers by hand.'] });
  let hd = b.hd, r = MA.advanceHD(b, hd);
  while (r.cr < target && hd < b.hd + 400) { hd++; r = MA.advanceHD(b, hd); }
  r.notes.unshift('To reach CR ' + MA.crText(target) + ' it needs ' + (hd - b.hd) + ' more Hit Dice (' + hd + ' HD).');
  return r;
};

/* templates: SRD CR change, plus the ability and armor changes the template gives */
const TPL_CR = { celestial: (hd) => (hd >= 8 ? 2 : hd >= 4 ? 1 : 0), fiendish: (hd) => (hd >= 8 ? 2 : hd >= 4 ? 1 : 0), 'half-celestial': (hd) => (hd >= 11 ? 3 : hd >= 6 ? 2 : 1), 'half-fiend': (hd) => (hd >= 11 ? 3 : hd >= 6 ? 2 : 1), 'half-dragon': () => 2, lich: () => 2, vampire: () => 2, ghost: () => 2 };
MA.TEMPLATES = Object.keys(TPL_CR);
MA.applyTemplate = (b, cur, id) => {
  const T = window.Templates35, t = T && T.LIST ? T.LIST.find((x) => x.id === id) : null; const out = Object.assign({}, cur, { ab: Object.assign({}, cur.ab), notes: (cur.notes || []).slice() });
  if (!t) { out.notes.push('Template ' + id + ' isn’t known.'); return out; }
  const fx = t.fx(cur.hd || b.hd, t.choice ? t.choice.opts[0] : undefined) || {};
  let dStr = 0, dDex = 0, dCon = 0, dWis = 0, natAdd = 0;
  for (const m of fx.mods || []) {
    const v = Number(m.v) || 0;
    if (['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(m.t) && out.ab[m.t] != null) { const before = mod(out.ab[m.t]); out.ab[m.t] += v; const dm = mod(out.ab[m.t]) - before; if (m.t === 'str') dStr += dm; if (m.t === 'dex') dDex += dm; if (m.t === 'con') dCon += dm; if (m.t === 'wis') dWis += dm; }
    if (m.t === 'ac' && m.bt === 'natural') natAdd += v;
  }
  out.ac += natAdd + dDex; out.nat = (out.nat || 0) + natAdd; out.hp += dCon * (cur.hd || b.hd); out.fort += dCon; out.ref += dDex; out.will += dWis; out.init += dDex;
  if (out.grapple != null) out.grapple += dStr;
  out.attack = reAttack(out.attack, dStr, (x) => dmgChange(0, dStr)(x)); out.full = reAttack(out.full, dStr, (x) => dmgChange(0, dStr)(x));
  out.cr += TPL_CR[id](cur.hd || b.hd);
  out.template = (cur.template ? cur.template + ', ' : '') + t.name;
  out.notes.push(t.name + ': CR +' + TPL_CR[id](cur.hd || b.hd) + (fx.notes ? '. ' + [].concat(fx.notes).join(' ') : '') + (fx.adds && fx.adds.dr && fx.adds.dr.length ? ' DR ' + fx.adds.dr.map((x) => x.amt + '/' + x.by).join(', ') + '.' : ''));
  return out;
};

/* class levels: associated classes add their full level to CR, others half */
const CLASSES = { barbarian: { hd: 12, bab: 1, good: ['fort'] }, fighter: { hd: 10, bab: 1, good: ['fort'] }, paladin: { hd: 10, bab: 1, good: ['fort'] }, ranger: { hd: 8, bab: 1, good: ['fort', 'ref'] }, rogue: { hd: 6, bab: 0.75, good: ['ref'] },
  monk: { hd: 8, bab: 0.75, good: ['fort', 'ref', 'will'] }, cleric: { hd: 8, bab: 0.75, good: ['fort', 'will'] }, druid: { hd: 8, bab: 0.75, good: ['fort', 'will'] }, bard: { hd: 6, bab: 0.75, good: ['ref', 'will'] }, sorcerer: { hd: 4, bab: 0.5, good: ['will'] }, wizard: { hd: 4, bab: 0.5, good: ['will'] } };
MA.CLASSES = Object.keys(CLASSES);
MA.addClass = (b, cur, cls, lv, associated) => {
  const C = CLASSES[cls]; const out = Object.assign({}, cur, { notes: (cur.notes || []).slice() }); if (!C || !lv) return out;
  const conMod = out.ab && out.ab.con != null ? mod(out.ab.con) : 0;
  out.hp += Math.max(lv, Math.floor(lv * (window.App?.settings?.dmState?.house?.maxHp !== false ? C.hd : (C.hd + 1) / 2) + conMod * lv)); out.bab += babOf(C.bab, lv);
  for (const k of ['fort', 'ref', 'will']) out[k] += saveOf(C.good.includes(k), lv);
  out.attack = reAttack(out.attack, babOf(C.bab, lv), (x) => x); out.full = reAttack(out.full, babOf(C.bab, lv), (x) => x); if (out.grapple != null) out.grapple += babOf(C.bab, lv);
  out.cr += associated ? lv : Math.floor(lv / 2);
  out.classes = (cur.classes ? cur.classes + ', ' : '') + cls.charAt(0).toUpperCase() + cls.slice(1) + ' ' + lv;
  out.notes.push(lv + ' ' + cls + ' level' + (lv > 1 ? 's' : '') + (associated ? ' (associated: CR +' + lv + ')' : ' (not associated: CR +' + Math.floor(lv / 2) + ')') + '. Add class features and spells by hand.');
  return out;
};

/* homebrew boss scaling for a table of epic characters */
MA.boss = (cur, o) => {
  const out = Object.assign({}, cur, { notes: (cur.notes || []).slice() });
  const hpX = Number(o.hpX) || 1, atk = Number(o.atk) || 0, ac = Number(o.ac) || 0, sv = Number(o.saves) || 0, dmgX = Number(o.dmgX) || 1;
  out.hp = Math.round(out.hp * hpX); out.ac += ac; out.fort += sv; out.ref += sv; out.will += sv;
  const dm = (inner) => inner.replace(/^(\d+)d(\d+)([+\-]\d+)?/, (all, n, s2, bb) => { const nn = Math.max(1, Math.round(+n * dmgX)), b2 = Math.round(fi(bb) * dmgX); return nn + 'd' + s2 + (b2 ? (b2 > 0 ? '+' : '') + b2 : ''); });
  out.attack = reAttack(out.attack, atk, dm); out.full = reAttack(out.full, atk, dm); if (out.grapple != null) out.grapple += atk;
  out.boss = { legendary: Number(o.legendary) || 0, extraTurns: Number(o.extraTurns) || 0, dcs: Number(o.dcs) || 0, phases: String(o.phases || '').split(/\n|;/).map((x) => x.trim()).filter(Boolean) };
  if (o.cr !== '' && o.cr != null) out.cr = MA.crNum(o.cr);
  out.notes.push('Boss scaling: HP ×' + hpX + (atk ? ', attacks ' + (atk > 0 ? '+' : '') + atk : '') + (ac ? ', AC ' + (ac > 0 ? '+' : '') + ac : '') + (sv ? ', saves ' + (sv > 0 ? '+' : '') + sv : '') + (dmgX !== 1 ? ', damage ×' + dmgX : '') + (out.boss.dcs ? ', save DCs +' + out.boss.dcs : '') + '.');
  return out;
};

/* turn a result into an encounter monster (keeps HP damage taken, as a fraction, when rescaling a live one) */
MA.toEncounter = (mo, r, b) => {
  const parse = window.DM35 && window.DM35.parseAttacks ? window.DM35.parseAttacks : () => [];
  const frac = mo.max ? mo.hp / mo.max : 1;
  return Object.assign({}, mo, { max: r.hp, hp: Math.max(0, Math.round(r.hp * frac)), ac: r.ac, init: r.init, fort: r.fort, ref: r.ref, will: r.will, cr: MA.crText(r.cr), attacks: parse(r.attack), full: parse(r.full),
    adv: { hd: r.hd, size: r.size, template: r.template || '', classes: r.classes || '', boss: r.boss || null, notes: r.notes, from: b.name, attackText: r.attack, fullText: r.full, bab: r.bab, grapple: r.grapple, space: r.space, ab: r.ab } });
};
})();
