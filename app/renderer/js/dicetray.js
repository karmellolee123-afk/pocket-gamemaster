/* Dice tray in the hotbar area: d4 d6 d8 d10 d12 d20 d100.
   Click a die to roll it now. Right-click dice to build a pool (3d6 + 1d8 …), then Roll.
   "Custom" takes any expression like 4d6+2. Rolls show like every other roll and go to Foundry chat when linked. */
(() => {
  const UI = window.UI, App = () => window.App;
  const DIE = [4, 6, 8, 10, 12, 20, 100];
  let pool = {}, mod = 0;
  const poolText = () => {
    const parts = DIE.filter((s) => pool[s]).map((s) => pool[s] + 'd' + s);
    return parts.join(' + ') + (mod ? (mod > 0 ? ' + ' : ' − ') + Math.abs(mod) : '');
  };
  const expr = () => DIE.filter((s) => pool[s]).map((s) => pool[s] + 'd' + s).join('+') + (mod ? (mod > 0 ? '+' : '') + mod : '');
  const roll = (src, label) => {
    if (!window.Dice) return;
    const s = String(src || '').replace(/\s+/g, '');
    if (!/\d*d\d+/i.test(s) && !/^[+-]?\d+$/.test(s)) { UI.toast({ text: 'Not a dice roll', sub: 'Try something like 2d6+3 or 1d20.', kind: 'warn' }); return; }
    if (/^1?d20$/i.test(s)) return window.Dice.check(label || 'd20', 0);
    window.Dice.damage(label || s.replace(/\+/g, ' + '), s);
  };
  const html = () => {
    const has = Object.keys(pool).length || mod;
    return '<div class="dtray" role="group" aria-label="Dice tray">' +
      DIE.map((s) => '<button type="button" class="dt-die' + (pool[s] ? ' in' : '') + '" data-dt="' + s + '" title="Click: roll 1d' + s + ' · Right-click: add to a pool">d' + s + (pool[s] ? '<b>' + pool[s] + '</b>' : '') + '</button>').join('') +
      (has ? '<span class="dt-pool">' + poolText() + '</span><button type="button" class="dt-mod" data-dtm="-1" title="−1">−</button><button type="button" class="dt-mod" data-dtm="1" title="+1">+</button><button type="button" class="dt-go" data-dtgo="1">Roll</button><button type="button" class="dt-x" data-dtx="1" title="Clear">×</button>'
        : '<button type="button" class="dt-custom" data-dtc="1" title="Type any roll, like 4d6+2">+ Custom</button>') + '</div>';
  };
  const mount = () => {
    const row = document.querySelector('#dock .acts-row'); if (!row) return;
    let t = row.querySelector('.dtray');
    const want = html();
    if (t && t.dataset.h === want) return;
    if (!t) { t = document.createElement('div'); row.prepend(t); }
    t.outerHTML = want; t = row.querySelector('.dtray'); t.dataset.h = want;
  };
  const redraw = () => { const t = document.querySelector('#dock .dtray'); if (t) t.dataset.h = ''; mount(); };
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.dtray button'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    if (b.dataset.dt) { if (e.shiftKey) { pool[b.dataset.dt] = (pool[b.dataset.dt] || 0) + 1; redraw(); return; } roll('1d' + b.dataset.dt, 'd' + b.dataset.dt); return; }
    if (b.dataset.dtm) { mod += Number(b.dataset.dtm); redraw(); return; }
    if (b.dataset.dtx) { pool = {}; mod = 0; redraw(); return; }
    if (b.dataset.dtgo) { const s = expr(), label = poolText(); pool = {}; mod = 0; redraw(); roll(s, label); return; }
    if (b.dataset.dtc) { UI.prompt('Roll dice', 'Any roll, like 4d6+2, 1d20+5 or 3d8-1:', '1d20').then((v) => { if (v != null && String(v).trim()) roll(v); }); }
  }, true);
  document.addEventListener('contextmenu', (e) => {
    const b = e.target.closest && e.target.closest('.dtray [data-dt]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    pool[b.dataset.dt] = (pool[b.dataset.dt] || 0) + 1; redraw();
  }, true);
  const watch = () => { const dock = document.getElementById('dock'); if (!dock) return setTimeout(watch, 300); new MutationObserver(() => { if (!dock.querySelector('.dtray')) mount(); }).observe(dock, { childList: true, subtree: true }); mount(); };
  watch();
  window.DiceTray = { roll, mount };
})();
