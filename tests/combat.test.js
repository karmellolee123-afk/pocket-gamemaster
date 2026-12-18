// Combat screen (0.3.39): turn order / initiative tracker, Foundry's live order, daily uses, quick checks,
// and Stunning Fist uses for monks.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

let app;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test.before(async () => {
  app = await loadApp();
  const doc = app.w.document;
  const sample = [...doc.querySelectorAll('#modalRoot button')].find((x) => /sample/i.test(x.textContent));
  if (sample) sample.click();
  for (let i = 0; i < 40 && !(app.w.App.ch && doc.querySelector('.gl-turns')); i++) await wait(50);
});
test.after(() => app && app.close());
const $ = (s) => app.w.document.querySelector(s);
const $$ = (s) => [...app.w.document.querySelectorAll(s)];
const rows = () => $$('.tn-list li').map((li) => (li.classList.contains('now') ? '>' : '') + li.querySelector('.tn-n').textContent + ':' + li.querySelector('.tn-i').textContent);

const fresh = async (rowsIn, opts = {}) => {
  const A = app.w.App;
  A.act('end', (ev, c) => { if (c.combat.inCombat) app.w.Engine.endEncounter(c, ev); });
  A.edit((c) => { c.combat.order = rowsIn.map((r) => Object.assign({}, r)); c.combat.turnId = null; c.combat.surprise = !!opts.surprise; const ff = c.features.find((f) => f.id === 'sys_cond_flat-footed'); if (ff) ff.on = false; });
  await wait(80);
};
const next = async () => { $('[data-tn="next"]').click(); await wait(80); };
const ME = { id: 'me', name: 'Kaelen Ashwind', init: 13, tb: 8, me: true };

test('turn order: roll, sort, step through, skip the downed, your own round turns over on your turn', async () => {
  const A = app.w.App;
  $('[data-tn="roll"]').click(); await wait(100);
  const mine = A.ch.combat.order.find((o) => o.me);
  assert.ok(mine && Number.isFinite(mine.init), 'my initiative rolled');
  await fresh([{ id: 'm', name: 'Mira', init: 22 }, { id: 'g1', name: 'Goblin', init: 14 }, ME, { id: 'g2', name: 'Goblin', init: 9 }]);
  assert.deepEqual(rows(), ['Mira:22', 'Goblin:14', 'Kaelen Ashwind:13', 'Goblin:9']);
  await next();
  assert.equal(rows()[0], '>Mira:22');
  assert.equal(A.ch.combat.inCombat, true, 'starting turns starts the fight');
  assert.equal(A.ch.features.find((f) => f.id === 'sys_cond_flat-footed').on, true, 'flat-footed until your first turn');
  $('[data-tn="down"][data-id="g1"]').click(); await wait(80);
  await next();
  assert.equal(rows()[2], '>Kaelen Ashwind:13', 'downed goblin skipped');
  assert.ok($('.tn-you'), 'Your turn! shows on my turn');
  assert.equal(A.ch.features.find((f) => f.id === 'sys_cond_flat-footed').on, false, 'acting ends flat-footed');
  assert.equal(A.ch.combat.round, 1, 'first turn: still round 1 for you');
  await next(); await next();
  assert.equal(rows()[0], '>Mira:22');
  assert.match($('.tn-head b').textContent, /Round 2/);
  assert.equal(A.ch.combat.round, 1, 'your effects haven\'t ticked yet: your turn hasn\'t come round');
  await next();
  assert.equal(A.ch.combat.round, 2, 'they tick when your turn comes');
});

test('N / Next Round / "end turn" move one turn while turns run, not a whole round', async () => {
  const A = app.w.App;
  await fresh([{ id: 'a', name: 'A', init: 20 }, { id: 'b', name: 'B', init: 10 }, ME]);
  await next();
  A.nextRound(); await wait(80);
  assert.equal(rows()[1], '>B:10');
  assert.match($('#dock [data-a="next"]').textContent, /Next Turn/);
});

test('removing whoever is up passes the turn on; ending the fight ends the turns', async () => {
  const A = app.w.App;
  await fresh([{ id: 'a', name: 'A', init: 20 }, { id: 'b', name: 'B', init: 10 }, { id: 'c', name: 'C', init: 5 }]);
  await next(); await next();
  $('[data-tn="rm"][data-id="b"]').click(); await wait(120);
  assert.deepEqual(rows(), ['A:20', '>C:5']);
  A.act('End fight', (ev, c) => app.w.Engine.endEncounter(c, ev)); await wait(80);
  assert.ok(!rows().some((r) => r.startsWith('>')), 'no turn after the fight ends');
  assert.match($('[data-tn="next"]').textContent, /Start turns/);
});

