/* DM mode (turned on in Customize): party overview from Foundry, encounter builder with runnable SRD monsters,
   a monster browser, rewards (XP, levels, items with hidden info, coins, story unlocks, boons), house rules pushed
   to players, and secrets (hidden rolls, secret notes, secret checks). */
(function () {
'use strict';
const E = window.Engine, UI = window.UI, PG = window.PG;
const esc = UI.esc, icon = UI.icon, glyph = UI.glyph;
const DM = (window.DM35 = {});
const SUBS = [['party', 'Party', 'three-friends'], ['encounter', 'Encounter', 'crossed-swords'], ['monsters', 'Monsters', 'dragon-head'], ['rewards', 'Rewards', 'chest'], ['house', 'House rules', 'scroll-unfurled'], ['secrets', 'Secrets', 'eye-shield']];
const st = () => { const s = window.App.settings.dmState || (window.App.settings.dmState = { enc: [], notes: [], secrets: [], house: { stacking: {}, deathAt: -10, maxHp: true, fullRest: true, variants: {} }, apl: 0 }); return s; };
let saveT = null;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => PG.settings.set({ dmState: st() }), 400); };
DM.state = () => st(); DM.save = () => save();
const rerender = () => { save(); window.App.render(); };
const num = (v) => Number(v) || 0;
const firstInt = (s) => { const m = /[+\-−]?\d+/.exec(String(s || '')); return m ? parseInt(m[0].replace('−', '-'), 10) : 0; };
const crNum = (s) => { const t = String(s || '').trim(); const f = /^(\d+)\s*\/\s*(\d+)/.exec(t); return f ? +f[1] / +f[2] : parseFloat(t) || 0; };

/* ---------- monsters ---------- */
function parseAttacks(txt) {
  const out = [];
  // the SRD writes minus signs as dashes ("1d2–4", "bite –1")
  for (const part of String(txt || '').replace(/[–−]/g, '-').split(/\s+(?:or|and)\s+|;\s*/i)) {
    const m = /^(.+?)\s+([+\-−]\d+(?:\/[+\-−]\d+)*)\s+(melee touch|ranged touch|melee|ranged)\s*\(([^)]*)\)/i.exec(part.trim());
    if (!m) continue;
    const hits = m[2].split('/').map((x) => parseInt(x.replace('−', '-'), 10));
    const dm = /(\d+d\d+(?:\s*[+\-−]\s*\d+)?|\d+)(?:\/([\d–-]+(?:\/[x×]\d)?|[x×]\d))?(.*)$/i.exec(m[4]);
    out.push({ name: m[1].replace(/^\d+\s+/, '').trim(), hits, kind: m[3].toLowerCase(), dmg: dm ? dm[1].replace(/\s/g, '').replace('−', '-') : '', crit: dm && dm[2] ? dm[2] : '', extra: dm ? dm[3].trim() : '' });
  }
  return out;
}
DM.parseAttacks = parseAttacks;
function fromSRD(e) {
  // the SRD writes minus signs as dashes ("Will –1", "+0/–12"): read them as minus everywhere
  const s = {}; for (const [k, v] of Object.entries(e.stats || {})) s[k] = String(v).replace(/[–−]/g, '-');
  const hp = /\((\d+)\s*hp\)/i.exec(s['Hit Dice'] || '');
  const saves = s.Saves || '';
  return { id: E.uid('m'), srd: e.id, name: e.name, type: e.type || '', hp: hp ? +hp[1] : firstInt(s['Hit Dice']) * 5, max: hp ? +hp[1] : firstInt(s['Hit Dice']) * 5, ac: firstInt(s['Armor Class']), acText: s['Armor Class'] || '', init: firstInt(s.Initiative), initRoll: null, cr: s['Challenge Rating'] || '', speed: s.Speed || '',
    fort: firstInt((/Fort\s*([+\-−]\d+)/.exec(saves) || [])[1]), ref: firstInt((/Ref\s*([+\-−]\d+)/.exec(saves) || [])[1]), will: firstInt((/Will\s*([+\-−]\d+)/.exec(saves) || [])[1]), attacks: parseAttacks(s.Attack), full: parseAttacks(s['Full Attack']), sa: s['Special Attacks'] || '', sq: s['Special Qualities'] || '', skills: s.Skills || '', grapple: (/\/\s*([+\-−]\d+)/.exec(s['Base Attack/Grapple'] || '') || [])[1] || '', cond: [], notes: '' };
}
DM.fromSRD = fromSRD;
const roll = (label, mod, opts) => window.Dice.check(label, mod, Object.assign({ big: false }, opts || {}));
function rollAttack(mo, a, full) {
  const list = full ? a.hits : a.hits.slice(0, 1);
  const hits = list.map((b) => { const d20 = 1 + Math.floor(Math.random() * 20); const dmg = window.Dice.expr(a.dmg || '0'); const lo = (/(\d+)\s*[–-]\s*20/.exec(a.crit || '') || [0, 20])[1]; const threat = d20 >= +lo; return { i: 0, bonus: b, d20, total: d20 + b, nat20: d20 === 20, nat1: d20 === 1, threat, confirm: threat ? (() => { const c = 1 + Math.floor(Math.random() * 20); return { d20: c, total: c + b, auto: c === 20 }; })() : null, dmg, critExtra: null, types: a.extra ? [a.extra] : [] }; });
  window.Dice.show({ kind: 'attack', label: mo.name + ': ' + a.name, hits, secret: true }, { big: false });
}

