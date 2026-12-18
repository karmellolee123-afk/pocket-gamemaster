/* Combat screen extras: the turn order (initiative tracker), daily uses and spell slots, and one-click combat checks.
   Turn order: when Foundry is linked, it shows Foundry's own combat tracker live, so every player at the table sees
   the same order and whose turn it is. Without Foundry it is a tracker you run here, with a big "Show the table"
   view for a TV or a second screen. */
(function () {
'use strict';
const UI = window.UI, E = window.Engine, num = E.num;
const App = () => window.App;
const esc = UI.esc, icon = UI.icon;
const sgn = (n) => (n >= 0 ? '+' : '') + n;
const T = (window.Turns35 = {});
const uid = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* ---------- turn order ---------- */
// one shape for both sources: { source, round, started, list: [{ id, name, init, me, down, now }], mine, local }
T.state = (ch) => {
  const F = window.Foundry, fc = F && F.connected && F.combat && F.combat.active ? F.combat : null;
  if (fc) {
    const order = Array.isArray(fc.order) ? fc.order : [];
    let cur = order.findIndex((o) => o.now);
    if (cur < 0 && fc.current) cur = order.findIndex((o) => o.name === fc.current);
    return { source: 'Foundry', local: false, round: num(fc.round), started: !!fc.started, mine: !!fc.mine,
      list: order.map((o, i) => ({ id: 'f' + i, name: o.name, init: o.init, me: !!o.mine, down: !!o.defeated, now: fc.started && i === cur })) };
  }
  const c = ch.combat || {}, list = Array.isArray(c.order) ? c.order : [];
  // the dock's own "Next round" starts the order again from the top
  const turnId = c.turnRound === c.round ? c.turnId : (list[0] && c.turnId ? list[0].id : null);
  const now = list.find((o) => o.id === turnId);
  return { source: 'table', local: true, round: num(c.round), started: !!now, mine: !!(now && now.me),
    list: list.map((o) => Object.assign({}, o, { now: o.id === turnId })) };
};
const sortOrder = (list) => list.map((o, i) => [o, i]).sort((a, b) => num(b[0].init) - num(a[0].init) || a[1] - b[1]).map(([o]) => o);

T.turnBox = (ch) => {
  const s = T.state(ch), c = ch.combat || {};
  if (!s.local && !s.list.length) return '';
  const cur = s.list.find((o) => o.now), next = cur ? s.list[(s.list.indexOf(cur) + 1) % s.list.length] : null;
  let h = '<section class="s35-card gl-box gl-turns' + (s.mine ? ' mine' : '') + '"><h3>Turn order</h3>';
  h += '<div class="tn-head"><b>' + (s.started || c.inCombat ? 'Round ' + Math.max(1, s.round) : 'Not started') + '</b><small>' + (s.local ? 'Kept here' : 'Live from Foundry: everyone sees this') + '</small>' +
    (s.list.length ? '<button type="button" class="btn sm ghost" data-tn="table" title="A big view for a TV or second screen">' + icon('eye') + ' Show the table</button>' : '') + '</div>';
  if (s.mine) h += '<div class="tn-you">' + icon('crossed-swords') + ' Your turn!</div>';
  else if (cur) h += '<div class="tn-now">Now: <b>' + esc(cur.name) + '</b>' + (next && next !== cur ? ' · next: ' + esc(next.name) : '') + '</div>';
  if (s.list.length) h += '<ol class="tn-list">' + s.list.map((o) => '<li class="' + [o.now ? 'now' : '', o.me ? 'me' : '', o.down ? 'down' : ''].join(' ') + '"' + (o.now ? ' aria-current="true"' : '') + '><span class="tn-mark" aria-hidden="true">' + (o.now ? '▶' : '') + '</span><span class="tn-n">' + esc(o.name) + '</span><span class="tn-i">' + (o.init == null || o.init === '' ? '—' : esc(o.init)) + '</span>' +
    (s.local ? '<button type="button" class="tn-x" data-tn="down" data-id="' + esc(o.id) + '" title="' + (o.down ? 'Back in the fight' : 'Mark as down (skipped)') + '">' + (o.down ? '↺' : '✝') + '</button><button type="button" class="tn-x" data-tn="rm" data-id="' + esc(o.id) + '" title="Remove">×</button>' : '') + '</li>').join('') + '</ol>';
  else h += '<p class="gl-none">Roll your initiative, then add everyone else (or link Foundry and it fills in by itself).</p>';
  if (s.local) h += '<div class="chips tn-ctl"><button type="button" class="btn sm" data-tn="roll">' + icon('rolling-dices') + ' Roll my initiative</button><button type="button" class="btn sm" data-tn="add">+ Add</button>' +
    (s.list.length ? '<button type="button" class="btn sm' + (s.started ? '' : ' primary') + '" data-tn="next">' + (s.started ? 'Next turn' : 'Start turns') + '</button><button type="button" class="btn sm ghost" data-tn="clear">Clear</button>' : '') + '</div>';
  return h + '</section>';
};

const edit = (fn) => App().edit((c) => { c.combat.order = Array.isArray(c.combat.order) ? c.combat.order : []; fn(c.combat, c); c.combat.order = sortOrder(c.combat.order); });

async function addMany() {
  const m = UI.modal({ title: 'Add to the turn order', icon: 'crossed-swords', cls: 'narrow',
    body: '<p class="hint" style="margin-top:0">One per line: a name and their initiative. Leave the number off to fill it in later.</p><textarea id="tnAdd" rows="6" style="width:100%" placeholder="Goblin 14&#10;Mira 18&#10;Ogre 6"></textarea>',
    footer: '<button type="button" class="btn ghost" id="tnCancel">Cancel</button><span class="grow"></span><button type="button" class="btn primary" id="tnOk">Add</button>',
    onMount: (el) => {
      el.querySelector('#tnAdd').focus();
      el.querySelector('#tnCancel').onclick = () => UI.closeModal();
      el.querySelector('#tnOk').onclick = () => {
        const rows = el.querySelector('#tnAdd').value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const mm = /^(.*?)[\s,:]+(-?\d+)\s*$/.exec(l); return mm ? { name: mm[1].trim(), init: Number(mm[2]) } : { name: l, init: null }; }).filter((r) => r.name);
        UI.closeModal();
        if (rows.length) edit((cb) => { for (const r of rows) cb.order.push({ id: uid(), name: r.name.slice(0, 60), init: r.init }); });
      };
    } });
  return m;
}

