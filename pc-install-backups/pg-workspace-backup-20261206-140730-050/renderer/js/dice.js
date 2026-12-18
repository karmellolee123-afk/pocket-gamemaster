/* Dice: rolling d20 checks, attacks with crit confirmation, and damage. Results show as a roll card
   (small, or a big d20 for important rolls), go to the combat log, and to Foundry when it's connected. */
(function () {
'use strict';
const E = window.Engine, UI = window.UI;
const Dice = (window.Dice = {});
const esc = (s) => UI.esc(s);
const r = (n) => 1 + Math.floor(Math.random() * n);
Dice.roll = r;
/* "2d6+1d4+3" → { total, parts:[{d:'2d6', rolls:[..], sum}], flat } */
Dice.expr = (src, mult = 1) => {
  const s = String(src || '').replace(/\s+/g, '').replace(/−/g, '-');
  const parts = []; let flat = 0; let total = 0;
  const re = /([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/gi; let m;
  while ((m = re.exec(s))) {
    if (m[3]) {
      // every die counts, however many there are (500d10 rolls 500 dice); a crit's extra copies multiply the flat part too
      const sign = m[1] === '-' ? -1 : 1, n = Math.max(1, parseInt(m[2] || '1', 10)) * mult, sides = parseInt(m[3], 10);
      const rolls = []; let raw = 0; for (let i = 0; i < n; i++) { const x = r(sides); raw += x; if (i < 500) rolls.push(x); }
      const sum = raw * sign;
      parts.push({ d: n + 'd' + sides, rolls, more: Math.max(0, n - 500), sum, sign }); total += sum;
    } else if (m[5]) { const v = parseInt(m[5], 10) * (m[4] === '-' ? -1 : 1) * mult; flat += v; total += v; }
  }
  return { total, parts, flat };
};
/* a d20 check: label, modifier, breakdown rows */
Dice.check = (label, mod, opts = {}) => {
  const d20 = r(20);
  const total = d20 + Math.round(mod);
  const res = { kind: 'check', label, d20, mod: Math.round(mod), total, nat20: d20 === 20, nat1: d20 === 1, rows: opts.rows || [], big: opts.big, secret: !!opts.secret };
  Dice.show(res, opts);
  return res;
};
/* a full attack with crit confirmation on threats */
Dice.attack = (ch, V, aid, opts = {}) => {
  const a = ch.attacks.find((x) => x.id === aid); if (!a) return null;
  const av = V.attacks[a.id];
  const crit = (window.FX35 && window.FX35.parseCrit) ? window.FX35.parseCrit(a.crit) : { lo: 20, mult: 2 };
  const hits = (opts.single ? av.hits.slice(0, 1) : av.hits).map((bonus, i) => {
    const d20 = r(20), total = d20 + bonus;
    const threat = d20 >= crit.lo;
    let confirm = null;
    if (threat) { const c20 = r(20); confirm = { d20: c20, total: c20 + bonus, auto: c20 === 20 }; }
    const diceStr = av.dice.map((dd) => dd.n + 'd' + dd.s).join('+');
    const crits = threat && opts.autoConfirm !== false; // the card shows the confirmation; the DM decides if it beats AC
    const base = Dice.expr(diceStr + (av.flat ? (av.flat >= 0 ? '+' : '') + av.flat : ''));
    let critExtra = null;
    if (crits) { const extraDice = av.dice.filter((dd) => !/sneak|precision/i.test(dd.type || '') && dd.src === a.name).map((dd) => dd.n + 'd' + dd.s).join('+'); const keepFlat = (av.flatParts || []).filter((p) => p.applied && p.nocrit && (p.op || 'add') === 'add').reduce((s, p) => s + (Number(p.v) || 0), 0); const multFlat = (Number(av.flat) || 0) - keepFlat; critExtra = Dice.expr((extraDice || '0') + (multFlat ? (multFlat > 0 ? '+' : '') + multFlat : ''), crit.mult - 1); }
    return { i, bonus, d20, total, nat20: d20 === 20, nat1: d20 === 1, threat, confirm, dmg: base, critExtra, types: av.dice.map((dd) => dd.type).filter(Boolean) };
  });
  const res = { kind: 'attack', label: a.name, aid: a.id, hits, crit, big: opts.big };
  Dice.show(res, opts);
  return res;
};
Dice.damage = (label, expr, opts = {}) => { const res = Object.assign({ kind: 'damage', label }, Dice.expr(expr)); Dice.show(res, opts); return res; };

/* ---------- showing results ---------- */
const cardHtml = (res) => {
  if (res.kind === 'check') {
    return '<div class="rc-h"><b>' + esc(res.label) + '</b>' + (res.nat20 ? '<span class="rc-badge crit">Natural 20</span>' : res.nat1 ? '<span class="rc-badge fail">Natural 1</span>' : '') + '</div>' +
      '<div class="rc-main"><span class="rc-d20' + (res.nat20 ? ' crit' : res.nat1 ? ' fail' : '') + '">' + res.d20 + '</span><span class="rc-op">' + (res.mod >= 0 ? '+' : '−') + '</span><span class="rc-mod">' + Math.abs(res.mod) + '</span><span class="rc-eq">=</span><span class="rc-total">' + res.total + '</span></div>' +
      (res.rows && res.rows.length ? '<div class="rc-rows">' + res.rows.map((x) => '<span>' + esc(x[0]) + ' <b>' + (x[1] >= 0 ? '+' : '−') + Math.abs(x[1]) + '</b></span>').join('') + '</div>' : '');
  }
  if (res.kind === 'attack') {
    return '<div class="rc-h"><b>' + esc(res.label) + '</b><small>' + res.hits.length + (res.hits.length === 1 ? ' attack' : ' attacks') + '</small></div>' +
      res.hits.map((h) => '<div class="rc-atk' + (h.threat ? ' threat' : '') + '"><span class="rc-d20 sm' + (h.nat20 ? ' crit' : h.nat1 ? ' fail' : '') + '">' + h.d20 + '</span><span>' + (h.bonus >= 0 ? '+' : '−') + Math.abs(h.bonus) + ' =</span><b class="rc-hit">' + h.total + '</b>' +
        '<span class="rc-dmg">' + h.dmg.total + (h.critExtra ? ' <i class="crit">+' + h.critExtra.total + ' crit</i>' : '') + ' dmg</span>' +
        (h.threat ? '<span class="rc-badge crit">Threat · confirm ' + h.confirm.total + (h.confirm.auto ? ' (nat 20)' : '') + '</span>' : '') + (h.nat1 ? '<span class="rc-badge fail">Natural 1</span>' : '') + '</div>').join('') +
      '<div class="rc-foot">' + (res.hits.some((h) => h.types.length) ? esc([...new Set(res.hits.flatMap((h) => h.types))].join(', ')) : '') + '</div>';
  }
  return '<div class="rc-h"><b>' + esc(res.label) + '</b></div><div class="rc-main"><span class="rc-total">' + res.total + '</span></div><div class="rc-rows">' + res.parts.map((p) => '<span>' + p.d + ': ' + p.rolls.join(', ') + (p.more ? ' … and ' + p.more + ' more dice' : '') + '</span>').join('') + (res.flat ? '<span>' + (res.flat >= 0 ? '+' : '') + res.flat + '</span>' : '') + '</div>';
};
const textOf = (res) => {
  if (res.kind === 'check') return res.label + ': ' + res.d20 + (res.mod >= 0 ? ' + ' : ' − ') + Math.abs(res.mod) + ' = ' + res.total + (res.nat20 ? ' (natural 20)' : res.nat1 ? ' (natural 1)' : '');
  if (res.kind === 'attack') return res.label + ': ' + res.hits.map((h) => h.total + ' to hit, ' + h.dmg.total + (h.critExtra ? '+' + h.critExtra.total : '') + ' damage' + (h.threat ? ' (threat, confirm ' + h.confirm.total + ')' : '')).join('; ');
  return res.label + ': ' + res.total;
};
Dice.textOf = textOf;
let host = null;
Dice.show = (res, opts = {}) => {
  const ch = window.App && window.App.ch;
  if (ch && !res.secret) { E.log(ch, '🎲 ' + textOf(res), res.nat20 || (res.hits && res.hits.some((h) => h.threat)) ? 'gold' : 'info'); }
  const big = opts.big != null ? opts.big : Dice.bigFor(res);
  if (!host) { host = document.createElement('div'); host.id = 'rollHost'; document.body.appendChild(host); }
  const card = document.createElement('div');
  card.className = 'rollcard' + (big ? ' big' : '');
  if (res.secret) card.classList.add('secret');
  card.innerHTML = (big ? '<div class="rc-spin"><svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="50,4 93,28 93,72 50,96 7,72 7,28" /><text x="50" y="60" text-anchor="middle">' + (res.d20 || (res.hits && res.hits[0] && res.hits[0].d20) || '') + '</text></svg></div>' : '') + '<div class="rc-body">' + cardHtml(res) + '</div><button type="button" class="rc-x" aria-label="Close">×</button>';
  card.querySelector('.rc-x').onclick = () => card.remove();
  host.appendChild(card);
  while (host.children.length > 4) host.firstChild.remove();
  setTimeout(() => { card.classList.add('out'); setTimeout(() => card.remove(), 400); }, big ? 6500 : 9000);
  try { if (window.Sfx && window.Sfx.on) window.Sfx.play(res.nat20 || (res.hits && res.hits.some((h) => h.nat20)) ? 'crit' : res.nat1 ? 'fail' : 'dice'); } catch (e) { /* no sound */ }
  if (window.Foundry && window.Foundry.connected && !res.secret) window.Foundry.sendRoll(res, textOf(res));
  document.dispatchEvent(new CustomEvent('pg:roll', { detail: res }));
};
// big d20 for important rolls (saves, initiative, crits) when the setting says "both"
Dice.bigFor = (res) => {
  const mode = (window.App && window.App.settings && window.App.settings.diceSize) || 'both';
  if (mode === 'big') return true; if (mode === 'small') return false;
  return res.kind === 'check' && /save|fortitude|reflex|will|initiative/i.test(res.label) || res.nat20 || (res.hits && res.hits.some((h) => h.nat20));
};
})();
