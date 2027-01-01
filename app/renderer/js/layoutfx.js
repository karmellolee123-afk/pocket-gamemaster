/* Moments for the Frontier Pilot and Northern Saga layouts. Original effects, no game assets:
   Frontier Pilot: HUD boot-up when the layout starts, a drop-in impact when a fight starts, a "core online"
   burst on a natural 20, lock-on brackets around your target, and a speed readout for movement.
   Northern Saga: a compass bar with your active quests, a location banner when you change sections,
   a shockwave when a fight starts, a star constellation when you level up, and spirit wisps on a natural 20.
   All of it stops when Settings → motion is off or the system asks for reduced motion. */
(function () {
'use strict';
const App = () => window.App, UI = window.UI, esc = (s) => UI.esc(String(s == null ? '' : s));
const root = () => document.getElementById('app');
const reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const skin = () => { const a = App(); return (a && a.ch && a.ch.theme && a.ch.theme.skin) || ''; };
const on = (id) => skin() === id;
const moving = () => { const a = App(); return !(a && a.settings && a.settings.motion === false) && !reduced.matches && !(root() && root().classList.contains('no-motion')); };
const LFX = (window.LayoutFX = {});

/* one overlay layer for the big moments */
const layer = () => { let el = document.getElementById('lfx'); if (!el) { el = document.createElement('div'); el.id = 'lfx'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); } return el; };
LFX.play = (cls, html, ms) => {
  if (!moving()) return null;
  const el = document.createElement('div'); el.className = 'lfx ' + cls; el.innerHTML = html || '';
  layer().appendChild(el);
  setTimeout(() => el.remove(), ms || 2200);
  return el;
};
const shake = (ms) => { if (!moving()) return; const r = root(); if (!r) return; r.classList.remove('lfx-shake'); void r.offsetWidth; r.classList.add('lfx-shake'); setTimeout(() => r.classList.remove('lfx-shake'), ms || 500); };

/* ---------- Frontier Pilot ---------- */
LFX.pilotBoot = (name) => LFX.play('p-boot', '<div class="p-scan"></div><div class="p-boot-t"><small>NEURAL LINK</small><b>' + esc(name) + '</b><i>SYSTEMS ONLINE</i></div><span class="p-c tl"></span><span class="p-c tr"></span><span class="p-c bl"></span><span class="p-c br"></span>', 1900);
LFX.pilotDrop = () => { LFX.play('p-drop', '<div class="p-streak"></div><div class="p-flash"></div><div class="p-drop-t"><small>WARNING</small><b>DROP INBOUND</b><i>STAND CLEAR</i></div>', 2300); setTimeout(() => shake(600), 650); };
LFX.pilotCore = () => LFX.play('p-core', '<div class="p-ring"></div><div class="p-ring r2"></div><div class="p-core-t"><b>CORE ONLINE</b></div>', 1700);
LFX.pilotLock = () => {
  const t = document.getElementById('targetCard'); if (!t || t.hidden || !moving()) return;
  const k = t.textContent.slice(0, 80); if (t.__lfx === k) return; t.__lfx = k;
  t.classList.remove('p-locking'); void t.offsetWidth; t.classList.add('p-locking');
};

/* ---------- Northern Saga ---------- */
LFX.sagaBanner = (text) => LFX.play('s-banner', '<div><i></i><b>' + esc(text) + '</b><i></i></div>', 2600);
LFX.sagaShout = () => { LFX.play('s-shout', '<div class="s-wave"></div><div class="s-wave w2"></div><div class="s-wave w3"></div>', 1500); shake(450); };
LFX.sagaLevel = (lvl) => {
  // a random-looking but fixed constellation for each level
  const pts = []; let seed = (lvl * 9301 + 49297) % 233280;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 7; i++) pts.push([120 + rnd() * 360, 60 + rnd() * 200]);
  const path = 'M' + pts.map((p) => p[0].toFixed(0) + ' ' + p[1].toFixed(0)).join(' L');
  const stars = pts.map((p, i) => '<circle cx="' + p[0].toFixed(0) + '" cy="' + p[1].toFixed(0) + '" r="' + (i % 3 ? 3 : 5) + '" style="animation-delay:' + (0.2 + i * 0.18) + 's"/>').join('');
  LFX.play('s-level', '<svg viewBox="0 0 600 320"><path d="' + path + '" pathLength="1"/>' + stars + '</svg><div class="s-level-t"><small>Your legend grows</small><b>Level ' + esc(lvl) + '</b></div>', 3600);
};
LFX.sagaWisps = () => {
  const port = document.querySelector('.gl-port, .dock .portrait, .portrait'); const r = port ? port.getBoundingClientRect() : { left: 60, top: window.innerHeight - 100, width: 60, height: 60 };
  const tx = r.left + r.width / 2, ty = r.top + r.height / 2;
  let h = ''; for (let i = 0; i < 14; i++) { const sx = window.innerWidth * (0.3 + Math.random() * 0.4), sy = window.innerHeight * (0.25 + Math.random() * 0.35); h += '<i style="left:' + sx + 'px;top:' + sy + 'px;--dx:' + (tx - sx) + 'px;--dy:' + (ty - sy) + 'px;animation-delay:' + (i * 0.06).toFixed(2) + 's"></i>'; }
  LFX.play('s-wisps', h, 2400);
};
/* the compass bar: cardinal marks plus your active quests as gold markers */
const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
LFX.compass = () => {
  const r = root(), a = App(); let el = document.getElementById('sagaCompass');
  if (!on('saga') || !a || !a.ch) { if (el) el.remove(); return; }
  const board = document.getElementById('board'); if (!board) return;
  if (!el) { el = document.createElement('div'); el.id = 'sagaCompass'; el.setAttribute('role', 'img'); }
  if (el.parentNode !== board) board.prepend(el);
  const qs = (Array.isArray(a.ch.quests) ? a.ch.quests : []).filter((q) => q && q.status === 'active');
  const key = qs.map((q) => q.id + q.title).join('|');
  if (el.__k === key) return; el.__k = key;
  el.setAttribute('aria-label', 'Compass' + (qs.length ? ': ' + qs.map((q) => q.title).join(', ') : ''));
  const marks = ['N', '', 'NE', '', 'E', '', 'SE', '', 'S', '', 'SW', '', 'W', '', 'NW', ''];
  const strip = marks.concat(marks).map((m) => '<span class="' + (m ? (m.length === 1 ? 'c-main' : 'c-mid') : 'c-tick') + '">' + m + '</span>').join('');
  const shown = qs.slice(0, 6), qm = shown.map((q, i) => '<em title="' + esc(q.title) + '" style="left:' + Math.round(((i + 1) / (shown.length + 1)) * 100 + ((hash(q.id || q.title) % 9) - 4)) + '%">◆<small>' + esc(String(q.title).slice(0, 22)) + '</small></em>').join('');
  el.innerHTML = '<div class="c-strip">' + strip + '</div>' + qm;
};

