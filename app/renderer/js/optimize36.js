/* Fewer tabs, fewer clicks, less maths (0.3.72).
   1. Journal: one page with Notes, Quests and People side by side (and tonight's rolls under them). Companions sit
      under Character. The old pages still open by route, command or link; they just aren't tabs any more.
   2. Each player can hide the main tabs they never use (Settings → Look → Tabs to show).
   3. Best attack: hit chance on every swing, crit odds and expected damage against the target's AC, for every
      Power Attack number, with a one-click "use it". */
(function () {
'use strict';
const UI = window.UI, App = window.App, E = window.Engine, esc = (s) => UI.esc(String(s == null ? '' : s));
const O = (window.Optimize36 = {});
const num = (x) => Number(x) || 0;

/* ---------- 1. Journal on one page ---------- */
const JOURNAL = ['notes', 'quests', 'people'];
O.journal = (ch, V) => {
  const V2 = UI.views; const part = (k, title) => { let h = ''; try { h = V2[k] ? V2[k](ch, V) : ''; } catch (e) { h = '<p class="hint">Couldn’t draw ' + esc(title) + '.</p>'; } return '<section class="oj-col oj-' + k + '">' + h + '</section>'; };
  return '<div class="oj">' + part('notes', 'Notes') + part('quests', 'Quests') + part('people', 'People & places') + '</div>' +
    (V2.luck ? '<details class="oj-luck"><summary>Tonight’s rolls</summary>' + (() => { try { return V2.luck(ch, V); } catch (e) { return ''; } })() + '</details>' : '');
};
O.tidyNav = () => {
  const N = window.RPGNav; if (!N || !N.nav) return;
  const chron = N.nav.find((g) => g.id === 'chronicle'), path = N.nav.find((g) => g.id === 'path'); if (!chron || !path) return;
  if (!chron.links.some((l) => l[0] === 'journal')) chron.links.unshift(['journal', 'Journal']);
  for (const l of chron.links) if (JOURNAL.includes(l[0]) || ['luck', 'codex:monsters', 'sheet:companions'].includes(l[0])) l[2] = 'op';
  if (!path.links.some((l) => l[0] === 'sheet:companions')) path.links.push(['sheet:companions', 'Companions']);
};

/* ---------- 2. hide main tabs per player ---------- */
const HK = 'pgm-hidetabs';
O.hidden = () => { try { return JSON.parse(localStorage.getItem(HK) || '[]'); } catch (e) { return []; } };
O.setHidden = (ids) => { try { localStorage.setItem(HK, JSON.stringify(ids)); } catch (e) { /* */ } O.paintHidden(); };
O.paintHidden = () => {
  const h = O.hidden(), g = window.RPGNav && window.RPGNav.group && window.RPGNav.group();
  document.querySelectorAll('#rpgNav [data-rpg-group]').forEach((b) => { const id = b.dataset.rpgGroup.replace(/^op-/, ''); b.classList.toggle('op-hide', h.includes(id) && !(g && g.id === id)); });
};
const HIDEABLE = [['camp', 'Campfire'], ['path', 'Character'], ['arts', 'Abilities'], ['arms', 'Gear'], ['chronicle', 'Journal'], ['workshop', 'Homebrew'], ['dm', 'Game Master']];

/* ---------- 3. best attack ---------- */
const pHit = (bonus, ac) => Math.min(0.95, Math.max(0.05, (21 - (ac - bonus)) / 20));
const paFeat = (ch) => ch.features.find((f) => /^power attack$/i.test(f.name || '') || f.key === 'powerattack');
// expected damage of one attack (all its swings) with this copy of the character
function expect(ch, V, aid, ac, conceal) {
  const b = UI.attackBreakdown ? UI.attackBreakdown(ch, V, aid) : null; if (!b) return null;
  const av = b.av, crit = b.crit || { lo: 20, mult: 2 };
  const featAvg = (b.featDice || []).reduce((s, d) => s + d.n * (d.s + 1) / 2, 0);
  const critable = Math.max(0, num(av.avg) - featAvg - num(b.keepFlat));
  const threat = (21 - Math.max(2, Math.min(20, crit.lo))) / 20, miss = Math.max(0, Math.min(1, conceal / 100));
  let total = 0; const swings = (av.hits || []).map((h) => {
    const p = pHit(h, ac), c = Math.min(threat, p) * p; // threat has to hit, then the confirm roll has to hit
    const e = (1 - miss) * (p * num(av.avg) + c * (crit.mult - 1) * critable); total += e;
    return { bonus: h, p, crit: c, e };
  });
  return { total, swings, avg: num(av.avg), text: av.text };
}
O.analyse = (ac, conceal = 0) => {
  const ch = App.ch; if (!ch || !ch.attacks || !ch.attacks.length) return null;
  const pa = paFeat(ch), out = [];
  const maxN = pa ? Math.max(0, Math.floor(E.evalIn(App.V, (pa.param && pa.param.max) || '@bab', {}) || 0)) : 0;
  for (const a of ch.attacks) {
    const melee = !/ranged|thrown|bow|crossbow|sling/i.test([a.type, a.kind, a.range, a.name, (a.tags || []).join(' ')].join(' '));
    const rows = [];
    for (let n = 0; n <= (pa && melee ? maxN : 0); n++) {
      const c = E.clone(ch);
      if (pa) { const f = c.features.find((x) => x.id === pa.id); f.on = n > 0; f.n = n; }
      let V; try { V = E.compute(c); } catch (e) { continue; }
      const r = expect(c, V, a.id, ac, conceal); if (r) rows.push(Object.assign({ n }, r));
    }
    if (!rows.length) continue;
    const best = rows.reduce((x, y) => (y.total > x.total + 0.05 ? y : x), rows[0]);
    out.push({ a, rows, best, melee, pa: !!(pa && melee) });
  }
  return { ac, conceal, list: out, pa };
};
const pct = (p) => Math.round(p * 100) + '%';
O.html = (res) => {
  if (!res || !res.list.length) return '<p class="hint">No attacks to work out.</p>';
  return res.list.map(({ a, rows, best, pa }) => {
    const now = rows.find((r) => r.n === (res.pa && res.pa.on ? num(res.pa.n) : 0)) || rows[0];
    const swing = (r) => r.swings.map((s) => '<span class="ba-sw" title="' + pct(s.p) + ' to hit · ' + pct(s.crit) + ' to crit"><b>' + (s.bonus >= 0 ? '+' : '') + s.bonus + '</b><em>' + pct(s.p) + '</em></span>').join('');
    return '<section class="ba-card"><header><b>' + esc(a.name) + '</b><small>' + esc(best.text || '') + '</small></header>' +
      '<div class="ba-best">' + (pa ? (best.n ? 'Best: <b>Power Attack ' + best.n + '</b>' : 'Best: <b>no Power Attack</b>') : 'Expected') + ' → <b class="ba-dmg">' + best.total.toFixed(1) + '</b> damage per full attack' +
      (pa && Math.abs(best.total - now.total) > 0.05 ? ' <span class="ba-gain">(+' + (best.total - now.total).toFixed(1) + ' over what you have set)</span>' : '') + '</div>' +
      '<div class="ba-swings">' + swing(best) + '</div>' +
      (pa && rows.length > 1 ? '<details class="ba-more"><summary>Every Power Attack number</summary><table class="ba-t"><tr><th>PA</th><th>First swing</th><th>Damage/hit</th><th>Expected</th></tr>' + rows.map((r) => '<tr' + (r === best ? ' class="on"' : '') + '><td>' + r.n + '</td><td>' + pct(r.swings[0] ? r.swings[0].p : 0) + '</td><td>' + r.avg.toFixed(1) + '</td><td>' + r.total.toFixed(1) + '</td></tr>').join('') + '</table></details>' : '') +
      (pa ? '<button type="button" class="btn sm primary" data-ba-use="' + best.n + '">' + (best.n ? 'Use Power Attack ' + best.n : 'Turn Power Attack off') + '</button>' : '') + '</section>';
  }).join('');
};
O.open = () => {
  const ch = App.ch; if (!ch) return;
  const T = window.Target35 && window.Target35.state ? window.Target35.state() : null;
  const ac0 = T && T.ac != null ? T.ac : (O.lastAc || 20);
  const body = () => '<div class="ba-top"><label class="fld">Target AC<input class="in sm" type="number" id="baAc" value="' + ac0 + '" min="0" max="99"></label><label class="fld">Miss chance (concealment) %<select class="in sm" id="baCon"><option value="0">None</option><option value="20">20% (concealment)</option><option value="50">50% (total concealment / blink)</option></select></label>' + (T && T.ac != null ? '<small class="hint">AC from your Foundry target.</small>' : '<small class="hint">Type the AC, or target a token in Foundry (DM can see it).</small>') + '</div><div id="baOut"></div><p class="hint">Hit chance uses your to-hit for each swing (a 1 always misses, a 20 always hits). Crits count the threat range and the confirm roll. Damage that doesn’t multiply on a crit (sneak attack, energy dice) is left out of the crit part.</p>';
  UI.modal({ title: 'Best attack', icon: 'target-arrows', cls: 'ba-modal', body: body(), footer: '<span class="grow"></span><button type="button" class="btn" data-close>Close</button>' });
  const run = () => { const ac = Math.floor(num(document.getElementById('baAc').value)); O.lastAc = ac; const out = document.getElementById('baOut'); if (out) out.innerHTML = O.html(O.analyse(ac, num(document.getElementById('baCon').value))); };
  setTimeout(() => { const a = document.getElementById('baAc'), c = document.getElementById('baCon'); if (a) a.addEventListener('input', run); if (c) c.addEventListener('change', run); run(); }, 0);
};
document.addEventListener('click', (e) => {
  const u = e.target.closest && e.target.closest('[data-ba-use]'); if (u) {
    const n = num(u.dataset.baUse), pa = App.ch && paFeat(App.ch); if (!pa) return;
    App.act(n ? 'Power Attack ' + n : 'Power Attack off', (ev, c) => { const f = c.features.find((x) => x.id === pa.id); if (f) { f.on = n > 0; f.n = n; } });
    UI.toast({ text: n ? 'Power Attack ' + n + ' on' : 'Power Attack off', kind: 'gold', icon: 'target-arrows' });
    const out = document.getElementById('baOut'), ac = document.getElementById('baAc'); if (out && ac) out.innerHTML = O.html(O.analyse(num(ac.value), num((document.getElementById('baCon') || {}).value)));
    return;
  }
  const b = e.target.closest && e.target.closest('[data-ba-open]'); if (b) { e.preventDefault(); O.open(); }
});
// the Best attack button sits in the title row on the Field
O.button = () => {
  const acts = document.querySelector('#rpgMenu .rpg-context-actions'); if (!acts) return;
  const onField = window.RPGNav && window.RPGNav.group && window.RPGNav.group().id === 'field';
  let b = acts.querySelector('[data-ba-open]');
  const want = onField && App.ch && App.ch.attacks && App.ch.attacks.length;
  if (!want) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm primary ba-open'; b.dataset.baOpen = '1'; b.title = 'Hit chance, crit odds and expected damage against the target, and the best Power Attack'; b.innerHTML = UI.icon('target-arrows') + ' Best attack'; acts.insertBefore(b, acts.firstChild); }
};

/* ---------- wiring ---------- */
const hook = () => {
  if (!UI.views || !UI.render || UI.__opt36) return false;
  UI.__opt36 = true;
  UI.views.journal = O.journal;
  const old = UI.render; UI.render = function () { try { O.tidyNav(); } catch (e) { /* */ } const r = old.apply(this, arguments); try { O.paintHidden(); O.button(); settingsRow(); } catch (e) { console.warn('optimize36', e); } return r; };
  return true;
};
if (!hook()) { const t = setInterval(() => { if (hook()) clearInterval(t); }, 150); setTimeout(() => clearInterval(t), 10000); }
// Settings → Look: which main tabs to show
function settingsRow() {
  const pane = document.getElementById('setPane'); if (!pane || pane.querySelector('.op-tabs-row') || !/look|appear|display|access/i.test((pane.querySelector('h2') || {}).textContent || '')) return;
  const h = O.hidden(), row = document.createElement('div'); row.className = 'fld op-tabs-row';
  row.innerHTML = '<span>Tabs to show</span><div class="op-tabs-checks">' + HIDEABLE.map(([id, n]) => '<label class="check"><input type="checkbox" data-op-tab-show="' + id + '"' + (h.includes(id) ? '' : ' checked') + '> ' + esc(n) + '</label>').join('') + '</div><small class="hint">Untick the tabs you never use. The Field and Settings always stay.</small>';
  row.addEventListener('change', () => O.setHidden([...row.querySelectorAll('[data-op-tab-show]')].filter((x) => !x.checked).map((x) => x.dataset.opTabShow)));
  pane.appendChild(row);
}
document.addEventListener('click', () => setTimeout(settingsRow, 0));
})();
