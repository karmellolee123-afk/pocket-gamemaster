/* Attacks that cost something.
   An attack can belong to an ability (attack.fid): rolling it pays that ability first (pool, action, uses),
   through the same checks as using the ability, and nothing rolls if it can't be paid.
   An attack can also carry its own costs (attack.costs = [{ pool, amt }]).
   Using an ability that owns an attack pays and rolls that attack, so both hotbar slots behave the same. */
(function () {
  'use strict';
  const UI = window.UI, A = window.App, E = window.Engine, D = window.Dice, esc = UI.esc;
  if (!D || !D.attack) return;
  const num = (ch, v) => { const n = Number(v); if (Number.isFinite(n)) return n; try { return Number(E.evalFormula ? E.evalFormula(String(v), A.V) : 0) || 0; } catch (e) { return 0; } };
  const owner = (ch, a) => a && a.fid ? ch.features.find((f) => f.id === a.fid) : null;
  const AC = {};

  // pay for an attack; true when it may roll
  AC.pay = (ch, a, opts) => {
    const f = owner(ch, a);
    if (f) {
      let used = false;
      A.act(f.name, (ev) => { used = E.activate(ch, f.id, ev, { force: !!(opts && opts.force) }); });
      if (!used) UI.toast({ text: 'Can’t use ' + f.name + ' right now', sub: 'Not enough of its pool, no action left, or no uses left. Hold Shift on the ability to override.', kind: 'warn' });
      return !!used;
    }
    const costs = (a.costs || []).filter((c) => c && c.pool && ch.pools.some((p) => p.id === c.pool));
    if (!costs.length) return true;
    const short = costs.find((c) => (A.V.pools[c.pool] ? A.V.pools[c.pool].cur : 0) < num(ch, c.amt));
    if (short && !(opts && opts.force)) { const p = ch.pools.find((x) => x.id === short.pool); UI.toast({ text: 'Not enough ' + (p ? p.name : 'of that pool'), sub: a.name + ' costs ' + num(ch, short.amt) + '.', kind: 'warn' }); return false; }
    A.act(a.name, (ev) => { for (const c of costs) E.adjustPool(ch, c.pool, -num(ch, c.amt), ev); });
    return true;
  };

  const roll = D.attack;
  D.attack = (ch, V, aid, opts = {}) => {
    const a = ch && ch.attacks.find((x) => x.id === aid);
    if (!a || opts.paid || (!a.fid && !(a.costs && a.costs.length))) return roll(ch, V, aid, opts);
    if (!AC.pay(ch, a, opts)) return null;
    return roll(A.ch, A.V, aid, Object.assign({}, opts, { paid: true }));
  };

  // using an ability that owns an attack: pay once, then roll that attack
  const use = A.useFeature;
  A.useFeature = (fid, anchor, extra) => {
    const ch = A.ch, f = ch && ch.features.find((x) => x.id === fid);
    const a = f && f.mode !== 'toggle' && f.mode !== 'passive' && ch.d35 && ch.attacks.find((x) => x.fid === fid);
    if (!a) return use(fid, anchor, extra);
    return D.attack(ch, A.V, a.id, { force: !!(extra && extra.force) });
  };

  // "Make it an attack": an ability becomes a rollable attack with your main weapon's numbers
  AC.makeAttack = (fid) => {
    const ch = A.ch, f = ch.features.find((x) => x.id === fid); if (!f) return;
    const have = ch.attacks.find((x) => x.fid === fid); if (have) return UI.editAttack(have.id);
    const base = ch.attacks.find((x) => !x.fid && (x.tags || []).includes('melee') && !/unarmed/i.test(x.name)) || ch.attacks[0];
    const t = E.blankAttack(Object.assign({}, base ? E.clone(base) : {}, { id: E.uid('a'), name: f.name, icon: f.icon || (base && base.icon) || 'broadsword', fid: f.id, sys: false, count: '1', note: 'Pays for ' + f.name + ' when rolled.' }));
    A.edit(() => { ch.attacks.push(t); });
    UI.editAttack(t.id);
  };

  /* ---------- counter stances (Pressure Shift and anything like it) ----------
     A feature counts as a counter stance when it says how many counters it gives ("Counters: 1")
     or carries f.counter = { n, bonus }. While it's on, each counter is a strike back at your best
     attack bonus that spends one attack of opportunity, offered when you take damage. */
  const counterOf = (f) => {
    if (!f) return null;
    if (f.counter && f.counter.n) return { n: Number(f.counter.n) || 1, bonus: f.counter.bonus || '' };
    const m = /Counters:\s*(\d+)/i.exec(f.desc || ''); if (!m) return null;
    const b = /Bonus damage:\s*\+\d+T\s*\(([^)]+)\)/i.exec(f.desc || '');
    return { n: Number(m[1]) || 1, bonus: b ? b[1].replace(/\s/g, '') : '' };
  };
  const stance = (ch) => { const f = ch && ch.features.find((x) => x.on && counterOf(x)); return f ? { f, c: counterOf(f) } : null; };
  const used = (ch, f) => { const k = ch.combat && ch.combat.ctr; return k && k.fid === f.id ? k.used : 0; };
  AC.countersLeft = (ch) => { const s = stance(ch); return s ? Math.max(0, s.c.n - used(ch, s.f)) : 0; };
  const bestAttack = (ch) => ch.attacks.filter((a) => !a.fid && !(a.costs && a.costs.length) && (a.tags || []).includes('melee') && A.V.attacks[a.id])
    .sort((a, b) => (A.V.attacks[b.id].hits[0] || 0) - (A.V.attacks[a.id].hits[0] || 0))[0];
  AC.counter = () => {
    const ch = A.ch, s = stance(ch); if (!s) return UI.toast({ text: 'No counter stance is on', kind: 'warn' });
    if (AC.countersLeft(ch) <= 0) return UI.toast({ text: 'No counters left', sub: s.f.name + ' gives ' + s.c.n + ' per use.', kind: 'warn' });
    // a counter only spends an attack of opportunity when the stance says so (revised Valtarran: "Not an AoO")
    const av = A.V.actions && A.V.actions.aoo, aooUsed = Number(ch.combat.used && ch.combat.used.aoo) || 0;
    if (av && aooUsed >= av.max) return UI.toast({ text: 'No attacks of opportunity left this round', sub: 'Each counter spends one.', kind: 'warn' });
    const a = bestAttack(ch); if (!a) return UI.toast({ text: 'No melee attack to counter with', kind: 'warn' });
    A.act('Counter (' + s.f.name + ')', (ev) => {
      if (av) E.spendAction(ch, A.V, 'aoo', ev);
      const k = ch.combat.ctr && ch.combat.ctr.fid === s.f.id ? ch.combat.ctr : (ch.combat.ctr = { fid: s.f.id, used: 0 });
      k.used++;
    });
    roll(A.ch, A.V, a.id, { single: true, paid: true, label: 'Counter — ' + a.name });
    if (s.c.bonus) D.damage(s.f.name + ' bonus damage', s.c.bonus);
    setTimeout(() => AC.fire('defense', 'Your counter'), 0);
    drawCounter();
  };
  // remember when the stance went on, so its counters refill each time it's used
  const useMove = A.useFeature;
  A.useFeature = (fid, anchor, extra) => {
    const was = !!(A.ch && A.ch.features.find((x) => x.id === fid) || {}).on;
    const r = useMove(fid, anchor, extra);
    const ch = A.ch, f = ch && ch.features.find((x) => x.id === fid);
    if (f && f.on && !was && counterOf(f)) A.edit((c) => { c.combat.ctr = { fid: f.id, used: 0 }; }, { undo: false });
    setTimeout(drawCounter, 0);
    return r;
  };
  // taking damage while the stance is on offers the counter
  const adjust = E.adjustPool;
  E.adjustPool = (ch, pid, delta, events, opts = {}) => {
    const out = adjust(ch, pid, delta, events, opts);
    const p = ch && ch.pools.find((x) => x.id === pid);
    if (p && p.kind === 'health' && delta < 0 && ch === A.ch && ch.combat && ch.combat.inCombat && meterEvents(ch, 'damage').length) setTimeout(() => AC.fire('damage', 'First time a hostile creature damaged you this round'), 0);
    if (p && p.kind === 'health' && delta < 0 && ch === A.ch && stance(ch) && AC.countersLeft(ch) > 0 && !opts.noCounter) {
      const s = stance(ch);
      setTimeout(() => UI.toast({ text: 'Counter?', sub: s.f.name + ': strike back if a hostile creature in reach did that. ' + AC.countersLeft(ch) + ' left.', kind: 'gold', icon: 'crossed-swords', sticky: true, actions: [{ label: 'Counter', go: AC.counter }, { label: 'No', go: () => {} }] }), 0);
    }
    return out;
  };
  // a Counter button sits in the action row while a stance is on
  function drawCounter() {
    const row = document.querySelector('#dock .acts-row'); if (!row) return;
    let b = row.querySelector('.ac-counter');
    const ch = A.ch, s = stance(ch);
    if (!s) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm ac-counter'; b.addEventListener('click', AC.counter); row.prepend(b); }
    const left = AC.countersLeft(ch); b.disabled = left <= 0;
    b.innerHTML = UI.icon('crossed-swords') + ' Counter <small>' + left + ' left</small>'; b.title = s.f.name + ': strike back at your best attack bonus (spends one attack of opportunity).';
  }
  const render = UI.render;
  UI.render = function () { const r = render.apply(this, arguments); try { drawCounter(); } catch (e) { /* dock not ready */ } return r; };

  /* ---------- meters that fill from events (Fighting Spirit and anything built the same way) ----------
     The class document's events used to be buttons you had to remember ("FS: Confirm damaging sword hit").
     Now: marking a hit with the class weapon fires the sword event, taking damage in a fight fires the damage
     event, and a counter fires the defense event. The engine still applies the document's limits
     (once per round where it says so, the per-round cap), and silently skips anything that doesn't qualify. */
  const meterEvents = (ch, kind) => ch.features.filter((f) => f.resourceEvent && f.resourceEvent.event === kind);
  const weaponsOf = (ch) => { const out = new Set(); for (const c of (ch.d35 && ch.d35.classes) || []) for (const r of (c.def && c.def.resources) || []) if (r.weapon) out.add(window.FX35 && window.FX35.wtag ? window.FX35.wtag(r.weapon) : 'w-' + E.slug(r.weapon).replace(/_/g, '-')); return out; };
  AC.fire = (kind, note) => {
    const ch = A.ch; if (!ch) return 0; let n = 0;
    for (const f of meterEvents(ch, kind)) {
      if (E.resourceEventWhy(ch, f.resourceEvent)) continue;
      const p = ch.pools.find((x) => x.id === f.resourceEvent.pool), before = p ? Number(p.cur) || 0 : 0;
      A.act(f.name, (ev) => { E.applyResourceEvent(ch, f.resourceEvent, ev, A.V); });
      const after = p ? Number((A.ch.pools.find((x) => x.id === p.id) || {}).cur) || 0 : 0;
      if (after > before) { n++; UI.toast({ text: '+' + (after - before) + ' ' + (p.name || ''), sub: note || '', kind: 'gold', icon: 'upgrade' }); }
    }
    return n;
  };
  document.addEventListener('pg:attackResolved', (e) => {
    const d = e.detail || {}, ch = A.ch; if (!ch || d.characterId !== ch.id || !d.hit || !d.hit.hit) return;
    const a = ch.attacks.find((x) => x.id === d.aid); if (!a) return;
    const w = weaponsOf(ch); if (!(a.tags || []).some((t) => w.has(t))) return;
    setTimeout(() => AC.fire('sword', 'First damaging hit with your sword this round'), 0);
  });
  // Ironclad Thrust: after the hit, the opposed Strength check and the throw (damage stands either way)
  document.addEventListener('pg:attackResolved', (e) => {
    const d = e.detail || {}, ch = A.ch; if (!ch || d.characterId !== ch.id || d.aid !== 'atk_valtarran_ironclad' || !d.hit || !d.hit.hit) return;
    const k = (ch.d35 && ch.d35.classes || []).find((c) => c.def && c.def.valtarranExpanded === 1); const L = k ? Number(k.level) || 0 : 0;
    const dist = L >= 40 ? 100 : L >= 35 ? 80 : L >= 26 ? 60 : L >= 20 ? 40 : L >= 14 ? 30 : L >= 10 ? 20 : 10;
    const mgb = L >= 40 ? 12 : L >= 35 ? 8 : L >= 26 ? 4 : 0, str = A.V.stats.str ? A.V.stats.str.mod : 0;
    // who can be thrown: your size or smaller, and Unbroken Advance counts you larger (1 size at 14, 2 at 26, 3 at 40)
    const sizes = (window.D35 && window.D35.SIZES || []).map((z) => z.name), mySize = Math.max(0, sizes.indexOf(window.D35 && ch.d35 ? window.D35.sizeName(ch.d35) : 'Medium')), bump = L >= 40 ? 3 : L >= 26 ? 2 : L >= 14 ? 1 : 0;
    setTimeout(() => {
      const m = UI.modal({ title: 'Ironclad Thrust — the throw', icon: 'crossed-swords', body: '<p>Your hit stands either way. Now an opposed check: your Strength against the target’s Strength or Dexterity (they choose).</p><p><button type="button" class="btn" id="icRoll">Roll my Strength check (' + (str + mgb >= 0 ? '+' : '') + (str + mgb) + (mgb ? ', incl. Master of the Great Blade +' + mgb : '') + ')</button> <b id="icMine"></b></p><label>Their size <select class="in" id="icSize" style="max-width:180px">' + sizes.map((z, i) => '<option value="' + i + '"' + (i === mySize ? ' selected' : '') + '>' + z + '</option>').join('') + '</select></label> <label>Their check total <input class="in mono" type="number" id="icThem" style="max-width:120px"></label><p id="icOut" class="hint"></p>', footer: '<button type="button" class="btn primary" data-close>Done</button>' });
      let mine = null;
      const out = () => { const big = Number(m.querySelector('#icSize').value) > mySize + bump; if (big) { m.querySelector('#icOut').innerHTML = '<b>Too big to throw</b> at your size' + (bump ? ' (Unbroken Advance counts you ' + bump + ' size' + (bump > 1 ? 's' : '') + ' larger)' : '') + '. Your damage still counts; the DM can allow it anyway.'; return; }
        const them = Number(m.querySelector('#icThem').value); if (mine == null || !m.querySelector('#icThem').value) { m.querySelector('#icOut').innerHTML = ''; return; } m.querySelector('#icOut').innerHTML = mine >= them ? '<b>You win.</b> Throw them up to ' + dist + ' ft to a legal spot' + (L >= 26 ? '; they fall prone if they can.' : '.') + (L >= 31 ? ' Violent Ejection: you can aim them at another creature instead.' : '') : '<b>They hold on.</b> No throw, but your damage still counts.'; };
      m.querySelector('#icRoll').onclick = () => { const r = window.Dice.check('Ironclad Thrust — Strength', str + mgb, { noAdv: true }); mine = r ? r.total : null; m.querySelector('#icMine').textContent = mine != null ? '= ' + mine : ''; out(); };
      m.querySelector('#icThem').oninput = out;
      m.querySelector('#icSize').onchange = out;
    }, 400);
  });
  window.AttackCosts = AC;
})();
