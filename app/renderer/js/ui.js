/* UI core: dock (HUD), battle board, tooltips, popovers, modals, toasts, themes, ambient effects. */
(function () {
'use strict';
const E = window.Engine;
const UI = (window.UI = Object.assign(window.UI || {}, { state: { tab: 'battle', sheetSub: 'overview', abFilter: 'all', abSearch: '', abTags: [], find: { q: '' }, seenEff: new Set(), bars: {}, portrait: null } }));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
UI.$ = $; UI.$$ = $$;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
UI.esc = esc;
const cssUrl = (u) => (u && (/^data:image\//.test(u) || /^\/_blob\//.test(u) || /^https:\/\//.test(u) || /^blob:/.test(u)) ? 'url("' + String(u).replace(/["\\\n]/g, '') + '")' : 'none');
UI.cssUrl = cssUrl;
const safeColor = (c) => (/^#[0-9a-f]{3,8}$/i.test(String(c || '')) ? c : '');
UI.safeColor = safeColor;

/* ---------- icons ---------- */
const GLYPH = {
  cog: 'M19.32 9.97 L22.05 10.25 L22.05 13.75 L19.32 14.03 L18.61 15.75 L20.35 17.87 L17.87 20.35 L15.75 18.61 L14.03 19.32 L13.75 22.05 L10.25 22.05 L9.97 19.32 L8.25 18.61 L6.13 20.35 L3.65 17.87 L5.39 15.75 L4.68 14.03 L1.95 13.75 L1.95 10.25 L4.68 9.97 L5.39 8.25 L3.65 6.13 L6.13 3.65 L8.25 5.39 L9.97 4.68 L10.25 1.95 L13.75 1.95 L14.03 4.68 L15.75 5.39 L17.87 3.65 L20.35 6.13 L18.61 8.25 Z M15.10 12.00 A3.10 3.10 0 1 0 8.90 12.00 A3.10 3.10 0 1 0 15.10 12.00 Z',
  undo: 'M12.5 8c-2.65 0-5.05 1-6.9 2.6L2 7v9h9l-3.62-3.62A7.95 7.95 0 0 1 12.5 10.5c3.54 0 6.55 2.3 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z',
  sound: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05A4.47 4.47 0 0 0 16.5 12zM14 3.23v2.06a7 7 0 0 1 0 13.42v2.06A9 9 0 0 0 14 3.23z',
  mute: 'M16.5 12A4.5 4.5 0 0 0 14 7.97v2.21l2.45 2.45c.03-.2.05-.41.05-.63zM19 12c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.8 8.8 0 0 0 21 12a9 9 0 0 0-7-8.77v2.06A7 7 0 0 1 19 12zM4.27 3 3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a9 9 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4 9.91 6.09 12 8.18V4z',
  palette: 'M12 3a9 9 0 0 0 0 18 1.5 1.5 0 0 0 1.11-2.51 1.5 1.5 0 0 1 1.12-2.49H16a5 5 0 0 0 5-5c0-4.42-4.03-8-9-8zm-5.5 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3-4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3 4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z',
  mic: 'M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z',
  plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z', minus: 'M19 13H5v-2h14v2z', x: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  trash: 'M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  pin: 'M16 9V4h1V2H7v2h1v5l-2 2v2h5.2v7h1.6v-7H18v-2l-2-2z', copy: 'M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z',
  up: 'M7 14l5-5 5 5z', down: 'M7 10l5 5 5-5z', send: 'M2 21l21-9L2 3v7l15 2-15 2z', spark: 'M12 2l1.9 5.6L19.5 9l-5.6 1.9L12 16.5l-1.9-5.6L4.5 9l5.6-1.4L12 2zm6 12 .95 2.55L21.5 17.5l-2.55.95L18 21l-.95-2.55-2.55-.95 2.55-.95L18 14z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z', upload: 'M5 20h14v-2H5v2zM12 2 5.33 8.67l1.41 1.41L11 5.83V16h2V5.83l4.26 4.25 1.41-1.41L12 2z',
};
const glyph = (n) => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (GLYPH[n] || GLYPH.spark) + '"/></svg>';
/* icons: a bundled core set; extra icons arrive later from jsDelivr when it is reachable */
const ICON_SET = (window.ICON_SET = {});
for (const [k, v] of Object.entries(window.ICON_CORE || {})) ICON_SET[k] = Array.isArray(v) ? v : [v];
const ALIAS = {
  'dice-twenty-faces-twenty': 'skills', 'perspective-dice-six-faces-random': 'skills', 'spell-book': 'scroll-unfurled', 'psychic-waves': 'crystal-ball', 'chained-heart': 'charm', backpack: 'round-bottom-flask',
  blindfold: 'eclipse', sunbeams: 'sunrise', 'hearing-disabled': 'cancel', snail: 'sleepy', dodging: 'falling', 'frozen-body': 'sleepy', 'crossed-chains': 'fist', manacles: 'fist', 'poison-bottle': 'vomiting', poison: 'vomiting', 'poison-cloud': 'vomiting',
  'bear-head': 'strong', fox: 'crystal-ball', owl: 'meditation', 'eagle-emblem': 'crown', 'energy-shield': 'magic-shield', oak: 'thorny-vine', 'oak-leaf': 'thorny-vine', 'vine-whip': 'thorny-vine', 'laurel-crown': 'crown', 'body-balance': 'dodge', 'gem-pendant': 'ring', necklace: 'ring',
  'checkered-flag': 'cancel', sun: 'sunrise', moon: 'eclipse', 'evil-moon': 'eclipse', 'mountain-cave': 'mountains', 'earth-crack': 'mountains', 'quake-stomp': 'mountains', 'stone-block': 'mountains', 'stone-sphere': 'mountains', rock: 'mountains', 'crystal-cluster': 'crystal-ball', 'crystal-growth': 'crystal-ball',
  'stone-wall': 'shield', 'ionic-column': 'checked-shield', 'ancient-columns': 'checked-shield', 'djed-pillar': 'checked-shield', 'stone-tower': 'checked-shield', 'crescent-staff': 'bo', 'wizard-staff': 'bo', 'skull-staff': 'bo', 'spinning-sword': 'claw-slashes', whirlwind: 'magic-swirl', tornado: 'magic-swirl',
  'sun-spear': 'piercing-sword', 'thrown-spear': 'piercing-sword', 'spear-hook': 'piercing-sword', trident: 'piercing-sword', 'anvil-impact': 'hammer-drop', 'flat-hammer': 'hammer-drop', 'thor-hammer': 'hammer-drop', doubled: 'two-shadows', 'shadow-follower': 'two-shadows', 'shadow-grasp': 'two-shadows', 'hair-strands': 'mirror-mirror',
  'swap-bag': 'mirror-mirror', teleport: 'sprint', portal: 'magic-swirl', 'magic-portal': 'magic-swirl', 'shield-bash': 'shield', wingfoot: 'sprint', 'fluffy-cloud': 'magic-swirl', footsteps: 'run', boots: 'run', 'sun-cloud': 'sunrise', 'heraldic-sun': 'sunrise', 'angel-wings': 'holy-symbol', 'beams-aura': 'aura', 'glowing-hands': 'aura',
  'star-swirl': 'magic-swirl', sparkles: 'magic-swirl', 'beer-stein': 'round-bottom-flask', 'bubbling-flask': 'round-bottom-flask', 'fizzing-flask': 'round-bottom-flask', 'water-flask': 'round-bottom-flask', 'health-increase': 'healing', regeneration: 'healing', 'heart-plus': 'healing', 'crowned-skull': 'death-skull', 'skull-crack': 'death-skull',
  'sands-of-time': 'hourglass', stopwatch: 'hourglass', sundial: 'hourglass', 'breaking-chain': 'fist', flame: 'fire', fireball: 'fire', 'fire-ring': 'fire', 'burning-dot': 'fire', 'ice-bolt': 'crystal-ball', 'snowflake-1': 'crystal-ball', 'frozen-orb': 'crystal-ball', 'ice-cube': 'crystal-ball', 'lightning-storm': 'lightning-arc', 'lightning-trio': 'lightning-arc', 'bolt-drop': 'lightning-arc',
  barrier: 'magic-shield', 'bubble-field': 'magic-shield', 'healing-shield': 'magic-shield', 'fire-shield': 'magic-shield', 'ice-shield': 'magic-shield', 'lightning-shield': 'magic-shield', 'cracked-shield': 'shield', 'spiky-explosion': 'punch-blast', 'meteor-impact': 'punch-blast', 'explosion-rays': 'punch-blast', 'bright-explosion': 'punch-blast',
  'mailed-fist': 'fist', 'high-kick': 'run', 'boot-kick': 'run', 'boot-stomp': 'run', bullseye: 'crossed-swords', 'target-arrows': 'bow-arrow', 'eye-target': 'crystal-ball', 'third-eye': 'crystal-ball', cape: 'shield', cloak: 'shield', 'armor-vest': 'shield', monkey: 'gorilla', 'tied-scroll': 'scroll-unfurled', 'open-book': 'scroll-unfurled', 'quill-ink': 'scroll-unfurled',
  'moon-claws': 'claw-slashes', claws: 'claw-slashes', 'rune-stone': 'crystal-ball', 'spiral-shell': 'magic-swirl', 'swirl-ring': 'magic-swirl', 'crossed-sabres': 'crossed-swords', 'sword-clash': 'crossed-swords', trophy: 'crown', 'star-medal': 'crown', 'shining-sword': 'broadsword', 'rune-sword': 'broadsword', katana: 'broadsword', 'bowie-knife': 'broadsword',
  crossbow: 'bow-arrow', 'pocket-bow': 'bow-arrow', 'high-shot': 'bow-arrow', 'battle-axe': 'hammer-drop', 'war-axe': 'hammer-drop', 'spiked-mace': 'hammer-drop', lotus: 'meditation', 'yin-yang': 'meditation', biceps: 'muscle-up', 'bleeding-wound': 'death-skull', 'bleeding-heart': 'charm', 'heart-beats': 'charm', 'ghost-ally': 'ghost', spectre: 'ghost',
};
const resolveIcon = (n) => (ICON_SET[n] ? n : ICON_SET[ALIAS[n]] ? ALIAS[n] : 'magic-swirl');
const icon = (name) => '<svg class="ic" viewBox="0 0 512 512" aria-hidden="true">' + (ICON_SET[resolveIcon(name)] || []).map((d) => '<path d="' + d + '"/>').join('') + '</svg>';
UI.glyph = glyph; UI.icon = icon; UI.resolveIcon = resolveIcon; UI.hasIcon = (n) => !!(ICON_SET[n] || ICON_SET[ALIAS[n]]);
UI.iconNames = () => Object.keys(ICON_SET);
UI.loadMoreIcons = async () => true;
UI._oldLoadMoreIcons = async () => {
  const want = (window.ICON_MORE || []).filter((n) => /^[a-z0-9-]+$/.test(n) && !ICON_SET[n]);
  if (!want.length || UI._moreIcons) return;
  UI._moreIcons = true;
  const base = 'https://cdn.jsdelivr.net/npm/@iconify/icons-game-icons@1.2.1/';
  const okPath = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+eE-]+$/;
  const get = async (n) => {
    const m = await import(base + n + '.js/+esm');
    let data = m && m.default; if (data && !data.body && data.default) data = data.default;
    const body = String((data && data.body) || '');
    const ds = [...body.matchAll(/\sd="([^"]{1,20000})"/g)].map((x) => x[1]).filter((d) => okPath.test(d));
    if (!ds.length) throw new Error('no paths');
    ICON_SET[n] = ds;
  };
  try { await get(want[0]); } catch (e) { return; }
  for (let i = 1; i < want.length; i += 24) await Promise.allSettled(want.slice(i, i + 24).map(get));
  if (window.App && App.ch) App.render();
};

/* ---------- skins ---------- */
UI.SKINS = [
  { id: 'gilded', name: 'Gilded Tavern', note: 'CRPG gold & leather', fonts: 'Cinzel:wght@500;700&family=Alegreya+Sans:wght@400;500;700', fx: 'dust' },
  { id:'riot', name:'Ink Riot', note:'Poster panels · left command rail', layout:true, fx:'' },
  { id:'clover', name:'Clover Cove', note:'Meadow journal · illustrated tabs', layout:true, fx:'' },
  { id:'vault', name:'Vault Terminal', note:'Phosphor monitor · numbered commands', layout:true, fx:'' },
  { id:'codex', name:'Arcane Codex', note:'Bound parchment · indexed chapters', layout:true, fx:'' },
  { id:'orbit', name:'Starwatch', note:'Tactical console · right instrument rail', layout:true, fx:'' },
  { id:'pilot', name:'Frontier Pilot', note:'Helmet HUD · hazard stripes · left command rail', layout:true, fx:'' },
  { id:'saga', name:'Northern Saga', note:'Carved stone · runes · snowy mountain hold', layout:true, fx:'snow' },
  { id:'arena', name:'Arena Clash', note:'Anime fighter HUD · speed lines · super flashes', layout:true, fx:'' },
  { id: 'ashen', name: 'Ash & Ember', note: 'Soulslike stone & embers', fonts: 'Cormorant+Garamond:wght@500;600;700&family=EB+Garamond:wght@400;600', fx: 'embers' },
  { id: 'crystal', name: 'Crystal Menu', note: 'Classic JRPG windows', fonts: 'Nunito:wght@500;700;800', fx: 'stars' },
  { id: 'raid', name: 'Raid Frames', note: 'MMO unit frames & action bars', fonts: 'Marcellus&family=Source+Sans+3:wght@400;600;700', fx: '' },
  { id: 'hellforge', name: 'Hellforge', note: 'Gothic ARPG with orbs', fonts: 'Pirata+One&family=Alegreya+Sans:wght@400;500;700', fx: 'hellfire' },
  { id: 'pixel', name: 'Pixel Quest', note: '16-bit retro', fonts: 'Press+Start+2P&family=Pixelify+Sans:wght@400;600;700', fx: '' },
  { id: 'frost', name: 'Frostborn', note: 'Northern slate & snow', fonts: 'Barlow:wght@400;600&family=Barlow+Condensed:wght@500;600', fx: 'snow' },
  { id: 'neon', name: 'Neon Runner', note: 'Cyberpunk grid & glow', fonts: 'Orbitron:wght@600;800&family=Rajdhani:wght@500;600;700', fx: '' },
  { id: 'tome', name: 'Illuminated Tome', note: 'Light parchment storybook', fonts: 'IM+Fell+English+SC&family=EB+Garamond:wght@400;600', fx: '' },
];
UI.FONTS_HEAD = ['Cinzel', 'Cormorant Garamond', 'Marcellus', 'Pirata One', 'Uncial Antiqua', 'MedievalSharp', 'Almendra', 'Grenze Gotisch', 'New Rocker', 'IM Fell English SC', 'Spectral SC', 'Nunito', 'Barlow Condensed', 'Orbitron', 'Press Start 2P', 'Metamorphous'];
UI.FONTS_BODY = ['Alegreya Sans', 'EB Garamond', 'Spectral', 'Lora', 'Source Sans 3', 'Nunito', 'Barlow', 'Rajdhani', 'Pixelify Sans', 'Merriweather Sans', 'Crimson Pro'];
const loadedFonts = new Set(['Cinzel:wght@500;700&family=Alegreya+Sans:wght@400;500;700']);
function loadFont(spec) {
  if (!spec || loadedFonts.has(spec)) return; loadedFonts.add(spec);
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=' + spec + '&display=swap'; l.onerror = () => l.remove(); document.head.appendChild(l);
}
const fontSpec = (name) => name.replace(/ /g, '+') + ':wght@400;600;700';
UI.applyTheme = (ch) => {
  const app = $('#app'); const th = (ch && ch.theme) || {};
  const skin = UI.SKINS.find((s) => s.id === th.skin) || UI.SKINS[0];
  app.className = 'skin-' + skin.id + (window.App && App.settings && App.settings.motion === false ? ' no-motion' : '');
  document.body.dataset.interface = skin.layout ? skin.id : 'classic';
  loadFont(skin.fonts);
  const st = app.style;
  const set = (k, v) => (v ? st.setProperty(k, v) : st.removeProperty(k));
  set('--gold', safeColor(th.accent)); set('--gold2', safeColor(th.accent2));
  if (safeColor(th.hp)) { set('--hp', th.hp); set('--hp2', 'color-mix(in srgb,' + th.hp + ' 70%,#fff)'); } else { set('--hp', ''); set('--hp2', ''); }
  if (th.fontHead && UI.FONTS_HEAD.includes(th.fontHead)) { loadFont(fontSpec(th.fontHead)); set('--font-head', '"' + th.fontHead + '",Georgia,serif'); set('--font-num', '"' + th.fontHead + '",Georgia,serif'); } else { set('--font-head', ''); set('--font-num', ''); }
  if (th.fontBody && UI.FONTS_BODY.includes(th.fontBody)) { loadFont(fontSpec(th.fontBody)); set('--font-body', '"' + th.fontBody + '",system-ui,sans-serif'); } else set('--font-body', '');
  set('--hud-scale', th.hudScale ? String(Math.min(1.5, Math.max(0.7, Number(th.hudScale) || 1))) : '');
  const bg = $('#bgimg');
  if (th.bg) { bg.style.backgroundImage = cssUrl(th.bg); bg.classList.add('on'); st.setProperty('--bg-dim', String(th.bgDim ?? 0.55)); } else { bg.classList.remove('on'); bg.style.backgroundImage = ''; }
  FX.set(th.fx === false || (window.App && App.settings.motion === false) ? '' : skin.fx);
};

/* ---------- formatting ---------- */
const fmtStat = (s, v) => {
  if (v == null) return '—';
  const d = s && s.display;
  const r = Math.round(v * 100) / 100;
  const n = Math.abs(r) >= 10000 ? r.toLocaleString('en-US') : String(r);
  if (d === 'signed') return (r >= 0 ? '+' : '−') + String(Math.abs(r)).replace(/^(\d{5,})$/, (x) => Number(x).toLocaleString('en-US'));
  if (d === 'ft') return n + '<small> ft</small>';
  if (d === 'pct') return n + '<small>%</small>';
  return n + (s && s.suffix ? '<small>' + esc(s.suffix) + '</small>' : '');
};
UI.fmtStat = fmtStat;
const fmtMod = (v) => (v == null ? '' : (v >= 0 ? '+' : '−') + Math.abs(Math.round(v)));
const nfmt = (v) => { const r = Math.round(v); return Math.abs(r) >= 10000 ? r.toLocaleString('en-US') : String(r); };
UI.nfmt = nfmt;
const refreshName = (ch, id) => (id === 'round' ? 'round' : id === 'encounter' ? 'encounter' : (ch.refreshes.find((r) => r.id === id) || { name: id }).name);
UI.refreshName = refreshName;
const perLabel = (ch, id) => (id === 'round' ? '/round' : id === 'encounter' ? '/encounter' : id === 'dawn' ? '/day' : id ? '/' + refreshName(ch, id).toLowerCase().replace(/^new day.*$/, 'day') : '');
UI.perLabel = perLabel;

/* ---------- render: top-level ---------- */
UI.render = (opts = {}) => {
  const ch = App.ch; if (!ch) return;
  const V = App.V;
  const name = $('#charName'), sub = $('#charSub'), mini = $('#miniPortrait');
  name.textContent = ch.name || 'Unnamed hero';
  { const say = ch.d35 && ch.d35.info && String(ch.d35.info.pronounce || '').trim(); name.title = say ? 'Said: ' + say : ''; name.dataset.say = say || ''; }
  { const x = window.UX35 && window.UX35.xpInfo ? window.UX35.xpInfo(ch) : null; let b = document.getElementById('tbXp'); const host = sub && sub.parentElement; if (x && host) { if (!b) { b = document.createElement('div'); b.id = 'tbXp'; b.className = 'tb-xp'; host.appendChild(b); } b.className = 'tb-xp' + (x.ready ? ' ready' : ''); b.title = x.xp.toLocaleString() + ' / ' + x.hi.toLocaleString() + ' XP' + (x.ready ? ' · ready to level up' : ''); b.innerHTML = '<i style="width:' + x.pct.toFixed(1) + '%"></i>'; } else if (b) b.remove(); }
  sub.textContent = ch.subtitle || (ch.combat.inCombat ? 'Round ' + ch.combat.round : 'Out of combat');
  const pic = E.activePortrait(ch).src;
  mini.style.backgroundImage = cssUrl(pic);
  mini.textContent = pic ? '' : (ch.name || '?').trim().charAt(0).toUpperCase();
  $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === UI.state.tab));
  $('#undoBtn').innerHTML = glyph('undo');
  $('#undoBtn').disabled = !App.canUndo();
  $('#soundBtn').innerHTML = glyph(window.Sfx.on ? 'sound' : 'mute');
  $('#soundBtn').classList.toggle('off', !window.Sfx.on);
  $('#skinBtn').innerHTML = glyph('cog');
  renderDock(ch, V);
  if (opts.board !== false) UI.renderBoard();
};
UI.renderBoard = () => {
  const board = $('#board'), ch = App.ch, V = App.V;
  const keep = board.scrollTop;
  const t = UI.state.tab;
  if (t === 'battle') { board.innerHTML = battle(ch, V); requestAnimationFrame(() => LY.after()); }
  else if (t === 'import') { if (!board.querySelector('.imp')) board.innerHTML = ''; window.Importer.render(board); return; }
  else if (UI.views && UI.views[t]) board.innerHTML = UI.views[t](ch, V);
  if(ch?.d35 && window.Play61)window.Play61.attach(board,ch,V);
  board.scrollTop = keep;
  if (UI.afterBoard) UI.afterBoard(t);
};

/* ---------- the dock ---------- */
function barWidths(key, fill, tmp) {
  const prev = UI.state.bars[key];
  UI.state.bars[key] = { fill, tmp };
  return prev || { fill, tmp, ghost: fill };
}
function poolBar(p, pv, cls) {
  const max = Math.max(1, pv.max);
  const fill = Math.max(0, Math.min(1, pv.cur / max));
  const tmp = p.kind === 'health' ? Math.max(0, Math.min(1 - fill, (pv.temp || 0) / max)) : 0;
  const prev = barWidths(p.id, fill, tmp);
  const txt = nfmt(pv.cur) + ' / ' + nfmt(pv.max) + (pv.temp ? ' <em style="font-style:normal;color:var(--temp)">+' + nfmt(pv.temp) + '</em>' : '');
  const color = safeColor(p.color);
  return '<div class="bar ' + (cls || '') + (p.kind === 'health' ? '' : ' res') + '" data-pool="' + esc(p.id) + '" data-tip="pool:' + esc(p.id) + '" data-a="pool" data-id="' + esc(p.id) + '"' + (color && p.kind !== 'health' ? ' style="--pc:' + color + '"' : '') + '>' +
    '<i class="ghost" data-w="' + Math.max(fill, prev.fill) + '" data-to="' + fill + '" style="width:' + (Math.max(prev.fill, fill) * 100) + '%"></i>' +
    '<i class="fill" data-to="' + fill + '" style="width:' + (prev.fill * 100) + '%"></i>' +
    '<i class="tmp" data-to="' + tmp + '" data-left="' + fill + '" style="left:' + (prev.fill * 100) + '%;width:' + (prev.tmp * 100) + '%"></i>' +
    '<span class="txt">' + txt + '</span></div>';
}
function pips(p, pv) {
  const max = Math.min(40, pv.max); let h = '';
  for (let i = 0; i < max; i++) h += '<i class="pip' + (i < pv.cur ? '' : ' spent') + '"></i>';
  return '<div class="pips" data-pool="' + esc(p.id) + '" data-tip="pool:' + esc(p.id) + '" data-a="pool" data-id="' + esc(p.id) + '" style="--pc:' + (safeColor(p.color) || '#3a7bd5') + ';cursor:pointer">' + h + (pv.max > 40 ? '<span class="num">' + pv.cur + '/' + pv.max + '</span>' : '') + '</div>';
}
function orb(p, pv, cls) {
  if (!p) return '';
  const pct = Math.max(0, Math.min(1, pv.cur / Math.max(1, pv.max)));
  return '<div class="orb ' + cls + '" data-pool="' + esc(p.id) + '" data-tip="pool:' + esc(p.id) + '" data-a="pool" data-id="' + esc(p.id) + '"' + (cls === 'res' && safeColor(p.color) ? ' style="--oc:' + p.color + ';--oc2:color-mix(in srgb,' + p.color + ' 55%,#fff)"' : '') + '><div class="liq" style="height:' + (pct * 100) + '%"></div><div class="glass"></div><div class="on">' + nfmt(pv.cur) + '<br><small>' + esc(p.abbr || p.name) + '</small></div></div>';
}
UI.slotKey = (i, slots) => { const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=']; const row = Math.floor(i / slots), col = i % slots; if (col >= keys.length || row > 1) return ''; return (row === 1 ? '⇧' : '') + keys[col]; };
function slotHtml(ch, V, item, i, slots, bar) {
  bar = bar || 'main';
  const kb = bar === 'main' ? UI.slotKey(i, slots) : '';
  const B = ' data-bar="' + esc(bar) + '"';
  if (!item) return '<button type="button" class="slot empty" data-a="slot" data-i="' + i + '"' + B + ' data-drop="' + i + '" aria-label="Empty slot"><span class="kb">' + kb + '</span></button>';
  if (item.k === 'a') {
    const a = ch.attacks.find((x) => x.id === item.id);
    if (!a) return '<button type="button" class="slot empty" data-a="slot" data-i="' + i + '"' + B + ' data-drop="' + i + '"></button>';
    const av = V.attacks[a.id];
    return '<button type="button" class="slot" data-a="slot" data-i="' + i + '"' + B + ' data-drop="' + i + '" draggable="true" data-drag="s:' + bar + ':' + i + '" data-tip="atk:' + esc(a.id) + '" aria-label="' + esc(a.name) + '">' + icon(a.icon || 'broadsword') + '<span class="tl">' + esc(fmtMod(av.hits[0])) + '</span><span class="kb">' + kb + '</span></button>';
  }
  const f = ch.features.find((x) => x.id === item.id);
  if (!f) return '<button type="button" class="slot empty" data-a="slot" data-i="' + i + '"' + B + ' data-drop="' + i + '"></button>';
  const fv = V.feats[f.id];
  const on = E.isOn(f) && f.mode !== 'action';
  const cls = ['slot'];
  if (on) cls.push('on'); else if (!fv.ok && f.mode !== 'passive') cls.push('no');
  const color = safeColor(f.color);
  let extra = '';
  if (f.cdLeft > 0) { const total = Math.max(f.cdLeft, f._cdMax || E.cdRounds(V, f) || f.cdLeft); extra += '<span class="cd" style="--cd:' + (f.cdLeft / total) + '">' + f.cdLeft + '</span>'; }
  if (fv.usesLeft !== null) extra += '<span class="uses">' + fv.usesLeft + '</span>';
  if (fv.costs.length && fv.costs[0].amt) extra += '<span class="cost" style="--cc:' + (safeColor(fv.costs[0].color) || '#2e86de') + '">' + fv.costs[0].amt + '</span>';
  if (on && typeof f.left === 'number') extra += '<span class="tl">' + E.fmtRounds(f.left) + '</span>';
  if (f.warned && on) cls.push('warn');
  // greyed slots say why (action used up, not enough Fighting Spirit, no uses left…)
  const why = cls.includes('no') && fv.why ? fv.why : '';
  if (why) extra += '<span class="why" aria-hidden="true">🔒</span>';
  return '<button type="button" class="' + cls.join(' ') + '" data-a="slot" data-i="' + i + '"' + B + ' data-drop="' + i + '" draggable="' + (item.auto ? 'false' : 'true') + '" data-drag="s:' + bar + ':' + i + '" data-tip="feat:' + esc(f.id) + '" aria-label="' + esc(f.name + (why ? ' — ' + why : '')) + '"' + (why ? ' data-why="' + esc(why) + '"' : '') + '' + (color ? ' style="--sc:' + color + '"' : '') + '>' + icon(f.icon) + extra + '<span class="kb">' + kb + '</span></button>';
}
// quick + on empty slots and × on filled ones (auto bars fill themselves, so they don't get them)
const slotHtml0 = slotHtml;
function slotQuick(ch, V, item, i, slots, bar) {
  let h = slotHtml0(ch, V, item, i, slots, bar);
  const b = bar || 'main'; const autoBar = b !== 'main' && !b.startsWith('form:') && (ch.bars.find((x) => x.id === b) || {}).auto;
  if (autoBar) return h;
  const at = ' data-i="' + i + '" data-bar="' + esc(b) + '"';
  return /class="slot empty"/.test(h) ? h.replace(/<\/button>$/, '<i class="sq sp" data-a="slot-add"' + at + ' role="button" aria-label="Add to this slot">+</i></button>') : h.replace(/<\/button>$/, '<i class="sq sx" data-a="slot-x"' + at + ' role="button" aria-label="Remove from the hotbar">×</i></button>');
}
UI.slotHtml = slotQuick;
function renderDock(ch, V) {
  const dock = $('#dock');
  const th = ch.theme || {};
  const { slots, rows } = window.HB.size(ch);
  const mainBar = window.HB.main(ch);
  const hp = E.healthPool(ch);
  const hpv = hp ? V.pools[hp.id] : null;
  const others = ch.pools.filter((p) => p !== hp && p.hud !== false && V.pools[p.id].max > 0);
  const primary = others.find((p) => p.display !== 'pips') || null;
  const port = E.activePortrait(ch);
  const prevSrc = UI.state.portrait;
  const swapped = prevSrc !== null && prevSrc !== (port.src || '');
  UI.state.portrait = port.src || '';
  const low = hpv && hpv.max > 0 && hpv.cur / hpv.max <= 0.25;
  const initial = (ch.name || '?').trim().charAt(0).toUpperCase();
  let h = '<div class="pblock">';
  h += '<div class="portrait' + (low ? ' low' : '') + '" id="portrait" data-a="portrait" data-tip="portrait" role="button" tabindex="0" aria-label="Portrait">' +
    (port.src ? '<div class="pimg" style="background-image:' + cssUrl(port.src) + '"></div>' : '<span class="init">' + esc(initial) + '</span><span class="hint">Click to add a portrait</span>') +
    (swapped && prevSrc ? '<div class="pimg old" style="background-image:' + cssUrl(prevSrc) + '"></div>' : '') +
    '<div class="ring"></div>' + (port.fid ? '<div class="formtag">' + esc(port.name) + '</div>' : '') + '</div>';
  h += '<div class="pside"><div class="pname">' + esc(ch.name) + '</div><div class="psub">' + esc(ch.subtitle || '') + '</div>';
  if (hp) h += poolBar(hp, hpv, 'hpbar') + '<div class="hp-acts"><button type="button" class="dmgb" data-a="hp-dmg">' + glyph('minus') + 'Damage</button><button type="button" class="healb" data-a="hp-heal">' + glyph('plus') + 'Heal</button><button type="button" class="tmpb" data-a="hp-temp">Temp</button></div>';
  else h += '<button type="button" class="btn sm" data-a="kits">Add starter kit</button>';
  h += '</div></div>';
  // center column
  h += '<div class="center"><div class="effects" id="effects">';
  const active = ch.features.filter((f) => f.on && f.mode === 'toggle');
  const seen = UI.state.seenEff, nowSeen = new Set();
  for (const f of active.sort((a, b) => (a.startedAt || 0) - (b.startedAt || 0))) {
    nowSeen.add(f.id);
    const isCond = f.kind === 'condition';
    const total = typeof f.left === 'number' ? Math.max(f.left, f._durMax || E.durRounds(V, f) || f.left) : null;
    const p = typeof f.left === 'number' && total ? f.left / total : 1;
    const color = safeColor(f.color);
    h += '<div class="eff' + (isCond ? ' cond' : '') + (seen.has(f.id) ? '' : ' new') + (f.warned ? ' warn' : '') + '" data-a="eff" data-id="' + esc(f.id) + '" data-tip="feat:' + esc(f.id) + '" style="--p:' + p + (color && !isCond ? ';--ec:' + color : '') + '"><span>' + icon(f.icon) + '</span>' + (f.left != null ? '<b>' + esc(E.fmtRounds(f.left)) + '</b>' : '') + '</div>';
  }
  UI.state.seenEff = nowSeen;
  h += '</div><div class="barrow" style="justify-content:space-between;align-items:center"><div class="pools">';
  for (const p of others) {
    const pv = V.pools[p.id];
    h += '<div class="pool' + (p === primary ? ' primary' : '') + '"><span class="lbl">' + esc(p.abbr || p.name) + '</span>' + (p.display === 'pips' ? pips(p, pv) : p.display === 'number' ? '<span class="num" data-pool="' + esc(p.id) + '" data-a="pool" data-id="' + esc(p.id) + '" data-tip="pool:' + esc(p.id) + '" style="cursor:pointer">' + nfmt(pv.cur) + ' / ' + nfmt(pv.max) + '</span>' : poolBar(p, pv, '')) + '</div>';
  }
  h += '</div><div class="acts-row">';
  for (const at of ch.actionTypes) {
    const av = V.actions[at.id]; if (!av) continue;
    const n = av.max === Infinity ? 1 : Math.min(6, av.max);
    h += '<div class="rpg-act-group" title="' + esc(at.name) + '"><div class="rpg-act-pips">';
    for (let i = 0; i < n; i++) {
      const used = av.max === Infinity ? false : i < av.used;
      h += '<button type="button" class="apip shape-' + esc(at.shape || 'circle') + (used ? ' used' : '') + '" style="--ac:' + (safeColor(at.color) || '#ccc') + '" data-a="apip" data-id="' + esc(at.id) + '" data-tip="act:' + esc(at.id) + '" aria-label="' + esc(at.name) + '"><i></i><small>' + (av.max === Infinity ? '∞' : '') + '</small></button>';
    }
    h += '</div><span>' + esc(at.abbr || at.name) + '</span></div>';
  }
  if (ch.actionTypes.length) h += '<button type="button" class="apip-more" data-a="act-menu" title="Split, ready or delay actions" aria-label="Action options">⋯</button>';
  h += '</div></div>';
  if (ch.combat.ready || ch.combat.delayed) {
    h += '<div class="readyrow">';
    if (ch.combat.ready) { const ra = ch.actionTypes.find((a) => a.id === ch.combat.ready.act); h += '<span class="chip on">' + icon('hourglass') + 'Readied ' + esc(ra ? ra.name : 'action') + (ch.combat.ready.trigger ? ': ' + esc(ch.combat.ready.trigger) : '') + '<button type="button" class="mini-btn" data-a="ready-done">Triggered</button><button type="button" class="mini-btn" data-a="ready-x" aria-label="Cancel readied action">✕</button></span>'; }
    if (ch.combat.delayed) h += '<span class="chip on">' + icon('sands-of-time') + 'Delaying<button type="button" class="mini-btn" data-a="delay-x">Act now</button></span>';
    h += '</div>';
  }
  h += '<div class="barrow">' + (hp ? orb(hp, hpv, 'hp') : '') + '<div class="hb-side">' +
    (mainBar.form ? '<button type="button" class="hb-tag form" data-a="hb-formoff" title="Back to your normal hotbar">' + icon(mainBar.form.icon) + '<span>' + esc(mainBar.form.name) + '</span></button>' :
      '<button type="button" class="hb-pg" data-a="hb-prev" aria-label="Previous hotbar page" title="Previous page ([)">‹</button><span class="hb-n" title="Hotbar page">' + (mainBar.page + 1) + '/' + mainBar.pages + '</span><button type="button" class="hb-pg" data-a="hb-next" aria-label="Next hotbar page" title="Next page (])">›</button>') +
    '<button type="button" class="hb-pg" data-a="hb-menu" aria-label="Hotbar options" title="Hotbar options">⋯</button></div><div class="hotbar-wrap" style="display:grid;gap:.28em">';
  const mb = window.HB.barOfMain(ch);
  for (let r = 0; r < rows; r++) {
    h += '<div class="hotbar" style="--slots:' + slots + '">';
    for (let c = 0; c < slots; c++) { const i = r * slots + c; h += slotQuick(ch, V, mainBar.slots[i], i, slots, mb); }
    h += '</div>';
  }
  h += '</div>' + (primary ? orb(primary, V.pools[primary.id], 'res') : '') + '</div></div>';
  // round block
  const inC = ch.combat.inCombat;
  h += '<div class="rblock"><div class="round-medal">' + (inC ? 'ROUND <b>' + ch.combat.round + '</b>' : 'OUT OF COMBAT') + '</div>' +
    (() => { const tn = window.Turns35 && App.ch && window.Turns35.state(App.ch), turns = tn && tn.local && tn.started; return '<button type="button" class="next" data-a="next" title="' + (turns ? 'Next turn in the turn order (N)' : 'Next round (N)') + '">' + icon('hourglass') + (turns ? 'Next Turn' : inC ? 'Next Round' : 'Start Encounter') + '</button>'; })() +
    '<div class="rbtns"><button type="button" data-a="end-enc"' + (inC ? '' : ' disabled') + '>End fight</button><button type="button" data-a="pass"' + (inC ? ' disabled' : '') + '>Time</button><button type="button" data-a="rest">Rest</button></div></div>';
  dock.innerHTML = h;
  requestAnimationFrame(() => {
    $$('.bar', dock).forEach((b) => {
      const f = $('.fill', b), g = $('.ghost', b), t = $('.tmp', b);
      if (f) f.style.width = Number(f.dataset.to) * 100 + '%';
      if (g) g.style.width = Number(g.dataset.to) * 100 + '%';
      if (t) { t.style.left = Number(t.dataset.left) * 100 + '%'; t.style.width = Number(t.dataset.to) * 100 + '%'; }
    });
    const old = $('.portrait .pimg.old', dock);
    if (old) { old.classList.add('out'); setTimeout(() => old.remove(), 600); }
  });
  if (swapped) UI.flash({ color: '' });
}

/* ---------- battle board: movable boxes ---------- */
function deltaCls(cur, perm) { return cur > perm ? 'up' : cur < perm ? 'down' : ''; }
UI.deltaCls = deltaCls;
const LY = UI.Layout;
LY.register('vitals', { title: 'Vitals', icon: 'muscle-up', col: 1, order: 10, always: true,
  head: () => '<button type="button" class="mini-btn" data-a="tab" data-tab="sheet">Edit</button>',
  render: (ch, V) => {
    const abil = ch.stats.filter((s) => (s.tags || []).includes('ability'));
    const pinned = ch.stats.filter((s) => s.pin && !(s.tags || []).includes('ability'));
    let c1 = '';
    if (!abil.length && !pinned.length) c1 += '<p class="empty">No stats yet. <b>Import a PDF</b> or add a <b>starter kit</b> to get going.</p><div class="chips"><button type="button" class="btn sm" data-a="kits">Starter kits</button><button type="button" class="btn sm" data-a="tab" data-tab="import">Import a sheet</button></div>';
    if (abil.length) {
      c1 += '<div class="abil-row">';
      for (const s of abil) { const sv = V.stats[s.id]; c1 += '<div class="abil ' + deltaCls(sv.value, sv.perm) + '" data-tip="stat:' + esc(s.id) + '"><div class="k">' + esc(s.abbr || s.name.slice(0, 3).toUpperCase()) + '</div><div class="v">' + nfmt(sv.value) + '</div>' + (sv.mod != null ? '<div class="m">' + fmtMod(sv.mod) + '</div>' : '') + '</div>'; }
      c1 += '</div>';
    }
    if (pinned.length) {
      c1 += '<div class="tiles">';
      for (const s of pinned) { const sv = V.stats[s.id]; const d = sv.value - sv.perm; c1 += '<div class="tile ' + deltaCls(sv.value, sv.perm) + '" data-tip="stat:' + esc(s.id) + '"><span class="k">' + esc(s.abbr || s.name) + '</span><span class="v">' + fmtStat(s, sv.value) + '</span>' + (d ? '<span class="d">' + (d > 0 ? '+' : '−') + nfmt(Math.abs(d)) + '</span>' : '') + '</div>'; }
      c1 += '</div>';
    }
    const imm = (ch.immune || []);
    if (imm.length) c1 += '<div class="chips" style="margin-top:8px"><span class="hint">Immune:</span>' + imm.map((t) => '<span class="chip">' + esc(t) + '</span>').join('') + '</div>';
    return c1;
  } });
LY.register('problems', { title: 'Formula problems', icon: 'cancel', col: 1, order: 15, show: (ch, V) => V.errors.length > 0,
  render: (ch, V) => V.errors.slice(0, 6).map((e) => '<p class="empty" style="padding:2px 0;color:var(--warn)">' + esc(e) + '</p>').join('') });
LY.register('attacks', { title: 'Attacks', icon: 'crossed-swords', col: 2, order: 10, sub: () => 'roll these at the table', always: true,
  head: () => '<button type="button" class="mini-btn" data-a="new-a" aria-label="New attack">' + glyph('plus') + '</button>',
  render: (ch, V) => {
    let c2 = '';
    if (!ch.attacks.length) c2 += '<p class="empty">No attacks yet. Add a weapon or spell attack and every active buff will fold its bonuses and extra dice in automatically.</p>';
    for (const a of ch.attacks) {
      const av = V.attacks[a.id];
      const base = V.ctx.layers.perm.attack(a);
      c2 += '<div class="atk"><div class="ico" data-a="roll" data-id="' + esc(a.id) + '" role="button" tabindex="0" style="cursor:pointer">' + icon(a.icon || 'broadsword') + '</div>' +
        '<div class="nm">' + esc(a.name) + (a.crit ? '<small>crit ' + esc(a.crit) + '</small>' : '') + (a.reach ? '<small>reach ' + esc(a.reach) + '</small>' : '') + '<span style="flex:1"></span><button type="button" class="mini-btn" data-a="edit-a" data-id="' + esc(a.id) + '">' + glyph('edit') + '</button></div>' +
        '<div class="hits" data-tip="hit:' + esc(a.id) + '">' + av.hits.map((x, i) => '<span class="hit ' + deltaCls(x, base.hits[i] ?? x) + '">' + fmtMod(x) + '</span>').join('') + '</div>' +
        '<div class="dmg" data-tip="dmg:' + esc(a.id) + '"><b>' + esc(av.text) + '</b> <small>avg ' + nfmt(av.avg) + ' · ' + nfmt(av.min) + '–' + nfmt(av.max) + '</small>' +
        (av.dice.some((d) => d.fid) ? '<div>' + av.dice.filter((d) => d.fid).map((d) => '<span class="src">+' + d.n + 'd' + d.s + ' ' + esc(d.type || '') + ' · ' + esc(d.src) + '</span>').join('') + '</div>' : '') + '</div></div>';
    }
    return c2;
  } });
LY.register('options', { title: 'Combat options', icon: 'upgrade', col: 2, order: 20, show: (ch) => ch.features.some((f) => f.param && E.isOn(f)),
  render: (ch, V) => ch.features.filter((f) => f.param && E.isOn(f)).map((f) => {
    const lo = Math.floor(E.evalIn(V, f.param.min || 0)), hiRaw = E.blank(f.param.max) ? 20 : Math.floor(E.evalIn(V, f.param.max)), hi = Math.max(lo, hiRaw);
    return '<div class="param-row"><b>' + esc(f.name) + ' <small style="color:var(--ink3)">' + esc(f.param.label || '') + '</small></b><input type="range" min="' + lo + '" max="' + hi + '" step="' + (Number(f.param.step) || 1) + '" value="' + Number(f.n) + '" data-param="' + esc(f.id) + '" aria-label="' + esc(f.param.label || f.name) + '"><output>' + Number(f.n) + '</output></div>';
  }).join('') });
LY.register('summons', { title: 'Summons & forms', icon: 'two-shadows', col: 2, order: 30, show: (ch) => ch.combat.minions.length > 0,
  render: (ch) => '<div class="minions">' + ch.combat.minions.map((m) => {
    const pct = Math.max(0, m.hp / Math.max(1, m.max));
    return '<div class="minion" data-minion="' + esc(m.id) + '"><b>' + esc(m.name) + '</b><span class="acts"><button type="button" class="mini-btn" data-a="m-dmg" data-id="' + esc(m.id) + '">' + glyph('minus') + '</button><button type="button" class="mini-btn" data-a="m-heal" data-id="' + esc(m.id) + '">' + glyph('plus') + '</button><button type="button" class="mini-btn danger" data-a="m-x" data-id="' + esc(m.id) + '" aria-label="Dismiss">' + glyph('x') + '</button></span>' +
      '<div class="bar" style="height:12px;cursor:default"><i class="fill" style="width:' + pct * 100 + '%"></i><span class="txt" style="font-size:11px">' + nfmt(m.hp) + ' / ' + nfmt(m.max) + (m.overflow ? ' · overflow to you' : '') + '</span></div></div>';
  }).join('') + '</div>' });
LY.register('effects', { title: 'Active effects', icon: 'magic-swirl', col: 3, order: 10, always: true,
  sub: (ch) => { const n = ch.features.filter((f) => f.on && f.mode === 'toggle' && f.kind !== 'condition').length; return n ? n + ' on' : ''; },
  render: (ch) => {
    const act = ch.features.filter((f) => f.on && f.mode === 'toggle' && f.kind !== 'condition');
    const cds = ch.features.filter((f) => f.cdLeft > 0);
    let c3 = '';
    if (!act.length && !cds.length) c3 += '<p class="empty">Nothing active. Click an ability on your hotbar to turn it on.</p>';
    for (const f of act.sort((a, b) => (typeof a.left === 'number' ? a.left : 1e9) - (typeof b.left === 'number' ? b.left : 1e9))) {
      c3 += '<div class="efx' + (f.warned ? ' warn' : '') + '" data-tip="feat:' + esc(f.id) + '"><span class="eico"' + (safeColor(f.color) ? ' style="border-color:' + f.color + ';color:' + f.color + '"' : '') + '>' + icon(f.icon) + '</span><span class="et"><b>' + esc(f.name) + '</b><small>' + esc(f.warned ? 'ends next round' : E.fmtRoundsLong(f.left === 'enc' ? 'enc' : f.left)) + '</small></span><span class="left">' + esc(E.fmtRounds(f.left === 'enc' ? 'enc' : f.left)) + '</span><button type="button" class="mini-btn" data-a="end" data-id="' + esc(f.id) + '">End</button></div>';
    }
    if (cds.length) {
      c3 += '<div class="sec-title" style="margin-top:12px">Cooling down<span class="grow"></span></div>';
      for (const f of cds) c3 += '<div class="efx" data-tip="feat:' + esc(f.id) + '"><span class="eico" style="opacity:.6">' + icon(f.icon) + '</span><span class="et"><b>' + esc(f.name) + '</b><small>ready in ' + f.cdLeft + (f.cdLeft === 1 ? ' round' : ' rounds') + '</small></span><span class="left">' + f.cdLeft + '</span></div>';
    }
    return c3;
  } });
LY.register('conditions', { title: 'Conditions', icon: 'knockout', col: 3, order: 20, show: (ch) => ch.features.some((f) => f.kind === 'condition'),
  sub: (ch) => { const n = ch.features.filter((f) => f.kind === 'condition' && f.on).length; return n ? n + ' on you' : ''; },
  head: () => '<button type="button" class="mini-btn" data-a="immune" title="Things you are immune to">Immunities</button>',
  render: (ch) => {
    const all = ch.features.filter((f) => f.kind === 'condition');
    const on = all.filter((f) => f.on);
    const chip = (f) => '<button type="button" class="chip' + (f.on ? ' on' : '') + '" data-a="cond" data-id="' + esc(f.id) + '" data-tip="feat:' + esc(f.id) + '">' + icon(f.icon) + esc(f.name) + (f.on && typeof f.left === 'number' ? ' · ' + f.left : '') + (f.on && f.src && f.src.from ? ' <small>(' + esc(f.src.from) + ')</small>' : '') + '</button>';
    let h = on.length ? '<div class="chips">' + on.map(chip).join('') + '</div>' : '<p class="empty" style="padding:0 0 6px">Nothing on you. Nice.</p>';
    const showAll = (ch.ui || {}).condAll;
    h += '<div class="chips" style="margin-top:6px"><button type="button" class="mini-btn" data-a="cond-all">' + (showAll ? 'Hide the list' : glyph('plus') + ' Apply a condition') + '</button></div>';
    if (showAll) h += '<div class="chips" style="margin-top:8px">' + all.filter((f) => !f.on).map(chip).join('') + '</div>';
    return h;
  } });
LY.register('log', { title: 'Combat log', icon: 'scroll-unfurled', col: 3, order: 40, always: true,
  head: () => '<button type="button" class="mini-btn" data-a="undo"' + (App.canUndo() ? '' : ' disabled') + '>' + glyph('undo') + ' Undo</button>',
  render: (ch) => '<div class="log">' + (ch.log.length ? ch.log.slice(0, 80).map((l) => '<div><span class="r">' + (l.r ? 'R' + l.r : '—') + '</span><span class="' + esc(l.kind) + '">' + esc(l.text) + '</span></div>').join('') : '<p class="empty">Everything you do shows up here.</p>') + '</div>' });
LY.register('board35', { title: 'Board', icon: 'table', col: 3, order: 70, sub: () => 'laid out · still carried', show: (ch) => !!(ch.d35 && window.Body35 && (ch.d35.gear.items || []).some((x) => (x.board && !x.equipped) || ((x.use || x.charges) && !x.dropped && !x.stored))), render: (ch) => window.Body35.boardInner(ch) });
UI.battleHtml = (ch, V) => battle(ch, V);
function battle(ch, V) {
  for (const b of ch.bars) {
    const id = 'bar:' + b.id;
    if (!LY.panels[id]) LY.register(id, { title: (c) => ((c.bars.find((x) => x.id === b.id) || {}).name || 'Bar'), icon: b.id === 'items' ? 'swap-bag' : 'stack', col: 2, order: 60,
      show: (c) => c.bars.some((x) => x.id === b.id),
      head: () => '<button type="button" class="mini-btn" data-a="bar-menu" data-id="' + esc(b.id) + '" aria-label="Bar options">' + glyph('edit') + '</button>',
      render: (c, VV) => window.HB.barHtml(c, VV, b.id) });
  }
  return LY.render(ch, V);
}

/* ---------- tooltips ---------- */
const TT = {};
TT.feat = (ch, V, id) => {
  const f = ch.features.find((x) => x.id === id); if (!f) return '';
  const fv = V.feats[f.id];
  const bits = [];
  bits.push({ passive: 'Passive', toggle: 'Toggle', action: 'Use' }[f.mode] || f.mode);
  const at = ch.actionTypes.find((a) => a.id === f.action); if (at) bits.push(at.name);
  for (const c of fv.costs) if (c.amt) bits.push(c.amt + ' ' + c.name);
  if (fv.usesMax !== null) bits.push(fv.usesLeft + '/' + fv.usesMax + ' ' + perLabel(ch, f.uses.per).replace('/', 'per '));
  const d = E.durRounds(V, f); if (d) bits.push(d === 'enc' ? 'encounter' : E.fmtRoundsLong(d));
  const cd = E.cdRounds(V, f); if (cd) bits.push('cooldown ' + cd + (f.cd.after === 'end' ? ' after it ends' : ''));
  let h = '<h4>' + icon(f.icon) + esc(f.name) + '</h4><div class="sub">' + esc(bits.join(' · ')) + '</div>';
  if (f.on && f.mode === 'toggle') h += '<div class="row"><span>Active</span><b>' + esc(E.fmtRoundsLong(f.left)) + '</b></div>';
  else if (!fv.ok && f.mode !== 'passive') h += '<div class="warn">' + esc(fv.why) + '</div>';
  if (f.desc) h += '<p>' + esc(f.desc.length > 520 ? f.desc.slice(0, 520) + '…' : f.desc).replace(/\n/g, '<br>') + '</p>';
  if (f.mods.length) h += '<hr><div class="mods">' + f.mods.slice(0, 14).map((m) => '<div>' + esc(E.modText(ch, m)) + '</div>').join('') + (f.mods.length > 14 ? '<div>…</div>' : '') + '</div>';
  if (f.trig.length) h += '<hr>' + f.trig.map((t) => '<div>' + esc(UI.trigText(ch, t)) + '</div>').join('');
  const req = (f.requires || []).map((rid) => (ch.features.find((x) => x.id === rid) || {}).name).filter(Boolean);
  if (req.length) h += '<div class="sub" style="margin-top:6px">Requires ' + esc(req.join(', ')) + '</div>';
  if (f.group) { const g = ch.groups.find((x) => x.id === f.group); if (g) h += '<div class="sub">Group: ' + esc(g.name) + ' (max ' + (V.groups[g.id] ? V.groups[g.id].max : '?') + ')</div>'; }
  const alt = (f.actions || []).map((a) => (ch.actionTypes.find((x) => x.id === a) || {}).name).filter(Boolean);
  if (alt.length) h += '<div class="sub">Can also be used as: ' + esc(alt.join(', ')) + '</div>';
  const also = (f.alsoUses || []).map((a) => (ch.actionTypes.find((x) => x.id === a) || {}).name).filter(Boolean);
  if (also.length) h += '<div class="sub">Also uses up: ' + esc(also.join(', ')) + '</div>';
  if (f.src && (f.src.from || f.src.dc)) h += '<div class="sub">From ' + esc(f.src.from || 'unknown') + (f.src.dc ? ' · DC ' + esc(f.src.dc) : '') + '</div>';
  if (f.saveEnds && f.saveEnds.stat) { const st = ch.stats.find((x) => x.id === f.saveEnds.stat); h += '<div class="sub">Save to end: ' + esc(st ? st.name : f.saveEnds.stat) + (f.saveEnds.dc ? ' DC ' + esc(f.saveEnds.dc) : '') + ' each round</div>'; }
  if (f.ladder) { const nx = ch.features.find((x) => x.id === f.ladder); if (nx) h += '<div class="sub">Gets worse: ' + esc(nx.name) + '</div>'; }
  const tags = E.featTags(ch, f);
  if (tags.length) h += '<div class="tagline">' + tags.slice(0, 12).map((t) => '<span>#' + esc(t) + '</span>').join('') + '</div>';
  return h;
};
UI.trigText = (ch, t) => {
  const pool = ch.pools.find((p) => p.id === t.pool) || E.healthPool(ch) || { name: 'HP' };
  const ff = ch.features.find((x) => x.id === t.feat);
  const when = { roundStart: 'Start of each round', roundEnd: 'End of each round', activate: 'When it turns on', end: 'When it ends', use: 'When used', encStart: 'When a fight starts', encEnd: 'When a fight ends', refresh: 'On ' + refreshName(ch, t.ref || ''), zero: 'When ' + pool.name + ' hits 0' }[t.on] || t.on;
  const amt = String(t.amt || '');
  const what = { heal: 'heal ' + amt + ' ' + pool.name, restore: 'restore ' + amt + ' ' + pool.name, damage: 'take ' + amt + ' damage', spend: 'spend ' + amt + ' ' + pool.name, set: 'set ' + pool.name + ' to ' + amt, temp: 'gain ' + amt + ' temporary ' + pool.name, activate: 'turn on ' + (ff ? ff.name : '?'), deactivate: 'turn off ' + (ff ? ff.name : '?'), msg: 'remind: ' + (t.text || '') }[t.fx] || t.fx;
  return when + ': ' + what;
};
function partsRows(ch, parts) {
  return parts.map((p) => {
    const bt = p.bt && p.bt !== 'untyped' ? ' ' + ((ch.bonusTypes.find((b) => b.id === p.bt) || {}).name || p.bt).toLowerCase() : '';
    const op = { set: 'set to ', max: 'at least ', min: 'at most ', mul: '×' }[p.op];
    const val = op ? op + E.fmtNum(p.v) : E.signed(p.v) + bt;
    return '<div class="row' + (p.applied ? '' : p.sit ? ' t' : ' x') + '"><span>' + esc(p.src) + (p.sit ? ' (situational' + (p.note ? ': ' + esc(p.note) : '') + ')' : p.note ? ' (' + esc(p.note) + ')' : '') + (!p.applied && p.why && !p.sit ? ' · ' + esc(p.why) : '') + '</span><b>' + esc(val) + '</b></div>';
  }).join('');
}
TT.stat = (ch, V, id) => {
  const s = ch.stats.find((x) => x.id === id); if (!s) return '';
  const sv = V.stats[s.id];
  let h = '<h4>' + esc(s.name) + '</h4><div class="sub">@' + esc(s.id) + (s.tags && s.tags.length ? ' · ' + esc(s.tags.join(', ')) : '') + '</div>';
  h += '<div class="row"><span>Base</span><b>' + E.fmtNum(Number(s.base) || 0) + '</b></div>';
  if (!E.blank(s.formula)) h += '<div class="row"><span>' + esc(s.formula) + '</span><b>' + E.signed(sv.raw - (Number(s.base) || 0)) + '</b></div>';
  h += partsRows(ch, sv.parts);
  h += '<hr><div class="row"><span>Total</span><b>' + E.fmtNum(sv.value) + (sv.mod != null ? ' (' + fmtMod(sv.mod) + ')' : '') + '</b></div>';
  if (sv.value !== sv.perm) h += '<div class="row"><span>Without temporary effects</span><b>' + E.fmtNum(sv.perm) + '</b></div>';
  if (s.desc) h += '<p>' + esc(s.desc) + '</p>';
  return h;
};
TT.pool = (ch, V, id) => {
  const p = ch.pools.find((x) => x.id === id); if (!p) return '';
  const pv = V.pools[p.id];
  let h = '<h4>' + esc(p.name) + '</h4><div class="sub">@' + esc(p.id) + ' · max = ' + esc(String(p.max)) + '</div><div class="row"><span>Current</span><b>' + nfmt(pv.cur) + ' / ' + nfmt(pv.max) + '</b></div>';
  if (pv.temp) h += '<div class="row"><span>Temporary</span><b>' + nfmt(pv.temp) + '</b></div>';
  h += partsRows(ch, pv.parts);
  const ref = Object.entries(p.refresh || {}).filter(([, v]) => !E.blank(v));
  if (ref.length) h += '<hr>' + ref.map(([k, v]) => '<div class="row"><span>' + esc(refreshName(ch, k)) + '</span><b>' + (v === 'full' ? 'refill' : '+' + esc(v)) + '</b></div>').join('');
  if(p.progression?.fightingSpiritTables){
    const b=p.progression.fightingSpiritTables.find(x=>p.progression.level>=x.min&&p.progression.level<=x.max);
    const r=b?.rows.filter(x=>x.fs<=pv.cur).at(-1);
    if(r) h+='<hr><div class="row"><span>Completed threshold</span><b>'+r.fs+' FS</b></div>'+[['Strength',r.str],['Sword damage',r.damage],['Attack',r.attack],['Dodge AC',r.ac],['All saves',r.saves],['DR/—',r.dr]].map(([label,value])=>'<div class="row"><span>'+esc(label)+'</span><b>'+esc(typeof value==='number'&&label!=='DR/—'?(value?'+'+value:'—'):String(value))+'</b></div>').join('');
    h+='<p>Click for the complete Fighting Spirit table. '+(p.progression.permanent?'Permanently 100 FS.':'Not spent; gained through qualifying combat events.')+'</p>';
  }else h += '<p style="opacity:.7">Click to spend, restore or set.</p>';
  return h;
};
TT.hit = (ch, V, id) => { const a = ch.attacks.find((x) => x.id === id); if (!a) return ''; const av = V.attacks[a.id]; return '<h4>' + esc(a.name) + ' to-hit</h4><div class="row"><span>' + esc(a.hit || '0') + (a.stat ? ' + @' + esc(a.stat) : '') + '</span><b></b></div>' + partsRows(ch, av.hitParts) + '<hr><div class="row"><span>Roll</span><b>d20 ' + esc(fmtMod(av.hits[0])) + '</b></div>' + (av.hits.length > 1 ? '<div class="row"><span>Each extra attack</span><b>−' + esc(String(a.iter || 0)) + '</b></div>' : ''); };
TT.dmg = (ch, V, id) => {
  const a = ch.attacks.find((x) => x.id === id); if (!a) return ''; const av = V.attacks[a.id];
  return '<h4>' + esc(a.name) + ' damage</h4>' + av.dice.map((d) => '<div class="row"><span>' + esc(d.src) + '</span><b>' + d.n + 'd' + d.s + (d.type ? ' ' + esc(d.type) : '') + '</b></div>').join('') + '<div class="row"><span>Flat (' + esc(a.flat || '0') + ')</span><b>' + E.signed(av.flat - av.flatParts.filter((p) => p.applied).reduce((s, p) => s + (p.op === 'add' ? p.v : 0), 0)) + '</b></div>' + partsRows(ch, av.flatParts) + '<hr><div class="row"><span>Average</span><b>' + nfmt(av.avg) + '</b></div>' + (a.crit ? '<div class="row"><span>Critical</span><b>' + esc(a.crit) + '</b></div>' : '');
};
TT.atk = (ch, V, id) => { const a = ch.attacks.find((x) => x.id === id); if (!a) return ''; const av = V.attacks[a.id]; return '<h4>' + icon(a.icon || 'broadsword') + esc(a.name) + '</h4><div class="row"><span>To-hit</span><b>' + av.hits.map(fmtMod).join(' / ') + '</b></div><div class="row"><span>Damage</span><b>' + esc(av.text) + '</b></div><div class="row"><span>Average</span><b>' + nfmt(av.avg) + '</b></div>' + (a.note ? '<p>' + esc(a.note) + '</p>' : '') + '<p style="opacity:.7">Click for a roll card.</p>'; };
TT.act = (ch, V, id) => { const a = ch.actionTypes.find((x) => x.id === id); if (!a) return ''; const av = V.actions[a.id]; const also = (a.uses || []).map((u) => (ch.actionTypes.find((x) => x.id === u) || {}).name).filter(Boolean); return '<h4>' + esc(a.name) + ' action</h4><div class="row"><span>Used this round</span><b>' + av.used + ' / ' + (av.max === Infinity ? '∞' : av.max) + '</b></div>' + (also.length ? '<div class="sub">Also uses: ' + esc(also.join(', ')) + '</div>' : '') + '<p style="opacity:.7">Abilities spend these automatically. Click to mark one by hand.</p>'; };
TT.portrait = (ch) => { const p = E.activePortrait(ch); return '<h4>' + esc(ch.name) + '</h4>' + (p.fid ? '<div class="sub">Showing the ' + esc(p.name) + ' portrait</div>' : '') + '<p>Click to change the portrait. Each form or ability can carry its own picture: set it in that ability\'s editor and it swaps in while active.</p>'; };
TT.text = (ch, V, id) => { const i = id.indexOf('\n'); return i < 0 ? esc(id) : '<h4>' + esc(id.slice(0, i)) + '</h4><div class="sub" style="white-space:pre-wrap">' + esc(id.slice(i + 1)) + '</div>'; };
UI.TT = TT;
const tip = $('#tip');
let tipTarget = null;
function showTip(el, e) {
  const spec = el.dataset.tip; const i = spec.indexOf(':');
  const kind = i < 0 ? spec : spec.slice(0, i), id = i < 0 ? '' : spec.slice(i + 1);
  const fn = TT[kind]; if (!fn || !App.ch) return;
  const html = fn(App.ch, App.V, id);
  if (!html) return hideTip();
  tip.innerHTML = html; tip.hidden = false;
  placeTip(el);
}
function placeTip(el) {
  const r = el.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
  let x = r.left + r.width / 2 - tw / 2, y = r.top - th - 10;
  if (y < 8) y = r.bottom + 10;
  x = Math.max(8, Math.min(window.innerWidth - tw - 8, x));
  y = Math.max(8, Math.min(window.innerHeight - th - 8, y));
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
}
let pinTimer = null, pinnedEl = null;
function hideTip() { tip.hidden = true; tipTarget = null; clearTimeout(pinTimer); }
UI.hideTip = hideTip;
const pinDelay = () => { const v = App.settings && App.settings.pinDelay; return v === 0 || v === '0' ? 0 : Number(v) || 1000; };
function startPin(el) {
  clearTimeout(pinTimer); const ms = pinDelay(); if (!ms || tip.hidden) return;
  const bar = document.createElement('div'); bar.className = 'tip-pin'; bar.innerHTML = '<i style="animation-duration:' + ms + 'ms"></i>'; tip.appendChild(bar);
  pinTimer = setTimeout(() => { if (tipTarget === el && !tip.hidden) { UI.pinCard(tip.innerHTML, tip.style.left, tip.style.top); pinnedEl = el; tip.hidden = true; } }, ms);
}
UI.pinCard = (html, left, top) => {
  let box = document.getElementById('pins'); if (!box) { box = document.createElement('div'); box.id = 'pins'; document.body.appendChild(box); }
  const card = document.createElement('div'); card.className = 'tip pin-card'; card.setAttribute('role', 'note');
  card.innerHTML = html + '<div class="pin-hint">Pinned · drag to move · right-click to dismiss</div>';
  const bar = card.querySelector('.tip-pin'); if (bar) bar.remove();
  card.style.left = left; card.style.top = top; box.appendChild(card);
  window.Sfx && window.Sfx.play && window.Sfx.play('tick');
  return card;
};
UI.clearPins = () => { const box = document.getElementById('pins'); if (box) box.innerHTML = ''; };
document.addEventListener('contextmenu', (e) => { const c = e.target.closest && e.target.closest('.pin-card'); if (c) { e.preventDefault(); c.remove(); } });
document.addEventListener('pointerdown', (e) => {
  const c = e.target.closest && e.target.closest('.pin-card'); if (!c || e.button !== 0) return;
  const r = c.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; c.classList.add('dragging'); c.parentNode.appendChild(c);
  const mv = (ev) => { c.style.left = Math.max(0, Math.min(innerWidth - 40, ev.clientX - dx)) + 'px'; c.style.top = Math.max(0, Math.min(innerHeight - 30, ev.clientY - dy)) + 'px'; };
  const up = () => { c.classList.remove('dragging'); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
});
document.addEventListener('mouseover', (e) => {
  if (e.target.closest && e.target.closest('.pin-card')) return;
  const el = e.target.closest ? e.target.closest('[data-tip]') : null;
  if (el === tipTarget) return;
  if (el && el === pinnedEl) return; // already pinned: don't show it again until the pointer leaves
  pinnedEl = null;
  tipTarget = el;
  if (el) { showTip(el, e); startPin(el); } else hideTip();
});
document.addEventListener('scroll', hideTip, true);
document.addEventListener('focusin', (e) => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) { tipTarget = el; showTip(el); } });
document.addEventListener('focusout', hideTip);

/* ---------- popovers ---------- */
const pop = $('#pop');
let popAnchor = null;
const placePop = () => {
  if (pop.hidden) return;
  const anchor = popAnchor && popAnchor.isConnected ? popAnchor : null;
  const r = anchor ? anchor.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, bottom: innerHeight / 2 };
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  let x = r.left + r.width / 2 - pw / 2, y = r.top - ph - 10;
  if (y < 8) y = r.bottom + 10;
  pop.style.left = Math.max(8, Math.min(innerWidth - pw - 8, x)) + 'px';
  pop.style.top = Math.max(8, Math.min(innerHeight - ph - 8, y)) + 'px';
};
UI.placePop = placePop;
if (window.ResizeObserver) new ResizeObserver(() => placePop()).observe(pop);
UI.pop = (html, anchor, onMount) => {
  hideTip(); pop.onclick = null;
  pop.innerHTML = html; pop.hidden = false; popAnchor = anchor;
  placePop();
  if (onMount) onMount(pop);
  const first = pop.querySelector('input,button'); if (first) setTimeout(() => first.focus(), 20);
  return pop;
};
UI.closePop = () => { pop.hidden = true; pop.innerHTML = ''; popAnchor = null; };
document.addEventListener('pointerdown', (e) => { if (!pop.hidden && !pop.contains(e.target) && !(popAnchor && popAnchor.contains(e.target))) UI.closePop(); });

/* ---------- modals ---------- */
const mroot = $('#modalRoot');
UI.modal = ({ title, icon: ic, body, footer, cls, onMount, onClose }) => {
  hideTip(); UI.closePop();
  mroot.innerHTML = '<div class="modal ' + (cls || '') + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><header>' + (ic ? icon(ic) : '') + '<h3>' + esc(title) + '</h3><button type="button" class="x-btn" data-close aria-label="Close">' + glyph('x') + '</button></header><div class="body">' + body + '</div>' + (footer ? '<footer>' + footer + '</footer>' : '') + '</div>';
  mroot.classList.add('open');
  UI._onClose = onClose || null;
  const m = mroot.querySelector('.modal');
  if (onMount) onMount(m);
  return m;
};
UI.closeModal = () => { mroot.classList.remove('open'); mroot.innerHTML = ''; const f = UI._onClose; UI._onClose = null; if (f) f(); };
mroot.addEventListener('pointerdown', (e) => { if (e.target === mroot) UI.closeModal(); });
mroot.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) UI.closeModal(); });
UI.confirm = (title, text, yes, danger) => new Promise((res) => {
  UI.modal({ title, cls: 'narrow', body: '<p style="margin:0;color:var(--ink2)">' + esc(text) + '</p>', footer: '<button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn ' + (danger ? 'danger' : 'primary') + '" id="cfYes">' + esc(yes || 'OK') + '</button>', onMount: (m) => { m.querySelector('#cfYes').onclick = () => { UI._onClose = null; UI.closeModal(); res(true); }; }, onClose: () => res(false) });
});

