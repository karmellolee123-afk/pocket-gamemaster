const test = require('node:test');
const assert = require('node:assert/strict');
const {loadApp} = require('./harness');

test('All items exposes unique equipment tiers with working sheet values and tags', async t => {
  const {w,close}=await loadApp();
  t.after(close);
  const {SRD:S,Items35:I}=w;
  await S.load(...S.itemTypes);
  for (const k of S.itemTypes) {
    const rows=S.list(k), count=rows.length;
    assert.equal(new Set(rows.map(e=>e.id)).size,count);
    assert.ok(rows.every(e=>S.itemTags(k,e).length));
    assert.equal(S.list(k).length,count);
  }
  const sword=S.get('weapons','gear-longsword-2');
  assert.equal(sword.cost,'8,315 gp');
  const item=I.srdItem('weapons',sword);
  assert.equal(item.enh,2);
  assert.equal(item.weapon.base,'Longsword');
  assert.ok(I.classify(item).tags.includes('martial'));
  assert.equal(S.get('armor','gear-full-plate-3').acp,-5);
  const bag=S.get('magicItems','tier-bag-of-holding-type-iv');
  assert.equal(I.holdingCap(bag.name),1500);
  assert.equal(I.srdItem('magicItems',bag).weight,60);
  assert.equal(S.get('goods','poison-drow-poison').cost,'75 gp');
  await w.Body35.addItem();
  const input=w.document.querySelector('input[aria-label="Search all items"]');
  assert.ok(input);
  input.value='longsword +2';
  input.dispatchEvent(new w.Event('input'));
  assert.match(w.document.querySelector('#itemMatches').textContent,/Longsword \+2/);
  w.document.querySelector('[data-item-filter="shield"]').click();
  assert.match(w.document.querySelector('#itemMatches').textContent,/0 matches/);
  w.document.querySelector('[data-item-filter="all"]').click();
  assert.match(w.document.querySelector('#itemMatches').textContent,/Longsword \+2/);
});
