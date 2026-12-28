/* 0.3.46 quality of life, in one place:
   - Play / Edit mode: Play hides the bookkeeping inputs (skill ranks, misc, temp, class-skill dots, add/remove skill)
     so the sheet reads like a game screen; Edit brings them back. Coins and hit points stay editable in both.
   - Status strip at the top of the Field during a fight: whose turn, what's next, your target, what runs out soon.
   - Bag sorting (name, weight, value, kind, newest) and item names on every bag tile.
   - Give coins to a friend or split them evenly with the party (same Accept/Decline as items). */
(() => {
  'use strict';
  const UI = window.UI, E = window.Engine;
  const U = (window.UX35 = {});
  const App = () => window.App;
  const esc = (s) => UI.esc(s);
  const num = (v) => Number(v) || 0;

  /* ---------- Play / Edit ---------- */
  U.editing = () => { try { return localStorage.getItem('pgm-edit-mode') !== '0'; } catch (e) { return true; } };
  U.setEditing = (on) => { try { localStorage.setItem('pgm-edit-mode', on ? '1' : '0'); } catch (e) { /* private window */ } apply(); };
  const apply = () => {
    document.body.classList.toggle('play-mode', !U.editing());
    const b = document.getElementById('playEditBtn');
    if (b) { b.textContent = U.editing() ? '✎ Editing' : '▶ Playing'; b.title = U.editing() ? 'Editing: every field can be changed. Click for Play mode (a clean sheet).' : 'Play mode: a clean sheet. Click to edit.'; b.classList.toggle('on', U.editing()); }
  };
  const ensureBtn = () => {
    if (document.getElementById('playEditBtn')) return apply();
    const dot = document.getElementById('saveDot'); if (!dot || !dot.parentElement) return;
    const b = document.createElement('button'); b.type = 'button'; b.id = 'playEditBtn'; b.className = 'pe-btn';
    b.addEventListener('click', () => U.setEditing(!U.editing()));
    dot.parentElement.insertBefore(b, dot); apply();
  };

  /* ---------- status strip ---------- */
  U.strip = (ch) => {
    if (!ch || !ch.d35) return '';
    const T = window.Turns35, F = window.Foundry;
    let s = null; try { s = T && T.state(ch); } catch (e) { s = null; }
    const inFight = (ch.combat && ch.combat.inCombat) || (s && s.started);
    if (!inFight) return '';
    const cur = s && s.list ? s.list.find((o) => o.now) : null;
    const i = cur ? s.list.indexOf(cur) : -1, next = i >= 0 && s.list.length > 1 ? s.list[(i + 1) % s.list.length] : null;
    const tgt = F && F.map && Array.isArray(F.map.tokens) ? F.map.tokens.filter((t) => t.targeted).map((t) => t.name) : [];
    const ending = ch.features.filter((f) => f.on && f.kind !== 'condition' && typeof f.left === 'number' && f.left <= 1).map((f) => f.name);
    const bits = [];
    bits.push(s && s.mine ? '<b class="st-you">Your turn</b>' : cur ? 'Now: <b>' + esc(cur.name) + '</b>' : 'In combat');
    if (next) bits.push('next: ' + esc(next.name));
    if (s && s.round) bits.push('round ' + s.round);
    if (tgt.length) bits.push('target: <b>' + esc(tgt.slice(0, 3).join(', ')) + (tgt.length > 3 ? ' +' + (tgt.length - 3) : '') + '</b>');
    if (ending.length) bits.push('<span class="st-warn">ends this round: ' + esc(ending.slice(0, 3).join(', ')) + '</span>');
    if (window.Foundry && window.Foundry.connected) bits.push('<button type="button" class="mini-btn" data-ux-aid>Aid another</button>');
    const aid = (ch.pendingAid || []).map((x) => '+2 ' + (x.on === 'ac' ? 'AC' : x.on) + ' from ' + esc(x.from)); if (aid.length) bits.push('<span class="st-aid">' + aid.join(', ') + '</span>');
    return '<div class="st-strip' + (s && s.mine ? ' mine' : '') + '" role="status">' + bits.join('<i>·</i>') + '</div>' + U.stances(ch) + U.reactions(ch);
  };
  /* stances: the combat options you flip every turn, one click each, amount right there (Hero Lab's best idea) */
  const STANCES = [['Power Attack', /^power attack$/i], ['Combat Expertise', /^combat expertise$/i], ['Fight Defensively', /^fight(ing)? defensively$/i], ['Total Defense', /^total defen[cs]e$/i], ['Charge', /^charge$/i], ['Rage', /^(barbarian )?rage$/i]];
  /* reactions: what you can still do on other people's turns. AoOs left (from the action pips), a readied action that
     clears when the round moves on, and your immediate-action abilities in one place */
  const roundKey = (ch) => String((ch.combat && ch.combat.encounter) || 0) + ':' + String((ch.combat && ch.combat.round) || 0);
  U.readied = (ch) => { const r = ch.combat && ch.combat.readied; return r && r.key === roundKey(ch) && r.text ? r.text : ''; };
  U.reactions = (ch) => {
    const V = window.App && window.App.V; const av = V && V.actions && V.actions.aoo;
    const left = av ? Math.max(0, (Number(av.max) || 0) - (Number(av.used) || 0)) : null;
    const imm = (ch.features || []).filter((f) => f.action === 'immediate' && f.kind !== 'condition' && !f.on).slice(0, 4);
    const rd = U.readied(ch);
    const bits = [];
    if (left != null) bits.push('<button type="button" class="mini-btn' + (left ? '' : ' st-spent') + '" data-ux-aoo title="Record an attack of opportunity (who and what provoked it)">AoO ' + left + '/' + (Number(av.max) || 0) + ' left</button>');
    bits.push(rd ? '<span class="st-ready">Readied: <b>' + esc(rd) + '</b> <button type="button" class="mini-btn" data-ux-ready-clear title="Used it, or changed your mind">×</button></span>' : '<button type="button" class="mini-btn" data-ux-ready title="Ready an action: write the trigger and what you\'ll do. Clears when the round moves on.">Ready an action</button>');
    for (const f of imm) bits.push('<button type="button" class="mini-btn" data-a="use" data-id="' + esc(f.id) + '" title="Immediate action: ' + esc(f.desc || f.name) + '">⚡ ' + esc(f.name) + '</button>');
    return '<div class="st-stances st-reacts"><span class="st-lab">Reactions</span>' + bits.join('') + '</div>';
  };
  document.addEventListener('click', async (e) => {
    const t = e.target.closest && e.target.closest('[data-ux-aoo],[data-ux-ready],[data-ux-ready-clear]'); if (!t) return;
    const A = window.App, ch = A && A.ch; if (!ch) return;
    if (t.hasAttribute('data-ux-aoo')) { if (window.CombatTools35 && window.CombatTools35.openAoO) { try { window.CombatTools35.openAoO(); } catch (err) { UI.toast({ text: err.message, kind: 'warn' }); } } return; }
    if (t.hasAttribute('data-ux-ready-clear')) { A.act('Readied action cleared', () => { if (ch.combat) delete ch.combat.readied; }); return; }
    const txt = await UI.prompt('Ready an action', 'Trigger and action, e.g. "If the ogre steps next to me, I attack it". It clears when the round moves on.', '');
    if (txt && String(txt).trim()) A.act('Readied an action', () => { ch.combat.readied = { key: roundKey(ch), text: String(txt).trim().slice(0, 160) }; });
  });
  /* XP: how far to the next level (3.5 table, by ECL). Hidden for milestone games (XP left at 0) */
  U.xpInfo = (ch) => {
    const d = ch && ch.d35; if (!d) return null; const xp = num(d.xp); if (xp <= 0) return null;
    const lvl = (d.classes || []).reduce((n, c) => n + num(c.level), 0) + num(d.race && d.race.hd) + num(d.race && d.race.la);
    const lo = 500 * lvl * (lvl - 1), hi = 500 * (lvl + 1) * lvl;
    return { xp, lvl, lo, hi, pct: Math.max(0, Math.min(100, ((xp - lo) / Math.max(1, hi - lo)) * 100)), ready: xp >= hi };
  };
  U.xpBar = (ch) => {
    const x = U.xpInfo(ch); if (!x) return '';
    return '<div class="xpbar' + (x.ready ? ' ready' : '') + '" title="' + x.xp.toLocaleString() + ' / ' + x.hi.toLocaleString() + ' XP"><i style="width:' + x.pct.toFixed(1) + '%"></i></div><small class="xp-txt">' + (x.ready ? '<b>Ready to level up!</b> ' : '') + x.xp.toLocaleString() + ' / ' + x.hi.toLocaleString() + ' XP · ' + Math.max(0, x.hi - x.xp).toLocaleString() + ' to go</small>';
  };
  document.addEventListener('click', async (e) => {
    if (!(e.target.closest && e.target.closest('[data-ux-addxp]'))) return;
    const A = window.App, ch = A && A.ch; if (!ch || !ch.d35) return;
    const v = await UI.prompt('Add XP', 'The encounter total. To split it, type it like "1200 / 4" (4 party members).', '');
    if (v == null) return; const m = /^\s*([\d,]+)\s*(?:\/\s*(\d+))?\s*$/.exec(String(v)); if (!m) { UI.toast({ text: 'Type a number, or a number / party size', kind: 'warn' }); return; }
    const add = Math.floor(Number(m[1].replace(/,/g, '')) / Math.max(1, Number(m[2] || 1))); if (!add) return;
    const before = U.xpInfo(ch);
    A.act('+' + add.toLocaleString() + ' XP', () => { ch.d35.xp = num(ch.d35.xp) + add; });
    const after = U.xpInfo(ch);
    UI.toast({ text: '+' + add.toLocaleString() + ' XP', sub: after && after.ready && !(before && before.ready) ? 'Ready to level up! Campfire → Level up.' : after ? (after.hi - after.xp).toLocaleString() + ' XP to the next level' : '', kind: 'gold' });
  });
  /* a stance with an amount turns on with the amount in its box (no extra popup) */
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-ux-stance-id]'); if (!b) return;
    const A = window.App, ch = A && A.ch; if (!ch) return; const id = b.getAttribute('data-ux-stance-id'); const f = ch.features.find((x) => x.id === id); if (!f) return;
    if (f.on) { A.useFeature(id, b); return; }
    const box = b.parentElement && b.parentElement.querySelector('.st-n'); const n = box ? Number(box.value) || Number(f.n) || 1 : Number(f.n) || 1;
    A.useFeature(id, b, { n });
  });
  U.stanceFeats = (ch) => STANCES.map(([lab, re]) => { const f = (ch.features || []).find((x) => re.test(String(x.name || '').trim())); return f ? { lab, f } : null; }).filter(Boolean);
  U.stances = (ch) => {
    const list = U.stanceFeats(ch);
    if (!list.length) return '<div class="st-stances"><span class="st-lab">Stances</span><button type="button" class="mini-btn" data-a="kit-add" data-id="buffs35" title="Adds Power Attack, Combat Expertise, Fight Defensively, Total Defense, Charge and the common buffs">+ Add stances</button></div>';
    return '<div class="st-stances"><span class="st-lab">Stances</span>' + list.map(({ lab, f }) => {
      const on = !!f.on, p = f.param;
      const V = window.App && window.App.V, E = window.Engine;
      const ev = (x) => { if (x == null || x === '') return null; const n = Number(x); if (Number.isFinite(n)) return n; try { const v = E && E.evalIn && V ? Math.floor(E.evalIn(V, String(x), { n: Number(f.n) || 0 })) : NaN; return Number.isFinite(v) ? v : null; } catch (err) { return null; } };
      const lo = ev(p && p.min), hi = p ? ev(p.max) : null;
      const amt = p ? '<input type="number" class="st-n" data-param="' + esc(f.id) + '" value="' + (Number(f.n) || ev(p.def) || 0) + '"' + (lo != null ? ' min="' + lo + '"' : '') + (hi != null ? ' max="' + hi + '"' : '') + ' step="' + esc(p.step || 1) + '" aria-label="' + esc(lab) + ' ' + esc(p.label || 'amount') + '" title="' + esc(p.label || 'Amount') + '">' : '';
      return '<span class="st-stance' + (on ? ' on' : '') + '"><button type="button" class="mini-btn" data-' + (p ? 'ux-stance' : 'a="use" data') + '-id="' + esc(f.id) + '" aria-pressed="' + on + '" title="' + esc(f.desc || lab) + '">' + (on ? '✓ ' : '') + esc(lab) + '</button>' + amt + '</span>';
    }).join('') + '</div>';
  };

  /* ---------- bag sorting ---------- */
  const SORTS = [['', 'Your order'], ['name', 'Name'], ['weight', 'Weight'], ['value', 'Value'], ['kind', 'Kind'], ['favorite','Favorites first'], ['new', 'Newest']];
  const price = (it) => { const m = /([\d,.]+)\s*(pp|gp|sp|cp)/i.exec(String(it.value || it.cost || it.price || '')); if (!m) return num(it.value); const n = Number(m[1].replace(/,/g, '')); return n * ({ pp: 10, gp: 1, sp: 0.1, cp: 0.01 })[m[2].toLowerCase()]; };
  U.sortItems = (list) => {
    const k = UI.state.invSort || ''; if (!k) return list;
    const IT = window.Items35, by = {
      name: (a, b) => String(a.name).localeCompare(String(b.name)),
      weight: (a, b) => num(b.weight) * (num(b.qty) || 1) - num(a.weight) * (num(a.qty) || 1),
      value: (a, b) => price(b) - price(a),
      kind: (a, b) => (IT ? IT.label(a).localeCompare(IT.label(b)) : 0) || String(a.name).localeCompare(String(b.name)),
      favorite:(a,b)=>Number(!!b.favorite)-Number(!!a.favorite),
      new: () => 0,
    }[k];
    const out = [...list]; if (k === 'new') out.reverse(); else out.sort(by); return out;
  };
  U.sortBar = () => '<label class="inv-sort">Sort <select class="in sm" data-inv-sort>' + SORTS.map(([v, l]) => '<option value="' + v + '"' + ((UI.state.invSort || '') === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>';
  document.addEventListener('change', (e) => { const s = e.target.closest && e.target.closest('[data-inv-sort]'); if (!s) return; UI.state.invSort = s.value; App().render(); });

  /* ---------- coins ---------- */
  const COINS = ['pp', 'gp', 'sp', 'cp'];
  U.coinButtons = () => '<button type="button" class="mini-btn" data-coins-add title="Add a mix of coins at once, like 2 pp 50 gp">＋ Add coins</button><button type="button" class="mini-btn" data-coins="give" title="Give coins to a friend or another of your characters">Give coins</button><button type="button" class="mini-btn" data-coins="split" title="Split coins evenly with the party">Split with party</button>';
  const parseCoins = (txt) => { const out = {}; const re = /(\d+)\s*(pp|gp|sp|cp)/gi; let m; while ((m = re.exec(String(txt || '')))) out[m[2].toLowerCase()] = (out[m[2].toLowerCase()] || 0) + Number(m[1]); return out; };
  const enough = (have, want) => COINS.every((c) => num(have[c]) >= num(want[c]));
  const fmt = (c) => COINS.filter((k) => num(c[k])).map((k) => num(c[k]) + ' ' + k).join(', ') || 'nothing';

  /* adding and spending coins: no maths in your head. Spending more of one coin than you have breaks bigger
     coins (or uses smaller ones) and gives change; it never goes below zero. */
  const VAL = { pp: 1000, gp: 100, sp: 10, cp: 1 };
  U.purseCp = (c) => COINS.reduce((t, k) => t + num(c[k]) * VAL[k], 0);
  // change for `cp` copper, biggest coins first, starting at denomination index `from`
  const giveChange = (c, cp, from) => { for (let i = from; i < COINS.length && cp > 0; i++) { const k = COINS[i], n = Math.floor(cp / VAL[k]); if (n) { c[k] = num(c[k]) + n; cp -= n * VAL[k]; } } };
  U.spendCoins = (c, want) => {
    let need = COINS.reduce((t, k) => t + Math.max(0, Math.floor(num(want[k]))) * VAL[k], 0);
    if (need > U.purseCp(c)) return false;
    // the same coins first, biggest first
    for (const k of COINS) { const n = Math.min(num(c[k]), Math.max(0, Math.floor(num(want[k])))); c[k] = num(c[k]) - n; need -= n * VAL[k]; }
    if (need <= 0) return true;
    // then break the smallest coin that covers the rest (a platinum for 5 gp) and get change;
    // if no single coin covers it, use the biggest coins you have one at a time
    while (need > 0) {
      const big = [...COINS].reverse().find((x) => num(c[x]) > 0 && VAL[x] >= need);
      if (big) { c[big] = num(c[big]) - 1; giveChange(c, VAL[big] - need, COINS.indexOf(big) + 1); need = 0; break; }
      const k = COINS.find((x) => num(c[x]) > 0); if (!k) return false;
      c[k] = num(c[k]) - 1; need -= VAL[k];
    }
    return true;
  };
  U.addCoins = (c, add) => { for (const k of COINS) c[k] = num(c[k]) + Math.max(0, Math.floor(num(add[k]))); };
  U.changeCoins = (mode, coins) => {
    const a = App(), ch = a.ch; if (!ch || !ch.d35) return false;
    const txt = fmt(coins); if (txt === 'nothing') return false;
    if (mode === 'spend' && U.purseCp(ch.d35.gear.coins) < U.purseCp(coins)) { UI.toast({ text: 'Not enough coins', sub: 'You have ' + fmt(ch.d35.gear.coins) + '.', kind: 'warn' }); return false; }
    a.act((mode === 'add' ? 'Add ' : 'Spend ') + txt, (ev, c) => {
      const purse = (c.d35.gear.coins = c.d35.gear.coins || {});
      if (mode === 'add') U.addCoins(purse, coins); else U.spendCoins(purse, coins);
      E.log(c, (mode === 'add' ? '💰 +' : '💸 −') + txt + ' → ' + fmt(purse), 'info');
    });
    return true;
  };
  // the + / − buttons by each coin, and "Add coins" for a mix
  document.addEventListener('click', async (e) => {
    const b = e.target.closest && e.target.closest('[data-coin-add],[data-coin-spend],[data-coins-add]'); if (!b) return;
    e.preventDefault();
    const ch = App().ch; if (!ch || !ch.d35) return;
    if (b.hasAttribute('data-coins-add')) {
      const v = await UI.prompt('Add coins', 'Like “200 gp” or “2 pp 50 gp 5 sp”. Put a minus in front to spend instead: “-30 gp”.', '');
      if (v == null || !String(v).trim()) return;
      const coins = parseCoins(v); if (!COINS.some((k) => coins[k])) return UI.toast({ text: 'Couldn’t read that', sub: 'Write amounts with pp, gp, sp or cp, like 200 gp.', kind: 'warn' });
      U.changeCoins(/^\s*-/.test(v) ? 'spend' : 'add', coins); return;
    }
    const k = b.dataset.coinAdd || b.dataset.coinSpend, add = !!b.dataset.coinAdd;
    const v = await UI.prompt((add ? 'Add ' : 'Spend ') + k, add ? 'How many ' + k + ' to add? You have ' + num(ch.d35.gear.coins[k]) + '.' : 'How many ' + k + ' to spend? If you don’t have enough ' + k + ', bigger coins are broken for change.', '');
    const n = Math.floor(Math.abs(num(String(v || '').replace(/[^\d.]/g, ''))));
    if (!n) return;
    U.changeCoins(add ? 'add' : 'spend', { [k]: n });
  });
  // typing +200 or -50 into a coin box adds or spends instead of replacing the number
  document.addEventListener('change', (e) => {
    const el = e.target; if (!el || !el.dataset || !el.dataset.coin) return;
    const raw = String(el.value || '').trim().replace(/−/g, '-');
    const m = /^([+-])\s*(\d+)$/.exec(raw);
    const ch = App().ch; if (!ch || !ch.d35) return;
    if (m) {
      e.stopImmediatePropagation(); e.preventDefault();
      const k = el.dataset.coin, n = Number(m[2]);
      el.value = num(ch.d35.gear.coins[k]);
      if (n) U.changeCoins(m[1] === '+' ? 'add' : 'spend', { [k]: n });
      return;
    }
    // a plain number: keep it whole and not negative
    const n = Math.max(0, Math.floor(num(raw.replace(/[^\d]/g, ''))));
    if (String(n) !== raw) el.value = n;
  }, true);
  U.sendCoins = async (target, coins) => {
    const a = App(), ch = a.ch, have = ch.d35.gear.coins;
    if (!enough(have, coins)) return UI.toast({ text: 'Not enough coins', kind: 'warn' });
    if (target.kind === 'local') {
      const other = a.allChars().find((c) => c.id === target.id); if (!other || !other.d35) return;
      a.act('Gave ' + fmt(coins) + ' to ' + other.name, () => { for (const c of COINS) { have[c] = num(have[c]) - num(coins[c]); other.d35.gear.coins[c] = num(other.d35.gear.coins[c]) + num(coins[c]); } });
      a.saveChar(other); return UI.toast({ text: 'Gave ' + fmt(coins), sub: 'to ' + other.name, kind: 'gold' });
    }
    const F = window.Foundry; if (!F || !F.connected) return;
    const giftId = E.uid('gift');
    const ok = await F.send({ type: 'give-item', to: target.id, giftId, fromName: ch.name, payload: { coins } });
    if (!ok) return UI.toast({ text: 'Couldn’t reach Foundry', kind: 'warn' });
    // coins leave at once and come back if they say no
    a.act('Offered ' + fmt(coins) + ' to ' + target.name, () => { for (const c of COINS) have[c] = num(have[c]) - num(coins[c]); });
    U.pendingCoins.set(giftId, { charId: ch.id, coins, to: target.name, timer: setTimeout(() => U.coinReply({ giftId, ok: false, reason: 'No answer' }), 120000) });
    UI.toast({ text: 'Offered ' + fmt(coins) + ' to ' + target.name, kind: 'gold' });
  };
  U.pendingCoins = new Map();
  U.coinReply = (m) => {
    const p = U.pendingCoins.get(m.giftId); if (!p) return false; U.pendingCoins.delete(m.giftId); clearTimeout(p.timer);
    if (m.ok) { UI.toast({ text: p.to + ' took ' + fmt(p.coins), kind: 'gold' }); return true; }
    const a = App(), ch = a.allChars().find((c) => c.id === p.charId); if (!ch || !ch.d35) return true;
    const back = () => { for (const c of COINS) ch.d35.gear.coins[c] = num(ch.d35.gear.coins[c]) + num(p.coins[c]); };
    if (a.ch && a.ch.id === ch.id) a.act('Coins came back from ' + p.to, back); else { back(); a.saveChar(ch); }
    UI.toast({ text: 'Your ' + fmt(p.coins) + ' came back', sub: m.reason || p.to + ' declined', kind: 'fade' });
    return true;
  };
  U.coinOffer = async (m) => {
    const a = App(), ch = a.ch, coins = m.payload && m.payload.coins; if (!coins || !ch || !ch.d35) return false;
    const clean = {}; for (const c of COINS) clean[c] = Math.max(0, Math.min(1e7, Math.floor(num(coins[c]))));
    const answer = (ok, reason) => window.Foundry.send({ type: 'gift-reply', to: m.fromUserId, giftId: m.giftId, ok, reason });
    const ok = await UI.confirm((m.fromName || 'A friend') + ' wants to give you ' + fmt(clean), 'It goes into ' + ch.name + '’s purse.', 'Accept');
    if (!ok) return answer(false, 'Declined'), true;
    a.act('Got ' + fmt(clean) + ' from ' + (m.fromName || 'a friend'), () => { for (const c of COINS) ch.d35.gear.coins[c] = num(ch.d35.gear.coins[c]) + clean[c]; });
    answer(true); return true;
  };
  document.addEventListener('click', async (e) => {
    const b = e.target.closest && e.target.closest('[data-coins]'); if (!b) return;
    const a = App(), ch = a.ch; if (!ch || !ch.d35 || !window.Gifts35) return;
    const targets = window.Gifts35.targets();
    if (!targets.length) return UI.toast({ text: 'Nobody to give coins to yet', sub: 'Your other characters, or friends at the table once Foundry is linked.', kind: 'warn' });
    if (b.dataset.coins === 'give') {
      UI.menuPop('Give coins to…', targets.map((t) => ({ label: t.name, note: t.sub, icon: 'two-coins', go: async () => {
        const v = await UI.prompt('How much?', 'Like “50 gp” or “3 pp 20 gp”. You have ' + fmt(ch.d35.gear.coins) + '.', '');
        const coins = parseCoins(v); if (!COINS.some((c) => coins[c])) return; U.sendCoins(t, coins);
      } })), b);
      return;
    }
    // split evenly with every friend at the table (not your other characters), you keep your share and any remainder
    const friends = targets.filter((t) => t.kind === 'friend' && !t.offline);
    if (!friends.length) return UI.toast({ text: 'No friends online to split with', sub: 'Splitting needs Foundry linked and friends running Pocket Gamemaster.', kind: 'warn' });
    const n = friends.length + 1, have = ch.d35.gear.coins, share = {};
    for (const c of COINS) share[c] = Math.floor(num(have[c]) / n);
    if (!COINS.some((c) => share[c])) return UI.toast({ text: 'Not enough coins to split', kind: 'warn' });
    if (!await UI.confirm('Split your coins ' + n + ' ways?', 'Each of ' + friends.map((f) => f.name).join(', ') + ' gets ' + fmt(share) + '. You keep the rest.', 'Split')) return;
    for (const f of friends) await U.sendCoins(f, share);
  });

  const after = UI.afterBoard;
  UI.afterBoard = (t) => { if (after) after(t); try { ensureBtn(); } catch (e) { /* no top bar yet */ } };
  document.addEventListener('DOMContentLoaded', ensureBtn);
})();

