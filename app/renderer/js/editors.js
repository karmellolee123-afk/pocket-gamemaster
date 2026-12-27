/* Editors (modals) and popovers. Every editor works on a draft copy and commits once on Save. */
(function () {
'use strict';
const E = window.Engine, UI = window.UI, PG=window.PG;
const esc = UI.esc, icon = UI.icon, glyph = UI.glyph, opt = (...a) => UI.opt(...a), nfmt = UI.nfmt;
const setPath = (obj, path, val) => { const ks = path.split('.'); let o = obj; for (let i = 0; i < ks.length - 1; i++) { const k = ks[i]; if (o[k] == null || typeof o[k] !== 'object') o[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[k]; } o[ks[ks.length - 1]] = val; };
const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
UI.setPath = setPath; UI.getPath = getPath;
const fErr = (src) => { const e = E.formulaError(src); return e ? '<span class="err">' + esc(e) + '</span>' : ''; };
const fld = (label, inner, hint) => '<label class="fld"><span>' + esc(label) + '</span>' + inner + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</label>';
const diceField = k => /^dice\.\d+\.d$/.test(k);
const inputError = (k,v) => { if (!diceField(k)) return E.formulaError(v); const p=E.parseDice(v); return !p||!Number.isSafeInteger(p.sides)||p.sides<1||p.sides>100000||/^[+\-*/0-9]/.test(p.type||'')||E.formulaError(p.count) ? 'Use a valid dice expression, e.g. 1d3 or (1+@level)d6.' : null; };
const inp = (k, v, o = {}) => '<input class="in' + (o.mono ? ' mono' : '') + (o.mono && inputError(k,v) ? ' bad' : '') + '" data-k="' + esc(k) + '" value="' + esc(v ?? '') + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.type ? ' type="' + o.type + '"' : '') + (o.list ? ' list="' + o.list + '"' : '') + '>';
const sel = (k, cur, options, redraw) => '<select class="in" data-k="' + esc(k) + '"' + (redraw ? ' data-redraw' : '') + '>' + options.map(([v, l]) => opt(v, l, cur ?? '')).join('') + '</select>';
const chk = (k, v, label, redraw) => '<label class="check"><input type="checkbox" data-k="' + esc(k) + '"' + (v ? ' checked' : '') + (redraw ? ' data-redraw' : '') + '> ' + esc(label) + '</label>';

/* binds data-k inputs inside a container to a draft object */
function bindDraft(root, draft, redraw, onAny) {
  const handler = (e) => {
    const el = e.target.closest('[data-k]'); if (!el || !root.contains(el) || el.hasAttribute('data-tr')) return;
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (el.dataset.num !== undefined && v !== '') v = Number(v);
    setPath(draft, el.dataset.k, v);
    if (el.classList.contains('mono')) el.classList.toggle('bad', !!inputError(el.dataset.k,v));
    if (e.type === 'change' && el.hasAttribute('data-redraw')) redraw();
    if (onAny) onAny(e.type, el);
  };
  root.addEventListener('input', handler);
  root.addEventListener('change', handler);
}
UI.bindDraft = bindDraft;

function perOptions(ch) { return [['', 'Unlimited'], ['round', 'per round'], ['encounter', 'per fight']].concat(ch.refreshes.map((r) => [r.id, 'per ' + r.name])); }
UI.perOptions = perOptions;
function targetOptions(ch, cur) {
  const g = [];
  const o = (v, l) => opt(v, l, cur);
  const all = new Set();
  const add = (v) => { all.add(v); return v; };
  g.push('<optgroup label="Stats">' + ch.stats.map((s) => o(add(s.id), s.name + ' (@' + s.id + ')')).join('') + '</optgroup>');
  const tags = [...new Set(ch.stats.flatMap((s) => s.tags || []))];
  if (tags.length) g.push('<optgroup label="Every stat tagged…">' + tags.map((t) => o(add('#' + t), 'All ' + t + ' stats')).join('') + '</optgroup>');
  const at = [...new Set(ch.attacks.flatMap((a) => a.tags || []))];
  const atk = (kind, label) => '<optgroup label="' + label + '">' + o(add(kind + ':*'), label + ': all attacks') + at.map((t) => o(add(kind + ':#' + t), label + ': ' + t + ' attacks')).join('') + ch.attacks.map((a) => o(add(kind + ':' + a.id), label + ': ' + a.name)).join('') + '</optgroup>';
  g.push(atk('hit', 'To-hit'), atk('dmg', 'Flat damage'), atk('dice', 'Extra dice'));
  if (ch.pools.length) g.push('<optgroup label="Pool maximum">' + ch.pools.map((p) => o(add('max:' + p.id), 'Max ' + p.name)).join('') + '</optgroup>');
  if (ch.groups.length) g.push('<optgroup label="Group slots">' + ch.groups.map((x) => o(add('group:' + x.id), x.name + ' slots')).join('') + '</optgroup>');
  if (ch.actionTypes.length) g.push('<optgroup label="Actions per round">' + ch.actionTypes.map((x) => o(add('act:' + x.id), x.name + ' actions')).join('') + '</optgroup>');
  let pre = '';
  if (cur && !all.has(cur)) pre = opt(cur, '(not linked) ' + cur, cur);
  if (!cur) pre = '<option value="" selected>Pick what it changes…</option>';
  return pre + g.join('');
}
UI.targetOptions = targetOptions;
const btOptions = (ch) => ch.bonusTypes.map((b) => [b.id, b.name]);

/* ---------- feature editor ---------- */
UI.editFeature = (fid, preset) => {
  const ch = App.ch;
  const orig = fid ? ch.features.find((f) => f.id === fid) : null;
  const d = E.clone(orig || E.blankFeature(preset || {}));
  d.uses = d.uses || { max: '', per: '' }; d.dur = d.dur || { v: '', u: 'rounds' }; d.cd = d.cd || { v: '', after: 'use' };
  const footer = (orig ? (orig.origin?.sys ? '' : '<button type="button" class="btn danger" data-fe="del">' + glyph('trash') + ' Delete</button>') + '<button type="button" class="btn ghost" data-fe="dup">' + glyph('copy') + ' Duplicate</button>' : '') + '<button type="button" class="btn ghost" data-fe="test" title="Try it on a copy of this character: hit, crit and full attack, nothing spent">Test</button><span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" data-fe="save">Save</button>';
  const m = UI.modal({ title: orig ? 'Edit ability' : 'New ability', icon: 'magic-swirl', cls: 'wide', body: '<div id="fe" style="display:grid;gap:14px"></div>', footer });
  const box = m.querySelector('#fe'), body = m.querySelector('.body');
  const draw = () => { const s = body.scrollTop; box.innerHTML = featureForm(ch, d, orig); body.scrollTop = s; };
  draw();
  bindDraft(box, d, draw);
  if (window.Triggers35) window.Triggers35.bind(box, d, draw);
  box.addEventListener('input', (e) => { if (e.target.hasAttribute('data-fe-tags')) d.tags = e.target.value.split(/[,\s]+/).map(E.tagSlug).filter(Boolean); });
  m.addEventListener('fe-pick', (e) => { const { key, id } = e.detail; d[key] = (d[key] || []).filter((x) => x !== id).concat(id); draw(); });
  m.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-fe]'); if (!b) return;
    const a = b.dataset.fe, i = Number(b.dataset.i);
    if (a === 'mode') { d.mode = b.dataset.v; draw(); }
    else if (a === 'act-chip') { const k = b.dataset.key; const arr = d[k] || (d[k] = []); const j = arr.indexOf(b.dataset.id); if (j >= 0) arr.splice(j, 1); else arr.push(b.dataset.id); draw(); }
    else if (a === 'add-mod') { d.mods.push({ t: '', v: '1', bt: 'untyped', op: 'add' }); draw(); }
    else if (a === 'add-cost') { d.costs.push({ pool: (ch.pools.find((p) => p.kind !== 'health') || ch.pools[0] || {}).id || '', amt: '1' }); draw(); }
    else if (a === 'add-trig') { d.trig.push({ on: d.mode === 'action' ? 'use' : d.mode === 'toggle' ? 'roundStart' : 'roundStart', fx: 'heal', pool: (E.healthPool(ch) || {}).id || '', amt: '1' }); draw(); }
    else if (a === 'rm') { d[b.dataset.list].splice(i, 1); draw(); }
    else if (a === 'req-rm') { d[b.dataset.list] = d[b.dataset.list].filter((x) => x !== b.dataset.id); draw(); }
    else if (a === 'param') { d.param = d.param ? null : { label: 'Amount', min: '0', max: '10', step: '1', def: '1' }; draw(); }
    else if (a === 'summon') { d.summon = d.summon ? null : { name: d.name, count: '1', max: '', hp: '10', overflow: false, endAtZero: false, persist: false }; draw(); }
    else if (a === 'icon') UI.iconPicker(b, d.icon, (n) => { d.icon = n; draw(); });
    else if (a === 'color-clear') { d.color = ''; draw(); }
    else if (a === 'portrait-up') { const url = await App.pickImage(512); if (url) { d.portrait = url; draw(); } }
    else if (a === 'portrait-clear') { d.portrait = null; draw(); }
    else if (a === 'new-group') { const n = (m.querySelector('#feNewGroup').value || '').trim(); if (!n) return; const id = uniqueId(ch.groups, E.slug(n)); App.edit(() => ch.groups.push({ id, name: n, max: '1', full: 'swap' }), { render: false }); d.group = id; draw(); }
    else if (a === 'ai') {
      const t = m.querySelector('#feAiText').value.trim(); const out = m.querySelector('#feAiOut'); if (!t) return;
      b.disabled = true; out.textContent = 'Thinking…';
      try { const r = await App.aiFeature(t, ch, d); Object.assign(d, r, { id: d.id }); out.textContent = 'Filled in. Check it over, then Save.'; draw(); }
      catch (err) { out.textContent = App.aiError(err); }
      b.disabled = false;
    }
    else if (a === 'del') { if (await UI.confirm('Delete ' + d.name + '?', 'This removes the ability from the character and the hotbar.', 'Delete', true)) App.edit(() => { ch.features = ch.features.filter((f) => f.id !== orig.id); ch.hotbar = ch.hotbar.map((s) => (s && s.k === 'f' && s.id === orig.id ? null : s)); for (const pg of ch.hotbarPages.concat(Object.values(ch.formBars), ch.bars.map((x) => x.slots || []))) for (let q = 0; q < pg.length; q++) if (pg[q] && pg[q].k === 'f' && pg[q].id === orig.id) pg[q] = null; delete ch.formBars[orig.id]; for (const f of ch.features) { f.requires = (f.requires || []).filter((x) => x !== orig.id); f.ends = (f.ends || []).filter((x) => x !== orig.id); } }); }
    else if (a === 'dup') { const c = E.clone(d); c.id = E.uid('f'); delete c.origin; c.name = d.name + ' (copy)'; c.on = false; c.left = null; c.cdLeft = 0; c.usesLeft = null; App.edit(() => { ch.features.push(c); App.hotbarAdd('f', c.id, true); }); UI.closeModal(); }
    else if (a === 'test') { if (UI.testAbility) UI.testAbility(d); }
    else if (a === 'save') {
      if (!String(d.name).trim()) { d.name = 'Unnamed ability'; }
      d.mods = d.mods.filter((x) => x.t);
      if (d.saveEnds && !d.saveEnds.stat) d.saveEnds = null;
      d.actions = (d.actions || []).filter((x) => x !== d.action); d.alsoUses = (d.alsoUses || []).filter((x) => x !== d.action);
      if (d.mode !== 'toggle') { d.on = false; d.left = null; }
      if (d.param && (orig ? !orig.param : true)) d.n = Number(d.param.def) || 0;
      App.edit(() => {
        if (orig) { const idx = ch.features.findIndex((f) => f.id === orig.id); if (idx < 0) return;
          if (orig.origin && orig.origin.sys && window.FX35 && FX35.saveFeatureOverride) FX35.saveFeatureOverride(ch, orig, d);
          ch.features[idx] = E.blankFeature(d); }
        else { ch.features.push(E.blankFeature(d)); if (d.mode !== 'passive') App.hotbarAdd('f', d.id, true); }
      });
      UI.closeModal();
    }
  });
};
function uniqueId(arr, base) { let id = base || 'x', i = 2; while (arr.some((x) => x.id === id)) id = base + '_' + i++; return id; }
UI.uniqueId = uniqueId;
function featureForm(ch, d, orig) {
  const cats = [...new Set(ch.features.map((f) => f.cat).filter(Boolean))];
  let h = '';
  if (App.ai) h += '<div class="ai-box"><b>' + glyph('spark') + 'Describe it and let AI fill in the form</b><textarea class="in" id="feAiText" rows="2" placeholder="e.g. Swift action, 1 use per day, lasts 1 minute: +2 morale bonus on attack rolls and +1d6 fire damage on weapon hits."></textarea><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button type="button" class="btn sm" data-fe="ai">' + glyph('spark') + ' Build it</button><span class="ai-out" id="feAiOut"></span></div></div>';
  h += '<fieldset class="fs"><legend>Basics</legend><div class="grid3">' +
    fld('Name', inp('name', d.name)) +
    '<div class="fld"><span>Icon & colour</span><div style="display:flex;gap:6px;align-items:center"><button type="button" class="slot" data-fe="icon" style="width:48px;height:48px' + (UI.safeColor(d.color) ? ';--sc:' + d.color : '') + '" aria-label="Pick icon">' + icon(d.icon) + '</button><input class="in" type="color" data-k="color" data-redraw value="' + esc(UI.safeColor(d.color) || '#d4af6a') + '" style="width:56px;padding:2px" aria-label="Colour">' + (d.color ? '<button type="button" class="mini-btn" data-fe="color-clear">Default</button>' : '') + '</div></div>' +
    fld('Category', inp('cat', d.cat, { ph: 'e.g. Stances, Bardic music, Spells', list: 'feCats' }) + '<datalist id="feCats">' + cats.map((c) => '<option value="' + esc(c) + '">').join('') + '</datalist>') +
    '</div><div class="grid3">' +
    fld('Kind', sel('kind', d.kind, [['ability', 'Ability'], ['buff', 'Buff / spell effect'], ['stance', 'Stance'], ['form', 'Form / transformation'], ['feat', 'Feat'], ['item', 'Item'], ['trait', 'Trait'], ['spell', 'Spell'], ['condition', 'Condition / debuff']])) +
    '<div class="fld"><span>How it works</span><div class="seg" role="group">' + [['passive', 'Always on'], ['toggle', 'Turn on/off'], ['action', 'One-time use']].map(([k, l]) => '<button type="button" class="' + (d.mode === k ? 'on' : '') + '" data-fe="mode" data-v="' + k + '">' + l + '</button>').join('') + '</div></div>' +
    '<div class="fld"><span>Form portrait</span><div style="display:flex;gap:6px;align-items:center">' + (d.portrait ? '<span class="mini-portrait" style="width:44px;height:44px;border-radius:6px;background-image:' + UI.cssUrl(d.portrait) + '"></span>' : '') + '<button type="button" class="btn sm" data-fe="portrait-up">' + glyph('upload') + (d.portrait ? ' Change' : ' Upload') + '</button>' + (d.portrait ? '<button type="button" class="mini-btn danger" data-fe="portrait-clear">Remove</button>' : '') + '</div><span class="hint">Shown on the HUD while this is on.</span></div>' +
    '</div>' + fld('Description', '<textarea class="in" data-k="desc" rows="3">' + esc(d.desc) + '</textarea>') +
    '<div class="grid2"><label class="fld"><span>Your tags</span><input class="in" data-fe-tags value="' + esc((d.tags || []).join(', ')) + '" placeholder="e.g. fire, combo, stance"><span class="hint">Auto tags it already has: ' + esc(E.autoTags(ch, d).slice(0, 12).join(', ') || 'none') + '</span></label>' +
    '<div class="fld"><span>Favourite</span>' + chk('pin', d.pin, 'Pin to the top of Abilities') + '</div></div></fieldset>';
  // activation
  h += '<fieldset class="fs"><legend>' + (d.mode === 'passive' ? 'When it applies' : 'Using it') + '</legend>';
  if (d.mode === 'passive') {
    h += fld('Only active when (formula, optional)', inp('activeIf', d.activeIf, { mono: true, ph: 'e.g. @round == 1   or   @hp < @hp.max / 2' }) + fErr(d.activeIf), 'Leave blank for always on. Conditions can read permanent stats, pools and the round.');
  } else {
    h += '<div class="grid4">' + fld('Action', sel('action', d.action, [['', 'No action cost']].concat(ch.actionTypes.map((a) => [a.id, a.name])))) +
      fld('Uses', inp('uses.max', d.uses.max, { mono: true, ph: 'unlimited' }) + fErr(d.uses.max)) + fld('Refills', sel('uses.per', d.uses.per, perOptions(ch))) +
      fld('Cooldown (rounds)', inp('cd.v', d.cd.v, { mono: true, ph: 'none' }) + fErr(d.cd.v)) + '</div>';
    h += '<div class="grid4">' + (d.mode === 'toggle' ? fld('Lasts', inp('dur.v', d.dur.v, { mono: true, ph: 'until ended or 1d4+1' }) + (E.durDice(d.dur.v) ? '<small class="hint">rolled each time it starts</small>' : fErr(d.dur.v))) + fld('Unit', sel('dur.u', d.dur.u, [['rounds', 'rounds'], ['minutes', 'minutes'], ['hours', 'hours'], ['days', 'days'], ['encounter', 'until the fight ends'], ['perm', 'until turned off']])) : '') +
      (d.mode === 'toggle' ? fld('Cooldown starts', sel('cd.after', d.cd.after, [['use', 'when used'], ['end', 'when it ends']])) : '') +
      fld('Group', sel('group', d.group, [['', 'No group']].concat(ch.groups.map((g) => [g.id, g.name + ' (max ' + (g.max || 1) + ')'])), true)) + '</div>';
    h += '<div style="display:flex;gap:6px;align-items:center;font-size:13px;color:var(--ink3)"><input class="in" id="feNewGroup" placeholder="New group, e.g. Stances" style="max-width:240px;min-height:34px;padding:4px 8px"><button type="button" class="mini-btn" data-fe="new-group">Create group</button><span>Groups limit how many can be on at once (one stance, one form…).</span></div>';
    if (ch.actionTypes.length) {
      const chipSet = (key, label, hint) => '<div class="fld"><span>' + esc(label) + '</span><div class="chips">' + ch.actionTypes.filter((a) => a.id !== d.action).map((a) => '<button type="button" class="chip' + ((d[key] || []).includes(a.id) ? ' on' : '') + '" data-fe="act-chip" data-key="' + key + '" data-id="' + esc(a.id) + '">' + esc(a.name) + '</button>').join('') + '</div><span class="hint">' + esc(hint) + '</span></div>';
      h += '<div class="grid2">' + chipSet('actions', 'Can also be used as', 'You pick which one when you use it.') + chipSet('alsoUses', 'Also uses up', 'For full-rounds that block your swift too, and similar rules.') + '</div>';
    }
    h += '<div class="sec-title">Costs<span class="grow"></span><button type="button" class="mini-btn" data-fe="add-cost">' + glyph('plus') + ' Cost</button></div>';
    if (!ch.pools.length) h += '<p class="empty">Make a pool (Sheet → Pools) like Ki or Power Points to give abilities a cost.</p>';
    d.costs.forEach((c, i) => {
      h += '<div class="lrow cost-row">' + fld('Pool', sel('costs.' + i + '.pool', c.pool, ch.pools.map((p) => [p.id, p.name]))) + fld('Amount', inp('costs.' + i + '.amt', c.amt, { mono: true }) + fErr(c.amt)) + '<button type="button" class="mini-btn danger rm" data-fe="rm" data-list="costs" data-i="' + i + '" aria-label="Remove">' + glyph('x') + '</button></div>';
    });
    const others = ch.features.filter((f) => f.id !== d.id);
    const pick = (list, key, label) => '<div class="fld"><span>' + label + '</span><div class="chips">' + (d[key] || []).map((id) => { const f = ch.features.find((x) => x.id === id); return '<button type="button" class="chip on buff" data-fe="req-rm" data-list="' + key + '" data-id="' + esc(id) + '">' + esc(f ? f.name : id) + ' ×</button>'; }).join('') +
      '<select class="in" data-pick="' + key + '" style="width:auto;min-height:32px;padding:3px 8px;font-size:14px"><option value="">Add…</option>' + list.filter((f) => !(d[key] || []).includes(f.id)).map((f) => opt(f.id, f.name, '')).join('') + '</select></div></div>';
    h += '<div class="grid2">' + pick(others.filter((f) => f.mode !== 'action'), 'requires', 'Requires (must be on)') + pick(others.filter((f) => f.mode !== 'passive'), 'ends', 'Using it ends') + '</div>';
    h += '<div>' + '<label class="check"><input type="checkbox" data-fe="param"' + (d.param ? ' checked' : '') + '> Ask for a number when used (like Power Attack); use <code>@n</code> in formulas</label></div>';
    if (d.param) h += '<div class="grid4">' + fld('Label', inp('param.label', d.param.label)) + fld('Min', inp('param.min', d.param.min, { mono: true })) + fld('Max', inp('param.max', d.param.max, { mono: true, ph: '@bab' })) + fld('Default', inp('param.def', d.param.def, { mono: true })) + '</div>';
  }
  h += '</fieldset>';
  if (d.kind === 'condition') {
    const saves = ch.stats.filter((x) => (x.tags || []).includes('save') || /^(fort|ref|will)/.test(x.id));
    d.saveEnds = d.saveEnds || { stat: '', dc: '' };
    h += '<fieldset class="fs"><legend>Condition rules</legend><div class="grid3">' +
      fld('Save to end it each round', sel('saveEnds.stat', d.saveEnds.stat, [['', 'No save']].concat(saves.map((x) => [x.id, x.name])))) +
      fld('Save DC', inp('saveEnds.dc', d.saveEnds.dc, { mono: true, ph: 'from the source' }), 'Leave blank to use the DC you enter when it’s applied.') +
      fld('Gets worse into', sel('ladder', d.ladder, [['', 'Nothing']].concat(ch.features.filter((x) => x.kind === 'condition' && x.id !== d.id).map((x) => [x.id, x.name])))) + '</div></fieldset>';
  }
  // modifiers
  h += '<fieldset class="fs"><legend>What it changes</legend><p class="empty" style="padding:0">Each line adds to a stat, attack, pool maximum, group or action count while this is on. Values can be formulas like <code>@level</code> or <code>2*@n</code>.</p>';
  d.mods.forEach((x, i) => {
    const isDice = String(x.t || '').startsWith('dice:');
    h += '<div class="lrow mod-row">' + fld('Changes', '<select class="in" data-k="mods.' + i + '.t" data-redraw>' + targetOptions(ch, x.t) + '</select>') +
      (isDice ? fld('Dice', inp('mods.' + i + '.dice', x.dice || x.v, { mono: true, ph: '15d10' })) : fld('By', inp('mods.' + i + '.v', x.v, { mono: true }) + fErr(x.v))) +
      (isDice ? fld('Damage type', inp('mods.' + i + '.dtype', x.dtype, { ph: 'fire, force…' })) : fld('Bonus type', sel('mods.' + i + '.bt', x.bt || 'untyped', btOptions(ch)))) +
      (isDice ? '<span></span>' : fld('How', sel('mods.' + i + '.op', x.op || 'add', [['add', 'add'], ['set', 'set to'], ['max', 'at least'], ['min', 'at most'], ['mul', 'multiply']]))) +
      '<button type="button" class="mini-btn danger rm" data-fe="rm" data-list="mods" data-i="' + i + '" aria-label="Remove">' + glyph('x') + '</button>' +
      '<div class="mod-extra">' + chk('mods.' + i + '.sit', x.sit, 'Situational (show, don’t add)') + '<input class="in" data-k="mods.' + i + '.note" value="' + esc(x.note || '') + '" placeholder="note, e.g. vs mind-affecting">' +
      '<input class="in mono' + (E.formulaError(x.cond) ? ' bad' : '') + '" data-k="mods.' + i + '.cond" value="' + esc(x.cond || '') + '" placeholder="only if… e.g. @round == 1">' + (isDice ? '' : chk('mods.' + i + '.stk', x.stk, 'Always stacks')) + '</div></div>';
  });
  h += '<button type="button" class="btn sm" data-fe="add-mod" style="justify-self:start">' + glyph('plus') + ' Add a change</button></fieldset>';
  // triggers
  const ons = [['roundStart', 'Start of each round'], ['roundEnd', 'End of each round']].concat(d.mode === 'toggle' ? [['activate', 'When it turns on'], ['end', 'When it ends']] : d.mode === 'action' ? [['use', 'When used']] : []).concat([['encStart', 'When a fight starts'], ['encEnd', 'When a fight ends'], ['refresh', 'On a rest/refresh'], ['zero', 'When a pool hits 0']]);
  const fxs = [['heal', 'Heal'], ['restore', 'Restore pool'], ['damage', 'Take damage'], ['spend', 'Spend pool'], ['set', 'Set pool to'], ['temp', 'Gain temporary'], ['activate', 'Turn on ability'], ['deactivate', 'Turn off ability'], ['msg', 'Show a reminder']];
  h += '<fieldset class="fs"><legend>Automation</legend><p class="empty" style="padding:0">Things that happen by themselves: fast healing each round, ongoing damage, “when HP hits 0, stay at 1”, turning on a follow-up condition…</p>';
  d.trig.forEach((t, i) => {
    const needPool = ['heal', 'restore', 'damage', 'spend', 'set', 'temp'].includes(t.fx) || t.on === 'zero';
    const needFeat = t.fx === 'activate' || t.fx === 'deactivate';
    h += '<div class="lrow trig-row">' + fld('When', sel('trig.' + i + '.on', t.on, ons.some(([k]) => k === t.on) ? ons : ons.concat([[t.on, t.on]]), true)) + fld('Do', sel('trig.' + i + '.fx', t.fx, fxs, true)) +
      (needPool ? fld('Pool', sel('trig.' + i + '.pool', t.pool, ch.pools.map((p) => [p.id, p.name]))) : needFeat ? fld('Ability', sel('trig.' + i + '.feat', t.feat, [['', 'Pick…']].concat(ch.features.filter((f) => f.id !== d.id).map((f) => [f.id, f.name])))) : '<span></span>') +
      (t.fx === 'msg' ? fld('Text', inp('trig.' + i + '.text', t.text)) : needFeat ? '<span></span>' : fld('Amount', inp('trig.' + i + '.amt', t.amt, { mono: true }) + fErr(t.amt))) +
      '<button type="button" class="mini-btn danger rm" data-fe="rm" data-list="trig" data-i="' + i + '" aria-label="Remove">' + glyph('x') + '</button>' +
      (t.on === 'refresh' ? '<div class="mod-extra">' + fld('Which rest', sel('trig.' + i + '.ref', t.ref, ch.refreshes.map((r) => [r.id, r.name]))) + '</div>' : '') + '</div>';
  });
  h += '<button type="button" class="btn sm" data-fe="add-trig" style="justify-self:start">' + glyph('plus') + ' Add automation</button></fieldset>';
  // summons
  h += '<fieldset class="fs"><legend>Summons, clones & separate-HP forms</legend><label class="check"><input type="checkbox" data-fe="summon"' + (d.summon ? ' checked' : '') + '> Using this creates things with their own HP bars</label>';
  if (d.summon) {
    h += '<div class="grid4">' + fld('Name', inp('summon.name', d.summon.name)) + fld('How many per use', inp('summon.count', d.summon.count, { mono: true })) + fld('Max at once', inp('summon.max', d.summon.max, { mono: true, ph: 'no limit' })) + fld('HP each', inp('summon.hp', d.summon.hp, { mono: true, ph: 'e.g. floor(@hp.max*2/3)' }) + fErr(d.summon.hp)) + '</div>' +
      '<div class="chips">' + chk('summon.overflow', d.summon.overflow, 'Extra damage carries over to you') + chk('summon.endAtZero', d.summon.endAtZero, 'Ability ends when it drops') + chk('summon.persist', d.summon.persist, 'Stays after the ability/fight ends') + '</div>';
  }
  h += '</fieldset>';
  if (window.Triggers35) h += '<div class="trg">' + window.Triggers35.editorHtml(ch, d) + '</div>';
  return h;
}
document.addEventListener('change', (e) => {
  const s = e.target.closest('select[data-pick]'); if (!s || !s.value) return;
  const m = s.closest('.modal'); if (!m) return;
  const ev = new CustomEvent('fe-pick', { detail: { key: s.dataset.pick, id: s.value } }); m.dispatchEvent(ev);
});

