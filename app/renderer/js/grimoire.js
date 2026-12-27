/* The Field and the Grimoire.
   The Field (the battle dashboard with the HUD) is the main screen. The Grimoire is the menu that opens over it:
   Character · Abilities · Gear · Journal · Homebrew · Settings (· Game Master). Esc opens and closes it, Q / E flip tabs.
   The Campfire (rest, level up, travel, crafting, downtime) opens from the HUD. */
(function () {
  'use strict';
  const UI = window.UI, A = window.App, E = window.Engine, esc = UI.esc, icon = UI.icon;
  const N = () => window.RPGNav;
  const $ = (s) => document.querySelector(s);
  const num = (v) => Number(v) || 0;
  const G = {};
  let lastMenu = '';

  // Home is your Sheet with its boxes and the hotbar (the game screen). Esc opens the Grimoire: a dark, full-screen menu
  // with the big tabs, the side rail and key hints. Esc again goes back home.
  let home = true;
  const inMenu = () => { const n = N(); return !!(n && !home); };
  G.open = (r) => { const n = N(); if (!n) return; home = false; n.go(r || lastMenu || 'sheet:overview'); setTimeout(chromeSafe, 0); };
  G.close = () => { const n = N(); home = true; if (n && n.route() !== 'glance') n.go('glance'); else if (window.App) window.App.render(); setTimeout(chromeSafe, 0); };
  G.toggle = () => (inMenu() ? G.close() : window.InterfaceLayouts?.menu() || G.open());
  G.isHome = () => home;
  const chromeSafe = () => { try { chrome(); } catch (e) { /* not ready */ } };
  // make sure the Menu button and home mode are there from the very first screen
  // the very first draw can happen before the home screen is ready: redraw once it is
  const firstHome = () => { try { const b = document.getElementById('board'); if (window.App && window.App.ch && UI.state.tab === 'glance' && b && !b.querySelector('.gl')) window.App.render(); } catch (e) { /* not ready */ } chromeSafe(); };
  [200, 800, 2000].forEach((t) => setTimeout(firstHome, t));
  G.flip = (dir) => {
    const n = N(); if (!n || !inMenu()) return;
    const tabs = n.visible(), i = tabs.findIndex((g) => g.id === n.group().id);
    const next = tabs[(i + dir + tabs.length) % tabs.length]; if (!next) return;
    const first = n.links(next)[0]; if (first) n.go(first[0]);
  };

  /* keys: Esc toggles (after pop-ups and dialogs have had their turn), Q / E flip tabs in the menu */
  let escBusy = false;
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    escBusy = !!(document.querySelector('.modal-root.open') || !(document.getElementById('pop') || {}).hidden || document.querySelector('.qol-finder') || document.querySelector('.chibi-menu') || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || ''));
  }, true);
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]') || !A.ch || e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || (e.target && e.target.isContentEditable);
    if (e.key === 'Escape') { if (!escBusy && !typing) { e.preventDefault(); G.toggle(); } escBusy = false; return; }
    if (typing || document.querySelector('.modal-root.open') || !inMenu()) return;
    if (e.key === 'q' || e.key === 'Q') { e.preventDefault(); G.flip(-1); }
    else if (e.key === 'e' || e.key === 'E') { e.preventDefault(); G.flip(1); }
  });

  /* the Menu button (top-left) and the key hints (bottom-right, in the menu) */
  function chrome() {
    if (!$('#gmMenuBtn')) {
      const b = document.createElement('button'); b.type = 'button'; b.id = 'gmMenuBtn'; b.className = 'gm-menu-btn'; b.title = 'Open the menu (Esc)';
      b.innerHTML = '<span class="gm-burger" aria-hidden="true"><i></i><i></i><i></i></span><span>Menu</span><kbd>Esc</kbd>';
      b.addEventListener('click', G.toggle);
      const brand = $('.rpg-brand'); if (brand) brand.before(b); else document.body.prepend(b);
    }
    if (!$('#gmHints')) {
      const h = document.createElement('div'); h.id = 'gmHints'; h.className = 'gm-hints'; h.setAttribute('aria-hidden', 'true');
      h.innerHTML = '<span><kbd>Q</kbd><kbd>E</kbd> Tabs</span><span><kbd>Ctrl</kbd><kbd>K</kbd> Command</span><span><kbd>Esc</kbd> Sheet</span>';
      document.body.appendChild(h);
    }
    // anything that leaves the home Sheet (a link, a search result, a command) opens the menu around it
    { const n = N(), r = n && n.route(); if (n && r) home = ['glance', 'battle', 'home', 'path', 'sheet:combat'].includes(r); }
    const menu = inMenu(); document.body.classList.toggle('gm-in-menu', menu); document.body.classList.toggle('gm-home', !menu);
    { const app = document.getElementById('app'); if (app) app.dataset.mode = menu ? 'menu' : 'field'; }
    // sub-tabs become a rail down the left inside the menu (when there are some)
    const sub = $('#rpgSub'), rail = menu && sub && !sub.hidden;
    document.body.classList.toggle('gm-rail', !!rail);
    const nav = $('#rpgNav'); if (nav) document.documentElement.style.setProperty('--gm-top', Math.round(nav.getBoundingClientRect().bottom) + 'px');
    const b = $('#gmMenuBtn'); if (b) { b.classList.toggle('on', menu); b.querySelector('span:not(.gm-burger)').textContent = menu ? 'Close' : 'Menu'; }
    if (menu && N().route() !== 'glance') lastMenu = N().route();
    campButton();
  }
  /* Campfire button in the top bar (not on the combat bar: it's for between fights) */
  function campButton() {
    const tb = document.querySelector('.topbar .tb-right'); if (!tb) return;
    let b = tb.querySelector('[data-gm="camp"]');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.dataset.gm = 'camp'; b.className = 'tb-camp';
      b.innerHTML = icon('campfire') + '<span>Campfire</span>'; b.title = 'Campfire: rest, level up, travel, craft and pass time';
      b.addEventListener('click', () => N()?.go('adventure'));
      tb.insertBefore(b, tb.firstChild);
    }
    b.hidden = !(window.App && window.App.ch);
    // the old spot on the combat bar goes away; Rest stays there for quick rests
    const old = document.querySelector('#dock .rbtns [data-gm="camp"]'); if (old) old.remove();
  }
  const render = UI.render;
  UI.render = function () { const r = render.apply(this, arguments); try { chrome(); } catch (e) { console.warn('grimoire', e); } return r; };
  new MutationObserver(() => { try { campButton(); } catch (e) {} }).observe(document.body, { childList: true, subtree: false });
  setInterval(() => { try { campButton(); } catch (e) {} }, 1500);

  /* ---------- Path: the crest ---------- */
  const card = (title, body, cls) => '<section class="gm-card ' + (cls || '') + '"><h3>' + esc(title) + '</h3>' + body + '</section>';
  const go = (route, label, sub, ic) => '<button type="button" class="gm-branch" data-rpg-route="' + esc(route) + '">' + icon(ic) + '<span><b>' + esc(label) + '</b><small>' + esc(sub) + '</small></span><span class="gm-arrow" aria-hidden="true">›</span></button>';
  G.marks = (ch, V) => {
    const out = []; const d = ch.d35; if (!d) return out;
    const D = window.D35, cc = D.calcClasses(d), lv = cc.level;
    const ecl = lv + num(d.race && d.race.hd) + num(d.race && d.race.la);
    if (num(d.xp) > 0 && num(d.xp) >= (ecl + 1) * ecl * 500) out.push({ text: 'A level is ready', sub: 'You have the XP for level ' + (lv + 1) + '.', act: 'levelup', ic: 'upgrade' });
    const sb = window.Sheet35 && window.Sheet35.skillBudget ? window.Sheet35.skillBudget(ch, V) : null;
    if (sb && sb.pts != null && sb.pts > sb.spent) out.push({ text: (sb.pts - sb.spent) + ' skill point' + (sb.pts - sb.spent === 1 ? '' : 's') + ' to spend', sub: sb.spent + ' of ' + sb.pts + ' spent.', route: 'sheet:skills', ic: 'skills' });
    const hd = lv + num(d.race && d.race.hd);
    const general = 1 + Math.floor(hd / 3) + (/human/i.test((d.race && d.race.name) || '') ? 1 : 0);
    let bonus = 0; for (const x of cc.list) for (let i = 1; i <= x.L; i++) { const row = D.rowAt(x.def, i); if (row && /bonus feat/i.test(row.special || '')) bonus++; }
    const taken = ch.features.filter((f) => f.origin && f.origin.type === 'feat').length;
    if (general + bonus > taken) out.push({ text: (general + bonus - taken) + ' feat' + (general + bonus - taken === 1 ? '' : 's') + ' open', sub: 'About ' + (general + bonus) + ' by the 3.5 rules (1 + one per 3 Hit Dice, plus bonus feats); your DM may differ.', route: 'sheet:feats', ic: 'upgrade' });
    return out;
  };
  UI.views.path = (ch, V) => {
    const d = ch.d35, hp = E.healthPool(ch), hv = hp && V.pools[hp.id];
    const portrait = E.activePortrait ? E.activePortrait(ch) : {};
    const classes = d ? d.classes.map((c) => c.name + ' ' + c.level).join(' · ') : (ch.subtitle || '');
    const level = d ? window.D35.calcClasses(d).level : '';
    const marks = G.marks(ch, V);
    const stat = (k, l) => V.stats[k] ? '<div class="gm-stat"><small>' + esc(l) + '</small><b>' + esc(String(Math.round(V.stats[k].value))) + '</b></div>' : '';
    const crest = '<section class="gm-crest"><div class="gm-sigil' + (portrait.src ? ' has-art' : '') + '"' + (portrait.src ? ' style="background-image:' + esc(UI.cssUrl(portrait.src)) + '"' : '') + ' data-a="portrait" role="button" tabindex="0" title="Change artwork">' + (portrait.src ? '' : icon('crossed-swords')) + '</div>' +
      '<div class="gm-crest-txt"><span class="gm-kicker">' + esc(d && d.race ? d.race.name : 'Your hero') + '</span><h1>' + esc(ch.name || 'Unnamed hero') + '</h1><p>' + esc(classes) + '</p>' +
      (hv ? '<div class="gm-hp"><span style="width:' + Math.max(0, Math.min(100, hv.cur / Math.max(1, hv.max) * 100)) + '%"></span><b>' + hv.cur + ' / ' + hv.max + '</b></div>' : '') + '</div>' +
      (level ? '<div class="gm-level"><b>' + level + '</b><small>Level</small>' + (d ? '<button type="button" class="btn sm" data-s35="levelup">Level up</button>' : '') + '</div>' : '') + '</section>';
    const marksCard = card('Ready to advance', marks.length ? marks.map((m) => '<button type="button" class="gm-mark"' + (m.route ? ' data-rpg-route="' + esc(m.route) + '"' : ' data-s35="levelup"') + '>' + icon(m.ic) + '<span><b>' + esc(m.text) + '</b><small>' + esc(m.sub) + '</small></span></button>').join('') : '<p class="hint">Nothing waiting. Gain XP or a level and new choices show up here.</p>', 'gm-marks');
    const glance = card('At a glance', '<div class="gm-stats">' + stat('ac', 'AC') + stat('init', 'Init') + stat('fort', 'Fort') + stat('ref', 'Ref') + stat('will', 'Will') + stat('bab', 'BAB') + stat('land', 'Speed') + '</div><button type="button" class="gm-link" data-rpg-route="sheet:overview">Open the full sheet ›</button>');
    const branches = card('Branches', go('sheet:classes', 'Progression', 'Classes, levels and class features', 'crown') + go('sheet:feats', 'Arts: feats & abilities', 'Everything you can do, by source or all at once', 'upgrade') + (d ? go('sheet:spells', 'Arts: spells', 'Spellbook, slots and prepared spells', 'spell-book') : '') + go('sheet:skills', 'Skills', 'Ranks, class skills and quick rolls', 'skills') + go('sheet:story', 'Background', 'Description, languages and boons', 'scroll-unfurled'));
    return '<div class="gm-page">' + crest + '<div class="gm-cols">' + marksCard + glance + '</div>' + branches + '</div>';
  };

  /* ---------- Chronicle: the index ---------- */
  UI.views.chronicle = (ch) => {
    const notes = (ch.notes || []).length;
    const comps = ch.d35 && ch.d35.companions ? ch.d35.companions.length : 0;
    const linked = !!window.Foundry?.connected;
    return '<div class="gm-page"><header class="gm-head"><span class="gm-kicker">Journal</span><h1>Your story and the world’s rules</h1></header><div class="gm-grid">' +
      card('Your story', go('notes', 'Notes', notes ? notes + ' note' + (notes === 1 ? '' : 's') : 'Notes, objectives and reminders', 'scroll-unfurled') + (ch.d35 ? go('sheet:companions', 'Companions', comps ? comps + ' with you' : 'Animal companions, familiars, mounts', 'paw') : '') + (linked ? go('party', 'Party', 'Your table, from Foundry', 'three-friends') : '')) +
      card('The world', '<button type="button" class="gm-branch" data-gm-codex="monsters">' + icon('dragon-head') + '<span><b>Bestiary</b><small>Every SRD monster, ready to look up</small></span><span class="gm-arrow" aria-hidden="true">›</span></button>' + go('srd', 'Compendium', 'Spells, feats, items, classes and rules', 'spell-book') + go('library', 'Homebrew', 'Make or import your own rules', 'quill-ink')) +
      '</div></div>';
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-gm-codex]'); if (!b) return; N()?.go('srd'); window.SRDCompendium?.open(b.dataset.gmCodex); });

  /* ---------- Campfire ---------- */
  UI.views.adventure = (ch) => {
    const rests = (ch.refreshes || []).map((r) => '<button type="button" class="gm-fire-opt" data-gm-rest="' + esc(r.id) + '">' + icon(r.endTemp ? 'campfire' : 'sunrise') + '<span><b>' + esc(r.name) + '</b><small>' + (r.endTemp ? 'Recover and end what’s running' : /dawn|day/i.test(r.id + ' ' + r.name) ? 'Daily uses come back' : 'A breather') + '</small></span></button>').join('');
    const opt = (attr, ic, t, s) => '<button type="button" class="gm-fire-opt" ' + attr + '>' + icon(ic) + '<span><b>' + esc(t) + '</b><small>' + esc(s) + '</small></span></button>';
    // the Campfire answers: what time is it, what do we have, can we rest, what comes back. Everything else is "More".
    const W = window.WorldTime35, items = ch.d35 ? ch.d35.gear.items.filter((i) => !i.dropped && !i.stored) : [];
    const rations = items.filter((i) => /ration/i.test(i.name)).reduce((n, i) => n + (i.charges && Number.isFinite(Number(i.charges.cur)) ? Number(i.charges.cur) : Number(i.qty) || 1), 0);
    const water = items.filter((i) => /waterskin/i.test(i.name)).reduce((n, i) => n + (i.charges ? Number(i.charges.cur) || 0 : Number(i.qty) || 1), 0);
    const F = window.Foundry, dm = F && F.connected && F.status && F.status.isGM;
    const routines = (ch.buffRoutines || []).length, loadouts = ch.d35 && (ch.d35.loadouts || []).length;
    return '<div class="gm-page gm-fire"><header class="gm-head"><span class="gm-kicker">Campfire</span><h1>Rest a while</h1><p>' + (W && W.label ? 'It is ' + esc(W.label) + '. ' : '') + (ch.d35 ? 'Food: ' + rations + ' ration' + (rations === 1 ? '' : 's') + ' · water: ' + water + ' skin charge' + (water === 1 ? '' : 's') + '.' : 'Everything between fights.') + '</p></header><div class="gm-fire-list">' +
      (ch.combat && ch.combat.inCombat ? opt('data-gm-endfight', 'checkered-flag', 'End the fight', 'Per-fight powers come back, pick up ammunition') : '') +
      rests + (dm ? opt('data-a="party-rest"', 'campfire', 'Call a party rest', 'Every linked player gets a card to rest') : '') +
      opt('data-session-open', 'scroll-unfurled', 'Session', 'Find tools, keep notes and review the session') +
      opt('data-a="buff-routines"', 'magic-swirl', 'Buff routines', routines ? routines + ' saved: turn a whole list on at once' : 'Save the buffs you always cast') +
      (ch.d35 ? opt('data-a="loadouts"', 'checked-shield', 'Loadouts', loadouts ? loadouts + ' saved gear sets' : 'Save and switch gear sets') : '') +
      (ch.d35 ? opt('data-s35="levelup"', 'upgrade', 'Level up', 'Pick a class, hit points, skills and feats') : '') +
      opt('data-a="pass"', 'hourglass', 'Let time pass', 'Rounds, minutes or hours') + opt('data-ux-watch', 'night-sky', 'Night watches', 'Who watches when, and your Spot / Listen') + opt('data-casino', 'rolling-dices', 'Games of chance', 'Twenty-One, dice, the Wheel, Liar’s Dice, Monte — with your real coins') + (window.LevelUp && window.LevelUp.canRespec && window.LevelUp.canRespec(ch) ? opt('data-ux-respec', 'cycle', 'Respec last level', 'Go back to before your last level-up and choose again') : '') + opt('data-ux-remind', 'sands-of-time', 'Set a reminder', (ch.reminders || []).length ? (ch.reminders || []).length + ' waiting: fires when the DM moves Foundry’s clock' : 'Fires at an in-world time') +
      '</div><div class="gm-fire-more"><span>More</span>' + (ch.d35 ? '<button type="button" class="mini-btn" data-ws="travel">Travel</button><button type="button" class="mini-btn" data-ws="crafting">Crafting</button>' : '') + '<button type="button" class="mini-btn" data-ws="projects">Downtime</button></div>' +
      '<button type="button" class="gm-link" data-rpg-route="battle">‹ Back to the Field</button></div>';
  };
  document.addEventListener('click', (e) => {
    const r = e.target.closest('[data-gm-rest]'); if (r) { G.restPreview(r.dataset.gmRest, r); return; }
    if (e.target.closest('[data-gm-endfight]')) A.act('End fight', (ev) => E.endEncounter(A.ch, ev));
  });

  /* skill investment bars: ranks against the maximum for a class or cross-class skill */
  function skillBars() {
    const ch = A.ch; if (!ch || !ch.d35 || UI.state.tab !== 'sheet' || UI.state.s35 !== 'skills') return;
    const D = window.D35, lv = D.charLevel(ch.d35), maxC = lv + 3, maxX = (lv + 3) / 2;
    for (const inp of document.querySelectorAll('#board input[data-s35p$=".ranks"]')) {
      const key = inp.dataset.s35p.split('.')[1], row = inp.closest('tr'); if (!row || inp.parentElement.querySelector('.sk-bar')) continue;
      const def = D.skillDefs(ch.d35).find((x) => x.key === key), cls = def ? D.isClassSkill(ch.d35, def) : false;
      const max = cls ? maxC : maxX, r = num(inp.value), pct = Math.max(0, Math.min(100, r / max * 100));
      const bar = document.createElement('div'); bar.className = 'sk-bar' + (r > max ? ' over' : r >= max ? ' full' : '');
      bar.title = r + ' of ' + max + ' ranks (' + (cls ? 'class skill' : 'cross-class: each rank costs 2 points') + ')';
      bar.innerHTML = '<span style="width:' + pct + '%"></span>';
      inp.after(bar);
    }
  }
  const after = UI.afterBoard;
  UI.afterBoard = (t) => { if (after) after(t); try { skillBars(); } catch (e) { /* page without skills */ } };
  /* a rest shows what it will change before you confirm */
  G.restPreview = (rid, anchor) => {
    const ch = A.ch, rr = ch.refreshes.find((x) => x.id === rid); if (!rr) return;
    let rows = [], ends = [];
    try {
      const c = E.clone(ch), V0 = A.V; E.refresh(c, rid, []); const V1 = E.compute(c);
      for (const p of ch.pools) { const a = V0.pools[p.id], b = V1.pools[p.id]; if (a && b && (a.cur !== b.cur || (a.temp || 0) !== (b.temp || 0))) rows.push([p.name, a.cur + ' / ' + a.max, b.cur + ' / ' + b.max]); }
      for (const f of ch.features) { const g = c.features.find((x) => x.id === f.id); if (f.on && g && !g.on) ends.push(f.name); if (g && f.usesLeft != null && g.usesLeft != null && g.usesLeft > f.usesLeft) rows.push([f.name, f.usesLeft + ' uses', g.usesLeft + ' uses']); }
    } catch (er) { rows = []; }
    const body = (rows.length ? '<div class="gm-rest-rows">' + rows.map(([l, a, b]) => '<div><span>' + esc(l) + '</span><span>' + esc(a) + '</span><i>→</i><b>' + esc(b) + '</b></div>').join('') + '</div>' : '<p class="hint">Nothing to recover right now.</p>') +
      (ends.length ? '<p class="gm-rest-ends"><b>Ends:</b> ' + ends.map(esc).join(', ') + '</p>' : '');
    const m = UI.modal({ title: rr.name, icon: rr.endTemp ? 'campfire' : 'sunrise', cls: 'narrow', body: body, footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Not now</button><button type="button" class="btn primary" id="gmRestGo">Rest</button>' });
    m.querySelector('#gmRestGo').onclick = () => { UI.closeModal(); A.act(rr.name, (ev) => E.refresh(A.ch, rid, ev)); };
  };
  window.Grimoire = G;
})();