/* ---------- 0.3.46 batch 2 ----------
   - Sell wares: mark items as junk from their menu, then one button sells them all at half price (3.5 rule).
   - BG3-style keys: I bag, C character, K abilities, J journal, L quest log, R campfire, H home, ? list of keys.
   - Aid another: send a friend +2 on their next check or attack (3.5: DC 10 to aid; we trust the table).
   - Share a buff: send a copy of an active buff to a friend; it lands on their sheet with the time left.
   - Reminders at an in-world time ("in 8 hours: poison save"), fired by Foundry's clock. */
(() => {
  'use strict';
  const UI = window.UI, E = window.Engine;
  const App = () => window.App;
  const num = (v) => Number(v) || 0;
  const esc = (s) => UI.esc(s);
  const parseCost = (c) => { const m = /([\d,.]+)\s*(pp|gp|sp|cp)/i.exec(String(c || '')); return m ? Number(m[1].replace(/,/g, '')) * ({ pp: 10, gp: 1, sp: 0.1, cp: 0.01 })[m[2].toLowerCase()] : null; };
  /* the item's own price, else the SRD price for the same name (most bag items are hand-typed with no price) */
  const price = (it) => {
    const own = parseCost(it.value || it.cost || it.price); if (own != null) return own;
    if (num(it.value)) return num(it.value);
    const S = window.SRD; const nm = String(it.name || '').trim().toLowerCase(); if (!S || !nm) return null;
    for (const k of ['goods', 'weapons', 'armor', 'magicItems']) { const hit = (S.list ? S.list(k) : (S.data && S.data[k]) || []).find((x) => String(x.name || '').toLowerCase() === nm || String(x.name || '').toLowerCase().replace(/\s*\(.*\)$/, '') === nm); if (hit) { const v = parseCost(hit.cost || hit.price); if (v != null) return v; } }
    return null;
  };
  const coins = (gp) => { let c = Math.round(gp * 100); const g = Math.floor(c / 100); c -= g * 100; const sp = Math.floor(c / 10); const cp = c - sp * 10; const out = []; if (g) out.push(g + ' gp'); if (sp) out.push(sp + ' sp'); if (cp) out.push(cp + ' cp'); return out.join(' ') || '0 gp'; };

  /* sell junk */
  const U = window.UX35;
  if (window.SRD && window.SRD.load) window.SRD.load('goods').catch(() => {});
  U.junkButton = (ch) => {
    const j = ch && ch.d35 ? ch.d35.gear.items.filter((i) => i.junk && !i.saleLocked && !i.equipped) : [];
    if (!j.length) return '';
    const gp = j.reduce((n, i) => n + (price(i) || 0) * (num(i.qty) || 1) / 2, 0);
    const unknown = j.filter((i) => price(i) == null).length;
    return '<button type="button" class="btn sm" data-ux="sell-junk" title="Sells unequipped wares at half price' + (unknown ? '. ' + unknown + ' with no known price sell for nothing: give them a cost in Edit first' : '') + '">Sell wares (' + j.length + ') · ' + coins(gp) + (unknown ? ' · ' + unknown + ' unpriced' : '') + '</button>';
  };
  const oldBar = U.sortBar; U.sortBar = () => oldBar() + U.junkButton(App().ch);
  document.addEventListener('click', async (e) => {
    const b = e.target.closest && e.target.closest('[data-ux]'); if (!b) return;
    const a = App(), ch = a.ch;
    if (b.dataset.ux === 'sell-junk') {
      const j = ch.d35.gear.items.filter((i) => i.junk && !i.saleLocked && !i.equipped);
      const gp = j.reduce((n, i) => n + (price(i) || 0) * (num(i.qty) || 1) / 2, 0);
      const unpriced = j.filter((i) => price(i) == null).map((i) => i.name);
      if (!await UI.confirm('Sell ' + j.length + ' marked item' + (j.length === 1 ? '' : 's') + ' for ' + coins(gp) + '?', j.map((i) => (num(i.qty) > 1 ? i.qty + '× ' : '') + i.name).join(', ') + '. Half of each price (3.5 selling rule).' + (unpriced.length ? ' No known price, so they sell for nothing: ' + unpriced.join(', ') + '.' : ''), 'Sell')) return;
      if(a.ch!==ch || j.some(i=>!ch.d35.gear.items.includes(i)||i.equipped||i.giving||i.saleLocked||!i.junk))return;
      a.act('Sold wares for ' + coins(gp), () => {
        ch.buybacks=[{items:window.Engine.clone(j),cp:Math.round(gp*100)},...(ch.buybacks||[])].slice(0,10);
        window.Engine.log(ch,'Sold '+j.map(i=>i.name).join(', ')+' for '+coins(gp),'gold');
        const ids = new Set(j.map((i) => i.id)); ch.d35.gear.items = ch.d35.gear.items.filter((i) => !ids.has(i.id));
        const c = ch.d35.gear.coins, cp = Math.round(gp * 100); c.gp = num(c.gp) + Math.floor(cp / 100); c.sp = num(c.sp) + Math.floor((cp % 100) / 10); c.cp = num(c.cp) + cp % 10;
      });
    }
  });

  /* keys */
  const KEYS = { i: 'body:bag', c: 'sheet:overview', k: 'sheet:feats', j: 'chronicle', l: 'quests', r: 'adventure', h: 'battle' };
  document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.getElementById('modalRoot') && document.getElementById('modalRoot').classList.contains('open')) return;
    if (!App() || !App().ch || !window.RPGNav) return;
    /* ? and rebinding live in keys35.js */
    const r = KEYS[e.key.toLowerCase()]; if (!r || e.shiftKey || e.defaultPrevented) return;
    e.preventDefault(); window.RPGNav.go(r);
  });

  /* aid another + share a buff, through the same verified channel as gifts */
  const friends = () => (window.Gifts35 ? window.Gifts35.targets().filter((t) => t.kind === 'friend' && !t.offline) : []);
  U.aid = (anchor) => {
    const L = friends(); if (!L.length) return UI.toast({ text: 'No friends linked right now', sub: 'Aid another needs Foundry and a friend running Pocket Gamemaster.', kind: 'warn' });
    UI.menuPop('Aid another: +2 to…', L.flatMap((t) => [['check', 'their next check'], ['attack', 'their next attack'], ['ac', 'their AC vs the next attack']].map(([k, d]) => ({ label: t.name + ': ' + d, icon: 'shaking-hands', go: async () => {
      const ok = await window.Foundry.send({ type: 'give-item', to: t.id, giftId: E.uid('aid'), fromName: App().ch.name, payload: { aid: { on: k, bonus: 2 } } });
      UI.toast({ text: ok ? 'Aiding ' + t.name : 'Not sent', sub: ok ? '+2 to ' + d : '', kind: ok ? 'gold' : 'warn', icon: 'shaking-hands' });
    } }))), anchor);
  };
  U.shareBuff = (fid, anchor) => {
    const a = App(), f = a.ch.features.find((x) => x.id === fid); if (!f) return;
    const L = friends(); if (!L.length) return UI.toast({ text: 'No friends linked right now', kind: 'warn' });
    UI.menuPop('Share ' + f.name + ' with…', L.map((t) => ({ label: t.name, icon: 'magic-swirl', go: async () => {
      const copy = E.clone(f); delete copy.origin; delete copy.pin; copy.id = E.uid('f'); copy.kind = 'buff'; copy.mode = 'toggle';
      const ok = await window.Foundry.send({ type: 'give-item', to: t.id, giftId: E.uid('buff'), fromName: a.ch.name, payload: { buff: copy } });
      UI.toast({ text: ok ? 'Sent ' + f.name + ' to ' + t.name : 'Not sent', sub: ok ? 'It lands on their sheet when they accept.' : '', kind: ok ? 'gold' : 'warn' });
    } })), anchor);
  };
  // receiving aid or a buff (the gift channel hands these here first)
  U.peerExtra = async (m) => {
    const a = App(), ch = a.ch, p = m.payload || {};
    if (p.aid) { a.edit((c) => { c.pendingAid = (c.pendingAid || []).concat([{ on: p.aid.on === 'attack' || p.aid.on === 'ac' ? p.aid.on : 'check', bonus: 2, from: m.fromName || 'a friend' }]).slice(-6); }, { undo: false }); UI.toast({ text: (m.fromName || 'A friend') + ' is aiding you', sub: '+2 on your next ' + (p.aid.on === 'ac' ? 'AC against an attack' : p.aid.on), kind: 'gold', icon: 'shaking-hands' }); return true; }
    if (p.buff && typeof p.buff.name === 'string') {
      const ok = await UI.confirm((m.fromName || 'A friend') + ' casts ' + p.buff.name + ' on you', 'It goes on ' + ch.name + '’s sheet' + (typeof p.buff.left === 'number' ? ' for ' + E.fmtRounds(p.buff.left) : '') + '.', 'Accept');
      if (!ok) return true;
      a.act(p.buff.name + ' from ' + (m.fromName || 'a friend'), () => { const f = Object.assign(E.blankFeature({}), p.buff, { id: E.uid('f'), on: true, gift: true }); ch.features.push(f); });
      return true;
    }
    return false;
  };
  // pending aid adds +2 to the next d20 check (or attack); AC aid is shown on the next attack against you as a reminder
  const oldCheck = window.Dice.check;
  window.Dice.check = (label, mod, opts = {}) => {
    const ch = App() && App().ch, aid = ch && (ch.pendingAid || []).find((x) => x.on === 'check');
    if (aid && !opts.noAid) { ch.pendingAid.splice(ch.pendingAid.indexOf(aid), 1); mod = num(mod) + aid.bonus; opts = Object.assign({}, opts, { rows: (opts.rows || []).concat([['Aid another (' + aid.from + ')', aid.bonus]]) }); App().edit(() => {}, { undo: false }); }
    return oldCheck(label, mod, opts);
  };
  document.addEventListener('pg:roll', (e) => {
    const r = e.detail, ch = App() && App().ch; if (!r || r.kind !== 'attack' || !ch) return;
    const aid = (ch.pendingAid || []).find((x) => x.on === 'attack'); if (!aid) return;
    App().edit((c) => { c.pendingAid.splice(c.pendingAid.findIndex((x) => x.on === 'attack'), 1); }, { undo: false });
    UI.toast({ text: '+2 from ' + aid.from + ' (aid another)', sub: 'Add it to this attack: each hit’s total is 2 higher.', kind: 'gold', icon: 'shaking-hands' });
  });

  /* reminders at an in-world time */
  U.addReminder = async () => {
    const a = App(), ch = a.ch, W = window.WorldTime35;
    if (!W || W.worldTime == null) return UI.toast({ text: 'Reminders need Foundry’s clock', sub: 'Link Foundry; they fire when the DM moves time.', kind: 'warn' });
    const what = await UI.prompt('Remind me…', 'What should come up?', ''); if (!what) return;
    const when = await UI.prompt('In how long?', 'Like “8 hours”, “3 days”, “30 minutes”.', '8 hours'); if (!when) return;
    const m = /(\d+(?:\.\d+)?)\s*(min|minute|h|hour|d|day|week)/i.exec(when); if (!m) return UI.toast({ text: 'Couldn’t read that time', kind: 'warn' });
    const sec = Number(m[1]) * ({ min: 60, minute: 60, h: 3600, hour: 3600, d: 86400, day: 86400, week: 604800 })[m[2].toLowerCase()];
    a.edit((c) => { c.reminders = (c.reminders || []).concat([{ id: E.uid('rm'), text: what.slice(0, 200), at: W.worldTime + sec }]); });
    UI.toast({ text: 'Reminder set', sub: what + ' · in ' + when, kind: 'gold', icon: 'sands-of-time' });
  };
  U.checkReminders = (now) => {
    const a = App(), ch = a && a.ch; if (!ch || !Array.isArray(ch.reminders) || !ch.reminders.length) return;
    const due = ch.reminders.filter((r) => r.at <= now); if (!due.length) return;
    a.edit((c) => { c.reminders = c.reminders.filter((r) => r.at > now); }, { undo: false });
    for (const r of due) UI.toast({ sticky: true, text: 'Reminder', sub: r.text, kind: 'gold', icon: 'sands-of-time', actions: [{ label: 'OK', go: () => {} }] });
  };
})();
document.addEventListener('click', (e) => {
  const w = e.target.closest && e.target.closest('[data-ux-watch],[data-ux-respec]');
  if (w) { if (w.hasAttribute('data-ux-respec')) { if (window.LevelUp) window.LevelUp.respec(); } else window.UX35.watches(); return; }
  const t = e.target.closest && e.target.closest('[data-ux-aid],[data-ux-share],[data-ux-remind]'); if (!t) return;
  if (t.hasAttribute('data-ux-aid')) window.UX35.aid(t);
  else if (t.hasAttribute('data-ux-share')) window.UX35.shareBuff(t.getAttribute('data-ux-share'), t);
  else window.UX35.addReminder();
});
/* night watches: split the 8-hour rest between the party, see your watch, roll Spot and Listen for it.
   Party comes from Foundry when linked, else the names you typed last time. Order is kept on the character. */
