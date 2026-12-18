/* The on-screen characters: the gamemaster girl and her companion pets.
   One engine moves them all: walking along the dock, hopping onto boxes, being picked up and dropped, napping.
   Each can wear any look: built-in art, an imported Shimeji pack or picture, or the simple drawn doll. */
(function () {
'use strict';
const A = window.ChibiArt, LN = window.ChibiLines, LK = window.Looks;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const now = () => Date.now();

const Chibi = (window.Chibi = {});
const SIZES = { small: 130, medium: 170, large: 220 };
const PET_SIZES = { small: 64, medium: 88, large: 118 };
let root = null;
const box = () => (root ? root.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight, right: innerWidth, bottom: innerHeight });
const motionOn = () => window.App.settings.motion !== false && !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
const NOFADE = new Set(['blink']); // too quick to fade

/* ---------- settings ---------- */
const defaults = () => ({ setup: false, name: '', personality: 'cheerful', look: A.defaults(), mascot: LK.defaultKey(), size: 'medium', roam: true, voice: true, chatter: 'normal', uncensored: false, language: '', variety: 'normal', evocative: 'some', aiQuips: false, hidden: false, friendship: 0, tutorialDone: false, memories: [], pets: [] });
// always the same settings object; missing values are filled in place
Chibi.cfg = () => {
  const s = window.App.settings;
  if (!s.gm || typeof s.gm !== 'object') s.gm = defaults();
  const g = s.gm, d = defaults();
  for (const k of Object.keys(d)) if (g[k] === undefined || g[k] === null) g[k] = d[k];
  if (!g.look || typeof g.look !== 'object') g.look = A.defaults();
  const ld = A.defaults(); for (const k of Object.keys(ld)) if (!g.look[k]) g.look[k] = ld[k];
  if (!Array.isArray(g.pets)) g.pets = [];
  if (!Array.isArray(g.memories)) g.memories = [];
  return g;
};
let saveT = 0;
Chibi.save = (soon) => {
  const g = Chibi.cfg(); window.App.settings.gmName = g.name || '';
  clearTimeout(saveT);
  if (Chibi._started) g.lastSeen = now();
  const go = () => window.PG.settings.set({ gm: g, gmName: g.name || '' });
  if (soon) saveT = setTimeout(go, 1500); else go();
};
const level = () => { const f = Chibi.cfg().friendship; return f >= 100 ? 4 : f >= 60 ? 3 : f >= 30 ? 2 : f >= 10 ? 1 : 0; };

/* ---------- sound: her babble and the pets' little noises ---------- */
let actx = null;
function audio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  if (actx.state === 'suspended') actx.resume().catch(() => {});
  return actx;
}
const vol = () => (typeof window.Sfx.vol === 'number' ? window.Sfx.vol : 0.7);
function tone(f0, f1, dur, type, v, delay = 0) {
  const c = audio(); if (!c) return;
  const t = c.currentTime + 0.005 + delay, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  lp.type = 'lowpass'; lp.frequency.value = 2600;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * vol()), t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(lp); lp.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
function blip(ch) {
  const g = Chibi.cfg(); if (!g.voice || !window.Sfx.on) return;
  const p = (LN.P[g.personality] || LN.P.cheerful).pitch || 520, code = ch.toLowerCase().charCodeAt(0);
  const f = p * (0.82 + ((code * 37) % 23) / 55) * ('aeiouy'.includes(ch.toLowerCase()) ? 1.1 : 1);
  tone(f, f * 1.15, 0.075, 'triangle', 0.22);
}
const KIND = (name) => { const n = String(name || '').toLowerCase(); return /owl|bird|phoenix|chick|hawk|raven|crow/.test(n) ? 'bird' : /cat|paw|kitt|neko|puff/.test(n) ? 'cat' : /dragon|wyrm|drake|lizard/.test(n) ? 'dragon' : /dog|wolf|fox|pup/.test(n) ? 'dog' : /mimic|chest|slime/.test(n) ? 'blob' : 'critter'; };
function creature(kind, mood) {
  if (!Chibi.cfg().voice || !window.Sfx.on) return;
  const k = { bird: () => { tone(620, 520, 0.16, 'sine', 0.2); tone(520, 430, 0.22, 'sine', 0.18, 0.2); },
    cat: () => tone(mood === 'happy' ? 700 : 520, mood === 'happy' ? 900 : 380, 0.32, 'triangle', 0.18),
    dragon: () => { tone(180, 120, 0.35, 'sawtooth', 0.12); tone(240, 160, 0.2, 'square', 0.05, 0.05); },
    dog: () => { tone(420, 300, 0.1, 'square', 0.1); tone(440, 320, 0.1, 'square', 0.1, 0.16); },
    blob: () => { tone(220, 520, 0.12, 'sine', 0.2); tone(520, 260, 0.14, 'sine', 0.16, 0.12); },
    critter: () => { tone(900, 1300, 0.08, 'triangle', 0.16); tone(1100, 1500, 0.08, 'triangle', 0.14, 0.11); } }[kind];
  (k || (() => {}))();
}

