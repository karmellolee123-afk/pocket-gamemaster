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
// one shape for both sources: { source, round, started, list: [{ id, name, init, me, down, held, now }], mine, local }
const foundryFight = () => { const F = window.Foundry; return F && F.connected && F.combat && F.combat.active ? F.combat : null; };
T.state = (ch) => {
  const fc = foundryFight();
  if (fc) {
    const order = Array.isArray(fc.order) ? fc.order : [];
    let cur = order.findIndex((o) => o.now);
    if (cur < 0 && fc.current) cur = order.findIndex((o) => o.name === fc.current);
    return { source: 'Foundry', local: false, round: num(fc.round), started: !!fc.started, mine: !!fc.mine,
      list: order.map((o, i) => ({ id: 'f' + i, name: o.name, init: o.init, me: !!o.mine, down: !!o.defeated, now: fc.started && i === cur })) };
  }
  const c = ch.combat || {}, list = Array.isArray(c.order) ? c.order : [];
  // a turn only counts while the fight is on: ending the encounter ends the turns too
  const turnId = c.inCombat && list.some((o) => o.id === c.turnId) ? c.turnId : null;
  const now = list.find((o) => o.id === turnId);
  return { source: 'table', local: true, round: num(c.tRound), surprise: !!c.surprise, started: !!now, mine: !!(now && now.me),
    list: list.map((o) => Object.assign({}, o, { now: o.id === turnId })) };
};
// Higher initiative first; a tie goes to the higher initiative bonus (SRD), then whoever was listed first
const sortOrder = (list) => list.map((o, i) => [o, i]).sort((a, b) => num(b[0].init) - num(a[0].init) || num(b[0].tb) - num(a[0].tb) || a[1] - b[1]).map(([o]) => o);
// who can take the next turn: not down, not holding, and in a surprise round only those who noticed
const canAct = (o, surpriseRound) => !o.down && !o.held && !(surpriseRound && o.unaware);
const nextFrom = (list, from, tRound, surprise) => {
  for (let k = 1; k <= list.length; k++) {
    const i = (from + k) % list.length, wraps = from >= 0 && i <= from, round = wraps ? tRound + 1 : tRound;
    if (canAct(list[i], surprise && round === 0)) return { o: list[i], wraps };
  }
  return null;
};

