/* Board views: Sheet (overview, stats, pools, attacks, rules, kits), Abilities, Notes. */
(function () {
'use strict';
const E = window.Engine, UI = window.UI;
const esc = UI.esc, icon = UI.icon, glyph = UI.glyph, nfmt = UI.nfmt;
const views = (UI.views = {});
const opt = (v, label, cur) => '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(label) + '</option>';
UI.opt = opt;

views.sheet = (ch, V) => {
  if (ch.d35 && window.Sheet35) return window.Sheet35.view(ch, V);
  const sub = UI.state.sheetSub;
  const nav = [['overview', 'Overview'], ['stats', 'Stats'], ['pools', 'Pools & HP'], ['attacks', 'Attacks'], ['rules', 'Rules'], ['kits', 'Starter kits']];
  const body = (SUBS[sub] || SUBS.overview)(ch, V);
  return '<div class="sheet"><nav class="subnav" aria-label="Sheet sections">' + nav.map(([k, l]) => '<button type="button" class="' + (k === sub ? 'on' : '') + '" data-a="sheet-sub" data-id="' + k + '">' + l + '</button>').join('') + '</nav><div class="sheet-main">' + body + '</div></div>';
};
const SUBS = {};
UI.sheetSubs = SUBS;
SUBS.overview = (ch) => {
  const initial = (ch.name || '?').trim().charAt(0).toUpperCase();
  let h = '<section class="panel"><h2>' + icon('crown') + 'Character</h2><div class="sheet-head"><div class="big-portrait" data-a="portrait" role="button" tabindex="0" style="background-image:' + UI.cssUrl(ch.portrait) + '">' + (ch.portrait ? '' : initial) + '</div><div class="grid2">' +
    '<label class="fld"><span>Name</span><input class="in" data-ch="name" value="' + esc(ch.name) + '"></label>' +
    '<label class="fld"><span>Subtitle</span><input class="in" data-ch="subtitle" value="' + esc(ch.subtitle) + '" placeholder="Level 12 Wizard" title="Leave empty to follow your race and classes automatically"></label></div></div>';
  h += '<div class="sec-title">Details<span class="grow"></span><button type="button" class="mini-btn" data-a="info-add">' + glyph('plus') + ' Add</button></div><div class="info-grid">';
  ch.info.forEach((it, i) => {
    h += '<div class="lrow" style="grid-template-columns:minmax(0,1fr) auto"><label class="fld"><input class="in" data-info="' + i + '.k" value="' + esc(it.k) + '" aria-label="Label" style="min-height:30px;font-size:13px;padding:4px 8px"><input class="in" data-info="' + i + '.v" value="' + esc(it.v) + '" aria-label="Value"></label><button type="button" class="mini-btn danger rm" data-a="info-rm" data-id="' + i + '" aria-label="Remove">' + glyph('x') + '</button></div>';
  });
  if (!ch.info.length) h += '<p class="empty">Race, class, alignment, deity, player… anything you like.</p>';
  h += '</div></section>';
  const forms = ch.features.filter((f) => f.portrait);
  h += '<section class="panel"><h2>' + icon('mirror-mirror') + 'Form portraits</h2><p class="empty" style="padding-top:0">Give any ability its own picture (open it in <b>Abilities</b> → Edit → Form portrait). While that ability is on, the HUD portrait swaps to it.</p><div class="chips">' +
    (forms.length ? forms.map((f) => '<button type="button" class="chip" data-a="edit-f" data-id="' + esc(f.id) + '"><span class="mini-portrait" style="width:22px;height:22px;background-image:' + UI.cssUrl(f.portrait) + '"></span>' + esc(f.name) + '</button>').join('') : '') + '</div></section>';
  h += '<section class="panel"><h2>' + icon('cancel') + 'Housekeeping</h2><div class="chips"><button type="button" class="btn sm" data-a="reset-combat">Reset combat state</button><button type="button" class="btn sm" data-a="clear-log">Clear log</button><button type="button" class="btn sm" data-a="export">' + glyph('copy') + ' Export JSON</button><button type="button" class="btn sm danger" data-a="del-char">Delete character</button></div></section>';
  return h;
};
SUBS.stats = (ch, V) => {
  let h = '<section class="panel"><h2>' + icon('upgrade') + 'Stats <small>base + formula + active effects = total</small><span class="grow"></span><button type="button" class="btn sm" data-a="new-s">' + glyph('plus') + ' New stat</button></h2>';
  if (!ch.stats.length) h += '<p class="empty">No stats yet. Create your own or add a <b>starter kit</b>.</p><button type="button" class="btn sm" data-a="sheet-sub" data-id="kits">Starter kits</button>';
  const secs = ch.sections.slice();
  for (const s of ch.stats) if (!secs.includes(s.section)) secs.push(s.section);
  secs.forEach((sec, si) => {
    const list = ch.stats.filter((s) => (s.section || 'Other') === sec && !(ch.d35 && s.sys));
    if (!list.length) return;
    h += '<div class="sec-title">' + esc(sec) + '<span class="grow"></span>' +
      (si > 0 ? '<button type="button" class="mini-btn" data-a="sec-up" data-id="' + esc(sec) + '" aria-label="Move up">' + glyph('up') + '</button>' : '') +
      '<button type="button" class="mini-btn" data-a="new-s" data-sec="' + esc(sec) + '">' + glyph('plus') + '</button></div>';
    h += '<div class="scroll"><table class="st"><thead><tr><th>Stat</th><th>Ref</th><th style="text-align:right">Total</th><th>Base</th><th>Formula</th><th></th></tr></thead><tbody>';
    for (const s of list) {
      const sv = V.stats[s.id];
      const cls = sv.value > sv.perm ? 'color:var(--good)' : sv.value < sv.perm ? 'color:var(--bad)' : '';
      h += '<tr><td><b>' + esc(s.name) + '</b>' + (s.pin ? ' <span title="Pinned to Battle" style="color:var(--gold)">◆</span>' : '') + '</td><td class="f">@' + esc(s.id) + '</td>' +
        '<td class="num" data-tip="stat:' + esc(s.id) + '" style="' + cls + '">' + UI.fmtStat(s, sv.value) + (sv.mod != null ? ' <small style="color:var(--gold2)">(' + (sv.mod >= 0 ? '+' : '−') + Math.abs(sv.mod) + ')</small>' : '') + '</td>' +
        '<td><input class="in" type="number" step="any" style="width:96px;min-height:34px;padding:4px 8px" data-stat-base="' + esc(s.id) + '" value="' + esc(s.base) + '" aria-label="Base ' + esc(s.name) + '"></td>' +
        '<td class="f">' + esc(s.formula || '') + (s.mod ? '<br><span style="opacity:.7">mod: ' + esc(s.mod) + '</span>' : '') + '</td>' +
        '<td class="act"><button type="button" class="mini-btn" data-a="edit-s" data-id="' + esc(s.id) + '" aria-label="Edit">' + glyph('edit') + '</button></td></tr>';
    }
    h += '</tbody></table></div>';
  });
  return h + '</section>';
};
SUBS.pools = (ch, V) => {
  let h = '<section class="panel"><h2>' + icon('round-bottom-flask') + 'Pools <small>HP, ki, spell slots, power points, charges…</small><span class="grow"></span><button type="button" class="btn sm" data-a="new-p">' + glyph('plus') + ' New pool</button></h2>';
  if (!ch.pools.length) h += '<p class="empty">No pools yet. Make one called Hit Points with kind "health" to get a health bar.</p>';
  else {
    h += '<div class="scroll"><table class="st"><thead><tr><th>Pool</th><th>Ref</th><th style="text-align:right">Now / Max</th><th>Max formula</th><th>Refills</th><th></th></tr></thead><tbody>';
    for (const p of ch.pools) {
      const pv = V.pools[p.id];
      const ref = Object.entries(p.refresh || {}).filter(([, v]) => !E.blank(v)).map(([k, v]) => UI.refreshName(ch, k) + (v === 'full' ? '' : ' +' + v)).join(', ');
      h += '<tr><td><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:' + (UI.safeColor(p.color) || '#888') + ';margin-right:6px"></span><b>' + esc(p.name) + '</b>' + (p.kind === 'health' ? ' <small style="color:var(--ink3)">health</small>' : '') + '</td><td class="f">@' + esc(p.id) + '</td>' +
        '<td class="num">' + nfmt(pv.cur) + ' / ' + nfmt(pv.max) + '</td><td class="f">' + esc(String(p.max)) + '</td><td style="font-size:13px;color:var(--ink2)">' + esc(ref || '—') + '</td>' +
        '<td class="act"><button type="button" class="mini-btn" data-a="edit-p" data-id="' + esc(p.id) + '" aria-label="Edit">' + glyph('edit') + '</button></td></tr>';
    }
    h += '</tbody></table></div>';
  }
  return h + '</section>';
};
SUBS.attacks = (ch, V) => {
  let h = '<section class="panel"><h2>' + icon('crossed-swords') + 'Attacks<span class="grow"></span><button type="button" class="btn sm" data-a="new-a">' + glyph('plus') + ' New attack</button></h2>';
  if (!ch.attacks.length) h += '<p class="empty">No attacks yet.</p>';
  for (const a of ch.attacks) {
    const av = V.attacks[a.id];
    h += '<div class="efx"><span class="eico">' + icon(a.icon || 'broadsword') + '</span><span class="et"><b>' + esc(a.name) + '</b><small>' + av.hits.map((x) => (x >= 0 ? '+' : '−') + Math.abs(x)).join(' / ') + ' · ' + esc(av.text) + '</small></span><button type="button" class="mini-btn" data-a="hot-add" data-k="a" data-id="' + esc(a.id) + '">Hotbar</button><button type="button" class="mini-btn" data-a="edit-a" data-id="' + esc(a.id) + '">' + glyph('edit') + '</button></div>';
  }
  return h + '</section>';
};
SUBS.rules = (ch) => {
  const shape = (v) => ['circle', 'triangle', 'diamond', 'square', 'hex', 'star', 'shield'].map((s) => opt(s, s, v)).join('');
  let h = '<div class="rules-grid">';
  h += '<section class="panel"><h2>' + icon('checked-shield') + 'Bonus types <small>same-type bonuses follow their rule</small><span class="grow"></span><button type="button" class="mini-btn" data-a="rule-add" data-id="bonusTypes">' + glyph('plus') + ' Add</button></h2>';
  ch.bonusTypes.forEach((b, i) => {
    h += '<div class="row-edit" style="grid-template-columns:minmax(0,1fr) minmax(0,1.2fr) auto"><input class="in" data-rule="bonusTypes.' + i + '.name" value="' + esc(b.name) + '" aria-label="Name"><select class="in" data-rule="bonusTypes.' + i + '.stack" aria-label="Stacking">' +
      opt('stack', 'Stack (add them all)', b.stack) + opt('highest', 'Highest only (penalties add)', b.stack) + opt('highest2', 'Highest bonus + worst penalty', b.stack) + '</select>' +
      (b.id === 'untyped' ? '<span></span>' : '<button type="button" class="mini-btn danger" data-a="rule-rm" data-id="bonusTypes" data-i="' + i + '" aria-label="Delete">' + glyph('x') + '</button>') + '</div>';
  });
  h += '</section>';
  h += '<section class="panel"><h2>' + icon('dodging') + 'Action types <small>the pips above your hotbar; reset every round</small><span class="grow"></span><button type="button" class="mini-btn" data-a="rule-add" data-id="actionTypes">' + glyph('plus') + ' Add</button></h2>';
  if (!ch.actionTypes.length) h += '<p class="empty">No action types. The d20 or 5e kit adds a full set.</p>';
  ch.actionTypes.forEach((a, i) => {
    h += '<div class="row-edit" style="grid-template-columns:minmax(0,1.2fr) minmax(0,.7fr) minmax(0,.7fr) minmax(0,.8fr) 52px minmax(0,1.3fr) auto auto">' +
      '<input class="in" data-rule="actionTypes.' + i + '.name" value="' + esc(a.name) + '" aria-label="Name"><input class="in" data-rule="actionTypes.' + i + '.abbr" value="' + esc(a.abbr || '') + '" aria-label="Short name" placeholder="Short">' +
      '<input class="in mono" data-rule="actionTypes.' + i + '.per" value="' + esc(a.per ?? '') + '" placeholder="∞" aria-label="Per round" title="How many per round (blank = unlimited, formulas allowed)">' +
      '<select class="in" data-rule="actionTypes.' + i + '.shape" aria-label="Shape">' + shape(a.shape || 'circle') + '</select>' +
      '<input class="in" type="color" style="padding:2px" data-rule="actionTypes.' + i + '.color" value="' + esc(UI.safeColor(a.color) || '#cccccc') + '" aria-label="Color">' +
      '<button type="button" class="btn sm ghost" data-a="act-uses" data-i="' + i + '" title="Using this action also spends these">' + esc('Also uses: ' + ((a.uses || []).map((u) => (ch.actionTypes.find((x) => x.id === u) || { name: u }).name).join(' + ') || 'nothing')) + '</button>' +
      ((a.uses || []).length ? '<label class="check" title="If the action it also uses is already spent this round, take it from next round instead (3.5e immediate actions)"><input type="checkbox" data-rule="actionTypes.' + i + '.carry"' + (a.carry ? ' checked' : '') + '> next round</label>' : '<span></span>') +
      '<button type="button" class="mini-btn danger" data-a="rule-rm" data-id="actionTypes" data-i="' + i + '" aria-label="Delete">' + glyph('x') + '</button></div>';
  });
  h += '</section>';
  h += '<section class="panel"><h2>' + icon('split-arrows') + 'Action splits <small>trade an unused action for others this round</small><span class="grow"></span><button type="button" class="mini-btn" data-a="split-add">' + glyph('plus') + ' Add</button></h2>';
  const an = (id) => (ch.actionTypes.find((x) => x.id === id) || { name: id }).name;
  (ch.splits || []).forEach((sp, i) => { h += '<div class="row-edit" style="grid-template-columns:minmax(0,1fr) auto"><span>' + esc(an(sp.from)) + ' → ' + esc((sp.to || []).map(an).join(' + ')) + '</span><button type="button" class="mini-btn danger" data-a="split-rm" data-i="' + i + '" aria-label="Delete">' + glyph('x') + '</button></div>'; });
  if (!(ch.splits || []).length) h += '<p class="empty">No splits. Add rules like Standard → Move, or Full-round → Standard + Move.</p>';
  h += '</section>';
  h += '<section class="panel"><h2>' + icon('campfire') + 'Rests & refreshes <small>“End fight” is built in</small><span class="grow"></span><button type="button" class="mini-btn" data-a="rule-add" data-id="refreshes">' + glyph('plus') + ' Add</button></h2>';
  ch.refreshes.forEach((r, i) => {
    h += '<div class="row-edit" style="grid-template-columns:minmax(0,1fr) auto auto"><input class="in" data-rule="refreshes.' + i + '.name" value="' + esc(r.name) + '" aria-label="Name"><label class="check"><input type="checkbox" data-rule="refreshes.' + i + '.endTemp"' + (r.endTemp ? ' checked' : '') + '> Ends active effects</label><button type="button" class="mini-btn danger" data-a="rule-rm" data-id="refreshes" data-i="' + i + '" aria-label="Delete">' + glyph('x') + '</button></div>';
  });
  if (!ch.refreshes.length) h += '<p class="empty">Add things like “8-Hour Rest”, “Short Rest” or “Dawn”. Abilities and pools pick which ones refill them.</p>';
  h += '</section>';
  h += '<section class="panel"><h2>' + icon('ninja-heroic-stance') + 'Groups <small>e.g. one stance or one form at a time</small><span class="grow"></span><button type="button" class="mini-btn" data-a="rule-add" data-id="groups">' + glyph('plus') + ' Add</button></h2>';
  ch.groups.forEach((g, i) => {
    h += '<div class="row-edit" style="grid-template-columns:minmax(0,1.2fr) minmax(0,.6fr) minmax(0,1fr) auto"><input class="in" data-rule="groups.' + i + '.name" value="' + esc(g.name) + '" aria-label="Name"><input class="in mono" data-rule="groups.' + i + '.max" value="' + esc(g.max ?? '1') + '" aria-label="How many at once" title="How many can be on at once (formula; abilities can raise it)"><select class="in" data-rule="groups.' + i + '.full" aria-label="When full">' + opt('swap', 'When full: swap out the oldest', g.full) + opt('block', 'When full: block', g.full) + '</select><button type="button" class="mini-btn danger" data-a="rule-rm" data-id="groups" data-i="' + i + '" aria-label="Delete">' + glyph('x') + '</button></div>';
  });
  if (!ch.groups.length) h += '<p class="empty">No groups yet.</p>';
  h += '</section></div>';
  return h;
};
SUBS.kits = (ch) => {
  let h = '<section class="panel"><h2>' + icon('backpack') + 'Starter kits <small>optional; everything they add stays editable</small></h2><div class="kit-list">';
  for (const k of window.Kits.list) {
    h += '<div class="kit" style="grid-template-columns:auto minmax(0,1fr) auto">' + icon(k.icon) + '<div><b>' + esc(k.name) + '</b><small>' + esc(k.desc) + '</small></div><button type="button" class="btn sm" data-a="kit-add" data-id="' + esc(k.id) + '">Add</button></div>';
  }
  return h + '</div></section>';
};

/* ---------- abilities: tags, favourites, folding groups, cards or a compact list ---------- */
const CAT_OF = (x) => x.cat || ({ condition: 'Conditions', buff: 'Buffs', feat: 'Feats', item: 'Items', stance: 'Stances', form: 'Forms', spell: 'Spells' }[x.kind] || 'Abilities');
const FOLD_DEFAULT = { Reference: true, Conditions: true };
// tags that only repeat a section header (kind, group, category) stay searchable but are left out of the chip row
const structural = (ch) => {
  const s = new Set(['toggle', 'use', 'passive', 'condition', 'feat', 'feats', 'ability', 'abilities', 'reference', 'trait', 'traits']);
  for (const f of ch.features) for (const v of [f.group, f.cat, f.kind]) if (v) { const t = E.tagSlug(String(v)); s.add(t); s.add(t.replace(/s$/, '')); s.add(t + 's'); }
  return s;
};
UI.tagCounts = (ch, list, all) => { const skip = all ? new Set() : structural(ch); const m = new Map(); for (const f of list || ch.features) for (const t of E.featTags(ch, f)) if (!skip.has(t)) m.set(t, (m.get(t) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };
views.abilities = (ch, V) => {
  const f = UI.state.abFilter, q = UI.state.abSearch, tags = UI.state.abTags || [];
  const mode = (ch.ui || {}).abView || 'cards';
  const filters = [['all', 'All'], ['toggle', 'Toggles'], ['action', 'Actions'], ['passive', 'Passives'], ['condition', 'Conditions']];
  let h = '<div class="ab-tools"><input class="in search" type="search" data-ab-search placeholder="Search abilities, or type #tag…" value="' + esc(q) + '" aria-label="Search abilities"><div class="seg" role="group" aria-label="Filter">' +
    filters.map(([k, l]) => '<button type="button" class="' + (f === k ? 'on' : '') + '" data-a="ab-filter" data-id="' + k + '">' + l + '</button>').join('') + '</div>' +
    '<div class="seg" role="group" aria-label="View"><button type="button" class="' + (mode === 'cards' ? 'on' : '') + '" data-a="ab-view" data-id="cards" title="Cards">▦</button><button type="button" class="' + (mode === 'list' ? 'on' : '') + '" data-a="ab-view" data-id="list" title="Compact list">☰</button></div>' +
    '<button type="button" class="btn" data-a="buff-routines" title="Saved lists of buffs you turn on in one click">' + glyph('spark') + ' Buff routines</button><button type="button" class="btn" data-a="new-f">' + glyph('plus') + ' New ability</button>' + (App.ai ? '<button type="button" class="btn" data-a="ai-f">' + glyph('spark') + ' Describe with AI</button>' : '') + '</div>';
  const counts = UI.tagCounts(ch).filter(([t]) => !tags.includes(t));
  h += '<div class="tag-row">' + tags.map((t) => '<button type="button" class="chip on" data-a="ab-tag" data-id="' + esc(t) + '">#' + esc(t) + ' ×</button>').join('') +
    counts.slice(0, 16).map(([t, n]) => '<button type="button" class="chip tag" data-a="ab-tag" data-id="' + esc(t) + '">#' + esc(t) + '<small>' + n + '</small></button>').join('') +
    (counts.length > 16 ? '<button type="button" class="chip tag" data-a="ab-tags-more">More tags…</button>' : '') +
    (tags.length ? '<button type="button" class="mini-btn" data-a="ab-tags-clear">Clear tags</button>' : '') + '</div>';
  h += '<div class="' + (mode === 'list' ? 'ab-list' : 'ab-grid') + '" id="abGrid">' + abilityCards(ch, V) + '</div>';
  return h;
};
function badges(ch, V, f) {
  const fv = V.feats[f.id], b = [];
  b.push('<span class="bd mode-' + f.mode + '">' + ({ passive: 'Passive', toggle: 'Toggle', action: 'Use' }[f.mode]) + '</span>');
  const at = ch.actionTypes.find((a) => a.id === f.action);
  if (at) b.push('<span class="bd"><i class="dot" style="background:' + (UI.safeColor(at.color) || '#ccc') + '"></i>' + esc(at.abbr || at.name) + ((f.actions || []).length ? '+' : '') + '</span>');
  for (const c of fv.costs) if (c.amt) b.push('<span class="bd" style="color:' + (UI.safeColor(c.color) || 'inherit') + '">' + c.amt + ' ' + esc(c.name) + '</span>');
  if (fv.usesMax !== null) b.push('<span class="bd">' + fv.usesLeft + '/' + fv.usesMax + esc(UI.perLabel(ch, f.uses.per)) + '</span>');
  const d = E.durRounds(V, f); if (d) b.push('<span class="bd">' + (d === 'enc' ? 'encounter' : esc(E.fmtRounds(d)) + (d < 100 ? ' rd' : '')) + '</span>');
  if (f.cdLeft > 0) b.push('<span class="bd" style="color:var(--warn)">cd ' + f.cdLeft + '</span>');
  if (f.portrait) b.push('<span class="bd">portrait</span>');
  return b.join('');
}
UI.abilityBadges = badges;
function matchList(ch, list, q, tags) {
  const words = []; const need = (tags || []).slice();
  for (const w of String(q || '').toLowerCase().split(/\s+/).filter(Boolean)) { if (w.startsWith('#') && w.length > 1) need.push(E.tagSlug(w)); else words.push(w); }
  return list.filter((x) => {
    const tg = E.featTags(ch, x);
    if (need.some((t) => !tg.includes(t))) return false;
    if (!words.length) return true;
    const hay = (x.name + ' ' + (x.desc || '') + ' ' + (x.cat || '') + ' ' + tg.join(' ')).toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
UI.matchFeatures = matchList;
function cardHtml(ch, V, x) {
  const fv = V.feats[x.id];
  const on = E.isOn(x) && x.mode !== 'action';
  const btn = x.mode === 'passive' ? (x.off ? 'Turn on' : 'Turn off') : x.mode === 'toggle' ? (x.on ? 'End' : 'Activate') : 'Use';
  const tg = (x.tags || []).concat(E.autoTags(ch, x).filter((t) => !['passive', 'toggle', 'use', E.tagSlug(x.cat)].includes(t))).filter((t, i, a) => a.indexOf(t) === i).slice(0, 5);
  return '<div class="fcard' + (on && x.mode !== 'passive' ? ' on' : '') + '"><div class="ico" draggable="true" data-drag="f:' + esc(x.id) + '" data-tip="feat:' + esc(x.id) + '"' + (UI.safeColor(x.color) ? ' style="color:' + x.color + '"' : '') + '>' + icon(x.icon) + '</div>' +
    '<div class="ttl">' + esc(x.name) + '<button type="button" class="pin' + (x.pin ? ' on' : '') + '" data-a="ab-pin" data-id="' + esc(x.id) + '" aria-label="' + (x.pin ? 'Unpin' : 'Pin to favourites') + '" title="' + (x.pin ? 'Unpin' : 'Pin to favourites') + '">★</button></div><div class="bdg">' + badges(ch, V, x) + '</div>' +
    (x.desc ? '<div class="desc">' + esc(x.desc) + '</div>' : '') +
    (tg.length ? '<div class="ftags">' + tg.map((t) => '<button type="button" data-a="ab-tag" data-id="' + esc(t) + '">#' + esc(t) + '</button>').join('') + '</div>' : '') +
    '<div class="acts">' + (!fv.ok && x.mode !== 'passive' && !on ? '<span style="flex:1;font-size:12px;color:var(--warn);align-self:center">' + esc(fv.why) + '</span>' : '') +
    '<button type="button" class="mini-btn" data-a="use" data-id="' + esc(x.id) + '">' + btn + '</button>' + (on && x.mode === 'toggle' && window.Foundry && window.Foundry.connected ? '<button type="button" class="mini-btn" data-ux-share="' + esc(x.id) + '" title="Put a copy of this buff on a friend’s sheet">Share</button>' : '') +
    (x.mode !== 'passive' ? '<button type="button" class="mini-btn" data-a="hot-add" data-k="f" data-id="' + esc(x.id) + '" aria-label="Add to hotbar">' + glyph('pin') + '</button>' : '') +
    '<button type="button" class="mini-btn" data-a="edit-f" data-id="' + esc(x.id) + '" aria-label="Edit">' + glyph('edit') + '</button></div></div>';
}
function rowHtml(ch, V, x) {
  const fv = V.feats[x.id];
  const on = E.isOn(x) && x.mode !== 'action';
  const btn = x.mode === 'passive' ? (x.off ? 'On' : 'Off') : x.mode === 'toggle' ? (x.on ? 'End' : 'Activate') : 'Use';
  return '<div class="frow' + (on && x.mode !== 'passive' ? ' on' : '') + (!fv.ok && x.mode !== 'passive' && !on ? ' no' : '') + '"><span class="ico" draggable="true" data-drag="f:' + esc(x.id) + '" data-tip="feat:' + esc(x.id) + '"' + (UI.safeColor(x.color) ? ' style="color:' + x.color + '"' : '') + '>' + icon(x.icon) + '</span>' +
    '<span class="nm" data-tip="feat:' + esc(x.id) + '">' + esc(x.name) + '</span><span class="bdg">' + badges(ch, V, x) + '</span>' +
    '<span class="acts"><button type="button" class="pin' + (x.pin ? ' on' : '') + '" data-a="ab-pin" data-id="' + esc(x.id) + '" aria-label="Pin">★</button><button type="button" class="mini-btn" data-a="use" data-id="' + esc(x.id) + '">' + btn + '</button>' +
    (x.mode !== 'passive' ? '<button type="button" class="mini-btn" data-a="hot-add" data-k="f" data-id="' + esc(x.id) + '" aria-label="Add to hotbar">' + glyph('pin') + '</button>' : '') +
    '<button type="button" class="mini-btn" data-a="edit-f" data-id="' + esc(x.id) + '" aria-label="Edit">' + glyph('edit') + '</button></span></div>';
}
UI.featureRow = rowHtml;
function abilityCards(ch, V) {
  const f = UI.state.abFilter;
  // "All" means your abilities: the 30-odd rule conditions only show while one is on you, or under Conditions
  let list = ch.features.filter((x) => (f === 'all' ? (x.kind !== 'condition' || x.on || !!(UI.state.abSearch || '').trim()) : f === 'condition' ? x.kind === 'condition' : x.mode === f && x.kind !== 'condition'));
  list = matchList(ch, list, UI.state.abSearch, UI.state.abTags);
  if (!ch.features.length) return '<p class="empty">No abilities yet. Make one, describe one with AI, add a kit, or import a sheet. Feats, buffs, stances, forms, items and conditions all live here.</p>';
  if (!list.length) return '<p class="empty">Nothing matches.</p>';
  const mode = (ch.ui || {}).abView || 'cards';
  const one = mode === 'list' ? rowHtml : cardHtml;
  const searching = !!(UI.state.abSearch.trim() || (UI.state.abTags || []).length || f !== 'all');
  const groups = new Map();
  const pinned = list.filter((x) => x.pin);
  for (const x of list) { if (x.pin && !searching) continue; const g = CAT_OF(x); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(x); }
  const weight = (g) => ({ Conditions: 9, Reference: 8, Gear: 7, Items: 7, Feats: 6, Buffs: 5 }[g] || 0);
  const order = [...groups.keys()].sort((a, b) => weight(a) - weight(b) || a.localeCompare(b));
  const folded = (ch.ui || {}).folded || {};
  let h = '';
  if (pinned.length && !searching) h += '<div class="cat-h fav">★ Favourites<small>' + pinned.length + '</small></div>' + pinned.map((x) => one(ch, V, x)).join('');
  for (const g of order) {
    const arr = groups.get(g);
    const isFolded = !searching && (folded[g] !== undefined ? folded[g] : !!FOLD_DEFAULT[g]);
    h += '<button type="button" class="cat-h fold' + (isFolded ? ' folded' : '') + '" data-a="ab-fold" data-id="' + esc(g) + '" aria-expanded="' + !isFolded + '"><span class="chev">' + (isFolded ? '▸' : '▾') + '</span>' + esc(g) + '<small>' + arr.length + '</small></button>';
    if (!isFolded) h += arr.map((x) => one(ch, V, x)).join('');
  }
  return h;
}
UI.abilityCards = abilityCards;

/* ---------- find: everything with a tag or a word, in one place ---------- */
UI.findResults = (ch, V, q) => {
  const text = String(q || '').trim();
  const feats = matchList(ch, ch.features, text, []);
  const words = text.toLowerCase().split(/\s+/).filter((w) => w && !w.startsWith('#'));
  const tagsWanted = text.toLowerCase().split(/\s+/).filter((w) => w.startsWith('#') && w.length > 1).map(E.tagSlug);
  const hit = (s) => words.length && words.every((w) => String(s || '').toLowerCase().includes(w));
  const attacks = ch.attacks.filter((a) => { const tg = (a.tags || []).map(E.tagSlug); if (tagsWanted.some((t) => !tg.includes(t))) return false; return !words.length ? tagsWanted.length > 0 : hit(a.name + ' ' + tg.join(' ') + ' ' + (a.dice || []).map((d) => d.type).join(' ')); });
  const stats = !words.length ? [] : ch.stats.filter((s) => hit(s.name + ' ' + s.id + ' ' + (s.abbr || '') + ' ' + (s.tags || []).join(' ')));
  const pools = !words.length ? [] : ch.pools.filter((p) => hit(p.name + ' ' + p.id + ' ' + (p.abbr || '')));
  const notes = !words.length ? [] : ch.notes.filter((n) => hit(n.title + ' ' + n.text));
  return { feats, attacks, stats, pools, notes, empty: !text };
};
views.find = (ch, V) => {
  const q = (UI.state.find || {}).q || '';
  const r = UI.findResults(ch, V, q);
  let h = '<div class="find"><div class="ab-tools"><input class="in search" type="search" data-find-search placeholder="Find anything: a word, or #fire #healing #stances…" value="' + esc(q) + '" aria-label="Find" autofocus>' + (q ? '<button type="button" class="mini-btn" data-a="find-clear">Clear</button>' : '') + '</div>';
  h += '<div class="tag-row">' + UI.tagCounts(ch).slice(0, 24).map(([t, n]) => '<button type="button" class="chip tag' + (q.toLowerCase().split(/\s+/).includes('#' + t) ? ' on' : '') + '" data-a="find-tag" data-id="' + esc(t) + '">#' + esc(t) + '<small>' + n + '</small></button>').join('') + '</div>';
  if (r.empty) return h + '<p class="empty">Type a word or pick a tag. Your gamemaster can open this too: try “show me my fire moves”.</p></div>';
  const sec = (title, inner, n) => (n ? '<div class="cat-h">' + esc(title) + '<small>' + n + '</small></div>' + inner : '');
  h += '<div class="ab-list">';
  h += sec('Abilities', r.feats.filter((f) => f.kind !== 'condition').map((f) => rowHtml(ch, V, f)).join(''), r.feats.filter((f) => f.kind !== 'condition').length);
  h += sec('Conditions', r.feats.filter((f) => f.kind === 'condition').map((f) => rowHtml(ch, V, f)).join(''), r.feats.filter((f) => f.kind === 'condition').length);
  h += sec('Attacks', r.attacks.map((a) => { const av = V.attacks[a.id]; return '<div class="frow"><span class="ico">' + icon(a.icon || 'broadsword') + '</span><span class="nm">' + esc(a.name) + '</span><span class="bdg"><span class="bd">' + esc(av.hits.map((x) => (x >= 0 ? '+' : '−') + Math.abs(x)).join('/')) + '</span><span class="bd">' + esc(av.text) + '</span></span><span class="acts"><button type="button" class="mini-btn" data-a="roll" data-id="' + esc(a.id) + '">Roll</button><button type="button" class="mini-btn" data-a="edit-a" data-id="' + esc(a.id) + '">' + glyph('edit') + '</button></span></div>'; }).join(''), r.attacks.length);
  h += '</div>';
  if (r.stats.length || r.pools.length) h += '<div class="cat-h">Stats & pools<small>' + (r.stats.length + r.pools.length) + '</small></div><div class="tiles">' + r.stats.map((s) => { const sv = V.stats[s.id]; return '<div class="tile" data-tip="stat:' + esc(s.id) + '"><span class="k">' + esc(s.abbr || s.name) + '</span><span class="v">' + UI.fmtStat(s, sv.value) + '</span></div>'; }).join('') + r.pools.map((p) => { const pv = V.pools[p.id]; return '<div class="tile" data-tip="pool:' + esc(p.id) + '"><span class="k">' + esc(p.abbr || p.name) + '</span><span class="v">' + nfmt(pv.cur) + '/' + nfmt(pv.max) + '</span></div>'; }).join('') + '</div>';
  if (r.notes.length) h += '<div class="cat-h">Notes<small>' + r.notes.length + '</small></div>' + r.notes.map((n) => '<div class="efx"><span class="et"><b>' + esc(n.title) + '</b><small>' + esc(n.text.slice(0, 160)) + '</small></span><button type="button" class="mini-btn" data-a="tab" data-tab="notes">Open</button></div>').join('');
  if (!r.feats.length && !r.attacks.length && !r.stats.length && !r.pools.length && !r.notes.length) h += '<p class="empty">Nothing found for “' + esc(q) + '”.</p>';
  return h + '</div>';
};

/* ---------- notes ---------- */
views.notes = (ch) => {
  let h = '<div class="notes"><div class="row" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px">' +
    [['Journal','Session log'],['Party','Party ledger'],['Jobs','Craft commissions'],['Field','Combat tools'],['History','History'],['Overview','More tools'],['Guide','Guide']]
      .map(([page,label]) => '<button class="btn sm" data-session-open="'+page+'">'+label+'</button>').join('') + '</div>';
  for (const n of ch.notes) {
    h += '<section class="panel"><h2><input class="in" data-note-title="' + esc(n.id) + '" value="' + esc(n.title) + '" aria-label="Note title" style="font:700 15px var(--font-head);color:var(--gold2);background:none;border-color:transparent;padding:2px 4px;min-height:32px"><span class="grow"></span><button type="button" class="mini-btn danger" data-a="note-rm" data-id="' + esc(n.id) + '" aria-label="Delete note">' + glyph('trash') + '</button></h2>' +
      '<textarea class="note-ta" data-note="' + esc(n.id) + '" aria-label="' + esc(n.title) + '">' + esc(n.text) + '</textarea></section>';
  }
  h += '<button type="button" class="btn" data-a="note-add" style="justify-self:start">' + glyph('plus') + ' New note</button></div>';
  return h;
};
})();
