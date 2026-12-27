/* The Settings screen: categories down the left, the chosen category's settings on the right.
   Everyday switches live right on the page; the detailed editors open from "Customize…" buttons.
   Things that aren't settings (the mascot's house, the character list, downtime) live elsewhere. */
(function () {
  'use strict';
  const UI = window.UI, A = window.App, esc = UI.esc, icon = UI.icon;
  const group = (id) => (UI.SETTINGS_GROUPS || []).find((g) => g.id === id);
  let version = '';
  try { window.PG.info().then((i) => { version = i && i.version ? i.version : ''; }); } catch (e) { /* preview */ }

  const sw = (key, label, on, note, disabled) => '<label class="set-row"><span class="set-txt"><b>' + esc(label) + '</b>' + (note ? '<small>' + esc(note) + '</small>' : '') + '</span>' +
    '<span class="set-switch"><input type="checkbox" role="switch" data-setk="' + key + '"' + (on ? ' checked' : '') + (disabled ? ' disabled' : '') + '><i aria-hidden="true"></i></span></label>';
  const row = (label, note, control) => '<div class="set-row"><span class="set-txt"><b>' + esc(label) + '</b>' + (note ? '<small>' + esc(note) + '</small>' : '') + '</span><span class="set-ctl">' + control + '</span></div>';
  const open = (label, note, act, btn) => row(label, note, '<button type="button" class="btn sm" data-seto="' + act + '">' + esc(btn || 'Customize…') + '</button>');
  const card = (title, body) => '<section class="set-card"><h3>' + esc(title) + '</h3>' + body + '</section>';
  const seg = (key, cur, opts) => '<span class="set-seg" role="radiogroup">' + opts.map(([v, l]) => '<button type="button" role="radio" aria-checked="' + (cur === v) + '" class="' + (cur === v ? 'on' : '') + '" data-setk="' + key + '" data-v="' + v + '">' + esc(l) + '</button>').join('') + '</span>';
  const what = (id) => { const g = group(id); return g ? g.what.slice(0, 3).join(' · ') : ''; };

  const dmAllowed = () => window.Foundry?.dmAllowed?.() !== false;
  const CATS = [
    { id: 'general', name: 'General', icon: 'cog', body: () =>
      card('Pages', row('Find on a page', 'Press Ctrl+F on any page.', '<kbd>Ctrl</kbd> + <kbd>F</kbd>') + row('Spacing', 'Compact fits more on screen.', seg('density', A.settings.density === 'compact' ? 'compact' : 'comfortable', [['comfortable', 'Comfortable'], ['compact', 'Compact']])) +
        open('Folded sections', 'Click a section heading to fold it; it stays folded.', 'unfold', 'Open them all')) +
      card('Interface', open('Interface style', what('iface'), 'iface') + open('Tooltips & pinning', what('tips'), 'tips')) },
    { id: 'look', name: 'Appearance', icon: 'palette', body: () =>
      card('Interface layouts', row('Whole app style','Changes the dashboard, navigation, controls and windows together.', '<button type="button" class="btn sm" data-interface-picker>Choose layout</button>')) +
      card('Look', row('Zoom', 'Ctrl + and Ctrl −, or Ctrl + mouse wheel. Ctrl 0 resets.', '<button type="button" class="mini-btn" data-seto="zoom-" aria-label="Zoom out">−</button><b id="setZoomVal">' + Math.round((Number(A.settings.zoom) || 1) * 100) + '%</b><button type="button" class="mini-btn" data-seto="zoom+" aria-label="Zoom in">+</button><button type="button" class="mini-btn" data-seto="zoom0">Reset</button>') + open('Skins, colours and fonts', what('look'), 'look') + sw('motion', 'Animations', A.settings.motion !== false, 'Page transitions, dice and effects. Your system’s reduced-motion setting is respected.')) },
    { id: 'sound', name: 'Sound & dice', icon: 'speaker', body: () =>
      card('Sound', sw('sound', 'Sound effects', !!(window.Sfx && window.Sfx.on)) +
        row('Volume', '', '<input type="range" min="0" max="1" step="0.05" data-setk="vol" value="' + (window.Sfx ? window.Sfx.vol : 0.6) + '" aria-label="Volume">')) +
      card('Dice', row('Roll display', 'The big d20 for the rolls that matter, or always one style.', seg('diceSize', A.settings.diceSize || 'both', [['both', 'Big for big rolls'], ['big', 'Always big'], ['small', 'Always small']]))) },
    { id: 'layout', name: 'Hotbars & layout', icon: 'stack', body: () =>
      card('Hotbars and boxes', open('Hotbars and battle boxes', what('layout'), 'layout')) },
    { id: 'gm', name: 'Your gamemaster', icon: 'fairy', body: () => {
      const g = window.Chibi ? window.Chibi.cfg() : {};
      return card('Her', sw('chibiShown', 'Show her on screen', !g.hidden) + open('Look, name and personality', what('gm'), 'gm') + open('Meet her again', 'Re-run her setup.', 'gmsetup', 'Run setup')) +
        card('Her home', '<p class="hint">Her room, pets and trinkets are in her right-click menu (“Visit her home”).</p>');
    } },
    { id: 'ai', name: 'AI brain', icon: 'brain', body: () =>
      card('Local AI', open('Model and power', what('ai'), 'ai', 'Open AI settings') + '<p class="hint">Everything runs on this computer. Right-click anything in the app to ask her about it.</p>') },
    { id: 'rules', name: 'Rules', icon: 'scales', body: () =>
      card('Table rules', open('Rules for this table', what('rules'), 'rules') + (A.ch?.d35 ? open('Campaign house rules', 'Optional campaign feats and checks.', 'campaign') : '') +
        sw('otherSystems', 'Other game systems', !!A.settings.otherSystems, 'Show 5e and Pathfinder options.')) },
    { id: 'dm', name: 'Game Master', icon: 'dragon-head', body: () => {
      const on = !!A.settings.dm && dmAllowed();
      const go = (r, l, n) => open(l, n, 'go:' + r, 'Open');
      return card('DM mode', sw('dm', 'Turn on DM tools', on, dmAllowed() ? 'Adds the Game Master section to the menu.' : 'You’re linked to Foundry as a player, so DM tools stay off.', !dmAllowed())) +
        (on ? card('DM tools', go('dm:encounter', 'Encounters', 'Build fights and run monsters.') + go('dm:monsters', 'Monsters', 'Browse and advance stat blocks.') + go('dm:rewards', 'Rewards', 'XP, coins, items and unlocks for players.') + go('dm:secrets', 'Secrets', 'Hidden rolls and notes.') + go('dm:tokens', 'Tokens', 'Foundry tokens on the scene.')) +
          card('DM settings', go('dm:house', 'House rules for the table', 'Stacking, death, rests, allowed books — sent to every player.') + go('dm:permissions', 'Player permissions', 'What players may share and change.') + open('Publish app updates', 'Send a new version to your players through Foundry.', 'foundry', 'Open')) : '');
    } },
    { id: 'foundry', name: 'Foundry', icon: 'd20', body: () => {
      const F = window.Foundry || {}, st = F.status || {};
      return card('Connection', row(F.connected ? 'Linked to ' + (st.world || 'Foundry') : 'Not linked', F.connected ? 'As ' + (st.user || 'a player') + (st.isGM ? ' (DM)' : '') : 'Link the app to your table to share rolls, HP and rewards.', '<button type="button" class="btn sm" data-seto="foundry">' + (F.connected ? 'Manage' : 'Set up the link') + '</button>') +
        (F.connected ? row('Foundry module', F.moduleVersion() ? 'Version ' + F.moduleVersion() + (F.moduleAtLeast && F.moduleAtLeast('1.8.0') ? ' — everything works.' : '') : 'An older version (before 1.8).', '') + (F.moduleAtLeast && F.moduleAtLeast('1.8.0') ? '' : '<p class="hint">This app works fine with it. Rolls, HP, turns, targeting and rewards all work. These wait until your DM updates the module: the On the map list, conditions from Foundry, enemy attacks landing on you, and the DM seeing your Fighting Spirit/Reiatsu pools.</p>') : '') +
        '<p class="hint">App updates from your DM arrive through this link, with an Undo in the same window.</p>');
    } },
    { id: 'data', name: 'Data & backups', icon: 'scroll-unfurled', body: () =>
      card('Backups', open('Create a recovery file', 'All characters and your personal library in one file.', 'backup', 'Create') + open('Restore a recovery file', 'You review anything that would be replaced first.', 'recover', 'Restore')) +
      card('This character', open('Export the current character', 'A portable character file.', 'export', 'Export') + '<p class="hint">Open, add or copy characters from the character button at the top left. Saves are backed up automatically.</p>') },
    { id: 'about', name: 'About', icon: 'scroll-unfurled', body: () =>
      card('Pocket Gamemaster', row('Version', '', '<b>' + esc(version || '—') + '</b>') + open('Credits & licenses', what('credits'), 'credits', 'View')) },
  ];

  const shownCats = () => CATS.filter((c) => c.id !== 'gm' || !(window.Chibi && window.Chibi.off && window.Chibi.off()));
  const cur = () => (shownCats().some((c) => c.id === UI.state.setCat) ? UI.state.setCat : 'general');
  UI.views.settings = () => {
    const c = CATS.find((x) => x.id === cur());
    return '<div class="set-screen"><nav class="set-nav" aria-label="Settings categories">' + shownCats().map((x) => '<button type="button" data-setcat="' + x.id + '"' + (x.id === c.id ? ' class="on" aria-current="page"' : '') + '>' + icon(x.icon) + '<span>' + esc(x.name) + '</span></button>').join('') +
      '</nav><div class="set-pane" id="setPane"><h2>' + esc(c.name) + '</h2>' + c.body() + '</div></div>';
  };
  UI.SETTINGS_CATS = CATS;

  const redraw = () => { const keep = UI.state.setCat; A.render(); UI.state.setCat = keep; };
  const saveAll = () => { try { A.saveSettings(); } catch (e) { /* preview */ } };
  const setPatch = (patch) => { Object.assign(A.settings, patch); try { window.PG.settings.set(patch); } catch (e) { /* preview */ } };
  document.addEventListener('click', (e) => {
    const cat = e.target.closest('[data-setcat]');
    if (cat) { UI.state.setCat = cat.dataset.setcat; A.render(); const p = document.getElementById('setPane'); if (p) { p.focus({ preventScroll: true }); if (A.settings.motion !== false) p.classList.add('pg-enter-pane'); } return; }
    const segb = e.target.closest('.set-seg [data-setk]');
    if (segb) {
      const k = segb.dataset.setk, v = segb.dataset.v;
      if (k === 'density') { setPatch({ density: v }); document.body.classList.toggle('qol-compact', v === 'compact'); }
      if (k === 'diceSize') { A.settings.diceSize = v; saveAll(); }
      redraw(); return;
    }
    const o = e.target.closest('[data-seto]'); if (!o) return;
    const a = o.dataset.seto;
    if (a.startsWith('go:')) { window.RPGNav?.go(a.slice(3)); return; }
    if (a === 'zoom+' || a === 'zoom-') { window.Zoom?.step(a === 'zoom+' ? 1 : -1); return; }
    if (a === 'zoom0') { window.Zoom?.reset(); return; }
    if (a === 'unfold') { setPatch({ qolFold: {} }); UI.toast({ text: 'Every section is open again', kind: 'fade' }); return; }
    if (a === 'gmsetup') { window.Chibi?.setup(true); return; }
    if (a === 'foundry') { window.Foundry?.panel(); return; }
    if (['campaign', 'backup', 'recover', 'export'].includes(a)) { const b = document.createElement('button'); b.dataset.ws = a; b.hidden = true; document.body.appendChild(b); b.click(); b.remove(); return; }
    group(a)?.open();
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('.set-screen [data-setk]'); if (!el || el.closest('.set-seg')) return;
    const k = el.dataset.setk;
    if (k === 'qolTools') setPatch({ qolTools: el.checked });
    else if (k === 'motion') { A.settings.motion = el.checked; saveAll(); }
    else if (k === 'sound') { if (window.Sfx) window.Sfx.on = el.checked; saveAll(); }
    else if (k === 'otherSystems') { A.settings.otherSystems = el.checked; saveAll(); }
    else if (k === 'dm') { if (!dmAllowed()) { el.checked = false; return; } A.settings.dm = el.checked; if (window.DM35) window.DM35.setVisible(el.checked); saveAll(); }
    else if (k === 'chibiShown') { const g = window.Chibi.cfg(); g.hidden = !el.checked; window.Chibi.save(); window.Chibi.mount(); }
    redraw();
  });
  document.addEventListener('input', (e) => {
    const el = e.target.closest('.set-screen [data-setk="vol"]'); if (!el) return;
    if (window.Sfx) window.Sfx.vol = Number(el.value); clearTimeout(el._t); el._t = setTimeout(saveAll, 250);
  });
})();