T.turnBox = (ch) => {
  const s = T.state(ch), c = ch.combat || {};
  if (!s.local && !s.list.length) return '';
  const cur = s.list.find((o) => o.now), ci = cur ? s.list.indexOf(cur) : -1;
  const nx = cur ? nextFrom(s.list, ci, s.round, s.surprise) : null, next = nx && nx.o.id !== cur.id ? nx.o : null;
  const roundLabel = s.started || (!s.local && c.inCombat) ? (s.round === 0 && s.local ? 'Surprise round' : 'Round ' + Math.max(1, s.round)) : 'Not started';
  let h = '<section class="s35-card gl-box gl-turns' + (s.mine ? ' mine' : '') + '"><h3>Turn order</h3>';
  h += '<div class="tn-head"><b>' + roundLabel + '</b><small title="' + (s.local ? 'Only on this device' : 'Live from Foundry: everyone sees this') + '">' + (s.local ? 'Kept here' : '● Live') + '</small>' +
    (s.list.length ? '<button type="button" class="btn sm ghost" data-tn="table" title="A big view for a TV or second screen">' + icon('tv') + ' Table</button>' : '') +
    (s.list.length && window.PG && window.PG.lan ? '<button type="button" class="btn sm ghost' + (T.sharing ? ' on' : '') + '" data-tn="share" title="Players follow the turn order on their own phones">' + (T.sharing ? '📶 Sharing' : '📶 Share') + '</button>' : '') + '</div>';
  if (s.mine) h += '<div class="tn-you">' + icon('crossed-swords') + ' Your turn!</div>';
  else if (cur) h += '<div class="tn-now">Now: <b>' + esc(cur.name) + '</b>' + (next ? ' · next: ' + esc(next.name) : '') + '</div>';
  if (s.list.length) h += '<ol class="tn-list">' + s.list.map((o) => {
    const tools = !s.local ? '' :
      (o.held ? '<button type="button" class="btn sm tn-jump" data-tn="jump" data-id="' + esc(o.id) + '" title="Delayed or readied: act now, just before whoever is up">Jump in</button>'
        : (o.now ? '<button type="button" class="tn-x" data-tn="hold" data-id="' + esc(o.id) + '" title="Delay or ready: wait and jump in later">⏸</button>' : '')) +
      (!s.started ? '<button type="button" class="tn-x' + (o.unaware ? ' on' : '') + '" data-tn="aware" data-id="' + esc(o.id) + '" title="' + (o.unaware ? 'Unaware: skips the surprise round' : 'Mark unaware for a surprise round') + '">' + (o.unaware ? '◌' : '●') + '</button>' : '') +
      '<button type="button" class="tn-x" data-tn="down" data-id="' + esc(o.id) + '" title="' + (o.down ? 'Back in the fight' : 'Mark as down (skipped)') + '">' + (o.down ? '↺' : '✝') + '</button><button type="button" class="tn-x" data-tn="rm" data-id="' + esc(o.id) + '" title="Remove">×</button>';
    return '<li class="' + [o.now ? 'now' : '', o.me ? 'me' : '', o.down ? 'down' : '', o.held ? 'held' : ''].join(' ') + '"' + (o.now ? ' aria-current="true"' : '') + '><span class="tn-mark" aria-hidden="true">' + (o.now ? '▶' : o.held ? '⏸' : '') + '</span><span class="tn-n">' + esc(o.name) + (o.held ? ' <small>holding</small>' : '') + '</span>' +
      (s.local ? '<button type="button" class="tn-i tn-edit" data-tn="init" data-id="' + esc(o.id) + '" title="Change initiative">' + (o.init == null || o.init === '' ? '—' : esc(o.init)) + '</button>' : '<span class="tn-i">' + (o.init == null || o.init === '' ? '—' : esc(o.init)) + '</span>') + '<span class="tn-tools">' + tools + '</span></li>';
  }).join('') + '</ol>';
  else h += '<p class="gl-none">Roll your initiative, then add everyone else (or link Foundry and it fills in by itself).</p>';
  if (s.local) h += '<div class="chips tn-ctl"><button type="button" class="btn sm" data-tn="roll">' + icon('rolling-dices') + ' Roll my initiative</button><button type="button" class="btn sm" data-tn="add">+ Add</button>' +
    (s.list.length ? '<button type="button" class="btn sm' + (s.started ? '' : ' primary') + '" data-tn="next">' + (s.started ? 'Next turn' : (s.surprise ? 'Start surprise round' : 'Start turns')) + '</button>' +
      (!s.started ? '<label class="tn-sur"><input type="checkbox" data-tn="surprise"' + (s.surprise ? ' checked' : '') + '> Surprise round</label>' : '<button type="button" class="btn sm ghost" data-tn="undo" title="Undo the last change (Ctrl+Z)">↶ Undo</button>') +
      '<button type="button" class="btn sm ghost" data-tn="clear">Clear</button>' : '') + '</div>';
  return h + '</section>';
};

const edit = (fn) => App().edit((c) => { c.combat.order = Array.isArray(c.combat.order) ? c.combat.order : []; fn(c.combat, c); c.combat.order = sortOrder(c.combat.order); });

