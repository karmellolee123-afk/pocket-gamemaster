/* "Show my full attack": every swing before you roll, what applies to each one, what a crit adds, and,
   after you mark which swings hit, the exact dice to pick up. Also the DM's "Test this ability", which runs
   the same preview on a throwaway copy of the character with and without the ability (no uses, HP or
   charges are spent on the real sheet), and rulings remembered right where the question comes up. */
(function () {
'use strict';
const UI = window.UI, App = window.App, E = window.Engine, esc = UI.esc;
const sgn = (n) => (n >= 0 ? '+' : '−') + Math.abs(n);
const ONCE = /once per (turn|round)|first (successful )?(hit|attack)|only once each (turn|round)/i;

// a dice pool: { 'd6|fire': 6, ... } + flat
const addPool = (pool, n, s, type) => { if (!n) return; const k = s + '|' + (type || ''); pool[k] = (pool[k] || 0) + n; };
const poolText = (pool, flat) => {
  const parts = Object.entries(pool).filter(([, n]) => n > 0).sort((a, b) => +b[0].split('|')[0] - +a[0].split('|')[0]).map(([k, n]) => { const [s, t] = k.split('|'); return n + 'd' + s + (t ? ' ' + t : ''); });
  if (flat) parts.push(String(flat)); return parts.join(' + ') || '0';
};

// what one attack does with this character's current numbers
function breakdown(ch, V, aid) {
  const a = ch.attacks.find((x) => x.id === aid), av = V.attacks[aid]; if (!a || !av) return null;
  const crit = window.FX35 && window.FX35.parseCrit ? window.FX35.parseCrit(a.crit) : { lo: 20, mult: 2 };
  const weaponDice = av.dice.filter((d) => d.src === a.name && !d.nocrit && !/sneak|precision/i.test(d.type || ''));
  const keepFlat = (av.flatParts || []).filter((p) => p.applied && p.nocrit && (p.op || 'add') === 'add').reduce((s, p) => s + (Number(p.v) || 0), 0);
  const multFlat = (Number(av.flat) || 0) - keepFlat;
  const appliedHit = (av.hitParts || []).filter((p) => p.applied && p.fid && Number(p.v)), appliedDmg = (av.flatParts || []).filter((p) => p.applied && p.fid && Number(p.v));
  const featDice = av.dice.filter((d) => d.fid);
  const srcIds = new Set([].concat(appliedHit, appliedDmg, featDice).map((p) => p.fid));
  const sources = [...srcIds].map((fid) => ch.features.find((f) => f.id === fid)).filter(Boolean);
  const riders = sources.filter((f) => ONCE.test((f.desc || '') + ' ' + (f.name || '')));
  return { a, av, crit, weaponDice, multFlat, keepFlat, appliedHit, appliedDmg, featDice, sources, riders, hits: av.hits };
}
UI.attackBreakdown = breakdown;

// rulings the DM has made about features used together (campaign-wide or for one character)
const comboKey = (ids) => ids.slice().sort().join('+');
const rulingsFor = (ch, ids) => { const k = comboKey(ids), out = []; const camp = (App.settings.rulings || {})[k]; if (camp) out.push(Object.assign({ scope: 'campaign' }, camp)); const mine = (ch.rulings || {})[k]; if (mine) out.push(Object.assign({ scope: 'character' }, mine)); return out; };

// "Where the numbers come from": every piece of the first swing's to-hit and of each hit's damage
function whereFrom(ch, V, b) {
  try {
    const a = b.a, av = b.av, sg = (n) => (n >= 0 ? '+' : '−') + Math.abs(n), rows = [];
    const st = V.stats[a.stat] || V.stats[(a.tags || []).includes('ranged') ? 'ranged' : 'melee'];
    if (st) for (const t of st.terms || []) if (Number(t.v)) rows.push([t.label === 'BAB' ? 'Base attack bonus' : t.label, Number(t.v)]);
    if (st) for (const p of st.parts || []) if (p.applied && Number(p.v)) rows.push([p.src + (p.bt && p.bt !== 'untyped' ? ' (' + p.bt + ')' : ''), Number(p.v)]);
    let own = 0; try { own = Math.round(E.evalIn(V, a.hit || '0')); } catch (e) { own = 0; }
    if (own) rows.push(['This attack’s own bonus', own]);
    for (const p of av.hitParts || []) if (p.applied && Number(p.v)) rows.push([p.src + (p.bt && p.bt !== 'untyped' ? ' (' + p.bt + ')' : ''), Number(p.v)]);
    const sum = rows.reduce((x, r) => x + r[1], 0), first = (av.hits || [])[0];
    if (first != null && first !== sum) rows.push(['Weapon enhancement, size and other', first - sum]);
    const dice = (av.dice || []).map((d) => '<li><b>' + d.n + 'd' + d.s + '</b> ' + esc(d.type || '') + ' <small>from ' + esc(d.src || a.name) + (d.nocrit || /sneak|precision/i.test(d.type || '') ? ' · not multiplied on a crit' : ' · multiplies on a crit') + '</small></li>').join('');
    const flats = (av.flatParts || []).filter((p) => p.applied && Number(p.v)).map((p) => '<li><b>' + sg(Number(p.v)) + '</b> <small>' + esc(p.src) + (p.nocrit ? ' · not multiplied on a crit' : '') + '</small></li>').join('');
    let baseFlat = 0; try { baseFlat = Math.round(E.evalIn(V, a.flat || '0')); } catch (e) { baseFlat = 0; }
    return '<details class="ap-why" open><summary>Where the numbers come from</summary><div class="ap-why-g"><div><h4>To hit (first swing ' + (first != null ? sg(first) : '') + ')</h4><ul>' + rows.map(([k, v]) => '<li><b>' + sg(v) + '</b> <small>' + esc(k) + '</small></li>').join('') + '</ul>' + ((av.hits || []).length > 1 ? '<small>Later swings: ' + esc(av.hits.slice(1).map(sg).join(' / ')) + '</small>' : '') + '</div>' +
      '<div><h4>Damage on each hit (' + esc(av.text || '') + ')</h4><ul>' + dice + (baseFlat ? '<li><b>' + sg(baseFlat) + '</b> <small>' + esc(/str/i.test(a.flat || '') ? 'Strength' + (/1\.5|\*\s*1\.5/.test(a.flat || '') ? ' ×1½ (two-handed)' : '') : /dex/i.test(a.flat || '') ? 'Dexterity' : 'Base damage') + '</small></li>' : '') + flats + '</ul></div></div></details>';
  } catch (e) { return ''; }
}
UI.attackPreview = (aid, opts = {}) => {
  const ch = opts.ch || App.ch, V = opts.V || App.V, b = breakdown(ch, V, aid); if (!b) return;
  const live = !opts.ch, marks = b.hits.map(() => 'hit');
  const draw = (m) => {
    const pool = {}; let flat = 0, critPool = {}, critFlat = 0, onceUsed = false;
    b.hits.forEach((bonus, i) => {
      const mk = marks[i]; if (mk === 'miss') return;
      for (const d of b.av.dice) { if (d.fid && b.riders.some((r) => r.id === d.fid)) { if (onceUsed) continue; } addPool(pool, d.n, d.s, d.type); }
      const spentRiders = onceUsed ? b.appliedDmg.filter(p=>b.riders.some(r=>r.id===p.fid)&&(p.op||'add')==='add') : [];
      flat += (Number(b.av.flat)||0)-spentRiders.reduce((v,p)=>v+(Number(p.v)||0),0);
      if (b.riders.length) onceUsed = true;
      if (mk === 'crit') { for (const d of b.weaponDice) addPool(critPool, d.n * (b.crit.mult - 1), d.s, d.type); critFlat += (b.multFlat-spentRiders.filter(p=>!p.nocrit).reduce((v,p)=>v+(Number(p.v)||0),0)) * (b.crit.mult - 1); }
    });
    for (const [k, n] of Object.entries(critPool)) pool[k] = (pool[k] || 0) + n; flat += critFlat;
    const nHit = marks.filter((x) => x !== 'miss').length, nCrit = marks.filter((x) => x === 'crit').length;
    const perHit = E.diceText ? E.diceText(b.av.dice, b.av.flat) : b.av.text;
    const critAdd = poolText(Object.fromEntries(b.weaponDice.map((d) => [d.s + '|' + (d.type || ''), d.n * (b.crit.mult - 1)])), b.multFlat * (b.crit.mult - 1));
    const ids = b.sources.map((f) => f.id), rul = rulingsFor(ch, ids);
    // two once-per-turn riders together, or a rider with a multi-attack and no ruling yet: say what to ask
    const asks = [];
    if (b.riders.length && b.hits.length > 1 && !rul.length) asks.push('Does ' + b.riders.map((f) => f.name).join(' and ') + ' apply to every hit of ' + b.a.name + ', or only the first? (Counted once here.)');
    if (b.riders.length > 1 && !rul.length) asks.push('Do ' + b.riders.map((f) => f.name).join(' and ') + ' stack on the same hit?');
    m.querySelector('#apBody').innerHTML =
      (rul.length ? '<div class="ap-rul">' + rul.map((r) => '<p><b>Ruling (' + (r.scope === 'campaign' ? 'whole campaign' : 'this character') + '):</b> ' + esc(r.text) + '</p>').join('') + '</div>' : '') +
      (asks.length ? '<div class="ap-ask">' + asks.map((q) => '<p>❓ ' + esc(q) + '</p>').join('') + '</div>' : '') +
      '<div class="ap-sum"><span>Every hit: <b>' + esc(perHit) + '</b></span><span>Crit ' + (b.crit.lo < 20 ? b.crit.lo + '–20' : '20') + ' ×' + b.crit.mult + ' adds <b>' + esc(critAdd) + '</b>' + (b.keepFlat ? ' <small>(+' + b.keepFlat + ' precision doesn’t multiply)</small>' : '') + '</span></div>' +
      whereFrom(ch, V, b) +
      '<table class="t35 ap-swings"><thead><tr><th>Swing</th><th>To hit</th><th>Damage</th><th>Result</th></tr></thead><tbody>' + b.hits.map((bonus, i) => '<tr class="' + marks[i] + '"><td>' + (i + 1) + '</td><td><b>' + sgn(bonus) + '</b></td><td>' + esc(perHit) + (marks[i] === 'crit' ? ' <small>+ ' + esc(critAdd) + '</small>' : '') + '</td><td><div class="seg sm">' + [['miss', 'Miss'], ['hit', 'Hit'], ['crit', 'Crit']].map(([k, l]) => '<button type="button" class="' + (marks[i] === k ? 'on' : '') + '" data-mk="' + i + ':' + k + '">' + l + '</button>').join('') + '</div></td></tr>').join('') + '</tbody></table>' +
      (b.sources.length ? '<div class="sec-title">On every swing</div><ul class="ap-src">' + b.sources.map((f) => { const h = b.appliedHit.filter((p) => p.fid === f.id).reduce((s, p) => s + (Number(p.v) || 0), 0), dm = b.appliedDmg.filter((p) => p.fid === f.id).reduce((s, p) => s + (Number(p.v) || 0), 0), dd = b.featDice.filter((d) => d.fid === f.id).map((d) => d.n + 'd' + d.s + (d.type ? ' ' + d.type : '')).join(' + ');
        return '<li><b>' + esc(f.name) + '</b> ' + [h ? sgn(h) + ' to hit' : '', dm ? sgn(dm) + ' damage' : '', dd].filter(Boolean).join(', ') + (b.riders.includes(f) ? ' <span class="tag">once per turn</span>' : '') + '</li>'; }).join('') + '</ul>' : '') +
      '<div class="ap-pool"><div><span>' + nHit + ' hit' + (nHit === 1 ? '' : 's') + (nCrit ? ', ' + nCrit + ' crit' + (nCrit > 1 ? 's' : '') : '') + '. Pick up:</span><b id="apPool">' + esc(poolText(pool, flat)) + '</b></div>' + (b.av.capped ? '<small>' + esc(b.av.capped) + '</small>' : '') + '</div>';
  };
  const m = UI.modal({ title: (opts.title || 'Full attack') + ': ' + b.a.name, icon: 'crossed-swords', cls: 'wide', body: '<div id="apBody"></div>',
    footer: (live ? '<button type="button" class="btn ghost" data-ap="ruling">Add a ruling</button>' : '') + '<button type="button" class="btn ghost" data-ap="copy">Copy dice</button><span class="grow"></span>' + (live ? '<button type="button" class="btn primary" data-ap="roll">Roll it</button>' : '<button type="button" class="btn primary" data-close>Done</button>') });
  draw(m);
  m.addEventListener('click', async (e) => {
    const mk = e.target.closest('[data-mk]'); if (mk) { const [i, k] = mk.dataset.mk.split(':'); marks[+i] = k; draw(m); return; }
    const ap = e.target.closest('[data-ap]'); if (!ap) return;
    if (ap.dataset.ap === 'copy') { const t = m.querySelector('#apPool').textContent; try { await navigator.clipboard.writeText(t); } catch (err) { /* clipboard blocked */ } UI.toast({ text: 'Copied: ' + t, kind: 'gold' }); }
    if (ap.dataset.ap === 'roll') { UI.closeModal(); window.Dice.attack(ch, V, aid); }
    if (ap.dataset.ap === 'ruling') {
      const ids = b.sources.map((f) => f.id); if (!ids.length) ids.push(b.a.id);
      const m2 = UI.modal({ title: 'Remember a ruling', icon: 'scales', cls: 'narrow', body: '<p class="hint" style="margin-top:0">For ' + esc(b.a.name) + (b.sources.length ? ' with ' + esc(b.sources.map((f) => f.name).join(', ')) : '') + '. It shows up here every time these are used together.</p><label class="fld"><span>Ruling</span><textarea class="in" rows="3" id="rlT" placeholder="e.g. Mountain Crushing Blow only applies to the first successful hit of Rampage."></textarea></label><label class="fld"><span>Applies to</span><select class="in" id="rlS"><option value="use">Just this use (goes in the log)</option><option value="character">This character</option><option value="campaign" selected>The whole campaign</option></select></label>',
        footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="rlGo">Save ruling</button>' });
      m2.querySelector('#rlGo').onclick = () => {
        const text = m2.querySelector('#rlT').value.trim(), scope = m2.querySelector('#rlS').value; if (!text) return;
        const k = comboKey(ids), rec = { text, at: Date.now(), names: b.sources.map((f) => f.name).concat([b.a.name]) };
        if (scope === 'campaign') { App.settings.rulings = Object.assign({}, App.settings.rulings, { [k]: rec }); App.saveSettings(); }
        else if (scope === 'character') App.edit((c) => { c.rulings = Object.assign({}, c.rulings, { [k]: rec }); });
        else App.edit((c) => { E.log(c, 'Ruling for this use: ' + text, 'info'); });
        UI.closeModal(); UI.toast({ text: 'Ruling saved', kind: 'gold' });
      };
    }
  });
};

/* DM: try an ability on a throwaway copy of the character */
UI.testAbility = (feat) => {
  const ch = App.ch; if (!ch || !ch.attacks.length) { UI.toast({ text: 'This character has no attacks to test with', kind: 'warn' }); return; }
  const clone = E.clone(ch), f = E.clone(feat); f.on = true; if (f.mode === 'toggle' || f.mode === 'active' || f.mode === 'passive') f.on = true;
  const at = clone.features.findIndex((x) => x.id === f.id); if (at >= 0) clone.features[at] = f; else clone.features.push(f);
  const without = E.clone(ch); without.features = without.features.filter((x) => x.id !== f.id);
  let V1, V0; try { V1 = E.compute(clone); V0 = E.compute(without); } catch (err) { UI.toast({ text: 'The ability has an error', sub: String(err.message || err), kind: 'warn' }); return; }
  // what the DM said this ability should do last time (saved from this window)
  const exp = (App.settings.expect || {})[f.name] || null, now = {};
  const rows = ch.attacks.map((a) => { const x1 = V1.attacks[a.id], x0 = V0.attacks[a.id]; if (!x1 || !x0) return '';
    now[a.name] = { hits: x1.hits.map(sgn).join('/'), text: x1.text };
    const was = exp && exp.res[a.name], same = !was || (was.hits === now[a.name].hits && was.text === now[a.name].text);
    const dh = (x1.hits[0] || 0) - (x0.hits[0] || 0), dn = x1.hits.length - x0.hits.length, da = Math.round((x1.avg - x0.avg) * 10) / 10;
    return '<tr' + (dh || dn || da ? ' class="chg"' : '') + '><td>' + esc(a.name) + '</td><td>' + esc(x0.hits.map(sgn).join('/')) + '</td><td>' + esc(x1.hits.map(sgn).join('/')) + '</td><td>' + esc(x0.text) + '</td><td>' + esc(x1.text) + '</td><td>' + (da ? sgn(da) : '—') + '</td>' + (exp ? '<td class="' + (same ? 'ok' : 'bad') + '">' + (!was ? 'new attack' : same ? '✓ as expected' : '✗ was ' + esc(was.hits + ', ' + was.text)) + '</td>' : '') + '<td><button type="button" class="mini-btn" data-ta="' + a.id + '">Full attack</button></td></tr>'; }).join('');
  const m = UI.modal({ title: 'Test: ' + (f.name || 'ability'), icon: 'test-tubes', cls: 'wide', body: '<p class="hint" style="margin-top:0">Runs on a copy of ' + esc(ch.name) + ' with the ability switched on. Nothing on the real sheet changes and no uses or charges are spent.</p><table class="t35 sc-prev"><thead><tr><th>Attack</th><th>To hit now</th><th>With it</th><th>Damage now</th><th>With it</th><th>Avg change</th>' + (exp ? '<th>Expected</th>' : '') + '<th></th></tr></thead><tbody>' + rows + '</tbody></table>' + (exp && exp.note ? '<p class="hint">Expected: ' + esc(exp.note) + '</p>' : ''),
    footer: '<button type="button" class="btn ghost" data-tx>Save these as expected</button><span class="grow"></span><button type="button" class="btn primary" data-close>Done</button>' });
  m.addEventListener('click', async (e) => {
    const b2 = e.target.closest('[data-ta]'); if (b2) UI.attackPreview(b2.dataset.ta, { ch: clone, V: V1, title: 'Test' });
    if (e.target.closest('[data-tx]')) { const note = await UI.prompt('Save expected results', 'Optional note, e.g. “the rider triggers once across eight hits”.', exp ? exp.note || '' : ''); if (note === null) return; App.settings.expect = Object.assign({}, App.settings.expect, { [f.name]: { res: now, note: String(note || '').trim(), at: Date.now() } }); App.saveSettings(); UI.toast({ text: 'Saved. Later tests compare against this.', kind: 'gold' }); }
  });
};
})();