UI.prompt = (title, text, value, opts = {}) => new Promise((res) => {
  let done = false; const finish = (v) => { if (done) return; done = true; res(v); };
  UI.modal({ title, cls: 'narrow', body: (text ? '<p style="margin:0 0 8px;color:var(--ink2)">' + esc(text) + '</p>' : '') + (opts.long ? '<textarea class="in" id="prV" rows="4">' + esc(value == null ? '' : value) + '</textarea>' : '<input class="in" id="prV" value="' + esc(value == null ? '' : value) + '"' + (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : '') + '>'),
    footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="prOk">' + esc(opts.ok || 'OK') + '</button>',
    onClose: () => finish(null),
    onMount: (m) => { const i = m.querySelector('#prV'); setTimeout(() => { i.focus(); if (i.select) i.select(); }, 30); const go = () => { const v = i.value; UI._onClose = null; UI.closeModal(); finish(v); }; m.querySelector('#prOk').onclick = go; if (!opts.long) i.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }); } });
});

/* ---------- toasts, banner, floats, flash ---------- */
UI.toast = (t) => {
  const box = $('#toasts');
  if (t.big && t.kind === 'round') return UI.banner(t.text, t.sub);
  const el = document.createElement('div');
  el.className = 'toast ' + (t.kind || '');
  const life = t.kind === 'bad' || t.kind === 'warn' ? 4.2 : 3;
  el.style.setProperty('--life', life + 's');
  if (safeColor(t.color) && (t.kind === 'buff' || t.kind === 'use')) el.style.setProperty('--tc', t.color);
  el.innerHTML = (t.icon ? icon(t.icon) : '') + '<div><b>' + esc(t.text) + '</b>' + (t.sub ? '<small>' + esc(t.sub) + '</small>' : '') +
    (t.actions && t.actions.length ? '<div class="t-acts">' + t.actions.map((a, i) => '<button type="button" class="mini-btn" data-ti="' + i + '">' + esc(a.label) + '</button>').join('') + '</div>' : '') + '</div>';
  if (t.sticky) { el.classList.add('sticky'); el.style.removeProperty('--life'); }
  if (t.actions) el.addEventListener('click', (e) => { const b = e.target.closest('[data-ti]'); if (!b) return; el.remove(); try { const a = t.actions[+b.dataset.ti]; (a.go || a.fn).call(a); } catch (err) { console.error(err); } });
  box.prepend(el);
  while (box.children.length > 4) { const last = [...box.children].reverse().find((x) => !x.classList.contains('sticky')) || box.lastChild; last.remove(); }
  if (!t.sticky) setTimeout(() => el.remove(), (life + 0.5) * 1000);
  if (t.big) UI.banner(t.text, t.sub);
  return el;
};
UI.banner = (text, sub) => {
  const b = $('#banner');
  b.innerHTML = '<b>' + esc(text) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '');
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
};
UI.float = (ev) => {
  const target = ev.minion ? $('[data-minion="' + CSS.escape(ev.minion) + '"]') : $('#dock [data-pool="' + CSS.escape(ev.pool || '') + '"]');
  if (!target) return;
  const r = target.getBoundingClientRect(), ar = $('#app').getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'float ' + (ev.kind || '');
  el.textContent = ev.text;
  el.style.left = (r.left - ar.left + r.width / 2 + (Math.random() * 40 - 20)) + 'px';
  el.style.top = (r.top - ar.top - 6) + 'px';
  $('#app').appendChild(el);
  setTimeout(() => el.remove(), 1400);
  if (ev.kind === 'loss' && App.settings.motion !== false) { const d = $('#dock'); d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake'); }
};
UI.flash = (ev) => {
  const p = $('#portrait'); if (!p) return;
  p.style.setProperty('--aura', safeColor(ev.color) || 'var(--gold2)');
  p.classList.remove('flash'); void p.offsetWidth; p.classList.add('flash');
  FX.burst(safeColor(ev.color) || null);
};

/* ---------- ambient particles ---------- */
const FX = (UI.FX = (() => {
  const cv = $('#fx'); const cx = cv.getContext('2d');
  let mode = '', parts = [], raf = 0, bursts = [];
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function size() { cv.width = cv.clientWidth * devicePixelRatio; cv.height = cv.clientHeight * devicePixelRatio; }
  function spawn(init) {
    const W = cv.width, H = cv.height, d = devicePixelRatio;
    if (mode === 'embers' || mode === 'hellfire') return { x: Math.random() * W, y: init ? Math.random() * H : H + 10, vx: (Math.random() - 0.5) * 0.3 * d, vy: -(0.3 + Math.random() * 0.8) * d, r: (0.8 + Math.random() * 1.8) * d, a: 0.4 + Math.random() * 0.6, c: mode === 'embers' ? [255, 140 + Math.random() * 60, 60] : [255, 60 + Math.random() * 50, 30], f: Math.random() * 6 };
    if (mode === 'snow') return { x: Math.random() * W, y: init ? Math.random() * H : -10, vx: (Math.random() - 0.5) * 0.4 * d, vy: (0.3 + Math.random() * 0.7) * d, r: (0.8 + Math.random() * 2.2) * d, a: 0.35 + Math.random() * 0.5, c: [230, 240, 255], f: Math.random() * 6 };
    if (mode === 'stars') return { x: Math.random() * W, y: Math.random() * H * 0.8, vx: 0, vy: 0, r: (0.6 + Math.random() * 1.4) * d, a: Math.random(), c: [220, 230, 255], f: Math.random() * 6, tw: true };
    return { x: Math.random() * W, y: init ? Math.random() * H : H + 5, vx: (Math.random() - 0.5) * 0.15 * d, vy: -(0.05 + Math.random() * 0.2) * d, r: (0.6 + Math.random() * 1.4) * d, a: 0.15 + Math.random() * 0.35, c: [255, 220, 160], f: Math.random() * 6 };
  }
  function loop(t) {
    raf = 0;
    if (document.hidden) { raf = requestAnimationFrame(loop); return; }
    cx.clearRect(0, 0, cv.width, cv.height);
    for (const p of parts) {
      p.x += p.vx + Math.sin(t / 1400 + p.f) * 0.15; p.y += p.vy;
      let a = p.a;
      if (p.tw) a = 0.25 + 0.75 * Math.abs(Math.sin(t / 900 + p.f));
      else if (mode === 'embers' || mode === 'hellfire') a *= 0.6 + 0.4 * Math.sin(t / 180 + p.f);
      if (p.y < -20 || p.y > cv.height + 20 || p.x < -20 || p.x > cv.width + 20) Object.assign(p, spawn(false));
      cx.beginPath(); cx.fillStyle = 'rgba(' + p.c[0] + ',' + p.c[1] + ',' + p.c[2] + ',' + Math.max(0, a) + ')';
      if (mode === 'embers' || mode === 'hellfire') { cx.shadowBlur = 8 * devicePixelRatio; cx.shadowColor = cx.fillStyle; } else cx.shadowBlur = 0;
      cx.arc(p.x, p.y, p.r, 0, Math.PI * 2); cx.fill();
    }
    cx.shadowBlur = 0;
    bursts = bursts.filter((b) => b.life > 0);
    for (const b of bursts) {
      b.life -= 1;
      for (const s of b.sp) { s.x += s.vx; s.y += s.vy; s.vy += 0.04 * devicePixelRatio; cx.beginPath(); cx.fillStyle = b.color.replace('A', String(Math.max(0, b.life / 60))); cx.arc(s.x, s.y, s.r, 0, Math.PI * 2); cx.fill(); }
    }
    if (parts.length || bursts.length) raf = requestAnimationFrame(loop);
  }
  function hexToRgbA(hex) { let h = hex.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h.slice(0, 6), 16); return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',A)'; }
  window.addEventListener('resize', size);
  return {
    set(m) { mode = reduce ? '' : m || ''; size(); const n = { embers: 46, hellfire: 40, snow: 70, stars: 36, dust: 26 }[mode] || 0; parts = []; for (let i = 0; i < n; i++) parts.push(spawn(true)); if (!raf && n) raf = requestAnimationFrame(loop); if (!n) cx.clearRect(0, 0, cv.width, cv.height); },
    burst(color) {
      if (reduce || (window.App && App.settings.motion === false)) return;
      const p = $('#portrait'); if (!p) return; const r = p.getBoundingClientRect(), ar = cv.getBoundingClientRect(), d = devicePixelRatio;
      const cxp = (r.left - ar.left + r.width / 2) * d, cyp = (r.top - ar.top + r.height / 2) * d;
      const sp = []; for (let i = 0; i < 34; i++) { const ang = Math.random() * Math.PI * 2, v = (1 + Math.random() * 3.2) * d; sp.push({ x: cxp, y: cyp, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 1.5 * d, r: (1 + Math.random() * 2) * d }); }
      bursts.push({ sp, life: 60, color: color ? hexToRgbA(color) : 'rgba(243,215,155,A)' });
      if (!raf) raf = requestAnimationFrame(loop);
    },
  };
})());
})();