/* ---------- the view ---------- */
DM.view = (ch, V) => {
  const sub = UI.state.dmSub || 'party';
  let h = '<div class="s35 dm35"><nav class="s35-nav">' + SUBS.map(([k, n, ic]) => '<button type="button" class="' + (k === sub ? 'on' : '') + '" data-dm="sub" data-v="' + k + '">' + icon(ic) + '<span>' + esc(n) + '</span></button>').join('') +
    '<div class="dm-link ' + (window.Foundry.connected ? 'on' : '') + '">' + (window.Foundry.connected ? 'Foundry: ' + esc(window.Foundry.status.world || '') + (window.Foundry.status.isGM ? '' : '<br><small>You’re not the GM in Foundry, so handing things out won’t reach players.</small>') : 'Foundry not linked<br><small>Party, rewards and secret checks need the link.</small>') + '</div></nav><div class="s35-body">';
  h += (VIEWS[sub] || VIEWS.party)(ch, V) + '</div></div>';
  return h;
};
const VIEWS = {};
const party = () => (window.Foundry.party || []).filter((p) => !p.isGM);
const apl = () => { const ls = party().map((p) => num(p.level)).filter(Boolean); return st().apl || (ls.length ? Math.round(ls.reduce((a, b) => a + b, 0) / ls.length) : 0); };
VIEWS.party = () => {
  const ps = party();
  let h = '<section class="s35-card"><h3>Party</h3>' + (ps.length ? '' : '<p class="hint">Players show up here when they open Foundry with the module and Pocket Gamemaster running. Players without the app show their Foundry HP only.</p>') + '<div class="dm-party">';
  for (const p of ps) {
    const s = p.sheet || {};
    const pct = p.max ? Math.max(0, Math.min(100, (p.hp / p.max) * 100)) : 0;
    h += '<div class="dm-pc"><div class="dm-pc-h"><span class="pm-img">' + (p.img && /^(data:|https?:|\/)/.test(p.img) ? '<img alt="" src="' + esc(p.img) + '">' : esc((p.name || '?').charAt(0))) + '</span><div><b>' + esc(p.name) + '</b><small>' + esc([p.user, s.race, s.classes].filter(Boolean).join(' · ')) + '</small></div>' + (p.level ? '<span class="dm-lv">' + p.level + '</span>' : '') + '</div>' +
      '<div class="pm-bar"><i style="width:' + pct + '%"></i><small>' + num(p.hp) + ' / ' + num(p.max) + (p.temp ? ' +' + p.temp : '') + '</small></div>' +
      (p.app ? '<div class="dm-stats">' + [['AC', s.ac], ['Touch', s.touch], ['FF', s.ff], ['Fort', s.fort], ['Ref', s.ref], ['Will', s.will], ['Init', s.init], ['SR', s.sr]].filter(([, v]) => v != null && v !== 0).map(([k, v]) => '<span><small>' + k + '</small><b>' + v + '</b></span>').join('') + '</div>' +
        '<div class="dm-skills">' + Object.entries(s.skills || {}).filter(([k]) => /spot|listen|search|sense motive/i.test(k)).map(([k, v]) => '<i>' + esc(k) + ' ' + (v >= 0 ? '+' : '') + v + '</i>').join('') + '</div>' : '<p class="hint">Foundry only (no Pocket Gamemaster).</p>') +
      ((p.conditions || []).length ? '<div class="pm-c">' + p.conditions.map((c) => '<i class="cond">' + esc(c) + '</i>').join('') + '</div>' : '') +
      '<div class="row35"><button type="button" class="btn sm" data-dm="give" data-v="' + esc(p.userId) + '">' + icon('chest') + ' Give…</button><button type="button" class="btn sm" data-dm="secret" data-v="' + esc(p.userId) + '">' + icon('eye-shield') + ' Secret check</button>' + (s.feats && s.feats.length ? '<button type="button" class="btn sm ghost" data-dm="feats" data-v="' + esc(p.userId) + '">Feats (' + s.feats.length + ')</button>' : '') + '</div></div>';
  }
  h += '</div></section>';
  return h;
};
VIEWS.encounter = () => {
  const s = st(), list = s.enc;
  const power = list.reduce((t, mo) => t + Math.pow(2, crNum(mo.cr) / 2), 0);
  const el = list.length ? Math.max(0, Math.round(2 * Math.log2(power))) : 0, a = apl();
  const diff = !list.length || !a ? '' : el < a - 2 ? 'Easy' : el < a ? 'Easy-ish' : el === a ? 'Challenging' : el <= a + 4 ? 'Hard' : 'Deadly';
  let h = '<section class="s35-card"><div class="sk35-top"><h3>Encounter</h3><span>Encounter level <b>' + el + '</b></span><span>Party level <input class="in sm" type="number" min="0" value="' + a + '" data-dmp="apl"></span>' + (diff ? '<span class="dm-diff ' + diff.toLowerCase().replace(/[^a-z]/g, '') + '">' + diff + '</span>' : '') + '<span class="grow"></span><button type="button" class="btn sm" data-dm="init-all">' + icon('sprint') + ' Roll initiative</button><button type="button" class="btn sm" data-dm="tab-monsters">' + glyph('plus') + ' Add monsters</button>' + (list.length ? '<button type="button" class="btn sm ghost" data-dm="enc-clear">Clear</button>' : '') + '</div>';
  if (!list.length) h += '<p class="hint">Add monsters from the Monsters tab. Each one gets its own HP, initiative, conditions and attack buttons.</p>';
  const sorted = list.slice().sort((x, y) => (y.initRoll ?? -99) - (x.initRoll ?? -99));
  for (const mo of sorted) {
    const pct = mo.max ? Math.max(0, Math.min(100, (mo.hp / mo.max) * 100)) : 0;
    h += '<div class="dm-mon' + (mo.hp <= 0 ? ' down' : '') + '"><div class="dm-mon-h"><span class="dm-init" title="Initiative">' + (mo.initRoll != null ? mo.initRoll : '—') + '</span><div class="dm-mon-n"><b>' + esc(mo.name) + '</b><small>' + esc(['CR ' + mo.cr, 'AC ' + mo.ac, mo.speed.split(',')[0]].filter(Boolean).join(' · ')) + '</small></div>' +
      '<div class="dm-hp"><div class="pm-bar"><i style="width:' + pct + '%"></i><small>' + mo.hp + ' / ' + mo.max + '</small></div><div class="row35"><input class="in sm" type="number" placeholder="amt" data-dmamt="' + mo.id + '"><button type="button" class="mini-btn" data-dm="dmg" data-v="' + mo.id + '">Damage</button><button type="button" class="mini-btn" data-dm="heal" data-v="' + mo.id + '">Heal</button></div></div>' +
      (mo.adv && mo.adv.recharge && mo.adv.recharge.length ? '<span class="rc-chips">' + mo.adv.recharge.map((r, i) => '<button type="button" class="chip' + (r.ready ? ' on' : '') + '" data-dm="rcuse" data-v="' + mo.id + '|' + i + '" title="' + (r.ready ? 'Ready: click when it’s used' : 'Spent: roll recharge each round') + '">' + esc(r.name) + '</button>').join('') + '<button type="button" class="mini-btn" data-dm="recharge" data-v="' + mo.id + '">Roll recharge</button></span>' : '') + (mo.adv && mo.adv.boss && mo.adv.boss.phases && mo.adv.boss.phases.length ? '<small class="boss-ph">' + esc(mo.adv.boss.phases.join(' · ')) + '</small>' : '') + '<button type="button" class="mini-btn" data-dm="sheet" data-v="' + mo.id + '" title="Full sheet: rename, items, every number">Sheet</button><button type="button" class="mini-btn" data-dm="scale" data-v="' + mo.id + '" title="Advance or scale this monster">Scale</button><button type="button" class="mini-btn" data-dm="dup" data-v="' + mo.id + '" title="Add another">+1</button><button type="button" class="mini-btn" data-dm="rm" data-v="' + mo.id + '">×</button></div>' +
      '<div class="dm-mon-a">' + mo.attacks.map((x, i) => '<button type="button" class="chip" data-dm="atk" data-v="' + mo.id + '" data-i="' + i + '">' + esc(x.name) + ' ' + (x.hits[0] >= 0 ? '+' : '') + x.hits[0] + ' (' + esc(x.dmg) + ')</button>').join('') + mo.full.filter((x) => x.hits.length > 1).map((x, i) => '<button type="button" class="chip" data-dm="full" data-v="' + mo.id + '" data-i="' + i + '">Full: ' + esc(x.name) + ' ' + x.hits.map((b) => (b >= 0 ? '+' : '') + b).join('/') + '</button>').join('') +
      ['fort', 'ref', 'will'].map((k) => '<button type="button" class="chip" data-dm="save" data-v="' + mo.id + '" data-k="' + k + '">' + k.charAt(0).toUpperCase() + k.slice(1) + ' ' + (mo[k] >= 0 ? '+' : '') + mo[k] + '</button>').join('') + '</div>' +
      '<div class="dm-mon-c">' + ['prone', 'stunned', 'dazed', 'frightened', 'shaken', 'grappled', 'blinded', 'entangled', 'sickened', 'nauseated', 'paralyzed', 'flat-footed'].map((c) => '<button type="button" class="chip sm' + (mo.cond.includes(c) ? ' on' : '') + '" data-dm="cond" data-v="' + mo.id + '" data-k="' + c + '">' + c + '</button>').join('') + '</div>' +
      (mo.sa || mo.sq ? '<details><summary>Special abilities</summary><p class="hint">' + esc(mo.sa) + (mo.sa && mo.sq ? ' · ' : '') + esc(mo.sq) + '</p></details>' : '') + '</div>';
  }
  return h + '</section>';
};
VIEWS.monsters = () => {
  const q = String(UI.state.dmQ || '').toLowerCase();
  const all = window.SRD.ready('monsters') ? window.SRD.list('monsters') : [];
  if (!all.length) { window.SRD.load('monsters').then(() => window.App.render()); return '<section class="s35-card"><p class="hint">Loading the SRD monsters…</p></section>'; }
  // bosses read from your documents come first
  const custom = (st().custom || []);
  // epic filter: SRD epic monsters and anything above CR 20 (dragon ages, advanced monsters)
  const epicOnly = !!UI.state.dmEpic, isEpic = (m) => m.epic || crNum((m.stats || {})['Challenge Rating']) > 20;
  const hits = all.filter((m) => (!q || m.name.toLowerCase().includes(q) || (m.type || '').toLowerCase().includes(q)) && (!epicOnly || isEpic(m))).slice(0, 200);
  const sel = UI.state.dmMon ? all.find((m) => m.id === UI.state.dmMon) : null;
  let h = '<div class="dm-mons"><section class="s35-card"><input class="in" placeholder="Search monsters (name or type)…" value="' + esc(UI.state.dmQ || '') + '" data-dmp="q"><div class="row35" style="margin:6px 0"><button type="button" class="chip' + (epicOnly ? ' on' : '') + '" data-dm="epic">Epic only (CR 21+)</button><button type="button" class="chip" data-dm="bossdoc">Read bosses from a document…</button>' + (custom.length ? '</div><div class="sec-title">Your bosses</div>' + custom.map((b) => '<div class="boss-row"><b>' + esc(b.name) + '</b> <small>CR ' + esc(b.cr) + ', ' + b.hp + ' HP' + (b.phases.length ? ', ' + b.phases.length + ' phases' : '') + (b.recharge.length ? ', ' + b.recharge.length + ' recharge powers' : '') + (b.tiers.length ? ', damage by party level' : '') + '</small> <button type="button" class="mini-btn" data-dm="bossadd" data-v="' + esc(b.id) + '">Add to encounter</button></div>').join('') + '<p class="hint">Damage tiers use the party level set on the Encounter page' + (st().apl ? ' (' + st().apl + ')' : '') + '.</p><div>' : '') + '<small class="hint">' + all.length + ' monsters, ' + all.filter(isEpic).length + ' epic</small></div><div class="pk35">' + hits.map((m) => '<button type="button" class="pk-i' + (sel && sel.id === m.id ? ' on' : '') + '" data-dm="mon" data-v="' + esc(m.id) + '"><b>' + esc(m.name) + '</b><small>CR ' + esc((m.stats || {})['Challenge Rating'] || '?') + ' · ' + esc((m.type || '').slice(0, 60)) + '</small></button>').join('') + '</div></section>';
  if (sel) {
    const s = sel.stats || {};
    h += '<section class="s35-card dm-stat"><div class="sk35-top"><h3>' + esc(sel.name) + '</h3><span class="grow"></span><button type="button" class="btn sm primary" data-dm="add" data-v="' + esc(sel.id) + '">' + glyph('plus') + ' Add to encounter</button>' + '<button type="button" class="btn sm" data-dm="scale-srd" data-v="' + esc(sel.id) + '">Add scaled…</button></div><p class="hint">' + esc(sel.type || '') + '</p><table class="t35">' + Object.entries(s).map(([k, v]) => '<tr><th>' + esc(k) + '</th><td style="text-align:left">' + esc(v) + '</td></tr>').join('') + '</table>' + (sel.text ? '<details><summary>Description and abilities</summary><p class="hint">' + esc(String(sel.text).slice(0, 4000)) + '</p></details>' : '') + '</section>';
  }
  return h + '</div>';
};
VIEWS.rewards = () => {
  const ps = party();
  const who = '<select class="in" id="rwTo"><option value="all">Everyone</option>' + ps.map((p) => '<option value="' + esc(p.userId) + '">' + esc(p.name + ' (' + p.user + ')') + '</option>').join('') + '</select>';
  return '<section class="s35-card"><h3>Hand out rewards</h3><div class="grid2"><label class="fld"><span>To</span>' + who + '</label><label class="fld"><span>Note (shown with it)</span><input class="in" id="rwNote" placeholder="For saving the village"></label></div>' +
    '<div class="grid3"><label class="fld"><span>XP</span><input class="in" id="rwXp" type="number" min="0" placeholder="0"></label><label class="fld"><span>Gold</span><input class="in" id="rwGp" type="number" min="0" placeholder="0"></label><label class="check" style="align-self:end"><input type="checkbox" id="rwLvl"> Grant a level (milestone)</label></div>' +
    '<div class="sec-title">Items</div><div id="rwItems" class="dl35">' + (UI.state.rwItems || []).map((it, i) => '<span class="chip35">' + esc(it.name) + (it.hidden ? ' <small>(hidden info)</small>' : '') + '<i data-dm="rw-rm" data-v="' + i + '">×</i></span>').join('') + '<button type="button" class="mini-btn" data-dm="rw-srd">+ From the SRD</button><button type="button" class="mini-btn" data-dm="rw-custom">+ Custom item</button></div>' +
    '<div class="sec-title">Story unlock or boon</div><div class="dl35">' + (UI.state.rwUnlock ? '<span class="chip35">' + esc(UI.state.rwUnlock.name) + '<i data-dm="rw-unlock-x">×</i></span>' : '') + '<button type="button" class="mini-btn" data-dm="rw-feat">+ Feat (no prerequisites needed)</button><button type="button" class="mini-btn" data-dm="rw-boon">+ Boon or blessing</button></div>' +
    '<div class="row35" style="margin-top:12px"><button type="button" class="btn primary" data-dm="rw-send">' + icon('chest') + ' Give it</button></div><p class="hint">Players get it straight away with a note. Items can carry hidden information that only shows on your side until you reveal it.</p></section>';
};
const BT = () => window.App.ch.bonusTypes || [];
const VARIANTS = [['spellPoints', 'Spell points instead of spell slots (UA)'], ['armorDR', 'Armor as damage reduction (UA)'], ['defense', 'Defense bonus by class level (UA)'], ['vitality', 'Vitality and wound points (UA)'], ['reputation', 'Reputation (UA)'], ['honor', 'Honor (UA)'], ['sanity', 'Sanity (UA)'], ['taint', 'Taint (UA)'], ['recharge', 'Recharge magic (UA)'], ['actionPoints', 'Action points'], ['heroPoints', 'Hero points'], ['fatePoints', 'Fate points'], ['mythic', 'Mythic tiers and mythic power'], ['gestalt', 'Gestalt characters']];
VIEWS.house = () => {
  const h0 = st().house;
  return '<section class="s35-card"><h3>House rules</h3><p class="hint">These go to every player’s app when you press Send. Your table’s own rules win over the book.</p>' +
    '<div class="sec-title">Which bonus types stack</div><div class="dm-bt">' + BT().map((b) => { const on = h0.stacking[b.id] != null ? h0.stacking[b.id] : !!b.stack; return '<label class="check"><input type="checkbox" data-dmh="stack" data-v="' + esc(b.id) + '"' + (on ? ' checked' : '') + '> ' + esc(b.name) + '</label>'; }).join('') + '</div>' +
    '<div class="sec-title">Basics</div><div class="grid3"><label class="fld"><span>Dead at</span><select class="in" data-dmh="deathAt"><option value="-10"' + (h0.deathAt === -10 ? ' selected' : '') + '>−10 HP</option><option value="-con"' + (h0.deathAt === '-con' ? ' selected' : '') + '>Negative Con score</option><option value="0"' + (h0.deathAt === 0 ? ' selected' : '') + '>0 HP</option></select></label><label class="check"><input type="checkbox" data-dmh="maxHp"' + (h0.maxHp ? ' checked' : '') + '> Max hit points every level</label><label class="check"><input type="checkbox" data-dmh="fullRest"' + (h0.fullRest ? ' checked' : '') + '> 8-hour rest is a full heal</label></div>' +
    '<div class="sec-title">Variant rules and extra systems</div><div class="dm-bt">' + VARIANTS.map(([k, n]) => '<label class="check"><input type="checkbox" data-dmh="var" data-v="' + k + '"' + (h0.variants[k] ? ' checked' : '') + '> ' + esc(n) + '</label>').join('') + '</div>' +
    '<div class="row35" style="margin-top:12px"><button type="button" class="btn primary" data-dm="house-send">' + icon('scroll-unfurled') + ' Send to players</button></div></section>';
};
VIEWS.secrets = () => {
  const s = st();
  return '<div class="s35-grid"><section class="s35-card"><h3>Hidden roll</h3><p class="hint">Only you see these.</p><div class="row35"><input class="in" id="hrMod" type="number" placeholder="Modifier" style="max-width:120px"><input class="in" id="hrLbl" placeholder="What for (optional)"><button type="button" class="btn sm" data-dm="hidden-roll">' + icon('d20') + ' Roll d20</button></div></section>' +
    '<section class="s35-card"><h3>Secret check results</h3>' + (s.secrets.length ? '<ul class="cond35">' + s.secrets.slice(-30).reverse().map((r) => '<li><b>' + esc(r.char) + ': ' + esc(r.label) + ' ' + r.total + '</b><small>d20 ' + r.d20 + ' ' + (r.mod >= 0 ? '+' : '') + r.mod + ' · ' + new Date(r.at).toLocaleTimeString() + '</small></li>').join('') + '</ul><button type="button" class="mini-btn" data-dm="sec-clear">Clear</button>' : '<p class="hint">Ask for a secret check from the Party tab (Spot, Listen, Sense Motive…). Players don’t see the roll; the result comes only to you.</p>') + '</section>' +
    '<section class="s35-card span2"><h3>Secret notes</h3>' + s.notes.map((n, i) => '<div class="dm-note"><input class="in" value="' + esc(n.title) + '" data-dmn="title" data-i="' + i + '"><textarea class="in" rows="3" data-dmn="text" data-i="' + i + '">' + esc(n.text) + '</textarea><button type="button" class="mini-btn" data-dm="note-rm" data-v="' + i + '">×</button></div>').join('') + '<button type="button" class="btn sm" data-dm="note-add">' + glyph('plus') + ' New note</button></section></div>';
};

