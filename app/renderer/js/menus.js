/* Small popovers: find, hotbar and bar options, action splits / ready / delay, conditions, immunities, save prompts. */
(function () {
'use strict';
const E = window.Engine, UI = window.UI, HB = window.HB;
const esc = (s) => UI.esc(s), icon = (n) => UI.icon(n), glyph = (n) => UI.glyph(n);
const App = () => window.App;

UI.openFind = (q) => {
  UI.state.find = UI.state.find || {};
  UI.state.find.q = String(q || '').trim();
  UI.state.tab = 'find';
  App().render();
  setTimeout(() => { const n = document.querySelector('[data-find-search]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 30);
};
UI.ensurePanel = (id) => {
  const ch = App().ch;
  // D&D characters have no box board (the Combat screen took its place), so the chat opens in its own window, over
  // whatever page they are on
  if (id === 'gm' && ch.d35) return window.GM.open(); const L = UI.Layout.state(ch); const p = L.presets[L.active].p;
  if (p[id] && (p[id].hide || p[id].min)) { p[id].hide = false; p[id].min = false; }
  if (UI.state.tab !== 'battle') { UI.state.tab = 'battle'; }
  App().render();
};
UI.tagPicker = (anchor, done) => {
  const ch = App().ch;
  const p = UI.pop('<h4>Tags</h4><input class="in" id="tpQ" placeholder="Filter tags…" style="min-height:32px;margin-bottom:8px"><div class="chips" id="tpL" style="max-height:260px;overflow:auto"></div>', anchor);
  const draw = () => { const q = p.querySelector('#tpQ').value.toLowerCase(); p.querySelector('#tpL').innerHTML = UI.tagCounts(ch).filter(([t]) => t.includes(q)).map(([t, n]) => '<button type="button" class="chip tag" data-tp="' + esc(t) + '">#' + esc(t) + '<small>' + n + '</small></button>').join(''); };
  draw();
  p.querySelector('#tpQ').addEventListener('input', draw);
  p.onclick = (e) => { const b = e.target.closest('[data-tp]'); if (!b) return; UI.closePop(); done(b.dataset.tp); };
};

/* ---------- hotbars ---------- */
UI.slotMenu = (i, anchor, bar) => {
  const ch = App().ch; bar = bar || 'main';
  const slots = HB.slotsOf(ch, bar) || [];
  const s = slots[i];
  const items = [];
  if (s) {
    items.push({ label: 'Edit', icon: 'scroll-unfurled', go: () => (s.k === 'a' ? UI.editAttack(s.id) : UI.editFeature(s.id)) });
    items.push({ label: 'Remove from this bar', icon: 'cancel', go: () => App().edit(() => { slots[i] = null; }) });
  }
  items.push({ label: 'Fill empty slots from a tag…', icon: 'stack', go: () => UI.tagPicker(anchor, (t) => { let n = 0; App().edit(() => { n = HB.fillFromTag(ch, bar, t); }); UI.toast({ text: n ? 'Added ' + n + ' from #' + t : 'Nothing new with #' + t, kind: n ? 'gold' : 'fade' }); }) });
  UI.menuPop(s ? 'Hotbar slot' : 'Empty slot', items, anchor);
};
UI.hotbarMenu = (anchor) => {
  const ch = App().ch; const m = HB.main(ch);
  const items = [
    { label: 'Add a page', icon: 'plus', note: m.pages + ' now', go: () => App().edit(() => HB.addPage(ch), { undo: false }) },
  ];
  if (!m.form && m.page > 0) items.push({ label: 'Delete this page', icon: 'trash-can', go: () => App().edit(() => HB.removePage(ch)) });
  items.push({ label: 'Fill empty slots from a tag…', icon: 'stack', go: () => UI.tagPicker(anchor, (t) => { let n = 0; App().edit(() => { n = HB.fillFromTag(ch, HB.barOfMain(ch), t); }); UI.toast({ text: n ? 'Added ' + n + ' from #' + t : 'Nothing new with #' + t, kind: n ? 'gold' : 'fade' }); }) });
  items.push({ label: 'Clear this bar', icon: 'cancel', go: () => App().edit(() => { const a = HB.slotsOf(ch, HB.barOfMain(ch)); for (let k = 0; k < a.length; k++) a[k] = null; }) });
  items.push({ label: (ch.ui.hbLock ? 'Unlock' : 'Lock') + ' hotbars', icon: ch.ui.hbLock ? 'padlock-open' : 'padlock', note: 'stops accidental drags', go: () => App().edit(() => { ch.ui.hbLock = !ch.ui.hbLock; }, { undo: false }) });
  items.push({ label: 'Add another bar', icon: 'stack', note: 'goes on the Battle board', go: () => { let b; App().edit(() => { b = HB.addBar(ch); }); UI.toast({ text: b.name + ' added', kind: 'gold', sub: 'It’s a box on the Battle board: drag it anywhere.' }); } });
  if (!ch.bars.some((b) => b.id === 'items')) items.push({ label: 'Add an item bar', icon: 'swap-bag', note: 'potions, scrolls, wands', go: () => App().edit(() => HB.addBar(ch, 'items')) });
  items.push({ label: (ch.ui.formSwap === false ? 'Turn on' : 'Turn off') + ' form hotbars', icon: 'two-shadows', note: 'swap when a form is on', go: () => App().edit(() => { ch.ui.formSwap = ch.ui.formSwap === false; }, { undo: false }) });
  if (m.form) items.push({ label: 'Rebuild ' + m.form.name + '’s bar', icon: 'cycle', go: () => App().edit(() => { delete ch.formBars[m.form.id]; HB.ensureFormBar(ch, m.form); }) });
  UI.menuPop('Hotbar', items, anchor);
};
UI.barMenu = (id, anchor) => {
  const ch = App().ch; const b = ch.bars.find((x) => x.id === id); if (!b) return;
  const p = UI.pop('<h4>' + esc(b.name) + '</h4><div style="display:grid;gap:8px"><label class="fld"><span>Name</span><input class="in" id="bmN" value="' + esc(b.name) + '"></label>' +
    '<label class="fld"><span>Slots</span><input class="in" type="number" min="2" max="16" id="bmS" value="' + (b.size || 8) + '"></label>' +
    (b.auto ? '<p class="hint" style="margin:0">Fills itself with item abilities and anything tagged potion, scroll, wand or consumable.</p>' : '<label class="check"><input type="checkbox" id="bmV"' + (b.vertical ? ' checked' : '') + '> Vertical</label>') +
    '<div style="display:flex;gap:6px"><button type="button" class="btn sm primary" id="bmOk">Save</button>' + (b.auto ? '' : '<button type="button" class="btn sm" id="bmFill">Fill from a tag…</button>') + '<button type="button" class="btn sm ghost danger" id="bmDel">Remove bar</button></div></div>', anchor);
  p.querySelector('#bmOk').onclick = () => { const n = p.querySelector('#bmN').value.trim().slice(0, 30) || b.name; const sz = Math.max(2, Math.min(16, Number(p.querySelector('#bmS').value) || 8)); const v = p.querySelector('#bmV'); UI.closePop(); App().edit(() => { b.name = n; b.size = sz; if (v) b.vertical = v.checked; if (b.slots && b.slots.length > sz) b.slots.length = sz; }); };
  const fl = p.querySelector('#bmFill'); if (fl) fl.onclick = () => UI.tagPicker(anchor, (t) => App().edit(() => HB.fillFromTag(ch, b.id, t)));
  p.querySelector('#bmDel').onclick = () => { UI.closePop(); App().edit(() => { ch.bars = ch.bars.filter((x) => x !== b); }); };
};

/* ---------- actions: split, ready, delay ---------- */
UI.actionMenu = (anchor) => {
  const ch = App().ch; const V = App().V;
  const nm = (id) => (ch.actionTypes.find((a) => a.id === id) || { name: id }).name;
  const left = (id) => { const av = V.actions[id]; return !av ? 0 : av.max === Infinity ? Infinity : av.max - av.used; };
  const items = [];
  for (const sp of ch.splits || []) {
    if (left(sp.from) <= 0) continue;
    items.push({ label: 'Split ' + nm(sp.from) + ' → ' + sp.to.map(nm).join(' + '), icon: 'split-arrows', go: () => App().act('Split', (ev) => E.split(ch, sp.from, sp.to, ev)) });
  }
  items.push({ label: 'Ready an action…', icon: 'hourglass', note: 'with a trigger', go: () => UI.readyPop(anchor) });
  items.push({ label: ch.combat.delayed ? 'Stop delaying' : 'Delay my turn', icon: 'sands-of-time', go: () => App().act('Delay', () => { ch.combat.delayed = !ch.combat.delayed; E.log(ch, ch.combat.delayed ? 'Delayed the turn' : 'Stopped delaying', 'info'); }) });
  items.push({ label: 'Reset this round’s actions', icon: 'cycle', go: () => App().act('Reset actions', () => { ch.combat.used = {}; ch.combat.adj = {}; }) });
  items.push({ label: 'Edit splits and action types', icon: 'scroll-unfurled', go: () => { UI.state.tab = 'sheet'; UI.state.sheetSub = 'rules'; App().render(); } });
  UI.menuPop('Actions this round', items, anchor);
};
UI.readyPop = (anchor) => {
  const ch = App().ch;
  const p = UI.pop('<h4>Ready an action</h4><div style="display:grid;gap:8px"><label class="fld"><span>Action</span><select class="in" id="rdA">' + ch.actionTypes.filter((a) => !a.uses || !a.uses.length).map((a) => UI.opt(a.id, a.name, 'standard')).join('') + '</select></label><label class="fld"><span>Trigger</span><input class="in" id="rdT" placeholder="e.g. when the ogre steps next to me"></label><button type="button" class="btn sm primary" id="rdGo">Ready it</button></div>', anchor);
  const go = () => { const a = p.querySelector('#rdA').value, t = p.querySelector('#rdT').value; UI.closePop(); App().act('Ready', (ev) => E.readyAction(ch, a, t, ev)); };
  p.querySelector('#rdGo').onclick = go; p.querySelector('#rdT').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  setTimeout(() => p.querySelector('#rdT').focus(), 20);
};
UI.splitAddPop = (anchor) => {
  const ch = App().ch;
  const opts = ch.actionTypes.map((a) => UI.opt(a.id, a.name, '')).join('');
  const p = UI.pop('<h4>New split</h4><div style="display:grid;gap:8px"><label class="fld"><span>Trade one unused…</span><select class="in" id="spF">' + opts + '</select></label><label class="fld"><span>…for</span><select class="in" id="spA">' + opts + '</select></label><label class="fld"><span>plus (optional)</span><select class="in" id="spB"><option value="">nothing else</option>' + opts + '</select></label><button type="button" class="btn sm primary" id="spGo">Add</button></div>', anchor);
  p.querySelector('#spGo').onclick = () => { const f = p.querySelector('#spF').value, a = p.querySelector('#spA').value, b = p.querySelector('#spB').value; if (!f || !a || f === a) return; UI.closePop(); App().edit(() => { ch.splits.push({ from: f, to: [a].concat(b ? [b] : []) }); }); };
};

/* ---------- conditions ---------- */
UI.condPop = (fid, anchor) => {
  const ch = App().ch; const f = ch.features.find((x) => x.id === fid); if (!f) return;
  if (f.on) {
    const sys=f.origin?.type==='condition',id=f.origin?.id,dead=sys&&['dead','fatal_exhaustion'].includes(id);
    const items=dead?[]:[{label:'End '+f.name,icon:'cancel',go:async()=>{if(App().ch?.id!==ch.id)return;if(sys&&window.Condition32){if(await UI.confirm('Remove '+f.name+'?','Confirm that recovery requirements are met or the DM approved.','Remove',false)&&App().ch?.id===ch.id)App().act('End '+f.name,ev=>window.Condition32.clear(ch,id,ev));}else App().act('End '+f.name,ev=>E.deactivate(ch,f.id,ev,'ended'));}}];
    if(sys&&!dead&&window.Foundry?.connected&&!window.Foundry.status.isGM)items.push({label:'Ask DM to remove',icon:'scroll-unfurled',go:()=>window.Condition32?.request(id)});
    if (f.ladder) { const nx = ch.features.find((x) => x.id === f.ladder); if (nx) items.push({ label: 'Gets worse: ' + nx.name, icon: 'terror', go: () => App().act(nx.name, (ev) => E.worsen(ch, f.id, ev)) }); }
    items.push({ label: 'Edit', icon: 'scroll-unfurled', go: () => UI.editFeature(f.id) });
    return UI.menuPop(f.name + (f.src && f.src.from ? ' · from ' + f.src.from : ''), items, anchor);
  }
  const p = UI.pop('<h4>' + icon(f.icon) + esc(f.name) + '</h4><div style="display:grid;gap:8px"><p class="hint" style="margin:0">' + esc((f.desc || '').slice(0, 180)) + '</p>' +
    '<div class="grid2"><label class="fld"><span>From (optional)</span><input class="in" id="cpF" placeholder="e.g. Goblin shaman"></label><label class="fld"><span>DC (optional)</span><input class="in" id="cpD" placeholder="15"></label></div>' +
    '<label class="fld"><span>Rounds (optional)</span><input class="in" type="number" min="1" id="cpR" placeholder="' + esc(f.dur && f.dur.v ? f.dur.v : 'until removed') + '"></label>' +
    '<button type="button" class="btn sm primary" id="cpGo">Apply ' + esc(f.name) + '</button></div>', anchor);
  const go = () => {
    const src = { from: p.querySelector('#cpF').value.trim(), dc: p.querySelector('#cpD').value.trim() };
    const r = Math.floor(Number(p.querySelector('#cpR').value) || 0);
    UI.closePop();
    App().act(f.name, (ev) => { if (E.activate(ch, f.id, ev, { src }) && r > 0) f.left = r; });
  };
  p.querySelector('#cpGo').onclick = go;
  for (const inp of p.querySelectorAll('input')) inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
};
UI.immunePop = (anchor) => {
  const ch = App().ch;
  const sugg = ['fear', 'mind-affecting', 'poison', 'disease', 'sleep', 'paralysis', 'stun', 'charm', 'compulsion', 'fatigue', 'petrification', 'death', 'negative-energy', 'fire', 'cold', 'acid', 'electricity', 'sonic', 'grapple', 'sight'];
  const draw = () => '<h4>Immunities</h4><p class="hint" style="margin:0 0 8px">Conditions with these tags won’t stick to you, and the app tells you why.</p><div class="chips">' + ch.immune.map((t, i) => '<button type="button" class="chip on" data-imx="' + i + '">' + esc(t) + ' ×</button>').join('') + '</div>' +
    '<div class="chips" style="margin-top:8px">' + sugg.filter((t) => !ch.immune.includes(t)).map((t) => '<button type="button" class="chip tag" data-imadd="' + esc(t) + '">+ ' + esc(t) + '</button>').join('') + '</div>' +
    '<div style="display:flex;gap:6px;margin-top:8px"><input class="in" id="imN" placeholder="Something else, e.g. Shaken" style="min-height:32px"><button type="button" class="mini-btn" id="imGo">Add</button></div>';
  const p = UI.pop(draw(), anchor);
  const redraw = () => { p.innerHTML = draw(); wireP(); };
  const wireP = () => {
    p.querySelector('#imGo').onclick = () => { const v = p.querySelector('#imN').value.trim().toLowerCase().slice(0, 30); if (!v) return; App().edit(() => { if (!ch.immune.includes(v)) ch.immune.push(v); }, { undo: false }); redraw(); };
  };
  p.addEventListener('click', (e) => {
    const x = e.target.closest('[data-imx]'); if (x) { App().edit(() => { ch.immune.splice(+x.dataset.imx, 1); }, { undo: false }); redraw(); return; }
    const a = e.target.closest('[data-imadd]'); if (a) { App().edit(() => { ch.immune.push(a.dataset.imadd); }, { undo: false }); redraw(); }
  });
  wireP();
};

/* save-to-end prompt after Next Round: shows the bonus and the number needed on the die */
UI.savePrompt = (fid) => {
  const ch = App().ch; const V = App().V; const f = ch.features.find((x) => x.id === fid); if (!f || !f.on || !f.saveEnds) return;
  const st = ch.stats.find((x) => x.id === f.saveEnds.stat);
  const bonus = st ? Math.round(V.stats[st.id].value) : 0;
  const dc = Math.round(Number(E.evalIn(V, f.saveEnds.dc || f.src && f.src.dc || 0))) || Number((f.src || {}).dc) || 0;
  const need = dc ? Math.max(2, Math.min(20, dc - bonus)) : null;
  const t = UI.toast({ text: (st ? st.name : 'Save') + (dc ? ' DC ' + dc : '') + ' to end ' + f.name, kind: 'warn', icon: f.icon, sticky: true,
    sub: 'Your bonus ' + (bonus >= 0 ? '+' : '') + bonus + (need ? ' · roll ' + need + (need >= 20 ? '' : ' or higher') : ''),
    actions: [{ label: 'Made it', go: () => App().act(f.name, (ev) => { E.deactivate(ch, f.id, ev, 'saved'); }) }, { label: 'Failed', go: () => { E.log(ch, 'Failed the save against ' + f.name, 'bad'); App().quiet(() => {}); } }] });
  return t;
};
})();
