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
    return '<div class="st-strip' + (s && s.mine ? ' mine' : '') + '" role="status">' + bits.join('<i>·</i>') + '</div>';
  };

  /* ---------- bag sorting ---------- */
  const SORTS = [['', 'Your order'], ['name', 'Name'], ['weight', 'Weight'], ['value', 'Value'], ['kind', 'Kind'], ['new', 'Newest']];
  const price = (it) => { const m = /([\d,.]+)\s*(pp|gp|sp|cp)/i.exec(String(it.cost || it.price || '')); if (!m) return num(it.value); const n = Number(m[1].replace(/,/g, '')); return n * ({ pp: 10, gp: 1, sp: 0.1, cp: 0.01 })[m[2].toLowerCase()]; };
  U.sortItems = (list) => {
    const k = UI.state.invSort || ''; if (!k) return list;
    const IT = window.Items35, by = {
      name: (a, b) => String(a.name).localeCompare(String(b.name)),
      weight: (a, b) => num(b.weight) * (num(b.qty) || 1) - num(a.weight) * (num(a.qty) || 1),
      value: (a, b) => price(b) - price(a),
      kind: (a, b) => (IT ? IT.label(a).localeCompare(IT.label(b)) : 0) || String(a.name).localeCompare(String(b.name)),
      new: () => 0,
    }[k];
    const out = [...list]; if (k === 'new') out.reverse(); else out.sort(by); return out;
  };
  U.sortBar = () => '<label class="inv-sort">Sort <select class="in sm" data-inv-sort>' + SORTS.map(([v, l]) => '<option value="' + v + '"' + ((UI.state.invSort || '') === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>';
  document.addEventListener('change', (e) => { const s = e.target.closest && e.target.closest('[data-inv-sort]'); if (!s) return; UI.state.invSort = s.value; App().render(); });

  /* ---------- coins ---------- */
  const COINS = ['pp', 'gp', 'sp', 'cp'];
  U.coinButtons = () => '<button type="button" class="mini-btn" data-coins="give" title="Give coins to a friend or another of your characters">Give coins</button><button type="button" class="mini-btn" data-coins="split" title="Split coins evenly with the party">Split with party</button>';
  const parseCoins = (txt) => { const out = {}; const re = /(\d+)\s*(pp|gp|sp|cp)/gi; let m; while ((m = re.exec(String(txt || '')))) out[m[2].toLowerCase()] = (out[m[2].toLowerCase()] || 0) + Number(m[1]); return out; };
  const enough = (have, want) => COINS.every((c) => num(have[c]) >= num(want[c]));
  const fmt = (c) => COINS.filter((k) => num(c[k])).map((k) => num(c[k]) + ' ' + k).join(', ') || 'nothing';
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
