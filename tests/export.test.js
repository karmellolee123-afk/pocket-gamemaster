// Export tests (app/renderer/js/export35.js): the stat block and printable sheet use the sheet's own numbers.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

let app;
test.before(async () => { app = await loadApp(); });
test.after(() => app && app.close());

test('stat block matches the sheet', () => {
  const { w } = app, ch = w.App.ch, V = w.Engine.compute(ch), st = (k) => V.stats[k].value;
  const sb = w.Export35.statBlock(ch, V);
  const sgn = (v) => (v >= 0 ? '+' : '-') + Math.abs(v);
  assert.match(sb, new RegExp('^' + ch.name));
  assert.ok(sb.includes('Armor Class: ' + st('ac') + ', touch ' + st('touch') + ', flat-footed ' + st('ff')));
  assert.ok(sb.includes('Saves: Fort ' + sgn(st('fort')) + ', Ref ' + sgn(st('ref')) + ', Will ' + sgn(st('will'))));
  assert.ok(sb.includes('Base Attack/Grapple: ' + sgn(st('bab')) + '/' + sgn(st('grapple'))));
  assert.match(sb, /Abilities: Str \d+, Dex \d+, Con \d+, Int \d+, Wis \d+, Cha \d+/);
  assert.match(sb, /Feats: /);
});

test('printable sheet is a full page with the key numbers', () => {
  const { w } = app, ch = w.App.ch, V = w.Engine.compute(ch);
  const html = w.Export35.printHTML(ch, V);
  assert.match(html, /^<!DOCTYPE html>/);
  assert.ok(html.includes(ch.name));
  for (const h of ['Abilities', 'Hit points', 'Armor class', 'Saves', 'Attacks', 'Skills', 'Feats', 'Equipment']) assert.ok(html.includes('<h2>' + h + '</h2>'), h);
  assert.ok(!/<img src=""/.test(html), 'no empty picture');
});

test('the sheet header has the export button', () => {
  const { w } = app, ch = w.App.ch;
  assert.match(w.Sheet35.headCard(ch, w.Engine.compute(ch)), /data-export-open/);
});
