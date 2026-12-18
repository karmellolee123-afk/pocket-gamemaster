// 3.5 rules tests. Each one builds a character with the app's own code and checks a number against the SRD.
// Run: cd tests && npm install && npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

let app;
test.before(async () => { app = await loadApp(); });
test.after(() => app && app.close());

// --- helpers (all go through the app's real functions) ---
function hero({ abil = {}, classes = [], negLevels = 0, armor = null, ranks = {} } = {}) {
  const { D35: D, SRD } = app.w;
  const ch = D.newCharacter('Test');
  const d = ch.d35;
  for (const [a, v] of Object.entries(abil)) d.abil[a].base = v;
  for (const [id, lv] of classes) d.classes.push(D.classFromSRD(SRD.get('classes', id), lv));
  d.negLevels = negLevels;
  if (armor) d.gear.items.push(Object.assign({ id: 'arm1', name: 'Test armor', equipped: true }, { armor }));
  for (const [k, r] of Object.entries(ranks)) d.skills[k] = Object.assign(d.skills[k] || {}, { ranks: r });
  D.sync(ch);
  return ch;
}
function turnOn(ch, condId) {
  const f = ch.features.find((x) => x.id === 'cond_' + condId || x.id === 'sys_cond_' + condId || (x.id || '').endsWith('cond_' + condId));
  assert.ok(f, 'condition ' + condId + ' exists');
  f.on = true;
}
const V = (ch) => app.w.Engine.compute(ch);
const stat = (ch, id) => V(ch).stats[id].value;

test('the app loads with no script errors', () => {
  assert.deepEqual(app.errors, []);
});

// --- core math ---
test('fighter 4: BAB +4, Fort +4, Ref +1, Will +1', () => {
  const ch = hero({ classes: [['fighter', 4]] });
  assert.equal(stat(ch, 'bab'), 4);
  assert.equal(stat(ch, 'fort'), 4);
  assert.equal(stat(ch, 'ref'), 1);
  assert.equal(stat(ch, 'will'), 1);
});

test('multiclass fighter 2 / rogue 2: BAB and saves add per class', () => {
  const ch = hero({ classes: [['fighter', 2], ['rogue', 2]] });
  assert.equal(stat(ch, 'bab'), 3);   // 2 + 1
  assert.equal(stat(ch, 'fort'), 3);  // 3 + 0
  assert.equal(stat(ch, 'ref'), 3);   // 0 + 3
  assert.equal(stat(ch, 'will'), 0);  // 0 + 0
});

test('ability modifiers feed AC and saves', () => {
  const ch = hero({ abil: { dex: 16, con: 14 }, classes: [['fighter', 1]] });
  assert.equal(stat(ch, 'ac'), 13);
  assert.equal(stat(ch, 'fort'), 4); // 2 + 2
  assert.equal(stat(ch, 'ref'), 3);  // 0 + 3
});

test('max HP: fighter 1 takes the full d10 plus Con', () => {
  assert.equal(stat(hero({ abil: { con: 14 }, classes: [['fighter', 1]] }), 'hp_max'), 12);
});

test('armor caps Dex with its max Dex bonus', () => {
  const ch = hero({ abil: { dex: 16 }, classes: [['fighter', 1]], armor: { kind: 'medium', bonus: 5, maxDex: '+2' } });
  assert.equal(stat(ch, 'ac'), 17);    // 10 + 5 armor + 2 Dex (capped)
  assert.equal(stat(ch, 'touch'), 12); // 10 + 2 Dex
  assert.equal(stat(ch, 'ff'), 15);    // 10 + 5 armor
});

// --- negative levels (SRD: −1 attacks, saves, skills; −5 hit points each) ---
test('negative levels take 5 hit points each', () => {
  const ch = hero({ abil: { con: 10 }, classes: [['fighter', 2]], negLevels: 1 });
  assert.equal(stat(ch, 'hp_max'), 20 - 5);
});
test('negative levels take 1 off attacks and saves', () => {
  const ch = hero({ classes: [['fighter', 4]], negLevels: 2 });
  assert.equal(stat(ch, 'fort'), 2);
  assert.equal(stat(ch, 'will'), -1);
});

