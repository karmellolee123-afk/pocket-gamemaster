/* Clones and doubles (mirror images of a sort, summoned copies, shadow clones…): each has its own HP, AC,
   attack, actions and a timer that counts down with the rounds; dismiss them any time. Shown on the Battle screen. */
(function () {
'use strict';
const E = window.Engine, UI = window.UI;
const esc = UI.esc, icon = UI.icon, glyph = UI.glyph;
const DB = (window.Doubles35 = {});
const num = (v) => Number(v) || 0;
const list = (ch) => (ch.d35 ? (ch.d35.doubles = ch.d35.doubles || []) : []);
DB.summon = () => {
  const ch = window.App.ch, V = window.App.V; if (!ch || !ch.d35) return;
  const hp = E.healthPool(ch), best = ch.attacks[0], av = best ? V.attacks[best.id] : null;
  const m = UI.modal({ title: 'Summon doubles', icon: 'mirror-mirror', cls: 'narrow', body:
    '<div class="grid2"><label class="fld"><span>Name</span><input class="in" id="dbN" value="Double"></label><label class="fld"><span>How many</span><input class="in" id="dbC" type="number" min="1" max="12" value="1"></label>' +
    '<label class="fld"><span>Hit points each</span><input class="in" id="dbH" type="number" min="1" value="' + Math.max(1, Math.floor((hp ? V.pools[hp.id].max : 10) / 4)) + '"></label><label class="fld"><span>AC</span><input class="in" id="dbA" type="number" value="' + (V.stats.ac ? V.stats.ac.value : 10) + '"></label>' +
    '<label class="fld"><span>Attack bonus</span><input class="in" id="dbB" type="number" value="' + (av ? av.hits[0] : 0) + '"></label><label class="fld"><span>Damage</span><input class="in" id="dbD" value="' + esc(av ? av.dice.map((d) => d.n + 'd' + d.s).join('+') + (av.flat ? (av.flat >= 0 ? '+' : '') + av.flat : '') : '1d6') + '"></label>' +
    '<label class="fld"><span>Lasts (rounds; blank = until dismissed)</span><input class="in" id="dbR" type="number" min="1" placeholder=""></label></div><p class="hint">Numbers start from yours; change them to fit the ability that made them.</p>',
    footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="dbGo">Summon</button>' });
  m.querySelector('#dbGo').onclick = () => {
    const g = (id) => m.querySelector('#' + id).value;
    const n = Math.max(1, Math.min(12, num(g('dbC')))), name = g('dbN').trim() || 'Double', rounds = num(g('dbR'));
    UI.closeModal();
    window.App.act('Summoned ' + n + ' ' + name + (n > 1 ? 's' : ''), (ev) => {
      const l = list(ch); const start = l.filter((x) => x.name.startsWith(name)).length;
      for (let i = 0; i < n; i++) l.push({ id: E.uid('db'), name: name + ' ' + (start + i + 1), hp: num(g('dbH')), max: num(g('dbH')), ac: num(g('dbA')), atk: num(g('dbB')), dmg: g('dbD').trim() || '1d6', left: rounds || null, std: false, mv: false });
      ev.push({ type: 'toast', text: n + ' ' + name + (n > 1 ? 's' : '') + ' appear!', kind: 'use', icon: 'mirror-mirror' }); ev.push({ type: 'sound', s: 'on' });
    });
  };
};
// rounds tick: timers count down and actions refresh
const origNext = E.nextRound;
E.nextRound = (ch, ev) => {
  const r = origNext(ch, ev);
  if (ch.d35 && ch.d35.doubles && ch.d35.doubles.length) {
    for (const x of ch.d35.doubles) { x.std = false; x.mv = false; if (x.left != null) x.left -= 1; }
    const gone = ch.d35.doubles.filter((x) => x.left != null && x.left <= 0);
    if (gone.length) { ch.d35.doubles = ch.d35.doubles.filter((x) => !gone.includes(x)); ev.push({ type: 'toast', text: gone.map((x) => x.name).join(', ') + (gone.length > 1 ? ' fade away' : ' fades away'), kind: 'fade' }); }
  }
  return r;
};
const origEnd = E.endEncounter;
E.endEncounter = (ch, ev) => { const r = origEnd(ch, ev); if (ch.d35 && ch.d35.doubles && ch.d35.doubles.some((x) => x.left != null)) { ch.d35.doubles = ch.d35.doubles.filter((x) => x.left == null); } return r; };
DB.panel = (ch) => '<div class="db35">' + list(ch).map((x) => { const pct = x.max ? Math.max(0, Math.min(100, (x.hp / x.max) * 100)) : 0;
  return '<div class="db-row' + (x.hp <= 0 ? ' down' : '') + '"><span class="db-ic">' + icon('mirror-mirror') + '</span><div class="db-b"><b>' + esc(x.name) + '</b><div class="pm-bar"><i style="width:' + pct + '%"></i><small>' + x.hp + ' / ' + x.max + '</small></div><div class="db-act"><button type="button" class="mini-btn' + (x.std ? ' on' : '') + '" data-db="std" data-v="' + x.id + '" title="Standard action">Standard</button><button type="button" class="mini-btn' + (x.mv ? ' on' : '') + '" data-db="mv" data-v="' + x.id + '" title="Move action">Move</button><button type="button" class="mini-btn" data-db="atk" data-v="' + x.id + '">Attack ' + (x.atk >= 0 ? '+' : '') + x.atk + '</button></div></div>' +
    '<div class="db-side"><small>AC ' + x.ac + '</small>' + (x.left != null ? '<small>' + x.left + (x.left === 1 ? ' round' : ' rounds') + '</small>' : '') + '<div class="row35"><button type="button" class="mini-btn" data-db="hit" data-v="' + x.id + '" title="Take damage">−</button><button type="button" class="mini-btn" data-db="dis" data-v="' + x.id + '" title="Dismiss">×</button></div></div></div>'; }).join('') +
  '<button type="button" class="btn sm" data-db="summon">' + glyph('plus') + ' Summon doubles</button>' + (list(ch).length > 1 ? '<button type="button" class="btn sm ghost" data-db="all">Dismiss all</button>' : '') + '</div>';
if (UI.Layout) UI.Layout.register('doubles35', { title: 'Doubles', icon: 'mirror-mirror', col: 2, order: 40, sub: () => 'clones and copies', show: (ch) => !!(ch.d35 && ((ch.d35.doubles || []).length || ch.features.some((f) => /double|clone|copy|duplicate|mirror image|simulacrum/i.test(f.name)))), render: (ch) => DB.panel(ch) });
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-db]'); if (!b || !window.App || !window.App.ch) return;
  const ch = window.App.ch, k = b.dataset.db, x = list(ch).find((y) => y.id === b.dataset.v);
  if (k === 'summon') return DB.summon();
  if (k === 'all') return window.App.act('Dismissed all doubles', () => { ch.d35.doubles = []; });
  if (!x) return;
  if (k === 'dis') return window.App.act('Dismissed ' + x.name, () => { ch.d35.doubles = list(ch).filter((y) => y !== x); });
  if (k === 'std' || k === 'mv') return window.App.quiet(() => { x[k] = !x[k]; window.App.render(); });
  if (k === 'atk') {
    const d20 = 1 + Math.floor(Math.random() * 20), threat = d20 === 20;
    const c20 = threat ? 1 + Math.floor(Math.random() * 20) : 0;
    const hit = { i: 0, bonus: x.atk, d20, total: d20 + x.atk, nat20: d20 === 20, nat1: d20 === 1, threat, confirm: threat ? { d20: c20, total: c20 + x.atk, auto: c20 === 20 } : null, dmg: window.Dice.expr(x.dmg), critExtra: threat ? window.Dice.expr(x.dmg) : null, types: [] };
    window.Dice.show({ kind: 'attack', label: x.name, hits: [hit], crit: { lo: 20, mult: 2 } });
    window.App.quiet(() => { x.std = true; window.App.render(); });
    return;
  }
  if (k === 'hit') { const n = Number(await UI.prompt('Damage to ' + x.name, '', '')); if (n > 0) window.App.act(x.name + ' takes ' + n, (ev) => { x.hp -= n; if (x.hp <= 0) { ch.d35.doubles = list(ch).filter((y) => y !== x); ev.push({ type: 'toast', text: x.name + ' is destroyed', kind: 'fade' }); } }); }
});
})();