T.rollMine = () => {
  const A = App(), ch = A.ch, V = A.V; if (!ch) return;
  const mod = V.stats.init ? V.stats.init.value : 0;
  const res = window.Dice ? window.Dice.check('Initiative', mod) : { total: 10 + mod };
  edit((cb, c) => { const me = cb.order.find((o) => o.me); if (me) { me.init = res.total; me.name = c.name; } else cb.order.push({ id: uid(), name: c.name, init: res.total, me: true }); });
};

T.next = () => {
  const A = App(), ch = A.ch; if (!ch) return;
  const s = T.state(ch); if (!s.list.length) return;
  const curIdx = s.list.findIndex((o) => o.now);
  // the next one still in the fight; past the end of the list is a new round
  let i = curIdx, wrapped = curIdx < 0;
  for (let k = 0; k < s.list.length; k++) { i = (i + 1) % s.list.length; if (i === 0 && curIdx >= 0) wrapped = true; if (!s.list[i].down) break; }
  if (curIdx < 0) i = s.list.findIndex((o) => !o.down); if (i < 0) i = 0;
  const target = s.list[i];
  A.act(curIdx < 0 ? 'Turns start' : wrapped ? 'Round ' + (num(ch.combat.round) + 1) : target.name + '’s turn', (ev, c) => {
    if (!c.combat.inCombat) E.startEncounter(c, ev);
    else if (wrapped && curIdx >= 0) E.nextRound(c, ev);
    c.combat.turnId = target.id; c.combat.turnRound = c.combat.round;
    if (target.me) ev.push({ type: 'toast', text: 'Your turn!', kind: 'gold', icon: 'crossed-swords' });
  });
};

/* ---------- the big table view ---------- */
let tableTimer = null;
T.showTable = () => {
  let o = document.getElementById('tnTable');
  if (!o) {
    o = document.createElement('div'); o.id = 'tnTable'; o.className = 'tn-table'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Turn order for the table');
    document.body.appendChild(o);
    o.addEventListener('click', (e) => { const b = e.target.closest('[data-tnt]'); if (!b) return; if (b.dataset.tnt === 'close') T.hideTable(); else if (b.dataset.tnt === 'next') { T.next(); setTimeout(T.drawTable, 50); } });
  }
  T.drawTable(); clearInterval(tableTimer); tableTimer = setInterval(T.drawTable, 1000);
};
T.hideTable = () => { clearInterval(tableTimer); tableTimer = null; const o = document.getElementById('tnTable'); if (o) o.remove(); };
T.drawTable = () => {
  const o = document.getElementById('tnTable'), ch = App().ch; if (!o || !ch) return;
  const s = T.state(ch), cur = s.list.find((x) => x.now), idx = cur ? s.list.indexOf(cur) : -1;
  const upNext = idx >= 0 ? [1, 2, 3].map((k) => s.list[(idx + k) % s.list.length]).filter((x, k, a) => x && x !== cur && a.indexOf(x) === k && !x.down) : [];
  const html = '<div class="tnt-top"><span>Round ' + Math.max(1, s.round) + '</span>' + (s.local ? '<button type="button" class="btn" data-tnt="next">Next turn</button>' : '') + '<button type="button" class="btn ghost" data-tnt="close">Close (Esc)</button></div>' +
    '<div class="tnt-now"><small>Now</small><b>' + esc(cur ? cur.name : 'Waiting to start') + '</b></div>' +
    (upNext.length ? '<div class="tnt-next"><small>Up next</small>' + upNext.map((x) => '<span>' + esc(x.name) + '</span>').join('') + '</div>' : '') +
    '<ol class="tnt-list">' + s.list.map((x) => '<li class="' + [x.now ? 'now' : '', x.down ? 'down' : ''].join(' ') + '"><span>' + esc(x.name) + '</span><b>' + (x.init == null || x.init === '' ? '—' : esc(x.init)) + '</b></li>').join('') + '</ol>';
  if (o.dataset.html !== html) { o.dataset.html = html; o.innerHTML = html; }
};
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.getElementById('tnTable')) { e.stopPropagation(); e.preventDefault(); T.hideTable(); } }, true);