// --- losing Dex bonus to AC ---
test('flat-footed: lose the Dex bonus once, not twice', () => {
  const ch = hero({ abil: { dex: 16 }, classes: [['fighter', 1]] });
  turnOn(ch, 'flat-footed');
  assert.equal(stat(ch, 'ac'), 10);
  assert.equal(stat(ch, 'touch'), 10);
  assert.equal(stat(ch, 'ff'), 10); // used to be 7
});
test('flat-footed in armor only loses the capped Dex bonus', () => {
  const ch = hero({ abil: { dex: 18 }, classes: [['fighter', 1]], armor: { kind: 'heavy', bonus: 8, maxDex: '+1' } });
  assert.equal(stat(ch, 'ac'), 19);  // 10 + 8 + 1
  turnOn(ch, 'flat-footed');
  assert.equal(stat(ch, 'ac'), 18);  // loses 1, not 4
  assert.equal(stat(ch, 'ff'), 18);
});
test('uncanny dodge keeps the Dex bonus when flat-footed', () => {
  const ch = hero({ abil: { dex: 16 }, classes: [['barbarian', 2]] });
  const before = stat(ch, 'ac');
  turnOn(ch, 'flat-footed');
  assert.equal(stat(ch, 'ac'), before);
});
test('a Dex penalty is never "lost" (it still applies)', () => {
  const ch = hero({ abil: { dex: 6 }, classes: [['fighter', 1]] });
  turnOn(ch, 'flat-footed');
  assert.equal(stat(ch, 'ac'), 8);
  assert.equal(stat(ch, 'ff'), 8);
});
test('blinded: −2 AC and lose the Dex bonus, even with uncanny dodge', () => {
  const ch = hero({ abil: { dex: 16 }, classes: [['barbarian', 2]] });
  turnOn(ch, 'blinded');
  assert.equal(stat(ch, 'ac'), 8);   // 10 − 2, Dex gone
  assert.equal(stat(ch, 'ff'), 8);
});
for (const c of ['stunned', 'cowering', 'pinned']) {
  test(c + ': loses the Dex bonus to AC exactly once', () => {
    const ch = hero({ abil: { dex: 14 }, classes: [['fighter', 1]] });
    const ff = stat(ch, 'ff');
    turnOn(ch, c);
    const v = V(ch).stats;
    assert.equal(v.ac.value, v.ff.value, 'AC and Flat-Footed AC match once Dex is gone');
    assert.ok(v.ff.value <= ff, 'Flat-Footed AC never goes up');
    assert.ok(v.ff.value >= ff - 2, 'Flat-Footed AC only takes the condition penalty, not Dex again');
  });
}

// --- skills ---
test('a half rank adds nothing until it makes a full rank', () => {
  const half = hero({ abil: { wis: 10 }, ranks: { listen: 2.5 } });
  const two = hero({ abil: { wis: 10 }, ranks: { listen: 2 } });
  assert.equal(stat(half, 'sk_listen'), stat(two, 'sk_listen'));
});

// --- items ---
test('bag of holding and haversack capacities match the SRD', () => {
  const cap = app.w.Items35.holdingCap;
  assert.equal(cap('Bag of Holding (Type I)'), 250);
  assert.equal(cap('Bag of Holding (Type II)'), 500);
  assert.equal(cap('Bag of Holding (Type III)'), 1000);
  assert.equal(cap('Bag of Holding (Type IV)'), 1500);
  assert.equal(cap("Heward's Handy Haversack"), 120);
});

test('stunned with uncanny dodge: Flat-Footed AC loses Dex too', () => {
  const ch = hero({ abil: { dex: 16 }, classes: [['rogue', 4]] });
  turnOn(ch, 'stunned');
  assert.equal(stat(ch, 'ac'), 8);
  assert.equal(stat(ch, 'ff'), 8);
});
test('flat-footed with uncanny dodge: Flat-Footed AC keeps Dex', () => {
  const ch = hero({ abil: { dex: 16 }, classes: [['rogue', 4]] });
  turnOn(ch, 'flat-footed');
  assert.equal(stat(ch, 'ff'), 13);
});
