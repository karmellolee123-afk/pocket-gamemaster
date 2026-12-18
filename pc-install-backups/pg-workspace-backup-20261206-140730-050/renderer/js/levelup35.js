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
  const feats = (next === 1 || next % 3 === 0 ? 1 : 0) + (next === 1 && d.race && /human/i.test(d.race.name || '') ? 1 : 0);
  const abil = next % 4 === 0;
  return { next, feats, abil, gestalt: !!d.flags.gestalt };
}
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
    const spPer = Math.max(A ? num(A.def.skillPts) || 2 : 0, Bc ? num(Bc.def.skillPts) || 2 : 0) || 2;
    const sp = Math.max(1, spPer + intMod) * (p.next === 1 ? 4 : 1) + (d.race && /human/i.test(d.race.name || '') ? (p.next === 1 ? 4 : 1) : 0);
    const bonusFeats = [A, Bc].filter(Boolean).reduce((t, x) => { const row = D.rowAt(x.def, x.level); return t + (row && /bonus feat/i.test(row.special || '') ? 1 : 0); }, 0);
    const featSlots = p.feats + bonusFeats;
    const pick = (side) => { const cur = side === 'B' ? st.b : st.a; return '<select class="in" data-lu="cls" data-side="' + side + '">' + d.classes.map((c, i) => (!p.gestalt || (c.side === 'B' ? 'B' : 'A') === side) ? '<option value="' + i + '"' + (i === cur && !(side === 'B' ? st.newB : st.newA) ? ' selected' : '') + '>' + esc(c.name) + ' ' + c.level + ' → ' + (c.level + 1) + '</option>' : '').join('') + '<option value="new"' + ((side === 'B' ? st.newB : st.newA) ? ' selected' : '') + '>' + ((side === 'B' ? st.newB : st.newA) ? esc((side === 'B' ? st.newB : st.newA).name) + ' 1 (new class)' : 'A new class…') + '</option></select>'; };
    const feats = (x) => { if (!x) return []; const row = D.rowAt(x.def, x.level); return row && row.special && row.special !== '—' ? [x.name + ' ' + x.level + ': ' + row.special] : []; };
    let h = '<div class="lu-grid"><section><h3>' + icon('crown') + ' Class</h3><div class="fld"><span>' + (p.gestalt ? 'Side A' : 'Advance') + '</span>' + pick('A') + '</div>' + (p.gestalt ? '<div class="fld"><span>Side B</span>' + pick('B') + '</div>' : '') +
      '<div class="lu-info"><div><small>Hit points</small><b>+' + (hd + con) + '</b><span>d' + hd + ' (max) ' + sgn(con) + ' Con</span></div><div><small>Skill points</small><b>' + sp + '</b><span>' + spPer + ' ' + sgn(intMod) + ' Int' + (p.next === 1 ? ' ×4' : '') + '</span></div><div><small>Feats</small><b>' + featSlots + '</b><span>' + (p.feats ? 'level ' + p.next + (p.feats > 1 ? ' + human' : '') : '') + (bonusFeats ? (p.feats ? ' + ' : '') + 'class bonus' : '') + (featSlots ? '' : 'none this level') + '</span></div></div>' +
      (feats(A).concat(feats(Bc)).length ? '<div class="sub">New at this level</div><ul class="cond35">' + feats(A).concat(feats(Bc)).map((t) => '<li><b>' + esc(t) + '</b></li>').join('') + '</ul>' : '') + '</section>';
    if (p.abil) h += '<section><h3>' + icon('muscle-up') + ' Ability increase</h3><p class="hint">Every 4th level, add 1 to one ability score.</p><div class="chips">' + D.ABIL.map((a) => '<button type="button" class="chip' + (st.abil === a ? ' on' : '') + '" data-lu="abil" data-v="' + a + '">' + D.ABIL_ABBR[a] + ' ' + (V.stats[a] ? V.stats[a].perm : 10) + (st.abil === a ? ' → ' + ((V.stats[a] ? V.stats[a].perm : 10) + 1) : '') + '</button>').join('') + '</div></section>';
    h += '<section class="span2"><h3>' + icon('upgrade') + ' Feats <small>' + st.feats.length + ' of ' + featSlots + ' picked</small></h3>' + (st.pending ? '<div class="lu-story"><b>' + esc(st.pending.name) + '</b> needs ' + esc(st.pending.missing.join(', ')) + '. Did the story give it to you?<span class="grow"></span><button type="button" class="btn sm primary" data-lu="story-yes">Yes, story unlock</button><button type="button" class="btn sm ghost" data-lu="story-no">No</button></div>' : '') + '<input class="in" id="luQ" placeholder="Search feats…" value="' + esc(st.q || '') + '"><div class="lu-feats">' + featList(ch, V, st) + '</div><p class="hint">Locked feats show what you’re missing. You can still pick one: say it’s a story unlock and it’s added like any other feat.</p></section>';
    h += '<section class="span2"><h3>' + icon('skills') + ' Skills <small>' + spent(st) + ' of ' + sp + ' points</small></h3>' + skillList(ch, V, st, A, Bc) + '</section></div>';
    body.innerHTML = h;
    const q = body.querySelector('#luQ'); q.oninput = () => { st.q = q.value; body.querySelector('.lu-feats').innerHTML = featList(ch, window.App.V, st); };
  };
  const spent = (s) => Object.entries(s.ranks).reduce((t, [k, v]) => t + v * (D.isClassSkill(d, D.skillDefs(d).find((x) => x.key === k) || { key: k, name: k, label: k }) ? 1 : 2), 0);
  body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-lu]'); if (!b || b.tagName === 'SELECT') return;
    const k = b.dataset.lu, v = b.dataset.v;
    if (k === 'abil') st.abil = st.abil === v ? '' : v;
    if (k === 'feat') {
      const i = st.feats.indexOf(v);
      if (i >= 0) st.feats.splice(i, 1);
      else {
        const e2 = window.SRD.get('feats', v), s2 = window.Sheet35.featStatus(ch, window.App.V, e2);
        if (!s2.ok) { st.pending = { id: v, name: e2.name, missing: s2.missing }; draw(); return; }
        st.feats.push(v);
      }
    }
    if (k === 'story-yes' && st.pending) { st.story[st.pending.id] = true; st.feats.push(st.pending.id); st.pending = null; }
    if (k === 'story-no') st.pending = null;
    if (k === 'rk') { const cur = st.ranks[v] || 0; st.ranks[v] = Math.max(0, cur + Number(b.dataset.d)); if (!st.ranks[v]) delete st.ranks[v]; }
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
    const picked = st.feats.slice();
    UI.closeModal();
    setTimeout(() => document.dispatchEvent(new CustomEvent('pg:levelup', { detail: { to: p.next } })), 400);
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
      dd.levelLog = (dd.levelLog || []).concat([{ level: p.next, at: Date.now(), feats: picked, abil: st.abil }]);
      D.sync(c);
    });
    const needChoice = picked.filter((id) => (window.FX35.FEATS[id] && (window.FX35.FEATS[id]('') || {}).needsChoice));
    UI.toast({ text: 'Level ' + p.next + '!', kind: 'gold', icon: 'upgrade', sub: needChoice.length ? 'Set the weapon, skill or school for ' + needChoice.map((id) => window.SRD.get('feats', id).name).join(', ') + ' on the Sheet.' : 'Everything has been added up.' });
    if (window.Chibi && window.Chibi.react) try { window.Chibi.react('levelup'); } catch (e2) { /* fine */ }
  };
};
function featList(ch, V, st) {
  const q = String(st.q || '').toLowerCase();
  const have = new Set(ch.features.filter((f) => f.origin && f.origin.type === 'feat').map((f) => f.origin.id));
  const list = window.SRD.list('feats').filter((f) => (!q || f.name.toLowerCase().includes(q) || (f.types || []).join(' ').toLowerCase().includes(q)) && (!have.has(f.id) || window.FX35.FEATS[f.id] && (window.FX35.FEATS[f.id]('') || {}).multi));
  const scored = list.map((f) => ({ f, s: window.Sheet35.featStatus(ch, V, f) })).sort((a, b) => (st.feats.includes(b.f.id) - st.feats.includes(a.f.id)) || (b.s.ok - a.s.ok) || a.f.name.localeCompare(b.f.name)).slice(0, 160);
  return scored.map(({ f, s }) => '<button type="button" class="pk-i' + (s.ok ? '' : ' locked') + (st.feats.includes(f.id) ? ' on' : '') + '" data-lu="feat" data-v="' + esc(f.id) + '" data-tip="text:' + esc((f.benefit || f.text || '').slice(0, 300)) + '"><b>' + (s.ok ? '' : icon('padlock') + ' ') + esc(f.name) + (st.story[f.id] ? ' <span class="badge">story</span>' : '') + '</b><small>' + esc((f.types || []).join(', ')) + '</small>' + (s.ok ? (f.prereq ? '<small>Needs ' + esc(f.prereq) + ' ✓</small>' : '') : '<small class="miss">Needs ' + esc(s.missing.join(', ')) + '</small>') + '</button>').join('') || '<p class="hint">No feats match.</p>';
}
function skillList(ch, V, st, A, Bc) {
  const d = ch.d35, lv = D.calcClasses(d).level + 1, maxC = lv + 3, maxX = (lv + 3) / 2;
  const rows = D.skillDefs(d).filter((s) => s.key !== 'knowledge').map((s) => {
    const cs = D.isClassSkill(d, s) || [A, Bc].some((x) => x && (x.def.classSkills || []).some((n) => { const nm = String(n).toLowerCase(); return nm === String(s.label).toLowerCase() || (!s.sub && nm.startsWith(String(s.name).toLowerCase())) || (/knowledge \(all/.test(nm) && /^knowledge/i.test(s.name)); }));
    const r = num((d.skills[s.key] || {}).ranks), add = st.ranks[s.key] || 0, over = r + add > (cs ? maxC : maxX);
    return '<div class="lu-sk' + (cs ? ' cs' : '') + (over ? ' over' : '') + '"><span>' + esc(s.label) + (cs ? '' : ' <small>cross-class</small>') + '</span><b>' + (r + add) + '</b><button type="button" class="mini-btn" data-lu="rk" data-v="' + esc(s.key) + '" data-d="-1">−</button><button type="button" class="mini-btn" data-lu="rk" data-v="' + esc(s.key) + '" data-d="1">+</button></div>';
  });
  return '<p class="hint">Max ranks at level ' + lv + ': ' + maxC + ' (class skills) or ' + maxX + ' (cross-class, 2 points per rank). Going over is fine if your DM allows it.</p><div class="lu-skills">' + rows.join('') + '</div>';
}
})();
