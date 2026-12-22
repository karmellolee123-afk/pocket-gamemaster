/* The gamemaster's rulebook: finds the built-in rules that matter to a question, so the local AI answers from
   the real text instead of from memory. No AI is used here; it is a plain word search that runs on this PC.
     await RuleBook.lookup(question, { previous, maxChars }) -> { refs: [{ k, id, n }], text }
   Two searches are combined:
     1. names: anything in the reference called by name ("power attack", "fireball", "evasion")
     2. rules text: sections of the core rules that talk about the same things (BM25, titles count most) */
(function () {
'use strict';
const S = window.SRD;
const RB = (window.RuleBook = {});

/* ---------- words ---------- */
const STOP = new Set(('a an and any are as at be been but by can could did do does for from get gets give go had has have he her him his how i if in into is it its ' +
  'just let like make many may me more much my need no not of off on one or our out please rule rules she should so some tell than that the their them then there these they this ' +
  'those to too up us use used using very was we what when where which while who why will with work works would you your about explain mean means happens happen thing things ' +
  'good best better hello hey hi thanks thank ok okay sheet character im ive dont doesnt cant whats am want know show help every other get got now still really exactly long far ' +
  'player gm dm say said think see try way best new right look walk plain words raise someone name two joke tonight today').split(' '));
// how players say it -> how the rules say it
const SAY = [
  [/\baoos?\b/g, 'attack of opportunity'], [/\bac\b/g, 'armor class'], [/\bhp\b/g, 'hit points'], [/\bsr\b/g, 'spell resistance'], [/\bdr\b/g, 'damage reduction'],
  [/\bbab\b/g, 'base attack bonus'], [/\btwf\b|\bdual[ -]?wield\w*|\btwo weapons\b/g, 'two weapon fighting'], [/\bxp\b/g, 'experience'], [/\basf\b/g, 'arcane spell failure'],
  [/\bcrits?\b/g, 'critical hit'], [/\bnat(?:ural)? (?:20|1)s?\b/g, 'natural attack roll critical hit'], [/\bcdg\b/g, 'coup de grace'], [/\b(?:5|five)[ -]?(?:foot|ft|feet) step\b/g, 'take 5 foot step'],
  [/\b(?:below|under|negative|at|0|zero) (?:0 |zero )?(?:hit points)\b/g, 'dying disabled hit points'], [/\bbleed(?:ing)? out\b|\bknocked out\b/g, 'dying unconscious'],
  [/\b(?:this|my|your|each|every|next|whose) turn\b/g, ' '], [/\bhow many attacks\b|\biterative\w*(?: attacks?)?/g, 'full attack base attack bonus'], [/\bstack(?:s|ing)?\b/g, 'stack combining magical effects'],
  [/\bbull ?rush\w*/g, 'bull rush'], [/\bmulti ?class\w*/g, 'multiclass'], [/\bupcast\w*/g, 'metamagic'],
  [/\bstand(?:ing)? up\b|\bget(?:ting)? up\b/g, 'stand up prone'], [/\bsaves?\b/g, 'saving throw'], [/\binit\b/g, 'initiative'], [/\bdifficult terrain\b/g, 'difficult terrain obstacles'],
  [/\bheal(?:ing)? (?:over ?night|naturally|while (?:i )?(?:sleep|rest)\w*)\b/g, 'natural healing'], [/\bcast(?:ing)? defensively\b/g, 'casting defensively concentration'],
];
// a light stem, so "grappling", "grappled" and "grapple" are the same word
const stem = (w) => {
  if (w.length < 4 || /\d/.test(w)) return w;
  let s = w.replace(/ies$/, 'y').replace(/(ss|us|is)$/, '$1_').replace(/s$/, '').replace(/_$/, '');
  if (s.length > 5) s = s.replace(/(?:ing|ed|er)$/, '');
  if (s.length > 3) s = s.replace(/e$/, '').replace(/([bdgklmnprt])\1$/, '$1');
  return s;
};
const plain = (s) => String(s || '').toLowerCase().replace(/[’'`]/g, '').replace(/[^a-z0-9+]+/g, ' ').trim();
const toks = (s) => { const p = plain(s); return p ? p.split(' ').map(stem) : []; };
const STOPSTEM = new Set([...STOP].map(stem));
const say = (s) => { let t = String(s || '').toLowerCase().replace(/[’']/g, ''); for (const [re, to] of SAY) t = t.replace(re, to); return t; };

/* ---------- what is searched ---------- */
// Pages that repeat what the structured lists already hold, or that only matter at some tables. Optional and epic
// rules must not answer an ordinary question as if they were the standard rule.
const SKIP_PAGE = /^(feats[A-Z]|monsterFeats|spells[A-Z]|spellList|monsters[A-Z](?!sRaces)|skills[A-Z]|epic(?!Levels)|unearthed|divine(?!Spells)|salient|tips|psionic(Feats|Powers.|Monsters|Descriptions|.*List)|(cleric|druid|wizard|bard|paladin|ranger)(Spells|Domains))/;
const NAMED = ['conditions', 'skills', 'feats', 'spells', 'classes', 'races', 'weapons', 'armor', 'goods', 'magicItems', 'domains', 'powers', 'monsters', 'martial', 'specialMagic'];
// how likely a bare word means this kind of thing ("sleep" the word or Sleep the spell)
const KIND = { rules: 1.15, conditions: 1.15, skills: 1.05, feats: 1, feature: 1, spells: 0.9, classes: 0.75, races: 0.6, weapons: 0.75, armor: 0.75, goods: 0.45, magicItems: 0.75, domains: 0.5, powers: 0.6, monsters: 0.7, martial: 0.8, specialMagic: 0.6 };
const ASKED = { spells: /\b(spells?|cast|casts|casting)\b/, feats: /\bfeats?\b/, powers: /\b(powers?|manifest\w*|psionic\w*)\b/, skills: /\b(skills?|checks?|ranks?)\b/, conditions: /\b(conditions?|condition|am i|being|while)\b/, monsters: /\b(monsters?|creatures?|fight|fighting)\b/, domains: /\bdomains?\b/, classes: /\b(class|classes|levels?)\b/, races: /\brace|races\b/, armor: /\barmou?r|shield\b/, weapons: /\bweapons?\b/, magicItems: /\b(items?|magic items?|wear|wearing)\b/, goods: /\b(buy|cost|gear)\b/ };
const LABEL = { rules: 'Rules', conditions: 'Condition', skills: 'Skill', feats: 'Feat', spells: 'Spell', classes: 'Class', races: 'Race', weapons: 'Weapon', armor: 'Armor', goods: 'Gear', magicItems: 'Magic item', domains: 'Domain', powers: 'Psionic power', monsters: 'Monster', martial: 'Maneuver', specialMagic: 'Special magic' };

const optionalOn = () => !!(window.App && window.App.settings && window.App.settings.uaFeats);
const wantsOptional = (q) => optionalOn() || /\b(unearthed|variant|gestalt|optional rule)/.test(q);
const cleanTitle = (t) => String(t || '').replace(/\s*\[[^\]]*\]\s*$/, '').trim();
// merged table cells come through as the same text repeated across the row
const docText = (r) => S.docText((r.doc || []).map((d) => (d.t ? { t: d.t.map((row) => row.filter((c, i) => c !== '' && (i === 0 || c !== row[i - 1]))).filter((row) => row.length) } : d)));

let built = null;
function build() {
  const docs = [], names = new Map(), df = new Map();
  const addName = (phrase, hit) => { const t = toks(phrase); if (!t.length || t.length > 7) return; const k = t.join(' '); const a = names.get(k); if (!a) names.set(k, [hit]); else if (!a.some((x) => x.e === hit.e && x.f === hit.f)) a.push(hit); };
  const addDoc = (hit, title, path, body) => {
    const tf = new Map(), T = toks(title), P = toks(path), B = toks(body);
    for (const w of B) tf.set(w, (tf.get(w) || 0) + 1);
    const all = new Set([...tf.keys(), ...T, ...P]); for (const w of all) df.set(w, (df.get(w) || 0) + 1);
    docs.push({ hit, tf, T: new Set(T), P: new Set(P), len: B.length });
  };
  const classPages = new Set(S.list('classes').map((c) => String(c.src || '').replace(/\.html$/, '')));
  for (const r of S.list('rules')) {
    const ua = /^unearthed/.test(r.page);
    if ((!ua && SKIP_PAGE.test(r.page)) || classPages.has(r.page) || !(r.doc || []).length) continue;
    const hit = { k: 'rules', e: r, n: cleanTitle(r.title), ua };
    if (!ua) addName(hit.n.replace(/\([^)]*\)/g, ''), hit);
    addDoc(hit, hit.n, (r.path || []).join(' ') + (ua ? ' ' + r.pageTitle : ''), docText(r));
  }
  for (const k of NAMED) for (const e of S.list(k)) {
    const hit = { k, e, n: e.name };
    addName(e.name, hit);
    const par = e.name.replace(/\s*\([^)]*\)/g, ''); if (par !== e.name) addName(par, hit);
    const comma = /^(.+?),\s*(.+)$/.exec(e.name); if (comma) addName(comma[2] + ' ' + comma[1], hit);
    if (k === 'classes') for (const f of e.features || []) {
      if (!f || !f.name || !f.text || /^(weapon and armor|class (skills|features)|spells|bonus feats?|ex-)/i.test(f.name)) continue;
      addName(f.name.replace(/\s*\([^)]*\)/g, ''), { k, e, f, n: e.name + ': ' + f.name });
    }
    if (k === 'conditions' || k === 'skills') addDoc(hit, e.name, '', bodyOf(hit));
  }
  const avg = docs.reduce((n, d) => n + d.len, 0) / Math.max(1, docs.length);
  const vocab = new Set(df.keys()); for (const key of names.keys()) for (const w of key.split(' ')) vocab.add(w);
  return { docs, names, df, avg, vocab, n: docs.length };
}
const FAILED = new Set();
let loading = null;
RB.ready = () => {
  if (built) return Promise.resolve(true);
  if (!loading) loading = (async () => {
    // one missing file must not take the rest of the rulebook with it
    await Promise.all(['rules', ...NAMED].map((k) => S.load(k).catch(() => FAILED.add(k))));
    built = build(); loading = null; return true;
  })().catch((e) => { loading = null; throw e; });
  return loading;
};
RB.missing = () => [...FAILED];

/* ---------- reading an entry ---------- */
const FIELDS = {
  spells: [['schoolLine', 'School'], ['level', 'Level'], ['comp', 'Components'], ['time', 'Casting time'], ['range', 'Range'], ['target', 'Target'], ['area', 'Area'], ['effect', 'Effect'], ['dur', 'Duration'], ['save', 'Saving throw'], ['sr', 'Spell resistance']],
  powers: [['discipline', 'Discipline'], ['level', 'Level'], ['time', 'Manifesting time'], ['range', 'Range'], ['target', 'Target'], ['area', 'Area'], ['effect', 'Effect'], ['dur', 'Duration'], ['save', 'Saving throw'], ['pr', 'Power resistance'], ['pp', 'Power points']],
  feats: [['prereq', 'Prerequisites'], ['benefit', 'Benefit'], ['normal', 'Normal'], ['special', 'Special']],
  weapons: [['cat', 'Category'], ['hand', 'Size'], ['cost', 'Cost'], ['dmgS', 'Damage (Small)'], ['dmgM', 'Damage (Medium)'], ['crit', 'Critical'], ['range', 'Range increment'], ['weight', 'Weight'], ['type', 'Type']],
  armor: [['kind', 'Kind'], ['cost', 'Cost'], ['bonus', 'Armor bonus'], ['maxDex', 'Max Dex bonus'], ['acp', 'Armor check penalty'], ['asf', 'Arcane spell failure'], ['speed30', 'Speed (30 ft.)'], ['weight', 'Weight']],
  goods: [['cost', 'Cost'], ['weight', 'Weight']],
  magicItems: [['aura', 'Aura'], ['cl', 'Caster level'], ['price', 'Price'], ['prereq', 'Requirements']],
  classes: [['alignment', 'Alignment'], ['hd', 'Hit die: d'], ['skillPts', 'Skill points per level'], ['classSkillsText', 'Class skills'], ['requirements', 'Requirements'], ['prof', 'Proficiencies']],
  races: [['abil', 'Ability adjustments'], ['size', 'Size'], ['speed', 'Speed'], ['la', 'Level adjustment'], ['favored', 'Favored class']],
};
const str = (v) => (v == null || v === '' ? '' : typeof v !== 'object' ? String(v) : Array.isArray(v) ? v.map(str).filter(Boolean).join('; ') : Object.entries(v).map(([a, b]) => a + ' ' + str(b)).join(', '));
function bodyOf(hit) {
  const e = hit.e;
  if (hit.f) return hit.f.text;
  if (hit.k === 'rules') return docText(e);
  const L = (FIELDS[hit.k] || []).map(([f, n]) => { const v = str(e[f]); return v ? n + (n.endsWith(' d') ? '' : ': ') + v : ''; }).filter(Boolean);
  const head = hit.k === 'feats' ? L.join('\n') : L.join('. ');
  const more = [str(e.text)];
  if (hit.k === 'skills') more.unshift(...Object.entries(e.fields || {}).map(([a, b]) => a + ': ' + str(b)), str(e.synergy));
  if (hit.k === 'monsters') more.unshift(str(e.type), Object.entries(e.stats || {}).map(([a, b]) => a + ': ' + str(b)).join('. '));
  if (hit.k === 'races') more.unshift((e.traits || []).map(str).join('\n'));
  if (hit.k === 'classes') more.unshift('Features: ' + (e.features || []).map((f) => f.name).join(', '));
  if ((e.doc || []).length && !e.text) more.push(S.docText(e.doc));
  return [head, ...more].filter(Boolean).join('\n');
}
// keep the start (what it is) and the paragraphs that talk about the question, in their own order
function excerpt(text, words, max) {
  text = String(text || '').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
  if (text.length <= max) return text;
  const parts = text.split('\n').flatMap((p) => (p + '\n').length > 500 ? (p + '\n').match(/.+?(?:[.!?]\s+|\n|$)/gs) || [p + '\n'] : [p + '\n']);
  const sc = parts.map((p, i) => { const t = new Set(toks(p)); let s = i === 0 ? 100 : Math.max(0, 0.6 - i * 0.05); for (const w of words) if (t.has(w)) s += built ? idf(w) : 1; return { i, s }; });
  const keep = new Set(); let used = 0;
  for (const { i } of sc.sort((a, b) => b.s - a.s)) { if (used + parts[i].length > max) { if (!used) return text.slice(0, max - 1) + '…'; continue; } keep.add(i); used += parts[i].length; }
  let out = '', prev = -1;
  for (const i of [...keep].sort((a, b) => a - b)) { if (i !== prev + 1) out = out.trimEnd() + ' … '; out += parts[i]; prev = i; }
  return out.trim() + (prev < parts.length - 1 ? ' …' : '');
}

/* ---------- searching ---------- */
const idf = (w) => Math.log(1 + (built.n - (built.df.get(w) || 0) + 0.5) / ((built.df.get(w) || 0) + 0.5));
// one typo in a longer word ("graple", "invisibilty") finds the word it was meant to be
function near1(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const A = a.slice(i), B = b.slice(i);
  return A.slice(1) === B || A === B.slice(1) || A.slice(1) === B.slice(1) || (A[0] === B[1] && A[1] === B[0] && A.slice(2) === B.slice(2));
}
function spell(w) {
  if (w.length < 5 || built.vocab.has(w) || STOPSTEM.has(w)) return w;
  let best = w, bd = -1;
  for (const v of built.vocab) if (v[0] === w[0] && v.length > 3 && near1(w, v)) { const d = built.df.get(v) || 0; if (d > bd) { bd = d; best = v; } }
  return best;
}
const srcRank = (e) => (!e.src || e.src === 'core' || /\.html$/.test(e.src) ? 0 : e.referenceOnly ? 3 : /homebrew|supplemental/.test(e.src) ? 2 : 1);

const byPin = (a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || b.score - a.score;
function find(question) {
  const raw = String(question || '');
  // a right-click question names its subject in quotes: that is what it is about
  const quoted = [...raw.matchAll(/[“"]([^”"]{2,60})[”"]/g)].map((m) => toks(m[1]).join(' '));
  const said = say(raw), words = toks(said).map(spell), optional = wantsOptional(said);
  const plainAsked = new Set(plain(raw).split(' ').map((w) => w.replace(/s$/, '')));
  const out = new Map();
  const add = (hit, score, pin) => { const key = hit.k + '|' + hit.e.id + (hit.f ? '|' + hit.f.name : ''), o = out.get(key); if (!o) out.set(key, { hit, score, pin: !!pin }); else o.score = Math.max(o.score, score) + Math.min(o.score, score) * 0.5; };
  const ownClasses = new Set((((window.App && window.App.ch && window.App.ch.d35) || {}).classes || []).map((c) => String(c.name).toLowerCase()));

  /* 1. things called by name, longest first, so "improved grapple" isn't also read as something shorter */
  const used = new Array(words.length).fill(false);
  for (let len = Math.min(7, words.length); len > 0; len--) for (let i = 0; i + len <= words.length; i++) {
    if (used.slice(i, i + len).some(Boolean)) continue;
    const part = words.slice(i, i + len), key = part.join(' ');
    if (part.every((w) => STOPSTEM.has(w) || /^\d+$/.test(w))) continue;
    let hits = built.names.get(key); if (!hits) continue;
    const isQuoted = quoted.includes(key);
    hits = hits.filter((h) => (!h.ua || optional) && !((h.e.src === 'ua' || h.e.generic) && !optional) && (!h.e.referenceOnly || len > 1 || isQuoted));
    if (!hits.length) continue;
    used.fill(true, i, i + len);
    const worth = part.reduce((n, w) => n + (STOPSTEM.has(w) ? 0.3 : Math.min(6, idf(w))), 0) / Math.sqrt(len);
    // a whole multi-word name, or a word the rules text hardly uses, is no coincidence
    const sure = Math.max(worth, isQuoted ? 7 : len > 1 ? 5 : 0) * (len === 1 && (built.df.get(part[0]) || 0) <= 3 ? 1.6 : 1);
    hits = hits.map((h) => {
      const kind = h.f ? 'feature' : h.k;
      let s = sure * (KIND[kind] || 0.6) * (len > 1 ? 1.7 : 1) * (isQuoted ? 1.6 : 1) * [1, 0.85, 0.75, 0.6][srcRank(h.e)];
      if (ASKED[h.k] && !h.f && ASKED[h.k].test(said)) s *= 1.35;
      if (h.f) s *= ownClasses.has(String(h.e.name).toLowerCase()) ? 1.3 : words.includes(stem(plain(h.e.name))) ? 1.3 : 0.8;
      return { h, s };
    }).sort((a, b) => b.s - a.s);
    // a spell, feat, item, feature or monster called by its own name is always looked up, whatever else the question
    // mentions ("does fireball allow a save"). A bare word must be written as the name is: "sleeping" isn't Sleep.
    const generic = hits.some(({ h }) => h.k === 'rules');
    const pinned = (h) => h.k !== 'rules' && (isQuoted || (len > 1 ? !generic || !h.f : said.includes(h.e.name.toLowerCase() + ' ' + stem(h.k)) || worth >= 3 && plainAsked.has(plain(h.e.name).replace(/s$/, ''))));
    // the same feature on ten classes, or one name in two books: the best one per kind is enough
    const kinds = new Set(); for (const { h, s } of hits) { const kd = h.f ? 'feature' : h.k; if (kinds.has(kd)) continue; kinds.add(kd); add(h, s, !kinds.pinned && pinned(h)); kinds.pinned = true; if (kinds.size >= 3) break; }
  }

  /* 2. rules sections about the same things */
  const q = [...new Set(words)].filter((w) => !STOPSTEM.has(w) && !/^\d+$/.test(w) && built.df.has(w));
  const total = q.reduce((n, w) => n + idf(w), 0);
  if (total) for (const d of built.docs) {
    if (d.hit.ua && !optional) continue;
    let s = 0, cover = 0, titled = 0;
    for (const w of q) {
      const tf = d.tf.get(w) || 0, I = idf(w), inT = d.T.has(w), inP = d.P.has(w);
      if (!tf && !inT && !inP) continue;
      cover += I; if (inT) titled += I;
      s += I * ((tf * 2.2) / (tf + 1.2 * (0.35 + 0.65 * d.len / built.avg)) * 0.55 + (inT ? 1.3 : 0) + (inP ? 0.6 : 0));
    }
    if (!s) continue;
    cover /= total;
    // without a word in its title or parent, a section has to cover nearly the whole question
    const inPath = q.some((w) => d.P.has(w));
    if (!titled && !inPath && (cover < 0.75 || q.length < 2)) continue;
    add(d.hit, s * (0.35 + 0.65 * cover) * (titled ? 0.6 + 0.4 * titled / [...d.T].reduce((n, w) => n + (STOPSTEM.has(w) ? 0 : idf(w)), 0.01) : cover > 0.95 ? 0.85 : 0.55));
  }
  return { list: [...out.values()].sort(byPin), q };
}

const MIN_SCORE = 3.2;
RB.lookup = async (question, opts = {}) => {
  await RB.ready();
  const max = opts.maxChars || 5500, limit = opts.limit || 5;
  // the app's own numbers follow a right-click question; they aren't what was asked
  const asked = String(question || '').split('\n\nWhat the app shows')[0].slice(0, 600);
  let { list, q } = find(asked);
  // "what about with a reach weapon?" only makes sense with the question before it
  const follow = opts.previous && (q.length < 2 && !(list[0] && list[0].score >= MIN_SCORE * 2) || /^\s*(and|but|so|what about|what if|how about|then|also)\b|\b(it|that|they|them|those)\b/i.test(asked));
  if (follow) {
    const before = find(String(opts.previous).split('\n\nWhat the app shows')[0].slice(0, 600));
    if (q.length) for (const x of before.list) { const same = list.find((y) => y.hit === x.hit); if (same) same.score += x.score * 0.6; else list.push({ hit: x.hit, score: x.score * 0.7, pin: x.pin }); }
    else if (/\?|\b(it|that|they|them|those|why|more)\b/i.test(asked)) list = before.list;
    q = [...new Set(q.concat(before.q))]; list.sort(byPin);
  }
  const top = list.reduce((m, x) => Math.max(m, x.score), 0); if (top < MIN_SCORE) return { refs: [], text: '' };
  // when the question is only about something with a name, extra sections must be about that too
  const about = new Set(list.filter((x) => x.pin).flatMap((x) => toks(x.hit.f ? x.hit.f.name : x.hit.e.name)));
  if (about.size && q.every((w) => about.has(w))) {
    const phrases = list.filter((x) => x.pin).map((x) => plain(x.hit.f ? x.hit.f.name.replace(/\s*\([^)]*\)/g, '') : x.hit.e.name));
    list = list.filter((x) => x.pin || q.every((w) => toks(x.hit.n + ' ' + (x.hit.e.path || []).join(' ')).includes(w)) || phrases.some((p) => plain(bodyOf(x.hit)).includes(p)));
  }
  const floor = Math.max(MIN_SCORE, top * 0.42), seen = new Set(), refs = [], blocks = [];
  let left = max;
  for (const { hit, score, pin } of list) {
    if (!pin && score < floor || refs.length >= limit || left < 250) break;
    const same = hit.k + '|' + hit.e.id + (hit.f ? '|' + hit.f.name : ''); if (seen.has(same)) continue; seen.add(same);
    const e = hit.e, src = e.src === 'mythic-homebrew' ? 'campaign mythic content' : /homebrew/.test(e.src || '') ? 'campaign homebrew' : e.src === 'ua' || hit.ua ? 'Unearthed Arcana, optional' : e.sourceBook || (hit.k === 'rules' ? e.pageTitle : '');
    const head = '[' + (hit.f ? 'Class feature' : LABEL[hit.k]) + '] ' + hit.n + (src ? ' (' + src + ')' : '');
    const room = Math.min(left - head.length - 2, refs.length ? Math.round(max * 0.3) : Math.round(max * 0.5));
    // many book-only entries hold just a listing (level, price, page): say so, or the AI will make up the rest
    const listing = e.referenceOnly && !['monsters', 'goods'].includes(hit.k);
    const body = listing ? 'The app only has this listing, not what it does' + (e.sourceBook ? '; the full text is in ' + e.sourceBook + (e.sourcePage || e.pdfPage ? ' p. ' + (e.sourcePage || e.pdfPage) : '') : '') + '. Say so and do not guess what it does. ' + ['level', 'time', 'range', 'dur', 'discipline', 'price'].filter((f) => str(e[f])).map((f) => f + ': ' + str(e[f])).join('. ') : excerpt(bodyOf(hit), q, room);
    if (!body) continue;
    const block = head + '\n' + body;
    blocks.push(block); left -= block.length + 2; refs.push({ k: hit.k, id: e.id, n: refs.some((x) => x.n === hit.n) ? hit.n + ' (' + (hit.k === 'rules' ? e.pageTitle : LABEL[hit.k]) + ')' : hit.n });
  }
  return { refs, text: blocks.join('\n\n') };
};
})();
