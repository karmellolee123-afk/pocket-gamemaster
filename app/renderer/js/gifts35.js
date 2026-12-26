/* Giving items, like handing loot to a party member in Baldur's Gate 3.
   - To another of your characters on this computer, or one of your companions: moves at once.
   - To a friend at the table (through Foundry, when their Pocket Gamemaster is linked): they get an
     Accept / Decline card; the item only leaves your bag when they accept, so nothing is ever lost or doubled.
   Works from the item's menu ("Give to…"). Stacks ask how many. */
(() => {
  'use strict';
  const UI = window.UI, E = window.Engine;
  const G = (window.Gifts35 = {});
  const App = () => window.App;
  const num = (v) => Number(v) || 0;
  const esc = (s) => UI.esc(s);
  const pending = new Map(); // giftId -> { charId, itemId, qty, to, timer }

  // a clean copy that is safe to send: no ids that belong to this character, no equipped/contained state
  const cleanCopy = (it, qty) => {
    const c = E.clone(it);
    delete c.equipped; delete c.in; delete c.board; delete c.stored; delete c.dropped; delete c.giving; delete c.hand; delete c.container;
    c.id = E.uid('i'); if (qty != null) c.qty = qty;
    return c;
  };
  const sizeOk = (obj) => { try { return JSON.stringify(obj).length < 400000; } catch (e) { return false; } };

  G.targets = () => {
    const a = App(), me = a.ch, out = [];
    for (const c of a.allChars ? a.allChars() : []) if (c && c.id !== me.id && c.d35 && !c.sample) out.push({ kind: 'local', id: c.id, name: c.name, sub: 'Your character on this computer' });
    const F = window.Foundry;
    if (F && F.connected) for (const m of F.party || []) if (m && m.userId && m.app && m.user !== (F.status && F.status.user)) out.push({ kind: 'friend', id: m.userId, name: m.name, sub: m.user + (m.active ? '' : ' (offline)'), offline: !m.active });
    return out;
  };

  const takeOut = (ch, itemId, qty) => {
    const items = ch.d35.gear.items, it = items.find((x) => x.id === itemId); if (!it) return null;
    const have = Math.max(1, num(it.qty) || 1), give = Math.min(have, Math.max(1, qty || have));
    // a container keeps what's inside it: those come along
    const inside = it.container ? items.filter((x) => x.in === it.id) : [];
    if (give >= have) { ch.d35.gear.items = items.filter((x) => x !== it && !inside.includes(x)); }
    else it.qty = have - give;
    return { it, give, inside };
  };

  const askQty = async (it) => {
    const have = Math.max(1, num(it.qty) || 1); if (have <= 1) return 1;
    const v = await UI.prompt('How many?', 'You have ' + have + '.', String(have));
    const n = Math.floor(Number(v)); return n >= 1 ? Math.min(n, have) : 0;
  };

  G.open = async (itemId, anchor) => {
    const a = App(), ch = a.ch; if (!ch || !ch.d35) return;
    const it = ch.d35.gear.items.find((x) => x.id === itemId); if (!it) return;
    if (it.giving) return UI.toast({ text: 'Already offered', sub: 'Waiting for them to accept.', kind: 'warn' });
    const list = G.targets();
    if (!list.length) return UI.toast({ text: 'Nobody to give it to yet', sub: 'Your other characters show up here, and friends at the table once Foundry is linked and they run Pocket Gamemaster.', kind: 'warn', sticky: false });
    UI.menuPop('Give ' + it.name + ' to…', list.map((t) => ({ label: t.name, note: t.sub, icon: t.kind === 'friend' ? 'two-shadows' : 'person', go: () => G.give(itemId, t) })), anchor);
  };

  G.give = async (itemId, t) => {
    const a = App(), ch = a.ch, it = ch.d35.gear.items.find((x) => x.id === itemId); if (!it) return;
    if (it.equipped) { const ok = await UI.confirm('Take it off and give it away?', it.name + ' is equipped.', 'Give it'); if (!ok) return; }
    const qty = await askQty(it); if (!qty) return;
    if (t.kind === 'local') {
      const other = (a.allChars() || []).find((c) => c.id === t.id); if (!other || !other.d35) return;
      let moved = null;
      a.act('Gave ' + it.name + ' to ' + other.name, () => {
        moved = takeOut(ch, itemId, qty); if (!moved) return;
        const copy = cleanCopy(moved.it, moved.give); other.d35.gear.items.push(copy);
        for (const x of moved.inside) { const cx = cleanCopy(x); cx.in = copy.id; other.d35.gear.items.push(cx); }
        if (moved.it.container) copy.container = E.clone(moved.it.container);
      });
      a.saveChar(other);
      if (moved) UI.toast({ text: 'Gave ' + (moved.give > 1 ? moved.give + '× ' : '') + it.name, sub: 'to ' + other.name, kind: 'gold', icon: 'swap-bag' });
      return;
    }
    // a friend through Foundry: offer first, hand over on accept
    const F = window.Foundry; if (!F || !F.connected) return UI.toast({ text: 'Foundry isn’t linked', kind: 'warn' });
    const giftId = E.uid('gift');
    const payload = { item: cleanCopy(it, qty), inside: it.container ? ch.d35.gear.items.filter((x) => x.in === it.id).map((x) => cleanCopy(x)) : [] };
    if (it.container) payload.item.container = E.clone(it.container);
    if (!sizeOk(payload)) return UI.toast({ text: 'That item is too big to send', sub: 'Pictures inside it make it too large.', kind: 'warn' });
    const sent = await F.send({ type: 'give-item', to: t.id, giftId, fromName: ch.name, payload });
    if (!sent) return UI.toast({ text: 'Couldn’t reach Foundry', sub: 'Update the Pocket Gamemaster Link module in Foundry to give items.', kind: 'warn' });
    it.giving = giftId; a.saveChar(ch); a.render();
    const timer = setTimeout(() => G.reply({ giftId, ok: false, reason: 'No answer' }), 120000);
    pending.set(giftId, { charId: ch.id, itemId, qty, to: t.name, timer });
    UI.toast({ text: 'Offered ' + it.name + ' to ' + t.name, sub: 'It leaves your bag when they accept.', kind: 'gold', icon: 'swap-bag' });
  };

  // their answer came back
  G.reply = (m) => {
    const p = pending.get(m.giftId); if (!p) return; pending.delete(m.giftId); clearTimeout(p.timer);
    const a = App(), ch = (a.allChars() || []).find((c) => c.id === p.charId); if (!ch || !ch.d35) return;
    const it = ch.d35.gear.items.find((x) => x.id === p.itemId);
    if (it) delete it.giving;
    if (m.ok && it) {
      const doIt = () => { const moved = takeOut(ch, p.itemId, p.qty); if (moved && moved.it.equipped) moved.it.equipped = false; };
      if (a.ch && a.ch.id === ch.id) a.act('Gave ' + it.name + ' to ' + p.to, doIt); else { doIt(); a.saveChar(ch); }
      UI.toast({ text: p.to + ' took ' + it.name, kind: 'gold', icon: 'swap-bag' });
    } else { a.saveChar(ch); a.render(); UI.toast({ text: (it ? it.name : 'Your item') + ' stayed with you', sub: m.reason || (p.to + ' declined'), kind: 'fade' }); }
  };

  // a friend offers you something
  G.offer = async (m) => {
    const a = App(), ch = a.ch;
    const it = m.payload && m.payload.item;
    const answer = (ok, reason) => window.Foundry && window.Foundry.send({ type: 'gift-reply', to: m.fromUserId, giftId: m.giftId, ok, reason });
    if (!it || typeof it.name !== 'string' || !ch || !ch.d35 || ch.pgmSceneKey) return answer(false, 'They have no 3.5 character open');
    const n = num(it.qty) > 1 ? num(it.qty) + '× ' : '';
    const ok = await UI.confirm((m.fromName || 'A friend') + ' wants to give you ' + n + it.name, 'It goes into ' + ch.name + '’s bag.' + (m.payload.inside && m.payload.inside.length ? ' It has ' + m.payload.inside.length + ' things inside.' : ''), 'Accept');
    if (!ok) return answer(false, 'Declined');
    a.act('Got ' + it.name + ' from ' + (m.fromName || 'a friend'), () => {
      const copy = cleanCopy(it); if (it.container) copy.container = E.clone(it.container); ch.d35.gear.items.push(copy);
      for (const x of m.payload.inside || []) { if (x && typeof x.name === 'string') { const cx = cleanCopy(x); cx.in = copy.id; ch.d35.gear.items.push(cx); } }
    });
    UI.toast({ text: 'Got ' + n + it.name, sub: 'from ' + (m.fromName || 'a friend'), kind: 'gold', icon: 'swap-bag' });
    answer(true);
  };

  G.onMsg = (m) => {
    const U = window.UX35;
    if (m.type === 'gift') { if (m.payload && (m.payload.aid || m.payload.buff) && U) { U.peerExtra(m); return; } if (m.payload && m.payload.coins && U) U.coinOffer(m); else G.offer(m); }
    else if (m.type === 'gift-reply') { if (!(U && U.coinReply(m))) G.reply(m); }
  };
})();