/* ---------- what triggers what ---------- */
let last = { skin: '', fight: null, level: null, group: '', ch: null };
const totalLevel = (ch) => (ch && ch.d35 && Array.isArray(ch.d35.classes) ? ch.d35.classes.reduce((t, c) => t + (Number(c.level) || 0), 0) : Number(ch && ch.level) || 0);
const groupOf = () => { try { const r = window.RPGNav && window.RPGNav.route(); return String(r || '').split(':')[0]; } catch (e) { return ''; } };
const GROUP_NAMES = { sheet: 'Character', body: 'Gear', abilities: 'Abilities', journal: 'Journal', quests: 'Journal', adventure: 'The Campfire', dm: 'The Game Master', srd: 'The Rules', homebrew: 'The Forge', settings: 'Settings', battle: 'The Battlefield', home: 'Home' };
LFX.tick = () => {
  const a = App(), ch = a && a.ch; if (!ch) return;
  const s = skin(), fight = !!(ch.combat && ch.combat.inCombat), lvl = totalLevel(ch), grp = groupOf();
  const same = last.ch === ch.id;
  if (s === 'pilot' && (last.skin !== 'pilot' || !same)) LFX.pilotBoot(ch.name);
  if (s === 'saga' && (last.skin !== 'saga' || !same)) LFX.sagaBanner(ch.name);
  if (same && last.fight === false && fight) { if (s === 'pilot') LFX.pilotDrop(); if (s === 'saga') LFX.sagaShout(); }
  if (same && last.level != null && lvl > last.level) { if (s === 'saga') LFX.sagaLevel(lvl); if (s === 'pilot') LFX.play('p-core', '<div class="p-ring"></div><div class="p-core-t"><b>LEVEL ' + lvl + '</b><i>UPGRADE INSTALLED</i></div>', 2200); }
  if (same && s === 'saga' && last.skin === 'saga' && grp && last.group && grp !== last.group && GROUP_NAMES[grp]) LFX.sagaBanner(GROUP_NAMES[grp]);
  last = { skin: s, fight, level: lvl, group: grp, ch: ch.id };
  if (s === 'pilot') LFX.pilotLock();
  LFX.compass();
};
document.addEventListener('pg:roll', (e) => {
  const r = e.detail; if (!r || !r.nat20 || r.secret || r._lfx) return; r._lfx = true;
  if (on('pilot')) LFX.pilotCore(); else if (on('saga')) LFX.sagaWisps();
});
const hook = () => { if (!UI.render || UI.__lfx) return; UI.__lfx = true; const old = UI.render; UI.render = function () { const r = old.apply(this, arguments); try { LFX.tick(); } catch (err) { console.warn('layoutfx', err); } return r; }; };
hook(); setTimeout(hook, 0);
setInterval(() => { try { if (on('pilot')) LFX.pilotLock(); } catch (e) { /* */ } }, 800);
})();