test('nobody able to act: Next turn stops instead of spinning rounds', async () => {
  const A = app.w.App;
  await fresh([{ id: 'a', name: 'A', init: 20 }, { id: 'b', name: 'B', init: 10 }]);
  await next();
  $('[data-tn="down"][data-id="b"]').click(); await wait(60);
  $('[data-tn="down"][data-id="a"]').click(); await wait(60);
  const r = A.ch.combat.tRound;
  await next(); await next();
  assert.equal(A.ch.combat.tRound, r);
});

test('ties go to the higher initiative bonus', async () => {
  await fresh([{ id: 'a', name: 'Slow', init: 15, tb: 1 }, { id: 'b', name: 'Quick', init: 15, tb: 4 }]);
  app.w.App.edit((c) => { c.combat.order = c.combat.order.slice(); }); await wait(60);
  $('[data-tn="init"][data-id="a"]') && 0;
  // any edit re-sorts
  $('[data-tn="down"][data-id="a"]').click(); await wait(60); $('[data-tn="down"][data-id="a"]').click(); await wait(60);
  assert.deepEqual(rows(), ['Quick:15', 'Slow:15']);
});

test('delay / ready: hold, then jump in just before whoever is up and keep that place', async () => {
  await fresh([{ id: 'a', name: 'A', init: 20 }, ME, { id: 'c', name: 'C', init: 5 }]);
  await next(); await next(); // my turn
  $('[data-tn="hold"][data-id="me"]').click(); await wait(100);
  assert.equal(rows()[2], '>C:5');
  $('[data-tn="jump"][data-id="me"]').click(); await wait(100);
  assert.deepEqual(rows(), ['A:20', '>Kaelen Ashwind:5', 'C:5']);
  await next();
  assert.equal(rows()[2], '>C:5', 'C still gets its turn');
});

test('surprise round: the unaware are skipped until round 1', async () => {
  await fresh([{ id: 'b', name: 'Guard', init: 18, unaware: true }, { id: 'a', name: 'Ambusher', init: 8 }], { surprise: true });
  await next();
  assert.match($('.tn-head b').textContent, /Surprise round/);
  assert.equal(rows()[1], '>Ambusher:8');
  await next();
  assert.match($('.tn-head b').textContent, /Round 1/);
  assert.equal(rows()[0], '>Guard:18');
});

test('show the table opens a big view and Esc closes it', async () => {
  $('[data-tn="table"]').click(); await wait(100);
  assert.equal($('.tnt-now b').textContent, $('.tn-list li.now .tn-n').textContent);
  app.w.document.dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(50);
  assert.equal($('#tnTable'), null);
});

test('with Foundry linked, everyone sees Foundry\'s order, and the right one of two same-named monsters is current', async () => {
  const F = app.w.Foundry; const keep = { connected: F.connected, combat: F.combat };
  F.connected = true;
  F.combat = { type: 'combat', active: true, started: true, round: 3, current: 'Goblin', mine: false, order: [{ name: 'Kaelen Ashwind', init: 21, mine: true }, { name: 'Goblin', init: 14 }, { name: 'Goblin', init: 14, now: true }] };
  app.w.App.render(); await wait(100);
  assert.deepEqual(rows(), ['Kaelen Ashwind:21', 'Goblin:14', '>Goblin:14']);
  assert.match($('.tn-head').textContent, /Round 3/);
  assert.equal($('[data-tn="next"]'), null, 'players can\'t advance Foundry\'s turn');
  F.combat.mine = true; F.combat.order.forEach((o) => { o.now = !!o.mine; }); app.w.App.render(); await wait(100);
  assert.ok($('.tn-you'));
  // joining a fight in round 5 keeps round 5
  const A = app.w.App; A.act('end', (ev, c) => { if (c.combat.inCombat) app.w.Engine.endEncounter(c, ev); }); await wait(50);
  app.w.Foundry.handle && 0;
  Object.assign(F, keep); app.w.App.render();
});

test('Daily uses: a level 8 monk has 8 Stunning Fists, and clicking one uses it', async () => {
  const b = $$('.us-f').find((x) => /Stunning Fist/.test(x.textContent));
  assert.ok(b, 'Stunning Fist listed');
  assert.match(b.textContent, /8\/8/);
  b.click(); await wait(150);
  const after = $$('.us-f').find((x) => /Stunning Fist/.test(x.textContent));
  assert.match(after.textContent, /7\/8/);
});

