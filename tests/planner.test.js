// Build planner and rules check tests (app/renderer/js/planner35.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

let app;
test.before(async () => { app = await loadApp(); await Promise.all(['classes', 'feats'].map((k) => app.w.SRD.load(k))); });
test.after(() => app && app.close());

function hero({ abil = {}, classes = [], ranks = {}, feats = [], race = null } = {}) {
  const { D35: D, SRD, FX35 } = app.w;
  const ch = D.newCharacter('Test'); const d = ch.d35;
  for (const [a, v] of Object.entries(abil)) d.abil[a].base = v;
  for (const [id, lv] of classes) d.classes.push(D.classFromSRD(SRD.get('classes', id), lv));
  for (const [k, r] of Object.entries(ranks)) d.skills[k] = { ranks: r };
  if (race) d.race = { name: race };
  for (const id of feats) ch.features.push(FX35.featFeature(SRD.get('feats', id), ''));
  D.sync(ch);
  return ch;
}
const V = (ch) => app.w.Engine.compute(ch);
const P = () => app.w.Plan35;

test('planner loads', () => { assert.ok(P(), 'window.Plan35'); assert.deepEqual(app.errors, []); });

test('planned fighter levels raise BAB and saves level by level', () => {
  const ch = hero({ abil: { str: 14 }, classes: [['fighter', 1]] });
  const sim = P().simulate(ch, [{ cls: 'fighter' }, { cls: 'fighter' }, { cls: 'fighter' }]);
  assert.deepEqual([...sim.rows.map((r) => r.L)], [2, 3, 4]);
  assert.deepEqual([...sim.rows.map((r) => r.nums.bab)], [2, 3, 4]);
  assert.equal(sim.rows[2].nums.fort, 4);
});

test('a feat whose prerequisite will not be met yet is flagged at that level', () => {
  const ch = hero({ abil: { str: 10 }, classes: [['fighter', 1]] });
  const sim = P().simulate(ch, [{ cls: 'fighter', feats: ['power-attack'] }]);
  assert.ok(sim.rows[0].issues.some((t) => /Power Attack needs/.test(t)), sim.rows[0].issues.join(' | '));
});

test('a feat whose prerequisite is met is fine', () => {
  const ch = hero({ abil: { str: 13 }, classes: [['fighter', 1]] });
  const sim = P().simulate(ch, [{ cls: 'fighter', feats: ['power-attack'] }]); // fighter 2 gets a bonus feat
  assert.deepEqual([...sim.rows[0].issues], []);
});

test('feat slots: level 2 of a wizard gives none, level 3 gives one', () => {
  const ch = hero({ classes: [['wizard', 1]] });
  const sim = P().simulate(ch, [{ cls: 'wizard', feats: ['alertness'] }, { cls: 'wizard', feats: ['alertness'] }]);
  assert.ok(sim.rows[0].issues.some((t) => /gives 0 feats/.test(t)), 'level 2 has no feat');
  assert.equal(sim.rows[1].slots, 1);
});

test('ability increases only at 4th, 8th… level', () => {
  const ch = hero({ classes: [['fighter', 1]] });
  const sim = P().simulate(ch, [{ cls: 'fighter', abil: 'str' }, { cls: 'fighter' }, { cls: 'fighter', abil: 'str' }]);
  assert.ok(sim.rows[0].issues.some((t) => /Ability increases/.test(t)));
  assert.ok(!sim.rows[2].issues.some((t) => /Ability increases/.test(t)));
});

test('prestige class requirements: BAB, feats and skill ranks are checked; the rest is listed', () => {
  const duelist = app.w.SRD.get('classes', 'duelist');
  assert.ok(duelist, 'duelist is in the SRD');
  const r = P().prestigeReqs(duelist);
  assert.match(r.prereq, /base attack bonus \+6/i);
  const low = hero({ classes: [['fighter', 2]] });
  const sim = P().simulate(low, [{ cls: 'duelist' }]);
  assert.ok(sim.rows[0].issues.some((t) => /Can’t enter Duelist yet/.test(t) && /BAB \+6/.test(t)), sim.rows[0].issues.join(' | '));
});