/* ---------- icon picker ---------- */
UI.iconPicker = (anchor, cur, onPick) => {
  const names = UI.iconNames();
  const grid = (q) => names.filter((n) => !q || n.includes(q)).slice(0, 400).map((n) => '<button type="button" class="' + (n === cur ? 'on' : '') + '" data-ic="' + n + '" title="' + n.replace(/-/g, ' ') + '">' + icon(n) + '</button>').join('');
  const p = UI.pop('<h4>Pick an icon</h4><input class="in" id="icq" placeholder="Search: sword, fire, shield, monkey…" style="margin-bottom:8px"><div class="icon-pick" id="icg">' + grid('') + '</div><p style="margin:6px 0 0;font-size:11px;color:var(--ink3)">Icons from game-icons.net (CC BY 3.0).</p>', anchor);
  p.style.width = 'min(460px,94vw)';
  const q = p.querySelector('#icq');
  q.addEventListener('input', () => { p.querySelector('#icg').innerHTML = grid(q.value.trim().toLowerCase().replace(/\s+/g, '-')); });
  p.onclick = (e) => { const b = e.target.closest('[data-ic]'); if (!b) return; onPick(b.dataset.ic); UI.closePop(); };
};

/* ---------- stat editor ---------- */
UI.editStat = (sid, section) => {
  const ch = App.ch;
  const orig = sid ? ch.stats.find((s) => s.id === sid) : null;
  const d = E.clone(orig || E.blankStat({ section: section || ch.sections[0] || 'Other', id: '' }));
  const tagsText = () => (d.tags || []).join(', ');
  const m = UI.modal({ title: orig ? 'Edit stat' : 'New stat', icon: 'upgrade', body: '<div id="se" style="display:grid;gap:12px"></div>', footer: (orig ? '<button type="button" class="btn danger" data-se="del">' + glyph('trash') + ' Delete</button>' : '') + '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" data-se="save">Save</button>' });
  const box = m.querySelector('#se');
  const preview = () => {
    const c = E.clone(ch); const tmp = E.blankStat(Object.assign({}, d, { id: d.id || '__new', tags: d.tags }));
    const idx = c.stats.findIndex((s) => s.id === (orig ? orig.id : '__none'));
    if (idx >= 0) c.stats[idx] = tmp; else c.stats.push(tmp);
    try { const V = E.compute(c); const sv = V.stats[tmp.id]; return 'Total <b>' + UI.fmtStat(tmp, sv.value) + '</b>' + (sv.mod != null ? ' modifier <b>' + (sv.mod >= 0 ? '+' : '−') + Math.abs(sv.mod) + '</b>' : '') + (V.errors.length ? ' <span style="color:var(--bad)">' + esc(V.errors[0]) + '</span>' : ''); } catch (e) { return esc(e.message); }
  };
  const draw = () => {
    const secs = ch.sections.slice(); if (d.section && !secs.includes(d.section)) secs.push(d.section);
    box.innerHTML = '<div class="grid3">' + fld('Name', inp('name', d.name)) + fld('Reference', orig ? '<input class="in mono" value="@' + esc(d.id) + '" disabled>' : inp('id', d.id, { mono: false, ph: E.slug(d.name) }), orig ? 'Formulas use this.' : 'Leave blank to make one from the name.') + fld('Short name', inp('abbr', d.abbr, { ph: 'AC, STR…' })) + '</div>' +
      '<div class="grid3">' + fld('Section', '<select class="in" data-k="section">' + secs.map((s) => opt(s, s, d.section)).join('') + '</select><input class="in" id="seNewSec" placeholder="…or type a new section" style="margin-top:4px;min-height:34px;padding:4px 8px">') + fld('Base value', '<input class="in" type="number" step="any" data-k="base" data-num value="' + esc(d.base) + '">') + fld('Shown as', sel('display', d.display, [['num', 'Number'], ['signed', '+/− bonus'], ['score', 'Score (with modifier)'], ['ft', 'Feet'], ['pct', 'Percent']])) + '</div>' +
      fld('Formula (added to the base)', inp('formula', d.formula, { mono: true, ph: 'e.g. @dex.mod + @wis.mod' }) + fErr(d.formula), 'Use @ref for other stats, @ref.mod for modifiers, @perm.ref for values without temporary effects, @hp / @hp.max for pools.') +
      '<div class="grid2">' + fld('Modifier formula (optional)', inp('mod', d.mod, { mono: true, ph: 'floor((@value-10)/2)' }) + fErr(d.mod), 'Gives this stat a second number, @' + esc(d.id || 'ref') + '.mod. <button type="button" class="mini-btn" data-se="d20">d20 style</button>') +
      fld('Tags', '<input class="in" id="seTags" value="' + esc(tagsText()) + '" placeholder="ability, save, skill, attack, defense…">', 'Abilities can target every stat with a tag at once, like “+2 to all saves”.') + '</div>' +
      '<div class="grid3">' + fld('Suffix', inp('suffix', d.suffix, { ph: '/— , /epic' })) + '<div class="fld"><span>Battle tab</span>' + chk('pin', d.pin, 'Pin as a tile') + '</div>' + fld('Notes', inp('desc', d.desc)) + '</div>' +
      '<div class="preview-line" id="sePrev">' + preview() + '</div>';
  };
  draw();
  bindDraft(box, d, draw, () => { const p = box.querySelector('#sePrev'); if (p) p.innerHTML = preview(); });
  box.addEventListener('input', (e) => { if (e.target.id === 'seTags') { d.tags = e.target.value.split(',').map((t) => E.slug(t.trim())).filter((t) => t && t !== 'x'); box.querySelector('#sePrev').innerHTML = preview(); } if (e.target.id === 'seNewSec') d._newSec = e.target.value.trim(); });
  m.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-se]'); if (!b) return;
    if (b.dataset.se === 'd20') { d.mod = 'floor((@value-10)/2)'; if (d.display === 'num') d.display = 'score'; draw(); }
    if (b.dataset.se === 'del') { if (await UI.confirm('Delete ' + d.name + '?', 'Formulas that use @' + d.id + ' will treat it as 0.', 'Delete', true)) App.edit(() => { ch.stats = ch.stats.filter((s) => s.id !== orig.id); }); }
    if (b.dataset.se === 'save') {
      if (d._newSec) { d.section = d._newSec; }
      delete d._newSec;
      if (!orig) { d.id = uniqueId(ch.stats.concat(ch.pools, ch.features), E.slug(d.id || d.name)); }
      App.edit(() => {
        if (!ch.sections.includes(d.section)) ch.sections.push(d.section);
        if (orig) Object.assign(orig, E.blankStat(d)); else ch.stats.push(E.blankStat(d));
      });
      UI.closeModal();
    }
  });
};

