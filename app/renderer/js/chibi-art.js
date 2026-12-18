/* The gamemaster girl's art: a layered chibi (about 3 heads tall) built from swappable parts.
   Everything is drawn here in SVG so race, colours, hair, outfit, pose and expression can change freely. */
(function () {
'use strict';
const A = (window.ChibiArt = {});

/* ---------- colour helpers ---------- */
const hex = (c) => { c = String(c || '#888').replace('#', ''); if (c.length === 3) c = c.split('').map((x) => x + x).join(''); const n = parseInt(c, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return toHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); };
const shade = (c, t) => mix(c, '#1a0f24', t);
const tint = (c, t) => mix(c, '#ffffff', t);
A.shade = shade; A.tint = tint; A.mix = mix;

const OUT = '#2b1b33';
const W = 3;
const P = (d, fill, extra = '') => '<path d="' + d + '" fill="' + fill + '" stroke="' + OUT + '" stroke-width="' + W + '" stroke-linejoin="round" stroke-linecap="round"' + extra + '/>';
const F = (d, fill, extra = '') => '<path d="' + d + '" fill="' + fill + '"' + extra + '/>';
const L = (d, color, w, extra = '') => '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + extra + '/>';
const C = (x, y, r, fill, stroke) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"' + (stroke ? ' stroke="' + OUT + '" stroke-width="' + W + '"' : '') + '/>';
const E = (x, y, rx, ry, fill, extra = '') => '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + fill + '"' + extra + '/>';
// mirror a path drawn on the viewer's left onto the right (x -> 240 - x)
const mirror = (d) => {
  // flips absolute x to 240 - x and relative x to -x; arcs also flip their sweep
  const out = []; const re = /([MLHVCSQTAZmlhvcsqtaz])([^MLHVCSQTAZmlhvcsqtaz]*)/g; let m;
  const N = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
  while ((m = re.exec(d))) {
    const cmd = m[1], lo = cmd.toLowerCase(), rel = cmd === lo;
    const nums = (m[2].match(/-?\d*\.?\d+(?:e-?\d+)?/gi) || []).map(Number);
    const n = N[lo];
    if (!n) { out.push(cmd); continue; }
    for (let i = 0; i < nums.length; i++) {
      const k = i % n;
      if (lo === 'a') { if (k === 2) nums[i] = -nums[i]; else if (k === 4) nums[i] = nums[i] ? 0 : 1; else if (k === 5) nums[i] = rel ? -nums[i] : 240 - nums[i]; }
      else if (lo === 'h' || (lo !== 'v' && k % 2 === 0)) nums[i] = rel ? -nums[i] : 240 - nums[i];
    }
    out.push(cmd + nums.map((v, i) => (lo === 'a' || n === 1 ? (i ? ' ' : '') + v : (i % 2 ? ',' : (i ? ' ' : '')) + v)).join(''));
  }
  return out.join(' ');
};

/* ---------- presets ---------- */
A.RACES = {
  tiefling: { name: 'Tiefling', skin: '#a97fd4', ears: 'tiefling', horns: 'curl', tail: 'spade', skins: ['#a97fd4', '#d9606a', '#7d8fd8', '#e6a0c8', '#8c6a9e'] },
  elf: { name: 'Elf', skin: '#ffe2d2', ears: 'elf', horns: '', tail: '', skins: ['#ffe2d2', '#f3c9ae', '#d9a27e', '#9c6b4e', '#c3d4f0'] },
  dragonborn: { name: 'Dragonborn', skin: '#dba253', ears: 'fin', horns: 'swept', tail: 'dragon', scales: true, skins: ['#dba253', '#5fb7a8', '#d8584a', '#6d8fd6', '#c9c9d6', '#3f3f4a'] },
  human: { name: 'Human', skin: '#ffdcc6', ears: 'round', horns: '', tail: '', skins: ['#ffdcc6', '#f1c0a0', '#d69c74', '#a8704c', '#714a33'] },
};
A.HAIR = ['#2c3f88', '#2a2430', '#6b4228', '#f0cd6c', '#f59cc2', '#e9e8f3', '#c8443c', '#4ea16b', '#b49ae8', '#59c3e6'];
A.EYES = ['#f0a531', '#3d8be0', '#3fae5a', '#e0463d', '#9b59d9', '#f5c542', '#f06fa8', '#46c7c0'];
A.HAIRSTYLES = { long: 'Long and flowing', twintails: 'Twin tails', bob: 'Short bob', ponytail: 'High ponytail' };
A.OUTFITS = {
  bard: 'Bard (navy and gold)', mage: 'Mage robes', ninja: 'Ninja', knight: 'Knight armor',
  hoodie: 'Cozy hoodie', sundress: 'Sundress and cardigan', overalls: 'Overalls',
};
A.ACCESSORIES = { none: 'None', beret: 'Feathered beret', witch: 'Pointy mage hat', ribbon: 'Big ribbon', glasses: 'Round glasses', flower: 'Flower pin' };

A.defaults = () => ({ race: 'tiefling', skin: '#a97fd4', hair: '#2c3f88', hairStyle: 'long', eyes: '#f0a531', outfit: 'bard', accessory: 'none' });

/* ---------- parts ---------- */
function defs(id, look) {
  const e = look.eyes;
  return '<defs>' +
    '<linearGradient id="' + id + 'iris" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + shade(e, 0.55) + '"/><stop offset=".55" stop-color="' + e + '"/><stop offset="1" stop-color="' + tint(e, 0.55) + '"/></linearGradient>' +
    '<linearGradient id="' + id + 'hair" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + tint(look.hair, 0.12) + '"/><stop offset="1" stop-color="' + shade(look.hair, 0.18) + '"/></linearGradient>' +
    '<linearGradient id="' + id + 'steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3f5fb"/><stop offset=".5" stop-color="#b8c0d4"/><stop offset="1" stop-color="#8790a8"/></linearGradient>' +
    '</defs>';
}

// back hair sits behind the body and moves with the head
function hairBack(look, id) {
  const h = 'url(#' + id + 'hair)', s = look.hairStyle;
  if (s === 'bob') return P('M60,104 C52,44 188,44 180,104 C184,132 182,156 172,172 L158,160 L150,176 L120,168 L90,176 L82,160 L68,172 C58,156 56,132 60,104 Z', h);
  if (s === 'ponytail') return P('M62,100 C56,44 184,44 178,100 C180,124 176,140 168,150 L72,150 C64,140 60,124 62,100 Z', h) +
    P('M150,52 C196,40 214,92 204,150 C200,186 186,214 172,236 C176,206 178,176 168,150 C164,124 170,96 150,74 Z', h) + L('M182,86 C196,116 192,170 178,214', shade(look.hair, 0.3), 2.2, ' opacity=".55"');
  if (s === 'twintails') return P('M62,100 C56,44 184,44 178,100 C180,124 176,140 168,150 L72,150 C64,140 60,124 62,100 Z', h) +
    P('M64,72 C30,72 22,130 30,186 C34,222 46,250 58,268 C54,232 58,200 66,174 C74,144 76,104 80,84 Z', h) +
    P(mirror('M64,72 C30,72 22,130 30,186 C34,222 46,250 58,268 C54,232 58,200 66,174 C74,144 76,104 80,84 Z'), h) +
    L('M46,110 C38,150 40,200 52,240', shade(look.hair, 0.3), 2.2, ' opacity=".55"') + L(mirror('M46,110 C38,150 40,200 52,240'), shade(look.hair, 0.3), 2.2, ' opacity=".55"');
  // long (default)
  return P('M60,100 C50,38 190,38 180,100 C192,146 198,214 188,262 L174,250 L164,270 L150,254 L136,266 L120,250 L104,266 L90,254 L76,270 L66,250 L52,262 C42,214 48,146 60,100 Z', h) +
    L('M68,140 C62,180 64,220 72,248', shade(look.hair, 0.32), 2.2, ' opacity=".5"') + L(mirror('M68,140 C62,180 64,220 72,248'), shade(look.hair, 0.32), 2.2, ' opacity=".5"');
}

function ears(look, race) {
  const sk = look.skin, sh = shade(sk, 0.22);
  if (race.ears === 'tiefling') return P('M70,104 C56,98 44,88 36,78 C46,96 52,112 68,120 Z', sk) + F('M64,106 C54,100 48,94 44,88 C50,100 56,108 66,114 Z', sh) +
    P(mirror('M70,104 C56,98 44,88 36,78 C46,96 52,112 68,120 Z'), sk) + F(mirror('M64,106 C54,100 48,94 44,88 C50,100 56,108 66,114 Z'), sh);
  if (race.ears === 'elf') return P('M70,100 C58,90 44,72 34,56 C40,84 50,108 68,122 Z', sk) + F('M64,102 C56,92 48,82 42,72 C48,90 54,104 66,114 Z', sh) +
    P(mirror('M70,100 C58,90 44,72 34,56 C40,84 50,108 68,122 Z'), sk) + F(mirror('M64,102 C56,92 48,82 42,72 C48,90 54,104 66,114 Z'), sh);
  if (race.ears === 'fin') { const fin = shade(sk, 0.12); return P('M70,96 L44,80 L52,94 L38,96 L50,106 L40,114 L68,122 Z', fin) + P(mirror('M70,96 L44,80 L52,94 L38,96 L50,106 L40,114 L68,122 Z'), fin); }
  return P('M70,106 C60,104 58,120 68,124 Z', sk) + P(mirror('M70,106 C60,104 58,120 68,124 Z'), sk);
}

const FACE = 'M66,100 C66,58 92,46 120,46 C148,46 174,58 174,100 C174,128 156,152 132,159 Q120,163 108,159 C84,152 66,128 66,100 Z';

function face(look, race) {
  const sk = look.skin;
  let h = P(FACE, sk);
  // soft shadow under the bangs and along the jaw
  h += F('M70,96 Q120,112 170,96 L170,104 Q120,120 70,104 Z', shade(sk, 0.16), ' opacity=".55"');
  if (race.scales) {
    const sc = shade(sk, 0.18);
    for (const [x, y] of [[78, 124], [84, 131], [76, 133], [162, 124], [156, 131], [164, 133]]) h += E(x, y, 3.2, 2.4, sc, ' opacity=".75"');
    h += F('M110,62 Q120,56 130,62 Q120,68 110,62 Z', sc, ' opacity=".6"');
  }
  return h;
}

function eyesOpen(look, id, side, mood) {
  // side: -1 for the viewer's left eye, 1 for the right
  const cx = side < 0 ? 97 : 143, o = side < 0 ? 1 : -1;
  const irisR = mood === 'surprised' ? 9 : 11, irisRy = mood === 'surprised' ? 12 : 15;
  const pr = mood === 'surprised' ? 3 : 5;
  let h = E(cx, 118, 14, 17, '#fff', ' stroke="' + OUT + '" stroke-width="1.2"');
  h += E(cx + o, 119, irisR, irisRy, 'url(#' + id + 'iris)', ' stroke="' + shade(look.eyes, 0.6) + '" stroke-width="1.6"');
  h += E(cx + o, 121, pr, pr * 1.55, shade(look.eyes, 0.72));
  h += L('M' + (cx + o - 7) + ',' + (126 + (irisRy - 15)) + ' Q' + (cx + o) + ',' + (132 + (irisRy - 15)) + ' ' + (cx + o + 7) + ',' + (126 + (irisRy - 15)), tint(look.eyes, 0.7), 2, ' opacity=".85"');
  h += C(cx - 5 + o, 111, mood === 'surprised' ? 3.2 : 4.8, '#fff') + C(cx + 5 + o, 127, 2.3, '#fff');
  // upper lash line with an outer flick
  const lash = side < 0 ? 'M81,111 Q85,100 98,100 Q108,100 113,106' : mirror('M81,111 Q85,100 98,100 Q108,100 113,106');
  const flick = side < 0 ? 'M84,105 L77,100' : mirror('M84,105 L77,100');
  h += L(lash, OUT, 4.6) + L(flick, OUT, 3);
  h += L(side < 0 ? 'M89,135 Q97,137 105,134' : mirror('M89,135 Q97,137 105,134'), OUT, 1.6, ' opacity=".55"');
  if (mood === 'sleepy') h += F(side < 0 ? 'M79,98 Q98,90 116,100 L116,118 Q98,123 79,118 Z' : mirror('M79,98 Q98,90 116,100 L116,118 Q98,123 79,118 Z'), look.skin) + L(side < 0 ? 'M81,118 Q98,124 114,117' : mirror('M81,118 Q98,124 114,117'), OUT, 4);
  return h;
}

function eyes(look, id, ex) {
  const k = ex.eyes;
  if (k === 'closed' || k === 'blink') return L('M84,118 Q97,123 110,118', OUT, 3.6) + L(mirror('M84,118 Q97,123 110,118'), OUT, 3.6);
  if (k === 'happy') return L('M84,121 Q97,106 110,121', OUT, 4) + L(mirror('M84,121 Q97,106 110,121'), OUT, 4);
  if (k === 'wince') return L('M84,110 L104,118 L84,126', OUT, 3.6) + L(mirror('M84,110 L104,118 L84,126'), OUT, 3.6);
  if (k === 'spiral') return L('M97,118 m-9,0 a9,9 0 1,1 18,0 a7,7 0 1,1 -14,0 a5,5 0 1,1 10,0', OUT, 2.4) + L('M143,118 m-9,0 a9,9 0 1,1 18,0 a7,7 0 1,1 -14,0 a5,5 0 1,1 10,0', OUT, 2.4);
  return eyesOpen(look, id, -1, k) + eyesOpen(look, id, 1, k);
}

function brows(look, ex) {
  const c = shade(look.hair, 0.25);
  const d = { up: 'M86,89 Q96,83 106,87', angry: 'M86,88 Q96,90 107,96', worried: 'M86,94 Q96,89 106,85', smug: 'M86,92 Q96,88 106,92' }[ex.brows] || 'M86,93 Q96,88 106,91';
  return L(d, c, 3) + L(mirror(d), c, 3);
}

function mouth(ex) {
  const m = ex.mouth, red = '#8a2d3b', pink = '#ff8a9a';
  if (m === 'open' || m === 'talk') return P('M112,139 Q120,153 128,139 Q120,142 112,139 Z', red, '') + F('M115,146 Q120,151 125,146 Q120,143 115,146 Z', pink);
  if (m === 'grin') return P('M109,137 Q120,156 131,137 Q120,141 109,137 Z', red) + F('M112,139 Q120,142 128,139 L127,142 Q120,144 113,142 Z', '#fff') + F('M115,148 Q120,152 125,148 Q120,145 115,148 Z', pink);
  if (m === 'o') return E(120, 144, 3.6, 4.8, red, ' stroke="' + OUT + '" stroke-width="2"');
  if (m === 'pout') return L('M113,144 Q116.5,140 120,144 Q123.5,140 127,144', OUT, 2.6);
  if (m === 'cat') return L('M111,140 Q115.5,146 120,141 Q124.5,146 129,140', OUT, 2.6);
  if (m === 'flat') return L('M115,143 L125,143', OUT, 2.6);
  if (m === 'frown') return L('M113,145 Q120,139 127,145', OUT, 2.6);
  if (m === 'wobble') return L('M111,144 Q114,140 117,144 Q120,148 123,144 Q126,140 129,144', OUT, 2.4);
  return L('M113,140 Q120,147 127,140', OUT, 2.6);
}

function blush(look, ex) {
  const b = ex.blush === 'big' ? 0.75 : ex.blush === 'none' ? 0 : 0.45;
  if (!b) return '';
  const col = mix(look.skin, '#ff5c8a', 0.6);
  let h = E(84, 134, 9, 4.6, col, ' opacity="' + b + '"') + E(156, 134, 9, 4.6, col, ' opacity="' + b + '"');
  if (ex.blush === 'big') h += L('M79,131 l-3,5 M84,131 l-3,5 M89,131 l-3,5', mix(col, '#7a1838', 0.4), 1.4, ' opacity=".7"') + L('M151,131 l-3,5 M156,131 l-3,5 M161,131 l-3,5', mix(col, '#7a1838', 0.4), 1.4, ' opacity=".7"');
  return h;
}

function hairFront(look, id) {
  const h = 'url(#' + id + 'hair)', dk = shade(look.hair, 0.3), lt = tint(look.hair, 0.38), s = look.hairStyle;
  // fringe: an "M" of pointed strands across the forehead
  let out = P('M60,116 C52,66 84,34 120,34 C156,34 188,66 180,116 L174,98 L166,108 L160,84 L148,100 L140,76 L128,96 L120,74 L112,96 L100,76 L92,100 L80,84 L74,108 L66,98 Z', h);
  out += L('M86,58 Q120,42 154,58', lt, 5, ' opacity=".55"') + L('M104,76 L100,90 M136,76 L140,90 M120,40 Q116,60 120,72', dk, 1.8, ' opacity=".45"');
  if (s !== 'bob') {
    // side locks framing the face
    const lock = 'M62,94 C54,122 56,156 66,182 C70,166 72,146 76,122 L74,104 Z';
    out += P(lock, h) + P(mirror(lock), h);
  } else {
    const lock = 'M62,96 C56,120 58,146 68,164 C74,150 76,132 78,116 Z';
    out += P(lock, h) + P(mirror(lock), h);
  }
  if (s === 'twintails') out += hairTie(52, 82, look) + hairTie(188, 82, look);
  if (s === 'ponytail') out += hairTie(160, 56, look);
  return out;
}
const hairTie = (x, y, look) => C(x, y, 5.5, look.outfit === 'knight' ? '#3f62c8' : '#e04a6a', true);

function horns(look, race) {
  if (race.horns === 'curl') {
    const base = '#7b4f35', lt = '#b07d55';
    const d = 'M94,54 C88,34 64,24 50,36 C38,48 42,70 58,74 C68,76 74,68 70,61 C67,56 60,58 60,63';
    return L(d, OUT, 15) + L(d, base, 10) + L('M90,46 C82,34 66,30 56,38', lt, 3, ' opacity=".8"') + L('M76,34 l-3,7 M64,36 l1,7 M52,46 l7,2', shade(base, 0.35), 1.8) +
      L(mirror(d), OUT, 15) + L(mirror(d), base, 10) + L(mirror('M90,46 C82,34 66,30 56,38'), lt, 3, ' opacity=".8"') + L(mirror('M76,34 l-3,7 M64,36 l1,7 M52,46 l7,2'), shade(base, 0.35), 1.8);
  }
  if (race.horns === 'swept') {
    const base = '#efe3c4', d = 'M92,52 C80,40 66,30 46,26 C60,36 70,46 80,62 Z';
    return P(d, base) + L('M86,48 C76,40 66,34 54,30', '#fff', 2, ' opacity=".7"') + P(mirror(d), base) + L(mirror('M86,48 C76,40 66,34 54,30'), '#fff', 2, ' opacity=".7"');
  }
  return '';
}

function tail(look, race) {
  if (race.tail === 'spade') {
    const sk = look.skin, d = 'M134,232 C170,250 196,252 204,226 C208,212 204,200 196,196';
    return L(d, OUT, 10) + L(d, sk, 5.5) + P('M196,196 C186,192 182,180 190,172 L196,166 L202,172 C210,180 206,192 196,196 Z', sk);
  }
  if (race.tail === 'dragon') {
    const sk = look.skin, d = 'M128,226 C162,238 194,246 214,234 C222,228 222,218 214,214 C206,222 186,226 160,214 C150,210 140,206 132,206 Z';
    return P(d, sk) + F('M150,222 l6,-8 l4,9 M170,228 l6,-8 l4,9 M190,232 l6,-8 l4,8', shade(sk, 0.3)) + L('M136,214 C160,226 186,232 210,226', shade(sk, 0.2), 2, ' opacity=".6"');
  }
  return '';
}

/* ---------- outfits: body, legs, arms ---------- */
function legs(look, o) {
  const sk = look.skin;
  const tights = { bard: '#2a2a44', mage: '', ninja: '#2b2b36', knight: '', hoodie: '#3b3550', sundress: '', overalls: '' }[o];
  const leg = (x) => P('M' + x + ',250 L' + (x + 13) + ',250 L' + (x + 13) + ',292 L' + x + ',292 Z', tights || sk);
  let h = leg(103) + leg(124);
  const bootCol = { bard: '#5c3a27', mage: '#4a3a6a', ninja: '#26262e', knight: 'url(#steel)', hoodie: '#f4f4f8', sundress: '#d9a066', overalls: '#e8574c' }[o];
  const boot = (x, top) => P('M' + (x - 1) + ',' + top + ' L' + (x + 14) + ',' + top + ' L' + (x + 14) + ',314 Q' + (x + 16) + ',324 ' + (x + 6) + ',325 L' + (x - 6) + ',325 Q' + (x - 10) + ',318 ' + (x - 2) + ',312 Z', bootCol);
  const top = { bard: 276, mage: 300, ninja: 284, knight: 270, hoodie: 304, sundress: 312, overalls: 304 }[o];
  h += boot(103, top) + boot(124, top);
  if (o === 'bard') h += F('M101,284 h16 v4 h-16 Z M122,284 h16 v4 h-16 Z', '#e6b64c');
  if (o === 'ninja') h += L('M104,258 l12,6 M104,266 l12,6 M104,274 l12,6 M125,258 l12,6 M125,266 l12,6 M125,274 l12,6', '#d9d4c8', 2);
  if (o === 'hoodie' || o === 'overalls') h += L('M98,318 h14 M119,318 h14', '#cfd2dc', 2);
  return h.replace(/url\(#steel\)/g, 'url(#IDsteel)');
}

function body(look, o) {
  const sk = look.skin;
  let h = P('M112,154 L112,172 L128,172 L128,154 Z', sk) + F('M113,156 Q120,166 127,156 L127,163 Q120,170 113,163 Z', shade(sk, 0.28), ' opacity=".6"');
  if (o === 'bard') {
    const navy = '#27366e', gold = '#e6b64c';
    h += C(91, 178, 13, '#fbf6ee', true) + C(149, 178, 13, '#fbf6ee', true);
    h += P('M94,204 Q120,210 146,204 L170,252 Q158,258 146,254 Q134,262 120,256 Q106,262 94,254 Q82,258 70,252 Z', navy);
    h += L('M72,250 Q82,255 94,252 Q106,259 120,254 Q134,259 146,252 Q158,255 168,250', gold, 3.4) + L('M108,214 L100,250 M132,214 L140,250', shade(navy, 0.35), 2);
    h += P('M96,168 Q120,175 144,168 L147,206 Q120,213 93,206 Z', navy);
    h += L('M97,169 Q120,176 143,169', gold, 3) + L('M94,205 Q120,212 146,205', gold, 4) + L('M114,180 L126,186 L114,192 L126,198 L114,204', gold, 1.8);
    h += P('M108,168 L120,182 L132,168 Z', '#fbf6ee');
    h += F('M132,212 L146,206 L168,250 Q158,255 146,252 Z', '#000', ' opacity=".16"') + F('M134,172 L144,169 L146,205 L134,208 Z', '#000', ' opacity=".14"');
  } else if (o === 'mage') {
    const robe = '#5b3fa3', trim = '#f0c75e';
    h += P('M94,168 Q120,176 146,168 L168,304 Q120,316 72,304 Z', robe) + L('M74,302 Q120,314 166,302', trim, 3.4) + L('M120,176 L120,308', shade(robe, 0.3), 2);
    h += F('M100,230 l2,5 5,1 -4,3 1,5 -4,-3 -4,3 1,-5 -4,-3 5,-1 Z M140,256 l2,5 5,1 -4,3 1,5 -4,-3 -4,3 1,-5 -4,-3 5,-1 Z M110,280 l1.5,3.5 3.5,.5 -2.8,2.2 .8,3.6 -3,-2 -3,2 .8,-3.6 -2.8,-2.2 3.5,-.5 Z', trim);
    h += P('M96,206 Q120,214 144,206 L144,214 Q120,222 96,214 Z', trim) + P('M106,168 L120,186 L134,168 Q120,160 106,168 Z', '#2f2a52');
  } else if (o === 'ninja') {
    const gi = '#30303e', red = '#d8433f';
    h += P('M96,204 Q120,210 144,204 L152,246 Q120,254 88,246 Z', '#25252f') + L('M120,208 L120,248', '#45455a', 2);
    h += P('M96,168 Q120,174 144,168 L146,208 Q120,214 94,208 Z', gi) + L('M100,170 L124,206 M140,170 L116,206', red, 3) + P('M94,202 Q120,210 146,202 L146,210 Q120,218 94,210 Z', red);
    h += P('M104,160 Q120,170 136,160 L140,170 Q120,182 100,170 Z', red) + P('M136,166 C150,170 164,166 172,156 C168,174 156,184 140,180 Z', red);
  } else if (o === 'knight') {
    const blue = '#3352b3', gold = '#e6b64c';
    h += P('M94,206 L146,206 L158,250 L82,250 Z', 'url(#IDsteel)') + L('M92,220 L148,220 M88,236 L152,236', '#6b7390', 2);
    h += P('M108,206 L132,206 L134,262 L120,270 L106,262 Z', blue) + F('M120,226 l3,6 6,1 -4.5,4 1.2,6 -5.7,-3 -5.7,3 1.2,-6 -4.5,-4 6,-1 Z', gold);
    h += P('M95,168 Q120,174 145,168 L148,208 Q120,214 92,208 Z', 'url(#IDsteel)') + L('M120,172 L120,208', '#8790a8', 2) + L('M100,186 Q120,192 140,186', '#fff', 2, ' opacity=".7"');
    h += P('M78,174 C80,162 98,160 104,170 L100,186 C92,184 84,184 78,174 Z', 'url(#IDsteel)') + P(mirror('M78,174 C80,162 98,160 104,170 L100,186 C92,184 84,184 78,174 Z'), 'url(#IDsteel)');
  } else if (o === 'hoodie') {
    const pink = '#f6a8c8';
    h += P('M98,240 L142,240 L146,262 L94,262 Z', '#4b5a8c');
    h += P('M92,166 Q120,160 148,166 C156,190 154,226 150,246 Q120,254 90,246 C86,226 84,190 92,166 Z', pink);
    h += P('M100,214 L140,214 L136,236 L104,236 Z', shade(pink, 0.1)) + L('M112,170 L110,190 M128,170 L130,190', '#fff', 2.4) + C(110, 192, 2.6, '#fff') + C(130, 192, 2.6, '#fff');
    h += P('M98,160 Q120,176 142,160 Q120,154 98,160 Z', shade(pink, 0.16));
  } else if (o === 'sundress') {
    const yel = '#ffd75e', card = '#fbf6ee';
    h += P('M96,200 Q120,206 144,200 L168,272 Q120,284 72,272 Z', yel) + L('M76,268 Q120,280 164,268', '#f2a93b', 3) + F('M100,228 a4,4 0 1,0 .1,0 Z M134,246 a4,4 0 1,0 .1,0 Z M112,262 a4,4 0 1,0 .1,0 Z M146,226 a3,3 0 1,0 .1,0 Z', '#fff');
    h += P('M100,168 Q120,174 140,168 L142,204 Q120,210 98,204 Z', yel);
    h += P('M90,168 Q96,164 104,168 L104,214 L92,216 Z', card) + P(mirror('M90,168 Q96,164 104,168 L104,214 L92,216 Z'), card);
  } else if (o === 'overalls') {
    const denim = '#4f7cc6';
    h += C(92, 176, 11, '#fbf6ee', true) + C(148, 176, 11, '#fbf6ee', true) + P('M96,166 Q120,172 144,166 L146,200 L94,200 Z', '#fbf6ee');
    h += P('M92,206 L148,206 L158,256 Q120,264 82,256 Z', denim) + P('M102,180 L138,180 L140,210 L100,210 Z', denim);
    h += L('M102,182 L96,168 M138,182 L144,168', denim, 4) + C(104, 184, 2.4, '#f0c75e') + C(136, 184, 2.4, '#f0c75e') + P('M110,190 L130,190 L130,202 L110,202 Z', shade(denim, 0.12));
  }
  return h.replace(/url\(#IDsteel\)/g, 'url(#IDsteel)');
}

function sleeve(o) { return { bard: '#fbf6ee', mage: '#5b3fa3', ninja: '', knight: 'url(#IDsteel)', hoodie: '#f6a8c8', sundress: '#fbf6ee', overalls: '' }[o]; }

// arms by pose; 'l' is the viewer's left
function arms(look, o, pose) {
  const sk = look.skin, sl = sleeve(o);
  const hand = (x, y) => C(x, y, 7, sk, true);
  const armDown = (side) => {
    const d = side < 0 ? 'M88,182 Q76,200 80,222 Q86,228 92,222 Q92,204 100,190 Z' : mirror('M88,182 Q76,200 80,222 Q86,228 92,222 Q92,204 100,190 Z');
    let h = P(d, sl && o !== 'bard' && o !== 'sundress' ? sl : sk);
    if (o === 'mage') h += P(side < 0 ? 'M86,184 Q66,214 74,228 L96,222 Q94,204 100,190 Z' : mirror('M86,184 Q66,214 74,228 L96,222 Q94,204 100,190 Z'), sl);
    if (o === 'ninja') h += L(side < 0 ? 'M80,206 l12,-2 M80,212 l12,-2' : mirror('M80,206 l12,-2 M80,212 l12,-2'), '#d9d4c8', 2);
    return h + hand(side < 0 ? 84 : 156, side < 0 ? 224 : 224);
  };
  if (pose === 'wave') {
    const up = 'M152,184 Q170,170 172,148 Q166,142 160,148 Q158,166 144,178 Z';
    return armDown(-1) + P(up, sl && o !== 'bard' && o !== 'sundress' ? sl : sk) + hand(168, 146);
  }
  if (pose === 'held' || pose === 'cheer') {
    const up = 'M90,182 Q74,166 72,144 Q78,138 84,144 Q88,162 100,174 Z';
    const c = sl && o !== 'bard' && o !== 'sundress' ? sl : sk;
    return P(up, c) + hand(76, 142) + P(mirror(up), c) + hand(164, 142);
  }
  if (pose === 'book' || pose === 'flute') {
    const fwd = 'M90,182 Q82,198 92,210 Q100,214 104,206 Q98,196 100,188 Z';
    const c = sl && o !== 'bard' && o !== 'sundress' ? sl : sk;
    let h = P(fwd, c) + P(mirror(fwd), c);
    if (pose === 'book') {
      h += P('M98,200 L120,206 L142,200 L142,226 L120,232 L98,226 Z', '#7a2e3a') + P('M101,198 L120,203 L139,198 L139,222 L120,228 L101,222 Z', '#fbf3dc') + L('M120,203 L120,228', '#c9b48a', 1.6) + L('M105,206 l11,3 M105,211 l11,3 M105,216 l11,3 M124,209 l11,-3 M124,214 l11,-3', '#9b8a6a', 1.2);
      h += hand(98, 214) + hand(142, 214);
    } else {
      h += L('M80,148 L150,132', OUT, 7) + L('M80,148 L150,132', '#c9a26a', 4) + C(100, 143, 1.4, OUT) + C(110, 141, 1.4, OUT) + C(120, 139, 1.4, OUT) + hand(98, 146) + hand(128, 140);
    }
    return h;
  }
  return armDown(-1) + armDown(1);
}

function accessory(look, a) {
  if (a === 'beret') return P('M70,62 C74,34 132,24 156,40 C168,48 164,60 150,62 C128,66 96,70 70,62 Z', '#27366e') + C(152, 40, 5, '#e6b64c', true) + P('M150,40 C168,18 186,16 196,22 C184,26 172,32 156,44 Z', '#e04a6a');
  if (a === 'witch') return P('M62,64 C78,58 162,58 178,64 C186,72 172,78 120,78 C68,78 54,72 62,64 Z', '#4a3390') + P('M86,62 C96,40 112,14 150,-4 C140,14 146,36 154,62 Z', '#5b3fa3') + L('M90,58 Q120,64 152,58', '#f0c75e', 4);
  if (a === 'ribbon') return P('M120,44 C104,26 84,30 88,46 C92,58 110,52 120,44 Z', '#e04a6a') + P(mirror('M120,44 C104,26 84,30 88,46 C92,58 110,52 120,44 Z'), '#e04a6a') + C(120, 44, 6, '#c8344f', true);
  if (a === 'glasses') return '<g fill="none" stroke="' + OUT + '" stroke-width="2.4"><circle cx="97" cy="118" r="17"/><circle cx="143" cy="118" r="17"/><path d="M114,116 Q120,112 126,116"/></g>' + E(97, 118, 17, 17, '#fff', ' opacity=".12"') + E(143, 118, 17, 17, '#fff', ' opacity=".12"');
  if (a === 'flower') return [0, 72, 144, 216, 288].map((r) => '<ellipse cx="160" cy="66" rx="5" ry="9" fill="#ffd1e6" stroke="' + OUT + '" stroke-width="1.6" transform="rotate(' + r + ' 160 74)"/>').join('') + C(160, 74, 4, '#f5c542', true);
  return '';
}

/* ---------- expressions ---------- */
A.EXPRESSIONS = {
  neutral: { eyes: 'open', mouth: 'smile', brows: '', blush: 'soft' },
  happy: { eyes: 'happy', mouth: 'open', brows: 'up', blush: 'soft' },
  laugh: { eyes: 'happy', mouth: 'grin', brows: 'up', blush: 'big' },
  talk: { eyes: 'open', mouth: 'talk', brows: '', blush: 'soft' },
  surprised: { eyes: 'surprised', mouth: 'o', brows: 'up', blush: 'soft' },
  pout: { eyes: 'open', mouth: 'pout', brows: 'angry', blush: 'big' },
  angry: { eyes: 'open', mouth: 'frown', brows: 'angry', blush: 'none' },
  sad: { eyes: 'open', mouth: 'wobble', brows: 'worried', blush: 'soft' },
  worried: { eyes: 'open', mouth: 'wobble', brows: 'worried', blush: 'none' },
  smug: { eyes: 'sleepy', mouth: 'cat', brows: 'smug', blush: 'soft' },
  sleepy: { eyes: 'sleepy', mouth: 'flat', brows: '', blush: 'soft' },
  asleep: { eyes: 'closed', mouth: 'o', brows: '', blush: 'soft' },
  wince: { eyes: 'wince', mouth: 'wobble', brows: 'worried', blush: 'none' },
  dizzy: { eyes: 'spiral', mouth: 'wobble', brows: 'worried', blush: 'none' },
  love: { eyes: 'happy', mouth: 'cat', brows: 'up', blush: 'big' },
  blink: { eyes: 'blink', mouth: 'smile', brows: '', blush: 'soft' },
};

A.mouthSvg = (m) => mouth({ mouth: m });
A.eyesClosedSvg = () => eyes({}, '', { eyes: 'blink' });

let uid = 0;
/* Draw her. look: race, skin, hair, hairStyle, eyes, outfit, accessory. state: expression, mouth override, pose. */
A.svg = (look, state = {}) => {
  look = Object.assign(A.defaults(), look || {});
  const race = A.RACES[look.race] || A.RACES.tiefling;
  const id = 'c' + (++uid) + '_';
  const ex = Object.assign({}, A.EXPRESSIONS[state.expression] || A.EXPRESSIONS.neutral);
  if (state.mouth) ex.mouth = state.mouth;
  if (state.eyes) ex.eyes = state.eyes;
  const pose = state.pose || 'stand';
  const fix = (s) => s.replace(/url\(#IDsteel\)/g, 'url(#' + id + 'steel)');
  return '<svg class="chibi-svg" viewBox="-10 -16 260 352" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' + defs(id, look) +
    '<ellipse class="ch-shadow" cx="120" cy="326" rx="44" ry="7" fill="#000" opacity=".22"/>' +
    '<g class="ch-root">' +
      '<g class="ch-tail">' + tail(look, race) + '</g>' +
      '<g class="ch-headback">' + hairBack(look, id) + '</g>' +
      '<g class="ch-legs">' + fix(legs(look, look.outfit)) + '</g>' +
      '<g class="ch-body">' + fix(body(look, look.outfit)) + '</g>' +
      '<g class="ch-arms">' + fix(arms(look, look.outfit, pose)) + '</g>' +
      '<g class="ch-head">' + ears(look, race) + face(look, race) + blush(look, ex) + '<g class="ch-eyes">' + eyes(look, id, ex) + '</g>' +
        L('M121,128 l-1.5,2.5', shade(look.skin, 0.4), 1.6) + '<g class="ch-mouth">' + mouth(ex) + '</g>' +
        hairFront(look, id) + brows(look, ex) + horns(look, race) + accessory(look, look.accessory) + '</g>' +
    '</g></svg>';
};
})();