(() => {
  const U = window.UX35; if (!U) return;
  const esc = (s) => UI.esc(s);
  U.watchParty = (ch) => {
    const F = window.Foundry, names = [];
    if (F && F.connected) for (const m of F.party || []) if (m && m.name && !names.includes(m.name)) names.push(m.name);
    if (!names.includes(ch.name)) names.unshift(ch.name);
    const saved = (ch.camp && Array.isArray(ch.camp.watch) ? ch.camp.watch : []).filter((n) => n);
    if (saved.length) { const order = saved.filter((n) => names.includes(n) || !(F && F.connected)); for (const n of names) if (!order.includes(n)) order.push(n); return order; }
    return names;
  };
  U.watchPlan = (names, hours = 8) => { const n = Math.max(1, names.length), each = hours / n; return names.map((nm, i) => ({ name: nm, from: i * each, to: (i + 1) * each })); };
  const hh = (h) => { const m = Math.round(h * 60); return Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : ''); };
  U.watches = () => {
    const A = window.App, ch = A && A.ch; if (!ch) return;
    let names = U.watchParty(ch);
    const body = () => {
      const plan = U.watchPlan(names);
      return '<p class="muted">The night is 8 hours. Elves and others who trance need only 4, so they can take a longer watch.</p><ol class="watch-list">' + plan.map((p, i) => '<li class="' + (p.name === ch.name ? 'me' : '') + '"><span class="w-time">' + hh(p.from) + '–' + hh(p.to) + '</span><b>' + esc(p.name) + '</b>' + (p.name === ch.name ? ' <small>(you)</small>' : '') + '<span class="grow"></span><button type="button" class="mini-btn" data-w-up="' + i + '"' + (i ? '' : ' disabled') + ' aria-label="Earlier">↑</button><button type="button" class="mini-btn" data-w-rm="' + i + '" aria-label="Remove">×</button></li>').join('') + '</ol>' +
        '<div class="row35"><button type="button" class="btn sm" data-w-add>+ Add someone</button><span class="grow"></span><button type="button" class="btn sm" data-w-roll="Spot">Roll Spot</button><button type="button" class="btn sm" data-w-roll="Listen">Roll Listen</button></div>';
    };
    const save = () => A.quiet((c) => { c.camp = c.camp || {}; c.camp.watch = names.slice(); });
    UI.modal({
      title: 'Night watches', icon: 'night-sky', body: '<div id="watchEd">' + body() + '</div>',
      footer: '<span class="grow"></span><button class="btn primary" data-close>Done</button>',
      onMount: (root) => {
        const wrap = root.querySelector('#watchEd'); const redraw = () => { wrap.innerHTML = body(); };
        wrap.addEventListener('click', async (e) => {
          const up = e.target.closest('[data-w-up]'), rm = e.target.closest('[data-w-rm]'), add = e.target.closest('[data-w-add]'), roll = e.target.closest('[data-w-roll]');
          if (up) { const i = +up.dataset.wUp; if (i > 0) { [names[i - 1], names[i]] = [names[i], names[i - 1]]; save(); redraw(); } return; }
          if (rm) { names.splice(+rm.dataset.wRm, 1); save(); redraw(); return; }
          if (add) { const v = await UI.prompt('Add to the watch', 'A name (an NPC or a friend without the app).', ''); if (v && String(v).trim()) { names.push(String(v).trim().slice(0, 40)); save(); redraw(); } return; }
          if (roll) { const sk = roll.dataset.wRoll; const st = (ch.stats || []).find((x) => String(x.name || '').toLowerCase() === sk.toLowerCase()); const sv = st && A.V && A.V.stats ? A.V.stats[st.id] : null; const mod = sv ? Number(sv.value) || 0 : 0; if (window.Dice && window.Dice.check) window.Dice.check(sk + ' (night watch)', mod, {}); }
        });
      },
    });
  };
})();
