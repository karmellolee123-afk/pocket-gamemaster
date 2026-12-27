/* wave3.js — 0.3.48, wave 3 of the missing-features list:
   - Identify items: mark an item unidentified (it shows as "Unidentified ring"), identify it later.
   - Shopping cart: buy from the rulebook (goods, weapons, armor) with a cart and a total, paid from your purse.
   - Party skill comparison: who should roll Spot? (friends' numbers come through the Link module).
   - Flanking from the map: you and an ally on opposite sides of your target = +2 on melee attacks, on its own.
   - Map pings: ping your target on everyone's Foundry map.
   - Gamepad: D-pad moves between buttons, A presses, B goes back, bumpers flip menu tabs.
   - Item history: what happened to each item and when.
   - Spell tips by target: "Recall lore" (a Knowledge check, DC 10 + its HD) reveals immunities and weak spots;
     your spellbook then flags spells the target shrugs off. Needs the standard monster's name. */
(() => {
  'use strict';
  const UI = window.UI, E = window.Engine;
  const esc = (s) => UI.esc(s);
  const App = () => window.App;
  const num = (v) => Number(v) || 0;
  const X = (window.Wave3 = {});

  /* ---------- identify items ---------- */
  const kindWord = (it) => { const n = String(it.name || '').toLowerCase(); for (const [re, w] of [[/ring/, 'ring'], [/amulet|necklace|periapt|brooch/, 'amulet'], [/cloak|cape|mantle/, 'cloak'], [/boots|slippers/, 'boots'], [/gloves|gauntlet|bracers/, 'bracers'], [/belt|girdle/, 'belt'], [/potion|elixir|oil/, 'potion'], [/scroll/, 'scroll'], [/wand/, 'wand'], [/staff/, 'staff'], [/rod/, 'rod'], [/sword|axe|mace|bow|dagger|spear|hammer|blade|flail|pick|lance/, 'weapon'], [/armor|plate|mail|shield/, 'armor']]) if (re.test(n)) return w; return 'item'; };
  X.unidentify = (it) => { if (it.unid) return; it.unid = { name: it.name, desc: it.desc || '', mods: it.mods || null }; it.name = 'Unidentified ' + kindWord(it); it.desc = 'You haven’t worked out what this does yet. Identify, Detect Magic + Spellcraft, or ask your DM.'; if (it.mods) it.mods = []; };
  X.identify = (it) => { if (!it.unid) return; it.name = it.unid.name; it.desc = it.unid.desc; if (it.unid.mods) it.mods = it.unid.mods; delete it.unid; };

  /* ---------- item history ---------- */
  const snapItems = (ch) => { const m = new Map(); for (const it of (ch && ch.d35 && ch.d35.gear.items) || []) m.set(it.id, { name: it.name, qty: Math.max(1, num(it.qty) || 1), eq: !!it.equipped, st: !!it.stored, dr: !!it.dropped }); return m; };
  X.diff = (ch, before, why) => {
    const after = snapItems(ch), out = [], now = Date.now();
    for (const [id, a] of after) {
      const b = before.get(id);
      if (!b) out.push({ id, name: a.name, what: 'Got ' + (a.qty > 1 ? a.qty + '× ' : '') });
      else {
        if (a.qty !== b.qty) out.push({ id, name: a.name, what: (a.qty > b.qty ? '+' : '−') + Math.abs(a.qty - b.qty) + ' (now ' + a.qty + ')' });
        if (a.eq !== b.eq) out.push({ id, name: a.name, what: a.eq ? 'Equipped' : 'Took off' });
        if (a.st !== b.st) out.push({ id, name: a.name, what: a.st ? 'Into the camp chest' : 'Out of the camp chest' });
        if (a.dr !== b.dr) out.push({ id, name: a.name, what: a.dr ? 'Dropped' : 'Picked up' });
        if (a.name !== b.name) out.push({ id, name: a.name, what: 'Renamed from ' + b.name });
      }
    }
    for (const [id, b] of before) if (!after.has(id)) out.push({ id, name: b.name, what: 'Gone' });
    if (!out.length) return;
    const log = (ch.itemLog = Array.isArray(ch.itemLog) ? ch.itemLog : []);
    for (const o of out) log.push({ t: now, id: o.id, n: String(o.name).slice(0, 60), w: o.what, why: String(why || '').slice(0, 60) });
    if (log.length > 300) log.splice(0, log.length - 300);
  };
  const wrapHistory = () => {
    const A = App(); if (!A || !A.act || A.act.__w3 || A.__w3Hist) return; A.__w3Hist = true;
    const oldAct = A.act; A.act = function (label, fn) { const ch = A.ch; const before = ch && ch.d35 ? snapItems(ch) : null; const r = oldAct.apply(this, arguments); try { if (before && A.ch === ch) X.diff(ch, before, label); } catch (e) { /* history never breaks an action */ } return r; }; A.act.__w3 = true;
    const oldEdit = A.edit; A.edit = function (fn, opts) { const ch = A.ch; const before = ch && ch.d35 ? snapItems(ch) : null; const r = oldEdit.apply(this, arguments); try { if (before && A.ch === ch) X.diff(ch, before, 'Edit'); } catch (e) { /* */ } return r; }; A.edit.__w3 = true;
  };
  X.historyFor = (ch, it) => (ch.itemLog || []).filter((l) => l.id === it.id || l.n === it.name || (it.unid && l.n === it.unid.name)).slice(-30).reverse();
  X.showHistory = (it) => {
    const ch = App().ch, rows = X.historyFor(ch, it);
    UI.modal({ title: 'History: ' + it.name, icon: 'scroll-unfurled', body: rows.length ? '<ul class="ih-list">' + rows.map((r) => '<li><small>' + new Date(r.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '</small><b>' + esc(r.w) + (r.w.startsWith('Got') ? esc(r.n) : '') + '</b>' + (r.why && r.why !== 'Edit' ? '<span class="muted">' + esc(r.why) + '</span>' : '') + '</li>').join('') + '</ul>' : '<p class="muted">Nothing recorded yet. Changes from now on show here.</p>', footer: '<span class="grow"></span><button class="btn primary" data-close>OK</button>' });
  };

  /* item menu additions: identify, history */
  const wrapMenu = () => {
    const B = window.Body35; if (!B || !B.itemMenu || B.itemMenu.__w3 || B.__w3Menu) return false; B.__w3Menu = true;
    const old = B.itemMenu; B.itemMenu = function (id, anchor) {
      const ch = App().ch, it = ch && ch.d35 && ch.d35.gear.items.find((x) => x.id === id);
      if (it) {
        X._extra = [
          it.unid ? { label: 'Identify it', icon: 'magnifying-glass', go: () => { App().act('Identified ' + it.unid.name, () => X.identify(it)); UI.toast({ text: 'It’s ' + it.name + '!', kind: 'gold' }); } } : { label: 'Mark as unidentified', icon: 'magnifying-glass', go: () => App().act('Marked unidentified', () => X.unidentify(it)) },
          { label: 'History', icon: 'scroll-unfurled', go: () => X.showHistory(it) },
        ];
      }
      try { return old.apply(this, arguments); } finally { X._extra = null; }
    };
    B.itemMenu.__w3 = true; return true;
  };
  /* menuPop is shared, so the extras join only menus opened from an item */
  const wrapPop = () => {
    if (!UI.menuPop || UI.menuPop.__w3) return;
    const old = UI.menuPop; UI.menuPop = function (title, items, anchor) { if (X._extra) { items = items.concat(X._extra); X._extra = null; } return old.call(this, title, items, anchor); }; UI.menuPop.__w3 = true;
  };

  /* ---------- shopping cart ---------- */
  X.priceOf = (x) => { const m = /([\d,.]+)\s*(pp|gp|sp|cp)/i.exec(String(x.cost || x.price || '')); return m ? Number(m[1].replace(/,/g, '')) * ({ pp: 10, gp: 1, sp: 0.1, cp: 0.01 })[m[2].toLowerCase()] : null; };
  X.cartTotal = (cart) => cart.reduce((n, c) => n + c.price * c.qty, 0);
  X.shop = () => window.SessionBook.open('Shop');
  // Keep the original catalogue available to legacy integrations, outside Gear.
  X.rulebookShop = async () => {
    const A = App(), ch = A.ch; if (!ch || !ch.d35) return;
    const S = window.SRD; await Promise.all(['goods', 'weapons', 'armor'].map((k) => S.load(k).catch(() => null)));
    const stock = []; for (const k of ['goods', 'weapons', 'armor']) for (const x of S.list(k) || []) { const p = X.priceOf(x); if (p != null && p > 0) stock.push({ k, x, p }); }
    const cart = []; const G = window.Gifts35;
    const purse = () => G ? G.purseCp(ch.d35.gear.coins || {}) / 100 : 0;
    const coin = (gp) => (G ? G.coinText(gp) : gp + ' gp');
    const m = UI.modal({ title: 'Shop', icon: 'shop', cls: 'wide', body: '<div class="shop35"><div><input class="in" id="shQ" placeholder="Search rope, longsword, chain shirt…" autofocus><div class="shop-l" id="shL"></div></div><aside class="shop-cart"><h3>Cart</h3><div id="shC"></div></aside></div>',
      footer: '<span class="muted" id="shP"></span><span class="grow"></span><button class="btn" data-close>Close</button><button class="btn primary" id="shBuy" disabled>Buy</button>' });
    const L = m.querySelector('#shL'), Cn = m.querySelector('#shC'), Q = m.querySelector('#shQ'), buy = m.querySelector('#shBuy'), P = m.querySelector('#shP');
    const drawList = () => { const q = Q.value.trim().toLowerCase(); const hits = stock.filter((s) => !q || s.x.name.toLowerCase().includes(q)).slice(0, 60); L.innerHTML = hits.map((s, i) => '<button type="button" class="shop-i" data-sh="' + stock.indexOf(s) + '"><b>' + esc(s.x.name) + '</b><span>' + coin(s.p) + '</span></button>').join('') || '<p class="muted">Nothing by that name.</p>'; };
    const drawCart = () => {
      const tot = X.cartTotal(cart), have = purse();
      Cn.innerHTML = cart.length ? cart.map((c, i) => '<div class="cart-r"><span>' + esc(c.name) + '</span><input type="number" class="in sm" min="0" value="' + c.qty + '" data-cq="' + i + '" aria-label="How many"><b>' + coin(c.price * c.qty) + '</b></div>').join('') + '<div class="cart-t">Total <b>' + coin(tot) + '</b></div>' : '<p class="muted">Click things to add them.</p>';
      P.textContent = 'Your purse: ' + coin(have); buy.disabled = !cart.length || tot > have + 1e-9; buy.textContent = tot > have + 1e-9 ? 'Not enough coins' : 'Buy (' + coin(tot) + ')';
    };
    Q.oninput = drawList; drawList(); drawCart();
    L.addEventListener('click', (e) => { const b = e.target.closest('[data-sh]'); if (!b) return; const s = stock[+b.dataset.sh]; const c = cart.find((y) => y.src === s.x); if (c) c.qty++; else cart.push({ src: s.x, name: s.x.name, price: s.p, qty: 1, k: s.k }); drawCart(); });
    Cn.addEventListener('change', (e) => { const i = e.target.dataset && e.target.dataset.cq; if (i == null) return; const q = Math.max(0, Math.floor(Number(e.target.value) || 0)); if (!q) cart.splice(+i, 1); else cart[+i].qty = q; drawCart(); });
    buy.onclick = () => {
      const tot = X.cartTotal(cart); let ok = false;
      A.act('Bought ' + cart.length + ' thing' + (cart.length === 1 ? '' : 's') + ' (' + coin(tot) + ')', () => {
        ch.d35.gear.coins = ch.d35.gear.coins || {}; if (!G.pay(ch.d35.gear.coins, tot)) return; ok = true;
        for (const c of cart) { const it = { id: E.uid('i'), name: c.name, qty: c.qty, cost: c.src.cost || coin(c.price), wt: c.src.weight || c.src.wt || '', desc: c.src.desc || c.src.text || '' }; ch.d35.gear.items.push(it); }
      });
      if (!ok) return UI.toast({ text: 'Not enough coins', kind: 'warn' });
      UI.closeModal(); UI.toast({ text: 'Bought ' + cart.map((c) => (c.qty > 1 ? c.qty + '× ' : '') + c.name).join(', '), sub: coin(tot) + ' paid', kind: 'gold', icon: 'swap-bag' });
    };
  };

  /* ---------- party skill comparison ---------- */
  X.partyRows = () => {
    const A = App(), F = window.Foundry, me = A.ch, rows = [];
    const mine = F && F.partySkills ? F.partySkills(me) : null; if (mine) rows.push({ name: me.name + ' (you)', skills: mine });
    for (const p of (F && F.party) || []) if (p && p.skills && p.name !== (me && me.name)) rows.push({ name: p.name, skills: p.skills });
    for (const c of (A.allChars ? A.allChars() : [])) if (c && c !== me && c.d35 && !c.sample && !rows.some((r) => r.name === c.name)) { /* other local characters have no computed numbers here */ }
    return rows;
  };
  X.partySkills = () => {
    const rows = X.partyRows(), F = window.Foundry, names = (F && F.PARTY_SKILLS) || [];
    if (rows.length < 2) return UI.toast({ text: 'Only your numbers so far', sub: 'Friends show up here once they run Pocket Gamemaster with Link 1.8.15.', kind: 'info' });
    const body = '<table class="t35 pskills"><thead><tr><th>Skill</th>' + rows.map((r) => '<th>' + esc(r.name) + '</th>').join('') + '<th>Best</th></tr></thead><tbody>' + names.map((n) => {
      const vals = rows.map((r) => (r.skills && Number.isFinite(r.skills[n]) ? r.skills[n] : null)); const top = Math.max(...vals.filter((v) => v != null)); if (!Number.isFinite(top)) return '';
      const who = rows.filter((r, i) => vals[i] === top).map((r) => r.name.replace(' (you)', '')).join(', ');
      return '<tr><th>' + esc(n) + '</th>' + vals.map((v) => '<td class="' + (v === top ? 'best' : '') + '">' + (v == null ? '—' : (v >= 0 ? '+' : '') + v) + '</td>').join('') + '<td>' + esc(who) + '</td></tr>';
    }).join('') + '</tbody></table>';
    UI.modal({ title: 'Party skills: who should roll?', icon: 'two-shadows', cls: 'wide', body, footer: '<span class="grow"></span><button class="btn primary" data-close>OK</button>' });
  };

  /* ---------- flanking from the map ---------- */
  /* 3.5: you flank when an ally threatens the target from the opposite side: a line between your centres passes
     through opposite sides of its space. We check adjacency (reach 5 ft) on the grid. */
  X.flanking = (tokens, target, me) => {
    if (!target || !me) return false;
    const box = (t) => ({ x0: t.gx, y0: t.gy, x1: t.gx + (t.gw || 1) - 1, y1: t.gy + (t.gh || 1) - 1 });
    const T = box(target);
    const adj = (t) => { const b = box(t); return b.x0 <= T.x1 + 1 && b.x1 >= T.x0 - 1 && b.y0 <= T.y1 + 1 && b.y1 >= T.y0 - 1 && !(b.x0 <= T.x1 && b.x1 >= T.x0 && b.y0 <= T.y1 && b.y1 >= T.y0); };
    if (!adj(me)) return false;
    const cx = (T.x0 + T.x1) / 2, cy = (T.y0 + T.y1) / 2, c = (t) => { const b = box(t); return [(b.x0 + b.x1) / 2 - cx, (b.y0 + b.y1) / 2 - cy]; };
    const [mx, my] = c(me);
    /* opposite on each axis: signs flip, or both are level with the target on that axis */
    const opp = (a, m) => (a === 0 && m === 0) || (a !== 0 && m !== 0 && Math.sign(a) === -Math.sign(m));
    return tokens.some((a) => {
      if (a === me || a.id === target.id || a.hidden || a.disposition === -1 || !(a.pc || a.disposition === 1) || !Number.isFinite(a.gx) || !adj(a)) return false;
      const [ax, ay] = c(a); return opp(ax, mx) && opp(ay, my) && !(ax === 0 && ay === 0);
    });
  };
  X.flankState = () => {
    const F = window.Foundry; if (!F || !F.connected || !F.map || !Array.isArray(F.map.tokens) || !F.target) return null;
    const toks = F.map.tokens, tid = F.target.tokenId || (F.targetIds || [])[0]; const target = toks.find((t) => t.id === tid); const me = toks.find((t) => t.mine && t.pc);
    if (!target || !me || !Number.isFinite(target.gx)) return null;
    return X.flanking(toks, target, me);
  };
  const FLANK_ID = 'ux_flanking';
  const syncFlank = () => {
    const A = App(), ch = A && A.ch; if (!ch || !ch.d35) return;
    const on = !!X.flankState(); let f = ch.features.find((x) => x.id === FLANK_ID);
    if (!f && !on) return;
    if (!f) { A.quiet((c) => { const nf = E.blankFeature({ name: 'Flanking', kind: 'buff', mode: 'toggle', icon: 'crossed-swords', desc: '+2 on melee attacks: you and an ally are on opposite sides of your target (from the Foundry map).', mods: [{ t: 'hit:#melee', v: '2', bt: 'untyped', op: 'add' }] }); nf.id = FLANK_ID; c.features.push(nf); }); f = ch.features.find((x) => x.id === FLANK_ID); }
    if (f && !!f.on !== on) { A.edit(() => { f.on = on; }, { undo: false }); if (on) UI.toast({ text: 'Flanking!', sub: '+2 on melee attacks against your target.', kind: 'gold', icon: 'crossed-swords' }); }
  };

  /* ---------- spell tips by target (Recall lore) ---------- */
  const LORE_SKILL = [[/undead/i, 'Knowledge (religion)'], [/construct|dragon|magical beast/i, 'Knowledge (arcana)'], [/outsider|elemental/i, 'Knowledge (the planes)'], [/aberration|ooze/i, 'Knowledge (dungeoneering)'], [/humanoid/i, 'Knowledge (local)'], [/animal|fey|giant|monstrous humanoid|plant|vermin/i, 'Knowledge (nature)']];
  X.monster = (name) => { const S = window.SRD; if (!S || !name) return null; const list = S.list('monsters') || []; const n = String(name).toLowerCase().replace(/\s*\d+$/, '').trim(); return list.find((m) => m.name.toLowerCase() === n) || null; };
  X.tips = (m) => {
    if (!m) return null; const sq = String((m.stats && m.stats['Special Qualities']) || ''), type = String(m.type || ''), out = { immune: [], weak: [], notes: [] };
    for (const x of sq.matchAll(/immunity to ([a-z, and]+?)(?:,|$|\.)/gi)) out.immune.push(...x[1].split(/,| and /).map((s) => s.trim()).filter(Boolean));
    for (const x of sq.matchAll(/vulnerab(?:ility|le) to ([a-z]+)/gi)) out.weak.push(x[1]);
    for (const x of sq.matchAll(/resistance to ([a-z]+) (\d+)/gi)) out.notes.push('resists ' + x[1] + ' ' + x[2]);
    const dr = /damage reduction (\d+\/[^,]+)/i.exec(sq); if (dr) out.notes.push('DR ' + dr[1].trim());
    if (/undead/i.test(type)) out.notes.push('undead: immune to mind-affecting, poison, sleep, crits and sneak attack; healing hurts it');
    if (/construct/i.test(type)) out.notes.push('construct: immune to mind-affecting, crits and sneak attack');
    if (/ooze/i.test(type)) out.notes.push('ooze: immune to mind-affecting, crits and sneak attack');
    if (/elemental/i.test(type)) out.notes.push('elemental: immune to crits and sneak attack');
    return out;
  };
  X.lore = (ch, name) => (ch && ch.lore && ch.lore[String(name || '').toLowerCase()]) || null;
  X.recall = async (name) => {
    const A = App(), ch = A.ch; await window.SRD.load('monsters').catch(() => null);
    const m = X.monster(name); if (!m) return UI.toast({ text: 'Not a rulebook monster', sub: name + ' isn’t a standard monster by that name, so there’s nothing to recall. Ask your DM.', kind: 'info' });
    const sk = (LORE_SKILL.find(([re]) => re.test(m.type)) || [0, 'Knowledge (nature)'])[1];
    const hd = Math.max(1, parseInt(String((m.stats && m.stats['Hit Dice']) || '1'), 10) || 1), dc = 10 + hd;
    const st = (ch.stats || []).find((x) => String(x.name || '').toLowerCase() === sk.toLowerCase()); const sv = st && A.V && A.V.stats ? A.V.stats[st.id] : null;
    const r = window.Dice.check(sk + ' to recall ' + m.name + ' (DC ' + dc + ')', sv ? num(sv.value) : 0, {});
    const ok = r && Number(r.total) >= dc;
    if (ok) A.act('Recalled lore: ' + m.name, () => { ch.lore = ch.lore || {}; ch.lore[String(name).toLowerCase()] = { name: m.name, at: Date.now(), tips: X.tips(m), type: m.type }; });
    UI.toast(ok ? { text: 'You remember ' + m.name + 's', sub: 'Tips are on the target card, and your spellbook flags what won’t work.', kind: 'gold' } : { text: 'Nothing comes to mind', sub: sk + ' ' + (r ? r.total : '?') + ' vs DC ' + dc + '. Try again after you learn more (or ask your DM).', kind: 'fade' });
  };
  X.tipText = (t) => { if (!t) return ''; const b = []; if (t.immune.length) b.push('immune to ' + t.immune.join(', ')); if (t.weak.length) b.push('weak to ' + t.weak.join(', ')); return b.concat(t.notes).join(' · '); };
  X.spellWarn = (ch, spellName, school) => {
    const F = window.Foundry; const tname = F && F.target && F.target.name; const l = X.lore(ch, tname); if (!l || !l.tips) return '';
    const s = (spellName + ' ' + (school || '')).toLowerCase(), t = l.tips, out = [];
    for (const e of t.immune) if (e && s.includes(e.toLowerCase().replace(/s$/, ''))) out.push(l.name + ' is immune to ' + e);
    for (const e of t.weak) if (e && s.includes(e.toLowerCase())) out.push(l.name + ' is weak to ' + e + ': good pick');
    if (/mind-affecting|charm|compulsion|sleep|hold person|daze|command/.test(s) && /undead|construct|ooze/i.test(l.type || '')) out.push(l.name + ' ignores mind-affecting spells');
    if (/cure |heal/.test(s) && /undead/i.test(l.type || '')) out.push('Healing hurts ' + l.name + ' (it’s undead)');
    return out.join(' · ');
  };

  /* the target card gets Ping, Recall lore and the tips */
  const wrapTargetCard = () => {
    const T = window.Target35; if (!T || !T.html || T.html.__w3 || T.__w3Html) return; T.__w3Html = true;
    const old = T.html; T.html = (s) => {
      let h = old(s); if (!s) return h; const ch = App().ch; const l = X.lore(ch, s.name), flank = X.flankState();
      const extra = (flank ? '<span class="tgc-flank">⚔ Flanking +2</span>' : '') + (l ? '<span class="tgc-lore" title="From your Knowledge check">' + esc(X.tipText(l.tips) || 'nothing special') + '</span>' : '');
      const btns = '<span class="tgc-btns"><button type="button" class="mini-btn" data-w3-ping title="Ping it on everyone’s Foundry map">📍 Ping</button>' + (l ? '' : '<button type="button" class="mini-btn" data-w3-lore title="A Knowledge check (DC 10 + its Hit Dice) to remember what it’s weak to">Recall lore</button>') + '</span>';
      return h.replace('<button type="button" class="tgc-x"', (extra ? '<span class="tgc-extra">' + extra + '</span>' : '') + btns + '<button type="button" class="tgc-x"');
    }; T.html.__w3 = true;
  };
  document.addEventListener('click', (e) => {
    const p = e.target.closest && e.target.closest('[data-w3-ping],[data-w3-lore],[data-w3-shop],[data-w3-pskills]'); if (!p) return;
    e.preventDefault(); e.stopPropagation();
    if (p.hasAttribute('data-w3-shop')) return X.shop();
    if (p.hasAttribute('data-w3-pskills')) return X.partySkills();
    const T = window.Target35, s = T && T.state(); if (!s) return;
    if (p.hasAttribute('data-w3-ping')) { const F = window.Foundry; if (F && F.send && s.tokenId) F.send({ type: 'ping', tokenId: s.tokenId }); UI.toast({ text: 'Pinged ' + s.name, sub: 'Everyone sees it on the Foundry map (Link 1.8.15).', kind: 'fade' }); }
    else X.recall(s.name);
  }, true);

  /* ---------- gamepad ---------- */
  const PAD = { prev: {}, raf: 0, last: 0 };
  const focusables = () => {
    const modal = document.querySelector('#modalRoot.open');
    const root = modal || document;
    return [...root.querySelectorAll('button, [role="button"], input, select, a[href], [tabindex="0"]')].filter((el) => el.offsetParent && !el.disabled);
  };
  X.moveFocus = (dx, dy) => {
    const list = focusables(); if (!list.length) return; const cur = document.activeElement && list.includes(document.activeElement) ? document.activeElement : null;
    if (!cur) { list[0].focus(); return; }
    const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best = null, bd = Infinity;
    for (const el of list) { if (el === cur) continue; const b = el.getBoundingClientRect(), x = b.left + b.width / 2 - cx, y = b.top + b.height / 2 - cy; if ((dx && Math.sign(x) !== dx) || (dy && Math.sign(y) !== dy)) continue; if (dx && Math.abs(x) < 2) continue; if (dy && Math.abs(y) < 2) continue; const d = dx ? Math.abs(x) + Math.abs(y) * 2.5 : Math.abs(y) + Math.abs(x) * 2.5; if (d < bd) { bd = d; best = el; } }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  };
  const key = (k) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  const poll = () => {
    PAD.raf = 0; const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : []; if (!pads.length) return;
    const g = pads[0], now = performance.now(), pressed = (i) => !!(g.buttons[i] && g.buttons[i].pressed), edge = (i) => { const p = pressed(i), was = PAD.prev[i]; PAD.prev[i] = p; return p && !was; };
    const ax = g.axes[0] || 0, ay = g.axes[1] || 0, stick = Math.abs(ax) > 0.6 || Math.abs(ay) > 0.6;
    if (edge(12) || (stick && ay < -0.6 && now - PAD.last > 180)) { X.moveFocus(0, -1); PAD.last = now; }
    if (edge(13) || (stick && ay > 0.6 && now - PAD.last > 180)) { X.moveFocus(0, 1); PAD.last = now; }
    if (edge(14) || (stick && ax < -0.6 && now - PAD.last > 180)) { X.moveFocus(-1, 0); PAD.last = now; }
    if (edge(15) || (stick && ax > 0.6 && now - PAD.last > 180)) { X.moveFocus(1, 0); PAD.last = now; }
    if (edge(0) && document.activeElement && document.activeElement !== document.body) document.activeElement.click();
    if (edge(1)) key('Escape');
    if (edge(4)) key('q'); if (edge(5)) key('e');
    if (edge(9)) key('Escape'); if (edge(3)) key('?');
    PAD.raf = requestAnimationFrame(poll);
  };
  window.addEventListener('gamepadconnected', () => { document.body.classList.add('gamepad'); UI.toast && UI.toast({ text: 'Controller connected', sub: 'D-pad or stick to move · A press · B back · bumpers flip menu tabs · Y shows keys', kind: 'gold' }); if (!PAD.raf) PAD.raf = requestAnimationFrame(poll); });
  window.addEventListener('gamepaddisconnected', () => { document.body.classList.remove('gamepad'); });

  /* ---------- buttons into existing bars ---------- */
  const addButtons = () => {
    const U = window.UX35; if (U && U.sortBar && !U.__w3Shop) { const old = U.sortBar; U.sortBar = function () { const h = old.apply(this, arguments); return /data-w3-shop/.test(h) ? h : h + '<button type="button" class="btn sm" data-w3-shop>' + esc(window.SessionTable?.shopLabel() || 'No shops available') + '</button>'; }; U.__w3Shop = true; }
  };
  const hook = () => {
    if (!UI.render || UI.render.__w3) return;
    const old = UI.render; UI.render = function () { const r = old.apply(this, arguments); try { wrapHistory(); wrapMenu(); wrapPop(); wrapTargetCard(); addButtons(); } catch (err) { /* */ } return r; }; UI.render.__w3 = true;
  };
  hook(); setTimeout(() => { hook(); wrapHistory(); wrapMenu(); wrapPop(); wrapTargetCard(); addButtons(); }, 0);
  setInterval(() => { try { syncFlank(); } catch (e) { /* */ } }, 1000);
})();
