/* target35.js — what you're attacking in Foundry, always on screen (Baldur's Gate 3 style).
   Target a token in Foundry (T, or the target picker here) and a card appears at the bottom centre, just above the hotbar
   (the top would cover the menu tabs and the first row of boxes):
   the token's picture and name, how hurt it looks and its conditions (only what the DM's Link settings allow),
   exact HP and AC for the DM only, a count when several tokens are targeted, and × to drop the target
   (in Foundry too). Clicking the card opens "What can I do to this target?".
   Uses what the Link module already sends (the target message + the map's token pictures): no module change. */
(() => {
  const F = () => window.Foundry || {};
  const esc = (s) => (window.UI && UI.esc ? UI.esc(s) : String(s == null ? '' : s));
  const T = (window.Target35 = {});

  /* everything the card needs, from the latest Foundry messages */
  T.state = () => {
    const f = F(); if (!f.connected || !f.target) return null;
    const ids = Array.isArray(f.targetIds) ? f.targetIds : [];
    const toks = f.map && Array.isArray(f.map.tokens) ? f.map.tokens : [];
    const first = toks.find((t) => t.id === (f.target.tokenId || ids[0])) || toks.find((t) => t.name === f.target.name) || null;
    const statuses = (f.target.statuses && f.target.statuses.length ? f.target.statuses : (f.map && f.map.gm && first ? first.statuses : [])) || [];
    return {
      name: f.target.name, img: first && first.img ? (f.pic ? f.pic(first.img) : first.img) : '', count: Math.max(1, ids.length),
      health: f.target.health || '', statuses: statuses.slice(0, 6), elevation: Number(f.target.elevation) || 0,
      gm: !!(f.map && f.map.gm), hp: first ? first.hp : null, max: first ? first.max : null, ac: first ? first.ac : null,
      foe: first ? first.disposition === -1 : false, pc: first ? !!first.pc : false, tokenId: f.target.tokenId || ids[0] || null,
    };
  };

  const nice = (s) => String(s).replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  T.html = (s) => {
    if (!s) return '';
    const initial = (s.name || '?').trim().charAt(0).toUpperCase();
    const pic = '<span class="tgc-pic">' + (/^(https?:|data:)/.test(s.img) ? '<img alt="" src="' + esc(s.img) + '" data-ml-initial="' + esc(initial) + '">' : esc(initial)) + '</span>';
    const facts = [];
    if (s.gm && s.hp != null) facts.push('<span class="tgc-hp">HP ' + s.hp + (s.max != null ? '/' + s.max : '') + '</span>');
    if (s.gm && s.ac != null) facts.push('<span class="tgc-ac">AC ' + s.ac + '</span>');
    if (!s.gm && s.health) facts.push('<span class="tgc-health">' + esc(s.health) + '</span>');
    if (s.elevation > 0) facts.push('<span>flying ' + s.elevation + ' ft</span>');
    const conds = s.statuses.map((c) => '<span class="tgc-cond">' + esc(nice(c)) + '</span>').join('');
    return '<div class="tgc' + (s.foe ? ' foe' : s.pc ? ' ally' : '') + '" role="button" tabindex="0" data-tgc-open title="What can I do to this target? (' + (window.Keys35 ? Keys35.label('target') : 'T') + ')">' +
      pic + '<span class="tgc-body"><span class="tgc-top"><small>Target</small><b>' + esc(s.name) + '</b>' + (s.count > 1 ? '<span class="tgc-more">+' + (s.count - 1) + ' more</span>' : '') + '</span>' +
      (facts.length || conds ? '<span class="tgc-facts">' + facts.join('') + conds + '</span>' : '') + '</span>' +
      '<button type="button" class="tgc-x" data-tgc-clear aria-label="Drop target" title="Drop target (in Foundry too)">×</button></div>';
  };

  let last = '';
  T.paint = () => {
    const s = T.state(); const sig = s ? JSON.stringify(s) : '';
    let el = document.getElementById('targetCard');
    if (sig === last && (el || !s)) return; last = sig;
    if (!s) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement('div'); el.id = 'targetCard'; el.setAttribute('aria-live', 'polite');
      const app = document.getElementById('app') || document.body; app.appendChild(el);
    }
    el.innerHTML = T.html(s);
    T.place();
  };
  /* sit just above the dock, whatever HUD size the player picked */
  T.place = () => {
    const el = document.getElementById('targetCard'); if (!el) return;
    const dock = document.getElementById('dock'); const r = dock && dock.getBoundingClientRect();
    const gap = r && r.height && r.top > 80 ? Math.max(8, window.innerHeight - r.top + 8) : 96;
    el.style.bottom = gap + 'px';
  };
  window.addEventListener('resize', () => T.place());

  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('[data-tgc-clear]')) {
      e.preventDefault(); e.stopPropagation();
      const f = F(); if (f.send) f.send({ type: 'target-token', tokenId: null, sceneId: (f.map && f.map.sceneId) || f.targetScene || '' });
      return;
    }
    if (e.target.closest && e.target.closest('[data-tgc-open]') && window.Extras35 && window.Extras35.target) window.Extras35.target();
  });
  document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-tgc-open]')) { e.preventDefault(); e.target.click(); } });

  /* Foundry messages arrive outside renders, so check twice a second (cheap: compares one string) */
  setInterval(() => { try { T.paint(); T.place(); } catch (err) { /* never break the app */ } }, 500);
})();
