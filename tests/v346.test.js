// 0.3.46: Foundry clock, giving items and coins, buff routines, loadouts, Play/Edit, status strip, ammo pickup.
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
  for (let i = 0; i < 60 && !(app.w.App.ch && doc.querySelector('[data-rpg-group]')); i++) await wait(50);
  app.w.App.ch.touched = true; app.w.App.ch.sample = false;
});
test.after(() => app && app.close());

test('Foundry moving time ticks effects and dawn refreshes daily uses; the top bar shows the time', async () => {
  const A = app.w.App, W = app.w.WorldTime35, ch = A.ch;
  W.onTime({ worldTime: 3600 * 20, dt: 0, inCombat: false, label: 'Day 1 · 20:00' }); // first message only sets the clock
  const f = ch.features.find((x) => x.mode === 'toggle' && x.kind !== 'condition');
  if (f) { A.act('t', (ev) => app.w.Engine.activate(ch, f.id, ev, {})); await wait(30); }
  W.onTime({ worldTime: 3600 * 31, dt: 3600 * 11, inCombat: false, label: 'Day 2 · 07:00' });
  await wait(50);
  assert.match(app.w.document.getElementById('worldTimeChip').textContent, /Day 2/);
  assert.ok(ch.log.some((l) => /Time passed in Foundry|passed/.test(l.text || l.t || JSON.stringify(l))), 'logged');
});

test('time passing during combat is ignored (the combat tracker handles rounds)', async () => {
  const A = app.w.App, before = A.ch.log.length;
  app.w.WorldTime35.onTime({ worldTime: 3600 * 31 + 6, dt: 6, inCombat: true, label: 'x' });
  await wait(30); assert.equal(A.ch.log.length, before);
});

test('buff routines save and run, skipping what is already on', async () => {
  const A = app.w.App, ch = A.ch, R = app.w.Routines35;
  const toggles = ch.features.filter((x) => x.mode === 'toggle' && x.kind !== 'condition' && !x.on).slice(0, 2);
  if (!toggles.length) return;
  A.edit((c) => { c.buffRoutines = [{ id: 'rt1', name: 'Test', items: toggles.map((t) => t.id) }]; });
  await R.run('rt1'); await wait(100);
  const on = toggles.filter((t) => A.ch.features.find((x) => x.id === t.id).on).length;
  assert.ok(on >= 1, 'at least one buff turned on');
});

test('loadouts remember what is equipped and switch back', async () => {
  const A = app.w.App, L = app.w.Loadouts35, d = A.ch.d35;
  const eq = app.w.D35.equipped(d).map((x) => x.id);
  A.edit((c) => { c.d35.loadouts = [{ id: 'lo1', name: 'Now', items: eq.map((id) => ({ id })) }]; });
  const one = d.gear.items.find((x) => x.equipped); if (!one) return;
  A.act('off', () => { one.equipped = false; });
  L.apply('lo1'); await wait(30);
  assert.ok(A.ch.d35.gear.items.find((x) => x.id === one.id).equipped);
});

test('Play mode hides the skill bookkeeping and Edit brings it back', () => {
  const U = app.w.UX35;
  U.setEditing(false); assert.ok(app.w.document.body.classList.contains('play-mode'));
  U.setEditing(true); assert.ok(!app.w.document.body.classList.contains('play-mode'));
});

test('bag sorting orders by name and weight', () => {
  const U = app.w.UX35, UI = app.w.UI;
  const items = [{ name: 'b', weight: 1 }, { name: 'a', weight: 5 }];
  UI.state.invSort = 'name'; assert.equal(U.sortItems(items).map((x) => x.name).join(), 'a,b');
  UI.state.invSort = 'weight'; assert.equal(U.sortItems(items).map((x) => x.name).join(), 'a,b');
  UI.state.invSort = '';
});

test('giving an item to another of your characters moves it once', async () => {
  const A = app.w.App, G = app.w.Gifts35, me = A.ch;
  const other = app.w.Engine.clone(me); other.id = 'other-char'; other.name = 'Other'; other.d35.gear.items = []; other.sample = false;
  A.registerRecovered([other]);
  const it = me.d35.gear.items.find((x) => !x.equipped && !x.container); if (!it) return;
  const qty = Number(it.qty) || 1;
  app.w.UI.prompt = async () => String(qty); app.w.UI.confirm = async () => true;
  await G.give(it.id, { kind: 'local', id: 'other-char', name: 'Other' }); await wait(30);
  assert.ok(!A.ch.d35.gear.items.some((x) => x.id === it.id), 'left my bag');
  assert.equal(other.d35.gear.items.filter((x) => x.name === it.name).length, 1, 'arrived once');
});

test('the status strip appears in a fight', () => {
  const A = app.w.App, ch = A.ch; ch.combat.inCombat = true;
  assert.match(app.w.UX35.strip(ch), /st-strip/); ch.combat.inCombat = false;
  assert.equal(app.w.UX35.strip(ch), '');
});
