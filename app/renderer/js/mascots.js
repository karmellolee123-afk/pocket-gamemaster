/* Her looks: the built-in art, imported Shimeji packs, imported pictures, and the simple drawn doll.
   Shimeji packs are folders of shime1.png…shime46.png with an optional conf/actions.xml. */
(function () {
'use strict';
const L = (window.Looks = {});
const TICK = 40; // Shimeji durations are counted in 40 ms ticks
L.TICK = TICK;

// Shimeji-ee's default actions: [image, anchor x, anchor y, duration in ticks, x speed per tick]
const DEFAULTS = {
  Stand: [['shime1', 64, 128, 250, 0]],
  Walk: [['shime1', 64, 128, 6, -2], ['shime2', 64, 128, 6, -2], ['shime1', 64, 128, 6, -2], ['shime3', 64, 128, 6, -2]],
  Sit: [['shime11', 64, 128, 250, 0]],
  SitAndLookUp: [['shime26', 64, 128, 250, 0]],
  SitAndSpinHeadAction: [['shime26', 64, 128, 5, 0], ['shime15', 64, 128, 5, 0], ['shime27', 64, 128, 5, 0], ['shime16', 64, 128, 5, 0], ['shime28', 64, 128, 5, 0], ['shime17', 64, 128, 5, 0], ['shime29', 64, 128, 5, 0], ['shime11', 64, 128, 5, 0]],
  SitAndDangleLegs: [['shime31', 64, 112, 5, 0], ['shime32', 64, 112, 15, 0], ['shime31', 64, 112, 5, 0], ['shime33', 64, 112, 15, 0]],
  Sprawl: [['shime21', 64, 128, 250, 0]],
  Jumping: [['shime22', 64, 128, 250, 0]],
  Falling: [['shime4', 64, 128, 250, 0]],
  Bouncing: [['shime18', 64, 128, 4, 0], ['shime19', 64, 128, 4, 0]],
  Pinched: [['shime9', 64, 128, 5, 0], ['shime7', 64, 128, 5, 0], ['shime5', 64, 128, 5, 0], ['shime1', 64, 128, 5, 0], ['shime6', 64, 128, 5, 0], ['shime8', 64, 128, 5, 0], ['shime10', 64, 128, 5, 0]],
  Resisting: [['shime5', 64, 128, 5, 0], ['shime6', 64, 128, 5, 0], ['shime5', 64, 128, 5, 0], ['shime6', 64, 128, 5, 0], ['shime1', 64, 128, 50, 0]],
  ClimbWall: [['shime14', 64, 64, 16, 0], ['shime12', 64, 64, 4, 0], ['shime13', 64, 64, 4, 0], ['shime12', 64, 64, 4, 0]],
  GrabWall: [['shime13', 64, 64, 250, 0]],
  ClimbCeiling: [['shime25', 64, 48, 16, 0], ['shime23', 64, 48, 4, 0], ['shime24', 64, 48, 4, 0], ['shime23', 64, 48, 4, 0]],
  GrabCeiling: [['shime23', 64, 48, 250, 0]],
  Creep: [['shime20', 64, 128, 28, 0], ['shime21', 64, 128, 28, 0]],
};
L.ACTIONS = Object.keys(DEFAULTS);
const base = (p) => String(p || '').split('/').pop().replace(/\.(png|jpe?g|webp|gif)$/i, '').toLowerCase();
const PICTURE_NAMES = ('idle stand talk blink happy laugh excited love blush smug wink proud angry pout annoyed cry sad worried scared shocked surprised dizzy embarrassed deadpan sleepy think bored curious ' +
  'walk1 walk2 walk3 walk4 run1 run2 sit sitcross lietummy lieback sleep doze held fall tumble land knocked wave cheer read flute eat gift hide stretch shoo ' +
  'climb1 climb2 hang carry_dice carry_coin carry_snack carry_flower carry_note carry_trinket grumpy play sniff yawn beg').split(' ');
L.PICTURE_NAMES = PICTURE_NAMES;
const HOME_FILE = /^(house-icon|room-day|room-night|(trinkets\d*|gifts|symbols)-(\d)x(\d))$/;

/* ---------- listing and loading ---------- */
const bundled = () => (window.PG_MASCOTS || []).map((m) => Object.assign({ key: 'bundled:' + m.id }, m));
L.list = async () => {
  const out = bundled().map((m) => ({ key: m.key, name: m.name, type: m.type, role: m.role || 'gm', thumb: m.base + (m.thumb || m.files[0]), credit: m.credit || '', builtIn: true }));
  try { for (const m of await window.PG.mascots.list()) out.push({ key: 'pack:' + m.id, id: m.id, name: m.name, type: m.type, role: m.role || (m.type === 'home' ? 'home' : 'gm'), thumb: m.thumb, credit: m.credit || '', added: m.added || 0 }); } catch (e) { /* storage unavailable */ }
  out.push({ key: 'drawn', name: 'Paper doll', type: 'drawn', role: 'gm', builtIn: true });
  return out;
};
L.defaultKey = () => (bundled()[0] ? bundled()[0].key : 'drawn');

const cache = new Map();
function finish(raw) {
  const urls = {};
  for (const [name, url] of Object.entries(raw.images || {})) urls[base(name)] = url;
  const look = { key: raw.key, name: raw.name, type: raw.type, facesLeft: !!raw.facesLeft, fps: Number(raw.fps) || 0, urls, sizes: {}, anims: (raw.anims && typeof raw.anims === 'object') ? raw.anims : {} };
  if (look.type === 'shimeji') {
    const acts = {};
    for (const a of L.ACTIONS) {
      const custom = raw.actions && raw.actions[a];
      const list = (custom && custom.length ? custom : DEFAULTS[a]).filter((p) => urls[base(p[0])]);
      acts[a] = list.map((p) => ({ img: base(p[0]), ax: Number(p[1]) || 64, ay: Number(p[2]) || 128, dur: Math.max(1, Number(p[3]) || 6), vx: Number(p[4]) || 0 }));
    }
    if (!acts.Stand.length) { const first = Object.keys(urls)[0]; acts.Stand = [{ img: first, ax: 64, ay: 128, dur: 250, vx: 0 }]; }
    for (const a of L.ACTIONS) if (!acts[a].length) acts[a] = acts.Stand;
    look.actions = acts;
  } else {
    // animations made of frames (talk-f01, talk-f02…) also answer to their plain name, and an animation can borrow another one's frames
    for (const k of Object.keys(urls)) { const m = /^(.+)-f01$/.exec(k); if (m && !urls[m[1]]) urls[m[1]] = urls[k]; }
    for (const [n, a] of Object.entries(look.anims)) if (a && a.from && !urls[n] && urls[base(a.from) + '-f01']) urls[n] = urls[base(a.from) + '-f01'];
    look.idle = urls.idle ? 'idle' : urls.stand ? 'stand' : Object.keys(urls)[0];
  }
  return look;
}
function preload(look) {
  return Promise.all(Object.entries(look.urls).map(([n, u]) => new Promise((res) => {
    const im = new Image();
    const done = () => { look.sizes[n] = [im.naturalWidth || 128, im.naturalHeight || 128]; res(); };
    im.onload = done; im.onerror = done; im.src = u;
    setTimeout(done, 8000);
  })));
}
L.get = async (key) => {
  if (!key || key === 'drawn') return { key: 'drawn', type: 'drawn' };
  if (cache.has(key)) return cache.get(key);
  let look = null;
  try {
    if (key.startsWith('bundled:')) {
      const m = bundled().find((x) => x.key === key);
      if (m) { const images = {}; for (const f of m.files) images[f] = m.base + f; look = finish({ key, name: m.name, type: m.type, facesLeft: m.facesLeft, actions: m.actions, anims: m.anims, fps: m.fps, images }); }
    } else if (key.startsWith('pack:')) look = finish(Object.assign({ key }, await window.PG.mascots.load(key.slice(5))));
  } catch (e) { console.warn('Could not load look', key, e); }
  if (!look) return { key: 'drawn', type: 'drawn' };
  await preload(look);
  const ref = look.type === 'shimeji' ? (look.actions.Stand[0] || {}).img : look.idle;
  look.frame = look.sizes[ref] || [128, 128];
  cache.set(key, look);
  return look;
};
L.forget = (key) => cache.delete(key);
let homeCache = null;
L.home = async (fresh) => {
  if (homeCache && !fresh) return homeCache;
  const out = { urls: {}, trinkets: [], gifts: [], symbols: [] };
  try {
    const packs = (await window.PG.mascots.list()).filter((m) => m.type === 'home').sort((a, b) => (a.added || 0) - (b.added || 0));
    for (const m of packs) {
      const r = await window.PG.mascots.load(m.id);
      for (const [n, u] of Object.entries(r.images || {})) out.urls[base(n)] = u;
    }
  } catch (e) { /* none yet */ }
  const cells = (pre) => Object.keys(out.urls).filter((k) => k.startsWith(pre)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((k) => out.urls[k]);
  out.trinkets = cells('trinkets1-cell').concat(cells('trinkets2-cell'), cells('trinkets3-cell'), cells('trinkets-cell'));
  out.gifts = cells('gifts-cell'); out.symbols = cells('symbols-cell');
  homeCache = out; return out;
};

/* ---------- importing ---------- */
function parseActions(xmlText) {
  try {
    const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
    if (doc.querySelector('parsererror')) return null;
    const out = {};
    for (const a of doc.getElementsByTagName('*')) {
      if (a.localName !== 'Action') continue;
      const name = a.getAttribute('Name'); if (!name || !DEFAULTS[name] || out[name]) continue;
      const poses = [];
      for (const p of a.getElementsByTagName('*')) {
        if (p.localName !== 'Pose' || !p.getAttribute('Image')) continue;
        const [ax, ay] = (p.getAttribute('ImageAnchor') || '64,128').split(',').map(Number);
        poses.push([base(p.getAttribute('Image')), ax, ay, Number(p.getAttribute('Duration')) || 6, Number((p.getAttribute('Velocity') || '0,0').split(',')[0]) || 0]);
      }
      if (poses.length) out[name] = poses;
    }
    return Object.keys(out).length ? out : null;
  } catch (e) { return null; }
}

const isZip = (b) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5);
const IMG = /\.(png|jpe?g|webp|gif)$/i;
// progress while pictures are cleaned (one import at a time)
let prog = null;
const plan = (k) => { if (prog && k) { prog.total += k; try { prog.cb(prog.n, prog.total); } catch (e) { /* ignore */ } } };
const tick = () => { if (prog) { prog.n++; try { prog.cb(prog.n, prog.total); } catch (e) { /* ignore */ } } };
const dec = (b) => new TextDecoder('utf-8').decode(b);

// entries: { 'img/Name/shime1.png': Uint8Array, ... }
/* Animation exports (KarviMovix and similar): GIFs and numbered PNG sequences become frame sequences for a pose:
   happy.gif, idle_0001.png…, or a folder named after the move holding 0001.png… */
const MOVE_ALIAS = { breathe: 'idle', breathing: 'idle', stand: 'idle', standing: 'idle', speak: 'talk', speaking: 'talk', talking: 'talk', joy: 'happy', smile: 'happy', anger: 'angry', mad: 'angry', shock: 'surprised', surprise: 'surprised', sleeping: 'sleep', nap: 'sleep', walking: 'walk', running: 'run', sitting: 'sit', waving: 'wave', celebrate: 'cheer', victory: 'cheer', thinking: 'think', reading: 'read', eating: 'eat', hurt: 'knocked', damage: 'knocked', hit: 'knocked', jump: 'fall', fear: 'scared', drag: 'held', grab: 'held', dragged: 'held', cast: 'cheer', attack: 'cheer', crying: 'cry', laughing: 'laugh', yawning: 'yawn' };
async function gifFrames(bytes) {
  if (!('ImageDecoder' in window)) return { frames: [], fps: 10 };
  const dec = new ImageDecoder({ data: bytes, type: 'image/gif' });
  await dec.tracks.ready;
  const n = dec.tracks.selectedTrack.frameCount, step = Math.max(1, Math.ceil(n / 24)), frames = [];
  let fps = 10;
  for (let i = 0; i < n; i += step) {
    const { image } = await dec.decode({ frameIndex: i });
    if (i === 0 && image.duration) fps = Math.max(2, Math.min(30, Math.round(1e6 / image.duration / step)));
    const s = Math.min(1, 600 / image.displayHeight), cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(image.displayWidth * s)); cv.height = Math.max(1, Math.round(image.displayHeight * s));
    cv.getContext('2d').drawImage(image, 0, 0, cv.width, cv.height); image.close();
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png')); frames.push(new Uint8Array(await blob.arrayBuffer()));
  }
  dec.close();
  return { frames, fps };
}
async function shrinkFrame(bytes) {
  try { const bmp = await createImageBitmap(new Blob([bytes])); const s = Math.min(1, 600 / bmp.height); if (s >= 1) return bytes; const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * s); cv.height = Math.round(bmp.height * s); cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height); const blob = await new Promise((r) => cv.toBlob(r, 'image/png')); return new Uint8Array(await blob.arrayBuffer()); } catch (e) { return bytes; }
}
async function sequences(entries) {
  const seq = {}; let fps = 0;
  const poseOf = (n) => { const k = String(n).toLowerCase().replace(/[^a-z_]+/g, ''); return MOVE_ALIAS[k] || k; };
  for (const p of Object.keys(entries)) {
    if (!IMG.test(p) || /(^|\/)(__MACOSX|\.)/.test(p)) continue;
    const b = p.split('/').pop().replace(/\.[^.]+$/, '').toLowerCase(), dir = p.includes('/') ? p.split('/').slice(-2)[0].toLowerCase() : '';
    if (/\.gif$/i.test(p)) { const g = await gifFrames(entries[p]); if (g.frames.length > 1) { seq[poseOf(b)] = g.frames.map((f, i) => ({ n: i, bytes: f })); fps = fps || g.fps; } else if (g.frames.length === 1) seq[poseOf(b)] = [{ n: 0, bytes: g.frames[0] }]; delete entries[p]; continue; }
    let m = /^(.*?[a-z])[ _\-.]+(\d{1,4})$/.exec(b) || /^([a-z_]+?)(\d{2,4})$/.exec(b);
    if (!m && /^\d+$/.test(b) && dir) m = [b, dir, b];
    if (!m) continue;
    const pose = poseOf(m[1]); if (!pose) continue;
    (seq[pose] = seq[pose] || []).push({ n: Number(m[2]), bytes: entries[p] });
    delete entries[p];
  }
  for (const [pose, list] of Object.entries(seq)) {
    list.sort((a, b) => a.n - b.n);
    const step = Math.max(1, Math.ceil(list.length / 24)), keep = list.filter((x, i) => i % step === 0);
    entries[pose + '.png'] = await shrinkFrame(keep[0].bytes);
    if (keep.length > 1) for (let i = 0; i < keep.length; i++) entries[pose + '-f' + String(i + 1).padStart(2, '0') + '.png'] = await shrinkFrame(keep[i].bytes);
  }
  return { found: Object.keys(seq).length > 0, fps: fps || 10 };
}
async function fromEntries(entries, fallbackName) {
  const seqInfo = await sequences(entries);
  if (seqInfo.found && !Object.keys(entries).some((p) => /(^|\/)(idle|stand)\.png$/i.test(p))) { const first = Object.keys(entries).find((p) => /\.png$/i.test(p) && !/-f\d\d\.png$/i.test(p)); if (first) entries['idle.png'] = entries[first]; }
  const paths = Object.keys(entries).filter((p) => !/(^|\/)(__MACOSX|\.)/.test(p));
  const groups = new Map();
  for (const p of paths) {
    if (!/(^|\/)shime\d+\.png$/i.test(p)) continue;
    const dir = p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
    if (!groups.has(dir)) groups.set(dir, []);
    groups.get(dir).push(p);
  }
  const packs = [];
  for (const [dir, files] of groups) {
    if (!files.some((f) => /(^|\/)shime1\.png$/i.test(f))) continue;
    const segs = dir.split('/').filter((s) => s && !/^(img|images?|conf|shimeji[ _-]?(ee)?([ _-].*)?)$/i.test(s));
    const name = (segs.pop() || fallbackName || 'Shimeji').replace(/[_-]+/g, ' ').trim().slice(0, 40);
    const lname = name.toLowerCase();
    const xmlPath = paths.find((p) => p.toLowerCase() === (dir ? dir + '/' : '').toLowerCase() + 'conf/actions.xml') ||
      paths.find((p) => /actions\.xml$/i.test(p) && p.toLowerCase().includes('/' + lname.replace(/ /g, '') + '/')) ||
      paths.find((p) => /actions\.xml$/i.test(p) && p.toLowerCase().includes(lname)) ||
      (paths.filter((p) => /actions\.xml$/i.test(p)).length === 1 ? paths.find((p) => /actions\.xml$/i.test(p)) : null);
    const actions = xmlPath ? parseActions(dec(entries[xmlPath])) : null;
    const pics = {};
    for (const p of paths) if (p.startsWith(dir ? dir + '/' : '') && !p.slice(dir ? dir.length + 1 : 0).includes('/') && IMG.test(p)) pics[p.split('/').pop()] = entries[p];
    packs.push({ name, type: 'shimeji', facesLeft: true, actions, files: pics, thumb: Object.keys(pics).find((n) => /^shime1\.png$/i.test(n)) });
  }
  if (packs.length) return packs;
  // no Shimeji inside: pictures. Named poses (idle.png, walk1.png, happy.png…) make one character; otherwise one per picture.
  const pics = paths.filter((p) => IMG.test(p));
  const homeFiles = pics.filter((p) => HOME_FILE.test(base(p)));
  if (homeFiles.length) {
    const files = {};
    plan(homeFiles.length);
    for (const p of homeFiles) {
      const b = base(p), m = HOME_FILE.exec(b);
      if (m[3]) { const cellsOut = await sliceSheet(entries[p], Number(m[3]), Number(m[4])); cellsOut.forEach((c, i) => { files[m[2] + '-cell' + String(i + 1).padStart(2, '0') + '.png'] = c; }); }
      else files[b + '.png'] = b.startsWith('room') ? entries[p] : await cleanPicture(entries[p]);
      tick();
    }
    return [{ name: 'House pictures', type: 'home', role: 'home', files, thumb: files['house-icon.png'] ? 'house-icon.png' : Object.keys(files)[0] }];
  }
  const named = pics.filter((p) => PICTURE_NAMES.includes(base(p)) || /-f\d\d$/.test(base(p)) || (seqInfo.found && /^[a-z_]+$/.test(base(p))));
  if (named.some((p) => ['idle', 'stand'].includes(base(p)))) {
    const files = {};
    plan(named.length);
    for (const p of named) { files[base(p) + '.png'] = seqInfo.found ? entries[p] : await cleanPicture(entries[p]); tick(); }
    return [{ name: fallbackName || 'My character', type: 'picture', files, fps: seqInfo.fps, thumb: files['idle.png'] ? 'idle.png' : 'stand.png' }];
  }
  const out = [];
  plan(Math.min(12, pics.length));
  for (const p of pics.slice(0, 12)) out.push({ name: base(p).replace(/[_-]+/g, ' ').slice(0, 40) || fallbackName || 'My character', type: 'picture', files: { 'idle.png': await cleanPicture(entries[p]) }, thumb: 'idle.png' }) && tick();
  return out;
}

