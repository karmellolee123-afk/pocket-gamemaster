/* The 3.5 Sheet tab: a game-style character menu with sub-tabs. Every number shows what adds up to it on hover;
   click (or right-click for rollable numbers) to change Misc, Temp and the other boxes. */
(function () {
'use strict';
const E = window.Engine, UI = window.UI, D = window.D35;
const esc = UI.esc, icon = UI.icon, glyph = UI.glyph;
const S35 = (window.Sheet35 = {});
const sgn = (v) => (v >= 0 ? '+' : '−') + Math.abs(Math.round(v * 100) / 100);
const num = E.num;
const SUBS = [['overview', 'Overview', 'scroll-unfurled'], ['table', 'Table', 'table'], ['classes', 'Progression', 'crown'], ['combat', 'Combat', 'crossed-swords'], ['skills', 'Skills', 'skills'], ['feats', 'Feats & features', 'upgrade'], ['spells', 'Spells', 'spell-book'], ['story', 'Background', 'quill-ink']];
S35.SUBS = SUBS;
const ROLLABLE = (id) => /^(fort|ref|will|init|sk_.+|str|dex|con|int|wis|cha|grapple|melee|ranged|finesse)$/.test(id);

/* ---------- breakdowns ---------- */
S35.parts = (V, id) => {
  const sv = V.stats[id]; if (!sv) return null;
  const terms = (sv.terms || []).filter((t) => t.v || t.edit);
  const applied = (sv.parts || []).filter((p) => p.applied && !p.sit);
  const off = (sv.parts || []).filter((p) => !p.applied && !p.sit);
  const sit = (sv.parts || []).filter((p) => p.sit);
  return { sv, terms, applied, off, sit };
};
const BT_NAME = Object.fromEntries(D.BONUS_TYPES.map((b) => [b.id, b.name]));
function breakdownHtml(ch, V, id, hint) {
  const st = ch.stats.find((s) => s.id === id); const b = S35.parts(V, id); if (!st || !b) return '';
  const sv = b.sv;
  let h = '<h4>' + esc(st.name) + '</h4>';
  const tot = st.display === 'score' ? sv.value + ' (' + sgn(sv.mod) + ')' : st.display === 'ft' ? sv.value + ' ft.' : st.display === 'signed' ? sgn(sv.value) : sv.value;
  for (const t of b.terms) if (t.v) h += '<div class="row' + (t.temp ? ' tmp' : '') + (t.hb ? ' hb' : '') + '"><span>' + esc(t.label) + (t.hint ? ' <small>' + esc(t.hint) + '</small>' : '') + '</span><b>' + (st.display === 'score' && /base/i.test(t.label) ? t.v : sgn(t.v)) + '</b></div>';
  for (const p of b.applied) h += '<div class="row' + (p.temp ? ' tmp' : '') + '"><span>' + esc(p.src) + ' <small>' + esc(BT_NAME[p.bt] || p.bt) + (p.note ? ' · ' + esc(p.note) : '') + '</small></span><b>' + (p.op === 'mul' ? '×' + p.v : p.op === 'set' ? '= ' + p.v : p.op === 'max' ? '≥ ' + p.v : sgn(p.v)) + '</b></div>';
  for (const p of b.off) h += '<div class="row off"><span>' + esc(p.src) + ' <small>' + esc(p.why || 'not counted') + '</small></span><b>' + sgn(p.v) + '</b></div>';
  h += '<hr><div class="row"><span>Total</span><b>' + tot + '</b></div>';
  if (sv.value !== sv.perm) h += '<div class="row"><span>Without temporary effects</span><b>' + (st.display === 'signed' ? sgn(sv.perm) : sv.perm) + '</b></div>';
  if (b.sit.length) h += '<div class="sub">Sometimes: ' + b.sit.map((p) => esc(sgn(p.v) + ' ' + (p.note || '') + ' (' + p.src + ')')).join('; ') + '</div>';
  if (st.desc) h += '<p>' + esc(st.desc) + '</p>';
  h += '<div class="sub">' + (hint || (ROLLABLE(id) ? 'Click to roll · right-click to change' : 'Click to change')) + '</div>';
  return h;
}
S35.breakdownHtml = breakdownHtml;
if (UI.TT) {
  UI.TT.b35 = (ch, V, id) => breakdownHtml(ch, V, id);
  const oldStat = UI.TT.stat;
  UI.TT.stat = (ch, V, id) => (ch.d35 && V.stats[id] && V.stats[id].terms ? breakdownHtml(ch, V, id, 'Open the Sheet to change it') : oldStat(ch, V, id));
}

/* ---------- small pieces ---------- */
const box = (V, id, label, opts = {}) => {
  const sv = V.stats[id]; if (!sv) return '';
  const val = opts.score ? sv.value : opts.ft ? sv.value + '<small> ft.</small>' : sgn(sv.value);
  const d = sv.value - sv.perm;
  return '<button type="button" class="b35 ' + (opts.cls || '') + (d > 0 ? ' up' : d < 0 ? ' down' : '') + '" data-tip="b35:' + esc(id) + '" data-s35="stat" data-v="' + esc(id) + '"><span class="b35-l">' + esc(label) + '</span><span class="b35-v">' + val + '</span>' + (opts.sub ? '<span class="b35-s">' + opts.sub + '</span>' : '') + '</button>';
};
const badge = (f) => {
  const o = f.origin || {};
  if (o.hb || (o.type && !o.srd && !o.sys && o.type !== 'condition' && o.type !== 'tactic')) return '<span class="badge hb" title="Homebrew (not in the SRD)">HB</span>';
  if (o.srd) return '<span class="badge srd" title="From the 3.5 SRD">SRD</span>';
  return '';
};
S35.badge = badge;
const hotBtn = (ch, f) => {
  const on = (ch.hotbar || []).some((s) => s && s.id === f.id) || (ch.hotbarPages || []).some((pg) => (pg || []).some((s) => s && s.id === f.id));
  return '<button type="button" class="mini-btn hb-q' + (on ? ' on' : '') + '" data-s35="hot" data-v="' + esc(f.id) + '" title="' + (on ? 'Remove from your hotbar' : 'Add to your hotbar') + '">' + (on ? '×' : '+') + '</button>';
};
S35.hotBtn = hotBtn;

/* ---------- the view ---------- */
S35.view = (ch, V) => {
  D.ensure(ch.d35);
  const sub = UI.state.s35 || 'overview';
  let h = '<div class="s35"><nav class="s35-nav">' + SUBS.map(([k, n, ic]) => '<button type="button" class="' + (k === sub ? 'on' : '') + '" data-s35="sub" data-v="' + k + '">' + icon(ic) + '<span>' + esc(n) + '</span></button>').join('') + '</nav><div class="s35-body">';
  // the old Field's boxes (vitals, attacks, effects, conditions, tactics, gamemaster…), still draggable and resizable
  // effects and conditions stay reachable as normal Sheet boxes
  // rations and water live with the rest of what you carry (Gear → Inventory)
  if (sub === 'overview') h += inPlay(ch, V)+(window.Condition32?.sheet(ch)||'')+(window.Foundry?.bindingHtml34?.(ch)||'');
  if (sub !== 'table') h += (VIEWS[sub] || VIEWS.overview)(ch, V);
  if (sub === 'table' && window.Tabletop) h += window.Tabletop.html(ch);
  h += '</div></div>';
  return h;
};
// what used to live on the Field: active effects, conditions, tactics and summons, now at the top of the Sheet
function inPlay(ch, V) {
  const LY = UI.Layout; if (!LY || !LY.panels) return '';
  const ids = ['effects', 'conditions'];
  const cards = ids.map((id) => {
    const p = LY.panels[id]; if (!p || !p.render) return '';
    try { if (!p.always && p.show && !p.show(ch, V)) return ''; } catch (e) { return ''; }
    let body = ''; try { body = p.render(ch, V); } catch (e) { return ''; }
    const title = typeof p.title === 'function' ? p.title(ch) : p.title;
    let sub = ''; try { sub = p.sub ? p.sub(ch, V) : ''; } catch (e) { sub = ''; }
    return '<section class="s35-card ip-card" data-ip="' + id + '"><h3>' + icon(p.icon || 'upgrade') + esc(title || '') + (sub ? ' <small>' + esc(sub) + '</small>' : '') + '</h3><div class="panel-body">' + body + '</div></section>';
  }).join('');
  const mapCard = window.MapList ? window.MapList.html() : '';
  return cards || mapCard ? '<div class="s35-grid" id="s35InPlay">' + mapCard + cards + '</div>' : '';
}
const VIEWS = {};
S35.VIEWS = VIEWS;
S35.headCard = (ch, V) => headCard(ch, V);
function headCard(ch, V) {
  if (S35._noHead) return ''; // merged sections on the Sheet share the one header at the top
  const d = ch.d35, cc = D.calcClasses(d);
  const cls = d.classes.length ? (cc.gestalt ? ['A', 'B'].map((s) => d.classes.filter((c) => (c.side === 'B' ? 'B' : 'A') === s).map((c) => c.name + ' ' + c.level).join(' / ') || '—').join(' // ') : d.classes.map((c) => c.name + ' ' + c.level).join(' / ')) : 'No class yet';
  return '<div class="s35-head"><div class="s35-id"><h2>' + esc(ch.name) + '</h2><div class="s35-sub">' + esc([d.race ? d.race.name : 'No race', D.sizeName(d), d.info.alignment || ''].filter(Boolean).join(' · ')) + '</div><div class="s35-cls">' + esc(cls) + (cc.gestalt ? ' <span class="badge">Gestalt</span>' : '') + '</div></div>' +
    '<div class="s35-lv"><span>Level</span><b>' + cc.level + '</b>' + (d.race && num(d.race.la) ? '<small>ECL ' + (cc.level + num(d.race.la)) + '</small>' : '') + '</div>' +
    '<div class="s35-lvbtns"><button type="button" class="btn sm" data-s35="levelup">' + icon('upgrade') + ' Level up</button>' + (window.Plan35 ? window.Plan35.headButtons(ch, V) : '') + (window.Export35 ? window.Export35.headButton(ch) : '') + '</div></div>';
}
VIEWS.overview = (ch, V) => {
  const d = ch.d35;
  const cp=ch.pgmCompanionOwner,ref=ch.pgmCompanionReference;
  const companionHeader=cp?'<section class="s35-card"><button class="btn sm" data-cp="owner">Return to '+esc(cp.name)+'</button><p class="hint">Local companion sheet with independent HP, attacks, feats and gear. '+(ref?.follow33?'Tracking owner progression from effective level '+num(ref.ownerLevel)+'.':'Manual owner progression.')+' Map tokens are managed separately.</p>'+(ref?'<details><summary>Original creature / progression reference</summary><p>'+esc(ref.base.feats||'')+'</p><p>'+esc(ref.base.skills||'')+'</p><p>'+esc(ref.base.sa||'')+'</p><p>'+esc(ref.base.sq||'')+'</p><p>'+esc((ref.progression||[]).join(', '))+'</p><p>'+esc(ref.notes||'')+'</p></details>':'')+'</section>':'';
  const modeChip = '<div class="adv-switch"><span>Layout</span><button type="button" class="chip sm' + (window.Adventure35 && window.Adventure35.on() ? '' : ' on') + '" data-s35="uimode" data-v="classic">Classic</button><button type="button" class="chip sm' + (window.Adventure35 && window.Adventure35.on() ? ' on' : '') + '" data-s35="uimode" data-v="adventure">Adventure</button></div>';
  if (window.Adventure35 && window.Adventure35.on()) return companionHeader + modeChip + window.Adventure35.view(ch, V);
  let h = companionHeader + modeChip + headCard(ch, V) + '<div class="s35-grid">';
  // abilities with temp beside them
  h += '<section class="s35-card"><h3>Ability scores</h3><div class="abil35">';
  for (const a of D.ABIL) {
    const sv = V.stats[a]; if (!sv) continue;
    const diff = sv.value !== sv.perm;
    h += '<button type="button" class="ab35' + (diff ? ' temp' : '') + '" data-tip="b35:' + a + '" data-s35="stat" data-v="' + a + '"><span class="k">' + D.ABIL_ABBR[a] + '</span>' +
      '<span class="sc"><b>' + sv.perm + '</b><i>' + sgn(sv.permMod) + '</i></span>' +
      (diff ? '<span class="tp"><small>Temp</small><b>' + sv.value + '</b><i>' + sgn(sv.mod) + '</i></span>' : '') + '</button>';
  }
  h += '</div></section>';
  // saves in columns like the paper sheet
  h += '<section class="s35-card"><h3>Saving throws</h3><table class="t35"><thead><tr><th></th><th>Total</th><th>Base</th><th>Ability</th><th>Magic &amp; misc</th><th>Temp</th></tr></thead><tbody>';
  for (const [k, n] of [['fort', 'Fortitude'], ['ref', 'Reflex'], ['will', 'Will']]) h += saveRow(V, k, n);
  h += '</tbody></table></section>';
  // combat core
  h += '<section class="s35-card"><h3>Defense</h3><div class="ac35">' + box(V, 'ac', 'AC', { cls: 'big' }) + box(V, 'touch', 'Touch', { score: true }) + box(V, 'ff', 'Flat-footed', { score: true }) + '</div>' + acStrip(ch, V) +
    (num(V.stats.sr && V.stats.sr.value) || num(V.stats.pr && V.stats.pr.value) ? '<div class="row35">' + (num(V.stats.sr && V.stats.sr.value) ? box(V, 'sr', 'SR', { score: true }) : '') + (num(V.stats.pr && V.stats.pr.value) ? box(V, 'pr', 'PR', { score: true }) : '') + '</div>' : '') + defenseLists(ch, V) + '</section>';
  h += '<section class="s35-card"><h3>Offense</h3><div class="row35">' + box(V, 'init', 'Initiative') + bab(V) + box(V, 'grapple', 'Grapple') + '</div><div class="row35">' + box(V, 'melee', 'Melee') + box(V, 'ranged', 'Ranged') + (hasFinesse(ch) ? box(V, 'finesse', 'Finesse') : '') + '</div></section>';
  h += '<section class="s35-card"><h3>Movement and load</h3><div class="row35">' + box(V, 'land', 'Land', { ft: true, score: true }) + ['swim', 'climb', 'fly', 'burrow'].filter((k) => V.stats[k] && V.stats[k].value).map((k) => box(V, k, k.charAt(0).toUpperCase() + k.slice(1), { ft: true, score: true, sub: k === 'fly' ? esc(window.FX35.flightManeuverability(ch)) : '' })).join('') + '<button type="button" class="b35 add" data-s35="speeds">' + glyph('plus') + '<span class="b35-l">Speeds</span></button></div>' + loadBar(ch, V) + '</section>';
  h += '<section class="s35-card"><h3>Hit points</h3>' + hpBlock(ch, V) + '</section>';
  h += '<section class="s35-card"><h3>Conditional bonuses</h3>' + condList(ch, V) + '</section>';
  h += '</div>';
  return h;
};
function saveRow(V, k, n) {
  const b = S35.parts(V, k); if (!b) return '';
  const sum = (arr) => arr.reduce((s, x) => s + x.v, 0);
  const base = sum(b.terms.filter((t) => /base|epic/i.test(t.label)));
  const abil = sum(b.terms.filter((t) => /^(STR|DEX|CON|INT|WIS|CHA)$/.test(t.label)));
  const temp = sum(b.terms.filter((t) => t.temp)) + sum(b.applied.filter((p) => p.temp));
  const misc = b.sv.value - base - abil - temp;
  return '<tr data-tip="b35:' + k + '" data-s35="stat" data-v="' + k + '" class="click"><th>' + n + '</th><td class="tot">' + sgn(b.sv.value) + '</td><td>' + sgn(base) + '</td><td>' + sgn(abil) + '</td><td>' + sgn(misc) + '</td><td class="' + (temp ? 'tmpv' : '') + '">' + sgn(temp) + '</td></tr>';
}
function acStrip(ch, V) {
  const b = S35.parts(V, 'ac'); if (!b) return '';
  const byBt = {};
  for (const p of b.applied) byBt[p.bt] = (byBt[p.bt] || 0) + p.v;
  const t = (re) => b.terms.filter((x) => re.test(x.label)).reduce((s, x) => s + x.v, 0);
  const cells = [['Armor', byBt.armor || 0], ['Shield', byBt.shield || 0], ['Dex', t(/^Dex/)], ['Size', t(/^Size/) + (byBt.size || 0)], ['Natural', byBt.natural || 0], ['Deflection', byBt.deflection || 0], ['Dodge', byBt.dodge || 0],
    ['Misc', t(/^Misc|sheet/i) + Object.entries(byBt).filter(([k]) => !['armor', 'shield', 'size', 'natural', 'deflection', 'dodge'].includes(k)).reduce((s, [, v]) => s + v, 0) - b.applied.filter((p) => p.temp && !['armor', 'shield', 'size', 'natural', 'deflection', 'dodge'].includes(p.bt)).reduce((s, p) => s + p.v, 0)], ['Temp', t(/^Temp/) + b.applied.filter((p) => p.temp && !['armor', 'shield', 'size', 'natural', 'deflection', 'dodge'].includes(p.bt)).reduce((s, p) => s + p.v, 0)]];
  const on = cells.filter(([, v]) => v);
  return on.length ? '<div class="acparts35" data-tip="b35:ac">' + on.map(([n, v]) => '<span class="' + (n === 'Temp' ? 'tmpv' : '') + '">' + n + ' <b>' + sgn(v) + '</b></span>').join('<i>·</i>') + '</div>' : '';
}
function hasFinesse(ch) { return (ch.features || []).some((f) => !f.off && ((f.origin && f.origin.id === 'weapon-finesse') || (E.tagSlug ? E.tagSlug(f.name) === 'weapon-finesse' : /weapon finesse/i.test(f.name || '')))); }
function bab(V) {
  const sv = V.stats.bab; if (!sv) return '';
  const n = Math.min(4, Math.max(1, 1 + Math.floor((sv.value - 1) / 5)));
  const iters = []; for (let i = 0; i < n; i++) iters.push(sgn(sv.value - i * 5));
  return '<button type="button" class="b35" data-tip="b35:bab" data-s35="stat" data-v="bab"><span class="b35-l">BAB</span><span class="b35-v">' + sgn(sv.value) + '</span><span class="b35-s">' + iters.join('/') + '</span></button>';
}
function defenseLists(ch, V) {
  const d = ch.d35, auto = d.auto || {};
  const dr = (d.dr || []).map((x, i) => ({ t: 'DR ' + x.amt + '/' + (x.by || '—'), i, mine: true })).concat((auto.dr || []).map((x) => ({ t: 'DR ' + x.amt + '/' + (x.by || '—'), from: x.from })));
  const er = (d.er || []).map((x, i) => ({ t: (x.type || 'energy') + ' ' + x.amt, i, mine: true })).concat((auto.er || []).map((x) => ({ t: (x.type || 'energy') + ' ' + x.amt, from: x.from })));
  const im = (d.immune || []).map((x, i) => ({ t: typeof x === 'string' ? x : x.text, i, mine: true })).concat((auto.immune || []).map((x) => ({ t: x.text || x, from: x.from })));
  const vu = (d.vuln || []).map((x, i) => ({ t: typeof x === 'string' ? x : x.text, i, mine: true })).concat((auto.vuln || []).map((x) => ({ t: x.text || x, from: x.from })));
  const se = (d.senses || []).map((x, i) => ({ t: typeof x === 'string' ? x : x.text, i, mine: true })).concat((auto.senses || []).map((x) => ({ t: x.text || x, from: x.from })));
  const KIND = { dr: 'DR', er: 'Resist', immune: 'Immune', vuln: 'Vulnerable', senses: '' };
  /* an icon per type so you can read the row at a glance in a fight */
  const ICON = [[/fire/i, '🔥'], [/cold|ice|frost/i, '❄️'], [/electric|lightning|shock/i, '⚡'], [/acid/i, '🧪'], [/sonic|thunder/i, '🔊'], [/negative|necro/i, '💀'], [/positive|holy/i, '✨'], [/poison/i, '☠️'], [/disease/i, '🦠'], [/sleep/i, '💤'], [/paraly/i, '🧊'], [/fear/i, '😨'], [/mind|charm|compul/i, '🧠'], [/crit|sneak|precision/i, '🎯'], [/dark ?vision|low-light|see in/i, '👁️'], [/blindsight|blindsense|tremor|scent/i, '👃']];
  const icon = (x, kind) => { if (kind === 'dr') return '🛡️ '; const hit = ICON.find(([re]) => re.test(x.t || '')); return hit ? hit[1] + ' ' : kind === 'immune' ? '🚫 ' : kind === 'vuln' ? '⚠️ ' : kind === 'er' ? '🔰 ' : ''; };
  const tag = (x, kind) => '<span class="chip35 k-' + kind + (x.mine ? '' : ' auto') + '" title="' + esc((KIND[kind] && kind !== 'dr' ? KIND[kind] + ' · ' : '') + (x.from ? 'From ' + x.from : 'Added by you')) + '">' + icon(x, kind) + esc((kind === 'immune' ? 'Immune: ' : kind === 'vuln' ? 'Vulnerable: ' : kind === 'er' ? 'Resist ' : '') + x.t) + (x.mine ? '<i data-s35="def-rm" data-k="' + kind + '" data-v="' + x.i + '">×</i>' : '') + '</span>';
  const all = dr.map((x) => tag(x, 'dr')).concat(er.map((x) => tag(x, 'er')), im.map((x) => tag(x, 'immune')), vu.map((x) => tag(x, 'vuln')), se.map((x) => tag(x, 'senses')));
  if (auto.fastHealing) all.push('<span class="chip35 auto">Fast healing ' + esc(auto.fastHealing) + '</span>');
  const addMenu = '<button type="button" class="mini-btn" data-s35="def-addmenu">+ Add</button>';
  return '<div class="dl35 one"><span class="dl-h">Defenses &amp; senses</span>' + all.join('') + addMenu + '</div>';
}
function loadBar(ch, V) {
  const L = D.loadInfo(ch, V);
  const pct = Math.min(100, (L.weight / Math.max(1, L.heavy)) * 100);
  return '<div class="load35"><div class="load-bar"><span style="flex:' + L.light + '" class="lt"></span><span style="flex:' + (L.medium - L.light) + '" class="md"></span><span style="flex:' + (L.heavy - L.medium) + '" class="hv"></span><i style="left:' + pct + '%"></i></div>' +
    '<div class="load-t"><span>Carrying <b>' + L.weight + ' lb</b> · <b class="ld-' + L.cat + '">' + ({ light: 'Light load', medium: 'Medium load', heavy: 'Heavy load', over: 'Overloaded' })[L.cat] + '</b></span><span>Light ≤ ' + L.light + ' · Medium ≤ ' + L.medium + ' · Heavy ≤ ' + L.heavy + ' lb</span></div>' +
    (L.cat !== 'light' ? '<div class="hint">' + (L.cat === 'medium' ? 'Max Dex +3, armor check −3, slower, run ×4.' : 'Max Dex +1, armor check −6, slower, run ×3.') + '</div>' : '') + '</div>';
}
function hpBlock(ch, V) {
  const hp = ch.pools.find((p) => p.kind === 'health'); if (!hp) return '';
  const pv = V.pools[hp.id] || { max: 0, cur: 0, temp: 0 };
  const cur = num(hp.cur), d = ch.d35, nl = num(d.hp.nonlethal);
  const R=window.CampaignRules35,deathAt=R?.deathAt(ch,V)??-10;
  const state = R?.dead(ch)||cur <= deathAt ? 'Dead' : cur < 0 ? (d.race?.id==='campaign-viltrumite'?'Stable (unconscious)':'Dying') : cur === 0 ? 'Disabled' : nl >= cur && nl > 0 ? (nl > cur ? 'Unconscious (nonlethal)' : 'Staggered (nonlethal)') : '';
  return '<div class="hp35"><div class="hp-big" data-tip="b35:hp_max"><b>' + cur + '</b><span>/ ' + pv.max + '</span>' + (num(hp.temp) ? '<em>+' + num(hp.temp) + ' temp</em>' : '') + '</div>' +
    '<div class="hp-acts"><button type="button" class="btn sm" data-a="hp-dmg">' + glyph('minus') + ' Damage</button><button type="button" class="btn sm" data-a="hp-heal">' + glyph('plus') + ' Heal</button><button type="button" class="btn sm" data-a="hp-temp">Temp</button><button type="button" class="btn sm" data-s35="nonlethal">Nonlethal ' + (nl ? '(' + nl + ')' : '') + '</button></div>' +
    (state ? '<div class="hp-state ' + (cur < 0 ? 'bad' : 'warn') + '">' + state + (cur < 0 && cur > deathAt && !R?.dead(ch) ? ' · death threshold '+deathAt : '') + '</div>' : '') +
    (R?.enabled(ch)||R?.dead(ch)?'<div class="hp-state"><b>Exhaustion '+R.stage(ch)+'/4 — '+esc(R.name(R.stage(ch)))+'</b><div class="row35"><button class="mini-btn" data-s35="exhaust-fatigue">+ Fatigue</button><button class="mini-btn" data-s35="exhaust-direct">+ Exhaustion</button><button class="mini-btn" data-s35="exhaust-rest">Rest hours…</button><button class="mini-btn" data-s35="exhaust-clear">DM clear / resurrection</button></div><small>Run/charge and staggered action restrictions: adjudicate manually.</small></div>':'') + '<div class="row35 sm">' + negLevels(ch) + abilDamage(ch, V) + '</div></div>';
}
function negLevels(ch) { const n = num(ch.d35.negLevels); return '<button type="button" class="mini-btn' + (n ? ' warn' : '') + '" data-s35="neglevels">Negative levels: ' + n + '</button>'; }
function abilDamage(ch, V) {
  const d = ch.d35; const hurt = D.ABIL.filter((a) => num(d.abil[a].damage) || num(d.abil[a].drain));
  return '<button type="button" class="mini-btn' + (hurt.length ? ' warn' : '') + '" data-s35="abildmg">Ability damage' + (hurt.length ? ': ' + hurt.map((a) => D.ABIL_ABBR[a] + ' −' + (num(d.abil[a].damage) + num(d.abil[a].drain))).join(', ') : '') + '</button>';
}
function condList(ch, V) {
  const list = D.conditionals(ch, V);
  if (!list.length) return '<p class="hint">Bonuses that only count sometimes ("+2 vs. poison", "+4 dodge vs. giants") collect here.</p>';
  return '<ul class="cond35">' + list.map((c) => '<li><b>' + esc(c.text) + '</b><small>' + esc(c.src) + '</small></li>').join('') + '</ul>';
}

/* ---------- combat ---------- */
VIEWS.combat = (ch, V) => {
  let h = headCard(ch, V) + '<div class="s35-grid wide">';
  h += '<section class="s35-card span2"><h3>Attacks</h3><div class="atk35">';
  for (const a of ch.attacks) {
    const av = V.attacks[a.id]; if (!av) continue;
    h += '<div class="atk35-row"><button type="button" class="atk35-ico" data-s35="atk" data-v="' + esc(a.id) + '" title="Roll the full attack">' + icon(a.icon || 'broadsword') + '</button><div class="atk35-n"><b>' + esc(a.name) + '</b>' + (a.sys ? '' : ' <span class="badge hb">yours</span>') + '<small>' + esc((a.tags || []).filter((t) => !/^w-/.test(t)).join(' · ')) + '</small></div>' +
      '<div class="atk35-h" data-tip="hit:' + esc(a.id) + '">' + av.hits.map((x) => '<span>' + sgn(x) + '</span>').join('') + '</div><div class="atk35-d" data-tip="dmg:' + esc(a.id) + '"><b>' + esc(av.text) + '</b><small>' + esc(a.crit || '') + '</small></div>' +
      '<div class="atk35-b"><button type="button" class="mini-btn" data-s35="atk" data-v="' + esc(a.id) + '">Full attack</button><button type="button" class="mini-btn" data-s35="atk1" data-v="' + esc(a.id) + '">One</button></div></div>';
  }
  h += '</div><p class="hint">Weapons come from the Body tab. Feats, buffs and tactics change these numbers by themselves.</p></section>';
  h += '<section class="s35-card"><h3>Tactics</h3><div class="tac35">' + ch.features.filter((f) => f.origin && f.origin.type === 'tactic').map((f) => '<button type="button" class="chip' + (f.on ? ' on' : '') + '" data-a="use" data-id="' + esc(f.id) + '" data-tip="feat:' + esc(f.id) + '">' + icon(f.icon) + esc(f.name) + '</button>').join('') + '</div></section>';
  // Combat options card removed: these switches live on the hotbar and in Feats & features → All abilities
  h += (window.Calendar32?.sheetView(ch)||'')+(window.Condition32?.sheet(ch)||'');
  h += '<section class="s35-card"><h3>Conditions</h3><div class="tac35">' + ch.features.filter((f) => f.origin && f.origin.type === 'condition').map((f) => '<button type="button" class="chip' + (f.on ? ' on' : '') + '" data-a="cond" data-id="' + esc(f.id) + '" data-tip="feat:' + esc(f.id) + '">' + esc(f.name) + '</button>').join('') + '</div></section>';
  h += '<section class="s35-card"><h3>Grapple</h3>' + grappleHelp(ch, V) + '</section>';
  h += '</div>';
  return h;
};
/* Tactics and Grapple live on the Battle dashboard now (the Combat statistics page is gone) */
if (UI.Layout && UI.Layout.register) {
  UI.Layout.register('tactics35', { title: 'Tactics', icon: 'checked-shield', col: 3, order: 35, show: (ch) => !!ch.d35,
    render: (ch, V) => '<div class="tac35">' + ch.features.filter((f) => f.origin && f.origin.type === 'tactic').map((f) => '<button type="button" class="chip' + (f.on ? ' on' : '') + '" data-a="use" data-id="' + esc(f.id) + '" data-tip="feat:' + esc(f.id) + '">' + icon(f.icon) + esc(f.name) + '</button>').join('')  + '</div>' });
  UI.Layout.register('grapple35', { title: 'Grapple', icon: 'punch', col: 3, order: 36, show: (ch) => !!ch.d35, render: (ch, V) => grappleHelp(ch, V) });
}
function grappleHelp(ch, V) {
  const g = V.stats.grapple ? V.stats.grapple.value : 0;
  return '<div class="row35">' + box(V, 'grapple', 'Grapple check') + '</div><ul class="cond35"><li><b>Start</b><small>Provoke, touch attack, then opposed grapple check (' + sgn(g) + ').</small></li><li><b>While grappling</b><small>Attack with a light weapon or unarmed (−4), damage your opponent, pin, break a pin, escape (grapple or Escape Artist), or move at half speed.</small></li><li><b>Pinned</b><small>Can only try to escape; loses Dex to AC; others get +4 to hit you.</small></li></ul>';
}

/* ---------- skills ---------- */
VIEWS.skills = (ch, V) => {
  const d = ch.d35, defs = D.skillDefs(d), lv = D.charLevel(d);
  const maxC = lv + 3, maxX = (lv + 3) / 2;
  let spent = 0;
  for (const s of defs) { const r = num((d.skills[s.key] || {}).ranks); spent += D.isClassSkill(d, s) ? r : r * 2; }
  const pts = skillPoints(ch, V);
  let h = headCard(ch, V) + '<section class="s35-card"><div class="sk35-top"><h3>Skills</h3><span>Max ranks: <b>' + maxC + '</b> class / <b>' + maxX + '</b> cross-class</span><span class="' + (pts != null && spent > pts ? 'warn' : '') + '">Skill points: <b>' + spent + '</b>' + (pts != null ? ' of ' + pts : '') + (pts != null && spent > pts ? ' (over; fine if your DM allowed it)' : '') + '</span><button type="button" class="mini-btn" data-s35="sk-add">+ Craft, Perform, Profession or homebrew skill</button></div>';
  h += '<table class="t35 sk35"><thead><tr><th title="Class skill">CS</th><th>Skill</th><th>Abil</th><th>Total</th><th>Ranks</th><th>Misc</th><th>Temp</th><th></th></tr></thead><tbody>';
  let dimRows = '', dimN = 0;
  for (const s of defs) {
    if (s.key === 'knowledge') continue;
    const id = 'sk_' + s.key, sv = V.stats[id]; if (!sv) continue;
    const v = d.skills[s.key] || {}, r = num(v.ranks), cs = D.isClassSkill(d, s);
    const can = !s.trained || r > 0;
    const ab = (sv.terms || []).find((t) => /^(STR|DEX|CON|INT|WIS|CHA)$/.test(t.label));
    const over = r > (cs ? maxC : maxX);
    const row = '<tr class="' + (can ? '' : 'dim') + (cs ? ' cs' : '') + '"><td><button type="button" class="cs-btn' + (cs ? ' on' : '') + '" data-s35="cs" data-v="' + esc(s.key) + '" title="' + (v.cs === true || v.cs === false ? 'Set by you' : 'From your classes') + '">' + (cs ? '●' : '○') + '</button></td>' +
      '<th>' + esc(s.label) + (s.trained ? ' <small title="Trained only">TO</small>' : '') + (s.acp ? ' <small title="Armor check penalty">' + (s.acp === 2 ? 'ACP×2' : 'ACP') + '</small>' : '') + '</th><td>' + esc(D.ABIL_ABBR[v.abil || s.abil] || '') + '</td>' +
      '<td class="tot"><button type="button" class="roll35" data-tip="b35:' + esc(id) + '" data-s35="roll" data-v="' + esc(id) + '"' + (can ? '' : ' title="Can’t use untrained"') + '>' + sgn(sv.value) + '</button></td>' +
      '<td><input class="in sm' + (over ? ' warn' : '') + '" type="number" step="0.5" value="' + r + '" data-s35p="skills.' + esc(s.key) + '.ranks"' + (over ? ' title="Over the max ranks for your level (fine if your DM allowed it)"' : '') + '></td>' +
      '<td><input class="in sm" type="number" value="' + num(v.misc) + '" data-s35p="skills.' + esc(s.key) + '.misc"></td><td><input class="in sm" type="number" value="' + num(v.temp) + '" data-s35p="skills.' + esc(s.key) + '.temp"></td><td>' + (s.custom || s.sub && !D.KNOWLEDGE.includes(s.sub.replace(/\b\w/g, (c) => c.toUpperCase())) ? '<button type="button" class="mini-btn" data-s35="sk-rm" data-v="' + esc(s.key) + '">×</button>' : '') + '</td></tr>';
    if (can) h += row; else { dimRows += row; dimN++; }
  }
  h += '</tbody>' + (dimN ? '<tbody class="sk35-dim"><tr class="sk35-dimbar"><td colspan="8"><button type="button" class="mini-btn" data-s35="sk-dim">' + (S35.showDim ? 'Hide' : 'Show') + ' ' + dimN + ' trained-only skill' + (dimN === 1 ? '' : 's') + ' you can’t use yet</button></td></tr>' + (S35.showDim ? dimRows : '') + '</tbody>' : '') + '</table><p class="hint">Hover a total to see where it comes from. Alt-click to take 10, Ctrl-click to take 20.</p></section>';
  return h;
};
// skill points: spent against the budget (used by the Path crest)
S35.skillBudget = (ch, V) => { const d = ch.d35; if (!d) return null; let spent = 0; for (const sk of D.skillDefs(d)) { const r = num((d.skills[sk.key] || {}).ranks); spent += D.isClassSkill(d, sk) ? r : r * 2; } return { spent, pts: skillPoints(ch, V) }; };
function skillPoints(ch, V) {
  const d = ch.d35, cc = D.calcClasses(d);
  if (!cc.list.length) return null;
  const intMod = V.stats.int ? V.stats.int.permMod : 0;
  let total = 0, first = true;
  // racial Hit Dice (monsters as races): (type points + Int) x (HD + 3), and the x4 goes to the first Hit Die, not the first class level
  const rHD = d.race ? num(d.race.hd) : 0;
  if (rHD > 0) { total += Math.max(1, (num(d.race.rsp) || 2) + intMod) * (rHD + 3); first = false; }
  if (cc.gestalt) { const a=cc.list.filter(x=>x.side==='A').flatMap(x=>Array(x.L).fill(D.skillBase(x.def))),b=cc.list.filter(x=>x.side==='B').flatMap(x=>Array(x.L).fill(D.skillBase(x.def)));for (let k = 0; k < cc.level; k++) { const per = Math.max(a[k]??0,b[k]??0); const pts = Math.max(1, per + intMod) * (first ? 4 : 1); total += pts; first = false; } }
  else for (const x of cc.list) for (let lv = 1; lv <= x.L; lv++) { const pts = Math.max(1, D.skillBase(x.def) + intMod) * (first ? 4 : 1); total += pts; first = false; }
  if (d.race && /^human\b/i.test(d.race.name || '') && !/humanoid/i.test(d.race.name || '')) total += 4 + Math.max(0, cc.level - 1);
  return total;
}
S35.skillPoints = skillPoints;

/* ---------- classes, race, templates ---------- */
VIEWS.classes = (ch, V) => {
  const d = ch.d35, cc = D.calcClasses(d);
  let h = headCard(ch, V) + '<div class="s35-grid">';
  h += '<section class="s35-card"><h3>Race</h3>' + (d.race ? '<div class="race35"><b>' + esc(d.race.name) + '</b> ' + (d.race.homebrew ? '<span class="badge hb">HB</span>' : '<span class="badge srd">SRD</span>') + '<small>' + esc([d.race.size, (d.race.speed || 30) + ' ft.', Object.entries(d.race.abil || {}).map(([k, v]) => sgn(v) + ' ' + D.ABIL_ABBR[k]).join(', '), d.race.la ? 'LA +' + d.race.la : ''].filter(Boolean).join(' · ')) + '</small></div>' : '<p class="hint">No race picked yet.</p>') +
    (() => { // Unearthed Arcana: reducing level adjustment (a table option in Settings)
      const la = num(d.race && d.race.la);
      if (!window.App.settings.laBuyoff || la <= 0) return '';
      const ecl = cc.level + num(d.race && d.race.hd) + la;
      return cc.level >= 3 * la ? '<div class="la-buy"><button type="button" class="btn sm" data-s35="la-buy">Reduce level adjustment to +' + (la - 1) + ' · pay ' + ((ecl - 1) * 1000).toLocaleString() + ' XP</button></div>'
        : '<p class="hint">Level adjustment can drop to +' + (la - 1) + ' at class level ' + 3 * la + '.</p>';
    })() +
    '<div class="row35"><button type="button" class="btn sm" data-s35="race-pick">' + (d.race ? 'Change race' : 'Pick a race') + '</button><button type="button" class="btn sm" data-s35="race-hb">Homebrew race</button></div>' +
    '<div class="fld"><span>Size</span><select class="in" data-s35="size">' + ['', ...D.SIZES.map((s) => s.name)].map((s) => '<option value="' + s + '"' + ((d.size || '') === s ? ' selected' : '') + '>' + (s || 'From race (' + D.sizeName(Object.assign({}, d, { size: '' })) + ')') + '</option>').join('') + '</select><span class="hint">Changes AC, attacks, grapple, Hide and carrying capacity.</span>' + (d.size ? '<label class="check"><input type="checkbox" data-s35="size-abil"' + (d.sizeAbil !== false ? ' checked' : '') + '> Also change Str, Dex, Con and natural armor (Monster Manual size table: for creatures that really grow or shrink; spells like Enlarge Person use their own bonuses)</label>' : '') + '</div></section>';
  h += '<section class="s35-card span2"><h3>Classes</h3><label class="check"><input type="checkbox" data-s35="gestalt"' + (d.flags.gestalt ? ' checked' : '') + '> Gestalt (two classes every level)</label>';
  const side = (s) => d.classes.map((c, i) => ({ c, i })).filter((x) => !d.flags.gestalt || (x.c.side === 'B' ? 'B' : 'A') === s);
  const sides = d.flags.gestalt ? ['A', 'B'] : [''];
  for (const s of sides) {
    if (s) h += '<div class="side35"><span>Side ' + s + '</span><small>' + (s === 'A' ? cc.sideA : cc.sideB) + ' levels</small></div>';
    for (const { c, i } of side(s)) {
      const x = cc.list.find((y) => y.i === i) || {};
      h += '<div class="cls35"><div class="cls35-n"><b>' + esc(c.name) + '</b>' + (c.homebrew ? ' <span class="badge hb">HB</span>' : ' <span class="badge srd">SRD</span>') + '<small>d' + (num(c.def.hd) || 8) + ' · ' + D.skillBase(c.def) + ' skill pts · BAB ' + sgn(x.bab || 0) + ' · Fort ' + sgn(x.fort || 0) + ' Ref ' + sgn(x.ref || 0) + ' Will ' + sgn(x.will || 0) + '</small></div>' +
        '<label class="lv35">Level <input class="in sm" type="number" min="0" value="' + c.level + '" data-s35="cls-lv" data-v="' + i + '"></label>' + (d.flags.gestalt ? '<button type="button" class="mini-btn" data-s35="cls-side" data-v="' + i + '">Move to ' + (c.side === 'B' ? 'A' : 'B') + '</button>' : '') +
        '<button type="button" class="mini-btn" data-s35="cls-edit" data-v="' + i + '">Edit</button><button type="button" class="mini-btn" data-s35="cls-rm" data-v="' + i + '">×</button>' +
        ((x) => x ? '<div class="cls35-pick">' + x + '</div>' : '')((c.def.chooseSaves ? '<small>Good save' + (c.def.chooseSaves > 1 ? 's (pick ' + c.def.chooseSaves + ')' : ' (pick 1)') + ':</small>' + ['fort', 'ref', 'will'].map((k) => '<button type="button" class="chip sm' + ((c.def.goodSaves || []).includes(k) ? ' on' : '') + '" data-s35="cls-save" data-v="' + i + '|' + k + '">' + { fort: 'Fort', ref: 'Ref', will: 'Will' }[k] + '</button>').join('') : '') +
          (c.def.race && d.race && !new RegExp('\\b' + c.def.race.replace(/[^a-z-]/gi, '') + '\\b', 'i').test(d.race.name || '') ? '<small class="warn35">For ' + esc(c.def.race.toLowerCase()) + ' characters (Unearthed Arcana racial paragon).</small>' : '') +
          (c.key === 'generic-spellcaster' && c.def.cast ? '<label class="fld inline"><small>Casts from</small><select class="in sm" data-s35="cls-cast" data-v="' + i + '">' + [['cha', 'Charisma (arcane)'], ['int', 'Intelligence (arcane)'], ['wis', 'Wisdom (divine)']].map(([a, t]) => '<option value="' + a + '"' + (c.def.cast.abil === a ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' : '') +
          (c.def.chooseSkills ? '<small class="dim">Pick ' + c.def.chooseSkills + ' more class skills: tick them on the Skills page.</small>' : '')) +
        (c.homebrew ? '<textarea class="in note35" placeholder="Notes for the AI about this class (what makes it special, how its features work)…" data-s35p="classes.' + i + '.note">' + esc(c.note || '') + '</textarea>' : '') + '</div>';
    }
  }
  h += '<div class="row35"><button type="button" class="btn sm" data-s35="cls-add">' + glyph('plus') + ' Add an SRD class</button><button type="button" class="btn sm" data-s35="cls-hb">Homebrew class</button><button type="button" class="btn sm" data-s35="cls-doc">Read a class from a PDF, Word or JSON file</button></div>';
  if (cc.gestalt && cc.perLevel && cc.perLevel.length) h += '<details class="gl35"><summary>Level by level</summary><table class="t35"><thead><tr><th>Lvl</th><th>Side A</th><th>Side B</th><th>HD</th></tr></thead><tbody>' + cc.perLevel.map((p) => '<tr><td>' + p.k + '</td><td>' + esc(p.a) + '</td><td>' + esc(p.b) + '</td><td>d' + p.hd + '</td></tr>').join('') + '</tbody></table></details>';
  h += '</section>';
  h += '<section class="s35-card"><h3>Templates</h3>' + (d.templates || []).map((t, i) => '<div class="cls35"><b>' + esc(t.name) + '</b> <span class="badge srd">SRD</span><small>' + esc(t.summary || '') + '</small><button type="button" class="mini-btn" data-s35="tpl-rm" data-v="' + i + '">×</button></div>').join('') + '<button type="button" class="btn sm" data-s35="tpl-add">' + glyph('plus') + ' Apply a template</button><p class="hint">Half-dragon, half-celestial, half-fiend, celestial, fiendish, lich, vampire, lycanthrope and more.</p></section>';
  h += '<section class="s35-card"><h3>Experience</h3><div class="fld"><span>XP</span><input class="in" type="number" value="' + num(d.xp) + '" data-s35p="xp"><button type="button" class="btn sm" data-ux-addxp title="Add XP from an encounter, optionally split across the party">+ Add XP</button></div>' + (window.UX35 && window.UX35.xpBar ? window.UX35.xpBar(ch) : '') + '<p class="hint">Next level at ' + (() => { const ecl = cc.level + num(d.race && d.race.hd) + num(d.race && d.race.la); return ((ecl + 1) * ecl * 500).toLocaleString() + ' XP (3.5 table' + (ecl !== cc.level ? ', ECL ' + ecl : '') + ')'; })() + '. Milestone games can ignore this.</p></section>';
  h += '</div>';
  return h;
};

/* ---------- feats and features ---------- */
VIEWS.feats = (ch, V) => {
  const groups = new Map();
  const put = (g, f) => { if (!groups.has(g)) groups.set(g, []); groups.get(g).push(f); };
  for (const f of ch.features) {
    const o = f.origin || {};
    if (o.type === 'condition' || o.type === 'tactic' || f.kind === 'spell') continue;
    const g = o.type === 'feat' || f.kind === 'feat' && !o.sys ? 'Feats' : o.type === 'class' ? (f.cat || 'Class features') : o.type === 'race' ? (f.cat || 'Race') : o.type === 'boon' ? 'Boons and blessings' : o.type === 'item' ? 'Gear' : o.type === 'injury' ? 'Injuries' : (f.cat || 'Abilities');
    put(g, f);
  }
  let h = headCard(ch, V) + '<div class="row35"><button type="button" class="btn sm" data-s35="feat-add">' + glyph('plus') + ' Add a feat</button><button type="button" class="btn sm" data-s35="boon-add">' + icon('laurel-crown') + ' Add a boon or blessing</button><button type="button" class="btn sm" data-a="new-f">' + glyph('plus') + ' Make an ability</button><button type="button" class="btn sm" data-s35="hblib">' + icon('quill-ink') + ' Homebrew library</button><button class="btn sm" data-links33>Linked bonuses</button></div><div class="s35-grid">';
  const order = ['Feats', 'Boons and blessings'];
  const keys = [...groups.keys()].sort((a, b) => (order.indexOf(a) < 0 ? 99 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 99 : order.indexOf(b)) || a.localeCompare(b));
  for (const g of keys) {
    h += '<section class="s35-card"><h3>' + esc(g) + '</h3><ul class="ft35">';
    for (const f of groups.get(g)) {
      const usable = f.mode !== 'passive';
      h += '<li data-tip="feat:' + esc(f.id) + '"><span class="ft-ic">' + icon(f.icon || 'upgrade') + '</span><span class="ft-n"><b>' + esc(f.name) + '</b> ' + badge(f) + (f.off ? ' <span class="badge off">off</span>' : '') + '<small>' + esc(String(f.desc || '').split('\n')[0].slice(0, 140)) + '</small></span>' +
        window.Rules33.choiceButton(ch,f) + (usable ? hotBtn(ch, f) : '') + '<button type="button" class="mini-btn" data-a="edit-f" data-id="' + esc(f.id) + '">Edit</button>' + (f.origin && f.origin.sys ? '' : '<button type="button" class="mini-btn" data-s35="f-rm" data-v="' + esc(f.id) + '">×</button>') +
        (f.origin && f.origin.type === 'boon' ? '<button type="button" class="mini-btn" data-s35="boon-oath" data-v="' + esc(f.origin.id) + '">' + (f.off ? 'Restore' : 'Oath broken') + '</button>' : '') + '</li>';
    }
    h += '</ul></section>';
  }
  h += '</div>';
  return h;
};

/* ---------- spells ---------- */
VIEWS.spells = (ch, V) => {
  const info = D.spellInfo(ch, V);
  let h = headCard(ch, V);
  if (!info.length) return h + '<section class="s35-card"><p class="hint">No spellcasting classes. Classes that cast spells (bard, cleric, druid, paladin, ranger, sorcerer, wizard and homebrew casters) show their spells here.</p></section>';
  for (const s of info) {
    h += '<section class="s35-card"><div class="sp35-top"><h3>' + esc(s.cls.name) + ' spells</h3><span>Caster level <b>' + s.cl + '</b></span><span>' + D.ABIL_ABBR[s.cast.abil] + ' ' + sgn(s.mod) + '</span><span>' + (s.cast.type === 'spontaneous' ? 'Casts spontaneously' : 'Prepares spells') + '</span><span>Spell failure ' + (V.stats.asf ? V.stats.asf.value : 0) + '%</span><button type="button" class="mini-btn" data-s35="sp-add" data-v="' + esc(s.ck) + '">+ Add spells</button></div>';
    h += '<table class="t35 sp35"><thead><tr><th>Level</th><th>Per day</th><th>Bonus</th><th>Known</th><th>Save DC</th><th>Slots</th></tr></thead><tbody>';
    for (const L of s.levels) {
      const pool = ch.pools.find((p) => p.id === 'slot_' + s.ck + '_' + L.L), pv = pool ? V.pools[pool.id] : null;
      const left = pool ? Math.min(num(pool.cur), pv.max) : 0;
      h += '<tr><th>' + L.L + '</th><td>' + (L.canCast ? L.perDay : '<small>needs ' + D.ABIL_ABBR[s.cast.abil] + ' ' + (10 + L.L) + '</small>') + '</td><td>' + (L.bonus ? '+' + L.bonus : '') + (L.domain ? ' +1 domain' : '') + '</td><td>' + (L.known != null ? L.known : '—') + '</td><td>' + L.dc + '</td>' +
        '<td class="pips35">' + (pv ? Array.from({ length: Math.min(pv.max, 30) }, (_, i) => '<span class="' + (i < left ? 'on' : '') + '"></span>').join('') : '') + '</td></tr>';
    }
    h += '</tbody></table>';
    const list = ch.features.filter((f) => f.kind === 'spell' && f.origin && f.origin.cls === s.ck).sort((a, b) => num(a.origin.level) - num(b.origin.level) || a.name.localeCompare(b.name));
    h += '<ul class="ft35">' + (list.length ? list.map((f) => '<li data-tip="feat:' + esc(f.id) + '"><span class="ft-ic">' + icon(f.icon) + '</span><span class="ft-n"><b>' + esc(f.name) + '</b> <small>level ' + num(f.origin.level) + '</small> ' + badge(f) + '<small>' + esc(String(f.desc || '').split('\n').slice(0, 2).join(' · ').slice(0, 140)) + '</small></span>' + hotBtn(ch, f) + '<button type="button" class="mini-btn" data-a="use" data-id="' + esc(f.id) + '">Cast</button><button type="button" class="mini-btn" data-s35="f-rm" data-v="' + esc(f.id) + '">×</button></li>').join('') : '<li class="hint">No spells added yet.</li>') + '</ul></section>';
  }
  return h;
};

/* ---------- story ---------- */
VIEWS.story = (ch, V) => {
  const d = ch.d35, inf = d.info;
  const fld = (k, label) => '<label class="fld"><span>' + label + '</span><input class="in" value="' + esc(inf[k] || '') + '" data-s35p="info.' + k + '"></label>';
  let h = headCard(ch, V) + '<div class="s35-grid">';
  h += '<section class="s35-card"><h3>Description</h3><div class="grid2">' + fld('pronounce', 'Name said as') + fld('player', 'Player') + fld('alignment', 'Alignment') + fld('deity', 'Deity') + fld('gender', 'Gender') + fld('age', 'Age') + fld('height', 'Height') + fld('weight', 'Weight') + fld('eyes', 'Eyes') + fld('hair', 'Hair') + fld('skin', 'Skin') + fld('campaign', 'Campaign') + fld('homeland', 'Homeland') + '</div></section>';
  h += '<section class="s35-card"><h3>Languages</h3>' + listEdit(d.langs, 'langs') + '<h3>Proficiencies</h3>' + listEdit(d.profs, 'profs') + '</section>';
  h += '<section class="s35-card"><h3>Boons and blessings</h3>' + (d.boons.length ? d.boons.map((b, i) => '<div class="cls35"><b>' + esc(b.name) + '</b>' + (b.broken ? ' <span class="badge off">oath broken</span>' : '') + '<small>' + esc(b.text || '') + (b.oaths && b.oaths.length ? ' · Oaths: ' + esc(b.oaths.join('; ')) : '') + '</small></div>').join('') : '<p class="hint">Story boons, covenants and divine blessings, with oaths that can switch them off.</p>') + '<button type="button" class="btn sm" data-s35="boon-add">' + glyph('plus') + ' Add a boon</button></section>';
  h += '</div>';
  return h;
};
function listEdit(arr, key) { return '<div class="dl35">' + arr.map((x, i) => '<span class="chip35">' + esc(typeof x === 'string' ? x : x.text) + '<i data-s35="list-rm" data-k="' + key + '" data-v="' + i + '">×</i></span>').join('') + '<button type="button" class="mini-btn" data-s35="list-add" data-k="' + key + '">+ Add</button></div>'; }

/* ---------- editing ---------- */
const edit = (fn) => window.App.edit(() => { fn(window.App.ch.d35, window.App.ch); D.sync(window.App.ch); });
S35.edit = edit;
function statEditor(id, anchor) {
  const ch = window.App.ch, V = window.App.V; const st = ch.stats.find((s) => s.id === id); if (!st) return;
  const b = S35.parts(V, id);
  const ed = (st.terms || []).filter((t) => t.edit || t.hb);
  let h = '<h4>' + esc(st.name) + '</h4><div class="numpad">';
  for (const t of ed) h += '<label class="fld"><span>' + esc(t.label) + (t.temp ? ' <small>(temporary)</small>' : '') + '</span><input class="in" type="number" value="' + num(E.getPath(ch.d35, t.path)) + '" data-path="' + esc(t.path) + '"></label>';
  if (!ed.length) h += '<p class="hint">Worked out from your classes, gear and features.</p>';
  if (b.applied.length) h += '<div class="sub">From your features</div>' + b.applied.map((p) => '<div class="preview-line"><span>' + esc(p.src) + ' <small>' + esc(BT_NAME[p.bt] || p.bt) + '</small></span><b>' + sgn(p.v) + '</b></div>').join('');
  if (window.QoL) h += '<div class="row35 qol-stat-btns"><button type="button" class="btn sm" id="seWhy">Why is it ' + esc(String(window.QoL.shown(id))) + '?</button><button type="button" class="btn sm" id="seAsk">Ask the Gamemaster</button></div>';
  h += '<button type="button" class="btn sm" id="seBonus">' + glyph('plus') + ' Add a named bonus…</button><button type="button" class="btn primary sm" id="seOk">Done</button></div>';
  const p = UI.pop(h, anchor);
  if (p.querySelector('#seWhy')) { p.querySelector('#seWhy').onclick = () => window.QoL.explain(id, anchor); p.querySelector('#seAsk').onclick = () => { UI.closePop(); window.QoL.askStat(id); }; }
  p.querySelector('#seOk').onclick = () => {
    const vals = [...p.querySelectorAll('input[data-path]')].map((i) => [i.dataset.path, Number(i.value) || 0]);
    UI.closePop(); edit((d) => { for (const [path, v] of vals) E.setPath(d, path, v); });
  };
  p.querySelector('#seBonus').onclick = () => { UI.closePop(); bonusMaker(id); };
}
function bonusMaker(id) {
  const ch = window.App.ch; const st = ch.stats.find((s) => s.id === id);
  const m = UI.modal({ title: 'Add a bonus to ' + (st ? st.name : id), icon: 'upgrade', cls: 'narrow', body: '<label class="fld"><span>Name</span><input class="in" id="bmN" placeholder="Ring of protection, Ranni’s covenant, house rule…"></label><div class="grid2"><label class="fld"><span>Amount</span><input class="in" id="bmV" type="number" value="1"></label><label class="fld"><span>Bonus type</span><select class="in" id="bmT">' + D.BONUS_TYPES.map((b) => '<option value="' + b.id + '">' + esc(b.name) + '</option>').join('') + '</select></label></div><label class="check"><input type="checkbox" id="bmTmp"> Temporary (a switch you turn on and off)</label>',
    footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="bmGo">Add</button>' });
  m.querySelector('#bmGo').onclick = () => {
    const name = m.querySelector('#bmN').value.trim() || 'Bonus', v = Number(m.querySelector('#bmV').value) || 0, bt = m.querySelector('#bmT').value, tmp = m.querySelector('#bmTmp').checked;
    UI.closeModal();
    window.App.edit(() => { const f = E.blankFeature({ name, kind: tmp ? 'buff' : 'feat', mode: tmp ? 'toggle' : 'passive', icon: 'upgrade', mods: [{ t: id, v: String(v), bt, op: 'add' }], desc: sgn(v) + ' ' + (BT_NAME[bt] || bt) + ' to ' + (st ? st.name : id) + '.' }); f.origin = { type: 'feat', hb: true }; ch.features.push(f); });
  };
}
function rollStat(id) {
  const ch = window.App.ch, V = window.App.V; const st = ch.stats.find((s) => s.id === id), sv = V.stats[id]; if (!st || !sv) return;
  const mod = st.display === 'score' ? sv.mod : sv.value;
  const rows = (sv.terms || []).filter((t) => t.v).map((t) => [t.label, t.v]).concat((sv.parts || []).filter((p) => p.applied && !p.sit).map((p) => [p.src, p.v]));
  window.Dice.check(st.name + (st.display === 'score' ? ' check' : ''), mod, { rows: st.display === 'score' ? [] : rows });
}
S35.rollStat = rollStat;
// Take 10 (no threat, no distraction) and Take 20 (no penalty for failing; takes 20 times as long)
function takeN(id, n) {
  const ch = window.App.ch, V = window.App.V; const st = ch.stats.find((s) => s.id === id), sv = V.stats[id]; if (!st || !sv) return;
  const mod = st.display === 'score' ? sv.mod : sv.value, total = n + mod;
  UI.toast({ text: 'Take ' + n + ' on ' + st.name + ': ' + total, kind: 'gold', icon: 'dice-twenty-faces-twenty', sub: n === 20 ? 'Takes about 20 times as long (2 minutes for most checks). Only when failing has no penalty.' : 'Only when you aren’t threatened or distracted.' });
  if (window.Engine && window.Engine.log) try { window.Engine.log(ch, 'Take ' + n + ' on ' + st.name + ': ' + total); } catch (e) { /* the log is optional */ }
}
S35.takeN = takeN;

/* ---------- pickers ---------- */
const FEAT_FACETS = [
  ['Attack', /attack rolls?|\bon attacks?\b|to hit/i], ['Damage', /damage rolls?|extra damage|\bdamage\b.*bonus|bonus.*\bdamage\b/i], ['AC', /armor class|\bAC\b|dodge bonus/i],
  ['Saves', /saving throws?|fortitude|reflex save|will save/i], ['Skills', /\bon (all )?[A-Z][a-z]+( [A-Z][a-z]+)? (and [A-Z][a-z]+( [A-Z][a-z]+)? )?checks|skill checks?|\bskill\b|checks involving/], ['Initiative', /initiative/i], ['Hit points', /hit points/i],
  ['Spells', /\bspells?\b|caster level|spell-like/i], ['Speed', /speed|movement|feet farther|\bmove\b/i], ['Combat moves', /trip|disarm|grapple|bull rush|sunder|overrun|feint|charge|attacks? of opportunity/i],
  ['Ranged', /ranged|bow|crossbow|thrown|projectile/i], ['Two weapons', /two-weapon|two weapons|off hand|off-hand/i], ['Crits', /critical|threat range/i], ['Mounted', /mount(ed)?|ride/i], ['Turning', /turn(ing)? (or rebuke )?undead|rebuke/i],
];
S35.featFacets = (x) => { const t = (x.benefit || '') + ' ' + (x.normal || '') + ' ' + (x.name || ''); return FEAT_FACETS.filter(([, re]) => re.test(t)).map(([n]) => n); };
async function pickFromSRD(type, title, opts = {}) {
  await window.SRD.load(type);
  return new Promise((resolve) => {
    const list = window.SRD.list(type).filter(x=>(!x.referenceOnly||type==='feats'||(type==='spells'&&opts.supplements&&Object.keys(x.levels||{}).length)) && (!opts.filter || opts.filter(x)));
    const m = UI.modal({ title, icon: opts.icon || 'scroll-unfurled', cls: 'wide', onClose:()=>resolve(null), body: '<input class="in" id="pkQ" placeholder="Search…" autofocus><p id="pkCount" class="hint"></p><div class="pk35" id="pkL"></div><div class="row35"><button class="btn sm" id="pkPrev">Previous</button><button class="btn sm" id="pkNext">Next</button></div>', footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button>' });
    const L = m.querySelector('#pkL'), Q = m.querySelector('#pkQ');
    /* facets (feat finder): chips for what an entry improves, and "only ones I qualify for" */
    const facetOn = new Set(); let canOnly = false;
    if (opts.facets) {
      const bar = document.createElement('div'); bar.className = 'pk-facets';
      bar.innerHTML = '<span class="pk-fl">Improves</span>' + opts.facets.names.map((n) => '<button type="button" class="mini-btn" data-pkf="' + esc(n) + '">' + esc(n) + '</button>').join('') + (opts.status ? '<label class="pk-can"><input type="checkbox" id="pkCan"> Only ones I qualify for</label>' : '');
      Q.after(bar);
      bar.addEventListener('click', (ev) => { const b = ev.target.closest('[data-pkf]'); if (!b) return; const n = b.dataset.pkf; if (facetOn.has(n)) facetOn.delete(n); else facetOn.add(n); b.classList.toggle('on', facetOn.has(n)); page = 0; draw(); });
      const cb = bar.querySelector('#pkCan'); if (cb) cb.onchange = () => { canOnly = cb.checked; page = 0; draw(); };
    }
    const facetOk = (e) => { if (!opts.facets) return true; if (canOnly && opts.status) { const st = opts.status(e); if (st && !st.ok) return false; } if (!facetOn.size) return true; const t = opts.facets.of(e); return [...facetOn].every((n) => t.includes(n)); };
    let page=0;const PAGE=100,prev=m.querySelector('#pkPrev'),next=m.querySelector('#pkNext');
    const draw = () => {
      const q = Q.value.trim().toLowerCase();
      const matches=list.filter(e=>{if(!facetOk(e))return false;if(!q)return true;const words=[e.name,e.sourceBook,e.discipline,e.school,e.level,e.id,...(e.types||[])].filter(Boolean).join(' ').toLowerCase();return q.split(/[\s,\-]+/).filter(Boolean).every(w=>words.includes(w));});const total=Math.max(1,Math.ceil(matches.length/PAGE));page=Math.max(0,Math.min(page,total-1));const hits=matches.slice(page*PAGE,(page+1)*PAGE);m.querySelector('#pkCount').textContent=matches.length+' matches · page '+(page+1)+' / '+total;prev.disabled=page===0;next.disabled=page>=total-1;
      L.innerHTML = hits.map((e) => { const st = opts.status ? opts.status(e) : null; return '<button type="button" class="pk-i' + (st && !st.ok ? ' locked' : '') + '" data-id="' + esc(e.id) + '"><b>' + (st && !st.ok ? icon('padlock') + ' ' : '') + esc(e.name) + '</b><small>' + esc(opts.sub ? opts.sub(e) : '') + '</small>' + (st && !st.ok ? '<small class="miss">Needs ' + esc(st.missing.join(', ')) + '</small>' : '') + '</button>'; }).join('') || '<p class="hint">Nothing matches.</p>';
    };
    Q.oninput = ()=>{page=0;draw();};prev.onclick=()=>{page--;draw();};next.onclick=()=>{page++;draw();};draw();
    L.addEventListener('click', async (e) => {
      const b = e.target.closest('.pk-i'); if (!b) return;
      const ent = list.find((x) => x.id === b.dataset.id);
      if (!ent) return;
      if (b.classList.contains('locked') && !(await UI.confirm('You don’t meet everything for ' + ent.name, 'Add it anyway? (Story unlocks and homebrew are fine.)', 'Add anyway'))) { resolve(null); return; }
      UI._onClose=null; UI.closeModal(); resolve(ent);
    });
  });
}
S35.pickFromSRD = pickFromSRD;
/* feat prerequisites: what's missing (feats, scores, BAB, level, ranks, caster level) */
S35.featStatus = (ch, V, e) => {
  const pre = String(e.prereq || '').replace(/\.$/, ''); const missing = [], manual = [];
  if(e.src==='mythic-homebrew' && e.review && e.review.some(x=>/Incomplete|ends mid-sentence/i.test(x))) missing.push('DM review: incomplete source text');
  if(e.referenceOnly||e.automation&&/manual/i.test(e.automation))missing.push('DM review: full source prerequisites and manual effect');
  if (!pre) return { ok: missing.length===0, missing };
  const have = new Set(ch.features.filter((f) => f.kind === 'feat' || (f.origin && f.origin.type === 'feat')).map((f) => window.SRD.norm(f.name.replace(/\s*\(.*\)$/, ''))));
  const d = ch.d35, lv = D.level(d);
  if(e.src==='mythic-homebrew'&&e.name!==e.baseName&&ch.features.some(f=>f.origin&&f.origin.id!==e.id&&window.SRD.get('feats',f.origin.id)?.baseName===e.baseName)) missing.push('Alternative variant already selected (DM approval required)');
  for (let part of pre.split(/,\s*(?![^()]*\))|;\s*/)) {
    part = part.trim(); if (!part) continue;
    let mm;
    if ((mm = /^(Str|Dex|Con|Int|Wis|Cha)\s+(\d+)/i.exec(part))) { const a = mm[1].toLowerCase(); if ((V.stats[a] ? V.stats[a].perm : 0) < +mm[2]) missing.push(part); continue; }
    if ((mm = /base attack bonus\s*\+?(\d+)/i.exec(part))) { if ((V.stats.bab ? V.stats.bab.value : 0) < +mm[1]) missing.push('BAB +' + mm[1]); continue; }
    if ((mm = /(?:character level|^)(\d+)(?:st|nd|rd|th)?[- ]level|character level (\d+)/i.exec(part))) { const need = +(mm[1] || mm[2]); if (lv < need) missing.push('level ' + need + ' (you’re ' + lv + ')'); continue; }
    if ((mm = /manifester level\s*(\d+)/i.exec(part))) {if(Math.max(0,...(window.Psionics27?.classes(ch)||[]).map(x=>x.ml))<+mm[1])missing.push('manifester level '+mm[1]);continue;}
    if ((mm = /caster level (\d+)/i.exec(part))) { const cl = Math.max(0, ...D.spellInfo(ch, V).map((s) => s.cl)); if (cl < +mm[1]) missing.push('caster level ' + mm[1]); continue; }
    if ((mm = /^(.+?)\s+(\d+)\s+ranks?/i.exec(part))) { const key = E.slug(mm[1]); if (num((d.skills[key] || {}).ranks) < +mm[2]) missing.push(part); continue; }
    if ((mm = /^(fighter|wizard|cleric|rogue|monk|paladin|ranger|barbarian|bard|druid|sorcerer) level (\d+)/i.exec(part))) { const c = d.classes.filter((x) => (x.key || '').toLowerCase() === mm[1].toLowerCase()).reduce((s, x) => s + x.level, 0); if (c < +mm[2]) missing.push(part); continue; }
    const fn = window.SRD.norm(part.replace(/\s*\(.*\)$/, ''));
    if (window.SRD.list('feats').some((f) => window.SRD.norm(f.baseName || f.name) === fn)) {
      if (!have.has(fn)) missing.push(part);
      // strict (prestige classes): "Spell Focus (evocation)" needs that exact choice, which a bare name can't prove
      else if (e.strict && /\(.+\)/.test(part) && !ch.features.some((f) => window.SRD.norm(f.name) === window.SRD.norm(part))) manual.push(part);
      continue;
    }
    if(e.src==='mythic-homebrew') missing.push('DM verify: '+part);
    else if (e.strict) manual.push(part);
  }
  return { ok: !missing.length, missing, manual };
};

/* ---------- clicks on the sheet ---------- */
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-s35]'); if (!el || !window.App || !window.App.ch) return;
  const k = el.dataset.s35, v = el.dataset.v, ch = window.App.ch, V = window.App.V;
  if (el.tagName === 'SELECT' || (el.tagName === 'INPUT' && el.type !== 'checkbox')) return;
  e.preventDefault();
  switch (k) {
    case 'exhaust-fatigue': window.App.act('Fatigue',ev=>window.CampaignRules35.advance(window.App.ch,1,ev));break;
    case 'exhaust-direct': window.App.act('Exhaustion',ev=>window.CampaignRules35.advance(window.App.ch,2,ev));break;
    case 'exhaust-rest': {const h=Number(window.prompt('Hours of uninterrupted rest (only exhaustion recovery; does not advance the campaign clock or refresh resources)', '1'));if(Number.isFinite(h)&&h>0)window.App.act('Exhaustion recovery',ev=>window.CampaignRules35.recover(window.App.ch,h,ev));break;}
    case 'exhaust-clear': {if(window.Foundry.connected&&!window.Foundry.status.isGM){const n=window.CampaignRules35.stage(window.App.ch);if(n===4){UI.toast({text:'Fatal exhaustion requires DM resurrection',kind:'warn'});break;}if(n>0)window.Condition32?.request(['','fatigued','exhausted','severe_exhaustion'][n]);break;}if(await UI.confirm('DM-approved recovery?', 'Clear exhaustion only after DM approval. Fatal exhaustion requires resurrection; set HP separately.', 'Clear', true))window.App.act('DM-approved exhaustion clear',ev=>window.CampaignRules35.set(window.App.ch,0,ev,true));break;}
    case 'sub': UI.state.s35 = v; window.App.render(); break;
    case 'uimode': if (window.Adventure35) window.Adventure35.set(v === 'adventure' ? 'adventure' : 'classic'); break;
    case 'stat': if (ROLLABLE(v)) rollStat(v); else statEditor(v, el); break;
    case 'roll': if (e.altKey || e.ctrlKey || e.metaKey) takeN(v, e.altKey ? 10 : 20); else rollStat(v); break;
    case 'atk': window.Dice.attack(ch, V, v); break;
    case 'atk1': window.Dice.attack(ch, V, v, { single: true }); break;
    case 'hot': S35.toggleHotbar(v); break;
    case 'cs': edit((d) => { const s = d.skills[v] || (d.skills[v] = {}); const cur = D.isClassSkill(d, D.skillDefs(d).find((x) => x.key === v) || { key: v, label: v, name: v }); s.cs = !cur; }); break;
    case 'gestalt': edit((d) => { d.flags.gestalt = el.checked; }); break;
    case 'cls-rm': if (await UI.confirm('Remove ' + ch.d35.classes[+v].name + '?', 'Its levels, features and numbers go too.', 'Remove', true)) edit((d) => { d.classes.splice(+v, 1); }); break;
    case 'cls-side': edit((d) => { const c = d.classes[+v]; c.side = c.side === 'B' ? 'A' : 'B'; }); break;
    case 'la-buy': {
      const d0 = ch.d35, cc0 = D.calcClasses(d0), la = num(d0.race && d0.race.la), ecl = cc0.level + num(d0.race && d0.race.hd) + la, cost = (ecl - 1) * 1000;
      if (!(la > 0 && cc0.level >= 3 * la)) break;
      if (!(await UI.confirm('Reduce level adjustment to +' + (la - 1) + '?', 'You pay ' + cost.toLocaleString() + ' XP and your ECL drops to ' + (ecl - 1) + '. The rules don’t let you take this back (Undo still works here).', 'Pay ' + cost.toLocaleString() + ' XP'))) break;
      edit((d) => { d.xp = Math.max(0, Math.min(num(d.xp) - cost, 500 * ecl * (ecl - 1) - 1)); d.race.la = la - 1; d.race.laPaid = (d.race.laPaid || []).concat([{ from: la, xp: cost, at: new Date().toISOString().slice(0, 10) }]); });
      break;
    }
    case 'cls-save': { const [ci, k] = String(v).split('|'); edit((d) => { const c = d.classes[+ci]; if (!c || !c.def) return; const g = (c.def.goodSaves || []).slice(); D.setGoodSaves(c.def, g.includes(k) ? g.filter((x) => x !== k) : g.concat([k])); }); break; }
    case 'cls-add': { const e2 = await pickFromSRD('classes', 'Add a class', { icon: 'crown', sub: (c) => [c.kind, 'd' + (c.hd || '?'), (c.levels || '?') + ' levels', 'BAB ' + (c.bab || '?')].join(' · ') }); if (e2) edit((d) => { const c = D.classFromSRD(e2, 1); if (d.flags.gestalt) c.side = d.classes.filter((x) => x.side === 'B').length < d.classes.filter((x) => x.side !== 'B').length ? 'B' : 'A'; d.classes.push(c); }); break; }
    case 'cls-hb': S35.classEditor(null); break;
    case 'cls-edit': S35.classEditor(+v); break;
    case 'cls-doc': if (window.ClassDoc) window.ClassDoc.pick(); break;
    case 'race-pick': { const r = await pickFromSRD('races', 'Pick a race', { icon: 'person', filter: (x) => x.traits && x.traits.length > 2, sub: (x) => [x.size, x.speed + ' ft.', Object.entries(x.abil || {}).map(([a, n]) => sgn(n) + ' ' + a.toUpperCase()).join(' '), x.hd ? x.hd + ' racial HD' : '', x.la ? 'LA +' + x.la : '', x.monster ? 'monster as a race' : ''].filter(Boolean).join(' · ') }); if (r) edit((d) => { d.race = D.raceFromSRD(r); }); break; }
    case 'race-hb': S35.raceEditor(); break;
    case 'tpl-add': if (window.Templates35) window.Templates35.pick(); break;
    case 'tpl-rm': edit((d) => { d.templates.splice(+v, 1); }); break;
    case 'feat-add': { await window.SRD.load('feats'); const f = await pickFromSRD('feats', 'Add a feat', { icon: 'upgrade', filter: (x) => !window.SRD.optionalOff(x), sub: (x) => [x.types.join(', '), x.sourceBook||'', window.Rules33.status(x), x.src === 'ua' ? 'Unearthed Arcana' + (x.types.includes('Flaw') ? ': take a bonus feat for it' : x.types.includes('Trait') ? ': up to two, at 1st level' : '') : '', x.prereq ? 'Needs: ' + x.prereq : ''].filter(Boolean).join(' · '), status: (x) => S35.featStatus(ch, V, x), facets: { names: FEAT_FACETS.map(([n]) => n), of: S35.featFacets } });
      if (f) { const choice=await window.Rules33.choice(ch,f);if(choice===null||window.App.ch!==ch)return;window.App.edit(() => { ch.features.push(window.Rules33.makeFeat(ch,f,choice)); D.sync(ch); window.App.autoHotbar && window.App.autoHotbar(); }); } break; }
    case 'boon-add': S35.boonEditor(); break;
    case 'boon-oath': edit((d) => { const b = d.boons.find((x) => x.id === v); if (b) b.broken = !b.broken; }); break;
    case 'f-rm': { const f = ch.features.find((x) => x.id === v); if (f && await UI.confirm('Remove ' + f.name + '?', '', 'Remove', true)) window.App.edit(() => { ch.features = ch.features.filter((x) => x.id !== v); D.sync(ch); }); break; }
    case 'sp-add': S35.spellPicker(v); break;
    case 'def-add': { const kind = el.dataset.k; const t = await UI.prompt(kind === 'dr' ? 'Damage reduction (like 10/magic or 5/—)' : kind === 'er' ? 'Resistance (like fire 10)' : kind === 'immune' ? 'Immune to…' : kind === 'vuln' ? 'Vulnerable to… (like fire)' : 'Sense (like darkvision 60 ft.)', '', ''); if (t) edit((d) => { if (kind === 'dr') { const mm = /(\d+)\s*\/?\s*(.*)/.exec(t); d.dr.push({ amt: mm ? +mm[1] : 0, by: (mm && mm[2].trim()) || '—' }); } else if (kind === 'er') { const mm = /([a-z ]+?)\s*(\d+)/i.exec(t); d.er.push({ type: mm ? mm[1].trim() : t, amt: mm ? +mm[2] : 0 }); } else d[kind].push(t); }); break; }
    case 'sk-dim': S35.showDim = !S35.showDim; window.App && window.App.render && window.App.render(); break;
    case 'def-addmenu': {
      const go = (k) => () => { const b = document.createElement('button'); b.dataset.s35 = 'def-add'; b.dataset.k = k; b.style.display = 'none'; document.body.appendChild(b); b.click(); b.remove(); };
      const opts = [['dr', 'Damage reduction', 'shield'], ['er', 'Resistance', 'fire-shield'], ['immune', 'Immunity', 'checked-shield'], ['vuln', 'Vulnerability', 'broken-shield'], ['senses', 'Sense', 'eye-target']].map(([k, label, ic]) => ({ label, icon: ic, go: go(k) }));
      const V = window.App.V; if (!num(V.stats.sr && V.stats.sr.value)) opts.push({ label: 'Spell resistance', icon: 'magic-shield', go: () => statEditor('sr', el) });
      UI.menuPop('Add a defense or sense', opts, el); break;
    }
    case 'def-rm': edit((d) => { d[el.dataset.k].splice(+v, 1); }); break;
    case 'list-add': { const t = await UI.prompt('Add', '', ''); if (t) edit((d) => { d[el.dataset.k].push(t); }); break; }
    case 'list-rm': edit((d) => { d[el.dataset.k].splice(+v, 1); }); break;
    case 'sk-add': S35.skillAdd(); break;
    case 'sk-rm': edit((d) => { delete d.skills[v]; }); break;
    case 'speeds': S35.speedEditor(el); break;
    case 'neglevels': { const n = await UI.prompt('Negative levels', 'Each: −1 on attacks, saves, skills and checks, −5 max HP, and one lower effective level.', String(num(ch.d35.negLevels))); if (n != null) edit((d) => { d.negLevels = Math.max(0, Math.floor(Number(n) || 0)); }); break; }
    case 'nonlethal': { const n = await UI.prompt('Nonlethal damage', 'When it equals your current HP you’re staggered; more and you’re unconscious. It heals 1 per level each hour.', String(num(ch.d35.hp.nonlethal))); if (n != null) edit((d) => { d.hp.nonlethal = Math.max(0, Math.floor(Number(n) || 0)); }); break; }
    case 'abildmg': S35.abilDamageEditor(el); break;
    case 'levelup': if (window.LevelUp) window.LevelUp.open(); break;
    case 'hblib': if (window.HBLib) window.HBLib.open('feats'); break;
  }
});
document.addEventListener('contextmenu', (e) => {
  const el = e.target.closest('[data-s35="stat"], [data-s35="roll"]'); if (!el || !window.App || !window.App.ch) return;
  e.preventDefault(); statEditor(el.dataset.v, el);
});
document.addEventListener('change', (e) => {
  const el = e.target; if (!window.App || !window.App.ch || !window.App.ch.d35) return;
  if (el.matches('[data-s35p]')) { const path = el.dataset.s35p; const val = el.type === 'number' ? Number(el.value) || 0 : el.value; edit((d) => { E.setPath(d, path, val); }); return; }
  if (el.matches('[data-s35="cls-cast"]')) { edit((d) => { const c = d.classes[+el.dataset.v]; if (c && c.def && c.def.cast) { c.def.cast.abil = el.value; c.def.cast.arcane = el.value !== 'wis'; } }); return; }
  if (el.matches('[data-s35="cls-lv"]')) { edit((d) => { const cls=d.classes[+el.dataset.v];cls.level = Math.min(cls.def.maxLevel||Infinity,Math.max(0, Math.floor(Number(el.value) || 0))); }); return; }
  if (el.matches('[data-s35="size"]')) { edit((d) => { d.size = el.value; }); return; }
  if (el.matches('[data-s35="size-abil"]')) { edit((d) => { d.sizeAbil = el.checked; }); return; }
  if (el.matches('[data-s35="gestalt"]')) { edit((d) => { d.flags.gestalt = el.checked; }); }
});

/* ---------- editors ---------- */
S35.toggleHotbar = (fid) => {
  const ch = window.App.ch;
  window.App.edit(() => {
    const at = (ch.hotbar || []).findIndex((s) => s && s.id === fid);
    if (at >= 0) { ch.hotbar[at] = null; UI.toast({ text: 'Removed from your hotbar', kind: 'fade' }); return; }
    if (window.App.hotbarAdd('f', fid)) UI.toast({ text: 'Added to your hotbar', kind: 'gold' });
  }, { undo: false });
};
S35.speedEditor = (anchor) => {
  const d = window.App.ch.d35;
  const p = UI.pop('<h4>Speeds</h4><div class="numpad">' + [['land', 'Land (blank = from race)'], ['swim', 'Swim'], ['climb', 'Climb'], ['fly', 'Fly'], ['burrow', 'Burrow']].map(([k, l]) => '<label class="fld"><span>' + l + '</span><input class="in" type="number" step="5" value="' + (d.speed[k] == null ? '' : d.speed[k]) + '" data-k="' + k + '"></label>').join('') +
    '<label class="fld"><span>Fly maneuverability</span><select class="in" id="spMan">' + ['clumsy', 'poor', 'average', 'good', 'perfect'].map((x) => '<option' + (d.speed.flyMan === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></label><button type="button" class="btn primary sm" id="spOk">Done</button></div>', anchor);
  p.querySelector('#spOk').onclick = () => { const vals = [...p.querySelectorAll('input[data-k]')].map((i) => [i.dataset.k, i.value === '' ? null : Number(i.value) || 0]); const man = p.querySelector('#spMan').value; UI.closePop(); edit((dd) => { for (const [k, v] of vals) dd.speed[k] = k === 'land' ? v : (v || 0); dd.speed.flyMan = man; }); };
};
S35.abilDamageEditor = (anchor) => {
  const d = window.App.ch.d35;
  const p = UI.pop('<h4>Ability damage and drain</h4><table class="t35"><thead><tr><th></th><th>Damage</th><th>Drain</th></tr></thead><tbody>' + D.ABIL.map((a) => '<tr><th>' + D.ABIL_ABBR[a] + '</th><td><input class="in sm" type="number" min="0" value="' + num(d.abil[a].damage) + '" data-a="' + a + '" data-k="damage"></td><td><input class="in sm" type="number" min="0" value="' + num(d.abil[a].drain) + '" data-a="' + a + '" data-k="drain"></td></tr>').join('') + '</tbody></table><p class="hint">Damage heals 1 point a day (more with rest); drain needs restoration.</p><button type="button" class="btn primary sm" id="adOk">Done</button>', anchor);
  p.querySelector('#adOk').onclick = () => { const vals = [...p.querySelectorAll('input[data-a]')].map((i) => [i.dataset.a, i.dataset.k, Math.max(0, Number(i.value) || 0)]); UI.closePop(); edit((dd) => { for (const [a, k, v] of vals) dd.abil[a][k] = v; }); };
};
S35.skillAdd = async () => {
  const fam = await new Promise((res) => UI.menuPop('Add a skill', [['craft', 'Craft (…)'], ['perform', 'Perform (…)'], ['profession', 'Profession (…)'], ['knowledge', 'Knowledge (…)'], ['custom', 'Homebrew skill']].map(([k, l]) => ({ label: l, go: () => res(k) })), null));
  const name = await UI.prompt(fam === 'custom' ? 'Skill name' : 'Which one?', fam === 'custom' ? 'Like Concentration (chakra) or Sailing' : 'Like alchemy, oratory, sailor, history', '');
  if (!name) return;
  edit((d) => { if (fam === 'custom') d.skills[E.slug(name)] = { name, custom: true, abil: 'int', ranks: 0 }; else d.skills[fam + '_' + E.slug(name)] = { sub: name, ranks: 0 }; });
};
S35.boonEditor = () => {
  const m = UI.modal({ title: 'Add a boon or blessing', icon: 'laurel-crown', cls: 'narrow', body: '<label class="fld"><span>Name</span><input class="in" id="boN" placeholder="Covenant of the Dark Moon"></label><label class="fld"><span>What it does</span><textarea class="in" id="boT" rows="3" placeholder="+2 to all ability scores; +4 sacred bonus on Will saves"></textarea></label><label class="fld"><span>Oaths (one per line; breaking one switches it off)</span><textarea class="in" id="boO" rows="2" placeholder="Never retreat from a duel"></textarea></label>',
    footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="boGo">Add</button>' });
  m.querySelector('#boGo').onclick = () => { const name = m.querySelector('#boN').value.trim(); if (!name) return; const text = m.querySelector('#boT').value.trim(), oaths = m.querySelector('#boO').value.split('\n').map((x) => x.trim()).filter(Boolean); UI.closeModal(); edit((d) => { d.boons.push({ id: E.uid('b'), name, text, oaths, broken: false }); }); };
};
S35.raceEditor = () => {
  const d = window.App.ch.d35, r = d.race && d.race.homebrew ? d.race : null;
  const m = UI.modal({ title: 'Homebrew race', icon: 'person', body: '<div class="grid2"><label class="fld"><span>Name</span><input class="in" id="rN" value="' + esc(r ? r.name : '') + '" placeholder="Vanara"></label><label class="fld"><span>Size</span><select class="in" id="rS">' + D.SIZES.map((s) => '<option' + ((r ? r.size : 'Medium') === s.name ? ' selected' : '') + '>' + s.name + '</option>').join('') + '</select></label><label class="fld"><span>Land speed</span><input class="in" id="rV" type="number" step="5" value="' + (r ? r.speed : 30) + '"></label><label class="fld"><span>Level adjustment</span><input class="in" id="rL" type="number" value="' + (r ? num(r.la) : 0) + '"></label></div>' +
    '<div class="grid3">' + D.ABIL.map((a) => '<label class="fld"><span>' + D.ABIL_ABBR[a] + '</span><input class="in" type="number" data-ab="' + a + '" value="' + num(r && r.abil[a]) + '"></label>').join('') + '</div><label class="fld"><span>Traits (one per line; numbers like "+2 racial bonus on Climb checks" work automatically)</span><textarea class="in" id="rT" rows="5">' + esc(r ? r.traits.join('\n') : '') + '</textarea></label><label class="fld"><span>Body parts it adds (comma separated)</span><input class="in" id="rP" value="' + esc(r && r.parts ? r.parts.join(', ') : '') + '" placeholder="tail, wings, horns"></label>',
    footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="rGo">Save race</button>' });
  m.querySelector('#rGo').onclick = () => {
    const nr = { id: 'hb-' + E.slug(m.querySelector('#rN').value || 'race'), name: m.querySelector('#rN').value.trim() || 'Homebrew race', size: m.querySelector('#rS').value, speed: Number(m.querySelector('#rV').value) || 30, la: Number(m.querySelector('#rL').value) || 0,
      abil: Object.fromEntries([...m.querySelectorAll('[data-ab]')].map((i) => [i.dataset.ab, Number(i.value) || 0]).filter(([, v]) => v)), traits: m.querySelector('#rT').value.split('\n').map((x) => x.trim()).filter(Boolean), parts: m.querySelector('#rP').value.split(',').map((x) => x.trim()).filter(Boolean), homebrew: true, src: 'custom' };
    UI.closeModal(); edit((dd) => { dd.race = nr; });
  };
};
S35.classEditor = (idx) => {
  const d = window.App.ch.d35; const c = idx != null ? d.classes[idx] : null; const def = c ? c.def : { hd: 8, skillPts: 2, babProg: 'average', fortProg: 'poor', refProg: 'poor', willProg: 'good', classSkills: [], table: [] };
  const sel = (id, cur, opts) => '<select class="in" id="' + id + '">' + opts.map((o) => '<option value="' + o + '"' + (cur === o ? ' selected' : '') + '>' + o + '</option>').join('') + '</select>';
  const rows = (def.table || []).map((r) => [r.lvl, r.bab, r.fort, r.ref, r.will, r.special || '', Object.entries(r.cols || {}).map(([k, v]) => k + '=' + v).join('; ')].join(' | ')).join('\n');
  const parseTable=text=>text.split('\n').filter(ln=>ln.trim()).map(ln=>{const p=ln.split('|').map(x=>x.trim());if(!/^\d+$/.test(p[0]||''))throw Error('Invalid level row: '+ln);return {lvl:+p[0],bab:p[1]||'',fort:p[2]||'',ref:p[3]||'',will:p[4]||'',special:p[5]||'',cols:Object.fromEntries(String(p[6]||'').split(';').map(x=>x.split('=').map(y=>y.trim())).filter(x=>x[0]&&x[1]))};});
  const featureText=(def.features || []).map((f) => f.name + (f.lvl ? ' (' + f.lvl + ')' : '') + ': ' + f.text).join('\n\n');
  const resourcesText=JSON.stringify(def.resources||[],null,2);
  const resourceFields=(def.resources||[]).map((r,i)=>'<div class="s35-card"><b>'+esc(r.name)+'</b><div class="grid3">'+[['max','Maximum'],['step','Points per bonus step'],['roundCap','Gain cap per round'],['permanentAt','Permanent maximum at level'],['idleRounds','Idle rounds before reset']].map(([k,label])=>'<label class="fld"><span>'+label+'</span><input type="number" min="0" class="in" data-res="'+i+'" data-rkey="'+k+'" value="'+esc(r[k]??0)+'"></label>').join('')+'</div><div class="grid3">'+(r.events||[]).map((e,j)=>'<label class="fld"><span>'+esc(e.name)+'</span><input type="number" min="0" class="in" data-res="'+i+'" data-event="'+j+'" value="'+esc(e.amount)+'"></label>').join('')+'</div></div>').join('');
  const m = UI.modal({ title: c ? 'Edit ' + c.name : 'Homebrew class', icon: 'crown', cls: 'wide', body: '<div class="grid3"><label class="fld"><span>Name</span><input class="in" id="cN" value="' + esc(c ? c.name : '') + '"></label><label class="fld"><span>Hit die</span>' + sel('cH', 'd' + (def.hd || 8), ['d4', 'd6', 'd8', 'd10', 'd12', 'd20']) + '</label><label class="fld"><span>Skill points per level</span><input class="in" id="cP" type="number" value="' + D.skillBase(def) + '"></label>' +
    '<label class="fld"><span>BAB</span>' + sel('cB', def.babProg || 'average', ['good', 'average', 'poor']) + '</label><label class="fld"><span>Fortitude</span>' + sel('cF', def.fortProg || 'poor', ['good', 'poor']) + '</label><label class="fld"><span>Reflex</span>' + sel('cR', def.refProg || 'poor', ['good', 'poor']) + '</label><label class="fld"><span>Will</span>' + sel('cW', def.willProg || 'good', ['good', 'poor']) + '</label>' +
    '<label class="fld"><span>Casting ability</span>' + sel('cC', def.cast ? def.cast.abil : 'none', ['none', 'int', 'wis', 'cha']) + '</label><label class="fld"><span>Casting</span>' + sel('cT', def.cast ? def.cast.type : 'prepared', ['prepared', 'spontaneous']) + '</label><label class="fld"><span>Magic (arcane spells can fail in armor)</span>' + sel('cK', def.cast && def.cast.arcane === true ? 'arcane' : def.cast && def.cast.arcane === false ? 'divine' : 'guess', ['guess', 'arcane', 'divine']) + '</label></div>' +
    '<label class="fld"><span>Class skills (comma separated)</span><input class="in" id="cS" value="' + esc((def.classSkills || []).join(', ')) + '"></label><label class="fld"><span>Level table (optional, one level per line: Lvl | BAB | Fort | Ref | Will | Special | extra columns like AC=+1; Speed=+10 ft)</span><textarea class="in" id="cTab" rows="8" placeholder="1 | +1 | +2 | +2 | +2 | Martial training | AC=+0; Unarmed=1d6">' + esc(rows) + '</textarea></label>' + '<details open><summary>Class table mechanics</summary><div id="cMap">'+window.TableRules.render(def.table||[],def.columnRules||[],window.App.ch,esc)+'</div><button type="button" class="btn sm" id="cMapRefresh">Refresh columns from table</button><label class="check"><input type="checkbox" id="cExplicit" '+(def.explicitColumnMappings?'checked':'')+'> Use approved mappings only (disable legacy automatic AC / speed column guesses)</label></details>' +
    '<label class="fld"><span>Features (one per paragraph: "Name (level): text")</span><textarea class="in" id="cFt" rows="6">' + esc(featureText) + '</textarea></label><label class="fld"><span>Maximum class level (0 = no explicit cap)</span><input class="in" type="number" min="0" id="cMax" value="' + esc(def.maxLevel||0) + '"></label>' + ((def.weaponProgressions||[]).length?'<label class="check"><input type="checkbox" id="cWp" '+(def.applyWeaponProgression!==false?'checked':'')+'> Apply imported weapon scaling to matching equipped weapons</label>':'') + resourceFields + '<details><summary>Advanced resource rules</summary><p class="hint">Edit existing resource tables and event amounts here. Use the ability editor for ordinary custom bonuses and triggers. If the JSON is edited, it takes priority over the basic resource fields above. Changes are local to this character.</p><textarea class="in" id="cRes" rows="12">' + esc(resourcesText) + '</textarea></details><label class="fld"><span>Notes for the AI</span><textarea class="in" id="cNo" rows="2">' + esc(c ? c.note || '' : '') + '</textarea></label>',
    footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="cGo">Save class</button>' });
  const mapBox=m.querySelector('#cMap');
  m.querySelector('#cMapRefresh').onclick=()=>{try{const table=parseTable(m.querySelector('#cTab').value);const old=[...mapBox.querySelectorAll('[data-map]')].map(n=>{const r={column:n.dataset.column};for(const el of n.querySelectorAll('[data-m]'))r[el.dataset.m]=el.value;return r;});mapBox.innerHTML=window.TableRules.render(table,old,window.App.ch,esc);}catch(e){UI.toast({text:'Check the table',sub:e.message,kind:'bad'});}};
  m.querySelector('#cGo').onclick = () => {
    const g = (id) => m.querySelector('#' + id).value;
    let table,columnRules;try{table=parseTable(g('cTab'));columnRules=window.TableRules.collect(mapBox,table,window.App.ch);if(table.some(r=>['bab','fort','ref','will'].some(k=>r[k]&&!/^[-+]?\d+(?:\/[-+]?\d+)*$/.test(r[k]))))throw Error('BAB and save values must be numeric.');}catch(e){UI.toast({text:'Class table not saved',sub:e.message,kind:'bad'});return;}
    const features = g('cFt')===featureText ? E.clone(def.features||[]) : g('cFt').split(/\n\s*\n(?=[^\n:]+\s*\(\d+\)\s*:)/).map((blk) => { const mm = /^([^\n]+?)(?:\s*\((\d+)\))?\s*:\s*([\s\S]*)$/.exec(blk.trim()); if(!mm)return null;const old=(def.features||[]).find(f=>f.name.toLowerCase()===mm[1].trim().toLowerCase());return Object.assign({},old||{},{name:mm[1].trim(),lvl:mm[2]?+mm[2]:old?.lvl||null,text:mm[3].trim()}); }).filter(Boolean);
    let resources;try{resources=JSON.parse(g('cRes'));if(g('cRes')===resourcesText)for(const el of m.querySelectorAll('[data-res]')){const r=resources[+el.dataset.res];if(el.dataset.event!==undefined)r.events[+el.dataset.event].amount=Number(el.value);else r[el.dataset.rkey]=Number(el.value);}if(!Array.isArray(resources)||resources.some(r=>!r.name||!r.abbr||!Number.isFinite(r.max)||r.max<1||!Number.isFinite(r.step)||r.step<1||!Number.isFinite(r.roundCap)||r.roundCap<0||!Array.isArray(r.ranges)||!r.ranges.length||r.ranges.some(x=>!Number.isInteger(x.min)||!Number.isInteger(x.max)||x.min<1||x.max<x.min||['str','attack','ac','saves','dr'].some(k=>!Number.isFinite(x[k])) )||!Array.isArray(r.events)||r.events.some(e=>!e.event||!e.name||!Number.isFinite(e.amount)||e.amount<0)))throw Error('Invalid resource rules');}catch(err){UI.toast({text:'Resource rules not saved',sub:err.message,kind:'bad'});return;}
    if(new Set(table.map(r=>r.lvl)).size!==table.length||table.some(r=>r.lvl<1)){UI.toast({text:'Level table must have unique positive levels',kind:'bad'});return;}
    const maxLevel=Math.max(0,Math.floor(Number(g('cMax'))||0));if(maxLevel&&c&&c.level>maxLevel){UI.toast({text:'Class cap cannot be below current level',kind:'bad'});return;}

    const nd = Object.assign({}, def, { hd: +g('cH').slice(1), skillPts: Math.max(0,Number(g('cP'))||0), babProg: g('cB'), fortProg: g('cF'), refProg: g('cR'), willProg: g('cW'), classSkills: g('cS').split(',').map((x) => x.trim()).filter(Boolean), table, features, resources, columnRules, explicitColumnMappings:m.querySelector('#cExplicit').checked, applyWeaponProgression:m.querySelector('#cWp')?m.querySelector('#cWp').checked:def.applyWeaponProgression, maxLevel: maxLevel||undefined, cast: g('cC') === 'none' ? null : (() => { const c = Object.assign({}, def.cast || {}, { abil: g('cC'), type: g('cT') }); if (g('cK') === 'guess') delete c.arcane; else c.arcane = g('cK') === 'arcane'; return c; })() });
    UI.closeModal();
    edit((dd) => { if (c) { Object.assign(c, { name: g('cN').trim() || c.name, def: nd, note: g('cNo'), src:'custom', homebrew:true }); } else dd.classes.push({ id: E.uid('cl'), key: 'hb-' + E.slug(g('cN') || 'class'), name: g('cN').trim() || 'Homebrew class', level: 1, homebrew: true, src: 'custom', def: nd, note: g('cNo'), side: dd.flags.gestalt ? 'A' : undefined }); });
  };
};
S35.spellPicker = async (ck) => {
  const ch = window.App.ch, V = window.App.V; const info = D.spellInfo(ch, V).find((s) => s.ck === ck); if (!info) return;
  await window.SRD.load('spells');
  const list = (info.cast.list || '').split('/');
  const lvlOf = (e) => { const lv = e.levels || {}; for (const k of Object.keys(lv)) if (list.some((l) => k.toLowerCase().split('/').includes(l.toLowerCase())) || k.toLowerCase() === (info.cast.list || '').toLowerCase()) return lv[k]; return null; };
  const e = await pickFromSRD('spells', info.cls.name + ' spells', { icon: 'spell-book', filter: (x) => !info.cast.list || lvlOf(x) != null, sub: (x) => ['level ' + lvlOf(x), x.school, x.range, x.dur].filter(Boolean).join(' · ') });
  if (!e) return;
  const L = lvlOf(e) ?? 0;
  window.App.edit(() => { const f = window.FX35.spellFeature(e, { cls: ck, level: L, pool: 'slot_' + ck + '_' + L }); ch.features.push(f); window.App.hotbarAdd && window.App.hotbarAdd('f', f.id, true); });
};
})();

;(function(root){
'use strict';
const UI=root.UI, D=root.D35, R=root.Rules33, E=root.Engine, S=root.SRD, FX=root.FX35, esc=UI.esc;
const opt=(id,name,sel)=>'<option value="'+esc(id)+'"'+(sel===id?' selected':'')+'>'+esc(name)+'</option>';
const choiceType=f=>FX.FEATS[f.origin?.id]?.('')?.needsChoice;
R.choice=(ch,entry,current='')=>new Promise(resolve=>{
 const kind=FX.FEATS[entry.id]?.('')?.needsChoice;
 if(!kind)return resolve('');
 if(kind==='three trained skills'){
  const valid=ch.stats.filter(s=>s.id?.startsWith('sk_')&&+ch.d35.skills?.[s.id.slice(3)]?.ranks>0);
  const selected=current.split(',');
  if(valid.length<3){UI.toast({text:'Assign ranks in at least three skills first.',kind:'warn'});return resolve(null);}
  const m=UI.modal({title:entry.name,cls:'narrow',body:'<p>Choose three trained skills. Each gains a +2 competence bonus while focused.</p>'+valid.map(s=>'<label class="check"><input type="checkbox" data-fskill33="'+esc(s.id)+'" '+(selected.includes(s.id)?'checked':'')+'> '+esc(s.name)+'</label>').join(''),onClose:()=>resolve(null),footer:'<button data-close class="btn ghost">Cancel</button><button id="pick33" class="btn primary">Apply</button>'});
  m.querySelector('#pick33').onclick=()=>{const ids=Array.from(m.querySelectorAll('[data-fskill33]:checked'),t=>t.dataset.fskill33);if(ids.length!==3)return UI.toast({text:'Choose exactly three skills',kind:'warn'});UI._onClose=null;UI.closeModal();resolve(ids.join(','));};return;
 }
 const classType=kind==='casting class'?'cast':kind==='manifesting class'?'psi':'';
 const values=classType?ch.d35.classes.filter(c=>c.def?.[classType]?.abil).map(c=>[c.id,c.name+' '+c.level]):
  kind==='energy'?['fire','cold','electricity','sonic'].map(k=>[k,k]):kind==='school'?D.SCHOOLS.map(k=>[k,k]):kind==='domain'?S.list('domains').map(e=>[e.id,e.name]):null;
 let pick=values&&values.length?'<select id="ruleChoice33" class="in">'+values.map(([k,n])=>opt(k,n,current)).join('')+'</select>':'<input class="in" id="ruleChoice33" value="'+esc(current)+'" maxlength="100" autofocus>';
 const modal=UI.modal({title:entry.name,cls:'narrow',body:'<label class="fld">Choose '+esc(kind)+pick+'</label>',onClose:()=>resolve(null),footer:'<button data-close class="btn ghost">Cancel</button><button class="btn primary" id="ruleAccept33">Apply</button>'});
 modal.querySelector('#ruleAccept33').onclick=()=>{const v=modal.querySelector('#ruleChoice33').value.trim();if(!v)return;UI._onClose=null;resolve(v);UI.closeModal();};
});
R.choiceLabel=(ch,choice)=>choice?.startsWith('sk_')?choice.split(',').map(k=>ch.stats.find(s=>s.id===k)?.name||k).join(', '):ch.d35.classes.find(c=>c.id===choice)?.name||choice;
R.choiceButton=(ch,f)=>{
 if(f.origin?.type!=='feat')return '';
 const k=choiceType(f),e=S.get('feats',f.origin.id);
 return (e?'<small>'+esc(R.status(e))+'</small>':'')+(k?'<button class="mini-btn" data-bind33="'+esc(f.id)+'">'+esc(R.choiceLabel(ch,f.origin.choice)||'Choose '+k)+'</button>':'');
};
R.makeFeat=(ch,entry,choice)=>{
 const f=FX.featFeature(entry,choice);
 if(['casting class','manifesting class','domain','three trained skills'].includes(choiceType(f)))f.name=entry.name;
 return f;
};
function editor(ch){
 const sources=ch.features.filter(f=>['passive','toggle'].includes(f.mode)&&!['condition','tactic','rules33'].includes(f.origin?.type)).sort((a,b)=>a.name.localeCompare(b.name));
 const targets=ch.stats.filter(s=>s.id&&s.name).sort((a,b)=>a.name.localeCompare(b.name));
 const rules=ch.d35.rules33||[];
 const sourceName=r=>sources.find(f=>f.id===r.source&&r.key===(f.origin?.id||''))?.name||'Missing source';
 const scaleName=r=>r.scale==='hd'?'HD':ch.d35.classes.find(c=>c.id===r.scale)?.name||'missing class';
 const field=(t,id,body)=>'<label class="fld"><span>'+esc(t)+'</span><select class="in" id="'+id+'">'+body+'</select></label>';
 const input=(t,id,v,min)=>'<label class="fld"><span>'+esc(t)+'</span><input class="in" type="number" step="1" min="'+min+'" max="1000" id="'+id+'" value="'+v+'"></label>';
 let body='<p class="hint">Bonuses apply while a passive feature is enabled or a toggle is active. Check the current total first to avoid adding a bonus twice.</p>';
 body+=rules.map(r=>'<div class="row35"><span class="grow">'+esc(sourceName(r))+' → '+esc(targets.find(t=>t.id===r.target)?.name||r.target)+' '+E.signed(r.flat)+(r.scale?' '+E.signed(r.inc)+' every '+r.step+' '+esc(scaleName(r)):'')+' · '+esc(r.type)+'</span><button class="mini-btn" data-drop33="'+esc(r.id)+'">Remove</button></div>').join('');
 body+=field('Source feature','ruleSrc',sources.map(f=>opt(f.id,f.name+' · '+(f.cat||f.kind))).join(''))+field('Statistic','ruleTarget',targets.map(s=>opt(s.id,s.name,s.id==='ac'?s.id:'')).join(''))+
 '<div class="grid2">'+field('Bonus type','ruleType',ch.bonusTypes.map(b=>opt(b.id,b.name,'untyped')).join(''))+input('Flat amount','ruleAmount',1,-1000)+'</div>'+
 field('Scale by','ruleScale',opt('','Fixed amount')+opt('hd','Total Hit Dice')+ch.d35.classes.map(c=>opt(c.id,c.name)).join(''))+'<div id="ruleSteps" class="grid2">'+input('Additional amount','ruleExtra',1,-1000)+input('Every N levels','ruleEvery',1,1)+'</div><p id="rulePreview" class="hint"></p>';
 const m=UI.modal({title:'Linked bonuses',body,footer:'<button class="btn ghost" data-close>Close</button><button class="btn primary" id="ruleAdd">Add bonus</button>'});
 const el=id=>m.querySelector('#'+id),val=id=>el(id).value;
 function read(){
  const f=sources.find(z=>z.id===val('ruleSrc')),scale=val('ruleScale');
  if(!f||!val('ruleTarget'))throw Error('Choose a feature and a statistic.');
  const fields=['ruleAmount','ruleExtra','ruleEvery'];
  if(fields.some(k=>val(k)===''||!Number.isSafeInteger(+val(k))||Math.abs(+val(k))>1000)||+val('ruleEvery')<1)throw Error('Use whole numbers. Level interval must be positive.');
  const flat=+val('ruleAmount'),inc=+val('ruleExtra'),step=+val('ruleEvery');
  const L=scale==='hd'?R.hd(ch):ch.d35.classes.find(c=>c.id===scale)?.level||0;
  el('ruleSteps').style.display=scale?'':'none';
  el('rulePreview').textContent='Current bonus when active '+E.signed(flat+Math.floor(L/step)*inc);
  return {source:f.id,key:f.origin?.id||'',target:val('ruleTarget'),type:val('ruleType'),flat,scale,inc,step};
 }
 const update=()=>{try{read();el('ruleAdd').disabled=false}catch(e){el('rulePreview').textContent=e.message;el('ruleAdd').disabled=true;}};
 m.addEventListener('input',update);m.addEventListener('change',update);update();
 m.addEventListener('click',event=>{
  if(root.App.ch!==ch)return;
  const id=event.target.closest('[data-drop33]')?.dataset.drop33;
  if(id){UI.closeModal();root.App.edit(c=>{c.d35.rules33=rules.filter(r=>r.id!==id)});editor(ch);}
 });
 el('ruleAdd').onclick=()=>{if(root.App.ch!==ch)return;const r=read();UI.closeModal();root.App.edit(c=>{c.d35.rules33=rules.concat({...r,id:E.uid('r')})});};
}
document.addEventListener('click',async event=>{
 const b=event.target.closest?.('[data-bind33],[data-links33]'),ch=root.App?.ch;if(!b||!ch?.d35)return;
 if(b.hasAttribute('data-links33'))return editor(ch);
 const f=ch.features.find(f=>f.id===b.dataset.bind33),entry=S.get('feats',f?.origin?.id);if(!entry)return;
 const value=await R.choice(ch,entry,f.origin.choice||'');if(!value||root.App.ch!==ch||!ch.features.includes(f))return;
 root.App.edit(()=>{
  const fresh=R.makeFeat(ch,entry,value),old=FX.featFeature(entry,f.origin.choice||'');
  const keep=f.mods.filter(m=>!m.r33&&!old.mods.some(o=>o.t===m.t&&o.v===m.v&&o.bt===m.bt));
  f.mods=[...fresh.mods,...keep];f.origin.choice=value;f.origin.flags=fresh.origin.flags;f.name=fresh.name;
 });
});
})(window);
