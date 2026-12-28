/* Build planner and rules check.
   Rules check: what on the sheet breaks a 3.5 rule right now (feats whose prerequisites aren't met, skills over max
   ranks, prestige classes taken without their requirements). Each one can be marked "DM allowed".
   Build planner: plan your next levels (class, feats, ability increase) and see, level by level, the numbers you'll
   have and anything that won't be legal yet, plus the earliest level you qualify for any prestige class.
   Everything is worked out on copies of the character with the app's own rules; the real sheet only changes when you
   level up. Warns, never blocks. */
(function () {
'use strict';
const E = window.Engine, UI = window.UI, D = window.D35;
const esc = UI.esc, icon = UI.icon, num = E.num;
const P = (window.Plan35 = {});
const sgn = (v) => (v >= 0 ? '+' : '−') + Math.abs(v);

/* ---------- requirements ---------- */
// The parts of a prestige class's requirements the app can check (BAB, feats, skill ranks, ability scores) are turned
// into the same prerequisite line feats use, so they are judged by exactly the same code. The rest is listed to check by hand.
const AUTO = /^(base attack bonus|feats?|skills?|abilities|ability scores?)$/i;
P.prestigeReqs = (e) => {
  const req = (e && e.requirements) || {}, auto = [], manual = [];
  for (const [k, raw] of Object.entries(req)) {
    const v = String(raw || '').trim().replace(/\.$/, '');
    if (!v) continue;
    if (/^base attack bonus$/i.test(k)) auto.push('base attack bonus ' + v.replace(/^\+?/, '+'));
    else if (AUTO.test(k) && !/\bor\b|either|any (two|three|one)/i.test(v)) auto.push(v);
    else manual.push(k + ': ' + v);
  }
  return { prereq: auto.join(', '), manual };
};
P.isPrestige = (e) => !!e && (e.kind === 'prestige' || /prestige/i.test(e.kind || ''));
function reqStatus(ch, V, e) {
  const r = P.prestigeReqs(e);
  const s = r.prereq ? window.Sheet35.featStatus(ch, V, { prereq: r.prereq, strict: true }) : { ok: true, missing: [], manual: [] };
  // anything the checker can't read for sure (a feat with a named school or weapon, odd wording) is never a silent pass
  return { ok: s.ok, missing: s.missing, manual: r.manual.concat(s.manual || []) };
}

/* ---------- rules check on the sheet as it is now ---------- */
// Class bonus feats that ignore prerequisites (SRD): monk bonus feats ("need not have any of the prerequisites") and
// the ranger's combat style feats ("even if he does not have the normal prerequisites").
const NO_PREREQ = { monk: [[1, ['improved-grapple', 'stunning-fist']], [2, ['combat-reflexes', 'deflect-arrows']], [6, ['improved-disarm', 'improved-trip']]],
  ranger: [[2, ['rapid-shot', 'two-weapon-fighting']], [6, ['manyshot', 'improved-two-weapon-fighting']], [11, ['improved-precise-shot', 'greater-two-weapon-fighting']]] };
// Each slot grants ONE of its feats, so only one per slot skips its prerequisites: the first of them on the sheet.
// (Taking both Stunning Fist and Improved Grapple, the second one has to meet its prerequisites normally.)
P.freeFeats = (ch) => {
  const d = ch.d35, out = new Set(), have = ch.features.filter((f) => f.origin && f.origin.type === 'feat').map((f) => f.origin.id);
  for (const c of d.classes) {
    const k = String(c.def && c.def.srdId || c.key || '').toLowerCase();
    for (const [lv, ids] of NO_PREREQ[k] || []) {
      if (c.level < lv) continue;
      const pick = have.find((id) => ids.includes(id) && !out.has(id));
      if (pick) out.add(pick);
    }
  }
  return out;
};
P.prereqFree = (d, featId, ch) => (ch ? P.freeFeats(ch).has(featId) : false);
const okd = (d) => (d.flags.ruleOk = d.flags.ruleOk || {});
P.issues = (ch, V) => {
  const d = ch.d35, out = [];
  if (!d || !window.SRD || !window.Sheet35) return out;
  const allowed = okd(d), lv = D.level(d), free = P.freeFeats(ch);
  const push = (key, text, where) => out.push({ key, text, where, allowed: !!allowed[key] });
  // feats
  for (const f of ch.features) {
    if (!f.origin || f.origin.type !== 'feat' || f.origin.story || f.origin.sys || free.has(f.origin.id)) continue;
    const e = window.SRD.get('feats', f.origin.id); if (!e || !e.prereq) continue;
    const s = window.Sheet35.featStatus(ch, V, e);
    if (!s.ok) push('feat:' + f.origin.id, e.name + ' needs ' + s.missing.join(', '), 'Abilities → Feats & abilities');
  }
  // skills: class skill max = level + 3, cross-class = half that
  for (const s of D.skillDefs(d)) {
    const r = num((d.skills[s.key] || {}).ranks); if (!r) continue;
    const cs = D.isClassSkill(d, s), max = cs ? lv + 3 : (lv + 3) / 2;
    if (r > max) push('skill:' + s.key, s.label + ' has ' + r + ' ranks; the most at level ' + lv + ' is ' + max + (cs ? '' : ' (cross-class)'), 'Character → Skills');
  }
  // prestige classes (checked against the sheet today: these numbers only grow, so a miss now was a miss then)
  for (const c of d.classes) {
    const e = c.def && c.def.srdId ? window.SRD.get('classes', c.def.srdId) : null;
    if (!P.isPrestige(e)) continue;
    const s = reqStatus(ch, V, e);
    if (!s.ok) push('class:' + e.id, e.name + ' needs ' + s.missing.join(', '), 'Character → Progression');
    else if (s.manual.length) push('classcheck:' + e.id, e.name + ': check by hand — ' + s.manual.join(' · '), 'Character → Progression');
  }
  return out;
};
P.openIssues = (ch, V) => P.issues(ch, V).filter((x) => !x.allowed);

/* ---------- planning ---------- */
const planOf = (d) => (Array.isArray(d.plan) ? d.plan : (d.plan = []));
// feats you get at a given total level: 1st, every 3rd, human bonus at 1st, plus "Bonus feat" in the class table row
function featSlots(d, L, cls) {
  let n = (L === 1 || L % 3 === 0 ? 1 : 0) + (L === 1 && d.race && /human/i.test(d.race.name || '') ? 1 : 0);
  const row = cls && cls.def && (cls.def.table || []).find((r) => num(r.lvl) === cls.level);
  if (row && /bonus feat/i.test(row.special || '')) n += 1;
  return n;
}
function addLevel(c, key) {
  const dd = c.d35, have = dd.classes.find((x) => (x.key || x.def.srdId || '').toLowerCase() === key || (x.def.srdId || '') === key);
  if (have) { have.level += 1; return { cls: have, fresh: false }; }
  const e = window.SRD.get('classes', key); if (!e) return { cls: null, fresh: false, entry: null };
  const k = D.classFromSRD(e, 1); if (dd.flags.gestalt) k.side = 'A'; dd.classes.push(k); return { cls: k, fresh: true, entry: e };
}
// works out every planned level on a copy of the character
P.simulate = (ch, plan) => {
  const rows = []; let c = E.clone(ch); D.sync(c); let V = E.compute(c);
  for (const step of plan || []) {
    const dd = c.d35, L = D.level(dd) + 1, issues = [];
    const entry = window.SRD.get('classes', step.cls);
    // prestige requirements are judged on the character before taking its first level
    const already = dd.classes.some((x) => (x.def.srdId || x.key || '').toLowerCase() === step.cls);
    if (!already && P.isPrestige(entry)) { const s = reqStatus(c, V, entry); if (!s.ok) issues.push('Can’t enter ' + entry.name + ' yet: needs ' + s.missing.join(', ')); for (const m of s.manual) issues.push('Check yourself — ' + m); }
    const { cls } = addLevel(c, step.cls);
    if (!cls) issues.push('Unknown class: ' + step.cls);
    if (step.abil) { if (L % 4) issues.push('Ability increases come at levels 4, 8, 12, 16 and 20, not ' + L); dd.abil[step.abil].base = num(dd.abil[step.abil].base) + 1; }
    D.sync(c); V = E.compute(c);
    const feats = step.feats || [], slots = featSlots(dd, L, cls);
    if (feats.length > slots) issues.push(feats.length + (feats.length === 1 ? ' feat' : ' feats') + ' planned, but level ' + L + ' gives ' + (slots === 1 ? '1 feat' : slots + ' feats'));
    for (const id of feats) {
      const e = window.SRD.get('feats', id); if (!e) { issues.push('Unknown feat: ' + id); continue; }
      c.features.push(window.FX35.featFeature(e, ''));
      const s = window.Sheet35.featStatus(c, V, e); if (!s.ok && !P.prereqFree(dd, id, c)) issues.push(e.name + ' needs ' + s.missing.join(', '));
    }
    D.sync(c); V = E.compute(c);
    const st = (k) => (V.stats[k] ? V.stats[k].value : 0);
    rows.push({ L, cls: cls ? cls.name + ' ' + cls.level : step.cls, slots, issues, nums: { bab: st('bab'), fort: st('fort'), ref: st('ref'), will: st('will'), hp: st('hp_max'), ac: st('ac') } });
  }
  return { rows, final: { c, V } };
};
// the earliest point in the plan (0 = now) at which each prestige class's checkable requirements are met
P.prestigeTimeline = (ch, plan) => {
  const states = []; let c = E.clone(ch); D.sync(c); states.push({ L: D.level(c.d35), c, V: E.compute(c) });
  for (const step of plan || []) {
    c = E.clone(c); addLevel(c, step.cls); if (step.abil) c.d35.abil[step.abil].base = num(c.d35.abil[step.abil].base) + 1;
    for (const id of step.feats || []) { const e = window.SRD.get('feats', id); if (e) c.features.push(window.FX35.featFeature(e, '')); }
    D.sync(c); states.push({ L: D.level(c.d35), c, V: E.compute(c) });
  }
  return window.SRD.list('classes').filter((e) => P.isPrestige(e) && !window.SRD.optionalOff(e)).map((e) => {
    const req = P.prestigeReqs(e);
    if (!req.prereq) return { e, at: null, missing: [], manual: req.manual, byHand: true };
    let at = null, missing = [], manual = req.manual;
    for (const s of states) { const r = reqStatus(s.c, s.V, e); manual = r.manual; if (r.ok) { at = s.L + 1; break; } missing = r.missing; }
    return { e, at, missing, manual, byHand: false };
  });
};

/* ---------- window ---------- */
const ABIL = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
function classOptions(ch, sel) {
  const mine = ch.d35.classes.map((c) => c.def.srdId).filter(Boolean);
  const all = window.SRD.list('classes').filter((e) => !window.SRD.optionalOff(e));
  const opt = (e) => '<option value="' + esc(e.id) + '"' + (e.id === sel ? ' selected' : '') + '>' + esc(e.name) + (P.isPrestige(e) ? ' (prestige)' : '') + '</option>';
  return (mine.length ? '<optgroup label="Your classes">' + all.filter((e) => mine.includes(e.id)).map(opt).join('') + '</optgroup>' : '') +
    '<optgroup label="Base classes">' + all.filter((e) => !mine.includes(e.id) && !P.isPrestige(e)).map(opt).join('') + '</optgroup>' +
    '<optgroup label="Prestige classes">' + all.filter((e) => !mine.includes(e.id) && P.isPrestige(e)).map(opt).join('') + '</optgroup>';
}
P.classOptions=classOptions;
P.open = async () => {
  const A = window.App, ch = A && A.ch; if (!ch || !ch.d35) return;
  await Promise.all(['classes', 'feats'].map((k) => window.SRD.load(k)));
  let plan = E.clone(planOf(ch.d35)), tab = 'plan', pq = '';
  const save = () => A.edit((c) => { c.d35.plan = E.clone(plan); });
  const lastCls = () => (plan.length ? plan[plan.length - 1].cls : (ch.d35.classes.slice(-1)[0] || { def: {} }).def.srdId || 'fighter');
  const body = () => {
    if (tab === 'check') {
      const list = P.issues(ch, A.V);
      return list.length ? '<ul class="pl-issues">' + list.map((x) => '<li class="' + (x.allowed ? 'ok' : '') + '">' + icon(x.allowed ? 'check-mark' : 'hazard-sign') + '<div><b>' + esc(x.text) + '</b><small>Fix it in ' + esc(x.where) + '</small></div><button type="button" class="btn sm ghost" data-pl="allow" data-v="' + esc(x.key) + '">' + (x.allowed ? 'Undo DM allowed' : 'DM allowed') + '</button></li>').join('') + '</ul>'
        : '<p class="hint">' + icon('check-mark') + ' Everything on this sheet follows the 3.5 rules the app can check.</p>';
    }
    if (tab === 'prestige') {
      const tl = P.prestigeTimeline(ch, plan), q = pq.toLowerCase();
      const rank = (x) => (x.byHand ? 2 : x.at == null ? 1 : 0);
      const rows = tl.filter((x) => !q || x.e.name.toLowerCase().includes(q)).sort((a, b) => rank(a) - rank(b) || (a.at || 0) - (b.at || 0) || a.e.name.localeCompare(b.e.name)).slice(0, 80);
      return '<input class="in" data-pl="pq" placeholder="Find a prestige class…" value="' + esc(pq) + '"><p class="hint">Earliest level you could take each prestige class, following your plan. The app checks BAB, feats, skill ranks and ability scores; race, alignment, spells and special requirements are listed for you to check. Classes from books outside the SRD are marked “check by hand”.</p>' +
        '<div class="pl-pres">' + rows.map((x) => '<div class="pk-i' + (x.at ? '' : ' locked') + '"><b>' + esc(x.e.name) + (x.at ? ' <span class="badge">level ' + x.at + '</span>' : x.byHand ? ' <span class="badge">check by hand</span>' : '') + '</b>' +
          (x.at || x.byHand ? '' : '<small class="miss">Still needs ' + esc(x.missing.join(', ') || '—') + '</small>') + (x.manual.length ? '<small>' + esc(x.manual.join(' · ')) + '</small>' : '') +
          '<button type="button" class="btn sm ghost" data-pl="addcls" data-v="' + esc(x.e.id) + '">Plan a level</button></div>').join('') + '</div>';
    }
    const sim = P.simulate(ch, plan), now = A.V.stats;
    const head = '<tr><th>Level</th><th>Class</th><th>Ability</th><th>Feats</th><th>BAB</th><th>Fort</th><th>Ref</th><th>Will</th><th>HP</th><th></th></tr>';
    const cur = '<tr class="pl-now"><td>' + D.level(ch.d35) + '</td><td colspan="3">Now</td><td>' + sgn(now.bab.value) + '</td><td>' + sgn(now.fort.value) + '</td><td>' + sgn(now.ref.value) + '</td><td>' + sgn(now.will.value) + '</td><td>' + now.hp_max.value + '</td><td></td></tr>';
    const rows = plan.map((s, i) => { const r = sim.rows[i] || { issues: [], nums: {} }, n = r.nums;
      return '<tr class="' + (r.issues.length ? 'bad' : '') + '"><td>' + r.L + '</td><td><select class="in" data-pl="cls" data-i="' + i + '">' + classOptions(ch, s.cls) + '</select></td>' +
        '<td>' + (r.L % 4 === 0 ? '<select class="in" data-pl="abil" data-i="' + i + '"><option value="">—</option>' + ABIL.map((a) => '<option value="' + a + '"' + (s.abil === a ? ' selected' : '') + '>' + a.toUpperCase() + ' +1</option>').join('') + '</select>' : '') + '</td>' +
        '<td>' + (s.feats || []).map((id, j) => { const e = window.SRD.get('feats', id); return '<span class="chip">' + esc(e ? e.name : id) + ' <button type="button" class="x-btn" data-pl="rmfeat" data-i="' + i + '" data-j="' + j + '" aria-label="Remove">×</button></span>'; }).join('') +
          (r.slots > (s.feats || []).length ? '<button type="button" class="btn sm ghost" data-pl="feat" data-i="' + i + '">+ Feat</button>' : '') + '</td>' +
        '<td>' + sgn(n.bab || 0) + '</td><td>' + sgn(n.fort || 0) + '</td><td>' + sgn(n.ref || 0) + '</td><td>' + sgn(n.will || 0) + '</td><td>' + (n.hp || 0) + '</td>' +
        '<td>' + (i === plan.length - 1 ? '<button type="button" class="x-btn" data-pl="rm" aria-label="Remove this level">×</button>' : '') + '</td></tr>' +
        (r.issues.length ? '<tr class="pl-warn"><td></td><td colspan="9">' + r.issues.map((t) => icon('hazard-sign') + ' ' + esc(t)).join('<br>') + '</td></tr>' : ''); }).join('');
    return '<p class="hint">Plan the levels ahead. Every number is worked out with the app’s rules on a copy of your character; nothing changes until you level up.</p><table class="pl-table">' + head + cur + rows + '</table>' +
      '<p><button type="button" class="btn sm" data-pl="add">' + icon('upgrade') + ' Add a level</button>' + (plan.length ? ' <button type="button" class="btn sm ghost" data-pl="clear">Clear plan</button>' : '') + '</p>';
  };
  const tabs = () => '<div class="pl-tabs">' + [['plan', 'Build plan'], ['prestige', 'Prestige classes'], ['check', 'Rules check (' + P.openIssues(ch, A.V).length + ')']].map(([k, t]) => '<button type="button" class="btn sm' + (tab === k ? ' primary' : ' ghost') + '" data-pl="tab" data-v="' + k + '">' + esc(t) + '</button>').join('') + '</div>';
  const m = UI.modal({ title: 'Build planner', icon: 'upgrade', cls: 'wide', body: '<div id="plRoot"></div>', footer: '<span class="grow"></span><button type="button" class="btn primary" data-close>Done</button>' });
  const root = m.querySelector('#plRoot');
  const draw = () => { root.innerHTML = tabs() + body(); };
  draw();
  root.addEventListener('change', (e) => {
    const el = e.target.closest('[data-pl]'); if (!el) return; const i = +el.dataset.i;
    if (el.dataset.pl === 'cls') { plan[i].cls = el.value; save(); draw(); }
    if (el.dataset.pl === 'abil') { plan[i].abil = el.value; save(); draw(); }
  });
  root.addEventListener('input', (e) => { const el = e.target.closest('[data-pl="pq"]'); if (!el) return; pq = el.value; const pos = el.selectionStart; draw(); const n = root.querySelector('[data-pl="pq"]'); n.focus(); n.setSelectionRange(pos, pos); });
  root.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-pl]'); if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
    const k = el.dataset.pl, i = +el.dataset.i;
    if (k === 'tab') tab = el.dataset.v;
    if (k === 'add') { plan.push({ cls: lastCls(), feats: [], abil: '' }); save(); }
    if (k === 'addcls') { plan.push({ cls: el.dataset.v, feats: [], abil: '' }); save(); tab = 'plan'; }
    if (k === 'rm') { plan.pop(); save(); }
    if (k === 'clear' && await UI.confirm('Clear the plan?', 'This removes every planned level. Your character doesn’t change.', 'Clear')) { plan = []; save(); }
    if (k === 'rmfeat') { plan[i].feats.splice(+el.dataset.j, 1); save(); }
    if (k === 'feat') {
      // judge each feat on the character as it will be at that level
      const sim = P.simulate(ch, plan.slice(0, i + 1)), at = sim.final;
      const f = await window.Sheet35.pickFromSRD('feats', 'Feat for level ' + (sim.rows[i] || {}).L, { icon: 'upgrade', filter: (x) => !window.SRD.optionalOff(x), status: (x) => window.Sheet35.featStatus(at.c, at.V, x) });
      if (f) { (plan[i].feats = plan[i].feats || []).push(f.id); save(); }
      P.open(); return; // the picker replaced this window; open it again
    }
    if (k === 'allow') A.edit((c) => { const o = okd(c.d35); if (o[el.dataset.v]) delete o[el.dataset.v]; else o[el.dataset.v] = true; });
    draw();
  });
};

/* ---------- on the sheet ---------- */
// a badge next to Level up: "Rules check" with how many problems, and the planner
P.headButtons = (ch, V) => {
  if (!ch || !ch.d35) return '';
  let n = 0; try { n = P.openIssues(ch, V).length; } catch (e) { n = 0; }
  const next = (ch.d35.plan || [])[0], ne = next && window.SRD.get('classes', next.cls);
  return '<button type="button" class="btn sm' + (n ? ' warn' : ' ghost') + '" data-plan-open="1" data-tip="text:' + esc(n ? n + ' thing' + (n > 1 ? 's' : '') + ' on this sheet break a 3.5 rule. Click to see them.' : 'Plan future levels and check the rules') + '">' + icon(n ? 'hazard-sign' : 'path-distance') + ' ' + (n ? n + ' rules issue' + (n > 1 ? 's' : '') : 'Plan') + '</button>' +
    (ne ? '<small class="pl-next">Next in plan: ' + esc(ne.name) + '</small>' : '');
};
document.addEventListener('click', (e) => { if (e.target.closest('[data-plan-open]')) P.open(); });
})();
