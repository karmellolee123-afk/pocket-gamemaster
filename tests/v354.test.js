// 0.3.54: games of chance at the Campfire and a DM casino table.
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
  try { w.localStorage.removeItem('pgm-casino-table'); } catch (e) { /* */ }
});
test.after(() => app && app.close());

test('the rules of each game pay what they say', () => {
  const C = w.Casino35;
  const h = (...ks) => ks.map((k) => ({ k, s: '♠' }));
  assert.equal(C.handValue(h('A', 'K')), 21); assert.equal(C.handValue(h('A', 'A', '9')), 21); assert.equal(C.handValue(h('K', 'Q', '5')), 25);
  assert.equal(C.bjResult(h('A', 'K'), h('9', '7'), true), 2.5, 'natural pays 3:2');
  assert.equal(C.bjResult(h('10', '9'), h('10', '8'), false), 2); assert.equal(C.bjResult(h('10', '8'), h('10', '8'), false), 1); assert.equal(C.bjResult(h('10', '8', '5'), h('10', '7'), false), 0);
  assert.equal(C.ouResult('seven', 7), 5); assert.equal(C.ouResult('under', 6), 2); assert.equal(C.ouResult('over', 7), 0);
  assert.equal(C.wheelResult('red', 1), 2); assert.equal(C.wheelResult('black', 1), 0); assert.equal(C.wheelResult('17', 17), 36); assert.equal(C.wheelResult('even', 0), 0); assert.equal(C.wheelResult('d3', 30), 3);
  assert.ok(C.bidOk({ q: 2, f: 3 }, { q: 2, f: 2 })); assert.ok(!C.bidOk({ q: 2, f: 2 }, { q: 2, f: 3 }));
  for (let i = 0; i < 50; i++) { const d = C.liarDealer([1, 2, 3, 4, 5], { q: 9, f: 6 }); assert.ok(d.call, 'calls an impossible-looking bid'); }
});

test('bets come out of the purse and winnings go back in; the DM gets the result', async () => {
  const C = w.Casino35, sent = [];
  const F = w.Foundry; F.connected = true; F.send = async (m) => { sent.push(m); return 1; };
  const before = C.purseCp(A.ch);
  const bet = C.bet('ou', 10); assert.equal(bet, 1000); assert.equal(C.purseCp(A.ch), before - 1000);
  const net = C.settle('ou', bet, 2, 'test'); assert.equal(net, 1000); assert.equal(C.purseCp(A.ch), before + 1000);
  assert.equal(sent.at(-1).payload.kind, 'casino-result'); assert.equal(sent.at(-1).payload.net, 1000);
  assert.equal(C.bet('ou', 1e6), 0, 'over the max or the purse');
  F.connected = false;
});

test('the DM table changes the limits, the games and the house, and can close the games', () => {
  const C = w.Casino35;
  C.onTable({ open: true, name: 'Gilded', min: 2, max: 20, edge: 'stingy', games: ['bj', 'wheel'], solo: false });
  assert.equal(C.bet('ou', 5), 0, 'game not at this table'); assert.equal(C.bet('bj', 1), 0, 'under the minimum');
  const b = C.bet('wheel', 10); assert.equal(b, 1000);
  assert.equal(C.settle('wheel', b, 2, 'x'), 750, 'stingy house pays ×0.75 on winnings');
  C.onTable({ open: false, name: 'Gilded', min: 2, max: 20, edge: 'standard', games: ['bj'], solo: false });
  assert.equal(C.canPlay(), false); assert.equal(C.bet('bj', 5), 0);
  w.localStorage.removeItem('pgm-casino-table');
});

test('Campfire has Games of chance; the DM has a Casino page that logs results', async () => {
  w.RPGNav.go('adventure'); await wait(60);
  const doc = w.document; assert.ok(doc.querySelector('[data-casino]'));
  doc.querySelector('[data-casino]').click(); await wait(30);
  assert.ok(doc.querySelector('[data-cas-go="bj"]')); doc.querySelector('[data-cas-go="bj"]').click(); await wait(10);
  w.Casino35.act('bj-deal'); assert.ok(doc.querySelector('.cas-card'));
  w.UI.closeModal();
  w.Casino35.onResult({ game: 'bj', bet: 500, net: 500, what: 'x' }, 'Yuki');
  A.settings.dm = true; w.Foundry.dmAllowed = () => true; w.RPGNav.go('dm:casino'); await wait(60);
  assert.ok(doc.getElementById('casDmName')); assert.match(doc.body.textContent, /Yuki/);
});
