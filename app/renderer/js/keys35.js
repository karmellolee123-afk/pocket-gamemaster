/* keys35.js — one place for every keyboard shortcut.
   - The key strip in the top bar shows the page shortcuts (click one to go there too).
   - "Edit keys" (the keyboard button, or ?) lets anyone rebind any of them. Press the new key, done.
   - How remapping works without touching every handler: each action has a default key that the rest of the
     app already listens for. When someone binds a different key, this file catches it first and re-sends the
     default key, and it swallows the old default key so it stops doing that action. One small file, no edits
     to the 6 other places that listen for keys.
   - Bindings live in localStorage (pgm-keys): they are about the person at this PC, not the character. */
(() => {
  const STORE = 'pgm-keys';
  const ACTIONS = [
    { id: 'bag', key: 'i', label: 'Bag', short: 'Bag', bar: true, group: 'Pages' },
    { id: 'sheet', key: 'c', label: 'Character sheet', short: 'Sheet', bar: true, group: 'Pages' },
    { id: 'abilities', key: 'k', label: 'Abilities', short: 'Abilities', bar: true, group: 'Pages' },
    { id: 'journal', key: 'j', label: 'Journal', short: 'Journal', bar: true, group: 'Pages' },
    { id: 'quests', key: 'l', label: 'Quest log', short: 'Quests', bar: true, group: 'Pages' },
    { id: 'camp', key: 'r', label: 'Campfire (rest)', short: 'Camp', bar: true, group: 'Pages' },
    { id: 'home', key: 'h', label: 'Home / the Field', short: 'Home', bar: false, group: 'Pages' },
    { id: 'next', key: 'n', label: 'Next round', group: 'Play' },
    { id: 'target', key: 't', label: 'What can I do to this target?', group: 'Play' },
    { id: 'cmd', key: '/', label: 'Command bar', group: 'Play' },
    { id: 'prevTab', key: 'q', label: 'Previous menu tab (in the menu)', group: 'Menu' },
    { id: 'nextTab', key: 'e', label: 'Next menu tab (in the menu)', group: 'Menu' },
    { id: 'help', key: '?', label: 'This list of keys', group: 'Menu' },
  ];
  /* keys that stay fixed: shown in the list so people know they're taken */
  const FIXED = [['1–0, −, =', 'Hotbar slots (Shift for the second bar)'], ['[ ]', 'Hotbar pages'], ['Esc', 'Menu'], ['Ctrl+K', 'Command bar'], ['Ctrl+Z', 'Undo'], ['Ctrl+F', 'Find'], ['Ctrl + / −', 'Zoom']];
  const RESERVED = new Set(['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', '[', ']', 'escape', 'enter', 'tab', ' ']);
  const ROUTES = { bag: 'body:bag', sheet: 'sheet:overview', abilities: 'sheet:feats', journal: 'chronicle', quests: 'quests', camp: 'adventure', home: 'battle' };

  let custom = {};
  try { custom = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { custom = {}; }
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(custom)); } catch (e) { /* private window: keep for this run */ } };
  const keyOf = (a) => (custom[a.id] != null ? custom[a.id] : a.key);
  const norm = (k) => (k.length === 1 ? k.toLowerCase() : k.toLowerCase());
  const show = (k) => (!k ? '—' : k === ' ' ? 'Space' : k.length === 1 ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1));

  const K = (window.Keys35 = {
    actions: ACTIONS,
    keyFor: (id) => { const a = ACTIONS.find((x) => x.id === id); return a ? keyOf(a) : ''; },
    label: (id) => show(K.keyFor(id)),
    set: (id, key) => { const a = ACTIONS.find((x) => x.id === id); if (!a) return; if (key === a.key) delete custom[id]; else custom[id] = key; save(); K.paint(); },
    reset: () => { custom = {}; save(); K.paint(); },
    clash: (id, key) => (key ? ACTIONS.find((x) => x.id !== id && keyOf(x) === key) || null : null),
  });

  const typing = (t) => t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') || t.isContentEditable);
  let resending = false;

  /* the translator: runs before every other key listener (window, capture) */
  window.addEventListener('keydown', (e) => {
    if (resending || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || capturing) return;
    const k = norm(e.key);
    const mine = ACTIONS.find((a) => keyOf(a) === k);
    if (mine && mine.key !== k) {            /* a rebound key: send the action's original key instead */
      e.preventDefault(); e.stopImmediatePropagation();
      resending = true;
      try { (e.target || document).dispatchEvent(new KeyboardEvent('keydown', { key: mine.key, bubbles: true, cancelable: true })); } finally { resending = false; }
      return;
    }
    if (!mine && ACTIONS.some((a) => a.key === k && keyOf(a) !== k)) { e.stopImmediatePropagation(); } /* the old key of a moved action: does nothing now */
  }, true);

  /* the ? list, with Edit */
  K.help = () => {
    const rows = (g) => ACTIONS.filter((a) => a.group === g).map((a) => '<tr><td><kbd>' + show(keyOf(a)) + '</kbd></td><td>' + UI.esc(a.label) + '</td></tr>').join('');
    UI.modal({
      title: 'Keyboard shortcuts', icon: 'keyboard',
      body: '<table class="t35 keys-t"><tbody>' + ['Pages', 'Play', 'Menu'].map((g) => '<tr class="keys-g"><th colspan="2">' + g + '</th></tr>' + rows(g)).join('') +
        '<tr class="keys-g"><th colspan="2">Fixed</th></tr>' + FIXED.map(([k, d]) => '<tr><td><kbd>' + k + '</kbd></td><td>' + d + '</td></tr>').join('') + '</tbody></table>',
      footer: '<button class="btn" data-keys-edit>Change keys</button><span class="grow"></span><button class="btn primary" data-close>OK</button>',
      onMount: (m) => { m.querySelector('[data-keys-edit]').onclick = () => { UI.closeModal(); K.edit(); }; },
    });
  };

  /* the editor: click a key box, press the new key. Clashes swap; Backspace clears. */
  let capturing = null, redrawEditor = () => {};
  K.edit = () => {
    const body = () => '<p class="muted keys-tip">Click a key, then press the new one. If another action already uses it, the two swap. Backspace leaves it empty.</p><table class="t35 keys-t"><tbody>' +
      ['Pages', 'Play', 'Menu'].map((g) => '<tr class="keys-g"><th colspan="3">' + g + '</th></tr>' + ACTIONS.filter((a) => a.group === g).map((a) =>
        '<tr><td>' + UI.esc(a.label) + '</td><td><button type="button" class="btn sm keys-cap" data-cap="' + a.id + '">' + show(keyOf(a)) + '</button></td><td>' +
        (custom[a.id] != null ? '<button type="button" class="mini-btn" data-undo-key="' + a.id + '" title="Back to ' + show(a.key) + '">↺ ' + show(a.key) + '</button>' : '') + '</td></tr>').join('')).join('') + '</tbody></table>';
    const m = UI.modal({
      title: 'Change keys', icon: 'keyboard', body: '<div id="keysEd">' + body() + '</div>',
      footer: '<button class="btn" data-keys-reset>Reset all</button><span class="grow"></span><button class="btn primary" data-close>Done</button>',
      onMount: (root) => {
        const wrap = root.querySelector('#keysEd');
        const redraw = () => { wrap.innerHTML = body(); };
        redrawEditor = () => { if (document.body.contains(wrap)) redraw(); };
        root.querySelector('[data-keys-reset]').onclick = () => { K.reset(); redraw(); };
        wrap.addEventListener('click', (ev) => {
          const u = ev.target.closest('[data-undo-key]'); if (u) { const a = ACTIONS.find((x) => x.id === u.dataset.undoKey); const other = K.clash(a.id, a.key); if (other) { const mine = keyOf(a); if (mine === other.key) delete custom[other.id]; else custom[other.id] = mine; } K.set(a.id, a.key); redraw(); return; }
          const b = ev.target.closest('[data-cap]'); if (!b) return;
          wrap.querySelectorAll('.keys-cap.listening').forEach((x) => { x.classList.remove('listening'); x.textContent = show(K.keyFor(x.dataset.cap)); });
          capturing = b.dataset.cap; b.classList.add('listening'); b.textContent = 'Press a key…';
        });
      },
    });
    return m;
  };
  /* key capture for the editor: before everything else, and only while a box is listening */
  window.addEventListener('keydown', (e) => {
    if (!capturing) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const id = capturing; const k = norm(e.key);
    if (k === 'escape') { capturing = null; const w = document.getElementById('keysEd'); if (w) w.querySelectorAll('.keys-cap').forEach((x) => { x.classList.remove('listening'); x.textContent = show(K.keyFor(x.dataset.cap)); }); return; }
    if (['shift', 'control', 'alt', 'meta', 'capslock'].includes(k)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) { UI.toast({ text: 'Single keys only', sub: 'Ctrl and Alt combinations belong to the app and Windows.', kind: 'warn' }); return; }
    if (RESERVED.has(k)) { UI.toast({ text: show(k) + ' is taken', sub: 'Number keys, − = [ ] Esc Enter Tab and Space are fixed (hotbar, menu).', kind: 'warn' }); return; }
    capturing = null;
    if (k === 'backspace' || k === 'delete') K.set(id, '');
    else {
      const other = K.clash(id, k);
      if (other) { const mine = K.keyFor(id); custom[other.id] = mine; if (mine === other.key) delete custom[other.id]; }
      K.set(id, k);
      if (other) UI.toast({ text: show(k) + ' moved', sub: other.label + ' is now ' + show(K.keyFor(other.id)) + '.', kind: 'gold' });
    }
    redrawEditor();
  }, true);

  /* top bar strip */
  K.paint = () => {
    let bar = document.getElementById('keysBar');
    const top = document.querySelector('#app>.topbar') || document.querySelector('.topbar'); if (!top) return;
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'keysBar'; bar.className = 'keys-bar'; bar.setAttribute('aria-label', 'Keyboard shortcuts');
      const cmd = top.querySelector('#cmdForm'); top.insertBefore(bar, cmd || null);
      bar.addEventListener('click', (e) => {
        const g = e.target.closest('[data-kgo]'); if (g) { if (window.RPGNav && window.App && window.App.ch) window.RPGNav.go(ROUTES[g.dataset.kgo]); return; }
        if (e.target.closest('[data-kedit]')) K.help();
      });
    }
    const hasChar = !!(window.App && window.App.ch);
    bar.hidden = !hasChar;
    bar.innerHTML = ACTIONS.filter((a) => a.bar).map((a) => '<button type="button" class="kchip" data-kgo="' + a.id + '" title="' + UI.esc(a.label) + ' (' + show(keyOf(a)) + ')"><kbd>' + show(keyOf(a)) + '</kbd><span>' + a.short + '</span></button>').join('') +
      '<button type="button" class="kchip kedit" data-kedit title="All keyboard shortcuts, and change them"><kbd>?</kbd><span>Keys</span></button>';
  };


  /* ? opens the list (rebinding ? goes through the translator above) */
  document.addEventListener('keydown', (e) => {
    if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || !(window.App && window.App.ch)) return;
    if (document.getElementById('modalRoot') && document.getElementById('modalRoot').classList.contains('open')) return;
    e.preventDefault(); e.stopImmediatePropagation(); K.help();
  });

  /* paint after every render: the top bar is rebuilt with the character */
  const hook = () => {
    if (!window.UI || !window.UI.render || window.UI.render.__keys) return false;
    const old = window.UI.render; window.UI.render = function () { const r = old.apply(this, arguments); try { K.paint(); } catch (e) { /* never break a render */ } return r; }; window.UI.render.__keys = true; return true;
  };
  if (!hook()) document.addEventListener('DOMContentLoaded', hook);
  setTimeout(() => { hook(); try { K.paint(); } catch (e) { /* not ready */ } }, 0);
})();