/* ---------- pool editor ---------- */
UI.editPool = (pid) => {
  const ch = App.ch;
  const orig = pid ? ch.pools.find((p) => p.id === pid) : null;
  const d = E.clone(orig || E.blankPool({ id: '' }));
  d.refresh = d.refresh || {};
  const m = UI.modal({ title: orig ? 'Edit pool' : 'New pool', icon: 'round-bottom-flask', body: '<div id="pe" style="display:grid;gap:12px"></div>', footer: (orig ? '<button type="button" class="btn danger" data-pe="del">' + glyph('trash') + ' Delete</button>' : '') + '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" data-pe="save">Save</button>' });
  const box = m.querySelector('#pe');
  const refs = [{ id: 'encounter', name: 'End fight' }].concat(ch.refreshes);
  const draw = () => {
    let h = '<div class="grid3">' + fld('Name', inp('name', d.name)) + fld('Reference', orig ? '<input class="in mono" value="@' + esc(d.id) + '" disabled>' : inp('id', d.id, { ph: E.slug(d.name) })) + fld('Short name', inp('abbr', d.abbr, { ph: 'HP, Ki, PP' })) + '</div>' +
      '<div class="grid3">' + fld('Kind', sel('kind', d.kind, [['resource', 'Resource (ki, slots, charges)'], ['health', 'Health (temp HP, damage/heal buttons)']])) + fld('Maximum', inp('max', d.max, { mono: true, ph: 'e.g. 110 + @wis.mod + @con.mod' }) + fErr(d.max)) + fld('Current', '<input class="in" type="number" data-k="cur" data-num value="' + esc(d.cur) + '">') + '</div>' +
      '<div class="grid4">' + fld('Colour', '<input class="in" type="color" data-k="color" value="' + esc(UI.safeColor(d.color) || '#3a7bd5') + '" style="padding:2px">') + fld('Shown as', sel('display', d.display, [['bar', 'Bar'], ['pips', 'Pips / orbs'], ['number', 'Number']])) +
      fld('When the maximum changes', sel('track', d.track, [['delta', 'Current moves with it'], ['clamp', 'Only cap current']])) + '<div class="fld"><span>HUD</span>' + chk('hud', d.hud !== false, 'Show on the HUD') + '</div></div>';
    h += '<div class="sec-title">Refills<span class="grow"></span></div><div class="grid2">';
    for (const r of refs) {
      const v = d.refresh[r.id] ?? '';
      const mode = v === 'full' ? 'full' : E.blank(v) ? '' : 'amt';
      h += '<div class="lrow" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)"><label class="fld"><span>' + esc(r.name) + '</span><select class="in" data-ref="' + esc(r.id) + '">' + opt('', 'Nothing', mode) + opt('full', 'Refill completely', mode) + opt('amt', 'Restore an amount', mode) + '</select></label>' + (mode === 'amt' ? fld('Amount', inp('refresh.' + r.id, v, { mono: true })) : '<span></span>') + '</div>';
    }
    h += '</div>' + fld('Notes', inp('desc', d.desc));
    box.innerHTML = h;
  };
  draw();
  bindDraft(box, d, draw);
  box.addEventListener('change', (e) => { const s = e.target.closest('[data-ref]'); if (!s) return; d.refresh[s.dataset.ref] = s.value === 'amt' ? '1' : s.value; draw(); });
  m.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-pe]'); if (!b) return;
    if (b.dataset.pe === 'del') { if (await UI.confirm('Delete ' + d.name + '?', 'Costs and formulas that use it will stop working.', 'Delete', true)) App.edit(() => { ch.pools = ch.pools.filter((p) => p.id !== orig.id); }); }
    if (b.dataset.pe === 'save') {
      if (!orig) d.id = uniqueId(ch.stats.concat(ch.pools, ch.features), E.slug(d.id || d.name));
      d.lastMax = null;
      App.edit(() => { if (orig) Object.assign(orig, E.blankPool(d)); else ch.pools.push(E.blankPool(d)); });
      UI.closeModal();
    }
  });
};

