const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { loadApp } = require('./harness');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
test('item catalogs have unique IDs, numeric bonuses and consistent variant and spell costs', () => {
  const catalogs = {};
  for (const type of ['weapons','armor','goods','magicItems','spellItems','specialMagic']) {
    const source = fs.readFileSync(path.join(__dirname,'../app/renderer/data/srd',type+'.js'),'utf8');
    const rows = catalogs[type] = JSON.parse(source.slice(source.indexOf(']=')+2).replace(/;\s*$/,''));
    const ids = new Set();
    for (const item of rows) {
      assert.ok(item.name?.trim() && item.id && !ids.has(item.id), type+' '+item.name);
      ids.add(item.id);
      assert.doesNotMatch(item.name, /\+\s*[IVX]+\b/);
      assert.doesNotMatch([item.cost,item.price,item.text,item.desc].join(' '), /\b(undefined|NaN|null)\b/);
      assert.ok(item.referenceOnly || item.text || item.desc || item.price || item.cost || item.dmgM || item.bonus, item.name);
    }
  }
  const magic = new Map(catalogs.magicItems.map(i=>[i.id,i]));
  for (const v of magic.values()) {
    if (!v.variantOf) continue;
    const base = magic.get(v.variantOf);
    assert.ok(base, v.name);
    if (/^\+\d+$/.test(v.variant)) {
      assert.ok(v.name.includes(v.variant),v.name);
      assert.ok(base.price.replace(/(\d) \(/g,'$1 gp (').includes(v.price+' ('+v.variant+')'),v.name);
    }
  }
  for (const v of catalogs.spellItems) {
    if (v.spellLevel==null) continue;
    assert.ok(v.name.includes(v.spell) && v.text.includes('caster level '+v.cl),v.name);
    const expected = Math.max(0.5,v.spellLevel)*v.cl*({scroll:25,wand:750,potion:50}[v.kind]);
    assert.equal(Number(v.price.replace(/,/g,'').split(' ')[0]),expected,v.name);
  }
});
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
  assert.equal(d.querySelector('.session-launch'), null);
  a.RPGNav.go('sheet:table');
  assert.equal(a.RPGNav.route(),'sheet:overview');
  assert.equal(d.querySelector('[data-rpg-route="sheet:table"]'),null);
  assert.equal(a.Items35.numeric('Sword +IV'),'Sword +4');
  await a.SRD.load('magicItems');
  assert.equal(a.SRD.get('magicItems','variant-ring-of-protection-3').price,'18,000 gp');
  assert.match(a.SRD.get('magicItems','variant-bracers-of-armor-2').text,/^\+2 armor bonus/);
  assert.equal(a.Items35.numeric('Bag of Holding Type II'),'Bag of Holding Type II');
  a.RPGNav.go('chronicle');
  assert.equal(a.RPGNav.route(), 'notes');
  d.querySelector('[data-session-open="Overview"]').click();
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
    if (clean.appraisal) {
      assert.equal(to,'a');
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
  const shops=a.SessionTable;
  const onePlat={pp:1,gp:0,sp:0,cp:0};
  assert.equal(shops.quote(onePlat,1,'cp'),null);
  assert.equal(shops.quote(onePlat,1001,'any'),null);
  assert.equal(shops.quote(onePlat,75,'any').gp,9);
  assert.equal(shops.quote(onePlat,75,'any').cp,5);
  assert.equal(shops.quote({cp:15},15,'cp').cp,0);
  assert.equal(shops.shopLabel(),'No shops available');
  const scene=()=>({sceneId:'camp',tokens:[{name:'Nara',pc:false,hidden:false}]});
  a.Foundry.map=scene();
  dm.Foundry.map=scene();
  await act(dm,'merchant','',{merchant:'Nara',coin:'any'});
  await act(dm,'ware','',{seller:'Nara',item:'Opal +II',cost:'0.25',qty:'3',dc:'5',secret:'Frost rune',rarity:'Rare'});
  assert.equal(shops.shopLabel(),'Nara’s Shop');
  dm.RPGNav.go('dm:shops');
  assert.ok(dm.document.querySelector('[data-session-open="Shop"]'));
  dm.SessionBook.open('Shop');
  assert.ok(dm.document.querySelector('#merchant'));
  assert.ok(dm.document.querySelector('#srdResults'),'rulebook picker shows for the DM');
  await Promise.all(['goods','weapons','armor','magicItems'].map(k=>dm.SRD.load(k)));
  const swords=dm.SessionTable.srdList('longsword','weapons');
  const sword=swords.find(x=>x.name==='Longsword');
  assert.ok(sword && sword.gp===15,'longsword is 15 gp');
  const rope=dm.SessionTable.srdList('rope','goods')[0];
  assert.ok(rope,'gear is searchable');
  assert.ok(dm.SessionTable.srdList('','magicItems').every(x=>x.gp>0),'no bonus-only prices');
  dm.SessionTable._sel.set(sword.id,{...sword,qty:2});
  dm.SessionTable._sel.set(rope.id,{...rope,qty:5});
  const srdBefore=ledger.wares.length;
  await act(dm,'srd-add','',{srdSeller:'Nara',srdRate:'50',srdDays:'0'});
  assert.equal(ledger.wares.length,srdBefore+2,'both picks added in one go');
  const added=ledger.wares.slice(srdBefore);
  const s2=added.find(x=>x.name==='Longsword');
  assert.equal(s2.qty,2);
  assert.equal(s2.price,750,'half price = 7.5 gp');
  assert.equal(dm.SessionTable._sel.size,0,'picks cleared after adding');
  for(const w of added)await act(dm,'remove',w.id);
  assert.equal(ledger.wares.length,srdBefore);
  dm.document.querySelector('#session').close();
  a.SessionBook.open('Shop');
  assert.match(d.querySelector('#session').textContent,/Opal \+2/);
  assert.doesNotMatch(d.querySelector('#session').textContent,/Frost rune/);
  d.querySelector('#session').close();
  assert.equal(ledger.wares[0].name,'Opal +2');
  assert.ok(!JSON.stringify(ledger).includes('Frost rune'));
  assert.equal(ledger.wares[0].dc,undefined);
  const id=ledger.wares[0].id;
  a.Foundry.map.tokens[0].hidden=true;
  assert.equal(shops.shopLabel(),'No shops available');
  a.Foundry.map=scene();
  A.ch.d35.gear.coins={...onePlat};
  const purchase=()=>act(a,'purchase',id,{['count-'+id]:'2'});
  dm.Foundry.map.tokens=[];
  await purchase();
  assert.equal(coins(),1000);
  assert.equal(A.ch.d35.gear.coins.pp,1);
  dm.Foundry.map=scene();
  await act(dm,'publish');
  await purchase();
  assert.equal(coins(),950);
  assert.equal(ledger.wares[0].qty,1);
  const gem=A.ch.d35.gear.items.at(-1);
  assert.equal(gem.qty,2);
  A.ch.d35.skills.appraise={ranks:0};
  assert.equal(shops.canAppraise(gem),false);
  A.ch.d35.skills.appraise.ranks=1;
  dm.Foundry.party[0].skills={Appraise:10,'Craft (Smithing)':10};
  await shops.appraise(gem.id);
  assert.equal(A.ch.d35.gear.items.at(-1).appraisal,'Frost rune');
  assert.equal(shops.canAppraise(A.ch.d35.gear.items.at(-1)),false);
  await act(dm,'commission','',{jobname:'Forge',jobdc:'5',steps:'2',crafter:JSON.stringify(['a','Craft (Smithing)'])});
  const job=ledger.jobs[0];
  assert.equal(job.dc,undefined);
  const work={fromUserId:'a',payload:{kind:'party-request',id:ledger.id,op:'craft',job:job.id,turn:0}};
  await dm.SessionTable.request({...work,fromUserId:'b'});
  assert.equal(ledger.jobs[0].done,0);
  await dm.SessionTable.request(work);
  await dm.SessionTable.request(work);
  assert.equal(ledger.jobs[0].done,1);
  await act(dm,'merchant','',{merchant:'Nara',coin:'cp'});
  assert.equal(shops.quote({gp:20},25,'cp'),null);
  let warning='';
  await shops.action('purchase',id,{val:()=> '1',draw:()=>{},warn:m=>{warning=m;}});
  assert.match(warning,/Copper only/);
  assert.equal(coins(),950);
  await act(dm,'toggle-shop','Nara');
  assert.equal(shops.shopLabel(),'No shops available');
  await act(dm,'toggle-shop','Nara');
  assert.equal(shops.shopLabel(),'Nara’s Shop');
  const bag={id:'testbag',name:'Pouch',container:{cap:3}};
  const items=A.ch.d35.gear.items;
  items.push(bag,{id:'testa',name:'A',weight:2},{id:'testb',name:'B',weight:2});
  const ids=['testa','testb'];
  assert.throws(()=>a.Wave2.moveMany(ids,bag.id),/limit/);
  assert.ok(items.slice(-2).every(i=>!i.in));
  bag.container.cap=4;
  a.Wave2.moveMany(ids,bag.id);
  assert.ok(A.ch.d35.gear.items.slice(-2).every(i=>i.in===bag.id));
  assert.throws(()=>a.Wave2.moveMany([bag.id],bag.id),/itself/);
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
    assert.deepEqual(routes, id === 'gilded' ? [] : ['sheet:skills', 'sheet:spells', 'body:bag', 'journal', 'srd']);
    if (id !== 'gilded') for (const group of w.RPGNav.visible()) {
      assert.equal(menu.querySelectorAll('[data-destination=' + group.id + ']').length, 1);
    }
  }
  w.RPGNav.go('notes');
  d.querySelector('[data-session-open="Journal"]').click();
  assert.ok(d.querySelector('#session').open);
  d.querySelector('#session').close();
  assert.deepEqual(app.errors, []);
});
