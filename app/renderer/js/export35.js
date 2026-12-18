/* Export a character: a 3.5 stat block to copy (forums, Discord, a Foundry journal) and a printable character sheet
   (print it, or choose "Microsoft Print to PDF" to save a PDF). Every number comes from the app's own maths. */
(function () {
'use strict';
const E = window.Engine, UI = window.UI, D = window.D35;
const esc = UI.esc, icon = UI.icon, num = E.num;
const X = (window.Export35 = {});
const sg = (v) => (v >= 0 ? '+' : '-') + Math.abs(v); // plain characters so it pastes anywhere
const ABIL = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const NAME = { str: 'Str', dex: 'Dex', con: 'Con', int: 'Int', wis: 'Wis', cha: 'Cha' };

/* ---------- the pieces ---------- */
X.parts = (ch, V) => {
  const d = ch.d35, st = (k) => (V.stats[k] ? V.stats[k].value : 0), cc = D.calcClasses(d);
  const classes = d.classes.map((c) => c.name + ' ' + c.level).join('/') || 'No class';
  const con = V.stats.con ? V.stats.con.mod || 0 : 0, lv = D.level(d);
  // gestalt: one Hit Die per level, the bigger of the two sides (SRD); racial Hit Dice use the race's own die
  const dice = {};
  if (cc.gestalt && cc.perLevel) for (const r of cc.perLevel) dice[r.hd] = (dice[r.hd] || 0) + 1;
  else for (const c of d.classes) { const h = num(c.def && c.def.hd) || 8; dice[h] = (dice[h] || 0) + num(c.level); }
  const rHD = num(d.race && d.race.hd);
  const hd = Object.entries(dice).filter(([, n]) => n > 0).sort((a, b) => b[0] - a[0]).map(([h, n]) => n + 'd' + h)
    .concat(rHD ? [rHD + 'd' + (num(d.race.hdSize) || 8)] : []).join('+');
  const hpPool = E.healthPool(ch), hp = hpPool && V.pools[hpPool.id] ? V.pools[hpPool.id] : { max: st('hp_max'), cur: st('hp_max') };
  // Land Speed already has armor, load and conditions in it ("speed" is the bare number before those)
  const speed = ['land', 'fly', 'swim', 'climb', 'burrow'].map((k) => [k, st(k)]).filter(([k, v]) => v > 0).map(([k, v]) => (k === 'land' ? '' : k + ' ') + v + ' ft.').join(', ');
  const atk = ch.attacks.filter((a) => V.attacks[a.id]).map((a) => {
    const r = V.attacks[a.id], hits = (r.hits || []).map(sg);
    return { name: a.name, ranged: (a.tags || []).includes('ranged') || a.stat === 'ranged', first: hits[0] || '+0', all: hits.join('/'), dmg: r.text || '', crit: a.crit && a.crit !== '20/×2' ? a.crit.replace('×', 'x') : '', best: (r.hits || [0])[0] };
  }).sort((a, b) => b.best - a.best);
  const atkText = (x, full) => x.name + ' ' + (full ? x.all : x.first) + ' ' + (x.ranged ? 'ranged' : 'melee') + ' (' + x.dmg + (x.crit ? ', ' + x.crit : '') + ')';
  const skills = D.skillDefs(d).filter((s) => num((d.skills[s.key] || {}).ranks) > 0 && V.stats['sk_' + s.key]).map((s) => s.label + ' ' + sg(st('sk_' + s.key)));
  const by = (t) => ch.features.filter((f) => f.origin && f.origin.type === t && !f.off).map((f) => f.name);
  const gear = (d.gear.items || []).map((i) => i.name + (num(i.qty) > 1 ? ' (' + num(i.qty) + ')' : ''));
  const coins = Object.entries(d.gear.coins || {}).filter(([, v]) => num(v)).map(([k, v]) => num(v) + ' ' + k);
  return {
    name: ch.name, race: d.race ? d.race.name : '', classes, level: lv, ecl: lv + num(d.race && d.race.la), size: D.sizeName(d), align: d.info.alignment || '',
    hd: hd + (con ? (con > 0 ? '+' : '-') + Math.abs(con * lv) : ''), hp: hp.max, hpNow: hp.cur,
    init: st('init'), speed: speed || '30 ft.', ac: st('ac'), touch: st('touch'), ff: st('ff'),
    bab: st('bab'), grapple: st('grapple'), saves: { fort: st('fort'), ref: st('ref'), will: st('will') },
    abil: ABIL.map((a) => ({ a, score: V.stats[a] ? V.stats[a].value : 10, mod: V.stats[a] ? V.stats[a].mod : 0 })),
    attack: atk[0] ? atkText(atk[0], false) : '', fullAttack: atk.length ? atkText(atk[0], true) + (atk.slice(1).filter((x) => x.ranged !== atk[0].ranged).slice(0, 1).map((x) => '; or ' + atkText(x, true)).join('')) : '', attacks: atk, atkText,
    skills, feats: by('feat'), special: by('class').concat(by('race')), gear: gear.concat(coins.length ? [coins.join(', ')] : []),
    sr: st('sr'), dr: (d.dr || []).map((x) => (x.amt || x.v || '') + '/' + (x.by || x.type || '—')).filter((t) => !/^\//.test(t)),
  };
};

/* ---------- stat block ---------- */
X.statBlock = (ch, V) => {
  const p = X.parts(ch, V);
  const lines = [
    p.name,
    [p.race, p.classes].filter(Boolean).join(' '),
    [p.size, p.race ? 'Humanoid (' + p.race.toLowerCase() + ')' : ''].filter(Boolean).join(' ') + (p.ecl !== p.level ? '; ECL ' + p.ecl : ''),
    'Hit Dice: ' + p.hd + ' (' + p.hp + ' hp)',
    'Initiative: ' + sg(p.init),
    'Speed: ' + p.speed,
    'Armor Class: ' + p.ac + ', touch ' + p.touch + ', flat-footed ' + p.ff,
    'Base Attack/Grapple: ' + sg(p.bab) + '/' + sg(p.grapple),
    p.attack ? 'Attack: ' + p.attack : null,
    p.fullAttack ? 'Full Attack: ' + p.fullAttack : null,
    p.special.length ? 'Special Qualities: ' + p.special.join(', ') : null,
    p.sr ? 'Spell Resistance: ' + p.sr : null,
    p.dr.length ? 'Damage Reduction: ' + p.dr.join(', ') : null,
    'Saves: Fort ' + sg(p.saves.fort) + ', Ref ' + sg(p.saves.ref) + ', Will ' + sg(p.saves.will),
    'Abilities: ' + p.abil.map((x) => NAME[x.a] + ' ' + x.score).join(', '),
    p.skills.length ? 'Skills: ' + p.skills.join(', ') : null,
    p.feats.length ? 'Feats: ' + p.feats.join(', ') : null,
    p.align ? 'Alignment: ' + p.align : null,
    p.gear.length ? 'Possessions: ' + p.gear.join(', ') : null,
  ];
  return lines.filter(Boolean).join('\n');
};

/* ---------- printable sheet ---------- */
X.printHTML = (ch, V) => {
  const p = X.parts(ch, V), box = (t, inner, cls) => '<section class="' + (cls || '') + '"><h2>' + esc(t) + '</h2>' + inner + '</section>';
  const list = (a) => (a.length ? '<p>' + a.map(esc).join(', ') + '</p>' : '<p class="none">—</p>');
  const pr = E.activePortrait ? E.activePortrait(ch) : null, src = pr && (typeof pr === 'string' ? pr : pr.src);
  const portrait = typeof src === 'string' && /^(data:image\/|https?:|file:|blob:)/.test(src) ? src : null;
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(p.name) + ' — character sheet</title><style>' +
    '@page{size:auto;margin:12mm}*{box-sizing:border-box}body{font:11pt/1.35 Georgia,"Times New Roman",serif;color:#111;margin:0}' +
    'header{display:flex;gap:14px;align-items:center;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:10px}header img{width:64px;height:64px;object-fit:cover;border-radius:6px}' +
    'h1{font-size:20pt;margin:0}header p{margin:2px 0;color:#333}h2{font:bold 9pt Arial,sans-serif;text-transform:uppercase;letter-spacing:.08em;margin:0 0 4px;border-bottom:1px solid #999}' +
    '.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.wide{grid-column:span 3}.two{grid-column:span 2}section{break-inside:avoid}' +
    '.abil{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;text-align:center}.abil div{border:1px solid #111;border-radius:6px;padding:4px}.abil b{display:block;font-size:15pt}.abil small{font:8pt Arial,sans-serif}' +
    'table{width:100%;border-collapse:collapse;font-size:10pt}td,th{border-bottom:1px solid #ccc;padding:2px 4px;text-align:left}th{font:bold 8pt Arial,sans-serif;color:#444}' +
    '.big{font-size:15pt;font-weight:bold}.none{color:#888}p{margin:0}.skills{columns:2;font-size:10pt}.skills div{break-inside:avoid}' +
    '</style></head><body>' +
    '<header>' + (portrait ? '<img src="' + esc(portrait) + '" alt="">' : '') + '<div><h1>' + esc(p.name) + '</h1><p>' + esc([p.race, p.classes].filter(Boolean).join(' · ')) + '</p><p>' + esc(['Level ' + p.level + (p.ecl !== p.level ? ' (ECL ' + p.ecl + ')' : ''), p.size, p.align].filter(Boolean).join(' · ')) + '</p></div></header>' +
    '<div class="grid">' +
    box('Abilities', '<div class="abil">' + p.abil.map((x) => '<div><small>' + NAME[x.a].toUpperCase() + '</small><b>' + x.score + '</b><small>' + sg(x.mod) + '</small></div>').join('') + '</div>', 'wide') +
    box('Hit points', '<p class="big">' + p.hpNow + ' / ' + p.hp + '</p><p>Hit Dice ' + esc(p.hd) + '</p>') +
    box('Armor class', '<p class="big">' + p.ac + '</p><p>Touch ' + p.touch + ' · Flat-footed ' + p.ff + '</p>') +
    box('Combat', '<p>Initiative ' + sg(p.init) + '</p><p>BAB ' + sg(p.bab) + ' · Grapple ' + sg(p.grapple) + '</p><p>Speed ' + esc(p.speed) + '</p>') +
    box('Saves', '<table><tr><th>Fortitude</th><th>Reflex</th><th>Will</th></tr><tr><td class="big">' + sg(p.saves.fort) + '</td><td class="big">' + sg(p.saves.ref) + '</td><td class="big">' + sg(p.saves.will) + '</td></tr></table>') +
    box('Attacks', p.attacks.length ? '<table><tr><th>Attack</th><th>To hit</th><th>Damage</th><th>Crit</th></tr>' + p.attacks.map((a) => '<tr><td>' + esc(a.name) + '</td><td>' + esc(a.all) + '</td><td>' + esc(a.dmg) + '</td><td>' + esc(a.crit || '20/x2') + '</td></tr>').join('') + '</table>' : '<p class="none">—</p>', 'two') +
    box('Skills', p.skills.length ? '<div class="skills">' + p.skills.map((s) => '<div>' + esc(s) + '</div>').join('') + '</div>' : '<p class="none">—</p>', 'two') +
    box('Feats', list(p.feats)) +
    box('Special abilities', list(p.special), 'wide') +
    box('Equipment', list(p.gear), 'wide') +
    (p.sr || p.dr.length ? box('Defenses', '<p>' + [p.sr ? 'Spell resistance ' + p.sr : '', p.dr.length ? 'DR ' + p.dr.join(', ') : ''].filter(Boolean).map(esc).join(' · ') + '</p>', 'wide') : '') +
    '</div></body></html>';
};
X.print = (ch, V) => {
  const f = document.createElement('iframe');
  f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(f);
  f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } finally { setTimeout(() => f.remove(), 2000); } };
  f.srcdoc = X.printHTML(ch, V);
};

/* ---------- window ---------- */
X.open = () => {
  const A = window.App, ch = A && A.ch; if (!ch || !ch.d35) return;
  const text = X.statBlock(ch, A.V);
  UI.modal({ title: 'Export ' + ch.name, icon: 'scroll-unfurled', cls: 'wide',
    body: '<p class="hint">A 3.5 stat block worked out from the sheet. Copy it into a forum post, Discord or a Foundry journal.</p><textarea class="in" id="xpText" rows="16" readonly style="width:100%;font-family:ui-monospace,Consolas,monospace;font-size:13px">' + esc(text) + '</textarea>',
    footer: '<button type="button" class="btn" id="xpPrint">' + icon('quill-ink') + ' Print or save as PDF</button><span class="grow"></span><button type="button" class="btn primary" id="xpCopy">Copy stat block</button>',
    onMount: (m) => {
      m.querySelector('#xpCopy').onclick = async () => {
        try { await navigator.clipboard.writeText(text); } catch (e) { const t = m.querySelector('#xpText'); t.select(); document.execCommand('copy'); }
        UI.toast({ text: 'Stat block copied', icon: 'scroll-unfurled' });
      };
      m.querySelector('#xpPrint').onclick = () => { X.print(ch, A.V); UI.toast({ text: 'Printing…', sub: 'To save a PDF, choose “Microsoft Print to PDF” as the printer.' }); };
    } });
};
X.headButton = (ch) => (ch && ch.d35 ? '<button type="button" class="btn sm ghost" data-export-open="1">' + icon('scroll-unfurled') + ' Export</button>' : '');
document.addEventListener('click', (e) => { if (e.target.closest('[data-export-open]')) X.open(); });
})();