/* ---------- one character on screen ---------- */
class Sprite {
  constructor(role, opts) {
    this.role = role; this.o = opts || {};
    this.look = { key: 'drawn', type: 'drawn' };
    this.x = 60 + Math.random() * 200; this.y = 0; this.dir = 1; this.mode = 'idle'; this.tx = 0; this.hop = null; this.perch = null; this.vy = 0;
    this.held = false; this.drag = null; this.napping = false; this.expr = 'neutral'; this.pose = 'stand'; this.exprUntil = 0;
    this.anim = { name: '', i: 0, acc: 0 }; this.sitUntil = 0; this.sitAction = 'Sit'; this.landUntil = 0; this.vx = 0; this.lastDragX = 0; this.heldSince = 0;
    this.speed = 1; this.following = null; this.hiding = false; this.sooty = 0; this.carry = null;
    this.el = document.createElement('div');
    this.el.className = 'chibi ' + (role === 'gm' ? 'gm' : 'pet');
    this.el.innerHTML = (role === 'gm' ? '<div class="chibi-bubble" hidden></div>' : '') + '<div class="chibi-emote" hidden></div><div class="chibi-art" role="img" aria-label="' + (role === 'gm' ? 'Your gamemaster' : 'Companion') + '"></div>';
    this.art = this.el.querySelector('.chibi-art'); this.bubble = this.el.querySelector('.chibi-bubble'); this.emoteEl = this.el.querySelector('.chibi-emote');
    this.art.addEventListener('pointerdown', (e) => this.onDown(e));
    this.art.addEventListener('pointerup', (e) => this.onUp(e));
    this.art.addEventListener('pointermove', (e) => this.onHover(e));
    this.art.addEventListener('contextmenu', (e) => { e.preventDefault(); if (this.o.menu) this.o.menu(this, e); });
    this.art.addEventListener('dblclick', () => { if (this.o.dbl) this.o.dbl(this); });
    if (this.bubble) this.bubble.addEventListener('click', (e) => { if (!e.target.closest('[data-cb]')) this.hush(); });
    root.appendChild(this.el);
  }
  remove() { this.el.remove(); }
  /* size and shape */
  h() {
    if (this.role === 'gm') return SIZES[Chibi.cfg().size] || SIZES.medium;
    const sz = PET_SIZES[(this.o.cfg && this.o.cfg().size) || 'medium'] || PET_SIZES.medium;
    return this.look.type === 'shimeji' ? Math.round(sz * 1.35) : sz;
  }
  aspect() { if (this.look.type === 'drawn') return 260 / 352; const f = this.look.frame || [1, 1]; return f[0] / f[1]; }
  w() { return Math.round(this.h() * this.aspect()); }
  sink() { return this.look.type === 'drawn' ? Math.round(this.h() * 0.07) : this.look.type === 'picture' ? Math.round(this.h() * 0.012) : 0; }
  floorY() { const d = document.getElementById('dock'), b = box(); return (d ? d.getBoundingClientRect().top - b.top : b.height) - this.h() + this.sink(); }
  perchY(r) { return r.top - box().top - this.h() + this.sink(); }
  minX() { return 4; }
  maxX() { return Math.max(4, box().width - this.w() - 4); }
  /* looks */
  async setLook(key) {
    const generation=(this._lookGeneration||0)+1;this._lookGeneration=generation;const look=await LK.get(key);if(this._lookGeneration!==generation)return;this.look=look;
    this._decoded=new Map();this._seqT={};this._fk='';clearTimeout(this._ghostT);this.ghost=null;this.blendImg=null;
    // Keep the canonical 440px height used by classic sprites. A wider canvas accommodates the new tail and effects.
    if (this.look.urls && this.look.urls['renewed-idle-f01']) {
      const l = this.look; this.look = Object.assign({}, l, {urls:Object.assign({},l.urls), sizes:Object.assign({},l.sizes), frame:[400,440], _seq:{}});
      for (const [name,cfg] of Object.entries(this.look.anims || {})) {
        if (!cfg.from || !cfg.from.startsWith('renewed-')) continue;
        const k=cfg.from+'-f'+String((cfg.frames||[1])[0]).padStart(2,'0');
        if (this.look.urls[k]) { this.look.urls[name]=this.look.urls[k]; this.look.sizes[name]=this.look.sizes[k]||[400,440]; }
      }
    }
    this.el.classList.toggle('renewed-art',!!this.look.urls?.['renewed-idle-f01']);
    if(this.look.urls?.['renewed-idle-f01']){const keys=Object.keys(this.look.urls).filter(k=>k.startsWith('renewed-'));const warm=async()=>{for(let i=0;i<keys.length&&generation===this._lookGeneration;i+=6)await Promise.all(keys.slice(i,i+6).map(k=>this.prepareFrame(this.look.urls[k]).ready));};warm().catch(()=>{});}
    this.el.classList.toggle('sprite', this.look.type !== 'drawn');
    this.el.classList.toggle('shimeji', this.look.type === 'shimeji');
    this.el.classList.toggle('picture', this.look.type === 'picture');
    this.art.innerHTML = ''; this.img = null; this.curSrc = '';
    this.resize(); this.draw(true);
  }
  resize() { this.el.style.setProperty('--ch-h', this.h() + 'px'); this.el.style.setProperty('--ch-w', this.w() + 'px'); }
  draw(force) {
    if (this.look.type === 'drawn') {
      if (!force && this._drawnKey === this.expr + '|' + this.pose) return;
      this._drawnKey = this.expr + '|' + this.pose;
      this.art.innerHTML = A.svg(Chibi.cfg().look, { expression: this.expr, pose: this.pose });
      const e = this.art.querySelector('.ch-eyes'); this.eyesHtml = e ? e.innerHTML : '';
      const m = this.art.querySelector('.ch-mouth'); this.restMouth = m ? m.innerHTML : ''; this.mouthOpen = false;
      return;
    }
    if (!this.img) { this.img = document.createElement('img'); this.img.className = 'chibi-frame'; this.img.draggable = false; this.img.alt = ''; this.art.appendChild(this.img); }
    this.applyFrame(force);
  }
  setExpr(expr, ms, pose) {
    // the drawn doll has fewer faces than picture looks: use the closest one it has
    if (this.look.type === 'drawn' && A.EXPRESSIONS && !A.EXPRESSIONS[expr]) expr = EXPR_FALL[expr] || 'neutral';
    this.expr = expr; if (pose) this.pose = pose;
    this.exprUntil = ms ? now() + ms : 0; this.exprAt = now();
    if (this.look.type === 'drawn') this.draw();
    else this.applyFrame();
    if (window.ChibiLife) window.ChibiLife.express(this, expr, ms);
  }
  /* which picture to show right now */
  frame() {
    const L = this.look;
    if (L.type === 'picture') {
      const u = L.urls, pick = (...n) => n.find((k) => u[k]);
      const lf = window.ChibiLife && window.ChibiLife.pictureFrame(this);
      if (lf) {
        this.curBase = lf.img;
        const nm = this.seq(lf.img, lf.since); if (nm === lf.img) return lf;
        const f2 = L.sizes[nm] || L.sizes[lf.img] || L.frame, q = this.seqInfo(lf.img);
        return Object.assign({}, lf, { img: nm, fw: f2[0], fh: f2[1], ax: f2[0] / 2, ay: f2[1] * (lf.k == null ? 1 : lf.k), seq: true,
          blend: q && q.cfg.blend && motionOn() ? { img: this.seqNext, t: this.seqFrac } : null });
      }
      let name = L.idle;
      if (this.held) name = pick('held', 'surprised') || name;
      else if (this.napping) name = pick('sleep') || name;
      else if (this.mode === 'walk' && u['walk-f01']) name = 'walk';
      else if (this.mode === 'walk' && u.walk1 && u.walk2) name = Math.floor(now() / 220) % 2 ? 'walk1' : 'walk2';
      else if (this.mode === 'fall' || this.mode === 'hop') name = pick('fall', 'cheer') || name;
      else if (this.talkOpen && u.talk) name = 'talk';
      else if (this.blinking && u.blink) name = 'blink';
      else if (u[this.expr]) name = this.expr;
      else if (EXPR_FALL[this.expr] && u[EXPR_FALL[this.expr]]) name = EXPR_FALL[this.expr];
      this.curBase = name; name = this.seq(name);
      const f = L.sizes[name] || L.frame;
      return { img: name, ax: f[0] / 2, ay: f[1], fw: f[0], fh: f[1] };
    }
    const acts = L.actions, A0 = (n) => acts[n] && acts[n].length ? n : 'Stand';
    let n = 'Stand';
    const sm = window.ChibiLife ? window.ChibiLife.shimejiAction(this) : null;
    if (sm) n = A0(sm);
    else if (this.held) n = now() - this.heldSince > 1400 && Math.abs(this.vx) < 30 ? A0('Resisting') : 'Pinched';
    else if (this.mode === 'fall') n = A0('Falling');
    else if (this.mode === 'hop' || (this.pose === 'cheer' && now() < this.exprUntil)) n = A0('Jumping');
    else if (now() < this.landUntil) n = A0('Bouncing');
    else if (this.mode === 'walk') n = A0('Walk');
    else if (this.napping) n = A0('Sprawl');
    else if (this.perch) n = A0('SitAndDangleLegs');
    else if (now() < this.sitUntil) n = A0(this.sitAction);
    if (n !== this.anim.name) this.anim = { name: n, i: 0, acc: 0 };
    const list = acts[n];
    let p;
    if (n === 'Pinched') { const k = clamp(Math.round(this.vx / 140), -3, 3); p = list[clamp(Math.floor(list.length / 2) + k, 0, list.length - 1)]; }
    else p = list[this.anim.i % list.length];
    const f = L.sizes[p.img] || L.frame;
    return { img: p.img, ax: p.ax, ay: p.ay, fw: f[0], fh: f[1], vx: p.vx };
  }
  /* animations made of frames (talk-f01, talk-f02…). Each starts from its first frame when it comes on (or again when the
     moment it belongs to starts over). The look's anims can set the speed, play it once and hold the last frame, loop part
     of it after one pass, or borrow another animation's frames, backwards or in any order. */
  seqInfo(n) {
    const L = this.look; if (!L || L.type !== 'picture' || !n) return null;
    L._seq = L._seq || {};
    if (n in L._seq) return L._seq[n];
    // "happy~r" is happy played backwards, a little quicker: easing out of a feeling back to neutral
    const rev = n.endsWith('~r'), name = rev ? n.slice(0, -2) : n;
    const base = (L.anims && L.anims[name]) || {};
    const cfg = rev ? Object.assign({}, base, { once: true, loop: null, stride: 0, fps: (Number(base.fps) || L.fps || 10) * 1.6 }) : base;
    const from = cfg.from || name, u = L.urls;
    let c = 0; while (u[from + '-f' + String(c + 1).padStart(2, '0')]) c++;
    let list = !c ? [] : Array.isArray(cfg.frames) ? cfg.frames.map(Number).filter((i) => i >= 1 && i <= c) : Array.from({ length: c }, (_, i) => i + 1);
    if (cfg.reverse) list = list.slice().reverse();
    if (rev) list = list.slice().reverse();
    return (L._seq[n] = list.length ? { from, list, cfg, fps: Number(cfg.fps) || L.fps || 10 } : null);
  }
  seqMs(n) { const q = this.seqInfo(n); return q ? Math.round(q.list.length * 1000 / q.fps) : 0; }
  // walking and running: one stride (a share of her height) per cycle, so her feet keep pace with the ground
  seqFps(q) {
    const c = q.cfg;
    if (!c.stride || this.mode !== 'walk' || !this.moving) return q.fps;
    const cyc = Array.isArray(c.loop) ? (Number(c.loop[1]) - Number(c.loop[0]) + 1) : q.list.length;
    return clamp(cyc * (70 / 170) * (this.speed || 1) * (this.gait || 1) / c.stride, 2, 24);
  }
  seq(n, since) {
    const q = this.seqInfo(n); if (!q) return n;
    if (this.look.urls['renewed-idle-f01'] && !motionOn()) { const k=q.list[q.cfg.once ? q.list.length-1 : 0]; this.seqFrac=0; this.seqNext=q.from+'-f'+String(k).padStart(2,'0'); return this.seqNext; }
    const t = now(), T = (this._seqT = this._seqT || {});
    let r = T[n];
    if (!r || t - r.last > 450 || this._activeSeq!==n || (since && r.start < since)) r = T[n] = { start: t, last: t, phase: 0 };
    this._activeSeq=n; r.phase += Math.min(250, Math.max(0, t - r.last)) * this.seqFps(q) / 1000; r.last = t;
    const len = q.list.length, lp = q.cfg.loop, p = r.phase;
    let i = Math.floor(p), j;
    if (q.cfg.once) { i = Math.min(i, len - 1); j = Math.min(i + 1, len - 1); }
    else if (Array.isArray(lp) && i >= len - 1) {
      const a = clamp(Number(lp[0]) || 1, 1, len) - 1, b = clamp(Number(lp[1]) || len, a + 1, len) - 1, m = b - a + 1;
      if (i >= len) i = a + (i - len) % m;
      j = i >= b ? a : i + 1;
    } else { i %= len; j = (i + 1) % len; }
    this.seqFrac = p - Math.floor(p); this.seqNext = q.from + '-f' + String(q.list[j]).padStart(2, '0');
    return q.from + '-f' + String(q.list[i]).padStart(2, '0');
  }
  /* a short animation over whatever she's doing (a poke, a pat, a jump); doing it again while it plays just stretches it */
  react(name, hold = 0) {
    if (!this.seqInfo(name)) return false;
    const t = now();
    if (this.reactName === name && t < this.reactUntil) { this.reactUntil = Math.max(this.reactUntil, t + hold); return true; }
    this.reactName = name; this.reactAt = t; this.reactUntil = t + this.seqMs(name) + hold;
    return true;
  }
  landed() {
    const ms = this.seqMs('land');
    this.landAt = now(); this.landUntil = now() + (ms || 320);
    if (!ms) { this.el.classList.add('land'); setTimeout(() => this.el.classList.remove('land'), 300); }
  }
  advance(dt) {
    if (this.look.type !== 'shimeji' || this.anim.name === 'Pinched') return;
    const list = this.look.actions[this.anim.name]; if (!list || list.length < 2) return;
    this.anim.acc += dt * 1000;
    const hold = this.anim.name === 'SitAndSpinHeadAction' || this.anim.name === 'Bouncing';
    while (this.anim.acc >= list[this.anim.i % list.length].dur * LK.TICK) {
      this.anim.acc -= list[this.anim.i % list.length].dur * LK.TICK;
      if (hold && this.anim.i >= list.length - 1) { this.anim.acc = 0; break; }
      this.anim.i++;
    }
  }
  prepareFrame(url) {
    const map=this._decoded||(this._decoded=new Map());if(map.has(url))return map.get(url);
    const image=new Image();image.decoding='async';image.draggable=false;image.alt='';image.className='chibi-frame';
    const entry={image,ok:false,failed:false};map.set(url,entry);image.src=url;
    entry.ready=(image.decode?image.decode():new Promise((resolve,reject)=>{if(image.complete&&image.naturalWidth)resolve();else{image.onload=resolve;image.onerror=reject;}})).then(()=>{entry.ok=true;},()=>{entry.failed=true;});return entry;
  }
  applyFrame(force) {
    if (!this.img) return;
    const f = this.frame(), url = this.look.urls[f.img]; if (!url) return;
    const base = this.curBase || f.img;
    const renewed=!!this.look.urls['renewed-idle-f01'];
    if(renewed&&url!==this.curSrc){const entry=this.prepareFrame(url);if(!entry.ok){if(entry.failed&&this.curSrc)return;if(!entry.failed)return;}else{const next=entry.image;next.style.cssText=this.img.style.cssText;this.img.replaceWith(next);this.img=next;this.curSrc=url;this._fk='';}}
    if (url !== this.curSrc || (force && !renewed)) {
      // a different animation taking over: the last picture fades out on top of the new one instead of popping
      if (!this.look.urls['renewed-idle-f01'] && !force && this.curSrc && this.lastBase && base !== this.lastBase && !NOFADE.has(base) && !NOFADE.has(this.lastBase) && motionOn()) this.fadeFrom();
      this.img.src = url; this.curSrc = url;
    }
    this.lastBase = base;
    this.el.classList.toggle('seqon', !!f.seq);
    const ref = this.look.frame || [f.fw, f.fh], s = this.h() / ref[1];
    const k = f.img + '|' + this.h() + '|' + f.ax + '|' + f.ay;
    if (k !== this._fk || force) {
      this._fk = k;
      Object.assign(this.img.style, { left: Math.round(this.w() / 2 - f.ax * s) + 'px', top: Math.round(this.h() - f.ay * s) + 'px', width: Math.round(f.fw * s) + 'px', height: Math.round(f.fh * s) + 'px' });
    }
    // slow loops (sleeping) melt from one frame into the next
    const b = renewed ? null : f.blend, burl = b && this.look.urls[b.img];
    if (burl && b.img !== f.img) {
      let bi = this.blendImg;
      if (!bi) { bi = this.blendImg = document.createElement('img'); bi.className = 'chibi-frame chibi-blend'; bi.draggable = false; bi.alt = ''; this.art.insertBefore(bi, this.img.nextSibling); }
      if (bi.dataset.src !== burl) { bi.src = burl; bi.dataset.src = burl; }
      bi.style.left = this.img.style.left; bi.style.top = this.img.style.top; bi.style.width = this.img.style.width; bi.style.height = this.img.style.height;
      bi.style.opacity = String(Math.round(b.t * 100) / 100); bi.hidden = false;
    } else if (this.blendImg && !this.blendImg.hidden) this.blendImg.hidden = true;
  }
  fadeFrom() {
    let g = this.ghost;
    if (!g) { g = this.ghost = document.createElement('img'); g.className = 'chibi-frame chibi-ghost'; g.draggable = false; g.alt = ''; this.art.appendChild(g); }
    g.src = this.curSrc;
    g.style.left = this.img.style.left; g.style.top = this.img.style.top; g.style.width = this.img.style.width; g.style.height = this.img.style.height;
    g.style.transition = 'none'; g.style.opacity = '1'; g.hidden = false;
    void g.offsetWidth;
    g.style.transition = 'opacity .17s ease-out'; g.style.opacity = '0';
    clearTimeout(this._ghostT); this._ghostT = setTimeout(() => { g.hidden = true; }, 220);
  }
  /* face details for the drawn doll; a small bounce for picture looks */
  flap(open) {
    if (this.look.type === 'drawn') {
      const m = this.art.querySelector('.ch-mouth'); if (!m || open === this.mouthOpen) return;
      this.mouthOpen = open; m.innerHTML = open ? A.mouthSvg('talk') : this.restMouth; return;
    }
    this.talkOpen = open;
    if (this.seqInfo('talk')) { this.el.classList.toggle('talk-bob', open && this.curBase !== 'talk'); return; }
    if (this.look.urls && this.look.urls.talk) this.applyFrame(); else this.el.classList.toggle('talk-bob', open);
  }
  blink() {
    // Renewed idle frames already contain a natural blink; don't interrupt them with a second sequence.
    if(this.look.urls?.['renewed-idle-f01'])return;
    if (this.look.type === 'drawn') {
      const e = this.art.querySelector('.ch-eyes'); if (!e || !['neutral', 'talk', 'surprised', 'pout', 'angry', 'sad', 'worried'].includes(this.expr)) return;
      e.innerHTML = A.eyesClosedSvg(); setTimeout(() => { const e2 = this.art.querySelector('.ch-eyes'); if (e2 && this.eyesHtml) e2.innerHTML = this.eyesHtml; }, 120); return;
    }
    if (this.look.urls && this.look.urls.blink) { this.blinking = true; this.blinkAt = now(); this.applyFrame(); setTimeout(() => { this.blinking = false; this.applyFrame(); }, this.seqMs('blink') || 130); }
  }
  emote(sym, ms = 1600) {
    if (!this.emoteEl) return;
    this.emoteEl.textContent = sym; this.emoteEl.hidden = false;
    this.emoteEl.classList.remove('chpop'); void this.emoteEl.offsetWidth; this.emoteEl.classList.add('chpop');
    clearTimeout(this._emT); this._emT = setTimeout(() => { this.emoteEl.hidden = true; }, ms);
  }
  floaty(sym, n = 3) {
    for (let i = 0; i < n; i++) setTimeout(() => {
      const s = document.createElement('span'); s.className = 'chibi-note'; s.textContent = typeof sym === 'string' ? sym : rnd(sym);
      s.style.left = (this.w() * (0.2 + Math.random() * 0.6)) + 'px'; this.el.appendChild(s); setTimeout(() => s.remove(), 1400);
    }, i * 260);
  }
  /* speech (the gamemaster only) */
  hush() { clearInterval(this.typeT); clearTimeout(this.sayT); if (this.bubble) { this.bubble.hidden = true; this.bubble.innerHTML = ''; } this.talking = false; this.typing = false; this.flap(false); if (this.expr === 'talk') this.setExpr('neutral'); }
  say(text, opts = {}) {
    if (!this.bubble || !text) return;
    if (this.napping && !opts.wake) return;
    if (this.napping) this.wake(true);
    clearInterval(this.typeT); clearTimeout(this.sayT);
    this.talking = true; this.typing = true; this.lastSpoke = now();
    this.bubble.innerHTML = '<div class="cb-text"></div>' + (opts.actions ? '<div class="cb-acts">' + opts.actions.map((a, i) => '<button type="button" class="mini-btn" data-cb="' + i + '">' + esc(a.label) + '</button>').join('') + '</div>' : '');
    this.bubble.hidden = false;
    if (opts.actions) this.bubble.querySelectorAll('[data-cb]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); const a = opts.actions[Number(b.dataset.cb)]; this.hush(); if (a && a.fn) a.fn(); }; });
    // a feeling said with words lasts a moment, then she goes back to talking (it used to stay on forever)
    if (opts.expr) this.setExpr(opts.expr, opts.ms || (opts.expr === 'talk' ? 0 : 2600), opts.pose);
    else if (!['happy', 'laugh', 'love', 'smug', 'pout', 'angry', 'sad', 'worried', 'surprised', 'wince', 'dizzy', 'excited', 'blush', 'wink', 'annoyed', 'cry', 'scared', 'knocked'].includes(this.expr)) this.setExpr('talk');
    const out = this.bubble.querySelector('.cb-text');
    let i = 0;
    this.typeT = setInterval(() => {
      i = motionOn() ? i + 1 : text.length;
      out.textContent = text.slice(0, i);
      const ch = text[i - 1] || '';
      if (/[a-z0-9]/i.test(ch) && i % 2 === 0) { blip(ch); this.flap(!this.mouthOpen && !this.talkOpen); }
      if (i >= text.length) { clearInterval(this.typeT); this.typing = false; this.flap(false); this.placeBubble(); }
    }, 34);
    this.placeBubble();
    const life = opts.actions ? 120000 : Math.max(2800, text.length * 75 + 1200);
    this.sayT = setTimeout(() => { this.hush(); if (opts.after) opts.after(); }, life);
  }
  placeBubble() {
    if (!this.bubble || this.bubble.hidden) return;
    const b = box(), w = this.bubble.offsetWidth, cx = this.x + this.w() / 2;
    const left = clamp(cx - w / 2, 6, b.width - 6 - w);
    this.bubble.style.left = Math.round(left - this.x) + 'px';
    this.bubble.style.setProperty('--tail', Math.round(clamp(cx - left, 16, w - 16)) + 'px');
    this.bubble.classList.toggle('below', this.y < this.bubble.offsetHeight + 10);
  }
  /* movement */
  walkTo(x, speed = 1) { this.tx = clamp(x, this.minX(), this.maxX()); this.perch = null; this.mode = 'walk'; this.speed = speed; this.sitUntil = 0; this.el.classList.add('walking'); }
  stop() { if (this.mode === 'walk') { this.mode = 'idle'; this.el.classList.remove('walking'); } }
  jump() { if (this.mode !== 'idle' || this.held) return; if (this.react('jump')) return; this.el.classList.remove('jump'); void this.el.offsetWidth; this.el.classList.add('jump'); setTimeout(() => this.el.classList.remove('jump'), 700); }
  hopTo(x, y, perch) { this.hopAt = now(); this.hop = { x0: this.x, y0: this.y, x1: clamp(x, this.minX(), this.maxX()), y1: y, t: 0, perch }; this.mode = 'hop'; this.sitUntil = 0; this.el.classList.remove('walking'); }
  fall() { this.perch = null; this.mode = 'fall'; this.vy = -120; }
  panels(loose) {
    // on her own she only picks boxes with room above her head; when you drop her, any box will do
    const b = box(), room = loose ? this.h() * 0.25 : this.h() * 0.9;
    return [...document.querySelectorAll('#board .pnl')].map((p) => ({ p, r: p.getBoundingClientRect() })).filter(({ r }) => r.width > this.w() + 20 && r.top - b.top > room && r.top - b.top < this.floorY() - 40 && r.bottom > 0);
  }
  tryPerch(onto) {
    const list = this.panels(); if (!list.length) return false;
    const { p, r } = onto ? (list.find((x) => x.p === onto) || rnd(list)) : rnd(list), b = box();
    const x = clamp(r.left - b.left + 10 + Math.random() * (r.width - this.w() - 20), this.minX(), this.maxX());
    this.hopTo(x, this.perchY(r), { el: p, dx: x - (r.left - b.left) });
    return true;
  }
  nap() { if (this.napping) return; this.napping = true; this.napAt = now(); this.wakeUntil = 0; this.hush(); this.setExpr('asleep', 0, 'stand'); this.el.classList.add('napping'); }
  wake(quiet) { if (!this.napping) return; this.napping = false; this.wakeAt = now(); this.wakeUntil = this.perch ? 0 : now() + this.seqMs('wake'); this.el.classList.remove('napping'); this.setExpr('blink', 400); if (!quiet && this.o.woke) this.o.woke(this); }
  hide(on) { this.hiding = on; this.el.classList.toggle('hiding', on); }
  tick(dt, t) {
    const fy = this.floorY();
    const LF = window.ChibiLife;
    this.moving = false;
    if (LF && LF.step(this, dt, t)) { /* thrown, climbing, hanging, knocked over, sitting on a button */ }
    else if (this.held) { /* follows the pointer */ }
    else if (this.mode === 'walk') {
      let target = this.tx;
      if (this.following) { const f = this.following; target = typeof f === 'function' ? f() : f.x + (f.w() - this.w()) / 2; this.tx = clamp(target, this.minX(), this.maxX()); target = this.tx; }
      const d = target - this.x;
      const base = this.look.type === 'shimeji' ? Math.abs((this.look.actions.Walk[0] || {}).vx || 2) * (this.h() / ((this.look.frame || [128, 128])[1])) * 25 : 70 * (this.h() / 170);
      const sp = base * this.speed * (this.gait || 1);
      if (this.waitUntil && t < this.waitUntil) { /* finishing a reaction before setting off */ }
      else if (Math.abs(d) < 3) { if (!this.following) { this.mode = 'idle'; this.el.classList.remove('walking'); if (this.arrive) { const f = this.arrive; this.arrive = null; f(); } } else if (!this.caught) { this.caught = true; this.react('grab'); } }
      else { this.dir = d > 0 ? 1 : -1; this.x += Math.sign(d) * Math.min(Math.abs(d), sp * dt); this.moving = true; if (Math.abs(d) > 60) this.caught = false; }
      this.y = fy;
    } else if (this.mode === 'hop') {
      const h = this.hop; h.t = Math.min(1, h.t + dt / 0.65);
      const k = h.t; this.x = h.x0 + (h.x1 - h.x0) * k; this.y = h.y0 + (h.y1 - h.y0) * k - Math.sin(Math.PI * k) * (60 + Math.abs(h.y1 - h.y0) * 0.35);
      this.dir = h.x1 >= h.x0 ? 1 : -1;
      if (k >= 1) { this.mode = 'idle'; this.perch = h.perch || null; this.hop = null; if (this.seqMs('land')) this.landed(); if (this.arrive) { const f = this.arrive; this.arrive = null; f(); } }
    } else if (this.mode === 'fall') {
      this.vy += 1800 * dt; this.y += this.vy * dt;
      if (this.y >= fy) { this.y = fy; this.mode = 'idle'; this.vy = 0; this.landed(); }
    } else if (this.perch) {
      const p = this.perch;
      if (p.on) { this.x = p.on.x + p.on.w() / 2 - this.w() / 2; this.y = p.on.y + p.on.h() * 0.08 - this.h() + this.h() * 0.12; }
      else if (!p.el.isConnected) this.fall();
      else { const r = p.el.getBoundingClientRect(), b = box(); this.x = clamp(r.left - b.left + p.dx, this.minX(), this.maxX()); this.y = this.perchY(r); if (r.width < this.w() || this.y < -this.h() * 0.5) this.fall(); }
    } else this.y = fy;
    this.x = clamp(this.x, this.minX(), this.maxX());
    this.advance(dt);
    if (this.look.type !== 'drawn') this.applyFrame();
    if (this.exprUntil && t > this.exprUntil) { this.exprUntil = 0; this.setExpr(this.napping ? 'asleep' : this.talking ? 'talk' : 'neutral', 0, 'stand'); }
    if (this.sooty && t > this.sooty) { this.sooty = 0; this.el.classList.remove('sooty'); }
    this.el.style.transform = 'translate(' + Math.round(this.x) + 'px,' + Math.round(this.y) + 'px)';
    const flip = this.look.facesLeft ? this.dir > 0 : this.dir < 0;
    this.art.style.transform = (flip ? 'scaleX(-1) ' : '') + (this.rot ? 'rotate(' + Math.round(this.rot) + 'deg)' : '');
    if (t > (this.nextBlink || 0)) { this.nextBlink = t + 2200 + Math.random() * 4200; if (!this.talking) this.blink(); }
    if (this.talking) this.placeBubble();
  }
  /* pointer: poke, pet, pick up */
  onDown(e) {
    if (e.button !== 0) return;
    e.preventDefault(); closeMenu();
    const b = box();
    this.samples = [];
    this.drag = { pointerId:e.pointerId, sx: e.clientX, sy: e.clientY, ox: e.clientX - this.x - b.left, oy: e.clientY - this.y - b.top, moved: false };
    try { this.art.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    dragging = this;
  }
  onDragMove(e) {
    const d = this.drag; if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) {
      d.moved = true; this.held = true; this.heldSince = now(); this.perch = null; this.mode = 'idle'; this.following = null; this.hide(false);
      this.el.classList.add('held'); this.el.classList.remove('walking');
      if (this.napping) this.wake(true);
      this.dragDist = 0; this.dragT = now(); this.lastDragX = e.clientX;
      if (this.o.picked) this.o.picked(this);
    }
    if (d.moved) {
      const b = box(), nx = e.clientX - b.left - d.ox, ny = e.clientY - b.top - d.oy;
      this.dragDist += Math.hypot(nx - this.x, ny - this.y);
      const vx = (e.clientX - this.lastDragX) * 60; this.lastDragX = e.clientX; this.vx = this.vx * 0.7 + vx * 0.3;
      if (Math.abs(vx) > 20) this.heldSince = now();
      this.x = nx; this.y = ny;
      (this.samples = this.samples || []).push([nx, ny, now()]); if (this.samples.length > 8) this.samples.shift();
      if (this.dragDist > 2600 && now() - this.dragT < 3000 && this.o.dizzy) { this.dragDist = -99999; this.o.dizzy(this); }
      if (now() - this.dragT > 3000) { this.dragT = now(); if (this.dragDist > 0) this.dragDist = 0; }
    }
  }
  onUp(e) {
    const d = this.drag; this.drag = null; if (dragging === this) dragging = null;
    try { this.art.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (!d) return;
    if (d.moved) {
      this.held = false; this.el.classList.remove('held');
      const LF = window.ChibiLife;
      if (LF && LF.release(this)) { this.vx = 0; return; }
      this.vx = 0;
      const b = box(), cx = this.x + this.w() / 2 + b.left, feet = this.y + this.h() + b.top;
      const hit = this.panels(true).find(({ r }) => cx > r.left + 10 && cx < r.right - 10 && feet - this.sink() > r.top - 60 && feet - this.sink() < r.top + 50);
      if (hit) { this.perch = { el: hit.p, dx: this.x - (hit.r.left - b.left) }; this.mode = 'idle'; } else this.fall();
      if (this.o.dropped) this.o.dropped(this, !!hit);
      return;
    }
    if (window.ChibiLife && window.ChibiLife.shoo(this)) return;
    if (this.o.poked) this.o.poked(this);
  }
  onHover(e) {
    if (this.drag || e.buttons) return;
    const r = this.art.getBoundingClientRect();
    if (e.clientY > r.top + r.height * (this.role === 'gm' ? 0.45 : 0.7)) return;
    const t = now();
    if (t - (this.petT || 0) > 1200) this.petDist = 0;
    this.petT = t; this.petDist = (this.petDist || 0) + Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0);
    if (this.petDist > 220) { this.petDist = 0; if (this.o.petted) this.o.petted(this); }
  }
}
let dragging = null;
Chibi.Sprite = Sprite;

/* ---------- lines ---------- */
const recent = [];
const fill = (t, v = {}) => String(t).replace(/\{me\}/g, Chibi.cfg().name || 'me').replace(/\{pc\}/g, (window.App.ch && window.App.ch.name) || 'hero').replace(/\{thing\}/g, v.thing || 'that').replace(/\{pet\}/g, v.pet || 'buddy');
function line(kind, v) {
  const g = Chibi.cfg(), p = LN.P[g.personality] || LN.P.cheerful;
  let pool = p[kind] && p[kind].length ? p[kind] : (LN.COMMON[kind] || []);
  const lang = Chibi.language(), vary = g.variety || 'normal';
  const own = (o) => (o && o[kind]) || [];
  // swearing in her own voice first (listed twice so it comes up more), then the shared pools
  const salty = own(p.salty).concat(own(p.salty), own(LN.SALTY)), raw = lang === 'unfiltered' ? own(p.unfiltered).concat(own(p.unfiltered), own(LN.UNFILTERED), own(LN.ROASTS)) : [];
  // evocative lines paint the moment instead of reacting to it
  const evo = own(p.evoke), evoOn = { some: 0.22, lots: 0.45 }[g.evocative || 'some'] || 0;
  if (evo.length && Math.random() < evoOn) pool = evo;
  else if (lang !== 'clean' && (salty.length || raw.length) && Math.random() < (lang === 'unfiltered' ? 0.45 : 0.3)) pool = raw.length && (lang === 'unfiltered' && Math.random() < 0.65) ? raw : salty.length ? salty : raw;
  else if (vary === 'high' && LN.COMMON[kind] && p[kind] && Math.random() < 0.15) pool = p[kind].concat(LN.COMMON[kind]);
  if (kind === 'idle') {
    if (level() >= 2 && p.fond && Math.random() < 0.18) pool = p.fond;
    else if (g.memories.length && Math.random() < 0.15) { v = { thing: rnd(g.memories).thing }; pool = LN.COMMON.memory; }
    else if (Math.random() < 0.15) pool = LN.COMMON.idle.concat(pool);
  }
  if (!pool || !pool.length) return '';
  let pick = rnd(pool);
  for (let i = 0; i < 10 && recent.includes(pick); i++) pick = rnd(pool);
  recent.push(pick); const keep = { low: 6, normal: 20, high: 60 }[vary] || 20; while (recent.length > keep) recent.shift();
  // a little interjection in her own voice now and then (swearing only when allowed)
  const cuss = LN.CUSS && LN.CUSS[g.personality] && LN.CUSS[g.personality][lang];
  if (cuss && EMO.has(kind) && !/[!?]\s*$/.test(String(pick).slice(0, 2)) && Math.random() < (vary === 'high' ? 0.3 : vary === 'normal' ? 0.12 : 0)) pick = rnd(cuss) + ' ' + pick;
  return fill(pick, v);
}
Chibi.line = line;
// faces only some looks have, and the nearest face for looks without them
const EXPR_FALL = { excited: 'laugh', blush: 'happy', wink: 'smug', annoyed: 'pout', cry: 'sad', scared: 'worried', knocked: 'surprised', yawn: 'blink', content: 'happy',
  proud: 'smug', embarrassed: 'worried', confused: 'worried', think: 'worried', curious: 'surprised', shocked: 'surprised', grumpy: 'pout', bored: 'sleepy', deadpan: 'sleepy' };
const EMO = new Set(['hurt', 'hurtBig', 'lowHp', 'nat1', 'nat20', 'crit', 'bigHit', 'saveFail', 'dying', 'fightEnd']);
// how much she swears: clean, salty (mild) or unfiltered (strong, never sexual)
Chibi.language = () => { const g = Chibi.cfg(); return g.language || (g.uncensored ? 'unfiltered' : 'clean'); };

/* ---------- the gamemaster ---------- */
let gm = null, lastSpoke = 0, lastIdle = now(), lastInput = now(), nextThink = 0, lastFriend = 0, stay = false, follow = false;
const befriend = (n) => { if (now() - lastFriend < 20000) return; lastFriend = now(); const g = Chibi.cfg(), before = level(); g.friendship = Math.min(999, g.friendship + n); Chibi.save(true); if (level() > before && gm) setTimeout(() => gm.say(rnd(['We’re getting close, huh? ♥', 'Friendship level up! ♥', 'I like you more every day. ♥']), { expr: 'love', ms: 2500 }), 1200); };
const say = (text, opts) => { if (gm && text) { lastSpoke = now(); if (gm.librarySuspended) { window.MascotRework?.speech(text,opts); return; } gm.say(text, opts); } };
Chibi.say = say;
Chibi.hush = () => gm && gm.hush();

const gmHooks = {
  menu: (s, e) => openMenu(e, gmMenu()),
  dbl: () => openChat(),
  poked: (s) => {
    if (s.napping) { s.wake(); return; } befriend(1);
    const e = rnd(['surprised', 'pout', 'happy', 'annoyed', 'wink']); s.setExpr(e, 1800, 'stand');
    // cross pokes get her poked animation; surprised and happy ones play that feeling's own animation
    if (e === 'pout' || e === 'annoyed' ? !s.react('poked') : !s.seqMs(e)) s.jump();
    say(line('poke'));
  },
  petted: (s) => { befriend(2); s.floaty('♥'); if (s.napping) return; s.react('pet', 900); const e = rnd(['love', 'blush', 'happy']); s.setExpr(e, 2600, 'stand'); if (now() - lastSpoke > 4000) say(line('pet'), { expr: e, ms: 2600 }); },
  picked: (s) => { s.hush(); s.setExpr('surprised', 0, 'held'); say(line('held'), { expr: 'surprised', pose: 'held' }); },
  dizzy: (s) => { s.setExpr('dizzy', 0, 'held'); say(line('dizzy'), { expr: 'dizzy', pose: 'held' }); },
  dropped: (s) => { const dz = s.expr === 'dizzy'; s.setExpr(dz ? 'dizzy' : 'pout', dz ? 2600 : 1600, 'stand'); setTimeout(() => { if (!s.talking) say(line('drop')); }, 450); },
  woke: () => setTimeout(() => say(line('wake')), 300),
};
function openChat() { if (window.UI.ensurePanel) window.UI.ensurePanel('gm'); setTimeout(() => { const i = document.querySelector('[data-gm-input]'); if (i) i.focus(); }, 80); }

/* reactions to the game */
const MAJOR = new Set(['dying', 'revived', 'levelUp', 'nat20', 'nat1', 'crit', 'lowHp', 'transform', 'hurtBig', 'save', 'fightStart', 'fightEnd', 'rest']);
const RANK = ['dying', 'revived', 'levelUp', 'lowHp', 'transform', 'hurtBig', 'save', 'expiring', 'fightStart', 'fightEnd', 'rest', 'healed', 'hurt', 'buff', 'used', 'round'];
const FACE = { dying: ['scared', 6000], revived: ['cry', 3500, 'cheer'], levelUp: ['excited', 3500, 'cheer'], nat20: ['excited', 3000, 'cheer'], nat1: ['annoyed', 2400], crit: ['excited', 2600, 'cheer'], bigHit: ['surprised', 2400], saveWin: ['proud', 2200], saveFail: ['worried', 2400], lowHp: ['worried', 5000], transform: ['laugh', 3500, 'cheer'], hurtBig: ['wince', 2200], hurt: ['worried', 1600], healed: ['happy', 2200], buff: ['happy', 1800], used: ['happy', 1200], fightStart: ['surprised', 1600], fightEnd: ['laugh', 3000, 'cheer'], save: ['worried', 2600], expiring: ['surprised', 2000], rest: ['sleepy', 3000], round: ['neutral', 0] };
const gap = () => ({ quiet: Infinity, normal: 9000, chatty: 4000 })[Chibi.cfg().chatter] || 9000;
Chibi.notice = (ev) => {
  if (!gm || !ev || !ev.length) return;
  const found = {}; let thing = '';
  const ch = window.App.ch, V = window.App.V, E = window.Engine;
  const hp = ch && E && E.healthPool ? E.healthPool(ch) : null;
  for (const e of ev) {
    if (e.type === 'sound') { const k = { big: 'transform', on: 'buff', use: 'used', round: 'round', hit: 'hurt', heal: 'healed', rest: 'rest', end: 'fightEnd' }[e.s]; if (k) found[k] = true; }
    else if (e.type === 'toast') {
      const t = String(e.text || '');
      if (/ ends next round/i.test(t)) { found.expiring = true; thing = t.replace(/ ends next round.*$/i, ''); }
      else if (/^Round 1$/.test(t) && /Encounter started/i.test(e.sub || '')) found.fightStart = true;
      else if (/has its own hotbar now/i.test(t)) found.transform = true;
      if (!thing && t && !/^Round /.test(t)) thing = t.replace(/!$/, '').replace(/ has its own hotbar now.*$/i, '');
    } else if (e.type === 'save') found.save = true;
    else if (e.type === 'float' && hp && e.pool === hp.id && e.kind === 'loss') {
      const n = Number(String(e.text || '').replace(/[^\d.]/g, '')) || 0, max = V && V.pools[hp.id] ? V.pools[hp.id].max : 0;
      found.hurt = true; if (max && n >= max * 0.2) found.hurtBig = true;
    }
  }
  if (hp && V && V.pools[hp.id] && (found.hurt || found.hurtBig)) { const p = V.pools[hp.id]; if (p.cur > 0 && p.cur / Math.max(1, p.max) <= 0.25) found.lowHp = true; }
  // dying and coming back: HP crossing zero either way
  if (hp && V && V.pools[hp.id]) { const cur = V.pools[hp.id].cur; if (cur <= 0 && (found.hurt || found.hurtBig)) found.dying = true; if (lastHp !== null && lastHp <= 0 && cur > 0) found.revived = true; lastHp = cur; }
  const kind = RANK.find((k) => found[k]); if (!kind) return;
  react(kind, thing);
};
let lastHp = null;
// how she reacts to a moment: a face, maybe a hop, then a line (or a fresh one from the AI)
function react(kind, thing) {
  if (!gm) return;
  lastInput = now();
  if (gm.librarySuspended) { window.MascotRework?.reaction(kind); return; }
  if (gm.napping) gm.wake(true);
  Pets.react(kind);
  const f = FACE[kind];
  if (f && f[1]) gm.setExpr(f[0], f[1], f[2] || 'stand');
  if (['nat20', 'crit', 'levelUp', 'revived', 'fightEnd'].includes(kind) && gm.seqInfo('victory-cheer') && !gm.held && gm.mode !== 'thrown' && gm.mode !== 'fall') { gm.activity = null; if (gm.mode === 'walk') gm.stop(); gm.react('victory-cheer', 180); }
  if (kind === 'transform' || kind === 'fightEnd') { if (kind === 'transform' || !gm.seqInfo('victory-cheer')) gm.jump(); remember(kind === 'transform' ? (thing || 'that transformation') : 'that fight', kind); }
  if (kind === 'lowHp' && gm.perch) gm.fall();
  if (!MAJOR.has(kind) && now() - lastSpoke < gap()) return;
  if (Chibi.cfg().chatter === 'quiet' && !MAJOR.has(kind)) return;
  const opts = { expr: f && f[1] ? (f[0] === 'neutral' ? 'talk' : f[0]) : 'talk', pose: f && f[2], ms: f && f[1] };
  if (MAJOR.has(kind) && quip(kind, thing, opts)) return;
  const text = line(kind, { thing });
  if (text) say(text, opts);
}
const MOMENT = { nat20: 'rolled a natural 20', nat1: 'rolled a natural 1', crit: 'landed a confirmed critical hit', bigHit: 'dealt a huge amount of damage', saveWin: 'made a saving throw', saveFail: 'failed a saving throw', dying: 'dropped below 0 HP and is dying', revived: 'came back from the brink', levelUp: 'gained a level', lowHp: 'is nearly out of hit points', hurtBig: 'took a massive hit', transform: 'transformed', fightStart: 'started a fight', fightEnd: 'won a fight', rest: 'is resting', save: 'needs to make a save' };
const bigDmg = (n) => { const ch = window.App.ch, D = window.D35; let lvl = 5; try { if (ch && ch.d35 && D) lvl = D.calcClasses(ch.d35).level || 5; } catch (e) { /* keep 5 */ } return n >= Math.max(30, lvl * 5); };
Chibi.onRoll = (r) => {
  if (!gm || !r || r.secret) return;
  let kind = null, thing = '';
  if (r.kind === 'attack' && r.hits && r.hits.length) {
    const dmg = r.hits.reduce((t, h) => t + ((h.dmg && h.dmg.total) || 0) + ((h.critExtra && h.critExtra.total) || 0), 0);
    if (r.hits.some((h) => h.critExtra)) kind = 'crit'; else if (r.hits.some((h) => h.nat20)) kind = 'nat20'; else if (r.hits.every((h) => h.nat1)) kind = 'nat1';
    if ((!kind || kind === 'crit') && bigDmg(dmg) && Math.random() < 0.5) { kind = 'bigHit'; thing = String(dmg); }
  } else if (r.kind === 'check') {
    if (r.nat20) kind = 'nat20'; else if (r.nat1) kind = 'nat1'; else if (r.dc != null && /save/i.test(r.label || '')) kind = r.total >= r.dc ? 'saveWin' : 'saveFail';
  } else if (r.kind === 'damage' && bigDmg(r.total || 0)) { kind = 'bigHit'; thing = String(r.total); }
  if (kind) react(kind, thing);
};
document.addEventListener('pg:roll', (e) => Chibi.onRoll(e.detail));
document.addEventListener('pg:levelup', () => react('levelUp', ''));
// now and then, a fresh line from the AI in her own voice (only for big moments, only if the player allows it)
let quipBusy = false;
function quip(kind, thing, opts) {
  const g = Chibi.cfg(), ai = window.App && window.App.ai;
  if (!g.aiQuips || !ai || quipBusy || !window.LocalAI || Math.random() > ({ low: 0.15, normal: 0.3, high: 0.5 }[g.variety || 'normal'] || 0.3)) return false;
  quipBusy = true;
  const ch = window.App.ch, what = (ch && ch.name ? ch.name : 'The player') + ' just ' + (MOMENT[kind] || kind) + (thing ? ' (' + thing + ')' : '') + '.';
  const fallback = setTimeout(() => { const t = line(kind, { thing }); if (t) say(t, opts); }, 6000);
  window.LocalAI('React to this moment in one short line, under 16 words, in character. No quotes, no emojis.\n' + what, { system: Chibi.persona(), maxTokens: 60, temperature: 0.9 })
    .then((r) => { const t = String((r && r.text) || '').split('\n')[0].replace(/^["“]|["”]$/g, '').trim(); if (t && t.length < 160) { clearTimeout(fallback); say(t, opts); } })
    .catch(() => {}).finally(() => { quipBusy = false; });
  return true;
}
// who she is, for anything the AI writes as her
Chibi.persona = () => {
  const g = Chibi.cfg(), p = LN.P[g.personality] || LN.P.cheerful, lang = Chibi.language();
  const sampleLines = [].concat(p.samples || [], (p.idle || []).slice(0, 3), (p.nat20 || []).slice(0, 1), (p.hurt || []).slice(0, 1)).map((x) => '- ' + fill(x)).join('\n');
  return 'You are ' + (g.name || 'the gamemaster') + ', a small gamemaster character who lives on the player\'s screen in Pocket Gamemaster, a D&D 3.5 character app. ' +
    'Your personality: ' + p.name + '. ' + p.blurb + ' Stay in that voice. Lines you have said before:\n' + sampleLines + '\n' +
    (lang === 'unfiltered' ? 'You swear freely and roast the player in a playful, teasing way. Never sexual, no slurs, nothing hateful, and never about real-world groups.' : lang === 'salty' ? 'Mild swearing like damn, hell and crap is fine. Never sexual and never cruel.' : 'Keep your language clean.') +
    ' Talk to the player directly and keep it short.';
};
function remember(thing, what) { const g = Chibi.cfg(); g.memories = (g.memories || []).concat({ t: now(), thing: String(thing).slice(0, 60), what }).slice(-20); Chibi.save(true); }

/* what she does when nothing is happening */
function think(t) {
  if (!gm || gm.librarySuspended || gm.held || gm.talking || gm.mode !== 'idle' || t < nextThink || Pets.busy()) return;
  const g = Chibi.cfg();
  nextThink = t + 2500 + Math.random() * 5000;
  if (gm.napping) return;
  if (t - lastInput > 5 * 60000) { gm.nap(); Pets.napWith(); return; }
  if (follow) return;
  const idleGap = { quiet: Infinity, normal: 150000, chatty: 60000 }[g.chatter] || 150000;
  if (t - lastIdle > idleGap && t - lastInput < 3 * 60000) {
    lastIdle = t;
    // when you've gone quiet for a bit she taps on the glass from her side first
    if (t - lastInput > 60000 && !gm.perch && Math.random() < 0.5 && gm.react('tap')) setTimeout(() => say(line('idle')), Math.min(900, gm.seqMs('tap') * 0.6));
    else say(line('idle'));
    return;
  }
  if (window.ChibiLife && window.ChibiLife.gmThink(t, !g.roam || stay)) return;
  if (!g.roam || stay) return;
  const fighting = window.App.ch && window.App.ch.combat && window.App.ch.combat.inCombat;
  const r = Math.random();
  if (fighting) { if (r < 0.15) gm.walkTo(gm.minX() + Math.random() * 180); return; }
  if (r < 0.4) { if (gm.perch) gm.fall(); else gm.walkTo(Math.random() * gm.maxX()); }
  else if (r < 0.58 && !gm.perch) gm.tryPerch();
  else if (r < 0.68 && gm.look.type === 'shimeji') { gm.sitAction = rnd(['Sit', 'SitAndLookUp', 'SitAndSpinHeadAction']); gm.sitUntil = t + 5000 + Math.random() * 6000; }
  else if (r < 0.74) { gm.setExpr('happy', 3200, 'flute'); gm.floaty(['♪', '♫', '♬'], 4); Pets.dance(); }
  else if (r < 0.79 && gm.look.type === 'drawn') gm.setExpr('talk', 4000, 'book');
  else if (r < 0.92) Pets.interact();
}

/* ---------- companion pets (switched off for now; the code stays for later) ---------- */
const PETS_ON = false;
Chibi.petsOn = () => PETS_ON;
const Pets = (Chibi.Pets = {});
let pets = []; let scene = null;
const petCfg = (s) => Chibi.cfg().pets.find((p) => p.id === s.petId) || {};
Pets.list = () => pets;
Pets.busy = () => !!scene;
function newPetCfg(key, name) { return { id: 'p' + now().toString(36) + Math.random().toString(36).slice(2, 5), key, name: name || 'Buddy', size: 'medium', mood: { hunger: 30, energy: 80, affection: 50, mischief: 20 }, kind: '' }; }
function moodOf(s) { const p = petCfg(s); p.mood = Object.assign({ hunger: 30, energy: 80, affection: 50, mischief: 20 }, p.mood || {}); return p.mood; }
const petHooks = {
  menu: (s, e) => openMenu(e, petMenu(s)),
  poked: (s) => { const m = moodOf(s); if (s.napping) { s.wake(true); m.affection -= 2; s.emote('💢', 1200); creature(s.kind, 'grumpy'); return; } s.jump(); creature(s.kind, m.affection > 50 ? 'happy' : 'grumpy'); s.emote(m.affection > 50 ? '♪' : '💢', 1200); m.mischief += 3; Chibi.save(true); },
  petted: (s) => { if (window.ChibiLife) window.ChibiLife.cared(s); const m = moodOf(s); m.affection = Math.min(100, m.affection + 4); m.mischief = Math.max(0, m.mischief - 3); s.floaty('♥'); creature(s.kind, 'happy'); Chibi.save(true); },
  picked: (s) => { creature(s.kind, 'grumpy'); s.emote('!', 1200); },
  dropped: (s) => { s.emote('💢', 1000); moodOf(s).mischief += 4; },
  dizzy: (s) => { s.emote('💫', 2000); },
};
Pets.mount = async () => {
  if (!PETS_ON) { for (const s of pets) s.remove(); pets = []; return; }
  const g = Chibi.cfg();
  const keep = new Set(g.pets.map((p) => p.id));
  for (const s of pets.filter((x) => !keep.has(x.petId))) s.remove();
  pets = pets.filter((x) => keep.has(x.petId));
  if (g.hidden || !g.setup) { for (const s of pets) s.remove(); pets = []; return; }
  for (const pc of g.pets.slice(0, 3)) {
    let s = pets.find((x) => x.petId === pc.id);
    if (!s) { s = new Sprite('pet', Object.assign({ cfg: () => pc }, petHooks)); s.petId = pc.id; pets.push(s); s.y = s.floorY(); s.x = (gm ? gm.x + gm.w() + 20 : 200) + pets.length * 110 + Math.random() * 120; }
    if (s.lookKey !== pc.key) { s.lookKey = pc.key; await s.setLook(pc.key); }
    s.kind = pc.kind || KIND(s.look.name || pc.name);
    s.resize(); s.applyFrame(true);
  }
};
Pets.add = async (key, name) => { const g = Chibi.cfg(); if (g.pets.length >= 3) return false; g.pets.push(newPetCfg(key, name)); Chibi.save(); await Pets.mount(); const s = pets[pets.length - 1]; if (s && gm) { s.x = clamp(gm.x - s.w() - 10, s.minX(), s.maxX()); s.emote('♥', 1600); creature(s.kind, 'happy'); } return true; };
Pets.remove = async (id) => { const g = Chibi.cfg(); g.pets = g.pets.filter((p) => p.id !== id); Chibi.save(); await Pets.mount(); };
// moods drift over time; how the player treats a pet shapes it
function drift(dtMin) {
  for (const s of pets) {
    const m = moodOf(s);
    m.hunger = clamp(m.hunger + dtMin * 1.2, 0, 100);
    m.energy = clamp(m.energy + (s.napping ? 4 : -0.6) * dtMin, 0, 100);
    m.mischief = clamp(m.mischief + dtMin * (m.affection < 40 ? 2 : 0.8), 0, 100);
    if (now() - lastInput > 10 * 60000) m.affection = clamp(m.affection - dtMin * 0.3, 0, 100);
    if (s.napping && m.energy >= 95 && !scene) s.wake(true);
  }
}
function petThink(t) {
  for (const s of pets) {
    if (s.held || s.mode !== 'idle' || s.busy || t < (s.nextThink || 0)) continue;
    s.nextThink = t + 2000 + Math.random() * 5000;
    if (s.napping || scene) continue;
    if (window.ChibiLife && window.ChibiLife.petThink(s, t)) continue;
    const m = moodOf(s), r = Math.random();
    if (m.energy < 15) { s.nap(); continue; }
    const fighting = window.App.ch && window.App.ch.combat && window.App.ch.combat.inCombat;
    if (fighting && gm) { if (Math.abs(s.x - gm.x) > 140) s.walkTo(gm.x + (Math.random() < 0.5 ? -1 : 1) * (gm.w() * 0.6)); continue; }
    if (r < 0.45) s.walkTo(Math.random() * s.maxX());
    else if (r < 0.6 && !s.perch) s.tryPerch();
    else if (r < 0.7 && s.look.type === 'shimeji') { s.sitAction = rnd(['Sit', 'SitAndLookUp']); s.sitUntil = t + 4000 + Math.random() * 6000; }
    else if (r < 0.75) { creature(s.kind, m.affection > 50 ? 'happy' : 'grumpy'); }
    else if (r < 0.82 && pets.length > 1) { const o = rnd(pets.filter((x) => x !== s)); if (o && !o.napping) { s.walkTo(o.x, 1.8); setTimeout(() => { if (!o.held) o.walkTo(o.x > s.x ? o.maxX() : o.minX(), 1.8); }, 400); } }
  }
}
Pets.react = (kind) => {
  for (const s of pets) {
    if (s.held) continue;
    if (['transform', 'fightEnd', 'healed'].includes(kind)) { if (s.napping) s.wake(true); s.jump(); s.emote('♪', 1400); creature(s.kind, 'happy'); }
    else if (kind === 'lowHp' && gm) { if (s.napping) s.wake(true); s.walkTo(gm.x + (s.x < gm.x ? -s.w() * 0.7 : gm.w() * 0.7), 1.6); s.emote('💧', 2000); }
    else if (kind === 'hurtBig') { s.emote('!', 1200); }
    else if (kind === 'fightStart') { if (s.napping) s.wake(true); s.emote('!', 1200); creature(s.kind); }
  }
};
Pets.dance = () => { for (const s of pets) if (!s.napping && !s.held) { [0, 500, 1000, 1500].forEach((d) => setTimeout(() => s.jump(), d)); s.emote('♪', 2200); } };
Pets.napWith = () => { for (const s of pets) if (!s.held && gm) { s.walkTo(gm.x + (s.x < gm.x ? -s.w() * 0.6 : gm.w() * 0.6)); s.arrive = () => s.nap(); } };

/* interactions between her and the pets; moods decide what happens */
const SNACK = { bird: '🌰', cat: '🐟', dragon: '💎', dog: '🦴', blob: '🍬', critter: '🍪' };
Pets.interact = (forced) => {
  if (!gm || scene || !pets.length) return false;
  const awake = pets.filter((s) => !s.napping && !s.held && !(window.ChibiLife && window.ChibiLife.sulking(s)));
  if (!awake.length) return false;
  const s = rnd(awake), m = moodOf(s);
  const opts = [];
  if (m.hunger > 55) opts.push('feed', 'feed');
  if (m.mischief > 60 && m.affection < 60) opts.push('chase', 'chase');
  if (m.mischief > 40) opts.push('chase', 'steal');
  if (m.energy < 35) opts.push('nap');
  if (m.affection > 55) opts.push('perch', 'fetch', 'peek');
  opts.push('fetch', 'peek', 'perch', 'dance');
  if (s.kind === 'dragon' || /phoenix/i.test(s.look.name || '')) opts.push('sneeze');
  const which = forced || rnd(opts);
  const run = { feed, chase, nap: napTogether, perch: perchOnHead, fetch, peek, dance: () => { gm.setExpr('happy', 3200, 'flute'); gm.floaty(['♪', '♫', '♬'], 4); Pets.dance(); }, sneeze, steal }[which];
  if (!run) return false;
  run(s, m);
  return true;
};
const end = (ms) => setTimeout(() => { scene = null; }, ms || 0);
function feed(s, m) {
  scene = 'feed'; gm.walkTo(s.x + (gm.x < s.x ? -gm.w() * 0.7 : s.w() * 0.7));
  gm.arrive = () => { gm.dir = s.x > gm.x ? 1 : -1; gm.emote(SNACK[s.kind] || '🍪', 2000); say(line('feed') || 'Snack time!', { expr: 'happy', ms: 2200 }); setTimeout(() => { s.emote('♥', 1800); creature(s.kind, 'happy'); m.hunger = 0; m.affection = Math.min(100, m.affection + 3); m.energy = Math.max(0, m.energy - 15); if (m.energy < 50) setTimeout(() => s.nap(), 1500); Chibi.save(true); end(1800); }, 900); };
}
function chase(s, m) {
  scene = 'chase';
  if (gm.perch) gm.fall();
  s.emote('💢', 1600); creature(s.kind, 'grumpy');
  setTimeout(() => {
    say(rnd(['Eek! Not again!', 'Nooo, stay back!', 'Why is it always me?!']), { expr: 'surprised', ms: 3000 });
    const away = gm.x < box().width / 2 ? gm.maxX() : gm.minX();
    gm.walkTo(away, 2.4); s.following = gm; s.mode = 'walk'; s.speed = 2.1; s.el.classList.add('walking');
    gm.arrive = () => {
      // she hides behind a box until it gives up or finds her
      const pans = gm.panels();
      gm.hide(true); gm.emote('💦', 2600);
      if (pans.length) { const pick = pans.reduce((a, b) => (Math.abs(b.r.left - gm.x) < Math.abs(a.r.left - gm.x) ? b : a)); const bb = box(); gm.hopTo(clamp(pick.r.left - bb.left + 20, gm.minX(), gm.maxX()), gm.perchY(pick.r) + gm.h() * 0.55, { el: pick.p, dx: 20 }); }
      setTimeout(() => {
        s.following = null; s.stop();
        const found = Math.random() < 0.5;
        if (found) { s.walkTo(gm.x, 1.5); s.emote('!', 1400); setTimeout(() => { gm.hide(false); gm.fall(); say(rnd(['Okay okay, you found me!', 'Hmph. Good nose.', 'Truce? Truce!']), { expr: 'pout', ms: 2200 }); m.mischief = 10; m.affection += 2; end(2000); }, 900); }
        else { s.emote('?', 1600); creature(s.kind); setTimeout(() => { s.walkTo(Math.random() * s.maxX()); gm.hide(false); gm.fall(); say(rnd(['Phew… it gave up.', 'Safe! I think.', 'Ninja skills!']), { expr: 'smug', ms: 2200 }); m.mischief = 15; end(1600); }, 1500); }
      }, 2600);
    };
  }, 700);
}
function napTogether(s) { scene = 'nap'; s.walkTo(gm.x + (s.x < gm.x ? -s.w() * 0.5 : gm.w() * 0.5)); s.arrive = () => { s.nap(); gm.setExpr('sleepy', 2000); say(line('nap'), { expr: 'sleepy', ms: 1800 }); setTimeout(() => { gm.nap(); end(400); }, 1800); }; }
function perchOnHead(s) {
  if (s.h() > gm.h() * 0.75 || gm.perch) { fetch(s, moodOf(s)); return; }
  scene = 'perch'; s.walkTo(gm.x + (gm.w() - s.w()) / 2);
  s.arrive = () => { s.hopTo(gm.x + (gm.w() - s.w()) / 2, gm.y - s.h() * 0.9, { on: gm }); s.arrive = () => { s.perch = { on: gm }; gm.setExpr('happy', 2500); say(rnd(['Hey, I’m not a perch! …Okay, you can stay.', 'Comfy up there?', 'Hat buddy!']), { expr: 'happy', ms: 2500 }); setTimeout(() => { if (s.perch && s.perch.on) { s.perch = null; s.fall(); } end(800); }, 8000); }; };
}
function fetch(s, m) {
  scene = 'fetch';
  const die = document.createElement('div'); die.className = 'chibi-die'; die.textContent = '🎲'; root.appendChild(die);
  const fy = gm.floorY() + gm.h() - 26, x0 = gm.x + gm.w() / 2, x1 = clamp(x0 + (x0 < box().width / 2 ? 1 : -1) * (240 + Math.random() * 260), 20, box().width - 40);
  say(rnd(['Fetch! Go get it!', 'Catch the d20!', 'Natural 20 throw!']), { expr: 'happy', ms: 1600 });
  let t = 0; const fly = setInterval(() => { t = Math.min(1, t + 0.04); die.style.transform = 'translate(' + (x0 + (x1 - x0) * t) + 'px,' + (fy - 40 - Math.sin(Math.PI * t) * 120) + 'px) rotate(' + t * 720 + 'deg)'; if (t >= 1) clearInterval(fly); }, 16);
  setTimeout(() => {
    s.walkTo(x1 - s.w() / 2, 1.8);
    s.arrive = () => {
      die.remove(); s.carry = true; s.emote('🎲', 1500);
      const runOff = m.mischief > 50 && Math.random() < 0.6;
      if (runOff) { s.walkTo(x1 < box().width / 2 ? s.minX() : s.maxX(), 1.8); say(rnd(['Hey! Bring that back!', 'That’s MY d20!', 'Thief!']), { expr: 'pout', ms: 2000 }); s.arrive = () => { s.carry = false; s.emote('♪', 1200); m.mischief = 20; end(800); }; }
      else { s.walkTo(gm.x + (s.x < gm.x ? -s.w() * 0.6 : gm.w() * 0.6), 1.4); s.arrive = () => { s.carry = false; s.emote('♥', 1400); creature(s.kind, 'happy'); say(rnd(['Good job!', 'Who’s a good buddy?', 'Perfect retrieve!']), { expr: 'happy', ms: 1800 }); m.affection = Math.min(100, m.affection + 3); m.energy -= 8; end(800); }; }
    };
  }, 900);
}
function peek(s) {
  scene = 'peek';
  const pans = gm.panels(); if (!pans.length) { scene = null; return; }
  const pick = rnd(pans), bb = box();
  gm.hide(true); gm.hopTo(clamp(pick.r.left - bb.left + 16, gm.minX(), gm.maxX()), gm.perchY(pick.r) + gm.h() * 0.55, { el: pick.p, dx: 16 });
  setTimeout(() => { gm.hide(false); gm.fall(); gm.emote('!', 1200); say(rnd(['Peekaboo!', 'Boo!', 'Surprise!']), { expr: 'laugh', ms: 1800 }); s.jump(); s.emote('!', 1200); creature(s.kind); moodOf(s).affection += 2; end(1200); }, 2600);
}
function sneeze(s) { scene = 'sneeze'; s.walkTo(gm.x + (s.x < gm.x ? -s.w() * 0.4 : gm.w() * 0.4)); s.arrive = () => { s.emote('💥', 1200); creature(s.kind, 'grumpy'); setTimeout(() => { gm.el.classList.add('sooty'); gm.sooty = now() + 6000; say(rnd(['Pfft! *cough* …Really?', 'My hair! My beautiful hair!', 'Bless you. Ugh.']), { expr: 'pout', ms: 3000 }); end(2500); }, 300); }; }
function steal(s, m) {
  scene = 'steal'; s.walkTo(gm.x + (s.x < gm.x ? -s.w() * 0.3 : gm.w() * 0.3), 1.5);
  s.arrive = () => { s.emote('🎀', 2600); gm.emote('!', 1200); say(rnd(['Hey! Give that back!', 'My accessory!', 'You little gremlin!']), { expr: 'pout', ms: 2400 }); s.walkTo(s.x < box().width / 2 ? s.maxX() : s.minX(), 2); gm.following = s; gm.mode = 'walk'; gm.speed = 1.9; gm.el.classList.add('walking'); setTimeout(() => { gm.following = null; gm.stop(); s.stop(); s.emote('♪', 1200); say(rnd(['Got it back! Hmph.', 'Thank you very much.', 'Finally!']), { expr: 'smug', ms: 1800 }); m.mischief = 10; end(1200); }, 3800); };
}

Chibi._gm = () => gm; Chibi._pets = () => pets; Chibi.moodOf = moodOf; Chibi.petCfg = petCfg; Chibi.creature = creature; Chibi.box = box; Chibi.befriend = befriend; Chibi.scene = (v) => { if (v !== undefined) scene = v; return scene; };

/* ---------- right-click menus ---------- */
let menu = null;
function closeMenu() { if (menu) { menu.remove(); menu = null; } }
function openMenu(e, items) {
  closeMenu();
  const b = box();
  menu = document.createElement('div'); menu.className = 'chibi-menu';
  menu.innerHTML = items.map((it) => it.head ? '<div class="cm-h">' + it.head + '</div>' : '<button type="button" data-i="' + items.indexOf(it) + '">' + esc(it.label) + '</button>').join('');
  root.appendChild(menu);
  const mw = menu.offsetWidth, mh = menu.offsetHeight;
  menu.style.left = clamp(e.clientX - b.left, 6, b.width - mw - 6) + 'px';
  menu.style.top = clamp(e.clientY - b.top - mh, 6, b.height - mh - 6) + 'px';
  menu.onclick = (ev) => { const k = ev.target.closest('[data-i]'); if (!k) return; const it = items[Number(k.dataset.i)]; closeMenu(); if (it && it.fn) it.fn(); };
}
document.addEventListener('pointerdown', (e) => { if (menu && !menu.contains(e.target)) closeMenu(); }, true);
function gmMenu() {
  const g = Chibi.cfg();
  return [{ head: esc(g.name || 'Your gamemaster') + ' <small>♥ ' + level() + '</small>' },
    { label: 'Talk to ' + (g.name || 'her'), fn: () => { openChat(); say(rnd(['Ask me anything!', 'What’s up?', 'I’m listening!'])); } },
    { label: follow ? 'Stop following my mouse' : 'Follow my mouse', fn: () => { follow = !follow; gm.following = follow ? () => mouseX - gm.w() / 2 : null; if (follow) { gm.perch = null; gm.mode = 'walk'; gm.speed = 2.2; gm.caught = false; gm.el.classList.add('walking'); if (gm.react('notice')) gm.waitUntil = now() + gm.seqMs('notice'); } else { gm.speed = 1; gm.stop(); } } },
    { label: gm.napping ? 'Wake up' : 'Take a nap', fn: () => { if (gm.napping) gm.wake(); else { say(line('nap'), { expr: 'sleepy' }); setTimeout(() => gm.nap(), 1800); } } },
    { label: stay ? 'Walk around again' : 'Stay right here', fn: () => { stay = !stay; say(stay ? 'Okay, I’ll stay put!' : 'Yay, exploring!'); } },
    ...[['wave', 'Wave hello'], ['read', 'Read a book'], ['yawn', 'Show sleepy yawn'], ['curious', 'Look curious'], ['idle-alt', 'Try a different idle'], ['flute', 'Play a magical flute tune'], ['flute-sway', 'Play a flute melody'], ['flute-dance', 'Play a lively flute tune'], ['victory-cheer', 'Show celebration']].filter(([n]) => gm.seqInfo(n)).map(([n, label]) => ({ label, fn: () => { if (!window.ChibiLife?.perform(n)) window.UI.toast({text:'Performance unavailable', sub:'Finish combat or release her first.'}); } })),
    { label: 'Play a game', fn: () => window.Games && window.Games.open() },
    !PETS_ON ? null : pets.length ? { label: 'Play with ' + (petCfg(pets[0]).name || 'the pet'), fn: () => Pets.interact() } : { label: 'Get a companion pet…', fn: () => Chibi.setup(true, 'pets') },
    window.ChibiLife && window.ChibiLife.openHouse ? { label: 'Visit her home', fn: () => window.ChibiLife.openHouse() } : null,
    { label: 'Show me around', fn: () => Chibi.tour() },
    { label: 'Change her look, name or personality…', fn: () => Chibi.setup(true) },
    { label: 'Hide her for now', fn: () => { g.hidden = true; Chibi.save(); Chibi.mount(); window.UI.toast({ text: (g.name || 'She') + ' is hiding', sub: 'Bring her back from Settings → Your gamemaster (the palette button).', icon: 'crystal-ball' }); } }].filter(Boolean);
}
function petMenu(s) {
  const p = petCfg(s);
  return [{ head: esc(p.name || 'Companion') },
    { label: 'Feed ' + (p.name || 'it'), fn: () => { if (window.ChibiLife) { window.ChibiLife.cared(s); window.ChibiLife.cared(s); } const m = moodOf(s); s.emote(SNACK[s.kind] || '🍪', 1500); setTimeout(() => { s.emote('♥', 1500); creature(s.kind, 'happy'); m.hunger = 0; m.affection = Math.min(100, m.affection + 5); Chibi.save(true); }, 700); } },
    { label: 'Toss a ball', fn: () => { if (gm) { scene = null; fetch(s, moodOf(s)); } } },
    { label: s.napping ? 'Wake up' : 'Tuck in for a nap', fn: () => { if (s.napping) s.wake(true); else { s.nap(); s.floaty('z', 3); } } },
    gm ? { label: 'Play with ' + (Chibi.cfg().name || 'her'), fn: () => Pets.interact() } : null,
    { label: 'Rename or change…', fn: () => Chibi.setup(true, 'pets') },
    { label: 'Send home', fn: () => Pets.remove(s.petId) }].filter(Boolean);
}

/* ---------- loop ---------- */
let frameId = 0, lastT = 0, lastDrift = now(), mouseX = 200;
function loop(ts) {
  frameId = requestAnimationFrame(loop);
  const dt = Math.min(0.05, (ts - (lastT || ts)) / 1000); lastT = ts;
  const t = now();
  if (gm && !gm.librarySuspended) gm.tick(dt, t);
  for (const s of pets) s.tick(dt, t);
  if (t - lastDrift > 30000) { drift((t - lastDrift) / 60000); lastDrift = t; Chibi.save(true); }
  think(t); petThink(t);
  if (window.ChibiLife) window.ChibiLife.tick(dt, t);
  if (spotEl) placeSpot();
}
window.addEventListener('pointermove', (e) => { if (!root) return; mouseX = e.clientX - box().left; lastInput = now(); if (dragging) dragging.onDragMove(e); }, { passive: true });
window.addEventListener('keydown', () => { lastInput = now(); }, { passive: true });
window.addEventListener('resize', () => { if (gm) gm.resize(); });

/* ---------- mount ---------- */
Chibi.mount = async () => {
  if (Chibi.off()) { if (gm) { gm.remove(); gm = null; } window.MascotRework?.sync(); return; }
  root = document.getElementById('app') || document.body;
  const g = Chibi.cfg();
  if (g.hidden || !g.setup) { if (gm) { gm.remove(); gm = null; } await Pets.mount(); window.MascotRework?.sync(); return; }
  if (!gm) { gm = new Sprite('gm', gmHooks); gm.x = Math.max(4, box().width * 0.08); gm.y = gm.floorY(); }
  if (gm.lookKey !== g.mascot) { gm.lookKey = g.mascot; await gm.setLook(g.mascot); }
  gm.resize(); gm.draw(true);
  await Pets.mount();
  if (!frameId) frameId = requestAnimationFrame(loop);
  window.MascotRework?.sync();
};
Chibi.sprite = () => gm;
// Library form shares the same settings, name, friendship and dialogue state as the chibi.
Chibi.setLibraryMode = (enabled) => {
  if (!gm || !!gm.librarySuspended === !!enabled) return;
  gm.librarySuspended = !!enabled;
  if (enabled) {
    closeMenu();
    if (dragging === gm) dragging = null;
    if (gm.drag) { try { gm.art.releasePointerCapture(gm.drag.pointerId); } catch (_) {} }
    gm.drag=null; gm.held=false; gm.hush(); gm.stop(); gm.mode='idle'; gm.perch=null; gm.hop=null; gm.arrive=null;
    gm.following=null; follow=false; gm.activity=null; gm.reactUntil=0; gm.outroUntil=0; gm.landUntil=0;
    gm.btnSit=null; gm.peeking=false; gm.rot=0; gm.sitUntil=0; gm.hide(false); gm.wake(true);
    gm.el.classList.remove('held','walking','thrown','hiding');
  } else {
    gm.mode='idle'; gm.perch=null; gm.activity=null; gm.x=clamp(gm.x,gm.minX(),gm.maxX()); gm.y=gm.floorY(); gm.setExpr('neutral',0,'stand');
    gm.el.style.transform='translate('+Math.round(gm.x)+'px,'+Math.round(gm.y)+'px)';
    if (motionOn()) gm.react('wave');
    nextThink=now()+3500;
  }
  gm.el.classList.toggle('library-suspended',!!enabled);
  gm.el.setAttribute('aria-hidden',String(!!enabled));
};

/* ---------- the gamemaster chat hooks ---------- */
Chibi.thinking = (on) => {
  if (!gm) return;
  if (gm.librarySuspended) { window.MascotRework?.thinking(on); return; }
  if (on) { if (gm.napping) gm.wake(true); gm.stop(); gm.setExpr('talk', 0, 'book'); gm.emote('📖', 4000); say(line('thinking'), { expr: 'talk', pose: 'book' }); }
  else gm.setExpr('happy', 1800, 'stand');
};
Chibi.answered = (text) => { if (!gm) return; befriend(1); const first = String(text || '').split(/(?<=[.!?])\s/)[0].slice(0, 140); say(first && first.length > 8 ? first : line('answered'), { expr: 'talk' }); };
Chibi.noBrain = () => say(line('noBrain'), { expr: 'worried', ms: 3000 });

/* ---------- greeting and seasons ---------- */
function season() {
  const d = new Date(), m = d.getMonth() + 1, day = d.getDate();
  const ch = window.App.ch, bday = ch && ch.bio && ch.bio.birthday ? String(ch.bio.birthday).slice(5, 10) : '';
  if (bday && bday === String(m).padStart(2, '0') + '-' + String(day).padStart(2, '0')) return { emote: '🎉', line: 'Happy birthday, {pc}! Party hat on!' };
  if (m === 10 && day >= 20) return { emote: '🎃', line: 'Spooky season! Boo!' };
  if (m === 12 || (m === 1 && day <= 6)) return { emote: '❄', line: 'It’s snowing in the app! Cozy season!' };
  return null;
}
Chibi.greet = () => {
  if (!gm) return;
  const h = new Date().getHours(), sz = season();
  const kind = h >= 5 && h < 11 && Math.random() < 0.5 ? 'morning' : h >= 21 && Math.random() < 0.5 ? 'night' : h < 5 && Math.random() < 0.6 ? 'late' : 'greet';
  gm.setExpr('happy', 2500, 'wave');
  setTimeout(() => say(sz && Math.random() < 0.5 ? fill(sz.line) : line(kind), { expr: 'happy', pose: 'wave', ms: 2600 }), 700);
  if (sz) setTimeout(() => { gm.emote(sz.emote, 4000); for (const s of pets) s.emote(sz.emote, 4000); }, 1200);
};

/* ---------- tour ---------- */
const TOUR = [
  ['#cmd', 'This is the command bar (Ctrl+K). Type things like “rage”, “take 12”, “go to spells” or “rules grapple”, or ask me a question ending in “?”.'],
  ['#dock .hotbar', 'Your hotbar! Click to use an ability. Drag abilities onto it, and flip pages with [ and ].'],
  ['#rpgNav [data-rpg-group="character"]', 'Open Character, then Feats & features. “All abilities” shows every ability with tags and favourites.'],
  ['#rpgNav [data-rpg-group="library"]', 'Open Library for the rules compendium and your homebrew.'],
  ['#board .qol-find', 'Ctrl+F finds anything on a page, and the chips beside it jump to each section. Right-click anything to ask me about it, or to see why a number is what it is.'],
  ['.lay-bar', 'Every box can be dragged by its title, resized and minimized. Lock them for fights and save layouts here.'],
  ['#rpgNav [data-rpg-group="settings"]', 'Open Settings, then AI brain to download a local model for rules questions and importing documents.'],
  [null, 'That’s the tour! Right-click me any time for options, double-click me to chat, or drag me around. Have fun!'],
];
let spotEl = null;
function placeSpot() {
  const t = spotEl && spotEl.target; if (!t || !t.isConnected) return;
  const r = t.getBoundingClientRect(), b = box();
  Object.assign(spotEl.style, { left: (r.left - b.left - 6) + 'px', top: (r.top - b.top - 6) + 'px', width: (r.width + 12) + 'px', height: (r.height + 12) + 'px' });
}
function spot(sel) {
  if (!spotEl) { spotEl = document.createElement('div'); spotEl.className = 'chibi-spot'; root.appendChild(spotEl); }
  spotEl.target = sel ? document.querySelector(sel) : null; spotEl.hidden = !spotEl.target; placeSpot();
}
Chibi.tour = (i = 0) => {
  if (!gm || Chibi.off()) return;
  if (i === 0 && window.UI.state && window.UI.state.tab !== 'battle') { const b = document.querySelector('#tabs [data-tab="battle"]'); if (b) b.click(); }
  const step = TOUR[i];
  if (!step) { spot(null); Chibi.cfg().tutorialDone = true; Chibi.save(); return; }
  spot(step[0]);
  const t = step[0] && document.querySelector(step[0]);
  if (t) { const r = t.getBoundingClientRect(), b = box(); if (gm.perch) gm.fall(); gm.walkTo(r.left - b.left + r.width / 2 - gm.w() / 2); }
  const last = i === TOUR.length - 1;
  say(step[1], { expr: last ? 'happy' : 'talk', pose: last ? 'wave' : 'stand', actions: last ? [{ label: 'Thanks!', fn: () => Chibi.tour(i + 1) }] : [{ label: 'Next ›', fn: () => Chibi.tour(i + 1) }, { label: 'Skip tour', fn: () => Chibi.tour(TOUR.length) }] });
};

/* ---------- setup and customization ---------- */
const swatches = (key, list, cur) => '<div class="cs-sw">' + list.map((c) => '<button type="button" class="sw' + (String(cur).toLowerCase() === c.toLowerCase() ? ' on' : '') + '" style="background:' + c + '" data-cs="' + key + '" data-v="' + c + '" aria-label="' + c + '"></button>').join('') + '<label class="sw custom" title="Pick any colour"><input type="color" data-cs="' + key + '" value="' + esc(cur) + '"></label></div>';
const seg = (key, obj, cur) => '<div class="cs-seg">' + Object.entries(obj).map(([k, v]) => '<button type="button" class="' + (cur === k ? 'on' : '') + '" data-cs="' + key + '" data-v="' + k + '">' + esc(v) + '</button>').join('') + '</div>';
const NAMES = ['Lyra', 'Mira', 'Nyx', 'Sable', 'Wren', 'Ember', 'Vesper', 'Juniper', 'Kiri', 'Ivy', 'Rune', 'Pip', 'Seren', 'Azalea', 'Moxie'];
const PET_NAMES = ['Biscuit', 'Mochi', 'Pip', 'Ember', 'Noodle', 'Pebble', 'Sprout', 'Gizmo', 'Toast', 'Nimbus'];

Chibi.setup = async (edit, focus) => {
  if (Chibi.off()) return;
  const g = Chibi.cfg();
  const draft = JSON.parse(JSON.stringify({ name: g.name, personality: g.personality, look: g.look, mascot: g.mascot, voice: g.voice, roam: g.roam, chatter: g.chatter, uncensored: g.uncensored, language: g.language || (g.uncensored ? 'unfiltered' : 'clean'), variety: g.variety || 'normal', evocative: g.evocative || 'some', aiQuips: !!g.aiQuips, size: g.size, pets: g.pets }));
  let looks = await LK.list();
  const importing = { role: '', label: '' }; // one import at a time; its button shows progress
  const importBtn = (role, label) => '<button type="button" class="btn sm" data-cs="import" data-role="' + role + '"' + (importing.role ? ' disabled' : '') + '>' + esc(importing.role === role ? importing.label : label) + '</button>';
  const lvl = level();
  const accs = Object.fromEntries(Object.entries(A.ACCESSORIES).filter(([k]) => !((k === 'flower' && lvl < 1) || (k === 'ribbon' && lvl < 2)) || k === draft.look.accessory));
  const lookCard = (l, cur, key) => '<button type="button" class="cs-look' + (cur === l.key ? ' on' : '') + '" data-cs="' + key + '" data-v="' + esc(l.key) + '" title="' + esc(l.credit ? l.name + ' · ' + l.credit : l.name) + '"><span class="cs-thumb">' + (l.type === 'drawn' ? A.svg(draft.look, { expression: 'happy' }) : '<img src="' + esc(l.thumb) + '" alt="">') + '</span><b>' + esc(l.name) + '</b>' + (l.key.startsWith('pack:') ? '<i class="cs-x" data-cs="rmlook" data-v="' + esc(l.key) + '" title="Remove this character">×</i>' : '') + '</button>';
  const preview = () => {
    if (draft.mascot === 'drawn') return A.svg(draft.look, { expression: 'happy', pose: 'wave' });
    const l = looks.find((x) => x.key === draft.mascot); return l ? '<img src="' + esc(l.thumb) + '" alt="">' : '';
  };
  const body = () => {
    const race = A.RACES[draft.look.race] || A.RACES.tiefling, p = LN.P[draft.personality] || LN.P.cheerful, doll = draft.mascot === 'drawn';
    const sample = fill(p.samples[0]).replace(/\{me\}/g, draft.name || 'me');
    return '<div class="cs-wrap"><div class="cs-prev"><div class="cs-art' + (doll ? '' : ' img') + '">' + preview() + '</div><div class="cs-bub">' + esc(sample) + '</div></div><div class="cs-form">' +
      '<div class="sec-title">1. Who she is</div><div class="cs-looks">' + looks.filter((l) => l.role === 'gm').map((l) => lookCard(l, draft.mascot, 'mascot')).join('') + '</div>' +
      '<div class="cs-add">' + importBtn('gm', '＋ Add a gamemaster look') + '<span class="hint">A zip of her pictures (idle.png, happy.png, walk1.png…), a Shimeji zip, or one picture. Plain backgrounds are removed for you.</span><button type="button" class="mini-btn" data-cs="getmore">Open shimeji.org</button></div>' +
      '<details class="cs-karvi"><summary>Making her in KarviMovix (move checklist)</summary><p class="hint">Animate each move, export it as a GIF (or a PNG sequence in a folder) named after the move, zip them together and add the zip above. Moves you skip just use her standing pose.</p><ul class="karvi-list">' + [['idle', 'Standing and breathing (loops; the most important one)'], ['talk', 'Talking (mouth moving)'], ['blink', 'Blinking'], ['walk', 'Walking (loops)'], ['run', 'Running'], ['happy', 'Happy'], ['laugh', 'Laughing'], ['cheer', 'Cheering (natural 20s, level ups)'], ['sad', 'Sad'], ['cry', 'Crying'], ['angry', 'Angry'], ['surprised', 'Surprised'], ['scared', 'Scared'], ['think', 'Thinking (while the AI answers)'], ['knocked', 'Getting hit (when you take damage)'], ['held', 'Being dragged by the mouse'], ['fall', 'Falling'], ['sit', 'Sitting'], ['sleep', 'Sleeping (naps)'], ['yawn', 'Yawning'], ['stretch', 'Stretching'], ['read', 'Reading'], ['eat', 'Eating a snack'], ['wave', 'Waving hello']].map(([f, t]) => '<li><code>' + f + '.gif</code> ' + t + '</li>').join('') + '</ul><p class="hint">Keep her facing right, use a transparent background, and keep the canvas the same size for every move so she doesn’t jump around.</p></details>' +
      (doll ? '<div class="sec-title">Paper doll look</div><div class="fld"><span>Race</span>' + seg('race', Object.fromEntries(Object.entries(A.RACES).map(([k, r]) => [k, r.name])), draft.look.race) + '</div>' +
        '<div class="fld"><span>Skin</span>' + swatches('skin', race.skins, draft.look.skin) + '</div>' +
        '<div class="fld"><span>Hair</span>' + seg('hairStyle', A.HAIRSTYLES, draft.look.hairStyle) + swatches('hair', A.HAIR, draft.look.hair) + '</div>' +
        '<div class="fld"><span>Eyes</span>' + swatches('eyes', A.EYES, draft.look.eyes) + '</div>' +
        '<div class="fld"><span>Outfit</span>' + seg('outfit', A.OUTFITS, draft.look.outfit) + '</div>' +
        '<div class="fld"><span>Accessory</span>' + seg('accessory', accs, draft.look.accessory) + '</div>' : '') +
      '<div class="sec-title">2. Her name</div><div class="cs-name"><input class="in" data-cs="name" maxlength="24" placeholder="Type her name" value="' + esc(draft.name) + '"><button type="button" class="btn sm" data-cs="randname" title="Suggest a name">🎲</button></div>' +
      '<div class="sec-title">3. Personality</div><div class="cs-pers">' + LN.ORDER.map((k) => { const q = LN.P[k]; return '<button type="button" class="cs-per' + (draft.personality === k ? ' on' : '') + '" data-cs="personality" data-v="' + k + '"><b>' + esc(q.name) + '</b><small>' + esc(q.blurb) + '</small><i>“' + esc(fill(q.samples[0]).replace(/\{me\}/g, draft.name || 'me')) + '”</i></button>'; }).join('') + '</div>' +
      (PETS_ON ? '<div class="sec-title" id="cs-pets">4. Companion pets <small>(up to 3)</small></div><div class="cs-pets">' +
        draft.pets.map((pc, i) => { const l = looks.find((x) => x.key === pc.key) || {}; return '<div class="cs-pet"><span class="cs-thumb">' + (l.thumb ? '<img src="' + esc(l.thumb) + '" alt="">' : '') + '</span><input class="in" data-cs="petname" data-i="' + i + '" maxlength="20" value="' + esc(pc.name) + '"><button type="button" class="mini-btn" data-cs="petrm" data-v="' + i + '">Send home</button></div>'; }).join('') +
        (draft.pets.length < 3 ? '<div class="cs-looks small">' + looks.filter((l) => l.role === 'pet').map((l) => '<button type="button" class="cs-look" data-cs="petadd" data-v="' + esc(l.key) + '"><span class="cs-thumb"><img src="' + esc(l.thumb) + '" alt=""></span><b>＋ ' + esc(l.name) + '</b></button>').join('') + '</div><span class="hint">Pets have moods you only see in how they act. Feed them and pet them and they get sweet; ignore them and they get grumpy.</span>' : '') + '<div class="cs-add">' + importBtn('pet', '＋ Add a pet') + '<span class="hint">A zip of a pet’s pictures or a Shimeji zip. Added pets show up here, never as gamemaster looks.</span></div><input type="file" data-cs-file accept=".zip,image/png,image/jpeg,image/webp,image/gif" multiple hidden></div>' : '') +
      '<div class="sec-title">' + (PETS_ON ? '5' : '4') + '. How she behaves</div><div class="grid2">' +
      '<div class="fld"><span>Size</span>' + seg('size', { small: 'Small', medium: 'Medium', large: 'Large' }, draft.size) + '</div>' +
      '<div class="fld"><span>How often she talks</span>' + seg('chatter', { quiet: 'Only big moments', normal: 'Normal', chatty: 'Chatty' }, draft.chatter) + '</div>' +
      '<div class="fld"><span>Babble voice and pet sounds</span><label class="check"><input type="checkbox" data-cs="voice"' + (draft.voice ? ' checked' : '') + '> On</label></div>' +
      '<div class="fld"><span>Walks around the screen</span><label class="check"><input type="checkbox" data-cs="roam"' + (draft.roam ? ' checked' : '') + '> On</label></div>' +
      '<div class="fld"><span>Language</span>' + seg('language', Object.fromEntries(LN.LANGUAGES), draft.language || (draft.uncensored ? 'unfiltered' : 'clean')) + '<span class="hint">Salty: the odd damn and hell. Unfiltered: she swears at you and roasts your choices. Never sexual.</span></div>' +
      '<div class="fld"><span>Variety</span>' + seg('variety', Object.fromEntries(LN.VARIETY), draft.variety || 'normal') + '<span class="hint">Higher means fewer repeats and more of her own flair when you roll and fight.</span></div>' +
      (LN.EVOKE ? '<div class="fld"><span>Evocative lines</span>' + seg('evocative', Object.fromEntries(LN.EVOKE), draft.evocative || 'some') + '<span class="hint">Scene-setting lines that paint the moment: the torches flaring, the dust settling.</span></div>' : '') +
      '<div class="fld"><span>Fresh lines</span><label class="check"><input type="checkbox" data-cs="aiQuips"' + (draft.aiQuips ? ' checked' : '') + '> Let her make up new lines with the AI</label><span class="hint">Only when her AI brain is ready. Sometimes she reacts to big moments in her own words.</span></div>' +
      '</div></div></div>';
  };
  const footer = () => '<span class="hint" style="margin-right:auto">' + (importing.role ? 'Still reading the pictures…' : draft.name.trim() ? '' : 'Give her a name to finish.') + '</span>' + (edit ? '<button type="button" class="btn ghost" data-close>Cancel</button>' : '') + '<button type="button" class="btn primary" data-cs="done"' + (draft.name.trim() && !importing.role ? '' : ' disabled') + '>' + (edit ? 'Save' : 'That’s her!') + '</button>';
  const m = window.UI.modal({ title: edit ? 'Your gamemaster' : 'Meet your gamemaster', icon: 'crystal-ball', cls: 'wide chibi-setup', body: body(), footer: footer() });
  const redraw = () => {
    const form = m.querySelector('.cs-form'), sc = form ? form.scrollTop : 0;
    m.querySelector('.cs-wrap').parentElement.innerHTML = body();
    const f = m.querySelector('footer'); if (f) f.innerHTML = footer();
    const nf = m.querySelector('.cs-form'); if (nf) nf.scrollTop = sc;
  };
  if (focus === 'pets') setTimeout(() => { const el = m.querySelector('#cs-pets'); if (el) el.scrollIntoView({ block: 'start' }); }, 60);
  const sample = () => { const p = LN.P[draft.personality]; const b = m.querySelector('.cs-bub'); if (!b) return; const txt = fill(rnd(p.samples)).replace(/\{me\}/g, draft.name || 'me'); b.textContent = ''; let i = 0; const keep = g.personality; g.personality = draft.personality; const iv = setInterval(() => { i++; b.textContent = txt.slice(0, i); const ch = txt[i - 1] || ''; if (/[a-z]/i.test(ch) && i % 2 === 0) blip(ch); if (i >= txt.length) { clearInterval(iv); g.personality = keep; } }, 34); };
  let importRole = 'gm';
  const showBusy = () => {
    m.querySelectorAll('[data-cs="import"]').forEach((b) => { b.disabled = !!importing.role; if (importing.role === b.dataset.role) b.textContent = importing.label; });
    const f = m.querySelector('footer'); if (f) f.innerHTML = footer();
  };
  const doImport = async (files, role) => {
    role = role === 'pet' || (!role && importRole === 'pet') ? 'pet' : 'gm';
    if (!files || !files.length) return;
    if (importing.role) { window.UI.toast({ text: 'Still reading the last one', sub: 'Give it a moment, then try again.', icon: 'crystal-ball' }); return; }
    importing.role = role; importing.label = 'Reading…'; showBusy();
    try {
      const added = await LK.importFiles(files, role, (n, total) => { importing.label = 'Reading ' + Math.min(n + 1, total) + ' of ' + total + '…'; const b = m.querySelector('[data-cs="import"][data-role="' + role + '"]'); if (b) b.textContent = importing.label; });
      looks = await LK.list();
      if (added.length && role === 'pet') { for (const a of added) if (draft.pets.length < 3 && a.type !== 'home') draft.pets.push(newPetCfg(a.key, a.name)); }
      else if (added.length && added[0].type !== 'home') draft.mascot = added[0].key;
      if (added.length) { window.UI.toast({ text: added.length === 1 ? added[0].name + ' added' : added.length + ' characters added', sub: added[0].type === 'shimeji' ? 'Shimeji pack' : 'Picture', icon: 'crystal-ball', kind: 'gold' }); }
      else window.UI.toast({ text: 'No characters found in that', sub: 'Pick a Shimeji zip (with shime1.png inside) or a picture.', kind: 'bad' });
    } catch (e) { console.error(e); window.UI.toast({ text: 'Could not add that character', sub: String(e.message || e), kind: 'bad' }); }
    importing.role = ''; importing.label = '';
    redraw();
  };
  m.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-cs]'); if (!b || b.tagName === 'INPUT') return;
    const k = b.dataset.cs, v = b.dataset.v;
    if (k === 'done') {
      if (importing.role || !draft.name.trim()) return;
      const d = JSON.parse(JSON.stringify(draft)); // the settings get their own copy, so nothing in this window can change them later
      Object.assign(g, { name: d.name.trim().slice(0, 24), personality: d.personality, look: d.look, mascot: d.mascot, voice: d.voice, roam: d.roam, chatter: d.chatter, uncensored: d.language === 'unfiltered', language: d.language, variety: d.variety, evocative: d.evocative || 'some', aiQuips: !!d.aiQuips, size: d.size, pets: d.pets, setup: true, hidden: false });
      Chibi.save(); window.UI.closeModal(); await Chibi.mount(); if (window.ChibiLife && !Chibi._started) window.ChibiLife.start();
      if (!edit) setTimeout(() => { gm.setExpr('happy', 2600, 'wave'); say('Hi! I’m ' + g.name + '! ' + fill(rnd(LN.P[g.personality].greet)) + ' Want a quick tour?', { expr: 'happy', pose: 'wave', actions: [{ label: 'Show me around', fn: () => Chibi.tour() }, { label: 'Maybe later', fn: () => say(line('idle')) }] }); }, 500);
      else say(line('setupDone') || 'How do I look?', { expr: 'happy', pose: 'wave', ms: 2400 });
      return;
    }
    if (k === 'import') { if (importing.role) return; importRole = b.dataset.role === 'pet' ? 'pet' : 'gm'; m.querySelector('[data-cs-file]').click(); return; }
    if (k === 'getmore') { if (window.PG.files && window.PG.files.openExternal) window.PG.files.openExternal('https://shimeji.org/'); else window.open('https://shimeji.org/', '_blank'); return; }
    if (k === 'rmlook') { e.stopPropagation(); await LK.remove(v); looks = await LK.list(); if (draft.mascot === v) draft.mascot = LK.defaultKey(); draft.pets = draft.pets.filter((p) => p.key !== v); redraw(); return; }
    if (k === 'randname') { draft.name = rnd(NAMES); redraw(); return; }
    if (k === 'mascot') { draft.mascot = v; redraw(); return; }
    if (k === 'petadd') { if (draft.pets.length < 3) { const l = looks.find((x) => x.key === v); draft.pets.push(newPetCfg(v, (l && l.type === 'shimeji' && !/shimeji/i.test(l.name)) ? l.name : rnd(PET_NAMES))); } redraw(); return; }
    if (k === 'petrm') { draft.pets.splice(Number(v), 1); redraw(); return; }
    if (k === 'race') { draft.look.race = v; draft.look.skin = A.RACES[v].skin; }
    else if (k === 'personality') { draft.personality = v; redraw(); sample(); return; }
    else if (['size', 'chatter', 'language', 'variety', 'evocative'].includes(k)) { draft[k] = v; if (k === 'language') { redraw(); sample(); return; } }
    else if (v) draft.look[k] = v;
    redraw();
  });
  m.addEventListener('input', (e) => {
    const i = e.target.closest('[data-cs]'); if (!i) return;
    const k = i.dataset.cs;
    if (k === 'name') { draft.name = i.value; const f = m.querySelector('footer'); if (f) f.innerHTML = footer(); return; }
    if (k === 'petname') { const p = draft.pets[Number(i.dataset.i)]; if (p) p.name = i.value.slice(0, 20); return; }
    if (i.type === 'checkbox') { draft[k] = i.checked; return; }
    if (i.type === 'color') { draft.look[k] = i.value; const a = m.querySelector('.cs-art'); if (a && draft.mascot === 'drawn') a.innerHTML = A.svg(draft.look, { expression: 'happy', pose: 'wave' }); }
  });
  m.addEventListener('change', (e) => {
    if (e.target.matches('[data-cs-file]')) { doImport(e.target.files); e.target.value = ''; return; }
    if (e.target.matches('input[type=color][data-cs]')) redraw();
  });
  m.addEventListener('dragover', (e) => { e.preventDefault(); m.classList.add('drop-on'); });
  m.addEventListener('dragleave', (e) => { if (e.target === m) m.classList.remove('drop-on'); });
  m.addEventListener('drop', (e) => { e.preventDefault(); m.classList.remove('drop-on'); const inPets = e.target.closest && e.target.closest('.cs-pets'); doImport(e.dataTransfer.files, inPets ? 'pet' : 'gm'); });
};

