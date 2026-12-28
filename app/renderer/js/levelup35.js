/* Level Up: pick the class to advance (or a new one; both sides for gestalt), see the HP gained (max hit die),
   raise an ability every 4th level, pick feats (locked ones show what's missing; story unlocks can override),
   spend skill points and see the new class features. Warns, never blocks. */
(function () {
'use strict';
const E = window.Engine, UI = window.UI, D = window.D35;
const esc = UI.esc, icon = UI.icon;
const LU = (window.LevelUp = {});
const num = E.num;
const sgn = (v) => (v >= 0 ? '+' : '−') + Math.abs(v);

function plan(ch) {
  const d = ch.d35, cc = D.calcClasses(d), next = cc.level + 1;
  // feats, ability increases and max ranks follow total Hit Dice (class levels + racial HD), not class level alone
  const hdNext = D.level(d) + 1;
  const feats = (hdNext === 1 || hdNext % 3 === 0 ? 1 : 0) + (hdNext === 1 && d.race && /human/i.test(d.race.name || '') ? 1 : 0);
  const abil = hdNext % 4 === 0;
  return { next, feats, abil, gestalt: !!d.flags.gestalt };
}
// the character as it will be after this level (class level and ability increase applied)
function projected(ch, st, p) {
  try {
    const c = E.clone(ch), dd = c.d35;
    for (const [side, idx, nw] of [['A', st.a, st.newA], ['B', st.b, st.newB]]) { if (side === 'B' && !p.gestalt) continue; if (nw) dd.classes.push(E.clone(nw)); else if (idx >= 0 && dd.classes[idx]) dd.classes[idx].level += 1; }
    if (st.abil) dd.abil[st.abil].base = num(dd.abil[st.abil].base) + 1;
    D.sync(c); return { c, V: E.compute(c) };
  } catch (e) { return { c: ch, V: window.App.V }; }
}
// before → after for the numbers a 3.5 player watches, worked out on a copy of the character
function preview(ch, st, p) {
  try {
    const c = E.clone(ch), dd = c.d35;
    for (const [side, idx, nw] of [['A', st.a, st.newA], ['B', st.b, st.newB]]) {
      if (side === 'B' && !p.gestalt) continue;
      if (nw) dd.classes.push(E.clone(nw)); else if (idx >= 0 && dd.classes[idx]) dd.classes[idx].level += 1;
    }
    if (st.abil) dd.abil[st.abil].base = num(dd.abil[st.abil].base) + 1;
    D.sync(c);
    const V0 = window.App.V, V1 = E.compute(c), hp = E.healthPool(ch);
    const best = (V, chx) => chx.attacks.filter((a) => V.attacks[a.id]).sort((a, b) => V.attacks[b.id].hits[0] - V.attacks[a.id].hits[0])[0];
    const a0 = best(V0, ch), a1 = a0 && c.attacks.find((x) => x.id === a0.id);
    const st0 = (k) => V0.stats[k] ? Math.round(V0.stats[k].value) : null, st1 = (k) => V1.stats[k] ? Math.round(V1.stats[k].value) : null;
    const hits = (V, a) => a && V.attacks[a.id] ? V.attacks[a.id].hits.map(sgn).join('/') : '—';
    const rows = [
      ['Max HP', hp && V0.pools[hp.id] ? V0.pools[hp.id].max : '—', hp && V1.pools[hp.id] ? V1.pools[hp.id].max : '—'],
      ['AC', st0('ac'), st1('ac')], ['BAB', sgn(st0('bab') || 0), sgn(st1('bab') || 0)],
      [a0 ? a0.name : 'Attack', hits(V0, a0), hits(V1, a1)], ['Damage', a0 && V0.attacks[a0.id] ? V0.attacks[a0.id].text : '—', a1 && V1.attacks[a1.id] ? V1.attacks[a1.id].text : '—'],
      ['Fort', sgn(st0('fort') || 0), sgn(st1('fort') || 0)], ['Ref', sgn(st0('ref') || 0), sgn(st1('ref') || 0)], ['Will', sgn(st0('will') || 0), sgn(st1('will') || 0)]];
    const extra = a0 && a1 && V1.attacks[a1.id] && V1.attacks[a1.id].hits.length > V0.attacks[a0.id].hits.length;
    return '<section class="lu-preview"><h3>' + icon('upgrade') + ' What changes</h3><div class="lu-prev-grid">' + rows.map(([l, b, a]) => '<div class="lu-prev' + (String(a) !== String(b) ? ' up' : '') + '"><small>' + esc(l) + '</small><span>' + esc(String(b)) + '<i>→</i><b>' + esc(String(a)) + '</b></span></div>').join('') + '</div>' +
      (extra ? '<p class="lu-new-atk">' + icon('crossed-swords') + ' You gain another attack!</p>' : '') + '</section>';
  } catch (e) { return ''; }
}
/* respec: a copy of the character from just before each level-up (last 3), so "Respec last level" can put you back
   and you pick again. Big pictures are left out of the copy (kept as they are now) so saves stay small. */
const SNAP_KEYS = ['d35', 'features', 'groups', 'hotbar', 'hotbars', 'resources', 'hp', 'refreshes'];
const BIG = 20000;
const strip = (o) => { if (Array.isArray(o)) return o.map(strip); if (o && typeof o === 'object') { const r = {}; for (const [k, v] of Object.entries(o)) { if (k === 'levelSnaps') continue; r[k] = typeof v === 'string' && v.length > BIG ? { __big: 1 } : strip(v); } return r; } return o; };
const unstrip = (snap, cur) => { if (snap && typeof snap === 'object' && snap.__big === 1) return cur; if (Array.isArray(snap)) return snap.map((v, i) => unstrip(v, Array.isArray(cur) ? cur[i] : undefined)); if (snap && typeof snap === 'object') { const r = {}; for (const [k, v] of Object.entries(snap)) r[k] = unstrip(v, cur && typeof cur === 'object' ? cur[k] : undefined); return r; } return snap; };
LU.snap = (ch, toLevel) => {
  if (!ch || !ch.d35) return; const copy = {};
  for (const k of SNAP_KEYS) if (ch[k] !== undefined) copy[k] = strip(E.clone(ch[k]));
  const list = (ch.levelSnaps = Array.isArray(ch.levelSnaps) ? ch.levelSnaps : []);
  list.push({ at: Date.now(), from: toLevel - 1, to: toLevel, data: copy }); while (list.length > 3) list.shift();
};
LU.canRespec = (ch) => !!(ch && Array.isArray(ch.levelSnaps) && ch.levelSnaps.length);
LU.respec = async () => {
  const A = window.App, ch = A && A.ch; if (!LU.canRespec(ch)) return UI.toast({ text: 'Nothing to respec yet', sub: 'Each level-up from now on can be redone from here.', kind: 'info' });
  const s = ch.levelSnaps[ch.levelSnaps.length - 1];
  if (!(await UI.confirm('Respec level ' + s.to + '?', 'You go back to level ' + s.from + ' exactly as you were before that level-up (feats, skills, HP, class features), then you can level up again and choose differently. Things you changed since then on those parts of the sheet go back too. Undo still works.', 'Respec'))) return;
  A.act('Respec: back to level ' + s.from, () => { for (const [k, v] of Object.entries(s.data)) ch[k] = unstrip(E.clone(v), ch[k]); ch.levelSnaps.pop(); });
  UI.toast({ text: 'Back to level ' + s.from, sub: 'Campfire → Level up to choose again.', kind: 'gold', icon: 'upgrade' });
};
LU.open = async () => {
  const ch = window.App.ch; if (!ch || !ch.d35) return;
  await window.SRD.load('classes', 'feats');
  const d = ch.d35, p = plan(ch);
  const st = { a: d.classes.length ? 0 : -1, b: -1, newA: null, newB: null, abil: '', feats: [], story: {}, ranks: {} };
  if (p.gestalt) { const iB = d.classes.findIndex((c) => c.side === 'B'); st.b = iB; st.a = d.classes.findIndex((c) => c.side !== 'B'); }
  const m = UI.modal({ title: 'Level up to ' + p.next, icon: 'upgrade', cls: 'wide', body: '<div id="luBody"></div>', footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="luGo">Level up</button>' });
  const body = m.querySelector('#luBody');
  const clsOf = (side) => { const i = side === 'B' ? st.b : st.a, nw = side === 'B' ? st.newB : st.newA; if (nw) return { name: nw.name, def: nw.def, level: 1, isNew: true }; const c = d.classes[i]; return c ? { name: c.name, def: c.def || {}, level: c.level + 1, c } : null; };
  const draw = () => {
    const V = window.App.V;
    const A = clsOf('A'), Bc = p.gestalt ? clsOf('B') : null;
    const con = V.stats.con ? V.stats.con.mod : 0;
    const hd = Math.max(A ? num(A.def.hd) || 8 : 0, Bc ? num(Bc.def.hd) || 8 : 0) || 8;
    const intMod = V.stats.int ? V.stats.int.permMod : 0;
    const spPer = A||Bc ? Math.max(A ? D.skillBase(A.def) : 0,Bc ? D.skillBase(Bc.def) : 0) : 2;
    const sp = Math.max(1, spPer + intMod) * (p.next === 1 ? 4 : 1) + (d.race && /human/i.test(d.race.name || '') ? (p.next === 1 ? 4 : 1) : 0);
    const bonusFeats = [A, Bc].filter(Boolean).reduce((t, x) => { const row = D.rowAt(x.def, x.level); return t + (row && /bonus feat/i.test(row.special || '') ? 1 : 0); }, 0);
    const featSlots = p.feats + bonusFeats;
    const pick = (side) => { const cur = side === 'B' ? st.b : st.a; return '<select class="in" data-lu="cls" data-side="' + side + '">' + d.classes.map((c, i) => (!p.gestalt || (c.side === 'B' ? 'B' : 'A') === side) ? '<option value="' + i + '"' + (i === cur && !(side === 'B' ? st.newB : st.newA) ? ' selected' : '') + '>' + esc(c.name) + ' ' + c.level + ' → ' + (c.level + 1) + '</option>' : '').join('') + '<option value="new"' + ((side === 'B' ? st.newB : st.newA) ? ' selected' : '') + '>' + ((side === 'B' ? st.newB : st.newA) ? esc((side === 'B' ? st.newB : st.newA).name) + ' 1 (new class)' : 'A new class…') + '</option></select>'; };
    const feats = (x) => { if (!x) return []; const row = D.rowAt(x.def, x.level); return row && row.special && row.special !== '—' ? [x.name + ' ' + x.level + ': ' + row.special] : []; };
    let h = '<div class="lu-grid"><section><h3>' + icon('crown') + ' Class</h3><div class="fld"><span>' + (p.gestalt ? 'Side A' : 'Advance') + '</span>' + pick('A') + '</div>' + (p.gestalt ? '<div class="fld"><span>Side B</span>' + pick('B') + '</div>' : '') +
      '<div class="lu-info"><div><small>Hit points</small><b>+' + (hd + con) + '</b><span>d' + hd + ' (max) ' + sgn(con) + ' Con</span></div><div><small>Skill points</small><b>' + sp + '</b><span>' + spPer + ' ' + sgn(intMod) + ' Int' + (p.next === 1 ? ' ×4' : '') + '</span></div><div><small>Feats</small><b>' + featSlots + '</b><span>' + (p.feats ? 'level ' + p.next + (p.feats > 1 ? ' + human' : '') : '') + (bonusFeats ? (p.feats ? ' + ' : '') + 'class bonus' : '') + (featSlots ? '' : 'none this level') + '</span></div></div>' +
      (feats(A).concat(feats(Bc)).length ? '<div class="sub">New at this level</div><ul class="cond35">' + feats(A).concat(feats(Bc)).map((t) => '<li><b>' + esc(t) + '</b></li>').join('') + '</ul>' : '') + '</section>';
    if (p.abil) h += '<section><h3>' + icon('muscle-up') + ' Ability increase</h3><p class="hint">Every 4th level, add 1 to one ability score.</p><div class="chips">' + D.ABIL.map((a) => '<button type="button" class="chip' + (st.abil === a ? ' on' : '') + '" data-lu="abil" data-v="' + a + '">' + D.ABIL_ABBR[a] + ' ' + (V.stats[a] ? V.stats[a].perm : 10) + (st.abil === a ? ' → ' + ((V.stats[a] ? V.stats[a].perm : 10) + 1) : '') + '</button>').join('') + '</div></section>';
    h += '<section class="span2"><h3>' + icon('upgrade') + ' Feats <small>' + st.feats.length + ' of ' + featSlots + ' picked</small></h3>' + (st.pending ? '<div class="lu-story"><b>' + esc(st.pending.name) + '</b> needs ' + esc(st.pending.missing.join(', ')) + '. Did the story give it to you?<span class="grow"></span><button type="button" class="btn sm primary" data-lu="story-yes">Yes, story unlock</button><button type="button" class="btn sm ghost" data-lu="story-no">No</button></div>' : '') + '<input class="in" id="luQ" placeholder="Search feats…" value="' + esc(st.q || '') + '"><div class="lu-feats">' + (() => { const P = projected(ch, st, p); return featList(P.c, P.V, st); })() + '</div><p class="hint">Locked feats show what you’re missing. You can still pick one: say it’s a story unlock and it’s added like any other feat.</p></section>';
    h += '<section class="span2"><h3>' + icon('skills') + ' Skills <small>' + spent(st) + ' of ' + sp + ' points</small></h3>' + skillList(ch, V, st, A, Bc) + '</section></div>';
    h = preview(ch, st, p) + h;
    body.innerHTML = h;
    const q = body.querySelector('#luQ'); q.oninput = () => { st.q = q.value; body.querySelector('.lu-feats').innerHTML = (() => { const P = projected(ch, st, p); return featList(P.c, P.V, st); })(); };
  };
  const spent = (s) => { const A = clsOf('A'), Bc = p.gestalt ? clsOf('B') : null; return Object.entries(s.ranks).reduce((t, [k, v]) => t + v * (advClassSkill(D.skillDefs(d).find((x) => x.key === k) || { key: k, name: k, label: k }, A, Bc) ? 1 : 2), 0); };
  body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-lu]'); if (!b || b.tagName === 'SELECT') return;
    const k = b.dataset.lu, v = b.dataset.v;
    if (k === 'abil') st.abil = st.abil === v ? '' : v;
    if (k === 'feat') {
      const i = st.feats.indexOf(v);
      if (i >= 0) st.feats.splice(i, 1);
      else {
        const e2 = window.SRD.get('feats', v), P = projected(ch, st, p), s2 = window.Sheet35.featStatus(P.c, P.V, e2);
        if (!s2.ok) { st.pending = { id: v, name: e2.name, missing: s2.missing }; draw(); return; }
        st.feats.push(v);
      }
    }
    if (k === 'story-yes' && st.pending) { st.story[st.pending.id] = true; st.feats.push(st.pending.id); st.pending = null; }
    if (k === 'story-no') st.pending = null;
    // SRD: 1 skill point buys 1 rank in a class skill, or 1/2 rank in a cross-class skill
    if (k === 'rk') { const A = clsOf('A'), Bc = p.gestalt ? clsOf('B') : null, sd = D.skillDefs(d).find((x) => x.key === v) || { key: v, name: v, label: v }, step = advClassSkill(sd, A, Bc) ? 1 : 0.5; const cur = st.ranks[v] || 0; st.ranks[v] = Math.max(0, cur + step * Number(b.dataset.d)); if (!st.ranks[v]) delete st.ranks[v]; }
    draw();
  });
  body.addEventListener('change', async (e) => {
    const s = e.target.closest('[data-lu="cls"]'); if (!s) return;
    const side = s.dataset.side;
    if (s.value === 'new') {
      const lib = window.Homebrew ? window.Homebrew.list('classes') : [];
      const choice = await new Promise((res) => UI.menuPop('New class', [{ label: 'From the SRD…', icon: 'crown', go: () => res('srd') }].concat(lib.map((c) => ({ label: c.name + ' (homebrew)', icon: 'quill-ink', go: () => res(c) }))), s));
      let nw = null;
      if (choice === 'srd') { const e2 = await window.Sheet35.pickFromSRD('classes', 'New class', { icon: 'crown', sub: (c) => [c.kind, 'd' + (c.hd || '?')].join(' · ') }); if (e2) nw = D.classFromSRD(e2, 1); }
      else if (choice) nw = { id: E.uid('cl'), key: choice.key, name: choice.name, level: 1, homebrew: true, src: 'library', def: E.clone(choice.def), note: choice.note || '' };
      if (nw) { if (side === 'B') st.newB = nw; else st.newA = nw; }
    } else { if (side === 'B') { st.b = +s.value; st.newB = null; } else { st.a = +s.value; st.newA = null; } }
    draw();
  });
  draw();
  m.querySelector('#luGo').onclick = () => {
    for(const x of [clsOf("A"),p.gestalt?clsOf("B"):null])if(x && x.def.maxLevel && x.level>x.def.maxLevel){UI.toast({text:x.name+" has reached its class level cap ("+x.def.maxLevel+").",kind:"bad"});return;}
    const picked = st.feats.slice();
    UI.closeModal();
    setTimeout(() => document.dispatchEvent(new CustomEvent('pg:levelup', { detail: { to: p.next } })), 400);
    try { LU.snap(window.App.ch, p.next); } catch (e) { /* a respec copy is a bonus; never block the level */ }
    window.App.edit((c) => {
      const dd = c.d35;
      for (const [side, idx, nw] of [['A', st.a, st.newA], ['B', st.b, st.newB]]) {
        if (side === 'B' && !p.gestalt) continue;
        if (nw) { if (p.gestalt) nw.side = side; dd.classes.push(nw); }
        else if (idx >= 0 && dd.classes[idx]) dd.classes[idx].level += 1;
      }
      if (st.abil) dd.abil[st.abil].base = num(dd.abil[st.abil].base) + 1;
      for (const id of picked) { const e2 = window.SRD.get('feats', id); if (!e2) continue; const f = window.FX35.featFeature(e2, ''); if (st.story[id]) f.origin.story = true; c.features.push(f); }
      for (const [k, v] of Object.entries(st.ranks)) { const s2 = dd.skills[k] || (dd.skills[k] = {}); s2.ranks = num(s2.ranks) + v; }
      dd.levelLog = (dd.levelLog || []).concat([{ level: p.next, at: Date.now(), feats: picked, abil: st.abil, ranks: {...st.ranks}, classes: dd.classes.map(x=>x.name+" "+x.level) }]);
      // the build plan's next step is done once you take a level in its class (the plan lives in Plan → Build plan)
      const step = Array.isArray(dd.plan) ? dd.plan[0] : null;
      if (step) { const took = [st.newA, st.newB, dd.classes[st.a], p.gestalt ? dd.classes[st.b] : null].filter(Boolean).map((x) => String(x.def && x.def.srdId || x.key || '').toLowerCase());
        if (took.includes(String(step.cls || '').toLowerCase())) dd.plan = dd.plan.slice(1); }
      D.sync(c);
    });
    const needChoice = picked.filter((id) => (window.FX35.FEATS[id] && (window.FX35.FEATS[id]('') || {}).needsChoice));
    UI.toast({ text: 'Level ' + p.next + '!', kind: 'gold', icon: 'upgrade', sub: needChoice.length ? 'Use the choice buttons in Abilities → Feats & abilities for ' + needChoice.map((id) => window.SRD.get('feats', id).name).join(', ') + ' on the Sheet.' : 'Everything has been added up.' });
    if (window.Chibi && window.Chibi.react) try { window.Chibi.react('levelup'); } catch (e2) { /* fine */ }
  };
};
function featList(ch, V, st) {
  const q = String(st.q || '').toLowerCase();
  const have = new Set(ch.features.filter((f) => f.origin && f.origin.type === 'feat').map((f) => f.origin.id));
  const list = window.SRD.list('feats').filter((f) => !window.SRD.optionalOff(f) && (!q || q.split(/[\s,\-]+/).filter(Boolean).every(w=>[f.name,f.id,f.sourceBook,...(f.types||[])].join(' ').toLowerCase().includes(w))) && (!have.has(f.id) || window.FX35.FEATS[f.id] && (window.FX35.FEATS[f.id]('') || {}).multi));
  const scored = list.map((f) => ({ f, s: window.Sheet35.featStatus(ch, V, f) })).sort((a, b) => (st.feats.includes(b.f.id) - st.feats.includes(a.f.id)) || (b.s.ok - a.s.ok) || a.f.name.localeCompare(b.f.name)).slice(0, 160);
  return scored.map(({ f, s }) => '<button type="button" class="pk-i' + (s.ok ? '' : ' locked') + (st.feats.includes(f.id) ? ' on' : '') + '" data-lu="feat" data-v="' + esc(f.id) + '" data-tip="text:' + esc((f.benefit || f.text || '').slice(0, 300)) + '"><b>' + (s.ok ? '' : icon('padlock') + ' ') + esc(f.name) + (st.story[f.id] ? ' <span class="badge">story</span>' : '') + '</b><small>' + esc([...(f.types||[]),f.sourceBook,window.Rules33.status(f)].filter(Boolean).join(' · ')) + '</small>' + (s.ok ? (f.prereq ? '<small>Needs ' + esc(f.prereq) + ' ✓</small>' : '') : '<small class="miss">Needs ' + esc(s.missing.join(', ')) + '</small>') + '</button>').join('') || '<p class="hint">No feats match.</p>';
}
// 3.5: the cost of a rank follows the class you gain the level in; the max ranks follow any of your classes
function advClassSkill(s, A, Bc) { return [A, Bc].some((x) => x && (x.def.classSkills || []).some((n) => { const nm = String(n).toLowerCase(); return nm === String(s.label).toLowerCase() || (!s.sub && nm.startsWith(String(s.name).toLowerCase())) || (/knowledge \(all/.test(nm) && /^knowledge/i.test(s.name)); })); }
LU._advClassSkill = advClassSkill;
function skillList(ch, V, st, A, Bc) {
  const d = ch.d35, lv = D.level(d) + 1, maxC = lv + 3, maxX = (lv + 3) / 2;
  const rows = D.skillDefs(d).filter((s) => s.key !== 'knowledge').map((s) => {
    const adv = advClassSkill(s, A, Bc), cs = D.isClassSkill(d, s) || adv;
    const r = num((d.skills[s.key] || {}).ranks), add = st.ranks[s.key] || 0, over = r + add > (cs ? maxC : maxX);
    return '<div class="lu-sk' + (cs ? ' cs' : '') + (over ? ' over' : '') + '"><span>' + esc(s.label) + (adv ? '' : ' <small>' + (cs ? '½ rank per point this level' : 'cross-class, ½ rank per point') + '</small>') + '</span><b>' + (r + add) + '</b><button type="button" class="mini-btn" data-lu="rk" data-v="' + esc(s.key) + '" data-d="-1">−</button><button type="button" class="mini-btn" data-lu="rk" data-v="' + esc(s.key) + '" data-d="1">+</button></div>';
  });
  return '<p class="hint">Max ranks at level ' + lv + ': ' + maxC + ' (class skills) or ' + maxX + ' (cross-class: each point buys ½ rank). Going over is fine if your DM allows it.</p><div class="lu-skills">' + rows.join('') + '</div>';
}
})();
