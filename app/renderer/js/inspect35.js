/* inspect35.js — the Inspector (Baldur's Gate 3's "Examine"): right-click any number → "Keep it open (Inspector)",
   or "Keep open" in the "Why is it…?" popup. A side panel shows exactly how the number is made: the base parts,
   every bonus with its source and type, the ones that don't stack and why, and the situational ones that
   only count sometimes. The panel stays open, so right-click the next number to compare. Esc or × closes it. */
(() => {
  const esc = (s) => (window.UI && UI.esc ? UI.esc(s) : String(s == null ? '' : s));
  const sgn = (v) => (Number(v) >= 0 ? '+' : '−') + Math.abs(Number(v) || 0);
  const I = (window.Inspect35 = {});
  const BT = { untyped: 'untyped', dodge: 'dodge', morale: 'morale', luck: 'luck', insight: 'insight', sacred: 'sacred', profane: 'profane', enhancement: 'enhancement', deflection: 'deflection', armor: 'armor', shield: 'shield', natural: 'natural armor', size: 'size', competence: 'competence', circumstance: 'circumstance', resistance: 'resistance', racial: 'racial', alchemical: 'alchemical' };

  I.html = (id) => {
    const A = window.App, ch = A && A.ch, V = A && A.V; if (!ch || !V || !V.stats) return '';
    const st = (ch.stats || []).find((s) => s.id === id), sv = V.stats[id]; if (!st || !sv) return '';
    const score = st.display === 'score';
    const head = '<header class="insp-h"><div><small>Inspect</small><h3>' + esc(st.name) + '</h3></div><b class="insp-v">' + (score ? sv.value + (sv.mod != null ? ' <small>(' + sgn(sv.mod) + ')</small>' : '') : sgn(sv.value)) + '</b><button type="button" class="insp-x" data-insp-close aria-label="Close">×</button></header>';
    const terms = (sv.terms || []).filter((t) => t && (t.v || t.v === 0) && Number(t.v) !== 0);
    const parts = sv.parts || [];
    const on = parts.filter((p) => p.applied), off = parts.filter((p) => !p.applied && !p.sit), sit = parts.filter((p) => p.sit);
    const row = (l, v, sub, cls) => '<li class="' + (cls || '') + '"><span>' + esc(l) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><b>' + v + '</b></li>';
    let h = head;
    if (st.desc) h += '<p class="insp-d">' + esc(st.desc) + '</p>';
    if (terms.length) h += '<h4>Base</h4><ul class="insp-l">' + terms.map((t) => row(t.label || 'Base', sgn(t.v), t.hint || '')).join('') + '</ul>';
    if (on.length) h += '<h4>Bonuses that count</h4><ul class="insp-l">' + on.map((p) => row(p.src, p.op === 'set' ? '= ' + p.v : p.op === 'mul' ? '×' + p.v : sgn(p.v), [BT[p.bt] || p.bt, p.temp ? 'temporary' : '', p.note].filter(Boolean).join(' · '))).join('') + '</ul>';
    if (off.length) h += '<h4>Don’t count right now</h4><ul class="insp-l dim">' + off.map((p) => row(p.src, sgn(p.v), [BT[p.bt] || p.bt, p.why || 'doesn’t stack'].filter(Boolean).join(' · '), 'off')).join('') + '</ul><p class="insp-tip">Bonuses of the same type don’t stack in 3.5: only the biggest counts (dodge, untyped and circumstance from different sources do stack).</p>';
    if (sit.length) h += '<h4>Only sometimes</h4><ul class="insp-l dim">' + sit.map((p) => row(p.src, sgn(p.v), [p.note || 'situational', BT[p.bt] || p.bt].filter(Boolean).join(' · '), 'sit')).join('') + '</ul>';
    if (!terms.length && !parts.length) h += '<p class="muted">Nothing changes this number right now.</p>';
    h += '<div class="insp-foot"><button type="button" class="btn sm" data-s35="stat" data-v="' + esc(id) + '">' + (score ? 'Roll / edit' : 'Roll it') + '</button></div>';
    return h;
  };
  I.open = (id) => {
    const h = I.html(id); if (!h) return false;
    let p = document.getElementById('inspector');
    if (!p) { p = document.createElement('aside'); p.id = 'inspector'; p.setAttribute('aria-label', 'Inspector'); document.body.appendChild(p); }
    p.innerHTML = h; p.dataset.id = id; p.classList.add('open'); I.current = id; return true;
  };
  I.close = () => { const p = document.getElementById('inspector'); if (p) p.remove(); I.current = null; };

  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-insp-close]')) I.close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && I.current) { I.close(); e.stopImmediatePropagation(); } }, true);
  /* keep it in step with the sheet: after each render, refresh the open number */
  const hook = () => { if (!window.UI || !UI.render || UI.render.__insp) return; const old = UI.render; UI.render = function () { const r = old.apply(this, arguments); try { if (I.current) I.open(I.current); } catch (err) { /* */ } return r; }; UI.render.__insp = true; };
  hook(); setTimeout(hook, 0);
})();
