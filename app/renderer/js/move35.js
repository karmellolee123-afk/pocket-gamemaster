/* Movement this turn: a "Move 15/30 ft" pill on the quick bar during a fight.
   - With Foundry linked it reads your token's position: where it stood when your turn (round) began, and
     where it is now, measured the 3.5e way (diagonals cost 5, then 10, then 5…).
   - Without Foundry (or for extra cost like difficult terrain) click it to add 5, 10 or a whole move.
   - It says what's still allowed: a 5-foot step, a full attack, a move action, a double move, a run or charge.
   - Attack cards warn when you moved too far for a full attack. Resets every round. */
(function () {
'use strict';
const M = (window.Move35 = {});
const App = () => window.App, UI = window.UI, esc = UI.esc;
const num = (x) => Number(x) || 0;
let S = { key: null, manual: 0, start: null, auto: 0, mode: '', diff: false };

M.dist = (a, b) => { const dx = Math.abs(a.gx - b.gx), dy = Math.abs(a.gy - b.gy), d = Math.min(dx, dy), st = Math.max(dx, dy) - d; return (st + d + Math.floor(d / 2)) * 5; };
const myToken = (ch) => {
  const F = window.Foundry; const toks = F && F.connected && F.map && Array.isArray(F.map.tokens) ? F.map.tokens : [];
  return toks.find((t) => t.mine && t.pc) || toks.find((t) => t.mine) || toks.find((t) => ch && t.name === ch.name) || null;
};
const fightOn = (ch) => { const F = window.Foundry; return !!((ch.combat && ch.combat.inCombat) || (F && F.connected && F.combat && F.combat.active)); };
const keyOf = (ch) => { const F = window.Foundry; if (F && F.connected && F.combat && F.combat.active) return 'F' + num(F.combat.round) + ':' + (F.combat.current || ''); return (ch.combat ? ch.combat.encounter : 0) + ':' + (ch.combat ? ch.combat.round : 0); };
const speedOf = (ch, V) => { const s = V && V.stats && (V.stats.land || V.stats.speed); return s ? num(s.value) || 30 : 30; };

M.state = (ch) => {
  ch = ch || (App() && App().ch); if (!ch) return null;
  const V = App().V;
  if (!fightOn(ch)) return null;
  const k = keyOf(ch);
  const tok = myToken(ch);
  if (S.key !== k) S = { key: k, manual: 0, start: tok ? { gx: tok.gx, gy: tok.gy } : null, auto: 0, mode: '', diff: false };
  if (tok) { if (!S.start) S.start = { gx: tok.gx, gy: tok.gy }; S.auto = M.dist(S.start, tok); }
  const ft = S.auto + S.manual, spd = speedOf(ch, V);
  const heavy = !!(V.stats.heavy && num(V.stats.heavy.value));
  const runX = heavy ? 3 : 4;
  let can;
  if (S.mode === 'step') can = '5-ft step taken: full attack still OK, no other movement';
  else if (ft === 0) can = 'Full attack OK · 5-ft step OK';
  else if (ft <= 5) can = 'Counts as a 5-ft step if that’s all you move (full attack OK)';
  else if (ft <= spd) can = 'Move action used · a standard action left';
  else if (ft <= spd * 2) can = S.mode === 'charge' ? 'Charge: attack at the end (+2 to hit, −2 AC)' : 'Double move · no attack this turn';
  else if (ft <= spd * runX) can = 'Running (×' + runX + ') · no attack, lose Dex to AC';
  else can = 'Past your run limit (' + spd * runX + ' ft)';
  return { ft, spd, auto: S.auto, manual: S.manual, mode: S.mode, diff: S.diff, can, max: spd * runX, linked: !!tok };
};
M.add = (n) => { const ch = App().ch; M.state(ch); S.manual = Math.max(0, S.manual + (S.diff && n > 0 ? n * 2 : n)); if (S.mode === 'step' && n > 0) S.mode = ''; M.paint(); };
M.reset = () => { const ch = App().ch; M.state(ch); const tok = myToken(ch); S.manual = 0; S.mode = ''; S.start = tok ? { gx: tok.gx, gy: tok.gy } : null; S.auto = 0; M.paint(); };
M.setMode = (m) => { const ch = App().ch; M.state(ch); S.mode = S.mode === m ? '' : m; if (S.mode === 'step') { S.manual = Math.max(0, 5 - S.auto); } M.paint(); };
M.toggleDiff = () => { S.diff = !S.diff; M.paint(); };

M.html = (m) => {
  const pct = Math.min(100, Math.round((m.ft / Math.max(1, m.spd * 2)) * 100)), over = m.ft > m.spd * 2, mid = m.ft > m.spd;
  return '<button type="button" class="mv-pill' + (over ? ' over' : mid ? ' mid' : '') + '" data-mv="menu" title="' + esc(m.can) + (m.linked ? ' (read from your token on the map)' : '') + '"><span class="mv-l">Move</span><b>' + m.ft + '</b><small>/' + m.spd + ' ft</small><i class="mv-bar"><i style="width:' + pct + '%"></i><em style="left:50%"></em></i>' + (m.mode ? '<span class="mv-m">' + ({ step: '5-ft step', charge: 'Charge', run: 'Run' })[m.mode] + '</span>' : '') + '</button>';
};
M.paint = () => {
  const a = App(), ch = a && a.ch, dock = document.getElementById('dock'); if (!dock || !ch) return;
  const rb = dock.querySelector('.rblock'); let el = dock.querySelector('.mv-wrap');
  const m = M.state(ch);
  if (!m || !rb) { if (el) el.remove(); return; }
  if (!el || el.parentNode !== rb) { if (el) el.remove(); el = document.createElement('div'); el.className = 'mv-wrap'; const medal = rb.querySelector('.round-medal'); if (medal) medal.after(el); else rb.prepend(el); el.__h = ''; }
  const h = M.html(m); if (el.__h !== h) { el.innerHTML = h; el.__h = h; }
};
M.menu = (anchor) => {
  const ch = App().ch, m = M.state(ch); if (!m) return;
  const items = [
    { label: '+5 ft', icon: 'footprint', note: S.diff ? 'difficult: costs 10' : '', go: () => M.add(5) },
    { label: '+10 ft', icon: 'footprint', go: () => M.add(10) },
    { label: '+' + m.spd + ' ft (a move action)', icon: 'run', go: () => M.add(m.spd) },
    { label: (S.diff ? '✓ ' : '') + 'Difficult terrain', icon: 'mountains', note: 'what you add costs double', go: () => M.toggleDiff() },
    { label: (m.mode === 'step' ? '✓ ' : '') + '5-foot step', icon: 'footprint', note: 'keeps your full attack', go: () => M.setMode('step') },
    { label: (m.mode === 'charge' ? '✓ ' : '') + 'Charge', icon: 'charging-bull', note: 'up to ' + m.spd * 2 + ' ft, straight line', go: () => M.setMode('charge') },
    { label: (m.mode === 'run' ? '✓ ' : '') + 'Run', icon: 'run', note: 'up to ' + m.max + ' ft', go: () => M.setMode('run') },
    { label: '−5 ft', icon: 'back-forth', go: () => M.add(-5) },
    { label: 'Start over this turn', icon: 'anticlockwise-rotation', note: m.linked ? 'measures from where your token is now' : '', go: () => M.reset() },
  ];
  UI.menuPop('Moved ' + m.ft + ' of ' + m.spd + ' ft · ' + m.can, items, anchor);
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-mv="menu"]'); if (b) { e.preventDefault(); M.menu(b); } });
const wrap = () => { if (!UI.render || UI.__mvRender) return; UI.__mvRender = true; const old = UI.render; UI.render = function () { const r = old.apply(this, arguments); try { M.paint(); } catch (e) { /* */ } return r; }; UI.render.__mv = true; };
wrap(); setTimeout(wrap, 0);
setInterval(() => { try { M.paint(); } catch (e) { /* */ } }, 700);
})();
