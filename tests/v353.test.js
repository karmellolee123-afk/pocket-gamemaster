// 0.3.53: add and spend coins without maths; the DM gives any coin; rolled durations (1d4+1 rounds).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

let app, A, w;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test.before(async () => {
  app = await loadApp(); w = app.w;
  const doc = w.document;
  const sample = [...doc.querySelectorAll('#modalRoot button')].find((x) => /sample/i.test(x.textContent));
  if (sample) sample.click();
  for (let i = 0; i < 60 && !(w.App.ch && doc.querySelector('#dock')); i++) await wait(50);
  A = w.App; w.UI.confirm = async () => true; if (!w.CSS) w.CSS = { escape: (x) => String(x) };
});
test.after(() => app && app.close());

test('spending more of a coin than you have breaks a bigger coin and gives change', () => {
  const U = w.UX35;
  let c = { pp: 1, gp: 2, sp: 30, cp: 0 }; assert.equal(U.spendCoins(c, { gp: 5 }), true); assert.deepEqual({ ...c }, { pp: 0, gp: 7, sp: 30, cp: 0 });
  c = { pp: 2, gp: 0, sp: 0, cp: 0 }; U.spendCoins(c, { cp: 7 }); assert.deepEqual({ ...c }, { pp: 1, gp: 9, sp: 9, cp: 3 });
  c = { pp: 0, gp: 0, sp: 3, cp: 0 }; assert.equal(U.spendCoins(c, { gp: 5 }), false); assert.deepEqual({ ...c }, { pp: 0, gp: 0, sp: 3, cp: 0 }, 'unchanged when you can’t afford it');
});

test('the + button and typing +200 / -50 in a coin box add and spend; undo puts it back', async () => {
  w.RPGNav.go('body:bag'); await wait(80);
  const doc = w.document, gp0 = Number(A.ch.d35.gear.coins.gp) || 0;
  const box = doc.querySelector('input[data-coin="gp"]'); assert.ok(box); assert.ok(doc.querySelector('[data-coin-add="gp"]')); assert.ok(doc.querySelector('[data-coins-add]'));
  box.value = '+200'; box.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(20);
  assert.equal(Number(A.ch.d35.gear.coins.gp), gp0 + 200);
  const box2 = doc.querySelector('input[data-coin="gp"]'); box2.value = '-50'; box2.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(20);
  assert.equal(Number(A.ch.d35.gear.coins.gp), gp0 + 150);
  w.UI.prompt = async () => '2 pp 10 sp'; doc.querySelector('[data-coins-add]').click(); await wait(30);
  assert.equal(Number(A.ch.d35.gear.coins.pp) >= 2, true);
  w.UI.prompt = async () => '30'; doc.querySelector('[data-coin-add="gp"]').click(); await wait(30);
  assert.equal(Number(A.ch.d35.gear.coins.gp), gp0 + 180);
  A.undo(); await wait(10); assert.equal(Number(A.ch.d35.gear.coins.gp), gp0 + 150);
});

test('a rolled duration (1d4+1) rolls when the ability starts', () => {
  const E = w.Engine;
  assert.equal(E.durDice('1d4+1').avg, 3); assert.equal(E.durDice('@level'), null);
  A.edit((c) => { c.features.push(Object.assign(E.blankFeature({ name: 'Test Extension', mode: 'toggle' }), { id: 'f_ext_t', dur: { v: '1d4+1', u: 'rounds' } })); });
  for (let i = 0; i < 20; i++) {
    A.act('on', (ev, c) => E.activate(c, 'f_ext_t', ev, {}));
    const f = A.ch.features.find((x) => x.id === 'f_ext_t'); assert.ok(f.left >= 2 && f.left <= 5, 'got ' + f.left);
    A.act('off', (ev, c) => E.deactivate(c, 'f_ext_t', ev, 'ended'));
  }
  A.edit((c) => { c.features = c.features.filter((x) => x.id !== 'f_ext_t'); });
});
