/* Table features: things that happen between the DM and the players.
   - Checks: the DM asks for a check by name ("Spot", "Will", "Knowledge (arcana)"). Secret: every app rolls quietly and
     only the DM sees totals. Group: each player gets a card, rolls in their own app (advantage still offered), and the
     DM sees everyone's result in one list. Like Monk's TokenBar group rolls.
   - Quests the DM hands out land in everyone's Journal → Quests.
   - Loot pile: the DM posts a pile, everyone sees it, first to claim an item gets it (the DM's app checks each claim
     and sends the item). Like Item Piles' shared loot.
   - Inspiration: a counter on your sheet (top bar ✦), which the DM can also award.
   Plus Journal → Quests and Journal → People & places for your own notes. */
(() => {
  'use strict';
  const UI = window.UI, E = window.Engine;
  const T = (window.Table35 = {});
  const App = () => window.App;
  const F = () => window.Foundry;
  const esc = (s) => UI.esc(s);
  const num = (v) => Number(v) || 0;

  /* ---------- checks (player side) ---------- */
  const findStat = (ch, key) => {
    const k = String(key || '').trim().toLowerCase();
    return ch.stats.find((s) => s.id.toLowerCase() === k) || ch.stats.find((s) => String(s.name).toLowerCase() === k) || ch.stats.find((s) => String(s.name).toLowerCase().startsWith(k));
  };
  const rollFor = (ch, key, label, opts) => {
    const V = App().V, st = findStat(ch, key);
    if (!st || !V.stats[st.id]) { const r = 1 + Math.floor(Math.random() * 20); return { d20: r, mod: 0, total: r, label: label || key, unknown: true }; }
    const sv = V.stats[st.id], mod = st.display === 'score' ? sv.mod : sv.value;
    if (opts && opts.quiet) { const r = 1 + Math.floor(Math.random() * 20); return { d20: r, mod, total: r + mod, label: label || st.name }; }
    const rows = (sv.terms || []).filter((t) => t.v).map((t) => [t.label, t.v]);
    return { res: window.Dice.check((label || st.name) + (st.display === 'score' ? ' check' : ''), mod, { rows, onAdv: opts && opts.onAdv }), label: label || st.name };
  };
  const report = (payload) => F().send({ type: 'to-gm-result', fromName: App().ch.name, payload });

  T.onCheck = async (ck) => {
    const a = App(), ch = a.ch; if (!ch) return;
    if (ck.secret) { const r = rollFor(ch, ck.stat, ck.label, { quiet: true }); report({ kind: 'secret-result', id: ck.id, label: r.label, char: ch.name, d20: r.d20, mod: r.mod, total: r.total }); return; }
    const ok = await UI.confirm('The DM asks for a ' + (ck.label || ck.stat) + ' check' + (ck.dc ? ' (DC ' + ck.dc + ')' : ''), 'Roll it now in ' + ch.name + '’s app. The DM sees your total.', 'Roll');
    if (!ok) return report({ kind: 'check-result', id: ck.id, label: ck.label || ck.stat, char: ch.name, skipped: true });
    let sent = false;
    const send = (res) => { if (!res) return; report({ kind: 'check-result', id: ck.id, label: ck.label || ck.stat, char: ch.name, d20: res.d20, mod: res.mod, total: res.total, adv: res.adv || '' }); sent = true; };
    const r = rollFor(ch, ck.stat, ck.label, { onAdv: (res) => send(res) });
    // give advantage a few seconds to be picked, then send whatever the roll is
    if (r.res) setTimeout(() => { if (!sent) send(r.res); }, 6000); else send(r);
  };

  /* ---------- quests (player side + your own) ---------- */
  const quests = (ch) => (Array.isArray(ch.quests) ? ch.quests : (ch.quests = []));
  const people = (ch) => (Array.isArray(ch.people) ? ch.people : (ch.people = []));
  const today = () => (window.WorldTime35 && window.WorldTime35.label) || new Date().toLocaleDateString();

  T.onGrant = (p, from) => {
    const a = App(), ch = a.ch; if (!ch) return false;
    let handled = false;
    if (p.check) { T.onCheck(p.check); handled = true; }
    if (p.quest) {
      const q = p.quest;
      a.edit((c) => { const L = quests(c), old = q.id && L.find((x) => x.fromDm === q.id); const rec = { title: q.title, notes: q.notes || '', giver: q.giver || from || 'The DM', reward: q.reward || '', steps: (q.steps || []).map((t) => ({ t, done: false })) }; if (old) Object.assign(old, rec); else L.unshift(Object.assign({ id: E.uid('q'), status: 'active', fromDm: q.id || '', date: today() }, rec)); });
      UI.toast({ text: 'New quest: ' + q.title, sub: 'From ' + (q.giver || from || 'the DM') + ' · Journal → Quests', kind: 'gold', icon: 'scroll-unfurled' }); handled = true;
    }
    if (p.lootPile) { T.pile = p.lootPile; T.showPile(); handled = true; }
    if (p.inspiration) { a.act((p.inspiration > 0 ? 'Gained ' : 'Lost ') + Math.abs(p.inspiration) + ' inspiration (DM)', () => { ch.inspiration = Math.max(0, num(ch.inspiration) + p.inspiration); }); UI.toast({ text: (p.inspiration > 0 ? '+' : '') + p.inspiration + ' inspiration', sub: 'from ' + (from || 'the DM'), kind: 'gold', icon: 'sparkles' }); handled = true; }
    const other = Object.keys(p).filter((k) => !['check', 'quest', 'lootPile', 'inspiration', 'to', 'toName', 'charName'].includes(k));
    return handled && !other.length;
  };

  const STATUS = [['active', 'Active'], ['done', 'Done'], ['failed', 'Failed']];
  UI.views.quests = (ch) => {
    const L = quests(ch), f = UI.state.questF || 'active';
    const shown = L.filter((q) => f === 'all' || q.status === f);
    let h = '<div class="tb-page"><header class="pg-h"><h2>Quests</h2><div class="seg">' + [['active', 'Active'], ['done', 'Done'], ['failed', 'Failed'], ['all', 'All']].map(([v, l]) => '<button type="button" class="' + (f === v ? 'on' : '') + '" data-q="filter" data-v="' + v + '">' + l + ' <small>' + (v === 'all' ? L.length : L.filter((q) => q.status === v).length) + '</small></button>').join('') + '</div><span class="grow"></span><button type="button" class="btn primary" data-q="new">+ New quest</button></header>';
    if (!shown.length) h += '<p class="empty">' + (L.length ? 'Nothing here.' : 'No quests yet. Add one, or the DM can send one to the whole party from Game Master → Party.') + '</p>';
    h += '<div class="q-list">' + shown.map((q) => {
      const done = q.steps.filter((s) => s.done).length;
      return '<section class="q-card s-' + q.status + '"><div class="q-top"><input class="in q-title" value="' + esc(q.title) + '" data-qf="title" data-id="' + q.id + '" aria-label="Quest name"><select class="in sm" data-qf="status" data-id="' + q.id + '">' + STATUS.map(([v, l]) => '<option value="' + v + '"' + (q.status === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select><button type="button" class="mini-btn" data-q="del" data-id="' + q.id + '" title="Delete quest">×</button></div>' +
        '<div class="q-meta">' + [q.giver ? 'From ' + esc(q.giver) : '', q.date ? esc(q.date) : '', q.reward ? 'Reward: ' + esc(q.reward) : '', q.steps.length ? done + '/' + q.steps.length + ' steps' : ''].filter(Boolean).join(' · ') + '</div>' +
        '<ul class="q-steps">' + q.steps.map((s, i) => '<li><label><input type="checkbox" data-q="step" data-id="' + q.id + '" data-i="' + i + '"' + (s.done ? ' checked' : '') + '> <span class="' + (s.done ? 'done' : '') + '">' + esc(s.t) + '</span></label></li>').join('') +
        '<li><input class="in sm q-add" placeholder="Add a step and press Enter" data-q="addstep" data-id="' + q.id + '"></li></ul>' +
        '<textarea class="in q-notes" rows="2" placeholder="Notes" data-qf="notes" data-id="' + q.id + '">' + esc(q.notes || '') + '</textarea></section>';
    }).join('') + '</div></div>';
    return h;
  };
  const KINDS = [['person', 'Person'], ['place', 'Place'], ['group', 'Faction']];
  const ATT = ['Friendly', 'Neutral', 'Wary', 'Hostile', 'Unknown'];
  UI.views.people = (ch) => {
    const L = people(ch), q = (UI.state.peopleQ || '').toLowerCase();
    const shown = L.filter((p) => !q || (p.name + ' ' + p.notes + ' ' + p.where).toLowerCase().includes(q));
    return '<div class="tb-page"><header class="pg-h"><h2>People &amp; places</h2><input class="in" placeholder="Search names and notes" value="' + esc(UI.state.peopleQ || '') + '" data-p="search"><span class="grow"></span><button type="button" class="btn" data-p="new" data-k="place">+ Place</button><button type="button" class="btn primary" data-p="new" data-k="person">+ Person</button></header>' +
      (shown.length ? '' : '<p class="empty">' + (L.length ? 'No match.' : 'Everyone you meet and everywhere you go. Add them as they come up.') + '</p>') +
      '<div class="pp-grid">' + shown.map((p) => '<section class="pp-card k-' + p.kind + '"><div class="q-top"><input class="in q-title" value="' + esc(p.name) + '" data-pf="name" data-id="' + p.id + '" aria-label="Name"><select class="in sm" data-pf="kind" data-id="' + p.id + '">' + KINDS.map(([v, l]) => '<option value="' + v + '"' + (p.kind === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select><button type="button" class="mini-btn" data-p="del" data-id="' + p.id + '" title="Delete">×</button></div>' +
        (p.kind === 'place' ? '' : '<div class="row35"><select class="in sm" data-pf="attitude" data-id="' + p.id + '">' + ATT.map((x) => '<option' + (p.attitude === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select><input class="in sm" placeholder="Where you met" value="' + esc(p.where || '') + '" data-pf="where" data-id="' + p.id + '"></div>') +
        '<textarea class="in q-notes" rows="3" placeholder="Notes" data-pf="notes" data-id="' + p.id + '">' + esc(p.notes || '') + '</textarea><div class="q-meta">' + esc(p.date || '') + '</div></section>').join('') + '</div></div>';
  };
  // one handler each, editing in place: type and it saves (no dialogs, no Save button)
  document.addEventListener('change', (e) => {
    const t = e.target; const a = App(); if (!a || !a.ch) return;
    if (t.dataset.qf) a.edit((c) => { const q = quests(c).find((x) => x.id === t.dataset.id); if (q) q[t.dataset.qf] = t.value; }, { undo: false });
    if (t.dataset.pf) a.edit((c) => { const p = people(c).find((x) => x.id === t.dataset.id); if (p) p[t.dataset.pf] = t.value; }, { undo: false });
    if (t.dataset.q === 'step') a.edit((c) => { const q = quests(c).find((x) => x.id === t.dataset.id); if (q && q.steps[t.dataset.i]) q.steps[t.dataset.i].done = t.checked; if (q && q.steps.length && q.steps.every((s) => s.done) && q.status === 'active') { q.status = 'done'; UI.toast({ text: 'Quest done: ' + q.title, kind: 'gold', icon: 'scroll-unfurled' }); } });
  });
  document.addEventListener('keydown', (e) => {
    const t = e.target; if (e.key !== 'Enter' || !t.dataset) return;
    if (t.dataset.q === 'addstep' && t.value.trim()) { e.preventDefault(); const v = t.value.trim(); App().edit((c) => { const q = quests(c).find((x) => x.id === t.dataset.id); if (q) q.steps.push({ t: v, done: false }); }); }
  });
  document.addEventListener('input', (e) => { const t = e.target; if (t.dataset && t.dataset.p === 'search') { UI.state.peopleQ = t.value; clearTimeout(T._st); T._st = setTimeout(() => { App().render(); const i = document.querySelector('[data-p="search"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); } });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest && e.target.closest('[data-q],[data-p]'); if (!b || b.tagName === 'INPUT' || b.tagName === 'SELECT') return;
    const a = App(); if (!a || !a.ch) return;
    const q = b.dataset.q, p = b.dataset.p;
    if (q === 'filter') { UI.state.questF = b.dataset.v; a.render(); }
    if (q === 'new') { a.edit((c) => quests(c).unshift({ id: E.uid('q'), title: 'New quest', status: 'active', steps: [], notes: '', date: today() })); UI.state.questF = 'active'; setTimeout(() => { const i = document.querySelector('.q-title'); if (i) { i.focus(); i.select(); } }, 50); }
    if (q === 'del' && await UI.confirm('Delete this quest?', '', 'Delete', true)) a.edit((c) => { c.quests = quests(c).filter((x) => x.id !== b.dataset.id); });
    if (p === 'new') { a.edit((c) => people(c).unshift({ id: E.uid('pp'), name: b.dataset.k === 'place' ? 'New place' : 'New person', kind: b.dataset.k, attitude: 'Unknown', where: (window.WorldTime35 && '') || '', notes: '', date: today() })); setTimeout(() => { const i = document.querySelector('.pp-card .q-title'); if (i) { i.focus(); i.select(); } }, 50); }
    if (p === 'del' && await UI.confirm('Delete this entry?', '', 'Delete', true)) a.edit((c) => { c.people = people(c).filter((x) => x.id !== b.dataset.id); });
  });

  /* ---------- loot pile ---------- */
  T.pile = null;
  T.showPile = () => {
    const P = T.pile; if (!P) return;
    const free = P.items.filter((i) => !i.claimedBy);
    UI.modal({ title: P.title || 'Loot', icon: 'swap-bag', body: (P.closed ? '<p class="hint">The DM closed this pile.</p>' : '<p class="hint">First to claim gets it. The DM’s app hands it over.</p>') + '<div class="lp-list">' + P.items.map((i) => '<div class="lp-row' + (i.claimedBy ? ' taken' : '') + '"><b>' + (i.qty > 1 ? i.qty + '× ' : '') + esc(i.name) + '</b><small>' + esc(i.desc || '') + '</small>' + (i.claimedBy ? '<span class="lp-who">' + esc(i.claimedBy) + '</span>' : P.closed ? '' : '<button type="button" class="btn sm primary" data-lp="' + esc(i.key) + '">Claim</button>') + '</div>').join('') + '</div>', footer: '<span class="grow"></span><span class="hint">' + free.length + ' left</span><button class="btn" data-close>Close</button>', onMount: (m) => {
      m.addEventListener('click', (e) => { const c = e.target.closest('[data-lp]'); if (!c) return; c.disabled = true; c.textContent = 'Asked…'; F().send({ type: 'loot-claim', fromName: App().ch.name, payload: { pile: P.id, key: c.dataset.lp } }); });
    } });
  };

  /* ---------- loot pile (DM side) ---------- */
  const PILES = 'pgm-loot-piles';
  const piles = () => { try { return JSON.parse(localStorage.getItem(PILES) || '[]'); } catch (e) { return []; } };
  const savePiles = (L) => { try { localStorage.setItem(PILES, JSON.stringify(L.slice(-10))); } catch (e) { /* full */ } };
  const broadcast = (pile) => F().sendGM({ lootPile: { id: pile.id, title: pile.title, closed: !!pile.closed, items: pile.items.map((i) => ({ key: i.key, name: i.name, qty: i.qty, desc: (i.desc || '').slice(0, 600), claimedBy: i.claimedBy || '' })) } });
  T.newPile = async () => {
    const txt = await UI.prompt('What’s in the pile?', 'Separate items with commas: “3 Potion of Cure Light Wounds, Longsword +1, Rope”. Coins go out from the Rewards page.', '');
    if (!txt) return;
    const items = txt.split(/\n|,(?![^(]*\))/).map((l) => l.trim()).filter(Boolean).map((l) => { const m = /^(\d+)\s*[x×]?\s+(.+)$/i.exec(l); return { key: E.uid('lp'), name: (m ? m[2] : l).slice(0, 150), qty: m ? Math.min(999, Number(m[1])) : 1 }; });
    if (!items.length) return;
    // fill in SRD details when the name matches (price, weight, description)
    try { await window.SRD.load(['magicItems', 'weapons', 'armor', 'goods']); for (const it of items) { let hit = null; for (const t of ['magicItems', 'weapons', 'armor', 'goods']) { hit = hit || window.SRD.find(t, it.name); } if (hit) { it.desc = String(hit.text || hit.desc || '').slice(0, 600); it.srd = hit; } } } catch (e) { /* plain names are fine */ }
    const pile = { id: E.uid('pile'), title: 'Loot · ' + today(), items };
    const L = piles(); L.push(pile); savePiles(L);
    const r = await broadcast(pile);
    UI.toast({ text: r && r.ok ? 'Loot pile posted' : 'Pile not sent', sub: r && r.ok ? items.length + ' items. Players claim from their app.' : (r && r.error) || 'Update the Link module.', kind: r && r.ok ? 'gold' : 'warn', icon: 'swap-bag' });
  };
  T.onClaim = async (m) => {
    const fA = F(); if (!fA.status.isGM) return;
    const L = piles(), pile = L.find((x) => x.id === (m.payload && m.payload.pile)); if (!pile || pile.closed) return;
    const it = pile.items.find((x) => x.key === m.payload.key); if (!it || it.claimedBy) return;
    it.claimedBy = m.fromName || m.fromUser || 'a player'; savePiles(L);
    const sent = await fA.sendGM({ items: [{ name: it.name, qty: it.qty, desc: it.desc || '', srdId: it.srd && it.srd.id ? String(it.srd.id) : undefined, kind: it.srd && it.srd.kind ? String(it.srd.kind) : undefined }], note: 'From the loot pile' }, m.fromUserId);
    if (!sent || !sent.ok) { it.claimedBy = ''; savePiles(L); }
    await broadcast(pile);
    UI.toast({ text: it.claimedBy ? it.claimedBy + ' took ' + it.name : 'Couldn’t hand over ' + it.name, kind: it.claimedBy ? 'info' : 'warn', icon: 'swap-bag' });
  };
  T.closePile = async () => { const L = piles(), p = L[L.length - 1]; if (!p) return; p.closed = true; savePiles(L); await broadcast(p); UI.toast({ text: 'Loot pile closed', kind: 'fade' }); };
  T.askCheck = async (secret) => {
    const fA = F(); if (!fA.connected || !fA.status.isGM) return UI.toast({ text: 'Connect as the Foundry GM first', kind: 'warn' });
    const stat = await UI.prompt(secret ? 'Secret check: which one?' : 'Group check: which one?', 'A skill, save or ability by name: Spot, Listen, Will, Knowledge (arcana), Strength…', 'Spot'); if (!stat) return;
    const dcTxt = secret ? '' : await UI.prompt('DC? (optional)', 'Leave empty to just see totals.', '');
    const id = E.uid('ck'), dc = Math.max(0, Math.min(99, Math.floor(Number(dcTxt) || 0)));
    T.results = { id, label: stat, dc, secret, rows: [] };
    const r = await fA.sendGM({ check: { id, stat: stat.trim(), label: stat.trim(), secret: !!secret, dc: dc || 0 } });
    UI.toast({ text: r && r.ok ? (secret ? 'Secret ' : 'Group ') + stat + ' check sent' : 'Not sent', sub: r && r.ok ? 'Results show in Game Master → Party.' : (r && r.error) || '', kind: r && r.ok ? 'gold' : 'warn' });
    App().render();
  };
  T.onResult = (p) => {
    if (!T.results || T.results.id !== p.id) T.results = { id: p.id, label: p.label, dc: 0, rows: [] };
    T.results.rows = T.results.rows.filter((r) => r.char !== p.char).concat([p]);
    UI.toast({ text: p.char + ': ' + (p.skipped ? 'skipped' : p.label + ' ' + p.total), sub: p.adv ? 'with ' + (p.adv === 'adv' ? 'advantage' : 'disadvantage') + ' picked after the roll' : '', kind: 'info', icon: 'rolling-dices' });
    if (UI.state.tab === 'dm') App().render();
  };
  T.dmCard = () => {
    const R = T.results;
    return '<section class="s35-card"><h3>Table</h3><div class="row35" style="flex-wrap:wrap;gap:6px"><button type="button" class="btn sm" data-tb="group">Ask for a group check</button><button type="button" class="btn sm" data-tb="secret">Roll a secret check</button><button type="button" class="btn sm" data-tb="pile">Post a loot pile</button>' + (piles().length ? '<button type="button" class="btn sm ghost" data-tb="close">Close the last pile</button>' : '') + '<button type="button" class="btn sm" data-tb="quest">Send a quest</button><button type="button" class="btn sm" data-tb="insp">Give inspiration</button></div>' +
      (R && R.rows.length ? '<h4 style="margin-top:10px">' + esc(R.label) + (R.dc ? ' · DC ' + R.dc : '') + '</h4><ul class="cond35">' + R.rows.slice().sort((x, y) => num(y.total) - num(x.total)).map((r) => '<li><b>' + esc(r.char) + '</b> ' + (r.skipped ? 'skipped' : r.total + ' <small>(d20 ' + r.d20 + (r.mod >= 0 ? ' + ' : ' − ') + Math.abs(r.mod) + ')</small>' + (R.dc ? (r.total >= R.dc ? ' ✓' : ' ✗') : '')) + '</li>').join('') + '</ul>' : '') + '</section>';
  };
  document.addEventListener('click', async (e) => {
    const b = e.target.closest && e.target.closest('[data-tb]'); if (!b) return;
    const k = b.dataset.tb, fA = F();
    if (k === 'group') T.askCheck(false);
    if (k === 'secret') T.askCheck(true);
    if (k === 'pile') T.newPile();
    if (k === 'close') T.closePile();
    if (k === 'quest') {
      const title = await UI.prompt('Quest name', 'It appears in every player’s Journal → Quests.', ''); if (!title) return;
      const steps = await UI.prompt('Steps (optional)', 'One per line, or separated by commas.', '');
      const r = await fA.sendGM({ quest: { id: E.uid('dq'), title, steps: String(steps || '').split(/\n|,/).map((x) => x.trim()).filter(Boolean), giver: 'The DM' } });
      UI.toast({ text: r && r.ok ? 'Quest sent' : 'Not sent', sub: r && r.ok ? '' : (r && r.error) || '', kind: r && r.ok ? 'gold' : 'warn' });
    }
    if (k === 'insp') {
      const who = (fA.party || []).filter((m) => m.app); if (!who.length) return UI.toast({ text: 'No linked players', kind: 'warn' });
      UI.menuPop('Give 1 inspiration to…', who.map((m) => ({ label: m.name, note: m.user, go: async () => { const r = await fA.sendGM({ inspiration: 1 }, m.userId); UI.toast({ text: r && r.ok ? 'Inspiration to ' + m.name : 'Not sent', kind: r && r.ok ? 'gold' : 'warn' }); } })).concat([{ label: 'Everyone', go: async () => { const r = await fA.sendGM({ inspiration: 1 }); UI.toast({ text: r && r.ok ? 'Inspiration to everyone' : 'Not sent', kind: r && r.ok ? 'gold' : 'warn' }); } }]), b);
    }
  });

  /* ---------- inspiration chip (top bar) ---------- */
  const chip = () => {
    const a = App(), ch = a && a.ch; let el = document.getElementById('inspChip');
    const dot = document.getElementById('saveDot');
    if (!el && dot && dot.parentElement) { el = document.createElement('span'); el.id = 'inspChip'; el.className = 'wt-chip insp-chip'; el.setAttribute('role', 'button'); el.tabIndex = 0; el.title = 'Inspiration: click to spend or add'; dot.parentElement.insertBefore(el, dot); el.addEventListener('click', () => T.inspMenu(el)); }
    if (el) { const n = ch ? num(ch.inspiration) : 0; el.innerHTML = '✦ <b>' + n + '</b> <span class="insp-lab">Inspiration</span>'; el.setAttribute('aria-label', n + ' inspiration point' + (n === 1 ? '' : 's') + ': click to spend or add'); el.hidden = !ch; }
  };
  T.inspMenu = (anchor) => {
    const a = App(), ch = a.ch; if (!ch) return;
    const n = num(ch.inspiration);
    UI.menuPop('Inspiration: ' + n, [
      { label: 'Spend one', icon: 'sparkles', go: () => { if (n < 1) return UI.toast({ text: 'No inspiration left', kind: 'warn' }); a.act('Spent 1 inspiration', () => { ch.inspiration = n - 1; }); UI.toast({ text: 'Inspiration spent', sub: (n - 1) + ' left', kind: 'gold', icon: 'sparkles' }); } },
      { label: 'Gain one', icon: 'plus', go: () => a.act('Gained 1 inspiration', () => { ch.inspiration = n + 1; }) },
      { label: 'Set to…', icon: 'pencil', go: async () => { const v = await UI.prompt('Inspiration points', '', String(n)); if (v == null) return; a.act('Inspiration set', () => { ch.inspiration = Math.max(0, Math.floor(Number(v) || 0)); }); } },
    ], anchor);
  };
  const after = UI.afterBoard;
  UI.afterBoard = (t) => { if (after) after(t); try { chip(); } catch (e) { /* top bar not ready */ } };

  /* ---------- Journal menu entries ---------- */
  const addLinks = () => { const N = window.RPGNav; if (!N || !N.nav) return setTimeout(addLinks, 50); const g = N.nav.find((x) => x.id === 'chronicle'); if (g && !g.links.some((l) => l[0] === 'quests')) g.links.splice(2, 0, ['quests', 'Quests'], ['people', 'People & places']); };
  addLinks();
})();
