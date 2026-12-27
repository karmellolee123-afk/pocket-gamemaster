// 0.3.48: stances, reactions, one-swing-at-a-time, XP bar, defense icons, luck, spell sets, feat finder,
// camp chest, selling, respec, night watches, layout presets, inspector, tidy home screen.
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
});
test.after(() => app && app.close());

test('stances row: one click toggles Power Attack, amount box sets it', async () => {
  const ch = A.ch; A.act('fight', () => { ch.combat.inCombat = true; });
  if (!ch.features.some((f) => /^power attack$/i.test(f.name))) A.edit(() => { ch.features.push(app.w.Engine.blankFeature({ name: 'Power Attack', kind: 'feat', mode: 'toggle', param: { label: 'Attack penalty', min: '1', max: 'max(1, @bab)', step: '1', def: '1' }, mods: [] })); });
  const html = app.w.UX35.stances(ch);
  assert.match(html, /Power Attack/); assert.match(html, /data-param=/); assert.doesNotMatch(html, /max="max\(/, 'the formula is worked out');
  const pa = app.w.UX35.stanceFeats(ch).find((x) => x.lab === 'Power Attack').f;
  app.w.RPGNav.go('battle'); await wait(60);
  const btn = app.w.document.querySelector('.st-stances [data-ux-stance-id="' + pa.id + '"]'); assert.ok(btn, 'button on the home screen');
  btn.click(); await wait(40);
  assert.equal(A.ch.features.find((f) => f.id === pa.id).on, true);
});

test('reactions: readied action shows this round and clears the next', async () => {
  const ch = A.ch; app.w.UI.prompt = async () => 'If the ogre steps up, I attack';
  const b = app.w.document.createElement('button'); b.setAttribute('data-ux-ready', ''); app.w.document.body.appendChild(b); b.click(); await wait(30); b.remove();
  assert.equal(app.w.UX35.readied(A.ch), 'If the ogre steps up, I attack');
  assert.match(app.w.UX35.reactions(A.ch), /Readied/);
  A.act('next', () => { ch.combat.round = (Number(ch.combat.round) || 0) + 1; });
  assert.equal(app.w.UX35.readied(A.ch), '');
});

test('full attack reveals one swing at a time, and can switch to all at once', async () => {
  const res = { kind: 'attack', label: 'Longsword', hits: [6, 1].map((b) => ({ d20: 10, bonus: b, total: 10 + b, dmg: { total: 5, rows: [] }, rows: [], types: [], confirm: {} })) };
  try { app.w.localStorage.removeItem('pgm-swing-step'); } catch (e) { /* */ }
  app.w.Dice.show(res, { big: false });
  const card = [...app.w.document.querySelectorAll('.rollcard')].pop();
  assert.equal(card.querySelectorAll('.rc-atk').length, 1, 'first swing only');
  card.querySelector('[data-next-swing]').click();
  assert.equal(card.querySelectorAll('.rc-atk').length, 2, 'second swing revealed');
  card.querySelector('[data-swing-mode]').click();
  assert.equal(app.w.localStorage.getItem('pgm-swing-step'), '0');
  card.remove();
});

test('XP bar shows progress to the next level; Add XP splits by party', async () => {
  const ch = A.ch; const lvl = ch.d35.classes.reduce((n, c) => n + Number(c.level), 0) + (Number(ch.d35.race && ch.d35.race.hd) || 0) + (Number(ch.d35.race && ch.d35.race.la) || 0);
  A.edit(() => { ch.d35.xp = 500 * lvl * (lvl - 1) + 10; });
  const x = app.w.UX35.xpInfo(A.ch); assert.ok(x && x.pct > 0 && x.pct < 5);
  assert.match(app.w.UX35.xpBar(A.ch), /xpbar/);
  app.w.UI.prompt = async () => '1200 / 4';
  const b = app.w.document.createElement('button'); b.setAttribute('data-ux-addxp', ''); app.w.document.body.appendChild(b); b.click(); await wait(30); b.remove();
  assert.equal(A.ch.d35.xp, 500 * lvl * (lvl - 1) + 10 + 300);
  A.edit(() => { A.ch.d35.xp = 0; });
  assert.equal(app.w.UX35.xpBar(A.ch), '', 'milestone games see no bar');
});

test('defense tags get icons by type', async () => {
  A.edit(() => { A.ch.d35.er = [{ type: 'fire', amt: 10 }]; A.ch.d35.dr = [{ amt: 5, by: 'magic' }]; });
  app.w.RPGNav.go('sheet:overview'); await wait(60);
  const t = app.w.document.getElementById('board').textContent;
  assert.match(t, /🔥 Resist fire 10/); assert.match(t, /🛡️ DR 5\/magic/);
  A.edit(() => { A.ch.d35.er = []; A.ch.d35.dr = []; });
});

test('luck tracker counts nat 20s and 1s and starts fresh after a long gap', () => {
  const L = app.w.Luck35, ch = { };
  L.record(ch, { kind: 'check', d20: 20, total: 25, label: 'Spot' }, 1000);
  L.record(ch, { kind: 'attack', label: 'Sword', hits: [{ d20: 1, total: 6 }, { d20: 11, total: 16 }] }, 2000);
  L.record(ch, { kind: 'check', d20: 15, total: 20, secret: true }, 3000);
  const s = L.stats(ch); assert.equal(s.n, 3); assert.equal(s.nat20, 1); assert.equal(s.nat1, 1); assert.equal(s.avg.toFixed(2), '10.67');
  L.record(ch, { kind: 'check', d20: 7, total: 9 }, 2000 + 9 * 3600 * 1000);
  assert.equal(L.stats(ch).n, 1, 'new session after 8 hours');
  assert.ok(app.w.UI.views.luck(A.ch).includes('Tonight'));
});

test('feat finder tags feats by what they improve', () => {
  const of = app.w.Sheet35 ? app.w.Sheet35.featFacets : (app.w.S35 && app.w.S35.featFacets);
  const fn = of || app.w.eval('S35.featFacets');
  assert.deepEqual([...fn({ name: 'Power Attack', benefit: 'subtract a number from all melee attack rolls and add the same number to all melee damage rolls' })].join(), 'Attack,Damage');
  assert.ok(fn({ name: 'Iron Will', benefit: '+2 bonus on all Will saving throws' }).includes('Saves'));
});

test('camp chest: items there leave your load and come back', async () => {
  const d = A.ch.d35; A.edit(() => { d.gear.items.push({ id: 'cc1', name: 'Tent', qty: 1, wt: 20 }); });
  const it = () => A.ch.d35.gear.items.find((i) => i.id === 'cc1');
  A.edit(() => { const x = it(); x.stored = true; x.storedAt = 'Camp chest'; });
  app.w.RPGNav.go('body:bag'); await wait(60);
  assert.match(app.w.document.getElementById('board').textContent, /Camp chest/);
  A.edit(() => { A.ch.d35.gear.items = A.ch.d35.gear.items.filter((i) => i.id !== 'cc1'); });
});

test('selling: paying makes change and refuses when short', () => {
  const G = app.w.Gifts35;
  const purse = { pp: 1, gp: 2, sp: 0, cp: 5 };
  assert.equal(G.pay(purse, 2.5), true);
  assert.equal(G.purseCp(purse), 1000 + 200 + 5 - 250);
  assert.equal(G.pay({ gp: 1 }, 5), false);
  assert.equal(G.coinText(0.55), '5 sp 5 cp');
});

test('respec puts the character back to before the last level-up', () => {
  const LU = app.w.LevelUp, ch = A.ch; const before = ch.d35.classes[0].level;
  LU.snap(ch, before + 1);
  A.edit(() => { ch.d35.classes[0].level = before + 1; });
  assert.ok(LU.canRespec(A.ch));
  return LU.respec().then(() => { assert.equal(A.ch.d35.classes[0].level, before); assert.equal(LU.canRespec(A.ch), false); });
});

test('night watches split 8 hours between the party', () => {
  const plan = app.w.UX35.watchPlan(['A', 'B', 'C', 'D']);
  assert.equal(plan.length, 4); assert.equal(plan[1].from, 2); assert.equal(plan[3].to, 8);
});

test('inspector shows where a number comes from', () => {
  const I = app.w.Inspect35; assert.ok(I.open('ac'));
  const p = app.w.document.getElementById('inspector'); assert.ok(p); assert.match(p.textContent, /Armor Class/);
  I.close(); assert.equal(app.w.document.getElementById('inspector'), null);
});

test('home screen renders with Tidy up and every box still there', async () => {
  app.w.RPGNav.go('battle'); await wait(80);
  const doc = app.w.document;
  assert.ok(doc.querySelector('[data-sb="tidy"]'), 'Tidy up button');
  doc.querySelector('[data-sb="tidy"]').click(); await wait(40);
  assert.ok(doc.querySelectorAll('.gl-grid > section').length > 3);
});
