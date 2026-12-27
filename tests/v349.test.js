// 0.3.49: one Abilities page (rows, filters, details panel, feat slots) and the readable quick bar.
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
  A = app.w.App; app.w.UI.confirm = async () => true;
  await app.w.SRD.load('feats');
});
test.after(() => app && app.close());
const go = async () => { app.w.RPGNav.go('sheet:feats'); await wait(120); return app.w.document; };

test('the Feats & abilities page is one list with filters and no old two-view toggle', async () => {
  const doc = await go();
  assert.ok(doc.querySelector('.ab2'), 'new page'); assert.ok(doc.querySelector('#ab2Q')); assert.equal(doc.querySelector('.qol-view'), null);
  assert.ok(doc.querySelectorAll('.ab2-row').length > 5);
  assert.ok(!doc.querySelector('.ab2-row[data-ab2^="sys_cond_"]'), 'no conditions in the list');
});

test('rows say what a feat does, not its prerequisites, and whether it counts', async () => {
  const doc = await go();
  const dodge = [...doc.querySelectorAll('.ab2-row')].find((r) => /Dodge/.test(r.textContent));
  assert.match(dodge.textContent, /\+1 dodge/i); assert.doesNotMatch(dodge.querySelector('.ab2-line').textContent, /Prerequisites/);
  const init = [...doc.querySelectorAll('.ab2-row')].find((r) => /Improved Initiative/.test(r.textContent));
  assert.match(init.textContent, /\+4/); assert.match(init.textContent, /Counting/);
  const still = [...doc.querySelectorAll('.ab2-row')].find((r) => /Still mind/i.test(r.textContent));
  assert.match(still.textContent, /Only sometimes/);
});

test('empty descriptions come from the rulebook', async () => {
  const f = A.ch.features.find((x) => /^Purity of body/i.test(x.name));
  assert.match(app.w.Abilities2.text(A.ch, f), /immunity to all diseases/i);
});

test('Ready now shows only what can be used, and search finds by effect', async () => {
  const doc = await go();
  doc.querySelector('[data-ab2-f="ready"]').click(); await wait(30);
  const names = [...doc.querySelectorAll('.ab2-row b')].map((b) => b.textContent);
  assert.ok(names.some((n) => /Wholeness|Stunning/i.test(n))); assert.ok(!names.some((n) => /Improved Initiative/.test(n)), 'passives are not "ready"');
  doc.querySelector('[data-ab2-f="all"]').click(); await wait(20);
  const q = doc.getElementById('ab2Q'); q.value = 'initiative'; q.dispatchEvent(new app.w.Event('input', { bubbles: true })); await wait(20);
  assert.ok([...doc.querySelectorAll('.ab2-row b')].some((b) => /Improved Initiative/.test(b.textContent)));
  q.value = ''; q.dispatchEvent(new app.w.Event('input', { bubbles: true }));
});

test('clicking a row opens details with prerequisites and what it leads to', async () => {
  const doc = await go();
  const dodge = [...doc.querySelectorAll('.ab2-row')].find((r) => /Dodge/.test(r.textContent));
  dodge.querySelector('.ab2-main').click(); await wait(30);
  const p = doc.getElementById('ab2Detail').textContent;
  assert.match(p, /Dex 13/); assert.match(p, /Leads to/); assert.match(p, /Spring Attack/);
});

test('feat slots: monk free feats are not counted as picks', () => {
  const fs = app.w.Abilities2.featSlots(A.ch);
  assert.ok(fs.free.some((n) => /Improved Unarmed Strike/.test(n)));
  assert.equal(fs.over, 0, 'no false "over"');
});

test('class box says what comes next level', async () => {
  const doc = await go();
  assert.match(doc.querySelector('.ab2').textContent, /Next at Monk 9: Improved evasion/i);
});

test('the ⋯ menu offers edit and hides delete for class features', async () => {
  const doc = await go();
  let items = null; const mp = app.w.UI.menuPop; app.w.UI.menuPop = (t, it) => { items = it; };
  const row = [...doc.querySelectorAll('.ab2-row')].find((r) => /Fast movement/.test(r.textContent));
  row.querySelector('[data-ab2-more]').click(); app.w.UI.menuPop = mp;
  assert.ok(items.some((i) => i.label === 'Edit')); assert.ok(!items.some((i) => i.label === 'Delete'));
});

test('quick bar: slots carry names, action pills, one AoO counter, dice behind a button', async () => {
  app.w.RPGNav.go('battle'); await wait(100);
  const dock = app.w.document.getElementById('dock');
  assert.ok(dock.classList.contains('dk2'));
  const names = [...dock.querySelectorAll('.slot .sl-n')].map((x) => x.textContent);
  assert.ok(names.length >= 3 && names.every((n) => n.length > 1));
  assert.ok(dock.querySelector('.act-count'), 'AoO counter'); assert.ok(dock.querySelector('[data-dk="dice"]')); assert.ok(dock.querySelector('[data-dk="more"]'));
  assert.ok(dock.querySelector('.dk-def'), 'AC and saves by the portrait');
  dock.querySelector('[data-dk="dice"]').click(); assert.ok(dock.classList.contains('dice-open'));
});

test('quick bar: rename a slot', async () => {
  const dock = app.w.document.getElementById('dock');
  const slot = dock.querySelector('.slot:not(.empty)'); const tip = slot.getAttribute('data-tip'); const id = tip.slice(tip.indexOf(':') + 1);
  A.edit(() => { A.ch.slotLabels = { [id]: 'Big hit' }; }); await wait(40);
  assert.ok([...app.w.document.querySelectorAll('#dock .slot .sl-n')].some((x) => x.textContent === 'Big hit'));
  A.edit(() => { delete A.ch.slotLabels; });
});

test('All actions drawer lists usable things by action type', async () => {
  const dock = app.w.document.getElementById('dock');
  let html = ''; const pop = app.w.UI.pop; app.w.UI.pop = (h) => { html = h; const d = app.w.document.createElement('div'); d.innerHTML = h; app.w.document.body.appendChild(d); return d; };
  dock.querySelector('[data-dk="all"]').click(); app.w.UI.pop = pop;
  assert.match(html, /All actions/); assert.match(html, /Standard/); assert.match(html, /Wholeness/);
});