/* a section for the Customization window */
Chibi.customizeHtml = () => {
  const g = Chibi.cfg();
  return '<div class="sec-title" style="margin-top:4px">Your gamemaster<span class="grow"></span></div><div class="grid3">' +
    '<div class="fld"><span>' + esc(g.name || 'Your gamemaster') + '</span><button type="button" class="btn sm" data-gm-act="edit">Change her look, name, personality or pets…</button><span class="hint">Pick built-in art, add Shimeji packs or your own pictures, and choose up to three companion pets.</span></div>' +
    '<div class="fld"><span>On screen</span><label class="check"><input type="checkbox" data-gm-set="shown"' + (!g.hidden && g.setup ? ' checked' : '') + '> Show her and her pets</label><span class="hint">They walk around, react to your fights and answer questions.</span></div>' +
    '<div class="fld"><span>Tour</span><button type="button" class="btn sm" data-gm-act="tour">Show me around again</button><span class="hint">She points out the main parts of the app.</span></div></div>';
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-gm-act]'); if (!b) return;
  if (b.dataset.gmAct === 'edit') Chibi.setup(Chibi.cfg().setup);
  if (b.dataset.gmAct === 'tour') { window.UI.closeModal(); Chibi.cfg().hidden = false; Chibi.save(); Chibi.mount().then(() => setTimeout(() => Chibi.tour(), 300)); }
});
document.addEventListener('change', (e) => {
  const i = e.target.closest('[data-gm-set="shown"]'); if (!i) return;
  const g = Chibi.cfg();
  if (i.checked && !g.setup) { window.UI.closeModal(); Chibi.setup(false); return; }
  g.hidden = !i.checked; Chibi.save(); Chibi.mount().then(() => { if (!g.hidden) Chibi.greet(); });
});

/* The mascot is switched off for now (the AI itself stays on). Turn her back on with App.settings.mascotOn = true. */
Chibi.off = () => !((window.App && window.App.settings && window.App.settings.mascotOn) || /[?&]mascot=1/.test(location.search));
/* first start: meet her, or say hi */
Chibi.start = () => {
  if (Chibi.off()) return;
  const g = Chibi.cfg();
  if (!g.mascot) g.mascot = LK.defaultKey();
  if (!g.setup) { let tries = 0; const wait = () => { if (document.querySelector('#modalRoot.open')) { if (++tries < 900) setTimeout(wait, 800); return; } Chibi.setup(false); }; setTimeout(wait, 600); return; }
  Chibi.mount().then(() => { if (window.ChibiLife) window.ChibiLife.start(); setTimeout(Chibi.greet, 900); });
};
})();