/* Remove a plain light background (flood fill from the edges, soft edges), trim, and keep it a sensible size. */
async function cleanPicture(bytes, opt = {}) {
  const blob = new Blob([bytes]);
  let bmp;
  try { bmp = await createImageBitmap(blob); } catch (e) { return bytes; }
  const scale = Math.min(1, 900 / bmp.height);
  const W = Math.max(1, Math.round(bmp.width * scale)), H = Math.max(1, Math.round(bmp.height * scale));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(bmp, 0, 0, W, H);
  const img = cx.getImageData(0, 0, W, H), d = img.data;
  const at = (x, y) => (y * W + x) * 4;
  const corners = [at(0, 0), at(W - 1, 0), at(0, H - 1), at(W - 1, H - 1)];
  const transparent = corners.some((i) => d[i + 3] < 250);
  if (!transparent) {
    const bg = [0, 1, 2].map((k) => corners.reduce((s, i) => s + d[i + k], 0) / 4);
    const uniform = corners.every((i) => Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) < 40);
    if (uniform) {
      const dist = (i) => Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]);
      const mask = new Uint8Array(W * H);
      const fill = (sx, sy, tol, limit) => {
        const stack = [sx, sy], region = [];
        while (stack.length) {
          const y = stack.pop(), x = stack.pop();
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const p = y * W + x; if (mask[p]) continue;
          if (dist(p * 4) > tol) continue;
          mask[p] = 2; region.push(p);
          if (limit && region.length > limit) break;
          stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
        }
        return region;
      };
      for (let x = 0; x < W; x += 4) { fill(x, 0, 60); fill(x, H - 1, 60); }
      for (let y = 0; y < H; y += 4) { fill(0, y, 60); fill(W - 1, y, 60); }
      for (let p = 0; p < mask.length; p++) if (mask[p] === 2) mask[p] = 1;
      // enclosed pockets of background (gaps between arms and hair); small ones near the face are kept
      for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) {
        const p = y * W + x; if (mask[p] || dist(p * 4) > 24) continue;
        const reg = fill(x, y, 24);
        const keep = reg.length < (y < H * 0.42 ? W * H * 0.0006 : 30);
        for (const q of reg) mask[q] = keep ? 3 : 1;
      }
      for (let p = 0; p < mask.length; p++) {
        const i = p * 4;
        if (mask[p] === 1) { d[i + 3] = 0; continue; }
        const x = p % W, y = (p / W) | 0;
        const nearBg = (x > 0 && mask[p - 1] === 1) || (x < W - 1 && mask[p + 1] === 1) || (y > 0 && mask[p - W] === 1) || (y < H - 1 && mask[p + W] === 1);
        if (nearBg) {
          const a = Math.min(1, dist(i) / 120);
          if (a < 0.05) { d[i + 3] = 0; continue; }
          for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, Math.round((d[i + k] - (1 - a) * bg[k]) / a)));
          d[i + 3] = Math.round(a * 255);
        }
      }
      cx.putImageData(img, 0, 0);
    }
  }
  // trim empty edges
  const data = cx.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  let out = cv;
  if (!opt.noTrim && x1 >= x0 && y1 >= y0 && (x0 > 0 || y0 > 0 || x1 < W - 1 || y1 < H - 1)) {
    out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
    out.getContext('2d').drawImage(cv, -x0, -y0);
  }
  const png = await new Promise((res) => out.toBlob(res, 'image/png'));
  return new Uint8Array(await png.arrayBuffer());
}

