// Fixes from the third review round (0.3.37): Dex denial counted once, dodge lost with Dex, one free feat per
// class slot, prestige requirements the checker can't prove, and the export's speed and Hit Dice.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

let app;
test.before(async () => { app = await loadApp(); await Promise.all(['classes', 'feats'].map((k) => app.w.SRD.load(k))); });
test.after(() => app && app.close());

function hero({ abil = {}, classes = [], feats = [], flags = {} } = {}) {
  const { D35: D, SRD, FX35 } = app.w;
  const ch = D.newCharacter('Test'); const d = ch.d35;
  for (const [a, v] of Object.entries(abil)) d.abil[a].base = v;
  for (const [id, lv, side] of classes) { const c = D.classFromSRD(SRD.get('classes', id), lv); if (side) c.side = side; d.classes.push(c); }
  Object.assign(d.flags, flags);
  for (const id of feats) ch.features.push(FX35.featFeature(SRD.get('feats', id), ''));
  D.sync(ch);
  return ch;
}
const cond = (ch, ...ids) => { for (const id of ids) ch.features.find((f) => f.id === 'sys_cond_' + id).on = true; return ch; };
const ac = (ch) => { const V = app.w.Engine.compute(ch); return [V.stats.ac.value, V.stats.touch.value, V.stats.ff.value]; };

test('two Dex-losing conditions take the Dex bonus away once (Dex 16, flat-footed + stunned)', () => {
  assert.deepEqual(ac(cond(hero({ abil: { dex: 16 }, classes: [['fighter', 1]] }), 'flat-footed', 'stunned')), [8, 8, 8]);
});

test('blinded + cowering still lose Dex only once', () => {
  // 10 + 3 Dex, -2 blinded, -2 cowering, and the Dex bonus gone once: 6
  const [a] = ac(cond(hero({ abil: { dex: 16 }, classes: [['fighter', 1]] }), 'blinded', 'cowering'));
  assert.equal(a, 6);
});

test('a Dex penalty stays when the Dex bonus is denied', () => {
  assert.deepEqual(ac(cond(hero({ abil: { dex: 8 }, classes: [['fighter', 1]] }), 'stunned')), [7, 7, 7]);
});

test('uncanny dodge keeps Dex when flat-footed, but not when stunned', () => {
  const ch = hero({ abil: { dex: 16 }, classes: [['barbarian', 2]], flags: { uncannyDodge: true } });
  assert.deepEqual(ac(cond(ch, 'flat-footed')), [13, 13, 13]);
  assert.deepEqual(ac(cond(hero({ abil: { dex: 16 }, classes: [['barbarian', 2]], flags: { uncannyDodge: true } }), 'flat-footed', 'stunned')), [8, 8, 8]);
});

test('dodge bonuses are lost together with the Dex bonus', () => {
  const ch = hero({ abil: { dex: 16 }, classes: [['fighter', 1]] });
  ch.features.push({ id: 'dodge_test', name: 'Dodge test', on: true, mods: [{ t: 'ac', v: 1, bt: 'dodge' }] });
  app.w.D35.sync(ch);
  assert.equal(ac(ch)[0], 14);
  assert.equal(ac(cond(ch, 'blinded'))[0], 8);
});

test('a monk slot skips prerequisites for one of its two feats, not both', () => {
  const ch = hero({ abil: { dex: 10, wis: 10 }, classes: [['monk', 2]], feats: ['stunning-fist', 'improved-grapple'] });
  const issues = app.w.Plan35.issues(ch, app.w.Engine.compute(ch)).filter((x) => /^feat:/.test(x.key));
  assert.equal(issues.length, 1, issues.map((x) => x.text).join(' | '));
});

test('a prestige requirement naming one choice of a feat is "check by hand", not a silent pass', () => {
  const ch = hero({ abil: { int: 16 }, classes: [['wizard', 1]], feats: ['spell-focus'] });
  const s = app.w.Sheet35.featStatus(ch, app.w.Engine.compute(ch), { prereq: 'Spell Focus (evocation), Must have slain a dragon', strict: true });
  assert.equal(s.ok, true);
  assert.equal(s.manual.length, 2, s.manual.join(' | '));
});

test('the export uses Land Speed after armor and conditions', () => {
  const ch = hero({ classes: [['fighter', 1]] });
  ch.d35.speed.temp = -10; app.w.D35.sync(ch);
  assert.equal(app.w.Export35.parts(ch, app.w.Engine.compute(ch)).speed, '20 ft.');
});

test('the export uses the race\'s own Hit Die and counts gestalt levels once', () => {
  const ch = hero({ classes: [['fighter', 2]] });
  ch.d35.race = { name: 'Ogre-ish', hd: 4, hdSize: 8 }; ch.d35.race.hd = 3; ch.d35.race.hdSize = 12; app.w.D35.sync(ch);
  assert.match(app.w.Export35.parts(ch, app.w.Engine.compute(ch)).hd, /^2d10\+3d12/);
  const g = hero({ classes: [['fighter', 2, 'A'], ['wizard', 2, 'B']], flags: { gestalt: true } });
  assert.match(app.w.Export35.parts(g, app.w.Engine.compute(g)).hd, /^2d10(\+|-|$)/);
});

test('closing with everything saved answers exactly true', async () => {
  assert.equal(await app.w.App.confirmClose(), true);
});
