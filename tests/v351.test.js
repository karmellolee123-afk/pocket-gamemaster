// 0.3.51: pop-ups at the right moment, movement this turn, named hotbar pages, before → after previews.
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
const lastCard = () => w.document.getElementById('rollHost').lastElementChild;

test('a save offers your situational bonus after the roll, and adding it changes the total', () => {
  const res = w.Dice.check('Will save', A.V.stats.will.value);
  const btn = lastCard().querySelector('[data-p35-sit]');
  assert.ok(btn, 'Still Mind chip'); assert.match(btn.textContent, /Still mind/i);
  const before = res.total; btn.click();
  assert.equal(res.total, before + 2);
  assert.match(lastCard().querySelector('.rc-rows').textContent, /Still mind/);
  lastCard().querySelector('[data-p35-sit]').click();
  assert.equal(res.total, before, 'clicking again takes it off');
});

test('Evasion explains a Reflex save against a DC', () => {
  const random=w.Math.random;
  try {
    // The same DC succeeds on an ordinary roll and fails on a natural one.
    for(const [value,expected] of [[0.5,/Evasion: made it/],[0,/Evasion: failed: full damage/]]){
      w.Math.random=()=>value;
      w.Dice.check('Reflex save', A.V.stats.ref.value, { dc: 1 });
      assert.match(lastCard().querySelector('.rc-p35').textContent,expected);
    }
  } finally { w.Math.random=random; }
});

test('an unarmed attack offers Stunning Fist, which spends a use', () => {
  const a = A.ch.attacks.find((x) => /unarmed/i.test(x.name));
  const f = A.ch.features.find((x) => /stunning fist/i.test(x.name));
  const left = A.V.feats[f.id].usesLeft;
  w.Dice.attack(A.ch, A.V, a.id);
  const b = lastCard().querySelector('[data-p35-sf]'); assert.ok(b);
  b.click();
  assert.equal(A.V.feats[f.id].usesLeft, left - 1);
  assert.match(lastCard().querySelector('.rc-p35').textContent, /used on this attack/);
});

test('Cleave shows after a melee hit when you have it', () => {
  A.edit((c) => { c.features.push(Object.assign(w.Engine.blankFeature({ name: 'Cleave', mode: 'passive' }), { id: 'f_cleave_t' })); });
  const a = A.ch.attacks[0];
  const rnd = w.Math.random; w.Math.random = () => 0.5;
  w.Dice.attack(A.ch, A.V, a.id);
  w.Math.random = rnd;
  const card = lastCard(); assert.equal(card.querySelector('[data-p35-cleave]'), null, 'not before a hit');
  const hit = card.querySelector('[data-resolve$=":hit"]'); assert.ok(hit); hit.click();
  return wait(20).then(() => { assert.ok(card.querySelector('[data-p35-cleave]'), 'after a hit'); A.edit((c) => { c.features = c.features.filter((x) => x.id !== 'f_cleave_t'); }); });
});

test('falling below half HP offers a healing ability; Don’t ask again sticks', async () => {
  const hp = w.Engine.healthPool(A.ch);
  A.act('Full', (ev, c) => { w.Engine.adjustPool(c, hp.id, 999, ev); }); await wait(100);
  const shown = []; const old = w.UI.toast; w.UI.toast = (t) => { shown.push(t); };
  A.act('Ouch', (ev, c) => { w.Engine.adjustPool(c, hp.id, -Math.ceil(A.V.pools[hp.id].max * 0.6), ev); });
  await wait(300);
  const t = shown.find((x) => /below half/i.test(x.text || '')); assert.ok(t, 'pop-up'); assert.match(t.sub, /Wholeness/i);
  t.actions.find((x) => /Don.t ask/.test(x.label)).go();
  assert.ok(Object.keys(A.ch.promptOff).some((k) => /^bloodied:/.test(k)));
  A.act('Heal', (ev, c) => { w.Engine.adjustPool(c, hp.id, 999, ev); });
  shown.length = 0;
  A.act('Ouch', (ev, c) => { w.Engine.adjustPool(c, hp.id, -Math.ceil(A.V.pools[hp.id].max * 0.6), ev); });
  await wait(120);
  assert.equal(shown.filter((x) => /below half/i.test(x.text || '')).length, 0);
  w.UI.toast = old;
  A.act('Heal', (ev, c) => { w.Engine.adjustPool(c, hp.id, 999, ev); });
});

