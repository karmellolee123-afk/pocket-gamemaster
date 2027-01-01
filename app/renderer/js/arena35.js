/* Arena Clash: a real fighting-game HUD over the field, drawn for Pocket Gamemaster.
   - Top-left: your portrait, name and a long slanted health bar (green when full, yellow once hurt, blue for
     temporary HP, a red trail that drains after a hit) with your party's two mini bars under it.
   - Top-centre: the round in a medallion (∞ outside a fight).
   - Top-right: your target, mirrored, with its health when Foundry shares it.
   - Energy gauges: each resource bar in the quick bar becomes a segmented gauge with a big stock number.
   - Inspiration shows as glowing star orbs at the bottom centre (up to 7).
   - Using an ability that costs a resource plays a super move cut-in with its name.
   - Attack rolls in the same round count up as HITS with the damage total. */
(function () {
'use strict';
const App = () => window.App, UI = window.UI, E = window.Engine, esc = (s) => UI.esc(String(s == null ? '' : s));
const num = (x) => Number(x) || 0;
const on = () => { const a = App(); return !!(a && a.ch && a.ch.theme && a.ch.theme.skin === 'arena'); };
const AR = (window.Arena35 = {});
let trail = { id: null, pct: 100, t: 0 };

const HEALTH_WORD = { healthy: 100, unhurt: 100, fine: 100, injured: 70, hurt: 70, wounded: 60, bloodied: 45, critical: 15, dying: 5, dead: 0, defeated: 0 };
const initial = (n) => esc(String(n || '?').trim().charAt(0).toUpperCase());
const pic = (src, name) => src ? '<img src="' + esc(src) + '" alt="">' : '<b>' + initial(name) + '</b>';

AR.side = (o, mirror) => {
  const pct = Math.max(0, Math.min(100, o.max > 0 ? (o.cur / o.max) * 100 : (o.pct != null ? o.pct : 100)));
  const temp = o.max > 0 ? Math.min(100 - pct, (num(o.temp) / o.max) * 100) : 0;
  const full = pct >= 99.5;
  const mates = (o.mates || []).slice(0, 2).map((m) => {
    const mp = m.max > 0 ? Math.max(0, Math.min(100, (m.cur / m.max) * 100)) : 100;
    return '<span class="ah-mate" title="' + esc(m.name) + '"><i class="ah-mpic">' + pic(m.img, m.name) + '</i><i class="ah-mbar"><i style="width:' + mp.toFixed(1) + '%"></i></i></span>';
  }).join('');
  return '<div class="ah-side' + (mirror ? ' mirror' : '') + '">' +
    '<div class="ah-pic">' + pic(o.img, o.name) + '</div>' +
    '<div class="ah-main"><div class="ah-name">' + esc(o.name) + (o.tag ? '<small>' + esc(o.tag) + '</small>' : '') + '</div>' +
    '<div class="ah-bar"><i class="ah-trail" style="width:' + (o.trail != null ? o.trail : pct).toFixed(1) + '%"></i><i class="ah-fill' + (full ? ' full' : '') + '" style="width:' + pct.toFixed(1) + '%"></i>' + (temp > 0 ? '<i class="ah-temp" style="left:' + pct.toFixed(1) + '%;width:' + temp.toFixed(1) + '%"></i>' : '') + '</div>' +
    '<div class="ah-sub"><span class="ah-num">' + esc(o.label) + '</span>' + mates + '</div></div></div>';
};
AR.hud = () => {
  const a = App(), ch = a.ch, V = a.V, hp = E.healthPool(ch), hv = hp && V.pools[hp.id];
  const cur = hv ? num(hv.cur) : 0, max = hv ? num(hv.max) : 0, pct = max > 0 ? (cur / max) * 100 : 100;
  if (trail.id !== ch.id) trail = { id: ch.id, pct, t: 0 };
  if (pct > trail.pct) trail.pct = pct;
  const shownTrail = trail.pct;
  if (pct < trail.pct && !trail.t) trail.t = setTimeout(() => { trail.pct = pct; trail.t = 0; const el = document.querySelector('#arenaHud .ah-side:not(.mirror) .ah-trail'); if (el) el.style.width = pct.toFixed(1) + '%'; }, 650);
  const F = window.Foundry, party = (F && F.connected && Array.isArray(F.party) ? F.party : []).filter((m) => m && m.name && m.name !== ch.name);
  const me = AR.side({ name: ch.name, img: (E.activePortrait && (E.activePortrait(ch) || {}).src) || '', cur, max, temp: hv && hv.temp, trail: shownTrail, label: cur + ' / ' + max + (hv && num(hv.temp) ? '  +' + num(hv.temp) : ''), tag: ch.subtitle || '', mates: party.map((m) => ({ name: m.name, img: m.img || '', cur: num(m.hp), max: num(m.maxHp || m.max) })) });
  const T = window.Target35 && window.Target35.state ? window.Target35.state() : null;
  let foe = '';
  if (T) {
    const known = T.hp != null && T.max;
    const word = String(T.health || '').toLowerCase().split(/\s+/)[0];
    foe = AR.side({ name: T.name + (T.count > 1 ? ' ×' + T.count : ''), img: T.img, cur: known ? num(T.hp) : 0, max: known ? num(T.max) : 0, pct: known ? null : (HEALTH_WORD[word] != null ? HEALTH_WORD[word] : 100), label: known ? T.hp + ' / ' + T.max : (T.health || 'Target'), tag: T.ac ? 'AC ' + T.ac : '' }, true);
  } else foe = '<div class="ah-side mirror ah-empty"><div class="ah-main"><div class="ah-name">NO TARGET</div><div class="ah-bar"><i class="ah-fill" style="width:0"></i></div><div class="ah-sub"><span class="ah-num">Pick a token in Foundry</span></div></div></div>';
  const fight = !!(ch.combat && ch.combat.inCombat), round = ch.combat && ch.combat.round;
  const mid = '<div class="ah-timer' + (fight ? ' live' : '') + '"><small>' + (fight ? 'ROUND' : 'READY') + '</small><b>' + (fight ? num(round) || 1 : '∞') + '</b></div>';
  const insp = Math.min(7, num(ch.inspiration));
  const orbs = '<div class="ah-orbs" title="Inspiration ' + num(ch.inspiration) + '">' + [0, 1, 2, 3, 4, 5, 6].map((i) => '<i class="' + (i < insp ? 'on' : '') + '"><b>' + (i + 1) + '</b></i>').join('') + '</div>';
  return me + mid + foe + orbs;
};
AR.paint = () => {
  const board = document.getElementById('board'); let el = document.getElementById('arenaHud');
  if (!on() || !board || !App().ch) { if (el) el.remove(); document.body.classList.remove('arena-on'); return; }
  document.body.classList.add('arena-on');
  if (!el) { el = document.createElement('div'); el.id = 'arenaHud'; }
  if (el.parentNode !== board) board.prepend(el);
  const h = AR.hud(); if (el.__h !== h) { el.innerHTML = h; el.__h = h; }
  AR.gauges();
};
/* resource bars in the quick bar become energy gauges with a stock number */
AR.gauges = () => {
  const a = App(), ch = a.ch, V = a.V, dock = document.getElementById('dock'); if (!dock) return;
  const hp = E.healthPool(ch);
  dock.querySelectorAll('.pool').forEach((el) => {
    const lbl = el.querySelector('.lbl'); if (!lbl) return;
    const t = lbl.textContent.trim().toLowerCase();
    const p = ch.pools.find((x) => x !== hp && (String(x.abbr || '').toLowerCase() === t || String(x.name || '').toLowerCase() === t || t.startsWith(String(x.name || '').toLowerCase())));
    let em = el.querySelector('.ki-emb');
    if (!p || !V.pools[p.id]) { if (em) em.remove(); return; }
    const pv = V.pools[p.id];
    if (!em) { em = document.createElement('span'); em.className = 'ki-emb'; el.prepend(em); }
    const segs = Math.max(1, Math.min(7, num(pv.max)));
    const stock = num(pv.max) > 7 ? Math.floor((num(pv.cur) / num(pv.max)) * 7) : num(pv.cur);
    const txt = String(num(pv.cur));
    if (em.textContent !== txt) em.textContent = txt;
    el.style.setProperty('--segs', segs); el.dataset.stock = stock; el.classList.add('ki-gauge');
    el.classList.toggle('ki-full', num(pv.cur) >= num(pv.max) && num(pv.max) > 0);
  });
};

/* super move cut-in when an ability spends a resource */
AR.superMove = (f) => {
  if (!on() || !window.LayoutFX) return;
  window.LayoutFX.play('m m-arena m-super', '<div class="lb top"></div><div class="lb bot"></div><div class="lines"></div><div class="sm-name"><small>' + esc(App().ch.name) + '</small><b>' + esc(f.name) + '</b></div>', 1700);
};
const hookUse = () => {
  const a = App(); if (!a || !a.useFeature || a.__arenaUse) return !!a;
  const old = a.useFeature; a.__arenaUse = true;
  a.useFeature = function (fid) {
    const ch = a.ch, f = ch && ch.features.find((x) => x.id === fid);
    const r = old.apply(this, arguments);
    try { if (f && on() && (f.costs || []).some((c) => c && c.pool && num(c.amt) !== 0) && (f.mode === 'action' || (f.mode === 'toggle' && !f.on))) AR.superMove(f); } catch (e) { /* */ }
    return r;
  };
  return true;
};

/* hit counter with damage */
let combo = { n: 0, dmg: 0, key: '', t: 0 };
AR.combo = (res) => {
  const a = App(), ch = a && a.ch; if (!ch || !on()) return;
  const key = ch.combat ? ch.combat.encounter + ':' + ch.combat.round : '0';
  if (combo.key !== key || Date.now() - combo.t > 30000) combo = { n: 0, dmg: 0, key, t: 0 };
  const hits = (res.hits || []).length || 1;
  combo.n += hits; combo.t = Date.now();
  for (const h of res.hits || []) if (h && h.dmg && h.hit !== false) combo.dmg += num(h.dmg.total) + num(h.critExtra && h.critExtra.total);
  let el = document.getElementById('arenaCombo');
  if (!el) { el = document.createElement('div'); el.id = 'arenaCombo'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); }
  el.innerHTML = '<b>' + combo.n + '</b><span>HITS</span><em>' + combo.dmg + ' DAMAGE</em>';
  el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  clearTimeout(el.__t); el.__t = setTimeout(() => el.classList.remove('go'), 2800);
};
document.addEventListener('pg:roll', (e) => { const r = e.detail; if (r && r.kind === 'attack' && !r.secret && !r._arena) { r._arena = true; AR.combo(r); } });

const hook = () => { if (!UI.render || UI.__arena) return; UI.__arena = true; const old = UI.render; UI.render = function () { const r = old.apply(this, arguments); try { AR.paint(); } catch (err) { console.warn('arena', err); } return r; }; };
hook(); setTimeout(() => { hook(); hookUse(); }, 0); setTimeout(hookUse, 800);
setInterval(() => { try { if (on()) AR.paint(); } catch (e) { /* */ } }, 700);
})();