/* ---------- attack editor ---------- */
UI.editAttack = (aid) => {
  const ch = App.ch;
  const orig = aid ? ch.attacks.find((a) => a.id === aid) : null;
  const d = E.clone(orig || E.blankAttack({}));
  const m = UI.modal({ title: orig ? 'Edit attack' : 'New attack', icon: 'crossed-swords', body: '<div id="ae" style="display:grid;gap:12px"></div>', footer: (orig ? (/^atk_/.test(orig.id) ? '<button type="button" class="btn ghost" data-ae="reset">Reset to default</button>' : '<button type="button" class="btn danger" data-ae="del">' + glyph('trash') + ' Delete</button>') : '') + '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" data-ae="save">Save</button>' });
  const box = m.querySelector('#ae');
  const setDur = (x) => { const n = Math.max(1, Math.floor(Number((x.dur && x.dur.n) || 1))), u = (x.dur && x.dur.u) || 'rounds'; x.dur = { n, u }; x.left = n * (u === 'hours' ? 600 : u === 'minutes' ? 10 : 1); };
  box.addEventListener('change', (e) => {
    const t = e.target; let i;
    if ((i = t.dataset.aet) !== undefined) { const x = d.dice[+i]; if (!x) return; if (t.checked) { x.temp = true; x.dur = x.dur || { n: 1, u: 'rounds' }; setDur(x); } else { delete x.temp; delete x.dur; delete x.left; } draw(); }
    else if ((i = t.dataset.aen) !== undefined) { const x = d.dice[+i]; if (!x) return; x.dur = Object.assign({}, x.dur, { n: t.value }); setDur(x); draw(); }
    else if ((i = t.dataset.aeu) !== undefined) { const x = d.dice[+i]; if (!x) return; x.dur = Object.assign({}, x.dur, { u: t.value }); setDur(x); draw(); }
  });
  const preview = () => { const c = E.clone(ch); const i = c.attacks.findIndex((a) => a.id === d.id); const t = E.blankAttack(d); if (i >= 0) c.attacks[i] = t; else c.attacks.push(t); const av = E.compute(c).attacks[t.id]; return 'To-hit <b>' + av.hits.map((x) => (x >= 0 ? '+' : '−') + Math.abs(x)).join(' / ') + '</b> · Damage <b>' + esc(av.text) + '</b> · avg ' + nfmt(av.avg); };
  const draw = () => {
    let h = '<div class="grid3">' + fld('Name', inp('name', d.name)) + '<div class="fld"><span>Icon</span><button type="button" class="slot" data-ae="icon" style="width:48px;height:48px" aria-label="Pick icon">' + icon(d.icon) + '</button></div>' + fld('Tags', '<input class="in" id="aeTags" value="' + esc((d.tags || []).join(', ')) + '" placeholder="melee, ranged, spell, staff">', 'Buffs can target “all melee attacks” by tag.') + '</div>' +
      '<div class="grid4">' + fld('Add a stat', sel('stat', d.stat, [['', 'None']].concat(App.ch.stats.map((s) => [s.id, s.name])))) + fld('To-hit formula', inp('hit', d.hit, { mono: true, ph: '209 - @E' }) + fErr(d.hit)) + fld('Attacks', inp('count', d.count, { mono: true })) + fld('Each extra attack −', inp('iter', d.iter, { mono: true })) + '</div>';
    h += '<div class="sec-title">Damage dice<span class="grow"></span><button type="button" class="mini-btn" data-ae="add-die">' + glyph('plus') + ' Dice</button></div>';
    const left = (x) => { const r = Number(x.left) || 0; return r >= 600 && r % 600 === 0 ? (r / 600) + ' hour' + (r === 600 ? '' : 's') : r >= 10 && r % 10 === 0 ? (r / 10) + ' minute' + (r === 10 ? '' : 's') : r + ' round' + (r === 1 ? '' : 's'); };
    d.dice.forEach((x, i) => { h += '<div class="lrow cost-row">' + fld('Dice', inp('dice.' + i + '.d', x.d, { mono: true, ph: '200d10' })) + fld('Type', inp('dice.' + i + '.type', x.type, { ph: 'bludgeoning' })) + '<button type="button" class="mini-btn danger rm" data-ae="rm-die" data-i="' + i + '" aria-label="Remove">' + glyph('x') + '</button></div>' +
      // temporary dice: how long they last, counted down by rounds and passing time, then removed
      '<div class="ae-temp"><label><input type="checkbox" data-aet="' + i + '"' + (x.temp ? ' checked' : '') + '> Temporary</label>' + (x.temp ? '<span>lasts</span><input class="in mono" type="number" min="1" data-aen="' + i + '" value="' + ((x.dur && x.dur.n) || 1) + '"><select class="in" data-aeu="' + i + '">' + ['rounds', 'minutes', 'hours'].map((u) => '<option' + (((x.dur && x.dur.u) || 'rounds') === u ? ' selected' : '') + '>' + u + '</option>').join('') + '</select><em>' + left(x) + ' left</em>' : '') + '</div>'; });
    h += '<div class="grid3">' + fld('Flat damage', inp('flat', d.flat, { mono: true, ph: '99 - @E' }) + fErr(d.flat)) + fld('Critical', inp('crit', d.crit, { ph: '19-20/×2' })) + fld('Reach / range', inp('reach', d.reach, { ph: '10 ft' })) + '</div>' + fld('Notes', '<textarea class="in" data-k="note" rows="2">' + esc(d.note) + '</textarea>');
    // what rolling it costs: the ability it belongs to (its pool, action and uses), or its own pool cost
    const owners = App.ch.features.filter((f) => f.mode === 'action' || f.mode === 'toggle' || (f.costs && f.costs.length));
    h += '<div class="sec-title">What it costs<span class="grow"></span><button type="button" class="mini-btn" data-ae="add-cost"' + (d.fid ? ' disabled' : '') + '>' + glyph('plus') + ' Pool cost</button></div>' +
      fld('Part of an ability', '<select class="in" id="aeFid"><option value="">None: a plain attack</option>' + owners.map((f) => '<option value="' + esc(f.id) + '"' + (d.fid === f.id ? ' selected' : '') + '>' + esc(f.name) + ((f.costs || []).length ? ' (' + f.costs.map((c) => { const p = App.ch.pools.find((x) => x.id === c.pool); return c.amt + ' ' + (p ? p.name : ''); }).join(', ') + ')' : '') + '</option>').join('') + '</select>', 'Rolling it pays that ability’s pool, action and uses first; using the ability rolls this attack.');
    if (!d.fid) (d.costs || []).forEach((c, i) => { h += '<div class="lrow cost-row">' + fld('Pool', '<select class="in" data-aec="pool" data-i="' + i + '">' + App.ch.pools.map((p) => '<option value="' + esc(p.id) + '"' + (c.pool === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select>') + fld('Amount', '<input class="in mono" data-aec="amt" data-i="' + i + '" value="' + esc(c.amt) + '">') + '<button type="button" class="mini-btn danger rm" data-ae="rm-cost" data-i="' + i + '" aria-label="Remove">' + glyph('x') + '</button></div>'; });
    h += '<div class="preview-line" id="aePrev">' + preview() + '</div>';
    box.innerHTML = h;
  };
  draw();
  bindDraft(box, d, draw, () => { const p = box.querySelector('#aePrev'); if (p) p.innerHTML = preview(); });
  box.addEventListener('change', (e) => { if (e.target.id === 'aeFid') { d.fid = e.target.value || undefined; if (d.fid) d.costs = []; draw(); } else if (e.target.dataset.aec) { const c = d.costs[Number(e.target.dataset.i)]; if (c) c[e.target.dataset.aec] = e.target.value; } });
  box.addEventListener('input', (e) => { if (e.target.dataset.aec) { const c = (d.costs || [])[Number(e.target.dataset.i)]; if (c) c[e.target.dataset.aec] = e.target.value; } });
  box.addEventListener('input', (e) => { if (e.target.id === 'aeTags') { d.tags = e.target.value.split(',').map((t) => E.slug(t.trim())).filter((t) => t && t !== 'x'); } });
  m.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ae]'); if (!b) return;
    const a = b.dataset.ae;
    if (a === 'icon') UI.iconPicker(b, d.icon, (n) => { d.icon = n; draw(); });
    if (a === 'add-die') { d.dice.push({ d: '1d6', type: '' }); draw(); }
    if (a === 'rm-die') { d.dice.splice(Number(b.dataset.i), 1); draw(); }
    if (a === 'add-cost') { const uses = {}; for (const f of App.ch.features) for (const c of f.costs || []) uses[c.pool] = (uses[c.pool] || 0) + 1; const p = App.ch.pools.filter((x) => x.kind !== 'health').sort((x, y) => (uses[y.id] || 0) - (uses[x.id] || 0))[0] || App.ch.pools[0]; if (p) { d.costs = (d.costs || []).concat([{ pool: p.id, amt: '1' }]); draw(); } }
    if (a === 'rm-cost') { d.costs.splice(Number(b.dataset.i), 1); draw(); }
    if (a === 'reset' && orig && /^atk_/.test(orig.id)) { if(await UI.confirm('Reset attack edits?', 'Restore generated weapon or class defaults.', 'Reset', true)){App.edit(()=>{if(ch.atkEdits)delete ch.atkEdits[orig.id];});UI.closeModal();} return; }
    if (a === 'del') { if (await UI.confirm('Delete ' + d.name + '?', 'Removes it from the sheet and hotbar.', 'Delete', true)) App.edit(() => { ch.attacks = ch.attacks.filter((x) => x.id !== orig.id); ch.hotbar = ch.hotbar.map((s) => (s && s.k === 'a' && s.id === orig.id ? null : s)); }); }
    if (a === 'save') { if (d.dice.some(x=>inputError('dice.0.d',x.d)) || ['hit','flat','count','iter'].some(k=>E.formulaError(d[k]))) { UI.toast({text:'Correct the highlighted attack fields',kind:'warn'}); return; } App.edit(() => {
      // attacks the app builds from gear and class are rebuilt on every change: remember the player's edits on top of them
      if (orig && /^atk_/.test(orig.id || '')) {
        const ov = { fields: {} }, same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
        const prev = (ch.atkEdits && ch.atkEdits[orig.id]) || null;
        // Preserve a previous override even if this edit only changes notes or another field.
        const newDice=d.dice||[], shown=orig.dice||[];
        if (same(newDice,shown)) { if (prev?.dice) ov.dice=E.clone(prev.dice); else if(prev?.extraDice) ov.extraDice=E.clone(prev.extraDice); }
        else if (!prev?.dice && newDice.length>shown.length && same(newDice.slice(0,shown.length),shown)) ov.extraDice=E.clone((prev?.extraDice||[]).concat(newDice.slice(shown.length)));
        else ov.dice=E.clone(newDice);
        for (const k of ['name', 'icon', 'hit', 'flat', 'crit', 'note', 'count', 'iter', 'reach', 'stat', 'costs', 'fid', 'tags']) if (d[k] !== undefined && !same(d[k], orig[k])) ov.fields[k] = E.clone(d[k]);
        if (prev) ov.fields = Object.assign({}, prev.fields || {}, ov.fields);
        ch.atkEdits = ch.atkEdits || {};
        if (!ov.dice && !(ov.extraDice && ov.extraDice.length) && !Object.keys(ov.fields).length) delete ch.atkEdits[orig.id]; else ch.atkEdits[orig.id] = ov;
      }
      if (orig) Object.assign(orig, E.blankAttack(d)); else { ch.attacks.push(E.blankAttack(d)); App.hotbarAdd('a', d.id, true); } }); UI.closeModal(); }
  });
};

/* ---------- kits, new character, customize, roster ---------- */
UI.kitsModal = () => {
  const m = UI.modal({ title: 'Starter kits', icon: 'backpack', body: '<p class="empty" style="padding:0">Pick any. They only add what is missing, and everything stays editable.</p><div class="kit-list">' + window.Kits.list.map((k) => '<label class="kit"><input type="checkbox" value="' + esc(k.id) + '">' + icon(k.icon) + '<div><b>' + esc(k.name) + '</b><small>' + esc(k.desc) + '</small></div></label>').join('') + '</div>', footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="kitGo">Add selected</button>' });
  m.querySelector('#kitGo').onclick = () => { const ids = [...m.querySelectorAll('input:checked')].map((x) => x.value); if (ids.length) App.edit(() => { for (const id of ids) window.Kits.apply(App.ch, id); App.autoHotbar(); }); UI.closeModal(); };
};
UI.newCharacter = async () => {
  const S = window.SRD, D = window.D35;
  try { await S.load('classes', 'races'); } catch (e) { /* offline list stays short */ }
  const races = S.list('races').filter((r) => r.traits && r.traits.length > 2).sort((a, b) => (a.src === 'core' ? 0 : 1) - (b.src === 'core' ? 0 : 1) || a.name.localeCompare(b.name));
  const classes = S.list('classes').slice().sort((a, b) => ((a.kind === 'base' ? 0 : a.kind === 'npc' ? 2 : 1) - (b.kind === 'base' ? 0 : b.kind === 'npc' ? 2 : 1)) || a.name.localeCompare(b.name));
  const clsOpts = (sel) => '<option value="">— none —</option>' + ['base', 'prestige', 'psionic', 'epic', 'npc', 'variant'].map((k) => { const list = classes.filter((c) => (c.kind || 'base') === k); return list.length ? '<optgroup label="' + ({ base: 'Base classes', prestige: 'Prestige classes', psionic: 'Psionic classes', epic: 'Epic', npc: 'NPC classes', variant: 'Variants' })[k] + '">' + list.map((c) => '<option value="' + esc(c.id) + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</optgroup>' : ''; }).join('') + (classes.some((c) => !['base', 'prestige', 'psionic', 'epic', 'npc', 'variant'].includes(c.kind || 'base')) ? '<optgroup label="Other">' + classes.filter((c) => !['base', 'prestige', 'psionic', 'epic', 'npc', 'variant'].includes(c.kind || 'base')).map((c) => '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>').join('') + '</optgroup>' : '');
  const std = [15, 14, 13, 12, 10, 8];
  const m = UI.modal({ title: 'New 3.5 character', icon: 'crown', cls: 'wide', body:
    '<div class="grid2"><label class="fld"><span>Name</span><input class="in" id="ncName" placeholder="Hero name"></label><label class="fld"><span>Race</span><select class="in" id="ncRace"><option value="">Pick later</option>' + ['player', 'monster'].map((g) => { const list = races.filter((r) => (r.monster ? 'monster' : 'player') === g); return list.length ? '<optgroup label="' + (g === 'player' ? 'Player races' : 'Monsters as races (level adjustment)') + '">' + list.map((r) => '<option value="' + esc(r.id) + '"' + (r.id === 'human' ? ' selected' : '') + '>' + esc(r.name) + (r.monster ? ' (' + (r.hd ? r.hd + ' HD, ' : '') + 'LA +' + (r.la || 0) + ')' : '') + '</option>').join('') + '</optgroup>' : ''; }).join('') + '</select></label></div>' +
    '<div class="grid3"><label class="fld"><span>Class</span><select class="in" id="ncCls">' + clsOpts('fighter') + '</select></label><label class="fld"><span>Level</span><input class="in" id="ncLv" type="number" min="1" value="1"></label><label class="check" style="align-self:end"><input type="checkbox" id="ncG"> Gestalt</label></div>' +
    '<div class="grid3" id="ncGrow" hidden><label class="fld"><span>Second class (side B)</span><select class="in" id="ncCls2">' + clsOpts('') + '</select></label><label class="fld"><span>Level</span><input class="in" id="ncLv2" type="number" min="1" value="1"></label></div>' +
    '<div class="sec-title">Ability scores<span class="grow"></span><small>Type your scores; race bonuses are added for you.</small></div><div class="grid6">' + window.D35.ABIL.map((k, i) => '<label class="fld"><span>' + window.D35.ABIL_ABBR[k] + '</span><input class="in" type="number" data-ab="' + k + '" value="' + std[i] + '"></label>').join('') + '</div>' +
    '<p class="hint">Tip: the 3.5 "elite array" is 15, 14, 13, 12, 10, 8. Your DM may use point buy or rolled scores instead.</p>',
    footer: '<button type="button" class="btn ghost" id="ncPdf">' + glyph('upload') + ' Import a sheet instead</button><span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="ncGo">Create</button>' });
  m.querySelector('#ncName').focus();
  m.querySelector('#ncG').onchange = (e) => { m.querySelector('#ncGrow').hidden = !e.target.checked; };
  m.querySelector('#ncGo').onclick = () => {
    const g = (id) => m.querySelector('#' + id);
    const o = { name: g('ncName').value.trim() || 'New Hero', race: g('ncRace').value, cls: g('ncCls').value, level: Math.max(1, Number(g('ncLv').value) || 1), gestalt: g('ncG').checked, cls2: g('ncCls2').value, level2: Math.max(1, Number(g('ncLv2').value) || 1),
      abil: Object.fromEntries([...m.querySelectorAll('[data-ab]')].map((i) => [i.dataset.ab, Number(i.value) || 10])) };
    UI.closeModal(); App.newCharacter35(o);
  };
  m.querySelector('#ncPdf').onclick = () => { UI.closeModal(); UI.state.tab = 'import'; App.render(); };
};
UI.customize = (only) => {
  const ch = App.ch;
  const draw = () => {
    const th = ch.theme || {};
    let h = '<section data-sec="look" style="display:grid;gap:14px"><div class="skin-grid">' + UI.SKINS.map((s) => '<button type="button" class="skin-card skin-' + s.id + (th.skin === s.id || (!th.skin && s.id === 'gilded') ? ' on' : '') + '" data-skin="' + s.id + '"><div class="sw"><div class="p"></div><div class="b"><div class="bar"><i class="fill" style="width:72%"></i></div><div class="sl"><i></i><i></i><i></i><i></i><i></i></div></div></div><span class="nm">' + esc(s.name) + '<small>' + esc(s.note) + '</small></span></button>').join('') + '</div>';
    h += '<div class="grid3">' +
      fld('Accent', '<div style="display:flex;gap:6px"><input class="in" type="color" data-th="accent" value="' + esc(UI.safeColor(th.accent) || '#d4af6a') + '" style="padding:2px"><button type="button" class="mini-btn" data-thclear="accent">Skin default</button></div>') +
      fld('Highlight', '<div style="display:flex;gap:6px"><input class="in" type="color" data-th="accent2" value="' + esc(UI.safeColor(th.accent2) || '#f3d79b') + '" style="padding:2px"><button type="button" class="mini-btn" data-thclear="accent2">Skin default</button></div>') +
      fld('Health bar', '<div style="display:flex;gap:6px"><input class="in" type="color" data-th="hp" value="' + esc(UI.safeColor(th.hp) || '#b3261e') + '" style="padding:2px"><button type="button" class="mini-btn" data-thclear="hp">Skin default</button></div>') + '</div>';
    h += '<div class="grid2">' + fld('Heading font', '<select class="in" data-th="fontHead"><option value="">Skin default</option>' + UI.FONTS_HEAD.map((f) => opt(f, f, th.fontHead || '')).join('') + '</select>') + fld('Body font', '<select class="in" data-th="fontBody"><option value="">Skin default</option>' + UI.FONTS_BODY.map((f) => opt(f, f, th.fontBody || '')).join('') + '</select>') + '</div>';
    h += '<div class="grid3">' + fld('Background image', '<div style="display:flex;gap:6px"><button type="button" class="btn sm" data-thbg="up">' + glyph('upload') + (th.bg ? ' Change' : ' Upload') + '</button>' + (th.bg ? '<button type="button" class="mini-btn danger" data-thbg="clear">Remove</button>' : '') + '</div>') +
      fld('Background dimming', '<input type="range" min="0" max="0.9" step="0.05" data-th="bgDim" value="' + esc(th.bgDim ?? 0.55) + '" style="accent-color:var(--gold)">') +
      fld('HUD size', '<input type="range" min="0.75" max="1.4" step="0.05" data-th="hudScale" value="' + esc(th.hudScale || 1) + '" style="accent-color:var(--gold)">') + '</div>';
    h += '<div class="grid4">' + fld('Hotbar slots per row', '<select class="in" data-th="slots">' + [8, 10, 12, 14, 16].map((n) => opt(n, n, th.slots || 12)).join('') + '</select>') + fld('Hotbar rows', '<select class="in" data-th="rows">' + [1, 2, 3].map((n) => opt(n, n, th.rows || 2)).join('') + '</select>') +
      '<div class="fld"><span>Ambient effects</span><label class="check"><input type="checkbox" data-th="fx"' + (th.fx === false ? '' : ' checked') + '> Embers, snow, stars…</label></div>' +
      '<div class="fld"><span>Animations</span><label class="check"><input type="checkbox" data-set="motion"' + (App.settings.motion === false ? '' : ' checked') + '> On (all characters)</label></div></div>';
    h += '</section><section data-sec="sound" style="display:grid;gap:14px"><div class="grid2"><div class="fld"><span>Sound effects</span><label class="check"><input type="checkbox" data-set="sound"' + (window.Sfx.on ? ' checked' : '') + '> On</label></div>' + fld('Volume', '<input type="range" min="0" max="1" step="0.05" data-set="vol" value="' + esc(window.Sfx.vol) + '" style="accent-color:var(--gold)">') + '</div>';
    h += '<div class="grid3">' + fld('Dice', '<select class="in" data-set="diceSize">' + [['both', 'Big d20 for saves, initiative and crits'], ['big', 'Always the big d20'], ['small', 'Always the small card']].map(([v, l]) => '<option value="' + v + '"' + ((App.settings.diceSize || 'both') === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>') + '<div class="fld"><span>DM mode</span><label class="check"><input type="checkbox" data-set="dm"' + (App.settings.dm&&window.Foundry?.dmAllowed?.()!==false ? ' checked' : '') + (window.Foundry?.dmAllowed?.()===false?' disabled':'') + '> Show the DM tab</label></div><div class="fld"><span>Other systems</span><label class="check"><input type="checkbox" data-set="otherSystems"' + (App.settings.otherSystems ? ' checked' : '') + '> Show 5e and Pathfinder options</label></div></div>';
    const ui = ch.ui || {}; const lay = UI.Layout.state(ch);
    const note = (t) => '<span class="hint">' + esc(t) + '</span>';
    h += '</section><section data-sec="gm" style="display:grid;gap:14px">';
    if (window.Chibi) h += window.Chibi.customizeHtml();
    h += '</section><section data-sec="layout" style="display:grid;gap:14px"><div class="sec-title" style="margin-top:4px">Layout & hotbars<span class="grow"></span></div><div class="grid3">' +
      '<div class="fld"><span>Snap boxes to a grid</span><label class="check"><input type="checkbox" data-ui="snap"' + (lay.snap !== false ? ' checked' : '') + '> On</label>' + note('Boxes line up neatly when you drag them. Hold Alt while dragging to place freely.') + '</div>' +
      '<div class="fld"><span>Lock the layout</span><label class="check"><input type="checkbox" data-ui="lock"' + (lay.lock ? ' checked' : '') + '> Locked</label>' + note('Stops boxes from moving by accident mid-fight.') + '</div>' +
      '<div class="fld"><span>Form hotbars</span><label class="check"><input type="checkbox" data-ui="formSwap"' + (ui.formSwap === false ? '' : ' checked') + '> On</label>' + note('When a form turns on, your hotbar swaps to that form’s own moves.') + '</div>' +
      '<div class="fld"><span>Expiry warnings</span><label class="check"><input type="checkbox" data-ui="expiryWarn"' + (ui.expiryWarn === false ? '' : ' checked') + '> On</label>' + note('A heads-up one round before a buff runs out.') + '</div>' +
      '<div class="fld"><span>Lock hotbars</span><label class="check"><input type="checkbox" data-ui="hbLock"' + (ui.hbLock ? ' checked' : '') + '> Locked</label>' + note('Stops slots from being dragged around or off the bar.') + '</div>' +
      '<div class="fld"><span>Extra bars</span><div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn sm" data-uiact="bar">+ Bar</button>' + (ch.bars.some((b) => b.id === 'items') ? '' : '<button type="button" class="btn sm" data-uiact="items">+ Item bar</button>') + '</div>' + note('Extra bars are boxes on the Battle board, so you can drag them anywhere.') + '</div></div>';
    h += '</section><p style="margin:0;font-size:12px;color:var(--ink3)">Skins are original takes on game genres. Icons by Lorc, Delapouite & contributors at game-icons.net, licensed CC BY 3.0.</p>';
    return h;
  };
  const TITLES = { look: 'Look & skins', sound: 'Sound, dice & motion', gm: 'Your gamemaster', layout: 'Layout & hotbars' };
  const m = UI.modal({ title: TITLES[only] || 'Skins & customization', icon: 'crystal-ball', cls: 'wide', body: '<div id="cz" style="display:grid;gap:14px"' + (only ? ' data-only="' + only + '"' : '') + '></div>', footer: '<button type="button" class="btn ghost" id="czAll">Use this look for every character</button><span class="grow"></span><button type="button" class="btn primary" data-close>Done</button>' });
  const box = m.querySelector('#cz');
  const redraw = () => { box.innerHTML = draw(); };
  redraw();
  const apply = (fn) => { App.edit(() => { ch.theme = ch.theme || {}; fn(ch.theme); }, { undo: false }); UI.applyTheme(ch); };
  box.addEventListener('change', (e) => {
    const el = e.target; if (!el.dataset.ui) return;
    const k = el.dataset.ui;
    App.edit(() => { const lay = UI.Layout.state(ch); if (k === 'snap') lay.snap = el.checked; else if (k === 'lock') lay.lock = el.checked; else ch.ui[k] = k === 'hbLock' ? el.checked : el.checked ? undefined : false; }, { undo: false });
  });
  box.addEventListener('click', async (e) => {
    const ua = e.target.closest('[data-uiact]'); if (ua) { App.edit(() => window.HB.addBar(ch, ua.dataset.uiact === 'items' ? 'items' : undefined)); redraw(); UI.toast({ text: 'Bar added', kind: 'gold', sub: 'Find it as a box on the Battle board.' }); return; }
    const s = e.target.closest('[data-skin]'); if (s) { apply((t) => { t.skin = s.dataset.skin; }); redraw(); return; }
    const c = e.target.closest('[data-thclear]'); if (c) { apply((t) => { delete t[c.dataset.thclear]; }); redraw(); return; }
    const bg = e.target.closest('[data-thbg]'); if (bg) { if (bg.dataset.thbg === 'clear') apply((t) => { t.bg = null; }); else { const url = await App.pickImage(1600); if (url) apply((t) => { t.bg = url; }); } redraw(); }
  });
  box.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.th) { const k = el.dataset.th; const v = el.type === 'checkbox' ? (el.checked ? undefined : false) : el.value; apply((t) => { if (v === undefined) delete t[k]; else t[k] = ['bgDim', 'hudScale', 'slots', 'rows'].includes(k) ? Number(v) : v; }); }
    if (el.dataset.set) { const k = el.dataset.set; if (k === 'sound') window.Sfx.on = el.checked; if (k === 'vol') window.Sfx.vol = Number(el.value); if (k === 'motion') App.settings.motion = el.checked; if (k === 'diceSize') App.settings.diceSize = el.value; if (k === 'dm') { if(window.Foundry?.dmAllowed?.()===false){el.checked=false;return;}App.settings.dm = el.checked; if (window.DM35) window.DM35.setVisible(el.checked); } if (k === 'otherSystems') App.settings.otherSystems = el.checked; App.saveSettings(); UI.applyTheme(ch); App.render(); }
  });
  m.querySelector('#czAll').onclick = () => { App.themeAll(E.clone(ch.theme || {})); UI.toast({ text: 'Look applied to every character', kind: 'gold' }); };
};
UI.roster = () => {
  const root = document.getElementById('modalRoot');
  const list = App.roster();
  root.innerHTML = '<div class="drawer" role="dialog" aria-label="Characters"><header><h3>Characters</h3><button type="button" class="x-btn" data-close aria-label="Close">' + glyph('x') + '</button></header><div class="list">' +
    list.map((c) => '<div class="char' + (App.ch && c.id === App.ch.id ? ' on' : '') + '" data-open="' + esc(c.id) + '" role="button" tabindex="0"><span class="mini-portrait" style="background-image:' + UI.cssUrl(c.portrait) + '">' + (c.portrait ? '' : esc((c.name || '?').charAt(0).toUpperCase())) + '</span><div><b>' + esc(c.name) + '</b><small>' + esc(c.subtitle || '') + '</small></div><button type="button" class="mini-btn" data-dup="' + esc(c.id) + '" aria-label="Duplicate">' + glyph('copy') + '</button><button type="button" class="mini-btn danger" data-del34="' + esc(c.id) + '" aria-label="Delete ' + esc(c.name) + '" title="Delete character">' + glyph('x') + '</button></div>').join('') +
    '</div><footer><button type="button" class="btn primary" data-new>' + glyph('plus') + ' New character</button><button type="button" class="btn" data-pdf>' + glyph('upload') + ' Import a PDF sheet</button><button type="button" class="btn ghost" data-json>Import a saved .json</button>'+(PG.desktop?'<button type="button" class="btn ghost" data-restore34>Restore deleted character</button>':'')+'<p style="margin:0;font-size:12px;color:var(--ink3)">' + esc(App.storageNote()) + '</p></footer></div>';
  root.classList.add('open');
  root.querySelector('.drawer').addEventListener('click', async (e) => {
    const del=e.target.closest('[data-del34]');if(del){e.stopPropagation();UI.closeModal();await App.deleteChar(del.dataset.del34);return;}
    if(e.target.closest('[data-restore34]')){UI.closeModal();if(await UI.confirm('Restore from Trash','In the file picker, open Documents > Pocket Gamemaster > Characters > Trash. Select the most recent character JSON, not its .bak.json unless you want the older backup.','Choose file',false))await App.restoreDeleted34();return;}
    const dup = e.target.closest('[data-dup]'); if (dup) { e.stopPropagation(); App.duplicateChar(dup.dataset.dup); UI.closeModal(); return; }
    const o = e.target.closest('[data-open]'); if (o) { App.openChar(o.dataset.open); UI.closeModal(); return; }
    if (e.target.closest('[data-new]')) { UI.closeModal(); UI.newCharacter(); }
    if (e.target.closest('[data-pdf]')) { UI.closeModal(); UI.state.tab = 'import'; App.render(); }
    if (e.target.closest('[data-json]')) { UI.closeModal(); App.importJSONFile(); }
  });
};

/* ---------- popovers ---------- */
UI.damagePad = (mode, anchor) => {
  const ch = App.ch; const hp = E.healthPool(ch); if (!hp) return;
  const title = { dmg: 'Take damage', heal: 'Heal', temp: 'Temporary HP' }[mode];
  const targets = mode === 'dmg' || mode === 'heal' ? ch.combat.minions : [];
  const quick = mode === 'temp' ? [10, 25, 50, 100, 250, 500] : [1, 5, 10, 25, 50, 100, 250, 1000];
  const p = UI.pop('<h4>' + title + '</h4><div class="numpad"><input class="in" type="number" inputmode="numeric" id="npVal" placeholder="Amount" min="0">' +
    '<div class="quick">' + quick.map((q) => '<button type="button" data-q="' + q + '">+' + q + '</button>').join('') + '</div>' +
    (targets.length ? '<select class="in" id="npTarget">' + opt('', 'You (' + hp.name + ')', mode === 'dmg' ? ((targets.find((m) => m.overflow) || {}).id || '') : '') + targets.map((m) => opt(m.id, m.name + (m.overflow ? ' (takes hits first)' : ''), mode === 'dmg' ? ((targets.find((x) => x.overflow) || {}).id || '') : '')).join('') + '</select>' : '') +
    '<button type="button" class="btn primary" id="npGo">' + (mode === 'dmg' ? 'Apply damage' : mode === 'heal' ? 'Heal' : 'Set temporary HP') + '</button>' + (mode === 'temp' && hp.temp ? '<button type="button" class="btn sm ghost" id="npClear">Clear temporary HP</button>' : '') + '</div>', anchor);
  const val = p.querySelector('#npVal');
  if(mode==='dmg') val.insertAdjacentHTML('afterend','<label class="check"><input type="checkbox" id="npHit"> This damage is from one confirmed hit against me</label>');
  const D = window.D35, typed = mode === 'dmg' && ch.d35 && D && D.resolveDamage;
  if (typed) {
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const box = document.createElement('div'); box.className = 'dmgtype';
    box.innerHTML = '<label class="fld"><span>Damage type</span><select class="in" id="npType">' + D.DAMAGE_TYPES.map((t) => '<option value="' + t + '">' + cap(t) + '</option>').join('') + '</select></label><div class="byp" id="npBy" hidden><span class="hint">The weapon counts as</span>' + D.BYPASS.map((b) => '<label class="check"><input type="checkbox" value="' + b + '"> ' + b + '</label>').join('') + '</div><div class="np-prev" id="npPrev"></div>';
    val.insertAdjacentElement('afterend', box);
  }
  const resolve = () => { if (!typed) return null; const n = Math.floor(Math.abs(Number(val.value) || 0)); const type = p.querySelector('#npType').value; const by = [...p.querySelectorAll('#npBy input:checked')].map((x) => x.value); return D.resolveDamage(ch, n, { type, bypass: by }); };
  const preview = () => { if (!typed) return; const type = p.querySelector('#npType').value; p.querySelector('#npBy').hidden = !D.PHYSICAL.includes(type); const r = resolve(), el = p.querySelector('#npPrev'); if (!r || !Number(val.value)) { el.textContent = ''; return; } el.innerHTML = r.steps.length > 1 ? r.steps.map((s, i) => (i ? (s.v >= 0 ? ' + ' : ' − ') + Math.abs(s.v) + ' <small>' + UI.esc(s.label) + '</small>' : UI.esc(s.label))).join('') + ' = <b>' + r.taken + '</b> taken' : '<b>' + r.taken + '</b> taken'; };
  p.addEventListener('input', preview); p.addEventListener('change', preview);
  p.onclick = (e) => { const q = e.target.closest('[data-q]'); if (q) { val.value = (Number(val.value) || 0) + Number(q.dataset.q); val.focus(); preview(); } };
  const go = () => {
    const n = Math.floor(Math.abs(Number(val.value) || 0));
    const t = p.querySelector('#npTarget'); const mid = t ? t.value : '';
    const hit = mode==='dmg'&&!mid&&!!p.querySelector('#npHit')?.checked; if(!n&&!hit)return;
    const rr = typed && !mid ? resolve() : null; // read the type and weapon boxes before the pad closes
    UI.closePop();
    if (mid) App.act(mode === 'dmg' ? 'Damage' : 'Heal', (ev) => E.minionAdjust(ch, mid, mode === 'dmg' ? -n : n, ev));
    else if (mode === 'temp') App.act('Temporary HP', (ev) => { E.setTemp(ch, hp.id, n, ev); E.log(ch, 'Gained ' + n + ' temporary ' + hp.name, 'buff'); });
    else if (rr) {
      const r = rr, took = r.taken, how = r.steps.length > 1 ? ' (' + r.steps.slice(1).map((s) => s.label + ' ' + (s.v >= 0 ? '+' : '−') + Math.abs(s.v)).join(', ') + ')' : '';
      App.act('Damage', (ev) => { if(hit)ev.push({type:'confirmed-hit-received'}); if (took > 0) E.adjustPool(ch, hp.id, -took, ev); E.log(ch, 'Took ' + took + ' of ' + n + ' ' + (r.steps[0].label.replace(/^\d+ /, '')) + how, 'bad'); ev.push({ type: 'sound', s: took > 0 ? 'hit' : 'ready' }); if (!took) ev.push({ type: 'toast', text: 'No damage', sub: r.steps.slice(1).map((s) => s.label).join(', '), kind: 'gold' }); });
    }
    else App.act(mode === 'dmg' ? 'Damage' : 'Heal', (ev) => { if(hit)ev.push({type:'confirmed-hit-received'}); const got = E.adjustPool(ch, hp.id, mode === 'dmg' ? -n : n, ev); E.log(ch, mode === 'dmg' ? 'Took ' + n + ' damage' : 'Healed ' + Math.abs(got), mode === 'dmg' ? 'bad' : 'buff'); ev.push({ type: 'sound', s: mode === 'dmg' ? 'hit' : 'heal' }); });
  };
  p.querySelector('#npGo').onclick = go;
  val.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  const cl = p.querySelector('#npClear'); if (cl) cl.onclick = () => { UI.closePop(); App.act('Clear temp', () => { hp.temp = 0; }); };
};
UI.poolPop = (pid, anchor) => {
  const ch = App.ch; const p0 = ch.pools.find((p) => p.id === pid); if (!p0) return;
  if (p0.kind === 'health') return UI.damagePad('dmg', anchor);
  const pv = App.V.pools[pid];
  if(p0.progression?.fightingSpiritTables) return UI.fightingSpiritTable(pid);
  const p = UI.pop('<h4>' + esc(p0.name) + ' · ' + nfmt(pv.cur) + ' / ' + nfmt(pv.max) + '</h4><div class="numpad"><input class="in" type="number" id="ppVal" placeholder="Amount" min="0"><div class="quick"><button type="button" data-pp="spend">Spend</button><button type="button" data-pp="gain">Restore</button><button type="button" data-pp="set">Set to</button><button type="button" data-pp="full">Refill</button></div><button type="button" class="btn sm ghost" data-pp="edit">' + glyph('edit') + ' Edit pool</button></div>', anchor);
  p.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pp]'); if (!b) return;
    const n = Math.floor(Math.abs(Number(p.querySelector('#ppVal').value) || 0)); const a = b.dataset.pp;
    if (a === 'edit') { UI.closePop(); return UI.editPool(pid); }
    if (a !== 'full' && !n && a !== 'set') return;
    UI.closePop();
    App.act(p0.name, (ev) => {
      if (a === 'spend') { E.adjustPool(ch, pid, -n, ev); E.log(ch, 'Spent ' + n + ' ' + p0.name, 'use'); }
      if (a === 'gain') { E.adjustPool(ch, pid, n, ev); E.log(ch, 'Restored ' + n + ' ' + p0.name, 'buff'); }
      if (a === 'set') { p0.cur = Math.min(pv.max, n); E.log(ch, p0.name + ' set to ' + p0.cur, 'info'); }
      if (a === 'full') { const d = pv.max - p0.cur; p0.cur = pv.max; if (d) ev.push({ type: 'float', pool: pid, text: '+' + d, kind: 'gain' }); E.log(ch, p0.name + ' refilled', 'buff'); }
    });
  });
};
// Full source table, with current-band highlight and a deliberately separate fixed level-3 reference.
UI.fightingSpiritTable = (pid) => {
  const ch=App.ch, p=ch.pools.find(x=>x.id===pid);if(!p?.progression?.fightingSpiritTables)return;
  const pr=p.progression, cur=pr.permanent?100:Math.max(0,Math.min(100,Number(p.cur)||0));
  const current=pr.fightingSpiritTables.find(b=>pr.level>=b.min&&pr.level<=b.max)||pr.fightingSpiritTables.at(-1);
  const threshold=current.rows.filter(r=>r.fs<=cur).at(-1)?.fs??0;
  const sign=n=>n?'+'+n:'—';
  const table=(headers,rows)=>'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums"><thead><tr>'+headers.map(h=>'<th scope="col" style="text-align:left;padding:7px 5px;border-bottom:1px solid var(--gold)">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(({cells,active})=>'<tr'+(active?' style="background:rgba(190,150,65,.20);font-weight:bold"':'')+'>'+cells.map(c=>'<td style="padding:5px;border-bottom:1px solid rgba(150,150,150,.15);white-space:nowrap">'+esc(String(c))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const bands=pr.fightingSpiritTables.map(b=>'<details '+(b===current?'open':'')+' style="margin:8px 0"><summary style="cursor:pointer;padding:6px;font-weight:600">Class level '+b.min+(b.max===b.min?' — permanent': '–'+b.max)+(b===current?' · Current rank':'')+'</summary>'+table(['FS','STR','Sword damage','Attack','Dodge AC','All saves','DR/—'],b.rows.map(r=>({active:b===current&&r.fs===threshold,cells:[r.fs,sign(r.str),r.damage==='0'?'—':r.damage,sign(r.attack),sign(r.ac),sign(r.saves),r.dr]})))+'</details>').join('');
  const example=table(['FS','STR','STR mod','Attack','Kōgyoku','Ironclad Thrust','DR/—'],(pr.level3Reference||[]).map(r=>({active:pr.level===3&&r.fs===threshold,cells:[r.fs,r.str,sign(r.strMod),sign(r.attack),r.weapon,r.ironclad,r.dr]})));
  const live=App.V, sword=ch.attacks.find(a=>!a.fid&&(a.tags||[]).includes(FX35.wtag('Kōgyoku'))),iron=ch.attacks.find(a=>a.id==='atk_valtarran_ironclad');
  const liveAttack=a=>a&&live.attacks[a.id]?esc(a.name)+': '+esc(live.attacks[a.id].hits.map(sign).join('/'))+' · '+esc(live.attacks[a.id].text):'';
  const dr=Math.max(0,...[...(ch.d35?.dr||[]),...(ch.d35?.auto?.dr||[])].filter(x=>!x.by||x.by==='—'||x.by==='-').map(x=>Number(x.amt)||0));
  const body='<div class="hint">'+cur+' / 100 FS · Valtarran class level '+pr.level+' · '+threshold+' FS threshold active'+(pr.permanent?' · Permanent':'')+'</div><p>Current character: STR '+esc(String(live.stats.str?.value??'—'))+' · DR '+dr+'/—'+(sword?'<br>'+liveAttack(sword):'')+(iron?'<br>'+liveAttack(iron):'')+'</p><p>These are total Fighting Spirit bonuses, not additional bonuses for each row. Use the last completed 10 FS threshold. DR replaces weaker DR; FS damage dice are not multiplied on a critical hit.</p>'+bands+'<details style="margin:10px 0"><summary style="cursor:pointer;font-weight:600">Draven level 3 — PDF example (not live character stats)</summary><p>Base STR 29, BAB +3, two-handed Kōgyoku, racial DR 2/—; excludes feats and Power Attack.</p>'+example+'</details><p class="hint">Gain +10 on the first damaging sword hit each round, +10 on the first hostile damage received, and +5 for qualifying defensive sword events; maximum +25 per round. Reset after one minute without hostile exchange or unconsciousness until level 40. Source: Expanded (3), pages 5 and 5A–5C.</p>';
  UI.modal({title:'Fighting Spirit — threshold table',icon:'upgrade',cls:'wide',body,footer:(pr.permanent?'':'<button type="button" class="btn ghost" id="fsSet">Set FS (DM override)</button>')+'<button type="button" class="btn primary" data-close>Close</button>',onMount:m=>{const b=m.querySelector('#fsSet');if(b)b.onclick=async()=>{const val=await UI.prompt('Set Fighting Spirit','Manual DM override: enter 0–100.',cur);if(val===null||val.trim()===''||!Number.isFinite(Number(val)))return;const n=Math.max(0,Math.min(100,Math.floor(Number(val))));if(App.ch!==ch||p.progression.permanent)return;App.act('Fighting Spirit override',()=>{p.cur=n;E.log(ch,'Fighting Spirit set to '+n+' (DM override)','info');});};}});
};
UI.paramPop = (f, anchor, onGo) => {
  const V = App.V;
  const lo = Math.floor(E.evalIn(V, f.param.min || 0)), hi = Math.max(lo, E.blank(f.param.max) ? 20 : Math.floor(E.evalIn(V, f.param.max)));
  const cur = Math.min(hi, Math.max(lo, Number(f.n) || Number(f.param.def) || lo));
  const p = UI.pop('<h4>' + esc(f.name) + '</h4><div class="numpad"><label class="fld"><span>' + esc(f.param.label || 'Amount') + '</span><div style="display:flex;gap:8px;align-items:center"><input type="range" id="pmR" min="' + lo + '" max="' + hi + '" step="' + (Number(f.param.step) || 1) + '" value="' + cur + '" style="flex:1;accent-color:var(--gold)"><input class="in" type="number" id="pmN" value="' + cur + '" style="width:80px"></div></label><button type="button" class="btn primary" id="pmGo">' + (f.mode === 'toggle' ? 'Activate' : 'Use') + '</button></div>', anchor);
  const r = p.querySelector('#pmR'), n = p.querySelector('#pmN');
  r.oninput = () => { n.value = r.value; }; n.oninput = () => { r.value = n.value; };
  p.querySelector('#pmGo').onclick = () => { UI.closePop(); onGo(Number(n.value) || 0); };
  n.addEventListener('keydown', (e) => { if (e.key === 'Enter') { UI.closePop(); onGo(Number(n.value) || 0); } });
};
UI.rollCard = (aid, anchor) => {
  const ch = App.ch, V = App.V; const a = ch.attacks.find((x) => x.id === aid); if (!a) return;
  const av = V.attacks[a.id];
  const text = a.name + ': ' + av.hits.map((x, i) => 'attack ' + (i + 1) + ' d20' + (x >= 0 ? '+' : '') + x).join(', ') + ' · damage ' + av.text + ' (avg ' + Math.round(av.avg) + ')';
  const p = UI.pop('<h4>' + icon(a.icon || 'broadsword') + ' Roll for ' + esc(a.name) + '</h4><div style="display:grid;gap:6px;font-size:15px">' +
    av.hits.map((x, i) => '<div class="preview-line" style="justify-content:space-between"><span>Attack ' + (i + 1) + '</span><b>d20 ' + (x >= 0 ? '+' : '−') + Math.abs(x) + '</b></div>').join('') +
    '<div class="preview-line" style="display:block"><span>Damage per hit</span><br><b style="font-size:16px">' + esc(av.text) + '</b><br><small>average ' + nfmt(av.avg) + ' · range ' + nfmt(av.min) + '–' + nfmt(av.max) + '</small></div>' +
    (a.crit ? '<div style="font-size:13px;color:var(--ink3)">Critical: ' + esc(a.crit) + '</div>' : '') + (a.note ? '<div style="font-size:13px;color:var(--ink2)">' + esc(a.note) + '</div>' : '') +
    '<button type="button" class="btn sm" id="rcCopy">' + glyph('copy') + ' Copy roll text</button></div>', anchor);
  p.querySelector('#rcCopy').onclick = async () => { try { await navigator.clipboard.writeText(text); UI.toast({ text: 'Copied', kind: 'gold' }); } catch (e) { UI.toast({ text: 'Copy blocked here: select the text instead', kind: 'warn' }); } };
};
UI.menuPop = (title, items, anchor) => {
  const p = UI.pop('<h4>' + esc(title) + '</h4><div class="menu">' + items.map((it, i) => '<button type="button" data-mi="' + i + '">' + (it.icon ? icon(it.icon) : '') + '<span>' + esc(it.label) + '</span>' + (it.note ? '<small>' + esc(it.note) + '</small>' : '') + '</button>').join('') + '</div>', anchor);
  p.onclick = (e) => { const b = e.target.closest('[data-mi]'); if (!b) return; UI.closePop(); items[Number(b.dataset.mi)].go(); };
};
UI.passMenu = (anchor) => {
  const ch = App.ch;
  const opts = [[1, '1 round'], [10, '1 minute'], [100, '10 minutes'], [600, '1 hour'], [4800, '8 hours']];
  UI.menuPop('Let time pass', opts.map(([r, l]) => ({ label: l, icon: 'hourglass', note: r + ' rd', go: () => App.act('Pass ' + l, (ev) => E.passTime(ch, r, ev)) })), anchor);
};
UI.restMenu = (anchor) => {
  const ch = App.ch;
  const items = ch.refreshes.map((r) => ({ label: r.name, icon: r.endTemp ? 'campfire' : 'sunrise', note: r.endTemp ? 'ends effects' : '', go: () => App.act(r.name, (ev) => E.refresh(ch, r.id, ev)) }));
  if (ch.combat.inCombat) items.unshift({ label: 'End the fight', icon: 'checkered-flag', note: 'refreshes per-fight', go: () => App.act('End fight', (ev) => E.endEncounter(ch, ev)) });
  items.push({ label: 'Edit rests…', icon: 'scroll-unfurled', go: () => { UI.state.tab = 'sheet'; UI.state.sheetSub = 'rules'; App.render(); } });
  if (!ch.refreshes.length) items.unshift({ label: 'Add rests in Sheet → Rules', icon: 'campfire', go: () => { UI.state.tab = 'sheet'; UI.state.sheetSub = 'rules'; App.render(); } });
  UI.menuPop('Rest & refresh', items, anchor);
};
UI.slotMenu = (i, anchor) => {
  const ch = App.ch; const s = ch.hotbar[i]; if (!s) return;
  UI.menuPop('Hotbar slot', [
    { label: 'Edit', icon: 'scroll-unfurled', go: () => (s.k === 'a' ? UI.editAttack(s.id) : UI.editFeature(s.id)) },
    { label: 'Remove from hotbar', icon: 'cancel', go: () => App.edit(() => { ch.hotbar[i] = null; }) },
  ], anchor);
};
UI.portraitMenu = (anchor) => {
  const ch = App.ch;
  const items = [{ label: ch.portrait ? 'Change portrait' : 'Upload portrait', icon: 'mirror-mirror', go: async () => { const url = await App.pickImage(512); if (url) App.edit(() => { ch.portrait = url; }); } }];
  if (ch.portrait) items.push({ label: 'Remove portrait', icon: 'cancel', go: () => App.edit(() => { ch.portrait = null; }) });
  items.push({ label: 'Form portraits…', icon: 'two-shadows', note: 'per ability', go: () => { UI.state.tab = 'sheet'; UI.state.sheetSub = 'overview'; App.render(); } });
  UI.menuPop('Portrait', items, anchor);
};
UI.actUsesPop = (i, anchor) => {
  const ch = App.ch; const a = ch.actionTypes[i]; if (!a) return;
  const p = UI.pop('<h4>Using ' + esc(a.name) + ' also spends</h4><div style="display:grid;gap:6px">' + ch.actionTypes.filter((x) => x.id !== a.id).map((x) => '<label class="check"><input type="checkbox" value="' + esc(x.id) + '"' + ((a.uses || []).includes(x.id) ? ' checked' : '') + '> ' + esc(x.name) + '</label>').join('') + '<button type="button" class="btn sm primary" id="auGo">Save</button></div>', anchor);
  p.querySelector('#auGo').onclick = () => { const ids = [...p.querySelectorAll('input:checked')].map((x) => x.value); UI.closePop(); App.edit(() => { a.uses = ids; }); };
};
UI.aiFeatureModal = () => {
  const m = UI.modal({ title: 'Describe an ability', icon: 'magic-swirl', body: '<p class="empty" style="padding:0">Paste or type anything: a homebrew feat, a spell, an item, a whole block from your sheet. AI turns it into a working ability with costs, uses, durations, bonuses and automation. You can check it before saving.</p><textarea class="in" id="aiT" rows="7" placeholder="GREAT SAGE ASCENSION III&#10;Swift | 2/day | 49 rounds&#10;+12 Dex/Wis enhancement; +60-ft speed; +10 dodge AC; +20-ft reach. DR 20/epic; SR 170."></textarea><div class="ai-out" id="aiO"></div>', footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="aiGo">' + glyph('spark') + ' Build it</button>' });
  m.querySelector('#aiGo').onclick = async () => {
    const t = m.querySelector('#aiT').value.trim(); if (!t) return;
    const b = m.querySelector('#aiGo'), o = m.querySelector('#aiO');
    b.disabled = true; o.textContent = 'Thinking… (this can take a little while)';
    try { const f = await App.aiFeature(t, App.ch, null); UI.closeModal(); UI.editFeature(null, f); }
    catch (err) { o.textContent = App.aiError(err); b.disabled = false; }
  };
};
UI.answerCard = (q, text) => {
  UI.modal({ title: 'Ask the Sage', icon: 'crystal-ball', cls: 'narrow', body: '<p style="margin:0;color:var(--ink3);font-size:14px">' + esc(q) + '</p><div class="ai-answer" id="aiAns">' + esc(text) + '</div>', footer: '<span class="grow"></span><button type="button" class="btn primary" data-close>Close</button>' });
  return document.getElementById('aiAns');
};
})();
