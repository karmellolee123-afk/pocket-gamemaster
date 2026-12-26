// Bug hunter (not part of the normal test run): on every page, click every button that isn't destructive,
// close whatever opened, and record any button whose click throws a script error. Run: node fuzz-buttons.js
const { loadApp } = require('./harness');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SKIP = /delete|remove|reset|clear|drop|forget|wipe|erase|sell|discard|uninstall|restore|import|export|download|upload|backup|print|quit|close app|sign|publish|level up|undo|redo|new character|rest|campfire|end fight|next round|ask|ai\b|describe with|×|✕/i;
(async () => {
  const app = await loadApp(); const w = app.w, doc = w.document;
  const sample = [...doc.querySelectorAll('#modalRoot button')].find((x) => /sample/i.test(x.textContent)); if (sample) sample.click();
  for (let i = 0; i < 60 && !(w.App.ch && doc.querySelector('[data-rpg-group]')); i++) await wait(50);
  w.App.settings.dm = true; w.Foundry.dmAllowed = () => true;
  w.confirm = () => false; w.alert = () => {}; w.prompt = () => null;
  if (w.UI) { w.UI.confirm = async () => false; w.UI.prompt = async () => null; }
  const routes = []; for (const g of w.RPGNav.nav) for (const [r] of g.links || []) if (!routes.includes(r)) routes.push(r);
  const found = []; let clicks = 0;
  const closeAll = () => { try { w.UI.closeModal && w.UI.closeModal(); w.UI.closePop && w.UI.closePop(); } catch (e) {} doc.querySelectorAll('.modal-back,.modal,.pop').forEach((m) => m.remove()); };
  for (const r of routes) {
    w.RPGNav.go(r); await wait(80);
    const labels = [...new Set([...doc.querySelectorAll('#board button')].map((b) => (b.textContent || b.title || b.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 50)).filter((t) => t && !SKIP.test(t)))].slice(0, 60);
    for (const label of labels) {
      w.RPGNav.go(r); await wait(30); closeAll();
      const b = [...doc.querySelectorAll('#board button')].find((x) => (x.textContent || x.title || x.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 50) === label);
      if (!b || b.disabled) continue;
      const before = app.errors.length; let thrown = null;
      try { b.click(); clicks++; } catch (e) { thrown = e; }
      await wait(40);
      const errs = app.errors.slice(before);
      if (thrown || errs.length) found.push(r + ' → "' + label + '": ' + [thrown && String(thrown), ...errs].filter(Boolean).join(' | ').slice(0, 300));
      closeAll();
    }
    process.stdout.write('page ' + r + ' done (' + clicks + ' clicks)\n');
  }
  process.stdout.write('\nFOUND ' + found.length + '\n' + found.join('\n') + '\n');
  process.exit(0);
})().catch((e) => { console.error('FUZZ CRASH', e); process.exit(1); });
