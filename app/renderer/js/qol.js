/* Quality of life:
   - right-click anything on the sheet: ask the Gamemaster about it, see why a number is what it is, look it up, use it
   - "Why is it 21?": the exact sum behind a total, from the app's own maths (no AI needed)
   - the command bar jumps to pages ("go to spells") and opens the rules ("rules grapple") */
(function () {
  'use strict';
  const UI = window.UI, A = window.App, esc = UI.esc;
  const sgn = (n) => (n >= 0 ? '+' : '') + n;
  const BT = { untyped: '', enhancement: 'enhancement', deflection: 'deflection', dodge: 'dodge', armor: 'armor', shield: 'shield', natural: 'natural armor', insight: 'insight', luck: 'luck', morale: 'morale', competence: 'competence', circumstance: 'circumstance', sacred: 'sacred', profane: 'profane', racial: 'racial', size: 'size', resistance: 'resistance', alchemical: 'alchemical' };
  const words = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const Q = {};

  /* ---------- asking the Gamemaster ---------- */
  Q.ask = (subject, detail, question) => {
    if (!window.GM) return;
    const q = (question || 'Tell me about “' + subject + '” on my sheet: what does it do for me and when should I use it?') + (detail ? '\n\nWhat the app shows for it:\n' + String(detail).replace(/\s+\n/g, '\n').slice(0, 1500) : '');
    if (UI.ensurePanel) UI.ensurePanel('gm');
    return window.GM.ask(q);
  };
  Q.itemText = (it) => [it.name, it.desc || it.text || '', it.weapon ? 'Weapon' : '', it.armor ? 'Armor' : '', it.slot ? 'Slot: ' + it.slot : ''].filter(Boolean).join('. ');

  /* ---------- the sum behind a number ---------- */
  Q.shown = (id) => { const st = A.ch.stats.find((s) => s.id === id), v = A.V.stats[id]; if (!st || !v) return ''; const n = Math.round(v.value); return st.display === 'signed' ? sgn(n) : n; };
  Q.breakdown = (id) => {
    const ch = A.ch, st = ch.stats.find((s) => s.id === id), v = A.V.stats[id]; if (!st || !v) return null;
    const on = [], off = [];
    for (const t of v.terms || []) if (t.v || t.label === 'Base') on.push({ label: t.label + (t.temp ? ' (temporary)' : ''), v: t.v });
    for (const p of v.parts || []) {
      const kind = BT[p.bt] != null ? BT[p.bt] : p.bt;
      const label = p.src + (kind ? ' (' + kind + ')' : '') + (p.note ? ' — ' + p.note : '');
      if (p.applied) on.push({ label, v: p.op === 'add' || !p.op ? p.v : p.op + ' ' + p.v });
      else off.push({ label, v: p.v, why: p.why === 'situational' || p.sit ? 'only in that situation' : p.why === 'stack' || p.stk ? 'doesn’t stack with a bigger ' + (kind || 'bonus') : p.why || 'not counting right now' });
    }
    const total = Math.round(v.value);
    const sum = on.reduce((n, x) => n + (typeof x.v === 'number' ? x.v : 0), 0);
    if (on.every((x) => typeof x.v === 'number') && Math.round(sum) !== total) on.push({ label: 'Rounding, caps and other rules', v: total - Math.round(sum) });
    const extra = st.display === 'score' && v.mod != null ? 'modifier ' + sgn(v.mod) : '';
    return { id, name: st.name, total, shown: Q.shown(id), extra, on, off };
  };
  const line = (x, cls) => '<div class="preview-line ' + (cls || '') + '"><span>' + esc(x.label) + (x.why ? ' <small>' + esc(x.why) + '</small>' : '') + '</span><b>' + esc(typeof x.v === 'number' ? sgn(x.v) : String(x.v)) + '</b></div>';
  Q.explainHtml = (b) => '<h4>' + esc(b.name) + ' ' + esc(String(b.shown)) + (b.extra ? ' <small>(' + esc(b.extra) + ')</small>' : '') + '</h4><div class="qol-why">' +
    b.on.map((x) => line(x)).join('') + '<div class="preview-line qol-total"><span>Total</span><b>' + esc(String(b.shown)) + '</b></div>' +
    (b.off.length ? '<div class="sub">Not counting right now</div>' + b.off.map((x) => line(x, 'qol-off')).join('') : '') + '</div>';
  Q.explain = (id, anchor) => {
    const b = Q.breakdown(id); if (!b) return;
    const p = UI.pop(Q.explainHtml(b) + '<div class="row35"><button type="button" class="btn sm" id="qolAsk">Ask the Gamemaster</button>' + (window.Inspect35 ? '<button type="button" class="btn sm" id="qolPin" title="A side panel that stays open while you look at other numbers">Keep open</button>' : '') + '<button type="button" class="btn primary sm" id="qolOk">Got it</button></div>', anchor);
    p.querySelector('#qolOk').onclick = () => UI.closePop();
    const pin = p.querySelector('#qolPin'); if (pin) pin.onclick = () => { UI.closePop(); window.Inspect35.open(id); };
    p.querySelector('#qolAsk').onclick = () => { UI.closePop(); Q.askStat(id); };
  };
  const plain = (b) => b.on.map((x) => (typeof x.v === 'number' ? sgn(x.v) : x.v) + ' ' + x.label).join('\n') + (b.off.length ? '\nNot counting: ' + b.off.map((x) => x.label + ' (' + x.why + ')').join('; ') : '');
  Q.askStat = (id) => { const b = Q.breakdown(id); if (b) Q.ask(b.name, plain(b) + '\nTotal ' + b.shown, 'Why is my ' + b.name + ' ' + b.shown + '? Walk me through it in plain words, and tell me if anything I have could raise it.'); };

  /* attacks: to-hit and damage */
  Q.attackBreakdown = (id) => {
    const a = A.ch.attacks.find((x) => x.id === id), v = A.V.attacks[id]; if (!a || !v) return null;
    const base = a.stat && A.V.stats[a.stat] ? Q.breakdown(a.stat) : null;
    const on = (base ? base.on.filter((x) => typeof x.v === 'number').map((x) => ({ label: x.label, v: x.v })) : [])
      .concat((v.hitParts || []).filter((p) => p.applied !== false).map((p) => ({ label: p.src + (BT[p.bt] ? ' (' + BT[p.bt] + ')' : ''), v: p.v })));
    const first = v.hits[0], got = on.reduce((n, x) => n + x.v, 0);
    if (on.length && first !== got) on.push({ label: 'The weapon and other attack bonuses', v: first - got });
    const dmg = (v.dice || []).map((d) => ({ label: d.src || 'Damage dice', v: d.n + 'd' + d.s + (d.type ? ' ' + d.type : '') })).concat((v.flatParts || []).map((p) => ({ label: p.src, v: p.v })));
    if (!dmg.some((x) => typeof x.v === 'number') && v.flat) dmg.push({ label: 'Flat bonus (Strength and the like)', v: v.flat });
    return { name: a.name, hits: v.hits.map(sgn).join('/'), text: v.text, on, dmg, avg: v.avg };
  };
  Q.explainAttack = (id, anchor) => {
    const b = Q.attackBreakdown(id); if (!b) return;
    const h = '<h4>' + esc(b.name) + '</h4><div class="qol-why"><div class="sub">To hit: ' + esc(b.hits) + '</div>' + (b.on.length ? b.on.map((x) => line(x)).join('') : '<p class="hint">Base attack, ability and size, worked out from your sheet.</p>') +
      '<div class="sub">Damage: ' + esc(b.text) + (b.avg ? ' <small>(about ' + esc(String(Math.round(b.avg))) + ' on average)</small>' : '') + '</div>' + b.dmg.map((x) => line(x)).join('') + '</div>' +
      '<div class="row35"><button type="button" class="btn sm" id="qolAsk">Ask the Gamemaster</button><button type="button" class="btn primary sm" id="qolOk">Got it</button></div>';
    const p = UI.pop(h, anchor);
    p.querySelector('#qolOk').onclick = () => UI.closePop();
    p.querySelector('#qolAsk').onclick = () => { UI.closePop(); Q.ask(b.name, 'To hit ' + b.hits + '; damage ' + b.text, 'Explain my ' + b.name + ' attack: why it hits at ' + b.hits + ' and does ' + b.text + ', and anything that would make it better.'); };
  };

  /* ---------- rules lookup ---------- */
  Q.lookup = (q) => {
    const N = window.RPGNav;
    if (N) N.go('srd'); else { UI.state.tab = 'srd'; A.render(); }
    if (window.SRDCompendium) window.SRDCompendium.open('all', String(q || '').replace(/\s*[+(].*$/, '').trim());
  };

  /* ---------- what is under the pointer? ---------- */
  const featureIds = () => new Set(A.ch.features.map((f) => f.id));
  const nameIn = (el) => { const h = el.querySelector('b, strong, h3, h4, .ttl, .nm'); const t = (h ? h.textContent : el.innerText.split('\n')[0]) || ''; return t.replace(/\s+/g, ' ').trim().slice(0, 80); };
  Q.identify = (target) => {
    const ch = A.ch; if (!ch) return null;
    const stat = target.closest('[data-tip^="b35:"], [data-stat]');
    if (stat) { const id = stat.dataset.stat || String(stat.dataset.tip).slice(4); if (ch.stats.some((s) => s.id === id)) return { kind: 'stat', id, el: stat, name: ch.stats.find((s) => s.id === id).name }; }
    const atk = target.closest('[data-s35="atk"], [data-s35="atk1"], [data-atk]');
    if (atk) { const id = atk.dataset.v || atk.dataset.atk; if (ch.attacks.some((a) => a.id === id)) return { kind: 'attack', id, el: atk, name: ch.attacks.find((a) => a.id === id).name }; }
    const ids = featureIds(); const stop = document.getElementById('board');
    let el = target;
    for (let i = 0; el && el !== stop && el !== document.body && i < 7; i++, el = el.parentElement) {
      const own = [el.dataset.id, el.dataset.v, el.dataset.fid].find((x) => x && ids.has(x));
      const found = own ? [own] : [...new Set([...el.querySelectorAll('[data-id], [data-v], [data-fid]')].map((x) => x.dataset.id || x.dataset.v || x.dataset.fid).filter((x) => ids.has(x)))];
      if (found.length === 1) { const f = ch.features.find((x) => x.id === found[0]); return { kind: 'feature', id: f.id, el, name: f.name, f }; }
      if (found.length > 1) break;
    }
    const box = target.closest('.card, li, tr, article, .preview-line, .srd-row, .srd-entry, [class*="card"], [class*="row"], [class*="item"]');
    if (!box || box === stop || box.closest('#rpgMenu, .chibi')) return null;
    const name = nameIn(box); if (!name || name.length < 2) return null;
    return { kind: 'thing', el: box, name, text: box.innerText.replace(/\s+\n/g, '\n').slice(0, 900) };
  };

  Q.menu = (thing) => {
    const items = [];
    if (thing.kind === 'stat') {
      items.push({ label: 'Why is it ' + Q.shown(thing.id) + '?', icon: 'scroll-unfurled', go: () => Q.explain(thing.id, thing.el) });
      if (window.Inspect35) items.push({ label: 'Keep it open (Inspector)', icon: 'magnifying-glass', go: () => window.Inspect35.open(thing.id) });
      items.push({ label: 'Ask the Gamemaster', icon: 'crystal-ball', go: () => Q.askStat(thing.id) });
    } else if (thing.kind === 'attack') {
      items.push({ label: 'Why these numbers?', icon: 'scroll-unfurled', go: () => Q.explainAttack(thing.id, thing.el) });
      items.push({ label: 'Ask the Gamemaster', icon: 'crystal-ball', go: () => { const b = Q.attackBreakdown(thing.id); Q.ask(b.name, 'To hit ' + b.hits + '; damage ' + b.text); } });
    } else if (thing.kind === 'feature') {
      const f = thing.f;
      if (f.mode && f.mode !== 'passive' && A.useFeature) items.push({ label: f.on && f.mode === 'toggle' ? 'Turn it off' : 'Use it', icon: 'lightning-bolt', go: () => (f.on && f.mode === 'toggle' ? A.act('End ' + f.name, (ev) => window.Engine.deactivate(A.ch, f.id, ev, 'ended')) : A.useFeature(f.id, thing.el)) });
      if (A.ch.d35 && f.mode === 'action' && window.AttackCosts) items.push({ label: A.ch.attacks.some((x) => x.fid === f.id) ? 'Edit its attack' : 'Make it an attack', icon: 'crossed-swords', go: () => window.AttackCosts.makeAttack(f.id) });
      items.push({ label: 'Ask the Gamemaster', icon: 'crystal-ball', go: () => Q.ask(f.name, (f.desc || '').slice(0, 1200)) });
      items.push({ label: 'Look it up in the rules', icon: 'spell-book', go: () => Q.lookup(f.name) });
    } else {
      items.push({ label: 'Ask the Gamemaster', icon: 'crystal-ball', go: () => Q.ask(thing.name, thing.text) });
      items.push({ label: 'Look it up in the rules', icon: 'spell-book', go: () => Q.lookup(thing.name) });
    }
    items.push({ label: 'Copy the text', icon: 'quill-ink', go: () => { try { navigator.clipboard.writeText(thing.kind === 'thing' ? thing.text : thing.name); UI.toast({ text: 'Copied', kind: 'fade' }); } catch (e) { /* no clipboard */ } } });
    UI.menuPop(thing.name, items, thing.el);
  };

  // runs after the app's own right-click menus (stats, items, hotbar slots), which still win where they exist
  document.addEventListener('contextmenu', (e) => {
    if (e.defaultPrevented || !A.ch || e.shiftKey) return;
    const t = e.target; if (!(t instanceof Element)) return;
    if (t.closest('input, textarea, select, [contenteditable="true"], .chibi, #cmdForm, .modal-root.open')) return;
    if (String(window.getSelection && window.getSelection()) .trim()) return; // let people copy what they selected
    if (!t.closest('#board, #pop, .rail, #hud')) return;
    const thing = Q.identify(t); if (!thing) return;
    e.preventDefault(); Q.menu(thing);
  });

  /* ---------- command bar: pages and rules ---------- */
  const pages = () => {
    const N = window.RPGNav; if (!N) return [];
    const out = [];
    for (const g of N.visible()) for (const [route, name] of g.links) out.push({ route, name, group: g.name });
    return out;
  };
  const pageScore = (q, p) => { const a = words(q).join(' '), n = p.name.toLowerCase(); if (!a) return 0; if (n === a) return 100; if (n.startsWith(a)) return 80; if (words(n).some((w) => w.startsWith(a))) return 70; if (p.group.toLowerCase() === a) return 65; return 0; };
  const bestPage = (q) => pages().map((p) => ({ p, s: pageScore(q, p) })).filter((x) => x.s >= 65).sort((a, b) => b.s - a.s)[0];
  Q.command = (text, t) => {
    let m;
    if ((m = /^(?:go to|goto|go|open|take me to|switch to|show the) (.+?)(?: page| tab)?$/.exec(t))) { const b = bestPage(m[1]); if (b) { window.RPGNav.go(b.p.route); return true; } }
    if ((m = /^(?:rules?(?: for| on| about)?|srd|compendium|look up (.+) in the rules|what does the srd say about) ?(.*)$/.exec(t)) && (m[1] || m[2])) { Q.lookup(m[1] || m[2]); return true; }
    const exact = pages().find((p) => p.name.toLowerCase() === t);
    if (exact) { window.RPGNav.go(exact.route); return true; }
    return false;
  };
  Q.suggest = (q, t) => {
    const s = words(q).join(' '); if (s.length < 2) return [];
    const out = [];
    const bare = s.replace(/^(go to|goto|go|open|take me to) /, '');
    for (const x of pages().map((p) => ({ p, sc: pageScore(bare, p) })).filter((x) => x.sc >= 65).sort((a, b) => b.sc - a.sc).slice(0, 2)) out.push({ text: 'go to ' + x.p.name.toLowerCase(), note: x.p.group });
    if (bare.length > 2 && !/^(go|open|rules?|srd)\b/.test(s)) out.push({ text: 'rules ' + bare, note: 'look it up' });
    return out;
  };

  /* ---------- pages: find, jump, fold, clamp, density ---------- */
  const PG = () => window.PG;
  const save = (patch) => { Object.assign(A.settings, patch); try { PG().settings.set(patch); } catch (e) { /* browser preview */ } };
  const routeKey = () => (window.RPGNav ? window.RPGNav.route() : UI.state.tab) || '';
  const SEC = '#board section.s35-card, #board section.rpg-panel, #board section.panel';
  const headOf = (sec) => sec.querySelector(':scope > h2, :scope > h3, :scope > header > h2, :scope > header > h3');
  // the heading's own words: not its buttons, counts or the little subtitle beside it
  const headText = (h) => { const c = h.cloneNode(true); c.querySelectorAll('button, small, svg, input, select, .badge, [class*="tool"], [class*="acts"]').forEach((x) => x.remove()); return (c.textContent || '').replace(/[\d·…▾▸×+−–-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); };
  const ownFold = (h) => !!h.querySelector('button');
  const sections = () => [...document.querySelectorAll(SEC)].filter((sec) => { const h = headOf(sec); return h && headText(h) && !sec.closest('.qol-tools'); });
  const folds = () => A.settings.qolFold || {};
  const foldKey = (h) => routeKey() + '|' + headText(h);
  const setFold = (sec, on, remember) => {
    sec.classList.toggle('qol-folded', on);
    const h = headOf(sec); if (h) h.setAttribute('aria-expanded', String(!on));
    if (remember) { const f = Object.assign({}, folds()); if (on) f[foldKey(h)] = 1; else delete f[foldKey(h)]; save({ qolFold: f }); }
  };
  Q.sections = sections;
  Q.fold = setFold;

  // find on this page: marks every match, Enter / Shift+Enter walk through them
  let hits = [], at = -1, findQ = '', keepQ = '', keepRoute = '', findFocused = false;
  document.addEventListener('focusin', (e) => { findFocused = e.target && e.target.id === 'qolFind'; });
  const unmark = () => { for (const m of document.querySelectorAll('#board mark.qol-hit')) { const t = document.createTextNode(m.textContent); m.replaceWith(t); t.parentNode && t.parentNode.normalize(); } hits = []; at = -1; };
  const mark = (q, quiet) => {
    unmark(); findQ = q; if (q.length < 2) return count();
    const board = document.getElementById('board'), low = q.toLowerCase();
    const walk = document.createTreeWalker(board, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.toLowerCase().includes(low) && !n.parentElement.closest('.qol-tools, script, style, button.qol-chip') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
    const nodes = []; while (walk.nextNode() && nodes.length < 400) nodes.push(walk.currentNode);
    for (const n of nodes) {
      let node = n;
      for (;;) {
        const i = node.nodeValue.toLowerCase().indexOf(low); if (i < 0) break;
        const hit = node.splitText(i); node = hit.splitText(q.length);
        const m = document.createElement('mark'); m.className = 'qol-hit'; hit.replaceWith(m); m.appendChild(hit); hits.push(m);
      }
    }
    // open folded sections that hold a match
    for (const m of hits) { const sec = m.closest('.qol-folded'); if (sec) setFold(sec, false, false); }
    if (hits.length) go(0, quiet); else count();
  };
  const go = (i, quiet) => {
    if (!hits.length) return count();
    if (hits[at]) hits[at].classList.remove('qol-now');
    at = (i + hits.length) % hits.length; const m = hits[at];
    m.classList.add('qol-now'); if (!quiet) m.scrollIntoView({ block: 'center', behavior: 'smooth' }); count();
  };
  const count = () => { const c = document.querySelector('.qol-count'); if (c) c.textContent = findQ.length < 2 ? '' : hits.length ? (at + 1) + ' of ' + hits.length : 'none here'; };
  Q.find = (q) => mark(String(q || ''));

  const chipName = (h) => headText(h).replace(/^[^A-Za-z]+/, '').slice(0, 28);
  function tools() {
    const board = document.getElementById('board'); if (!board || !A.ch) return;
    const old = board.querySelector('.qol-tools'); if (old) old.remove();
    hits = []; at = -1; findQ = '';
    if (keepRoute !== routeKey()) { keepQ = ''; keepRoute = routeKey(); closeFinder(); }
    const secs = sections();
    // fold what was folded last time
    const f = folds(); for (const sec of secs) { const h = headOf(sec); if (ownFold(h)) continue; h.classList.add('qol-head'); h.tabIndex = 0; setFold(sec, !!f[foldKey(h)], false); }
    // re-mark the open search after a re-render
    const fi = document.getElementById('qolFind'); if (fi && fi.value.trim().length >= 2) mark(fi.value.trim(), true);
  }
  // Ctrl+F opens a small search box over the page; Escape or × closes it. No bar on the page itself.
  function openFinder() {
    let box = document.querySelector('.qol-finder');
    if (!box) {
      box = document.createElement('div'); box.className = 'qol-finder'; box.setAttribute('role', 'search');
      box.innerHTML = '<input type="search" class="in sm" id="qolFind" placeholder="Find on this page" autocomplete="off" aria-label="Find on this page"><span class="qol-count" aria-live="polite"></span><button type="button" class="mini-btn" data-qf="prev" aria-label="Previous">‹</button><button type="button" class="mini-btn" data-qf="next" aria-label="Next">›</button><button type="button" class="mini-btn" data-qf="close" aria-label="Close">×</button>';
      document.body.appendChild(box);
      const inp = box.querySelector('#qolFind'); let tm = 0;
      inp.addEventListener('input', () => { keepQ = inp.value; clearTimeout(tm); tm = setTimeout(() => mark(inp.value.trim()), 160); });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(at + (e.shiftKey ? -1 : 1)); } else if (e.key === 'Escape') { e.stopPropagation(); closeFinder(); } });
      box.addEventListener('click', (e) => { const b = e.target.closest('[data-qf]'); if (!b) return; if (b.dataset.qf === 'close') closeFinder(); else go(at + (b.dataset.qf === 'prev' ? -1 : 1)); });
    }
    const inp = box.querySelector('#qolFind'); inp.focus(); inp.select();
  }
  function closeFinder() { const box = document.querySelector('.qol-finder'); if (box) box.remove(); keepQ = ''; mark(''); }
  Q.openFinder = openFinder; Q.closeFinder = closeFinder;
  function clamp() {
    for (const el of document.querySelectorAll('#board p, #board .desc, #board .srd-text, #board .s35-desc')) {
      if (el.dataset.qolClamp || el.closest('.qol-tools, .modal-root, #pop, form, .qol-why') || el.querySelector('input, textarea, select, button')) continue;
      if ((el.textContent || '').length < 520) continue;
      el.dataset.qolClamp = '1'; el.classList.add('qol-clamp');
      const more = document.createElement('button'); more.type = 'button'; more.className = 'qol-more'; more.textContent = 'more';
      more.onclick = (e) => { e.stopPropagation(); const open = el.classList.toggle('qol-clamp'); more.textContent = open ? 'more' : 'less'; };
      el.after(more);
    }
  }
  const density = () => document.body.classList.toggle('qol-compact', A.settings.density === 'compact');
  function settingsPanel() {
    if (UI.state.tab !== 'settings' || document.getElementById('qolLayout')) return;
    const host = document.querySelector('#board section.rpg-panel'); if (!host) return;
    const sec = document.createElement('section'); sec.className = 'rpg-panel'; sec.id = 'qolLayout';
    const c = A.settings.density === 'compact';
    sec.innerHTML = '<h2>Page layout</h2><p class="hint">Make pages easier to scan. Click any section heading to fold it; folded sections stay folded next time.</p>' +
      '<div class="row35" role="radiogroup" aria-label="Spacing"><button type="button" class="chip' + (!c ? ' on' : '') + '" data-qol-density="comfortable" role="radio" aria-checked="' + !c + '">Comfortable</button><button type="button" class="chip' + (c ? ' on' : '') + '" data-qol-density="compact" role="radio" aria-checked="' + c + '">Compact</button></div>' +
      '<label class="row35"><input type="checkbox" id="qolToolsOn"' + (A.settings.qolTools === false ? '' : ' checked') + '> Show the find-and-jump bar at the top of pages</label>' +
      '<div class="row35"><button type="button" class="btn sm" id="qolUnfold">Open every folded section</button></div>';
    host.before(sec);
    sec.addEventListener('click', (e) => {
      const d = e.target.closest('[data-qol-density]'); if (d) { save({ density: d.dataset.qolDensity }); density(); sec.querySelectorAll('[data-qol-density]').forEach((b) => { const on = b === d; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }); return; }
      if (e.target.closest('#qolUnfold')) { save({ qolFold: {} }); UI.toast({ text: 'Every section is open again', kind: 'fade' }); }
    });
    sec.querySelector('#qolToolsOn').addEventListener('change', (e) => { save({ qolTools: e.target.checked }); });
  }
  // a heading click folds its section (but not clicks on buttons inside the heading)
  document.addEventListener('click', (e) => {
    const h = e.target.closest('#board .qol-head'); if (!h || e.target.closest('button, a, input, select, label')) return;
    const sec = h.parentElement.matches('header') ? h.parentElement.parentElement : h.parentElement;
    setFold(sec, !sec.classList.contains('qol-folded'), true);
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('qol-head')) { e.preventDefault(); e.target.click(); return; }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'f' && A.ch && !document.querySelector('.modal-root.open')) { const i = document.getElementById('qolFind'); e.preventDefault(); openFinder(); }
  });
  const prevAfter = UI.afterBoard;
  // the battle page had its rules-tools button on a row of its own above the layout buttons
  const oneToolbar = () => { const t = document.querySelector('#board > .ws-combat-tools'), bar = document.querySelector('#board > .lay-bar'); if (t && bar) bar.prepend(t); };
  // Feats & features and the Ability editor are one tab with two views
  const featsSwitch = (t) => {
    if (!A.ch || !A.ch.d35) return;
    const feats = false, all = t === 'abilities'; if (!all) return; /* the new Feats & abilities page has its own List/Cards switch */
    const board = document.getElementById('board'); if (!board || board.querySelector('.qol-view')) return;
    const v = document.createElement('div'); v.className = 'qol-view set-seg'; v.setAttribute('role', 'tablist');
    v.innerHTML = '<button type="button" role="tab" aria-selected="' + feats + '" class="' + (feats ? 'on' : '') + '" data-rpg-route="sheet:feats">List</button><button type="button" role="tab" aria-selected="' + all + '" class="' + (all ? 'on' : '') + '" data-rpg-route="abilities">Cards (with conditions)</button>';
    const tb = board.querySelector('.qol-tools'); if (tb) { v.classList.add('in-tools'); tb.querySelector('.qol-find').after(v); } else board.prepend(v);
  };
  UI.afterBoard = (t) => { if (prevAfter) prevAfter(t); try { oneToolbar(); density(); if (t !== 'settings') tools(); featsSwitch(t); clamp(); } catch (e) { console.warn('page tools', e); } };
  density();

  window.QoL = Q;
})();
