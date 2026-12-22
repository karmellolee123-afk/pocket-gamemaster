// The gamemaster's rules lookup (0.3.42): a question finds the right built-in rule, small talk finds nothing, and
// what is sent to the AI holds the rule, the sheet and the whole question even with a small AI memory.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

let app, w;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test.before(async () => {
  app = await loadApp(); w = app.w;
  const sample = [...w.document.querySelectorAll('#modalRoot button')].find((x) => /sample/i.test(x.textContent));
  if (sample) sample.click();
  for (let i = 0; i < 40 && !w.App.ch; i++) await wait(50);
  await w.RuleBook.ready();
});
test.after(() => app && app.close());
const names = async (q, o) => [...(await w.RuleBook.lookup(q, o)).refs].map((r) => r.n);

test('every built-in rules file loads for the lookup', () => assert.equal(w.RuleBook.missing().length, 0));

for (const [q, want, says] of [
  ['how does grapple work?', 'Starting a Grapple', /melee touch attack/],
  ['how do I graple someone', 'Starting a Grapple'],
  ['can I take a 5 foot step after casting a spell', 'Take 5-Foot Step'],
  ['what happens at 0 hp', 'Disabled (0 Hit Points)'],
  ['do I provoke an AoO when I stand up', 'Stand Up', /attacks? of opportunity/],
  ['how does dual wielding work', 'Two-Weapon Fighting'],
  ['do two morale bonuses stack', 'Combining Magical Effects'],
  ['how do I cast defensively', 'Concentration'],
  ['how do I coup de grace', 'Helpless Defenders', /full-round action/],
  ['does fireball allow a save', 'Fireball', /Reflex half/],
  ['how does Power Attack work with a two-handed weapon', 'Power Attack', /twice the number/],
  ['what does the light spell do', 'Light'],
  ['what does being shaken do', 'Shaken', /–2 penalty/],
  ['how does turning undead work', 'Turning Checks'],
  ['tell me about trolls', 'Troll'],
]) test('finds the rule: ' + q, async () => {
  const r = await w.RuleBook.lookup(q);
  assert.ok(r.refs.some((x) => x.n === want), want + ' in ' + r.refs.map((x) => x.n).join(' | '));
  if (says) assert.match(r.text, says);
  assert.ok(r.text.length <= 5600, 'fits: ' + r.text.length);
});

test('small talk looks nothing up', async () => {
  for (const q of ['hello there!', 'thanks', 'tell me a joke', 'what should I name my horse', 'what should I do this turn']) assert.deepEqual(await names(q), [], q);
});

test('a right-click question looks up its subject, not the numbers the app adds', async () => {
  assert.deepEqual(await names('Tell me about “Wholeness of Body” on my sheet: what does it do for me and when should I use it?\n\nWhat the app shows for it:\nGrapple fireball troll'), ['Monk: Wholeness of Body (Su)']);
});

test('a follow-up uses the question before it', async () => {
  assert.ok((await names('can I cast a spell while doing that?', { previous: 'how does grapple work?' })).some((n) => /Grappl/.test(n)));
  assert.deepEqual(await names('thanks', { previous: 'how does grapple work?' }), []);
});

test('book-only entries say the text is not in the app', async () => {
  const r = await w.RuleBook.lookup('how does Death Mark work');
  assert.match(r.text, /only has this listing/); assert.match(r.text, /Tome of Battle p\. 52/);
});

test('Unearthed Arcana stays out unless asked for or turned on', async () => {
  assert.ok(!/Unearthed/.test((await w.RuleBook.lookup('how does natural healing work')).text));
  assert.ok((await names('how do gestalt characters work')).some((n) => /Gestalt/.test(n)));
});

test('every reference opens a real entry', async () => {
  for (const q of ['how does grapple work?', 'what is evasion', 'what does a cloak of resistance do', 'tell me about trolls']) for (const r of (await w.RuleBook.lookup(q)).refs) assert.ok(w.SRD.get(r.k, r.id), r.k + ' ' + r.id);
});

test('with a small AI memory the question, the rule and the ability asked about all still fit', () => {
  const ch = JSON.parse(JSON.stringify(w.App.ch));
  for (let i = 0; i < 40; i++) ch.features.push(Object.assign({}, ch.features[0], { id: 'x' + i, name: 'Grapple trick ' + i, desc: 'grapple words '.repeat(80), on: false }));
  const V = w.Engine.compute(ch), q = 'how does grapple work?', system = 's'.repeat(2500);
  for (const context of [4096, 8192, 16384]) {
    const rules = 'R'.repeat(w.GM.rulesRoom(context)), p = w.GM.prompt(ch, V, q, { rules, history: 'h'.repeat(9000), system, context });
    assert.ok(p.endsWith('Player: ' + q)); assert.ok(p.includes(rules)); assert.match(p, /Relevant abilities from the sheet:\n- Grapple trick/);
    assert.ok(p.length + system.length <= (Math.min(8192, context) - 700) * 3.2 + 200, context + ': ' + p.length);
  }
});

test('asking sends the rule to the AI and shows what was looked up; clicking opens it', async () => {
  let sent = null;
  w.__PG_MOCK_AI = { status: async () => ({ ready: true, power: 'ondemand', context: 8192, models: [] }), ask: async (r) => { sent = r; return { text: 'You grab them.' }; } };
  await w.App.runCommand('how does grapple work?');
  assert.match(w.document.querySelector('#gmWin').textContent, /You grab them/, 'the answer is on screen');
  assert.match(sent.prompt, /Rulebook text \(D&D 3\.5\):[\s\S]*melee touch attack/); assert.match(sent.system, /not your memory/);
  const btn = [...w.document.querySelectorAll('[data-gm-ref]')].find((b) => b.textContent === 'Starting a Grapple');
  assert.ok(btn, 'reference button'); btn.click(); await wait(100);
  assert.match(w.document.querySelector('#modalRoot').textContent, /Starting a Grapple[\s\S]*melee touch attack/);
});

test('the chat window stays while you change pages, and closes', async () => {
  const tab = w.UI.state.tab; w.UI.ensurePanel('gm'); assert.equal(w.UI.state.tab, tab, 'asking does not change the page');
  w.App.render(); assert.ok(w.document.querySelector('#gmWin [data-gm-input]'));
  w.document.querySelector('[data-gm-close]').click(); assert.equal(w.document.querySelector('#gmWin'), null);
});

test('without the AI, the rules found are still shown', async () => {
  w.__PG_MOCK_AI = { status: async () => ({ ready: false, power: 'ondemand', context: 8192, models: [] }), ask: async () => { throw new Error('no'); } };
  await w.GM.ask('how does flanking work?');
  const last = w.App.ch.gm.log.at(-1); assert.equal(last.err, 'no_model'); assert.equal(last.refs[0].n, 'Flanking');
});
