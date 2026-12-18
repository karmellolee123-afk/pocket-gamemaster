/* Three table helpers:
   1. "What can I do to this target?": filters your attacks and abilities by what the party knows about the
      target (from Foundry when you target a token, plus what you've learned and typed in).
   2. Downtime: projects that advance when the DM moves time forward (travel can count or not).
   3. Boss documents: the DM reads a Word/PDF/text file of bosses into homebrew monsters with phases,
      recharge powers and damage tiers by party level. */
(function () {
'use strict';
const UI = window.UI, App = () => window.App, E = () => window.Engine, esc = UI.esc;
const X = (window.Extras35 = {});

/* ---------- 1. what can I do to this target? ---------- */
const MATERIALS = ['magic', 'silver', 'cold iron', 'adamantine', 'good', 'evil', 'lawful', 'chaotic', 'epic', 'bludgeoning', 'piercing', 'slashing'];
X.knownOf = (name) => Object.assign({ name: name || 'Target', dr: '', resist: '', immune: '', vuln: '', flying: false, incorporeal: false, grappled: false, notes: '' }, ((App().settings.knownTargets || {})[String(name || '').toLowerCase()]) || {});
const attackTags = (ch, a) => { const txt = [a.name, (a.tags || []).join(' '), a.dmgType || '', (a.dice || []).map((d) => d.type || '').join(' ')].join(' ').toLowerCase();
  const it = ch.d35 && ch.d35.gear.items.find((x) => x.weapon && a.name.toLowerCase().includes(String(x.name || '').toLowerCase().split(' ')[0])); const more = it ? (it.name + ' ' + (it.weapon.type || '') + ' ' + (it.enh ? 'magic' : '') + ' ' + (window.Items35 ? window.Items35.classify(it).tags.join(' ') : '')).toLowerCase() : '';
  return txt + ' ' + more; };
X.options = (ch, V, k) => {
  const out = [];
  const drM = /(\d+)\s*\/\s*([a-z ,]+?)(?:\s+and\s+([a-z ]+))?$/i.exec(String(k.dr || '').trim());
  for (const a of ch.attacks) {
    const av = V.attacks[a.id]; if (!av) continue; const tags = attackTags(ch, a), why = [];
    const ranged = /ranged|bow|crossbow|sling|thrown|ray|javelin|dart|shuriken/.test(tags + ' ' + (a.range || ''));
    if (k.flying) why.push(ranged ? ['good', 'reaches a flying target'] : ['bad', 'melee only: it has to come to you']);
    if (drM) { const need = [drM[2], drM[3]].filter(Boolean).map((s) => s.trim().toLowerCase()); const beats = need.length && need.every((n) => n === '-' || n === '—' ? false : tags.includes(n) || (n === 'magic' && /magic|\+\d|epic/.test(tags))); why.push(beats ? ['good', 'gets past DR ' + k.dr] : ['bad', 'DR ' + k.dr + ' takes ' + drM[1] + ' off each hit']); }
    if (k.incorporeal) why.push(/magic|\+\d|ghost touch|force/.test(tags) ? ['good', 'can hurt an incorporeal target (50% miss unless ghost touch or force)'] : ['bad', 'can’t hurt it: needs a magic weapon']);
    for (const t of String(k.vuln || '').toLowerCase().split(/[,;]/).map((x) => x.trim()).filter(Boolean)) if (tags.includes(t)) why.push(['good', 'it’s vulnerable to ' + t + ' (+50%)']);
    for (const t of String(k.immune || '').toLowerCase().split(/[,;]/).map((x) => x.trim()).filter(Boolean)) if (tags.includes(t)) why.push(['bad', 'it’s immune to ' + t]);
    for (const t of String(k.resist || '').toLowerCase().split(/[,;]/).map((x) => x.trim()).filter(Boolean)) { const w = t.replace(/\s*\d+$/, ''); if (w && tags.includes(w)) why.push(['bad', 'it resists ' + t]); }
    out.push({ kind: 'attack', id: a.id, name: a.name, text: (av.hits[0] >= 0 ? '+' : '') + av.hits[0] + ', ' + av.text, why });
  }
  for (const f of ch.features) {
    const t = ((f.desc || '') + ' ' + f.name).toLowerCase(), why = [];
    if (k.grappled && /grappl|escape artist|freedom of movement/.test(t)) why.push(['good', 'helps with a grapple']);
    if (k.flying && f.mode !== 'passive' && !f.cond && /\b(ray|ranged|missile|bolt|arrows?|cone|line|burst|spread|range|fly|flight|earthbind|web|gust)\b/.test(t) && !/\bfall(ing)?\b/.test(t)) why.push(['good', 'works against a flying target']);
    if (k.incorporeal && /force|ghost touch|incorporeal|undead|turn/.test(t)) why.push(['good', 'works on incorporeal or undead targets']);
    for (const v of String(k.vuln || '').toLowerCase().split(/[,;]/).map((x) => x.trim()).filter(Boolean)) if (t.includes(v)) why.push(['good', 'uses ' + v + ', which it’s vulnerable to']);
    for (const v of String(k.immune || '').toLowerCase().split(/[,;]/).map((x) => x.trim()).filter(Boolean)) if (t.includes(v)) why.push(['bad', 'uses ' + v + ', which it’s immune to']);
    if (why.length) out.push({ kind: 'feature', id: f.id, name: f.name, text: '', why });
  }
  return out.sort((x, y) => y.why.filter((w) => w[0] === 'good').length - x.why.filter((w) => w[0] === 'good').length);
};
X.target = (nameHint) => {
  const app = App(), F = window.Foundry, tgt = (F && F.target) || null;
  const k = X.knownOf(nameHint || (tgt && tgt.name) || '');
  if (tgt) { if (tgt.elevation > 0) k.flying = true; if ((tgt.statuses || []).includes('grappled')) k.grappled = true; }
  const draw = (m) => {
    const opts = X.options(app.ch, app.V, k), field = (key, l, ph) => '<label class="fld"><span>' + esc(l) + '</span><input class="in" data-tk="' + key + '" value="' + esc(k[key] || '') + '" placeholder="' + esc(ph) + '"></label>';
    m.querySelector('#tgBody').innerHTML = '<p class="hint" style="margin-top:0">' + (tgt ? 'Targeted in Foundry: <b>' + esc(tgt.name) + '</b>' + (tgt.elevation > 0 ? ' (flying ' + tgt.elevation + ' ft.)' : '') + '. ' : '') + 'Only what your party has learned: fill in what you’ve found out and it’s remembered for this target.</p>' +
      '<div class="grid3">' + field('name', 'Target', 'e.g. Bone Devil') + field('dr', 'Damage reduction', 'e.g. 10/silver or 15/good and epic') + field('resist', 'Resists', 'e.g. fire 10, cold 10') + '</div><div class="grid3">' + field('immune', 'Immune to', 'e.g. fire, poison') + field('vuln', 'Vulnerable to', 'e.g. cold') + '<div class="fld"><span>It is</span><div class="chips">' + [['flying', 'Flying'], ['incorporeal', 'Incorporeal'], ['grappled', 'Grappling you']].map(([kk, l]) => '<label class="check"><input type="checkbox" data-tk="' + kk + '"' + (k[kk] ? ' checked' : '') + '> ' + l + '</label>').join('') + '</div></div></div>' +
      '<div class="sec-title">What you can do</div>' + (opts.length ? '<ul class="tg-list">' + opts.map((o) => '<li><button type="button" class="tg-go" data-tg="' + o.kind + ':' + esc(o.id) + '"><b>' + esc(o.name) + '</b>' + (o.text ? ' <small>' + esc(o.text) + '</small>' : '') + '</button>' + (o.why.length ? o.why.map((w) => '<span class="tg-why ' + w[0] + '">' + (w[0] === 'good' ? '✔ ' : '✖ ') + esc(w[1]) + '</span>').join('') : '<span class="tg-why">nothing special against this target</span>') + '</li>').join('') + '</ul>' : '<p class="hint">Nothing to show yet.</p>');
  };
  const m = UI.modal({ title: 'What can I do to this target?', icon: 'targeted', cls: 'wide', body: '<div id="tgBody"></div>', footer: '<span class="grow"></span><button type="button" class="btn primary" data-close>Done</button>' });
  draw(m);
  const save = () => { const s = app.settings; s.knownTargets = Object.assign({}, s.knownTargets, { [String(k.name || 'Target').toLowerCase()]: k }); app.saveSettings(); };
  m.addEventListener('change', (e) => { const el = e.target.closest('[data-tk]'); if (!el) return; k[el.dataset.tk] = el.type === 'checkbox' ? el.checked : el.value; save(); draw(m); });
  m.addEventListener('click', (e) => { const b = e.target.closest('[data-tg]'); if (!b) return; const [kind, id] = b.dataset.tg.split(':'); UI.closeModal(); if (kind === 'attack') { if (UI.attackPreview) UI.attackPreview(id); } else app.useFeature(id); });
};

/* ---------- 2. downtime and projects ---------- */
X.KINDS = [['craft', 'Crafting'], ['train', 'Training'], ['research', 'Research'], ['deliver', 'Promise or delivery'], ['other', 'Other']];
X.advance = (days, travel, from) => {
  const app = App(); let msgs = [];
  for (const c of (app.allChars ? app.allChars() : [app.ch]).filter(Boolean)) {
    let changed = false;
    for (const p of c.projects || []) {
      if (p.doneAt || p.crafting) continue;
      if (p.kind === 'deliver') { p.left = Math.max(0, (Number(p.left) || 0) - days); if (p.left === 0) { p.doneAt = Date.now(); msgs.push(c.name + ': “' + p.name + '” is due now'); } changed = true; continue; }
      if (travel && !p.travel) continue; // forging armor doesn't happen on the road
      p.progress = Math.min(Number(p.need) || 0, (Number(p.progress) || 0) + days); changed = true;
      if (p.progress >= (Number(p.need) || 0)) { p.doneAt = Date.now(); msgs.push(c.name + ': “' + p.name + '” is finished'); }
    }
    if (changed) { E().log(c, (from ? from + ' moved time forward ' : 'Time moved forward ') + days + ' day' + (days === 1 ? '' : 's') + (travel ? ' (traveling)' : ''), 'info'); app.saveChar(c); }
  }
  app.settings.campaignDay = (Number(app.settings.campaignDay) || 1) + days; app.saveSettings(); app.render();
  UI.toast({ text: days + ' day' + (days === 1 ? '' : 's') + ' pass' + (days === 1 ? 'es' : ''), sub: msgs.length ? msgs.join(' · ') : 'Projects updated.', kind: 'gold', icon: 'sands-of-time' });
};
X.projects = () => {
  const app = App(), ch = app.ch; if (!ch) return;
  const draw = (m) => {
    const list = (ch.projects || []).map((p,i)=>({p,i})).filter(x=>!x.p.crafting);
    m.querySelector('#pjBody').innerHTML = '<p class="hint" style="margin-top:0">Day ' + (Number(app.settings.campaignDay) || 1) + ' of the campaign. When the DM moves time forward, projects advance; ones that need a workshop don’t move while you travel.</p>' +
      (list.length ? '<table class="t35"><thead><tr><th>Project</th><th>Kind</th><th>Progress</th><th>Counts on the road</th><th></th></tr></thead><tbody>' + list.map(({p, i}) => '<tr' + (p.doneAt ? ' class="done"' : '') + '><td><input class="in sm" data-pj="' + i + '" data-k="name" value="' + esc(p.name) + '"></td><td><select class="in sm" data-pj="' + i + '" data-k="kind">' + X.KINDS.map(([k2, l]) => '<option value="' + k2 + '"' + (p.kind === k2 ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></td><td>' + (p.kind === 'deliver' ? 'due in <input class="in sm" style="width:60px" type="number" data-pj="' + i + '" data-k="left" value="' + esc(p.left || 0) + '"> days' : '<input class="in sm" style="width:60px" type="number" data-pj="' + i + '" data-k="progress" value="' + esc(p.progress || 0) + '"> / <input class="in sm" style="width:60px" type="number" data-pj="' + i + '" data-k="need" value="' + esc(p.need || 0) + '"> days') + (p.doneAt ? ' ✔' : '') + '</td><td><input type="checkbox" data-pj="' + i + '" data-k="travel"' + (p.travel ? ' checked' : '') + '></td><td><button type="button" class="mini-btn" data-pjrm="' + i + '">×</button></td></tr>').join('') + '</tbody></table>' : '<p class="hint">No projects yet.</p>') +
      '<button type="button" class="btn sm" data-pjadd>＋ Project</button> <button type="button" class="btn sm" id="pjCraft">Crafting workshop</button>' + (app.settings.dm&&window.Foundry?.dmAllowed?.()!==false ? '<div class="sec-title">DM: move time forward for the whole party</div><div class="row35"><input class="in sm" type="number" min="1" id="pjDays" value="1" style="width:80px"> days <label class="check"><input type="checkbox" id="pjTravel"> traveling</label><button type="button" class="btn sm primary" data-pjadv>Advance</button></div>' : '');
  };
  const m = UI.modal({ title: 'Downtime & projects', icon: 'sands-of-time', cls: 'wide', body: '<div id="pjBody"></div>', footer: '<span class="grow"></span><button type="button" class="btn primary" data-close>Done</button>' });
  draw(m);
  m.addEventListener('change', (e) => { const el = e.target.closest('[data-pj]'); if (!el) return; app.edit((c) => { const p = c.projects[+el.dataset.pj]; if (!p) return; p[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) || 0 : el.value; if (p.doneAt && (p.kind === 'deliver' ? p.left > 0 : p.progress < p.need)) p.doneAt = null; }, { render: false }); draw(m); });
  m.addEventListener('click', (e) => {
    if(e.target.closest('#pjCraft')) { UI.closeModal(); window.Crafting35.open(); return; }
    if (e.target.closest('[data-pjadd]')) { app.edit((c) => { (c.projects = c.projects || []).push({ id: E().uid('pj'), name: 'New project', kind: 'craft', need: 7, progress: 0, travel: false }); }, { render: false }); draw(m); }
    const rm = e.target.closest('[data-pjrm]'); if (rm) { app.edit((c) => { c.projects.splice(+rm.dataset.pjrm, 1); }, { render: false }); draw(m); }
    if (e.target.closest('[data-pjadv]')) { if(window.Foundry?.dmAllowed?.()===false)return; const days = Math.max(1, Number(m.querySelector('#pjDays').value) || 1), travel = m.querySelector('#pjTravel').checked; X.advance(days, travel); if (window.Foundry && window.Foundry.connected && window.Foundry.sendGM) window.Foundry.sendGM({ downtime: { days, travel } }); draw(m); }
  });
};

/* ---------- 3. boss documents ---------- */
const num = (re, t) => { const m = re.exec(t); return m ? Number(String(m[1]).replace(/,/g, '')) : null; };
X.parseBosses = (text) => {
  // split on headings: a short line in capitals or "Boss:"/"Name:" lines followed by stats
  const lines = String(text).split(/\r?\n/).map((l) => l.trim());
  const starts = [];
  lines.forEach((l, i) => { if (l && l.length < 60 && (/^[A-Z0-9][A-Z0-9 ,'’\-:]{2,}$/.test(l) || /^(boss|name)\s*[:\-]/i.test(l)) && lines.slice(i + 1, i + 12).some((x) => /\b(HP|hit points|AC|armor class|CR|challenge)\b/i.test(x))) starts.push(i); });
  // a heading only counts if its own section (up to the next heading) has stats: skips document titles
  const real = starts.filter((s0, j) => /\b(HP|hit points|AC|armor class|CR|challenge)\b/i.test(lines.slice(s0 + 1, starts[j + 1] || lines.length).join(' ')));
  starts.length = 0; starts.push(...real);
  const out = [];
  starts.forEach((s, j) => {
    const body = lines.slice(s + 1, starts[j + 1] || lines.length).join('\n'), name = lines[s].replace(/^(boss|name)\s*[:\-]\s*/i, '').replace(/\b\w+/g, (w) => w.charAt(0) + w.slice(1).toLowerCase());
    const phases = [...body.matchAll(/(phase\s*\d+[^\n]*|at\s+\d+\s*%[^\n]*|below\s+\d+\s*%[^\n]*)/gi)].map((m) => m[1].trim()).slice(0, 8);
    const recharge = [...body.matchAll(/([A-Z][^\n.:]{2,50})\s*\((?:recharge|recharges?)\s*([0-9–\-]+)\)/gi)].map((m) => ({ name: m[1].trim(), on: m[2].replace('–', '-') })).slice(0, 8);
    const tiers = [...body.matchAll(/(?:levels?[ \t]*(\d+)[ \t]*[–\-][ \t]*(\d+)|level[ \t]*(\d+)\+?)[ \t]*[:\-][ \t]*([0-9d+×x \t]+(?:[ \t]*[a-z]+)?)/gi)].map((m) => ({ from: +(m[1] || m[3]), to: m[2] ? +m[2] : 999, dmg: m[4].trim() })).slice(0, 8);
    const attack = (/(?:attacks?|full attack)\s*[:\-]\s*([^\n]+)/i.exec(body) || [])[1] || '';
    out.push({ id: 'boss-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, cr: (/(?:CR|challenge rating)\s*[:\-]?\s*([0-9/]+)/i.exec(body) || [])[1] || '?', hp: num(/(?:HP|hit points)\s*[:\-]?\s*([0-9,]+)/i, body) || 100, ac: num(/(?:AC|armor class)\s*[:\-]?\s*(\d+)/i, body) || 20,
      init: num(/init(?:iative)?\s*[:\-]?\s*\+?(-?\d+)/i, body) || 0, saves: (/(fort[^\n]*will[^\n]*)/i.exec(body) || [])[1] || '', attack, phases, recharge, tiers, text: body.slice(0, 4000) });
  });
  return out;
};
X.importBosses = () => {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.pdf,.docx,.txt,.md';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return; UI.toast({ text: 'Reading ' + f.name + '…', kind: 'fade' });
    try {
      const bytes = new Uint8Array(await f.arrayBuffer()); let text = '';
      if (/\.pdf$/i.test(f.name)) { const data = await window.Importer._test.readPdf(bytes.buffer.slice(0), () => {}); text = data.pages.map((p) => p.text).join('\n\n'); }
      else if (/\.docx$/i.test(f.name)) { const blocks = await window.ClassDoc._docxBlocks(bytes); text = blocks.map((b) => (b.type === 'h' ? '\n' + b.text.toUpperCase() + '\n' : b.type === 'table' ? b.rows.map((r) => r.join(' | ')).join('\n') : b.text)).join('\n'); }
      else text = new TextDecoder().decode(bytes);
      const bosses = X.parseBosses(text);
      if (!bosses.length) { UI.toast({ text: 'No bosses found', sub: 'Each boss needs a name line followed by its HP, AC or CR.', kind: 'warn' }); return; }
      const s = window.DM35.state(); s.custom = (s.custom || []).filter((x) => !bosses.some((b) => b.id === x.id)).concat(bosses); window.DM35.save(); App().render();
      UI.toast({ text: bosses.length + ' boss' + (bosses.length > 1 ? 'es' : '') + ' read from ' + f.name, sub: bosses.map((b) => b.name).join(', ').slice(0, 140), kind: 'gold', icon: 'dragon-head' });
    } catch (err) { UI.toast({ text: 'Couldn’t read that file', sub: String(err.message || err), kind: 'warn' }); }
  };
  inp.click();
};
// a boss from a document into the encounter, with the damage tier for the party's level
X.addBoss = (id, partyLevel) => {
  const s = window.DM35.state(), b = (s.custom || []).find((x) => x.id === id); if (!b) return;
  const tier = b.tiers.find((t) => partyLevel >= t.from && partyLevel <= t.to) || b.tiers[b.tiers.length - 1] || null;
  const parse = window.DM35.parseAttacks || (() => []);
  const same = s.enc.filter((m) => m.boss === b.id).length;
  s.enc.push({ id: E().uid('m'), boss: b.id, name: b.name + (same ? ' ' + (same + 1) : ''), type: 'Boss', hp: b.hp, max: b.hp, ac: b.ac, init: b.init, cr: b.cr, speed: b.speed || '', cond: [], initRoll: null, attacks: parse(b.attack), full: parse(b.attack), sa: b.recharge.map((r) => r.name + ' (recharge ' + r.on + ')').join(', '), sq: '', notes: (tier ? 'Damage tier for level ' + partyLevel + ': ' + tier.dmg + '\n' : '') + b.saves,
    adv: { boss: { phases: b.phases, legendary: 0, extraTurns: 0 }, recharge: b.recharge.map((r) => ({ name: r.name, on: r.on, ready: true })), tier: tier ? tier.dmg : '' } });
  window.DM35.save(); App().render(); UI.toast({ text: b.name + ' added', sub: tier ? 'Damage tier: ' + tier.dmg : '', kind: 'gold' });
};
// roll recharge for every spent power at the start of a round (5–6 on a d6 and so on)
X.rollRecharge = (moId) => {
  const s = window.DM35.state(), mo = s.enc.find((x) => x.id === moId); if (!mo || !mo.adv || !mo.adv.recharge) return;
  const out = [];
  for (const r of mo.adv.recharge) { if (r.ready) continue; const d = 1 + Math.floor(Math.random() * 6), lo = Number(String(r.on).split('-')[0]) || 6; if (d >= lo) { r.ready = true; out.push(r.name + ' recharged (' + d + ')'); } else out.push(r.name + ': ' + d + ', not yet'); }
  window.DM35.save(); App().render(); UI.toast({ text: mo.name, sub: out.join(' · ') || 'Everything is ready.', kind: 'gold' });
};
X.useRecharge = (moId, i) => { const s = window.DM35.state(), mo = s.enc.find((x) => x.id === moId); const r = mo && mo.adv && mo.adv.recharge && mo.adv.recharge[i]; if (!r) return; r.ready = false; window.DM35.save(); App().render(); };
})();
