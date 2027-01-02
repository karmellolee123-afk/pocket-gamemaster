/* Settings on one page (0.3.72): every section is on the same scrolling page and the list on the left jumps to it,
   so nothing hides behind a click. Colour-blind mode, tabs at the top and "tabs to show" sit in a proper card
   under Appearance. "Connection & updates" and "Interface detail" move from the loose strip into their sections.
   The DM tool links that only repeated the Game Master tab are gone (the DM switch and DM settings stay). */
(function () {
'use strict';
const UI = window.UI, A = window.App, esc = (s) => UI.esc(String(s == null ? '' : s)), icon = UI.icon;
const S36 = (window.Settings36 = {});
const sw = (attr, label, on, note) => '<label class="set-row"><span class="set-txt"><b>' + esc(label) + '</b>' + (note ? '<small>' + esc(note) + '</small>' : '') + '</span><span class="set-switch"><input type="checkbox" role="switch" ' + attr + (on ? ' checked' : '') + '><i aria-hidden="true"></i></span></label>';
const row = (label, note, control) => '<div class="set-row"><span class="set-txt"><b>' + esc(label) + '</b>' + (note ? '<small>' + esc(note) + '</small>' : '') + '</span><span class="set-ctl">' + control + '</span></div>';
const card = (title, body) => '<section class="set-card"><h3>' + esc(title) + '</h3>' + body + '</section>';
const TABS = [['camp', 'Campfire'], ['path', 'Character'], ['arts', 'Abilities'], ['arms', 'Gear'], ['chronicle', 'Journal'], ['workshop', 'Homebrew'], ['dm', 'Game Master']];

const extra = {
  general: () => card('How much you see', row('Interface detail', 'Fewer or more tools on each page.', '<button type="button" class="btn sm" data-play="modes">Choose…</button>')),
  look: () => {
    const W = window.Wave2, OP = window.OnePage, O = window.Optimize36, hidden = O ? O.hidden() : [];
    return card('Accessibility & tabs',
      (W ? sw('data-s36="cb"', 'Colour-blind mode', W.cbOn(), 'Health, allies and enemies, hits and misses use blue and orange with shapes instead of red and green.') : '') +
      (OP ? sw('data-s36="onepage"', 'Tabs at the top', OP.on(), 'Every screen is a tab across the top. Off: use the full-screen Menu instead.') : '') +
      (O ? '<div class="set-row set-tabs"><span class="set-txt"><b>Tabs to show</b><small>Untick tabs you never use. The Field and Settings always stay.</small></span><span class="set-ctl s36-tabs">' + TABS.map(([id, n]) => '<label class="check"><input type="checkbox" data-s36-tab="' + id + '"' + (hidden.includes(id) ? '' : ' checked') + '> ' + esc(n) + '</label>').join('') + '</span></div>' : ''));
  },
  foundry: () => card('Updates', row('Connection & updates', 'Check the link, the module and app updates.', '<button type="button" class="btn sm" data-play="health">Check</button>')),
};

S36.view = () => {
  const cats = (UI.SETTINGS_CATS || []).filter((c) => c.id !== 'gm' || !(window.Chibi && window.Chibi.off && window.Chibi.off()));
  const cur = UI.state.setCat || 'general';
  const nav = '<nav class="set-nav" aria-label="Settings sections">' + cats.map((x) => '<button type="button" data-setcat="' + x.id + '"' + (x.id === cur ? ' class="on" aria-current="true"' : '') + '>' + icon(x.icon) + '<span>' + esc(x.name) + '</span></button>').join('') + '</nav>';
  const secs = cats.map((c) => {
    let body = ''; try { body = c.body(); } catch (e) { body = '<p class="hint">Couldn’t show this section.</p>'; }
    if (c.id === 'dm') body = body.replace(/<section class="set-card"><h3>DM tools<\/h3>[\s\S]*?<\/section>/, '');
    return '<section class="set-sec" id="set-' + c.id + '" data-sec="' + c.id + '"><h2>' + esc(c.name) + '</h2>' + body + (extra[c.id] ? extra[c.id]() : '') + '</section>';
  }).join('');
  return '<div class="set-screen set-one">' + nav + '<div class="set-pane" id="setPane" tabindex="-1"><h2 class="set-hidden-h">Settings</h2>' + secs + '</div></div>';
};
S36.jump = (id) => {
  const el = document.getElementById('set-' + id), board = document.getElementById('board'); if (!el || !board) return;
  UI.state.setCat = id;
  const top = Math.max(0, el.offsetTop - 12);
  if (typeof board.scrollTo === 'function') board.scrollTo({ top, behavior: A.settings.motion === false ? 'auto' : 'smooth' }); else board.scrollTop = top;
  S36.mark(id);
};
S36.mark = (id) => document.querySelectorAll('.set-one .set-nav [data-setcat]').forEach((b) => { const on = b.dataset.setcat === id; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });

// clicks: section list and search results jump instead of switching pages
document.addEventListener('click', (e) => {
  const c = e.target.closest && e.target.closest('[data-setcat]'); if (!c || !document.querySelector('.set-one')) return;
  e.preventDefault(); e.stopImmediatePropagation(); S36.jump(c.dataset.setcat);
  const res = c.closest('.set-results'); if (res) { res.hidden = true; }
}, true);
document.addEventListener('change', (e) => {
  const t = e.target; if (!t || !t.closest || !t.closest('.set-one')) return;
  if (t.dataset.s36 === 'cb' && window.Wave2) window.Wave2.setCb(t.checked);
  else if (t.dataset.s36 === 'onepage' && window.OnePage) window.OnePage.set(t.checked);
  else if (t.dataset.s36Tab && window.Optimize36) window.Optimize36.setHidden([...document.querySelectorAll('[data-s36-tab]')].filter((x) => !x.checked).map((x) => x.dataset.s36Tab));
});
// the highlighted section follows your scrolling
let raf = 0;
const onScroll = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; const board = document.getElementById('board'); const secs = [...document.querySelectorAll('.set-one .set-sec')]; if (!board || !secs.length) return; const top = board.getBoundingClientRect().top + 40; let id = secs[0].dataset.sec; for (const s of secs) if (s.getBoundingClientRect().top <= top) id = s.dataset.sec; S36.mark(id); }); };
const hook = () => {
  if (!UI.views || !UI.views.settings || !UI.SETTINGS_CATS || UI.views.settings.__s36) return !!(UI.views && UI.views.settings && UI.views.settings.__s36);
  const old = UI.views.settings;
  const v = (ch, V) => (window.OnePage && window.OnePage.on() ? S36.view() : old(ch, V)); v.__s36 = true; UI.views.settings = v;
  const b = document.getElementById('board'); if (b) b.addEventListener('scroll', onScroll, { passive: true });
  return true;
};
if (!hook()) { const t = setInterval(() => { if (hook()) clearInterval(t); }, 150); setTimeout(() => clearInterval(t), 10000); }
})();