// "Goblin 14", "Goblin 14 +2" (initiative bonus breaks ties) or just "Goblin"
const parseRow = (l) => { const m = /^(.*?)[\s,:]+(-?\d+)(?:\s+([+-]\d+))?\s*$/.exec(l); return m ? { name: m[1].trim(), init: Number(m[2]), tb: m[3] ? Number(m[3]) : 0 } : { name: l, init: null, tb: 0 }; };
async function addMany() {
  return UI.modal({ title: 'Add to the turn order', icon: 'crossed-swords', cls: 'narrow',
    body: '<p class="hint" style="margin-top:0">One per line: a name and their initiative, and their initiative bonus if you know it (it breaks ties). Leave the number off to fill it in later.</p><textarea id="tnAdd" rows="6" style="width:100%" placeholder="Goblin 14 +1&#10;Mira 18&#10;Ogre"></textarea>',
    footer: '<button type="button" class="btn ghost" id="tnCancel">Cancel</button><span class="grow"></span><button type="button" class="btn primary" id="tnOk">Add</button>',
    onMount: (el) => {
      el.querySelector('#tnAdd').focus();
      el.querySelector('#tnCancel').onclick = () => UI.closeModal();
      el.querySelector('#tnOk').onclick = () => {
        const rows = el.querySelector('#tnAdd').value.split('\n').map((l) => l.trim()).filter(Boolean).map(parseRow).filter((r) => r.name);
        UI.closeModal();
        // joining mid-fight is fine: whoever is up keeps the turn, newcomers act when the order reaches them
        if (rows.length) edit((cb) => { for (const r of rows) cb.order.push({ id: uid(), name: r.name.slice(0, 60), init: r.init, tb: r.tb }); });
      };
    } });
}
async function editInit(id) {
  const ch = App().ch, o = ((ch.combat || {}).order || []).find((x) => x.id === id); if (!o) return;
  UI.modal({ title: 'Initiative for ' + o.name, icon: 'crossed-swords', cls: 'narrow',
    body: '<label class="hint">Initiative <input id="tnInit" type="number" value="' + esc(o.init == null ? '' : o.init) + '" style="width:90px"></label> <label class="hint">Bonus (breaks ties) <input id="tnTb" type="number" value="' + esc(num(o.tb)) + '" style="width:70px"></label>',
    footer: '<button type="button" class="btn ghost" id="tnCancel">Cancel</button><span class="grow"></span><button type="button" class="btn primary" id="tnOk">Save</button>',
    onMount: (el) => { el.querySelector('#tnInit').focus(); el.querySelector('#tnCancel').onclick = () => UI.closeModal();
      el.querySelector('#tnOk').onclick = () => { const v = el.querySelector('#tnInit').value, tb = el.querySelector('#tnTb').value; UI.closeModal();
        edit((cb) => { const x = cb.order.find((y) => y.id === id); if (x) { x.init = v === '' ? null : Number(v); x.tb = Number(tb) || 0; } }); }; } });
}

T.rollMine = () => {
  const A = App(), ch = A.ch, V = A.V; if (!ch) return;
  const mod = V.stats.init ? V.stats.init.value : 0;
  const setMine = (total) => edit((cb, c) => { const me = cb.order.find((o) => o.me); if (me) me.init = total; });
  const res = window.Dice ? window.Dice.check('Initiative', mod, { onAdv: (x) => setMine(x.total) }) : { total: 10 + mod };
  edit((cb, c) => { const me = cb.order.find((o) => o.me); if (me) { me.init = res.total; me.tb = mod; me.name = c.name; } else cb.order.push({ id: uid(), name: c.name, init: res.total, tb: mod, me: true }); });
};

// A turn landing on you is the start of your round: effects tick and your actions come back then (not when the
// list wraps), and you stop being flat-footed the first time you act.
const FF = 'sys_cond_flat-footed';
function landOn(c, o, ev) {
  c.combat.turnId = o.id;
  const hasMe = c.combat.order.some((x) => x.me);
  if (o.me) {
    if (c.combat.ffAuto) { const f = c.features.find((x) => x.id === FF); if (f && f.on) E.deactivate(c, FF, ev, 'acted'); c.combat.ffAuto = false; }
    if (c.combat.meRound == null) c.combat.meRound = num(c.combat.tRound);
    else if (num(c.combat.meRound) < num(c.combat.tRound)) { c.combat.round = Math.max(0, num(c.combat.tRound) - 1); E.nextRound(c, ev); c.combat.meRound = num(c.combat.tRound); }
    ev.push({ type: 'toast', text: 'Your turn!', kind: 'gold', icon: 'crossed-swords' });
  } else if (!hasMe && c.combat.meRound != null && num(c.combat.meRound) < num(c.combat.tRound)) { E.nextRound(c, ev); c.combat.meRound = num(c.combat.tRound); }
}

