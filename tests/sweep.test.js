// Whole-app sweep: open every page in the menu (every tab and sub-page, Game Master included), every Settings
// category, the Field and the Campfire, and fail on any script error, error message on the page or blank page.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

let app;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test.before(async () => {
  app = await loadApp();
  const doc = app.w.document;
  const sample = [...doc.querySelectorAll('#modalRoot button')].find((x) => /sample/i.test(x.textContent));
  if (sample) sample.click();
  for (let i = 0; i < 60 && !(app.w.App.ch && doc.querySelector('[data-rpg-group]')); i++) await wait(50);
});
test.after(() => app && app.close());

const pageErrors = () => {
  const b = app.w.document.getElementById('board');
  const txt = (b && b.textContent) || '';
  const bad = /\bundefined\b|\bNaN\b|\[object Object\]|TypeError|ReferenceError|is not a function|Cannot read prop/i.exec(txt);
  return { empty: txt.trim().length < 20, bad: bad ? txt.slice(Math.max(0, bad.index - 60), bad.index + 60) : null };
};

test('every page in the menu opens without errors (DM mode on, so the Game Master pages count)', async () => {
  const N = app.w.RPGNav, problems = [];
  app.w.App.settings.dm = true; app.w.Foundry = app.w.Foundry || {}; app.w.Foundry.dmAllowed = () => true;
  const routes = [];
  for (const g of N.nav) for (const [r] of g.links || []) if (!routes.includes(r)) routes.push(r);
  for (const r of routes) {
    const before = app.errors.length; let thrown = null;
    try { N.go(r); } catch (e) { thrown = e; }
    await wait(120);
    if (/^dm:/.test(r) && !/^dm/.test(N.route())) problems.push(r + ': Game Master page did not open (went to ' + N.route() + ')');
    const p = pageErrors();
    const errs = app.errors.slice(before);
    if (thrown || errs.length || p.bad || p.empty) problems.push(r + ': ' + [thrown && String(thrown), ...errs, p.bad && 'page shows "' + p.bad + '"', p.empty && 'blank page'].filter(Boolean).join(' | '));
  }
  assert.deepEqual(problems, [], problems.join('\n'));
});

test('every Settings category opens without errors', async () => {
  const UI = app.w.UI, problems = [];
  app.w.RPGNav.go('settings'); await wait(100);
  for (const c of UI.SETTINGS_CATS) {
    const before = app.errors.length;
    UI.state.setCat = c.id; let thrown = null;
    try { app.w.App.render(); } catch (e) { thrown = e; }
    await wait(80);
    const p = pageErrors(), errs = app.errors.slice(before);
    if (thrown || errs.length || p.bad) problems.push(c.id + ': ' + [thrown && String(thrown), ...errs, p.bad].filter(Boolean).join(' | '));
  }
  assert.deepEqual(problems, [], problems.join('\n'));
});

test('every sheet sub-view opens without errors', async () => {
  const UI = app.w.UI, problems = [];
  const views = ['overview', 'table', 'classes', 'skills', 'story', 'feats', 'spells', 'companions', 'combat'];
  for (const v of views) {
    const before = app.errors.length; let thrown = null;
    try { UI.state.tab = 'sheet'; UI.state.s35 = v; app.w.App.render(); } catch (e) { thrown = e; }
    await wait(80);
    const p = pageErrors(), errs = app.errors.slice(before);
    if (thrown || errs.length || p.bad) problems.push(v + ': ' + [thrown && String(thrown), ...errs, p.bad].filter(Boolean).join(' | '));
  }
  assert.deepEqual(problems, [], problems.join('\n'));
});
