/* Big moments for every layout, each in its own style. Original effects, no game assets.
   Moments: switching to a layout, a fight starting, a fight ending, a natural 20, a level up, changing section,
   and (Arena Clash) a combo counter for attacks in the same round.
   Plus per-layout touches: Frontier Pilot lock-on brackets, Northern Saga compass with your quests.
   Everything stops when Settings → motion is off or the system asks for reduced motion. */
(function () {
'use strict';
const App = () => window.App, UI = window.UI, esc = (s) => UI.esc(String(s == null ? '' : s));
const root = () => document.getElementById('app');
const reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const skin = () => { const a = App(); return (a && a.ch && a.ch.theme && a.ch.theme.skin) || 'gilded'; };
const on = (id) => skin() === id;
const moving = () => { const a = App(); return !(a && a.settings && a.settings.motion === false) && !reduced.matches && !(root() && root().classList.contains('no-motion')); };
const LFX = (window.LayoutFX = {});

const layer = () => { let el = document.getElementById('lfx'); if (!el) { el = document.createElement('div'); el.id = 'lfx'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); } return el; };
LFX.play = (cls, html, ms) => {
  if (!moving()) return null;
  const el = document.createElement('div'); el.className = 'lfx ' + cls; el.innerHTML = html || '';
  layer().appendChild(el);
  setTimeout(() => el.remove(), ms || 2200);
  return el;
};
const shake = (ms, hard) => { if (!moving()) return; const r = root(); if (!r) return; const c = hard ? 'lfx-shake-hard' : 'lfx-shake'; r.classList.remove('lfx-shake', 'lfx-shake-hard'); void r.offsetWidth; r.classList.add(c); setTimeout(() => r.classList.remove(c), ms || 500); };
const card = (sub, title, line) => '<div class="mc">' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '<b>' + esc(title) + '</b>' + (line ? '<i>' + esc(line) + '</i>' : '') + '</div>';
const n = (k, c) => { let h = ''; for (let i = 0; i < k; i++) h += '<span class="' + c + ' ' + c + i + '"></span>'; return h; };
const rnd = (k, c, f) => { let h = ''; for (let i = 0; i < k; i++) h += '<span class="' + c + '" style="' + f(i) + '"></span>'; return h; };

/* ---------- what each layout does for each moment: [classes, html, ms, effect] ---------- */
const M = {};
M.riot = {
  boot: (d) => ['riot boot', n(3, 'slash') + card('', d.name, 'READY'), 1500],
  fight: () => ['riot fight', n(3, 'slash') + '<div class="halftone"></div>' + card('', 'BATTLE START!', ''), 1700, 'shake'],
  end: () => ['riot end', n(2, 'slash') + card('', 'ALL CLEAR!', ''), 1500],
  crit: () => ['riot crit', '<div class="star"></div>' + card('', 'CRITICAL!', ''), 1400, 'shake'],
  level: (d) => ['riot level', n(3, 'slash') + card('LEVEL ' + d.level, 'RANK UP!', ''), 2000],
};
M.clover = {
  boot: (d) => ['clover boot', rnd(14, 'leaf', (i) => 'left:' + (i * 7 + 3) + '%;animation-delay:' + (i % 5) * 0.12 + 's') + card('Welcome back,', d.name, ''), 2000],
  fight: () => ['clover fight', '<div class="iris"></div>' + card('', 'Uh-oh!', 'Something wants a fight'), 1800, 'shake'],
  end: () => ['clover end', rnd(16, 'leaf', (i) => 'left:' + (i * 6 + 2) + '%;animation-delay:' + (i % 4) * 0.1 + 's') + card('', 'Phew!', 'That went well'), 2000],
  crit: () => ['clover crit', rnd(18, 'spark', (i) => '--a:' + i * 20 + 'deg;animation-delay:' + (i % 3) * 0.05 + 's') + card('', 'Amazing!', ''), 1600],
  level: (d) => ['clover level', '<div class="balloon"><span>★</span></div>' + card('You grew!', 'Level ' + d.level, ''), 2400],
};
M.orbit = {
  boot: () => ['orbit boot', '<div class="radar"></div>' + card('STARWATCH', 'SYSTEMS NOMINAL', 'ALL STATIONS READY'), 1600],
  fight: () => ['orbit fight', '<div class="alert"></div><div class="radar"></div>' + card('RED ALERT', 'CONTACT', 'HOSTILES IN RANGE'), 1900],
  end: () => ['orbit end', '<div class="radar"></div>' + card('', 'ALL CLEAR', 'STAND DOWN'), 1500],
  crit: () => ['orbit crit', '<div class="reticle"></div>' + card('', 'DIRECT HIT', ''), 1300],
  level: (d) => ['orbit level', '<div class="grid"></div>' + card('LEVEL ' + d.level, 'UPGRADE COMPLETE', ''), 2000],
};
M.vault = {
  boot: (d) => ['vault boot', '<pre class="tty"><span>POCKET-TEC TERMINAL v3.5</span><span>CHECKING MEMORY ... OK</span><span>LOADING PROFILE: ' + esc(String(d.name).toUpperCase()) + '</span><span>&gt; WELCOME, OPERATOR_</span></pre>', 2400],
  fight: () => ['vault fight', '<div class="static"></div>' + card('', '!! HOSTILE DETECTED !!', 'COMBAT PROTOCOL ENGAGED'), 1900, 'shake'],
  end: () => ['vault end', card('', 'THREAT NEUTRALIZED', 'RETURNING TO STANDBY'), 1600],
  crit: () => ['vault crit', '<div class="static"></div>' + card('', 'CRITICAL HIT', ''), 1300],
  level: (d) => ['vault level', '<pre class="tty"><span>&gt; EXPERIENCE THRESHOLD REACHED</span><span>&gt; LEVEL ' + esc(d.level) + ' UNLOCKED</span><span>&gt; NEW PERKS AVAILABLE_</span></pre>', 2600],
};
M.codex = {
  boot: (d) => ['codex boot', '<div class="glow"></div>' + card('A new chapter', d.name, ''), 1900],
  fight: () => ['codex fight', '<div class="seal">⚔</div>' + card('', 'Steel is drawn', ''), 1800, 'shake'],
  end: () => ['codex end', '<div class="glow"></div>' + card('', 'The battle is won', ''), 1800],
  crit: () => ['codex crit', '<div class="runes">' + 'ᚠᚢᚦᚨᚱᚲᚷᚹ'.split('').map((r, i) => '<span style="--a:' + i * 45 + 'deg">' + r + '</span>').join('') + '</div>' + card('', 'Fortune favours you', ''), 1700],
  level: (d) => ['codex level', '<div class="glow"></div><div class="seal">★</div>' + card('Chapter ' + d.level, 'Your tale grows', ''), 2400],
};
M.pilot = {
  boot: (d) => ['pilot boot', '<div class="p-scan"></div><div class="p-boot-t"><small>NEURAL LINK</small><b>' + esc(d.name) + '</b><i>SYSTEMS ONLINE</i></div>' + n(4, 'p-c'), 1900],
  fight: () => ['pilot fight', '<div class="p-streak"></div><div class="p-flash"></div><div class="p-drop-t"><small>WARNING</small><b>DROP INBOUND</b><i>STAND CLEAR</i></div>', 2300, 'impact'],
  end: () => ['pilot end', '<div class="p-scan"></div>' + card('MISSION UPDATE', 'AREA SECURE', ''), 1600],
  crit: () => ['pilot crit', '<div class="p-ring"></div><div class="p-ring r2"></div>' + card('', 'CORE ONLINE', ''), 1700],
  level: (d) => ['pilot level', '<div class="p-ring"></div>' + card('LEVEL ' + d.level, 'UPGRADE INSTALLED', ''), 2200],
};
M.saga = {
  boot: (d) => ['saga banner', '<div class="bn"><i></i><b>' + esc(d.name) + '</b><i></i></div>', 2600],
  fight: () => ['saga fight', n(3, 's-wave'), 1500, 'shake'],
  end: () => ['saga banner', '<div class="bn"><i></i><b>Victory</b><i></i></div>', 2600],
  crit: () => ['saga wisps', wisps(), 2400],
  level: (d) => ['saga level', constellation(d.level) + '<div class="s-level-t"><small>Your legend grows</small><b>Level ' + esc(d.level) + '</b></div>', 3600],
};
M.arena = {
  boot: (d) => ['arena boot', '<div class="lines"></div><div class="cutin"><b>' + esc(d.name) + '</b></div>' + card('', 'ENTERS THE ARENA!', ''), 2000],
  fight: (d) => { const T = window.Target35 && window.Target35.state ? window.Target35.state() : null; const foe = T ? T.name : 'Challenger'; return ['arena fight', '<div class="vs-l"><span>' + esc(d.name) + '</span></div><div class="vs-r"><span>' + esc(foe) + '</span></div><div class="vs">VS</div><div class="call c2">READY?</div><div class="call c3">FIGHT!</div>', 3000, 'shake']; },
  end: () => ['arena end', '<div class="flashw"></div><div class="call ko">K.O.!</div>', 2000, 'impact'],
  crit: (d) => ['arena crit', '<div class="dark"></div><div class="lines"></div><div class="cutin"><b>' + esc(d.name) + '</b></div><div class="call crit">CRITICAL!!</div>', 1900, 'impact'],
  level: (d) => ['arena level', '<div class="aura"></div><div class="lines"></div>' + card('LEVEL ' + d.level, 'POWER UP!', ''), 2200],
};
M._ = {
  boot: () => null,
  fight: () => ['plain fight', card('', 'Roll for initiative!', ''), 1500],
  end: () => ['plain end', card('', 'Victory', ''), 1400],
  crit: () => ['plain crit', '<div class="ring"></div>' + card('', 'Natural 20!', ''), 1400],
  level: (d) => ['plain level', '<div class="ring"></div>' + card('Level ' + d.level, 'Level up!', ''), 2000],
};
function wisps() {
  const port = document.querySelector('.gl-port, .dock .portrait, .portrait'); const r = port ? port.getBoundingClientRect() : { left: 60, top: window.innerHeight - 100, width: 60, height: 60 };
  const tx = r.left + r.width / 2, ty = r.top + r.height / 2;
  let h = ''; for (let i = 0; i < 14; i++) { const sx = window.innerWidth * (0.3 + Math.random() * 0.4), sy = window.innerHeight * (0.25 + Math.random() * 0.35); h += '<i style="left:' + sx + 'px;top:' + sy + 'px;--dx:' + (tx - sx) + 'px;--dy:' + (ty - sy) + 'px;animation-delay:' + (i * 0.06).toFixed(2) + 's"></i>'; }
  return h;
}
function constellation(lvl) {
  const pts = []; let seed = (lvl * 9301 + 49297) % 233280;
  const r = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 7; i++) pts.push([120 + r() * 360, 60 + r() * 200]);
  const path = 'M' + pts.map((p) => p[0].toFixed(0) + ' ' + p[1].toFixed(0)).join(' L');
  return '<svg viewBox="0 0 600 320"><path d="' + path + '" pathLength="1"/>' + pts.map((p, i) => '<circle cx="' + p[0].toFixed(0) + '" cy="' + p[1].toFixed(0) + '" r="' + (i % 3 ? 3 : 5) + '" style="animation-delay:' + (0.2 + i * 0.18) + 's"/>').join('') + '</svg>';
}
LFX.moment = (kind, data) => {
  const s = skin(), set = M[s] || M._, f = set[kind] || M._[kind]; if (!f) return null;
  const out = f(Object.assign({ name: (App() && App().ch && App().ch.name) || '' }, data || {})); if (!out) return null;
  const [cls, html, ms, fx] = out;
  const el = LFX.play('m m-' + cls.split(' ').join(' m-'), html, ms);
  if (el && fx === 'shake') setTimeout(() => shake(500), 120);
  if (el && fx === 'impact') setTimeout(() => shake(600, true), s === 'pilot' ? 650 : 120);
  return el;
};
/* banners from the game (a new round, a rest, an ability going off) in the layout's own style */
LFX.banner = (text, sub) => {
  text = String(text || ''); sub = String(sub || '');
  if (/^Encounter (started|over)/i.test(text) || (/^Round 1$/i.test(text) && /Encounter started/i.test(sub))) return null; // the fight moments cover these
  const s = skin();
  if (!moving()) { if (UI.toast) UI.toast({ text, sub, kind: 'gold' }); return null; }
  if (s === 'arena' && /!$/.test(text) && window.Arena35) { window.Arena35.superMove({ name: text.slice(0, -1) }); return null; }
  if (s === 'saga') return LFX.play('m m-saga m-banner', '<div class="bn"><i></i><b>' + esc(text) + '</b><i></i></div>', 2400);
  return LFX.play('m m-' + (M[s] ? s : 'plain') + ' m-card', card(sub, text, ''), 1500);
};
LFX.wipe = () => { const s = skin(); if (!M[s]) return; LFX.play('w w-' + s, '<span></span>', 520); };

