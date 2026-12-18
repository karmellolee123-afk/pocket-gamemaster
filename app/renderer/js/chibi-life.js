/* More life for the gamemaster and her pets: anime symbols and body acting, the right picture for every moment,
   sitting and lying around, climbing and hanging, throwing with crashes, gifts and the trinket shelf,
   harmless mischief, gentle sulking, and the peek-in house. */
(function () {
'use strict';
const C = window.Chibi, LK = window.Looks;
const now = () => Date.now();
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const Life = (window.ChibiLife = {});
const gm = () => C._gm();
const pets = () => C._pets();
const all = () => [gm()].concat(pets()).filter(Boolean);
const fighting = () => !!(window.App.ch && window.App.ch.combat && window.App.ch.combat.inCombat);
const has = (s, n) => !!(s.look && s.look.urls && s.look.urls[n]);
const say = (t, o) => C.say(t, o);

/* ---------- expressions: which picture, which symbol, which body acting ---------- */
const ALIAS = {
  talk: ['talk'], blink: ['blink'], happy: ['happy', 'proud'], laugh: ['laugh', 'happy'], excited: ['excited', 'laugh', 'happy'],
  love: ['love', 'blush', 'happy'], blush: ['blush', 'embarrassed', 'love'], smug: ['smug', 'proud', 'wink'], wink: ['wink', 'smug'], proud: ['proud', 'smug'],
  angry: ['angry', 'annoyed', 'pout', 'grumpy'], pout: ['pout', 'annoyed', 'grumpy'], annoyed: ['annoyed', 'pout', 'grumpy'], cry: ['cry', 'sad'], sad: ['sad', 'cry', 'worried'],
  worried: ['worried', 'scared', 'sad'], scared: ['scared', 'worried', 'shocked'], shocked: ['shocked', 'surprised', 'scared'], surprised: ['surprised', 'shocked'],
  dizzy: ['dizzy', 'shocked'], embarrassed: ['embarrassed', 'blush'], deadpan: ['deadpan', 'annoyed'], sleepy: ['sleepy', 'yawn', 'doze'], asleep: ['sleep', 'doze', 'sleepy'],
  think: ['think', 'confused', 'curious'], bored: ['bored', 'sleepy', 'deadpan'], curious: ['curious', 'confused', 'think', 'sniff'], wince: ['cry', 'shocked', 'scared'], grumpy: ['grumpy', 'pout', 'annoyed'],
  confused: ['confused', 'think', 'curious'],
};
const FX = { happy: 'notes', laugh: 'sparkle', excited: 'sparkle', love: 'hearts', blush: 'hearts', smug: 'sparkle', wink: 'sparkle', proud: 'sparkle', angry: 'vein', pout: 'vein', annoyed: 'vein',
  cry: 'tears', sad: 'gloom', worried: 'sweat', scared: 'gloom', shocked: 'ex', surprised: 'ex', dizzy: 'stars', embarrassed: 'sweat', deadpan: 'dots', sleepy: 'zzz', asleep: 'zzz',
  think: 'bulb', bored: 'dots', curious: 'q', wince: 'sweat', grumpy: 'vein', confused: 'q' };
const ACT = { happy: 'bounce', laugh: 'bounce', excited: 'hop', love: 'sway', blush: 'shrink', smug: 'lean', proud: 'lean', wink: 'bounce', angry: 'shake', pout: 'shake1', annoyed: 'shake1',
  cry: 'droop', sad: 'droop', worried: 'shiver', scared: 'shiver', shocked: 'pop', surprised: 'pop', dizzy: 'wobble', embarrassed: 'shrink', sleepy: 'nod', think: 'tilt', curious: 'tilt',
  bored: 'droop', wince: 'shiver', grumpy: 'shake1', confused: 'tilt' };
const S = (w, h, inner) => '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" aria-hidden="true">' + inner + '</svg>';
const star4 = (x, y, r, c) => '<path d="M' + x + ' ' + (y - r) + ' Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + ' Q' + x + ' ' + y + ' ' + x + ' ' + (y + r) + ' Q' + x + ' ' + y + ' ' + (x - r) + ' ' + y + ' Q' + x + ' ' + y + ' ' + x + ' ' + (y - r) + 'Z" fill="' + c + '" stroke="#5a3b00" stroke-width="1"/>';
const heart = (x, y, r) => '<path d="M' + x + ' ' + (y + r) + ' C' + (x - r * 1.6) + ' ' + (y - r * 0.2) + ' ' + (x - r * 0.8) + ' ' + (y - r * 1.4) + ' ' + x + ' ' + (y - r * 0.5) + ' C' + (x + r * 0.8) + ' ' + (y - r * 1.4) + ' ' + (x + r * 1.6) + ' ' + (y - r * 0.2) + ' ' + x + ' ' + (y + r) + 'Z" fill="#ff5c8a" stroke="#8a1238" stroke-width="1.4"/>';
const SYM = {
  vein: ['tr pulse', S(40, 40, '<g fill="none" stroke="#e2304a" stroke-width="5" stroke-linecap="round"><path d="M8 16 Q16 16 16 8"/><path d="M24 8 Q24 16 32 16"/><path d="M32 24 Q24 24 24 32"/><path d="M16 32 Q16 24 8 24"/></g>')],
  sweat: ['tl drip', S(26, 36, '<path d="M13 2 C13 2 3 16 3 23 a10 10 0 0 0 20 0 C23 16 13 2 13 2Z" fill="#8fd0ff" stroke="#2b6fb0" stroke-width="2"/><ellipse cx="9" cy="22" rx="2.5" ry="4" fill="#fff" opacity=".85"/>')],
  sparkle: ['around twinkle', S(70, 50, star4(12, 16, 10, '#ffe27a') + star4(56, 10, 7, '#fff4b8') + star4(52, 38, 9, '#ffe27a'))],
  hearts: ['top floatup', S(60, 44, heart(16, 26, 9) + heart(42, 16, 7) + heart(50, 34, 5))],
  gloom: ['top gloom', S(56, 40, '<g stroke="#6a7bd8" stroke-width="3" stroke-linecap="round" opacity=".85"><path d="M8 4 V30"/><path d="M20 4 V36"/><path d="M32 4 V26"/><path d="M44 4 V34"/></g>')],
  tears: ['sides tears', S(80, 30, '<g fill="#8fd0ff" stroke="#2b6fb0" stroke-width="1.5"><path d="M10 14 q-8 4 -6 12 q8 0 6 -12Z"/><path d="M70 14 q8 4 6 12 q-8 0 -6 -12Z"/><circle cx="4" cy="6" r="3"/><circle cx="76" cy="6" r="3"/></g>')],
  ex: ['tr fxpop', S(24, 44, '<path d="M8 4 h8 l-2 26 h-4 Z" fill="#ff4d5e" stroke="#7a0f1d" stroke-width="2"/><circle cx="12" cy="37" r="4.5" fill="#ff4d5e" stroke="#7a0f1d" stroke-width="2"/>')],
  q: ['tr bob', S(30, 44, '<path d="M7 13 a8 8 0 1 1 13 6 q-5 3 -5 9" fill="none" stroke="#3d6bff" stroke-width="5" stroke-linecap="round"/><circle cx="15" cy="37" r="3.6" fill="#3d6bff"/>')],
  notes: ['tr floatup', S(44, 44, '<g fill="#ffe27a" stroke="#5a3b00" stroke-width="1.2"><ellipse cx="10" cy="34" rx="6" ry="4.5"/><path d="M15 34 V8 L34 4 V28" fill="none" stroke="#5a3b00" stroke-width="2.4"/><ellipse cx="29" cy="29" rx="6" ry="4.5"/></g>')],
  stars: ['top spin', S(64, 30, star4(10, 15, 8, '#ffe27a') + star4(32, 8, 6, '#fff4b8') + star4(54, 16, 8, '#ffe27a'))],
  zzz: ['tr floatup', S(44, 44, '<g font-family="Fredoka,Arial Rounded MT Bold,sans-serif" font-weight="700" fill="#cfe3ff" stroke="#2b3f7a" stroke-width="1.2"><text x="2" y="40" font-size="18">z</text><text x="14" y="26" font-size="14">z</text><text x="26" y="12" font-size="11">z</text></g>')],
  dots: ['tr', S(44, 14, '<g fill="#e8e2f4" stroke="#3a3350" stroke-width="1.2"><circle cx="7" cy="7" r="4.5"/><circle cx="22" cy="7" r="4.5"/><circle cx="37" cy="7" r="4.5"/></g>')],
  bulb: ['top fxpop', S(34, 44, '<circle cx="17" cy="16" r="12" fill="#fff07a" stroke="#7a5a00" stroke-width="2"/><rect x="11" y="28" width="12" height="9" rx="2" fill="#c9c2d6" stroke="#4a4458" stroke-width="2"/><g stroke="#fff07a" stroke-width="2.5" stroke-linecap="round"><path d="M2 10 l-0 0"/></g>')],
};
Life.express = (s, expr) => {
  let fx = s.el.querySelector('.chibi-fx');
  if (!fx) { fx = document.createElement('div'); fx.className = 'chibi-fx'; s.el.appendChild(fx); }
  const k = FX[expr];
  clearTimeout(s._fxT);
  if (k && SYM[k] && !(s.role === 'pet' && k === 'notes')) { fx.innerHTML = '<span class="sym ' + SYM[k][0] + '">' + SYM[k][1] + '</span>'; s._fxT = setTimeout(() => { fx.innerHTML = ''; }, expr === 'asleep' ? 600000 : 2600); }
  else fx.innerHTML = '';
  for (const c of [...s.el.classList]) if (c.startsWith('act-')) s.el.classList.remove(c);
  if (ACT[expr] && s.look.type !== 'drawn') { s.el.classList.add('act-' + ACT[expr]); clearTimeout(s._actT); s._actT = setTimeout(() => s.el.classList.remove('act-' + ACT[expr]), expr === 'asleep' || expr === 'sleepy' ? 600000 : 2400); }
};

/* ---------- picking the picture for this moment ---------- */
const cyc = (arr, ms) => arr[Math.floor(now() / ms) % arr.length];
// activities that ease in and out: [getting started, the main part, finishing up]
const PHASES = { flute: ['flute-draw', 'flute', 'flute-holster'], 'flute-sway': ['flute-draw', 'flute-sway', 'flute-holster'], 'flute-dance': ['flute-draw', 'flute-dance', 'flute-holster'], sitdown: [null, 'sitdown', 'standup'] };
const SAD_WALK = /^(sad|cry|worried|scared|sleepy|bored|wince)$/, CROSS_WALK = /^(angry|annoyed|pout|grumpy)$/;
Life.pictureFrame = (s) => {
  const L = s.look, u = L.urls, pick = (...n) => n.find((k) => u[k]), sq = (k) => !!s.seqInfo(k), t = now();
  let n = null, anchor = 'feet', since = 0;
  const exprOn = s.exprUntil === 0 || t < (s.exprUntil || Infinity);
  let exprPic = exprOn && s.expr !== 'neutral' ? pick(...(ALIAS[s.expr] || [])) : null;
  if (exprPic === 'talk' && sq('talk') && !s.typing) exprPic = null; // done talking: stop moving her mouth
  // a feeling that just ended eases back out (its frames played backwards) instead of snapping to idle
  if (!exprPic && s.lastExprPic && t - (s.lastExprAt || 0) < 400) {
    const q = s.seqInfo(s.lastExprPic);
    if (q && q.cfg.outro && s.mode === 'idle' && !s.napping && !s.held) { s.outroName = s.lastExprPic + '~r'; s.outroAt = t; s.outroUntil = t + s.seqMs(s.outroName); }
    s.lastExprPic = null;
  }
  if (s.held) { n = pick('struggle', 'held', 'scared', 'surprised'); since = s.heldSince; }
  else if (s.mode === 'thrown') n = pick('airborne', 'tumble', 'fall', 'held');
  else if (s.mode === 'knocked') { n = pick('faceplant', 'knocked', 'dizzy'); since = s.knockAt; }
  else if (s.mode === 'climb') { n = u.climb1 && u.climb2 ? cyc(['climb1', 'climb2'], 260) : pick('climb1', 'hang'); anchor = 'mid'; }
  else if (s.mode === 'hang') { n = pick('hang'); anchor = 'top'; }
  else if (s.mode === 'hop') { n = sq('leap') ? 'leap' : pick('fall', 'cheer'); since = s.hopAt; }
  else if (s.mode === 'fall') n = sq('drop') ? 'drop' : pick('fall', 'cheer');
  else if (t < s.landUntil) { n = pick('land'); since = s.landAt; }
  else if (s.mode === 'walk' && s.moving !== false) {
    const mood = exprOn ? s.expr : '';
    s.gait = 1;
    if ((s.following || s.speed >= 1.8) && sq('chase')) n = 'chase';
    else if (s.speed >= 1.8 && u.run1 && u.run2) n = cyc(['run1', 'run2'], 140);
    else if (SAD_WALK.test(mood) && sq('walk-sad')) { n = 'walk-sad'; s.gait = 0.7; }      // a slow shuffle
    else if (CROSS_WALK.test(mood) && sq('walk-angry')) { n = 'walk-angry'; s.gait = 1.15; } // a brisk stomp
    else if (sq('walk')) n = 'walk';
    else if (u.walk3 && u.walk4) n = cyc(['walk1', 'walk2', 'walk3', 'walk4'], 170);
    else if (u.walk1 && u.walk2) n = cyc(['walk1', 'walk2'], 220);
  }
  else if (s.napping) {
    if (s.perch) n = pick('doze', 'sleep');
    else if (sq('sleep-start') && t - (s.napAt || 0) < s.seqMs('sleep-start')) { n = 'sleep-start'; since = s.napAt; }
    else n = pick('sleep', 'doze');
  }
  else if (s.reactName && t < s.reactUntil) { n = s.reactName; since = s.reactAt; }
  else if (s.wakeUntil && t < s.wakeUntil) { n = pick('wake'); since = s.wakeAt; }
  else if (s.outroUntil && t < s.outroUntil && !s.typing && s.seqInfo(s.outroName)) { n = s.outroName; since = s.outroAt; }
  else if (s.activity && t < s.activityUntil) {
    const key = s.activity + '|' + s.activityUntil;
    if (s._act !== key) { const [pn, pu] = (s._act || '|0').split('|'); if (pn !== s.activity || Number(pu) < t) s._actAt = t; s._act = key; }
    const ph = PHASES[s.activity];
    if (ph && has(s, ph[1])) {
      const outMs = ph[2] ? s.seqMs(ph[2]) : 0, inMs = ph[0] ? s.seqMs(ph[0]) : 0;
      if (outMs && s.activityUntil - t < outMs) { n = ph[2]; since = s.activityUntil - outMs; }
      else if (inMs && t - s._actAt < inMs) { n = ph[0]; since = s._actAt; }
      else { n = ph[1]; since = s._actAt + inMs; }
    } else n = s.activity === 'sit' ? pick('sit-swing', 'sit') : pick(s.activity);
    if (n === 'sit' || n === 'sit-swing') anchor = 'seat';
  }
  if (!n && s.carry) n = pick('carry_' + s.carry);
  if (!n && s.mode === 'idle' && s.perch && !s.perch.on) { n = pick('sit-swing', 'sit'); if (n) anchor = 'seat'; }
  if (!n && s.role === 'pet' && s.sulk > 0) n = pick('grumpy', 'sad');
  if (!n && sq('talk')) { if (s.typing && (!exprPic || exprPic === 'talk')) n = 'talk'; }
  else if (!n && s.talkOpen) n = pick('talk');
  if (!n && s.blinking && !exprPic) { n = pick('blink'); since = s.blinkAt; }
  if (!n && exprPic) { n = exprPic; since = s.exprAt; s.lastExprPic = n; s.lastExprAt = t; }
  if (!n) n = L.idle;
  const f = L.sizes[n] || L.frame;
  const k = anchor === 'seat' ? (Number((L.anims && L.anims[n] || {}).seat) || 0.68) : anchor === 'top' ? 0.06 : anchor === 'mid' ? 0.55 : 1;
  return { img: n, ax: f[0] / 2, ay: f[1] * k, fw: f[0], fh: f[1], k, since };
};
Life.shimejiAction = (s) => {
  if (s.held) return null;
  if (s.mode === 'thrown') return 'Falling';
  if (s.mode === 'knocked') return 'Sprawl';
  if (s.mode === 'climb') return 'ClimbWall';
  if (s.mode === 'hang') return s.hangMove ? 'ClimbCeiling' : 'GrabCeiling';
  if (s.mode === 'idle' && s.activity === 'sniff' && now() < s.activityUntil) return 'Creep';
  if (s.mode === 'idle' && s.role === 'pet' && s.sulk > 0 && !s.perch) return 'Sit';
  return null;
};

/* ---------- throwing, bouncing and crashing ---------- */
function thud(s) { if (s.role === 'pet') C.creature(s.kind, 'grumpy'); else if (window.Sfx && window.Sfx.on) try { window.Sfx.play('tick'); } catch (e) { /* no sound */ } }
function fly(s, vx, vy, hard) { s.mode = 'thrown'; s.tvx = vx; s.tvy = vy; s.perch = null; s.btnSit = null; s.peeking = false; s.bounces = hard ? 1 : 0; s.rot = 0; s.hide(false); s.el.classList.add('thrown'); s.sitUntil = 0; s.activity = null; }
Life.release = (s) => {
  const sm = s.samples || []; if (sm.length < 2) return false;
  const b = sm[sm.length - 1]; if (now() - b[2] > 120) return false;
  const a = sm.find((p) => b[2] - p[2] < 110) || sm[0];
  const dt = Math.max(16, b[2] - a[2]) / 1000, vx = (b[0] - a[0]) / dt, vy = (b[1] - a[1]) / dt;
  if (Math.hypot(vx, vy) < 650) return false;
  fly(s, clamp(vx, -2600, 2600), clamp(vy, -2600, 2000));
  if (s.role === 'gm') say(rnd(['Wheeeee!', 'Aaaah! Put me d—', 'Not again!', 'I can fly!', 'This is NOT in my contract!']), { expr: 'shocked', ms: 1500 });
  else { s.emote('!', 900); C.creature(s.kind, 'grumpy'); C.moodOf(s).mischief += 5; }
  return true;
};
function knock(s, ms) {
  s.mode = 'knocked'; s.knockAt = now(); s.knockUntil = now() + (ms || 2600); s.y = s.floorY(); s.rot = 0; s.el.classList.remove('thrown');
  s.setExpr('dizzy', ms || 2600);
  if (s.role === 'gm') say(C.line('dizzy') || 'The room is spinning…', { expr: 'dizzy', ms: 2600 }); else { s.emote('💫', 2400); C.creature(s.kind, 'grumpy'); }
}
const box2 = (a) => [a.x + a.w() * 0.22, a.y + a.h() * 0.18, a.w() * 0.56, a.h() * 0.72];
const hit = (a, b) => { const [ax, ay, aw, ah] = box2(a), [bx, by, bw, bh] = box2(b); return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by; };
function crash(s, o) {
  if (Math.hypot(s.tvx, s.tvy) < 500 || (o.crashT && now() - o.crashT < 800)) return;
  o.crashT = now(); o.napping && o.wake(true);
  fly(o, s.tvx * 0.5, -480 - Math.random() * 280, true);
  s.tvx *= -0.4; s.tvy = Math.min(s.tvy, -220); thud(s);
  if (o.role === 'gm') setTimeout(() => say(rnd(['Hey! Watch where you’re throwing them!', 'OW! Who threw that?!', 'Ten points for aim. Zero for manners.']), { expr: 'angry', ms: 2400 }), 250);
  else if (s.role === 'gm') setTimeout(() => say(rnd(['Sorry! Sorry!', 'Oops, incoming!', 'Bowling strike!']), { expr: 'embarrassed', ms: 2000 }), 250);
  else { o.emote('💢', 1500); }
}
function landOn(s, r, p, speed) {
  s.el.classList.remove('thrown'); s.rot = 0;
  if (r) { const b = C.box(); s.y = s.perchY(r); s.perch = { el: p, dx: s.x - (r.left - b.left) }; s.mode = 'idle'; s.landed(); return; }
  if ((speed || 0) > 700 || s.bounces >= 1) { knock(s); return; }
  s.mode = 'idle'; s.landed();
}
function flight(s, dt) {
  const b = C.box();
  s.tvy += 1900 * dt; s.x += s.tvx * dt; s.y += s.tvy * dt; s.rot = (s.rot || 0) + s.tvx * dt * 0.9; s.dir = s.tvx >= 0 ? 1 : -1;
  if (s.x <= s.minX()) { s.x = s.minX(); s.tvx = Math.abs(s.tvx) * 0.55; thud(s); }
  if (s.x >= s.maxX()) { s.x = s.maxX(); s.tvx = -Math.abs(s.tvx) * 0.55; thud(s); }
  if (s.y < -s.h() * 0.3) { s.y = -s.h() * 0.3; s.tvy = Math.abs(s.tvy) * 0.4; thud(s); }
  for (const o of all()) if (o !== s && !o.held && o.mode !== 'thrown' && o.mode !== 'knocked' && !o.hiding && hit(s, o)) crash(s, o);
  if (s.tvy > 0) {
    const cx = s.x + s.w() / 2 + b.left, feet = s.y + s.h() - s.sink() + b.top;
    for (const { p, r } of s.panels(true)) if (cx > r.left + 8 && cx < r.right - 8 && feet >= r.top && feet - s.tvy * dt <= r.top + 2 && Math.abs(s.tvy) < 1400) { landOn(s, r, p); return; }
  }
  const fy = s.floorY();
  if (s.y >= fy) {
    s.y = fy;
    if (Math.abs(s.tvy) > 900 && (s.bounces || 0) < 2) { s.tvy = -s.tvy * 0.35; s.tvx *= 0.7; s.bounces = (s.bounces || 0) + 1; thud(s); }
    else landOn(s, null, null, Math.abs(s.tvy));
  }
}

/* ---------- climbing and hanging (pets, and her if she has the pictures) ---------- */
function climbTo(s, side, onto) {
  s.perch = null; s.sitUntil = 0; s.activity = null; s.mode = 'climb';
  s.climb = { side, onto, x: null, top: -s.h() + 6 };
  if (onto) { const r = onto.getBoundingClientRect(), b = C.box(); s.climb.x = clamp(side === 'left' ? r.left - b.left - s.w() * 0.62 : r.right - b.left - s.w() * 0.38, s.minX(), s.maxX()); s.climb.top = r.top - b.top - s.h() * 0.45; }
}
function climbStep(s, dt) {
  const c = s.climb, sp = 60 * (s.h() / 120);
  s.x = c.x != null ? c.x : (c.side === 'left' ? s.minX() : s.maxX());
  s.dir = c.side === 'left' ? -1 : 1;
  s.y -= sp * dt;
  if (s.y > c.top) return;
  s.y = c.top;
  if (c.onto && c.onto.isConnected) { s.mode = 'idle'; const r = c.onto.getBoundingClientRect(), b = C.box(); const x = clamp(c.side === 'left' ? r.left - b.left + 8 : r.right - b.left - s.w() - 8, s.minX(), s.maxX()); s.hopTo(x, s.perchY(r), { el: c.onto, dx: x - (r.left - b.left) }); }
  else { s.mode = 'hang'; s.hangUntil = now() + 4000 + Math.random() * 6000; s.hangDir = c.side === 'left' ? 1 : -1; }
}
function hangStep(s, dt, t) {
  s.y = -s.h() + 6;
  s.hangMove = Math.floor(t / 1800) % 2 === 0;
  if (s.hangMove) { s.x += s.hangDir * 34 * (s.h() / 120) * dt; s.dir = s.hangDir; if (s.x <= s.minX() || s.x >= s.maxX()) s.hangDir *= -1; s.x = clamp(s.x, s.minX(), s.maxX()); }
  if (t > s.hangUntil) { s.mode = 'fall'; s.vy = 0; s.y = Math.max(-s.h() * 0.5, 0); }
}

Life.step = (s, dt, t) => {
  if (s.held) return false;
  if (s.mode === 'thrown') { flight(s, dt); return true; }
  if (s.mode === 'knocked') { s.y = s.floorY(); if (t > s.knockUntil) { s.mode = 'idle'; s.landed(); s.setExpr(s.role === 'gm' ? 'pout' : 'grumpy', 1800, 'stand'); } return true; }
  if (s.mode === 'climb') { climbStep(s, dt); return true; }
  if (s.mode === 'hang') { hangStep(s, dt, t); return true; }
  if (s.btnSit) {
    if (!s.btnSit.isConnected || t > s.btnUntil) { leaveButton(s); return false; }
    const r = s.btnSit.getBoundingClientRect(), b = C.box();
    s.x = clamp(r.left - b.left + r.width / 2 - s.w() / 2, s.minX(), s.maxX()); s.y = r.top - b.top + r.height * 0.6 - s.h(); return true;
  }
  if (s.peeking) { s.y = s.floorY() + s.h() * 0.58; if (t > s.peekUntil) stopPeek(s); return true; }
  return false;
};

/* ---------- harmless mischief ---------- */
function leaveButton(s, shooed) {
  s.btnSit = null; s.activity = null; s.mode = 'fall'; s.vy = -260;
  if (shooed && s.role === 'gm') { s.setExpr('pout', 1800); say(rnd(['Fine, fine! Your button.', 'Hmph. It was comfy.', 'Rude! …okay, okay.']), { expr: 'pout', ms: 1800 }); }
  else if (shooed) { s.emote('💢', 1200); C.creature(s.kind, 'grumpy'); }
}
function stopPeek(s, shooed) {
  s.peeking = false; s.hide(false); s.mode = 'hop'; s.hop = { x0: s.x, y0: s.y, x1: s.x, y1: s.floorY(), t: 0 };
  if (shooed) { if (s.role === 'gm') say(rnd(['You found me!', 'Hehe, sneaky, right?']), { expr: 'laugh', ms: 1600 }); else { s.emote('!', 1000); C.creature(s.kind, 'happy'); } }
}
Life.shoo = (s) => {
  if (s.btnSit) { leaveButton(s, true); return true; }
  if (s.peeking) { stopPeek(s, true); return true; }
  return false;
};
const dockButtons = () => [...document.querySelectorAll('#dock button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 70 && r.height > 24 && r.top > 0; });
function sitOnButton(s) {
  const list = dockButtons(); if (!list.length) return false;
  const btn = list.reduce((a, b) => (b.getBoundingClientRect().width > a.getBoundingClientRect().width ? b : a));
  const r = btn.getBoundingClientRect(), b = C.box();
  s.walkTo(r.left - b.left + r.width / 2 - s.w() / 2);
  s.arrive = () => { s.btnSit = btn; s.btnUntil = now() + 45000; s.activity = 'sit'; s.activityUntil = s.btnUntil; if (s.role === 'gm') say(rnd(['This seat is taken!', 'Comfy button. Mine now.', 'Click me if you want it back~']), { expr: 'smug', ms: 2600 }); else { s.emote('♪', 1500); C.creature(s.kind, 'happy'); } };
  return true;
}
function peekBehindDock(s) {
  const d = document.getElementById('dock'); if (!d) return false;
  const bar = d.querySelector('.hpbar, .bar, [data-pool="hp"]') || d;
  const r = bar.getBoundingClientRect(), b = C.box();
  s.walkTo(r.left - b.left + Math.min(r.width, 260) * Math.random());
  s.arrive = () => { s.peeking = true; s.peekUntil = now() + 30000; s.hide(true); s.emote('👀', 2500); };
  return true;
}
function nudgeBox(s) {
  const list = s.panels(true); if (!list.length) return false;
  const { p, r } = rnd(list), b = C.box();
  s.walkTo(r.left - b.left + r.width * Math.random() - s.w() / 2);
  s.arrive = () => {
    s.jump();
    setTimeout(() => {
      p.style.setProperty('--nx', (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 10) + 'px'); p.style.setProperty('--nr', (Math.random() * 3 - 1.5).toFixed(2) + 'deg');
      p.classList.add('nudged'); s.emote('♪', 1500);
      const fix = () => { p.classList.remove('nudged'); p.removeEventListener('pointerenter', fix); };
      p.addEventListener('pointerenter', fix); setTimeout(fix, 120000);
      if (gm() && s.role === 'pet' && Math.random() < 0.6) say(rnd(['Hey! Put that box back!', 'Don’t knock the HUD over!', 'Gremlin behaviour.']), { expr: 'annoyed', ms: 2000 });
    }, 500);
  };
  return true;
}
function mischief(s) {
  const r = Math.random();
  if (r < 0.4) return nudgeBox(s);
  if (r < 0.7) return sitOnButton(s);
  return peekBehindDock(s);
}

/* ---------- sitting and lying around ---------- */
function lounge(s) {
  const perched = s.perch && !s.perch.on;
  const renewed=!!s.look.urls?.['renewed-idle-f01'];
  const opts = renewed ? (perched ? ['sit','read','yawn','wave'] : ['idle-alt','curious','wave','yawn','read','flute','flute-sway','flute-dance','sitdown']) : perched ? ['sit','sit','lietummy','lieback','read','flute','flute-sway','doze'] : ['sitcross','sitdown','sitdown','stretch','read','flute','flute-sway','flute-dance','doze','lietummy','lieback','wave'];
  const ok = opts.filter((k) => has(s, k));
  if (!ok.length) return false;
  const recent = s._loungeRecent || [];
  const fresh = ok.filter(k => !recent.includes(k));
  const a = rnd(fresh.length ? fresh : ok);
  s._loungeRecent = [a, ...recent].slice(0, 3);
  if ((a === 'lietummy' || a === 'lieback') && perched) { const r = s.perch.el.getBoundingClientRect(); if (r.width < s.w() * 2.2) return false; }
  s.activity = a; const seq=s.seqInfo(a); s.activityUntil=now()+(seq?.cfg.once?Math.max(1200,s.seqMs(a)+200):8000+Math.random()*7000);
  if (a.startsWith('flute')) setTimeout(() => { if (s.activity === a) s.floaty(['♪', '♫', '♬'], 4); }, s.seqMs('flute-draw'));
  return true;
}

Life.perform = (name) => {
  const s = gm(); if (!s || s.librarySuspended || !has(s, name) || s.held || atHome || fighting()) return false;
  if (s.napping) s.wake(true);
  s.stop(); s.activity = name; s.activityUntil = now() + (s.seqInfo(name)?.cfg.once ? s.seqMs(name)+180 : 6500);
  s.reactUntil = 0; s.exprUntil = now();
  return true;
};

/* ---------- gifts and the trinket shelf ---------- */
const GIFTS = [['dice', 22, '🎲'], ['coin', 30, '🪙'], ['snack', 16, '🍪'], ['flower', 10, '🌸'], ['trinket', 15, '💎'], ['note', 7, '📜']];
const GIFT_CELL = { dice: 0, coin: 1, snack: 3, flower: 4, note: 5, trinket: 8 };
const TRINKETS = ['Crystal shard', 'Blue feather', 'Acorn', 'Tiny crown', 'Gem ring', 'Dragon scale', 'Seashell', 'Star stone', 'Red mushroom', 'Old key', 'Little potion', 'Rune stone', 'Silver bell', 'Ribbon bow', 'Holed coin', 'Moon pendant',
  'Four-leaf clover', 'Snow globe', 'Toy knight', 'Glass marble', 'Pinecone', 'Candle stub', 'Tiny teacup', 'Heart locket', 'Compass', 'Bird nest', 'Firefly jar', 'Little lantern', 'Six-sided die', 'Dice bag', 'Golden apple', 'Music box'];
const TRINKET_EMOJI = ['🔮', '🪶', '🌰', '👑', '💍', '🐉', '🐚', '⭐', '🍄', '🗝️', '🧪', '🪨', '🔔', '🎀', '🪙', '🌙', '🍀', '❄️', '♞', '🔵', '🌲', '🕯️', '🍵', '💖', '🧭', '🪺', '✨', '🏮', '🎲', '👝', '🍎', '🎵'];
const TIPS = ['Tip: flanking an enemy gives you +2 on melee attack rolls.', 'Tip: Aid Another is a standard action. Hit AC 10 and your ally gets +2.', 'Tip: a 5-foot step doesn’t provoke attacks of opportunity.',
  'Tip: total defense gives +4 dodge to AC, but no attacks that round.', 'Tip: charging is +2 to hit and −2 to AC until your next turn.', 'Tip: fighting defensively is −4 to hit for +2 dodge to AC.',
  'Tip: dodge bonuses stack with each other. Most other bonus types don’t.', 'Tip: a readied action goes off right before its trigger.', 'Tip: Tumble at DC 15 lets you move through threatened squares safely.',
  'Tip: delaying moves your initiative without losing your turn.', 'A note from the pets: “more snacks pls”.', 'It’s a doodle of you looking heroic. Aww.'];
let home = null;
const giftImg = (type) => { const i = GIFT_CELL[type]; return home && home.gifts[i] ? '<img src="' + esc(home.gifts[i]) + '" alt="">' : (GIFTS.find((g) => g[0] === type) || ['', 0, '🎁'])[2]; };
const trinketImg = (i) => (home && home.trinkets[i] ? '<img src="' + esc(home.trinkets[i]) + '" alt="">' : TRINKET_EMOJI[i % TRINKET_EMOJI.length]);
const house = () => { const g = C.cfg(); g.house = Object.assign({ coins: 0, dice: 0, notes: 0, trinkets: [] }, g.house || {}); return g.house; };
function pickGift() { const total = GIFTS.reduce((a, g) => a + g[1], 0); let r = Math.random() * total; for (const g of GIFTS) { r -= g[1]; if (r <= 0) return g[0]; } return 'coin'; }
let dropped = 0;
function dropGift(type, x) {
  if (dropped >= 6) return;
  const el = document.createElement('button'); el.type = 'button'; el.className = 'chibi-gift'; el.innerHTML = giftImg(type); el.title = 'A gift from your pet! Click to pick it up';
  const b = C.box(), d = document.getElementById('dock'), y = (d ? d.getBoundingClientRect().top - b.top : b.height) - 30;
  el.style.left = clamp(x, 6, b.width - 40) + 'px'; el.style.top = y + 'px';
  document.getElementById('app').appendChild(el); dropped++;
  const gone = setTimeout(() => { el.remove(); dropped--; }, 240000);
  el.onclick = () => {
    clearTimeout(gone); el.remove(); dropped--;
    const h = house();
    if (type === 'coin') { h.coins++; window.UI.toast({ text: '+1 coin', sub: 'Your pets have found ' + h.coins + ' coins so far.', kind: 'gold' }); }
    else if (type === 'dice') { h.dice++; window.UI.toast({ text: 'A shiny die!', sub: h.dice + ' dice in their toy chest.', kind: 'gold' }); }
    else { const missing = TRINKETS.map((_, i) => i).filter((i) => !h.trinkets.includes(i)); const i = missing.length ? rnd(missing) : Math.floor(Math.random() * TRINKETS.length); if (!h.trinkets.includes(i)) h.trinkets.push(i); window.UI.toast({ text: 'New trinket: ' + TRINKETS[i], sub: h.trinkets.length + ' of ' + TRINKETS.length + ' on the shelf. Peek in the house to see it.', kind: 'gold' }); }
    C.save(true);
  };
}
function giftRun(s) {
  const type = pickGift(), toHer = ['snack', 'flower', 'note'].includes(type) && gm();
  C.scene('gift');
  s.walkTo(Math.random() * s.maxX());
  s.arrive = () => {
    s.activity = 'sniff'; s.activityUntil = now() + 1600; s.emote('?', 1200);
    setTimeout(() => {
      s.activity = null; s.carry = type; if (!has(s, 'carry_' + type)) s.emote(GIFTS.find((g) => g[0] === type)[2], 30000);
      creatureHappy(s);
      const her = gm();
      if (toHer) { s.walkTo(her.x + (s.x < her.x ? -s.w() * 0.7 : her.w() * 0.7)); s.arrive = () => deliver(s, type); }
      else { const d = document.getElementById('dock'), b = C.box(); const tx = d ? d.getBoundingClientRect().left - b.left + 40 + Math.random() * 260 : 80; s.walkTo(tx); s.arrive = () => { s.carry = null; s.emoteEl.hidden = true; dropGift(type, s.x + s.w() / 2 - 16); s.jump(); C.scene(null); }; }
    }, 1600);
  };
}
function creatureHappy(s) { C.creature(s.kind, 'happy'); }
function deliver(s, type) {
  const her = gm(); s.carry = null; s.emoteEl.hidden = true;
  if (!her) { C.scene(null); return; }
  her.dir = s.x > her.x ? 1 : -1;
  if (type === 'note') { house().notes++; her.activity = 'read'; her.activityUntil = now() + 6000; say(rnd(TIPS), { expr: 'think', ms: 6000 }); }
  else if (type === 'snack') { her.activity = 'eat'; her.activityUntil = now() + 5000; her.setExpr('love', 3000); say(rnd(['For me? Thank you! *munch*', 'Snack delivery! Best pet ever.', 'Mmm, crunchy. You’re forgiven for everything.']), { expr: 'love', ms: 3000 }); }
  else { her.activity = 'gift'; her.activityUntil = now() + 4000; her.setExpr('blush', 3000); say(rnd(['A flower? For me? *blushes*', 'Aww, you picked this?', 'I’m putting this in my hair. Obviously.']), { expr: 'blush', ms: 3000 }); }
  s.emote('♥', 1500); C.moodOf(s).affection = Math.min(100, C.moodOf(s).affection + 3); C.save(true);
  setTimeout(() => C.scene(null), 1500);
}

/* ---------- gentle sulking after you’ve been away ---------- */
Life.sulking = (s) => (s.sulk || 0) > 0;
Life.cared = (s) => {
  if (!(s.sulk > 0)) return;
  s.sulk--;
  if (s.sulk <= 0) { s.sulk = 0; s.jump(); s.floaty('♥', 4); creatureHappy(s); if (gm()) say(rnd(['Aww, all forgiven!', 'Look at that, best friends again.', 'See? They just missed you.']), { expr: 'happy', ms: 2400 }); }
  else { s.emote(s.sulk === 1 ? '…♥' : '…', 1400); }
};
function sulkThink(s) {
  const her = gm(), r = Math.random();
  if (r < 0.35) { s.walkTo(her && Math.abs(her.x - s.x) < 220 ? (s.x < her.x ? s.minX() + Math.random() * 120 : s.maxX() - Math.random() * 120) : Math.random() * s.maxX()); }
  else if (r < 0.6) { s.emote(rnd(['💢', '…', '💧']), 1600); C.creature(s.kind, 'grumpy'); }
  return true;
}

/* ---------- the peek-in house ---------- */
const HOUSE_SVG = '<svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><path d="M4 15 L16 5 L28 15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M7 13 V27 H25 V13" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M13 27 V20 a3 3 0 0 1 6 0 V27" fill="none" stroke="currentColor" stroke-width="2"/><path d="M21 7 V11" stroke="currentColor" stroke-width="2.4"/></svg>';
const ROOM_SVG = (night) => '<svg class="room-art" viewBox="0 0 600 340" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="600" height="250" fill="' + (night ? '#2d2647' : '#e9dcf5') + '"/><rect y="250" width="600" height="90" fill="' + (night ? '#4a3527' : '#c89a6c') + '"/>' +
  [0, 1, 2, 3, 4, 5].map((i) => '<rect x="' + i * 100 + '" y="250" width="98" height="90" fill="none" stroke="' + (night ? '#3a281c' : '#a97c50') + '" stroke-width="2"/>').join('') +
  '<circle cx="300" cy="100" r="58" fill="' + (night ? '#14183a' : '#9fd4ff') + '" stroke="#7a5a3a" stroke-width="10"/>' + (night ? '<circle cx="318" cy="84" r="16" fill="#fff6c9"/><circle cx="270" cy="120" r="2.5" fill="#fff"/><circle cx="330" cy="125" r="2" fill="#fff"/>' : '<circle cx="320" cy="80" r="18" fill="#fff3a8"/>') +
  '<path d="M300 42 V158 M242 100 H358" stroke="#7a5a3a" stroke-width="6"/><rect x="40" y="200" width="150" height="56" rx="10" fill="#8f6b4a"/><rect x="46" y="188" width="138" height="28" rx="12" fill="' + (night ? '#5a4a8a' : '#b48ce0') + '"/><rect x="40" y="178" width="38" height="30" rx="10" fill="#fff6ea"/>' +
  '<ellipse cx="470" cy="262" rx="62" ry="16" fill="#7a4e8c"/><ellipse cx="470" cy="256" rx="50" ry="10" fill="#c39ad8"/><rect x="410" y="96" width="160" height="10" rx="3" fill="#8f6b4a"/><rect x="410" y="150" width="160" height="10" rx="3" fill="#8f6b4a"/>' +
  '<rect x="250" y="228" width="80" height="46" rx="6" fill="#a8743e" stroke="#6b4521" stroke-width="3"/><path d="M250 244 H330" stroke="#e0b84a" stroke-width="4"/><circle cx="560" cy="200" r="16" fill="' + (night ? '#ffd27a' : '#fff0b8') + '" opacity=".8"/></svg>';
let houseBtn = null, atHome = false;
function makeHouseButton() {
  if (window.Chibi && window.Chibi.off && window.Chibi.off()) return;
  if (houseBtn || !document.getElementById('aiBtn')) return;
  houseBtn = document.createElement('button'); houseBtn.type = 'button'; houseBtn.className = 'icon-btn'; houseBtn.id = 'houseBtn'; houseBtn.title = 'Peek inside their house'; houseBtn.setAttribute('aria-label', 'Their house');
  houseBtn.innerHTML = home && home.urls['house-icon'] ? '<img class="house-img" src="' + esc(home.urls['house-icon']) + '" alt="">' : HOUSE_SVG;
  houseBtn.onclick = () => Life.openHouse();
  document.getElementById('aiBtn').insertAdjacentElement('beforebegin', houseBtn);
}
function charPic(s, asleep) {
  const L = s.look;
  if (L.type === 'drawn') return window.ChibiArt.svg(C.cfg().look, { expression: asleep ? 'asleep' : 'happy' });
  const u = L.urls; let n;
  if (L.type === 'shimeji') n = asleep ? 'shime21' : 'shime1'; else n = asleep ? (u.sleep ? 'sleep' : u.doze ? 'doze' : L.idle) : L.idle;
  return '<img src="' + esc(u[n] || u[L.idle] || Object.values(u)[0]) + '" alt="" class="' + (L.type === 'shimeji' && asleep ? '' : '') + '">';
}
function goHome(on) {
  atHome = on;
  for (const s of all()) { s.el.classList.toggle('at-home', on); if (on) { s.napping || s.nap(); } else if (s.napping) s.wake(true); }
  if (houseBtn) houseBtn.classList.toggle('lit', on);
}
Life.openHouse = async () => {
  home = await LK.home(true);
  const night = new Date().getHours() >= 20 || new Date().getHours() < 6;
  const bg = home.urls[night ? 'room-night' : 'room-day'] || home.urls['room-day'];
  const h = house(), g = C.cfg();
  const people = all().map((s, i) => '<div class="room-char ' + (s.role === 'gm' ? 'gm' : 'pet') + '" style="--i:' + i + '"><div class="rc-pic">' + charPic(s, atHome || s.napping) + '</div><span>' + esc(s.role === 'gm' ? (g.name || 'Her') : (C.petCfg(s).name || 'Pet')) + (atHome || s.napping ? ' · asleep' : '') + '</span></div>').join('');
  const shelf = TRINKETS.map((n, i) => h.trinkets.includes(i) ? '<span class="trinket" title="' + esc(n) + '">' + trinketImg(i) + '</span>' : '<span class="trinket empty" title="Not found yet">?</span>').join('');
  const body = '<div class="room">' + (bg ? '<img class="room-art" src="' + esc(bg) + '" alt="">' : ROOM_SVG(night)) + '<div class="room-chars">' + people + '</div></div>' +
    '<div class="room-stats"><span>' + giftImg('coin') + ' <b>' + h.coins + '</b> coins</span><span>' + giftImg('dice') + ' <b>' + h.dice + '</b> dice</span><span>' + giftImg('note') + ' <b>' + h.notes + '</b> notes read</span><span>✨ <b>' + h.trinkets.length + '</b> of ' + TRINKETS.length + ' trinkets</span></div>' +
    '<div class="sec-title">Trinket shelf</div><div class="shelf">' + shelf + '</div>' +
    '<div class="room-acts"><button type="button" class="btn" data-house="' + (atHome ? 'out' : 'bed') + '">' + (atHome ? 'Everyone out!' : 'Bedtime: send everyone inside') + '</button><button type="button" class="btn ghost" data-house="pics">Add house pictures…</button><input type="file" data-house-file accept=".zip,image/png,image/jpeg,image/webp" multiple hidden><span class="hint">A zip with house-icon.png, room-day.png, room-night.png and the trinket and gift sheets from the prompt page.</span></div>';
  const m = window.UI.modal({ title: 'Their house', icon: 'house', cls: 'wide chibi-house', body, footer: '<button type="button" class="btn ghost" data-close>Close</button>' });
  m.addEventListener('click', (e) => {
    const b = e.target.closest('[data-house]'); if (!b) return;
    if (b.dataset.house === 'bed') { goHome(true); window.UI.closeModal(); window.UI.toast({ text: 'Sweet dreams', sub: 'They’re asleep inside. Open Settings → Mascot home to peek, or wake them up from there.', kind: 'gold' }); }
    else if (b.dataset.house === 'out') { goHome(false); window.UI.closeModal(); if (gm()) setTimeout(() => say(rnd(['Good morning! Did you miss us?', 'We’re up! We’re up!', '*yawn* What did we miss?']), { expr: 'happy', ms: 2400 }), 600); }
    else if (b.dataset.house === 'pics') m.querySelector('[data-house-file]').click();
  });
  m.addEventListener('change', async (e) => {
    if (!e.target.matches('[data-house-file]')) return;
    const pb = m.querySelector('[data-house="pics"]'); if (pb) { pb.disabled = true; pb.textContent = 'Reading…'; }
    try { const added = await LK.importFiles(e.target.files, 'home', (n, total) => { if (pb) pb.textContent = 'Reading ' + Math.min(n + 1, total) + ' of ' + total + '…'; }); if (!added.some((a) => a.type === 'home')) window.UI.toast({ text: 'No house pictures found', sub: 'Name them house-icon.png, room-day.png, room-night.png, trinkets1-4x4.png and gifts-3x3.png.', kind: 'bad' }); }
    catch (err) { window.UI.toast({ text: 'Could not add those pictures', sub: String(err.message || err), kind: 'bad' }); }
    home = await LK.home(true); if (houseBtn) { houseBtn.remove(); houseBtn = null; makeHouseButton(); }
    window.UI.closeModal(); Life.openHouse();
  });
};

/* ---------- what they decide to do ---------- */
let nextMischief = now() + 4 * 60000 + Math.random() * 4 * 60000, nextGift = now() + 90000 + Math.random() * 120000, lastInput = now();
window.addEventListener('pointermove', () => { lastInput = now(); if (atHome && now() - homeAt > 4000) goHome(false); }, { passive: true });
window.addEventListener('keydown', () => { lastInput = now(); if (atHome && now() - homeAt > 4000) goHome(false); }, { passive: true });
let homeAt = 0;
Life.gmThink = (t, stay) => {
  const s = gm(); if (!s || s.librarySuspended || atHome) return !!(atHome || s?.librarySuspended);
  if (s.activity && t < s.activityUntil) return true;
  s.activity = null;
  if (fighting()) return false;
  if (!stay && t > nextMischief && t - lastInput < 3 * 60000 && !C.scene()) { nextMischief = t + 6 * 60000 + Math.random() * 6 * 60000; if (Math.random() < 0.5 && sitOnButton(s)) return true; }
  if (!stay && Math.random() < 0.012 && !s.perch && s.seqMs('fall') && s.react('fall', 900)) {
    setTimeout(() => { if (s.reactName === 'fall' && s.mode === 'idle' && !s.held) s.landed(); }, s.seqMs('fall') + 900);
    setTimeout(() => say(C.line('trip') || 'Oof!', { expr: 'embarrassed', ms: 2600 }), 700);
    return true;
  }
  if (s.look.urls?.['renewed-idle-f01'] && t >= (s.nextContextAct||0) && !s.perch && Math.random()<.34) {
    const category=document.getElementById('app')?.dataset.rpgPage;
    const groups={character:['idle-alt','curious','wave'],equipment:['curious','read'],party:['wave','curious'],adventure:['flute','flute-sway','flute-dance','read'],settings:['yawn','idle-alt'],dm:['read','curious']};
    const recent=s._loungeRecent||[];const choices=(groups[category]||['idle-alt','wave']).filter(k=>has(s,k)&&!recent.includes(k));
    if (choices.length) {const a=rnd(choices);s._loungeRecent=[a,...recent].slice(0,3);s.nextContextAct=t+20000+Math.random()*25000;s.activity=a;s.activityUntil=t+(s.seqInfo(a)?.cfg.once?s.seqMs(a)+200:5500);return true;}
  }
  if (Math.random() < 0.28 && lounge(s)) return true;
  if (!stay && Math.random() < 0.1 && (has(s, 'climb1') || s.look.type === 'shimeji')) { const side = Math.random() < 0.5 ? 'left' : 'right'; s.walkTo(side === 'left' ? s.minX() : s.maxX()); s.arrive = () => climbTo(s, side); return true; }
  return false;
};
Life.petThink = (s, t) => {
  if (atHome) return true;
  if (s.activity && t < s.activityUntil) return true;
  s.activity = null;
  if (s.sulk > 0) return sulkThink(s);
  if (fighting()) return false;
  if (t > nextGift && !C.scene() && t - lastInput < 5 * 60000) { nextGift = t + 3 * 60000 + Math.random() * 5 * 60000; giftRun(s); return true; }
  if (t > nextMischief && t - lastInput < 3 * 60000 && !C.scene()) { nextMischief = t + 6 * 60000 + Math.random() * 6 * 60000; if (mischief(s)) return true; }
  const r = Math.random();
  if (r < 0.1) { const side = Math.random() < 0.5 ? 'left' : 'right'; s.walkTo(side === 'left' ? s.minX() : s.maxX()); s.arrive = () => climbTo(s, side); return true; }
  if (r < 0.2) { const list = s.panels(true); if (list.length) { const { p, r: rr } = rnd(list), b = C.box(); const side = Math.random() < 0.5 ? 'left' : 'right'; const x = side === 'left' ? rr.left - b.left - s.w() * 0.62 : rr.right - b.left - s.w() * 0.38; s.walkTo(x); s.arrive = () => climbTo(s, side, p); return true; } }
  if (r < 0.3 && has(s, 'sniff')) { s.activity = 'sniff'; s.activityUntil = t + 2500; return true; }
  if (r < 0.36 && (has(s, 'play') || has(s, 'beg') || has(s, 'yawn'))) { s.activity = rnd(['play', 'beg', 'yawn'].filter((k) => has(s, k))); s.activityUntil = t + 3000; return true; }
  return false;
};
Life.tick = (dt, t) => {
  if (!atHome && t - lastInput > 12 * 60000 && all().length && all().every((s) => s.napping)) { homeAt = t; goHome(true); }
};
Life.start = async () => {
  if (window.Chibi && window.Chibi.off && window.Chibi.off()) return;
  home = await LK.home();
  makeHouseButton();
  const g = C.cfg(), away = g.lastSeen ? (now() - g.lastSeen) / 86400000 : 0;
  if (away >= 2) {
    for (const s of pets()) { const m = C.moodOf(s); m.affection = Math.max(10, m.affection - 12 * Math.min(away, 6)); s.sulk = away >= 5 ? 4 : 3; }
    if (pets().length && gm()) setTimeout(() => say(rnd(['The pets missed you… they’re sulking a little. Give them some love?', 'Somebody’s grumpy you were gone so long. Pet them, feed them, you know the drill.']), { expr: 'worried', ms: 3600 }), 6000);
  }
  C._started = true; C.save(true);
};
// for automated checks
Life._t = { sitOnButton: (s) => sitOnButton(s), peekBehindDock: (s) => peekBehindDock(s), nudgeBox: (s) => nudgeBox(s), giftRun: (s) => giftRun(s), climbTo: (s, side, onto) => climbTo(s, side, onto), lounge: (s) => lounge(s), fly: (s, vx, vy) => fly(s, vx, vy), dropGift: (t, x) => dropGift(t, x) };
})();
