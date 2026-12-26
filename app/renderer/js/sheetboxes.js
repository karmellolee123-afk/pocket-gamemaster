/* Sheet boxes: every card on the Sheet (Ability Scores, Defense, Race, Classes…)
   can be dragged by its title and resized from its bottom-right corner, like the
   old Field boxes. Until you move something, cards flow normally; the first drag
   in a group pins that group's cards where they are. Lock and Reset sit at the top. */
(() => {
  const UI = window.UI, App = () => window.App;
  const SB = {};
  const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const state = (ch) => (ch.sheetBoxes && typeof ch.sheetBoxes === 'object' ? ch.sheetBoxes : (ch.sheetBoxes = { lock: false, c: {} }));
  // any card-like box on any page; its parent is the group it moves within
  const BOX = 'section.s35-card, section.panel, section.set-card, section.rpg-panel, section.b-sheet, section.b-inv';
  const headOf = (el) => el.querySelector(':scope > h3, :scope > h2, :scope > h4, :scope > header h3, :scope > header h2, :scope > .card-head h3');
  // any titled section counts as a box, so new boxes added later work automatically (only the outermost one)
  const isBox = (el) => {
    if (!el || el.nodeType !== 1 || !el.matches) return false;
    if (el.matches(BOX)) return true;
    if (el.tagName !== 'SECTION' || !headOf(el)) return false;
    const up = el.parentElement && el.parentElement.closest(BOX + ', section'); return !(up && isBox(up));
  };
  const boxesOf = (grid) => [...grid.children].filter(isBox);
  // a stable name for a box: its id-like data attribute, or its title without counts, badges, scene names or buttons
  const keyOf = (el, i) => {
    const d = el.dataset || {}; const id = d.ip || d.panel || d.box || d.boxId; if (id) return 'b-' + slug(id);
    const h = headOf(el) || el.querySelector('h3, h2, h4'); if (!h) return 'box' + (i || 0);
    const c = h.cloneNode(true); c.querySelectorAll('small, b, button, .badge, .count, .pill, svg, kbd, i').forEach((x) => x.remove());
    return slug(c.textContent.replace(/[0-9]+(\s*[\/:·–-]\s*[0-9]+)*/g, ' ')) || 'box' + (i || 0);
  };
  const oldKeyOf = (el) => { const h = el.querySelector('h3, h2, h4'); return h ? slug(h.textContent) : ''; };
  const boxKey = keyOf;
  const grids = () => {
    const out = [];
    for (const el of document.querySelectorAll('#board section, #board ' + BOX.split(', ').join(', #board '))) {
      if (!isBox(el) || el.closest('.modal, .tt-surface, .lay-flow, #layFree, .set-screen')) continue;
      const p = el.parentElement; if (p && !out.includes(p)) out.push(p);
    }
    return out;
  };
  const pageKey = () => { try { return (window.RPGNav && window.RPGNav.route()) || UI.state.tab; } catch (e) { return UI.state.tab; } };
  const gridKey = (grid) => pageKey() + '|' + (grid.id || (grid.closest('[id]') || {}).id || 'main') + '|' + grids().indexOf(grid);
  // pin a group's cards at the spots they currently occupy
  const measure = (grid) => {
    const base = grid.getBoundingClientRect(), b = {};
    boxesOf(grid).forEach((el, i) => { const r = el.getBoundingClientRect(); b[boxKey(el, i)] = { x: Math.round(r.left - base.left), y: Math.round(r.top - base.top), w: Math.round(r.width) }; });
    return b;
  };

  // shortest column the first time; after that a box keeps its column, so it never hops sides when something changes height
  const placeMemo = new Map();
  const pickCol = (el, n, span, cols) => {
    const mk = pageKey() + '|' + (el.dataset.sbKey || el.dataset.pinKey || ''), m = placeMemo.get(mk);
    if (m && m.n === n && m.c + span <= n) return m.c;
    let c = 0, best = Infinity; for (let i = 0; i + span <= n; i++) { const y = Math.max(...cols.slice(i, i + span)); if (y < best - 0.5) { best = y; c = i; } }
    placeMemo.set(mk, { n, c }); return c;
  };
  const place = (grid, rec) => {
    const cw = grid.clientWidth || grid.getBoundingClientRect().width;
    grid.classList.add('sb-free');
    let bottom = 0;
    const unplaced = [];
    const gap = 12, n = Math.max(1, Math.floor((cw + gap) / (330 + gap))), colW = (cw - (n - 1) * gap) / n;
    const saved = [];
    boxesOf(grid).forEach((el, i) => {
      const k = boxKey(el, i), p = rec.b[k];
      el.dataset.sbKey = k;
      if (!p) { unplaced.push(el); return; }
      // a saved size is a cap, not a fixed height: shorter content no longer leaves a big empty box
      el.style.height = ''; el.style.maxHeight = p.h ? p.h + 'px' : '';
      saved.push({ el, x: p.x || 0, y: p.y || 0, w: p.w || 320 });
    });
    // the columns you arranged: boxes whose left edges line up share a column
    const lefts = []; for (const b of [...saved].sort((a, c) => a.x - c.x)) if (!lefts.length || b.x - lefts[lefts.length - 1] > 60) lefts.push(b.x);
    for (const b of saved) { b.c = 0; for (let i = 0; i < lefts.length; i++) if (b.x >= lefts[i] - 60) b.c = i; }
    const savedW = Math.max(...saved.map((b) => b.x + b.w), 1);
    const sameCols = lefts.length === n;
    // order = column by column, top to bottom, the way you read your layout
    saved.sort((a, c) => (sameCols ? a.c - c.c : 0) || a.y - c.y || a.x - c.x);
    const cols = new Array(n).fill(0);
    for (const b of saved) {
      // tables that need room (Skills) take two columns when there are three or more
      const span = n > 1 && b.w > savedW * 0.75 ? n : (n > 1 && b.w > (savedW / Math.max(1, lefts.length)) * 1.6) || (n >= 3 && b.el.querySelector('.sk35')) ? Math.min(2, n) : 1;
      let c = 0;
      if (sameCols) c = Math.min(b.c, n - span);
      else c = pickCol(b.el, n, span, cols);
      const top = Math.max(...cols.slice(c, c + span));
      b.el.style.left = Math.round(c * (colW + gap)) + 'px'; b.el.style.width = Math.floor(colW * span + gap * (span - 1)) + 'px'; b.el.style.top = top + 'px';
      const h = b.el.offsetHeight; for (let i = c; i < c + span; i++) cols[i] = top + h + gap;
      bottom = Math.max(bottom, top + h);
      if (!b.el._sbObserved) { b.el._sbObserved = true; ro.observe(b.el); } // a box that grows pushes the ones under it down
    }
    // cards that appeared after the layout was saved fill the columns too
    for (const el of unplaced) {
      el.style.height = ''; el.style.maxHeight = '';
      const c = pickCol(el, n, 1, cols), top = cols[c];
      el.style.left = Math.round(c * (colW + gap)) + 'px'; el.style.top = top + 'px'; el.style.width = Math.floor(colW) + 'px';
      cols[c] = top + el.offsetHeight + gap; bottom = Math.max(bottom, cols[c] - gap);
      if (!el._sbObserved) { el._sbObserved = true; ro.observe(el); }
    }
    grid.style.height = (bottom + 4) + 'px';
  };
  const fitHeight = (grid) => { let bottom = 0; for (const el of boxesOf(grid)) bottom = Math.max(bottom, el.offsetTop + el.offsetHeight); grid.style.height = (bottom + 4) + 'px'; };

  // flush packing: drop every card into the shortest column (no CSS columns, so inner layouts stay correct)
  // (.ab-grid is not packed: its heading rows span the whole width and CSS grid already fills the screen)
  const PACK = [['.gl-grid', 360], ['.s35-grid.wide', 380], ['.s35-grid', 330], ['.gm-grid', 340], ['.dm-party', 280]];
  const ro = new ResizeObserver(() => queue());
  const colMemo = new Map();
  const pack = (box, minW) => {
    const kids = [...box.children].filter((el) => el.nodeType === 1 && !el.classList.contains('sb-bar') && getComputedStyle(el).display !== 'none');
    if (kids.length < 2) { box.classList.remove('sb-pack'); kids.forEach((k) => { k.classList.remove('sb-packed'); k.style.left = k.style.top = k.style.width = ''; }); box.style.height = ''; return; }
    box.classList.add('sb-pack');
    const gap = 12, cw = box.clientWidth; if (!cw) return;
    const n = Math.max(1, Math.floor((cw + gap) / (minW + gap))), w = (cw - (n - 1) * gap) / n, cols = new Array(n).fill(0);
    for (const el of kids) {
      el.classList.add('sb-packed');
      const span = el.classList.contains('span2') || (n >= 3 && el.querySelector('.sk35')) ? Math.min(2, n) : 1;
      let best = 0, bestY = Infinity;
      const mk = pageKey() + '|' + minW + '|' + (el.dataset.sbKey || el.dataset.pinKey || boxKey(el, 0)), mem = colMemo.get(mk);
      if (mem && mem.n === n && mem.c + span <= n) { best = mem.c; bestY = Math.max(...cols.slice(best, best + span)); }
      else { for (let c = 0; c + span <= n; c++) { const y = Math.max(...cols.slice(c, c + span)); if (y < bestY - 0.5) { bestY = y; best = c; } } colMemo.set(mk, { n, c: best }); }
      el.style.width = (w * span + gap * (span - 1)) + 'px'; el.style.left = (best * (w + gap)) + 'px'; el.style.top = bestY + 'px';
      const h = el.offsetHeight; for (let c = best; c < best + span; c++) cols[c] = bestY + h + gap;
      if (!el._sbObserved) { el._sbObserved = true; ro.observe(el); }
    }
    box.style.height = Math.max(0, Math.max(...cols) - gap) + 'px';
  };
  const hiddenKey = (el, i) => pageKey() + '|' + (el.dataset.sbKey || boxKey(el, i));
  SB.boxMenu = (anchor) => {
    const ch = App().ch; if (!ch) return; const st = state(ch); st.hidden = st.hidden || {};
    document.querySelector('.sb-menu')?.remove();
    const list = []; for (const g of grids()) boxesOf(g).forEach((el, i) => { const k = hiddenKey(el, i), h = el.querySelector('h3, h2, h4'); list.push({ k, name: (h ? h.textContent : 'Box').trim() }); });
    const m = document.createElement('div'); m.className = 'sb-menu';
    m.innerHTML = '<b>Boxes on this page</b>' + (list.length ? list.map((x) => '<label><input type="checkbox" data-sb-k="' + x.k.replace(/"/g, '&quot;') + '"' + (st.hidden[x.k] ? '' : ' checked') + '> ' + x.name.replace(/</g, '&lt;') + '</label>').join('') : '<p>No boxes here.</p>');
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect(); m.style.top = (r.bottom + 6) + 'px'; m.style.left = Math.max(8, Math.min(window.innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth)) + 'px';
    m.addEventListener('change', (e) => { const cb = e.target.closest('[data-sb-k]'); if (!cb) return; const k = cb.dataset.sbK; App().edit((c) => { const s2 = state(c); s2.hidden = s2.hidden || {}; if (cb.checked) delete s2.hidden[k]; else s2.hidden[k] = true; }, { undo: false }); });
    setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (!m.contains(e.target) && !e.target.closest('[data-sb="boxes"]')) { m.remove(); document.removeEventListener('pointerdown', off, true); } }, true), 0);
  };

  SB.apply = () => {
    const ch = App().ch; if (!ch) return;
    const board = document.getElementById('board'); if (!board) return;
    const gs = grids();
    const st = state(ch);
    if (!board.querySelector('.sb-bar')) {
      const bar = document.createElement('div'); bar.className = 'sb-bar';
      // one quiet button until you choose to rearrange; then the tools (and the drag handles, pins and ×) appear
      bar.innerHTML = SB.editing
        ? '<span class="sb-tip">Drag a box by its title · resize from its corner · 📌 puts a box on the Combat screen</span><button type="button" class="btn sm ghost" data-sb="boxes">' + UI.icon('stack') + ' Show / hide boxes</button><button type="button" class="btn sm ghost" data-sb="reset">Reset this page</button><button type="button" class="btn sm" data-sb="edit">Done</button>'
        : '<button type="button" class="btn sm ghost sb-custom" data-sb="edit" title="Move, resize, hide or pin the boxes on this page">' + UI.icon('stack') + ' Customize layout</button>';
      const host = board.querySelector('.s35-body') || board; if (gs.length) host.prepend(bar);
    }
    document.body.classList.toggle('sb-locked', !SB.editing);
    for (const grid of gs) {
      for (const el of boxesOf(grid)) { el.classList.add('sb-box'); } for (const el of boxesOf(grid)) if (!el.querySelector(':scope > .sb-rs')) { const r = document.createElement('i'); r.className = 'sb-rs'; r.setAttribute('aria-hidden', 'true'); el.appendChild(r); }
      st.hidden = st.hidden || {};
      boxesOf(grid).forEach((el, i) => {
        el.dataset.sbKey = el.dataset.sbKey || boxKey(el, i);
        el.classList.toggle('sb-hidden', !!st.hidden[hiddenKey(el, i)]);
        // 📌 put this box on the home screen (or take it off)
        { const route = pageKey(), onHome = route === 'glance', pk = onHome ? el.dataset.pinKey : (el.dataset.sbKey || boxKey(el, i)), pr = onHome ? el.dataset.pinRoute : route;
          if (pk && pr && pr !== 'glance' && !el.querySelector(':scope > .sb-pin')) { const pins = App().ch.homePins || []; const on = pins.some((x) => x.route === pr && x.key === pk); const pb = document.createElement('button'); pb.type = 'button'; pb.className = 'sb-pin' + (on ? ' on' : ''); pb.dataset.pinR = pr; pb.dataset.pinK = pk; pb.title = on ? 'Take this box off the home screen' : 'Pin this box to the home screen'; pb.setAttribute('aria-label', pb.title); pb.textContent = '📌'; el.appendChild(pb); } }
        if (!el.querySelector(':scope > .sb-hide')) { const hb = document.createElement('button'); hb.type = 'button'; hb.className = 'sb-hide'; hb.title = 'Hide this box (bring it back with Show / hide boxes)'; hb.setAttribute('aria-label', 'Hide this box'); hb.textContent = '×'; hb.dataset.sbHide = hiddenKey(el, i); el.appendChild(hb); }
      });
      const rec = st.c[gridKey(grid)];
      if (rec && rec.b) place(grid, rec);
    }
    // pack every card wall that hasn't been arranged by hand
    for (const [sel, w] of PACK) for (const box of document.querySelectorAll('#board ' + sel)) { if (box.classList.contains('sb-free') || box.closest('.modal')) continue; pack(box, w); }
  };

  const save = (grid) => {
    const key = gridKey(grid), b = {};
    boxesOf(grid).forEach((el, i) => { const k = el.dataset.sbKey || boxKey(el, i); b[k] = { x: parseInt(el.style.left, 10) || 0, y: parseInt(el.style.top, 10) || 0, w: parseInt(el.style.width, 10) || el.offsetWidth }; const hh = el.style.height || el.style.maxHeight; if (hh) b[k].h = parseInt(hh, 10); });
    App().edit((c) => { state(c).c[key] = { b, cw: grid.clientWidth }; }, { undo: false });
  };

  const freeze = (grid) => {
    if (grid.classList.contains('sb-free')) return;
    const b = measure(grid);
    place(grid, { b });
  };

  // dragging and resizing
  let op = null, swallowClick = false;
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const ch = App().ch; if (!ch || !SB.editing) return;
    const t = e.target; if (!t.closest) return;
    if (!t.closest('#board') || t.closest('.modal, .tt-surface')) return;
    let box = t.closest('section, ' + BOX); while (box && !isBox(box)) box = box.parentElement && box.parentElement.closest('section, ' + BOX); if (!box || box.closest('.modal')) return;
    const grid = box.parentElement; if (!grid) return;
    if (t.closest('.sb-hide') || t.closest('.sb-pin')) return;
    const rs = t.closest('.sb-rs');
    const head = !rs && t.closest('h3, h2, h4, .gm-head');
    if (!rs && !(head && box.contains(head))) return;
    if (!rs && t.closest('button, input, select, textarea, a')) return; // buttons in a title still work
    op = { kind: rs ? 'size' : 'move', grid, box, sx: e.clientX, sy: e.clientY, started: false };
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (!op) return;
    const dx = e.clientX - op.sx, dy = e.clientY - op.sy;
    if (!op.started) {
      if (Math.hypot(dx, dy) < 5) return;
      op.started = true; freeze(op.grid);
      op.x0 = parseInt(op.box.style.left, 10) || 0; op.y0 = parseInt(op.box.style.top, 10) || 0;
      op.w0 = op.box.offsetWidth; op.h0 = op.box.offsetHeight; op.box.style.maxHeight = '';
      op.box.classList.add(op.kind === 'move' ? 'sb-moving' : 'sb-sizing');
      document.body.classList.add('sb-busy');
    }
    e.preventDefault();
    const cw = op.grid.clientWidth;
    if (op.kind === 'move') {
      const x = Math.max(0, Math.min(cw - op.box.offsetWidth, op.x0 + dx)), y = Math.max(0, op.y0 + dy);
      op.box.style.left = x + 'px'; op.box.style.top = y + 'px';
    } else {
      const w = Math.max(180, Math.min(cw - (parseInt(op.box.style.left, 10) || 0), op.w0 + dx)), h = Math.max(80, op.h0 + dy);
      op.box.style.width = w + 'px'; op.box.style.height = h + 'px';
    }
    fitHeight(op.grid);
  });
  window.addEventListener('pointerup', () => {
    if (!op) return;
    const o = op; op = null;
    if (!o.started) return;
    o.box.classList.remove('sb-moving', 'sb-sizing'); document.body.classList.remove('sb-busy');
    swallowClick = true; setTimeout(() => { swallowClick = false; }, 0);
    save(o.grid);
  });
  // a drag that ends on a title must not also click it (titles can fold a box)
  document.addEventListener('click', (e) => { if (swallowClick) { e.stopPropagation(); e.preventDefault(); swallowClick = false; } }, true);

  document.addEventListener('click', (e) => {
    const pb = e.target.closest && e.target.closest('[data-pin-r]');
    if (pb) { e.stopPropagation(); e.preventDefault(); const r = pb.dataset.pinR, k = pb.dataset.pinK; let added = false;
      App().edit((c) => { c.homePins = Array.isArray(c.homePins) ? c.homePins : []; const i = c.homePins.findIndex((x) => x.route === r && x.key === k); if (i >= 0) c.homePins.splice(i, 1); else { c.homePins.push({ route: r, key: k }); added = true; } }, { undo: false });
      UI.toast && UI.toast({ text: added ? 'Pinned to home' : 'Taken off home', sub: added ? 'Press Esc to see it on your home screen.' : '', kind: 'gold' }); return; }
    const hb = e.target.closest && e.target.closest('[data-sb-hide]');
    if (hb) { e.stopPropagation(); e.preventDefault(); const k = hb.dataset.sbHide; App().edit((c) => { const s2 = state(c); s2.hidden = s2.hidden || {}; s2.hidden[k] = true; }, { undo: false }); UI.toast && UI.toast({ text: 'Box hidden', sub: 'Bring it back with Customize layout → Show / hide boxes.', kind: 'fade' }); return; }
    const b = e.target.closest && e.target.closest('[data-sb]'); if (!b) return;
    e.stopPropagation();
    if (b.dataset.sb === 'boxes') { SB.boxMenu(b); return; }
    if (b.dataset.sb === 'edit') { SB.editing = !SB.editing; UI.renderBoard(); return; }
    if (b.dataset.sb === 'lock') { App().edit((c) => { const s = state(c); s.lock = !s.lock; }, { undo: false }); }
    else if (b.dataset.sb === 'reset') { const pk = pageKey(); App().edit((c) => { const s = state(c); for (const k of Object.keys(s.c)) if (k.startsWith(pk + '|')) delete s.c[k]; }, { undo: false }); UI.toast && UI.toast({ text: 'Boxes back in their places', kind: 'gold' }); }
  });

  // re-apply after every board render
  const prev = UI.renderBoard;
  // keep the page and every scrolling box exactly where they were, measured after the boxes are back in place
  const scrollers = () => [...document.querySelectorAll('#board [data-sb-key], #board .tn-list, #board .sk35')].filter((el) => el.scrollHeight > el.clientHeight + 1);
  const skey = (el) => (el.closest('[data-sb-key]') || {}).dataset?.sbKey + '|' + el.className;
  UI.renderBoard = function () {
    const board = document.getElementById('board'), top = board ? board.scrollTop : 0, inner = {};
    try { for (const el of scrollers()) inner[skey(el)] = el.scrollTop; } catch (e) { /* nothing to keep */ }
    const r = prev.apply(this, arguments);
    try { SB.apply(); } catch (err) { console.warn('sheetboxes', err); }
    try {
      if (board && board.scrollTop !== top && UI.state.tab === SB._lastTab) board.scrollTop = top;
      for (const el of document.querySelectorAll('#board [data-sb-key], #board .tn-list, #board .sk35')) { const v = inner[skey(el)]; if (v) el.scrollTop = v; }
    } catch (e) { /* ignore */ }
    SB._lastTab = UI.state.tab;
    return r;
  };
  window.addEventListener('resize', () => { try { SB.apply(); } catch (e) {} });
  // the page can also be rebuilt by other modules: watch the board and re-apply once per frame
  let queued = false;
  const queue = () => { if (queued || op) return; queued = true; requestAnimationFrame(() => { queued = false; try { SB.apply(); } catch (e) { console.warn('sheetboxes', e); } }); };
  const watch = () => { const board = document.getElementById('board'); if (!board) return setTimeout(watch, 200); new MutationObserver((muts) => { if (muts.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && !(n.classList && (n.classList.contains('sb-rs') || n.classList.contains('sb-bar')))))) queue(); }).observe(board, { childList: true, subtree: true }); queue(); };
  watch();

  SB.keyOf = keyOf; SB.oldKeyOf = oldKeyOf; SB.isBox = isBox;
  window.SheetBoxes = SB;
})();
