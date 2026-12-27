/* abilities2.js — the Abilities tab, rebuilt (0.3.49). One page instead of two views:
   - Rows grouped by where they come from (or by action type), with search and filters:
     All · Ready now · Use · Toggles · Passives · Starred, and an action-type picker.
   - Each row says what it does for you in numbers, with the bonus type, and whether it's really counting right
     now, taken straight from the rules engine ("+4 initiative · applied", "+2 saves vs. enchantment · only sometimes",
     "Fast movement · off right now").
   - Uses: pips up to 5, a number above that. Use / Turn on / Turn off and the amount box sit on the row;
     one star; Edit, hotbar, house-rule off and delete live in the ⋯ menu (automatic class features can't be deleted).
   - Click a row: a details panel shows full text (filled from the rulebook when the sheet has none), source and the
     level it came at, Ex/Su/Sp, each bonus with its own status, prerequisites ✓/✗ and what it unlocks next.
   - Feat slots broken down ("from levels 3 · bonus 3 · 1 unspent"); "Needs attention" only when something is off.
   - Conditions live on their own page; tactics are folded; the old card page stays as "Cards". */
(() => {
  'use strict';
  const UI = window.UI, E = window.Engine, D = window.D35;
  const esc = (s) => UI.esc(s), icon = (n) => UI.icon(n);
  const App = () => window.App;
  const num = (v) => Number(v) || 0;
  const sgn = (v) => (v >= 0 ? '+' : '−') + Math.abs(Math.round(v * 100) / 100);
  const AB = (window.Abilities2 = {});
  const st = () => (UI.state.ab2 = UI.state.ab2 || { q: '', f: 'all', act: '', by: 'source', sel: null, open: {} });

  /* ---------- reading the rules ---------- */
  const BT = { untyped: '', dodge: 'dodge', morale: 'morale', luck: 'luck', insight: 'insight', sacred: 'sacred', profane: 'profane', enhancement: 'enhancement', deflection: 'deflection', armor: 'armor', shield: 'shield', natural: 'natural armor', size: 'size', competence: 'competence', circumstance: 'circumstance', resistance: 'resistance', racial: 'racial', alchemical: 'alchemical' };
  const partsFor = (V, fid) => { const out = []; for (const [sid, sv] of Object.entries(V.stats || {})) for (const p of sv.parts || []) if (p.fid === fid) out.push({ sid, p }); return out; };
  const evalV = (V, f, v) => { const n = Number(v); if (Number.isFinite(n)) return n; try { const r = E.evalIn(V, String(v), { n: num(f.n) }); return Number.isFinite(r) ? r : null; } catch (e) { return null; } };
  /* one line per bonus: "+4 initiative", "+1 dodge AC (against the opponent you pick)" */
  AB.effects = (ch, V, f) => {
    const parts = partsFor(V, f.id);
    return (f.mods || []).filter((m) => m && m.t && !m.dice).map((m) => {
      const v = evalV(V, f, m.v); let lab = E.targetLabel ? E.targetLabel(ch, m.t) : m.t;
      lab = String(lab).replace(/^all save$/, 'all saves').replace(/^all skill$/, 'all skills').replace(/^all attack$/, 'all attacks').replace(/^extra:#?(.+)$/, 'extra attack ($1)').replace(/^extra:\*$/, 'extra attack').replace(/ before armor$/, '').replace(/^all (\w+)-check(\s|$)/, (m0, x, sp) => x[0].toUpperCase() + x.slice(1) + ' checks' + sp).replace(/^all str-check/, 'Strength checks');
      const mine = parts.filter((x) => x.p.src === f.name || x.p.fid === f.id);
      /* the engine's own record says whether it counts, when the target is a sheet number; attacks, extra attacks and
         action counts aren't sheet numbers, so there we only judge the condition */
      const sheetNum = !m.t.includes(':') && (m.t[0] === '#' || (V.stats && V.stats[m.t]));
      const condOk = () => { if (!m.cond) return true; try { return !!E.evalIn(V, String(m.cond), { n: num(f.n) }); } catch (e) { return true; } };
      const live = f.mode === 'passive' ? !f.off : !!f.on;
      let s = 'off';
      if (m.sit) s = 'sometimes';
      else if (!live) s = 'off';
      else if (sheetNum && mine.some((x) => x.p.applied)) s = 'applied';
      else if (sheetNum && mine.length) s = 'nostack';
      else if (sheetNum) s = condOk() ? 'applied' : 'notnow';
      else s = condOk() ? 'applied' : 'notnow';
      const why = s === 'nostack' ? (mine[0].p.why || 'doesn’t stack') : '';
      const txt = (v == null ? '' : (m.op === 'set' ? '= ' + v : m.op === 'mul' ? '×' + v : sgn(v)) + ' ') + (BT[m.bt] ? BT[m.bt] + ' ' : '') + lab + (m.note ? ' (' + m.note + ')' : '');
      return { txt, s, why, m };
    });
  };
  /* behavior + status for the whole row */
  AB.status = (ch, V, f) => {
    const fv = (V.feats || {})[f.id] || {};
    if (f.off) return { k: 'off', t: 'Turned off' };
    if (f.mode === 'toggle') return f.on ? { k: 'on', t: 'On' + (typeof f.left === 'number' ? ' · ' + (E.fmtRounds ? E.fmtRounds(f.left) : f.left + ' rd') + ' left' : '') } : fv.ok === false && fv.why ? { k: 'no', t: fv.why } : { k: 'ready', t: 'Ready' };
    if (f.mode === 'action' || f.mode === 'use') return fv.ok === false && fv.why ? { k: 'no', t: fv.why } : { k: 'ready', t: 'Ready' };
    const ef = AB.effects(ch, V, f);
    if (!ef.length) return { k: 'info', t: '' };
    if (ef.some((e) => e.s === 'applied')) return { k: 'applied', t: 'Counting' };
    if (ef.every((e) => e.s === 'sometimes')) return { k: 'sometimes', t: 'Only sometimes' };
    if (ef.some((e) => e.s === 'nostack')) return { k: 'nostack', t: 'Not stacking: ' + ef.find((e) => e.s === 'nostack').why };
    return { k: 'notnow', t: 'Not counting right now' };
  };
  const BEH = { passive: 'Passive', toggle: 'Toggle', action: 'Active', use: 'Active' };

  /* ---------- text from the rulebook ---------- */
  const norm = (s) => String(s || '').toLowerCase().replace(/\s*\((ex|su|sp)\)/g, '').replace(/\s*\d+\s*(ft\.?|\/day|\+)?\s*$/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  AB.srd = (ch, f) => {
    const S = window.SRD; if (!S) return null; const o = f.origin || {};
    try {
      if (o.type === 'feat' && o.id) { const e = S.get('feats', o.id); if (e) return { text: [e.benefit, e.normal ? 'Normal: ' + e.normal : '', e.special ? 'Special: ' + e.special : ''].filter(Boolean).join('\n\n'), prereq: e.prereq || '', entry: e }; }
      if (o.type === 'class') {
        const ck = String(o.id || '').split(':')[0]; const cls = S.get('classes', ck) || (S.list('classes') || []).find((c) => (c.id || '').toLowerCase() === ck);
        const want = norm(f.name); const hit = cls && (cls.features || []).find((x) => norm(x.name) === want || norm(x.name).startsWith(want) || want.startsWith(norm(x.name)));
        if (hit) { const tp = /\((Ex|Su|Sp)\)/.exec(hit.name); return { text: hit.text, kind: tp ? tp[1] : '' }; }
      }
      if (o.type === 'item') { const e = S.find ? S.find('magicItems', f.name) : null; if (e) return { text: e.desc || e.text || e.benefit || '' }; }
    } catch (e) { /* rulebook text is a bonus */ }
    return null;
  };
  /* the text to show: the sheet's own, minus a leading "Prerequisites" paragraph, else the rulebook's */
  AB.text = (ch, f) => {
    let t = String(f.desc || '').trim();
    t = t.split(/\n\s*\n/).filter((p) => !/^prerequisites?:/i.test(p.trim())).join('\n\n').trim();
    if (t) return t;
    const r = AB.srd(ch, f); return r && r.text ? r.text : '';
  };
  const firstLine = (t) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); const m = /^(.{20,160}?[.!?])(\s|$)/.exec(s); return m ? m[1] : s.slice(0, 150) + (s.length > 150 ? '…' : ''); };

  /* ---------- where it came from ---------- */
  AB.group = (f) => {
    const o = f.origin || {};
    if (o.type === 'condition' || f.kind === 'condition' || f.kind === 'spell') return null;
    if (o.type === 'tactic' || /^sys_tac_/.test(f.id)) return 'Tactics';
    if (o.type === 'feat' || (f.kind === 'feat' && !o.sys && !o.type)) return 'Feats';
    if (o.type === 'class') return f.cat || 'Class features';
    if (o.type === 'race') return f.cat && /^race/i.test(f.cat) ? f.cat : 'Race' + (f.cat ? ': ' + f.cat : '');
    if (o.type === 'boon') return 'Boons and blessings';
    if (o.type === 'item') return f.mode === 'passive' ? 'From your gear' : 'Consumables and item powers';
    if (o.type === 'injury') return 'Injuries';
    if (f.id === 'ux_flanking') return 'Tactics';
    return f.cat || 'Your abilities';
  };
  const ACT = { standard: 'Standard', move: 'Move', swift: 'Swift', full: 'Full-round', fullround: 'Full-round', free: 'Free', immediate: 'Immediate', reaction: 'Immediate' };
  const actOf = (f) => (f.mode === 'passive' ? 'Passive' : ACT[String(f.action || '').toLowerCase()] || (f.mode === 'toggle' ? 'Toggle' : 'Other'));
  /* the level a class feature arrived at, and what the next class level brings */
  AB.gainedAt = (ch, f) => {
    const o = f.origin || {}; if (o.type !== 'class') return null;
    const ck = String(o.id || '').split(':')[0]; const c = (ch.d35.classes || []).find((x) => (x.key || (x.def && x.def.srdId) || '').toLowerCase() === ck); if (!c || !c.def) return null;
    const want = norm(f.name).split(' ').slice(0, 2).join(' ');
    const row = (c.def.table || []).find((r) => norm(r.special).includes(want)); return row ? { cls: c.name, lvl: num(row.lvl) } : null;
  };
  AB.nextUp = (ch) => (ch.d35.classes || []).filter((c) => c.def && Array.isArray(c.def.table)).map((c) => { const r = c.def.table.find((x) => num(x.lvl) === num(c.level) + 1); return r && r.special && r.special !== '—' ? { cls: c.name, lvl: num(c.level) + 1, what: String(r.special) } : null; }).filter(Boolean);

  /* ---------- feat slots ---------- */
  AB.featSlots = (ch) => {
    const d = ch.d35, hd = D.level(d);
    const levelFeats = 1 + Math.floor(hd / 3);
    const human = d.race && /^human/i.test(d.race.name || '') ? 1 : 0;
    const bonus = []; for (const c of d.classes || []) for (const r of (c.def && c.def.table) || []) if (num(r.lvl) <= num(c.level) && /bonus feat/i.test(r.special || '')) bonus.push(c.name + ' ' + r.lvl);
    /* feats a class hands out by name (a monk's Improved Unarmed Strike) aren't picks */
    const specials = (d.classes || []).flatMap((c) => ((c.def && c.def.table) || []).filter((r) => num(r.lvl) <= num(c.level)).map((r) => String(r.special || '').toLowerCase())).join(' | ');
    const granted = (f) => { const n = String(f.name).toLowerCase().replace(/\s*\(.*\)$/, ''); const core = n.replace(/^improved /, ''); return specials.includes(n) || (core.split(' ').length > 1 && specials.includes(core)); };
    const feats = (ch.features || []).filter((f) => f.origin && f.origin.type === 'feat' && !f.origin.sys);
    const free = feats.filter(granted);
    const chosen = feats.length - free.length;
    const earned = levelFeats + human + bonus.length;
    return { chosen, earned, levelFeats, human, bonus, free: free.map((f) => f.name), unspent: Math.max(0, earned - chosen), over: Math.max(0, chosen - earned) };
  };
  /* ---------- needs attention ---------- */
  AB.attention = (ch, V) => {
    const out = []; const fs = AB.featSlots(ch);
    if (fs.unspent) out.push({ t: fs.unspent + ' feat' + (fs.unspent === 1 ? '' : 's') + ' to pick', act: 'data-s35="feat-add"' });
    const choose = (ch.features || []).filter((f) => window.Rules33 && window.Rules33.choiceButton && /Choose/.test(window.Rules33.choiceButton(ch, f) || ''));
    if (choose.length) out.push({ t: choose.length + ' need a choice: ' + choose.slice(0, 2).map((f) => f.name).join(', '), sel: choose[0].id });
    const off = (ch.features || []).filter((f) => f.mode === 'passive' && AB.group(f) && AB.status(ch, V, f).k === 'notnow');
    if (off.length) out.push({ t: off.length + ' not counting right now: ' + off.slice(0, 2).map((f) => f.name).join(', '), sel: off[0].id });
    try { const P = window.Plan35; const iss = P && P.openIssues ? P.openIssues(ch, V) : []; if (iss.length) out.push({ t: iss.length + ' build issue' + (iss.length === 1 ? '' : 's') + ': ' + String(iss[0].text || iss[0].msg || iss[0]).slice(0, 70), act: 'data-plan-open="1"' }); } catch (e) { /* */ }
    return out;
  };

  /* ---------- markup ---------- */
  const usesHtml = (f, fv) => {
    if (fv.usesLeft == null) return '';
    const V = App().V, max = (() => { try { return E.usesMax ? E.usesMax(V, f) : null; } catch (e) { return null; } })();
    const left = num(fv.usesLeft);
    if (max && max <= 5) return '<span class="ab2-pips" title="' + left + ' of ' + max + ' left">' + Array.from({ length: max }, (_, i) => '<i class="' + (i < left ? 'on' : '') + '"></i>').join('') + '</span>';
    return '<span class="ab2-uses" title="Uses left">' + left + (max ? '/' + max : '') + (f.uses && f.uses.per ? ' <small>per ' + esc(f.uses.per === 'dawn' ? 'day' : f.uses.per) + '</small>' : '') + '</span>';
  };
  const control = (ch, V, f) => {
    const fv = (V.feats || {})[f.id] || {};
    if (f.mode === 'passive') return '';
    if (f.mode === 'toggle') {
      if (f.on) return '<button type="button" class="btn sm ab2-go on" data-a="use" data-id="' + esc(f.id) + '">Turn off</button>';
      if (f.param) { const p = f.param; return '<span class="st-stance"><button type="button" class="btn sm ab2-go" data-ux-stance-id="' + esc(f.id) + '"' + (fv.ok === false ? ' disabled' : '') + '>Turn on</button><input type="number" class="st-n" data-param="' + esc(f.id) + '" value="' + (num(f.n) || evalV(V, f, p.def) || 1) + '" aria-label="' + esc(p.label || 'Amount') + '" title="' + esc(p.label || 'Amount') + '"></span>'; }
      return '<button type="button" class="btn sm ab2-go" data-a="use" data-id="' + esc(f.id) + '"' + (fv.ok === false ? ' disabled' : '') + '>Turn on</button>';
    }
    return '<button type="button" class="btn sm primary ab2-go" data-a="use" data-id="' + esc(f.id) + '"' + (fv.ok === false ? ' disabled title="' + esc(fv.why || '') + '"' : '') + '>Use</button>';
  };
  AB.row = (ch, V, f) => {
    const fv = (V.feats || {})[f.id] || {}, s = AB.status(ch, V, f), ef = AB.effects(ch, V, f);
    const line = ef.length ? ef.map((e) => '<span class="e-' + e.s + '">' + esc(e.txt) + '</span>').join(' · ') : esc(firstLine(AB.text(ch, f)));
    const act = actOf(f), sel = st().sel === f.id;
    return '<li class="ab2-row k-' + s.k + (sel ? ' sel' : '') + '" data-ab2="' + esc(f.id) + '" tabindex="0" aria-selected="' + sel + '">' +
      '<span class="ab2-ic">' + icon(f.icon || 'upgrade') + '</span>' +
      '<span class="ab2-main"><span class="ab2-top"><b>' + esc(f.name) + '</b><span class="ab2-pill b-' + (f.mode || 'passive') + '">' + (BEH[f.mode] || 'Passive') + '</span>' + (act !== 'Passive' && act !== 'Toggle' && act !== 'Other' ? '<span class="ab2-pill a-act">' + esc(act) + '</span>' : '') + (s.t ? '<span class="ab2-st">' + esc(s.t) + '</span>' : '') + '</span>' +
      '<span class="ab2-line">' + (line || '<em class="muted">No description yet</em>') + '</span></span>' +
      usesHtml(f, fv) +
      '<span class="ab2-ctl">' + (window.Rules33 && window.Rules33.choiceButton ? (window.Rules33.choiceButton(ch, f) || '').replace(/<small>[\s\S]*?<\/small>/, '') : '') + control(ch, V, f) +
      '<button type="button" class="ab2-star' + (f.pin ? ' on' : '') + '" data-a="ab-pin" data-id="' + esc(f.id) + '" aria-pressed="' + !!f.pin + '" title="' + (f.pin ? 'Starred' : 'Star it: shows first and on your summary') + '">' + (f.pin ? '★' : '☆') + '</button>' +
      '<button type="button" class="ab2-more" data-ab2-more="' + esc(f.id) + '" aria-label="More for ' + esc(f.name) + '">⋯</button></span></li>';
  };

  AB.list = (ch, V) => {
    const S = st(), q = S.q.trim().toLowerCase();
    let all = (ch.features || []).filter((f) => AB.group(f));
    const fv = (f) => (V.feats || {})[f.id] || {};
    const FIL = { all: () => true, ready: (f) => f.mode !== 'passive' && fv(f).ok !== false && !(f.mode === 'toggle' && f.on), use: (f) => f.mode === 'action' || f.mode === 'use', toggle: (f) => f.mode === 'toggle', passive: (f) => f.mode === 'passive', star: (f) => !!f.pin };
    all = all.filter(FIL[S.f] || FIL.all);
    if (S.act) all = all.filter((f) => actOf(f) === S.act);
    if (q) all = all.filter((f) => [f.name, AB.text(ch, f), AB.effects(ch, V, f).map((e) => e.txt).join(' '), actOf(f), (f.tags || []).join(' '), AB.group(f)].join(' ').toLowerCase().includes(q));
    const groups = new Map(); const put = (g, f) => { if (!groups.has(g)) groups.set(g, []); groups.get(g).push(f); };
    const starred = all.filter((f) => f.pin);
    if (starred.length && S.f !== 'star' && !q) for (const f of starred) put('★ Starred', f);
    for (const f of all) put(S.by === 'action' ? actOf(f) : AB.group(f), f);
    const ORDER = S.by === 'action' ? ['★ Starred', 'Standard', 'Move', 'Swift', 'Immediate', 'Full-round', 'Free', 'Toggle', 'Other', 'Passive'] : ['★ Starred'];
    const classNames = (ch.d35.classes || []).map((c) => c.name);
    const rank = (g) => { const i = ORDER.indexOf(g); if (i >= 0) return i; if (S.by === 'action') return 99; if (classNames.includes(g)) return 10 + classNames.indexOf(g); return { Feats: 30, 'Boons and blessings': 35, 'Your abilities': 38, 'From your gear': 40, 'Consumables and item powers': 45, Injuries: 50, Tactics: 90 }[g] || (/^Race/.test(g) ? 33 : 60); };
    const keys = [...groups.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    if (!keys.length) return '<p class="muted ab2-empty">' + (q || S.f !== 'all' || S.act ? 'Nothing matches. <button type="button" class="mini-btn" data-ab2-clear>Clear filters</button>' : 'No abilities yet.') + '</p>';
    const fs = AB.featSlots(ch), next = AB.nextUp(ch);
    return keys.map((g) => {
      const list = groups.get(g); const folded = S.open[g] === false || (S.open[g] == null && g === 'Tactics' && !q && S.f === 'all');
      let extra = '';
      if (g === 'Feats' && S.by !== 'action') extra = '<span class="ab2-gx" title="' + esc(fs.levelFeats + ' from levels' + (fs.human ? ', 1 human bonus' : '') + (fs.bonus.length ? ', bonus: ' + fs.bonus.join(', ') : '') + (fs.free.length ? '. Free from your class (not counted): ' + fs.free.join(', ') : '')) + '">' + fs.chosen + ' of ' + fs.earned + ' chosen' + (fs.unspent ? ' · <button type="button" class="mini-btn" data-s35="feat-add">Pick ' + fs.unspent + '</button>' : fs.over ? ' · <span class="warn35">' + fs.over + ' over</span>' : '') + '</span>';
      const nx = next.find((n) => n.cls === g); if (nx) extra = '<span class="ab2-gx">Next at ' + esc(nx.cls) + ' ' + nx.lvl + ': ' + esc(nx.what) + '</span>';
      return '<section class="ab2-group' + (folded ? ' folded' : '') + '"><h3><button type="button" class="ab2-fold" data-ab2-fold="' + esc(g) + '" aria-expanded="' + !folded + '">' + (folded ? '▸' : '▾') + ' ' + esc(g) + ' <small>' + list.length + '</small></button>' + extra + '</h3>' + (folded ? '' : '<ul class="ab2-list">' + list.map((f) => AB.row(ch, V, f)).join('') + '</ul>') + '</section>';
    }).join('');
  };

  AB.detail = (ch, V, id) => {
    const f = (ch.features || []).find((x) => x.id === id); if (!f) return '<p class="muted ab2-dempty">Click an ability to see everything about it here.</p>';
    const fv = (V.feats || {})[f.id] || {}, s = AB.status(ch, V, f), ef = AB.effects(ch, V, f), srd = AB.srd(ch, f) || {}, gained = AB.gainedAt(ch, f), text = AB.text(ch, f);
    const kind = srd.kind || (/\((Ex|Su|Sp)\)/.exec(f.name) || [])[1] || '';
    const KIND = { Ex: 'Extraordinary', Su: 'Supernatural', Sp: 'Spell-like' };
    const facts = [['Type', (BEH[f.mode] || 'Passive') + (kind ? ' · ' + KIND[kind] + ' (' + kind + ')' : '')], ['Action', actOf(f) === 'Passive' ? 'None (always works)' : actOf(f)], ['From', AB.group(f) + (gained ? ' · ' + gained.cls + ' level ' + gained.lvl : '')]];
    if (fv.usesLeft != null) facts.push(['Uses left', String(fv.usesLeft) + (f.uses && f.uses.per ? ' per ' + (f.uses.per === 'dawn' ? 'day' : f.uses.per) : '')]);
    if (fv.costs && fv.costs.length) facts.push(['Costs', fv.costs.map((c) => c.amt + ' ' + (c.name || c.pool || '')).join(', ')]);
    if (f.dur && f.dur.v) facts.push(['Lasts', String(f.dur.v) + ' ' + (f.dur.u || 'rounds')]);
    if (kind === 'Su' || kind === 'Sp') facts.push(['Notes', kind === 'Sp' ? 'Provokes attacks of opportunity; works like a spell (SR applies).' : 'Doesn’t provoke; stops in an antimagic field.']);
    let h = '<header class="ab2-dh"><span class="ab2-ic big">' + icon(f.icon || 'upgrade') + '</span><div><h3>' + esc(f.name) + '</h3><span class="ab2-st k-' + s.k + '">' + esc(s.t || (BEH[f.mode] || '')) + '</span></div><button type="button" class="insp-x" data-ab2-close aria-label="Close">×</button></header>';
    h += '<dl class="ab2-facts">' + facts.map(([k, v]) => '<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>').join('') + '</dl>';
    if (ef.length) h += '<h4>What it does for you</h4><ul class="ab2-ef">' + ef.map((e) => '<li class="e-' + e.s + '"><span>' + esc(e.txt) + '</span><small>' + ({ applied: '✓ counting', sometimes: 'only sometimes', nostack: 'not stacking: ' + e.why, notnow: 'not right now', off: 'off' }[e.s] || '') + '</small></li>').join('') + '</ul>';
    h += '<div class="ab2-ctl big">' + control(ch, V, f) + '</div>';
    if (text) h += '<h4>Full text' + (!String(f.desc || '').trim() && srd.text ? ' <small>(from the rulebook)</small>' : '') + '</h4><div class="ab2-text">' + esc(text).replace(/\n/g, '<br>') + '</div>';
    /* prerequisites and what it unlocks (feats) */
    if (f.origin && f.origin.type === 'feat' && window.SRD) {
      const e = srd.entry; const S35 = window.Sheet35 || window.S35;
      if (e && e.prereq) { const stt = S35 && S35.featStatus ? S35.featStatus(ch, V, e) : null; h += '<h4>Needs</h4><p class="ab2-pre">' + esc(e.prereq) + (stt ? (stt.ok ? ' <span class="good35">✓ you meet these</span>' : ' <span class="warn35">✗ missing: ' + esc((stt.missing || []).join(', ')) + '</span>') : '') + '</p>'; }
      const base = String(f.name).replace(/\s*\(.*\)$/, ''); const re = new RegExp('\\b' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
      const have = new Set((ch.features || []).map((x) => String(x.name).toLowerCase()));
      const unlocks = (window.SRD.list('feats') || []).filter((x) => x.prereq && re.test(x.prereq) && !have.has(x.name.toLowerCase())).slice(0, 8);
      if (unlocks.length) h += '<h4>Leads to</h4><ul class="ab2-unl">' + unlocks.map((x) => { const t = S35 && S35.featStatus ? S35.featStatus(ch, V, x) : null; return '<li>' + (t && t.ok ? '<span class="good35">✓</span> ' : '<span class="muted">·</span> ') + esc(x.name) + (t && !t.ok && t.missing && t.missing.length ? ' <small class="muted">needs ' + esc(t.missing.slice(0, 2).join(', ')) + '</small>' : '') + '</li>'; }).join('') + '</ul>';
    }
    h += '<div class="ab2-dfoot"><button type="button" class="btn sm" data-a="edit-f" data-id="' + esc(f.id) + '">Edit</button>' + (f.mode !== 'passive' ? '<button type="button" class="btn sm" data-s35="hot" data-v="' + esc(f.id) + '">' + (onBar(ch, f) ? 'Remove from hotbar' : 'Add to hotbar') + '</button>' : '') + '</div>';
    return h;
  };
  const onBar = (ch, f) => (ch.hotbar || []).some((s) => s && s.id === f.id) || (ch.hotbarPages || []).some((pg) => (pg || []).some((s) => s && s.id === f.id));

  AB.page = (ch, V) => {
    const S = st(), S35 = window.Sheet35 || window.S35;
    const att = AB.attention(ch, V);
    const pill = (k, l) => '<button type="button" class="' + (S.f === k ? 'on' : '') + '" data-ab2-f="' + k + '">' + l + '</button>';
    let h = (S35 && S35.headCard ? '' : '') + '<div class="ab2">';
    h += '<div class="ab2-bar"><input type="search" class="in" id="ab2Q" placeholder="Search names, effects, actions… (reflex, swift, stun)" value="' + esc(S.q) + '" aria-label="Search abilities">' +
      '<div class="seg ab2-fil">' + pill('all', 'All') + pill('ready', 'Ready now') + pill('use', 'Use') + pill('toggle', 'Toggles') + pill('passive', 'Passives') + pill('star', '★ Starred') + '</div>' +
      '<select class="in sm" id="ab2Act" aria-label="Action type"><option value="">Any action</option>' + ['Standard', 'Move', 'Swift', 'Immediate', 'Full-round', 'Free'].map((a) => '<option' + (S.act === a ? ' selected' : '') + '>' + a + '</option>').join('') + '</select>' +
      '<select class="in sm" id="ab2By" aria-label="Group by"><option value="source"' + (S.by === 'source' ? ' selected' : '') + '>Group by source</option><option value="action"' + (S.by === 'action' ? ' selected' : '') + '>Group by action</option></select>' +
      '<span class="grow"></span><button type="button" class="btn sm" data-ab2-add>' + icon('upgrade') + ' Add…</button><button type="button" class="btn sm" data-ab2-manage>Manage…</button><button type="button" class="btn sm ghost" data-rpg-route="abilities" title="The old card page, with tags and conditions">Cards</button></div>';
    if (att.length) h += '<div class="ab2-att"><b>Needs attention</b>' + att.map((a) => '<button type="button" class="mini-btn" ' + (a.act || 'data-ab2-sel="' + esc(a.sel) + '"') + '>' + esc(a.t) + '</button>').join('') + '</div>';
    h += '<div class="ab2-body"><div class="ab2-col" id="ab2List">' + AB.list(ch, V) + '</div><aside class="ab2-detail" id="ab2Detail">' + AB.detail(ch, V, S.sel) + '</aside></div></div>';
    return h;
  };

  /* ---------- wiring ---------- */
  const refreshList = () => { const A = App(); const L = document.getElementById('ab2List'); if (L && A.ch) L.innerHTML = AB.list(A.ch, A.V); };
  const refreshDetail = () => { const A = App(); const P = document.getElementById('ab2Detail'); if (P && A.ch) P.innerHTML = AB.detail(A.ch, A.V, st().sel); document.querySelectorAll('.ab2-row').forEach((r) => { const on = r.dataset.ab2 === st().sel; r.classList.toggle('sel', on); r.setAttribute('aria-selected', on); }); };
  document.addEventListener('input', (e) => { if (e.target && e.target.id === 'ab2Q') { st().q = e.target.value; refreshList(); } });
  document.addEventListener('change', (e) => { if (!e.target) return; if (e.target.id === 'ab2Act') { st().act = e.target.value; refreshList(); } if (e.target.id === 'ab2By') { st().by = e.target.value; refreshList(); } });
  const fakeClick = (attrs) => { const b = document.createElement('button'); for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v); b.hidden = true; (document.getElementById('board') || document.body).appendChild(b); b.click(); b.remove(); };
  document.addEventListener('click', (e) => {
    const t = e.target; if (!t.closest) return;
    const fil = t.closest('[data-ab2-f]'); if (fil) { st().f = fil.dataset.ab2F; document.querySelectorAll('[data-ab2-f]').forEach((x) => x.classList.toggle('on', x === fil)); refreshList(); return; }
    const fold = t.closest('[data-ab2-fold]'); if (fold) { const g = fold.dataset.ab2Fold, S = st(); const isOpen = fold.getAttribute('aria-expanded') === 'true'; S.open[g] = !isOpen; refreshList(); return; }
    if (t.closest('[data-ab2-clear]')) { Object.assign(st(), { q: '', f: 'all', act: '' }); App().render(); return; }
    if (t.closest('[data-ab2-close]')) { st().sel = null; refreshDetail(); return; }
    const pick = t.closest('[data-ab2-sel]'); if (pick) { st().sel = pick.dataset.ab2Sel; refreshDetail(); return; }
    const more = t.closest('[data-ab2-more]');
    if (more) {
      e.preventDefault(); e.stopPropagation();
      const A = App(), ch = A.ch, f = ch.features.find((x) => x.id === more.dataset.ab2More); if (!f) return;
      const auto = f.origin && f.origin.sys;
      const items = [{ label: 'Edit', icon: 'quill', go: () => UI.editFeature(f.id) }];
      if (f.mode !== 'passive') items.push({ label: onBar(ch, f) ? 'Remove from hotbar' : 'Add to hotbar', icon: 'stack', go: () => fakeClick({ 'data-s35': 'hot', 'data-v': f.id }) });
      items.push({ label: f.off ? 'Turn back on (house rule off)' : 'Turn off (house rule)', icon: 'cancel', note: 'stops it counting', go: () => A.edit(() => { f.off = !f.off; }) });
      { const P = window.Prompts35, off = Object.keys(ch.promptOff || {}).filter((k) => k === f.id || k.endsWith(':' + f.id)); if (P && off.length) items.push({ label: 'Ask me again', icon: 'light-bulb', note: 'its pop-up was turned off', go: () => A.edit((c) => { const o = Object.assign({}, c.promptOff); for (const k of off) delete o[k]; c.promptOff = o; }) }); }
      if (!auto) items.push({ label: 'Delete', icon: 'trash-can', go: () => fakeClick({ 'data-s35': 'f-rm', 'data-v': f.id }) });
      else items.push({ label: 'Comes from your class or race', icon: 'padlock', note: 'can’t be deleted here', go: () => {} });
      UI.menuPop(f.name, items, more);
      return;
    }
    if (t.closest('[data-ab2-add]')) { UI.menuPop('Add', [{ label: 'A feat', icon: 'upgrade', go: () => fakeClick({ 'data-s35': 'feat-add' }) }, { label: 'A boon or blessing', icon: 'laurel-crown', go: () => fakeClick({ 'data-s35': 'boon-add' }) }, { label: 'Make your own ability', icon: 'quill', go: () => fakeClick({ 'data-a': 'new-f' }) }, { label: 'From the homebrew library', icon: 'book-cover', go: () => fakeClick({ 'data-s35': 'hblib' }) }], t.closest('[data-ab2-add]')); return; }
    if (t.closest('[data-ab2-manage]')) { const P35 = window.Prompts35; UI.menuPop('Manage', [].concat(P35 ? [{ label: P35.allOff() ? 'Turn pop-ups back on' : 'Turn off all pop-ups', icon: 'light-bulb', note: 'Defensive Roll, Cleave, situational bonuses…', go: () => { P35.setAll(P35.allOff()); UI.toast({ text: P35.allOff() ? 'Pop-ups off' : 'Pop-ups on', kind: 'fade' }); } }] : []).concat([{ label: 'Level up', icon: 'upgrade', go: () => fakeClick({ 'data-s35': 'levelup' }) }, { label: 'Plan levels 1–20', icon: 'scroll-unfurled', go: () => window.Plan35 && window.Plan35.open() }, { label: 'Linked bonuses', icon: 'chain', go: () => fakeClick({ 'data-links33': '1' }) }, { label: 'Homebrew library', icon: 'book-cover', go: () => fakeClick({ 'data-s35': 'hblib' }) }, { label: 'Export', icon: 'save', go: () => fakeClick({ 'data-export-open': '1' }) }]), t.closest('[data-ab2-manage]')); return; }
    /* a row (not one of its buttons) opens the details */
    const row = t.closest('.ab2-row'); if (row && !t.closest('button, input, select, a')) { st().sel = row.dataset.ab2; refreshDetail(); }
  });
  document.addEventListener('keydown', (e) => { const r = e.target && e.target.closest && e.target.closest('.ab2-row'); if (r && (e.key === 'Enter' || e.key === ' ') && e.target === r) { e.preventDefault(); st().sel = r.dataset.ab2; refreshDetail(); } });

  /* take over the Feats & abilities page; the old one stays reachable for anything it did that this doesn't */
  const install = () => {
    const S35 = window.Sheet35 || window.S35; if (!S35 || !S35.VIEWS || S35.VIEWS.feats.__ab2) return !!(S35 && S35.VIEWS);
    S35.VIEWS.featsClassic = S35.VIEWS.feats;
    S35.VIEWS.feats = (ch, V) => (window.SRD && window.SRD.list && !(window.SRD.list('feats') || []).length ? (window.SRD.load('feats').then(() => { if (window.RPGNav && window.RPGNav.route() === 'sheet:feats') App().render(); }).catch(() => {}), AB.page(ch, V)) : AB.page(ch, V));
    S35.VIEWS.feats.__ab2 = true; return true;
  };
  if (!install()) { const iv = setInterval(() => { if (install()) clearInterval(iv); }, 50); setTimeout(() => clearInterval(iv), 5000); }
})();
