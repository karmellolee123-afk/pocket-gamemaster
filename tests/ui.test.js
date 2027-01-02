// Navigation and Combat-screen layout (0.3.38): plain section names, Gear = Equipped + Inventory, Bestiary in the
// Journal list, quick conditions and the jump row on the Combat screen, and Customize layout.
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
  for (let i = 0; i < 40 && !(app.w.App.ch && doc.querySelector('[data-rpg-group]')); i++) await wait(50);
});
test.after(() => app && app.close());
const $ = (s) => app.w.document.querySelector(s);
const $$ = (s) => [...app.w.document.querySelectorAll(s)];

test('menu sections use plain names', () => {
  const names = $$('#rpgNav [data-rpg-group] .gm-tab b').map((b) => b.textContent);
  for (const n of ['Character', 'Abilities', 'Gear', 'Journal', 'Homebrew', 'Settings']) assert.ok(names.includes(n), n + ' in ' + names.join(','));
  for (const old of ['Path', 'Arts', 'Arms', 'Satchel', 'Chronicle', 'Workshop']) assert.ok(!names.includes(old), old + ' is gone');
});

test('Combat screen has quick conditions, and one click turns Prone on and off', async () => {
  const A = app.w.App, on = () => A.ch.features.find((f) => f.id === 'sys_cond_prone').on;
  assert.ok($('[data-gl-cond="prone"]'), 'Prone button');
  $('[data-gl-cond="prone"]').click(); await wait(100);
  assert.equal(on(), true);
  $('[data-gl-cond="prone"]').click(); await wait(100);
  assert.equal(on(), false);
});

test('a route link goes straight to Inventory, inside Gear with Equipped and Inventory listed', async () => {
  assert.equal($('.gl-jump'), null, 'old bottom jump row is gone');
  const link = app.w.document.createElement('button'); link.dataset.rpgRoute = 'body:bag'; app.w.document.body.appendChild(link);
  link.click(); await wait(150); link.remove();
  assert.equal(app.w.UI.state.tab, 'body');
  assert.deepEqual($$('#rpgSub button').map((b) => b.textContent), ['Equipped', 'Inventory']);
});

test('Journal is one page (notes, quests, people) plus the Compendium', async () => {
  $('[data-rpg-group="chronicle"]').click(); await wait(150);
  const subs = $$('#rpgSub button').map((b) => b.dataset.rpgRoute);
  assert.deepEqual(subs, ['journal', 'srd']);
  app.w.RPGNav.go('journal'); await wait(100);
  assert.ok($('#board .oj-notes') && $('#board .oj-quests') && $('#board .oj-people'));
});

test('boxes only move after Customize layout, and Done puts them back', async () => {
  $('[data-rpg-group="path"]').click(); await wait(150);
  assert.ok(app.w.document.body.classList.contains('sb-locked'));
  $('[data-sb="edit"]').click(); await wait(100);
  assert.ok(!app.w.document.body.classList.contains('sb-locked'));
  assert.ok($('[data-sb="reset"]'), 'tools shown');
  $('[data-sb="edit"]').click(); await wait(100);
  assert.ok(app.w.document.body.classList.contains('sb-locked'));
});
