// 0.3.48 waves 2 and 3: give bar, notable, settings search, colour-blind, recap, bulk edit,
// identify, shop, party skills, flanking, ping, item history, spell tips, inspiration label.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

let app, A;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test.before(async () => {
  app = await loadApp();
  const doc = app.w.document;
  const sample = [...doc.querySelectorAll('#modalRoot button')].find((x) => /sample/i.test(x.textContent));
  if (sample) sample.click();
  for (let i = 0; i < 60 && !(app.w.App.ch && doc.querySelector('[data-rpg-group]')); i++) await wait(50);
  A = app.w.App; app.w.UI.confirm = async () => true; app.w.UI.render(); await wait(20);
});
test.after(() => app && app.close());

test('inspiration chip says Inspiration', async () => {
  app.w.UI.render(); await wait(20);
  const c = app.w.document.getElementById('inspChip'); assert.ok(c); assert.match(c.textContent, /Inspiration/);
});

test('notable features box lists starred abilities', async () => {
  const f = A.ch.features.find((x) => x.kind !== 'condition' && !/^sys_/.test(x.id)) || A.ch.features[0];
  A.edit(() => { f.notable = true; });
  const html = app.w.Wave2.notable(A.ch); assert.match(html, /What makes/); assert.match(html, new RegExp(f.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  app.w.RPGNav.go('sheet:feats'); await wait(80);
  assert.ok(app.w.document.querySelector('.notable35'), 'on the Feats page');
  A.edit(() => { f.notable = false; });
});

test('settings search finds settings across categories', () => {
  const hits = app.w.Wave2.searchSettings('sound');
  assert.ok(Array.isArray(hits));
});

test('colour-blind mode toggles a body class and is remembered', () => {
  app.w.Wave2.setCb(true); assert.ok(app.w.document.body.classList.contains('cb-safe')); assert.equal(app.w.Wave2.cbOn(), true);
  app.w.Wave2.setCb(false); assert.ok(!app.w.document.body.classList.contains('cb-safe'));
});

test('session recap summarises tonight', () => {
  const t = app.w.Wave2.recap(A.ch); assert.match(t, /^Previously on/);
});

test('bulk edit moves several items to the camp chest at once', async () => {
  const d = A.ch.d35; A.edit(() => { d.gear.items.push({ id: 'bk1', name: 'Rope', qty: 1 }, { id: 'bk2', name: 'Torch', qty: 3 }); });
  const W = app.w.Wave2; W.selecting = true; W.sel = new app.w.Set(['bk1', 'bk2']);
  await W.bulk('chest');
  const it = (id) => A.ch.d35.gear.items.find((i) => i.id === id);
  assert.ok(it('bk1').stored && it('bk2').stored);
  W.sel = new app.w.Set(['bk1']); await W.bulk('delete');
  assert.equal(it('bk1'), undefined);
  W.selecting = false; A.edit(() => { A.ch.d35.gear.items = A.ch.d35.gear.items.filter((i) => i.id !== 'bk2'); });
});

test('identify: an item hides its name until identified', () => {
  const X = app.w.Wave3, it = { id: 'u1', name: 'Ring of Protection +1', desc: '+1 deflection', mods: [{ t: 'ac', v: '1' }] };
  X.unidentify(it); assert.equal(it.name, 'Unidentified ring'); assert.equal(it.mods.length, 0);
  X.identify(it); assert.equal(it.name, 'Ring of Protection +1'); assert.equal(it.mods.length, 1);
});

test('item history records what happened', () => {
  const d = A.ch.d35;
  A.act('Found a lantern', () => { d.gear.items.push({ id: 'ih1', name: 'Lantern', qty: 1 }); });
  A.act('Used oil', () => { d.gear.items.find((i) => i.id === 'ih1').qty = 2; });
  const rows = app.w.Wave3.historyFor(A.ch, { id: 'ih1', name: 'Lantern' });
  assert.ok(rows.length >= 2); assert.ok(rows.some((r) => /^Got/.test(r.w)));
  A.edit(() => { A.ch.d35.gear.items = A.ch.d35.gear.items.filter((i) => i.id !== 'ih1'); });
});

test('shop prices parse and a cart totals', () => {
  const X = app.w.Wave3;
  assert.equal(X.priceOf({ cost: '15 gp' }), 15); assert.equal(X.priceOf({ cost: '5 sp' }), 0.5);
  assert.equal(X.cartTotal([{ price: 15, qty: 2 }, { price: 0.5, qty: 3 }]), 31.5);
});

test('flanking: an ally on the far side of the target', () => {
  const X = app.w.Wave3;
  const target = { id: 't', gx: 5, gy: 5, gw: 1, gh: 1 }, me = { id: 'me', gx: 4, gy: 5, mine: true, pc: true };
  const across = { id: 'a', gx: 6, gy: 5, pc: true, disposition: 1 }, beside = { id: 'b', gx: 5, gy: 4, pc: true, disposition: 1 };
  assert.equal(X.flanking([target, me, across], target, me), true);
  assert.equal(X.flanking([target, me, beside], target, me), false);
  assert.equal(X.flanking([target, { ...me, gx: 2 }, across], target, { ...me, gx: 2 }), false, 'too far away');
  const big = { id: 'g', gx: 5, gy: 5, gw: 2, gh: 2 };
  assert.equal(X.flanking([big, { id: 'me', gx: 4, gy: 5, mine: true, pc: true }, { id: 'a', gx: 7, gy: 6, pc: true, disposition: 1 }], big, { id: 'me', gx: 4, gy: 5, mine: true, pc: true }), true, 'large target');
});

test('spell tips: immunities read from the rulebook and flagged on spells', async () => {
  await app.w.SRD.load('monsters');
  const X = app.w.Wave3, m = X.monster('Fire Giant'); assert.ok(m);
  const t = X.tips(m); assert.ok(t.immune.includes('fire')); assert.ok(t.weak.includes('cold'));
  A.edit(() => { A.ch.lore = { 'fire giant': { name: 'Fire Giant', tips: t, type: m.type } }; });
  const F = app.w.Foundry; F.target = { name: 'Fire Giant' };
  assert.match(X.spellWarn(A.ch, 'Fireball', 'evocation [fire]'), /immune to fire/);
  assert.match(X.spellWarn(A.ch, 'Cone of Cold', 'evocation [cold]'), /good pick/);
  F.target = null; A.edit(() => { delete A.ch.lore; });
});

test('party skills: your own numbers are shared', () => {
  const s = app.w.Foundry.partySkills(A.ch); assert.ok(s && Object.keys(s).length > 3);
});