/* ---------- per-layout touches ---------- */
LFX.pilotLock = () => {
  const t = document.getElementById('targetCard'); if (!t || t.hidden || !moving()) return;
  const k = t.textContent.slice(0, 80); if (t.__lfx === k) return; t.__lfx = k;
  t.classList.remove('p-locking'); void t.offsetWidth; t.classList.add('p-locking');
};
const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
LFX.compass = () => {
  const a = App(); let el = document.getElementById('sagaCompass');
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
  const shown = qs.slice(0, 6);
  el.innerHTML = '<div class="c-strip">' + strip + '</div>' + shown.map((q, i) => '<em title="' + esc(q.title) + '" style="left:' + Math.round(((i + 1) / (shown.length + 1)) * 100 + ((hash(q.id || q.title) % 9) - 4)) + '%">◆<small>' + esc(String(q.title).slice(0, 22)) + '</small></em>').join('');
};
let combo = { n: 0, key: '', t: 0 };
LFX.combo = () => {
  const a = App(), ch = a && a.ch; if (!ch || !on('arena')) return;
  const key = (ch.combat ? ch.combat.encounter + ':' + ch.combat.round : '0');
  if (combo.key !== key || Date.now() - combo.t > 30000) combo = { n: 0, key, t: 0 };
  combo.n++; combo.t = Date.now();
  if (combo.n < 2 || !moving()) return;
  let el = document.getElementById('arenaCombo');
  if (!el) { el = document.createElement('div'); el.id = 'arenaCombo'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); }
  el.innerHTML = '<b>' + combo.n + '</b><span>HITS</span>';
  el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  clearTimeout(el.__t); el.__t = setTimeout(() => el.classList.remove('go'), 2600);
};

