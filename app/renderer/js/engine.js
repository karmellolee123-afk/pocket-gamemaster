/* Hero Engine: a rules-free character engine. Everything (stats, bonus types,
   stacking, actions, rests, features) is data the player defines. */
(function () {
'use strict';
const E = (window.Engine = {});

/* ---------- small utils ---------- */
const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
E.num = num;
E.uid = (p = 'x') => p + '_' + Math.random().toString(36).slice(2, 9);
E.clone = (o) => JSON.parse(JSON.stringify(o));
E.slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32) || 'x';
E.blank = (v) => v === undefined || v === null || String(v).trim() === '';
E.getPath = (o, path) => { let cur = o; for (const k of String(path || '').split('.')) { if (cur == null) return undefined; cur = cur[k]; } return cur; };
E.setPath = (o, path, v) => { const ks = String(path).split('.'); let cur = o; for (let i = 0; i < ks.length - 1; i++) { if (cur[ks[i]] == null || typeof cur[ks[i]] !== 'object') cur[ks[i]] = {}; cur = cur[ks[i]]; } cur[ks[ks.length - 1]] = v; };

/* ---------- formula language ----------
   numbers, + - * / % ^, comparisons, && || !, a ? b : c,
   floor ceil round abs trunc min max clamp if sqrt pow,
   references: @str  @str.mod  @perm.wis.mod  @base.dex  @hp  @hp.max  @round  @n  */
const FN = {
  floor: Math.floor, ceil: Math.ceil, round: Math.round, abs: Math.abs, trunc: Math.trunc,
  sqrt: (x) => Math.sqrt(Math.max(0, x)), pow: Math.pow,
  slow: (x) => (x <= 5 ? x : Math.ceil((x * 2) / 3 / 5) * 5), // 3.5 speed in medium/heavy armor or load (30 → 20, 20 → 15)
  min: (...a) => (a.length ? Math.min(...a) : 0), max: (...a) => (a.length ? Math.max(...a) : 0),
  clamp: (x, lo, hi) => Math.min(hi, Math.max(lo, x)), if: (c, a, b) => (c ? a : b),
};
function tokenize(s) {
  const out = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const rest = s.slice(i);
    let m;
    if ((m = /^\d*\.?\d+/.exec(rest))) { out.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue; }
    if (c === '@') {
      m = /^@([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*)/.exec(rest);
      if (!m) throw new Error('Expected a name after @');
      out.push({ t: 'ref', v: m[1].split('.') }); i += m[0].length; continue;
    }
    if ((m = /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)*/.exec(rest))) { out.push({ t: 'id', v: m[0] }); i += m[0].length; continue; }
    const two = s.slice(i, i + 2);
    if (['<=', '>=', '==', '!=', '&&', '||'].includes(two)) { out.push({ t: 'op', v: two }); i += 2; continue; }
    if ('+-*/%^()?:,<>!'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    if (c === '×') { out.push({ t: 'op', v: '*' }); i++; continue; }
    if (c === '−' || c === '–') { out.push({ t: 'op', v: '-' }); i++; continue; }
    throw new Error('Unexpected "' + c + '"');
  }
  return out;
}
function parse(src) {
  const toks = tokenize(src); let p = 0;
  const peek = () => toks[p];
  const isOp = (v) => toks[p] && toks[p].t === 'op' && toks[p].v === v;
  const expect = (v) => { if (!isOp(v)) throw new Error('Expected "' + v + '"'); p++; };
  const tern = () => { const c = or(); if (isOp('?')) { p++; const a = tern(); expect(':'); const b = tern(); return { k: 'tern', c, a, b }; } return c; };
  const or = () => { let l = and(); while (isOp('||')) { p++; l = { k: 'bin', o: '||', l, r: and() }; } return l; };
  const and = () => { let l = cmp(); while (isOp('&&')) { p++; l = { k: 'bin', o: '&&', l, r: cmp() }; } return l; };
  const cmp = () => { let l = add(); while (peek() && peek().t === 'op' && ['<', '>', '<=', '>=', '==', '!='].includes(peek().v)) { const o = toks[p++].v; l = { k: 'bin', o, l, r: add() }; } return l; };
  const add = () => { let l = mul(); while (isOp('+') || isOp('-')) { const o = toks[p++].v; l = { k: 'bin', o, l, r: mul() }; } return l; };
  const mul = () => { let l = un(); while (isOp('*') || isOp('/') || isOp('%')) { const o = toks[p++].v; l = { k: 'bin', o, l, r: un() }; } return l; };
  const un = () => { if (isOp('-')) { p++; return { k: 'neg', a: un() }; } if (isOp('+')) { p++; return un(); } if (isOp('!')) { p++; return { k: 'not', a: un() }; } return pw(); };
  const pw = () => { const b = prim(); if (isOp('^')) { p++; return { k: 'bin', o: '^', l: b, r: un() }; } return b; };
  const prim = () => {
    const t = toks[p++];
    if (!t) throw new Error('Formula ends too early');
    if (t.t === 'num') return { k: 'num', v: t.v };
    if (t.t === 'ref') return { k: 'ref', p: t.v };
    if (t.t === 'id') {
      const low = t.v.toLowerCase();
      if (low === 'true') return { k: 'num', v: 1 };
      if (low === 'false') return { k: 'num', v: 0 };
      if (isOp('(')) {
        p++; const args = [];
        if (!isOp(')')) { args.push(tern()); while (isOp(',')) { p++; args.push(tern()); } }
        expect(')');
        if (!FN[low]) throw new Error('Unknown function ' + t.v + '()');
        return { k: 'call', f: low, args };
      }
      return { k: 'ref', p: t.v.split('.') };
    }
    if (t.t === 'op' && t.v === '(') { const e = tern(); expect(')'); return e; }
    throw new Error('Unexpected "' + t.v + '"');
  };
  const ast = tern();
  if (p < toks.length) throw new Error('Unexpected "' + toks[p].v + '"');
  return ast;
}
const CACHE = new Map();
E.compile = (src) => {
  const key = String(src);
  if (!CACHE.has(key)) { let r; try { r = { ast: parse(key) }; } catch (e) { r = { err: e.message }; } CACHE.set(key, r); }
  return CACHE.get(key);
};
function ev(n, R) {
  switch (n.k) {
    case 'num': return n.v;
    case 'ref': return num(R(n.p));
    case 'neg': return -ev(n.a, R);
    case 'not': return ev(n.a, R) ? 0 : 1;
    case 'tern': return ev(n.c, R) ? ev(n.a, R) : ev(n.b, R);
    case 'call': return num(FN[n.f](...n.args.map((x) => ev(x, R))));
    case 'bin': {
      const l = ev(n.l, R);
      if (n.o === '&&') return l && ev(n.r, R) ? 1 : 0;
      if (n.o === '||') return l || ev(n.r, R) ? 1 : 0;
      const r = ev(n.r, R);
      switch (n.o) {
        case '+': return l + r; case '-': return l - r; case '*': return l * r;
        case '/': return r === 0 ? 0 : l / r; case '%': return r === 0 ? 0 : l % r; case '^': return Math.pow(l, r);
        case '<': return +(l < r); case '>': return +(l > r); case '<=': return +(l <= r); case '>=': return +(l >= r);
        case '==': return +(l === r); case '!=': return +(l !== r);
      }
    }
  }
  return 0;
}
E.evalFormula = (src, R) => {
  if (typeof src === 'number') return src;
  const s = String(src ?? '').trim();
  if (!s) return 0;
  if (/^-?\d+(\.\d+)?$/.test(s)) return parseFloat(s);
  const c = E.compile(s);
  if (c.err) throw new Error(c.err);
  return ev(c.ast, R || (() => 0));
};
E.formulaError = (src) => { const s = String(src ?? '').trim(); return s ? E.compile(s).err || null : null; };

/* ---------- dice ---------- */
E.parseDice = (s) => {
  const text = String(s ?? '').trim().replace(/^\+\s*/, '');
  let m; if(text.startsWith('(')) { let depth=0,end=-1; for(let i=0;i<text.length;i++){if(text[i]==='(')depth++;else if(text[i]===')'&&!--depth){end=i;break;}} if(end<0)return null; const tail=/^\s*d\s*(\d+)\s*(.*)$/i.exec(text.slice(end+1)); if(tail)m=[text,text.slice(0,end+1),tail[1],tail[2]]; }
  else m = /^(\d+|@?[A-Za-z_][A-Za-z0-9_.]*)\s*d\s*(\d+)\s*(.*)$/i.exec(text);
  if (!m) return null;
  let count = m[1]; if (count[0] === '(') count = count.slice(1, -1);
  return { count, sides: parseInt(m[2], 10), type: m[3].replace(/^[\s,;]+/, '').trim() };
};
E.diceText = (dice, flat) => {
  const groups = new Map();
  for (const d of dice) { if (!d.n) continue; const k = d.s + '|' + (d.type || ''); groups.set(k, (groups.get(k) || 0) + d.n); }
  const parts = [...groups].map(([k, n]) => { const [s, type] = k.split('|'); return n + 'd' + s + (type ? ' ' + type : ''); });
  let out = parts.join(' + ');
  if (flat) out += (out ? (flat < 0 ? ' − ' : ' + ') : (flat < 0 ? '−' : '')) + Math.abs(Math.round(flat));
  return out || '0';
};

/* ---------- character model ---------- */
E.blankCharacter = (name) => ({
  v: 1, id: E.uid('c'), name: name || 'New Hero', subtitle: '', portrait: null,
  info: [], theme: { skin: 'gilded' },
  sections: ['Abilities', 'Defense', 'Saves', 'Offense', 'Movement', 'Skills', 'Other'],
  stats: [], pools: [], bonusTypes: [{ id: 'untyped', name: 'Untyped', stack: 'stack' }],
  actionTypes: [], refreshes: [], groups: [], features: [], attacks: [],
  notes: [{ id: E.uid('n'), title: 'Notes', text: '' }],
  hotbar: [], combat: { inCombat: false, round: 0, encounter: 0, used: {}, minions: [] },
  log: [], createdAt: Date.now(), updatedAt: Date.now(),
});
E.blankFeature = (o = {}) => Object.assign({
  id: E.uid('f'), name: 'New Feature', icon: 'magic-swirl', color: '', cat: '', kind: 'ability',
  mode: 'toggle', action: '', costs: [], uses: { max: '', per: '' }, usesLeft: null,
  dur: { v: '', u: 'rounds' }, cd: { v: '', after: 'use' }, group: '', requires: [], ends: [],
  mods: [], trig: [], param: null, summon: null, activeIf: '', desc: '',
  tags: [], pin: false, actions: [], alsoUses: [], saveEnds: null, ladder: '', src: null,
  on: false, left: null, cdLeft: 0, n: 0,
}, o);
E.blankStat = (o = {}) => Object.assign({ id: E.uid('s'), name: 'New Stat', abbr: '', section: 'Other', base: 0, formula: '', mod: '', tags: [], display: 'num', suffix: '', pin: false, desc: '' }, o);
E.blankPool = (o = {}) => Object.assign({ id: E.uid('p'), name: 'New Pool', abbr: '', kind: 'resource', max: '10', cur: 10, temp: 0, color: '#3a7bd5', display: 'bar', hud: true, refresh: {}, track: 'delta', desc: '' }, o);
E.blankAttack = (o = {}) => Object.assign({ id: E.uid('a'), name: 'New Attack', icon: 'broadsword', tags: ['melee'], stat: '', hit: '0', iter: '5', count: '1', dice: [{ d: '1d8', type: '' }], flat: '0', crit: '20/×2', reach: '', note: '' }, o);

/* normalize anything loaded/imported so later code can trust shapes */
E.normalize = (ch) => {
  const b = E.blankCharacter(ch.name);
  for (const k of Object.keys(b)) if (ch[k] === undefined) ch[k] = b[k];
  ch.combat = Object.assign({ inCombat: false, round: 0, encounter: 0, used: {}, minions: [] }, ch.combat || {});
  if (!ch.combat.used) ch.combat.used = {};
  if (!Array.isArray(ch.combat.minions)) ch.combat.minions = [];
  ch.stats = (ch.stats || []).map((s) => E.blankStat(s));
  ch.pools = (ch.pools || []).map((p) => E.blankPool(p));
  ch.features = (ch.features || []).map((f) => {
    const x = E.blankFeature(f);
    x.uses = Object.assign({ max: '', per: '' }, x.uses || {});
    x.dur = Object.assign({ v: '', u: 'rounds' }, x.dur || {});
    x.cd = Object.assign({ v: '', after: 'use' }, x.cd || {});
    for (const k of ['costs', 'requires', 'ends', 'mods', 'trig', 'triggers', 'tags', 'actions', 'alsoUses']) if (!Array.isArray(x[k])) x[k] = [];
    x.tags = x.tags.map((t) => E.tagSlug(t)).filter(Boolean);
    return x;
  });
  ch.attacks = (ch.attacks || []).map((a) => E.blankAttack(a));
  if (!ch.bonusTypes.some((t) => t.id === 'untyped')) ch.bonusTypes.unshift({ id: 'untyped', name: 'Untyped', stack: 'stack' });
  for (const s of ch.stats) if (s.section && !ch.sections.includes(s.section)) ch.sections.push(s.section);
  if (!Array.isArray(ch.hotbar)) ch.hotbar = [];
  if (!Array.isArray(ch.hotbarPages)) ch.hotbarPages = [];
  if (!ch.formBars || typeof ch.formBars !== 'object') ch.formBars = {};
  if (!Array.isArray(ch.bars)) ch.bars = [];
  if (!Array.isArray(ch.immune)) ch.immune = [];
  if (!ch.ui || typeof ch.ui !== 'object') ch.ui = {};
  if (!Array.isArray(ch.splits)) {
    const has = (id) => ch.actionTypes.some((a) => a.id === id);
    ch.splits = [];
    if (has('fullround') && has('standard') && has('move')) ch.splits.push({ from: 'fullround', to: ['standard', 'move'] });
    if (has('standard') && has('move')) ch.splits.push({ from: 'standard', to: ['move'] });
    if (has('standard') && has('swift')) ch.splits.push({ from: 'standard', to: ['swift'] });
  }
  for (const k of ['adj', 'carry']) if (!ch.combat[k] || typeof ch.combat[k] !== 'object') ch.combat[k] = {};
  return ch;
};

/* ---------- computation ---------- */
const isOn = (f) => (f.mode === 'passive' ? !f.off : !!f.on);
E.isOn = isOn;

function Layer(ctx, name, feats) {
  this.ctx = ctx; this.name = name; this.feats = feats; this.memo = {}; this.busy = new Set(); this.mods = {};
  for (const f of feats) for (const m of f.mods || []) {
    if (!m || !m.t) continue;
    (this.mods[m.t] = this.mods[m.t] || []).push({ m, f });
  }
}
Layer.prototype.modsFor = function (keys) { const out = []; for (const k of keys) if (this.mods[k]) out.push(...this.mods[k]); return out; };
Layer.prototype.R = function (extra) { return (path) => this.ref(path, extra); };
Layer.prototype.err = function (msg) { this.ctx.errs.add(msg); };
Layer.prototype.ev = function (src, extra, label) {
  try { return E.evalFormula(src, this.R(extra)); } catch (e) { this.err((label ? label + ': ' : '') + e.message); return 0; }
};
Layer.prototype.ref = function (p, extra) {
  const c = this.ctx;
  if (extra && p.length === 1 && Object.prototype.hasOwnProperty.call(extra, p[0])) return extra[p[0]];
  const head = p[0];
  if ((head === 'perm' || head === 'cur') && p.length > 1) return c.layers[head].ref(p.slice(1), extra);
  if (head === 'base' && p.length > 1) return this.raw(p[1]);
  if (head === 'round') return num(c.ch.combat.round);
  if (head === 'combat') return c.ch.combat.inCombat ? 1 : 0;
  const key = c.lower[head.toLowerCase()];
  if (!key) { c.unknown.add(head); return 0; }
  const [kind, id] = key;
  if (kind === 's') {
    if (p.length === 1) return this.stat(id);
    if (p[1] === 'mod') return this.statMod(id);
    if (p[1] === 'base') return this.raw(id);
    return this.stat(id);
  }
  if (kind === 'p') {
    const pl = c.poolById[id];
    if (p[1] === 'max') return this.poolMax(id);
    if (p[1] === 'temp') return num(pl.temp);
    return num(pl.cur);
  }
  if (kind === 'f') {
    const f = c.featById[id];
    if (p[1] === 'uses') return f.usesLeft == null ? 999 : num(f.usesLeft);
    if (p[1] === 'n') return num(f.n);
    if (p[1] === 'left') return num(f.left);
    return isOn(f) ? 1 : 0;
  }
  return 0;
};
Layer.prototype.raw = function (id) {
  const st = this.ctx.statById[id]; if (!st) return 0;
  const key = 'r:' + id;
  if (key in this.memo) return this.memo[key];
  if (this.busy.has(key)) { this.err('Formula loop at ' + st.name); return 0; }
  this.busy.add(key);
  let v = num(st.base);
  if (!E.blank(st.formula)) v += this.ev(st.formula, null, st.name);
  if (Array.isArray(st.terms) && st.terms.length) {
    // named parts of a stat (base save, ability, misc, temp…) so the sheet can show what adds up
    const tv = [];
    for (const t of st.terms) {
      if (!t || (t.temp && this.name === 'perm')) continue;
      let x;
      if (t.path) x = num(E.getPath(this.ctx.ch.d35 || {}, t.path));
      else if (!E.blank(t.f)) x = this.ev(t.f, null, st.name + ' · ' + (t.label || 'part'));
      else x = num(t.v);
      if (t.neg) x = -x;
      tv.push({ label: t.label || '', v: x, temp: !!t.temp, hint: t.hint || '', path: t.path || null, edit: !!t.edit, hb: !!t.hb });
      v += x;
    }
    this.memo['t:' + id] = tv;
  }
  this.busy.delete(key);
  return (this.memo[key] = v);
};
Layer.prototype.statFull = function (id) {
  const key = 's:' + id;
  if (this.memo[key]) return this.memo[key];
  const st = this.ctx.statById[id];
  if (!st) return { value: 0, raw: 0, parts: [] };
  if (this.busy.has(key)) { this.err('Formula loop at ' + st.name); return { value: 0, raw: 0, parts: [] }; }
  this.busy.add(key);
  const raw = this.raw(id);
  const keys = [id].concat((st.tags || []).map((t) => '#' + t));
  let list = this.modsFor(keys);
  if (st.alsoKeys && st.alsoKeys.length) {
    // e.g. touch and flat-footed AC also take everything aimed at AC (filtered by bonus type below);
    // a feature that already names this stat directly is not counted twice
    const direct = new Set(list.map((x) => x.f.id));
    list = list.concat(this.modsFor(st.alsoKeys).filter((x) => !direct.has(x.f.id)));
  }
  if (st.excludeBt && st.excludeBt.length) list = list.filter(({ m }) => !st.excludeBt.includes(m.bt || 'untyped'));
  if (st.onlyBt && st.onlyBt.length) list = list.filter(({ m }) => st.onlyBt.includes(m.bt || 'untyped'));
  const r = this.apply(raw, list);
  this.busy.delete(key);
  return (this.memo[key] = { value: r.total, raw, parts: r.parts });
};
Layer.prototype.stat = function (id) { return this.statFull(id).value; };
Layer.prototype.statMod = function (id) {
  const st = this.ctx.statById[id];
  if (!st) return 0;
  if (E.blank(st.mod)) return this.stat(id);
  const key = 'm:' + id;
  if (key in this.memo) return this.memo[key];
  const value = this.stat(id);
  return (this.memo[key] = this.ev(st.mod, { value }, st.name + ' modifier'));
};
Layer.prototype.poolMax = function (id) {
  const key = 'p:' + id;
  if (key in this.memo) return this.memo[key];
  if (this.busy.has(key)) return 0;
  this.busy.add(key);
  const pl = this.ctx.poolById[id];
  const r = this.apply(this.ev(pl.max, null, pl.name + ' max'), this.modsFor(['max:' + id]));
  this.busy.delete(key);
  this.memo['pp:' + id] = r.parts;
  return (this.memo[key] = Math.max(0, Math.floor(r.total)));
};
Layer.prototype.condOk = function (m, f) {
  if (E.blank(m.cond)) return true;
  return !!this.ev(m.cond, { n: num(f.n) }, f.name + ' condition');
};
Layer.prototype.apply = function (raw, list) {
  const parts = []; let base = raw;
  const sets = [], adds = [], muls = [], floors = [], caps = [];
  for (const { m, f } of list) {
    if (m.dice) continue;
    if (!this.condOk(m, f)) continue;
    const v = this.ev(m.v, { n: num(f.n) }, f.name);
    const part = { src: f.name, fid: f.id, temp: f.mode !== 'passive' || !E.blank(f.activeIf), bt: m.bt || 'untyped', op: m.op || 'add', v, applied: true, sit: !!m.sit, note: m.note || '', stk: !!m.stk, nocrit: !!m.nocrit || /precision/i.test(m.bt || '') };
    parts.push(part);
    if (part.sit) { part.applied = false; part.why = 'situational'; continue; }
    ({ set: sets, add: adds, mul: muls, max: floors, min: caps }[part.op] || adds).push(part);
  }
  if (sets.length) {
    const best = sets.reduce((a, b) => (b.v > a.v ? b : a));
    for (const s of sets) { s.applied = s === best; if (!s.applied) s.why = 'replaced by ' + best.src; }
    base = best.v;
  }
  const byType = {};
  for (const a of adds) { const k = a.stk ? 'stk:' + a.fid : a.bt; (byType[k] = byType[k] || []).push(a); }
  let sum = 0;
  for (const k in byType) {
    const arr = byType[k];
    const rule = k.startsWith('stk:') ? 'stack' : this.ctx.btRule(k);
    if (rule === 'stack') { for (const a of arr) sum += a.v; continue; }
    const pos = arr.filter((a) => a.v > 0), neg = arr.filter((a) => a.v < 0);
    if (pos.length) {
      const best = pos.reduce((a, b) => (b.v > a.v ? b : a));
      for (const a of pos) if (a !== best) { a.applied = false; a.why = 'overlapped by ' + best.src; }
      sum += best.v;
    }
    if (rule === 'highest2' && neg.length) {
      const worst = neg.reduce((a, b) => (b.v < a.v ? b : a));
      for (const a of neg) if (a !== worst) { a.applied = false; a.why = 'overlapped by ' + worst.src; }
      sum += worst.v;
    } else for (const a of neg) sum += a.v;
  }
  let total = base + sum;
  for (const m of muls) total *= m.v;
  floors.sort((a, b) => b.v - a.v);
  for (const m of floors) { if (total < m.v) total = m.v; else { m.applied = false; m.why = 'already at least this'; } }
  caps.sort((a, b) => a.v - b.v);
  for (const m of caps) { if (total > m.v) total = m.v; else { m.applied = false; m.why = 'already at most this'; } }
  return { total: Math.round(total * 1000) / 1000, parts };
};
Layer.prototype.attack = function (a) {
  const tags = a.tags || [];
  const keys = (kind) => [kind + ':' + a.id, kind + ':*'].concat(tags.map((t) => kind + ':#' + t));
  let hitBase = this.ev(a.hit, null, a.name + ' to-hit');
  let hitMods = this.modsFor(keys('hit'));
  if (a.stat && this.ctx.statById[a.stat]) {
    const linked = this.statFull(a.stat);
    hitBase += linked.value;
    const already = new Set(linked.parts.filter((x) => x.applied).map((x) => x.fid));
    hitMods = hitMods.filter(({ f }) => !already.has(f.id));
  }
  const wEnh = num(a.enh) ? { m: { v: String(num(a.enh)), bt: 'enhancement', op: 'add' }, f: { id: 'wenh_' + a.id, name: a.name + ' (enhancement)', mode: 'passive', n: 0 } } : null;
  if (wEnh) hitMods = hitMods.concat([wEnh]);
  const hr = this.apply(hitBase, hitMods);
  const SAFE = 10000; // far past any real character; anything over is reported, not hidden
  const wantCount = Math.max(1, Math.floor(this.ev(a.count || 1, null, a.name))), count = Math.min(SAFE, wantCount);
  const iter = this.ev(a.iter || 0, null, a.name);
  let extra = 0; // haste, flurry, rapid shot…: extra attacks at the highest bonus
  // 3.5: haste's extra attack comes once per full attack, with the main weapon, and haste effects don't stack
  let hasteBest = 0;
  for (const { m, f } of this.modsFor(keys('extra'))) { if (m.sit || !this.condOk(m, f)) continue; const v = this.ev(m.v, { n: num(f.n) }, f.name);
    if (m.bt === 'haste' || /\bhaste\b/i.test(f.name || '')) { if (!tags.includes('off-hand')) hasteBest = Math.max(hasteBest, v); continue; }
    extra += v; }
  extra += hasteBest;
  const wantExtra = a.noExtra ? 0 : Math.max(0, Math.floor(extra)), nExtra = Math.min(SAFE, wantExtra); // techniques with their own attack sequence get no Haste/extra attacks
  const hits = []; for (let i = 0; i < nExtra; i++) hits.push(hr.total);
  const pens = Array.isArray(a.pens) ? a.pens : null; // a technique can list its own penalty for each attack
  for (let i = 0; i < count; i++) hits.push(pens ? hr.total + (Number(pens[Math.min(i, pens.length - 1)]) || 0) : hr.total - i * iter);
  const dr = this.apply(this.ev(a.flat || 0, null, a.name + ' damage'), this.modsFor(keys('dmg')).concat(wEnh ? [wEnh] : []));
  if(a.jackTechnique){const bonus=this.ev('@dex.mod',null,a.name);dr.total+=bonus;dr.parts.push({src:'Fullblade technique',v:bonus,bt:'untyped',op:'add',applied:true,nocrit:true});}
  const dice = [];
  for (const d of a.dice || []) {
    const pd = E.parseDice(d.d);
    if (pd) dice.push({ n: Math.max(0, Math.floor(this.ev(pd.count, null, a.name))), s: pd.sides, type: d.type || pd.type, src: a.name, nocrit: !!d.nocrit });
  }
  for (const { m, f } of this.modsFor(keys('dice'))) {
    if (m.sit || !this.condOk(m, f)) continue;
    const pd = E.parseDice(m.dice || m.v);
    if (pd) dice.push({ n: Math.max(0, Math.floor(this.ev(pd.count, { n: num(f.n) }, f.name))), s: pd.sides, type: m.dtype || pd.type, src: f.name, fid: f.id, nocrit: !!m.nocrit || /precision/i.test(m.bt || "") });
  }
  const avg = dice.reduce((s, d) => s + (d.n * (d.s + 1)) / 2, 0) + dr.total;
  const min = dice.reduce((s, d) => s + d.n, 0) + dr.total;
  const max = dice.reduce((s, d) => s + d.n * d.s, 0) + dr.total;
  return { hits, hitParts: hr.parts, flat: dr.total, flatParts: dr.parts, dice, avg, min, max, text: E.diceText(dice, dr.total), capped: wantCount > count || wantExtra > nExtra ? 'More than ' + SAFE + ' attacks: only ' + SAFE + ' are listed' : '' };
};

function buildCtx(ch) {
  const ctx = { ch, errs: new Set(), unknown: new Set(), layers: {}, lower: {} };
  ctx.statById = {}; ctx.poolById = {}; ctx.featById = {}; ctx.groupById = {}; ctx.actById = {};
  for (const f of ch.features) { ctx.featById[f.id] = f; ctx.lower[f.id.toLowerCase()] = ['f', f.id]; }
  for (const p of ch.pools) { ctx.poolById[p.id] = p; ctx.lower[p.id.toLowerCase()] = ['p', p.id]; }
  for (const s of ch.stats) { ctx.statById[s.id] = s; ctx.lower[s.id.toLowerCase()] = ['s', s.id]; }
  for (const g of ch.groups) ctx.groupById[g.id] = g;
  for (const a of ch.actionTypes) ctx.actById[a.id] = a;
  const rules = {}; for (const t of ch.bonusTypes) rules[t.id] = t.stack || 'highest';
  ctx.btRule = (id) => rules[id] || 'stack';
  return ctx;
}

E.compute = (ch) => {
  const ctx = buildCtx(ch);
  const permFeats = ch.features.filter((f) => f.mode === 'passive' && !f.off && E.blank(f.activeIf));
  ctx.layers.perm = new Layer(ctx, 'perm', permFeats);
  const curFeats = ch.features.filter((f) => {
    if (f.mode === 'passive') return !f.off && (E.blank(f.activeIf) || !!ctx.layers.perm.ev(f.activeIf, { n: num(f.n) }, f.name + ' active-if'));
    return !!f.on;
  });
  const cur = (ctx.layers.cur = new Layer(ctx, 'cur', curFeats));
  const perm = ctx.layers.perm;
  const V = { stats: {}, pools: {}, attacks: {}, groups: {}, actions: {}, feats: {}, active: curFeats.map((f) => f.id), ctx };
  for (const s of ch.stats) {
    const c = cur.statFull(s.id), pm = perm.statFull(s.id);
    V.stats[s.id] = { value: c.value, raw: c.raw, parts: c.parts, perm: pm.value, mod: E.blank(s.mod) ? null : cur.statMod(s.id), permMod: E.blank(s.mod) ? null : perm.statMod(s.id), terms: cur.memo['t:' + s.id] || null, permTerms: perm.memo['t:' + s.id] || null };
  }
  for (const p of ch.pools) V.pools[p.id] = { max: cur.poolMax(p.id), parts: cur.memo['pp:' + p.id] || [], cur: num(p.cur), temp: num(p.temp) };
  for (const a of ch.attacks) V.attacks[a.id] = cur.attack(a);
  for (const g of ch.groups) {
    const r = cur.apply(cur.ev(g.max || 1, null, g.name), cur.modsFor(['group:' + g.id]));
    V.groups[g.id] = { max: Math.max(0, Math.floor(r.total)), on: ch.features.filter((f) => f.group === g.id && f.on).map((f) => f.id) };
  }
  for (const a of ch.actionTypes) {
    let max = Infinity;
    if (!E.blank(a.per)) max = Math.max(0, Math.floor(cur.apply(cur.ev(a.per, null, a.name), cur.modsFor(['act:' + a.id])).total));
    if (max !== Infinity) max = Math.max(0, max + num((ch.combat.adj || {})[a.id]));
    else if (num((ch.combat.adj || {})[a.id]) < 0) max = Infinity;
    V.actions[a.id] = { max, used: num(ch.combat.used[a.id]) };
  }
  for (const f of ch.features) V.feats[f.id] = E.featView(ch, V, f);
  V.errors = [...ctx.errs];
  V.unknown = [...ctx.unknown];
  return V;
};
E.evalIn = (V, src, extra) => V.ctx.layers.cur.ev(src, extra);

E.usesMax = (V, f) => (f.uses && !E.blank(f.uses.max) ? Math.max(0, Math.floor(E.evalIn(V, f.uses.max, { n: num(f.n) }))) : null);
E.usesLeft = (V, f) => { const m = E.usesMax(V, f); if (m === null) return null; return f.usesLeft == null ? m : Math.min(m, num(f.usesLeft)); };
E.durDice = (txt) => {
  const m = /^\s*(\d*)d(\d+)\s*(?:([+-])\s*(\d+))?\s*$/i.exec(String(txt || '')); if (!m) return null;
  const n = Math.max(1, parseInt(m[1] || '1', 10)), sd = parseInt(m[2], 10), fl = m[4] ? parseInt(m[4], 10) * (m[3] === '-' ? -1 : 1) : 0;
  return { n, sd, fl, avg: Math.floor(n * (sd + 1) / 2) + fl, roll: () => { let t = fl; for (let i = 0; i < n; i++) t += 1 + Math.floor(Math.random() * sd); return Math.max(1, t); } };
};
E.durRounds = (V, f, roll) => {
  const u = (f.dur && f.dur.u) || 'rounds';
  if (u === 'encounter') return 'enc';
  if (u === 'perm' || E.blank(f.dur && f.dur.v)) return null;
  // a rolled duration ("1d4+1"): rolled when the ability starts; anywhere else it shows the average
  const dd = E.durDice(f.dur.v);
  const v = dd ? (roll ? dd.roll() : dd.avg) : Math.max(0, E.evalIn(V, f.dur.v, { n: num(f.n) }));
  const mult = { rounds: 1, minutes: 10, hours: 600, days: 14400 }[u] || 1;
  return Math.max(1, Math.round(v * mult));
};
E.cdRounds = (V, f) => (f.cd && !E.blank(f.cd.v) ? Math.max(0, Math.round(E.evalIn(V, f.cd.v, { n: num(f.n) }))) : 0);

E.featView = (ch, V, f) => {
  const ctx = V.ctx; const fv = { active: V.active.includes(f.id), ok: true, why: '', costs: [] };
  for (const c of f.costs || []) {
    const pl = ctx.poolById[c.pool];
    const amt = Math.round(E.evalIn(V, c.amt, { n: num(f.n) }));
    fv.costs.push({ pool: c.pool, name: pl ? pl.abbr || pl.name : c.pool, amt, ok: amt <= 0 || (!!pl && !pl.nonSpendable && num(pl.cur) >= amt), color: pl && pl.color });
  }
  fv.usesMax = E.usesMax(V, f);
  fv.usesLeft = E.usesLeft(V, f);
  if (f.mode === 'passive') { fv.ok = false; fv.why = fv.active ? 'Always on' : (f.off ? 'Turned off' : 'Condition not met'); return fv; }
  if (f.mode === 'toggle' && f.on) { fv.ok = true; fv.why = 'Click to end'; return fv; }
  const block = (w) => { fv.ok = false; fv.why = fv.why || w; };
  if (!E.blank(f.activeIf) && !E.evalIn(V,f.activeIf,{n:num(f.n)})) block('Condition not met');
  if(f.resourceEvent) { const why=E.resourceEventWhy(ch,f.resourceEvent); if(why) block(why); }
  if (num(f.cdLeft) > 0) block('Cooldown: ' + f.cdLeft + (f.cdLeft === 1 ? ' round' : ' rounds'));
  if (fv.usesLeft !== null && fv.usesLeft <= 0) block('No uses left');
  for (const c of fv.costs) if (!c.ok) block('Not enough ' + c.name);
  for (const rid of f.requires || []) { const r = ctx.featById[rid]; if (!r || !isOn(r)) block('Requires ' + (r ? r.name : rid)); }
  // the round's actions: a full-round action needs the standard and swift actions free, and so on
  if (ch.combat && ch.combat.inCombat && f.action && V.actions) {
    const at = ctx.actById[f.action];
    if (at) for (const id of [f.action].concat(at.needs || [])) {
      const av = V.actions[id];
      if (av && av.max !== Infinity && av.used >= av.max) { block('Your ' + String((ctx.actById[id] || { name: id }).name).toLowerCase() + ' action is used up this round'); break; }
    }
  }
  if (f.group && ctx.groupById[f.group]) {
    const g = ctx.groupById[f.group], gv = V.groups[f.group];
    if (g.full === 'block' && gv && gv.on.length >= gv.max) block(g.name + ' is full');
  }
  return fv;
};

/* ---------- mutations ---------- */
const T = (events, text, kind, extra) => events.push(Object.assign({ type: 'toast', text, kind: kind || 'info' }, extra || {}));
const S = (events, s) => events.push({ type: 'sound', s });
E.log = (ch, text, kind) => { ch.log.unshift({ t: Date.now(), r: ch.combat.inCombat ? ch.combat.round : 0, text, kind: kind || 'info' }); if (ch.log.length > 250) ch.log.length = 250; };
const feat = (ch, id) => ch.features.find((f) => f.id === id);
const pool = (ch, id) => ch.pools.find((p) => p.id === id);
// Data-driven round-limited progression pools. A player explicitly verifies qualifying events.
function roundState(ch,p) {
  const key=String(ch.combat.encounter||0)+':'+String(ch.combat.round||0);
  const s=p.resourceState||(p.resourceState={idle:0});
  if(s.key!==key){s.key=key;s.gained=0;s.used={};}
  s.used=s.used||{};return s;
}
E.resourceEventWhy=(ch,e)=>{
  const p=pool(ch,e.pool); if(!p||!p.progression) return 'Resource unavailable';
  if(p.progression.permanent)return 'Permanently at maximum';
  if(e.event==='reset')return '';
  if(!ch.combat.inCombat)return 'Start combat first';
  const key=String(ch.combat.encounter||0)+':'+String(ch.combat.round||0),s=p.resourceState||{};
  if(e.once&&s.key===key&&s.used&&s.used[e.event])return 'Already recorded this round';
  return '';
};
E.applyResourceEvent=(ch,e,ev,V)=>{
  const p=pool(ch,e.pool),why=E.resourceEventWhy(ch,e);if(why){T(ev,why,'warn');return false;}
  const rule=p.progression,s=roundState(ch,p);
  if(e.event==='reset'){const before=num(p.cur);p.cur=0;s.idle=0; if(before)ev.push({type:'float',pool:p.id,text:'−'+before,kind:'loss'});E.log(ch,p.name+' reset (player confirmed)','info');return true;}
  s.idle=0;s.exchange=true;s.used[e.event]=true;
  let amount=Math.max(0,Number(e.amount)||0);
  if(e.event==='sword'&&rule.wounded){const hp=E.healthPool(ch),v=hp&&V.pools[hp.id],pct=v&&v.max>0?v.cur/v.max:1;
    const w=rule.wounded.filter(w=>rule.level>=w.level).sort((a,b)=>b.level-a.level)[0];if(w&&(w.inclusive?pct<=w.hp:pct<w.hp))amount+=w.gain;
  }
  const requested=Math.max(0,Math.min(amount,rule.roundCap-num(s.gained)));
  const real=E.adjustPool(ch,p.id,requested,ev,{V});s.gained=num(s.gained)+Math.max(0,real);
  if(e.event==='sword'&&rule.recoveryPool&&rule.recovery)E.adjustPool(ch,rule.recoveryPool,rule.recovery,ev);
  E.log(ch,p.name+': '+e.event+' confirmed; +'+Math.max(0,real)+' ('+s.gained+'/'+rule.roundCap+' gained this round)','info');return true;
};
E.resourceTick=(ch,ev)=>{for(const p of ch.pools){const r=p.progression;if(!r||r.permanent)continue;const s=p.resourceState||(p.resourceState={idle:0});
  s.idle=s.exchange?0:num(s.idle)+1;s.exchange=false;s.key=null;s.gained=0;s.used={};
  if(r.idleRounds&&s.idle>=r.idleRounds&&num(p.cur)>0){const n=num(p.cur);p.cur=0;ev.push({type:'float',pool:p.id,text:'−'+n,kind:'loss'});E.log(ch,p.name+' reset after inactivity','info');}
}};
E.feat = feat; E.pool = pool;

E.healthPool = (ch) => ch.pools.find((p) => p.kind === 'health') || null;

E.adjustPool = (ch, pid, delta, events, opts = {}) => {
  const p = pool(ch, pid); if (!p || !delta || p.progression?.permanent) return 0;
  if(p.kind==='health' && delta>0 && window.CampaignRules35?.dead(ch)) return 0;
  const V = opts.V || E.compute(ch);
  const max = V.pools[pid] ? V.pools[pid].max : num(p.max);
  const before = num(p.cur);
  if (delta < 0 && p.kind === 'health' && !opts.noTemp && num(p.temp) > 0) {
    const t = Math.min(num(p.temp), -delta);
    p.temp = num(p.temp) - t; delta += t;
    if (t) events.push({ type: 'float', pool: pid, text: '−' + t, kind: 'temp' });
  }
  let next = before + delta;
  if (delta > 0 && !opts.over) next = Math.min(max, next);
  if (p.kind !== 'health') next = Math.max(0, next);
  p.cur = Math.round(next);
  const real = p.cur - before;
  if (real) events.push({ type: 'float', pool: pid, text: (real > 0 ? '+' : '−') + Math.abs(real), kind: real > 0 ? 'gain' : 'loss' });
  if (p.kind === 'health' && before > 0 && p.cur <= 0) E.fireZero(ch, pid, events);
  return real;
};
E.setTemp = (ch, pid, amt, events, mode) => {
  const p = pool(ch, pid); if (!p) return;
  const before = num(p.temp);
  p.temp = mode === 'add' ? before + amt : Math.max(before, amt);
  if (p.temp !== before) events.push({ type: 'float', pool: pid, text: '+' + (p.temp - before) + ' temp', kind: 'temp' });
};

E.fireZero = (ch, pid, events) => {
  for (const f of ch.features) {
    const list = (f.trig || []).filter((t) => t.on === 'zero' && (t.pool || (E.healthPool(ch) || {}).id) === pid);
    if (!list.length) continue;
    if (!isOn(f) && f.mode !== 'action') continue;
    const V = E.compute(ch);
    const left = E.usesLeft(V, f);
    if (left !== null && left <= 0) continue;
    if (num(f.cdLeft) > 0) continue;
    if (left !== null) f.usesLeft = left - 1;
    T(events, f.name + '!', 'gold', { icon: f.icon, big: true });
    S(events, 'big');
    E.log(ch, f.name + ' triggered automatically', 'gold');
    for (const t of list) runFx(ch, f, t, events);
  }
};

function runFx(ch, f, t, events) {
  const V = E.compute(ch);
  const amt = Math.round(E.evalIn(V, t.amt || 0, { n: num(f.n) }));
  const fx = t.fx || 'msg';
  const pid = t.pool || (E.healthPool(ch) || {}).id;
  if (fx === 'heal' || fx === 'restore') { const got = E.adjustPool(ch, pid, Math.abs(amt), events, { V }); if (got && fx === 'heal') S(events, 'heal'); }
  else if (fx === 'damage' || fx === 'spend') { E.adjustPool(ch, pid, -Math.abs(amt), events, { V }); if (fx === 'damage') S(events, 'hit'); }
  else if (fx === 'set') { const p = pool(ch, pid); if (p) { const b = num(p.cur); p.cur = p.kind==='health'?amt:Math.max(0,Math.min(V.pools[pid]?.max??amt,amt)); if (b !== p.cur) events.push({ type: 'float', pool: pid, text: '= ' + amt, kind: 'gain' }); } }
  else if (fx === 'temp') E.setTemp(ch, pid, amt, events);
  else if (fx === 'activate') { const g = feat(ch, t.feat); if (g) E.activate(ch, g.id, events, { force: true, free: true, quiet: false }); }
  else if (fx === 'deactivate') { const g = feat(ch, t.feat); if (g && g.on) E.deactivate(ch, g.id, events, 'ended by ' + f.name); }
  if (!E.blank(t.text)) T(events, t.text, 'info', { icon: f.icon });
}
function fire(ch, f, on, events, ref) {
  for (const t of f.trig || []) if (t.on === on && (!ref || t.ref === ref)) runFx(ch, f, t, events);
}
E.runTriggers = fire;

function spendAction(ch, V, actId, events, extra) {
  if (!actId) return;
  const at = V.ctx.actById[actId]; if (!at) return;
  const also = [...new Set((at.uses || []).concat(extra || []))].filter((x) => x !== actId);
  let over = '';
  const take = (id, main) => {
    const av = V.actions[id]; if (!av) return;
    const used = num(ch.combat.used[id]);
    if (!main && at.carry && used >= av.max) {
      // e.g. an immediate action when your swift is already gone: it comes out of next round's swift
      ch.combat.carry = ch.combat.carry || {};
      ch.combat.carry[id] = num(ch.combat.carry[id]) + 1;
      T(events, 'Uses next round\'s ' + (V.ctx.actById[id] || at).name, 'warn');
      return;
    }
    if (used >= av.max && !over) over = (V.ctx.actById[id] || at).name;
    ch.combat.used[id] = used + 1;
  };
  take(actId, true);
  for (const id of also) take(id, false);
  if (over && ch.combat.inCombat) T(events, 'That goes over your ' + over + ' limit this round', 'warn');
}
E.spendAction = spendAction;

function groupMake(ch, V, f, events) {
  if (!f.group) return;
  const g = V.ctx.groupById[f.group], gv = V.groups[f.group];
  if (!g || !gv) return;
  const others = ch.features.filter((x) => x !== f && x.group === f.group && x.on).sort((a, b) => num(a.startedAt) - num(b.startedAt));
  while (others.length && others.length >= gv.max) {
    const old = others.shift();
    E.deactivate(ch, old.id, events, 'swapped for ' + f.name);
  }
}

function spawn(ch, V, f, events) {
  const s = f.summon; if (!s || E.blank(s.hp)) return;
  const count = Math.max(1, Math.floor(E.evalIn(V, s.count || 1, { n: num(f.n) })));
  const hp = Math.max(1, Math.floor(E.evalIn(V, s.hp, { n: num(f.n) })));
  const cap = E.blank(s.max) ? Infinity : Math.floor(E.evalIn(V, s.max, { n: num(f.n) }));
  const mine = ch.combat.minions.filter((m) => m.fid === f.id);
  let made = 0;
  for (let i = 0; i < count && mine.length + made < cap; i++) {
    const idx = mine.length + made + 1;
    ch.combat.minions.push({ id: E.uid('m'), fid: f.id, name: (s.name || f.name) + (cap > 1 || count > 1 ? ' ' + idx : ''), hp, max: hp, overflow: !!s.overflow, endAtZero: !!s.endAtZero, color: f.color || '' });
    made++;
  }
  if (!made) T(events, 'Already at the maximum of ' + cap, 'warn');
}

E.activate = (ch, fid, events, opts = {}) => {
  const f = feat(ch, fid); if (!f) return false;
  const cr=window.CampaignRules35;if(cr?.dead(ch))return false;
  const stage=cr?.idStage(fid);if(cr?.enabled(ch)&&stage>0)return cr.advance(ch,stage===2?2:stage===1?1:Math.max(0,stage-cr.stage(ch)),events);
  if (f.mode === 'passive') { f.off = !f.off; T(events, f.name + (f.off ? ' turned off' : ' turned on'), 'info', { icon: f.icon }); return true; }
  if (f.mode === 'toggle' && f.on) { E.deactivate(ch, fid, events, ''); return true; }
  if (opts.n !== undefined && opts.n !== null) f.n = num(opts.n);
  if (f.kind === 'condition' && !opts.force) {
    const tags = E.featTags(ch, f);
    const hit = (ch.immune || []).find((t) => tags.includes(E.tagSlug(t)) || E.tagSlug(f.name) === E.tagSlug(t));
    if (hit) { T(events, 'Immune: ' + f.name, 'gold', { icon: f.icon, sub: 'You are immune to ' + hit }); E.log(ch, 'Shrugged off ' + f.name + ' (immune to ' + hit + ')', 'gold'); return false; }
  }
  let V = E.compute(ch);
  const fv = V.feats[f.id];
  if (!fv.ok && (!opts.force || f.resourceEvent)) { T(events, f.name + ': ' + fv.why, 'bad', { icon: f.icon, sub: 'Hold Shift and click to use it anyway.' }); S(events, 'error'); return false; }
  f.src = opts.src && (opts.src.from || opts.src.dc) ? { from: String(opts.src.from || '').slice(0, 80), dc: String(opts.src.dc || '').slice(0, 12) } : (f.kind === 'condition' ? null : f.src);
  if(f.resourceEvent) return E.applyResourceEvent(ch,f.resourceEvent,events,V);
  groupMake(ch, V, f, events);
  V = E.compute(ch);
  if (!opts.free) {
    for (const c of E.featView(ch, V, f).costs) { const p = pool(ch, c.pool); if (p && c.amt) { p.cur = num(p.cur) - c.amt; events.push({ type: 'float', pool: p.id, text: '−' + c.amt, kind: 'spend' }); } }
    const left = E.usesLeft(V, f);
    if (left !== null) f.usesLeft = Math.max(0, left - 1);
    const act = opts.act && (f.actions || []).concat(f.action).includes(opts.act) ? opts.act : f.action;
    spendAction(ch, V, act, events, f.alsoUses);
    f.usedAs = act || '';
  }
  if (f.mode === 'toggle') {
    f.on = true; f.startedAt = Date.now(); f.startRound = ch.combat.round;
    V = E.compute(ch);
    const d = E.durRounds(V, f, true);
    f.left = d === 'enc' ? 'enc' : d;
    if (typeof d === 'number' && f.dur && E.durDice(f.dur.v)) events.push({ type: 'toast', text: f.name + ': ' + d + ' rounds', sub: 'Rolled ' + f.dur.v + ' for how long it lasts.', kind: 'gold', icon: f.icon });
  }
  for (const eid of f.ends || []) { const g = feat(ch, eid); if (g && g.on) E.deactivate(ch, g.id, events, 'ended by ' + f.name); }
  spawn(ch, V, f, events);
  if (f.mode === 'action' || (f.cd && f.cd.after !== 'end')) { const cd = E.cdRounds(V, f); if (cd) f.cdLeft = cd; }
  fire(ch, f, f.mode === 'toggle' ? 'activate' : 'use', events);
  if (!opts.quiet) {
    T(events, f.name + (f.mode === 'toggle' ? '' : ' used'), f.mode === 'toggle' ? 'buff' : 'use', { icon: f.icon, color: f.color, sub: f.mode === 'toggle' ? (f.left === 'enc' ? 'until the encounter ends' : f.left ? f.left + ' rounds' : 'active') : '' });
    S(events, f.mode === 'toggle' ? 'on' : 'use');
    events.push({ type: 'flash', color: f.color || '', fid: f.id });
  }
  E.log(ch, (f.mode === 'toggle' ? 'Activated ' : 'Used ') + f.name, f.mode === 'toggle' ? 'buff' : 'use');
  return true;
};

E.deactivate = (ch, fid, events, reason) => {
  const f = feat(ch, fid); if (!f || !f.on) return;
  const cr=window.CampaignRules35,stage=cr?.idStage(fid);
  if(stage===4&&cr?.dead(ch))return;
  if(cr?.enabled(ch)&&stage>0&&cr.stage(ch)===stage){cr.set(ch,0,events);return;}
  if(f.origin?.type==='condition'){const list=ch.combat.pgmConditionClear32||[];ch.combat.pgmConditionClear32=[...new Set([...list,f.origin.id])];}
  f.on = false; f.left = null; f.src = null; f.warned = false;
  const V = E.compute(ch);
  if (f.cd && f.cd.after === 'end') { const cd = E.cdRounds(V, f); if (cd) f.cdLeft = cd; }
  const keep = f.summon && f.summon.persist;
  if (!keep) ch.combat.minions = ch.combat.minions.filter((m) => m.fid !== f.id);
  T(events, f.name + ' ended', 'fade', { icon: f.icon, sub: reason || '' });
  S(events, 'off');
  E.log(ch, f.name + ' ended' + (reason ? ' (' + reason + ')' : ''), 'fade');
  fire(ch, f, 'end', events);
  for (const g of ch.features) if (g.on && (g.requires || []).includes(f.id)) E.deactivate(ch, g.id, events, 'needs ' + f.name);
};

E.minionAdjust = (ch, mid, delta, events) => {
  const m = ch.combat.minions.find((x) => x.id === mid); if (!m) return;
  m.hp = Math.min(m.max, m.hp + delta);
  events.push({ type: 'float', minion: mid, text: (delta > 0 ? '+' : '−') + Math.abs(delta), kind: delta > 0 ? 'gain' : 'loss' });
  if (m.hp <= 0) {
    const excess = -m.hp;
    ch.combat.minions = ch.combat.minions.filter((x) => x !== m);
    T(events, m.name + ' is destroyed', 'bad');
    S(events, 'hit');
    E.log(ch, m.name + ' destroyed', 'bad');
    const hp = E.healthPool(ch);
    if (m.overflow && excess > 0 && hp) { T(events, excess + ' damage carries over', 'bad'); E.adjustPool(ch, hp.id, -excess, events); }
    if (m.endAtZero) { const f = feat(ch, m.fid); if (f && f.on) E.deactivate(ch, f.id, events, m.name + ' fell'); }
  }
};
E.dismissMinion = (ch, mid, events) => {
  const m = ch.combat.minions.find((x) => x.id === mid); if (!m) return;
  ch.combat.minions = ch.combat.minions.filter((x) => x !== m);
  T(events, m.name + ' dismissed', 'fade');
  if (m.endAtZero) { const f = feat(ch, m.fid); if (f && f.on) E.deactivate(ch, f.id, events, 'dismissed'); }
};

function tick(ch, events, quiet) {
  E.resourceTick(ch,events);
  for (const f of ch.features) if (isOn(f)) fire(ch, f, 'roundEnd', events);
  for (const f of ch.features) if (num(f.cdLeft) > 0) {
    f.cdLeft = num(f.cdLeft) - 1;
    if (f.cdLeft === 0 && !quiet) { T(events, f.name + ' is ready', 'gold', { icon: f.icon }); S(events, 'ready'); }
  }
  for (const f of ch.features) if (f.on && typeof f.left === 'number') {
    f.left -= 1;
    if (f.left <= 0) E.deactivate(ch, f.id, events, 'duration over');
    else if (f.left === 1 && !quiet && (ch.ui || {}).expiryWarn !== false && f.kind !== 'condition') { f.warned = true; T(events, f.name + ' ends next round', 'warn', { icon: f.icon, sub: 'Recast it now if you want to keep it' }); S(events, 'tick'); }
  }
  if (!quiet) for (const f of ch.features) if (f.on && f.saveEnds && f.saveEnds.stat) events.push({ type: 'save', fid: f.id });
  for (const f of ch.features) if (f.uses && f.uses.per === 'round') f.usesLeft = null;
  ch.combat.used = Object.assign({}, ch.combat.carry || {});
  ch.combat.carry = {}; ch.combat.adj = {}; ch.combat.ready = null; ch.combat.delayed = false;
  for (const f of ch.features) if (isOn(f)) fire(ch, f, 'roundStart', events);
}

E.startEncounter = (ch, events) => {
  ch.combat.opening = {time:Date.now(),hp:E.healthPool(ch)?.cur};
  ch.combat.inCombat = true; ch.combat.round = 1; ch.combat.used = {}; ch.combat.adj = {}; ch.combat.carry = {}; ch.combat.ready = null; ch.combat.delayed = false; ch.combat.encounter = num(ch.combat.encounter) + 1;
  for (const f of ch.features) if (f.uses && ['encounter','round'].includes(f.uses.per)) f.usesLeft = null;
  T(events, 'Round 1', 'round', { sub: 'Encounter started', big: true });
  S(events, 'round');
  E.log(ch, 'Encounter started', 'round');
  for (const f of ch.features) if (isOn(f)) fire(ch, f, 'encStart', events);
};
E.nextRound = (ch, events) => {
  if (!ch.combat.inCombat) return E.startEncounter(ch, events);
  ch.combat.round = num(ch.combat.round) + 1;
  T(events, 'Round ' + ch.combat.round, 'round', { big: true });
  S(events, 'round');
  E.log(ch, 'Round ' + ch.combat.round + ' begins', 'round');
  tick(ch, events, false);
  window.CampaignRules35?.fastHeal(ch,events);
};
E.endEncounter = (ch, events) => {
  const start=ch.combat.opening;
  if(start && ch.combat.inCombat){
    const hp=E.healthPool(ch)?.cur;
    ch.lastFight={rounds:ch.combat.round, start:start.hp,end:hp,at:Date.now(),
      events:ch.log.filter(x=>x.t>=start.time && x.r>0).slice(0,40).reverse().map(x=>({r:x.r,text:x.text}))};
    delete ch.combat.opening;
  }
  try { if (window.Body35 && window.Body35.offerAmmoBack) setTimeout(() => window.Body35.offerAmmoBack(ch), 300); } catch (e) { /* no gear */ }
  for (const f of ch.features) if (isOn(f)) fire(ch, f, 'encEnd', events);
  for (const f of ch.features) if (f.on && f.left === 'enc') E.deactivate(ch, f.id, events, 'encounter over');
  for (const f of ch.features) if (f.uses && f.uses.per === 'encounter') f.usesLeft = null;
  ch.combat.minions = ch.combat.minions.filter((m) => { const f = feat(ch, m.fid); return f && f.on && f.summon && f.summon.persist; });
  const V = E.compute(ch);
  for (const p of ch.pools) applyRefresh(ch, V, p, 'encounter', events);
  ch.combat.inCombat = false; ch.combat.round = 0; ch.combat.used = {}; ch.combat.adj = {}; ch.combat.carry = {}; ch.combat.ready = null; ch.combat.delayed = false;
  T(events, 'Encounter over', 'round', { big: true });
  S(events, 'end');
  E.log(ch, 'Encounter ended', 'round');
};
function applyRefresh(ch, V, p, rid, events) {
  const how = p.refresh && p.refresh[rid];
  if (E.blank(how)) return;
  const max = V.pools[p.id] ? V.pools[p.id].max : num(p.max);
  const before = num(p.cur);
  if (how === 'full') { p.cur = Math.max(before, max); if (p.kind === 'health') p.temp = 0; }
  else { const amt = Math.round(E.evalIn(V, how)); p.cur = Math.min(max, before + amt); }
  if (p.cur !== before) events.push({ type: 'float', pool: p.id, text: '+' + (p.cur - before), kind: 'gain' });
}
E.refresh = (ch, rid, events) => {
  const r = ch.refreshes.find((x) => x.id === rid); if (!r) return;
  const fullNight = rid === 'rest' && r.endTemp && (Number(r.hours)||8) >= 8;
  const rules=window.CampaignRules35;
  if(fullNight && ch.d35){
    const hp=E.healthPool(ch);
    if(rules?.dead(ch)||(hp && num(hp.cur)<=rules.deathAt(ch,E.compute(ch)))){
      T(events,'Rest cannot revive a dead character','warn'); return false;
    }
    ch.d35.flags=ch.d35.flags||{};
    ch.d35.flags.house=rules.normalizeFullRest(ch.d35.flags.house);
  }
  const fullHeal=fullNight&&ch.d35&&ch.d35.flags.house.fullRest!==false;
  // Only normal nightly/daily resources are filled. Do not refill dawn-only
  // incremental resources (e.g. crafting XP), expendable items or combat meters.
  const nightlyFull=p=>fullNight&&!p.progression&&!p.nonSpendable&&p.kind!=='health'&&(
    p.refresh?.rest==='full'||(p.sys&&/^(slot_|pp_)/.test(p.id)&&!E.blank(p.refresh?.rest))||
    (E.blank(p.refresh?.rest)&&p.refresh?.dawn==='full'));
  if (r.endTemp) {
    // effects longer than the rest keep running with the rest's time taken off (a 24-hour Mind Blank has 16 hours left)
    const restRounds = 600 * (Number(r.hours) || 8);
    for (const f of ch.features) if (f.on && (f.kind !== 'stance' || (fullNight && (typeof f.left==='number'||f.left==='enc'))) && !(window.CampaignRules35?.enabled(ch)&&window.CampaignRules35.idStage(f.id)>0) && !(window.CampaignRules35?.dead(ch)&&window.CampaignRules35.idStage(f.id)===4)) {
      if (typeof f.left === 'number' && f.left > restRounds) { f.left -= restRounds; continue; }
      E.deactivate(ch, f.id, events, r.name);
    }
    // meters that fill in a fight (Fighting Spirit) reset after a long rest, unless they are permanently full
    for (const p of ch.pools) if (p.progression && p.kind !== 'health') { if(!p.progression.permanent) p.cur = Number(p.progression.start) || 0; p.resourceState={idle:0}; }
    ch.combat.inCombat = false; ch.combat.round = 0; ch.combat.used = {}; ch.combat.minions = []; ch.combat.carry={}; ch.combat.adj={}; ch.combat.ready=null; ch.combat.delayed=false;
  }
  for (const f of ch.features) { if (f.uses && (f.uses.per === rid || (r.endTemp && f.uses.per === 'encounter') || (fullNight && ['dawn','round'].includes(f.uses.per)))) f.usesLeft = null; if (r.endTemp) f.cdLeft = 0; }
  const V = E.compute(ch);
  for (const p of ch.pools) {
    if(!(p.kind==='health'&&rules?.dead(ch))) {
      if((fullHeal&&p.kind==='health')||nightlyFull(p)) {
        const before=num(p.cur);p.cur=V.pools[p.id].max;
        if(p.cur>before)events.push({type:'float',pool:p.id,text:'+'+(p.cur-before),kind:'gain'});
      } else applyRefresh(ch, V, p, rid, events);
    }
    if (r.endTemp && p.kind === 'health') p.temp = 0;
  }
  if(rid==='rest')rules?.recover(ch,Number(r.hours)||8,events);
  for (const f of ch.features) if (isOn(f)) fire(ch, f, 'refresh', events, rid);
  if(fullNight){
    if(fullHeal&&ch.d35?.hp)ch.d35.hp.nonlethal=0;
    // Settle expiring buffs, exhaustion and any rest triggers before final refill.
    // This also prevents a later maximum-HP change from reducing the restored HP.
    E.settle(ch,events); const final=E.compute(ch);
    for(const p of ch.pools){
      if((fullHeal&&p.kind==='health'&&!rules?.dead(ch))||nightlyFull(p)){
        const before=num(p.cur);p.cur=final.pools[p.id].max;p.lastMax=p.cur;
        if(p.cur>before)events.push({type:'float',pool:p.id,text:'+'+(p.cur-before),kind:'gain'});
      }
    }
  }
  // A progression resource has its own explicit reset rule; encounter end alone is not a reset.
  T(events, r.name, 'gold', { big: true, sub: fullHeal ? 'Full HP and nightly abilities restored' : 'Abilities refreshed' });
  S(events, 'rest');
  E.log(ch, r.name + ': abilities refreshed', 'gold');
};
E.passTime = (ch, rounds, events) => {
  const inner = [];
  const hpBefore = ch.pools.map((p) => num(p.cur));
  for (let i = 0; i < rounds; i++) tick(ch, inner, true);
  const ended = inner.filter((e) => e.type === 'toast' && e.kind === 'fade').map((e) => e.text.replace(/ ended$/, ''));
  const label = rounds >= 600 ? rounds / 600 + (rounds === 600 ? ' hour' : ' hours') : rounds >= 10 ? rounds / 10 + (rounds === 10 ? ' minute' : ' minutes') : rounds + (rounds === 1 ? ' round' : ' rounds');
  T(events, label + ' pass', 'round', { sub: ended.length ? 'Ended: ' + ended.slice(0, 4).join(', ') + (ended.length > 4 ? '…' : '') : 'Nothing expired' });
  ch.pools.forEach((p, i) => { const d = num(p.cur) - hpBefore[i]; if (d) events.push({ type: 'float', pool: p.id, text: (d > 0 ? '+' : '−') + Math.abs(d), kind: d > 0 ? 'gain' : 'loss' }); });
  S(events, 'tick');
  E.log(ch, label + ' passed' + (ended.length ? ' — ended ' + ended.join(', ') : ''), 'round');
};
E.toggleAction = (ch, actId, events) => {
  const used = num(ch.combat.used[actId]);
  const V = E.compute(ch);
  const av = V.actions[actId]; if (!av) return;
  ch.combat.used[actId] = used >= av.max || (av.max === Infinity && used > 0) ? 0 : used + 1;
};

/* ---------- tags ---------- */
E.tagSlug = (t) => String(t || '').toLowerCase().trim().replace(/^#/, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
const DMG_WORDS = ['fire', 'cold', 'acid', 'electricity', 'sonic', 'force', 'holy', 'unholy', 'earth', 'wind', 'water', 'lightning', 'thunder', 'light', 'darkness', 'shadow', 'poison', 'negative', 'positive', 'psychic', 'radiant', 'necrotic', 'ice', 'chakra', 'ki', 'reiatsu'];
const COND_TAGS = { shaken: ['fear', 'mind-affecting'], frightened: ['fear', 'mind-affecting'], panicked: ['fear', 'mind-affecting'], cowering: ['fear'], confused: ['mind-affecting', 'compulsion'], dazed: ['mind-affecting'], fascinated: ['mind-affecting', 'compulsion'], charmed: ['mind-affecting', 'charm'], dominated: ['mind-affecting', 'compulsion'], sickened: ['poison'], nauseated: ['poison'], poisoned: ['poison'], diseased: ['disease'], paralyzed: ['paralysis'], stunned: ['stun'], sleeping: ['sleep'], asleep: ['sleep'], blinded: ['sight'], deafened: ['sound'], fatigued: ['fatigue'], exhausted: ['fatigue'], 'energy-drained': ['negative-energy', 'death'], petrified: ['petrification'], grappled: ['grapple'], entangled: ['movement'], prone: ['movement'], staggered: ['movement'], dying: ['death'] };
E.autoTags = (ch, f) => {
  const t = new Set();
  const add = (x) => { const s = E.tagSlug(x); if (s) t.add(s); };
  add(f.kind); add({ passive: 'passive', toggle: 'toggle', action: 'use' }[f.mode]);
  const at = ch.actionTypes.find((a) => a.id === f.action); if (at) add(at.name);
  for (const a of f.actions || []) { const x = ch.actionTypes.find((y) => y.id === a); if (x) add(x.name); }
  for (const c of f.costs || []) { const p = ch.pools.find((x) => x.id === c.pool); if (p) add(p.abbr || p.name); }
  const g = ch.groups.find((x) => x.id === f.group); if (g) add(g.name);
  if (f.cat) add(f.cat);
  const stat = (id) => ch.stats.find((s) => s.id === id);
  for (const m of f.mods || []) {
    const tt = String(m.t || '');
    if (/^(hit|dmg|dice):/.test(tt)) add('offense');
    if (/^dice:/.test(tt) && m.dtype) add(m.dtype);
    if (/^max:/.test(tt)) add('resources');
    if (/^group:|^act:/.test(tt)) add('action-economy');
    const s = stat(tt.replace(/^#/, ''));
    const tags = s ? (s.tags || []) : tt.startsWith('#') ? [tt.slice(1)] : [];
    const id = s ? s.id : tt;
    if (/^(ac|touch|ff|flat|dr|sr|resist|hardness|deflect)/.test(id) || tags.includes('defense')) add('defense');
    if (/^(fort|ref|will|save)/.test(id) || tags.includes('save')) add('saves');
    if (/speed|move|fly|swim|climb/.test(id)) add('movement');
    if (tags.includes('ability') || /^(str|dex|con|int|wis|cha)$/.test(id)) add('ability-scores');
    if (tags.includes('skill')) add('skills');
    if (/init/.test(id)) add('initiative');
    if (tags.includes('attack') || /^(bab|melee|ranged|grapple|cmb)/.test(id)) add('offense');
  }
  for (const tr of f.trig || []) {
    if (tr.fx === 'heal') add('healing');
    if (tr.fx === 'damage') add('damage-over-time');
    if (tr.fx === 'temp') add('temp-hp');
    if (tr.on === 'zero') add('last-stand');
  }
  if (f.summon) add('summon');
  if (f.portrait || f.kind === 'form') add('form');
  if (f.param) add('adjustable');
  if (!E.blank(f.cd && f.cd.v)) add('cooldown');
  if (f.uses && !E.blank(f.uses.max)) add(f.uses.per === 'round' ? 'per-round' : f.uses.per === 'encounter' ? 'per-encounter' : 'per-day');
  const text = (f.name + ' ' + (f.desc || '')).toLowerCase();
  for (const w of DMG_WORDS) if (new RegExp('\\b' + w + '\\b').test(text)) add(w);
  if (/\bheal|regain|regenerat|restore/.test(text)) add('healing');
  if (/\bteleport|dimension door|blink\b/.test(text)) add('teleport');
  if (/\binvisib/.test(text)) add('stealth');
  if (/\bfly|flight|wings\b/.test(text)) add('flight');
  if (f.kind === 'condition') { const k = E.tagSlug(f.name); add('condition'); for (const x of COND_TAGS[k] || []) add(x); }
  if (f.saveEnds && f.saveEnds.stat) add('save-ends');
  return [...t];
};
E.featTags = (ch, f) => [...new Set((f.tags || []).map(E.tagSlug).concat(E.autoTags(ch, f)))].filter(Boolean);

/* ---------- action economy extras ---------- */
E.split = (ch, from, to, events) => {
  const V = E.compute(ch);
  const av = V.actions[from]; if (!av) return false;
  if (av.max !== Infinity && av.used >= av.max) { T(events, 'No ' + (V.ctx.actById[from] || {}).name + ' left to split', 'warn'); return false; }
  ch.combat.adj = ch.combat.adj || {};
  ch.combat.adj[from] = num(ch.combat.adj[from]) - 1;
  for (const t of to) ch.combat.adj[t] = num(ch.combat.adj[t]) + 1;
  const nm = (id) => (V.ctx.actById[id] || { name: id }).name;
  T(events, nm(from) + ' → ' + to.map(nm).join(' + '), 'info', { sub: 'Split for this round' });
  E.log(ch, 'Split ' + nm(from) + ' into ' + to.map(nm).join(' + '), 'info');
  return true;
};
E.readyAction = (ch, actId, trigger, events) => {
  const V = E.compute(ch);
  spendAction(ch, V, actId, events);
  ch.combat.ready = { act: actId, trigger: String(trigger || '').slice(0, 120) };
  const nm = (V.ctx.actById[actId] || { name: 'action' }).name;
  T(events, 'Readied a ' + nm + ' action', 'info', { sub: trigger || '' });
  E.log(ch, 'Readied ' + nm + (trigger ? ': ' + trigger : ''), 'info');
};
E.worsen = (ch, fid, events) => {
  const f = feat(ch, fid); if (!f || !f.ladder) return false;
  if(window.CampaignRules35?.enabled(ch)&&window.CampaignRules35.idStage(fid)>0)return window.CampaignRules35.advance(ch,1,events);
  const next = feat(ch, f.ladder) || ch.features.find((x) => E.tagSlug(x.name) === E.tagSlug(f.ladder));
  if (!next) return false;
  const src = f.src; const left = f.left;
  if (f.on) E.deactivate(ch, f.id, events, 'worsened to ' + next.name);
  if (!next.on) E.activate(ch, next.id, events, { force: true, free: true, src });
  if (next.on && typeof left === 'number' && typeof next.left !== 'number') next.left = left;
  return true;
};

/* keep state consistent after any change */
E.settle = (ch, events) => {
  for (let pass = 0; pass < 6; pass++) {
    const V = E.compute(ch);
    let changed = false;
    for (const p of ch.pools) {
      const max = V.pools[p.id].max;
      if (p.lastMax == null) p.lastMax = max;
      if (max !== p.lastMax) {
        if (p.track !== 'clamp') p.cur = num(p.cur) + (max - p.lastMax);
        p.lastMax = max;
      }
      if (num(p.cur) > max) p.cur = max;
      if (p.kind !== 'health' && num(p.cur) < 0) p.cur = 0;
    }
    for (const f of ch.features) if (f.on && (f.requires || []).length) {
      const miss = f.requires.map((id) => V.ctx.featById[id]).find((r) => r && !isOn(r));
      if (miss) { E.deactivate(ch, f.id, events, 'needs ' + miss.name); changed = true; }
    }
    for (const g of ch.groups) {
      const gv = V.groups[g.id]; if (!gv) continue;
      const on = ch.features.filter((f) => f.group === g.id && f.on).sort((a, b) => num(b.startedAt) - num(a.startedAt));
      while (on.length > gv.max) { const f = on.pop(); E.deactivate(ch, f.id, events, g.name + ' limit'); changed = true; }
    }
    for (const f of ch.features) if (f.usesLeft != null) { const m = E.usesMax(V, f); if (m !== null && f.usesLeft > m) f.usesLeft = m; }
    if (!changed) break;
  }
  ch.updatedAt = Date.now();
};

/* the portrait to show: the newest active feature that carries its own picture (forms) */
E.activePortrait = (ch) => {
  const withPic = ch.features.filter((f) => f.portrait && isOn(f) && f.mode !== 'passive').sort((a, b) => num(b.startedAt) - num(a.startedAt));
  return withPic.length ? { src: withPic[0].portrait, fid: withPic[0].id, name: withPic[0].name } : { src: ch.portrait, fid: null };
};

/* ---------- misc helpers for the UI ---------- */
E.fmtRounds = (r) => {
  if (r === 'enc') return 'enc';
  if (r == null) return '';
  if (r < 100) return String(r);
  if (r < 600) return Math.round(r / 10) + 'm';
  if (r < 14400) return Math.round(r / 60) / 10 + 'h';
  return Math.round(r / 1440) / 10 + 'd';
};
E.fmtRoundsLong = (r) => {
  if (r === 'enc') return 'until the encounter ends';
  if (r == null) return 'until ended';
  if (r < 10) return r + (r === 1 ? ' round' : ' rounds');
  if (r < 600) return r + ' rounds (' + Math.round(r / 10 * 10) / 10 + ' min)';
  return r + ' rounds (' + Math.round(r / 600 * 10) / 10 + ' hr)';
};
E.signed = (v) => (v >= 0 ? '+' : '−') + Math.abs(Math.round(v * 100) / 100);
E.fmtNum = (v) => { const r = Math.round(v * 100) / 100; return Math.abs(r) >= 10000 ? r.toLocaleString('en-US') : String(r); };
E.targetLabel = (ch, t) => {
  if (!t) return '?';
  const [kind, rest] = t.includes(':') ? [t.slice(0, t.indexOf(':')), t.slice(t.indexOf(':') + 1)] : ['stat', t];
  const atk = (id) => (id === '*' ? 'all attacks' : id[0] === '#' ? id.slice(1) + ' attacks' : (ch.attacks.find((a) => a.id === id) || {}).name || id);
  if (kind === 'stat') { if (t[0] === '#') return 'all ' + t.slice(1); const s = ch.stats.find((x) => x.id === t); return s ? s.name : t; }
  if (kind === 'hit') return 'to-hit (' + atk(rest) + ')';
  if (kind === 'dmg') return 'damage (' + atk(rest) + ')';
  if (kind === 'dice') return 'bonus dice (' + atk(rest) + ')';
  if (kind === 'max') { const p = ch.pools.find((x) => x.id === rest); return 'max ' + (p ? p.name : rest); }
  if (kind === 'group') { const g = ch.groups.find((x) => x.id === rest); return (g ? g.name : rest) + ' slots'; }
  if (kind === 'act') { const a = ch.actionTypes.find((x) => x.id === rest); return (a ? a.name : rest) + ' actions'; }
  return t;
};
E.modText = (ch, m) => {
  if (m.dice) return '+' + m.dice + (m.dtype ? ' ' + m.dtype : '') + ' → ' + E.targetLabel(ch, m.t);
  const bt = m.bt && m.bt !== 'untyped' ? ' ' + ((ch.bonusTypes.find((b) => b.id === m.bt) || {}).name || m.bt).toLowerCase() : '';
  const v = String(m.v ?? '').trim();
  const isNum = /^-?\d+(\.\d+)?$/.test(v);
  const val = isNum ? E.signed(parseFloat(v)) : (v.startsWith('-') ? '−(' + v.slice(1) + ')' : '+(' + v + ')');
  const op = m.op || 'add';
  const tl = E.targetLabel(ch, m.t);
  let s = op === 'set' ? tl + ' becomes ' + v : op === 'max' ? tl + ' at least ' + v : op === 'min' ? tl + ' at most ' + v : op === 'mul' ? tl + ' ×' + v : val + bt + ' ' + tl;
  if (m.sit) s += ' (situational' + (m.note ? ': ' + m.note : '') + ')';
  else if (m.note) s += ' (' + m.note + ')';
  return s;
};
})();

/* Campaign rules: numeric conditions, deliberate rest and explicit DM resurrection. */
(function(root){'use strict';
const E=root.Engine, R=root.CampaignRules35={};
R.normalizeFullRest=h=>{if(!h||typeof h!=='object')h={};if(h.fullRestRule30!==1){h.fullRest=true;h.fullRestRule30=1;}return h;};
R.house=ch=>ch?.d35?.flags?.house||{};
R.enabled=ch=>R.house(ch).progressiveExhaustion===true;
const names=['Normal','Fatigued','Exhausted','Severely Exhausted','Fatal Exhaustion'];
const ids=['','sys_cond_fatigued','sys_cond_exhausted','sys_cond_severe_exhaustion','sys_cond_fatal_exhaustion'];
R.stage=ch=>{if(!ch?.d35)return 0;const f=ch.d35.flags||{};if(Number.isInteger(f.exhaustionStage))return Math.min(4,Math.max(0,f.exhaustionStage));for(let i=4;i>=1;i--)if(ch.features?.some(x=>x.id===ids[i]&&x.on))return i;return 0;};
R.name=n=>names[n]||names[0];
R.idStage=id=>ids.indexOf(id);
R.immune=ch=>[...(ch.immune||[]),...(ch.d35?.immune||[]),...(ch.d35?.auto?.immune||[])].some(v=>['fatigue','fatigued','exhaustion','exhausted'].includes(E.tagSlug(typeof v==='string'?v:v?.text||'')));
R.sync=ch=>{if(!R.enabled(ch)&&R.stage(ch)!==4)return;const n=R.stage(ch);ch.d35.flags.exhaustionStage=n;for(const f of ch.features||[]){const i=R.idStage(f.id);if(i>0){f.on=i===n;f.left=null;}}};
R.set=(ch,n,events=[],resurrect=false)=>{if((!R.enabled(ch)&&!(resurrect&&R.dead(ch)))||!Number.isInteger(n)||n<0||n>4)return false;const prior=R.stage(ch);if(prior===4&&n<4&&!resurrect)return false;if(n>prior&&R.immune(ch))return false;if(prior>n&&prior<4){ch.combat.pgmConditionClear32=[...new Set([...(ch.combat.pgmConditionClear32||[]),ids[prior].replace('sys_cond_','')])];}ch.d35.flags.exhaustionStage=n;ch.d35.flags.exhaustionRestHours=0;R.sync(ch);if(!R.enabled(ch)&&n===0){for(const f of ch.features||[])if(R.idStage(f.id)>0)f.on=false;}if(n!==prior){E.log(ch,'Exhaustion: '+names[prior]+' → '+names[n],n===4?'bad':'info');events.push({type:'toast',text:n===4?'Fatal exhaustion — dead':names[n],kind:n===4?'bad':'info'});}return true;};
R.advance=(ch,n,ev)=>R.set(ch,Math.min(4,R.stage(ch)+n),ev);
R.recover=(ch,hours,events=[])=>{if(!R.enabled(ch)||!Number.isFinite(hours)||hours<=0||R.stage(ch)===4)return false;let n=R.stage(ch),left=hours+Math.max(0,Number(ch.d35.flags.exhaustionRestHours)||0);const required=[0,8,1,12];while(n>0&&left>=required[n]){left-=required[n];n--;R.set(ch,n,events);}ch.d35.flags.exhaustionRestHours=n?left:0;return true;};
R.deathAt=(ch,V)=>{const con=Math.max(0,Number(V?.stats?.con?.value)||10);if(ch?.d35?.race?.id==='campaign-viltrumite')return -10-Math.ceil(Math.max(0,Math.floor((con-10)/2))/2);const x=R.house(ch).deathAt;return x==='-con'?-con:x===0?0:-10;};
R.dead=ch=>R.stage(ch)===4;
R.fastHeal=(ch,ev)=>{if(R.house(ch).autoFastHealing!==true||R.dead(ch))return;const hp=E.healthPool(ch),n=Math.max(0,Math.floor(Number(ch.d35?.auto?.fastHealing)||0));if(hp&&n>0&&hp.cur>R.deathAt(ch,E.compute(ch)))E.adjustPool(ch,hp.id,n,ev);};
R.preset=()=>({maxHp:true,fullRest:true,fullRestRule30:1,deathAt:-10,progressiveExhaustion:true,autoFastHealing:true,startingLevel:3,startingGold:6000,variants:{gestalt:true},stacking:{}});
R.apply=(ch,h)=>{if(!ch?.d35||!h||typeof h!=='object')return;const old=R.stage(ch);ch.d35.flags.house=R.normalizeFullRest(E.clone(h));if(R.enabled(ch))ch.d35.flags.exhaustionStage=old;else if(old!==4){delete ch.d35.flags.exhaustionStage;delete ch.d35.flags.exhaustionRestHours;}for(const b of ch.bonusTypes||[])if(typeof h.stacking?.[b.id]==='boolean')b.stack=h.stacking[b.id]?'stack':'highest';};
})(typeof window!=='undefined'?window:globalThis);
