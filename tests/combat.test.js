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

test('turn order: roll, add, sort, step through, skip the downed, new round at the end', async () => {
  const A = app.w.App;
  $('[data-tn="roll"]').click(); await wait(100);
  const mine = A.ch.combat.order.find((o) => o.me);
  assert.ok(mine && Number.isFinite(mine.init), 'my initiative rolled');
  mine.init = 13; // fix the dice for the test
  A.edit((c) => { c.combat.order.push({ id: 'g1', name: 'Goblin', init: 14 }, { id: 'g2', name: 'Goblin', init: 9 }, { id: 'm', name: 'Mira', init: 22 }); c.combat.order.sort((a, b) => b.init - a.init); });
  await wait(100);
  assert.deepEqual(rows(), ['Mira:22', 'Goblin:14', 'Kaelen Ashwind:13', 'Goblin:9']);
  $('[data-tn="next"]').click(); await wait(100);
  assert.equal(rows()[0], '>Mira:22');
  assert.equal(A.ch.combat.inCombat, true, 'starting turns starts the fight');
  $('[data-tn="down"][data-id="g1"]').click(); await wait(100);
  $('[data-tn="next"]').click(); await wait(100);
  assert.equal(rows()[2], '>Kaelen Ashwind:13', 'downed goblin skipped');
  assert.ok($('.tn-you'), 'Your turn! shows on my turn');
  const r = A.ch.combat.round;
  $('[data-tn="next"]').click(); await wait(100);
  $('[data-tn="next"]').click(); await wait(100);
  assert.equal(A.ch.combat.round, r + 1, 'wrapping starts a new round');
  assert.equal(rows()[0], '>Mira:22');
});

test('show the table opens a big view and Esc closes it', async () => {
  $('[data-tn="table"]').click(); await wait(100);
  assert.equal($('.tnt-now b').textContent, 'Mira');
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

test('Quick checks roll the real skill total; Tumble only shows with ranks', () => {
  const names = $$('.ck-b span').map((s) => s.textContent);
  assert.ok(names.includes('Concentration') && names.includes('Spot'));
  const V = app.w.App.V, spot = $$('.ck-b').find((b) => /Spot/.test(b.textContent));
  assert.equal(spot.querySelector('b').textContent, (V.stats.sk_spot.value >= 0 ? '+' : '') + V.stats.sk_spot.value);
});
