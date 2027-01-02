/* wave2.js — 0.3.48, wave 2 of the missing-features list:
   - Drag an item onto a portrait: while you drag from the bag, a bar of party portraits appears; drop to give.
   - Notable features: "What makes <name> special", on the Feats page (BG3's Notable Features).
   - Settings search: type to find any setting across every category.
   - Colour-blind mode: status colours that don't rely on red vs green.
   - Session recap: "Previously on…" from tonight's log, ready to copy.
   - Bulk edit: select many items in the bag, then chest / junk / drop / tag / delete them at once. */
(() => {
  'use strict';
  const UI = window.UI, E = window.Engine;
  const esc = (s) => UI.esc(s);
  const App = () => window.App;
  const W = (window.Wave2 = {});
  const num = (v) => Number(v) || 0;

  /* ---------- drag an item onto a portrait ---------- */
  let dragItem = null;
  const giveBar = () => {
    const G = window.Gifts35; if (!G || !App().ch || !App().ch.d35) return;
    const list = G.targets(); if (!list.length) return;
    let bar = document.getElementById('giveBar'); if (bar) bar.remove();
    bar = document.createElement('div'); bar.id = 'giveBar'; bar.setAttribute('aria-label', 'Drop on a portrait to give');
    const F = window.Foundry, party = (F && F.party) || [];
    bar.innerHTML = '<small>Drop on someone to give it</small>' + list.map((t, i) => {
      const m = party.find((p) => p.userId === t.id); const img = m && m.img && /^(https?:|data:)/.test(m.img) ? (F.pic ? F.pic(m.img) : m.img) : '';
      return '<div class="gb-who" data-gb="' + i + '">' + (img ? '<img alt="" src="' + esc(img) + '" data-ml-initial="' + esc((t.name || '?').charAt(0)) + '">' : '<span>' + esc((t.name || '?').charAt(0)) + '</span>') + '<b>' + esc(t.name) + '</b></div>';
    }).join('');
    document.body.appendChild(bar);
    bar.addEventListener('dragover', (e) => { const w = e.target.closest('[data-gb]'); if (!w) return; e.preventDefault(); bar.querySelectorAll('.over').forEach((x) => x.classList.remove('over')); w.classList.add('over'); });
    bar.addEventListener('drop', (e) => { const w = e.target.closest('[data-gb]'); if (!w || !dragItem) return; e.preventDefault(); e.stopPropagation(); const t = list[+w.dataset.gb], id = dragItem; W.hideGiveBar(); setTimeout(() => G.give(id, t), 0); });
  };
  W.hideGiveBar = () => { const b = document.getElementById('giveBar'); if (b) b.remove(); dragItem = null; };
  /* the bar must never stay stuck on screen: the item you dragged can be redrawn mid-drag (so its "dragend" never
     reaches us), so it also goes away on any drop, when dragging stops (no dragover for a moment), on Esc, on a
     click anywhere, and when the page changes */
  let lastOver = 0, watch = null;
  const stopWatch = () => { clearInterval(watch); watch = null; };
  const hideAll = () => { stopWatch(); W.hideGiveBar(); };
  document.addEventListener('dragstart', (e) => {
    const el = e.target.closest && e.target.closest('[data-drag35]'); if (!el) return;
    dragItem = el.dataset.drag35; lastOver = Date.now();
    setTimeout(() => { if (dragItem) giveBar(); }, 0);
    stopWatch(); watch = setInterval(() => { if (!document.getElementById('giveBar')) return stopWatch(); if (Date.now() - lastOver > 700) hideAll(); }, 250);
  });
  document.addEventListener('dragover', () => { lastOver = Date.now(); }, true);
  document.addEventListener('dragend', () => setTimeout(hideAll, 50), true);
  document.addEventListener('drop', () => setTimeout(hideAll, 50), true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.getElementById('giveBar')) hideAll(); });
  document.addEventListener('pointerdown', (e) => { if (document.getElementById('giveBar') && !(e.target.closest && e.target.closest('#giveBar'))) hideAll(); }, true);
  document.addEventListener('mouseup', () => { if (document.getElementById('giveBar')) setTimeout(hideAll, 50); }, true);

  /* ---------- notable features ---------- */
  W.notable = (ch) => {
    const d = ch && ch.d35; if (!d) return '';
    const V = App().V || {}, st = V.stats || {}, bits = [];
    const best = (ch.stats || []).filter((s) => ['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(s.id) && st[s.id]).sort((a, b) => st[b.id].value - st[a.id].value)[0];
    if (best) bits.push(['Strongest ability', best.name + ' ' + st[best.id].value]);
    const cls = (d.classes || []).filter((c) => c.name).map((c) => c.name + ' ' + c.level); if (cls.length) bits.push(['Classes', cls.join(' / ') + (d.flags && d.flags.gestalt ? ' (gestalt)' : '')]);
    const starred = (ch.features || []).filter((f) => f.notable || f.pin).map((f) => f.name);
    const signature = (ch.features || []).filter((f) => !f.notable && f.kind !== 'condition' && !/^sys_/.test(f.id) && (f.uses || f.mode === 'toggle') && f.origin && f.origin.cls).slice(0, 4).map((f) => f.name);
    const auto = d.auto || {}, def = [];
    for (const x of (d.dr || []).concat(auto.dr || [])) def.push('DR ' + x.amt + '/' + (x.by || '—'));
    for (const x of (d.er || []).concat(auto.er || [])) def.push('resist ' + (x.type || 'energy') + ' ' + x.amt);
    for (const x of (d.immune || []).concat(auto.immune || [])) def.push('immune: ' + (x.text || x));
    if (st.sr && st.sr.value > 0) def.push('SR ' + st.sr.value);
    const topSkills = (ch.stats || []).filter((s) => s.section === 'Skills' && st[s.id]).sort((a, b) => st[b.id].value - st[a.id].value).slice(0, 3).map((s) => s.name + ' ' + (st[s.id].value >= 0 ? '+' : '') + st[s.id].value);
    if (starred.length) bits.push(['Starred', starred.join(', ')]);
    if (signature.length) bits.push(['Signature abilities', signature.join(', ')]);
    if (def.length) bits.push(['Hard to hurt', def.slice(0, 5).join(', ')]);
    if (topSkills.length) bits.push(['Best skills', topSkills.join(', ')]);
    if (!bits.length) return '';
    return '<section class="s35-card notable35"><h3>What makes ' + esc(ch.name || 'this hero') + ' special</h3><dl>' + bits.map(([k, v]) => '<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>').join('') + '</dl><p class="hint">Star (☆) any ability on the Abilities page to list it here.</p></section>';
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-ux-star]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const A = App(), f = A.ch && A.ch.features.find((x) => x.id === b.dataset.uxStar); if (!f) return;
    A.edit(() => { f.notable = !f.notable; });
  }, true);

  /* ---------- colour-blind mode ---------- */
  const CB = 'pgm-colourblind';
  W.cbOn = () => { try { return localStorage.getItem(CB) === '1'; } catch (e) { return false; } };
  W.setCb = (on) => { try { localStorage.setItem(CB, on ? '1' : '0'); } catch (e) { /* */ } document.body.classList.toggle('cb-safe', !!on); };
  W.setCb(W.cbOn());

  /* ---------- settings search + colour-blind toggle ---------- */
  W.searchSettings = (q) => {
    const cats = UI.SETTINGS_CATS || []; q = String(q || '').trim().toLowerCase(); if (!q) return [];
    const out = [];
    for (const c of cats) {
      let html = ''; try { html = c.body(); } catch (e) { continue; }
      const t = document.createElement('template'); t.innerHTML = html;
      for (const el of t.content.querySelectorAll('label, .fld, h3, h4, .set-row, button, summary')) {
        const txt = el.textContent.replace(/\s+/g, ' ').trim(); if (!txt || txt.length > 160) continue;
        if (txt.toLowerCase().includes(q) && !out.some((o) => o.cat === c.id && o.text === txt)) out.push({ cat: c.id, catName: c.name, text: txt });
        if (out.length > 40) return out;
      }
    }
    return out;
  };
  const decorateSettings = () => {
    if (UI.state.tab !== 'settings') return;
    const nav = document.querySelector('.set-nav'); if (!nav || nav.querySelector('.set-search')) return;
    const box = document.createElement('div'); box.className = 'set-search';
    box.innerHTML = '<input type="search" class="in" placeholder="Search settings…" aria-label="Search settings"><div class="set-results" hidden></div>';
    nav.prepend(box);
    const inp = box.querySelector('input'), res = box.querySelector('.set-results');
    inp.addEventListener('input', () => {
      const hits = W.searchSettings(inp.value); res.hidden = !inp.value.trim();
      res.innerHTML = hits.length ? hits.map((h) => '<button type="button" data-setcat="' + esc(h.cat) + '"><b>' + esc(h.catName) + '</b><span>' + esc(h.text) + '</span></button>').join('') : '<p class="muted">Nothing matches “' + esc(inp.value) + '”.</p>';
    });
    const pane = document.getElementById('setPane');
    if (pane && !pane.querySelector('.cb-row') && /look|appear|display|access/i.test((pane.querySelector('h2') || {}).textContent || '')) {
      const row = document.createElement('label'); row.className = 'fld cb-row';
      row.innerHTML = '<span>Colour-blind mode</span><input type="checkbox"' + (W.cbOn() ? ' checked' : '') + '><small class="hint">Health, allies and enemies, hits and misses use blue and orange with shapes instead of red and green.</small>';
      row.querySelector('input').onchange = (ev) => W.setCb(ev.target.checked);
      pane.appendChild(row);
    }
    if (pane && window.OnePage && !pane.querySelector('.op-row') && /look|appear|display|access/i.test((pane.querySelector('h2') || {}).textContent || '')) {
      const row = document.createElement('label'); row.className = 'fld op-row';
      row.innerHTML = '<span>Tabs at the top (one page)</span><input type="checkbox"' + (window.OnePage.on() ? ' checked' : '') + '><small class="hint">Every screen is a tab across the top. Turn off to use the full-screen Menu instead.</small>';
      row.querySelector('input').onchange = (ev) => window.OnePage.set(ev.target.checked);
      pane.appendChild(row);
    }
  };

  /* ---------- session recap ---------- */
  W.recap = (ch) => {
    if (!ch) return '';
    const since = ch.luck && ch.luck.start ? ch.luck.start : Date.now() - 6 * 3600 * 1000;
    const log = (ch.log || []).filter((l) => l.t >= since).slice().reverse();
    const pick = (re) => log.filter((l) => re.test(l.text)).map((l) => l.text.replace(/^[^\w+]*\s*/, ''));
    const L = window.Luck35 ? window.Luck35.stats(ch) : null;
    const lines = [];
    lines.push('Previously on ' + (ch.name || 'our story') + '…');
    if (L && L.n) lines.push('Rolled ' + L.n + ' d20s (average ' + L.avg.toFixed(1) + '), ' + L.nat20 + ' natural 20' + (L.nat20 === 1 ? '' : 's') + ' and ' + L.nat1 + ' natural 1' + (L.nat1 === 1 ? '' : 's') + '.');
    const dmg = log.reduce((n, l) => { const m = /Took (\d+)/.exec(l.text); return n + (m ? +m[1] : 0); }, 0), heal = log.reduce((n, l) => { const m = /Healed (\d+)/.exec(l.text); return n + (m ? +m[1] : 0); }, 0);
    if (dmg || heal) lines.push('Took ' + dmg + ' damage and healed ' + heal + '.');
    const xp = pick(/\+[\d,]+ XP/); if (xp.length) lines.push('Earned ' + xp.join(', ') + '.');
    const got = pick(/^(?:\S+\s)?(Got|Bought) /).slice(0, 6); if (got.length) lines.push(got.join('; ') + '.');
    const big = pick(/Level \d+!|Prepared "|Rested|Long rest|8-Hour Rest|Readied/).slice(0, 4); if (big.length) lines.push(big.join('; ') + '.');
    const q = (ch.quests || []).filter((x) => x.status === 'active').slice(0, 3).map((x) => x.title); if (q.length) lines.push('Still to do: ' + q.join(', ') + '.');
    if (lines.length === 1) lines.push('A quiet session so far.');
    return lines.join('\n');
  };
  document.addEventListener('click', async (e) => {
    const b = e.target.closest && e.target.closest('[data-w2-recap]'); if (!b) return;
    const txt = W.recap(App().ch);
    UI.modal({ title: 'Session recap', icon: 'scroll-unfurled', body: '<textarea class="in recap-t" rows="9" readonly>' + esc(txt) + '</textarea>', footer: '<button class="btn" data-w2-copy>Copy</button><span class="grow"></span><button class="btn primary" data-close>Done</button>',
      onMount: (m) => { m.querySelector('[data-w2-copy]').onclick = async () => { try { await navigator.clipboard.writeText(txt); UI.toast({ text: 'Copied', sub: 'Paste it into your notes or the group chat.', kind: 'gold' }); } catch (err) { m.querySelector('textarea').select(); } }; } });
  });

  /* ---------- bulk edit in the bag ---------- */
  W.sel = new Set(); W.selecting = false;
  const bulkBar = () => {
    let bar = document.getElementById('bulkBar');
    if (W.selecting && (UI.state.tab!=='body' || W.owner!==App().ch?.id)) { W.selecting=false; W.sel.clear(); }
    if (!W.selecting) { if (bar) bar.remove(); document.body.classList.remove('bag-selecting'); return; }
    document.body.classList.add('bag-selecting');
    if (!bar) { bar = document.createElement('div'); bar.id = 'bulkBar'; document.body.appendChild(bar); }
    const n = W.sel.size;
    bar.innerHTML = '<b>' + n + ' selected</b>' + [['move', 'Move…'], ['chest', 'Camp chest'], ['junk', 'Mark as wares'], ['drop', 'Drop'], ['tag', 'Tag…'], ['delete', 'Delete']].map(([k, l]) => '<button type="button" class="btn sm' + (k === 'delete' ? ' danger' : '') + '" data-bulk="' + k + '"' + (n ? '' : ' disabled') + '>' + l + '</button>').join('') + '<span class="grow"></span><button type="button" class="btn sm" data-bulk="all">Select all</button><button type="button" class="btn sm primary" data-bulk="done">Done</button>';
    document.querySelectorAll('[data-drag35]').forEach((el) => el.classList.toggle('bulk-on', W.sel.has(el.dataset.drag35)));
  };
  // Plan the whole move on a copy. A selected bag carries its selected contents with it.
  W.moveMany = (ids, dest) => {
    const A = App(), source = A.ch.d35.gear.items;
    const selected = new Set(ids);
    const items = source.map(it => ({...it}));
    const byId = new Map(items.map(it => [it.id, it]));
    const loose = dest === 'root' || dest === 'board';
    const box = byId.get(dest);
    if (!selected.size || [...selected].some(id=>!byId.has(id))) throw Error('Select items still in this inventory.');
    if (!loose && (!box?.container || box.stored || box.dropped)) throw Error('Choose a carried container.');
    function parents(it) {
      const seen = new Set();
      while (it?.in) {
        if (seen.has(it.in)) throw Error('A bag cannot contain itself.');
        seen.add(it.in);
        it=byId.get(it.in);
      }
      return [...seen];
    }
    if (!loose && [dest,...parents(box)].some(id=>selected.has(id))) throw Error('A bag cannot contain itself.');
    const moved=[];
    for (const id of selected) {
      const it=byId.get(id);
      if (parents(it).some(parent=>selected.has(parent))) continue;
      moved.push(it);
    }
    for (const it of moved) Object.assign(it,{in:loose?null:dest,equipped:false,stored:false,dropped:false,board:dest==='board'});
    if (!loose) for (const id of [dest,...parents(box)]) {
      const bag=byId.get(id), cap=num(bag?.container?.cap);
      if (!cap) continue;
      const weight=items.filter(it=>parents(it).includes(id)).reduce((sum,it)=>
        sum+num(it.weight ?? parseFloat(it.wt)) * num(it.qty ?? 1),0);
      if (weight>cap+1e-8) throw Error(bag.name+' would hold '+weight.toFixed(2)+' lb (limit '+cap+' lb).');
    }
    A.act('Moved '+selected.size+' items to '+(loose?dest==='root'?'inventory':'board':box.name), (ev,c)=>{
      for(const it of moved) Object.assign(c.d35.gear.items.find(x=>x.id===it.id),it);
    });
  };
  W.bulk = async (k) => {
    const A = App(), ch = A.ch; if (!ch || !ch.d35) return;
    const ids = [...W.sel]; const items = () => ch.d35.gear.items.filter((i) => ids.includes(i.id));
    if (k === 'all') { document.querySelectorAll('.b-inv [data-drag35]').forEach((el) => { if(el.getClientRects().length)W.sel.add(el.dataset.drag35); }); return bulkBar(); }
    if (k === 'done') { W.selecting = false; W.sel.clear(); A.render(); return bulkBar(); }
    if (!ids.length) return;
    if (k === 'move') {
      const bags=ch.d35.gear.items.filter(i=>i.container&&!i.dropped&&!i.stored&&!ids.includes(i.id));
      const modal=UI.modal({title:'Move '+ids.length+' items',icon:'swap-bag',
        body:'<p>'+items().map(i=>esc(i.name)).join(', ')+'</p><label>Destination<select class="in" id="moveDest">'+
          '<option value="root">Loose inventory</option><option value="board">Board</option>'+
          bags.map(b=>'<option value="'+esc(b.id)+'">'+esc(b.name)+'</option>').join('')+
          '</select></label><p role="alert"></p>',
        footer:'<button class="btn" data-close>Cancel</button><button class="btn primary" id="moveConfirm">Move</button>'});
      modal.querySelector('#moveConfirm').onclick=()=>{
        try {
          if(App().ch!==ch)throw Error('Reopen the original character.');
          W.moveMany(ids,modal.querySelector('#moveDest').value);
          UI.closeModal(); W.sel.clear(); W.selecting=false; bulkBar();
          document.querySelectorAll('.bulk-on').forEach(el=>el.classList.remove('bulk-on'));
        }catch(err){modal.querySelector('[role=alert]').textContent=err.message;}
      };
      return;
    }
    if (k === 'tag') { const t = await UI.prompt('Tag ' + ids.length + ' items', 'A word to group them by, like "loot" or "for Neil". Leave empty to clear tags.', ''); if (t == null) return; A.act('Tagged ' + ids.length + ' items', () => { for (const it of items()) { if (String(t).trim()) it.tag = String(t).trim().slice(0, 30); else delete it.tag; } }); }
    else if (k === 'delete') { if (!(await UI.confirm('Delete ' + ids.length + ' items?', items().map((i) => i.name).join(', ') + '. Undo can bring them back.', 'Delete', true))) return; A.act('Deleted ' + ids.length + ' items', () => { ch.d35.gear.items = ch.d35.gear.items.filter((i) => !ids.includes(i.id) && !ids.includes(i.in)); }); }
    else A.act({ chest: 'Moved ' + ids.length + ' items to the camp chest', junk: 'Marked ' + ids.length + ' items as junk', drop: 'Dropped ' + ids.length + ' items' }[k], () => {
      for (const it of items()) {
        if (k === 'junk') { if(!it.saleLocked)it.junk = true; }
        else { it.equipped = false; it.board = false; it.in = null; if (k === 'chest') { it.stored = true; it.storedAt = 'Camp chest'; it.dropped = false; } else { it.dropped = true; it.stored = false; } }
      }
    });
    W.sel.clear(); bulkBar();
  };
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-bulk],[data-w2-select]');
    if (t) { e.preventDefault(); if (t.hasAttribute('data-w2-select')) { W.owner = App().ch?.id; W.selecting = !W.selecting; W.sel.clear(); return bulkBar(); } return W.bulk(t.dataset.bulk); }
    if (!W.selecting) return;
    const tile = e.target.closest && e.target.closest('[data-drag35]'); if (!tile) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const id = tile.dataset.drag35; if (W.sel.has(id)) W.sel.delete(id); else W.sel.add(id); bulkBar();
  }, true);
  /* the Select button and the recap button join the bag bar and Tonight's rolls */
  const addButtons = () => {
    const U = window.UX35; if (U && U.sortBar && !U.__w2Select) { const old = U.sortBar; U.sortBar = function () { const h = old.apply(this, arguments); return /data-w2-select/.test(h) ? h : h + '<button type="button" class="btn sm" data-w2-select title="Select several items to move, tag or delete at once">Select</button>'; }; U.__w2Select = true; }
    if (UI.views && UI.views.luck && !UI.views.luck.__w2) { const old = UI.views.luck; UI.views.luck = (ch) => old(ch).replace('<span class="grow"></span>', '<span class="grow"></span><button type="button" class="btn sm" data-w2-recap>Session recap</button>'); UI.views.luck.__w2 = true; }
  };

  /* hook renders: settings search, notable box, bulk bar */
  const hook = () => {
    if (!UI.render || UI.render.__w2) return;
    const old = UI.render; UI.render = function () { const r = old.apply(this, arguments); try { addButtons(); decorateSettings(); if (W.selecting) bulkBar(); W.placeNotable(); } catch (err) { /* never break a render */ } return r; }; UI.render.__w2 = true;
  };
  W.placeNotable = () => {
    const A = App(); if (!A.ch || !A.ch.d35 || !window.RPGNav || window.RPGNav.route() !== 'sheet:story') return;
    const board = document.getElementById('board'); if (!board || board.querySelector('.notable35')) return;
    const html = W.notable(A.ch); if (!html) return;
    const host = board.querySelector('.s35-grid') || board.querySelector('.s35-body') || board;
    const t = document.createElement('template'); t.innerHTML = html; host.prepend(t.content);
  };
  hook(); setTimeout(() => { hook(); addButtons(); }, 0);
})();
