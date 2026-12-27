const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { loadApp } = require('./harness');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
test('daily versions rotate and rescue a damaged primary and backup', (t) => {
  const store = require('../app/main/store');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pocket-history-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  store.init({ getPath: () => root });
  const file = path.join(store.dataDir(), 'Characters');
  const save = (i) => store.saveCharacter('hero', JSON.stringify({ id: 'hero', name: 'Hero ' + i }));
  save(1);
  const dir = path.join(file, 'History', 'hero');
  fs.mkdirSync(dir, { recursive: true });
  for (let n = 1; n <= 8; n++) fs.writeFileSync(path.join(dir, '2000-01-0' + n + '.json'), '{}');
  save(2);
  save(3);
  assert.equal(store.history('hero').length, 7);
  assert.equal(JSON.parse(store.readVersion('hero', store.history('hero')[0])).name, 'Hero 1');
  assert.equal(store.readVersion('hero', '../../hero'), null);
  assert.throws(() => store.saveCharacter('hero', '{"id":"other"}'));
  for (const f of ['hero.json', 'hero.bak.json']) fs.writeFileSync(path.join(file, f), '{');
  assert.equal(JSON.parse(store.listCharacters()[0]).name, 'Hero 1');
  store.removeCharacter('hero');
  assert.equal(store.history('hero').length, 0);
});
test('session workspace, AI boundaries, party votes and durable receipts', async (t) => {
  const { grant } = await import('../foundry-module/pocket-gamemaster/scripts/permissions.mjs');
  async function setup(id) {
    const app = await loadApp();
    t.after(() => app.close());
    const w = app.w;
    const d = w.document;
    w.CSS ||= { escape: String };
    d.querySelector('dialog').showModal = function () {
      this.open = true;
    };
    d.querySelector('dialog').close = function () {
      this.open = false;
    };
    [...d.querySelectorAll('#modalRoot button')].find((x) => /sample/i.test(x.textContent))?.click();
    for (let i = 0; i < 60 && !w.App.ch; i++) await wait(50);
    w.Foundry.connected = true;
    w.Foundry.status = { userId34: id, isGM: id === 'dm', world: 'Test' };
    w.Foundry.canSync34 = () => true;
    w.Foundry.dmAllowed = () => true;
    w.App.settings.dm = id === 'dm';
    return w;
  }
  const dm = await setup('dm'),
    a = await setup('a');
  const A = a.App,
    d = a.document;
  d.querySelector('.session-launch').click();
  assert.match(d.querySelector('#session').textContent, /Recent events/);
  d.querySelector('[data-op=new]').click();
  d.querySelector('#title').value = 'Raven';
  d.querySelector('#body').value = 'silver lantern';
  d.querySelector('#memory').checked = true;
  d.querySelector('[data-op=save]').click();
  assert.equal(A.ch.sessionBook.entries.length, 1);
  A.ch.sessionBook.entries.push({ type: 'Secret', memory: true, title: 'hidden secret', body: 'never disclose' });
  const prompt = a.GM.prompt(A.ch, A.V, 'Who is Raven?');
  assert.match(prompt, /silver lantern/);
  assert.doesNotMatch(prompt, /never disclose/);
  assert.equal(a.SessionBook.chance(2, 99), 5);
  assert.equal(a.SessionBook.chance(30, 2), 95);
  const gear = JSON.stringify(A.ch.d35.gear);
  for (const i of A.ch.d35.gear.items.slice(0, 2)) a.SessionBook.compare(i.id);
  assert.equal(JSON.stringify(A.ch.d35.gear), gear);
  let last,
    receipt,
    drop = true,
    ledger;
  dm.Foundry.party = [
    { userId: 'a', active: true },
    { userId: 'b', active: true },
  ];
  dm.Foundry.sendGM = async (p, to) => {
    const clean = grant(structuredClone(p));
    if (clean.partyLedger) {
      ledger = clean.partyLedger;
      a.SessionTable.receive(clean);
    }
    if (clean.partyReceipt) {
      assert.equal(to, 'a');
      receipt = clean;
      if (!drop) a.SessionTable.receive(clean);
    }
    return { ok: true };
  };
  a.Foundry.send = async (m) => {
    if (m.payload?.kind === 'party-request') {
      last = { ...m, fromUserId: 'a', fromUser: 'Alice' };
      await dm.SessionTable.request(last);
    }
    return 1;
  };
  const act = (w, k, v = '', fields = {}) =>
    w.SessionTable.action(k, v, { val: (key) => fields[key] || '', draw: () => {}, warn: assert.fail });
  await act(dm, 'poll', '', { question: 'Where?', options: 'Inn,Mines' });
  await act(a, 'vote', '0');
  await act(a, 'vote', '1');
  assert.deepEqual(
    ledger.poll.choices.map((x) => x.count),
    [0, 1],
  );
  assert.equal(ledger.poll.votes, undefined);
  await act(dm, 'stock', '', { item: 'Compass', cost: '1', qty: '1' });
  const coins = () => a.Casino35.purseCp(A.ch),
    before = coins();
  await act(a, 'purchase', ledger.stock[0].id);
  assert.equal(coins(), before - 100);
  assert.ok(A.ch.partyPending);
  a.Foundry.status.world = 'Other';
  a.SessionTable.receive(receipt);
  assert.ok(A.ch.partyPending);
  a.Foundry.status.world = 'Test';
  drop = false;
  await act(a, 'retry');
  await dm.SessionTable.request(last);
  a.SessionTable.receive(receipt);
  assert.equal(A.ch.d35.gear.items.filter((x) => x.name === 'Compass').length, 1);
  assert.equal(ledger.stock[0].qty, 0);
  assert.equal(coins(), before - 100);
  await act(a, 'purchase', ledger.stock[0].id);
  assert.equal(coins(), before - 100);
  await act(a, 'deposit', '', { deposit: '1.01' });
  await act(dm, 'split');
  assert.equal(ledger.balance, 1);
  await act(a, 'collect');
  assert.equal(coins(), before - 151);
  assert.equal(A.ch.partyPending, undefined);
  await act(dm, 'stock', '', { item: 'Key', cost: '0', qty: '1' });
  const prize = ledger.stock.at(-1).id;
  await act(dm, 'end');
  await act(dm, 'contest', prize);
  await act(a, 'vote', '0');
  await dm.SessionTable.request({ ...last, fromUserId: 'b', payload: { ...last.payload, choice: 1 } });
  await act(dm, 'end');
  assert.equal(ledger.stock.at(-1).reserved, 'a');
  A.ch.d35.gear.items.push({ id: 'supply', name: 'Canvas', qty: 2, wt: '3', desc: 'Coarse fabric' });
  await act(a, 'store', 'supply');
  assert.ok(!A.ch.d35.gear.items.some((x) => x.id === 'supply'));
  const bundle = ledger.stock.at(-1);
  assert.equal(bundle.qty, 2);
  await act(a, 'purchase', bundle.id);
  assert.equal(ledger.stock.at(-1).qty, 1);
  assert.equal(A.ch.d35.gear.items.at(-1).desc, 'Coarse fabric');
  const t1 = { stock: [{ period: 30, due: 60, initial: 4, qty: 1 }] };
  assert.equal(dm.SessionTable.restock(t1, 59), false);
  dm.SessionTable.restock(t1, 100);
  assert.equal(t1.stock[0].qty, 4);
  assert.equal(t1.stock[0].due, 120);
  A.ch.buybacks = [{ cp: 10, items: [{ id: 'old', name: 'Old rope', junk: true }] }];
  assert.ok(a.SessionBook.buyback(0));
  assert.equal(a.SessionBook.buyback(0), false);
  assert.equal(coins(), before - 161);
  assert.match(
    a.SessionBook.summarize([{ text: 'Took 4 damage' }, { text: 'Took 7 of 9 cold' }], []),
    /Damage taken · 11/,
  );
});
test('party validator strips private vote state, excessive fields and unsafe totals', async () => {
  const { grant } = await import('../foundry-module/pocket-gamemaster/scripts/permissions.mjs');
  const input = {
    partyLedger: {
      id: 'public',
      balance: -1,
      receipts: { private: true },
      shares: { 'u-alice': 42, bad: 88 },
      poll: { id: 'vote', question: 'Where?', votes: { name: 1 }, choices: [{ label: 'a', count: -1 }] },
      stock: [{ name: 'x'.repeat(100), id: 'stock', qty: Infinity, price: -1, effects: ['test'] }],
    },
  };
  const { partyLedger: t } = grant(input);
  assert.equal(t.poll.votes, undefined);
  assert.equal(t.receipts, undefined);
  assert.equal(t.poll.choices[0].count, 0);
  assert.equal(t.stock[0].effects, undefined);
  assert.equal(t.stock[0].qty, 0);
  assert.equal(t.stock[0].name.length, 80);
  assert.equal(t.balance, 0);
  assert.deepEqual(t.shares, { 'u-alice': 42 });
});
test('interface switcher preserves overrides, follows visible routes and restores classic', async (t) => {
  const app = await loadApp();
  t.after(() => app.close());
  const w = app.w,
    d = w.document;
  [...d.querySelectorAll('#modalRoot button')].find((b) => /sample/i.test(b.textContent)).click();
  for (let i = 0; i < 60 && !w.App.ch; i++) await wait(50);
  const menu = d.querySelector('#layout-menu');
  menu.showModal = () => {
    menu.open = true;
  };
  menu.close = () => {
    menu.open = false;
  };
  w.App.ch.theme = { accent: '#116688' };
  for (const id of ['riot', 'clover', 'vault', 'codex', 'orbit', 'gilded']) {
    w.InterfaceLayouts.picker();
    d.querySelector('[data-design=' + id + ']').click();
    await wait(60);
    assert.equal(w.App.ch.theme.skin, id);
    if (id !== 'gilded') {
      assert.equal(w.InterfaceLayouts.menu(), true);
      assert.ok(menu.open);
      menu.querySelector('[data-destination=arms]').focus();
      assert.ok(!menu.querySelector('[data-art=arms]').hidden);
      assert.equal(menu.querySelectorAll('figure:not([hidden])').length, 1);
      menu.querySelector('[data-return]').click();
      assert.ok(!menu.open);
    } else assert.equal(w.InterfaceLayouts.menu(), false);
    assert.equal(w.App.ch.theme.accent, '#116688');
    const routes = [...d.querySelectorAll('#interface-routes [data-rpg-route]')].map(b => b.dataset.rpgRoute);
    assert.deepEqual(routes, id === 'gilded' ? [] : ['sheet:skills', 'sheet:spells', 'body:bag', 'quests', 'srd']);
    if (id !== 'gilded') for (const group of w.RPGNav.visible()) {
      assert.equal(menu.querySelectorAll('[data-destination=' + group.id + ']').length, 1);
    }
  }
  d.querySelector('.session-launch').click();
  assert.ok(d.querySelector('#session').open);
  d.querySelector('#session').close();
  assert.deepEqual(app.errors, []);
});