test('prestige timeline finds the earliest level', () => {
  const ch = hero({ abil: { dex: 13, int: 13 }, classes: [['fighter', 1]], ranks: { tumble: 5, perform: 3 }, feats: ['dodge', 'mobility', 'weapon-finesse'] });
  const plan = Array.from({ length: 6 }, () => ({ cls: 'fighter' }));
  const row = P().prestigeTimeline(ch, plan).find((x) => x.e.id === 'duelist');
  assert.equal(row.at, 7, 'BAB +6 at fighter 6, so duelist at level 7');
});

test('rules check: a feat without its prerequisite, and skill ranks over max', () => {
  const ch = hero({ abil: { str: 10 }, classes: [['fighter', 1]], ranks: { climb: 9, listen: 3 }, feats: ['power-attack'] });
  const list = P().issues(ch, V(ch)).map((x) => x.text);
  assert.ok(list.some((t) => /Power Attack needs/.test(t)), list.join(' | '));
  assert.ok(list.some((t) => /Climb has 9 ranks; the most at level 1 is 4/.test(t)), list.join(' | '));
  assert.ok(list.some((t) => /Listen has 3 ranks; the most at level 1 is 2 \(cross-class\)/.test(t)), list.join(' | '));
});

test('rules check: DM allowed hides an issue from the count', () => {
  const ch = hero({ abil: { str: 10 }, classes: [['fighter', 1]], feats: ['power-attack'] });
  ch.d35.flags.ruleOk = { 'feat:power-attack': true };
  assert.equal(P().openIssues(ch, V(ch)).length, 0);
});

test('the sheet header shows the planner button', () => {
  const ch = hero({ classes: [['fighter', 1]] });
  const html = app.w.Sheet35.headCard(ch, V(ch));
  assert.match(html, /data-plan-open/);
});

test('the planner window opens, adds a level and shows each tab', async () => {
  const { w } = app, A = w.App;
  const ch = hero({ abil: { str: 14 }, classes: [['fighter', 2]] });
  A.chars && A.chars.set ? A.chars.set(ch.id, ch) : null;
  A.ch = ch; A.V = V(ch);
  await P().open();
  const root = () => w.document.querySelector('#plRoot');
  assert.ok(root(), 'window open');
  assert.match(root().innerHTML, /pl-table/);
  root().querySelector('[data-pl="add"]').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(root().querySelectorAll('select[data-pl="cls"]').length, 1, 'one planned level');
  root().querySelector('[data-pl="tab"][data-v="prestige"]').click();
  assert.match(root().innerHTML, /Earliest level/);
  root().querySelector('[data-pl="tab"][data-v="check"]').click();
  assert.match(root().innerHTML, /pl-issues|follows the 3.5 rules/);
  assert.deepEqual([...app.errors], []);
});

test('monk and ranger bonus feats ignore prerequisites (SRD)', () => {
  const monk = hero({ classes: [['monk', 6]], feats: ['stunning-fist', 'improved-trip'] });
  assert.equal(P().openIssues(monk, V(monk)).length, 0);
  const early = hero({ classes: [['monk', 2]], feats: ['improved-trip'] }); // improved trip is the 6th-level choice
  assert.ok(P().issues(early, V(early)).some((x) => /Improved Trip needs/.test(x.text)));
  const ranger = hero({ classes: [['ranger', 6]], feats: ['improved-two-weapon-fighting'] });
  assert.equal(P().openIssues(ranger, V(ranger)).length, 0);
  const fighter = hero({ classes: [['fighter', 6]], feats: ['improved-trip'] }); // fighters must qualify
  assert.ok(P().issues(fighter, V(fighter)).some((x) => /Improved Trip needs/.test(x.text)));
});
