/* A better turn (0.3.73).
   · Every action pill shows what's left ("1/1", "2/2"). Click spends one (linked actions too, like your table's
     full-round rule). Right-click (or click a spent one) for: get one back, +1 or −1 this round, +1 every round.
   · Conditions follow the rules: dazed, stunned, paralyzed, helpless, unconscious, cowering, fascinated → no actions;
     staggered or disabled → one move OR one standard, no full-round; nauseated → one move only.
   · "Actions": the 3.5 combat actions by cost, with what provokes, greyed out when you can't afford them. Clicking
     one spends the right action; Total defense, Fight defensively and Charge use your own abilities; maneuvers
     open the guided maneuver check. */
(function () {
'use strict';
const UI = window.UI, App = window.App, E = window.Engine, esc = (s) => UI.esc(String(s == null ? '' : s));
const num = (x) => Number(x) || 0;
const T36 = (window.Turn36 = {});

/* ---------- conditions ---------- */
const NONE = ['dazed', 'stunned', 'paralyzed', 'helpless', 'unconscious', 'cowering', 'fascinated', 'petrified', 'dead', 'dying'];
const ONE = ['staggered', 'disabled'];
const condsOn = (ch) => (ch.features || []).filter((f) => f.kind === 'condition' && f.on !== false).map((f) => E.tagSlug(f.name));
T36.limit = (ch, V) => {
  if (!ch || !V || !V.actions) return null;
  const c = condsOn(ch), A = V.actions, used = (ch.combat && ch.combat.used) || {};
  const cap = (id, max, why) => { const a = A[id]; if (!a) return; if (a.max === Infinity || a.max > max) { a.max = Math.max(max, 0); a.why = why; } };
  const none = c.find((x) => NONE.includes(x));
  if (none) { for (const id of Object.keys(A)) if (id !== 'free') cap(id, 0, cap0(none)); return none; }
  if (c.includes('nauseated')) { for (const id of Object.keys(A)) if (!['free', 'move'].includes(id)) cap(id, 0, 'Nauseated: only a single move action'); cap('move', 1, 'Nauseated: only a single move action'); return 'nauseated'; }
  const one = c.find((x) => ONE.includes(x));
  if (one) {
    const why = cap1(one);
    cap('fullround', 0, why);
    if (num(used.standard) + num(used.move) >= 1) { cap('standard', num(used.standard), why); cap('move', num(used.move), why); }
    else { cap('standard', 1, why); cap('move', 1, why); }
    return one;
  }
  return null;
};
const cap0 = (k) => k[0].toUpperCase() + k.slice(1) + ': no actions this round';
const cap1 = (k) => k[0].toUpperCase() + k.slice(1) + ': one move or one standard action, no full-round actions';
const hookCompute = () => {
  if (!E || !E.compute || E.compute.__t36) return;
  const old = E.compute;
  const wrapped = function (ch) {
    const V = old.apply(this, arguments);
    try { if (T36.limit(ch, V)) for (const f of ch.features) V.feats[f.id] = E.featView(ch, V, f); } catch (e) { /* never break the sheet */ }
    return V;
  };
  wrapped.__t36 = true; E.compute = wrapped;
};

/* ---------- spending and getting actions back ---------- */
const at = (ch, id) => (ch.actionTypes || []).find((a) => a.id === id);
const left = (V, id) => { const a = V.actions && V.actions[id]; return !a ? 0 : a.max === Infinity ? Infinity : Math.max(0, a.max - a.used); };
T36.canAfford = (ch, V, id) => {
  if (id === 'none' || id === 'free') return true;
  const t = at(ch, id); if (!t) return false;
  for (const x of [id].concat(t.needs || [])) if (left(V, x) <= 0) return false;
  return true;
};
T36.why = (ch, V, id) => { const t = at(ch, id); for (const x of [id].concat((t && t.needs) || [])) { const a = V.actions[x]; if (a && a.why) return a.why; if (left(V, x) <= 0) return 'Your ' + (at(ch, x) || { name: x }).name.toLowerCase() + ' action is used up this round'; } return ''; };
T36.spend = (id, label) => {
  const ch = App.ch, V = App.V, t = at(ch, id); if (!t) return;
  if (!T36.canAfford(ch, V, id)) { UI.toast({ text: 'Can’t do that now', sub: T36.why(ch, V, id), kind: 'warn' }); return false; }
  App.act(label || t.name + ' action', (ev, c) => { E.spendAction(c, E.compute(c), id, ev); if (label) E.log(c, label + ' (' + t.name.toLowerCase() + ')', 'act'); });
  return true;
};
T36.back = (id) => App.act('Got a ' + (at(App.ch, id) || { name: id }).name.toLowerCase() + ' action back', (ev, c) => { c.combat.used[id] = Math.max(0, num(c.combat.used[id]) - 1); });
T36.adj = (id, d) => App.act((d > 0 ? 'Extra ' : 'Lost a ') + (at(App.ch, id) || { name: id }).name.toLowerCase() + ' action this round', (ev, c) => { c.combat.adj = c.combat.adj || {}; c.combat.adj[id] = num(c.combat.adj[id]) + d; });
T36.everyRound = (id) => {
  const t = at(App.ch, id); if (!t) return;
  App.act('Extra ' + t.name.toLowerCase() + ' action every round', (ev, c) => {
    const have = c.features.find((f) => f.t36 === id);
    if (have) { const m = have.mods.find((x) => x.t === 'act:' + id); m.v = String(num(m.v) + 1); have.on = true; have.name = 'Extra ' + t.name + ' actions (+' + m.v + ')'; return; }
    c.features.push({ id: 'x36_' + id + '_' + Date.now().toString(36), t36: id, name: 'Extra ' + t.name + ' action', kind: 'feat', mode: 'toggle', on: true, icon: 'sands-of-time', desc: 'One more ' + t.name.toLowerCase() + ' action every round (from a class feature, item, spell or your DM). Turn it off when it stops applying, or delete it.', mods: [{ t: 'act:' + id, v: '1', bt: 'untyped', op: 'add' }] });
  });
  UI.toast({ text: 'Added “Extra ' + t.name + ' action”', sub: 'It’s under Abilities: turn it off when it stops applying.', kind: 'gold' });
};
T36.pillMenu = (id, anchor) => {
  const ch = App.ch, V = App.V, t = at(ch, id), a = V.actions[id]; if (!t || !a) return;
  const items = [];
  if (T36.canAfford(ch, V, id)) items.push({ label: 'Spend one', icon: 'hourglass', go: () => T36.spend(id) });
  if (a.used > 0) items.push({ label: 'Get one back', icon: 'cycle', note: 'undo, or a power that refunds it', go: () => T36.back(id) });
  items.push({ label: '+1 this round', icon: 'plus', note: 'haste, a feat, a spell, your DM', go: () => T36.adj(id, 1) });
  if (a.max !== Infinity && a.max > 0) items.push({ label: '−1 this round', icon: 'minus', note: 'slowed, a penalty', go: () => T36.adj(id, -1) });
  items.push({ label: '+1 every round…', icon: 'sands-of-time', note: 'adds a lasting ability you can switch off', go: () => T36.everyRound(id) });
  UI.menuPop(t.name + ' — ' + (a.max === Infinity ? 'unlimited' : Math.max(0, a.max - a.used) + ' of ' + a.max + ' left') + (a.why ? ' · ' + a.why : ''), items, anchor);
};
document.addEventListener('click', (e) => {
  const p = e.target.closest && e.target.closest('[data-a="apip"]'); if (!p || !App.ch || !App.V) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const id = p.dataset.id, a = App.V.actions[id]; if (!a) return;
  if (a.max === Infinity) { T36.pillMenu(id, p); return; }
  if (T36.canAfford(App.ch, App.V, id)) T36.spend(id); else T36.pillMenu(id, p);
}, true);
document.addEventListener('contextmenu', (e) => {
  const g = e.target.closest && e.target.closest('.rpg-act-group'); if (!g || !App.ch) return;
  const p = g.querySelector('[data-a="apip"]'); if (!p) return;
  e.preventDefault(); T36.pillMenu(p.dataset.id, p);
});

/* ---------- pills show what's left ---------- */
T36.paint = () => {
  const ch = App.ch, V = App.V; if (!ch || !V || !V.actions) return;
  document.querySelectorAll('.acts-row .rpg-act-group').forEach((g) => {
    const p = g.querySelector('[data-a="apip"]');
    const id = p ? p.dataset.id : g.dataset.actId || ((ch.actionTypes || []).find((x) => (x.abbr || x.name) === (g.querySelector(':scope > span') || {}).textContent) || {}).id;
    const a = id && V.actions[id]; if (!a || a.max === Infinity) return;
    if (!p && !g.querySelector('.t36-lock')) { const b = document.createElement('button'); b.type = 'button'; b.className = 'apip t36-lock'; b.dataset.a = 'apip'; b.dataset.id = id; b.setAttribute('aria-label', (at(ch, id) || {}).name + ' (none this round)'); b.textContent = '🔒'; (g.querySelector('.rpg-act-pips') || g).appendChild(b); }
    const l = Math.max(0, a.max - a.used);
    let n = g.querySelector('.t36-n'); if (!n) { n = document.createElement('b'); n.className = 't36-n'; const lbl = g.querySelector(':scope > span') || g; lbl.appendChild(n); }
    n.textContent = ' ' + l + '/' + a.max;
    g.classList.toggle('t36-out', l === 0); g.classList.toggle('t36-locked', !!a.why && a.max === 0);
    g.title = (at(ch, id) || {}).name + ': ' + l + ' of ' + a.max + ' left' + (a.why ? ' · ' + a.why : '') + ' · click to spend, right-click for more';
  });
  const row = document.querySelector('.acts-row');
  if (row && !row.querySelector('.t36-open')) { const b = document.createElement('button'); b.type = 'button'; b.className = 'dk-dice t36-open'; b.dataset.t36 = 'open'; b.title = 'Every 3.5 combat action, what it costs and whether it provokes'; b.innerHTML = '⚔ <span>Actions</span>'; const d = row.querySelector('.dk-dice'); if (d && d.nextSibling) row.insertBefore(b, d.nextSibling); else row.prepend(b); }
  const lim = T36.limit(ch, { actions: JSON.parse(JSON.stringify(V.actions, (k, v) => (v === Infinity ? 1e9 : v))) });
  if (row) { let w = row.querySelector('.t36-warn'); if (lim) { if (!w) { w = document.createElement('span'); w.className = 't36-warn'; row.appendChild(w); } w.textContent = '⚠ ' + (NONE.includes(lim) ? cap0(lim) : lim === 'nauseated' ? 'Nauseated: one move action only' : cap1(lim)); } else if (w) w.remove(); }
};

/* ---------- the 3.5 combat actions ---------- */
// [name, cost, provokes ('yes' | 'no' | 'maybe'), what it does, special]
const ACTS = [
  ['Attack (melee)', 'standard', 'no', 'One melee attack.', 'attack'],
  ['Attack (ranged)', 'standard', 'yes', 'One ranged attack. Shooting into melee is −4 without Precise Shot.', 'attack'],
  ['Attack (unarmed)', 'standard', 'yes', 'Provokes unless you have Improved Unarmed Strike.', 'attack'],
  ['Cast a spell', 'standard', 'yes', 'Most spells take 1 standard action. Casting defensively (Concentration DC 15 + spell level) avoids the attack of opportunity.'],
  ['Use a spell-like ability', 'standard', 'yes', 'Like casting a spell.'],
  ['Use a supernatural ability', 'standard', 'no', ''],
  ['Use an extraordinary ability', 'none', 'no', 'Usually no action.'],
  ['Activate a magic item', 'standard', 'no', 'Wands, staffs, rods and command-word items.'],
  ['Drink a potion or apply an oil', 'standard', 'yes', ''],
  ['Read a scroll', 'standard', 'yes', ''],
  ['Total defense', 'standard', 'no', '+4 dodge to AC for 1 round; no attacks of opportunity.', 'feat:total defense'],
  ['Aid another', 'standard', 'maybe', 'Hit AC 10 to give an ally +2 on their next attack or +2 AC against that foe.'],
  ['Feint', 'standard', 'no', 'Bluff vs Sense Motive: the foe loses Dex to AC against your next melee attack.', 'man'],
  ['Bull rush', 'standard', 'yes', 'Opposed Strength check to push a foe back.', 'man'],
  ['Trip', 'standard', 'no', 'Replaces a melee attack: touch attack, then opposed Str or Dex check.', 'man'],
  ['Disarm', 'standard', 'yes', 'Replaces a melee attack: opposed attack rolls.', 'man'],
  ['Sunder', 'standard', 'yes', 'Replaces a melee attack against a held object.', 'man'],
  ['Grapple', 'standard', 'yes', 'Replaces a melee attack: touch attack, then opposed grapple checks.', 'man'],
  ['Escape a grapple', 'standard', 'no', 'Grapple check or Escape Artist.'],
  ['Stabilize a dying friend', 'standard', 'yes', 'Heal check DC 15.'],
  ['Light a torch with a tindertwig', 'standard', 'yes', ''],
  ['Ready', 'standard', 'no', 'Set a trigger; act just before it happens.', 'ready'],
  ['Concentrate on a spell', 'standard', 'no', 'Keep a concentration spell going.'],
  ['Move your speed', 'move', 'yes', 'Leaving a threatened square provokes.'],
  ['Draw or sheathe a weapon', 'move', 'no', 'Free with a move if your BAB is +1 or more (draw only). Sheathing provokes.'],
  ['Stand up from prone', 'move', 'yes', ''],
  ['Pick up an item', 'move', 'yes', ''],
  ['Retrieve a stored item', 'move', 'yes', ''],
  ['Load a hand or light crossbow', 'move', 'yes', ''],
  ['Open or close a door', 'move', 'no', ''],
  ['Mount or dismount', 'move', 'no', 'Free with a DC 20 Ride check.'],
  ['Ready or loose a shield', 'move', 'no', ''],
  ['Direct or redirect a spell', 'move', 'no', ''],
  ['Full attack', 'fullround', 'no', 'All your attacks (iteratives, off-hand, flurry). You can 5-foot step too.', 'full'],
  ['Charge', 'fullround', 'no', 'Move up to double speed in a straight line, +2 to hit, −2 AC for a round. The movement can provoke.', 'feat:charge'],
  ['Run', 'fullround', 'yes', '×4 speed (×3 in heavy armour). You lose Dex to AC.'],
  ['Withdraw', 'fullround', 'no', 'Double speed; the first square you leave doesn’t provoke.'],
  ['Coup de grace', 'fullround', 'yes', 'Automatic crit against a helpless foe; it saves (Fort DC 10 + damage) or dies.'],
  ['Load a heavy or repeating crossbow', 'fullround', 'yes', ''],
  ['Escape from a net', 'fullround', 'yes', ''],
  ['Extinguish flames', 'fullround', 'no', 'Stop, drop and roll: new save with +4.'],
  ['Use a touch spell on up to six friends', 'fullround', 'yes', ''],
  ['Quickened spell', 'swift', 'no', 'One per round.'],
  ['Fight defensively', 'none', 'no', 'With an attack or full attack: −4 to hit, +2 dodge to AC.', 'feat:fight defensively'],
  ['5-foot step', 'none', 'no', 'Only if you don’t otherwise move this round. Never provokes.'],
  ['Drop an item', 'free', 'no', ''],
  ['Drop prone', 'free', 'no', ''],
  ['Speak', 'free', 'no', 'A few sentences.'],
  ['Cease concentrating on a spell', 'free', 'no', ''],
  ['Delay', 'none', 'no', 'Act later in the initiative order.', 'delay'],
];
const COST_ORDER = [['standard', 'Standard actions'], ['move', 'Move actions'], ['fullround', 'Full-round actions'], ['swift', 'Swift actions'], ['free', 'Free actions'], ['none', 'No action']];
const featByName = (ch, n) => (ch.features || []).find((f) => E.tagSlug(f.name) === E.tagSlug(n));
T36.do = (i) => {
  const [name, cost, , , sp] = ACTS[i]; const ch = App.ch, V = App.V;
  if (sp && sp.startsWith('feat:')) { const f = featByName(ch, sp.slice(5)); if (f) { UI.closeModal && UI.closeModal(); return App.useFeature(f.id); } }
  if (sp === 'ready') { UI.closeModal && UI.closeModal(); return UI.readyPop && UI.readyPop(document.querySelector('.apip-more') || document.body); }
  if (sp === 'delay') return App.act('Delay', (ev, c) => { c.combat.delayed = !c.combat.delayed; E.log(c, c.combat.delayed ? 'Delayed the turn' : 'Stopped delaying', 'act'); });
  if (cost === 'none' || cost === 'free') { App.act(name, (ev, c) => E.log(c, name, 'act')); UI.toast({ text: name, sub: cost === 'free' ? 'Free action' : 'No action needed', kind: 'gold' }); return; }
  if (!T36.spend(cost, name)) return;
  if (sp === 'man' && window.CombatTools35 && window.CombatTools35.openManeuver) { UI.closeModal && UI.closeModal(); setTimeout(() => window.CombatTools35.openManeuver(), 50); }
  else T36.refresh();
};
T36.body = () => {
  const ch = App.ch, V = App.V;
  const ok = (cost) => cost === 'none' || cost === 'free' || T36.canAfford(ch, V, cost);
  const cond = condsOn(ch).find((x) => NONE.concat(ONE, ['nauseated']).includes(x));
  return (cond ? '<p class="t36-cond">⚠ ' + esc(NONE.includes(cond) ? cap0(cond) : cond === 'nauseated' ? 'Nauseated: one move action only' : cap1(cond)) + '</p>' : '') +
    '<p class="hint">Left this round: ' + ['standard', 'move', 'swift', 'immediate'].filter((id) => V.actions[id]).map((id) => '<b>' + esc(at(ch, id).name) + ' ' + (left(V, id) === Infinity ? '∞' : left(V, id)) + '</b>').join(' · ') + '. Click an action to take it.</p>' +
    COST_ORDER.map(([cost, title]) => {
      const rows = ACTS.map((a, i) => [a, i]).filter(([a]) => a[1] === cost); if (!rows.length) return '';
      const can = ok(cost);
      return '<section class="t36-g' + (can ? '' : ' off') + '"><h4>' + esc(title) + (can ? '' : ' <small>— ' + esc(T36.why(ch, V, cost) || 'used up') + '</small>') + '</h4><div class="t36-list">' + rows.map(([a, i]) => {
        const f = a[4] && a[4].startsWith('feat:') ? featByName(ch, a[4].slice(5)) : null, on = f && f.on;
        return '<button type="button" class="t36-act' + (on ? ' on' : '') + '" data-t36-do="' + i + '"' + (can ? '' : ' disabled') + '><b>' + esc(a[0]) + (on ? ' <em>on</em>' : '') + '</b><span class="t36-prov ' + a[2] + '">' + (a[2] === 'yes' ? 'provokes' : a[2] === 'maybe' ? 'may provoke' : 'safe') + '</span>' + (a[3] ? '<small>' + esc(a[3]) + '</small>' : '') + '</button>';
      }).join('') + '</div></section>';
    }).join('');
};
T36.open = () => { UI.modal({ title: 'Actions', icon: 'crossed-swords', cls: 't36-modal', body: '<div id="t36Body">' + T36.body() + '</div>', footer: '<span class="grow"></span><button type="button" class="btn" data-close>Close</button>' }); };
T36.refresh = () => setTimeout(() => { const b = document.getElementById('t36Body'); if (b) b.innerHTML = T36.body(); }, 30);
document.addEventListener('click', (e) => {
  const o = e.target.closest && e.target.closest('[data-t36="open"]'); if (o) { e.preventDefault(); e.stopPropagation(); return T36.open(); }
  const d = e.target.closest && e.target.closest('[data-t36-do]'); if (d && !d.disabled) { e.preventDefault(); T36.do(num(d.dataset.t36Do)); }
});

/* ---------- wiring ---------- */
const hook = () => {
  if (!UI.render || !E || !E.compute || UI.__t36) return !!UI.__t36;
  UI.__t36 = true; hookCompute();
  const old = UI.render; UI.render = function () { const r = old.apply(this, arguments); try { T36.paint(); } catch (e) { console.warn('turn36', e); } return r; };
  return true;
};
if (!hook()) { const t = setInterval(() => { if (hook()) clearInterval(t); }, 150); setTimeout(() => clearInterval(t), 10000); }
})();