/* ---------- triggers ---------- */
let last = { skin: '', fight: null, level: null, group: '', ch: null };
const totalLevel = (ch) => (ch && ch.d35 && Array.isArray(ch.d35.classes) ? ch.d35.classes.reduce((t, c) => t + (Number(c.level) || 0), 0) : Number(ch && ch.level) || 0);
const groupOf = () => { try { const r = window.RPGNav && window.RPGNav.route(); return String(r || '').split(':')[0]; } catch (e) { return ''; } };
const GROUP_NAMES = { sheet: 'Character', body: 'Gear', abilities: 'Abilities', journal: 'Journal', quests: 'Journal', adventure: 'The Campfire', dm: 'The Game Master', srd: 'The Rules', homebrew: 'The Forge', settings: 'Settings', battle: 'The Battlefield', home: 'Home' };
LFX.tick = () => {
  const a = App(), ch = a && a.ch; if (!ch) return;
  const s = skin(), fight = !!(ch.combat && ch.combat.inCombat), lvl = totalLevel(ch), grp = groupOf();
  const same = last.ch === ch.id;
  if (M[s] && (last.skin !== s || !same)) LFX.moment('boot');
  else if (same && last.fight === false && fight) LFX.moment('fight');
  else if (same && last.fight === true && !fight) LFX.moment('end');
  if (same && last.level != null && lvl > last.level) LFX.moment('level', { level: lvl });
  if (same && last.skin === s && grp && last.group && grp !== last.group) {
    if (s === 'saga' && GROUP_NAMES[grp]) LFX.play('m m-saga m-banner', '<div class="bn"><i></i><b>' + esc(GROUP_NAMES[grp]) + '</b><i></i></div>', 2600);
    else LFX.wipe();
  }
  last = { skin: s, fight, level: lvl, group: grp, ch: ch.id };
  if (s === 'pilot') LFX.pilotLock();
  LFX.compass();
};
document.addEventListener('pg:roll', (e) => {
  const r = e.detail; if (!r || r.secret || r._lfx) return; r._lfx = true;
  const nat = r.nat20 || (Array.isArray(r.hits) && r.hits.some((h) => h && h.nat20));
  if (nat) LFX.moment('crit');
});
const hook = () => { if (!UI.render || UI.__lfx) return; UI.__lfx = true; const old = UI.render; UI.render = function () { const r = old.apply(this, arguments); try { LFX.tick(); } catch (err) { console.warn('layoutfx', err); } return r; }; };
hook(); setTimeout(hook, 0);
setInterval(() => { try { if (on('pilot')) LFX.pilotLock(); } catch (e) { /* */ } }, 800);
})();
