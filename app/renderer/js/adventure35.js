/* Optional "Adventure" layout for the Sheet's Overview: a three-column character screen in the style of a computer
   RPG — the hero (portrait, bars, conditions), the numbers (abilities, defenses, attacks), and a progression tree
   for every class (what you have, what comes next). Original look, built from the app's own theme; no outside art.
   Classic stays the default: switch in Settings › Look or with the chip at the top of the page. */
(function () {
'use strict';
const E = window.Engine, D = window.D35;
const A = (window.Adventure35 = {});
const esc = (s) => window.UI.esc(s), icon = (n) => window.UI.icon(n), num = (v) => E.num(v);
const sgn = (n) => (Number(n) >= 0 ? '+' : '') + Number(n);
const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

A.on = () => ((window.App && window.App.settings && window.App.settings.uiMode) || 'classic') === 'adventure';
A.set = (mode) => { const App = window.App; App.settings.uiMode = mode; App.saveSettings(); App.render(); };

// XP within the current ECL band
const xpInfo = (d, cc) => {
  const ecl = Math.max(1, cc.level + num(d.race && d.race.hd) + num(d.race && d.race.la));
  const now = num(d.xp), lo = 500 * ecl * (ecl - 1), hi = 500 * (ecl + 1) * ecl;
  return { ecl, now, lo, hi, pct: hi > lo ? Math.max(0, Math.min(1, (now - lo) / (hi - lo))) : 0 };
};
const bar = (label, cur, max, cls, tip) => '<div class="adv-bar ' + (cls || '') + '"' + (tip ? ' data-tip="' + esc(tip) + '"' : '') + '><span class="adv-bar-l">' + esc(label) + '</span><span class="adv-bar-t"><i style="width:' + Math.round(100 * Math.max(0, Math.min(1, max > 0 ? cur / max : 0))) + '%"></i></span><span class="adv-bar-n">' + cur + ' / ' + max + '</span></div>';

// one class as a column of level nodes: specials from its table, features matched by name for the tooltip text
function tree(c, cc) {
  const def = c.def || {}, L = Math.max(0, Math.floor(num(c.level)));
  const len = (def.table || []).length || Math.max(L, 20);
  const show = Math.min(len, Math.max(L + 3, Math.min(len, 10)));
  const feats = def.features || [];
  const findText = (name) => { const n = E.slug(String(name).replace(/[+\d/×].*$/, '').trim()); const f = feats.find((x) => E.slug(x.name || '').startsWith(n) || n.startsWith(E.slug(x.name || '').slice(0, 8))); return f ? String(f.text || '').slice(0, 400) : ''; };
  let h = '<div class="adv-tree"><div class="adv-tree-h"><b>' + esc(c.name) + '</b><small>' + L + ' / ' + len + '</small></div><ol>';
  for (let lv = 1; lv <= show; lv++) {
    const row = D.rowAt(def, lv) || {}, sp = String(row.special || '').replace(/^—$/, '').trim();
    const got = lv <= L, next = lv === L + 1;
    const parts = sp ? sp.split(/,\s*(?![^()]*\))/).map((x) => x.trim()).filter(Boolean) : [];
    h += '<li class="' + (got ? 'a-got' : next ? 'a-next' : 'a-later') + (parts.length ? '' : ' a-plain') + '"><span class="adv-node">' + lv + '</span><span class="adv-feats">' +
      (parts.length ? parts.map((p) => { const t = findText(p); return '<span class="adv-f"' + (t ? ' data-tip="' + esc('text:' + p + '\n' + t) + '"' : '') + '>' + esc(p) + '</span>'; }).join('') : '<span class="adv-f dim">' + (got ? 'Numbers go up' : '—') + '</span>') +
      (next ? '<em>next</em>' : '') + '</span></li>';
  }
  if (show < len) h += '<li class="a-later a-plain"><span class="adv-node">…</span><span class="adv-feats"><span class="adv-f dim">to ' + ord(len) + ' level</span></span></li>';
  return h + '</ol></div>';
}

A.view = (ch, V) => {
  const d = ch.d35, cc = D.calcClasses(d), xp = xpInfo(d, cc), st = V.stats;
  const hp = E.healthPool(ch), hv = hp ? V.pools[hp.id] : null;
  const port = E.activePortrait ? E.activePortrait(ch) : {};
  const pools = (ch.pools || []).filter((p) => p !== hp && V.pools[p.id] && num(V.pools[p.id].max) > 0).slice(0, 6);
  const conds = (ch.features || []).filter((f) => f.on && f.mode === 'toggle').slice(0, 14);
  const cls = d.classes.map((c) => c.name + ' ' + c.level).join(' / ') || 'No class yet';
  const val = (id) => (st[id] ? st[id].value : 0);
  const numBox = (id, label, signed) => st[id] ? '<button type="button" class="adv-num" data-tip="b35:' + id + '" data-s35="stat" data-v="' + id + '"><small>' + esc(label) + '</small><b>' + (id === 'sr' && !val(id) ? '—' : signed ? sgn(val(id)) : val(id)) + '</b></button>' : '';

  let h = '<div class="adv">';
  // ---- hero
  h += '<section class="adv-col adv-hero"><div class="adv-frame"><div class="adv-port">' + (port.src ? '<img alt="" src="' + esc(port.src) + '">' : '<span>' + esc((ch.name || '?').trim().charAt(0).toUpperCase()) + '</span>') + '</div>' +
    '<h2>' + esc(ch.name) + '</h2><p class="adv-sub">' + esc([d.race ? d.race.name : '', D.sizeName(d)].filter(Boolean).join(' · ')) + '</p><p class="adv-sub">' + esc(cls) + '</p>' +
    '<div class="adv-lv"><span>Level</span><b>' + cc.level + '</b>' + (xp.ecl !== cc.level ? '<small>ECL ' + xp.ecl + '</small>' : '') + '</div>' +
    '<div class="adv-bar xp" data-tip="' + esc('text:Experience\n' + xp.now.toLocaleString() + ' XP. Next level at ' + xp.hi.toLocaleString() + ' XP.') + '"><span class="adv-bar-l">XP</span><span class="adv-bar-t"><i style="width:' + Math.round(xp.pct * 100) + '%"></i></span><span class="adv-bar-n">' + Math.round(xp.pct * 100) + '%</span></div>' +
    (hv ? bar('HP', hv.cur, hv.max, 'hp') : '') + pools.map((p) => bar(p.name, V.pools[p.id].cur, V.pools[p.id].max, 'res')).join('') +
    '<div class="adv-conds">' + (conds.length ? conds.map((f) => '<button type="button" class="chip sm on" data-a="use" data-id="' + esc(f.id) + '" data-tip="feat:' + esc(f.id) + '">' + icon(f.icon || 'sparkles') + ' ' + esc(f.name) + '</button>').join('') : '<span class="hint">Nothing active.</span>') + '</div>' +
    '<div class="adv-row3">' + numBox('land', 'Speed') + numBox('init', 'Init', true) + numBox('hp_max', 'Max HP') + '</div></div></section>';

  // ---- numbers
  h += '<section class="adv-col adv-stats"><div class="adv-frame"><h3>Attributes</h3><div class="adv-abil">';
  for (const a of D.ABIL) {
    const sv = st[a]; if (!sv) continue;
    h += '<button type="button" class="adv-gem' + (sv.value !== sv.perm ? ' temp' : '') + '" data-tip="b35:' + a + '" data-s35="stat" data-v="' + a + '"><small>' + D.ABIL_ABBR[a] + '</small><b>' + sv.value + '</b><i>' + sgn(sv.mod) + '</i></button>';
  }
  h += '</div><h3>Defense</h3><div class="adv-row3">' + numBox('ac', 'AC') + numBox('touch', 'Touch') + numBox('ff', 'Flat-footed') + '</div>' +
    '<div class="adv-row3">' + numBox('fort', 'Fortitude', true) + numBox('ref', 'Reflex', true) + numBox('will', 'Will', true) + '</div>' +
    '<h3>Offense</h3><div class="adv-row3">' + numBox('bab', 'Base attack', true) + numBox('grapple', 'Grapple', true) + numBox('sr', 'Spell res.') + '</div><div class="adv-atk">';
  for (const a of (ch.attacks || []).slice(0, 8)) {
    const av = V.attacks[a.id]; if (!av) continue;
    h += '<div class="adv-atk-r"><button type="button" class="adv-atk-i" data-s35="atk" data-v="' + esc(a.id) + '" title="Roll the full attack">' + icon(a.icon || 'broadsword') + '</button><b>' + esc(a.name) + '</b><span class="adv-atk-h" data-tip="hit:' + esc(a.id) + '">' + av.hits.slice(0, 6).map(sgn).join('/') + '</span><span class="adv-atk-d" data-tip="dmg:' + esc(a.id) + '">' + esc(av.text) + '</span></div>';
  }
  h += '</div></div></section>';

  // ---- progression trees
  h += '<section class="adv-col adv-prog"><div class="adv-frame"><h3>Progression</h3>' + (d.classes.length ? d.classes.map((c) => tree(c, cc)).join('') : '<p class="hint">Add a class on the Classes page and its levels show up here.</p>') +
    (() => { // feats by the character levels that grant them (1st, 3rd, 6th… plus class bonus feats taken)
      const fs = (ch.features || []).filter((f) => f.origin && f.origin.type === 'feat');
      const slots = []; for (let lv = 1; lv <= Math.max(cc.level, 1) + 3 && lv <= 40; lv++) if (lv === 1 || lv % 3 === 0) slots.push(lv);
      return '<div class="adv-tree feats"><div class="adv-tree-h"><b>Feats</b><small>' + fs.length + ' taken</small></div><div class="adv-chips">' + fs.map((f) => '<span class="adv-f" data-tip="feat:' + esc(f.id) + '">' + esc(f.name) + '</span>').join('') + '</div>' +
        '<p class="hint">Feat levels: ' + slots.map((lv) => '<span class="' + (lv <= cc.level ? 'a-got' : 'a-nx') + '">' + ord(lv) + '</span>').join(' · ') + '</p></div>';
    })() + '</div></section>';
  return h + '</div>';
};
})();
