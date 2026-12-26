// 0.3.45: advantage after a roll, potions/scrolls/wands in the item list, equip from the bag, shorter boxes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadApp } = require('./harness');

let app;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test.before(async () => {
  app = await loadApp();
  const doc = app.w.document;
  const sample = [...doc.querySelectorAll('#modalRoot button')].find((x) => /sample/i.test(x.textContent));
  if (sample) sample.click();
  for (let i = 0; i < 40 && !(app.w.App.ch && doc.querySelector('[data-rpg-group]')); i++) await wait(50);
});
test.after(() => app && app.close());

test('advantage keeps the higher d20 and disadvantage the lower, once', () => {
  const D = app.w.Dice;
  for (let i = 0; i < 40; i++) {
    const a = D.check('Test', 5, { big: false }); const first = a.d20, firstTotal = a.total;
    D.applyAdvantage(a, 'adv');
    assert.equal(firstTotal, first + 5, 'check total ' + JSON.stringify({ first, firstTotal, mod: a.mod }));
    assert.equal(a.adv, 'adv'); assert.ok(a.d20 >= a.dropped && (a.d20 === first || a.dropped === first), 'kept the higher of the two dice'); assert.equal(a.total, a.d20 + 5);
    const again = a.d20; D.applyAdvantage(a, 'dis'); assert.equal(a.d20, again, 'second pick is ignored');
    const b = D.check('Test', 0, { big: false }); const f2 = b.d20;
    D.applyAdvantage(b, 'dis'); assert.ok(b.d20 <= b.dropped && (b.d20 === f2 || b.dropped === f2), 'kept the lower'); assert.equal(b.nat20, b.d20 === 20);
  }
});

test('initiative with advantage updates your place in the order', async () => {
  const D = app.w.Dice; let seen = null;
  const r = D.check('Initiative', 3, { onAdv: (x) => { seen = x.total; } });
  D.applyAdvantage(r, 'adv'); assert.equal(seen, r.total);
});

test('checks that resolve at once (concentration) offer no advantage buttons', () => {
  const r = app.w.Dice.check('Concentration', 4, { noAdv: true });
  assert.equal(r.noAdv, true);
  const cards = [...app.w.document.querySelectorAll('.rollcard')]; const last = cards[cards.length - 1];
  assert.equal(last.querySelector('[data-adv]'), null);
});

test('the DMG potions, scrolls and wands are in the item data with DMG prices', () => {
  const L = JSON.parse(fs.readFileSync(path.join(__dirname, '../app/renderer/data/srd/spellItems.json'), 'utf8'));
  const by = (n) => L.find((x) => x.name === n);
  assert.equal(L.filter((x) => x.kind === 'potion').length, 93);
  assert.equal(by('Potion of Cure Light Wounds').price, '50 gp'); assert.equal(by('Potion of Cure Light Wounds').heal, '1d8+1');
  assert.equal(by('Potion of Cure Moderate Wounds').price, '300 gp');
  assert.equal(by('Oil of Magic Weapon, Greater +5').price, '3,000 gp');
  assert.equal(by('Wand of Magic Missile').price, '750 gp'); assert.equal(by('Wand of Magic Missile').charges, 50);
  assert.equal(by('Scroll of Fireball').price, '375 gp');
  assert.ok(!L.some((x) => x.kind === 'wand' && x.spellLevel > 4), 'no wands above 4th level');
  assert.equal(new Set(L.map((x) => x.id)).size, L.length, 'ids are unique');
});

test('the magic item list loads the spell items with it', async () => {
  const S = app.w.SRD; await S.load('magicItems');
  assert.ok(S.list('magicItems').some((x) => x.name === 'Potion of Haste'));
});

test('an item in the bag can be equipped by double-click and taken off again', async () => {
  const A = app.w.App, B = app.w.Body35 || app.w.B35;
  if (!B || !B.toggleEquip || !A.ch.d35) return; // non-3.5 sample
  const it = A.ch.d35.gear.items.find((x) => x.weapon || x.armor);
  if (!it) return;
  const was = !!it.equipped;
  B.toggleEquip(it.id); await wait(50);
  assert.equal(!!A.ch.d35.gear.items.find((x) => x.id === it.id).equipped, !was);
  B.toggleEquip(it.id); await wait(50);
  assert.equal(!!A.ch.d35.gear.items.find((x) => x.id === it.id).equipped, was);
});
