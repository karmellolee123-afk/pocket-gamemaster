/* Before → after: hover a toggle or stance (on the quick bar, or its Turn on button on the Abilities page)
   and see exactly what changes: to-hit and damage for your attacks, AC, saves, initiative, speed.
   Worked out by the rules engine on a throwaway copy of the character, so nothing is spent or changed. */
(function () {
'use strict';
const PV = (window.Preview35 = {});
const App = () => window.App, UI = window.UI, E = window.Engine, esc = UI.esc;
const num = (x) => Number(x) || 0;
const sgn = (n) => (n >= 0 ? '+' : '−') + Math.abs(n);
const STATS = [['ac', 'AC', 0], ['touch', 'Touch AC', 0], ['ff', 'Flat-footed AC', 0], ['fort', 'Fortitude', 1], ['ref', 'Reflex', 1], ['will', 'Will', 1], ['init', 'Initiative', 1], ['land', 'Speed', 0, ' ft'], ['grapple', 'Grapple', 1]];

const dmgText = (av) => { if (!av) return ''; const d = (av.dice || []).filter((x) => x.n).map((x) => x.n + 'd' + x.s).join('+'); const f = num(av.flat); return (d || '0') + (f ? (f > 0 ? '+' : '−') + Math.abs(f) : ''); };
const hitsText = (av) => (av && av.hits ? av.hits.map(sgn).join('/') : '');

let cache = { key: '', rows: null };
PV.diff = (fid, n) => {
  const a = App(), ch = a.ch, V0 = a.V; if (!ch) return null;
  const f = ch.features.find((x) => x.id === fid); if (!f) return null;
  const amount = n != null ? num(n) : null;
  const key = ch.id + ':' + fid + ':' + (f.on ? 1 : 0) + ':' + amount + ':' + (ch.touched || '') + ':' + JSON.stringify(V0.stats.ac ? V0.stats.ac.value : 0) + ':' + ch.features.filter((x) => x.on).length;
  if (cache.key === key) return cache.rows;
  let V1;
  try {
    const clone = JSON.parse(JSON.stringify(ch)), g = clone.features.find((x) => x.id === fid);
    if (g.on) { g.on = false; } else {
      g.on = true; g.left = g.left || 10;
      if (g.param) { let d = amount; if (d == null) d = num(g.n); if (!d) { try { d = Math.round(E.evalIn(V0, g.param.def || '1', { n: 0 })); } catch (e) { d = 1; } } g.n = d || 1; }
    }
    V1 = E.compute(clone);
  } catch (e) { return null; }
  const rows = [];
  for (const [id, label, signed, unit] of STATS) {
    const x = V0.stats[id], y = V1.stats[id]; if (!x || !y || x.value === y.value) continue;
    rows.push({ label, a: signed ? sgn(x.value) : x.value + (unit || ''), b: signed ? sgn(y.value) : y.value + (unit || ''), up: y.value > x.value === (id !== 'nothing') });
  }
  const bar = (ch.hotbar || []).filter((s) => s && s.k === 'a').map((s) => s.id);
  const atkIds = [...new Set(bar.concat(ch.attacks.map((x) => x.id)))].slice(0, 4);
  for (const id of atkIds) {
    const at = ch.attacks.find((x) => x.id === id), x = V0.attacks[id], y = V1.attacks[id]; if (!at || !x || !y) continue;
    const h0 = hitsText(x), h1 = hitsText(y), d0 = dmgText(x), d1 = dmgText(y);
    if (h0 !== h1) rows.push({ label: at.name + ' to hit', a: h0, b: h1, up: num((y.hits || [])[0]) > num((x.hits || [])[0]) });
    if (d0 !== d1) rows.push({ label: at.name + ' damage', a: d0, b: d1, up: num(y.flat) + (y.dice || []).length > num(x.flat) + (x.dice || []).length });
  }
  cache = { key, rows };
  return rows;
};
PV.html = (fid, n) => {
  const ch = App().ch, f = ch && ch.features.find((x) => x.id === fid); if (!f) return '';
  const rows = PV.diff(fid, n);
  if (!rows) return '';
  const head = (f.on ? 'Turning off ' : 'Turning on ') + esc(f.name) + (f.param && !f.on ? ' (' + esc(f.param.label || 'amount') + ' ' + (n != null ? num(n) : num(f.n) || '') + ')' : '');
  if (!rows.length) return '<div class="pv-h">' + head + '</div><div class="pv-none">Changes none of your main numbers. (It may matter only in certain situations.)</div>';
  return '<div class="pv-h">' + head + '</div><table class="pv-t">' + rows.map((r) => '<tr><td>' + esc(r.label) + '</td><td class="pv-a">' + esc(r.a) + '</td><td class="pv-arrow">→</td><td class="pv-b ' + (r.up ? 'up' : 'down') + '">' + esc(r.b) + '</td></tr>').join('') + '</table>';
};

/* the floating card */
let tip = null, tmr = null, cur = null;
const hide = () => { clearTimeout(tmr); cur = null; if (tip) tip.hidden = true; };
const show = (el, fid, n) => {
  const h = PV.html(fid, n); if (!h) return hide();
  if (!tip) { tip = document.createElement('div'); tip.id = 'pvTip'; tip.className = 'pv-tip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); }
  tip.innerHTML = h; tip.hidden = false;
  const r = el.getBoundingClientRect(), w = tip.offsetWidth, ht = tip.offsetHeight;
  let x = r.left + r.width / 2 - w / 2; x = Math.max(8, Math.min(window.innerWidth - w - 8, x));
  let y = r.top - ht - 10; if (y < 8) y = r.bottom + 10;
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
};
const targetOf = (t) => {
  if (!t || !t.closest) return null;
  const ch = App() && App().ch; if (!ch) return null;
  const st = t.closest('[data-ux-stance-id]'); if (st) { const box = st.parentElement && st.parentElement.querySelector('.st-n'); return { el: st, fid: st.dataset.uxStanceId, n: box ? box.value : null }; }
  const go = t.closest('.ab2-go[data-a="use"]'); if (go) { const f = ch.features.find((x) => x.id === go.dataset.id); if (f && f.mode === 'toggle') return { el: go, fid: f.id }; }
  return null;
};
document.addEventListener('mouseover', (e) => {
  const tg = targetOf(e.target);
  if (!tg) { if (cur && !(e.target.closest && e.target.closest('#pvTip'))) hide(); return; }
  if (cur && cur.el === tg.el) return;
  hide(); cur = tg;
  tmr = setTimeout(() => { if (cur === tg && document.body.contains(tg.el)) show(tg.el, tg.fid, tg.n); }, 380);
});
document.addEventListener('mousedown', hide, true);
document.addEventListener('input', (e) => { if (e.target.classList && e.target.classList.contains('st-n') && cur) { cur.n = e.target.value; show(cur.el, cur.fid, cur.n); } });
document.addEventListener('scroll', hide, true);
/* anything with an ability tooltip (quick bar slots, sheet lists): the tooltip gets the before → after too */
const hookTT = () => {
  const TT = UI.TT; if (!TT || !TT.feat || TT.feat.__pv) return !!TT;
  const old = TT.feat;
  TT.feat = function (ch, V, id) {
    const h = old.apply(this, arguments);
    try { const f = ch.features.find((x) => x.id === id); if (h && f && f.mode === 'toggle') { const p = PV.html(id); if (p) return h + '<div class="pv-in">' + p + '</div>'; } } catch (e) { /* */ }
    return h;
  };
  TT.feat.__pv = true; return true;
};
if (!hookTT()) setTimeout(hookTT, 0);
})();
