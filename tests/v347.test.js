// 0.3.47: the class line follows the real classes; shortcut strip + rebindable keys.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

let app;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const kd = (k, target) => (target || app.w.document.body).dispatchEvent(new app.w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
test.before(async () => {
  app = await loadApp();
  const doc = app.w.document;
  const sample = [...doc.querySelectorAll('#modalRoot button')].find((x) => /sample/i.test(x.textContent));
  if (sample) sample.click();
  for (let i = 0; i < 60 && !(app.w.App.ch && doc.querySelector('[data-rpg-group]')); i++) await wait(50);
  try { app.w.localStorage.removeItem('pgm-keys'); } catch (e) { /* */ }
});
test.after(() => app && app.close());

test('the line under the name follows the classes on the sheet', async () => {
  const A = app.w.App, d = A.ch.d35;
  A.ch.subtitle = 'Sample character · Human Monk 8'; delete A.ch.subtitleCustom; // an old saved line
  A.edit(() => { d.classes[0].level = 9; });
  await wait(20);
  assert.match(A.ch.subtitle, /Monk 9/);
  assert.doesNotMatch(A.ch.subtitle, /Sample character/);
  assert.match(app.w.document.getElementById('charSub').textContent, /Monk 9/);
  A.edit(() => { d.classes[0].level = 8; });
});

test('gestalt shows the two sides with //', () => {
  const D = app.w.D35;
  const ch = { d35: { race: { name: 'Red Oni' }, flags: { gestalt: true }, classes: [{ name: 'Valtarran', level: 3 }, { name: 'Fighter', level: 3, side: 'B' }, { name: 'Rogue', level: 1, side: 'A' }] } };
  assert.equal(D.classLine(ch), 'Red Oni Valtarran 3 / Rogue 1 // Fighter 3');
  ch.d35.flags.gestalt = false;
  assert.equal(D.classLine(ch), 'Red Oni Valtarran 3 / Fighter 3 / Rogue 1');
});

test('a line the player typed stays; clearing it goes back to automatic', async () => {
  const A = app.w.App, doc = app.w.document;
  const inp = doc.createElement('input'); inp.dataset.ch = 'subtitle'; inp.value = 'The Wandering Fist'; doc.getElementById('board').appendChild(inp);
  inp.dispatchEvent(new app.w.Event('change', { bubbles: true })); inp.dispatchEvent(new app.w.Event('input', { bubbles: true })); await wait(20);
  A.edit(() => { A.ch.d35.classes[0].level = 8; }); await wait(20);
  assert.equal(A.ch.subtitle, 'The Wandering Fist');
  const inp2 = doc.createElement('input'); inp2.dataset.ch = 'subtitle'; inp2.value = ''; doc.getElementById('board').appendChild(inp2);
  inp2.dispatchEvent(new app.w.Event('change', { bubbles: true })); inp2.dispatchEvent(new app.w.Event('input', { bubbles: true })); await wait(20);
  assert.match(A.ch.subtitle, /Monk 8/); if (inp2.isConnected) inp2.remove();
});

test('the top bar shows the page keys and they work as buttons', async () => {
  app.w.UI.render(); await wait(20);
  const bar = app.w.document.getElementById('keysBar');
  assert.ok(bar && !bar.hidden);
  assert.match(bar.textContent, /Bag/); assert.match(bar.textContent, /Quests/);
  bar.querySelector('[data-kgo="quests"]').click(); await wait(50);
  assert.equal(app.w.RPGNav.route(), 'quests');
});

test('a rebound key works and the old one stops', async () => {
  const K = app.w.Keys35, N = app.w.RPGNav;
  N.go('battle'); await wait(30);
  K.set('bag', 'b');
  kd('i'); await wait(40); assert.notEqual(N.route(), 'body:bag', 'old key does nothing');
  kd('b'); await wait(40); assert.equal(N.route(), 'body:bag', 'new key opens the bag');
  assert.match(app.w.document.getElementById('keysBar').textContent, /B/);
  K.reset(); N.go('battle'); await wait(30);
  kd('i'); await wait(40); assert.equal(N.route(), 'body:bag');
});

test('the editor captures a key and swaps on a clash', async () => {
  const K = app.w.Keys35, doc = app.w.document;
  K.edit(); await wait(30);
  doc.querySelector('[data-cap="bag"]').click();
  kd('c'); await wait(30); // c is the character sheet's key
  assert.equal(K.keyFor('bag'), 'c'); assert.equal(K.keyFor('sheet'), 'i');
  assert.match(doc.querySelector('[data-cap="bag"]').textContent, /C/);
  doc.querySelector('[data-cap="next"]').click(); kd('5'); await wait(20);
  assert.equal(K.keyFor('next'), 'n', 'number keys are refused');
  kd('Escape'); await wait(10);
  K.reset(); app.w.UI.closeModal();
  assert.equal(K.keyFor('bag'), 'i');
});

test('? opens the list with a Change keys button', async () => {
  app.w.UI.closeModal(); kd('?'); await wait(30);
  assert.ok(app.w.document.querySelector('[data-keys-edit]'));
  app.w.UI.closeModal();
});

test('"Name said as" shows next to the name in the top bar', async () => {
  const A = app.w.App; if (!A.ch.d35) return;
  A.edit(() => { A.ch.d35.info.pronounce = 'MATH-icks'; }); await wait(20);
  const n = app.w.document.getElementById('charName');
  assert.equal(n.dataset.say, 'MATH-icks'); assert.match(n.title, /MATH-icks/);
  A.edit(() => { A.ch.d35.info.pronounce = ''; }); await wait(20);
  assert.equal(n.dataset.say, '');
});

test('target card: a player sees picture, name, health words and conditions, never AC', async () => {
  const F = app.w.Foundry, doc = app.w.document; const sent = []; const oldSend = F.send; F.send = async (m) => { sent.push(m); return true; };
  F.connected = true;
  F.map = { sceneId: 's1', gm: false, tokens: [{ id: 'tk1', name: 'Goblin Boss', img: 'https://example.com/gob.png', disposition: -1, statuses: [], targeted: true }] };
  F.targetIds = ['tk1']; F.target = { name: 'Goblin Boss', tokenId: 'tk1', health: 'Bloodied', statuses: ['prone'], elevation: 0 };
  app.w.Target35.paint();
  const card = doc.getElementById('targetCard'); assert.ok(card, 'card shows');
  assert.match(card.textContent, /Goblin Boss/); assert.match(card.textContent, /Bloodied/); assert.match(card.textContent, /Prone/);
  assert.doesNotMatch(card.textContent, /AC/);
  assert.ok(card.querySelector('img[src="https://example.com/gob.png"]'));
  assert.ok(card.querySelector('.tgc.foe'));
  card.querySelector('[data-tgc-clear]').click();
  assert.ok(sent.some((m) => m.type === 'target-token' && m.tokenId === null && m.sceneId === 's1'), 'clears in Foundry');
  F.target = null; app.w.Target35.paint();
  assert.equal(doc.getElementById('targetCard'), null, 'card goes away');
  F.send = oldSend;
});

test('target card: the DM sees exact HP and AC, and a count for several targets', () => {
  const F = app.w.Foundry, doc = app.w.document;
  F.connected = true;
  F.map = { sceneId: 's1', gm: true, tokens: [{ id: 'a', name: 'Ogre', img: '', disposition: -1, statuses: ['frightened'], hp: 20, max: 30, ac: 16 }, { id: 'b', name: 'Wolf', img: '', disposition: -1, statuses: [] }] };
  F.targetIds = ['a', 'b']; F.target = { name: 'Ogre', tokenId: null, health: '', statuses: [], elevation: 15 };
  app.w.Target35.paint();
  const t = doc.getElementById('targetCard').textContent;
  assert.match(t, /HP 20\/30/); assert.match(t, /AC 16/); assert.match(t, /\+1 more/); assert.match(t, /flying 15 ft/); assert.match(t, /Frightened/);
  F.target = null; F.connected = false; app.w.Target35.paint();
});

test('token pictures sent by Foundry are used instead of the address', async () => {
  const F = app.w.Foundry, doc = app.w.document;
  const url = 'http://192.168.1.5:30000/tokens/goblin.webp', thumb = 'data:image/webp;base64,AAAA';
  F._handle({ type: 'thumbs', thumbs: { [url]: thumb, 'http://x/bad.png': 'javascript:alert(1)' } });
  assert.equal(F.pic(url), thumb);
  assert.equal(F.pic('http://x/bad.png'), 'http://x/bad.png', 'only real image data is accepted');
  assert.equal(F.pic('http://other/no-thumb.png'), 'http://other/no-thumb.png');
  F.connected = true;
  F.map = { sceneId: 's1', gm: false, tokens: [{ id: 'g1', name: 'Goblin Boss', img: url, disposition: -1, statuses: [] }] };
  F.targetIds = ['g1']; F.target = { name: 'Goblin Boss', tokenId: 'g1', health: '', statuses: [], elevation: 0 };
  app.w.Target35.paint();
  assert.ok(doc.querySelector('#targetCard img[src="' + thumb + '"]'), 'the card uses the picture Foundry sent');
  assert.match(app.w.MapList.html(), /data:image\/webp;base64,AAAA/, 'the map list does too');
});

test('an attack roll card shows who you are attacking', async () => {
  const doc = app.w.document;
  const res = { kind: 'attack', label: 'Longsword', hits: [{ d20: 12, bonus: 8, total: 20, dmg: { total: 7, rows: [] }, rows: [], types: [], confirm: {} }] };
  try { app.w.Dice.show(res, { big: false }); } catch (e) { console.log('SHOWERR', e.message); }
  const card = [...doc.querySelectorAll('.rollcard')].pop();
  assert.ok(card, 'card drawn'); assert.match(card.innerHTML, /rc-tgt/); assert.match(card.textContent, /Goblin Boss/);
  assert.ok(card.querySelector('.rc-tgt img[src^="data:image/webp"]'));
  app.w.Foundry.target = null; app.w.Foundry.connected = false; app.w.Target35.paint();
});
