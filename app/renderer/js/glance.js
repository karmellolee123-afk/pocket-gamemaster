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
      const SBX = window.SheetBoxes, all = [...cache[p.route].querySelectorAll('section, ' + BOX)].filter((el) => (SBX ? SBX.isBox(el) : el.matches(BOX)));
      // stable key first; older pins saved with the full title still match
      const box = all.find((el) => SBX && SBX.keyOf(el) === p.key) || all.find((el) => { const hd = el.querySelector('h3, h2, h4'); return hd && slug(hd.textContent) === p.key; });
      if (!box) continue;
      box.classList.add('gl-pinned'); box.dataset.pinRoute = p.route; box.dataset.pinKey = p.key;
      box.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
      out += box.outerHTML;
    }
    return out;
  };
  window.Glance = { pinned, viewHtml, slug };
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
      ch.pools.filter((p) => p !== hp && p.hud !== false && V.pools[p.id] && V.pools[p.id].max > 0).slice(0, 4).map((p) => bar(p.abbr || p.name, V.pools[p.id].cur, V.pools[p.id].max, 'pool', p.color)).join('') + '</div>' +
      '<div class="gl-pills">' + [['AC', v('ac')], ['Touch', v('touch')], ['Flat', v('ff')], ['Fort', v('fort'), 1], ['Ref', v('ref'), 1], ['Will', v('will'), 1], ['Init', v('init'), 1], ['Speed', v('land') != null ? v('land') + ' ft' : null], ['BAB', v('bab'), 1], ['Grapple', v('grapple'), 1]]
        .filter(([, x]) => x != null).map(([k, x, s]) => '<span class="gl-pill"><small>' + k + '</small><b>' + (s && typeof x === 'number' ? sgn(x) : x) + '</b></span>').join('') + '</div></section>';
    // ready to use
    // usable first; the rest greyed out with the reason (not enough RP, needs Bankai, cooldown…)
    const why = (a) => { const fv = a.fid && V.feats ? V.feats[a.fid] : null; return fv && fv.ok === false && fv.why && fv.why !== 'Click to end' ? fv.why : ''; };
    const atks = (ch.attacks || []).filter((a) => V.attacks[a.id]).map((a) => ({ a, w: why(a) })).sort((x, y) => (x.w ? 1 : 0) - (y.w ? 1 : 0)).slice(0, 10);
    const ready = '<section class="s35-card gl-box gl-col gl-ready"><h3>Ready to use</h3>' + (atks.length ? atks.map(({ a, w }) => { const av = V.attacks[a.id]; return '<button type="button" class="gl-atk' + (w ? ' off' : '') + '" data-gl-atk="' + esc(a.id) + '" title="' + esc(w ? 'Can’t use right now: ' + w : 'Click to roll · right-click to see where the numbers come from') + '"><span class="gl-ic">' + UI.icon(a.icon || 'broadsword') + '</span><span class="gl-atk-b"><b>' + esc(a.name) + '</b><small>' + (w ? '<em>' + esc(w) + '</em>' : esc((av.hits || []).map(sgn).join(' / ')) + ' · ' + esc(av.text || '')) + '</small></span></button>'; }).join('') : '<p class="gl-none">No attacks yet.</p>') + '</section>';
    // right now
    const fx = ch.features.filter((f) => f.on && f.kind !== 'condition' && f.mode === 'toggle');
    const cond = ch.features.filter((f) => f.on && f.kind === 'condition');
    const now = '<section class="s35-card gl-box gl-col"><h3>Right now</h3>' +
      (fx.length ? fx.map((f) => '<div class="gl-fx"><span class="gl-ic">' + UI.icon(f.icon || 'magic-swirl') + '</span><b>' + esc(f.name) + '</b>' + (typeof f.left === 'number' ? '<small>' + esc(E.fmtRounds ? E.fmtRounds(f.left) : f.left + ' rd') + '</small>' : '') + '</div>').join('') : '<p class="gl-none">Nothing active.</p>') +
      (cond.length ? '<div class="gl-conds">' + cond.map((f) => '<span>' + esc(f.name) + '</span>').join('') + '</div>' : '') +
      // sliders for abilities with a chosen amount, like Power Attack
      (() => { const op = UI.Layout && UI.Layout.panels && UI.Layout.panels.options; try { return op && op.show(ch, V) ? '<div class="gl-params">' + op.render(ch, V) + '</div>' : ''; } catch (e) { return ''; } })() + '</section>';
    const FF = window.Foundry || {};
    let map = window.MapList ? window.MapList.html() : '';
    if (!map && FF.connected) map = '<section class="s35-card ml-card" data-ip="map"><h3>' + UI.icon('crossed-swords') + 'On the map / Select targets</h3><p class="hint">' + (FF.moduleAtLeast && FF.moduleAtLeast('1.7.0') ? 'Waiting for the scene. Open the combat scene in Foundry and the creatures on it appear here.' : 'Your DM’s Foundry module is older; ask them to update it to see who’s on the map here.') + '</p></section>';
    h += ready + now + map + pinned(ch, V) + '</div>';
    h += '<p class="gl-hint"><kbd>Esc</kbd> opens the full menu: Sheet, abilities, gear, journal and settings.</p></div>';
    return h;
  };
  // right-click: where every number comes from
  document.addEventListener('contextmenu', (e) => { const b = e.target.closest && e.target.closest('[data-gl-atk]'); if (!b || !UI.attackPreview) return; e.preventDefault(); UI.attackPreview(b.dataset.glAtk); });
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-gl-atk]'); if (!b) return;
    e.preventDefault(); const ch = App().ch; if (!ch) return;
    if (ch.d35 && window.Dice) window.Dice.attack(ch, App().V, b.dataset.glAtk); else if (UI.rollCard) UI.rollCard(b.dataset.glAtk, b);
  });
})();