test('movement: 3.5e diagonals, what is still allowed, and the pill in a fight', async () => {
  const M = w.Move35;
  assert.equal(M.dist({ gx: 0, gy: 0 }, { gx: 3, gy: 3 }), 20, '5+10+5');
  assert.equal(M.dist({ gx: 0, gy: 0 }, { gx: 4, gy: 1 }), 20);
  assert.equal(M.state(A.ch), null, 'nothing outside a fight');
  A.act('Fight', (ev, c) => { c.combat.inCombat = true; c.combat.round = 1; c.combat.encounter = (c.combat.encounter || 0) + 1; });
  await wait(50);
  assert.ok(w.document.querySelector('#dock .mv-pill'));
  assert.match(M.state().can, /Full attack OK/);
  M.add(5); assert.match(M.state().can, /5-ft step/);
  M.add(25); assert.match(M.state().can, /Move action used/);
  M.toggleDiff(); M.add(5); assert.equal(M.state().ft, 40, 'difficult terrain costs double'); M.toggleDiff();
  w.Dice.attack(A.ch, A.V, A.ch.attacks[0].id);
  assert.match(lastCard().textContent, /You moved 40 ft/);
  A.act('Next', (ev, c) => { c.combat.round = 2; }); await wait(20);
  assert.equal(M.state().ft, 0, 'resets each round');
  A.act('End', (ev, c) => { c.combat.inCombat = false; c.combat.round = 0; });
});

test('hotbar pages get names, templates, a list, and slots on every page', async () => {
  const L = w.Loadout35;
  A.edit((c) => L.newPage(c, 'combat', 'Combat'));
  await wait(20);
  const n = w.document.querySelector('#dock .hb-side .lo-n'); assert.ok(n); assert.match(n.textContent, /Combat/);
  const pg = A.ch.hotbarPages[A.ch.hotbarPages.length - 1];
  assert.ok(pg.some((s) => s && s.k === 'a'), 'attacks on the Combat page');
  A.edit((c) => L.toggleShared(c, 11));
  A.edit((c) => { c.hotbarPages[c.hotbarPages.length - 1][11] = { k: 'a', id: c.attacks[0].id }; L.sync(c); });
  assert.equal(JSON.stringify(A.ch.hotbar[11]), JSON.stringify({ k: 'a', id: A.ch.attacks[0].id }), 'shared slot copied to page 1: ' + JSON.stringify([A.ch.hotbar[11], A.ch.ui.hbPage, A.ch.hotbarPages.length]));
  w.document.querySelector('#dock .hb-side .lo-n').click(); await wait(20);
  const labels = [...w.document.querySelectorAll('.menu button span')].map((x) => x.textContent);
  assert.ok(labels.some((x) => /Rename/.test(x)) && labels.some((x) => /fight starts/.test(x)));
  w.UI.closePop && w.UI.closePop();
  // switch automatically when a fight starts
  A.edit((c) => { c.hotbarAuto = { fight: c.hotbarPages.length }; w.HB.setPage(c, 0); });
  A.act('Fight', (ev, c) => { c.combat.inCombat = true; c.combat.round = 1; }); await wait(60);
  assert.equal(L.cur(A.ch), A.ch.hotbarPages.length, 'switched to Combat');
  A.act('End', (ev, c) => { c.combat.inCombat = false; c.combat.round = 0; });
  A.edit((c) => { c.hotbarShared = []; L.remove(c, c.hotbarPages.length); c.hotbarAuto = {}; });
});

test('before → after preview for a toggle, from a throwaway copy', () => {
  const f = A.ch.features.find((x) => /flurry/i.test(x.name));
  const html = w.Preview35.html(f.id);
  assert.match(html, /Turning on Flurry/); assert.match(html, /to hit/); assert.match(html, /→/);
  assert.ok(!f.on, 'nothing changed on the real sheet');
  const tt = w.UI.TT.feat(A.ch, A.V, f.id); assert.match(tt, /pv-in/, 'the ability tooltip carries it');
});
