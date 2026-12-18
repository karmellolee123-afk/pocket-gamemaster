/* Companions: an animal companion, a familiar, a paladin's special mount, a cohort or anything else that fights
   beside you, each with its own sheet. Animal companions, familiars and special mounts grow with your class level
   by the SRD tables. Numbers start from the SRD creature; you can nudge any of them. */
(function () {
'use strict';
const E = window.Engine, D = window.D35, FX = window.FX35, UI = window.UI, S35 = window.Sheet35;
const esc = UI.esc, icon = UI.icon, glyph = UI.glyph, num = E.num;
const CP = (window.Companions35 = {});
const App = () => window.App;
const sgn = (n) => (n >= 0 ? '+' : '−') + Math.abs(n);
const mod = (s) => Math.floor((num(s) - 10) / 2);
const m = (t, v, bt, o) => Object.assign({ t, v: String(v), bt: bt || 'untyped', op: 'add' }, o || {});
const sit = (t, v, bt, note) => m(t, v, bt, { sit: true, note: note || '' });
const list = (d) => (d.companions = d.companions || []);

/* ---------- SRD progression tables ---------- */
// animal companion: [druid level, bonus HD, natural armor adj, Str/Dex adj, bonus tricks, special]
const ANIMAL = [[1, 0, 0, 0, 1, 'Link, share spells'], [3, 2, 2, 1, 2, 'Evasion'], [6, 4, 4, 2, 3, 'Devotion'], [9, 6, 6, 3, 4, 'Multiattack'], [12, 8, 8, 4, 5, ''], [15, 10, 10, 5, 6, 'Improved evasion'], [18, 12, 12, 6, 7, '']];
// familiar: [master level, natural armor adj, Int, special]
const FAMILIAR = [[1, 1, 6, 'Alertness, improved evasion, share spells, empathic link'], [3, 2, 7, 'Deliver touch spells'], [5, 3, 8, 'Speak with master'], [7, 4, 9, 'Speak with animals of its kind'], [9, 5, 10, ''], [11, 6, 11, 'Spell resistance'], [13, 7, 12, 'Scry on familiar'], [15, 8, 13, ''], [17, 9, 14, ''], [19, 10, 15, '']];
// paladin's special mount: [paladin level, bonus HD, natural armor adj, Str adj, Int, special]
const MOUNT = [[5, 2, 4, 1, 6, 'Empathic link, improved evasion, share spells, share saving throws'], [8, 4, 6, 2, 7, 'Improved speed'], [11, 6, 8, 3, 8, 'Command creatures of its kind'], [15, 8, 10, 4, 9, 'Spell resistance']];
const SPECIAL = {
  'Link': 'Handle Animal checks to push it are free actions; +4 on wild empathy and Handle Animal checks with it.',
  'Share spells': 'Spells you cast on yourself can also affect it if it’s within 5 feet; spells that target “you” can be cast on it instead.',
  'Evasion': 'No damage on a successful Reflex save against effects that allow half.',
  'Devotion': '+4 morale bonus on Will saves against enchantment spells and effects.',
  'Multiattack': 'Gets Multiattack as a bonus feat if it has three or more natural attacks (otherwise a second attack at −5 with its primary).',
  'Improved evasion': 'No damage on a successful Reflex save, and half on a failed one.',
  'Alertness': 'While it’s within arm’s reach, you get the Alertness feat (+2 Listen and Spot).',
  'Empathic link': 'A telepathic link to 1 mile: you share emotions, not words.',
  'Deliver touch spells': 'It can deliver touch spells you cast; you cast, it carries the charge.',
  'Speak with master': 'You and it can talk in a private language.',
  'Speak with animals of its kind': 'It can talk with animals of roughly its kind.',
  'Spell resistance': 'Spell resistance equal to your level + 5.',
  'Scry on familiar': 'Once a day you can scry on it, as the spell.',
  'Share saving throws': 'Each save uses its own base save or yours, whichever is better.',
  'Improved speed': '+10 feet to its speed.',
  'Command creatures of its kind': 'Command other creatures like it (as the spell, Will negates) a number of times a day equal to half your paladin level.',
};
// what a familiar gives its master
const FAM_BONUS = { bat: [m('sk_listen', 3), 'Listen +3'], cat: [m('sk_move_silently', 3), 'Move Silently +3'], hawk: [sit('sk_spot', 3, 'untyped', 'in bright light'), 'Spot +3 in bright light'], lizard: [m('sk_climb', 3), 'Climb +3'], owl: [sit('sk_spot', 3, 'untyped', 'in shadows'), 'Spot +3 in shadows'], rat: [m('fort', 2), 'Fortitude +2'], raven: [m('sk_appraise', 3), 'Appraise +3 (and it speaks one language)'], toad: [m('max:hp', 3), '+3 hit points'], weasel: [m('ref', 2), 'Reflex +2'] };
const PICKS = { animal: ['badger', 'camel', 'dog', 'dog-riding', 'eagle', 'hawk', 'horse-horse-light', 'horse-horse-heavy', 'owl', 'pony', 'wolf'], familiar: ['bat', 'cat', 'hawk', 'lizard', 'owl', 'rat', 'raven', 'toad', 'weasel'], mount: ['horse-warhorse-heavy', 'pony-war'] };
const TRICKS = ['Attack', 'Come', 'Defend', 'Down', 'Fetch', 'Guard', 'Heel', 'Perform', 'Seek', 'Stay', 'Track', 'Work'];
const KIND = { animal: ['Animal companion', 'paw'], familiar: ['Familiar', 'owl'], mount: ['Special mount', 'horse-head'], cohort: ['Cohort', 'three-friends'], other: ['Companion', 'paw'] };
const ICONS = { bat: 'bat', cat: 'cat', hawk: 'hawk-emblem', eagle: 'eagle-emblem', owl: 'owl', rat: 'rat', raven: 'raven', lizard: 'lizard-tongue', wolf: 'wolf-head', dog: 'sitting-dog', horse: 'horse-head', pony: 'horse-head', snake: 'snake', bear: 'bear-head' };
const iconFor = (c) => { const n = String(c.base && c.base.name || c.name || '').toLowerCase(); for (const k of Object.keys(ICONS)) if (n.includes(k)) return ICONS[k]; return (KIND[c.kind] || KIND.other)[1]; };

/* ---------- reading an SRD creature ---------- */
CP.baseFromSRD = (e) => {
  const s = {}, mo = window.DM35.fromSRD(e), ab = {};
  for (const [k, v] of Object.entries(e.stats || {})) s[k] = String(v).replace(/[–−]/g, '-');
  for (const a of ['Str', 'Dex', 'Con', 'Int', 'Wis', 'Cha']) { const x = new RegExp(a + '\\s+(\\d+|—|-)').exec(s.Abilities || ''); ab[a.toLowerCase()] = x && /\d/.test(x[1]) ? +x[1] : null; }
  const frac = /(?:^|[^\d])1\/(\d+)\s*d\s*(\d+)/.exec(s['Hit Dice'] || ''), hd = frac ? null : /(\d+)\s*d\s*(\d+)/.exec(s['Hit Dice'] || '');
  return { srd: e.id, name: e.name, type: e.type || '', hd: frac ? 1 / +frac[1] : hd ? +hd[1] : 1, die: frac ? +frac[2] : hd ? +hd[2] : 8, hp: mo.max, ac: mo.ac, acText: mo.acText, touch: D.firstInt((/touch\s*([+\-−]?\d+)/i.exec(s['Armor Class'] || '') || [])[1]), flat: D.firstInt((/flat-footed\s*([+\-−]?\d+)/i.exec(s['Armor Class'] || '') || [])[1]),
    init: mo.init, speed: mo.speed, bab: D.firstInt(s['Base Attack/Grapple']), grapple: D.firstInt(String(s['Base Attack/Grapple'] || '').split('/')[1]), fort: mo.fort, ref: mo.ref, will: mo.will, abil: ab,
    attacks: (mo.full && mo.full.length ? mo.full : mo.attacks).map((a) => ({ name: a.name, hits: a.hits, kind: a.kind, dmg: a.dmg, crit: a.crit, extra: a.extra })), sa: mo.sa, sq: mo.sq, skills: mo.skills, feats: s.Feats || '', space: s['Space/Reach'] || '', text: e.text || '' };
};
const blankBase = (name) => ({ srd: '', name, type: '', hd: 1, die: 8, hp: 6, ac: 12, touch: 10, flat: 12, init: 0, speed: '30 ft.', bab: 0, grapple: 0, fort: 2, ref: 2, will: 0, abil: { str: 10, dex: 10, con: 10, int: 2, wis: 10, cha: 6 }, attacks: [{ name: 'Bite', hits: [0], kind: 'melee', dmg: '1d4', crit: '', extra: '' }], sa: '', sq: '', skills: '', feats: '', space: '5 ft./5 ft.', text: '' });

/* ---------- working out the numbers ---------- */
const good = (h) => 2 + Math.floor(h / 2), poor = (h) => Math.floor(h / 3);
// natural attacks: a lone one adds 1½× Strength to damage, secondary ones (5 lower to hit) add ½× (penalties count in full)
const NATURAL = /\b(bite|claws?|hoof|hooves|slam|gore|sting|talons?|tail|wings?|tentacles?|butt|rake|pincers?|tusks?|horns?|beak|kick)\b/i;
const strMult = (all, a) => { if (!NATURAL.test(a.name || '')) return 1; if (all.length === 1 && !/s$/i.test(String(a.name).trim()) && (a.hits || []).length === 1) return 1.5; const top = Math.max(...all.map((x) => (x.hits || [0])[0])); return (a.hits || [0])[0] <= top - 4 ? 0.5 : 1; };
const strDmg = (md, mult) => (md > 0 ? Math.floor(md * mult) : md);
const bumpDmg = (dmg, n) => { if (!n) return dmg; const x = /^(.*?)([+\-−]\d+)?$/.exec(String(dmg || '').trim()); const base = x ? x[1] : dmg, flat = x && x[2] ? parseInt(x[2].replace('−', '-'), 10) : 0, t = flat + n; return base + (t ? (t > 0 ? '+' : '') + t : ''); };
CP.masterLevel = (ch, c) => {
  const cc = D.calcClasses(ch.d35), lv = (k) => cc.list.filter((x) => (x.c.key || '') === k).reduce((s, x) => s + x.L, 0);
  if (c.kind === 'animal') return lv('druid') + (lv('ranger') >= 4 ? Math.floor(lv('ranger') / 2) : 0) + num(c.lvAdj);
  if (c.kind === 'familiar') return lv('wizard') + lv('sorcerer') + num(c.lvAdj);
  if (c.kind === 'mount') return lv('paladin') + num(c.lvAdj);
  return cc.level;
};
CP.calc = (ch, c) => {
  const d = ch.d35, b = c.base, cc = D.calcClasses(d), V = App().V, adj = c.adj || {}, ab = Object.assign({}, b.abil);
  const mlv = CP.masterLevel(ch, c), out = { mlv, special: [], notes: [] };
  let hd = b.hd, hp = b.hp, bab = b.bab, fort = b.fort, ref = b.ref, will = b.will, ac = b.ac, touch = b.touch, flat = b.flat, init = b.init, sr = 0, speedNote = '';
  const before = Object.assign({}, ab);
  const row = c.kind === 'animal' ? ANIMAL.filter((r) => mlv >= r[0]).pop() : c.kind === 'familiar' ? FAMILIAR.filter((r) => mlv >= r[0]).pop() : c.kind === 'mount' ? MOUNT.filter((r) => mlv >= r[0]).pop() : null;
  if ((c.kind === 'animal' || c.kind === 'mount') && row) {
    const bhd = row[1], na = row[2];
    hd = b.hd + bhd;
    if (c.kind === 'animal') { ab.str = num(ab.str) + row[3]; ab.dex = num(ab.dex) + row[3]; out.tricks = row[4]; } else { ab.str = num(ab.str) + row[3]; ab.int = Math.max(num(ab.int), row[4]); }
    hp = b.hp + Math.floor(bhd * ((b.die + 1) / 2)) + bhd * mod(ab.con);
    bab = b.bab + Math.floor(hd * 3 / 4) - Math.floor(b.hd * 3 / 4);
    fort += good(hd) - good(b.hd); ref += good(hd) - good(b.hd); will += poor(hd) - poor(b.hd);
    ac += na; flat += na;
    if (c.kind === 'mount') { // share saving throws: its own base save or the paladin's, whichever is better
      fort += Math.max(0, cc.fort - good(hd)); ref += Math.max(0, cc.ref - good(hd)); will += Math.max(0, cc.will - poor(hd));
      if (mlv >= 8) speedNote = '+10 ft. (improved speed)'; if (mlv >= 15) sr = mlv + 5;
    }
    for (const r of (c.kind === 'animal' ? ANIMAL : MOUNT)) if (mlv >= r[0] && r[r.length - 1]) out.special.push(...r[r.length - 1].split(/,\s*/));
    out.row = { bonusHD: bhd, natural: na, strDex: c.kind === 'animal' ? row[3] : 0, str: c.kind === 'mount' ? row[3] : 0 };
  }
  if (c.kind === 'familiar' && row) {
    hp = Math.floor((V && E.healthPool(ch) ? V.pools[E.healthPool(ch).id].max : 0) / 2) || b.hp; // half the master's hit points
    ab.int = row[2];
    const mbab = cc.bab; out.attackShift = mbab - b.bab; bab = mbab;
    hd = Math.max(b.hd, cc.level); out.hdNote = 'your level, for Hit Dice effects';
    fort = b.fort - 2 + Math.max(2, cc.fort); ref = b.ref - 2 + Math.max(2, cc.ref); will = b.will + Math.max(0, cc.will);
    ac += row[1]; flat += row[1];
    if (mlv >= 11) sr = mlv + 5;
    for (const r of FAMILIAR) if (mlv >= r[0] && r[3]) out.special.push(...r[3].split(/,\s*/));
    out.row = { natural: row[1], int: row[2] };
  }
  const dS = mod(ab.str) - mod(before.str), dD = mod(ab.dex) - mod(before.dex);
  ac += dD; touch += dD; ref += dD; init += dD;
  const dBab = c.kind === 'familiar' ? out.attackShift || 0 : bab - b.bab;
  const finesse = /weapon finesse/i.test(b.feats || ''), sOld = mod(before.str), sNew = mod(ab.str);
  out.attacks = (b.attacks || []).map((a) => { const melee = !/ranged/.test(a.kind || ''); const shift = dBab + (melee ? (finesse ? dD : dS) : dD) + num(adj.hit); const mult = strMult(b.attacks, a); return Object.assign({}, a, { hits: (a.hits || [0]).map((h) => h + shift), dmg: bumpDmg(a.dmg, (melee ? strDmg(sNew, mult) - strDmg(sOld, mult) : 0) + num(adj.dmg)) }); });
  const maxHp = Math.max(1, hp + num(adj.hp));
  Object.assign(out, { hd, maxHp, hp: c.hp == null ? maxHp : Math.min(maxHp, num(c.hp)), bab, grapple: num(b.grapple) + (bab - b.bab) + dS, abil: ab, ac: ac + num(adj.ac), touch: touch + num(adj.ac), flat: flat + num(adj.ac), init, fort: fort + num(adj.fort), ref: ref + num(adj.ref), will: will + num(adj.will), sr, speed: b.speed + (speedNote ? ' ' + speedNote : '') });
  out.special = [...new Set(out.special.map((x) => x.charAt(0).toUpperCase() + x.slice(1)))];
  return out;
};

/* ---------- what a familiar gives you ---------- */
FX.extraFeatures = FX.extraFeatures || [];
FX.extraFeatures.push((ch, d, cc, add) => {
  for (const c of d.companions || []) {
    if (c.kind !== 'familiar' || c.away) continue;
    const key = String((c.base && c.base.srd) || '').split('-')[0], fb = FAM_BONUS[key];
    add('fam_' + c.id, { name: 'Familiar: ' + c.name, icon: iconFor(c), cat: 'Companions', mode: 'passive', mods: (fb ? [Object.assign({}, fb[0])] : []).concat([sit('sk_listen', 2, 'untyped', 'familiar within arm’s reach (Alertness)'), sit('sk_spot', 2, 'untyped', 'familiar within arm’s reach (Alertness)')]),
      desc: (fb ? 'Your ' + (c.base.name || 'familiar').toLowerCase() + ' gives you ' + fb[1] + '. ' : '') + 'While it’s within arm’s reach you have the Alertness feat (+2 Listen and Spot). If it dies, you lose 200 XP per wizard/sorcerer level (half on a successful Fortitude save DC 15).' }, { type: 'familiar', id: c.id });
  }
});

/* ---------- the companion card (Battle) and sheet (Sheet tab) ---------- */
const kindName = (c) => (KIND[c.kind] || KIND.other)[0];
const pretty = (n) => String(n || '').replace(/^Horse, /, '').replace(/^(.+), (.+)$/, '$2 $1');
const breed = (c) => (c.base && c.base.name && pretty(c.base.name) !== c.name ? ' · ' + esc(pretty(c.base.name)) : '');
const bar = (cur, max) => '<div class="pm-bar cp-bar"><i style="width:' + (max ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0) + '%"></i><small>' + cur + ' / ' + max + '</small></div>';
const atkBtns = (c, k) => k.attacks.map((a, i) => '<button type="button" class="mini-btn" data-cp="atk" data-v="' + esc(c.id) + '" data-i="' + i + '" title="' + esc(a.name + ' ' + a.hits.map(sgn).join('/') + ' (' + a.dmg + (a.extra ? ' ' + a.extra : '') + ')') + '">' + esc(a.name) + ' ' + sgn(a.hits[0] || 0) + '</button>').join('');
CP.card = (ch, c) => {
  const k = CP.calc(ch, c);
  return '<div class="cp-row' + (k.hp <= 0 ? ' down' : '') + '"><span class="cp-ic">' + icon(iconFor(c)) + '</span><div class="cp-b"><b>' + esc(c.name) + '</b><small>' + esc(kindName(c)) + breed(c) + '</small>' + bar(k.hp, k.maxHp) + (window.Campaign35?.summary(c)||'') +
    '<div class="cp-st"><span>AC ' + k.ac + '</span><span>Fort ' + sgn(k.fort) + '</span><span>Ref ' + sgn(k.ref) + '</span><span>Will ' + sgn(k.will) + '</span></div><div class="cp-act">' + atkBtns(c, k) + '</div></div>' +
    '<div class="cp-side"><button type="button" class="mini-btn" data-cp="hit" data-v="' + esc(c.id) + '" title="Take damage">−</button><button type="button" class="mini-btn" data-cp="heal" data-v="' + esc(c.id) + '" title="Heal">+</button><button type="button" class="mini-btn" data-cp="sheet" data-v="' + esc(c.id) + '" title="Open its sheet">Sheet</button></div></div>';
};
const grants = (ch) => { const cc = D.calcClasses(ch.d35), lv = (k) => cc.list.filter((x) => (x.c.key || '') === k).reduce((s, x) => s + x.L, 0); return lv('druid') >= 1 || lv('ranger') >= 4 || lv('wizard') >= 1 || lv('sorcerer') >= 1 || lv('paladin') >= 5; };
if (UI.Layout) UI.Layout.register('companions35', { title: 'Companions', icon: 'paw', col: 2, order: 38, sub: (ch) => { const n = (ch.d35 && ch.d35.companions || []).length; return n ? n + ' with you' : ''; }, show: (ch) => !!(ch.d35 && ((ch.d35.companions || []).length || grants(ch))), render: (ch) => '<div class="cp35">' + list(ch.d35).map((c) => CP.card(ch, c)).join('') + '<button type="button" class="btn sm" data-cp="add">' + glyph('plus') + ' Add a companion</button></div>' });
CP.view = (ch, V) => {
  const d = ch.d35;
  let h = S35.headCard(ch, V) + '<section class="s35-card"><div class="sp35-top"><h3>Companions</h3><span class="hint">Animal companions, familiars and special mounts grow with your level by the SRD tables.</span><button type="button" class="mini-btn" data-cp="add">' + glyph('plus') + ' Add a companion</button></div>';
  if (!list(d).length) h += '<p class="hint">' + (grants(ch) ? 'Your class gives you one: add it here.' : 'No companions yet. A druid’s animal companion, a wizard’s familiar, a paladin’s mount, a cohort or a pet all fit.') + '</p>';
  h += '</section>';
  for (const c of list(d)) h += sheetCard(ch, c);
  return h;
};
function sheetCard(ch, c) {
  const k = CP.calc(ch, c), b = c.base, adj = c.adj || {};
  const abil = ['str', 'dex', 'con', 'int', 'wis', 'cha'].map((a) => '<div class="cp-ab"><small>' + a.toUpperCase() + '</small><b>' + (k.abil[a] == null ? '—' : k.abil[a]) + '</b><small>' + (k.abil[a] == null ? '' : sgn(mod(k.abil[a]))) + '</small></div>').join('');
  const tricks = c.kind === 'animal' || c.kind === 'mount' ? (() => { const known = c.tricks || [], cap = (num(k.abil.int) <= 1 ? 3 : 6) + num(k.tricks); return '<div class="cp-tricks"><h4>Tricks <small>' + known.length + ' of ' + cap + '</small></h4>' + TRICKS.map((t) => '<label class="check"><input type="checkbox" data-cpt="' + esc(c.id) + '" value="' + t + '"' + (known.includes(t) ? ' checked' : '') + '> ' + t + '</label>').join('') + '</div>'; })() : '';
  const special = k.special.map((s) => '<li><b>' + esc(s) + '</b> <small>' + esc(SPECIAL[s] || '') + '</small></li>').join('');
  return '<section class="s35-card cp-sheet"><div class="sp35-top"><span class="cp-ic big">' + icon(iconFor(c)) + '</span><h3>' + esc(c.name) + '</h3><span>' + esc(kindName(c)) + breed(c) + '</span>' + (['animal', 'familiar', 'mount'].includes(c.kind) ? '<span>Your level for it <b>' + k.mlv + '</b></span>' : '') + '<span>HD ' + (k.hd % 1 ? '1/' + Math.round(1 / k.hd) : k.hd) + (k.hdNote ? ' <small>(' + k.hdNote + ')</small>' : '') + '</span>' +
    '<button type="button" class="mini-btn" data-cp="rename" data-v="' + esc(c.id) + '">Rename</button><button type="button" class="mini-btn" data-cp="rm" data-v="' + esc(c.id) + '">Remove</button></div>' +
    '<div class="cp-grid"><div><div class="cp-abs">' + abil + '</div>' + bar(k.hp, k.maxHp) + '<div class="row35" style="margin-top:6px"><button type="button" class="mini-btn" data-cp="hit" data-v="' + esc(c.id) + '">Damage</button><button type="button" class="mini-btn" data-cp="heal" data-v="' + esc(c.id) + '">Heal</button><button type="button" class="mini-btn" data-cp="full" data-v="' + esc(c.id) + '">Full HP</button></div>' +
    '<table class="t35 cp-t"><tr><th>AC</th><td>' + k.ac + ' <small>touch ' + k.touch + ', flat-footed ' + k.flat + '</small></td></tr><tr><th>Initiative</th><td>' + sgn(k.init) + '</td></tr><tr><th>Speed</th><td>' + esc(k.speed) + '</td></tr><tr><th>Base attack / grapple</th><td>' + sgn(k.bab) + ' / ' + sgn(k.grapple) + '</td></tr>' +
    '<tr><th>Saves</th><td><button type="button" class="mini-btn" data-cp="save" data-s="fort" data-v="' + esc(c.id) + '">Fort ' + sgn(k.fort) + '</button> <button type="button" class="mini-btn" data-cp="save" data-s="ref" data-v="' + esc(c.id) + '">Ref ' + sgn(k.ref) + '</button> <button type="button" class="mini-btn" data-cp="save" data-s="will" data-v="' + esc(c.id) + '">Will ' + sgn(k.will) + '</button></td></tr>' + (k.sr ? '<tr><th>Spell resistance</th><td>' + k.sr + '</td></tr>' : '') + '</table></div>' +
    '<div><h4>Attacks</h4><div class="cp-act">' + atkBtns(c, k) + '</div><ul class="cp-atk">' + k.attacks.map((a) => '<li>' + esc(a.name) + ' ' + a.hits.map(sgn).join('/') + ' ' + esc(a.kind || 'melee') + ' (' + esc(a.dmg) + (a.crit ? '/' + esc(a.crit) : '') + (a.extra ? ' ' + esc(a.extra) : '') + ')</li>').join('') + '</ul>' +
    (b.sa ? '<p><b>Special attacks:</b> ' + esc(b.sa) + '</p>' : '') + (b.sq ? '<p><b>Special qualities:</b> ' + esc(b.sq) + '</p>' : '') + (b.skills ? '<p><b>Skills:</b> ' + esc(b.skills) + (c.kind === 'familiar' ? ' <small>(or your ranks, whichever is better)</small>' : '') + '</p>' : '') + (b.feats ? '<p><b>Feats:</b> ' + esc(b.feats) + '</p>' : '') + '</div></div>' +
    (special ? '<h4>From your level</h4><ul class="cp-sp">' + special + '</ul>' : '') + tricks + (window.Campaign35?.control(c)||'') +
    '<details class="cp-adj"><summary>Change its numbers</summary><div class="grid4">' + [['hp', 'Hit points'], ['ac', 'AC'], ['hit', 'Attack'], ['dmg', 'Damage'], ['fort', 'Fort'], ['ref', 'Ref'], ['will', 'Will'], ['lvAdj', 'Your level for it']].map(([key, l]) => '<label class="fld"><span>' + l + ' ±</span><input class="in" type="number" data-cpa="' + esc(c.id) + '" data-k="' + key + '" value="' + num(key === 'lvAdj' ? c.lvAdj : adj[key]) + '"></label>').join('') + '</div></details>' +
    '<label class="fld"><span>Notes</span><textarea class="in" rows="2" data-cpn="' + esc(c.id) + '">' + esc(c.notes || '') + '</textarea></label></section>';
}

/* ---------- adding one ---------- */
CP.add = async () => {
  await window.SRD.load('monsters');
  const ch = App().ch, cc = D.calcClasses(ch.d35), lv = (k) => cc.list.filter((x) => (x.c.key || '') === k).reduce((s, x) => s + x.L, 0);
  const guess = lv('druid') || lv('ranger') >= 4 ? 'animal' : lv('wizard') || lv('sorcerer') ? 'familiar' : lv('paladin') >= 5 ? 'mount' : 'other';
  const mo = UI.modal({ title: 'Add a companion', icon: 'paw', cls: 'narrow', body: '<label class="fld"><span>What kind</span><select class="in" id="cpK">' + Object.entries(KIND).map(([k, v]) => '<option value="' + k + '"' + (k === guess ? ' selected' : '') + '>' + v[0] + '</option>').join('') + '</select></label><div id="cpPicks" class="cp-picks"></div><label class="fld"><span>Name</span><input class="in" id="cpN" placeholder="Give it a name"></label>',
    footer: '<button type="button" class="btn ghost" id="cpAny">Any SRD creature…</button><span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="cpGo" disabled>Add</button>' });
  let picked = null;
  const draw = () => {
    const k = mo.querySelector('#cpK').value, ids = PICKS[k] || [];
    mo.querySelector('#cpPicks').innerHTML = (ids.length ? ids.map((id) => window.SRD.get('monsters', id)).filter(Boolean).map((e) => '<button type="button" class="btn sm' + (picked && picked.id === e.id ? ' on' : '') + '" data-pk="' + esc(e.id) + '">' + icon(iconFor({ base: { name: e.name } })) + ' ' + esc(e.name.replace(/^Horse, /, '').replace(/^(.+), (.+)$/, '$2 $1')) + '</button>').join('') : '') + '<button type="button" class="btn sm' + (picked === 'blank' ? ' on' : '') + '" data-pk="blank">Blank sheet</button>';
    mo.querySelector('#cpGo').disabled = !picked;
  };
  mo.addEventListener('change', (e) => { if (e.target.id === 'cpK') { picked = null; draw(); } });
  mo.addEventListener('click', (e) => { const b = e.target.closest('[data-pk]'); if (!b) return; picked = b.dataset.pk === 'blank' ? 'blank' : window.SRD.get('monsters', b.dataset.pk); draw(); });
  mo.querySelector('#cpAny').onclick = async () => {
    const kind = mo.querySelector('#cpK').value, name = mo.querySelector('#cpN').value.trim();
    const e = await S35.pickFromSRD('monsters', 'Pick a creature', { icon: 'paw', filter: kind === 'animal' || kind === 'mount' ? (x) => /animal|magical beast/i.test(x.type || '') : null, sub: (x) => [x.type, x.stats && x.stats['Challenge Rating'] ? 'CR ' + x.stats['Challenge Rating'] : ''].filter(Boolean).join(' · ') });
    if (e) finish(kind, e, name);
  };
  const finish = (kind, e, name) => {
    UI.closeModal();
    const base = e === 'blank' ? blankBase(name || 'Companion') : CP.baseFromSRD(e);
    const c = { id: E.uid('cp'), kind, name: name || (e === 'blank' ? 'Companion' : pretty(base.name)), base, hp: null, adj: {}, tricks: [], notes: '' };
    App().act('Added ' + c.name, (ev) => { list(App().ch.d35).push(c); ev.push({ type: 'toast', text: c.name + ' joins you', sub: kindName(c), kind: 'gold', icon: iconFor(c) }); });
  };
  mo.querySelector('#cpGo').onclick = () => finish(mo.querySelector('#cpK').value, picked, mo.querySelector('#cpN').value.trim());
  draw();
};

/* ---------- clicks and edits ---------- */
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-cp]'); if (!b || !App() || !App().ch || !App().ch.d35) return;
  const ch = App().ch, k = b.dataset.cp, c = list(ch.d35).find((y) => y.id === b.dataset.v);
  if (k === 'add') return CP.add();
  if (!c) return;
  const calc = () => CP.calc(ch, c);
  if (k === 'loyalty') return window.Campaign35.editLoyalty(ch,c);
  if (k === 'sheet') { UI.state.tab = 'sheet'; UI.state.s35 = 'companions'; App().render(); return; }
  if (k === 'rm') { if (await UI.confirm('Remove ' + c.name + '?', 'Its sheet is deleted. Undo can bring it back.', 'Remove', true)) App().act('Removed ' + c.name, () => { ch.d35.companions = list(ch.d35).filter((y) => y !== c); }); return; }
  if (k === 'rename') { const n = await UI.prompt('Rename', '', c.name); if (n && n.trim()) App().act('Renamed ' + c.name, () => { c.name = n.trim(); }); return; }
  if (k === 'full') return App().act(c.name + ' healed fully', () => { c.hp = null; });
  if (k === 'hit' || k === 'heal') {
    const n = Number(await UI.prompt((k === 'hit' ? 'Damage to ' : 'Heal ') + c.name, '', '')); if (!(n > 0)) return;
    return App().act(c.name + (k === 'hit' ? ' takes ' : ' heals ') + n, (ev) => { const x = calc(); c.hp = Math.max(-10, Math.min(x.maxHp, x.hp + (k === 'hit' ? -n : n))); if (c.hp <= 0 && k === 'hit') ev.push({ type: 'toast', text: c.name + (c.hp <= -10 ? ' is dead' : ' is down'), kind: 'bad', icon: iconFor(c) }); });
  }
  if (k === 'save') { const x = calc(), s = b.dataset.s; return window.Dice.check(c.name + ' ' + { fort: 'Fortitude', ref: 'Reflex', will: 'Will' }[s], x[s]); }
  if (k === 'atk') {
    const x = calc(), a = x.attacks[+b.dataset.i]; if (!a) return;
    const lo = +((/(\d+)\s*[–-]\s*20/.exec(a.crit || '') || [0, 20])[1]), mult = +((/[x×](\d)/.exec(a.crit || '') || [0, 2])[1]);
    const hits = (e.shiftKey ? a.hits : a.hits.slice(0, 1)).map((bonus, i) => { const d20 = 1 + Math.floor(Math.random() * 20), threat = d20 >= lo, c20 = threat ? 1 + Math.floor(Math.random() * 20) : 0; return { i, bonus, d20, total: d20 + bonus, nat20: d20 === 20, nat1: d20 === 1, threat, confirm: threat ? { d20: c20, total: c20 + bonus, auto: c20 === 20 } : null, dmg: window.Dice.expr(a.dmg || '0'), critExtra: threat ? window.Dice.expr(a.dmg || '0', mult - 1) : null, types: a.extra ? [a.extra] : [] }; });
    return window.Dice.show({ kind: 'attack', label: c.name + ': ' + a.name, hits, crit: { lo, mult } });
  }
});
document.addEventListener('change', (e) => {
  const t = e.target; if (!App() || !App().ch || !App().ch.d35) return;
  const find = (id) => list(App().ch.d35).find((y) => y.id === id);
  if (t.dataset.cpt) { const c = find(t.dataset.cpt), v = [...document.querySelectorAll('[data-cpt="' + t.dataset.cpt + '"]:checked')].map((i) => i.value); if (c) setTimeout(() => App().edit(() => { c.tricks = v; })); }
  if (t.dataset.cpa) { const c = find(t.dataset.cpa), k = t.dataset.k, v = num(t.value); if (c) setTimeout(() => App().edit(() => { if (k === 'lvAdj') c.lvAdj = v; else { c.adj = c.adj || {}; c.adj[k] = v; } })); }
  if (t.dataset.cpn) { const c = find(t.dataset.cpn); if (c) App().edit(() => { c.notes = t.value; }, { render: false }); }
});

/* ---------- hook in: a Companions sub-tab on the sheet ---------- */
if (S35.VIEWS) S35.VIEWS.companions = CP.view;
if (S35.SUBS && !S35.SUBS.some((x) => x[0] === 'companions')) S35.SUBS.splice(S35.SUBS.findIndex((x) => x[0] === 'story'), 0, ['companions', 'Companions', 'paw']);
})();
