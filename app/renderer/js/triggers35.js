/* Triggers: abilities that react to what happens without a click.
   An ability can have "When … do …" rules: when you crit, when you take damage, when you drop below half HP,
   when you lose a limb, at the start of each round, when you rest, when you use another ability…
   and then turn itself on or off, add to or take from a pool, heal, roll dice, use itself, or just remind you.
   Built on the existing engine: actions run through App.act like any other change, so undo and the log work. */
(function () {
'use strict';
const T = (window.Triggers35 = {});
const App = () => window.App, E = () => window.Engine, UI = window.UI;
T.EVENTS = [['crit', 'you roll a critical threat'], ['nat20', 'you roll a natural 20'], ['nat1', 'you roll a natural 1'], ['attack', 'you make an attack roll'], ['hit', 'you land a successful hit'], ['confirmedCrit', 'you confirm a critical hit'], ['hitReceived', 'you receive a confirmed hit'],
  ['damaged', 'you take damage'], ['bigDamage', 'you lose a quarter of your HP or more at once'], ['bloodied', 'you drop below half HP'], ['down', 'you drop to 0 HP or below'],
  ['healed', 'you are healed'], ['revived', 'you come back above 0 HP'], ['limbLost', 'you lose a body part'], ['turnStart', 'a new round starts'],
  ['combatStart', 'a fight starts'], ['combatEnd', 'a fight ends'], ['rest', 'you rest'], ['saveWin', 'you make a saving throw'], ['saveFail', 'you fail a saving throw'],
  ['abilityUsed', 'you use a certain ability']];
T.ACTIONS = [['note', 'remind me'], ['on', 'turn this ability on'], ['off', 'turn this ability off'], ['gain', 'add to a pool'], ['spend', 'take from a pool'], ['heal', 'heal'], ['roll', 'roll dice'], ['use', 'use this ability']];
const label = (list, k) => (list.find((x) => x[0] === k) || [k, k])[1];
T.describe = (t) => 'When ' + label(T.EVENTS, t.on) + (t.on === 'abilityUsed' && t.ability ? ' (' + t.ability + ')' : '') + ', ' + (t.do === 'note' && t.v ? 'remind me: “' + t.v + '”' : label(T.ACTIONS, t.do) + (t.v ? ' ' + t.v : '')) + (t.once ? ' (once per round)' : '');

let busy = false, lastUsed = null;
const hpOf = (ch, V) => { const hp = E().healthPool(ch); if (!hp) return null; const p = V && V.pools && V.pools[hp.id]; return { id: hp.id, cur: p ? p.cur : hp.cur, max: p ? p.max : hp.max, temp: Number(p ? p.temp : hp.temp)||0 }; };
const lostCount = (ch) => ((ch.d35 && ch.d35.body && ch.d35.body.parts) || []).filter((p) => p.status === 'lost').length;
T.snap = (ch, V) => ({ hp: hpOf(ch, V), lost: lostCount(ch), fight: !!(ch.combat && ch.combat.inCombat), round: (ch.combat && ch.combat.round) || 0 });

// is this rule allowed to fire right now?
const ready = (ch, f, t) => {
  if (f.mode==='passive' && f.off) return false;
  if (f.mode === 'toggle' && t.do !== 'on' && !f.on) return false; // a toggle only reacts while it's on (unless the rule turns it on)
  if (t.once) { const r = (ch.combat && ch.combat.round) || 0; f.trigAt = f.trigAt || {}; if (f.trigAt[t.id] === String(ch.combat.encounter||0)+':'+r && ch.combat && ch.combat.inCombat) return false; }
  return true;
};
function run(kinds, ctx = {}) {
  const app = App(), ch = app && app.ch; if (!ch || busy || !kinds.size) return;
  const fire = [];
  for (const f of ch.features) for (const t of f.triggers || []) {
    if (!kinds.has(t.on)) continue;
    if (t.on === 'abilityUsed' && t.ability && (!ctx.used || ctx.used.name !== t.ability)) continue;
    if (t.on === 'abilityUsed' && ctx.used && ctx.used.id === f.id) continue; // an ability doesn't trigger off itself
    if (ready(ch, f, t)) fire.push([f, t]);
  }
  if (!fire.length) return;
  busy = true;
  try {
    app.act('Triggers', (ev, c) => {
      for (const [f0, t] of fire) {
        const f = c.features.find((x) => x.id === f0.id); if (!f) continue;
        if (t.once) { f.trigAt = f.trigAt || {}; f.trigAt[t.id] = String(c.combat?.encounter||0)+':'+String(c.combat?.round||0); }
        const amount = String(t.v ?? '').trim(); let n = /^\d+$/.test(amount) ? +amount : null; if(['gain','spend','heal'].includes(t.do) && amount && n===null && !E().formulaError(amount)) n=Math.max(0,Math.floor(E().evalIn(E().compute(c),amount,{n:Number(f.n)||0}))); const why = f.name + ': ' + T.describe(t);
        if (t.do === 'note') ev.push({ type: 'toast', text: f.name, sub: amount || T.describe(t), kind: 'gold', icon: f.icon });
        if (t.do === 'on' && !f.on) { E().activate ? E().activate(c, f.id, ev) : (f.on = true); }
        if (t.do === 'off' && f.on) { f.on = false; f.left = null; ev.push({ type: 'toast', text: f.name + ' ended', sub: T.describe(t), kind: 'fade' }); }
        if ((t.do === 'gain' || t.do === 'spend') && t.pool) { if(n==null&&amount){ev.push({type:'toast',text:'Invalid trigger amount: '+amount,kind:'bad'});continue;} const k = n != null ? n : 1; E().adjustPool(c, t.pool, t.do === 'gain' ? k : -k, ev); }
        if (t.do === 'heal') { const hp = E().healthPool(c); if (hp) { const k = n != null ? n : window.Dice ? window.Dice.expr(amount || '1').total : 1; E().adjustPool(c, hp.id, k, ev); ev.push({ type: 'toast', text: f.name + ' heals ' + k, kind: 'gold' }); } }
        if (t.do === 'roll' && amount && window.Dice) setTimeout(() => window.Dice.damage(f.name, amount), 50);
        if (t.do === 'use') setTimeout(() => { busy = true; try { app.useFeature(f.id); } finally { busy = false; } }, 50);
        E().log(c, why, 'info');
      }
    });
  } finally { busy = false; }
}
T.run = run;

// after every change: what happened to HP, limbs, the fight and the round
T.after = (ch, before, ev) => {
  if (busy || !before) return;
  const V = App().V, k = new Set(), hp = hpOf(ch, V), sounds = new Set(ev.filter((e) => e.type === 'sound').map((e) => e.s));
  if (hp && before.hp) {
    if (hp.cur < before.hp.cur) { k.add('damaged'); if (before.hp.cur - hp.cur >= Math.max(1, hp.max / 4)) k.add('bigDamage'); if (before.hp.cur >= hp.max / 2 && hp.cur < hp.max / 2) k.add('bloodied'); if (before.hp.cur > 0 && hp.cur <= 0) k.add('down'); }
    if (hp.cur > before.hp.cur) { k.add('healed'); if (before.hp.cur <= 0 && hp.cur > 0) k.add('revived'); }
  }
  if (hp && before.hp && (ev.some(e=>e.type==='float'&&e.pool===hp.id&&e.kind==='temp'&&/^[−-]/.test(e.text||'')) || (sounds.has('hit') && hp.temp < before.hp.temp))) k.add('damaged');
  if(ev.some(e=>e.type==='confirmed-hit-received')) k.add('hitReceived');
  if (lostCount(ch) > before.lost) k.add('limbLost');
  const fight = !!(ch.combat && ch.combat.inCombat), round = (ch.combat && ch.combat.round) || 0;
  if (fight && !before.fight) k.add('combatStart'); if (!fight && before.fight) k.add('combatEnd');
  if (fight && round > before.round) k.add('turnStart');
  if (sounds.has('rest')) k.add('rest');
  const used = lastUsed; lastUsed = null; if (used) k.add('abilityUsed');
  window.Play61?.notify(ch,k);
  setTimeout(() => { if(App() && App().ch===ch) run(k, { used }); }, 0);
};
// dice: crits, natural 20s and 1s, attacks, saves against a known DC
// Individual attack attempts and explicit outcomes are separate events.
function enqueue(k, characterId) { const ch=App()&&App().ch; if(!ch||(characterId!=null&&ch.id!==characterId))return; setTimeout(()=>{if(App()&&App().ch===ch)run(k);},0); }
function outcome(h,id){ if(!h||!h._resolved||!h.hit)return; const k=new Set(['hit']); if(h.confirmed){k.add('confirmedCrit');const ch=App()?.ch;if(ch&&(!id||ch.id===id))window.Play61?.notify(ch,k);} enqueue(k,id); }
T.receiveHit = () => {
  const ch=App()?.ch;if(!ch)return;
  const events=new Set(['hitReceived']);window.Play61?.notify(ch,events);enqueue(events,ch.id);
};
document.addEventListener('pg:attackResolved',e=>{const r=e.detail;if(r&&!r.secret)outcome(r.hit,r.characterId);});
document.addEventListener('pg:roll',e=>{
 const r=e.detail;if(!r||r.secret)return;
 if(r.kind==='attack') { for(const h of r.hits||[]){const k=new Set(['attack']);if(h.threat)k.add('crit');if(h.nat20)k.add('nat20');if(h.nat1)k.add('nat1');enqueue(k,r.characterId);outcome(h,r.characterId);} }
 if(r.kind==='check'){const k=new Set();if(r.nat20)k.add('nat20');if(r.nat1)k.add('nat1');if(r.dc!=null&&/save/i.test(r.label||''))k.add(r.nat20||(!r.nat1&&r.total>=r.dc)?'saveWin':'saveFail');enqueue(k);}
});
// remember which ability was just used, for "when you use X"
T.wrapUse = () => { const app = App(); if (!app || !app.useFeature || app.useFeature._trig) return; const orig = app.useFeature; const w = function (fid) { const f = app.ch && app.ch.features.find((x) => x.id === fid); if (f && !busy) lastUsed = { id: f.id, name: f.name }; return orig.apply(this, arguments); }; w._trig = true; app.useFeature = w; };
setTimeout(T.wrapUse, 0);

/* the "Triggers" part of the ability editor */
T.editorHtml = (ch, d) => {
  const esc = UI.esc, list = d.triggers || [];
  const pools = (ch.pools || []).map((p) => [p.id, p.name]);
  const abilities = ch.features.filter((f) => f.id !== d.id).map((f) => f.name);
  const sel = (i, k, opts, v) => '<select class="in sm" data-tr="' + i + '" data-k="' + k + '">' + opts.map(([val, l]) => '<option value="' + esc(val) + '"' + (val === v ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>';
  return '<div class="sec-title">Triggers <small class="hint">it reacts on its own</small></div>' + (list.length ? list.map((t, i) => '<div class="trg-row">When ' + sel(i, 'on', T.EVENTS, t.on) + (t.on === 'abilityUsed' ? sel(i, 'ability', [['', 'pick one…']].concat(abilities.map((a) => [a, a])), t.ability || '') : '') + ' then ' + sel(i, 'do', T.ACTIONS, t.do) +
    (t.do === 'gain' || t.do === 'spend' ? sel(i, 'pool', [['', 'which pool…']].concat(pools), t.pool || '') : '') +
    (['gain', 'spend', 'heal', 'roll', 'note'].includes(t.do) ? '<input class="in sm" data-tr="' + i + '" data-k="v" placeholder="' + (t.do === 'note' ? 'message' : t.do === 'roll' ? 'e.g. 2d6 fire' : 'e.g. 1 or 2d8') + '" value="' + esc(t.v || '') + '">' : '') +
    '<label class="check"><input type="checkbox" data-tr="' + i + '" data-k="once"' + (t.once ? ' checked' : '') + '> once per round</label><button type="button" class="mini-btn" data-trrm="' + i + '">×</button></div>').join('') : '<p class="hint">None. Add one to make this ability react to crits, damage, lost limbs, new rounds and more.</p>') +
    '<button type="button" class="btn sm" data-tradd>＋ Trigger</button>';
};
T.bind = (box, d, draw) => {
  box.addEventListener('change', (e) => { const el = e.target.closest('[data-tr]'); if (!el) return; const t = d.triggers[+el.dataset.tr]; if (!t) return; t[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; if (['on', 'do'].includes(el.dataset.k)) draw(); });
  box.addEventListener('click', (e) => { if (e.target.closest('[data-tradd]')) { (d.triggers = d.triggers || []).push({ id: E().uid('tr'), on: 'crit', do: 'note', v: '' }); draw(); } const rm = e.target.closest('[data-trrm]'); if (rm) { d.triggers.splice(+rm.dataset.trrm, 1); draw(); } });
};
})();