async function sliceSheet(bytes, cols, rows) {
  const clean = await cleanPicture(bytes, { noTrim: true });
  let bmp; try { bmp = await createImageBitmap(new Blob([clean])); } catch (e) { return []; }
  const cw = bmp.width / cols, ch = bmp.height / rows, out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const cv = document.createElement('canvas'); cv.width = Math.round(cw); cv.height = Math.round(ch);
    cv.getContext('2d').drawImage(bmp, -Math.round(c * cw), -Math.round(r * ch));
    const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
    out.push(await cleanPicture(new Uint8Array(await blob.arrayBuffer())));
  }
  return out;
}

/* Import files the player picked or dropped: Shimeji zips, folders, or pictures. Returns the saved looks. */
L.importFiles = async (fileList, role, onProgress) => {
  const files = [...fileList];
  prog = onProgress ? { n: 0, total: 0, cb: onProgress } : null;
  try { return await importAll(files, role); } finally { prog = null; }
};
async function importAll(files, role) {
  const packs = [];
  const loose = {};
  for (const f of files) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    const stem = f.name.replace(/\.[^.]+$/, '');
    if (isZip(bytes)) {
      const entries = window.fflate.unzipSync(bytes, { filter: (e) => (IMG.test(e.name) || /actions\.xml$/i.test(e.name)) && e.originalSize < 25 * 1024 * 1024 });
      packs.push(...await fromEntries(entries, stem));
    } else if (IMG.test(f.name) || /actions\.xml$/i.test(f.name)) loose[f.webkitRelativePath || f.name] = bytes;
  }
  if (Object.keys(loose).length) {
    const firstDir = (Object.keys(loose)[0].split('/')[0] || 'My character');
    packs.push(...await fromEntries(loose, Object.keys(loose).length > 1 && Object.keys(loose)[0].includes('/') ? firstDir : files[0].name.replace(/\.[^.]+$/, '')));
  }
  const saved = [];
  for (const p of packs) {
    if (p.type !== 'home') p.role = role === 'pet' ? 'pet' : 'gm';
    const id = await window.PG.mascots.save(p);
    saved.push({ key: 'pack:' + id, name: p.name, type: p.type, role: p.role });
  }
  if (saved.some((x) => x.type === 'home')) homeCache = null;
  return saved;
}
L.remove = async (key) => { if (!key.startsWith('pack:')) return false; L.forget(key); return window.PG.mascots.remove(key.slice(5)); };
L._fromEntries = fromEntries;
L._cleanPicture = cleanPicture;
})();
