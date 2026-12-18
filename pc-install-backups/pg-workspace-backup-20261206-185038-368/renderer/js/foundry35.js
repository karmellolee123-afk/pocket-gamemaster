/* The app side of the Foundry link: status and link code, rolls to chat, HP and conditions sync, Foundry's combat
   tracker driving rounds, party frames, things the DM hands out, the gamemaster reacting, and updates. */
(function () {
'use strict';
const E = window.Engine, UI = window.UI, PG = window.PG;
const esc = UI.esc, icon = UI.icon;
const F = (window.Foundry = { connected: false, status: {}, party: [], combat: null, secrets: [], last: {} });
const B = PG.bridge || { status: async () => ({}), send: async () => 0, onMsg: () => {}, onStatus: () => {} };
F.send = (msg) => { if (!F.connected) return Promise.resolve(0); return B.send(msg); };
// the DM sends something to every player (downtime, grants)
F.sendGM = (payload, to) => F.send({ type: 'gm', to: to || 'all', payload });

/* ---------- status ---------- */
const setStatus = (s) => {
  const was = F.connected;
  F.status = s || {}; F.connected = !!(s && s.connected);
  const dot = document.getElementById('fvttBtn'); if (dot) { dot.classList.toggle('on', F.connected); dot.title = F.connected ? 'Foundry: linked as ' + (s.user || '?') + ' in ' + (s.world || '?') : 'Foundry: not linked'; }
  if (F.connected && !was) { UI.toast({ text: 'Foundry linked', sub: (s.world || '') + (s.user ? ' · as ' + s.user : '') + (s.isGM ? ' (DM)' : ''), kind: 'gold', icon: 'd20' }); F.syncNow(true); F.send({ type: 'party?' }); }
  if (!F.connected && was) UI.toast({ text: 'Foundry link lost', sub: 'It reconnects by itself when Foundry is open.', kind: 'warn' });
  if (UI.state.tab === 'battle' || UI.state.tab === 'dm') window.App && window.App.render && window.App.render();
};
B.onStatus(setStatus);
B.status().then(setStatus).catch(() => {});

/* ---------- rolls go to chat ---------- */
F.sendRoll = (res, text) => {
  const msg = { type: 'roll', label: res.label, text, secret: !!res.secret };
  if (res.kind === 'check') Object.assign(msg, { total: res.total, nat20: res.nat20, nat1: res.nat1, rows: [['d20', res.d20], ['Modifier', (res.mod >= 0 ? '+' : '') + res.mod]] });
  else if (res.kind === 'attack') Object.assign(msg, { total: res.hits.map((h) => h.total).join(' / '), nat20: res.hits.some((h) => h.nat20), nat1: res.hits.some((h) => h.nat1), rows: res.hits.map((h, i) => ['Attack ' + (i + 1) + ' (d20 ' + h.d20 + ')', h.total + ' to hit · ' + (h._resolved&&!h.hit?0:h.dmg.total) + (h.critExtra ? '+' + h.critExtra.total : '') + (h._resolved?' rolled dmg':' potential dmg') + (h.threat ? ' · threat, confirm ' + h.confirm.total : '')]) });
  else Object.assign(msg, { total: res.total });
  F.send(msg);
};

/* ---------- keep Foundry's actor in step with the app ---------- */
const condIds = (ch) => ch.features.filter((f) => f.origin && f.origin.type === 'condition' && f.on).map((f) => f.origin.id);
F.summary = (ch) => {
  const V = window.App.V, d = ch.d35, hp = E.healthPool(ch), pv = hp ? V.pools[hp.id] : { cur: 0, max: 0, temp: 0 };
  const s = (id) => (V.stats[id] ? V.stats[id].value : null);
  const out = { name: ch.name, img: (E.activePortrait(ch) || {}).src && String((E.activePortrait(ch) || {}).src).length < 400 ? E.activePortrait(ch).src : '', hp: num(hp && hp.cur), max: pv.max, temp: num(hp && hp.temp), ac: s('ac'), touch: s('touch'), ff: s('ff'), conditions: condIds(ch), level: d ? window.D35.charLevel(d) : null };
  if (d) Object.assign(out, { race: d.race ? d.race.name : '', classes: d.classes.map((c) => c.name + ' ' + c.level).join(' / '), fort: s('fort'), ref: s('ref'), will: s('will'), init: s('init'), bab: s('bab'), sr: s('sr'), speed: s('land'), abil: Object.fromEntries(window.D35.ABIL.map((a) => [a, V.stats[a] ? V.stats[a].value : null])),
    skills: Object.fromEntries(window.D35.skillDefs(d).filter((x) => V.stats['sk_' + x.key]).map((x) => [x.label, V.stats['sk_' + x.key].value]).filter(([k, v]) => v || /spot|listen|search|sense motive/i.test(k))), feats: ch.features.filter((f) => f.origin && f.origin.type === 'feat').map((f) => f.name), xp: d.xp || 0, injuries: (d.body.injuries || []).filter((j) => !j.healed).length });
  return out;
};
const num = (v) => Number(v) || 0;
let syncT = null;
F.syncNow = (force) => {
  const ch = window.App && window.App.ch; if (!ch || !F.connected) return;
  const hp = E.healthPool(ch); const V = window.App.V;
  const msgHp = { type: 'hp', cur: hp ? num(hp.cur) : 0, max: hp ? V.pools[hp.id].max : 0, temp: hp ? num(hp.temp) : 0, nonlethal: ch.d35 ? num(ch.d35.hp.nonlethal) : 0 };
  const key = JSON.stringify(msgHp);
  if (force || key !== F.last.hp) { F.last.hp = key; F.send(msgHp); }
  const conds = condIds(ch).sort(); const ck = conds.join(',');
  if (force || ck !== F.last.conds) { F.last.conds = ck; F.send({ type: 'conditions', on: conds }); }
  const sum = F.summary(ch); const sk = JSON.stringify(sum);
  if (force || sk !== F.last.sheet) { F.last.sheet = sk; F.send({ type: 'sheet', summary: sum }); }
};
F.afterChange = () => { clearTimeout(syncT); syncT = setTimeout(() => F.syncNow(false), 350); };

/* ---------- messages from Foundry ---------- */
let lastRound = 0;
const handleMsg = (m) => {
  const App = window.App, ch = App && App.ch; if (!m || !ch) return;
  if (m.type === 'combat') {
    F.combat = m;
    if (m.ended || !m.active) { if (ch.combat && ch.combat.inCombat) App.act('End fight', (ev) => E.endEncounter(ch, ev)); lastRound = 0; return; }
    if (m.started && !(ch.combat && ch.combat.inCombat)) { App.act('Start fight', (ev) => E.startEncounter(ch, ev)); lastRound = m.round || 1; }
    else if (m.started && m.round > lastRound && lastRound) { App.act('Round ' + m.round, (ev) => E.nextRound(ch, ev)); lastRound = m.round; }
    else if (!lastRound) lastRound = m.round || 1;
    if (m.mine) gmReact('turn');
    if (UI.state.tab === 'battle') App.render();
    return;
  }
  if (m.type === 'actor-hp') {
    const hp = E.healthPool(ch); if (!hp || !Number.isFinite(m.value)) return;
    if (num(hp.cur) !== m.value || (Number.isFinite(m.temp) && num(hp.temp) !== m.temp)) {
      const delta = m.value - num(hp.cur);
      App.act(delta < 0 ? 'Took ' + -delta + ' (Foundry)' : 'Healed ' + delta + ' (Foundry)', (ev) => { hp.cur = m.value; if (Number.isFinite(m.temp)) hp.temp = m.temp; ev.push({ type: 'float', pool: hp.id, text: (delta >= 0 ? '+' : '') + delta, kind: delta < 0 ? 'loss' : 'heal' }); if (delta < 0) ev.push({ type: 'sound', s: 'hit' }); });
      F.last.hp = ''; // our next sync echoes the same value harmlessly
    }
    return;
  }
  if (m.type === 'event') return gmReact(m.kind, m.who);
  if (m.type === 'party') { F.party = m.members || []; if (UI.state.tab === 'battle' || UI.state.tab === 'dm') App.render(); return; }
  if (m.type === 'target') { F.target = m.name ? { name: m.name, elevation: Number(m.elevation) || 0, statuses: m.statuses || [] } : null; if (F.target) UI.toast({ text: 'Targeting ' + F.target.name, sub: 'Press T or the target button to see what you can do to it.', kind: 'fade', icon: 'targeted' }); return; }
  if (m.type === 'gm') { const pl = m.payload || {}; if (pl.downtime && window.Extras35) { window.Extras35.advance(Number(pl.downtime.days) || 1, !!pl.downtime.travel, m.from || 'Your DM'); return; } return onGrant(pl, m.from || 'Your DM'); }
  if (m.type === 'from-player') { if (window.DM35) window.DM35.fromPlayer(m); return; }
  if (m.type === 'share') return onShare(m.payload || {}, m.from || 'Someone');
  if (m.type === 'update-available') return offerUpdate(m);
  if (m.type === 'publish-result') { UI.toast({ text: m.ok ? 'Version ' + m.version + ' published to your group' : 'Publishing failed', sub: m.error || 'Everyone with the module gets it next time they open Foundry.', kind: m.ok ? 'gold' : 'bad' }); return; }
  if (m.type === 'hello') return;
};
B.onMsg(handleMsg); F._handle = handleMsg;

/* ---------- the gamemaster reacts to the table ---------- */
function gmReact(kind, who) {
  const C = window.Chibi; if (!C || !C.say) return;
  const lines = { crit: ['A natural 20! Make it count!', 'Critical! I felt that one from here.', 'Twenty! The dice love you today.'], fumble: ['A natural 1… shake it off.', 'Oof. The dice giveth, the dice taketh.', 'We don’t talk about that roll.'],
    'party-crit': [(who || 'Someone') + ' rolled a natural 20!', 'Big roll from ' + (who || 'the party') + '!'], 'party-fumble': ['Poor ' + (who || 'them') + '… a natural 1.'], turn: ['Your turn! Standard, move, swift: what’s the plan?', 'You’re up!', 'Your move, hero.'] };
  const list = lines[kind]; if (!list) return;
  try { C.say(list[Math.floor(Math.random() * list.length)], { exp: kind === 'fumble' || kind === 'party-fumble' ? 'sad' : 'happy' }); } catch (e) { /* she might be hidden */ }
}
F.gmReact = gmReact;

/* ---------- things the DM hands out ---------- */
function onGrant(p, from) {
  const App = window.App, ch = App.ch; if (!ch) return;
  if (p.to && p.toName && p.toName !== ch.name && p.charName && p.charName !== ch.name) return;
  if (p.secretCheck) { const sc = p.secretCheck; const V = App.V; const st = ch.stats.find((x) => x.id === sc.stat); if (!st) return; const sv = V.stats[sc.stat]; const mod = st.display === 'score' ? sv.mod : sv.value; const d20 = 1 + Math.floor(Math.random() * 20); F.send({ type: 'to-gm', payload: { kind: 'secret-result', id: sc.id, label: sc.label || st.name, char: ch.name, d20, mod, total: d20 + mod } }); return; }
  const done = [];
  App.edit((c) => {
    const d = c.d35;
    if (p.xp && d) { d.xp = num(d.xp) + num(p.xp); done.push(p.xp + ' XP'); }
    if (p.items && d) for (const it of p.items) { d.gear.items.push(Object.assign({ id: E.uid('i'), qty: 1, weight: 0 }, it, { fromDM: true })); done.push(it.name); }
    if (p.coins && d) for (const k of ['pp', 'gp', 'sp', 'cp']) if (p.coins[k]) { d.gear.coins[k] = num(d.gear.coins[k]) + num(p.coins[k]); done.push(p.coins[k] + ' ' + k); }
    if (p.unlock && window.SRD.ready('feats')) { const e = window.SRD.get('feats', p.unlock.id) || window.SRD.find('feats', p.unlock.name || '').entry; if (e) { const f = window.FX35.featFeature(e, p.unlock.choice || ''); f.origin.story = true; f.origin.fromDM = true; c.features.push(f); done.push(e.name + ' (story unlock)'); } }
    if (p.unlock && p.unlock.text) { const f = window.FX35.homebrewFeature(p.unlock.name || 'Story unlock', p.unlock.text, 'feat'); f.origin.story = true; f.origin.fromDM = true; c.features.push(f); done.push(f.name); }
    if (p.boon && d) { d.boons.push(Object.assign({ id: E.uid('b'), broken: false, oaths: [] }, p.boon)); done.push(p.boon.name); }
    if (p.houseRules) { applyHouse(c, p.houseRules); done.push('house rules'); }
  });
  if (p.houseRules) { App.settings.houseRules = p.houseRules; PG.settings.set({ houseRules: p.houseRules }); }
  if (p.level) { done.push('a level'); setTimeout(() => window.LevelUp && window.LevelUp.open(), 300); }
  if (done.length) UI.toast({ text: from + ' gave you ' + done.join(', '), sub: p.note || '', kind: 'gold', icon: 'chest' });
  if (p.note && !done.length) UI.toast({ text: 'Message from ' + from, sub: p.note, kind: 'info' });
}
function applyHouse(ch, h) {
  if (h.stacking) for (const b of ch.bonusTypes) if (h.stacking[b.id] != null) b.stack = !!h.stacking[b.id];
  if (ch.d35) ch.d35.flags.house = Object.assign({}, h);
}
F.applyHouse = applyHouse;
function onShare(p, from) {
  if (p.homebrew && window.Homebrew) { const { type, entry, revisedFrom } = p.homebrew; if (type && entry && entry.name) { window.Homebrew.add(type, entry);
    // a revision: offer to update the characters on this computer that use it (players can keep the old version)
    const users = revisedFrom && window.App.allChars ? window.App.allChars().filter((c) => (c.features || []).some((f) => f.origin && f.origin.lib && (f.name === revisedFrom || f.name === entry.name))) : [];
    if (users.length) UI.confirm(from + ' revised “' + entry.name + '”', 'Update it on ' + users.map((c) => c.name).join(', ') + '? Choose Keep to stay on the old version.', 'Update', false).then((ok) => {
      if (!ok) return; const FX = window.FX35;
      for (const c of users) { const f = c.features.find((x) => x.origin && x.origin.lib && (x.name === revisedFrom || x.name === entry.name)); if (!f) continue; f.name = entry.name; f.desc = (type === 'spells' && entry.level != null ? 'Level ' + entry.level + '. ' : '') + (entry.text || ''); if (type !== 'spells' && entry.bonusText) f.mods = FX.parseMods(entry.bonusText); window.App.saveChar(c); }
      window.App.render(); UI.toast({ text: entry.name + ' updated', kind: 'gold' });
    });
    else UI.toast({ text: from + (revisedFrom ? ' revised “' : ' shared “') + entry.name + '”', sub: 'Saved to your homebrew library.', kind: 'gold', icon: 'quill-ink' }); } }
}
F.shareHomebrew = (type, entry, revisedFrom) => { F.send({ type: 'share', payload: { homebrew: { type, entry, revisedFrom: revisedFrom || null } } }); UI.toast({ text: 'Shared “' + entry.name + '” with your group', kind: 'gold' }); };

/* ---------- updates published through Foundry ---------- */
async function offerUpdate(m) {
  const body = '<p>Pocket Gamemaster <b>' + esc(m.version) + '</b> was published' + (m.from ? ' by <b>' + esc(m.from) + '</b>' : '') + ' in your Foundry game.</p>' + (m.trusted ? '<p class="hint">It’s signed by the publisher you trust.</p>' : m.firstKey ? '<p class="hint">This is the first update you’ve received. If you install it, updates from this publisher are trusted from now on, and ones signed by anyone else are refused.</p>' : '<p class="hint" style="color:var(--warn)">Careful: this one is signed by a different publisher than the one you trust. Only install it if you know why the key changed.</p>');
  const mm = UI.modal({ title: 'Update available', icon: 'download', cls: 'narrow', body, footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Later</button><button type="button" class="btn primary" id="updGo">Install and restart</button>' });
  mm.querySelector('#updGo').onclick = async () => { const b = mm.querySelector('#updGo'); b.disabled = true; b.textContent = 'Installing…'; const r = await B.installUpdate(!m.trusted); if (!r || !r.ok) { UI.closeModal(); UI.toast({ text: 'Update not installed', sub: (r && r.error) || 'Unknown problem.', kind: 'bad' }); } };
}

/* ---------- the Foundry panel (top bar) ---------- */
F.panel = async () => {
  const s = await B.status().catch(() => ({})) || {};
  const step = (n, t) => '<li><b>' + n + '</b> ' + t + '</li>';
  const body = '<div class="fv-status ' + (s.connected ? 'on' : '') + '"><span class="dot"></span><b>' + (s.connected ? 'Linked to ' + esc(s.world || 'Foundry') : s.listening ? 'Waiting for Foundry…' : 'Not running') + '</b>' + (s.connected ? '<small>as ' + esc(s.user) + (s.isGM ? ' (DM)' : '') + ' · ' + esc(s.system || '') + '</small>' : '') + (s.error ? '<small style="color:var(--bad)">' + esc(s.error) + '</small>' : '') + '</div>' +
    '<div class="fv-code"><small>Your link code</small><b>' + esc(s.token || '—') + '</b><button type="button" class="mini-btn" id="fvNew">New code</button></div>' +
    '<div class="grid2"><label class="fld"><span>Port</span><input class="in" id="fvPort" type="number" value="' + esc(s.port || 47817) + '"></label><div class="fld"><span>Module files</span><button type="button" class="btn sm" id="fvFolder">' + icon('folder') + ' Open the module folder</button></div></div>' +
    '<details open><summary>Install the module (once)</summary><p class="hint"><b>Self-hosted Foundry:</b></p><ol class="fv-steps">' + step('1.', 'Click “Open the module folder” and copy the <b>pocket-gamemaster</b> folder into Foundry’s <code>Data/modules</code> folder (on Windows: %LOCALAPPDATA%\\FoundryVTT\\Data\\modules).') + step('2.', 'Restart Foundry, open your world, and turn on <b>Pocket Gamemaster Link</b> in Manage Modules (the DM does this once).') + '</ol>' +
    '<p class="hint"><b>The Forge:</b></p><ol class="fv-steps">' + step('1.', 'Upload <b>pocket-gamemaster.zip</b> and <b>module.json</b> from the module folder to your Forge Assets Library.') + step('2.', 'Copy the zip’s link, paste it into module.json as the <code>"download"</code> value, upload module.json again, and copy its link.') + step('3.', 'In The Forge: My Foundry → Add-on Modules → Install Module → paste the module.json link. Then enable it in your world.') + '</ol>' +
    '<p class="hint"><b>Every player:</b> in Foundry open Game Settings → Configure Settings → Pocket Gamemaster Link, and type the link code above. Keep Pocket Gamemaster open while you play.</p></details>' +
    '<details><summary>Publish this version to your group</summary><p class="hint">Sends the version you’re running to everyone in your Foundry game who has the module. Their apps install it after asking, and only accept versions signed by your key. You need permission to upload files in Foundry.</p><button type="button" class="btn sm" id="fvPub">' + icon('upload') + ' Publish this version</button></details>';
  const mm = UI.modal({ title: 'Foundry', icon: 'd20', body, footer: '<span class="grow"></span><button type="button" class="btn primary" data-close>Done</button>' });
  mm.querySelector('#fvNew').onclick = async () => { const r = await B.config({ newToken: true }); mm.querySelector('.fv-code b').textContent = r.token || '—'; UI.toast({ text: 'New link code: ' + r.token, sub: 'Type it into the module settings in Foundry.', kind: 'info' }); };
  mm.querySelector('#fvPort').onchange = (e) => B.config({ port: Number(e.target.value) || 47817 });
  mm.querySelector('#fvFolder').onclick = () => PG.files.openFolder('foundry');
  mm.querySelector('#fvPub').onclick = async () => { if (!F.connected) return UI.toast({ text: 'Link Foundry first', kind: 'warn' }); const r = await B.publish(); if (!r.ok) UI.toast({ text: 'Couldn’t publish', sub: r.error, kind: 'bad' }); else UI.toast({ text: 'Sending version ' + r.version + '…', sub: Math.round(r.size / 1024 / 1024 * 10) / 10 + ' MB', kind: 'info' }); };
};

/* ---------- party frames on the Battle screen ---------- */
if (UI.Layout) UI.Layout.register('party35', { title: 'Party', icon: 'three-friends', col: 1, order: 12, sub: () => (F.connected ? 'from Foundry' : ''), show: () => F.connected && F.party.length > 0, render: (ch) => '<div class="party35">' + F.party.filter((p) => !p.isGM || p.app).map((p) => {
  const pct = p.max ? Math.max(0, Math.min(100, (p.hp / p.max) * 100)) : 0;
  return '<div class="pm' + (p.active ? '' : ' away') + (p.name === ch.name ? ' me' : '') + '" data-tip="text:' + esc(p.user + (p.app ? ' · Pocket Gamemaster' : ' · Foundry only') + (p.level ? ' · level ' + p.level : '')) + '"><span class="pm-img">' + (p.img && /^(data:|https?:|\/)/.test(p.img) ? '<img alt="" src="' + esc(p.img) + '">' : esc((p.name || '?').charAt(0))) + '</span><span class="pm-b"><b>' + esc(p.name) + '</b><span class="pm-bar"><i style="width:' + pct + '%"></i>' + (p.temp ? '<em style="width:' + Math.min(100, (p.temp / Math.max(1, p.max)) * 100) + '%"></em>' : '') + '<small>' + num(p.hp) + ' / ' + num(p.max) + (p.temp ? ' +' + p.temp : '') + '</small></span><span class="pm-c">' + (p.ac != null ? '<i>AC ' + p.ac + '</i>' : '') + (p.conditions || []).slice(0, 4).map((c) => '<i class="cond">' + esc(c) + '</i>').join('') + '</span></span></div>';
}).join('') + '</div>' });
// a small "Foundry" button in the top bar
document.addEventListener('DOMContentLoaded', () => {});
const addBtn = () => {
  if (document.getElementById('fvttBtn')) return;
  const bar = document.querySelector('.tb-right');
  const b = document.createElement('button'); b.type = 'button'; b.id = 'fvttBtn'; b.className = 'icon-btn fvtt'; b.setAttribute('aria-label', 'Foundry'); b.innerHTML = icon('d20') + '<span class="fdot"></span>'; b.onclick = () => F.panel();
  if (bar) { const undo = bar.querySelector('#undoBtn'); bar.insertBefore(b, undo || bar.firstChild); } else { b.classList.add('floating'); document.body.appendChild(b); }
  setStatus(F.status);
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addBtn); else setTimeout(addBtn, 0);
})();
