/* At a glance: the home screen. Only what you need mid-game, read-only and quick:
   who you are, HP and pools, the core numbers, what you can roll, what's on you now, and who's on the map.
   Everything else lives in the dark menu (Esc). */
(() => {
  const UI = window.UI, App = () => window.App, E = window.Engine;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sgn = (n) => (n >= 0 ? '+' : '') + n;
  const bar = (name, cur, max, cls, color) => {
    const pct = max > 0 ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
    return '<div class="gl-bar ' + (cls || '') + '"><span class="gl-bar-n">' + esc(name) + '</span><div class="gl-bar-t"><i style="width:' + pct + '%' + (color ? ';background:' + esc(color) : '') + '"></i></div><b>' + cur + ' / ' + max + '</b></div>';
  };
  const slug = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const BOX = 'section.s35-card, section.panel, section.set-card, section.rpg-panel, section.b-sheet, section.b-inv';
  // render another page off-screen and lift out the pinned box, so it stays live and up to date
  const viewHtml = (ch, V, route) => {
    const [tab, sub] = String(route).split(':'); const st = UI.state, keep = { tab: st.tab, s35: st.s35, bodyView: st.bodyView };
    try { st.tab = tab; if (tab === 'sheet') st.s35 = sub || 'overview'; if (tab === 'body') st.bodyView = sub || 'gear'; const fn = UI.views && UI.views[tab]; return fn ? fn(ch, V) : ''; }
    catch (e) { return ''; } finally { Object.assign(st, keep); }
  };
  const pinned = (ch, V) => {
    const pins = Array.isArray(ch.homePins) ? ch.homePins : []; if (!pins.length) return '';
    const cache = {}; let out = '';
    for (const p of pins) {
      if (!(p.route in cache)) { const t = document.createElement('template'); t.innerHTML = viewHtml(ch, V, p.route); cache[p.route] = t.content; }
      const box = [...cache[p.route].querySelectorAll(BOX)].find((el) => { const hd = el.querySelector('h3, h2, h4'); return hd && slug(hd.textContent) === p.key; });
      if (!box) continue;
      box.classList.add('gl-pinned'); box.dataset.pinRoute = p.route; box.dataset.pinKey = p.key;
      box.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
      out += box.outerHTML;
    }
    return out;
  };
  window.Glance = { pinned, viewHtml, slug };
  const QUICK = ['prone', 'flat-footed', 'grappling', 'stunned', 'blinded', 'shaken', 'entangled', 'invisible'];
  const JUMP = [['sheet:overview', 'Sheet', 'scroll-unfurled'], ['sheet:skills', 'Skills', 'juggler'], ['sheet:feats', 'Abilities', 'spell-book'], ['sheet:spells', 'Spells', 'magic-swirl'], ['body:gear', 'Equipped', 'checked-shield'], ['body:bag', 'Inventory', 'swap-bag'], ['notes', 'Notes', 'quill-ink']];
  UI.views = UI.views || {};
  UI.views.glance = (ch, V) => {
    const st = V.stats || {}, v = (k) => (st[k] ? st[k].value : null), d = ch.d35;
    const port = E.activePortrait(ch) || {};
    const hp = E.healthPool(ch), hv = hp ? V.pools[hp.id] : null;
    const cls = d ? d.classes.map((c) => c.name + ' ' + c.level).join(' / ') : '';
    let h = '<div class="gl"><div class="gl-grid">';
    // hero strip
    h += '<section class="s35-card gl-box gl-hero span2"><h3 class="gl-hero-h">Character</h3><div class="gl-port"' + (port.src ? ' style="background-image:' + UI.cssUrl(port.src) + '"' : '') + '>' + (port.src ? '' : esc((ch.name || '?').charAt(0))) + '</div>' +
      '<div class="gl-who"><h1>' + esc(ch.name || 'Your hero') + '</h1><p>' + esc([d && d.race && d.race.name, cls].filter(Boolean).join(' · ')) + '</p>' +
      (hv ? bar('HP', hv.cur, hv.max, 'hp' + (hv.max && hv.cur / hv.max <= 0.25 ? ' low' : '')) + (hv.temp ? '<small class="gl-temp">+' + hv.temp + ' temp</small>' : '') : '') +
      ch.pools.filter((p) => p !== hp && p.kind !== 'slots' && p.hud !== false && V.pools[p.id] && V.pools[p.id].max > 0).slice(0, 4).map((p) => bar(p.abbr || p.name, V.pools[p.id].cur, V.pools[p.id].max, 'pool', p.color)).join('') + '</div>' +
      '<div class="gl-pills">' + [['AC', v('ac')], ['Touch', v('touch')], ['Flat', v('ff')], ['Fort', v('fort'), 1], ['Ref', v('ref'), 1], ['Will', v('will'), 1], ['Init', v('init'), 1], ['Speed', v('land') != null ? v('land') + ' ft' : null], ['BAB', v('bab'), 1], ['Grapple', v('grapple'), 1]]
        .filter(([, x]) => x != null).map(([k, x, s]) => '<span class="gl-pill"><small>' + k + '</small><b>' + (s && typeof x === 'number' ? sgn(x) : x) + '</b></span>').join('') + '</div></section>';
    // ready to use
    // usable first; the rest greyed out with the reason (not enough RP, needs Bankai, cooldown…)
    const why = (a) => { const fv = a.fid && V.feats ? V.feats[a.fid] : null; return fv && fv.ok === false && fv.why && fv.why !== 'Click to end' ? fv.why : ''; };
    const atks = (ch.attacks || []).filter((a) => V.attacks[a.id]).map((a) => ({ a, w: why(a) })).sort((x, y) => (x.w ? 1 : 0) - (y.w ? 1 : 0)).slice(0, 10);
    const ready = '<section class="s35-card gl-box gl-col gl-ready"><h3>Ready to use</h3>' + (atks.length ? atks.map(({ a, w }) => { const av = V.attacks[a.id]; return '<button type="button" class="gl-atk' + (w ? ' off' : '') + '" data-gl-atk="' + esc(a.id) + '" title="' + esc(w ? 'Can’t use right now: ' + w : 'Click to roll') + '"><span class="gl-ic">' + UI.icon(a.icon || 'broadsword') + '</span><span class="gl-atk-b"><b>' + esc(a.name) + '</b><small>' + (w ? '<em>' + esc(w) + '</em>' : esc((av.hits || []).map(sgn).join(' / ')) + ' · ' + esc(av.text || '')) + '</small></span></button>'; }).join('') : '<p class="gl-none">No attacks yet.</p>') + '</section>';
    // right now
    const fx = ch.features.filter((f) => f.on && f.kind !== 'condition' && f.mode === 'toggle');
    // conditions with a quick button below show there (lit up), so they aren't listed twice
    const cond = ch.features.filter((f) => f.on && f.kind === 'condition' && !(d && QUICK.includes(String(f.id).replace(/^sys_cond_/, ''))));
    const now = '<section class="s35-card gl-box gl-col"><h3>Right now</h3>' +
      (fx.length ? fx.map((f) => '<div class="gl-fx"><span class="gl-ic">' + UI.icon(f.icon || 'magic-swirl') + '</span><b>' + esc(f.name) + '</b>' + (typeof f.left === 'number' ? '<small>' + esc(E.fmtRounds ? E.fmtRounds(f.left) : f.left + ' rd') + '</small>' : '') + '</div>').join('') : (cond.length || ch.features.some((f) => f.on && f.kind === 'condition') ? '' : '<p class="gl-none">Nothing active.</p>')) +
      (cond.length ? '<div class="gl-conds">' + cond.map((f) => '<span>' + esc(f.name) + '</span>').join('') + '</div>' : '') +
      // the conditions that come up most in a fight, one click on or off (the full list is on the Sheet)
      (d ? '<div class="gl-qcond" aria-label="Quick conditions">' + QUICK.map((id) => { const f = ch.features.find((x) => x.id === 'sys_cond_' + id); return f ? '<button type="button" class="gl-qc' + (f.on ? ' on' : '') + '" data-gl-cond="' + id + '" aria-pressed="' + !!f.on + '" title="' + esc(f.desc || f.name) + '">' + esc(f.name) + '</button>' : ''; }).join('') + '</div>' : '') + '</section>';
    const map = window.MapList ? window.MapList.html() : '';
    const TN = window.Turns35, turns = TN && d ? TN.turnBox(ch) : '', more = TN && d ? TN.usesBox(ch, V) + TN.checksBox(ch, V) : '';
    h += turns + ready + now + more + map + (window.Condition32?.sheet(ch)||'')+(window.Foundry?.bindingHtml34?.(ch)||'') +
      (ch.d35?'<section class="s35-card gl-box"><h3>Combat tools</h3><div class="chips"><button type="button" class="btn sm" data-ws="combat-tools">Combat &amp; rules tools</button><button type="button" class="btn sm" data-tools34="target">Select targets</button><button type="button" class="btn sm" data-a="reset-combat">Reset combat</button><button type="button" class="btn sm" data-tools34="log">Combat log</button></div></section>':'')+pinned(ch,V)+'</div>';
    // straight to the pages you need mid-session, without going through the menu (Esc still opens all of it)
    h += '<nav class="gl-jump" aria-label="Go to">' + JUMP.filter(([r]) => d || !/^sheet:(skills|feats|spells)$/.test(r)).map(([r, t, ic]) => '<button type="button" data-rpg-route="' + r + '">' + UI.icon(ic) + '<span>' + t + '</span></button>').join('') + '<span class="gl-jump-esc"><kbd>Esc</kbd> everything else</span></nav></div>';
    return h;
  };
  document.addEventListener('click', (e) => {
    const t=e.target.closest?.('[data-tools34]');
    if(t){if(t.getAttribute('data-tools34')==='target'){if(window.Foundry?.connected)window.MapList?.openTargetPicker?.();else window.Extras35?.target?.();}else if(t.getAttribute('data-tools34')==='log'){const ch=App().ch;if(!ch)return;const m=UI.modal({title:'Combat log',body:UI.Layout.panels.log.render(ch,App().V),footer:'<button class="btn sm danger" id="logClear34">Clear log</button><button class="btn primary" data-close>Done</button>'});m.querySelector('#logClear34').onclick=async()=>{UI.closeModal();if(await UI.confirm('Clear combat log?','Remove only the current character log entries.','Clear',true)&&App().ch?.id===ch.id)App().edit(c=>{c.log=[];});};}return;}
    const qc = e.target.closest && e.target.closest('[data-gl-cond]');
    if (qc) { const id = 'sys_cond_' + qc.dataset.glCond, A = App(), f = A.ch && A.ch.features.find((x) => x.id === id); if (!f) return;
      A.act((f.on ? 'Removed ' : '') + f.name, (ev, c) => { if (f.on) E.deactivate(c, id, ev, 'removed'); else E.activate(c, id, ev, { force: true, free: true }); }); return; }
    const b = e.target.closest && e.target.closest('[data-gl-atk]'); if (!b) return;
    e.preventDefault(); const ch = App().ch; if (!ch) return;
    if (ch.d35 && window.Dice) window.Dice.attack(ch, App().V, b.dataset.glAtk); else if (UI.rollCard) UI.rollCard(b.dataset.glAtk, b);
  });
})();