test('Stunning Fist for a non-monk is 1 per 4 levels', async () => {
  const { D35: D, SRD, FX35, Engine } = app.w; await SRD.load('classes'); await SRD.load('feats');
  const ch = D.newCharacter('F'); ch.d35.classes.push(D.classFromSRD(SRD.get('classes', 'fighter'), 8)); ch.features.push(FX35.featFeature(SRD.get('feats', 'stunning-fist'), '')); D.sync(ch);
  const V = Engine.compute(ch), f = ch.features.find((x) => x.origin && x.origin.id === 'stunning-fist');
  assert.equal(Engine.usesMax(V, f), 2);
});

test('Quick checks roll the real skill total; Tumble needs a full rank', async () => {
  const A = app.w.App, keepR = A.ch.d35.skills.tumble && A.ch.d35.skills.tumble.ranks;
  A.edit((c) => { c.d35.skills.tumble = Object.assign({}, c.d35.skills.tumble, { ranks: 0.5 }); }); await wait(80);
  assert.ok(!$$('.ck-b span').some((x) => x.textContent === 'Tumble'), 'half a rank is not enough');
  A.edit((c) => { c.d35.skills.tumble.ranks = keepR; }); await wait(80);
  const names = $$('.ck-b span').map((s) => s.textContent);
  assert.ok(names.includes('Concentration') && names.includes('Spot'));
  const V = app.w.App.V, spot = $$('.ck-b').find((b) => /Spot/.test(b.textContent));
  assert.equal(spot.querySelector('b').textContent, (V.stats.sk_spot.value >= 0 ? '+' : '') + V.stats.sk_spot.value);
});

test('Foundry: joining a fight in round 5 stays round 5, and your effects tick once per turn of yours', async () => {
  const A = app.w.App, F = app.w.Foundry, keep = { connected: F.connected, combat: F.combat, can: F.canSync34, status: F.status };
  A.act('end', (ev, c) => { if (c.combat.inCombat) app.w.Engine.endEncounter(c, ev); }); await wait(60);
  F.canSync34 = () => true; F.status = Object.assign({}, F.status, { isGM: false }); F.connected = true;
  const msg = (round, mine) => ({ type: 'combat', active: true, started: true, round, mine, order: [{ name: 'Kaelen Ashwind', init: 20, mine: true, now: mine }, { name: 'Ogre', init: 5, now: !mine }] });
  F._handle(msg(5, false)); await wait(80);
  assert.equal(A.ch.combat.inCombat, true);
  assert.equal(A.ch.combat.round, 5);
  F._handle(msg(5, true)); await wait(80);
  assert.equal(A.ch.combat.round, 5, 'first turn of yours: no tick');
  F._handle(msg(8, true)); await wait(80);
  assert.equal(A.ch.combat.round, 8, 'next turn of yours, three rounds later');
  app.w.Turns35.advance(); await wait(60);
  assert.equal(A.ch.combat.round, 8, 'the app can\'t advance a Foundry fight');
  F._handle({ type: 'combat', active: false, ended: true }); await wait(80);
  assert.equal(A.ch.combat.inCombat, false);
  Object.assign(F, { connected: keep.connected, combat: keep.combat, canSync34: keep.can, status: keep.status }); A.render();
});

test('Share on Wi-Fi: shows the QR and link, pushes only the turn order, Stop ends it', async () => {
  const PG = app.w.PG, pushed = []; let stopped = false;
  PG.lan = { start: async () => ({ on: true, url: 'http://192.168.1.5:47350/?t=abc', qr: '<svg id="q"></svg>' }), info: async () => ({ on: true, url: 'http://192.168.1.5:47350/?t=abc' }), push: async (s) => { pushed.push(s); return 1; }, stop: async () => { stopped = true; return { on: false }; } };
  app.w.App.render(); await wait(60);
  $('[data-tn="share"]').click(); await wait(150);
  assert.ok($('#modalRoot svg#q'), 'QR shown');
  assert.match($('#modalRoot .tn-url').textContent, /192\.168\.1\.5/);
  assert.ok(pushed.length >= 1);
  assert.deepEqual(Object.keys(pushed[0]).sort(), ['list', 'now', 'round', 'title']);
  $('#tnStop').click(); await wait(100);
  assert.equal(stopped, true);
  assert.equal(app.w.Turns35.sharing, false);
  delete PG.lan;
});
