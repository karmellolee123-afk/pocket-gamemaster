/* Settings: the cog in the top bar opens a dropdown of every settings group.
   Hovering a group shows what's inside it before you open it. */
(function () {
'use strict';
const UI = window.UI, App = window.App, esc = UI.esc, icon = UI.icon, glyph = UI.glyph;

const GROUPS = [
  { id: 'look', icon: 'palette', name: 'Look & skins', what: ['Skins', 'Accent, highlight and health-bar colours', 'Heading and body fonts', 'Background picture and dimming', 'HUD size, hotbar slots and rows', 'Ambient effects'], open: () => UI.customize('look') },
  { id: 'iface', icon: 'scroll-unfurled', name: 'Interface style', what: ['Classic sheet (the default)', 'Adventure: a three-column character screen', 'Progression trees for every class', 'Switch back any time'], open: () => UI.ifaceSettings() },
  { id: 'layout', icon: 'stack', name: 'Layout & hotbars', what: ['Snap boxes to a grid', 'Lock the layout', 'Form hotbars that swap with your form', 'Expiry warnings', 'Lock hotbars', 'Add extra bars'], open: () => UI.customize('layout') },
  { id: 'sound', icon: 'speaker', name: 'Sound, dice & motion', what: ['Sound effects on or off', 'Volume', 'Big d20 or small roll cards', 'Animations', 'DM tools', 'Other game systems'], open: () => UI.customize('sound') },
  { id: 'gm', icon: 'fairy', name: 'Your gamemaster', what: ['Her look, name and personality', 'How often she talks', 'Her size on screen', 'Re-run her setup'], open: () => UI.customize('gm') },
  { id: 'ai', icon: 'brain', name: 'AI brain', what: ['Download or change the local AI model', 'How much it reads at once', 'Reading pictures from PDFs', 'Turn the AI on or off'], open: () => UI.aiSetup() },
  { id: 'rules', icon: 'scales', name: 'Table rules', what: ['Losing a body part takes everything below it', 'Roll attacks straight away or see the full attack first', 'Optional rules: fractional bonuses, reducing level adjustment, Unearthed Arcana feats, traits and flaws', 'House rules sent by your DM', 'Which game systems to show'], open: () => UI.rulesSettings() },
  { id: 'tips', icon: 'pin', name: 'Tooltips & pinning', what: ['How long to hover before a tooltip pins', 'Turn pinning off', 'Clear every pinned card'], open: () => UI.tipSettings() },
  { id: 'downtime', icon: 'sands-of-time', name: 'Downtime & projects', what: ['Crafting, training and research projects', 'Promises and deliveries that come due', 'DM: move time forward for the whole party'], open: () => window.Extras35.projects() },
  { id: 'chars', icon: 'person', name: 'Characters & saves', what: ['Open, add or copy characters', 'Import a PDF or JSON sheet', 'Saves are backed up automatically'], open: () => UI.roster() },
  { id: 'credits', icon: 'scroll-unfurled', name: 'Credits & licenses', what: ['Who made the icons', 'Where the body outline comes from', 'Open-source parts used in the app'], open: () => UI.credits() },
];
UI.SETTINGS_GROUPS = GROUPS;

const inside = (g) => '<h5>' + esc(g.name) + '</h5><ul>' + g.what.map((w) => '<li>' + esc(w) + '</li>').join('') + '</ul><p>Click to open</p>';
UI.settingsMenu = (anchor) => {
  const h = '<div class="set-menu"><div class="groups" role="menu">' + GROUPS.map((g, i) => '<button type="button" role="menuitem" data-sg="' + g.id + '"' + (i === 0 ? ' class="on"' : '') + '>' + icon(g.icon) + '<span>' + esc(g.name) + '</span></button>').join('') + '</div><div class="inside" aria-live="polite">' + inside(GROUPS[0]) + '</div></div>';
  const pop = UI.pop(h, anchor);
  const box = pop.querySelector('.inside');
  const show = (btn) => { const g = GROUPS.find((x) => x.id === btn.dataset.sg); if (!g) return; pop.querySelectorAll('[data-sg]').forEach((b) => b.classList.toggle('on', b === btn)); box.innerHTML = inside(g); };
  pop.addEventListener('mouseover', (e) => { const b = e.target.closest('[data-sg]'); if (b) show(b); });
  pop.addEventListener('focusin', (e) => { const b = e.target.closest('[data-sg]'); if (b) show(b); });
  pop.onclick = (e) => { const b = e.target.closest('[data-sg]'); if (!b) return; const g = GROUPS.find((x) => x.id === b.dataset.sg); UI.closePop(); if (g) g.open(); };
};

const check = (k, on, label, note) => '<div class="fld"><label class="check"><input type="checkbox" data-rs="' + k + '"' + (on ? ' checked' : '') + '> ' + esc(label) + '</label>' + (note ? '<span class="hint">' + esc(note) + '</span>' : '') + '</div>';
UI.rulesSettings = () => {
  const S = App.settings, house = S.houseRules;
  const houseTxt = house ? Object.entries(house).filter(([, v]) => v !== false && v !== null && v !== '').map(([k, v]) => k + (v === true ? '' : ': ' + v)).join(' · ') : '';
  const m = UI.modal({ title: 'Table rules', icon: 'scales', cls: 'narrow', body: '<div style="display:grid;gap:12px">' +
    check('bodyChain', S.bodyChain !== false, 'Losing a body part takes everything below it', 'Lose an elbow and the forearm, wrist, hand and fingers go with it until it’s restored or replaced. Turn off if your table tracks each part on its own.') +
    '<label class="fld"><span>Clicking an attack on the hotbar</span><select class="in" data-rs="atkClick"><option value="roll"' + (S.atkClick !== 'preview' ? ' selected' : '') + '>Rolls it (Shift+click shows the full attack)</option><option value="preview"' + (S.atkClick === 'preview' ? ' selected' : '') + '>Shows the full attack first</option></select></label>' +
    '<div class="sec-title">Optional rules (Unearthed Arcana)</div>' +
    check('fractional', !!S.fractional, 'Fractional base attack and saves', 'Multiclass characters add up each class’s progression as fractions before rounding down, so a fighter 1/wizard 1 has Fort +2 instead of +2 +0 rounding twice. Off by default.') +
    check('uaFeats', !!S.uaFeats, 'Unearthed Arcana feats, traits and flaws', 'Adds weapon group feats, spelltouched feats, craft point and reputation feats, 35 character traits and 13 flaws (each flaw gives a bonus feat) to the feat picker and the importer.') +
    check('laBuyoff', !!S.laBuyoff, 'Reducing level adjustment', 'After class levels reach three times the level adjustment, pay (ECL − 1) × 1,000 XP to drop it by 1. Shows a button on the Race card when you qualify.') +
    check('dm', !!S.dm, 'Show the DM tools', 'Monsters, encounters and the party view for whoever runs the game.') +
    check('otherSystems', !!S.otherSystems, 'Show other game systems', 'Lets you make characters for systems other than D&D 3.5.') +
    '<div class="fld"><span>House rules from your DM</span><span class="hint">' + esc(houseTxt || 'None yet. When your DM sends house rules from Foundry they show up here.') + '</span></div></div>',
    footer: '<span class="grow"></span><button type="button" class="btn primary" data-close>Done</button>' });
  m.addEventListener('change', (e) => {
    const el = e.target.closest('[data-rs]'); if (!el) return;
    const k = el.dataset.rs;
    if (k === 'bodyChain') S.bodyChain = el.checked;
    if (k === 'dm') { S.dm = el.checked; if (window.DM35) window.DM35.setVisible(el.checked); }
    if (k === 'otherSystems') S.otherSystems = el.checked;
    if (k === 'fractional') S.fractional = el.checked;
    if (k === 'laBuyoff') S.laBuyoff = el.checked;
    if (k === 'uaFeats') S.uaFeats = el.checked;
    if (k === 'atkClick') S.atkClick = el.value;
    App.saveSettings(); App.render();
  });
};

UI.ifaceSettings = () => {
  const cur = window.Adventure35 && window.Adventure35.on() ? 'adventure' : 'classic';
  const opt = (k, title, sub) => '<button type="button" class="pk-i' + (cur === k ? ' on' : '') + '" data-if="' + k + '"><b>' + title + (cur === k ? ' ✓' : '') + '</b><small>' + sub + '</small></button>';
  const m = UI.modal({ title: 'Interface style', icon: 'scroll-unfurled', cls: 'narrow', body: '<div class="pk35">' +
    opt('classic', 'Classic', 'The sheet as cards: every number with its breakdown. Best for building and checking a character.') +
    opt('adventure', 'Adventure', 'A three-column character screen like a computer RPG: your hero and bars, your numbers, and a progression tree for each class showing what comes next.') +
    '</div><p class="hint">Only the Sheet’s Overview changes. Everything else stays where it is, and you can switch back any time.</p>', footer: '<span class="grow"></span><button type="button" class="btn primary" data-close>Done</button>' });
  m.addEventListener('click', (e) => { const b = e.target.closest('[data-if]'); if (!b || !window.Adventure35) return; window.Adventure35.set(b.dataset.if); UI.closeModal(); });
};

UI.tipSettings = () => {
  const cur = App.settings.pinDelay === undefined ? 1000 : Number(App.settings.pinDelay);
  const opts = [[600, 'Quick (0.6 seconds)'], [1000, 'Normal (1 second)'], [1600, 'Slow (1.6 seconds)'], [0, 'Off: tooltips never pin']];
  const m = UI.modal({ title: 'Tooltips & pinning', icon: 'pin', cls: 'narrow', body: '<p class="hint" style="margin-top:0">Hold the pointer on anything with a tooltip and a thin bar fills along its bottom. When it’s full, the tooltip stays on screen so you can compare it with others. Drag a pinned card to move it; right-click it to dismiss it.</p>' +
    '<label class="fld"><span>Pin after</span><select class="in" id="tsD">' + opts.map(([v, l]) => '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label>',
    footer: '<button type="button" class="btn ghost" id="tsClear">Clear pinned cards</button><span class="grow"></span><button type="button" class="btn primary" data-close>Done</button>' });
  m.querySelector('#tsD').onchange = (e) => { App.settings.pinDelay = Number(e.target.value); App.saveSettings(); };
  m.querySelector('#tsClear').onclick = () => { UI.clearPins(); UI.toast({ text: 'Pinned cards cleared', kind: 'gold' }); };
};

const CREDITS = [
  ['Icons', 'Game icons by Lorc, Delapouite and contributors at game-icons.net, licensed CC BY 3.0.'],
  ['Body outline', 'The broad and slender body outlines come from react-native-body-highlighter by ELABBASSI Hicham, MIT License. The full license is in licenses/react-native-body-highlighter-MIT.txt. Everything drawn on top (head, regions, joints, race parts) is original.'],
  ['PDF reading', 'pdf.js by Mozilla, Apache License 2.0.'],
  ['Zip files', 'fflate by Arjun Barrett, MIT License.'],
  ['Rules text', 'Game rules from the System Reference Document 3.5 under the Open Game License 1.0a.'],
  ['Skins, mascots and art', 'Skins are original takes on game genres. Bundled mascot looks list their own credits in the gamemaster setup.'],
];
UI.credits = () => {
  UI.modal({ title: 'Credits & licenses', icon: 'scroll-unfurled', cls: 'narrow', body: '<div style="display:grid;gap:10px">' + CREDITS.map(([t, d]) => '<div><b>' + esc(t) + '</b><div class="hint" style="margin-top:2px">' + esc(d) + '</div></div>').join('') + '</div>',
    footer: '<span class="grow"></span><button type="button" class="btn primary" data-close>Close</button>' });
};
})();