/* ---------- daily uses and spell slots ---------- */
const PER = { dawn: 'day', day: 'day', rest: 'rest', encounter: 'fight', week: 'week' };
T.usesBox = (ch, V) => {
  const feats = ch.features.filter((f) => f.uses && PER[f.uses.per] && (f.kind !== 'condition')).map((f) => ({ f, max: E.usesMax(V, f), left: E.usesLeft(V, f) })).filter((x) => x.max > 0);
  const slots = ch.pools.filter((p) => p.kind === 'slots' && p.hud !== false && V.pools[p.id] && V.pools[p.id].max > 0);
  if (!feats.length && !slots.length) return '';
  let h = '<section class="s35-card gl-box gl-uses"><h3>Daily uses</h3>';
  if (feats.length) h += '<div class="us-list">' + feats.map(({ f, max, left }) => '<button type="button" class="us-f' + (left <= 0 ? ' out' : '') + '" data-us="' + esc(f.id) + '" title="' + esc((left <= 0 ? 'None left. ' : 'Click to use. ') + 'Refills each ' + PER[f.uses.per] + '.') + '"><span class="gl-ic">' + icon(f.icon || 'magic-swirl') + '</span><span class="us-n">' + esc(f.name) + '</span><b>' + left + '/' + max + '</b></button>').join('') + '</div>';
  if (slots.length) h += '<div class="us-slots"><small>Spell slots</small>' + slots.map((p) => { const pv = V.pools[p.id], cur = Math.max(0, Math.min(pv.max, num(pv.cur))); return '<button type="button" class="us-s" data-rpg-route="sheet:spells" title="' + esc(p.name + ': ' + cur + ' of ' + pv.max + ' left. Cast from the Spells page.') + '"><span>' + esc(p.abbr || p.name) + '</span><span class="us-pips">' + '●'.repeat(cur) + '<i>' + '○'.repeat(Math.max(0, pv.max - cur)) + '</i></span></button>'; }).join('') + '</div>';
  return h + '</section>';
};

/* ---------- one-click combat checks ---------- */
const CHECKS = ['concentration', 'tumble', 'spot', 'listen', 'escape_artist', 'sense_motive', 'balance', 'climb'];
T.checksBox = (ch, V) => {
  const d = ch.d35; if (!d || !window.D35) return '';
  const defs = window.D35.skillDefs(d), out = [];
  for (const key of CHECKS) {
    const s = defs.find((x) => x.key === key), st = V.stats['sk_' + key]; if (!s || !st) continue;
    if (s.trained && !(num((d.skills[key] || {}).ranks) > 0)) continue; // Tumble and the like need ranks
    out.push('<button type="button" class="ck-b" data-ck="sk_' + key + '" title="Roll ' + esc(s.label) + '"><span>' + esc(s.label) + '</span><b>' + sgn(st.value) + '</b></button>');
  }
  if (!out.length) return '';
  return '<section class="s35-card gl-box gl-checks"><h3>Quick checks</h3><div class="ck-list">' + out.join('') + '</div></section>';
};

document.addEventListener('click', (e) => {
  const t = e.target.closest && e.target.closest('[data-tn]');
  if (t) {
    e.preventDefault(); const a = t.dataset.tn;
    if (a === 'roll') T.rollMine();
    else if (a === 'add') addMany();
    else if (a === 'next') T.next();
    else if (a === 'table') T.showTable();
    else if (a === 'rm') edit((cb) => { cb.order = cb.order.filter((o) => o.id !== t.dataset.id); if (cb.turnId === t.dataset.id) cb.turnId = null; });
    else if (a === 'down') edit((cb) => { const o = cb.order.find((x) => x.id === t.dataset.id); if (o) o.down = !o.down; });
    else if (a === 'clear') UI.confirm('Clear the turn order?', 'Everyone comes off the list. HP, effects and the round count stay as they are.', 'Clear').then((ok) => { if (ok) edit((cb) => { cb.order = []; cb.turnId = null; }); });
    return;
  }
  const u = e.target.closest && e.target.closest('[data-us]');
  if (u) { e.preventDefault(); App().useFeature(u.dataset.us, u); return; }
  const k = e.target.closest && e.target.closest('[data-ck]');
  if (k) { e.preventDefault(); if (window.Sheet35 && window.Sheet35.rollStat) window.Sheet35.rollStat(k.dataset.ck); }
});
})();
