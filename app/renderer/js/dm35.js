/* DM mode (turned on in Customize): party overview from Foundry, encounter builder with runnable SRD monsters,
   a monster browser, rewards (XP, levels, items with hidden info, coins, story unlocks, boons), house rules pushed
   to players, and secrets (hidden rolls, secret notes, secret checks). */
(function () {
'use strict';
const E = window.Engine, UI = window.UI, PG = window.PG;
const esc = UI.esc, icon = UI.icon, glyph = UI.glyph;
const DM = (window.DM35 = {});
const SUBS = [['party', 'Party', 'three-friends'], ['calendar','Calendar','sands-of-time'], ['requests','Requests','scroll-unfurled'], ['encounter', 'Encounter', 'crossed-swords'], ['monsters', 'Monsters', 'dragon-head'], ['rewards', 'Rewards', 'chest'], ['shops','Shops','shop'], ['casino', 'Casino', 'rolling-dices'], ['house', 'House rules', 'scroll-unfurled'], ['permissions','Permissions','eye-shield'], ['secrets', 'Secrets', 'eye-shield'], ['tokens','Tokens','dragon-head']];
const st = () => { const s = window.App.settings.dmState || (window.App.settings.dmState = { enc: [], notes: [], secrets: [], house: { stacking: {}, deathAt: -10, maxHp: true, fullRest: true, variants: {} }, apl: 0 }); s.house=window.CampaignRules35.normalizeFullRest(s.house); return s; };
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
function maximumDiceHP(raw){
 const text=String(raw||'').split('(')[0].replace(/[–−]/g,'-').replace(/,/g,'').replace(/\bplus\b/gi,'+').replace(/\s/g,'');
 if(!/^(?:\d+\/\d+|\d+)d\d+(?:[+-](?:(?:\d+\/\d+|\d+)d\d+|\d+))*$/i.test(text))return null;
 let total=0;for(const term of text.match(/[+-]?(?:\d+\/\d+|\d+)(?:d\d+)?/gi)||[]){const m=/^([+-]?\d+)(?:\/(\d+))?d(\d+)$/i.exec(term);if(m){if(m[2]==='0')return null;total+=Number(m[1])/Number(m[2]||1)*Number(m[3]);}else total+=Number(term);}
 return Number.isFinite(total)?Math.max(1,Math.floor(total)):null;
}
DM.maximumDiceHP=maximumDiceHP;
function fromSRD(e) {
  // the SRD writes minus signs as dashes ("Will –1", "+0/–12"): read them as minus everywhere
  const s = {}; for (const [k, v] of Object.entries(e.stats || {})) s[k] = String(v).replace(/[–−]/g, '-');
  const hp = /\(([\d,]+)\s*hp\)/i.exec(s['Hit Dice'] || '');
  const publishedHp = hp ? Number(hp[1].replace(/,/g,'')) : firstInt(s['Hit Dice']) * 5;
  const maxHp = window.App?.settings?.dmState?.house?.maxHp !== false;
  const calculated = maxHp ? maximumDiceHP(s['Hit Dice']) : null;
  const initialHp = calculated ?? publishedHp;
  const saves = s.Saves || '';
  return { id: E.uid('m'), srd: e.id, name: e.name, type: e.type || '', hp: initialHp, max: initialHp, ac: firstInt(s['Armor Class']), acText: s['Armor Class'] || '', init: firstInt(s.Initiative), initRoll: null, cr: s['Challenge Rating'] || '', speed: s.Speed || '',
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
  if(!window.Foundry.dmAllowed())return '<p class="hint">DM tools are unavailable while connected as a player.</p>';
  const sub = UI.state.dmSub = SUBS.some(([k])=>k===UI.state.dmSub)?UI.state.dmSub:'encounter';
  const linked=!!window.Foundry.connected, world=window.Foundry.status||{};
  const status='<div class="dm-link '+(linked?'on':'')+'" role="status"><div><b>'+(linked?'Foundry: '+esc(world.world||'Connected'):'Offline DM workspace')+'</b><br><small>'+(linked?(world.isGM?'Party synchronization is available.':'You are not the GM in Foundry; player delivery is unavailable.'):'Encounters, monsters, local notes and house-rule editing work offline. Connect Foundry to see players and send rewards or secret checks.')+'</small></div><button type="button" class="btn sm" data-dm="link">Foundry connection</button></div>';
  let h = '<div class="s35 dm35"><nav class="s35-nav" aria-label="DM pages">' + SUBS.map(([k, n, ic]) => '<button type="button" class="' + (k === sub ? 'on' : '') + '" data-dm="sub" data-v="' + k + '">' + icon(ic) + '<span>' + esc(n) + '</span></button>').join('') + '</nav><div class="s35-body">'+status;
  h += (VIEWS[sub] || VIEWS.encounter)(ch, V) + '</div></div>';
  return h;
};
const VIEWS = {};
DM.VIEWS = VIEWS;
VIEWS.shops=()=>window.SessionTable.dmShops();
VIEWS.calendar=()=>window.Calendar32.view();
VIEWS.requests=()=>window.Condition32.view();
VIEWS.tokens=()=>window.PGMTokenLibrary?.view()||'<p>Token library unavailable.</p>';
const policyLabels={alliedHp:'Show allied HP',alliedAc:'Show allied AC',alliedConditions:'Show allied conditions',enemyInitiative:'Show enemy initiative',enemyConditions:'Show target conditions',enemyHealth:'Show target health descriptions',playerSharing:'Allow public homebrew sharing (recipient approval required)'};
VIEWS.permissions=()=>{const F=window.Foundry,p=st().permissionDraft||F.policy;return '<section class="s35-card"><h3>Campaign permissions</h3><p class="hint">'+(F.connected&&F.status.isGM?'Connected as Foundry GM.':'Connect as Foundry GM to publish these settings.')+'</p>'+Object.entries(policyLabels).map(([k,l])=>'<label class="check"><input type="checkbox" data-permission="'+k+'" '+(p[k]?'checked':'')+'> '+esc(l)+'</label>').join('<br>')+'<div class="row35"><button class="btn sm" data-dm="permissions-reset">Reload current policy</button><button class="btn primary sm" data-dm="permissions-send" '+(F.connected&&F.status.isGM?'':'disabled')+'>Publish permissions</button><button class="btn sm" data-dm="permissions-clean" '+(F.connected&&F.status.isGM?'':'disabled')+'>Clear legacy public snapshots</button></div><p class="hint">PGM visibility only; Foundry actor ownership, token visibility and user roles still control server access. Never place DM secrets in shared content, rewards or Foundry public settings. Remote rewards are public records with recipient routing, not confidential messages. Whole-app publishing is disabled.</p></section>';};
const party = () => (window.Foundry.party || []).filter((p) => !p.isGM);
const apl = () => { const ls = party().map((p) => num(p.level)).filter(Boolean); return st().apl || (ls.length ? Math.round(ls.reduce((a, b) => a + b, 0) / ls.length) : 0); };
VIEWS.party = () => {
  const ps = party();
  let h = (window.Table35 ? window.Table35.dmCard() : '') + '<section class="s35-card"><h3>Party</h3><div class="row35" style="margin-bottom:8px"><button type="button" class="btn sm" data-a="party-rest" title="Every linked player gets a card to take an 8-hour rest">Call a party rest</button></div>' + (ps.length ? '' : '<p class="hint">Players show up here when they open Foundry with the module and Pocket Gamemaster running. Players without the app show their Foundry HP only.</p>') + '<div class="dm-party">';
  for (const p of ps) {
    const s = p.sheet || {};
    const pct = p.max ? Math.max(0, Math.min(100, (p.hp / p.max) * 100)) : 0;
    h += '<div class="dm-pc"><div class="dm-pc-h"><span class="pm-img">' + (p.img && /^(data:|https?:|\/)/.test(p.img) ? '<img alt="" src="' + esc(p.img) + '">' : esc((p.name || '?').charAt(0))) + '</span><div><b>' + esc(p.name) + '</b><small>' + esc([p.user, s.race, s.classes].filter(Boolean).join(' · ')) + '</small></div>' + (p.level ? '<span class="dm-lv">' + p.level + '</span>' : '') + '</div>' +
      '<div class="pm-bar"><i style="width:' + pct + '%"></i><small>' + num(p.hp) + ' / ' + num(p.max) + (p.temp ? ' +' + p.temp : '') + '</small></div>' +
      ((p.pools && p.pools.length ? p.pools : (s.pools || [])).map((q) => '<div class="pm-bar pm-pool" title="' + esc(q.name) + '"><i style="width:' + (q.max ? Math.max(0, Math.min(100, (q.cur / q.max) * 100)) : 0) + '%' + (q.color ? ';background:' + esc(q.color) : '') + '"></i><small>' + esc(q.abbr || q.name) + ' ' + num(q.cur) + ' / ' + num(q.max) + '</small></div>').join('')) +
      (p.app ? '<div class="dm-stats">' + [['AC', s.ac], ['Touch', s.touch], ['FF', s.ff], ['Fort', s.fort], ['Ref', s.ref], ['Will', s.will], ['Init', s.init], ['SR', s.sr]].filter(([, v]) => v != null && v !== 0).map(([k, v]) => '<span><small>' + k + '</small><b>' + v + '</b></span>').join('') + '</div>' +
        '<div class="dm-skills">' + Object.entries(s.skills || {}).filter(([k]) => /spot|listen|search|sense motive/i.test(k)).map(([k, v]) => '<i>' + esc(k) + ' ' + (v >= 0 ? '+' : '') + v + '</i>').join('') + '</div>' : '<p class="hint">Foundry only (no Pocket Gamemaster).</p>') +
      ((p.conditions || []).length ? '<div class="pm-c">' + p.conditions.map((c) => '<i class="cond">' + esc(c) + '</i>').join('') + '</div>' : '') +
      '<div class="row35"><button type="button" class="btn sm" data-dm="give" data-v="' + esc(p.userId) + '">' + icon('chest') + ' Give…</button><button type="button" class="btn sm" data-dm="secret" data-v="' + esc(p.userId) + '">' + icon('eye-shield') + ' Secret check</button><button type="button" class="btn sm" data-dm="adjust-player" data-v="'+esc(p.userId)+'">Adjust ability</button>' + (s.feats && s.feats.length ? '<button type="button" class="btn sm ghost" data-dm="feats" data-v="' + esc(p.userId) + '">Feats (' + s.feats.length + ')</button>' : '') + '</div></div>';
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
    h += '<div class="dm-mon' + (mo.hp <= 0 ? ' down' : '') + '"><div class="dm-mon-h"><span class="dm-init" title="Initiative">' + (mo.initRoll != null ? mo.initRoll : '—') + '</span><div class="dm-mon-n"><b>' + esc(mo.name) + '</b><small>' + esc(['CR ' + mo.cr, 'AC ' + mo.ac, String(mo.speed||'').split(',')[0]].filter(Boolean).join(' · ')) + '</small></div>' +
      '<div class="dm-hp"><div class="pm-bar"><i style="width:' + pct + '%"></i><small>' + mo.hp + ' / ' + mo.max + '</small></div><div class="row35"><input class="in sm" type="number" placeholder="amt" data-dmamt="' + mo.id + '"><button type="button" class="mini-btn" data-dm="dmg" data-v="' + mo.id + '">Damage</button><button type="button" class="mini-btn" data-dm="heal" data-v="' + mo.id + '">Heal</button></div></div>' +
      (mo.adv && mo.adv.recharge && mo.adv.recharge.length ? '<span class="rc-chips">' + mo.adv.recharge.map((r, i) => '<button type="button" class="chip' + (r.ready ? ' on' : '') + '" data-dm="rcuse" data-v="' + mo.id + '|' + i + '" title="' + (r.ready ? 'Ready: click when it’s used' : 'Spent: roll recharge each round') + '">' + esc(r.name) + '</button>').join('') + '<button type="button" class="mini-btn" data-dm="recharge" data-v="' + mo.id + '">Roll recharge</button></span>' : '') + (mo.adv && mo.adv.boss && mo.adv.boss.phases && mo.adv.boss.phases.length ? '<small class="boss-ph">' + esc(mo.adv.boss.phases.join(' · ')) + '</small>' : '') + '<button type="button" class="mini-btn" data-dm="sheet" data-v="' + mo.id + '" title="Full sheet: rename, items, every number">Sheet</button><button type="button" class="mini-btn" data-dm="scale" data-v="' + mo.id + '" title="Advance or scale this monster">Scale</button><button type="button" class="mini-btn" data-dm="dup" data-v="' + mo.id + '" title="Add another">+1</button><button type="button" class="mini-btn" data-dm="rm" data-v="' + mo.id + '">×</button></div>' +
      '<div class="dm-mon-a">' + mo.attacks.map((x, i) => '<button type="button" class="chip" data-dm="atk" data-v="' + mo.id + '" data-i="' + i + '">' + esc(x.name) + ' ' + (x.hits[0] >= 0 ? '+' : '') + x.hits[0] + ' (' + esc(x.dmg) + ')</button>').join('') + mo.full.filter((x) => x.hits.length > 1).map((x, i) => '<button type="button" class="chip" data-dm="full" data-v="' + mo.id + '" data-i="' + i + '">Full: ' + esc(x.name) + ' ' + x.hits.map((b) => (b >= 0 ? '+' : '') + b).join('/') + '</button>').join('') +
      ['fort', 'ref', 'will'].map((k) => '<button type="button" class="chip" data-dm="save" data-v="' + mo.id + '" data-k="' + k + '">' + k.charAt(0).toUpperCase() + k.slice(1) + ' ' + (mo[k] >= 0 ? '+' : '') + mo[k] + '</button>').join('') + '</div>' +
      '<div class="dm-mon-c">' + ['prone', 'stunned', 'dazed', 'frightened', 'shaken', 'grappled', 'blinded', 'entangled', 'sickened', 'nauseated', 'paralyzed', 'flat-footed'].map((c) => '<button type="button" class="chip sm' + ((mo.cond||[]).includes(c) ? ' on' : '') + '" data-dm="cond" data-v="' + mo.id + '" data-k="' + c + '">' + c + '</button>').join('') + '</div>' +
      (mo.sa || mo.sq ? '<details><summary>Special abilities</summary><p class="hint">' + esc(mo.sa) + (mo.sa && mo.sq ? ' · ' : '') + esc(mo.sq) + '</p></details>' : '') + '</div>';
  }
  return h + '</section>';
};
VIEWS.monsters = () => {
  const q = String(UI.state.dmQ || '').toLowerCase();
  const all = window.SRD.ready('monsters') ? window.SRD.list('monsters') : [];
  if (!all.length) {
    if (DM._monsterError) return '<section class="s35-card"><h3>Monster library unavailable</h3><p class="hint">'+esc(DM._monsterError)+'</p><button type="button" class="btn" data-dm="retry-monsters">Retry loading monsters</button> <button type="button" class="btn" data-dm="bossdoc">Read bosses from a document…</button></section>';
    if (!DM._monsterLoading) { DM._monsterLoading=true; window.SRD.load('monsters').then(()=>{if(!window.SRD.list('monsters').length) DM._monsterError='The installed monster library contains no entries.';},err=>{DM._monsterError=err.message||'Unable to read the installed library.';}).finally(()=>{DM._monsterLoading=false;if(UI.state.tab==='dm'&&UI.state.dmSub==='monsters') window.App.render();}); }
    return '<section class="s35-card"><p class="hint">Loading the SRD monsters…</p></section>';
  }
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
function rewardDrafts(){
  return (UI.state.rwItems||[]).map((it,i)=>'<span class="chip35">'+
    (it.homebrew?'<button type="button" class="mini-btn" data-dm="rw-edit" data-v="'+i+'">'+esc(it.name)+' ×'+it.qty+' · '+esc(it.kind)+' · Edit</button>':esc(it.name))+
    (it.hidden?' <small>(private note)</small>':'')+'<button type="button" class="mini-btn" aria-label="Remove item" data-dm="rw-rm" data-v="'+i+'">×</button></span>').join('');
}
function refreshRewards(){
  const drafts=document.getElementById('rwDrafts');
  if(drafts)drafts.innerHTML=rewardDrafts();
}
VIEWS.rewards = () => {
  const ps = party();
  const who = '<select class="in" id="rwTo"><option value="all">Everyone</option>' + ps.map((p) => '<option value="' + esc(p.userId) + '">' + esc(p.name + ' (' + p.user + ')') + '</option>').join('') + '</select>';
  return '<section class="s35-card"><h3>Hand out rewards</h3><div class="grid2"><label class="fld"><span>To</span>' + who + '</label><label class="fld"><span>Note (shown with it)</span><input class="in" id="rwNote" placeholder="For saving the village"></label></div>' +
    '<div class="grid3"><label class="fld"><span>XP</span><input class="in" id="rwXp" type="number" min="0" placeholder="0"></label><label class="fld"><span>Coins</span><span class="rw-coins">' + ['pp', 'gp', 'sp', 'cp'].map((c) => '<label class="coin ' + c + '" title="' + ({ pp: 'Platinum', gp: 'Gold', sp: 'Silver', cp: 'Copper' })[c] + '"><span>' + c + '</span><input class="in sm" id="rw' + c.charAt(0).toUpperCase() + c.slice(1) + '" type="number" min="0" placeholder="0"></label>').join('') + '</span></label><label class="check" style="align-self:end"><input type="checkbox" id="rwLvl"> Grant a level (milestone)</label></div>' +
    '<div class="sec-title">Items</div><div id="rwItems" class="dl35">' + '<span id="rwDrafts">'+rewardDrafts()+'</span>' + '<button type="button" class="mini-btn" data-dm="rw-srd">+ From the SRD</button><button type="button" class="mini-btn" data-dm="rw-custom">+ Custom item</button><button type="button" class="mini-btn" data-dm="rw-studio">Item studio</button></div>' +
    '<div class="sec-title">Story unlock or boon</div><div class="dl35">' + (UI.state.rwUnlock ? '<span class="chip35">' + esc(UI.state.rwUnlock.name) + '<i data-dm="rw-unlock-x">×</i></span>' : '') + '<button type="button" class="mini-btn" data-dm="rw-feat">+ Feat (no prerequisites needed)</button><button type="button" class="mini-btn" data-dm="rw-boon">+ Boon or blessing</button></div>' +
    '<div class="row35" style="margin-top:12px"><button type="button" class="btn primary" data-dm="rw-send">' + icon('chest') + ' Give it</button></div><p class="hint">Players accept rewards on their linked character. Items can carry hidden information that only shows on your side until you reveal it.</p></section>';
};
const BT = () => window.App.ch.bonusTypes || [];
const VARIANTS = [['spellPoints', 'Spell points instead of spell slots (UA)'], ['armorDR', 'Armor as damage reduction (UA)'], ['defense', 'Defense bonus by class level (UA)'], ['vitality', 'Vitality and wound points (UA)'], ['reputation', 'Reputation (UA)'], ['honor', 'Honor (UA)'], ['sanity', 'Sanity (UA)'], ['taint', 'Taint (UA)'], ['recharge', 'Recharge magic (UA)'], ['actionPoints', 'Action points'], ['heroPoints', 'Hero points'], ['fatePoints', 'Fate points'], ['mythic', 'Mythic tiers and mythic power'], ['gestalt', 'Gestalt characters']];
VIEWS.house = () => {
  const h0 = st().house; h0.stacking=h0.stacking||{}; h0.variants=h0.variants||{};
  return '<section class="s35-card"><h3>House rules</h3><p class="hint">These go to every player’s app when you press Send. Your table’s own rules win over the book.</p>' +
    '<div class="sec-title">Which bonus types stack</div><div class="dm-bt">' + BT().map((b) => { const on = h0.stacking[b.id] != null ? h0.stacking[b.id] : b.stack === 'stack'; return '<label class="check"><input type="checkbox" data-dmh="stack" data-v="' + esc(b.id) + '"' + (on ? ' checked' : '') + '> ' + esc(b.name) + '</label>'; }).join('') + '</div>' +
    '<div class="sec-title">Basics</div><div class="grid3"><label class="fld"><span>Dead at</span><select class="in" data-dmh="deathAt"><option value="-10"' + (h0.deathAt === -10 ? ' selected' : '') + '>−10 HP</option><option value="-con"' + (h0.deathAt === '-con' ? ' selected' : '') + '>Negative Con score</option><option value="0"' + (h0.deathAt === 0 ? ' selected' : '') + '>0 HP</option></select></label><label class="check"><input type="checkbox" data-dmh="maxHp"' + (h0.maxHp ? ' checked' : '') + '> Max HP for new SRD encounters</label><label class="check"><input type="checkbox" data-dmh="fullRest"' + (h0.fullRest ? ' checked' : '') + '> 8-hour rest is a full heal</label></div>' +
    '<div class="sec-title">Variant rules and extra systems</div><div class="dm-bt">' + VARIANTS.map(([k, n]) => '<label class="check"><input type="checkbox" data-dmh="var" data-v="' + k + '"' + (h0.variants[k] ? ' checked' : '') + '> ' + esc(n) + '</label>').join('') + '</div>' +
    '<div class="sec-title">Campaign rules</div><p class="hint">Maximum HP and no critical confirmation remain the campaign combat defaults. Gestalt is a default for new characters; choose both tracks manually. Starting level 3 and 6,000 gp are guidelines, not automatic grants. Optional variants above are references unless supported by the engine.</p>'+
    '<label class="check"><input type="checkbox" data-dmh="progressiveExhaustion"'+(h0.progressiveExhaustion?' checked':'')+'> Four-stage progressive exhaustion</label><label class="check"><input type="checkbox" data-dmh="autoFastHealing"'+(h0.autoFastHealing?' checked':'')+'> Automatic fast healing on next round (sheet only)</label><p class="hint">Regeneration, special racial unlocks, action restrictions and legacy variants remain manual. Apply locally or send to connected players; existing characters are not reclassed. This is a rules preference, not player permission enforcement.</p>'+
    '<div class="row35" style="margin-top:12px"><button type="button" class="btn sm" data-dm="house-preset">Load campaign preset</button><button type="button" class="btn sm" data-dm="house-local">Apply locally</button><button type="button" class="btn primary" data-dm="house-send">' + icon('scroll-unfurled') + ' Send to players</button></div></section>';
};
VIEWS.secrets = () => {
  const s = st();
  return '<div class="s35-grid"><section class="s35-card"><h3>Hidden roll</h3><p class="hint">Local private rolls; not sent to Foundry.</p><div class="row35"><input class="in" id="hrMod" type="number" placeholder="Modifier" style="max-width:120px"><input class="in" id="hrLbl" placeholder="What for (optional)"><button type="button" class="btn sm" data-dm="hidden-roll">' + icon('d20') + ' Roll d20</button></div></section>' +
    '<section class="s35-card"><h3>Secret check results</h3>' + (s.secrets.length ? '<ul class="cond35">' + s.secrets.slice(-30).reverse().map((r) => '<li><b>' + esc(r.char) + ': ' + esc(r.label) + ' ' + r.total + '</b><small>d20 ' + r.d20 + ' ' + (r.mod >= 0 ? '+' : '') + r.mod + ' · ' + new Date(r.at).toLocaleTimeString() + '</small></li>').join('') + '</ul><button type="button" class="mini-btn" data-dm="sec-clear">Clear</button>' : '<p class="hint">Remote secret checks are disabled in this preview. Roll privately here using the appropriate modifier.</p>') + '</section>' +
    '<section class="s35-card span2"><h3>Hidden reward details (local only)</h3>'+((s.given||[]).flatMap((g,i)=>(g.hidden||[]).map((x,j)=>({g,i,j,x}))).map(({g,i,j,x})=>'<div class="dm-note"><b>'+esc(x.name)+'</b><p>'+esc(x.hidden)+'</p><button class="btn sm" data-dm="reveal-reward" data-v="'+i+':'+j+'">Reveal selected text</button></div>').join('')||'<p class="hint">Hidden reward notes stay in this workspace.</p>')+'</section>'+
    '<section class="s35-card span2"><h3>Secret notes</h3>' + s.notes.map((n, i) => '<div class="dm-note"><input class="in" value="' + esc(n.title) + '" data-dmn="title" data-i="' + i + '"><textarea class="in" rows="3" data-dmn="text" data-i="' + i + '">' + esc(n.text) + '</textarea><button type="button" class="mini-btn" data-dm="note-rm" data-v="' + i + '">×</button></div>').join('') + '<button type="button" class="btn sm" data-dm="note-add">' + glyph('plus') + ' New note</button></section></div>';
};

/* ---------- actions ---------- */
const send=async(to,payload)=>{const r=await window.Foundry.sendGM(payload,to);if(!r.ok)UI.toast({text:'Not sent',sub:r.error,kind:'warn'});return !!r.ok;};
DM.fromPlayer = (m) => {
  const p = m.payload || {};
  if (p.kind === 'check-result') { if (window.Table35) window.Table35.onResult(Object.assign({}, p, { char: m.fromName || p.char })); return; }
  if (p.kind === 'secret-result') p.char = m.fromName || p.char;
  if (p.kind === 'secret-result') { st().secrets.push(Object.assign({ at: Date.now() }, p)); save(); UI.toast({ text: p.char + ': ' + p.label + ' ' + p.total, sub: 'Secret check (only you see this)', kind: 'info', icon: 'eye-shield' }); if (UI.state.tab === 'dm') window.App.render(); }
};
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-dm]'); if (!el || !window.App || UI.state.tab !== 'dm' || !window.Foundry.dmAllowed()) return;
  const k = el.dataset.dm, v = el.dataset.v, s = st();
  const mo = () => s.enc.find((x) => x.id === v);
  switch (k) {
    case 'link': window.Foundry.panel(); break;
    case 'permissions-clean':{if(!await UI.confirm('Clear old public snapshots?','Removes obsolete PGM user sheet metadata from Foundry, not any character save. Connected players will publish the new reduced summary.','Clear',false))break;const r=await window.Foundry.admin({type:'pgm-clear-snapshots'});UI.toast({text:r.ok?'Legacy snapshots cleared':'Cleanup not confirmed',sub:r.error||'',kind:r.ok?'gold':'warn'});break;}
    case 'permissions-reset':delete s.permissionDraft;rerender();break;
    case 'permissions-send':{const r=await window.Foundry.admin({type:'pgm-policy-set',policy:s.permissionDraft||window.Foundry.policy});if(r.ok){delete s.permissionDraft;rerender();UI.toast({text:'Permissions published',kind:'gold'});}else UI.toast({text:'Permissions not confirmed',sub:r.error,kind:'warn'});break;}
    case 'sub': UI.state.dmSub = v; window.App.render(); break;
    case 'tab-monsters': UI.state.dmSub = 'monsters'; window.App.render(); break;
    case 'mon': UI.state.dmMon = v; window.App.render(); break;
    case 'add': { const e2 = window.SRD.get('monsters', v); if (e2) { const nm = fromSRD(e2); const same = s.enc.filter((y) => y.srd === e2.id).length; if (same) nm.name = e2.name + ' ' + (same + 1); s.enc.push(nm); UI.toast({ text: e2.name + ' added to the encounter', kind: 'gold' }); rerender(); } break; }
    case 'retry-monsters': DM._monsterError=''; window.App.render(); break;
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
    case 'cond': { const x = mo(); if (x) { const c = el.dataset.k; const cs = x.cond || []; x.cond = cs.includes(c) ? cs.filter((y) => y !== c) : cs.concat([c]); rerender(); } break; }
    case 'give': UI.state.dmSub = 'rewards'; window.App.render(); setTimeout(() => { const t = document.getElementById('rwTo'); if (t) t.value = v; }, 30); break;
    case 'adjust-player':{const p=party().find(x=>x.userId===v);if(!p)return;const a=(await UI.prompt('Ability to change','STR, DEX, CON, INT, WIS or CHA','STR'))?.trim().toLowerCase();if(!['str','dex','con','int','wis','cha'].includes(a))break;const value=await UI.prompt('New base score for '+p.name,'This replaces the base score before racial and other modifiers. Public delivery; player must accept.','10');if(value==null)break;const n=Number(value);if(!Number.isSafeInteger(n)||n<1||n>1000){UI.toast({text:'Enter a whole score from 1 to 1000',kind:'warn'});break;}if(await send(v,{adjust:{ability:a,score:n,character:p.name}}))UI.toast({text:'Adjustment request published',sub:'Player acceptance required',kind:'gold'});break;}
    case 'secret': { UI.toast({text:'Use a local hidden roll',sub:'Remote secret checks are disabled until a private authenticated channel exists.',kind:'warn'});break; }
    case 'feats': { const p = party().find((x) => x.userId === v); if (p && p.sheet) UI.modal({ title: p.name + '’s feats', icon: 'upgrade', cls: 'narrow', body: '<div class="dl35">' + p.sheet.feats.map((f) => '<span class="chip35">' + esc(f) + '</span>').join('') + '</div>', footer: '<span class="grow"></span><button type="button" class="btn primary" data-close>Close</button>' }); break; }
    case 'rw-rm': UI.state.rwItems.splice(+v, 1); refreshRewards(); break;
    case 'rw-srd': { const t = await new Promise((res) => UI.menuPop('Which list?', [['magicItems', 'Magic items'], ['weapons', 'Weapons'], ['armor', 'Armor'], ['goods', 'Gear']].map(([id, n]) => ({ label: n, go: () => res(id) })), el)); const e2 = await window.Sheet35.pickFromSRD(t, 'Give an item', {}); if (e2) { const hidden = await UI.prompt('Hidden information (optional)', 'Only you see this until you reveal it, like a curse or its real power.', ''); (UI.state.rwItems = UI.state.rwItems || []).push({ name: e2.name, srdId: e2.id, weight: window.D35.firstInt(e2.weight) || 0, value: e2.cost || e2.price || '', hidden: hidden || '' }); window.App.render(); } break; }
    case 'rw-studio': Workshop35.studio(it=>{(UI.state.rwItems ||= []).push(it);refreshRewards();}); break;
    case 'rw-edit':
    case 'rw-custom': {
      const items=UI.state.rwItems ||= [];
      const index=k==='rw-edit'?Number(v):items.length;
      window.Body35.itemEditor(null,items[index],item=>{items[index]=item;refreshRewards();});
      break;
    }
    case 'rw-feat': { const e2 = await window.Sheet35.pickFromSRD('feats', 'Story unlock: pick a feat', { icon: 'upgrade' }); if (e2) { UI.state.rwUnlock = { kind: 'feat', id: e2.id, name: e2.name }; window.App.render(); } break; }
    case 'rw-boon': { const nm = await UI.prompt('Boon name', 'Like “Blessing of the Dawn”', ''); if (nm) { const text = await UI.prompt('What it does', 'Like “+2 sacred bonus on Will saves”', '', { long: true }); const oath = await UI.prompt('Oath that keeps it (optional)', 'Breaking it switches the boon off', ''); UI.state.rwUnlock = { kind: 'boon', name: nm, text: text || '', oaths: oath ? [oath] : [] }; window.App.render(); } break; }
    case 'rw-unlock-x': UI.state.rwUnlock = null; window.App.render(); break;
    case 'rw-send': {
      const to = document.getElementById('rwTo').value, note = document.getElementById('rwNote').value.trim();
      const xp = num(document.getElementById('rwXp').value), lvl = document.getElementById('rwLvl').checked;
      const coins = {}; for (const c of ['pp', 'gp', 'sp', 'cp']) { const el = document.getElementById('rw' + c.charAt(0).toUpperCase() + c.slice(1)); const v = Math.max(0, Math.floor(num(el && el.value))); if (v) coins[c] = v; }
      const gp = Object.keys(coins).length;
      const items = (UI.state.rwItems || []).map((it) => { const o = Object.assign({}, it); delete o.curse; delete o.identifyDC; delete o.hidden; delete o.dmHidden; return o; });
      if(items.some(x=>x.img||x.enchantments?.length) && window.Foundry.connected && !window.Foundry.moduleAtLeast('1.8.21'))
        return UI.toast({text:'Update Foundry Link to 1.8.21 for pictures and enchantments.',kind:'warn'});
      if(items.length>30)return UI.toast({text:'Send up to 30 items per reward.',kind:'warn'});
      if(items.some(x=>x.homebrew) && window.Foundry.connected && !window.Foundry.moduleAtLeast('1.8.20'))
        return UI.toast({text:'Update Foundry Link to 1.8.20 to send custom item stats.',kind:'warn'});
      const u = UI.state.rwUnlock;
      const payload = { note, xp: xp || undefined, coins: gp ? coins : undefined, level: lvl || undefined, items: items.length ? items : undefined, unlock: u && u.kind === 'feat' ? { id: u.id, name: u.name } : undefined, boon: u && u.kind === 'boon' ? { name: u.name, text: u.text, oaths: u.oaths } : undefined };
      if (!xp && !gp && !lvl && !items.length && !u && !note) return UI.toast({ text: 'Nothing to give yet', kind: 'warn' });
      if(!await UI.confirm('Publish reward?','The visible reward data will be stored in a public Foundry record. Only selected players receive the app prompt. Hidden notes stay here. Continue?','Send',false))break;
      if (await send(to, payload)) { s.given = (s.given || []).concat([{ at: Date.now(), to, payload, hidden: (UI.state.rwItems || []).filter(x=>x.hidden||x.identifyDC||x.curse).map(x=>({name:x.name,hidden:[x.hidden,x.identifyDC&&'Identify DC '+x.identifyDC,x.curse&&'Curse · '+x.curse].filter(Boolean).join('\n')})) }]); UI.state.rwItems = []; UI.state.rwUnlock = null; save(); UI.toast({ text: 'Reward published', sub:'Connected recipients must accept it. Offline recipients need a resend.', kind: 'gold', icon: 'chest' }); window.App.render(); }
      break;
    }
    case 'house-preset': { const p=window.CampaignRules35.preset();s.house={...s.house,...p,stacking:s.house.stacking||{},variants:{...s.house.variants,...p.variants}};rerender();break; }
    case 'house-local': { const h=E.clone(s.house);window.App.settings.houseRules=h;PG.settings.set({houseRules:h});window.App.edit(c=>window.Foundry.applyHouse(c,h));UI.toast({text:'Campaign rules applied; other local sheets update when opened',kind:'gold'});break; }
    case 'house-send': { if(!window.Foundry.status?.isGM){UI.toast({text:'Connect as Foundry GM to send rules',kind:'warn'});break;} if (await send('all', { houseRules: s.house })) { UI.toast({ text: 'House rules sent to the table', kind: 'gold' }); if (window.Foundry.applyHouse) {window.App.settings.houseRules=E.clone(s.house);PG.settings.set({houseRules:window.App.settings.houseRules});window.App.edit((c) => window.Foundry.applyHouse(c, s.house));} } break; }
    case 'reveal-reward':{const [i,j]=v.split(':').map(Number),g=s.given?.[i],x=g?.hidden?.[j];if(!x)return;const reveal=await UI.prompt('Reveal '+x.name,'Only enter what you want the table to know. The sent text is public Foundry data; the original private note remains here.','',{long:true});if(!reveal?.trim())break;if(await send(g.to,{note:x.name+': '+reveal.trim()}))UI.toast({text:'Reveal published',kind:'gold'});break;}
    case 'hidden-roll': { const mod = num(document.getElementById('hrMod').value); const lbl = document.getElementById('hrLbl').value.trim() || 'Hidden roll'; window.Dice.check(lbl, mod, { secret: true, big: false }); break; }
    case 'sec-clear': s.secrets = []; rerender(); break;
    case 'note-add': s.notes.push({ title: 'Note', text: '' }); rerender(); break;
    case 'note-rm': s.notes.splice(+v, 1); rerender(); break;
  }
});
document.addEventListener('change', (e) => {
  if (UI.state.tab !== 'dm'||!window.Foundry.dmAllowed()) return;
  const el = e.target, s = st();
  if(el.matches('[data-permission]')){s.permissionDraft={...(s.permissionDraft||window.Foundry.policy),[el.dataset.permission]:el.checked};save();return;}
  if (el.matches('[data-dmp="apl"]')) { s.apl = Math.max(0, num(el.value)); rerender(); }
  if (el.matches('[data-dmh]')) { const k = el.dataset.dmh; if (k === 'stack') s.house.stacking[el.dataset.v] = el.checked; else if (k === 'var') s.house.variants[el.dataset.v] = el.checked; else if (k === 'deathAt') s.house.deathAt = el.value === '-con' ? '-con' : Number(el.value); else s.house[k] = el.checked; save(); }
  if (el.matches('[data-dmn]')) { const n = s.notes[+el.dataset.i]; if (n) { n[el.dataset.dmn] = el.value; save(); } }
});
document.addEventListener('input', (e) => { if (UI.state.tab !== 'dm') return; const el = e.target; if (el.matches('[data-dmp="q"]')) { UI.state.dmQ = el.value; clearTimeout(DM._qt); DM._qt = setTimeout(() => { window.App.render(); const i = document.querySelector('[data-dmp="q"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); } });
if (UI.views) UI.views.dm = (ch, V) => DM.view(ch, V);
DM.setVisible = (on) => { on=!!on&&window.Foundry.dmAllowed(); const b = document.querySelector('#tabs [data-tab="dm"]'); if (b) b.hidden = !on; if (!on && UI.state.tab === 'dm') { UI.state.tab = 'battle'; window.App.render(); } };
})();
/* Live Foundry scene roster, separate from manually built encounters. */
(function(){
'use strict';
const DM=window.DM35, UI=window.UI, PG=window.PG, B=PG.bridge, F=window.Foundry, esc=UI.esc;
if(!DM||!B||!F)return;
let scene=null, session='', selected=new Set(), pending=new Map(), localMode=false, serial=0, commandWait=new Map(), combatBusy=false, recent=[];const waitingEffects=[];
const live=()=>F.connected && F.status.isGM && !!session;
const settings=()=>window.App.settings;
const storage=()=>settings().pgmSceneTemplates || (settings().pgmSceneTemplates={tokens:{},templates:{}});
const persistStrict=()=>PG.settings.set({pgmSceneTemplates:window.Engine.clone(storage())});
const persist=()=>persistStrict().catch(e=>UI.toast({text:'Could not save scene templates',sub:String(e),kind:'bad'}));
const key=t=>JSON.stringify([scene.world,scene.sceneId,t.id]);
const entry=t=>storage().tokens[key(t)];
const tpl=t=>{const a=entry(t);return a && (a.sheetSummary || storage().templates[a.template]);};
const usable=t=>Number.isFinite(t.hp)&&Number.isFinite(t.max)&&t.max>0;
const redraw=()=>{if(UI.state.tab==='dm'&&UI.state.dmSub==='encounter'&&window.App?.settings)window.App.render();};
const token=id=>scene?.tokens.find(t=>t.id===id);
const request=()=>B.send({type:'pgm-scene-request',session});
function onStatus(s){
  const next=s.connected&&s.isGM?s.pgmSceneSession||'':'';
  if(next===session)return;
  session=next;scene=null;selected.clear();pending.clear();waitingEffects.length=0;recent=[];for(const p of commandWait.values())p.reject(Error("Link changed"));commandWait.clear();redraw();if(next)request().catch(()=>{});
}
B.onStatus(onStatus); B.status().then(onStatus).catch(()=>{});
B.onMsg(m=>{
  if(!m||!session||m.session!==session)return;
  if(m.type==='pgm-scene-roster'){
    if(!scene||scene.world!==m.world||scene.sceneId!==m.sceneId){selected.clear();recent=[];collapsed.clear();}
    scene=m;const ids=new Set(m.tokens.map(t=>t.id));selected=new Set([...selected].filter(x=>ids.has(x)));redraw();for(const a of waitingEffects.splice(0))enqueueTargetEffect(a);
  } else if(m.type==='pgm-scene-result'){
    if(m.targetEffect){enqueueTargetEffect(m.targetEffect);return;}
    if(m.playerAttack){enqueuePlayerAttack(m.playerAttack);return;}
    const cmd=commandWait.get(m.requestId);if(cmd){commandWait.delete(m.requestId);m.ok?cmd.resolve(m):cmd.reject(Error(m.error||'Command rejected'));return;}const p=pending.get(m.requestId);if(!p)return;pending.delete(m.requestId);
    if(!m.ok)UI.toast({text:'Foundry HP not changed',sub:m.error||'Unknown error',kind:'warn'});redraw();
  }
});
function maximum(s){return DM.maximumDiceHP(s);}
// Local NPC builds use the same D35 character engine as player sheets.
function npcBuild(cfg, fullSheet=false){
 const D=window.D35,E=window.Engine,S=window.SRD,I=window.Items35;
 if(!cfg.name.trim()||cfg.name.length>120)throw Error('Enter a name (1–120 characters).');
 if(!Number.isInteger(cfg.level)||cfg.level<1||cfg.level>60)throw Error('Level must be 1–60.');
 if(!cfg.a||!cfg.b||cfg.a===cfg.b)throw Error('Choose two different gestalt classes.');
 const ch=D.newCharacter(cfg.name), d=ch.d35; d.flags.gestalt=true;
 const race=S.get('races',cfg.race); if(!race)throw Error('Choose a race.'); d.race=D.raceFromSRD(race);
 for(const [id,side] of [[cfg.a,'A'],[cfg.b,'B']]){
   const def=S.get('classes',id);if(!def)throw Error('Class not found: '+id);
   const c=D.classFromSRD(def,cfg.level);if(c.def.maxLevel&&cfg.level>c.def.maxLevel)throw Error(c.name+' is capped at '+c.def.maxLevel+'.');
   if(!c.homebrew&&def.kind!=='base'&&def.kind!=='npc'&&Number(def.levels)>0&&cfg.level>Number(def.levels))throw Error(c.name+' has only '+def.levels+' listed levels.');
   c.side=side;d.classes.push(c);
 }
 for(const a of D.ABIL){const v=cfg.scores[a];if(!Number.isInteger(v)||v<1||v>200)throw Error(a.toUpperCase()+' must be 1–200.');d.abil[a].base=v;}
 function equip(type,id,slot){if(!id)return;const e=S.get(type,id);if(!e)throw Error('Equipment not found.');const it=Object.assign({id:E.uid('i')},I.srdItem(type,e));
   if(type==='armor'){const k=/shield/i.test(e.name+(e.kind||''))?'shield':/heavy/i.test(e.kind||'')?'heavy':/medium/i.test(e.kind||'')?'medium':'light';it.armor={kind:k,bonus:D.firstInt(e.bonus)||0,maxDex:e.maxDex||'',acp:D.firstInt(e.acp)||0,asf:e.asf||''};}
   it.equipped=true;it.slot=slot;d.gear.items.push(it);
 }
 equip('weapons',cfg.weapon,'main');equip('armor',cfg.armor,'body');equip('armor',cfg.shield,'off');
 if(cfg.shield&&d.gear.items.some(i=>i.weapon?.twoHanded))throw Error('Remove the shield or choose a one-handed weapon.');
 D.sync(ch);E.normalize(ch);D.sync(ch);const V=E.compute(ch),v=id=>V.stats[id]?.value;
 const max=v('hp_max');if(!Number.isSafeInteger(max)||max<1)throw Error('Calculated HP is invalid.');
 const cls=d.classes.map(c=>c.name+' '+c.level).join(' // '), equipment=d.gear.items.map(i=>i.name);
 const features=ch.features.filter(f=>f.tags?.includes('class')).map(f=>f.name).filter(Boolean);const summary={max,ac:v('ac'),bab:v('bab'),fort:v('fort'),ref:v('ref'),will:v('will'),melee:v('melee'),ranged:v('ranged'),init:v('init')};
 const attacks=ch.attacks.filter(a=>!a.tags?.includes('unarmed')).map(a=>{const av=V.attacks[a.id], crit=window.FX35.parseCrit(a.crit);const flatExcluded=(av.flatParts||[]).filter(p=>p.applied&&p.nocrit&&(p.op||'add')==='add').reduce((n,p)=>n+Number(p.v||0),0);const diceText=ds=>ds.map(d=>d.n+'d'+d.s).join('+');const critDice=av.dice.filter(d=>d.src===a.name&&!d.nocrit&&!/sneak|precision/i.test(d.type||''));const extraDice=av.dice.filter(d=>!critDice.includes(d));const expr=(ds,f)=>(diceText(ds)||'0')+(f? (f>0?'+':'')+f:'');return {name:a.name,bonuses:av.hits,base:expr(critDice,av.flat-flatExcluded),extra:expr(extraDice,flatExcluded),lo:crit.lo,mult:crit.mult};});
 if(fullSheet){ch.subtitle=cls;const hp=E.healthPool(ch);hp.cur=max;if(cfg.notes)ch.notes[0].text=cfg.notes;return ch;}
 return {name:cfg.name,max,ac:summary.ac,stats:'BAB '+summary.bab+' · Fort '+summary.fort+' · Ref '+summary.ref+' · Will '+summary.will+' · '+cls, build:cfg, summary, features:[...new Set(features)], equipment, classLabel:cls,attacks};
}
async function editMonsterStats(ids,old,ss){
 const targets=ids.map(token).filter(t=>t&&!t.player), first=targets[0], base=first&&tpl(first);
 if(!targets.length||!base?.srd||targets.some(t=>entry(t)?.sheet||tpl(t)?.srd!==base.srd||entry(t)?.template!==entry(first)?.template))return UI.toast({text:'Select monsters sharing one assigned SRD template',sub:'Edit different monster types or templates separately.',kind:'warn'});
 await window.SRD.load('monsters');if(!sameScene(old,ss))return;const e=window.SRD.get('monsters',base.srd);if(!e)throw Error('SRD monster entry not found.');
 const originalEntries=targets.map(t=>entry(t));const field=(id,label,value)=>'<label class="fld"><span>'+esc(label)+'</span><input class="in" id="'+id+'" value="'+esc(value??'')+'"></label>';
 UI.modal({title:'Edit monster stats — '+base.name,body:'<p class="hint">Monster-only: racial Hit Dice, zero added class levels. Existing attacks and individual damage are retained unless you change HD or reset HP. Changing HD regenerates the SRD attacks and estimates the new creature stats.</p>'+field('monHD','Total creature Hit Dice',base.hd)+field('monHP','Maximum HP',base.max)+field('monAC','Armor Class',base.ac)+field('monInit','Initiative modifier',base.summary?.init??base.init)+field('monBAB','Base attack bonus',base.summary?.bab)+field('monFort','Fortitude',base.summary?.fort)+field('monRef','Reflex',base.summary?.ref)+field('monWill','Will',base.summary?.will)+'<label><input type="checkbox" id="monFull"> Reset to full HP</label><p class="hint" id="monMsg"></p>',footer:'<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="monApply">Save monster stats</button>',onMount:m=>{
 const get=id=>m.querySelector('#'+id),fields={monHP:'max',monAC:'ac',monInit:'init',monBAB:'bab',monFort:'fort',monRef:'ref',monWill:'will'};let preview=base;
 if(base.hd==null)get('monHD').disabled=true;
 function updateHD(){try{preview=String(get('monHD').value)===String(base.hd)?base:srdBulkTemplate(e,get('monHD').value,'');for(const [id,k] of Object.entries(fields))get(id).value=preview.summary?.[k]??preview[k]??'';get('monMsg').textContent='Review attacks, saves and special abilities after advancement.';get('monApply').disabled=false;}catch(err){get('monMsg').textContent=err.message;get('monApply').disabled=true;}}
 get('monHD').onchange=updateHD;
 get('monApply').onclick=async()=>{try{if(!sameScene(old,ss)||targets.some((t,i)=>!token(t.id)||entry(token(t.id))!==originalEntries[i]))throw Error('Scene or assignment changed. Reopen the editor.');const next=E().clone(preview),summary={...next.summary};for(const [id,k] of Object.entries(fields)){const raw=get(id).value.trim(),n=Number(raw);if(!raw||!Number.isSafeInteger(n)||Math.abs(n)>100000000||k==='max'&&n<1)throw Error('Invalid '+k+' value.');summary[k]=n;}next.max=summary.max;next.ac=summary.ac;next.init=summary.init;next.summary=summary;next.localHP=true;next.stats=[next.hd==null?'Original HD':next.hd+' creature HD','No added class levels','BAB '+summary.bab,'Fort '+summary.fort,'Ref '+summary.ref,'Will '+summary.will].join(' · ');const st=storage(),tid=E().uid('pgmt');st.templates[tid]=next;for(const t of targets){const now=token(t.id),before=targetHp(now);st.tokens[key(now)]={template:tid,local:true,hp:get('monFull').checked||!Number.isFinite(before.hp)?next.max:Math.min(next.max,next.max-Math.max(0,before.max-before.hp))};}await persistStrict();UI.closeModal();redraw();}catch(err){get('monMsg').textContent=err.message;}};
 }});
}
async function openNpcEditor(ids,oldScene,oldSession){
 const selectedTokens=ids.map(token).filter(t=>t&&!t.player);if(selectedTokens.some(t=>tpl(t)?.srd&&!entry(t)?.sheet))return editMonsterStats(ids,oldScene,oldSession);
 const S=window.SRD,D=window.D35;
 try{await S.load('classes','races','weapons','armor');}catch(e){UI.toast({text:'Could not load NPC editor data',sub:String(e),kind:'bad'});return;}
 if(!live()||session!==oldSession||scene?.world!==oldScene.world||scene?.sceneId!==oldScene.sceneId)return;
 const targets=ids.map(token).filter(t=>t&&!t.player);if(!targets.length)return;
 if(targets.some(t=>entry(t)?.sheet))return UI.toast({text:"Open existing NPC sheets to edit them",sub:"Remove assignment first only if you intend to discard that token’s sheet.",kind:"warn"});
 const old=targets.length===1?tpl(targets[0])?.build:null;
 const cfg=old?window.Engine.clone(old):{name:targets.length===1?(tpl(targets[0])?.name||targets[0].name||'NPC'):'Bandit',race:'human',a:'fighter',b:'rogue',level:3,scores:Object.fromEntries(D.ABIL.map(a=>[a,10])),weapon:'',armor:'',shield:'',notes:''};
 const options=(list,value,none)=> (none?'<option value="">None</option>':'')+list.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(x=>'<option value="'+esc(x.id)+'" '+(x.id===value?'selected':'')+'>'+esc(x.name)+'</option>').join('');
 const select=(id,label,list,value,none=false)=>'<label class="fld"><span>'+label+'</span><select class="in" id="'+id+'">'+options(list,value,none)+'</select></label>';
 const input=(id,label,value,type='text')=>'<label class="fld"><span>'+label+'</span><input class="in" id="'+id+'" type="'+type+'" value="'+esc(value)+'"></label>';
 const classes=S.list('classes').filter(x=>!x.referenceOnly), races=S.list('races').filter(x=>!x.referenceOnly), weapons=S.list('weapons').filter(x=>!x.referenceOnly), armor=S.list('armor').filter(x=>!x.referenceOnly);
 const body='<p class="hint">Edit '+targets.length+' NPC token(s). This creates a new local build, not a Foundry actor edit. A bulk build replaces the selected tokens’ local stat templates. Scores are before racial modifiers. Feat/skill choices, prerequisites, custom ability notes and attack use require DM review.</p>'+input('npcName','Name in Pocket Game Master',cfg.name)+select('npcRace','Race',races,cfg.race)+select('npcA','Gestalt class A',classes,cfg.a)+select('npcB','Gestalt class B',classes,cfg.b)+input('npcLevel','Class level (both sides)',cfg.level,'number')+'<div class="row35" style="flex-wrap:wrap">'+D.ABIL.map(a=>'<div style="width:100px">'+input('npc_'+a,a.toUpperCase(),cfg.scores[a],'number')+'</div>').join('')+'</div>'+select('npcWeapon','Equipped weapon',weapons,cfg.weapon,true)+select('npcArmor','Equipped armor',armor.filter(x=>!/shield/i.test(x.name+(x.kind||''))),cfg.armor,true)+select('npcShield','Equipped shield',armor.filter(x=>/shield/i.test(x.name+(x.kind||''))),cfg.shield,true)+'<label class="fld"><span>Extra abilities, feat choices, equipment / notes (reference only)</span><textarea class="in" id="npcNotes" rows="3">'+esc(cfg.notes||'')+'</textarea></label><label><input id="npcFull" type="checkbox" '+''+'> Set selected NPCs to full HP (otherwise preserve existing damage)</label><div id="npcPreview" class="s35-card"></div>';
 UI.modal({title:targets.length===1?'Edit NPC build':'Bulk edit '+targets.length+' NPCs',body,footer:'<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="npcApply">Apply to '+targets.length+' NPC(s)</button>',onMount:m=>{
   const get=id=>m.querySelector('#'+id), read=()=>({name:get('npcName').value.trim(),race:get('npcRace').value,a:get('npcA').value,b:get('npcB').value,level:Number(get('npcLevel').value),scores:Object.fromEntries(D.ABIL.map(a=>[a,Number(get('npc_'+a).value)])),weapon:get('npcWeapon').value,armor:get('npcArmor').value,shield:get('npcShield').value,notes:get('npcNotes').value});
   function preview(){try{const p=npcBuild(read());get('npcPreview').innerHTML='<b>'+esc(p.name+' — '+p.classLabel)+'</b><p>'+esc('HP '+p.max+' · AC '+p.ac+' · '+p.stats)+'</p><p>'+esc('Equipment: '+(p.equipment.join(', ')||'None'))+'</p><details><summary>Generated features ('+p.features.length+')</summary><p>'+esc(p.features.join(' · '))+'</p></details>';get('npcApply').disabled=false;return p;}catch(e){get('npcPreview').textContent=e.message;get('npcApply').disabled=true;return null;}}
   m.addEventListener('change',preview);m.addEventListener('input',preview);preview();
   get('npcApply').onclick=()=>{const p=preview();if(!p)return;if(!live()||session!==oldSession||scene?.world!==oldScene.world||scene?.sceneId!==oldScene.sceneId){UI.closeModal();UI.toast({text:'Scene changed; NPC build cancelled',kind:'warn'});return;}
     const s=storage(), id=window.Engine.uid('pgmt'), full=get('npcFull').checked;let count=0;
     for(const tid of ids){const t=token(tid);if(!t||t.player||entry(t)?.sheet)continue;const a=entry(t), prev=tpl(t), hp=a?.local?a.hp:t.hp,max=a?.local?prev?.max:t.max;const lost=Number.isFinite(hp)&&Number.isFinite(max)&&max>0?Math.max(0,max-hp):0;s.tokens[key(t)]={template:id,hp:full?p.max:p.max-lost,local:true};count++;}
     if(count){s.templates[id]=p;persist();}UI.closeModal();redraw();UI.toast({text:'Applied NPC build to '+count+' token(s)',kind:'gold'});
   };
 }});
}

function sameScene(old,ss){return !!old&&live()&&session===ss&&scene?.world===old.world&&scene?.sceneId===old.sceneId;}
function sendCmd(type, fields, old=scene, ss=session){
 if(!sameScene(old,ss))return Promise.reject(Error('Scene or link changed.'));
 const requestId=String(Date.now())+'-'+(++serial);
 return new Promise((resolve,reject)=>{commandWait.set(requestId,{resolve,reject});
  B.send({type,session:ss,world:old.world,sceneId:old.sceneId,requestId,...fields}).then(n=>{if(!n&&commandWait.delete(requestId))reject(Error('No GM connector.'));}).catch(e=>{if(commandWait.delete(requestId))reject(e);});
  setTimeout(()=>{if(commandWait.delete(requestId)){reject(Error('No confirmation; refresh before retrying.'));request().catch(()=>{});}},30000);
 });
}
const baseName=t=>t.player?(t.name||'Unnamed token'):(tpl(t)?.name||String(t.name||'Unnamed token').replace(/ [1-9]\d*$/,''));
let grouped=false;const collapsed=new Set();
// Actual map name is the visible identity; never renumber when another token is deleted.
const groupKey=t=>JSON.stringify([!!t.player,!!t.hidden,baseName(t),t.art||'']);
const display=t=>{const name=t.name||baseName(t);const duplicates=(scene?.tokens||[]).filter(x=>x.name===t.name);return duplicates.length>1?name+' ['+t.id.slice(-5)+']':name;};
const portrait=t=>{const src=t?.portrait;return typeof src==='string'&&src.length<=12000&&/^data:image\/(?:webp|png);base64,[A-Za-z0-9+/=]+$/.test(src)?src:'';};
function portraitTag(t,size=42){const src=portrait(t);return src?'<img src="'+esc(src)+'" alt="" style="width:'+size+'px;height:'+size+'px;object-fit:contain;border-radius:6px;vertical-align:middle">':'<span aria-hidden="true" style="display:inline-flex;width:'+size+'px;height:'+size+'px;align-items:center;justify-content:center;border:1px solid var(--line2);border-radius:6px">'+esc(baseName(t).slice(0,1))+'</span>';}
// Fetch the larger artwork only when requested; do not inflate every roster snapshot.
function validLargePortrait(src){return typeof src==='string'&&src.length<=300000&&/^data:image\/(?:webp|png);base64,[A-Za-z0-9+/=]+$/.test(src);}
function viewPortrait(t){
 const old=scene,ss=session,thumb=portrait(t);let closed=false;
 UI.modal({title:'Portrait — '+display(t),cls:'narrow',body:'<div style="text-align:center"><img id="pgmPortraitLarge" alt="'+esc(display(t))+'" '+(thumb?'src="'+esc(thumb)+'"':'hidden')+' style="width:100%;max-width:480px;max-height:62vh;object-fit:contain;border-radius:8px"><p class="hint" id="pgmPortraitStatus">Loading larger artwork from Foundry…</p></div>',footer:'<button type="button" class="btn primary" data-close>Close</button>',onClose:()=>{closed=true;},onMount:m=>{
 const image=m.querySelector('#pgmPortraitLarge'),status=m.querySelector('#pgmPortraitStatus');
 sendCmd('pgm-scene-combat',{cmd:'portrait',tokenId:t.id},old,ss).then(r=>{if(closed||!m.isConnected)return;if(!sameScene(old,ss)||!token(t.id)||token(t.id).art!==t.art){image.hidden=true;image.removeAttribute('src');status.textContent='Scene or artwork changed; reopen the portrait.';return;}if(!validLargePortrait(r.portrait))throw Error('No larger artwork available.');image.src=r.portrait;image.hidden=false;status.textContent='';}).catch(()=>{if(!closed&&m.isConnected){if(!sameScene(old,ss)||!token(t.id)||token(t.id).art!==t.art){image.hidden=true;image.removeAttribute('src');status.textContent='Scene or artwork changed; reopen the portrait.';}else status.textContent=thumb?'Larger image unavailable — showing the token thumbnail.':'Portrait unavailable. Check that the artwork is stored in Foundry.';}});
 }});
}
function rollIdentity(res){const c=activeNPC();if(!c||res.characterId&&res.characterId!==c.ch.id)return null;const ids=scene.targetIds||[];const targetId=res.pgmAttack?.targetId||(ids.length===1?ids[0]:'');const target=token(targetId);return {source:portraitTag(c.t,36)+' <b>'+esc(display(c.t))+'</b>',target:target&&target.id!==c.t.id?portraitTag(target,36)+' <b>'+esc(display(target))+'</b>':''};}

const E=()=>window.Engine;
function saveSceneSheet(ch){
 const a=storage().tokens[ch.pgmSceneKey];if(!a||a.sheet?.id!==ch.id)throw Error('NPC sheet assignment no longer exists.');
 const V=E().compute(ch), hp=E().healthPool(ch), v=k=>V.stats[k]?.value;
 if(!hp||!Number.isFinite(V.pools[hp.id]?.max))throw Error('Invalid sheet HP.');
 a.sheet=ch;a.hp=hp.cur;a.local=true;
 const base=storage().templates[a.template]||{}, summary={max:V.pools[hp.id].max,ac:v('ac'),bab:v('bab'),fort:v('fort'),ref:v('ref'),will:v('will'),init:v('init')};
 const cls=ch.d35.classes.map(c=>c.name+' '+c.level).join(' // ');
 a.sheetSummary={...base,name:ch.name,max:summary.max,ac:summary.ac,summary,classLabel:cls,stats:'BAB '+summary.bab+' · Fort '+summary.fort+' · Ref '+summary.ref+' · Will '+summary.will+' · '+cls,equipment:ch.d35.gear.items.filter(i=>i.equipped).map(i=>i.name),attacks:ch.attacks.map(at=>{const av=V.attacks[at.id], crit=window.FX35.parseCrit(at.crit);const excluded=(av.flatParts||[]).filter(x=>x.applied&&x.nocrit&&(x.op||'add')==='add').reduce((n,x)=>n+Number(x.v||0),0);const cd=av.dice.filter(d=>d.src===at.name&&!d.nocrit&&!/sneak|precision/i.test(d.type||''));const expr=(ds,f)=>(ds.map(d=>d.n+'d'+d.s).join('+')||'0')+(f?(f>0?'+':'')+f:'');return {name:at.name,bonuses:av.hits,base:expr(cd,av.flat-excluded),extra:expr(av.dice.filter(d=>!cd.includes(d)),excluded),lo:crit.lo,mult:crit.mult};})};
 return persist();
}
function setLocalHP(t,hp,strict=false){const a=entry(t);a.hp=hp;if(a.sheet){const pool=E().healthPool(a.sheet);if(pool)pool.cur=hp;const ch=window.App?.ch;if(ch?.pgmSceneKey===key(t)&&ch.id===a.sheet.id){const active=E().healthPool(ch);if(active){active.cur=hp;if(pool)active.temp=pool.temp;}a.sheet=ch;window.App.V=E().compute(ch);window.App.render();}}const saved=strict?persistStrict():persist();redraw();return saved;}
async function openSheet(id){
 const old=scene,ss=session,t=token(id);if(!t)return;
 const A=window.App;const matches=A.allChars().filter(c=>c.d35&&c.name.trim().toLowerCase()===t.name.trim().toLowerCase());
 if(t.player)return UI.toast({text:'Player-owned token is read-only here',sub:'Open the existing character from the normal character selector if you have a local copy.',kind:'warn'});
 let a=entry(t),p=tpl(t);if(a?.sheet){A.openSceneChar(a.sheet);return;}
 let ch;
 if(p?.build){await window.SRD.load('classes','races','weapons','armor','feats');if(!sameScene(old,ss)||!token(id)||entry(token(id))!==a)return;ch=npcBuild(p.build,true);}
 else if(p?.srd){return editMonsterStats([id],old,ss);}
 else if(matches.length===1){if(!await UI.confirm('Use saved character as NPC sheet?', 'Make an independent scene copy of '+matches[0].name+' with its existing equipment, spells and abilities. Original saved character is unchanged. HP for this copy will be tracked locally.','Create copy'))return;ch=E().clone(matches[0]);}
 else {UI.toast({text:'Build this NPC first',sub:'Use Assign SRD monster for a classless creature, or Edit NPC to create a gestalt character.',kind:'warn'});return;}
 if(!sameScene(old,ss)||!token(id)||token(id).player||entry(token(id))!==a)return;
 const current=token(id),oldHp=targetHp(current),v=E().compute(ch),hp=E().healthPool(ch),max=v.pools[hp.id].max;
 if(!Number.isFinite(max)||max<1)throw Error('Invalid sheet HP.');
 hp.cur=Number.isFinite(oldHp.hp)&&oldHp.max>0?Math.min(max,max-Math.max(0,oldHp.max-oldHp.hp)):max;
 const k=key(current);if(!a){const tid=E().uid('pgmt');storage().templates[tid]={name:ch.name,max,ac:v.stats.ac?.value};a=storage().tokens[k]={template:tid,local:true,hp:hp.cur};}
 a.local=true;ch.id=E().uid('npc');ch.sample=false;ch.pgmSceneKey=k;ch.touched=true;if(p?.build)window.App.autoHotbar(ch);a.sheet=ch;await saveSceneSheet(ch);if(sameScene(old,ss)&&token(id)&&entry(token(id))===a)A.openSceneChar(ch);
}
function activeNPC(){const ch=window.App?.ch;if(!ch?.pgmSceneKey||!live()||!scene)return null;const t=scene.tokens.find(x=>!x.player&&key(x)===ch.pgmSceneKey&&entry(x)?.sheet?.id===ch.id);return t?{ch,t,old:scene,ss:session}:null;}
function attackOptions(ch,opts){const c=activeNPC();if(!c||c.ch!==ch)return {...opts,noConfirm:true};const ids=scene.targetIds||[],target=ids.length===1?token(ids[0]):null;if(!target||target.id===c.t.id)return {...opts,noConfirm:true};const ac=tpl(target)?.ac??target.ac;if(!Number.isFinite(ac)||opts.ac!=null&&Number(opts.ac)!==ac)return {...opts,noConfirm:true};return {...opts,ac,noConfirm:true,autoConfirm:true,pgmAttack:{key:ch.pgmSceneKey,tokenId:c.t.id,targetId:target.id,ac,before:targetHp(target),world:c.old.world,sceneId:c.old.sceneId,session:c.ss}};}
async function sendSheetRoll(res,text){const c=activeNPC();if(!c){UI.toast({text:'NPC roll kept local: token or GM link unavailable',kind:'warn'});return;}const atk=res.pgmAttack, target=atk&&atk.key===c.ch.pgmSceneKey&&atk.session===c.ss&&atk.sceneId===c.old.sceneId&&atk.world===c.old.world?token(atk.targetId):null;
 if(res.characterId&&res.characterId!==c.ch.id)return;const line=display(c.t)+' — '+text+(target?' → '+display(target):'');recent.unshift({text:line,source:portrait(c.t),target:portrait(target),sourceName:display(c.t),targetName:target?display(target):''});recent=recent.slice(0,12);
 if(res.kind==='damage'&&res.pgmEffectKind&&window.Foundry?.supportsEffects?.()&&!res.secret){const ids=[...new Set(res.pgmSelection?.sceneId===c.old.sceneId?res.pgmSelection.ids:c.old.targetIds||[])];try{await sendCmd('pgm-scene-roll',{tokenId:c.t.id,label:res.label,text:line,secret:!!c.t.hidden||ids.some(id=>token(id)?.hidden)},c.old,c.ss);if(ids.length)enqueueTargetEffect({id:E().uid('effect'),world:c.old.world,sceneId:c.old.sceneId,sourceId:c.t.id,targetIds:ids,kind:res.pgmEffectKind,amount:Math.max(0,res.total),label:res.label,note:res.pgmNote||'',gm:true});else UI.toast({text:'NPC roll posted; select targets to resolve effect',kind:'info'});}catch(e){UI.toast({text:'NPC roll not delivered',sub:e.message,kind:'warn'});}return;}
 if(res.kind==='attack'&&window.Foundry?.supportsEffects?.()&&!res.secret){const ids=[...new Set(res.pgmSelection?.sceneId===c.old.sceneId?res.pgmSelection.ids:c.old.targetIds||[])].filter(id=>id!==c.t.id);try{await sendCmd('pgm-scene-roll',{tokenId:c.t.id,targetId:target?.id||'',hits:[],label:res.label,text:line,sourceName:display(c.t),targetName:target?display(target):'',secret:!!c.t.hidden||ids.some(id=>token(id)?.hidden)},c.old,c.ss);if(ids.length>1&&!c.ch.attacks.find(a=>a.id===res.aid)?.jackTechnique){UI.toast({text:'Multiple targets selected',sub:'Normal weapon attacks need one target. Allocate hits manually.',kind:'warn'});return;}if(ids.length)enqueueTargetEffect({id:E().uid('effect'),world:c.old.world,sceneId:c.old.sceneId,sourceId:c.t.id,targetIds:ids,kind:'attack',lo:res.crit.lo,hits:res.hits.map(h=>({d20:h.d20,total:h.total,damage:h.dmg.total,extra:h.threat?(h.critExtra||h.pgmCritExtra||(h.pgmCritExtra=res._rollExtra())).total:0})),label:res.label,gm:true});else UI.toast({text:'NPC roll posted; select targets to resolve damage',kind:'info'});}catch(e){UI.toast({text:'NPC roll not delivered',sub:e.message,kind:'warn'});}return;}
 try{await sendCmd('pgm-scene-roll',{tokenId:c.t.id,targetId:target?.id||'',hits:res.kind==='attack'?res.hits.map(h=>({total:h.total,d20:h.d20,crit:!!h.confirmed,dmg:(h.dmg?h.dmg.total:0)+(h.critExtra?h.critExtra.total:0)})):[],label:res.label,text:line,sourceName:display(c.t),targetName:target?display(target):'',secret:!!c.t.hidden||!!target?.hidden},c.old,c.ss);if(res.kind!=='attack'||!target||!canApply(target)||!res.hits.every(h=>h._resolved))return;const total=res.hits.reduce((n,h)=>n+(h.hit?Math.max(1,h.dmg.total+(h.critExtra?.total||0)):0),0);if(!total)return;if(combatMode()==='manual'){UI.toast({text:'NPC attack — manual mode',sub:total+' rolled damage',kind:'info'});return;}const physical= res.hits.filter(h=>h.hit).every(h=>h.types?.length&&h.types.every(x=>/^(slashing|piercing|bludgeoning|physical)$/i.test(String(x)))); const dr=physical?defenseDefaults(target,'physical').dr:0;const suggested=res.hits.reduce((n,h)=>n+(h.hit?Math.max(0,Math.max(1,h.dmg.total+(h.critExtra?.total||0))-dr):0),0);const answer=await UI.prompt('Apply weapon damage to '+display(target)+'?', 'Rolled '+total+' damage.'+(dr?' Suggested unconditional DR '+dr+' per hit.':'')+' Review DR bypass, mixed damage, concealment and other defenses. Enter final damage; Cancel leaves HP unchanged.',String(suggested));if(answer!=null){const n=validInt(answer,0,1000000);if(n)await applyDelta(target,atk.before,-n,c.old,c.ss);}
 }catch(e){UI.toast({text:'NPC roll / damage needs review',sub:e.message,kind:'warn'});}
}
window.SceneNPC={save:saveSceneSheet,attackOptions,sendRoll:sendSheetRoll,rollIdentity,captureCast,resolveCast,spellPreset};
const targetHp=t=>{const a=entry(t),p=tpl(t);return a?.local&&p&&!t.player?{hp:a.hp,max:p.max,local:true,template:a.template,temp:a.sheet?Number(E().healthPool(a.sheet)?.temp)||0:0}:{hp:t.hp,max:t.max,local:false,temp:Number(t.temp)||0};};
const canApply=t=>!!t&&!t.player&&(targetHp(t).local||(!t.linked&&usable(t)));
async function applyDelta(t, before, delta, old, ss){
 if(!sameScene(old,ss))throw Error('Scene changed. HP not applied.');const now=token(t.id);if(!canApply(now))throw Error('Target HP is read-only.');
 const current=targetHp(now);if(JSON.stringify(current)!==JSON.stringify(before))throw Error('Target HP or template changed; review the roll before applying manually.');
 if(before.local){const a=entry(now),pool=a.sheet&&E().healthPool(a.sheet);if(pool&&delta<0){const absorbed=Math.min(Math.max(0,Number(pool.temp)||0),-delta);pool.temp=(Number(pool.temp)||0)-absorbed;delta+=absorbed;}await setLocalHP(now,Math.min(before.max,before.hp+delta),true);}
 else await sendCmd('pgm-scene-hp',{tokenId:now.id,expected:before.hp,delta},old,ss);
}
// Player requests require GM approval, using the actual live NPC template AC and individual HP.
const seenPlayerAttacks=new Set();let playerAttackQueue=Promise.resolve();
function enqueuePlayerAttack(a){if(!a||typeof a.id!=='string'||seenPlayerAttacks.has(a.id)||!scene||a.sceneId!==scene.sceneId||a.world!==scene.world)return;seenPlayerAttacks.add(a.id);if(seenPlayerAttacks.size>2000)seenPlayerAttacks.delete(seenPlayerAttacks.values().next().value);const old=scene,ss=session;playerAttackQueue=playerAttackQueue.then(()=>reviewPlayerAttack(a,old,ss)).catch(e=>UI.toast({text:'Player attack not applied',sub:e.message,kind:'warn'}));}
async function reviewPlayerAttack(a,old,ss){
  if(!sameScene(old,ss))return;const src=token(a.sourceId),t=token(a.targetId);if(!src?.player||!t||t.hidden||!canApply(t))return;
  const ac=tpl(t)?.ac??t.ac;if(!Number.isFinite(ac)||!Array.isArray(a.hits)||!a.hits.length||!Number.isInteger(a.lo)||a.lo<2||a.lo>20)return;
  const before=targetHp(t),lines=[];let total=0;
  for(const h of a.hits){if(![h.d20,h.total,h.damage,h.extra].every(Number.isSafeInteger)||h.d20<1||h.d20>20)throw Error('Invalid roll.');const hit=h.d20!==1&&(h.d20===20||h.total>=ac),crit=hit&&h.d20>=a.lo,amount=hit?Math.max(1,h.damage+(crit?h.extra:0)):0;total+=amount;lines.push('d20 '+h.d20+' / '+h.total+' → '+(hit?(crit?'critical ':'hit ')+amount:'miss'));}
  if(!total){UI.toast({text:display(src)+' missed '+display(t),sub:lines.join('; '),kind:'info'});return;}
  if(combatMode()==='manual'){UI.toast({text:'Player attack — manual mode',sub:lines.join('; ')+' · '+total+' rolled damage',kind:'info'});return;}
  const v=await UI.prompt('Player attack: '+display(src)+' → '+display(t),'AC '+ac+'. '+lines.join('; ')+'. Enter final damage after DR, resistances and other defenses; Cancel leaves HP unchanged.',String(total));if(v==null)return;
  const n=validInt(v,0,1000000);if(n)await applyDelta(t,before,-n,old,ss);
}
window.SceneNPC.applySelectedRoll=async(res,kind,sel)=>{
 if(!live()||!scene||!sel?.ids?.length||sel.sceneId!==scene.sceneId||!['damage','heal'].includes(kind)||!Number.isSafeInteger(res.total)||res.total<0||res.total>1000000)throw Error('Open the matching scene and select valid targets.');
 if(res.pgmSubmitted)throw Error('Already submitted.');if(sel.ids.some(id=>!token(id)))throw Error('A selected token is no longer in the scene.');
 res.pgmSubmitted=true;enqueueTargetEffect({id:E().uid('effect'),world:scene.world,sceneId:scene.sceneId,sourceId:'',targetIds:[...new Set(sel.ids)],kind,amount:res.total,label:String(res.label||'GM roll').slice(0,240),gm:true,environment:true});return true;
};
async function rollSelectedEffect(){
 const old=scene,ss=session,ids=[...new Set(window.Foundry.selection()?.ids||[])];if(!sameScene(old,ss)||!ids.length||ids.some(id=>!token(id)))throw Error('Target creatures in the active scene first.');
 const expr=await UI.prompt('Roll targeted damage','Applies to '+ids.length+' selected token(s), with review. Enter dice or a fixed amount, e.g. 3d6+2. No combat required.','1d6');if(expr==null)return;const f=formula(expr);if(!sameScene(old,ss))throw Error('Scene changed.');
 const result=window.Dice.expr(f);UI.toast({text:'Targeted damage: '+Math.max(0,result.total),sub:f+' · '+ids.length+' selected target(s)',kind:'info'});await window.SceneNPC.applySelectedRoll({total:Math.max(0,result.total),label:'GM targeted damage'},'damage',{sceneId:old.sceneId,ids});
}
function enqueueTargetEffect(a){
 if(!a||typeof a.id!=='string'||seenPlayerAttacks.has(a.id))return;
 if(!scene){if(!waitingEffects.some(x=>x.id===a.id)&&waitingEffects.length<80)waitingEffects.push(a);request().catch(()=>{});return;}
 if(a.sceneId!==scene.sceneId||a.world!==scene.world){UI.toast({text:'Effect is for a different scene',sub:'Switch the GM view to the combat scene before resolving rolls. No HP changed.',kind:'warn'});return;}
 seenPlayerAttacks.add(a.id);if(seenPlayerAttacks.size>2000)seenPlayerAttacks.delete(seenPlayerAttacks.values().next().value);
 const old=scene,ss=session;playerAttackQueue=playerAttackQueue.then(()=>reviewTargetEffect(a,old,ss)).catch(e=>UI.toast({text:'Effect not fully applied',sub:e.message,kind:'warn'}));
}
async function targetReady(t,a,old,ss){
 const before=targetHp(t);let ac=tpl(t)?.ac??t.ac;
 const hpOK=Number.isFinite(before.hp)&&Number.isFinite(before.max)&&before.max>0;
 if(!hpOK){
  if(t.player||entry(t))throw Error('No valid HP for '+display(t)+'. Correct the existing sheet before resolving.');
  if(!await UI.confirm('Set up '+display(t)+'?','This NPC has no usable actor HP or Pocket template. Enter its actual maximum/current HP (and AC for attacks) to resolve this same roll, or cancel. No stats are invented.','Configure NPC',false))return null;
  const maxInput=await UI.prompt('Maximum HP — '+display(t),'Enter actual maximum HP from the NPC stat block.','');if(maxInput==null||String(maxInput).trim()==='')return null;
  const max=validInt(maxInput,1,1000000);if(!max)throw Error('Enter a positive maximum HP.');
  const curInput=await UI.prompt('Current HP — '+display(t),'Enter current HP; leave the suggested maximum only if this NPC is uninjured.',String(max));if(curInput==null||String(curInput).trim()==='')return null;
  const hp=validInt(curInput,-1000000,max);if(hp==null)throw Error('Invalid current HP.');
  if(a.kind==='attack'&&!Number.isFinite(ac)){const v=await UI.prompt('Armor Class — '+display(t),'Enter actual normal AC from the stat block.','');if(v==null||String(v).trim()==='')return null;ac=validInt(v,-1000,1000000);if(ac==null)throw Error('Invalid AC.');}
  if(!sameScene(old,ss)||!token(t.id)||entry(token(t.id)))throw Error('NPC or scene changed during configuration.');
  const st=storage(),id=E().uid('pgmt');st.templates[id]={name:t.name,max,ac};st.tokens[key(t)]={template:id,hp,local:true};await persistStrict();redraw();
 }
 if(a.kind==='attack'&&!Number.isFinite(ac)){
  const v=await UI.prompt('Armor Class — '+display(t),'Foundry has no usable normal AC. Enter actual AC for this roll (no guessing). Cancel leaves HP unchanged.','');if(v==null||String(v).trim()==='')return null;ac=validInt(v,-1000,1000000);if(ac==null)throw Error('Invalid AC.');
 }
 return {ac,before:targetHp(token(t.id))};
}
async function reviewTargetEffect(a,old,ss){
 if(!sameScene(old,ss))throw Error('Scene changed.');const src=token(a.sourceId);if(!src&&!(a.gm&&a.environment&&a.kind!=='attack'))throw Error('Source token not found.');const sourceLabel=src?display(src):'GM / environment';
 if(combatMode()==='manual'&&!a.environment){UI.toast({text:a.label+' — manual mode',sub:'Resolve in Foundry; no HP changed. Select Confirmation mode to review and apply.',kind:'info'});return;}
 const linked=new Set();for(const id of a.targetIds){
  try{
   if(!sameScene(old,ss))throw Error('Scene changed.');let t=token(id);if(!t||(!a.gm&&t.hidden))continue;
   const ready=await targetReady(t,a,old,ss);if(!ready)continue;
   if(!sameScene(old,ss))throw Error('Scene changed.');t=token(id);if(!t)throw Error('Target was removed.');
   const {ac,before}=ready,local=before.local;
   if(!local&&t.linked){if(linked.has(t.actorId))continue;linked.add(t.actorId);}
   let total=a.amount,lines=[];
   if(a.kind==='attack'){total=0;for(const h of a.hits){const hit=h.d20!==1&&(h.d20===20||h.total>=ac),crit=hit&&h.d20>=a.lo,n=hit?Math.max(1,h.damage+(crit?h.extra:0)):0;total+=n;lines.push('d20 '+h.d20+' / '+h.total+' vs '+ac+': '+(hit?(crit?'critical ':'hit ')+n:'miss'));}if(!total){UI.toast({text:display(src)+' missed '+display(t),sub:lines.join('; '),kind:'info'});continue;}}
   const heal=a.kind==='heal',temp=Number(t.temp)||0;
   const mirror=local&&!t.linked&&usable(t)&&t.hp===before.hp&&t.max===before.max&&temp===before.temp;
   const destination=local?(mirror?'Pocket NPC sheet + matching Foundry actor. ':usable(t)?'Pocket NPC HP only: Foundry actor values differ or actor is linked; reconcile separately. ':'Pocket NPC HP only: artwork-only token has no Foundry actor HP. '):t.linked?'Linked actor: changes affect all its linked tokens. ':'Foundry actor HP. ';
   const v=await UI.prompt(a.label+' — '+sourceLabel+' → '+display(t),lines.join('; ')+(lines.length?'. ':'')+'Rolled '+total+' '+(heal?'healing':'damage')+'. '+(a.note||'')+' '+destination+'Review saves, resistances, DR, immunity and special healing interactions. Enter final amount; Cancel skips this target.',String(total));
   if(v==null)continue;const n=validInt(v,0,1000000);if(!n)continue;const delta=heal?n:-n;
   if(!sameScene(old,ss))throw Error('Scene changed.');
   if(local){const now=token(id);if(!now||JSON.stringify(targetHp(now))!==JSON.stringify(before))throw Error('Local HP changed; review before applying.');
    if(mirror){if(now.linked||now.hp!==before.hp||now.max!==before.max||(Number(now.temp)||0)!==before.temp)throw Error('Foundry HP changed; review before applying.');await sendCmd('pgm-target-hp',{tokenId:id,expected:before.hp,expectedMax:before.max,expectedTemp:before.temp,delta,effectId:a.id},old,ss);}
    await applyDelta(t,before,delta,old,ss);
   }else await sendCmd('pgm-target-hp',{tokenId:t.id,expected:before.hp,expectedMax:before.max,expectedTemp:temp,delta,effectId:a.id},old,ss);
   UI.toast({text:(heal?'Healing':'Damage')+' applied to '+display(t),sub:local&&!mirror?'Local Pocket NPC HP updated.': 'Approved HP change synchronized.',kind:'gold'});
  }catch(e){UI.toast({text:'Effect not applied or needs reconciliation',sub:String(e.message||e),kind:'warn'});}
 }
}

async function initiative(ids, party=false){
 const old=scene, ss=session; const entries=[];
 if(!ids.length)throw Error('Select NPCs first.');
 const S=window.SRD;
 if(!party)await S.load('classes','races','weapons','armor','monsters');
 for(const id of ids){const t=token(id);if(!t||t.player!==party)continue;const p=tpl(t),local=entry(t)?.local;let mod=null;
  if(!party&&local){mod=p?.summary?.init??p?.init??null;if(mod===null&&p?.build)mod=npcBuild(p.build).summary.init;if(mod===null&&p?.srd){const e=S.get('monsters',p.srd);if(e?.stats?.Initiative)mod=DM.fromSRD(e).init;}
   if(!Number.isSafeInteger(mod)){const v=await UI.prompt('Initiative — '+display(t),'Enter initiative modifier (not the total roll).','0');if(v===null)return;if(!/^[+-]?\d+$/.test(String(v).trim()))throw Error('Invalid initiative modifier.');mod=Number(v);}}
  entries.push({id,mod});
 }
 if(!entries.length)throw Error('No eligible tokens.');if(!sameScene(old,ss))throw Error('Scene changed.');
 await sendCmd('pgm-scene-combat',{cmd:party?'add-party':'initiative',entries},old,ss);
 UI.toast({text:party?'Party added to Foundry combat':'NPC initiative rolled in Foundry',kind:'gold'});
}
function validInt(v,min,max){if(!/^[+-]?\d+$/.test(String(v).trim()))throw Error('Enter a whole number.');const n=Number(v);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('Number out of range.');return n;}
function formula(v){const x=String(v).replace(/\s/g,'');if(!/^[+-]?(?:\d+d\d+|\d+)(?:[+-](?:\d+d\d+|\d+))*$/i.test(x)||x.length>160)throw Error('Use dice like 1d8+3 or a flat number.');let count=0;for(const t of x.match(/[+-]?\d+(?:d\d+)?/gi)){const m=/^[+-]?(\d+)d(\d+)$/i.exec(t);if(m){count+=+m[1];if(+m[2]<1||+m[2]>10000||count>1000)throw Error('Dice formula too large.');}else if(Math.abs(+t)>1000000)throw Error('Flat modifier too large.');}return x;}
function resolveRoll({mode,bonuses,base,extra,lo,mult,ac,adjust=0},dice){
 if(mode==='heal')return {total:Math.max(0,dice.expr(base).total),text:'Healing '+base};
 if(mode==='check'){const d=dice.roll(20);return {total:0,text:'d20 '+d+' + '+bonuses[0]+' = '+(d+bonuses[0])};}
 let total=0;const lines=[];
 for(const b of bonuses){const d=dice.roll(20),n=d+b,hit=d!==1&&(d===20||n>=ac),crit=hit&&d>=lo;let amount=0;
  if(hit){amount=Math.max(1,dice.expr(base,crit?mult:1).total+dice.expr(extra).total);amount=Math.max(0,amount-adjust);total+=amount;}
  lines.push('d20 '+d+' + '+b+' = '+n+' vs AC '+ac+': '+(hit?(crit?'CRITICAL, ':'HIT, ')+amount+' damage':'MISS'));
 }return {total,text:lines.join(' | ')};
}
async function openAction(id){
 const old=scene,ss=session,t=token(id);if(!t||t.player)return;let p=tpl(t);
 if(p?.build&&!p.attacks){await window.SRD.load('classes','races','weapons','armor');p=npcBuild(p.build);}
 if(!sameScene(old,ss)||!token(id))return;
 const attacks=p?.attacks||[], initial=attacks[0];
 const options=old.tokens.filter(x=>x.id!==id).map((x,i)=>'<option value="'+esc(x.id)+'" '+(old.targetIds?.length===1&&old.targetIds[0]===x.id?'selected':'')+'>'+esc(display(x)+' ['+x.id.slice(-5)+']'+(x.hidden?' (hidden)':''))+'</option>').join('');
 const field=(id,label,v)=>'<label class="fld"><span>'+label+'</span><input class="in" id="'+id+'" value="'+esc(v??'')+'"></label>';
 const body='<p class="hint">GM action preview. Select the exact target. The damage reduction field is per hit; other defenses, concealment, regeneration, temporary HP, resistances and special abilities require DM adjudication. Use the auto-apply option only for final damage/healing.</p><label class="fld"><span>Action</span><select class="in" id="actMode"><option value="attack">Attack</option><option value="full">Full attack</option><option value="heal">Healing</option><option value="check">Save / ability check</option></select></label><label class="fld"><span>Target (Foundry target preselected if exactly one)</span><select class="in" id="actTarget"><option value="">No target</option>'+options+'</select></label><label class="fld"><span>Weapon preset</span><select class="in" id="actWeapon">'+attacks.map((a,i)=>'<option value="'+i+'">'+esc(a.name)+'</option>').join('')+'<option value="manual" '+(!initial?'selected':'')+'>Manual</option></select></label>'+'<p class="hint" id="actRider">'+esc(initial?.notes||'')+'</p>'+field('actLabel','Action / ability name',initial?.name||'Attack')+field('actBonus','Attack bonus(es), comma separated; or check modifier',initial?.bonuses?.join(',')??'')+field('actBase','Critical-eligible damage / healing formula',initial?.base??'')+field('actExtra','Extra non-multiplied damage',initial?.extra??'0')+field('actLo','Critical threat starts at',initial?.lo??20)+field('actMult','Critical multiplier',initial?.mult??2)+field('actAC','Target AC (editable)', '')+field('actAdjust','Damage reduction per hit',0)+'<label><input type="checkbox" id="actAuto"> Automatically apply final HP change (eligible NPCs only)</label><p id="actNote" class="hint"></p><p id="actResult"></p>';
 UI.modal({title:'NPC action — '+display(t),body,footer:'<button class="btn ghost" data-close>Close</button><button class="btn primary" id="actRoll">Roll action</button>',onMount:m=>{
  const g=k=>m.querySelector('#'+k), v=k=>g(k).value;
  function refreshTarget(){const x=token(v('actTarget'));g('actAC').value=x?(tpl(x)?.ac??x.ac??''):'';g('actAuto').disabled=!canApply(x)||combatMode()==='manual';if(g('actAuto').disabled)g('actAuto').checked=false;g('actNote').textContent=x?(canApply(x)?'Eligible target: '+display(x)+' · '+targetHp(x).hp+'/'+targetHp(x).max+' HP':'Read-only target; apply damage/healing manually.'):'No target selected.';}
  g('actTarget').onchange=refreshTarget;refreshTarget();g('actWeapon').onchange=()=>{const a=attacks[Number(v('actWeapon'))];g('actRider').textContent=a?.notes||'';if(!a)return;for(const [k,val] of Object.entries({actLabel:a.name,actBonus:a.bonuses.join(','),actBase:a.base,actExtra:a.extra,actLo:a.lo,actMult:a.mult}))g(k).value=val;};
  g('actMode').onchange=()=>{if(v('actMode')==='check')g('actAuto').checked=false;};
  let busy=false;g('actRoll').onclick=async()=>{if(busy)return;busy=true;g('actRoll').disabled=true;try{
   if(!sameScene(old,ss)||!token(id))throw Error('Scene changed.');const mode=v('actMode'),target=token(v('actTarget'));if((mode==='attack'||mode==='full')&&!target)throw Error('Select a target.');
   const auto=g('actAuto').checked&&mode!=='check'&&combatMode()!=='manual';if(auto&&!canApply(target))throw Error('Target HP is read-only.');
   const before=target?targetHp(target):null, cfg={mode};if(mode!=='heal'){const bb=v('actBonus').split(',');if(bb.length>20)throw Error('Maximum 20 attacks per action.');cfg.bonuses=bb.map(n=>validInt(n,-10000,10000));if(mode!=='full')cfg.bonuses=cfg.bonuses.slice(0,1);}if(mode!=='check')cfg.base=formula(v('actBase'));if(mode==='attack'||mode==='full'){cfg.extra=formula(v('actExtra'));cfg.lo=validInt(v('actLo'),2,20);cfg.mult=validInt(v('actMult'),2,10);cfg.ac=validInt(v('actAC'),-1000,10000);cfg.adjust=validInt(v('actAdjust'),0,1000000);}
   const r=resolveRoll(cfg,window.Dice), label=v('actLabel').trim()||mode, text=display(token(id))+' — '+label+(target?' → '+display(target):'')+': '+r.text+(mode==='heal'?' = '+r.total:mode==='check'?'':' · total '+r.total);
   recent.unshift({text,source:token(id)?.portrait||'',target:target?.portrait||'',sourceName:display(token(id)),targetName:target?display(target):''});recent=recent.slice(0,12);g('actResult').textContent=text;redraw();
   // Post first. If it fails, do not automatically apply HP.
   await sendCmd('pgm-scene-roll',{tokenId:id,targetId:target?.id||'',label,text,sourceName:display(token(id)),targetName:target?display(target):'',secret:!!token(id)?.hidden||!!target?.hidden},old,ss);
   if(auto&&r.total>0){await applyDelta(target,before,mode==='heal'?r.total:-r.total,old,ss);g('actResult').textContent=text+' · HP applied.';}else g('actResult').textContent=text+' · '+(auto?'No HP change.':'Rolled only.');
   UI.toast({text:label,sub:g('actResult').textContent,kind:'gold'});
  }catch(e){g('actResult').textContent=(g('actResult').textContent?g('actResult').textContent+' · ':'')+e.message;UI.toast({text:'NPC action needs review',sub:e.message,kind:'warn'});}finally{busy=false;g('actRoll').disabled=false;}};
 }});
}

// Advanced GM resolution: explicit single damage type, per-target reviewed defenses.
const combatMode=()=>['manual','confirm','auto'].includes(settings().pgmCombatMode)?settings().pgmCombatMode:'confirm';
const energies=['acid','cold','electricity','fire','sonic'];
function defenseDefaults(t,type){
 const ch=entry(t)?.sheet,p=tpl(t),a=ch?.d35?.auto||{},v=ch?window.Engine.compute(ch):null;
 const stat=k=>v?.stats[k]?.value??p?.summary?.[k]??p?.[k]??null;
 const named=k=>(a[k]||[]).map(x=>String(x.text||x.type||'').toLowerCase());
 const allDR=(a.dr||[]).filter(x=>['—','-','–',''].includes(String(x.by||'').trim()));
 return {dr:type==='physical'?Math.max(0,...allDR.map(x=>Number(x.amt)||0)):0,er:energies.includes(type)?Math.max(0,...(a.er||[]).filter(x=>String(x.type).toLowerCase()===type).map(x=>Number(x.amt)||0)):0,immune:named('immune').includes(type),vuln:named('vuln').includes(type),sr:stat('sr'),fort:stat('fort'),ref:stat('ref'),will:stat('will'),note:ch?('Sheet defenses: '+(a.dr||[]).map(x=>x.amt+'/'+x.by).join(', ')+'; '+(a.er||[]).map(x=>x.type+' '+x.amt).join(', ')+'; '+named('immune').join(', ')):'No full local sheet: enter defenses from stat block.'};
}
function typedResolve(cfg,d,dice,raw){
 if(cfg.kind==='heal')return {amount:raw,text:'Healing '+raw};
 const lines=[];let n=raw;
 if(cfg.sr&&d.sr>0){const roll=dice.roll(20),total=roll+cfg.cl;lines.push('SR '+roll+' + '+cfg.cl+' = '+total+' vs '+d.sr);if(total<d.sr)return {amount:0,text:lines.join(' · ')+' · resisted'};}
 if(cfg.save!=='none'){const roll=dice.roll(20),total=roll+d.save,success=roll===20||(roll!==1&&total>=cfg.dc);lines.push('Save '+roll+' + '+d.save+' = '+total+' vs DC '+cfg.dc+(success?' succeeds':' fails'));if(success)n=cfg.save==='half'?Math.floor(n/2):0;}
 if(d.immune){n=0;lines.push('Immune');}else{
 if(d.vuln){n=Math.floor(n*1.5);lines.push('Vulnerability ×1.5');}
 const reduction=cfg.type==='physical'?d.dr:energies.includes(cfg.type)?d.er:0;if(reduction){n=Math.max(0,n-reduction);lines.push((cfg.type==='physical'?'DR ':'Resistance ')+reduction);}
 }
 return {amount:n,text:['Raw '+raw,...lines,'Final '+n].join(' · ')};
}
// Direct spell presets: standard, non-metamagic class casts only. No automatic area geometry.
function spellPreset(id,cl,dc){
 if(!Number.isSafeInteger(cl)||cl<1||cl>1000||!Number.isSafeInteger(dc)||dc<0||dc>10000)return null;
 const blasts={'burning-hands':[4,5,'fire'],'fireball':[6,10,'fire'],'lightning-bolt':[6,10,'electricity'],'cone-of-cold':[6,15,'cold']};
 if(Object.hasOwn(blasts,id)){const [die,cap,type]=blasts[id];return {kind:'damage',type,sr:true,cl,dc,save:'half',saveType:'ref',formula:Math.min(cl,cap)+'d'+die};}
 const cures={'cure-light-wounds':[1,5],'cure-moderate-wounds':[2,10],'cure-serious-wounds':[3,15],'cure-critical-wounds':[4,20]};
 if(Object.hasOwn(cures,id)){const [n,cap]=cures[id];return {kind:'heal',type:'other',sr:false,cl,dc,save:'none',saveType:'will',formula:n+'d8+'+Math.min(cl,cap),single:true};}
 if(id==='magic-missile')return {kind:'damage',type:'other',sr:true,cl,dc,save:'none',saveType:'ref',formula:Math.min(5,Math.ceil(cl/2))+'d4+'+Math.min(5,Math.ceil(cl/2)),single:true};
 return null;
}
function captureCast(ch,f,cl,dc){
 const c=activeNPC();if(!c||c.ch!==ch||f.origin?.srd!==true||f.mode!=='action')return null;
 const preset=spellPreset(f.origin.id,cl,dc);if(!preset)return null;
 const ids=[...new Set(c.old.targetIds||[])];
 if(!ids.length||preset.single&&ids.length!==1||ids.some(id=>!token(id)))return {blocked:true};if(ids.some(id=>!canApply(token(id)))){if(!window.Foundry?.supportsEffects?.())return {blocked:true};return {...preset,label:f.name,sourceId:c.t.id,ids,old:c.old,ss:c.ss,key:ch.pgmSceneKey,shared:true};}
 return {...preset,label:f.name,sourceId:c.t.id,ids,old:c.old,ss:c.ss,key:ch.pgmSceneKey};
}
function resolveCast(p){
 if(!p)return;if(p.blocked){UI.toast({text:'Spell cast — resolve manually',sub:'Select eligible NPC targets in Foundry before casting. Single-target spells need exactly one target.',kind:'warn'});return;}
 const c=activeNPC();if(p.shared&&c&&c.ch.pgmSceneKey===p.key&&sameScene(p.old,p.ss)){const res=window.Dice.expr(p.formula);sendCmd('pgm-scene-roll',{tokenId:c.t.id,label:p.label,text:'Rolled '+res.total+' '+p.kind,secret:!!c.t.hidden||p.ids.some(id=>token(id)?.hidden)},c.old,c.ss).then(()=>enqueueTargetEffect({id:E().uid('effect'),sceneId:c.old.sceneId,world:c.old.world,sourceId:c.t.id,targetIds:p.ids,kind:p.kind,amount:Math.max(0,res.total),label:p.label,note:(p.save==='half'?'Reflex half DC '+p.dc+'. ':'')+(p.sr?'SR applies; caster level '+p.cl+'. ':'')+'Review targets and final amount.',gm:true})).catch(e=>UI.toast({text:'Spell cast — resolve manually',sub:e.message,kind:'warn'}));return;}if(!c||c.ch.pgmSceneKey!==p.key||!sameScene(p.old,p.ss)||p.ids.some(id=>!canApply(token(id))))return UI.toast({text:'Spell cast — targets changed; resolve manually',kind:'warn'});
 openAdvanced(p).catch(e=>UI.toast({text:'Spell cast — resolve manually',sub:e.message,kind:'warn'}));
}
async function openAdvanced(preset=null){
 const old=scene,ss=session,targets=old.tokens.filter(t=>canApply(t)&&(!preset||preset.ids.includes(t.id)));if(!targets.length)return UI.toast({text:'No writable NPC targets',kind:'warn'});
 const opts=old.tokens.filter(t=>!t.player).map(t=>'<option value="'+esc(t.id)+'">'+esc(display(t))+'</option>').join('');
 const selectedIds=new Set(preset?preset.ids:old.targetIds?.length?old.targetIds:[...selected]);
 const field=(id,label,val,type='text')=>'<label class="fld"><span>'+label+'</span><input class="in" type="'+type+'" id="'+id+'" value="'+esc(val)+'"></label>';
 const body='<p class="hint">GM only. Resolve one homogeneous damage packet or healing roll across selected NPCs. Physical damage uses applicable DR; energy damage uses the matching resistance. Review all defenses (including DR bypass) before rolling. Player HP, mixed damage, regeneration and special reactions remain manual.</p><label class="fld"><span>Source token</span><select class="in" id="advSource"><option value="">Choose source…</option>'+opts+'</select></label><label class="fld"><span>Action</span><select class="in" id="advKind"><option value="damage">Damage / spell</option><option value="heal">Healing</option></select></label>'+field('advLabel','Action name','Spell / ability')+field('advFormula','Damage or healing dice','3d6')+'<label class="fld"><span>Damage type</span><select id="advType" class="in">'+['physical',...energies,'other'].map(x=>'<option>'+x+'</option>').join('')+'</select></label><label><input id="advSR" type="checkbox"> Spell resistance applies</label>'+field('advCL','Caster level check modifier (including penetration bonuses)',0,'number')+'<label class="fld"><span>Save outcome</span><select id="advSave" class="in"><option value="none">No save</option><option value="half">Half on success</option><option value="negate">Negates on success</option></select></label><label class="fld"><span>Save type</span><select id="advSaveType" class="in"><option value="ref">Reflex</option><option value="fort">Fortitude</option><option value="will">Will</option></select></label>'+field('advDC','Save DC',15,'number')+'<p class="hint">Check targets and enter applicable defenses. Blank required values must be filled. Changing damage or save type resets suggested defenses.</p><div id="advTargets"></div><label><input type="checkbox" id="advReviewed"> I reviewed the targets, applicable defenses and any special rules.</label><p id="advResult" style="white-space:pre-wrap"></p>';
 UI.modal({title:preset?'Resolve cast — '+preset.label:'Advanced combat resolution',body,footer:'<button class="btn ghost" data-close>Close</button><button class="btn" id="advApply" disabled>Apply reviewed results</button><button class="btn primary" id="advRoll">Roll & resolve</button>',onMount:m=>{
  const g=k=>m.querySelector('#'+k), val=k=>g(k).value;let plan=null,busy=false,rolled=false;
  if(preset){for(const [id,v] of Object.entries({advSource:preset.sourceId,advKind:preset.kind,advLabel:preset.label,advFormula:preset.formula,advType:preset.type,advCL:preset.cl,advSave:preset.save,advSaveType:preset.saveType,advDC:preset.dc})){g(id).value=String(v);}g('advSource').disabled=true;g('advKind').disabled=true;g('advSR').checked=preset.sr;const note=document.createElement('p');note.className='hint';note.textContent='Spell slot already spent. Resolve this cast once. Verify range, line of effect, special defenses, and all affected targets. Healing assumes willing living targets; undead and hostile healing are manual. Magic missile assumes no Shield and all missiles at one target. Evasion and special reactions require manual adjustments.';g('advTargets').before(note);}
  function renderTargets(){const oldChecks=[...m.querySelectorAll('[data-adv-target]:checked')].map(x=>x.dataset.advTarget);if(g('advTargets').innerHTML){selectedIds.clear();oldChecks.forEach(x=>selectedIds.add(x));}g('advTargets').innerHTML=targets.map((t,i)=>{const d=defenseDefaults(t,val('advType'));const n=(k,label,v)=>'<label>'+label+' <input class="in sm" type="number" id="adv'+k+i+'" value="'+esc(v??'')+'"></label>';return '<div class="dm-mon"><label><input type="checkbox" data-adv-target="'+esc(t.id)+'" '+(selectedIds.has(t.id)?'checked':'')+'> '+esc(display(t))+'</label><small> · '+targetHp(t).hp+'/'+targetHp(t).max+' HP</small><div class="row35">'+n('DR','DR',d.dr)+n('ER','Resistance',d.er)+n('SR','SR',d.sr)+n('Save','Save bonus',d[val('advSaveType')])+'</div><label><input type="checkbox" id="advImm'+i+'" '+(d.immune?'checked':'')+'> Immune</label> <label><input type="checkbox" id="advVul'+i+'" '+(d.vuln?'checked':'')+'> Vulnerable (+50%)</label><p class="hint">'+esc(d.note)+'</p></div>';}).join('');g('advReviewed').checked=false;}
  renderTargets();g('advType').onchange=renderTargets;g('advSaveType').onchange=renderTargets;
  const mode=combatMode();
  async function applyPlan(){if(!plan||busy||!m.isConnected)return;busy=true;g('advApply').disabled=true;const items=plan;plan=null;let lines=[];for(const x of items){try{if(!m.isConnected)throw Error('Action window closed.');if(x.delta)await applyDelta(x.t,x.before,x.delta,old,ss);lines.push(display(x.t)+': '+(x.delta?'applied '+Math.abs(x.delta):'no change'));}catch(e){lines.push(x.t.name+': NOT applied — '+e.message);}}g('advResult').textContent+='\n'+lines.join('\n');busy=false;g('advReviewed').checked=false;g('advRoll').disabled=!!preset;}
  g('advApply').onclick=applyPlan;
  g('advRoll').onclick=async()=>{if(busy||plan||preset&&rolled)return;busy=true;g('advRoll').disabled=true;try{
   if(!sameScene(old,ss)||!m.isConnected)throw Error('Scene changed or action closed.');if(!g('advReviewed').checked)throw Error('Review defenses first.');const source=token(val('advSource'));if(!source||source.player)throw Error('Choose an NPC source token.');const cfg={kind:val('advKind'),type:val('advType'),sr:g('advSR').checked&&val('advKind')!=='heal',save:val('advKind')==='heal'?'none':val('advSave'),cl:validInt(val('advCL'),-10000,10000),dc:validInt(val('advDC'),0,10000)};
   const selectedRows=targets.map((t,i)=>({t:token(t.id),i})).filter(({t})=>t&&[...m.querySelectorAll('[data-adv-target]:checked')].some(el=>el.dataset.advTarget===t.id));if(!selectedRows.length)throw Error('Select at least one NPC target.');
   const rows=selectedRows.map(({t,i})=>{if(!canApply(t))throw Error('Target became read-only.');const num=(k,min,max)=>validInt(val('adv'+k+i),min,max);return {t,before:targetHp(t),d:{dr:num('DR',0,1000000),er:num('ER',0,1000000),sr:cfg.sr?num('SR',0,1000000):0,save:cfg.save==='none'?0:num('Save',-10000,10000),immune:g('advImm'+i).checked,vuln:g('advVul'+i).checked}};});
   const raw=Math.max(0,window.Dice.expr(formula(val('advFormula'))).total);if(!Number.isSafeInteger(raw)||raw>1000000)throw Error('Roll too large.');const label=val('advLabel').trim().slice(0,120)||'Ability';const resolved=rows.map(x=>({...x,r:typedResolve(cfg,x.d,window.Dice,raw)}));let lines=[];if(preset)rolled=true;
   // Post individually, with hidden source/target protection; no HP applied until all posts succeed.
   for(const x of resolved){const text=display(source)+' — '+label+' → '+display(x.t)+': '+x.r.text;await sendCmd('pgm-scene-roll',{tokenId:source.id,targetId:x.t.id,label,text,sourceName:display(source),targetName:display(x.t),secret:!!source.hidden||!!x.t.hidden},old,ss);lines.push(text);recent.unshift({text,source:portrait(source),target:portrait(x.t),sourceName:display(source),targetName:display(x.t)});}
   recent=recent.slice(0,12);g('advResult').textContent=lines.join('\n');if(!m.isConnected)throw Error('Action window closed. HP unchanged.');if(mode!=='manual'){plan=resolved.map(x=>({t:x.t,before:x.before,delta:x.r.amount*(cfg.kind==='heal'?1:-1)}));g('advApply').disabled=false;}else g('advResult').textContent+='\nManual mode — HP unchanged.';redraw();
  }catch(e){g('advResult').textContent=e.message;plan=null;}finally{busy=false;if(!plan)g('advRoll').disabled=!!(preset&&rolled);}if(plan&&mode==='auto')await applyPlan();};
 }});
}

function html(){
  if(!live())return '<section class="s35-card"><h3>Live Foundry scene</h3><p class="hint">Connect as GM with the scene integration update to register map tokens.</p></section>';
  if(!scene)return '<section class="s35-card"><h3>Live Foundry scene</h3><p class="hint">Waiting for the connector…</p><button class="btn sm" data-pgm-scene="refresh">Refresh</button></section>';
  const tpls=Object.entries(storage().templates);
  let h='<section class="s35-card"><div class="sk35-top"><h3>Live Foundry scene — '+esc(scene.sceneName||'No open scene')+'</h3><span>'+scene.tokens.length+' tokens</span><button class="btn sm" data-pgm-scene="refresh">Refresh</button></div><p class="hint">GM only. Map tokens are separate from manual encounters below. Unlinked NPC actors sync HP; artwork-only or custom templates can use local HP. Linked NPCs can use local template HP only; player characters are read-only.</p>';
  h+='<div class="row35"><button class="btn sm" data-pgm-scene="all">Select all NPCs</button><button class="btn sm" data-pgm-scene="none">Clear selection</button><button class="btn sm" data-pgm-scene="same">Select matching artwork</button><button class="btn sm" data-pgm-scene="number-npcs">Number selected NPCs</button><span>'+selected.size+' selected</span></div><div class="row35"><button class="btn sm" data-pgm-scene="srd">Assign SRD monster</button><button class="btn sm" data-pgm-scene="custom">Custom template</button><button class="btn sm" data-pgm-scene="build">Edit selected stats / NPC build</button><select class="in" id="pgmSceneTemplate"><option value="">Saved templates…</option>'+tpls.map(([id,t])=>'<option value="'+esc(id)+'">'+esc(t.name)+' ('+t.max+' HP)</option>').join('')+'</select><button class="btn sm" data-pgm-scene="reuse">Assign saved</button><button class="btn sm" data-pgm-scene="unassign">Remove assignment</button></div><label><input type="checkbox" id="pgmSceneLocal" '+(localMode?'checked':'')+'> Track assigned HP locally instead of Foundry (does not change the actor)</label>';
  h+='<div class="row35"><button class="btn sm" data-pgm-scene="init">Roll selected NPC initiative</button><button class="btn sm" data-pgm-scene="party">Add party to combat</button><button class="btn sm" data-pgm-scene="start">Start Foundry combat</button><button class="btn sm" data-pgm-scene="next">Next Foundry turn</button><span>'+esc(scene.combat?.started?'Round '+scene.combat.round:scene.combat?'Preparing initiative':'No active combat')+'</span></div>';
  h+='<div class="row35"><button class="btn sm" data-pgm-scene="target-damage">Roll targeted damage</button><button class="btn sm" data-pgm-scene="advanced">Advanced combat action</button><label>Resolution mode <select id="pgmCombatMode" class="in">'+[['manual','Manual'],['confirm','Confirmation'],['auto','Automatic (reviewed GM actions only)']].map(([v,n])=>'<option value="'+v+'" '+(combatMode()===v?'selected':'')+'>'+n+'</option>').join('')+'</select></label></div>';
  h+='<div class="row35"><button class="btn sm" data-pgm-scene="group">'+(grouped?'Show initiative order':'Group matching creatures')+'</button><span class="hint">Click a portrait to enlarge it, or use Locate to find its token in Foundry.</span></div>';
  if(recent.length)h+='<details><summary>Recent NPC rolls</summary>'+recent.map(x=>'<p>'+portraitTag({portrait:x.source,name:x.sourceName},32)+' '+esc(x.sourceName)+(x.targetName?' → '+portraitTag({portrait:x.target,name:x.targetName},32)+' '+esc(x.targetName):'')+'<br>'+esc(x.text)+'</p>').join('')+'</details>';
  const sorted=scene.tokens.slice().sort((a,b)=>(b.initiative??-Infinity)-(a.initiative??-Infinity));
  const groups=new Map();for(const t of sorted){const k=grouped?groupKey(t):t.id;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(t);}
  for(const [g,rows] of groups){
    const showGroup=grouped&&rows.length>1;const active=scene.combat?.started&&rows.some(t=>t.id===scene.combat.tokenId);const focused=rows.some(t=>scene.controlledIds?.includes(t.id));
    if(showGroup){h+='<div class="dm-mon"><button class="btn sm" data-pgm-scene="toggle-group" data-group="'+esc(g)+'">'+(collapsed.has(g)&&!active&&!focused?'▸':'▾')+' '+esc(baseName(rows[0]))+' × '+rows.length+'</button> <span class="hint">'+rows.filter(t=>selected.has(t.id)).length+' selected</span>'+(!rows[0].player?'<button class="mini-btn" data-pgm-scene="select-group" data-group="'+esc(g)+'">Select group</button>':'')+'</div>';if(collapsed.has(g)&&!active&&!focused)continue;}
    for(const t of rows){const a=entry(t), p=tpl(t), local=!!a&&a.local&&!t.player; const hp=local?a.hp:t.hp, max=local?p?.max:t.max;const can=local||(!t.player&&!t.linked&&usable(t));const waiting=[...pending.values()].includes(t.id);const pct=Number.isFinite(hp)&&max>0?Math.max(0,Math.min(100,100*hp/max)):0;
    h+='<div class="dm-mon" style="'+(scene.combat?.started&&scene.combat.tokenId===t.id?'border:2px solid var(--gold);':scene.controlledIds?.includes(t.id)?'border:2px solid #6b9bcd;':'')+'"><div class="dm-mon-h"><label><input type="checkbox" data-pgm-token="'+esc(t.id)+'" '+(selected.has(t.id)?'checked':'')+' '+(t.player?'disabled':'')+'></label><span class="dm-init">'+(t.initiative??'—')+'</span><button class="mini-btn" title="View larger portrait" aria-label="View portrait" data-pgm-scene="portrait" data-token="'+esc(t.id)+'">'+portraitTag(t,52)+'</button><div class="dm-mon-n"><b>'+esc((scene.combat?.started&&scene.combat.tokenId===t.id?'▶ TURN · ':'')+(scene.targetIds?.includes(t.id)?'◎ ':'')+display(t))+'</b><small>'+esc([t.hidden?'Hidden · GM only':'',scene.controlledIds?.includes(t.id)?'Selected on map':'',t.player?'Player':local?'Local HP':t.linked?'Linked actor':usable(t)?'Foundry HP':'Needs template',p?'Template: '+p.name:'',t.defeated?'Defeated':''].filter(Boolean).join(' · '))+'</small><button class="mini-btn" data-pgm-scene="locate" data-token="'+esc(t.id)+'">Locate</button>'+(!t.player?'<button class="mini-btn" data-pgm-scene="sheet" data-token="'+esc(t.id)+'">'+(p?.srd&&!a?.sheet?'Monster stats':'Open Sheet')+'</button>':'')+(!t.player?'<button class="mini-btn" data-pgm-scene="edit" data-token="'+esc(t.id)+'">Edit NPC</button><button class="mini-btn" data-pgm-scene="act" data-token="'+esc(t.id)+'">Roll action</button>':'')+(!t.player?'<button class="mini-btn" data-pgm-scene="rename" data-token="'+esc(t.id)+'">Rename map token</button>':'')+'</div><div class="dm-hp"><div class="pm-bar"><i style="width:'+pct+'%"></i><small>'+esc(hp??'—')+' / '+esc(max??'—')+'</small></div><div class="row35"><input class="in sm" type="number" min="1" step="1" placeholder="amt" data-pgm-amount="'+esc(t.id)+'" '+(!can||waiting?'disabled':'')+'><button class="mini-btn" data-pgm-scene="damage" data-token="'+esc(t.id)+'" '+(!can||waiting?'disabled':'')+'>Damage</button><button class="mini-btn" data-pgm-scene="heal" data-token="'+esc(t.id)+'" '+(!can||waiting?'disabled':'')+'>Heal</button></div></div></div><p class="hint">'+esc(['AC '+(p?.ac??t.ac??'—'),...(p?.stats?[p.stats]:[]),...(p?.equipment?.length?['Gear: '+p.equipment.join(', ')]:[]),...(p?.build?.notes?['Notes: '+p.build.notes]:[]),...(t.statuses||[])].join(' · '))+'</p></div>';
  }}return h+'</section>';
}
const original=DM.view;DM.view=(ch,V)=>{const out=original(ch,V);return UI.state.dmSub==='encounter'?out.replace('<section class="s35-card"><div class="sk35-top"><h3>Encounter</h3>',html()+'<section class="s35-card"><div class="sk35-top"><h3>Encounter</h3>'):out;};
// Live scene SRD assignments use the same HD scaler as the manual encounter workspace.
// Keep the original SRD entry untouched. Store a complete, reusable local stat snapshot.
function srdBulkTemplate(e,totalHD,hpOverride){
 const MA=window.MonAdv35;if(!MA?.parse||!MA?.advanceHD)throw Error('Monster advancement engine unavailable.');
 const b=MA.parse(e),m=DM.fromSRD(e),raw=String(totalHD??'').trim();
 if(!raw)throw Error('Enter total Hit Dice.');
 const hd=Number(raw);
 if(!Number.isFinite(hd)||hd<b.hd||hd>999||(!Number.isInteger(hd)&&hd!==b.hd))throw Error('Use the original HD or a whole total from '+Math.ceil(b.hd)+' to 999 (no reduction).');
 const scaled=hd!==b.hd;if(scaled&&!b.validHD)throw Error('Mixed or unsupported HD: keep the original template or use Bulk edit NPCs.');
 const r=scaled?MA.advanceHD(b,hd):{hd:b.hd,die:b.die,hp:m.max,size:b.size,ab:b.ab,ac:m.ac,bab:b.bab,grapple:b.grapple,fort:m.fort,ref:m.ref,will:m.will,init:m.init,attack:b.attack,full:b.full,cr:b.cr,space:b.space,notes:[]};
 const override=String(hpOverride??'').trim(),max=override?Number(override):r.hp;
 if(!Number.isSafeInteger(max)||max<1||max>100000000)throw Error('Maximum HP must be a whole number from 1 to 100,000,000.');
 const name=e.name+(scaled?' ('+hd+' HD)':'');
 const notes=[...(r.notes||[])];
 if(scaled&&(/class|character class/i.test(String(e.stats?.Advancement||''))||/humanoid/i.test(b.type)))notes.push('Custom creature-type HD scaling, not actual class levels. Use Bulk edit NPCs for class/gestalt progression.');
 if(!b.validHD)notes.push('Mixed or unsupported original HD; automatic advancement unavailable. Confirm the original HP manually.');
 // The action dialog uses the existing parser. Only supply usable simple base damage;
 // rider effects, natural attack counts and special attack DCs still require GM review.
 const attacks=[];const seen=new Set();
 for(const a of [...DM.parseAttacks(r.attack),...DM.parseAttacks(r.full)]){
   if(!a.hits.length||!a.dmg)continue;
   let base;try{base=formula(a.dmg);}catch{continue;}
   const crit=window.FX35?.parseCrit?.(a.crit||'20/x2')||{lo:20,mult:2};
   const k=JSON.stringify([a.name,a.hits,base,crit.lo,crit.mult]);if(seen.has(k))continue;seen.add(k);
   attacks.push({name:a.name+(a.hits.length>1?' (iterative)':''),bonuses:a.hits,base,extra:'0',lo:crit.lo,mult:crit.mult,notes:a.extra||''});
 }
 const cr=scaled?MA.crText(r.cr):m.cr;
 return {name,max,ac:r.ac,srd:e.id,hd:b.validHD?hd:null,baseHD:b.validHD?b.hd:null,advancedHD:scaled,localHP:!!override,init:r.init,cr,size:r.size,summary:{max,ac:r.ac,bab:r.bab,fort:r.fort,ref:r.ref,will:r.will,init:r.init},stats:[b.validHD?hd+' HD (d'+r.die+')':'Original HD: '+(e.stats?.['Hit Dice']||'unknown'),'BAB '+r.bab,'Fort '+r.fort,'Ref '+r.ref,'Will '+r.will,'CR '+cr,r.size].join(' · '),attacks,advancement:{...r,notes},sa:m.sa,sq:m.sq};
}
DM.srdBulkTemplate=srdBulkTemplate;
function openSrdAssignment(e,ids,oldScene,oldSession,useLocal){
 const MA=window.MonAdv35;if(!MA?.parse)throw Error('Monster advancement engine unavailable.');const b=MA.parse(e);
 const maxPolicy=settings().dmState?.house?.maxHp!==false;
 const field=(id,label,value,placeholder='')=>'<label class="fld"><span>'+esc(label)+'</span><input class="in" id="'+id+'" value="'+esc(value)+'" placeholder="'+esc(placeholder)+'"></label>';
 UI.modal({title:'Assign '+e.name+' to '+ids.length+' NPC(s)',body:'<p class="hint">Original Hit Dice: '+esc(e.stats?.['Hit Dice']||'Unknown')+'. Enter the desired total (e.g. a 1 HD goblin + 2 extra HD = 3 total). '+(maxPolicy?'Maximum HP house rule is on.':'Average HP house rule is on.')+' Each selected NPC starts with its own HP pool. Advanced templates use local Pocket HP; the Foundry actor is not rewritten.</p>'+field('pgmSrdHD','Total Hit Dice',b.hd)+field('pgmSrdHP','Maximum HP override (optional)','','Use calculated HP')+'<p id="pgmSrdPreview" class="hint" role="status"></p><p id="pgmSrdNotes" class="hint"></p><p class="hint">This advances creature-type HD only; no classes are required. Edit selected stats to change the monster later. Review feats, skills, special attacks, attack counts, damage multipliers and save DCs manually.</p>',footer:'<button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="pgmSrdApply">Assign to '+ids.length+' NPC(s)</button>',onMount:m=>{
 const get=id=>m.querySelector('#'+id),hd=get('pgmSrdHD'),hp=get('pgmSrdHP'),preview=get('pgmSrdPreview'),notes=get('pgmSrdNotes'),apply=get('pgmSrdApply');
 if(!b.validHD)hd.disabled=true;
 function read(){return srdBulkTemplate(e,hd.value,hp.value);}
 function refresh(){try{const p=read(),r=p.advancement;preview.textContent=(p.hd==null?'Original HD':p.hd+' HD (+'+(p.hd-p.baseHD)+' added)')+' · '+p.max+' HP · AC '+p.ac+' · BAB '+p.summary.bab+' · Fort '+p.summary.fort+' · Ref '+p.summary.ref+' · Will '+p.summary.will+' · Init '+p.init+' · CR '+p.cr+' · '+p.size;notes.textContent=[r.attack?'Attack: '+r.attack:'',r.full?'Full attack: '+r.full:'',...r.notes].filter(Boolean).join(' | ');apply.disabled=false;}catch(err){preview.textContent=err.message;notes.textContent='';apply.disabled=true;}}
 hd.addEventListener('input',refresh);hp.addEventListener('input',refresh);refresh();
 apply.onclick=()=>{try{const p=read();if(!sameScene(oldScene,oldSession))throw Error('Scene changed; assignment cancelled.');if(ids.some(id=>token(id)&&entry(token(id))?.sheet))throw Error('Existing NPC sheets are protected. Remove assignment first if you intend to replace a sheet.');if(!ids.some(id=>token(id)&&!token(id).player))throw Error('No selected NPCs remain.');assignment(p,ids,oldScene,oldSession,useLocal);UI.closeModal();}catch(err){UI.toast({text:'SRD assignment not applied',sub:err.message,kind:'warn'});}};
 }});
}
function assignment(p, ids, oldScene, oldSession, useLocal, existingId){
  if(!live()||session!==oldSession||scene?.world!==oldScene.world||scene?.sceneId!==oldScene.sceneId)return UI.toast({text:'Scene changed; assignment cancelled',kind:'warn'});
  const s=storage(), id=existingId||window.Engine.uid('pgmt'); if(!existingId)s.templates[id]=p;
  for(const tid of ids){const t=token(tid);if(!t||t.player||entry(t)?.sheet)continue;s.tokens[key(t)]={template:id,hp:p.max,local:!!p.build||!!p.advancedHD||!!p.localHP||useLocal||t.linked||!usable(t)};}
  persist();redraw();
}
document.addEventListener('change',e=>{const id=e.target.dataset?.pgmToken;if(id){if(e.target.checked)selected.add(id);else selected.delete(id);redraw();}else if(e.target.id==='pgmSceneLocal')localMode=e.target.checked;else if(e.target.id==='pgmCombatMode'&&['manual','confirm','auto'].includes(e.target.value)){settings().pgmCombatMode=e.target.value;PG.settings.set({pgmCombatMode:e.target.value}).catch(e=>UI.toast({text:'Mode not saved',sub:String(e),kind:'warn'}));}});
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-pgm-scene]');if(!el||el.disabled||!live())return;const action=el.dataset.pgmScene;
 if(action==='refresh'){request();return;}if(!scene)return;
 if(action==='target-damage'){try{await rollSelectedEffect();}catch(err){UI.toast({text:'Targeted roll unavailable',sub:err.message,kind:'warn'});}return;}
 if(action==='advanced'){openAdvanced().catch(e=>UI.toast({text:'Advanced action unavailable',sub:e.message,kind:'warn'}));return;}
 if(action==='group'){grouped=!grouped;redraw();return;}
 if(action==='toggle-group'){const g=el.dataset.group;if(collapsed.has(g))collapsed.delete(g);else collapsed.add(g);redraw();return;}
 if(action==='select-group'){for(const t of scene.tokens)if(!t.player&&groupKey(t)===el.dataset.group)selected.add(t.id);redraw();return;}
 if(action==='portrait'){const t=token(el.dataset.token);if(t)viewPortrait(t);return;}
 if(action==='locate'||action==='rename'){
   const old=scene,ss=session,t=token(el.dataset.token);if(!t)return;
   try{if(action==='locate')await sendCmd('pgm-scene-combat',{cmd:'locate',tokenId:t.id},old,ss);
   else {if(t.player)return;const name=await UI.prompt('Rename Foundry token','Only this map token will be renamed. Its saved sheet and actor remain unchanged.',t.name||baseName(t));if(name==null)return;const n=String(name).trim();if(!n||n.length>120)throw Error('Name must be 1–120 characters.');await sendCmd('pgm-scene-combat',{cmd:'rename',tokenId:t.id,name:n,expectedName:t.name},old,ss);}
   }catch(e){UI.toast({text:'Map action not completed',sub:e.message,kind:'warn'});}return;
 }
 if(action==='number-npcs'){
   const old=scene,ss=session,rows=old.tokens.filter(t=>selected.has(t.id)&&!t.player);if(!rows.length)return UI.toast({text:'Select NPC tokens first',kind:'warn'});
   const name=await UI.prompt('Number selected NPCs','Enter a base map name, e.g. Goblin Archer. Existing unselected names are preserved. Selected NPCs keep their IDs, stats and HP.',String(rows[0].name||'NPC').replace(/ [1-9]\d*$/,''));if(name==null)return;
   try{await sendCmd('pgm-scene-combat',{cmd:'number-npcs',name:String(name).trim(),entries:rows.map(t=>({id:t.id,expectedName:t.name}))},old,ss);UI.toast({text:'NPC map names updated',kind:'gold'});}catch(err){UI.toast({text:'Could not number NPCs',sub:err.message,kind:'warn'});}return;
 }
 if(action==='all'){selected=new Set(scene.tokens.filter(t=>!t.player).map(t=>t.id));redraw();return;}
 if(action==='none'){selected.clear();redraw();return;}
 if(action==='same'){const art=new Set(scene.tokens.filter(t=>selected.has(t.id)&&t.art).map(t=>t.art));for(const t of scene.tokens)if(!t.player&&art.has(t.art))selected.add(t.id);redraw();return;}
 if(action==='damage'||action==='heal'){
   const t=token(el.dataset.token);if(!t||t.player)return;const inp=[...document.querySelectorAll('[data-pgm-amount]')].find(x=>x.dataset.pgmAmount===t.id);const n=Number(inp?.value);if(!Number.isSafeInteger(n)||n<=0||n>100000000)return UI.toast({text:'Enter a positive whole number',kind:'warn'});const delta=action==='heal'?n:-n;
   const a=entry(t),p=tpl(t);if(a&&p&&a.local){setLocalHP(t,Math.min(p.max,a.hp+delta));return;}if(t.linked||!usable(t)||[...pending.values()].includes(t.id))return;
   const requestId=String(Date.now())+'-'+(++serial);pending.set(requestId,t.id);redraw();const msg={type:'pgm-scene-hp',session,world:scene.world,sceneId:scene.sceneId,tokenId:t.id,expected:t.hp,delta,requestId};
   try{if(!await B.send(msg))throw Error('No GM connector');}catch(err){pending.delete(requestId);UI.toast({text:'HP command not delivered',sub:String(err),kind:'warn'});redraw();return;}
   setTimeout(()=>{if(pending.delete(requestId)){UI.toast({text:'No HP confirmation; refresh before retrying',kind:'warn'});request();redraw();}},8000);return;
 }
 if(action==='sheet'){try{await openSheet(el.dataset.token);}catch(e){UI.toast({text:'Could not open NPC sheet',sub:e.message,kind:'warn'});}return;}
 if(action==='act'){try{await openAction(el.dataset.token);}catch(e){UI.toast({text:'Cannot open NPC action',sub:e.message,kind:'warn'});}return;}
 if(['init','party','start','next'].includes(action)){if(combatBusy)return;combatBusy=true;try{if(action==='init'||action==='party')await initiative(action==='party'?scene.tokens.filter(t=>t.player).map(t=>t.id):[...selected],action==='party');else {const c=scene.combat;if(!c)throw Error('Add combatants first.');await sendCmd('pgm-scene-combat',{cmd:action,combatId:c.id,round:c.round,turn:c.turn});}}catch(e){UI.toast({text:'Combat command not completed',sub:e.message,kind:'warn'});}finally{combatBusy=false;redraw();}return;}
 if(action==='edit'){const t=token(el.dataset.token);if(t&&!t.player)await openNpcEditor([t.id],scene,session);return;}
 if(!selected.size)return UI.toast({text:'Select at least one NPC token first',kind:'warn'});
 const ids=[...selected], oldScene=scene, oldSession=session, useLocal=localMode;
 if(['reuse','srd','custom'].includes(action)&&ids.some(id=>token(id)&&entry(token(id))?.sheet))return UI.toast({text:'Existing NPC sheets are protected',sub:'Remove assignment first if you intend to replace a sheet.',kind:'warn'});
 if(action==='build'){await openNpcEditor(ids,oldScene,oldSession);return;}
 if(action==='unassign'){if(ids.some(id=>token(id)&&entry(token(id))?.sheet)&&!await UI.confirm('Remove NPC sheets?', 'This removes the selected token-specific sheets and their local edits. Original player saves are unchanged.','Remove',true))return;if(!sameScene(oldScene,oldSession))return;for(const id of ids){const t=token(id);if(t)delete storage().tokens[key(t)];}persist();redraw();return;}
 if(action==='reuse'){const id=document.getElementById('pgmSceneTemplate')?.value,p=storage().templates[id];if(p)assignment(p,ids,oldScene,oldSession,useLocal,id);else UI.toast({text:'Choose a saved template',kind:'warn'});return;}
 let p;
 if(action==='srd'){
   try{const e=await window.Sheet35.pickFromSRD('monsters','Assign a creature template',{});if(!e||!sameScene(oldScene,oldSession))return;openSrdAssignment(e,ids,oldScene,oldSession,useLocal);}catch(err){UI.toast({text:'SRD assignment unavailable',sub:err.message,kind:'warn'});}return;
 }else if(action==='custom'){
   const name=await UI.prompt('Creature template name','Example: Bandit Fighter // Rogue','');if(!name)return;const input=await UI.prompt('Maximum HP','Use your campaign’s maximum HP, including gestalt levels.','');if(input==null||!String(input).trim())return;const hp=Number(input);if(!Number.isSafeInteger(hp)||hp<1)return UI.toast({text:'Maximum HP must be a positive whole number',kind:'warn'});
   const ac=await UI.prompt('Armor Class','Optional: leave blank if unknown.','');if(ac==null)return;const value=String(ac).trim()?Number(ac):null;if(value!==null&&!Number.isSafeInteger(value))return; p={name:String(name),max:hp,ac:value};
 }else return;
 if(p)assignment(p,ids,oldScene,oldSession,useLocal);
});
})();

/* 0.3.32 Campaign calendar: explicit participants, one water charge/day, persistent replay cursor. */
(function(root){'use strict';
const C=root.Calendar32={}, E=root.Engine, UI=root.UI, PG=root.PG, esc=UI.esc;
const A=()=>root.App,F=()=>root.Foundry, DM=()=>root.DM35, clone=x=>JSON.parse(JSON.stringify(x));
const int=(x,min,max)=>{const n=Number(x);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('Expected a whole number '+min+'–'+max);return n;};
const label=(x,max=80)=>{const s=String(x||'').trim();if(!s||s.length>max)throw Error('Enter a name (1–'+max+' characters).');return s;};
const uid=()=>E.uid('cal');
const phases=['New moon','Waxing crescent','First quarter','Waxing gibbous','Full moon','Waning gibbous','Last quarter','Waning crescent'];
const icons=['🌑','🌒','🌓','🌔','🌕','🌖','🌗','🌘'];
const fresh=()=>({id:uid(),name:'Campaign calendar',year:1,month:0,day:1,minute:480,elapsed:0,weekdayOffset:0,months:Array.from({length:12},(_,i)=>({name:'Month '+(i+1),days:30})),weekdays:['Day 1','Day 2','Day 3','Day 4','Day 5','Day 6','Day 7'],moons:[{name:'Beastfolk Moon',cycle:28,offset:0,color:'#b3b9d0'},{name:'Monster Moon',cycle:40,offset:0,color:'#b85e62'},{name:'Normal Moon',cycle:30,offset:0,color:'#d8dce8'}],members:{},local:{},supplies:{rations:0,water:0},events:[],log:[],rev:0});
C.state=()=>{const s=DM().state();return s.calendar32||(s.calendar32=fresh());};
C.phase=(moon,elapsed)=>Math.floor((((elapsed+moon.offset)%moon.cycle+moon.cycle)%moon.cycle)/moon.cycle*8);
C.move=(c,minutes)=>{int(minutes,1,525600);const days=Math.floor((c.minute+minutes)/1440);c.minute=(c.minute+minutes)%1440;for(let i=0;i<days;i++){c.elapsed++;if(++c.day>c.months[c.month].days){c.day=1;if(++c.month>=c.months.length){c.month=0;c.year++;}}}return days;};
const date=c=>c.day+' '+c.months[c.month].name+', Year '+c.year;
const time=c=>String(Math.floor(c.minute/60)).padStart(2,'0')+':'+String(c.minute%60).padStart(2,'0');
const available=i=>!i.dropped&&!i.stored&&Number(i.qty??1)>0;
const rationCount=i=>i.charges&&Number.isFinite(Number(i.charges.cur))&&!/waterskin/i.test(i.name||'')?Math.max(0,Math.floor(Number(i.charges.cur))):Math.max(0,Math.floor(Number(i.qty??1)||0));
const name=i=>String(i.name||'').trim().toLowerCase();
const ration=i=>available(i)&&(/^(trail[- ]?)?rations?(\b|\s|\()/i.test(name(i))||/^rations?-trail/.test(i.srdId||''));
const infinite=i=>available(i)&&/waterskin/.test(name(i))&&/infinite|endless|everfull|unlimited/.test(name(i));
const skin=i=>available(i)&&/waterskin/.test(name(i))&&!infinite(i);
// Stack of waterskins: charges.cur is the CURRENT partially used skin; split stacks at first use.
C.normalizeWater=(items)=>{if(items.filter(skin).reduce((n,i)=>n+Math.max(1,Math.floor(Number(i.qty??1)||1)),0)>10000)throw Error("Too many waterskins to split safely; reduce stack sizes before advancing.");for(const i of [...items])if(skin(i)){const qty=Math.max(1,Math.floor(Number(i.qty??1)||1));if(qty>1){i.qty=1;for(let j=1;j<qty;j++){const x=clone(i);x.id=E.uid('i');x.charges={max:4,cur:4};items.push(x);}}i.charges={max:4,cur:i.charges&&Number.isFinite(Number(i.charges.cur))?Math.max(0,Math.min(4,Math.floor(Number(i.charges.cur)))):4};}};
C.consume=(ch,days,shared=null)=>{int(days,0,3650);const items=ch.d35?.gear?.items;if(!Array.isArray(items))return {food:0,water:0,missingFood:0,missingWater:0,skipped:true};
const opt=ch.pgmSupplies32||{}, foodNeed=opt.noFood?0:Math.max(0,Math.min(100,Number.isSafeInteger(opt.food)?opt.food:1)),waterNeed=opt.noWater?0:Math.max(0,Math.min(100,Number.isSafeInteger(opt.water)?opt.water:1));
const r={food:0,water:0,missingFood:0,missingWater:0,sharedFood:0,sharedWater:0};if(!days)return r;
C.normalizeWater(items);let f=days*foodNeed,w=days*waterNeed;
for(const i of items.filter(ration)){const n=Math.min(f,rationCount(i));if(i.charges&&Number.isFinite(Number(i.charges.cur)))i.charges.cur=Number(i.charges.cur)-n;else i.qty=Number(i.qty??1)-n;f-=n;r.food+=n;if(!f)break;}
if(items.some(infinite)){r.water=w;w=0;}else for(const i of items.filter(skin)){const n=Math.min(w,i.charges.cur);i.charges.cur-=n;w-=n;r.water+=n;if(!w)break;}
if(shared){const a=Math.min(f,Math.max(0,shared.rations||0)),b=Math.min(w,Math.max(0,shared.water||0));shared.rations-=a;shared.water-=b;f-=a;w-=b;r.sharedFood=a;r.sharedWater=b;}
r.missingFood=f;r.missingWater=w;return r;};
C.applyDays=(ch,id,count,shared=null)=>{if(!ch?.d35||ch.pgmSceneKey||ch.sample||!Number.isSafeInteger(count)||count<0)return null;
const mark=ch.pgmCalendar32||(ch.pgmCalendar32={});const prior=Number(mark[id]||0);if(count<=prior)return null;const days=count-prior;if(days>3650)throw Error('Calendar catch-up exceeds 3650 days; ask the DM to reconcile.');
const r=C.consume(ch,days,shared);const V=E.compute(ch);for(const p of ch.pools||[]){const v=String(p.refresh?.dawn??'');if(p.kind!=='health'&&!p.progression&&!p.nonSpendable&&/^\d+$/.test(v)&&V.pools[p.id]){p.cur=Math.min(V.pools[p.id].max,Number(p.cur||0)+Number(v)*days);}}
mark[id]=count;ch.touched=true;E.log(ch,'Calendar: '+days+' day(s); food '+r.food+'; water '+r.water+'; shortages '+r.missingFood+' food / '+r.missingWater+' water.','info');return {...r,days};};
const summary=r=>r?`${r.days} day(s): ${r.food} food, ${r.water} water${r.sharedFood||r.sharedWater?' + wagon '+r.sharedFood+' food / '+r.sharedWater+' water':''}${r.missingFood||r.missingWater?' · SHORT '+r.missingFood+' food / '+r.missingWater+' water':''}`:'Already applied';
// Foundry stores public calendar data and per-user day counters. Do not include local sheets, private notes, or backups.
C.public=c=>({id:c.id,name:c.name,year:c.year,month:c.month,day:c.day,minute:c.minute,elapsed:c.elapsed,weekdayOffset:c.weekdayOffset,months:c.months,weekdays:c.weekdays,moons:c.moons,members:c.members,rev:c.rev});
C.remote=null;C.receive=(m)=>{if(F()?.status?.isGM)return;C.remote=m;C.applyRemote();if(A()?.ch)A().render();};
C.applyRemote=()=>{const m=C.remote,app=A();if(!m?.calendar||!m.member||!F()?.connected||F().status.isGM||!app?.ch||app.ch.pgmSceneKey||app.ch.pgmCompanionOwner)return;
const ch=app.ch, key=m.calendar.id;if(F().canSync34&&!F().canSync34(ch))return;if(ch.name!==m.member.name||app.allChars().filter(x=>x.name===m.member.name&&!x.pgmCompanionOwner&&!x.sample).length!==1)return;
try{const prior=Number(ch.pgmCalendar32?.[key]||0);if(m.member.days<=prior)return;const staged=clone(ch),r=C.applyDays(staged,key,m.member.days);if(!r)return;app.clearUndo?.();app.edit(c=>{Object.assign(c,staged);if(r)UI.toast({text:'Campaign calendar advanced',sub:summary(r),kind:r.missingFood||r.missingWater?'warn':'gold'});},{undo:false});}catch(e){UI.toast({text:'Calendar delivery needs review',sub:e.message,kind:'warn'});}};
const save=async c=>{DM().state().calendar32=c;await PG.settings.set({dmState:DM().state()});};
let busy=false;
C.publish=async c=>{if(!F().connected)return {ok:true,offline:true};if(!F().status.isGM)return {ok:false,error:'GM required'};return F().admin({type:'pgm-calendar32',calendar:C.public(c)});};
const participants=c=>A().allChars().filter(x=>!x.sample&&!x.pgmSceneKey&&c.local[x.id]);
async function advance(minutes){if(busy||!F().dmAllowed())return;busy=true;const c=C.state(),next=clone(c);try{const days=C.move(next,minutes);next.rev=(c.rev||0)+1;const chars=participants(c), before=chars.map(ch=>({id:ch.id,snapshot:clone(ch)}));
if(days&&F().connected&&!F().status.isGM)throw Error('Only the DM can advance the calendar.');
if(days){for(const u of Object.values(next.members))u.days+=days;for(const ch of chars)next.local[ch.id].days+=days;}
if(!await UI.confirm('Advance campaign time?',date(c)+' '+time(c)+' → '+date(next)+' '+time(next)+(days?' · '+days+' ration(s) and water charge(s) per registered participant (unless exempt). This is not a full rest.':' · no daily consumption.'),'Advance',false))return;
// Save an undo record before committing. On connected games remote replay is monotonic and cannot be undone automatically.
const old=clone(c);delete old.undo;next.undo={calendar:old,local:[],remote:!!F().connected};
const staged=[];for(const original of chars){if(!days)continue;const ch=clone(original);const r=C.applyDays(ch,next.id,next.local[ch.id].days,next.supplies);if(r)staged.push({original,ch,r});}for(const {original,ch,r} of staged){Object.assign(original,ch);A().saveChar(original);next.undo.local.push({id:ch.id,before:before.find(x=>x.id===ch.id).snapshot,after:JSON.stringify(original)});next.log.push({at:date(next),text:ch.name+' — '+summary(r)});}
if(days)next.log.push({at:date(next),text:days+' day(s) advanced; '+Object.keys(next.members).length+' linked player(s) enrolled.'});
next.log=next.log.slice(-100);A().clearUndo?.();await save(next);const pub=await C.publish(next);if(!pub.ok)UI.toast({text:'Calendar saved locally; Foundry delivery not confirmed',sub:pub.error+' — use Publish / retry, not Next Day.',kind:'warn',sticky:true});A().render();
}catch(e){UI.toast({text:'Calendar advance not completed',sub:e.message,kind:'bad'});}finally{busy=false;}}
async function undo(){if(busy)return;const c=C.state(),u=c.undo;if(!u)return;if(u.remote||F().connected)return UI.toast({text:'Automatic undo unavailable after network publication',sub:'Adjust the calendar and reconcile player supplies manually to avoid duplicate refunds.',kind:'warn'});for(const r of u.local){const ch=A().allChars().find(x=>x.id===r.id);if(!ch||JSON.stringify(ch)!==r.after)return UI.toast({text:'Character changed since day advancement',sub:'Use backup/manual reconciliation instead.',kind:'warn'});}if(!await UI.confirm('Undo last advancement?','Restores local character snapshots and previous calendar date.','Undo',false))return;for(const r of u.local){const ch=A().allChars().find(x=>x.id===r.id);for(const k of Object.keys(ch))delete ch[k];Object.assign(ch,clone(r.before));A().saveChar(ch);}A().clearUndo?.();await save(u.calendar);A().render();}
C.settings=()=>{const c=C.state();const body='<p class="hint">Defaults are placeholders. Name and size each month, weekday and moon. Cycle offsets are days from new moon; the absolute elapsed day is preserved.</p><label class="fld">Calendar name<input class="in" id="calName" value="'+esc(c.name)+'"></label><div class="grid3"><label class="fld">Year<input class="in" id="calYear" type="number" value="'+c.year+'"></label><label class="fld">Month (1-based)<input class="in" id="calMonth" type="number" value="'+(c.month+1)+'"></label><label class="fld">Day<input class="in" id="calDate" type="number" value="'+c.day+'"></label></div><label class="fld">Months — one Name | Days per line<textarea class="in" id="calMonths" rows="6">'+esc(c.months.map(x=>x.name+' | '+x.days).join('\n'))+'</textarea></label><label class="fld">Weekday names — one per line<textarea class="in" id="calWeek" rows="4">'+esc(c.weekdays.join('\n'))+'</textarea></label><label class="fld">Moons — Name | Cycle days | Offset days | Color (#rrggbb)<textarea class="in" id="calMoons" rows="4">'+esc(c.moons.map(x=>[x.name,x.cycle,x.offset,x.color].join(' | ')).join('\n'))+'</textarea></label><p id="calErr" class="hint"></p>';
UI.modal({title:'Calendar settings',body,footer:'<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="calSave">Save</button>',onMount:m=>{m.querySelector('#calSave').onclick=async()=>{try{const x=clone(c),v=id=>m.querySelector('#'+id).value,lines=id=>v(id).split('\n').map(z=>z.trim()).filter(Boolean);x.name=label(v('calName'));x.months=lines('calMonths').map(l=>{const [n,d]=l.split('|');return {name:label(n),days:int(d,1,400)};});x.weekdays=lines('calWeek').map(l=>label(l,30));x.moons=lines('calMoons').map(l=>{const [n,d,o,col]=l.split('|').map(t=>t.trim());return {name:label(n),cycle:int(d,1,10000),offset:int(o||0,-1000000,1000000),color:/^#[a-f0-9]{6}$/i.test(col||'')?col:'#cccccc'};});if(!x.months.length||x.months.length>48||!x.weekdays.length||x.weekdays.length>20||x.moons.length>20)throw Error('Use 1–48 months, 1–20 weekdays and up to 20 moons.');x.year=int(v('calYear'),-1000000,1000000);x.month=int(v('calMonth'),1,x.months.length)-1;x.day=int(v('calDate'),1,x.months[x.month].days);x.rev++;delete x.undo;await save(x);UI.closeModal();A().render();}catch(e){m.querySelector('#calErr').textContent=e.message;}};}});};
C.view=()=>{const c=C.state(), ps=(F().party||[]).filter(p=>!p.isGM),locals=A().allChars().filter(x=>x.d35&&!x.pgmSceneKey&&!x.sample);const first=((c.elapsed-(c.day-1)+c.weekdayOffset)%c.weekdays.length+c.weekdays.length)%c.weekdays.length;
const grid='<div style="display:grid;grid-template-columns:repeat('+c.weekdays.length+',minmax(0,1fr));gap:4px">'+c.weekdays.map(w=>'<div class="hint" style="text-align:center">'+esc(w)+'</div>').join('')+Array.from({length:first},()=>'<div></div>').join('')+Array.from({length:c.months[c.month].days},(_,i)=>{const d=i+1;return '<div class="'+(d===c.day?'s35-card':'')+'" style="min-height:35px;text-align:center;padding:4px;'+(d===c.day?'border:1px solid currentColor':'')+'">'+d+'<br><small>'+c.moons.map(m=>icons[C.phase(m,c.elapsed+d-c.day)]).join('')+'</small></div>';}).join('')+'</div>';
return '<section class="s35-card"><h3>'+esc(c.name)+'</h3><h2>'+esc(date(c))+' · '+time(c)+'</h2><div class="row35" style="flex-wrap:wrap"><button class="btn primary" data-cal32="day">Next Day</button><button class="btn sm" data-cal32="hour">+1 hour</button><button class="btn sm" data-cal32="minute">Advance time…</button><button class="btn sm" data-cal32="settings">Settings</button><button class="btn sm" data-cal32="publish">Publish / retry</button><button class="btn sm" data-cal32="undo" '+(!c.undo||c.undo.remote?'disabled':'')+'>Undo local advance</button></div><p class="hint">Only registered participants consume food/water. Calendar advancement does not perform a rest. Enrolled offline players catch up when they reconnect with the matching sheet.</p>'+grid+'</section><section class="s35-card"><h3>Lunar phases</h3>'+c.moons.map(m=>'<p><span style="color:'+esc(m.color)+'">'+icons[C.phase(m,c.elapsed)]+' '+esc(m.name)+'</span> — '+phases[C.phase(m,c.elapsed)]+' ('+m.cycle+' day cycle)</p>').join('')+'</section><section class="s35-card"><h3>Participants — linked players</h3>'+ps.map(p=>'<label class="check"><input type="checkbox" data-caluser="'+esc(p.userId)+'" '+(c.members[p.userId]?'checked':'')+' '+(!p.app||!p.name?'disabled':'')+'> '+esc(p.name||p.user)+' '+(p.active?'':'(offline)')+(c.members[p.userId]?' · enrolled as '+esc(c.members[p.userId].name):'')+'</label><br>').join('')+Object.entries(c.members).filter(([id])=>!ps.some(p=>p.userId===id)).map(([id,p])=>'<label class="check"><input type="checkbox" data-caluser="'+esc(id)+'" checked> '+esc(p.name)+' (not connected)</label><br>').join('')+'<h3>Local characters and companions</h3>'+locals.map(ch=>'<label class="check"><input type="checkbox" data-callocal="'+esc(ch.id)+'" '+(c.local[ch.id]?'checked':'')+'> '+esc(ch.name)+'</label><br>').join('')+'<p class="hint">Register each character only once (local OR remote). Only local characters can use automatic wagon fallback.</p><h3>Shared wagon supplies</h3><p>Rations '+c.supplies.rations+' · Water charges '+c.supplies.water+'</p><button class="btn sm" data-cal32="wagon">Edit supplies</button></section><section class="s35-card"><h3>Calendar reminders (DM only)</h3>'+c.events.map((x,i)=>'<p>'+esc(x.name)+' · elapsed day '+x.due+(x.due<=c.elapsed?' — DUE':'')+' <button class="mini-btn" data-cal32="event-rm" data-i="'+i+'">Remove</button></p>').join('')+'<button class="btn sm" data-cal32="event">Add reminder</button></section><section class="s35-card"><h3>Daily log</h3>'+c.log.slice(-20).reverse().map(x=>'<p><small>'+esc(x.at)+'</small> '+esc(x.text)+'</p>').join('')+'<button class="btn sm" data-cal32="backup">Export calendar + enrolled local sheets</button></section>';};
C.sheetView=ch=>{const c=F()?.status?.isGM||!F()?.connected?DM()?.state()?.calendar32:C.remote?.calendar;const x=ch.pgmSupplies32||{},items=ch.d35?.gear?.items||[],food=items.filter(ration).reduce((n,i)=>n+rationCount(i),0),water=items.filter(skin).reduce((n,i)=>n+(i.charges?.cur??4)+4*Math.max(0,Number(i.qty??1)-1),0);return '<section class="s35-card"><h3>Campaign supplies</h3>'+(c?'<p>'+esc(date(c))+' · '+time(c)+'</p>':'')+'<p>Rations: '+food+' · Water: '+(items.some(infinite)?'Unlimited':water+' charges')+'</p><button class="btn sm" data-cal32="refill">Refill waterskins</button> <button class="btn sm" data-cal32="needs">Daily needs…</button><p class="hint">One ration and one water charge daily by default. Refill only at a valid source. '+(x.noFood?'Food exempt. ':'')+(x.noWater?'Water exempt.':'')+'</p></section>';};
const notify=e=>UI.toast({text:'Calendar',sub:String(e.message||e),kind:'warn'});
document.addEventListener('click',async e=>{const b=e.target.closest?.('[data-cal32]');if(!b||!A()?.ch)return;const k=b.dataset.cal32;try{if(k==='refill'){if(await UI.confirm('Refill waterskins?','Confirm access to a water source.','Refill',false))A().edit(ch=>{const items=ch.d35.gear.items;C.normalizeWater(items);for(const i of items.filter(skin))i.charges.cur=4;});return;}if(k==='needs'){const ch=A().ch,x=ch.pgmSupplies32||{},r=await UI.prompt('Daily rations','0 exempts food; otherwise enter rations per day (DM agreement).',String(x.noFood?0:x.food??1));if(r==null)return;const w=await UI.prompt('Daily water charges','0 exempts water; otherwise enter charges per day.',String(x.noWater?0:x.water??1));if(w==null)return;const food=int(r,0,100),water=int(w,0,100);A().edit(c=>c.pgmSupplies32={food,water,noFood:food===0,noWater:water===0});return;}if(!F().dmAllowed()||UI.state.tab!=='dm')return;const c=C.state();if(k==='day')return advance(1440);if(k==='hour')return advance(60);if(k==='minute'){const x=await UI.prompt('Advance time','Minutes (1–525600); crossing midnight consumes daily supplies.','60');if(x!=null)return advance(int(x,1,525600));}if(k==='undo')return undo();if(k==='settings')return C.settings();if(k==='publish'){if(F().connected&&c.undo){c.undo.remote=true;await save(c);}const p=await C.publish(c);UI.toast({text:p.ok?'Calendar '+(p.offline?'saved locally':'published'):'Publish failed',sub:p.error||'',kind:p.ok?'gold':'warn'});return;}if(k==='wagon'){const r=await UI.prompt('Shared wagon rations','Total units',String(c.supplies.rations));if(r==null)return;const w=await UI.prompt('Shared water','Total quarter-waterskin charges',String(c.supplies.water));if(w==null)return;c.supplies={rations:int(r,0,1000000),water:int(w,0,1000000)};delete c.undo;}if(k==='event'){const n=await UI.prompt('Reminder','Name','');if(n==null)return;const d=await UI.prompt('Days until due','0 = today','1');if(d==null)return;c.events.push({name:label(n,150),due:c.elapsed+int(d,0,1000000)});delete c.undo;}if(k==='event-rm'){c.events.splice(Number(b.dataset.i),1);delete c.undo;}if(k==='backup'){await PG.files.saveText({name:'Pocket-GM-Calendar-Backup.json',kind:'json',text:JSON.stringify({calendar:c,characters:participants(c)},null,2)});return;}await save(c);A().render();}catch(err){notify(err);}});
document.addEventListener('change',async e=>{const t=e.target;if(!t?.dataset||(!t.dataset.caluser&&!t.dataset.callocal)||!F().dmAllowed()||UI.state.tab!=='dm')return;try{const c=C.state();if(t.dataset.caluser){const id=t.dataset.caluser,p=F().party.find(x=>x.userId===id);if(t.checked&&p?.app){if(!c.members[id])c.members[id]={name:p.name,days:0};}else if(!t.checked){if(!await UI.confirm('Remove participant?','Past consumption will not be refunded. Re-enrollment in this calendar requires manual counter reconciliation.','Remove',true)){A().render();return;}const prev=c.members[id];if(prev){c.retired=c.retired||{};c.retired[id]=prev;}delete c.members[id];}if(t.checked&&c.retired?.[id]){c.members[id]=c.retired[id];delete c.retired[id];}}else{const id=t.dataset.callocal;if(t.checked){const ch=A().allChars().find(x=>x.id===id);if(ch)c.local[id]={days:Number(ch.pgmCalendar32?.[c.id]||0)};}else delete c.local[id];}delete c.undo;c.rev++;await save(c);A().render();}catch(err){notify(err);}});
})(window);

/* 0.3.32 condition removal and DM requests. No death/resurrection through request path. */
(function(root){'use strict';
const E=root.Engine,UI=root.UI,PG=root.PG,F=()=>root.Foundry,A=()=>root.App,DM=()=>root.DM35,esc=UI.esc;
const Q=root.Condition32={};
Q.clear=(ch,id,ev=[])=>{const f=ch.features.find(x=>x.id==='sys_cond_'+id&&x.origin?.type==='condition');if(!f||!f.on||id==='fatal_exhaustion'||id==='dead')return false;const R=root.CampaignRules35;if(R?.enabled(ch)&&R.idStage(f.id)>0){if(R.dead(ch))return false;return R.set(ch,0,ev);}ch.combat.pgmConditionClear32=[...new Set([...(ch.combat.pgmConditionClear32||[]),id])];E.deactivate(ch,f.id,ev,'condition removed');return true;};
Q.request=async(id)=>{const ch=A()?.ch,f=ch?.features.find(x=>x.id==='sys_cond_'+id&&x.on);if(!ch||!f||ch.pgmCompanionOwner||ch.pgmSceneKey||id==='dead'||id==='fatal_exhaustion')return;if(F()?.canSync34&&!F().canSync34(ch))return UI.toast({text:'Link this sheet before requesting removal',kind:'warn'});const reason=await UI.prompt('Request removal of '+f.name,'Explain why the condition should end. The DM must approve.','');if(reason==null||A().ch?.id!==ch.id)return;if(!F().connected||F().status.isGM||!F().moduleAtLeast('1.8.8'))return UI.toast({text:'Connect to Foundry Link 1.8.8 as a player',kind:'warn'});const n=await F().send({type:'pgm-condition-request32',id:E.uid('req'),character:ch.name,condition:id,reason:String(reason).slice(0,400)});UI.toast({text:n?'Request sent to Foundry; awaiting DM':'Request not sent',kind:n?'info':'warn'});};
Q.receive=m=>{if(!F().connected||!F().status.isGM||!m?.id||typeof m.userId!=='string'||typeof m.condition!=='string')return;const s=DM().state();s.conditionRequests32=s.conditionRequests32||[];if(s.conditionRequests32.some(x=>x.id===m.id))return;s.conditionRequests32.push({id:m.id,userId:m.userId,character:String(m.character||'').slice(0,150),condition:String(m.condition||'').slice(0,80),reason:String(m.reason||'').slice(0,400),status:'pending'});s.conditionRequests32=s.conditionRequests32.slice(-200);DM().save();UI.toast({text:'Condition removal request',sub:m.character+': '+m.condition,kind:'info'});if(UI.state.tab==='dm')A().render();};
Q.applyGrant=p=>{const ch=A()?.ch;if(!ch||ch.name!==p.character||ch.pgmCompanionOwner||ch.pgmSceneKey)return UI.toast({text:'Condition request approved for another sheet',sub:'Open '+p.character+' and ask the DM to resend.',kind:'warn'});if(p.approved===false)return UI.toast({text:'DM denied condition removal',sub:p.condition,kind:'warn'});A().act('DM-approved condition removal',ev=>Q.clear(ch,p.condition,ev));};
Q.view=()=>{const list=DM().state().conditionRequests32||[];return '<section class="s35-card"><h3>Condition removal requests</h3><p class="hint">Requests are player-authored Foundry messages, validated against actor ownership. Approval does not resurrect a dead character.</p>'+(!list.length?'<p>No requests yet.</p>':list.slice().reverse().map(r=>'<div class="s35-card"><b>'+esc(r.character)+' — '+esc(r.condition)+'</b><p>'+esc(r.reason||'No reason provided')+'</p><small>'+esc(r.status)+'</small> '+(r.status==='pending'?'<button class="btn sm primary" data-cr32="approve" data-id="'+esc(r.id)+'">Approve</button> <button class="btn sm" data-cr32="deny" data-id="'+esc(r.id)+'">Deny</button>':r.status==='approved — sent'?'<button class="btn sm" data-cr32="approve" data-id="'+esc(r.id)+'">Resend approval</button>':'')+'</div>').join(''))+'</section>';};
Q.sheet=ch=>{const fs=(ch.features||[]).filter(x=>x.on&&x.origin?.type==='condition'&&!['dead','fatal_exhaustion'].includes(x.origin.id));return fs.length?'<section class="s35-card"><h3>Remove / request removal</h3>'+fs.map(f=>'<div class="row35"><span>'+esc(f.name)+'</span> <button class="mini-btn" data-cr32="clear" data-id="'+esc(f.origin.id)+'">Remove</button> '+(!F()?.status?.isGM&&F()?.connected?'<button class="mini-btn" data-cr32="request" data-id="'+esc(f.origin.id)+'">Ask DM</button>':'')+'</div>').join('')+'</section>':'';};
let busy=false;document.addEventListener('click',async e=>{const b=e.target.closest?.('[data-cr32]');if(!b||!A()?.ch)return;const k=b.dataset.cr32,id=b.dataset.id,ch=A().ch;if(k==='request')return Q.request(id);if(k==='clear'){if(!await UI.confirm('Remove condition?','Only remove conditions whose recovery requirements have been met or that the DM has approved.','Remove',false)||A().ch?.id!==ch.id)return;A().act('Remove condition',ev=>Q.clear(ch,id,ev));return;}if(busy||!F()?.status?.isGM||UI.state.tab!=='dm')return;const r=(DM().state().conditionRequests32||[]).find(x=>x.id===id&&(x.status==='pending'||(k==='approve'&&x.status==='approved — sent')));if(!r)return;busy=true;try{const p=await F().sendGM({condition32:{character:r.character,condition:r.condition,approved:k==='approve'}},r.userId);if(!p.ok)throw Error(p.error);r.status=k==='approve'?'approved — sent':'denied — sent';DM().save();A().render();}catch(err){UI.toast({text:'Could not deliver decision',sub:err.message,kind:'warn'});}finally{busy=false;}});
})(window);
