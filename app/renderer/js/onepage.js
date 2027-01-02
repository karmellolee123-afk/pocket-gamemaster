/* One page, tabs across the top: every main screen (the Field, Character, Abilities, Gear, Journal, Campfire,
   Homebrew, Settings, Game Master) is a tab in one bar that never goes away, and a section's pages are a second
   row of tabs under it. No full-screen menu to jump between them. Settings → "Tabs at the top" turns it off. */
(function () {
'use strict';
const UI = window.UI, esc = (s) => UI.esc(String(s == null ? '' : s));
const OP = (window.OnePage = {});
OP.on = () => { try { return localStorage.getItem('pgm-onepage') !== '0'; } catch (e) { return true; } };
OP.set = (v) => { try { localStorage.setItem('pgm-onepage', v ? '1' : '0'); } catch (e) { /* */ } OP.paint(); if (window.App) window.App.render(); };
const EXTRA = [['battle', 'The Field', 'crossed-swords', 'field'], ['adventure', 'Campfire', 'campfire', 'camp']];
OP.paint = () => {
  const on = OP.on(); document.body.classList.toggle('one-page', on);
  // some looks have no grid slot for the tab bar (Vault, Codex, Saga, Clover): put it in the shortcut strip's row, which one-page hides
  const app = document.getElementById('app'), menu = document.getElementById('rpgMenu');
  if (app && menu) { menu.style.gridArea = ''; if (on && !/navigation/.test(getComputedStyle(app).gridTemplateAreas || '')) menu.style.gridArea = /shortcuts/.test(getComputedStyle(app).gridTemplateAreas || '') ? 'shortcuts' : ''; }
  const nav = document.getElementById('rpgNav'); if (!nav || !window.RPGNav) return;
  nav.querySelectorAll('[data-op-tab]').forEach((b) => { if (!on) b.remove(); });
  if (!on) return;
  const g = window.RPGNav.group && window.RPGNav.group();
  for (const [route, name, ic, gid] of EXTRA.slice().reverse()) {
    let b = nav.querySelector('[data-op-tab="' + gid + '"]');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.dataset.opTab = gid; b.dataset.opRoute = route; b.dataset.rpgGroup = 'op-' + gid;
      b.innerHTML = UI.icon(ic) + '<span class="gm-tab"><b>' + esc(name) + '</b></span>';
      const first = nav.querySelector('[data-rpg-group]'); nav.insertBefore(b, first || nav.firstChild);
    }
    const cur = !!(g && g.id === gid); b.classList.toggle('on', cur); if (cur) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  // the Campfire tab sits after the Field tab
  const f = nav.querySelector('[data-op-tab="field"]'), c = nav.querySelector('[data-op-tab="camp"]'); if (f && c && f.nextSibling !== c) f.after(c);
};
// "Tidy up" / "Customize layout" move up into the page title row instead of taking a row of their own
let mq = false;
OP.mirror = () => {
  mq = false;
  const acts = document.querySelector('#rpgMenu .rpg-context-actions'); if (!acts) return;
  const bar = document.querySelector('#board .sb-bar');
  const want = OP.on() && bar && document.body.classList.contains('sb-locked') ? [...bar.querySelectorAll('.sb-custom')] : [];
  const have = [...acts.querySelectorAll('.op-mirror')];
  if (have.length === want.length && have.every((h, i) => h.dataset.sb === want[i].dataset.sb)) return;
  have.forEach((x) => x.remove());
  for (const b of want.slice().reverse()) { const c = b.cloneNode(true); c.classList.add('op-mirror'); acts.insertBefore(c, acts.firstChild); }
};
const watchBoard = () => { const board = document.getElementById('board'); if (!board) return setTimeout(watchBoard, 300); new MutationObserver(() => { if (!mq) { mq = true; requestAnimationFrame(OP.mirror); } }).observe(board, { childList: true, subtree: true }); };
watchBoard();
// our two tabs go straight to their screen (before the menu's own group handler sees the click)
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-op-tab]'); if (!b || !window.RPGNav) return; e.preventDefault(); e.stopPropagation(); window.RPGNav.go(b.dataset.opRoute); }, true);
const hook = () => { if (!UI.render || UI.__onepage) return; UI.__onepage = true; const old = UI.render; UI.render = function () { const r = old.apply(this, arguments); try { OP.paint(); OP.mirror(); } catch (e) { console.warn('onepage', e); } return r; }; };
hook(); setTimeout(() => { hook(); OP.paint(); }, 0);
})();
