// 0.3.46 batch 2: DM checks (group + secret), quests, people, loot pile, inspiration, junk, aid another, shortcuts.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

let app, sent;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test.before(async () => {
  app = await loadApp();
  const doc = app.w.document;
  const sample = [...doc.querySelectorAll('#modalRoot button')].find((x) => /sample/i.test(x.textContent));
  if (sample) sample.click();
  for (let i = 0; i < 60 && !(app.w.App.ch && doc.querySelector('[data-rpg-group]')); i++) await wait(50);
  sent = []; app.w.Foundry.send = async (m) => { sent.push(m); return true; };
  app.w.UI.confirm = async () => true;
});
test.after(() => app && app.close());

test('a secret check from the DM rolls quietly and reports to the DM only', async () => {
  sent.length = 0;
  app.w.Table35.onGrant({ check: { id: 'c1', stat: 'Will', label: 'Will', secret: true } }, 'DM');
  await wait(30);
  const r = sent.find((m) => m.type === 'to-gm-result');
  assert.ok(r, 'reported'); assert.equal(r.payload.kind, 'secret-result'); assert.ok(Number.isFinite(r.payload.total));
});

test('a group check rolls on the player sheet and sends the total', async () => {
  sent.length = 0;
  await app.w.Table35.onCheck({ id: 'c2', stat: 'Spot', label: 'Spot', secret: false, dc: 15 });
  await wait(6200);
  const r = sent.find((m) => m.type === 'to-gm-result' && m.payload.kind === 'check-result');
  assert.ok(r, 'reported'); assert.equal(r.payload.id, 'c2');
});

test('the DM sees group results in one list', () => {
  const T = app.w.Table35;
  T.onResult({ id: 'c9', label: 'Spot', char: 'A', d20: 10, mod: 3, total: 13 });
  T.onResult({ id: 'c9', label: 'Spot', char: 'B', d20: 5, mod: 2, total: 7 });
  T.onResult({ id: 'c9', label: 'Spot', char: 'A', d20: 12, mod: 3, total: 15 }); // a re-roll replaces, not duplicates
  assert.equal(T.results.rows.length, 2);
  assert.match(T.dmCard(), /Spot/);
});

test('a quest from the DM lands in the Journal and the Quests page shows it', async () => {
  const A = app.w.App;
  app.w.Table35.onGrant({ quest: { id: 'dq1', title: 'Find the Door in the Ice', steps: ['Reach the glacier', 'Open the door'] } }, 'DM');
  await wait(20);
  assert.equal(A.ch.quests[0].title, 'Find the Door in the Ice'); assert.equal(A.ch.quests[0].steps.length, 2);
  app.w.RPGNav.go('quests'); await wait(80);
  assert.match(app.w.document.getElementById('board').textContent, /Reach the glacier/);
  app.w.RPGNav.go('people'); await wait(80);
  assert.match(app.w.document.getElementById('board').textContent, /People/);
});

test('inspiration from the DM adds up and the top bar shows it', async () => {
  const A = app.w.App; const before = Number(A.ch.inspiration) || 0;
  app.w.Table35.onGrant({ inspiration: 2 }, 'DM'); await wait(30);
  assert.equal(A.ch.inspiration, before + 2);
});

test('a loot pile opens with claim buttons, and a claim goes to the DM', async () => {
  sent.length = 0;
  app.w.Table35.onGrant({ lootPile: { id: 'p1', title: 'Goblin cave', items: [{ key: 'k1', name: 'Rope', qty: 1 }, { key: 'k2', name: 'Dagger', qty: 1, claimedBy: 'Neil' }] } }, 'DM');
  await wait(50);
  const btn = app.w.document.querySelector('[data-lp="k1"]'); assert.ok(btn, 'claim button');
  assert.equal(app.w.document.querySelector('[data-lp="k2"]'), null, 'taken items cannot be claimed');
  btn.click(); await wait(20);
  assert.ok(sent.some((m) => m.type === 'loot-claim' && m.payload.key === 'k1'));
  app.w.UI.closeModal();
});

test('junk sells for half price', async () => {
  const A = app.w.App, d = A.ch.d35;
  A.act('t', () => { d.gear.items.push({ id: 'jk1', name: 'Broken lute', cost: '10 gp', qty: 1, junk: true }); });
  const gp = Number(d.gear.coins.gp) || 0;
  const b = app.w.document.createElement('button'); b.dataset.ux = 'sell-junk'; app.w.document.body.appendChild(b); b.click(); await wait(50); b.remove();
  assert.equal(Number(A.ch.d35.gear.coins.gp), gp + 5);
  assert.ok(!A.ch.d35.gear.items.some((i) => i.id === 'jk1'));
});

test('junk with no price of its own uses the SRD price and shows coins', async () => {
  const A = app.w.App, d = A.ch.d35;
  await app.w.SRD.load('goods');
  A.act('t', () => { d.gear.items.push({ id: 'jk2', name: 'Waterskin', qty: 1, junk: true }); });
  assert.match(app.w.UX35.junkButton(A.ch), /5 sp/);
  A.act('t', () => { d.gear.items.push({ id: 'jk3', name: 'Mystery rock', qty: 1, junk: true }); });
  assert.match(app.w.UX35.junkButton(A.ch), /1 unpriced/);
  A.act('t', () => { d.gear.items = d.gear.items.filter((i) => !/^jk/.test(i.id)); });
});

test('aid another adds +2 to the next check, once', async () => {
  const A = app.w.App;
  await app.w.UX35.peerExtra({ fromName: 'Neil', payload: { aid: { on: 'check' } } });
  const r = app.w.Dice.check('Test', 3, {});
  assert.equal(r.mod, 5); assert.ok(r.rows.some((x) => /Aid another/.test(x[0])));
  const r2 = app.w.Dice.check('Test', 3, {}); assert.equal(r2.mod, 3);
  assert.equal((A.ch.pendingAid || []).filter((x) => x.on === 'check').length, 0);
});

test('a shared buff lands on the sheet, switched on', async () => {
  const A = app.w.App;
  await app.w.UX35.peerExtra({ fromName: 'Neil', payload: { buff: { name: 'Bless (shared)', mode: 'toggle', left: 10, mods: [] } } });
  const f = A.ch.features.find((x) => x.name === 'Bless (shared)'); assert.ok(f && f.on);
});

test('BG3 keys go to pages: I opens the bag, L the quest log', async () => {
  const kd = (k) => app.w.document.dispatchEvent(new app.w.KeyboardEvent('keydown', { key: k, bubbles: true }));
  kd('i'); await wait(50); assert.equal(app.w.RPGNav.route(), 'body:bag');
  kd('l'); await wait(50); assert.equal(app.w.RPGNav.route(), 'quests');
});
