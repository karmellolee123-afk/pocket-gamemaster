/* Synthesized sound effects: no files, just Web Audio. Starts only after a click. */
(function () {
'use strict';
let ctx = null, master = null;
const A = (window.Sfx = { on: true, vol: 0.55 });
function ensure() {
  if (!A.on) return null;
  try {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.connect(ctx.destination); }
    if (ctx.state === 'suspended') ctx.resume();
    master.gain.value = A.vol;
    return ctx;
  } catch (e) { return null; }
}
A.unlock = () => ensure();
function tone(freq, t0, dur, type, gain, slideTo) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain || 0.3, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise(t0, dur, gain, fFrom, fTo, q) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q || 1.2;
  f.frequency.setValueAtTime(fFrom || 800, t0); if (fTo) f.frequency.exponentialRampToValueAtTime(fTo, t0 + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(gain || 0.3, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(master); src.start(t0); src.stop(t0 + dur + 0.05);
}
const SOUNDS = {
  click: (t) => tone(1400, t, 0.04, 'triangle', 0.08),
  on: (t) => { [523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * 0.055, 0.32, 'triangle', 0.16)); noise(t, 0.35, 0.05, 3000, 8000, 3); },
  off: (t) => { tone(660, t, 0.18, 'triangle', 0.12, 440); tone(440, t + 0.09, 0.22, 'sine', 0.1, 330); },
  use: (t) => { noise(t, 0.28, 0.22, 400, 2400, 0.8); tone(110, t + 0.05, 0.22, 'sine', 0.3, 60); },
  round: (t) => { tone(98, t, 1.1, 'sine', 0.42, 92); tone(196, t, 0.9, 'triangle', 0.08); noise(t, 0.4, 0.12, 200, 120, 0.7); },
  ready: (t) => { tone(1318, t, 0.6, 'sine', 0.12); tone(1975, t + 0.02, 0.5, 'sine', 0.06); },
  heal: (t) => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, t + i * 0.07, 0.4, 'sine', 0.1)); },
  hit: (t) => { tone(140, t, 0.25, 'sine', 0.45, 55); noise(t, 0.18, 0.3, 1800, 300, 0.8); },
  error: (t) => { tone(140, t, 0.12, 'square', 0.08); tone(110, t + 0.13, 0.16, 'square', 0.08); },
  big: (t) => { [262, 330, 392, 523, 659].forEach((f, i) => tone(f, t + i * 0.04, 1.2, 'triangle', 0.11)); noise(t, 0.6, 0.08, 4000, 9000, 2); },
  rest: (t) => { [392, 494, 587].forEach((f, i) => tone(f, t + i * 0.18, 0.9, 'sine', 0.12)); },
  end: (t) => { tone(196, t, 0.6, 'triangle', 0.16, 147); tone(131, t + 0.2, 0.8, 'sine', 0.2); },
  tick: (t) => { tone(880, t, 0.08, 'sine', 0.08); tone(660, t + 0.12, 0.1, 'sine', 0.08); },
  heart: (t) => { tone(62, t, 0.16, 'sine', 0.5, 48); tone(58, t + 0.22, 0.2, 'sine', 0.4, 44); },
  // dice: a few quick clacks on the table, then a settle
  dice: (t) => { for (let i = 0; i < 4; i++) { noise(t + i * 0.055 + Math.random() * 0.02, 0.05, 0.22 - i * 0.04, 2400, 5200, 0.9); tone(900 + Math.random() * 500, t + i * 0.055, 0.03, 'triangle', 0.05); } noise(t + 0.26, 0.09, 0.08, 900, 2400, 0.7); },
  crit: (t) => { SOUNDS.dice(t); [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, t + 0.3 + i * 0.06, 0.5, 'triangle', 0.12)); },
  fail: (t) => { SOUNDS.dice(t); tone(220, t + 0.3, 0.35, 'sawtooth', 0.06, 110); tone(147, t + 0.5, 0.5, 'sine', 0.12, 98); },
};
let last = {};
A.play = (name) => {
  if (!A.on || !SOUNDS[name]) return;
  const now = performance.now();
  if (last[name] && now - last[name] < 70) return;
  last[name] = now;
  const c = ensure(); if (!c) return;
  try { SOUNDS[name](c.currentTime + 0.01); } catch (e) { /* ignore */ }
};
})();
