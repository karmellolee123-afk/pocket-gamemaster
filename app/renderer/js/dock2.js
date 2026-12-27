/* dock2.js — the quick bar at the bottom, made readable (0.3.49). Works on top of the existing dock after each render:
   - Every slot shows a short name (rename it from its menu: "Rename on the bar"), so two swords aren't a guess.
   - Why a slot can't be used shows on the slot itself: a red cost you can't pay, "0" uses, or a lock.
   - Empty slots fade out until you hover the bar.
   - Resource bars carry their full names ("Fighting Spirit", "Resolve Points").
   - Hovering an ability lights up what it would spend (its resource bar and its action).
   - Action pips become labelled pills; attacks of opportunity collapse into one "AoO 1/1" pill (click to record one);
     the unlimited Free action is hidden. Hovering a pill highlights the slots that use that action.
   - Dice live behind one "Dice" button. End fight, Time and Rest sit behind (Campfire is in the top bar) "⋯" next to the main button.
   - AC / Touch / Flat-footed and saves next to your portrait; race and class move into the portrait's tooltip.
   - "All actions": everything you can do, by action type, one click to use or put on the bar. */
(() => {
  'use strict';
  const UI = window.UI, E = window.Engine;
  const esc = (s) => UI.esc(s);
  const App = () => window.App;
  const num = (v) => Number(v) || 0;
  const sgn = (v) => (v >= 0 ? '+' : '−') + Math.abs(v);
  const DK = (window.Dock2 = {});
  const ACT_ID = { standard: 'standard', move: 'move', swift: 'swift', immediate: 'immediate', full: 'full', fullround: 'full', free: 'free' };

  DK.slotInfo = (ch, V, el) => {
    const tip = el.getAttribute('data-tip') || ''; const [kind, id] = [tip.slice(0, tip.indexOf(':')), tip.slice(tip.indexOf(':') + 1)];
    if (kind === 'atk') { const a = (ch.attacks || []).find((x) => x.id === id); return a ? { id, name: a.name, act: 'standard', kind } : null; }
    if (kind === 'feat') { const f = (ch.features || []).find((x) => x.id === id); if (!f) return null; const fv = (V.feats || {})[f.id] || {}; return { id, name: f.name, act: ACT_ID[String(f.action || '').toLowerCase()] || (f.mode === 'toggle' ? 'toggle' : ''), kind, f, fv }; }
    return null;
  };
  DK.label = (ch, info) => String((ch.slotLabels && ch.slotLabels[info.id]) || info.name || '').replace(/\s*\((ex|su|sp)\)\s*$/i, '');

  const decorateSlots = (dock, ch, V) => {
    dock.querySelectorAll('.slot').forEach((el) => {
      if (el.classList.contains('empty')) return;
      const info = DK.slotInfo(ch, V, el); if (!info) return;
      if (info.act) el.dataset.act = info.act;
      if (info.fv && info.fv.costs && info.fv.costs.length) { el.dataset.costPool = info.fv.costs[0].pool; const c = info.fv.costs[0]; if (c.ok === false) { const cost = el.querySelector('.cost'); if (cost) cost.classList.add('short'); el.classList.add('cant-pay'); } }
      if (info.fv && info.fv.usesLeft === 0) el.classList.add('no-uses');
      if (!el.querySelector('.sl-n')) { const n = document.createElement('span'); n.className = 'sl-n'; n.textContent = DK.label(ch, info); el.appendChild(n); }
    });
  };
  const decoratePools = (dock, ch) => {
    dock.querySelectorAll('.pools .pool').forEach((p) => {
      const lbl = p.querySelector('.lbl'); const any = p.querySelector('[data-pool]'); const id = any && any.getAttribute('data-pool');
      const pool = id && (ch.pools || []).find((x) => x.id === id); if (!pool) return;
      p.dataset.poolId = id;
      if (lbl && !lbl.dataset.full) { lbl.dataset.full = '1'; lbl.title = pool.name; lbl.innerHTML = '<b class="l-full">' + esc(pool.name) + '</b><b class="l-abbr">' + esc(pool.abbr || pool.name) + '</b>'; }
    });
  };
  const decorateActions = (dock, ch, V) => {
    const row = dock.querySelector('.acts-row'); if (!row) return;
    row.querySelectorAll('.rpg-act-group').forEach((g) => {
      const pip = g.querySelector('[data-a="apip"]'); const id = pip && pip.dataset.id; if (!id) return;
      g.dataset.actId = id;
      const at = (ch.actionTypes || []).find((x) => x.id === id), av = V.actions && V.actions[id];
      if (!at || !av) return;
      if (av.max === Infinity) { g.classList.add('act-free'); return; }
      const left = Math.max(0, num(av.max) - num(av.used));
      g.classList.toggle('spent', left === 0);
      if (id === 'aoo' || num(av.max) > 2) {
        if (!g.querySelector('.act-count')) {
          g.classList.add('act-counter');
          const b = document.createElement('button'); b.type = 'button'; b.className = 'act-count'; b.dataset.dk = 'aoo'; b.title = 'Attacks of opportunity left this round: click to record one';
          b.innerHTML = '<span>' + esc(at.abbr || at.name) + '</span><b>' + left + '/' + num(av.max) + '</b>'; g.appendChild(b);
        }
      } else g.classList.add('act-pill');
    });
    /* dice behind one button */
    if (!row.querySelector('.dk-dice')) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'dk-dice'; b.dataset.dk = 'dice'; b.title = 'Roll any dice (d4 to d100, pools, custom)'; b.innerHTML = '🎲 <span>Dice</span>';
      row.prepend(b);
    }
  };
  const decorateRight = (dock) => {
    const rb = dock.querySelector('.rblock'); if (!rb || rb.querySelector('.dk-more')) return;
    const more = document.createElement('button'); more.type = 'button'; more.className = 'dk-more'; more.dataset.dk = 'more'; more.setAttribute('aria-label', 'End fight, time, rest'); more.title = 'End fight, pass time, rest'; more.textContent = '⋯';
    const next = rb.querySelector('.next'); if (next) next.after(more); else rb.appendChild(more);
  };
  const decoratePortrait = (dock, ch, V) => {
    const side = dock.querySelector('.pside'); if (!side || !ch.d35) return;
    const sub = side.querySelector('.psub'); if (sub) { const p = dock.querySelector('.portrait'); if (p) p.title = (ch.subtitle || '') + ' · click to change the portrait'; }
    if (side.querySelector('.dk-def')) return;
    const st = V.stats || {}, v = (k) => (st[k] ? st[k].value : null);
    const bits = [['AC', v('ac')], ['Touch', v('touch')], ['Flat', v('ff')], ['Fort', v('fort'), 1], ['Ref', v('ref'), 1], ['Will', v('will'), 1]].filter(([, x]) => x != null);
    if (!bits.length) return;
    const d = document.createElement('div'); d.className = 'dk-def';
    d.innerHTML = bits.map(([k, x, s], i) => (i === 3 ? '<i></i>' : '') + '<span data-tip="stat:' + ({ AC: 'ac', Touch: 'touch', Flat: 'ff', Fort: 'fort', Ref: 'ref', Will: 'will' })[k] + '"><small>' + k + '</small><b>' + (s ? sgn(x) : x) + '</b></span>').join('');
    const hp = side.querySelector('.hp-acts'); if (hp) hp.before(d); else side.appendChild(d);
  };
  const allActionsBtn = (dock) => {
    const side = dock.querySelector('.hb-side'); if (!side || side.querySelector('[data-dk="all"]')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'hb-pg dk-all'; b.dataset.dk = 'all'; b.title = 'All actions: everything you can do right now'; b.setAttribute('aria-label', 'All actions'); b.textContent = '☰';
    side.prepend(b);
    /* one page: hide the page arrows */
    const n = side.querySelector('.hb-n'); if (n && /^1\/1$/.test(n.textContent.trim())) side.classList.add('one-page');
  };

  DK.decorate = () => {
    const A = App(), dock = document.getElementById('dock'); if (!A || !A.ch || !A.V || !dock) return;
    const ch = A.ch, V = A.V;
    decorateSlots(dock, ch, V); decoratePools(dock, ch); decorateActions(dock, ch, V); decorateRight(dock); decoratePortrait(dock, ch, V); allActionsBtn(dock);
    dock.classList.add('dk2');
  };

  /* ---------- hover: what it spends, what uses this action ---------- */
  document.addEventListener('mouseover', (e) => {
    const dock = document.getElementById('dock'); if (!dock || !dock.contains(e.target)) return;
    const slot = e.target.closest('.slot'); const grp = e.target.closest('.rpg-act-group');
    dock.querySelectorAll('.dk-hl').forEach((x) => x.classList.remove('dk-hl'));
    dock.removeAttribute('data-hl');
    if (slot && !slot.classList.contains('empty')) {
      if (slot.dataset.costPool) dock.querySelectorAll('.pool[data-pool-id="' + CSS.escape(slot.dataset.costPool) + '"]').forEach((p) => p.classList.add('dk-hl'));
      if (slot.dataset.act) dock.querySelectorAll('.rpg-act-group[data-act-id="' + CSS.escape(slot.dataset.act) + '"]').forEach((g) => g.classList.add('dk-hl'));
    } else if (grp && grp.dataset.actId) { dock.setAttribute('data-hl', grp.dataset.actId); dock.querySelectorAll('.slot[data-act="' + CSS.escape(grp.dataset.actId) + '"]').forEach((s) => s.classList.add('dk-hl')); }
  });
  document.addEventListener('mouseleave', (e) => { if (e.target && e.target.id === 'dock') { e.target.querySelectorAll('.dk-hl').forEach((x) => x.classList.remove('dk-hl')); e.target.removeAttribute('data-hl'); } }, true);

  /* ---------- clicks ---------- */
  DK.allActions = (anchor) => {
    const A = App(), ch = A.ch, V = A.V; if (!ch) return;
    const ORDER = [['standard', 'Standard'], ['move', 'Move'], ['swift', 'Swift'], ['immediate', 'Immediate'], ['full', 'Full-round'], ['free', 'Free'], ['toggle', 'Toggles'], ['', 'Other']];
    const list = (ch.features || []).filter((f) => f.mode !== 'passive' && f.kind !== 'condition' && f.kind !== 'spell' && !(f.origin && f.origin.type === 'condition'));
    const atk = (ch.attacks || []).filter((a) => V.attacks && V.attacks[a.id]);
    const key = (f) => ACT_ID[String(f.action || '').toLowerCase()] || (f.mode === 'toggle' ? 'toggle' : '');
    let h = '<h4>All actions</h4><input type="search" class="in sm dk-q" placeholder="Find…" aria-label="Find an action"><div class="dk-all-l">';
    if (atk.length) h += '<div class="dk-g"><b>Attacks</b>' + atk.map((a) => '<div class="dk-r" data-n="' + esc(a.name.toLowerCase()) + '"><span>' + esc(a.name) + ' <small>' + esc(sgn(num(V.attacks[a.id].hits && V.attacks[a.id].hits[0]))) + '</small></span><button type="button" class="mini-btn" data-dk-atk="' + esc(a.id) + '">Roll</button></div>').join('') + '</div>';
    for (const [k, lab] of ORDER) {
      const g = list.filter((f) => key(f) === k); if (!g.length) continue;
      h += '<div class="dk-g"><b>' + lab + '</b>' + g.map((f) => { const fv = (V.feats || {})[f.id] || {}; const bar = (ch.hotbar || []).some((s) => s && s.id === f.id) || (ch.hotbarPages || []).some((pg) => (pg || []).some((s) => s && s.id === f.id)); return '<div class="dk-r' + (fv.ok === false ? ' no' : '') + '" data-n="' + esc(f.name.toLowerCase()) + '"><span>' + esc(f.name) + (fv.usesLeft != null ? ' <small>' + fv.usesLeft + ' left</small>' : '') + (fv.ok === false && fv.why ? ' <small class="why">' + esc(fv.why) + '</small>' : '') + '</span><button type="button" class="mini-btn" data-a="use" data-id="' + esc(f.id) + '"' + (fv.ok === false ? ' disabled' : '') + '>' + (f.mode === 'toggle' ? (f.on ? 'Turn off' : 'Turn on') : 'Use') + '</button>' + (bar ? '' : '<button type="button" class="mini-btn" data-s35="hot" data-v="' + esc(f.id) + '" title="Put it on the hotbar">+ bar</button>') + '</div>'; }).join('') + '</div>';
    }
    h += '</div>';
    const p = UI.pop(h, anchor); if (!p) return; p.classList.add('dk-pop');
    const q = p.querySelector('.dk-q'); if (q) { q.focus(); q.oninput = () => { const v = q.value.trim().toLowerCase(); p.querySelectorAll('.dk-r').forEach((r) => { r.hidden = v && !r.dataset.n.includes(v); }); p.querySelectorAll('.dk-g').forEach((g) => { g.hidden = ![...g.querySelectorAll('.dk-r')].some((r) => !r.hidden); }); }; }
    p.addEventListener('click', (e) => { const a = e.target.closest('[data-dk-atk]'); if (a && window.Dice && A.ch.d35) { UI.closePop(); window.Dice.attack(A.ch, A.V, a.dataset.dkAtk); } else if (e.target.closest('[data-a="use"]')) setTimeout(() => UI.closePop(), 0); });
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-dk]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const dock = document.getElementById('dock');
    const k = b.dataset.dk;
    if (k === 'dice') { dock.classList.toggle('dice-open'); return; }
    if (k === 'aoo') { if (window.CombatTools35 && window.CombatTools35.openAoO) { try { window.CombatTools35.openAoO(); } catch (err) { UI.toast({ text: err.message, kind: 'warn' }); } } return; }
    if (k === 'all') return DK.allActions(b);
    if (k === 'more') {
      const rb = dock.querySelector('.rbtns'); if (!rb) return;
      const items = [...rb.querySelectorAll('button')].map((x) => ({ label: x.textContent.trim(), icon: x.dataset.a === 'end-enc' ? 'checkered-flag' : x.dataset.a === 'pass' ? 'hourglass' : x.dataset.a === 'rest' ? 'night-sleep' : 'campfire', note: x.disabled ? (x.dataset.a === 'end-enc' ? 'not in a fight' : 'not during a fight') : '', go: () => { if (!x.disabled) x.click(); } }));
      UI.menuPop('More', items, b); return;
    }
  }, true);
  /* close the dice tray after a roll or when clicking away */
  document.addEventListener('click', (e) => { const dock = document.getElementById('dock'); if (!dock || !dock.classList.contains('dice-open')) return; if (!e.target.closest('.dtray') && !e.target.closest('[data-dk="dice"]')) dock.classList.remove('dice-open'); });

  /* rename a slot: added to the slot's own menu */
  const wrapSlotMenu = () => {
    if (!UI.slotMenu || UI.__dkSlot) return;
    const old = UI.slotMenu; UI.slotMenu = function (i, anchor, bar) {
      const A = App(), ch = A.ch; const el = anchor && anchor.closest ? anchor.closest('.slot') : null; const info = el ? DK.slotInfo(ch, A.V, el) : null;
      if (info && UI.menuPop && !UI.menuPop.__dkOnce) {
        const mp = UI.menuPop; UI.menuPop = function (title, items, anc) { UI.menuPop = mp; items = (items || []).concat([{ label: 'Rename on the bar', icon: 'quill', note: DK.label(ch, info), go: async () => { const v = await UI.prompt('Name on the bar', 'A short name for this slot (the ability keeps its real name). Empty puts the real name back.', DK.label(ch, info)); if (v == null) return; A.edit(() => { ch.slotLabels = ch.slotLabels || {}; if (String(v).trim()) ch.slotLabels[info.id] = String(v).trim().slice(0, 18); else delete ch.slotLabels[info.id]; }); } }]); return mp.call(this, title, items, anc); };
        try { return old.apply(this, arguments); } finally { UI.menuPop = mp; }
      }
      return old.apply(this, arguments);
    }; UI.slotMenu.__dk = true; UI.__dkSlot = true;
  };

  const hook = () => {
    if (!UI.render || UI.render.__dk) return;
    const old = UI.render; UI.render = function () { const r = old.apply(this, arguments); try { wrapSlotMenu(); DK.decorate(); } catch (err) { console.warn('dock2', err); } return r; }; UI.render.__dk = true;
  };
  hook(); setTimeout(() => { hook(); wrapSlotMenu(); try { DK.decorate(); } catch (e) { /* */ } }, 0);
})();
