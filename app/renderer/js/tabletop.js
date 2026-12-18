/* The tabletop: a wooden table in the middle of the Sheet where you lay out
   items, attacks, abilities and notes, and drag them wherever you like.
   Items on the table are still carried (they use the same "laid out" flag
   as the Satchel board). Click a piece to use it; × takes it off. */
(() => {
  const UI = window.UI, App = () => window.App;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => 't' + Math.random().toString(36).slice(2, 9);
  const TT = {};
  const list = (d) => (Array.isArray(d.table) ? d.table : (d.table = []));
  const itemsOf = (d) => (d.gear && d.gear.items) || [];
  const clamp = (v) => Math.max(0, Math.min(100, v));

  // find a free-ish spot for a new piece
  const spot = (t) => { const n = t.length; return { x: 6 + ((n * 13) % 84), y: 10 + (Math.floor(n / 7) * 24) % 76 }; };

  // keep the table and the items' "laid out" flag in step
  TT.sync = (d) => {
    const t = list(d), items = itemsOf(d), byId = Object.fromEntries(items.map((x) => [x.id, x]));
    for (let i = t.length - 1; i >= 0; i--) {
      const p = t[i];
      if (p.k === 'item' && (!byId[p.ref] || byId[p.ref].equipped || byId[p.ref].dropped || byId[p.ref].stored || !byId[p.ref].board)) t.splice(i, 1);
    }
    for (const it of items) if (it.board && !it.equipped && !t.some((p) => p.k === 'item' && p.ref === it.id)) t.push(Object.assign({ id: uid(), k: 'item', ref: it.id }, spot(t)));
  };

  const pieceInfo = (ch, p) => {
    const d = ch.d35;
    if (p.k === 'item') { const it = itemsOf(d).find((x) => x.id === p.ref); return it && { name: it.name + (it.qty > 1 ? ' ×' + it.qty : ''), icon: window.Body35 ? window.Body35.iconOf(it) : 'swap-bag', tip: 'item:' + it.id, color: window.Body35 && window.Body35.rarityColor ? window.Body35.rarityColor(window.Body35.rarityOf(it)) : '' }; }
    if (p.k === 'a') { const a = ch.attacks.find((x) => x.id === p.ref); return a && { name: a.name, icon: a.icon || 'broadsword', tip: 'atk:' + a.id }; }
    if (p.k === 'f') { const f = ch.features.find((x) => x.id === p.ref); return f && { name: f.name, icon: f.icon || 'upgrade', tip: 'feat:' + f.id, color: f.color }; }
    if (p.k === 'note') return { name: p.text || 'Note', icon: 'quill-ink', note: true };
    return null;
  };

  TT.html = (ch) => {
    const d = ch.d35; if (!d) return '';
    TT.sync(d);
    const pieces = list(d).map((p) => {
      const info = pieceInfo(ch, p); if (!info) return '';
      return '<div class="tt-piece' + (info.note ? ' tt-note' : '') + '" data-tt-id="' + esc(p.id) + '" style="left:' + clamp(+p.x || 0) + '%;top:' + clamp(+p.y || 0) + '%' + (info.color ? ';--ttc:' + esc(info.color) : '') + '"' + (info.tip ? ' data-tip="' + esc(info.tip) + '"' : '') + ' tabindex="0" role="button" aria-label="' + esc(info.name) + '">' +
        (info.note ? '<span class="tt-note-txt">' + esc(info.name) + '</span>' : UI.icon(info.icon) + '<span class="tt-name">' + esc(info.name) + '</span>') +
        '<i class="tt-x" data-tt-x="' + esc(p.id) + '" role="button" aria-label="Take off the table">×</i></div>';
    }).join('');
    return '<section class="tt-wrap" id="s35Table"><div class="tt-head"><h2 class="s35-merged-h">Table</h2><span class="tt-sub">Lay out anything: drag to move, click to use. Items stay carried.</span><button type="button" class="btn sm" data-tt-add="1">' + UI.glyph('plus') + ' Put something on the table</button><button type="button" class="btn sm ghost" data-tt-note="1">' + UI.icon('quill-ink') + ' Note</button>' + (list(d).length ? '<button type="button" class="btn sm ghost" data-tt-clear="1">Clear table</button>' : '') + '</div>' +
      '<div class="tt-surface" data-tt-surface="1">' + (pieces || '<p class="tt-empty">Your table is empty. Put out your gear, loot, spells or notes.</p>') + '</div></section>';
  };

  const save = (fn) => App().edit((c) => { if (c.d35) { list(c.d35); fn(c.d35, c); TT.sync(c.d35); } });

  TT.add = (k, ref, text) => save((d) => {
    const t = list(d);
    if (k === 'item') { const it = itemsOf(d).find((x) => x.id === ref); if (!it) return; if (it.equipped) { it.equipped = false; } it.board = true; it.stored = false; it.dropped = false; if (t.some((p) => p.k === 'item' && p.ref === ref)) return; }
    else if (k !== 'note' && t.some((p) => p.k === k && p.ref === ref)) return;
    t.push(Object.assign({ id: uid(), k, ref: ref || '', text: text || '' }, spot(t)));
  });
  TT.remove = (pid) => save((d) => {
    const t = list(d), i = t.findIndex((p) => p.id === pid); if (i < 0) return;
    const p = t[i]; t.splice(i, 1);
    if (p.k === 'item') { const it = itemsOf(d).find((x) => x.id === p.ref); if (it) it.board = false; }
  });

  // picker
  TT.pick = () => {
    const ch = App().ch; if (!ch || !ch.d35) return;
    const onT = new Set(list(ch.d35).map((p) => p.k + ':' + p.ref));
    const kindName = { atk: 'Attacks', item: 'Items', spell: 'Spells', sp: 'Spell-like (Sp)', su: 'Supernatural (Su)', ex: 'Extraordinary (Ex)', other: 'Feats & other' };
    const all = itemsOf(ch.d35).filter((it) => !it.dropped && !it.stored).map((it) => ({ k: 'item', ref: it.id, name: it.name, icon: window.Body35 ? window.Body35.iconOf(it) : 'swap-bag', cat: 'item' }))
      .concat(ch.attacks.map((a) => ({ k: 'a', ref: a.id, name: a.name, icon: a.icon || 'broadsword', cat: 'atk' })))
      .concat(ch.features.filter((f) => f.mode !== 'passive' && f.kind !== 'condition' && f.kind !== 'item' && !String(f.id).startsWith('sys_use_') && !(f.origin && f.origin.type === 'condition')).map((f) => ({ k: 'f', ref: f.id, name: f.name, icon: f.icon || 'upgrade', cat: window.HotPick ? window.HotPick.kindOf(f) : 'other' })))
      .filter((e) => !onT.has(e.k + ':' + e.ref)).sort((a, b) => a.name.localeCompare(b.name));
    let tab = 'all', q = '';
    const m = UI.modal({ title: 'Put on the table', icon: 'table', cls: 'wide hp-pick', body: '<div class="hp-tabs"></div><input class="in hp-q" type="search" placeholder="Search…" aria-label="Search"><div class="hp-grid"></div>' });
    const draw = () => {
      const counts = {}; for (const e of all) counts[e.cat] = (counts[e.cat] || 0) + 1;
      m.querySelector('.hp-tabs').innerHTML = [['all', 'All']].concat(Object.keys(kindName).filter((k) => counts[k]).map((k) => [k, kindName[k]])).map(([k, n]) => '<button type="button" class="hp-tab' + (k === tab ? ' on' : '') + '" data-tp-tab="' + k + '"><span>' + esc(n) + '</span><b>' + (k === 'all' ? all.length : counts[k]) + '</b></button>').join('');
      const l = all.filter((e) => (tab === 'all' || e.cat === tab) && (!q || e.name.toLowerCase().includes(q)));
      m.querySelector('.hp-grid').innerHTML = l.length ? l.map((e) => '<button type="button" class="hp-cell" data-tp-k="' + e.k + '" data-tp-ref="' + esc(e.ref) + '" title="' + esc(e.name) + '">' + UI.icon(e.icon) + '<span>' + esc(e.name) + '</span></button>').join('') : '<p class="hp-none">Nothing left to put out.</p>';
    };
    draw();
    m.querySelector('.hp-q').addEventListener('input', (ev) => { q = ev.target.value.trim().toLowerCase(); draw(); });
    m.addEventListener('click', (ev) => {
      const t = ev.target.closest('[data-tp-tab]'); if (t) { tab = t.dataset.tpTab; draw(); return; }
      const b = ev.target.closest('[data-tp-ref]'); if (!b) return;
      TT.add(b.dataset.tpK, b.dataset.tpRef);
      const i = all.findIndex((e) => e.k === b.dataset.tpK && e.ref === b.dataset.tpRef); if (i >= 0) all.splice(i, 1);
      draw(); // stay open so you can lay out several things
    });
  };

  TT.note = () => {
    const m = UI.modal({ title: 'Add a note', icon: 'quill-ink', body: '<textarea class="in" id="ttNoteTxt" rows="3" placeholder="e.g. Key from the crypt, owe Garrick 20 gp…" style="width:100%"></textarea>', footer: '<button type="button" class="btn" id="ttNoteGo">Put it on the table</button>' });
    const go = () => { const v = m.querySelector('#ttNoteTxt').value.trim(); if (v) TT.add('note', '', v.slice(0, 140)); UI.closeModal(); };
    m.querySelector('#ttNoteGo').onclick = go;
    setTimeout(() => m.querySelector('#ttNoteTxt').focus(), 30);
  };

  const use = (ch, p, el) => {
    if (p.k === 'item') { if (window.Body35) window.Body35.itemMenu(p.ref, el); return; }
    if (p.k === 'a') { if (ch.d35 && window.Dice) window.Dice.attack(ch, App().V, p.ref); else if (UI.rollCard) UI.rollCard(p.ref, el); return; }
    if (p.k === 'f') { App().useFeature(p.ref, el); return; }
    if (p.k === 'note') {
      const m = UI.modal({ title: 'Edit note', icon: 'quill-ink', body: '<textarea class="in" id="ttNoteTxt" rows="3" style="width:100%">' + esc(p.text || '') + '</textarea>', footer: '<button type="button" class="btn" id="ttNoteGo">Save</button>' });
      m.querySelector('#ttNoteGo').onclick = () => { const v = m.querySelector('#ttNoteTxt').value.trim(); save((d) => { const q = list(d).find((x) => x.id === p.id); if (q) q.text = v.slice(0, 140); }); UI.closeModal(); };
    }
  };

  // clicks
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!t.closest || !t.closest('#s35Table')) return;
    if (t.closest('[data-tt-add]')) { TT.pick(); return; }
    if (t.closest('[data-tt-note]')) { TT.note(); return; }
    if (t.closest('[data-tt-clear]')) { if (confirm('Clear everything off the table? Items go back in your pack.')) save((d) => { for (const p of list(d)) if (p.k === 'item') { const it = itemsOf(d).find((x) => x.id === p.ref); if (it) it.board = false; } d.table = []; }); return; }
    const x = t.closest('[data-tt-x]'); if (x) { e.stopPropagation(); TT.remove(x.dataset.ttX); return; }
  });
  document.addEventListener('keydown', (e) => {
    const el = e.target.closest && e.target.closest('.tt-piece'); if (!el || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); const ch = App().ch; const p = list(ch.d35).find((q) => q.id === el.dataset.ttId); if (p) use(ch, p, el);
  });

  // dragging (pointer events; a press without movement counts as a click)
  let drag = null;
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const el = e.target.closest && e.target.closest('.tt-piece'); if (!el || e.target.closest('[data-tt-x]')) return;
    const surf = el.closest('.tt-surface'); if (!surf) return;
    const r = surf.getBoundingClientRect(), er = el.getBoundingClientRect();
    drag = { el, surf, r, id: el.dataset.ttId, sx: e.clientX, sy: e.clientY, ox: e.clientX - er.left, oy: e.clientY - er.top, moved: false };
    el.setPointerCapture && el.setPointerCapture(e.pointerId);
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5) return;
    drag.moved = true; drag.el.classList.add('dragging');
    const { r, el } = drag, w = el.offsetWidth, h = el.offsetHeight;
    const x = Math.max(0, Math.min(r.width - w, e.clientX - r.left - drag.ox)), y = Math.max(0, Math.min(r.height - h, e.clientY - r.top - drag.oy));
    el.style.left = (x / r.width * 100) + '%'; el.style.top = (y / r.height * 100) + '%';
  });
  document.addEventListener('pointerup', (e) => {
    if (!drag) return;
    const d0 = drag; drag = null;
    d0.el.classList.remove('dragging');
    if (d0.moved) {
      const x = parseFloat(d0.el.style.left), y = parseFloat(d0.el.style.top);
      save((d) => { const p = list(d).find((q) => q.id === d0.id); if (p) { p.x = Math.round(x * 10) / 10; p.y = Math.round(y * 10) / 10; } });
    } else {
      const ch = App().ch; const p = list(ch.d35).find((q) => q.id === d0.id); if (p) use(ch, p, d0.el);
    }
  });

  window.Tabletop = TT;
})();
