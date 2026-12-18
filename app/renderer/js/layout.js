/* Movable boxes for the Battle board.
   Until a box is moved, panels sit in three tidy columns. The first drag "freezes" the layout: every panel gets a
   position, and from then on each one can be dragged (snapping to a 16px grid, hold Alt to place freely),
   resized from its corner, minimized, made see-through or hidden. Layouts are saved per character as presets. */
(function () {
'use strict';
const E = window.Engine, UI = (window.UI = window.UI || {});
const esc = (s) => UI.esc(s), icon = (n) => UI.icon(n), glyph = (n) => UI.glyph(n);
const L = (UI.Layout = { panels: {} });
const GRID = 16;

/* spec: { title, icon, col (1-3), order, render(ch,V) -> html, head(ch,V) -> html, show(ch,V) -> bool, min: minimized by default } */
L.register = (id, spec) => { L.panels[id] = Object.assign({ col: 2, order: 50 }, spec); };

function st(ch) {
  ch.ui = ch.ui || {};
  const s = (ch.ui.layout = ch.ui.layout || {});
  if (!s.presets || typeof s.presets !== 'object') s.presets = {};
  if (!s.active) s.active = 'Default';
  if (!s.presets[s.active]) s.presets[s.active] = { frozen: false, p: {} };
  if (s.snap === undefined) s.snap = true;
  return s;
}
const cur = (ch) => { const s = st(ch); return s.presets[s.active]; };
const rec = (ch, id) => { const c = cur(ch); c.p[id] = c.p[id] || {}; return c.p[id]; };
L.state = st;

function visiblePanels(ch, V) {
  const c = cur(ch);
  return Object.entries(L.panels).filter(([id, sp]) => {
    const r = c.p[id] || {};
    if (r.hide) return false;
    if (r.hide === undefined && sp.hidden) return false;
    return sp.show ? sp.show(ch, V) : true;
  });
}

function panelHtml(ch, V, id, sp, r, style) {
  const min = r.min !== undefined ? r.min : !!sp.min;
  const head = sp.head ? sp.head(ch, V) : '';
  const s = st(ch);
  return '<section class="panel pnl' + (min ? ' minimized' : '') + (s.lock ? ' locked' : '') + '" data-panel="' + esc(id) + '"' + (style ? ' style="' + style + '"' : '') + '>' +
    '<h2 class="pnl-h" data-pdrag="' + esc(id) + '"' + (s.lock ? '' : ' title="Drag to move"') + '>' + icon(sp.icon || 'scroll-unfurled') + '<span class="pnl-t">' + esc(typeof sp.title === 'function' ? sp.title(ch, V) : sp.title) + '</span>' + (sp.sub ? '<small>' + esc(sp.sub(ch, V) || '') + '</small>' : '') + '<span class="grow"></span>' + head +
    '<button type="button" class="pnl-b" data-a="pnl-min" data-id="' + esc(id) + '" aria-label="' + (min ? 'Expand' : 'Minimize') + '" title="' + (min ? 'Expand' : 'Minimize') + '">' + (min ? '▢' : '–') + '</button>' +
    '<button type="button" class="pnl-b" data-a="pnl-menu" data-id="' + esc(id) + '" aria-label="Box options" title="Box options">⋯</button></h2>' +
    (min ? '' : '<div class="pnl-body">' + sp.render(ch, V) + '</div>') +
    (min || s.lock || !cur(ch).frozen ? '' : '<i class="pnl-rs" data-presize="' + esc(id) + '" aria-hidden="true"></i>') + '</section>';
}

L.render = (ch, V) => {
  const s = st(ch), c = cur(ch);
  const list = visiblePanels(ch, V);
  const narrow = (document.getElementById('board') || {}).clientWidth < 860;
  let h = toolbar(ch);
  if (!c.frozen || narrow) {
    const cols = [[], [], []];
    for (const [id, sp] of list) cols[Math.max(0, Math.min(2, (sp.col || 2) - 1))].push([id, sp]);
    for (const col of cols) col.sort((a, b) => a[1].order - b[1].order);
    h += '<div class="battle lay-flow">' + cols.map((col, i) => '<div class="col c' + (i + 1) + '">' + col.map(([id, sp]) => panelHtml(ch, V, id, sp, c.p[id] || {}, (c.p[id] || {}).op ? 'opacity:' + c.p[id].op : '')).join('') + '</div>').join('') + '</div>';
    return h;
  }
  let maxY = 0;
  const body = list.map(([id, sp]) => {
    const r = c.p[id] || {};
    const x = Math.max(0, Number(r.x) || 0), y = Math.max(0, Number(r.y) || 0);
    const w = Math.max(220, Number(r.w) || 320);
    maxY = Math.max(maxY, y + (r.h || 260));
    const style = 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;' + (r.h && !r.min ? 'height:' + r.h + 'px;' : '') + (r.op ? 'opacity:' + r.op + ';' : '') + 'z-index:' + (Number(r.z) || 1);
    return panelHtml(ch, V, id, sp, r, style);
  }).join('');
  return h + '<div class="lay-free" id="layFree" style="min-height:' + (maxY + 40) + 'px">' + body + '</div>';
};

function toolbar(ch) {
  const s = st(ch);
  return '<div class="lay-bar"><button type="button" class="mini-btn" data-a="lay-presets" title="Saved layouts">' + icon('jigsaw-box') + esc(s.active) + ' ▾</button>' +
    '<button type="button" class="mini-btn' + (s.lock ? ' on' : '') + '" data-a="lay-lock" title="' + (s.lock ? 'Unlock the layout' : 'Lock the layout so nothing moves by accident') + '">' + icon(s.lock ? 'padlock' : 'padlock-open') + (s.lock ? 'Locked' : 'Lock') + '</button>' +
    '<button type="button" class="mini-btn" data-a="lay-panels" title="Show or hide boxes">' + icon('stack') + 'Boxes</button></div>';
}

/* after the board is drawn: size the free canvas to its tallest panel */
L.after = () => {
  const free = document.getElementById('layFree'); if (!free) return;
  let maxB = 0; for (const p of free.querySelectorAll('.pnl')) maxB = Math.max(maxB, p.offsetTop + p.offsetHeight);
  free.style.minHeight = (maxB + 40) + 'px';
};

/* the first drag turns the flowing columns into fixed positions, measured from what's on screen */
function freeze(ch) {
  const c = cur(ch); if (c.frozen) return;
  const flow = document.querySelector('#board .lay-flow'); if (!flow) return;
  const base = flow.getBoundingClientRect();
  let z = 1;
  for (const el of flow.querySelectorAll('.pnl')) {
    const r = el.getBoundingClientRect();
    const p = rec(ch, el.dataset.panel);
    p.x = Math.round((r.left - base.left) / GRID) * GRID; p.y = Math.round((r.top - base.top) / GRID) * GRID;
    p.w = Math.round(r.width); p.z = z++;
  }
  c.frozen = true;
}

let drag = null;
function onDown(e) {
  if (e.button !== 0) return;
  const ch = window.App.ch; if (!ch) return;
  const s = st(ch);
  const rs = e.target.closest('[data-presize]');
  const hd = !rs && e.target.closest('[data-pdrag]');
  if ((!rs && !hd) || s.lock) return;
  if (hd && e.target.closest('button, input, select, a, [data-a]:not([data-pdrag])')) return;
  const id = (rs || hd).dataset.presize || (rs || hd).dataset.pdrag;
  if (!cur(ch).frozen) {
    if ((document.getElementById('board') || {}).clientWidth < 860) return;
    freeze(ch); window.App.render({ board: true });
  }
  const el = document.querySelector('#layFree .pnl[data-panel="' + CSS.escape(id) + '"]'); if (!el) return;
  e.preventDefault();
  const r = rec(ch, id);
  const maxZ = Math.max(1, ...Object.values(cur(ch).p).map((x) => Number(x.z) || 1));
  r.z = maxZ + 1; el.style.zIndex = r.z;
  drag = { id, el, mode: rs ? 'size' : 'move', sx: e.clientX, sy: e.clientY, x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
  el.classList.add('dragging');
  document.body.classList.add('lay-dragging');
}
function onMove(e) {
  if (!drag) return;
  const ch = window.App.ch; const s = st(ch);
  const snap = (v) => (s.snap && !e.altKey ? Math.round(v / GRID) * GRID : Math.round(v));
  const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
  if (drag.mode === 'move') {
    const free = document.getElementById('layFree');
    const maxX = Math.max(0, (free ? free.clientWidth : 1200) - 120);
    drag.el.style.left = Math.max(0, Math.min(maxX, snap(drag.x + dx))) + 'px';
    drag.el.style.top = Math.max(0, snap(drag.y + dy)) + 'px';
  } else {
    drag.el.style.width = Math.max(220, snap(drag.w + dx)) + 'px';
    drag.el.style.height = Math.max(90, snap(drag.h + dy)) + 'px';
  }
}
function onUp() {
  if (!drag) return;
  const ch = window.App.ch; const r = rec(ch, drag.id);
  if (drag.mode === 'move') { r.x = drag.el.offsetLeft; r.y = drag.el.offsetTop; }
  else { r.w = drag.el.offsetWidth; r.h = drag.el.offsetHeight; }
  drag.el.classList.remove('dragging');
  document.body.classList.remove('lay-dragging');
  drag = null;
  window.App.quiet(() => {});
  L.after();
}

/* menus */
L.panelMenu = (id, anchor) => {
  const ch = window.App.ch; const r = rec(ch, id); const sp = L.panels[id];
  const p = UI.pop('<h4>' + esc(typeof sp.title === 'function' ? sp.title(ch, window.App.V) : sp.title) + '</h4>' +
    '<label class="fld"><span>See-through</span><input type="range" min="0.35" max="1" step="0.05" value="' + (r.op || 1) + '" id="lpOp" style="accent-color:var(--gold)"></label>' +
    '<div style="display:grid;gap:6px;margin-top:8px"><button type="button" class="btn sm" id="lpHide">' + icon('cancel') + 'Hide this box</button>' +
    (r.h ? '<button type="button" class="btn sm" id="lpAuto">Fit height to contents</button>' : '') +
    '<p class="hint" style="margin:0">Drag the title bar to move it, the corner to resize. Hold Alt to place freely instead of snapping.</p></div>', anchor);
  const box = document.querySelector('#board .pnl[data-panel="' + CSS.escape(id) + '"]');
  p.querySelector('#lpOp').addEventListener('input', (e) => { r.op = Number(e.target.value); if (r.op >= 1) delete r.op; if (box) box.style.opacity = r.op || ''; });
  p.querySelector('#lpOp').addEventListener('change', () => window.App.quiet(() => {}));
  p.querySelector('#lpHide').onclick = () => { UI.closePop(); window.App.edit(() => { r.hide = true; }, { undo: false }); UI.toast({ text: 'Box hidden', kind: 'fade', sub: 'Bring it back from Boxes at the top of the board.' }); };
  const auto = p.querySelector('#lpAuto'); if (auto) auto.onclick = () => { UI.closePop(); window.App.edit(() => { delete r.h; }, { undo: false }); };
};
L.panelsMenu = (anchor) => {
  const ch = window.App.ch; const c = cur(ch); const V = window.App.V;
  const items = Object.entries(L.panels).filter(([, sp]) => !sp.show || sp.show(ch, V) || sp.always).map(([id, sp]) => {
    const r = c.p[id] || {}; const vis = !(r.hide || (r.hide === undefined && sp.hidden));
    return '<label class="check"><input type="checkbox" data-lpv="' + esc(id) + '"' + (vis ? ' checked' : '') + '> ' + esc(typeof sp.title === 'function' ? sp.title(ch, V) : sp.title) + '</label>';
  }).join('');
  const p = UI.pop('<h4>Boxes on the board</h4><div style="display:grid;gap:6px">' + items + '</div>', anchor);
  p.addEventListener('change', (e) => { const id = e.target.dataset.lpv; if (!id) return; window.App.edit(() => { rec(ch, id).hide = !e.target.checked; }, { undo: false }); });
};
L.presetsMenu = (anchor) => {
  const ch = window.App.ch; const s = st(ch);
  const names = Object.keys(s.presets);
  const p = UI.pop('<h4>Layouts</h4><div style="display:grid;gap:6px">' + names.map((n) => '<button type="button" class="btn sm' + (n === s.active ? ' primary' : '') + '" data-lps="' + esc(n) + '">' + esc(n) + '</button>').join('') +
    '<div style="display:flex;gap:6px"><input class="in" id="lpName" placeholder="New layout name" style="min-height:32px"><button type="button" class="mini-btn" id="lpSave">Save as</button></div>' +
    '<button type="button" class="btn sm ghost" id="lpReset">Reset “' + esc(s.active) + '” to tidy columns</button>' +
    (names.length > 1 ? '<button type="button" class="btn sm ghost danger" id="lpDel">Delete “' + esc(s.active) + '”</button>' : '') +
    '<p class="hint" style="margin:0">Switch layouts any time, for example one for fighting and one for exploring.</p></div>', anchor);
  p.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lps]'); if (b) { UI.closePop(); window.App.edit(() => { s.active = b.dataset.lps; }, { undo: false }); return; }
  });
  p.querySelector('#lpSave').onclick = () => {
    const n = (p.querySelector('#lpName').value || '').trim().slice(0, 30); if (!n) return;
    UI.closePop(); window.App.edit(() => { s.presets[n] = E.clone(cur(ch)); s.active = n; }, { undo: false });
    UI.toast({ text: 'Layout “' + n + '” saved', kind: 'gold' });
  };
  p.querySelector('#lpReset').onclick = () => { UI.closePop(); window.App.edit(() => { s.presets[s.active] = { frozen: false, p: {} }; }, { undo: false }); };
  const del = p.querySelector('#lpDel'); if (del) del.onclick = () => { UI.closePop(); window.App.edit(() => { delete s.presets[s.active]; s.active = Object.keys(s.presets)[0] || 'Default'; }, { undo: false }); };
};
L.toggleMin = (id) => { const ch = window.App.ch; const sp = L.panels[id]; const r = rec(ch, id); const now = r.min !== undefined ? r.min : !!sp.min; window.App.edit(() => { r.min = !now; }, { undo: false }); };
L.toggleLock = () => { const ch = window.App.ch; const s = st(ch); window.App.edit(() => { s.lock = !s.lock; }, { undo: false }); UI.toast({ text: s.lock ? 'Layout locked' : 'Layout unlocked', kind: 'fade' }); };

L.wire = () => {
  const board = document.getElementById('board');
  board.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
};
})();