T.next = () => {
  const A = App(), ch = A.ch; if (!ch) return;
  if (foundryFight()) { UI.toast({ text: 'Foundry is running this fight', sub: 'Turns and rounds follow the GM’s combat tracker.', kind: 'warn' }); return; }
  const s = T.state(ch); if (!s.list.length) return;
  const list = ch.combat.order, curIdx = list.findIndex((o) => o.id === (s.started ? ch.combat.turnId : null));
  if (curIdx < 0) {
    const surprise = !!ch.combat.surprise, first = list.find((o) => canAct(o, surprise));
    if (!first) { UI.toast({ text: 'Nobody can act', sub: 'Everyone is down, holding' + (surprise ? ' or unaware' : '') + '.', kind: 'warn' }); return; }
    A.act(surprise ? 'Surprise round' : 'Turns start', (ev, c) => {
      E.startEncounter(c, ev);
      c.combat.tRound = surprise ? 0 : 1; c.combat.meRound = null; c.combat.ffAuto = false;
      // everyone is flat-footed until their first turn (uncanny dodge keeps the Dex bonus; the AC maths knows)
      const me = c.combat.order.find((o) => o.me), ff = c.features.find((x) => x.id === FF);
      if (me && ff && !ff.on && first.id !== me.id) { E.activate(c, FF, ev, { force: true, free: true }); c.combat.ffAuto = true; }
      landOn(c, c.combat.order.find((o) => o.id === first.id), ev);
    });
    return;
  }
  const nx = nextFrom(list, curIdx, num(ch.combat.tRound), !!ch.combat.surprise);
  if (!nx) { UI.toast({ text: 'Nobody else can act', sub: 'Everyone is down or holding. Jump someone in, or end the fight.', kind: 'warn' }); return; }
  A.act(nx.wraps ? 'Round ' + (num(ch.combat.tRound) + 1) : nx.o.name + '’s turn', (ev, c) => {
    if (nx.wraps) { c.combat.tRound = num(c.combat.tRound) + 1; ev.push({ type: 'toast', text: 'Round ' + c.combat.tRound, kind: 'info' }); }
    landOn(c, c.combat.order.find((o) => o.id === nx.o.id), ev);
  });
};
// Delay or ready: step out of the order now and jump back in later, just before whoever is up. Your initiative
// becomes that count from then on (SRD), which the tie bonus keeps in the right place.
T.hold = (id) => { const ch = App().ch; if (!ch || ch.combat.turnId !== id) return; App().edit((c) => { const o = c.combat.order.find((x) => x.id === id); if (o) o.held = true; }); T.next(); };
T.jump = (id) => {
  const ch = App().ch; if (!ch) return; const list = ch.combat.order || [], cur = list.find((o) => o.id === ch.combat.turnId), o = list.find((x) => x.id === id); if (!o || !o.held) return;
  App().act(o.name + ' jumps in', (ev, c) => {
    const x = c.combat.order.find((y) => y.id === id), cu = c.combat.order.find((y) => y.id === (cur && cur.id));
    x.held = false; if (cu) { x.init = cu.init; x.tb = num(cu.tb) + 0.5; }
    c.combat.order = sortOrder(c.combat.order);
    landOn(c, x, ev);
  });
};
// what the dock's Next Round, the N key and "end turn" do: one turn when turns are running, one round otherwise
T.advance = (label) => {
  const A = App(), ch = A.ch; if (!ch) return;
  if (foundryFight()) { UI.toast({ text: 'Foundry is running this fight', sub: 'Turns and rounds follow the GM’s combat tracker.', kind: 'warn' }); return; }
  if (T.state(ch).started) return T.next();
  A.act(label || 'Next round', (ev, c) => E.nextRound(c, ev));
};
// ending the fight ends the turns, and takes off the flat-footed the tracker put on
const endEnc = E.endEncounter;
E.endEncounter = (ch, events) => {
  if (ch.combat && ch.combat.ffAuto) { const f = ch.features.find((x) => x.id === FF); if (f && f.on) E.deactivate(ch, FF, events, 'fight over'); ch.combat.ffAuto = false; }
  if (ch.combat) { ch.combat.turnId = null; ch.combat.meRound = null; ch.combat.tRound = 0; if (Array.isArray(ch.combat.order)) for (const o of ch.combat.order) o.held = false; }
  return endEnc(ch, events);
};

