/* Prompts: the game asks at the right moment instead of you having to remember.
   - Roll cards offer your situational bonuses ("+2 Still Mind, vs. enchantment: add it?") after the roll,
     and say what Evasion does with a Reflex save.
   - Attack cards offer Cleave after a hit (did it drop?), and Stunning Fist on an unarmed attack.
   - Pop-ups when something happens: Defensive Roll when you drop to 0, Deflect Arrows when you take damage,
     a healing ability when you fall below half, fast healing at the start of a round, your usual stances
     when a fight starts, a full-attack warning when you moved this turn.
   Every pop-up has "Don't ask again" (per ability), and Settings can turn them all off. */
(function () {
'use strict';
const P = (window.Prompts35 = {});
const App = () => window.App, E = window.Engine, UI = window.UI, esc = UI.esc;
const sgn = (n) => (n >= 0 ? '+' : '−') + Math.abs(n);
const num = (x) => Number(x) || 0;

P.allOff = () => { try { return localStorage.getItem('pgm-prompts') === '0'; } catch (e) { return false; } };
P.setAll = (on) => { try { localStorage.setItem('pgm-prompts', on ? '1' : '0'); } catch (e) { /* */ } };
const muted = (ch, key) => P.allOff() || !!(ch.promptOff || {})[key];
P.mute = (key) => { const a = App(); if (a && a.ch) a.edit((c) => { c.promptOff = Object.assign({}, c.promptOff, { [key]: true }); }, { undo: false }); };
P.unmute = (key) => { const a = App(); if (a && a.ch) a.edit((c) => { const o = Object.assign({}, c.promptOff); delete o[key]; c.promptOff = o; }, { undo: false }); };

const live = (f) => !(f.mode === 'passive' && f.off) && f.kind !== 'condition';
const find = (ch, re) => ch.features.filter((f) => live(f) && re.test(f.name || ''));
const usesLeft = (V, f) => { const x = V.feats && V.feats[f.id]; return x && x.usesLeft != null ? num(x.usesLeft) : null; };
const canUse = (V, f) => { const u = usesLeft(V, f); return u == null || u > 0; };

/* ---------- pop-ups ---------- */
const ask = (ch, key, o) => {
  if (muted(ch, key)) return false;
  const acts = (o.actions || []).concat([{ label: 'Not now', go: () => {} }, { label: 'Don’t ask again', go: () => { P.mute(key); UI.toast({ text: 'Won’t ask about ' + o.what + ' again', sub: 'Turn it back on from its row on the Abilities page (⋯ → Ask me again).', kind: 'fade' }); } }]);
  UI.toast({ sticky: true, text: o.text, sub: o.sub, kind: 'gold', icon: o.icon || 'light-bulb', actions: acts });
  P.lastAsk = { key, text: o.text };
  return true;
};
P.ask = ask;
const heal = (label, n) => { const a = App(); a.act(label, (ev, c) => { const hp = E.healthPool(c); if (hp) E.adjustPool(c, hp.id, n, ev); }); };
const roundKey = (ch) => (ch.combat ? (ch.combat.encounter || 0) + ':' + (ch.combat.round || 0) : '0:0');

P.onEvent = (kind, ctx) => {
  const a = App(), ch = a && a.ch; if (!ch) return; const V = a.V;
  if (kind === 'down') {
    for (const f of find(ch, /defensive roll/i)) {
      if (!canUse(V, f)) continue;
      const dmg = ctx.dmg || 0, ref = V.stats.ref ? V.stats.ref.value : 0;
      ask(ch, f.id, { what: f.name, icon: f.icon, text: 'Defensive Roll?', sub: 'That hit would drop you. Reflex save DC ' + dmg + ' (the damage) to take half instead.' + (usesLeft(V, f) != null ? ' ' + usesLeft(V, f) + ' left today.' : ''),
        actions: [{ label: 'Roll Reflex (DC ' + dmg + ')', go: () => {
          if (usesLeft(V, f) != null) a.act(f.name, (ev, c) => E.activate(c, f.id, ev, {}));
          const r = window.Dice.check('Reflex save (Defensive Roll)', ref, { dc: dmg, noAdv: true });
          if (r.total >= dmg || r.nat20) { const back = dmg - Math.floor(dmg / 2); heal('Defensive Roll: half damage', back); UI.toast({ text: 'Rolled with it', sub: 'You take half: ' + back + ' HP back.', kind: 'gold' }); }
          else UI.toast({ text: 'Defensive Roll failed', sub: 'Full damage stands.', kind: 'warn' });
        } }] });
    }
    for (const f of find(ch, /^diehard$/i)) ask(ch, f.id, { what: f.name, icon: f.icon, text: 'Diehard', sub: 'Between −1 and −9 HP you stay conscious if you choose (disabled: one move or standard action a turn, and a standard action hurts you 1).' });
  }
  if (kind === 'damaged' && ctx.dmg > 0 && ch.combat && ch.combat.inCombat) {
    for (const f of find(ch, /deflect arrows|snatch arrows/i)) {
      const k = roundKey(ch); if ((ch.promptUsed || {})[f.id] === k) continue;
      ask(ch, f.id, { what: f.name, icon: f.icon, text: f.name + '?', sub: 'If that was a ranged weapon attack and you had a hand free and weren’t caught flat-footed, you can stop it (once per round).',
        actions: [{ label: 'Deflect it (+' + ctx.dmg + ' HP back)', go: () => { a.act(f.name, (ev, c) => { const hp = E.healthPool(c); if (hp) E.adjustPool(c, hp.id, ctx.dmg, ev); c.promptUsed = Object.assign({}, c.promptUsed, { [f.id]: k }); E.log(c, f.name + ': deflected ' + ctx.dmg + ' damage', 'info'); }); } }] });
    }
  }
  if (kind === 'bloodied') {
    const heals = ch.features.filter((f) => live(f) && f.mode === 'action' && /wholeness of body|lay on hands|second wind|healing (surge|touch)|cure (light|moderate|serious|critical)|heal(ing)? (belt|potion)|potion of cure/i.test(f.name || '') && canUse(V, f));
    if (heals.length) {
      const f = heals[0], u = usesLeft(V, f);
      ask(ch, 'bloodied:' + f.id, { what: f.name + ' when hurt', icon: f.icon || 'heart-plus', text: 'Below half HP', sub: 'Heal with ' + f.name + (u != null ? ' (' + u + ' left)' : '') + '?', actions: [{ label: 'Use ' + f.name, go: () => a.useFeature(f.id) }] });
    }
  }
  if (kind === 'turnStart') {
    const hp = E.healthPool(ch), hv = hp && V.pools[hp.id];
    if (hv && num(hv.cur) < num(hv.max)) for (const f of ch.features.filter(live)) {
      const m = /(fast healing|regeneration)\s*(\d+)/i.exec((f.name || '') + ' ' + (f.desc || '')); if (!m) continue;
      const n = Math.min(num(m[2]), num(hv.max) - num(hv.cur));
      ask(ch, 'fh:' + f.id, { what: f.name, icon: f.icon || 'heart-plus', text: m[1] + ' ' + m[2], sub: 'New round: heal ' + n + '?', actions: [{ label: 'Heal ' + n, go: () => heal(f.name, n) }] });
      break;
    }
  }
  if (kind === 'combatStart') {
    const ids = (ch.openers || []).filter((id) => { const f = ch.features.find((x) => x.id === id); return f && f.mode === 'toggle' && !f.on && canUse(V, f) && V.feats[id] && V.feats[id].ok !== false; });
    if (ids.length) {
      const names = ids.map((id) => ch.features.find((x) => x.id === id).name);
      ask(ch, 'openers', { what: 'your usual openers', icon: 'crossed-swords', text: 'Fight! Your usual openers?', sub: names.join(', '),
        actions: [{ label: 'Turn them on', go: () => { for (const id of ids) { const f = ch.features.find((x) => x.id === id); if (f && !f.on) a.useFeature(id, null, f.param ? { n: num(f.n) || 1 } : undefined); } } }] });
    }
  }
  if (kind === 'saveFail' && /will/i.test(ctx.label || '')) {
    for (const f of find(ch, /slippery mind/i)) ask(ch, f.id, { what: f.name, icon: f.icon, text: 'Slippery Mind', sub: 'If that was an enchantment, you get one more save against it next round.' });
  }
};

/* openers: toggles you switch on in the first round of a fight are offered at the start of the next one */
let fightOns = null;
P.watch = (ch, before) => {
  const fight = !!(ch.combat && ch.combat.inCombat), round = (ch.combat && ch.combat.round) || 0;
  if (fight && round <= 1) {
    fightOns = fightOns || new Set();
    for (const f of ch.features) if (f.on && f.mode === 'toggle' && !(f.origin && /condition|tactic/.test(f.origin.type || '')) && f.kind !== 'condition') fightOns.add(f.id);
  }
  if (!fight && before && before.fight && fightOns) {
    const ids = [...fightOns].slice(0, 6); fightOns = null;
    if (ids.length) setTimeout(() => App().edit((c) => { c.openers = ids; }, { undo: false }), 0);
  }
};

/* hook the existing trigger watcher: it already knows HP, rounds and fights */
const hook = () => {
  const T = window.Triggers35; if (!T || T.after.__p35) return !!T;
  const old = T.after;
  T.after = function (ch, before, ev) {
    const r = old.apply(this, arguments);
    try {
      if (before) {
        const V = App().V, hp = E.healthPool(ch), hv = hp && V.pools[hp.id], b = before.hp;
        const k = [], ctx = {};
        if (hv && b) {
          const cur = num(hv.cur), was = num(b.cur);
          if (cur < was) { ctx.dmg = was - cur; k.push('damaged'); if (was > 0 && cur <= 0) k.push('down'); if (was >= num(hv.max) / 2 && cur < num(hv.max) / 2 && cur > 0) k.push('bloodied'); }
        }
        const fight = !!(ch.combat && ch.combat.inCombat), round = (ch.combat && ch.combat.round) || 0;
        if (fight && !before.fight) k.push('combatStart');
        if (fight && round > before.round && round > 1) k.push('turnStart');
        P.watch(ch, before);
        if (k.length) setTimeout(() => { if (App().ch === ch) for (const x of k) P.onEvent(x, ctx); }, 30);
      }
    } catch (e) { console.warn('prompts', e); }
    return r;
  };
  T.after.__p35 = true; return true;
};
if (!hook()) { const t = setInterval(() => { if (hook()) clearInterval(t); }, 200); }

/* ---------- roll cards ---------- */
const statForLabel = (ch, label) => {
  const L = String(label || '').replace(/\s*\((.*)\)$/, '').trim().toLowerCase();
  let best = null;
  for (const s of ch.stats) {
    const n = String(s.name || '').toLowerCase(); if (!n) continue;
    const hit = L === n || L === n + ' check' || L === n + ' save' || L === n + ' saving throw' || (L.startsWith(n) && L.length - n.length < 14);
    if (hit && (!best || n.length > best.name.length)) best = s;
  }
  if (!best && /reflex/.test(L)) best = ch.stats.find((s) => s.id === 'ref'); if (!best && /fort/.test(L)) best = ch.stats.find((s) => s.id === 'fort'); if (!best && /\bwill\b/.test(L)) best = ch.stats.find((s) => s.id === 'will');
  return best;
};
P.statForLabel = statForLabel;
// situational bonuses that could apply to this roll: [{key, src, v, note, dmg}]
P.situational = (ch, V, res) => {
  const out = [], seen = new Set();
  const add = (p, dmg) => { if (!p || !p.sit || !Number(p.v)) return; const key = (p.fid || p.src) + ':' + p.v + ':' + (dmg ? 'd' : 'h') + ':' + (p.note || ''); if (seen.has(key)) return; seen.add(key); out.push({ key, src: p.src, v: Number(p.v), note: p.note || '', dmg: !!dmg, bt: p.bt }); };
  if (res.kind === 'check') { const s = statForLabel(ch, res.label); if (s && V.stats[s.id]) for (const p of V.stats[s.id].parts || []) add(p); }
  if (res.kind === 'attack' && res.aid) {
    const a = ch.attacks.find((x) => x.id === res.aid), av = V.attacks[res.aid]; if (!av) return out;
    for (const p of av.hitParts || []) add(p);
    for (const p of av.flatParts || []) add(p, true);
    const st = V.stats[(a && a.stat) || ((a && (a.tags || []).includes('ranged')) ? 'ranged' : 'melee')]; if (st) for (const p of st.parts || []) add(p);
  }
  return out;
};
const bump = (res, s, sign) => {
  const v = s.v * sign;
  if (res.kind === 'check') { res.mod += v; res.total += v; if (sign > 0) res.rows = (res.rows || []).concat([[s.src + (s.note ? ' (' + s.note + ')' : ''), s.v]]); else res.rows = (res.rows || []).filter((r) => r[0] !== s.src + (s.note ? ' (' + s.note + ')' : '')); }
  if (res.kind === 'attack') for (const h of res.hits || []) { if (s.dmg) { h.dmg.total += v; } else { h.bonus += v; h.total += v; } }
};
const cleaveRoll = (ch, V, res, great) => {
  const a = ch.attacks.find((x) => x.id === res.aid), av = V.attacks[res.aid], h0 = res.hits[0]; if (!a || !av || !h0) return;
  const expr = (av.dice || []).map((d) => d.n + 'd' + d.s).join('+') + (num(av.flat) ? (num(av.flat) > 0 ? '+' : '') + num(av.flat) : '');
  window.Dice.check((great ? 'Great Cleave' : 'Cleave') + ': ' + a.name, h0.bonus, { noAdv: true });
  if (expr) setTimeout(() => window.Dice.damage(a.name + ' (' + (great ? 'Great Cleave' : 'Cleave') + ')', expr), 120);
};
P.decorate = (card, res) => {
  const a = App(), ch = a && a.ch; if (!ch || !card || res.secret || (res.characterId && res.characterId !== ch.id) || ch.pgmSceneKey) return;
  const V = a.V, body = card.querySelector('.rc-body'); if (!body) return;
  const box = document.createElement('div'); box.className = 'rc-p35';
  const draw = () => {
    const sit = P.situational(ch, V, res), used = res._sit || (res._sit = {});
    let h = '';
    if (sit.length) h += '<div class="rc-sit"><small>Does any of this apply?</small>' + sit.map((s) => '<button type="button" class="mini-btn' + (used[s.key] ? ' on' : '') + '" data-p35-sit="' + esc(s.key) + '" title="' + esc(s.src + (s.note ? ': ' + s.note : '')) + '">' + (used[s.key] ? '✓ ' : '') + sgn(s.v) + (s.dmg ? ' dmg' : '') + ' ' + esc(s.src) + (s.note ? ' <i>' + esc(s.note) + '</i>' : '') + '</button>').join('') + '</div>';
    if (res.kind === 'check' && /reflex/i.test(res.label || '')) {
      const imp = find(ch, /improved evasion/i)[0], ev = imp || find(ch, /^evasion$/i)[0];
      if (ev) { const ok = res.dc != null ? (res.nat20 || (!res.nat1 && res.total >= res.dc)) : null; h += '<div class="rc-trig">' + esc(ev.name) + ': ' + (ok === true ? '<b>made it, no damage</b> from a half-damage effect.' : ok === false ? (imp ? '<b>failed, but only half damage.</b>' : 'failed: full damage.') : 'made it = no damage' + (imp ? '; failed = half' : '') + ' (from effects that allow half). Light or no armor only.') + '</div>'; }
    }
    if (res.kind === 'attack') {
      const at = ch.attacks.find((x) => x.id === res.aid);
      const melee = at && !(at.tags || []).includes('ranged');
      const hitAny = (res.hits || []).some((x) => x._resolved && x.hit);
      const cl = melee && (find(ch, /^great cleave$/i)[0] || find(ch, /^cleave$/i)[0]);
      if (cl && hitAny && (/great/i.test(cl.name) || !res._cleaved)) h += '<div class="rc-trig">Did that drop it? <button type="button" class="mini-btn" data-p35-cleave>' + esc(cl.name) + ': one more attack (' + sgn(res.hits[0].bonus) + ')</button></div>';
      const sf = find(ch, /stunning fist/i)[0];
      const unarmed = at && /unarmed|fist|strike|punch|kick|flurry/i.test(at.name + ' ' + (at.tags || []).join(' '));
      if (sf && unarmed && !res._sf && canUse(V, sf) && !(res.hits || []).every((x) => x._resolved)) h += '<div class="rc-trig"><button type="button" class="mini-btn" data-p35-sf>Declared ' + esc(sf.name) + ' on this attack' + (usesLeft(V, sf) != null ? ' (' + usesLeft(V, sf) + ' left)' : '') + '</button><small>Spends a use even on a miss.</small></div>';
      if (res._sf) h += '<div class="rc-trig">' + esc(sf ? sf.name : 'Stunning Fist') + ' used on this attack: on a hit the target makes a Fortitude save or is stunned for 1 round.</div>';
      const M = window.Move35; if (M && (res.hits || []).length > 1) { const m = M.state(ch); if (m && m.ft > 5 && m.mode !== 'step') h += '<div class="rc-trig warn">You moved ' + m.ft + ' ft this turn: a full attack only works if you moved no more than a 5-ft step. Count just the first swing.</div>'; }
    }
    box.innerHTML = h; box.hidden = !h;
  };
  draw();
  body.after(box);
  box.addEventListener('click', (e) => {
    const sb = e.target.closest('[data-p35-sit]');
    if (sb) {
      const s = P.situational(ch, V, res).find((x) => x.key === sb.dataset.p35Sit); if (!s) return;
      const on = !res._sit[s.key]; res._sit[s.key] = on; bump(res, s, on ? 1 : -1);
      body.innerHTML = window.Dice.cardHtml(res); const sp = card.querySelector('.rc-spin text'); if (sp && res.d20) sp.textContent = res.d20;
      E.log(ch, '🎲 ' + (on ? 'Added ' : 'Took off ') + sgn(s.v) + ' ' + s.src + ': ' + window.Dice.textOf(res), 'info');
      if (res.kind === 'check' && window.Foundry && window.Foundry.connected && window.Foundry.sendRoll) { try { window.Foundry.sendRoll(res, '↻ ' + window.Dice.textOf(res) + ' (with ' + sgn(s.v) + ' ' + s.src + ')'); } catch (err) { /* */ } }
      draw(); return;
    }
    if (e.target.closest('[data-p35-cleave]')) { const cl = find(ch, /^great cleave$/i)[0] || find(ch, /^cleave$/i)[0]; res._cleaved = true; cleaveRoll(ch, V, res, cl && /great/i.test(cl.name)); draw(); return; }
    if (e.target.closest('[data-p35-sf]')) { const sf = find(ch, /stunning fist/i)[0]; if (!sf) return; res._sf = true; App().act(sf.name, (ev, c) => E.activate(c, sf.id, ev, {})); draw(); }
  });
  // redraw when a hit is marked (Cleave appears)
  card.addEventListener('click', (e) => { if (e.target.closest('[data-resolve]')) setTimeout(draw, 0); });
};
document.addEventListener('pg:roll', (e) => {
  const res = e.detail; if (!res || (res.kind !== 'check' && res.kind !== 'attack')) return;
  if (res._p35) return; res._p35 = true;
  const host = document.getElementById('rollHost'), card = host && host.lastElementChild;
  try { P.decorate(card, res); } catch (err) { console.warn('prompts card', err); }
});
})();