/* ---------- actions ---------- */
const send = (to, payload) => { if (!window.Foundry.connected) { UI.toast({ text: 'Link Foundry first', sub: 'Rewards and secret checks travel through Foundry.', kind: 'warn' }); return false; } window.Foundry.send({ type: 'gm', to: to || 'all', payload }); return true; };
DM.fromPlayer = (m) => {
  const p = m.payload || {};
  if (p.kind === 'secret-result') { st().secrets.push(Object.assign({ at: Date.now() }, p)); save(); UI.toast({ text: p.char + ': ' + p.label + ' ' + p.total, sub: 'Secret check (only you see this)', kind: 'info', icon: 'eye-shield' }); if (UI.state.tab === 'dm') window.App.render(); }
};
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-dm]'); if (!el || !window.App || UI.state.tab !== 'dm') return;
  const k = el.dataset.dm, v = el.dataset.v, s = st();
  const mo = () => s.enc.find((x) => x.id === v);
  switch (k) {
    case 'sub': UI.state.dmSub = v; window.App.render(); break;
    case 'tab-monsters': UI.state.dmSub = 'monsters'; window.App.render(); break;
    case 'mon': UI.state.dmMon = v; window.App.render(); break;
    case 'add': { const e2 = window.SRD.get('monsters', v); if (e2) { const nm = fromSRD(e2); const same = s.enc.filter((y) => y.srd === e2.id).length; if (same) nm.name = e2.name + ' ' + (same + 1); s.enc.push(nm); UI.toast({ text: e2.name + ' added to the encounter', kind: 'gold' }); rerender(); } break; }
    case 'epic': UI.state.dmEpic = !UI.state.dmEpic; window.App.render(); break;
    case 'bossdoc': if (window.Extras35) window.Extras35.importBosses(); break;
    case 'bossadd': { const lv = Number(st().apl) || (window.Foundry && window.Foundry.party && window.Foundry.party.length ? Math.round(window.Foundry.party.reduce((t, p) => t + (Number(p.level) || 0), 0) / window.Foundry.party.length) : 10); if (window.Extras35) window.Extras35.addBoss(v, lv); break; }
    case 'recharge': if (window.Extras35) window.Extras35.rollRecharge(v); break;
    case 'rcuse': { const [mid, i] = v.split('|'); if (window.Extras35) window.Extras35.useRecharge(mid, +i); break; }
    case 'sheet': if (window.MonUI35) window.MonUI35.sheet(v); break;
    case 'scale': if (window.MonUI35) window.MonUI35.scale({ id: v }); break;
    case 'scale-srd': if (window.MonUI35) window.MonUI35.scale({ srd: v }); break;
    case 'dup': { const x = mo(); if (x) { const n = Object.assign(E.clone(x), { id: E.uid('m'), hp: x.max, initRoll: null, cond: [] }); const base = x.name.replace(/\s+\d+$/, ''); n.name = base + ' ' + (s.enc.filter((y) => y.name.startsWith(base)).length + 1); s.enc.push(n); rerender(); } break; }
    case 'rm': s.enc = s.enc.filter((x) => x.id !== v); rerender(); break;
    case 'enc-clear': if (await UI.confirm('Clear the encounter?', '', 'Clear', true)) { s.enc = []; rerender(); } break;
    case 'init-all': for (const x of s.enc) x.initRoll = 1 + Math.floor(Math.random() * 20) + num(x.init); rerender(); break;
    case 'dmg': case 'heal': { const x = mo(); const inp = document.querySelector('[data-dmamt="' + v + '"]'); const n = Math.abs(num(inp && inp.value)); if (x && n) { x.hp = k === 'dmg' ? x.hp - n : Math.min(x.max, x.hp + n); rerender(); } break; }
    case 'atk': case 'full': { const x = mo(); if (x) { const list = k === 'full' ? x.full.filter((y) => y.hits.length > 1) : x.attacks; const a = list[+el.dataset.i]; if (a) rollAttack(x, a, k === 'full'); } break; }
    case 'save': { const x = mo(); if (x) roll(x.name + ' ' + el.dataset.k + ' save', num(x[el.dataset.k]), { secret: true }); break; }
    case 'cond': { const x = mo(); if (x) { const c = el.dataset.k; x.cond = x.cond.includes(c) ? x.cond.filter((y) => y !== c) : x.cond.concat([c]); rerender(); } break; }
    case 'give': UI.state.dmSub = 'rewards'; window.App.render(); setTimeout(() => { const t = document.getElementById('rwTo'); if (t) t.value = v; }, 30); break;
    case 'secret': { const p = party().find((x) => x.userId === v); const opts = [['sk_spot', 'Spot'], ['sk_listen', 'Listen'], ['sk_search', 'Search'], ['sk_sense_motive', 'Sense Motive'], ['sk_survival', 'Survival'], ['sk_knowledge_arcana', 'Knowledge (arcana)'], ['will', 'Will save'], ['fort', 'Fortitude save'], ['ref', 'Reflex save'], ['init', 'Initiative']];
      UI.menuPop('Secret check for ' + (p ? p.name : 'player'), opts.map(([id, n]) => ({ label: n, go: () => { if (send(v, { secretCheck: { id: E.uid('sc'), stat: id, label: n } })) UI.toast({ text: 'Asked ' + (p ? p.name : 'them') + ' for a secret ' + n + ' check', kind: 'info', sub: 'The result shows under Secrets.' }); } })), el); break; }
    case 'feats': { const p = party().find((x) => x.userId === v); if (p && p.sheet) UI.modal({ title: p.name + '’s feats', icon: 'upgrade', cls: 'narrow', body: '<div class="dl35">' + p.sheet.feats.map((f) => '<span class="chip35">' + esc(f) + '</span>').join('') + '</div>', footer: '<span class="grow"></span><button type="button" class="btn primary" data-close>Close</button>' }); break; }
    case 'rw-rm': UI.state.rwItems.splice(+v, 1); window.App.render(); break;
    case 'rw-srd': { const t = await new Promise((res) => UI.menuPop('Which list?', [['magicItems', 'Magic items'], ['weapons', 'Weapons'], ['armor', 'Armor'], ['goods', 'Gear']].map(([id, n]) => ({ label: n, go: () => res(id) })), el)); const e2 = await window.Sheet35.pickFromSRD(t, 'Give an item', {}); if (e2) { const hidden = await UI.prompt('Hidden information (optional)', 'Only you see this until you reveal it, like a curse or its real power.', ''); (UI.state.rwItems = UI.state.rwItems || []).push({ name: e2.name, srdId: e2.id, weight: window.D35.firstInt(e2.weight) || 0, value: e2.cost || e2.price || '', hidden: hidden || '' }); window.App.render(); } break; }
    case 'rw-custom': { const nm = await UI.prompt('Item name', 'Like “Silver dagger of the moon”', ''); if (nm) { const desc = await UI.prompt('What players see', '', '', { long: true }); const hidden = await UI.prompt('Hidden information (optional)', 'Only you see this until you reveal it.', '', { long: true }); (UI.state.rwItems = UI.state.rwItems || []).push({ name: nm, desc: desc || '', hidden: hidden || '', homebrew: true }); window.App.render(); } break; }
    case 'rw-feat': { const e2 = await window.Sheet35.pickFromSRD('feats', 'Story unlock: pick a feat', { icon: 'upgrade' }); if (e2) { UI.state.rwUnlock = { kind: 'feat', id: e2.id, name: e2.name }; window.App.render(); } break; }
    case 'rw-boon': { const nm = await UI.prompt('Boon name', 'Like “Blessing of the Dawn”', ''); if (nm) { const text = await UI.prompt('What it does', 'Like “+2 sacred bonus on Will saves”', '', { long: true }); const oath = await UI.prompt('Oath that keeps it (optional)', 'Breaking it switches the boon off', ''); UI.state.rwUnlock = { kind: 'boon', name: nm, text: text || '', oaths: oath ? [oath] : [] }; window.App.render(); } break; }
    case 'rw-unlock-x': UI.state.rwUnlock = null; window.App.render(); break;
    case 'rw-send': {
      const to = document.getElementById('rwTo').value, note = document.getElementById('rwNote').value.trim();
      const xp = num(document.getElementById('rwXp').value), gp = num(document.getElementById('rwGp').value), lvl = document.getElementById('rwLvl').checked;
      const items = (UI.state.rwItems || []).map((it) => { const o = Object.assign({}, it); delete o.hidden; if (it.hidden) o.dmHidden = true; return o; });
      const u = UI.state.rwUnlock;
      const payload = { note, xp: xp || undefined, coins: gp ? { gp } : undefined, level: lvl || undefined, items: items.length ? items : undefined, unlock: u && u.kind === 'feat' ? { id: u.id, name: u.name } : undefined, boon: u && u.kind === 'boon' ? { name: u.name, text: u.text, oaths: u.oaths } : undefined };
      if (!xp && !gp && !lvl && !items.length && !u && !note) return UI.toast({ text: 'Nothing to give yet', kind: 'warn' });
      if (send(to, payload)) { s.given = (s.given || []).concat([{ at: Date.now(), to, payload, hidden: (UI.state.rwItems || []).filter((x) => x.hidden).map((x) => ({ name: x.name, hidden: x.hidden })) }]); UI.state.rwItems = []; UI.state.rwUnlock = null; save(); UI.toast({ text: 'Sent', kind: 'gold', icon: 'chest' }); window.App.render(); }
      break;
    }
    case 'house-send': { if (send('all', { houseRules: s.house })) { UI.toast({ text: 'House rules sent to the table', kind: 'gold' }); if (window.Foundry.applyHouse) window.App.edit((c) => window.Foundry.applyHouse(c, s.house)); } break; }
    case 'hidden-roll': { const mod = num(document.getElementById('hrMod').value); const lbl = document.getElementById('hrLbl').value.trim() || 'Hidden roll'; window.Dice.check(lbl, mod, { secret: true, big: false }); break; }
    case 'sec-clear': s.secrets = []; rerender(); break;
    case 'note-add': s.notes.push({ title: 'Note', text: '' }); rerender(); break;
    case 'note-rm': s.notes.splice(+v, 1); rerender(); break;
  }
});
document.addEventListener('change', (e) => {
  if (UI.state.tab !== 'dm') return;
  const el = e.target, s = st();
  if (el.matches('[data-dmp="apl"]')) { s.apl = Math.max(0, num(el.value)); rerender(); }
  if (el.matches('[data-dmh]')) { const k = el.dataset.dmh; if (k === 'stack') s.house.stacking[el.dataset.v] = el.checked; else if (k === 'var') s.house.variants[el.dataset.v] = el.checked; else if (k === 'deathAt') s.house.deathAt = el.value === '-con' ? '-con' : Number(el.value); else s.house[k] = el.checked; save(); }
  if (el.matches('[data-dmn]')) { const n = s.notes[+el.dataset.i]; if (n) { n[el.dataset.dmn] = el.value; save(); } }
});
document.addEventListener('input', (e) => { if (UI.state.tab !== 'dm') return; const el = e.target; if (el.matches('[data-dmp="q"]')) { UI.state.dmQ = el.value; clearTimeout(DM._qt); DM._qt = setTimeout(() => { window.App.render(); const i = document.querySelector('[data-dmp="q"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); } });
if (UI.views) UI.views.dm = (ch, V) => DM.view(ch, V);
DM.setVisible = (on) => { const b = document.querySelector('#tabs [data-tab="dm"]'); if (b) b.hidden = !on; if (!on && UI.state.tab === 'dm') { UI.state.tab = 'battle'; window.App.render(); } };
})();