/* ---------- share on Wi-Fi (main/lanshare.js) ---------- */
T.sharing = false;
let shareTimer = null, lastShared = '';
T.publicState = () => {
  const ch = App().ch; if (!ch) return null;
  const s = T.state(ch), cur = s.list.find((o) => o.now);
  return { title: (ch.name ? ch.name + '’s table' : 'Turn order'), round: s.started || (!s.local && s.list.length) ? (s.local && s.round === 0 ? 'Surprise round' : 'Round ' + Math.max(1, s.round)) : 'Not started',
    now: cur ? cur.name : '', list: s.list.map((o) => ({ name: o.name, init: o.init, now: o.now, down: o.down, held: o.held })) };
};
const pushShare = () => { if (!T.sharing) return; const st = T.publicState(), j = JSON.stringify(st); if (j !== lastShared) { lastShared = j; window.PG.lan.push(st); } };
async function shareDialog() {
  let info;
  try { info = T.sharing ? Object.assign(await window.PG.lan.info(), { qr: T.qrSvg }) : await window.PG.lan.start(); }
  catch (e) { UI.toast({ text: 'Couldn’t start sharing', sub: String(e && e.message || e), kind: 'bad' }); return; }
  if (!info || !info.on) return;
  T.sharing = true; T.qrSvg = info.qr; lastShared = ''; pushShare(); clearInterval(shareTimer); shareTimer = setInterval(pushShare, 1000);
  App().render();
  UI.modal({ title: 'Share the turn order on Wi-Fi', icon: 'crossed-swords', cls: 'narrow',
    body: '<p class="hint" style="margin-top:0">Players on the <b>same Wi-Fi</b> scan this, or type the link. They see the round, whose turn it is and the order. Nothing else, and they can’t change anything. Each picks their character to get a buzz on their turn.</p>' +
      '<div class="tn-qr">' + (info.qr || '') + '</div><p class="tn-url"><code>' + esc(info.url) + '</code></p>' +
      '<p class="hint">If Windows asks about the firewall, allow <b>private networks</b>. The link stops working when you stop sharing or close the app.</p>',
    footer: '<button type="button" class="btn ghost" id="tnCopy">Copy link</button><span class="grow"></span><button type="button" class="btn" id="tnStop">Stop sharing</button><button type="button" class="btn primary" id="tnDone">Done</button>',
    onMount: (el) => {
      el.querySelector('#tnDone').onclick = () => UI.closeModal();
      el.querySelector('#tnCopy').onclick = () => { try { navigator.clipboard.writeText(info.url); UI.toast({ text: 'Link copied', kind: 'info' }); } catch (e) { /* no clipboard */ } };
      el.querySelector('#tnStop').onclick = async () => { await T.stopShare(); UI.closeModal(); };
    } });
}
T.stopShare = async () => { clearInterval(shareTimer); shareTimer = null; T.sharing = false; T.qrSvg = ''; try { await window.PG.lan.stop(); } catch (e) { /* already stopped */ } App().render(); };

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
  const upNext = idx >= 0 ? s.list.slice(idx + 1).concat(s.list.slice(0, idx)).filter((x) => !x.down && !x.held).slice(0, 3) : [];
  const html = '<div class="tnt-top"><span>' + (s.local && s.started && s.round === 0 ? 'Surprise round' : 'Round ' + Math.max(1, s.round)) + '</span>' + (s.local ? '<button type="button" class="btn" data-tnt="next">Next turn</button>' : '') + '<button type="button" class="btn ghost" data-tnt="close">Close (Esc)</button></div>' +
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
    if (s.trained && !(num((d.skills[key] || {}).ranks) >= 1)) continue; // Tumble and the like need a full rank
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
    else if (a === 'share') shareDialog();
    else if (a === 'undo') App().undo();
    else if (a === 'init') editInit(t.dataset.id);
    else if (a === 'hold') T.hold(t.dataset.id);
    else if (a === 'jump') T.jump(t.dataset.id);
    else if (a === 'surprise') edit((cb) => { cb.surprise = !cb.surprise; });
    else if (a === 'aware') edit((cb) => { const o = cb.order.find((x) => x.id === t.dataset.id); if (o) o.unaware = !o.unaware; });
    else if (a === 'rm') {
      // removing whoever is up passes the turn on first, so the order carries on instead of starting over
      if (App().ch.combat.turnId === t.dataset.id && T.state(App().ch).started) T.next();
      edit((cb) => { cb.order = cb.order.filter((o) => o.id !== t.dataset.id); if (cb.turnId === t.dataset.id) cb.turnId = null; });
    }
    else if (a === 'down') edit((cb) => { const o = cb.order.find((x) => x.id === t.dataset.id); if (o) o.down = !o.down; });
    else if (a === 'clear') UI.confirm('Clear the turn order?', 'Everyone comes off the list. HP, effects and the round count stay as they are.', 'Clear').then((ok) => { if (ok) edit((cb) => { cb.order = []; cb.turnId = null; cb.meRound = null; }); });
    return;
  }
  const u = e.target.closest && e.target.closest('[data-us]');
  if (u) { e.preventDefault(); App().useFeature(u.dataset.us, u); return; }
  const k = e.target.closest && e.target.closest('[data-ck]');
  if (k) { e.preventDefault(); if (window.Sheet35 && window.Sheet35.rollStat) window.Sheet35.rollStat(k.dataset.ck); }
});
})();
