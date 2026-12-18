/* Spellcasting extras for 3.5: preparing spells (with metamagic), casting with metamagic, concentration checks,
   arcane spell failure rolls, cleric domains (granted powers, domain spells, swapping a prepared spell for a cure
   or inflict spell), druids swapping for summon nature's ally, wizard specialist schools, and spell-like abilities
   (from race traits, templates, domains, or added by hand). Plugs into the Spells tab and into casting. */
(function () {
'use strict';
const E = window.Engine, D = window.D35, FX = window.FX35, UI = window.UI, S35 = window.Sheet35;
const esc = UI.esc, icon = UI.icon, glyph = UI.glyph, num = E.num;
const SP = (window.Spells35 = {});
const App = () => window.App;
const sgn = (n) => (n >= 0 ? '+' : '−') + Math.abs(n);
const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const m = (t, v, bt, o) => Object.assign({ t, v: String(v), bt: bt || 'untyped', op: 'add' }, o || {});
const sit = (t, v, bt, note) => m(t, v, bt, { sit: true, note: note || '' });
const sd = (d, ck) => { d.spells = d.spells || {}; return (d.spells[ck] = d.spells[ck] || {}); };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
const infoFor = (ch, ck) => D.spellInfo(ch, App().V || E.compute(ch)).find((s) => s.ck === ck) || null;
const score = (d, a) => { const V = App() && App().V; return V && V.stats[a] ? V.stats[a].value : num((d.abil[a] || {}).base) || 10; };

/* ---------- arcane or divine; armor spell failure ---------- */
SP.isArcane = (def) => { const c = (def && def.cast) || {}; if (c.arcane != null) return !!c.arcane; if (c.list) return /brd|sor|wiz|asn/i.test(c.list); return c.abil === 'int' || c.abil === 'cha'; };
SP.asf = (ch, V, s) => {
  if (!SP.isArcane(s.def)) return 0;
  let v = V.stats.asf ? num(V.stats.asf.value) : 0;
  const armor = D.armorWorn(ch.d35);
  // bards cast in light armor without spell failure (a shield still counts)
  if (armor && ((s.cls.key || '') === 'bard' || (s.def.cast && s.def.cast.lightArmorOk)) && /light/i.test(armor.armor.kind || '')) v -= D.firstInt(armor.armor.asf);
  return Math.max(0, v);
};

/* ---------- metamagic ---------- */
const META = { 'empower-spell': ['Empower', 'variable numbers ×1.5'], 'enlarge-spell': ['Enlarge', 'range doubled'], 'extend-spell': ['Extend', 'duration doubled'], 'heighten-spell': ['Heighten', 'counts as a higher-level spell (save DC goes up)'], 'maximize-spell': ['Maximize', 'variable numbers at their maximum'], 'quicken-spell': ['Quicken', 'cast as a swift action, one per round'], 'silent-spell': ['Silent', 'no verbal component'], 'still-spell': ['Still', 'no somatic component, so no spell failure roll'], 'widen-spell': ['Widen', 'area doubled'], 'intensify-spell': ['Intensify', 'maximized, then doubled'], 'enhance-spell': ['Enhance', 'damage dice cap raised'] };
const mn = (id) => (META[id] || [id])[0];
SP.metaFeats = (ch) => {
  const out = [];
  for (const f of ch.features) {
    if (f.mode === 'passive' && f.off) continue;
    let id = f.origin && META[f.origin.id] ? f.origin.id : null;
    if (!id) { const x = /^(empower|enlarge|extend|heighten|maximize|quicken|silent|still|widen|intensify|enhance) spell$/i.exec(f.name.trim()); if (x) id = x[1].toLowerCase() + '-spell'; }
    if (id && !out.some((o) => o.id === id)) out.push({ id, name: META[id][0], adj: FX.METAMAGIC[id] || 0 });
  }
  return out;
};
const metaLevel = (L, meta, hTo) => { let lv = meta.includes('heighten-spell') ? Math.max(L, num(hTo) || L) : L; for (const id of meta) if (id !== 'heighten-spell') lv += FX.METAMAGIC[id] || 0; return lv; };
SP.metaPick = (ch, f, purpose) => new Promise((res) => {
  const have = SP.metaFeats(ch), L0 = num(f.origin.level), s = infoFor(ch, f.origin.cls), spont = s && s.cast.type !== 'prepared';
  if (!have.length) { UI.toast({ text: 'You have no metamagic feats', kind: 'fade' }); return res(null); }
  const mo = UI.modal({ title: (purpose === 'prep' ? 'Prepare ' : 'Cast ') + f.name + ' with metamagic', icon: 'magic-swirl', cls: 'narrow', onClose: () => res(null),
    body: '<div class="meta35">' + have.map((x) => '<label class="check"><input type="checkbox" data-mm="' + x.id + '"> <b>' + esc(x.name) + '</b> <small>' + (x.id === 'heighten-spell' ? 'to level <input class="in sm" id="mmH" type="number" min="' + Math.min(9, L0 + 1) + '" max="9" value="' + Math.min(9, L0 + 1) + '">' : '+' + x.adj + (x.adj === 1 ? ' level' : ' levels')) + ' · ' + esc(META[x.id][1]) + '</small></label>').join('') + '</div><p class="hint" id="mmOut"></p>',
    footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="mmGo">' + (purpose === 'prep' ? 'Prepare' : 'Cast') + '</button>' });
  const read = () => { const meta = [...mo.querySelectorAll('[data-mm]:checked')].map((i) => i.dataset.mm); const h = mo.querySelector('#mmH'); const hTo = h ? num(h.value) : 0; return { meta, heighten: hTo, L: metaLevel(L0, meta, hTo) }; };
  const upd = () => {
    const r = read(), quick = r.meta.includes('quicken-spell');
    mo.querySelector('#mmOut').innerHTML = r.meta.length ? 'Uses a <b>level ' + r.L + '</b> slot' + (quick ? ' · swift action' : purpose !== 'prep' && spont ? ' · takes a full-round action (spontaneous casters need the extra time)' : '') + (r.L > 9 ? ' · <b class="bad">there are no slots above 9th level</b>' : '') : 'Tick the metamagic you want to add.';
    mo.querySelector('#mmGo').disabled = !r.meta.length || r.L > 9;
  };
  mo.addEventListener('change', upd); mo.addEventListener('input', upd); upd();
  mo.querySelector('#mmGo').onclick = () => { const r = read(); UI._onClose = null; UI.closeModal(); res(r); };
});

/* ---------- casting (wraps App.useFeature for spells) ---------- */
SP.cast = (f, anchor, opts = {}) => {
  const ch = App().ch, d = ch.d35, ck = f.origin.cls, s = infoFor(ch, ck);
  if (!s) return SP._origUse(f.id, anchor, opts);
  const x = sd(d, ck), prepared = s.cast.type === 'prepared', L0 = num(f.origin.level);
  if (prepared && (x.prep || []).length && !opts.meta) {
    const mine = x.prep.filter((p) => p.fid === f.id && !p.used);
    if (!mine.length) {
      if (!opts.force) { UI.toast({ text: f.name + ' isn’t prepared', sub: x.prep.some((p) => p.fid === f.id) ? 'You’ve cast every copy you prepared. Hold Shift and click to cast it anyway.' : 'Prepare it on the Spells tab, or hold Shift and click to cast it anyway.', kind: 'bad', icon: f.icon }); try { window.Sfx.play('error'); } catch (e) { /* quiet */ } return; }
      return doCast(ch, f, s, { L: L0, meta: [], force: true });
    }
    const kinds = new Set(mine.map((p) => p.L + ':' + (p.meta || []).join(',')));
    if (kinds.size > 1) return UI.menuPop('Which prepared ' + f.name + '?', [...kinds].map((k) => { const p = mine.find((q) => q.L + ':' + (q.meta || []).join(',') === k); return { label: f.name + (p.meta && p.meta.length ? ' (' + p.meta.map(mn).join(', ') + ')' : ''), note: 'level ' + p.L + ' slot', icon: 'spell-book', go: () => doCast(ch, f, s, { L: p.L, meta: p.meta || [], heighten: p.heighten, prep: p.id, force: opts.force }) }; }), anchor);
    const p = mine[0];
    return doCast(ch, f, s, { L: p.L, meta: p.meta || [], heighten: p.heighten, prep: p.id, force: opts.force });
  }
  return doCast(ch, f, s, { L: opts.meta ? opts.L : L0, meta: opts.meta || [], heighten: opts.heighten, force: opts.force, act: opts.act });
};
function doCast(ch, f, s, c) {
  const ck = s.ck, spont = s.cast.type !== 'prepared', quick = c.meta.includes('quicken-spell');
  const label = f.name + (c.meta.length ? ' (' + c.meta.map(mn).join(', ') + ')' : '');
  let direct=null;
  const castDC=s.levels.find(x=>x.L===num(f.origin.level))?.dc;
  const pending=!c.meta.length&&!c.force?window.SceneNPC?.captureCast(ch,f,s.cl,castDC):null;
  const F=window.Foundry,sel=F?.selection?.();const shared=!ch.pgmSceneKey&&!c.meta.length&&!c.force&&f.origin?.srd===true&&f.mode==='action'&&F?.connected&&F.supportsEffects?.()?window.SceneNPC?.spellPreset(f.origin.id,s.cl,castDC):null;let sharedCast=false;
  App().act('Cast ' + label, (ev) => {
    const x = sd(ch.d35, ck);
    const pid = 'slot_' + ck + '_' + c.L, hasPool = ch.pools.some((p) => p.id === pid);
    // arcane spell failure is rolled BEFORE anything happens: a failed spell is lost (its slot or prepared copy and its
    // action are used up) and none of its effects take place. Only spells with a somatic component; Still Spell skips it.
    const V0 = E.compute(ch), asf = SP.asf(ch, V0, s), comp = /Components?:\s*([^\n]+)/i.exec(f.desc || '');
    if (asf > 0 && comp && /\bS\b/.test(comp[1]) && !c.meta.includes('still-spell')) {
      const r = 1 + Math.floor(Math.random() * 100);
      if (r <= asf) {
        if (hasPool) E.adjustPool(ch, pid, -1, ev);
        const pp = c.prep && (x.prep || []).find((y) => y.id === c.prep); if (pp) pp.used = true;
        const act = quick ? 'swift' : c.meta.length && spont && (!f.action || f.action === 'standard') ? 'fullround' : f.action;
        if (ch.combat && ch.combat.inCombat && act) E.spendAction(ch, V0, act, ev);
        ev.push({ type: 'toast', text: f.name + ' fizzles!', sub: 'Arcane spell failure: rolled ' + r + ' on d%, needed over ' + asf + '. The spell is lost and nothing happens.', kind: 'bad', icon: f.icon }); ev.push({ type: 'sound', s: 'fail' });
        E.log(ch, f.name + ' lost to arcane spell failure (rolled ' + r + ', needed over ' + asf + ')', 'bad');
        return;
      }
      E.log(ch, 'Spell failure check for ' + f.name + ': rolled ' + r + ' (needed over ' + asf + ')', 'info');
    }
    const keep = { costs: f.costs, action: f.action, actions: f.actions };
    if (hasPool) f.costs = [{ pool: pid, amt: '1' }];
    if (quick) { f.action = 'swift'; f.actions = []; } else if (c.meta.length && spont && (!f.action || f.action === 'standard')) { f.action = 'fullround'; f.actions = []; }
    let ok = false;
    try { ok = E.activate(ch, f.id, ev, { force: c.force, act: c.meta.length ? undefined : c.act }); } finally { f.costs = keep.costs; f.action = keep.action; f.actions = keep.actions; }
    if (!ok) return;
    direct=pending;sharedCast=!!shared;
    const p = c.prep && (x.prep || []).find((y) => y.id === c.prep); if (p) p.used = true;
    if (c.meta.includes('extend-spell') && f.mode === 'toggle' && typeof f.left === 'number') f.left *= 2;
    if (c.meta.length) E.log(ch, label + ' (level ' + c.L + ' slot): ' + c.meta.map((id) => META[id][1]).join('; '), 'info');
  });
  if(direct)window.SceneNPC?.resolveCast(direct);
  if(sharedCast){if(!sel?.ids?.length||shared.single&&sel.ids.length!==1){UI.toast({text:'Spell cast — choose valid targets before rolling effect',sub:'Resolve this cast manually; do not cast again.',kind:'warn'});return;}window.Dice.damage(label,shared.formula,{pgmEffectKind:shared.kind,pgmSelection:sel,pgmNote:(shared.save==='half'?'Reflex half, DC '+shared.dc+'. ':'')+(shared.sr?'Spell resistance applies; CL '+shared.cl+'. ':'')+'DM: verify affected targets and final effect; no automatic geometry.'});}

}

/* ---------- preparing ---------- */
SP.prepAdd = (fid, o = {}) => {
  const ch = App().ch, f = ch.features.find((y) => y.id === fid); if (!f || !f.origin) return;
  const ck = f.origin.cls, L = o.L != null ? o.L : num(f.origin.level);
  App().edit((c) => { const x = sd(c.d35, ck); (x.prep = x.prep || []).push({ id: E.uid('pp'), fid, L, meta: o.meta || [], heighten: o.heighten || 0, used: false, dom: !!f.origin.domain }); });
  const s = infoFor(ch, ck), lv = s && s.levels.find((y) => y.L === L), n = (sd(ch.d35, ck).prep || []).filter((p) => p.L === L).length;
  if (lv && n > lv.perDay) UI.toast({ text: 'That’s ' + n + ' level-' + L + ' spells prepared', sub: 'You have ' + lv.perDay + ' level-' + L + ' slots. Kept anyway; your DM decides.', kind: 'warn' });
};
SP.prepRemove = (fid) => {
  const ch = App().ch, f = ch.features.find((y) => y.id === fid); if (!f || !f.origin) return;
  App().edit((c) => { const x = sd(c.d35, f.origin.cls); const list = x.prep || []; let i = -1; for (let k = list.length - 1; k >= 0; k--) if (list[k].fid === fid && !list[k].used) { i = k; break; } if (i < 0) for (let k = list.length - 1; k >= 0; k--) if (list[k].fid === fid) { i = k; break; } if (i >= 0) list.splice(i, 1); });
};
// prepared spells come back after a night's rest (slots refill on the same rest)
const origRefresh = E.refresh;
E.refresh = (ch, rid, events) => { const r = origRefresh(ch, rid, events); if (rid === 'rest' && ch.d35) for (const x of Object.values(ch.d35.spells || {})) for (const p of (x && x.prep) || []) p.used = false; return r; };

/* ---------- domains ---------- */
let DOMS = null;
SP.domains = () => {
  if (DOMS && DOMS.length) return DOMS;
  const raw = (window.SRD && window.SRD.list('domains')) || [];
  DOMS = raw.map((x) => {
    const text = String(x.text || ''), pm = /Granted Powers?:\s*([\s\S]*?)(?:\nSpell Name|$)/i.exec(text), spells = [];
    const re = /^\s*(\d)\s+([^|\n]+?)\s*[:*†‡]*\s*\|/gm; let k;
    while ((k = re.exec(text))) { const L = +k[1]; if (L >= 1 && L <= 9 && !spells[L]) spells[L] = k[2].replace(/[:*†‡]+$/, '').trim(); }
    return { id: x.id || E.slug(x.name), name: x.name, power: pm ? pm[1].trim() : '', spells };
  });
  return DOMS;
};
const domById = (id) => SP.domains().find((x) => x.id === id) || null;
// what granted powers do (the text comes from the SRD; this is the part the sheet can count)
const DFX = {
  animal: { cs: ['Knowledge (nature)'], sla: [['Speak with Animals', 1]] },
  community: { mods: () => [m('sk_diplomacy', 2, 'competence')], sla: [['Calm Emotions', 1]] },
  knowledge: { cs: ['Knowledge (all)'], boost: /^divination/i },
  plant: { cs: ['Knowledge (nature)'], turn: ['plant', ''] },
  travel: { cs: ['Survival'], act: (L) => ({ name: 'Freedom of movement (Travel domain)', mode: 'toggle', action: 'free', uses: { max: String(L), per: 'dawn' }, dur: { v: '1', u: 'rounds' }, desc: 'Act normally regardless of magic that impedes movement, as freedom of movement. One round per use, ' + L + ' rounds a day.' }) },
  trickery: { cs: ['Bluff', 'Disguise', 'Hide'] },
  weather: { cs: ['Survival'] },
  chaos: { boost: /\[[^\]]*chaotic/i }, evil: { boost: /\[[^\]]*evil/i }, good: { boost: /\[[^\]]*good/i }, law: { boost: /\[[^\]]*lawful/i }, healing: { boost: /\(healing\)/i },
  death: { act: (L) => ({ name: 'Death touch', mode: 'action', action: 'standard', uses: { max: '1', per: 'dawn' }, roll: { damage: L + 'd6' }, desc: 'Melee touch attack. Roll ' + L + 'd6: if the total is at least the creature’s current hit points, it dies (no save).' }) },
  repose: { act: (L) => ({ name: 'Death touch (Repose domain)', mode: 'action', action: 'standard', uses: { max: '1', per: 'dawn' }, roll: { damage: L + 'd6' }, desc: 'Spell-like death touch. Melee touch attack; roll ' + L + 'd6: if the total is at least the creature’s current hit points, it dies.' }) },
  destruction: { act: (L) => ({ name: 'Smite (Destruction domain)', mode: 'toggle', action: 'free', uses: { max: '1', per: 'dawn' }, dur: { v: '1', u: 'rounds' }, mods: [m('hit:*', 4), m('dmg:*', L)], desc: 'Declare before one melee attack: +4 to hit and +' + L + ' damage if it hits. A miss still uses it.' }) },
  luck: { act: () => ({ name: 'Good fortune (Luck domain)', mode: 'action', action: 'free', uses: { max: '1', per: 'dawn' }, desc: 'Reroll one roll you just made, before you know whether it worked. You must take the new roll.' }) },
  protection: { act: (L) => ({ name: 'Protective ward', mode: 'action', action: 'standard', uses: { max: '1', per: 'dawn' }, desc: 'Touch a creature: it gets a +' + L + ' resistance bonus on its next saving throw within 1 hour.' }) },
  strength: { act: (L) => ({ name: 'Feat of strength', mode: 'toggle', action: 'free', uses: { max: '1', per: 'dawn' }, dur: { v: '1', u: 'rounds' }, mods: [m('str', L, 'enhancement')], desc: '+' + L + ' enhancement bonus to Strength for 1 round.' }) },
  sun: { act: () => ({ name: 'Greater turning', mode: 'action', action: 'standard', uses: { max: '1', per: 'dawn' }, desc: 'Once a day, in place of a normal turning: undead that would be turned are destroyed instead.' }) },
  air: { turn: ['earth', 'air'] }, earth: { turn: ['air', 'earth'] }, fire: { turn: ['water', 'fire'] }, water: { turn: ['fire', 'water'] },
};
SP.extraCS = (d) => { const out = []; for (const x of Object.values(d.spells || {})) for (const id of (x && x.domains) || []) out.push(...((DFX[id] && DFX[id].cs) || [])); return out; };
SP.clBoost = (ch, f) => {
  const x = (ch.d35.spells || {})[f.origin && f.origin.cls]; if (!x || !x.domains) return [];
  const line = String(f.desc || '').split('\n')[0];
  return x.domains.filter((id) => DFX[id] && DFX[id].boost && DFX[id].boost.test(line)).map((id) => (domById(id) || { name: cap(id) }).name);
};
const hasDomains = (s) => (s.cls.key || '') === 'cleric' || /clr/i.test(s.cast.list || '') || s.levels.some((L) => L.domain);
const isDruid = (s) => (s.cls.key || '') === 'druid' || /drd/i.test(s.cast.list || '');
const canSpec = (s) => (s.cls.key || '') === 'wizard' || (s.cast.type === 'prepared' && SP.isArcane(s.def) && !/brd|asn/i.test(s.cast.list || ''));

/* ---------- spell-like abilities ---------- */
const TPL_SLA = {
  'half-celestial': [[1, 'Protection from Evil', 3], [1, 'Bless'], [3, 'Aid'], [3, 'Detect Evil'], [5, 'Cure Serious Wounds'], [5, 'Neutralize Poison'], [7, 'Holy Smite'], [7, 'Remove Disease'], [9, 'Dispel Evil'], [11, 'Holy Word'], [13, 'Holy Aura', 3], [13, 'Hallow'], [15, 'Mass Charm Monster'], [17, 'Summon Monster IX'], [19, 'Resurrection']],
  'half-fiend': [[1, 'Darkness', 3], [3, 'Desecrate'], [5, 'Unholy Blight'], [7, 'Poison', 3], [9, 'Contagion'], [11, 'Blasphemy'], [13, 'Unholy Aura', 3], [13, 'Unhallow'], [15, 'Horrid Wilting'], [17, 'Summon Monster IX'], [19, 'Destruction']],
};
let NAMES = null;
const spellNames = () => {
  if (NAMES && NAMES.length) return NAMES;
  NAMES = window.SRD.list('spells').map((e) => ({ n: window.SRD.norm(e.name).replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim(), e })).filter((x) => x.n.length > 2).sort((a, b) => b.n.length - a.n.length);
  return NAMES;
};
// "1/day—dancing lights, ghost sound" / "Speak with animals 1/day; Cha 10+: …" / "at will—detect magic"
SP.slaFromText = (text, d) => {
  const out = []; text = String(text || '');
  if (!/spell-like|\/\s*day|per day|at will/i.test(text) || !window.SRD || !window.SRD.ready('spells')) return out;
  const clauses = text.replace(/\(([^)]*)\)/g, (x) => x.replace(/[.;]/g, ',')).split(/[.;](?:\s|$)/);
  const names = spellNames();
  for (const cl of clauses) {
    let per = null, n = 1; const md = /(\d+)\s*\/\s*day/i.exec(cl);
    if (md) { per = 'day'; n = +md[1]; } else if (/once (?:per|a|each) day/i.test(cl)) per = 'day'; else if (/twice (?:per|a|each) day/i.test(cl)) { per = 'day'; n = 2; } else if (/three times (?:per|a|each) day/i.test(cl)) { per = 'day'; n = 3; } else if (/at will/i.test(cl)) per = 'will';
    if (!per) continue;
    const req = /\bcha(?:risma)?(?:\s+score)?(?:\s+of)?(?:\s+at\s+least)?\s*(\d+)/i.exec(cl);
    if (req && score(d, 'cha') < +req[1]) continue;
    const low = ' ' + window.SRD.norm(cl).replace(/[()]/g, ' ').replace(/\s+/g, ' ') + ' ', found = [];
    for (const x of names) if (low.includes(' ' + x.n + ' ') && !found.some((y) => y.n.includes(x.n))) found.push(x);
    for (const x of found) out.push({ name: x.e.name, spellId: x.e.id, per, n });
  }
  const clm = /caster level (\d+)/i.exec(text); if (clm) for (const o of out) o.cl = +clm[1];
  return out;
};
const slaSpec = (s, lv) => {
  const ready = window.SRD && window.SRD.ready('spells');
  const e = ready ? (s.spellId && window.SRD.get('spells', s.spellId)) || ((window.SRD.find('spells', s.name) || {}).entry) : null;
  const cl = num(s.cl) || lv || 1, base = e ? FX.spellFeature(e, { cl }) : null;
  const per = s.per === 'will' ? 'at will' : (s.n || 1) + '/day';
  const nice = (n) => String(n).replace(/^(.+?),\s*(Mass|Greater|Lesser|Improved|Swift)$/i, '$2 $1');
  return { name: nice(e ? e.name : cap(s.name)) + (s.per === 'will' ? ' (at will)' : ''), icon: base ? base.icon : 'magic-swirl', kind: 'ability', cat: 'Spell-like abilities', mode: base ? base.mode : 'action', action: (base && base.action) || 'standard',
    mods: base ? base.mods : [], dur: base ? base.dur : { v: '', u: 'rounds' }, tags: ['sla'].concat(base ? base.tags.filter((t) => t !== 'spell') : []),
    uses: s.per === 'will' ? { max: '', per: '' } : { max: String(s.n || 1), per: 'dawn' },
    desc: 'Spell-like ability, ' + per + ', caster level ' + cl + (s.from ? ' (' + s.from + ')' : '') + '. No components and no spell failure; save DC 10 + spell level + Cha modifier. Using it provokes attacks of opportunity unless you use it defensively (Concentration).' + (base ? '\n\n' + base.desc : '') };
};

/* ---------- system features: domain powers, specialist school, spell-like abilities ---------- */
FX.extraFeatures = FX.extraFeatures || [];
FX.extraFeatures.push((ch, d, cc, add, want) => {
  const lv = cc.level, slas = [];
  // spells added before durations used the class's caster level: switch them over
  for (const f of ch.features) if (f.kind === 'spell' && f.origin && f.origin.srd && f.origin.cls) { const clx = '@' + f.origin.cls + '_cl', sub = (v) => String(v).replace(/@level\b/g, clx); if (f.dur && /@level\b/.test(f.dur.v || '')) f.dur.v = sub(f.dur.v); if ((f.mods || []).some((x) => /@level\b/.test(x.v))) f.mods = f.mods.map((x) => Object.assign({}, x, { v: sub(x.v) })); }
  for (const x of cc.list) {
    const ck = 'c' + x.i, sx = (d.spells || {})[ck]; if (!sx) continue;
    for (const id of sx.domains || []) {
      const dom = domById(id), fx = DFX[id] || {}; if (!dom) continue;
      const power = dom.power || (sx.domPower || {})[id] || '';
      add('dom_' + ck + '_' + id, { name: dom.name + ' domain', icon: 'holy-symbol', cat: 'Domains', mode: 'passive', mods: fx.mods ? fx.mods(x.L) : [], desc: (power || 'Granted power not in the SRD text; type it in from the Domains button on the Spells tab.') + '\n\nDomain spells: ' + dom.spells.map((n, L) => (n ? L + ' ' + n : '')).filter(Boolean).join(', ') }, { type: 'domain', id });
      if (fx.act) add('dom_' + ck + '_' + id + '_act', Object.assign({ icon: 'holy-symbol', cat: 'Domains', kind: 'ability' }, fx.act(x.L)), { type: 'domain-power', id });
      if (fx.turn) add('dom_' + ck + '_' + id + '_turn', { name: fx.turn[1] ? 'Turn ' + fx.turn[0] + ' / rebuke ' + fx.turn[1] + ' creatures' : 'Rebuke ' + fx.turn[0] + ' creatures', icon: 'holy-symbol', cat: 'Domains', kind: 'ability', mode: 'action', action: 'standard', uses: { max: '3 + @cha.mod', per: 'dawn' }, roll: { check: '1d20 + @cha.mod', damage: '2d6 + ' + x.L + ' + @cha.mod' }, desc: 'Works like turning undead, against ' + fx.turn[0] + (fx.turn[1] ? ' creatures (and rebukes ' + fx.turn[1] + ' creatures)' : ' creatures') + '. 3 + Cha modifier times a day.' }, { type: 'domain-power', id });
      for (const [nm, n] of fx.sla || []) slas.push({ name: nm, per: 'day', n, cl: x.L, from: dom.name + ' domain', key: 'dom_' + id });
    }
    if (sx.school) add('spec_' + ck, { name: 'Specialist: ' + cap(sx.school), icon: 'spell-book', cat: 'Spells', mode: 'passive', mods: [sit('sk_spellcraft', 2, 'untyped', 'to learn ' + sx.school + ' spells')], desc: 'One extra spell per day of each level, for ' + sx.school + ' spells only. +2 on Spellcraft checks to learn ' + sx.school + ' spells.' + ((sx.banned || []).length ? '\n\nProhibited schools: ' + sx.banned.map(cap).join(', ') + '. You can’t learn or cast those spells (scrolls and wands of them too).' : '') }, { type: 'specialist', school: sx.school });
  }
  // race traits and templates that list spell-like abilities
  for (const f of want) if (f.origin && (f.origin.type === 'race' || f.origin.type === 'template')) for (const s of SP.slaFromText(f.desc, d)) slas.push(Object.assign(s, { from: f.origin.type === 'race' ? (d.race && d.race.name) || 'race' : f.name, key: f.origin.type }));
  for (const t of d.templates || []) {
    const tab = TPL_SLA[String(t.id || '').replace(/_.*/, '')]; if (!tab || Math.max(score(d, 'int'), score(d, 'wis')) < 8) continue;
    for (const [hd, nm, n] of tab) if (lv >= hd) slas.push({ name: nm, per: 'day', n: n || 1, cl: lv, from: t.name, key: 'tpl' });
  }
  for (const s of d.slas || []) slas.push(Object.assign({ user: true, key: 'u_' + s.id }, s));
  const seen = new Set();
  for (const s of slas) {
    const id = 'sla_' + (s.user ? s.key : s.key + '_' + E.slug(s.name)); if (seen.has(id)) continue; seen.add(id);
    add(id, slaSpec(s, lv), { type: 'sla', id: s.spellId || '', sla: true, user: !!s.user, slaId: s.user ? s.id : null, from: s.from || '' });
  }
});

/* ---------- the Spells tab ---------- */
const btn = (k, ck, label, extra) => '<button type="button" class="mini-btn" data-sp="' + k + '" data-c="' + esc(ck) + '"' + (extra || '') + '>' + label + '</button>';
SP.view = (ch, V) => {
  const info = D.spellInfo(ch, V), mm = SP.metaFeats(ch);
  let h = S35.headCard(ch, V);
  if (!info.length) h += '<section class="s35-card"><p class="hint">No spellcasting classes. Classes that cast spells (bard, cleric, druid, paladin, ranger, sorcerer, wizard and homebrew casters) show their spells here.</p></section>';
  for (const s of info) h += casterCard(ch, V, s, mm);
  h += slaCard(ch, V);
  return h;
};
function casterCard(ch, V, s, mm) {
  const d = ch.d35, x = sd(d, s.ck), prepared = s.cast.type === 'prepared', usesPrep = prepared && (x.prep || []).length > 0;
  const arcane = SP.isArcane(s.def), asf = arcane ? SP.asf(ch, V, s) : 0, doms = (x.domains || []).map(domById).filter(Boolean);
  const list = ch.features.filter((f) => f.kind === 'spell' && f.origin && f.origin.cls === s.ck).sort((a, b) => num(a.origin.level) - num(b.origin.level) || a.name.localeCompare(b.name));
  const conv = isDruid(s) ? 'Swap for summon nature’s ally' : hasDomains(s) ? 'Swap for a ' + (x.convert === 'inflict' ? 'inflict' : 'cure') + ' spell' : '';
  let h = '<section class="s35-card sp35-card"><div class="sp35-top"><h3>' + esc(s.cls.name) + ' spells</h3><span>Caster level <b>' + s.cl + '</b></span><span>' + D.ABIL_ABBR[s.cast.abil] + ' ' + sgn(s.mod) + '</span><span>' + (prepared ? 'Prepares spells' : 'Casts spontaneously') + '</span>' +
    (arcane ? '<span' + (asf ? ' class="warn35"' : '') + ' title="Rolled automatically when you cast a spell with a somatic component">Spell failure ' + asf + '%</span>' : '<span>Divine (armor doesn’t matter)</span>') + '</div>';
  h += '<div class="row35 sp35-tools"><button type="button" class="mini-btn" data-s35="sp-add" data-v="' + esc(s.ck) + '">' + glyph('plus') + ' Add spells</button>' + btn('conc', s.ck, icon('meditation') + ' Concentration') +
    (hasDomains(s) ? btn('dom', s.ck, icon('holy-symbol') + ' Domains: ' + (doms.length ? esc(doms.map((y) => y.name).join(', ')) : 'pick two')) : '') +
    (canSpec(s) ? btn('spec', s.ck, icon('spell-book') + ' ' + (x.school ? 'Specialist: ' + esc(cap(x.school)) : 'Specialist school')) : '') +
    (conv ? btn('conv', s.ck, icon('healing') + ' ' + conv) : '') + (usesPrep ? btn('prep-clear', s.ck, 'Clear preparations') : '') + '</div>';
  if (prepared && !usesPrep && list.length) h += '<p class="hint sp35-hint">Use <b>Prepare</b> on a spell to get it ready for the day. Until you prepare something, Cast just spends a slot of that level.</p>';
  h += '<table class="t35 sp35"><thead><tr><th>Level</th><th>Per day</th><th>Bonus</th>' + (prepared ? '<th>Prepared</th>' : '<th>Known</th>') + '<th>Save DC</th><th>Slots</th></tr></thead><tbody>';
  for (const L of s.levels.filter((y) => y.base != null)) {
    const pool = ch.pools.find((p) => p.id === 'slot_' + s.ck + '_' + L.L), pv = pool ? V.pools[pool.id] : null, left = pool && pv ? Math.min(num(pool.cur), pv.max) : 0;
    const prepN = (x.prep || []).filter((p) => p.L === L.L).length, onList = list.filter((f) => num(f.origin.level) === L.L).length;
    const domEmpty = usesPrep && L.domain && !(x.prep || []).some((p) => p.L === L.L && p.dom);
    h += '<tr><th>' + L.L + '</th><td>' + (L.canCast ? L.perDay : '<small>needs ' + D.ABIL_ABBR[s.cast.abil] + ' ' + (10 + L.L) + '</small>') + '</td><td>' + [L.bonus ? '+' + L.bonus + ' ' + D.ABIL_ABBR[s.cast.abil] : '', L.extra ? '+' + L.extra + ' extra' : ''].filter(Boolean).join(' · ') + (L.domain ? ((L.bonus || L.extra) ? ' · ' : '') + '+1 domain' + (domEmpty ? ' <small class="warn35" title="Your domain slot needs a domain spell">empty</small>' : '') : '') + (L.spec ? ((L.bonus || L.extra || L.domain) ? ' · ' : '') + '+1 ' + esc(x.school) : '') + '</td>' +
      (prepared ? '<td class="' + (prepN > L.perDay ? 'warn35' : '') + '">' + (usesPrep ? prepN + ' / ' + L.perDay : '—') + '</td>' : '<td class="' + (L.known != null && onList > L.known ? 'warn35' : '') + '">' + (L.known != null ? onList + ' / ' + L.known : onList || '—') + '</td>') +
      '<td>' + L.dc + '</td><td class="pips35">' + (pv ? Array.from({ length: Math.min(pv.max, 30) }, (_, i) => '<span class="' + (i < left ? 'on' : '') + '"></span>').join('') : '') + '</td></tr>';
  }
  h += '</tbody></table>';
  // domain spells
  if (doms.length) {
    const maxL = Math.max(0, ...s.levels.filter((L) => L.base != null && L.canCast).map((L) => L.L));
    h += '<div class="dom35"><h4>Domain spells</h4>' + doms.map((dm) => '<div class="dom35-row"><b>' + esc(dm.name) + '</b>' + dm.spells.map((nm, L) => {
      if (!nm || L > maxL) return '';
      const have = list.find((f) => window.SRD.norm(f.name) === window.SRD.norm(nm));
      return '<span class="chip35' + (have ? ' on' : '') + '">' + L + ' · ' + esc(nm) + (have ? ' ✓' : ' <button type="button" data-sp="dom-add" data-c="' + esc(s.ck) + '" data-v="' + esc(nm) + '" data-l="' + L + '" data-d="' + esc(dm.id) + '" title="Add to your spells">+</button>') + '</span>';
    }).join('') + '</div>').join('') + '</div>';
  }
  // the spells
  const banned = x.banned || [];
  h += '<ul class="ft35 sp35-list">' + (list.length ? list.map((f) => {
    const preps = (x.prep || []).filter((p) => p.fid === f.id), unused = preps.filter((p) => !p.used).length, boost = SP.clBoost(ch, f), school = f.origin.school || '';
    const chips = preps.map((p) => '<span class="chip35' + (p.used ? ' used' : '') + '" title="' + (p.used ? 'Cast already; back after a rest' : 'Ready') + '">' + (p.meta && p.meta.length ? esc(p.meta.map(mn).join('+')) + ' · ' : '') + 'L' + p.L + (p.used ? ' ✓' : '') + '<button type="button" data-sp="prep-rm" data-c="' + esc(s.ck) + '" data-v="' + esc(p.id) + '" title="Unprepare">×</button></span>').join('');
    return '<li data-tip="feat:' + esc(f.id) + '"><span class="ft-ic">' + icon(f.icon) + '</span><span class="ft-n"><span class="ft-t"><b>' + esc(f.name) + '</b> <small>level ' + num(f.origin.level) + '</small> ' + S35.badge(f) +
      (school ? ' <span class="badge">' + esc(cap(school)) + '</span>' : '') + (banned.includes(school) ? ' <span class="badge warn">prohibited</span>' : '') + (f.origin.domain ? ' <span class="badge">domain</span>' : '') +
      (boost.length ? ' <small class="good35">CL ' + (s.cl + 1) + ' (+1 ' + esc(boost.join(', ')) + ')</small>' : '') + '</span>' +
      (chips ? '<span class="chips35">' + chips + '</span>' : '') + '<small>' + esc(String(f.desc || '').split('\n').slice(0, 2).join(' · ').slice(0, 140)) + '</small></span>' +
      (prepared ? '<button type="button" class="mini-btn" data-sp="prep+" data-v="' + esc(f.id) + '" title="Prepare one more">Prepare</button>' : '') +
      (mm.length ? '<button type="button" class="mini-btn" data-sp="meta" data-v="' + esc(f.id) + '" title="' + (prepared ? 'Prepare' : 'Cast') + ' with metamagic">✦</button>' : '') + S35.hotBtn(ch, f) +
      '<button type="button" class="mini-btn' + (usesPrep && !unused ? ' dim' : '') + '" data-a="use" data-id="' + esc(f.id) + '">Cast' + (usesPrep ? ' (' + unused + ')' : '') + '</button><button type="button" class="mini-btn" data-s35="f-rm" data-v="' + esc(f.id) + '">×</button></li>';
  }).join('') : '<li class="hint">No spells added yet.</li>') + '</ul></section>';
  return h;
}
function slaCard(ch, V) {
  const list = ch.features.filter((f) => f.origin && f.origin.type === 'sla');
  let h = '<section class="s35-card"><div class="sp35-top"><h3>Spell-like abilities</h3><span class="hint">No slots, components or spell failure</span><button type="button" class="mini-btn" data-sp="sla-add" data-c="">' + glyph('plus') + ' Add one</button></div>';
  h += '<ul class="ft35">' + (list.length ? list.map((f) => {
    const fv = V.feats[f.id] || {}, left = E.usesLeft(V, f), max = f.uses && f.uses.max ? fv.usesMax : null;
    return '<li data-tip="feat:' + esc(f.id) + '"><span class="ft-ic">' + icon(f.icon) + '</span><span class="ft-n"><span class="ft-t"><b>' + esc(f.name) + '</b> ' + (f.origin.from ? '<small>' + esc(f.origin.from) + '</small>' : '') + '</span>' + '<small>' + (left == null ? 'at will' : left + (max != null ? ' of ' + max : '') + ' left today') + '</small></span>' + S35.hotBtn(ch, f) +
      '<button type="button" class="mini-btn" data-a="use" data-id="' + esc(f.id) + '">Use</button>' + (f.origin.user ? '<button type="button" class="mini-btn" data-sp="sla-rm" data-v="' + esc(f.origin.slaId) + '" data-c="">×</button>' : '') + '</li>';
  }).join('') : '<li class="hint">None yet. Racial ones (like a gnome’s), template ones (half-celestial, half-fiend) and domain ones show up here by themselves; add others by hand.</li>') + '</ul></section>';
  return h;
}

/* ---------- pickers ---------- */
SP.domainPick = async (ck) => {
  await window.SRD.load('domains', 'spells');
  const ch = App().ch, x = sd(ch.d35, ck), cur = new Set(x.domains || []), doms = SP.domains();
  const mo = UI.modal({ title: 'Cleric domains', icon: 'holy-symbol', cls: 'wide', body: '<p class="hint">Clerics pick two domains (from their deity’s list). Each gives a granted power and one domain spell slot per spell level.</p><div class="dom35-pick">' + doms.map((dm) => '<label class="dom35-opt"><input type="checkbox" value="' + esc(dm.id) + '"' + (cur.has(dm.id) ? ' checked' : '') + '><b>' + esc(dm.name) + '</b><small>' + (dm.power ? esc(dm.power.slice(0, 170)) + (dm.power.length > 170 ? '…' : '') : '<i>Granted power isn’t in the SRD text.</i> <input class="in sm" data-pw="' + esc(dm.id) + '" placeholder="Type it in" value="' + esc((x.domPower || {})[dm.id] || '') + '">') + '</small></label>').join('') + '</div>',
    footer: '<span class="hint" id="domN"></span><span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="domGo">Save</button>' });
  const upd = () => { const n = mo.querySelectorAll('.dom35-pick input[type=checkbox]:checked').length; mo.querySelector('#domN').textContent = n + ' picked' + (n !== 2 ? ' (clerics usually have two)' : ''); };
  mo.addEventListener('change', upd); upd();
  mo.querySelector('#domGo').onclick = () => {
    const ids = [...mo.querySelectorAll('.dom35-pick input[type=checkbox]:checked')].map((i) => i.value), pw = {};
    for (const i of mo.querySelectorAll('[data-pw]')) if (i.value.trim()) pw[i.dataset.pw] = i.value.trim();
    UI.closeModal(); App().act('Domains: ' + (ids.map((id) => (domById(id) || {}).name).join(', ') || 'none'), () => { const y = sd(App().ch.d35, ck); y.domains = ids; y.domPower = Object.assign(y.domPower || {}, pw); });
  };
};
SP.specPick = (ck) => {
  const ch = App().ch, x = sd(ch.d35, ck), ban = new Set(x.banned || []);
  const mo = UI.modal({ title: 'Specialist school', icon: 'spell-book', cls: 'narrow', body: '<label class="fld"><span>Specialty</span><select class="in" id="spS"><option value="">None (generalist)</option>' + D.SCHOOLS.map((k) => '<option value="' + k + '"' + (x.school === k ? ' selected' : '') + '>' + cap(k) + '</option>').join('') + '</select></label><div class="fld"><span>Prohibited schools (two; a diviner gives up just one, and nobody can give up divination)</span><div class="spec35">' + D.SCHOOLS.map((k) => '<label class="check"><input type="checkbox" value="' + k + '"' + (ban.has(k) ? ' checked' : '') + '> ' + cap(k) + '</label>').join('') + '</div></div><p class="hint" id="spN"></p>',
    footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="spGo">Save</button>' });
  const upd = () => {
    const sc = mo.querySelector('#spS').value;
    for (const i of mo.querySelectorAll('.spec35 input')) { i.disabled = !sc || i.value === sc || i.value === 'divination'; if (i.disabled) i.checked = false; }
    const n = mo.querySelectorAll('.spec35 input:checked').length, need = sc === 'divination' ? 1 : sc ? 2 : 0;
    mo.querySelector('#spN').textContent = sc ? n + ' prohibited' + (n !== need ? ' (a ' + sc + ' specialist usually gives up ' + need + ')' : '') : 'Generalists get no extra slots and give up nothing.';
  };
  mo.addEventListener('change', upd); upd();
  mo.querySelector('#spGo').onclick = () => { const sc = mo.querySelector('#spS').value, bn = [...mo.querySelectorAll('.spec35 input:checked')].map((i) => i.value); UI.closeModal(); App().act(sc ? 'Specialist: ' + cap(sc) : 'Generalist wizard', () => { const y = sd(App().ch.d35, ck); y.school = sc || ''; y.banned = sc ? bn : []; }); };
};
const CURE = [['Cure Minor Wounds', 0, 0], ['Cure Light Wounds', 1, 5], ['Cure Moderate Wounds', 2, 10], ['Cure Serious Wounds', 3, 15], ['Cure Critical Wounds', 4, 20], ['Mass Cure Light Wounds', 1, 25], ['Mass Cure Moderate Wounds', 2, 30], ['Mass Cure Serious Wounds', 3, 35], ['Mass Cure Critical Wounds', 4, 40]];
SP.convert = (ck) => {
  const ch = App().ch, s = infoFor(ch, ck); if (!s) return;
  const x = sd(ch.d35, ck), druid = isDruid(s), usesPrep = (x.prep || []).length > 0, kind = druid ? 'summon' : x.convert === 'inflict' ? 'inflict' : 'cure';
  const opts = usesPrep ? x.prep.filter((p) => !p.used && !p.dom && (!druid || p.L >= 1)).map((p) => { const f = ch.features.find((y) => y.id === p.fid); return { p, L: p.L, label: (f ? f.name : 'A spell') + (p.meta && p.meta.length ? ' (' + p.meta.map(mn).join(', ') + ')' : '') }; })
    : s.levels.filter((L) => (!druid || L.L >= 1) && num((ch.pools.find((q) => q.id === 'slot_' + ck + '_' + L.L) || {}).cur) > 0).map((L) => ({ L: L.L, label: 'A level ' + L.L + ' slot' }));
  const nameFor = (L) => (druid ? 'Summon Nature’s Ally ' + ROMAN[Math.max(1, Math.min(9, L))] : (kind === 'inflict' ? CURE[Math.min(8, L)][0].replace('Cure', 'Inflict') : CURE[Math.min(8, L)][0]));
  const cl = s.cl + ((x.domains || []).includes('healing') && kind === 'cure' ? 1 : 0);
  const mo = UI.modal({ title: druid ? 'Swap for summon nature’s ally' : 'Swap a prepared spell', icon: druid ? 'wolf-head' : 'healing', cls: 'narrow',
    body: (druid ? '' : '<div class="seg" style="margin-bottom:10px"><button type="button" class="' + (kind === 'cure' ? 'on' : '') + '" data-cv="cure">Cure (good or neutral)</button><button type="button" class="' + (kind === 'inflict' ? 'on' : '') + '" data-cv="inflict">Inflict (evil or neutral)</button></div>') +
      (opts.length ? '<p class="hint">' + (usesPrep ? 'Give up a prepared spell (not a domain spell) to cast this instead, at the same level or lower.' : 'Spend a slot of that level.') + '</p><div class="conv35">' + opts.map((o, i) => '<button type="button" class="btn sm" data-cvi="' + i + '"><b>' + esc(nameFor(o.L)) + '</b><small>instead of ' + esc(o.label) + '</small></button>').join('') + '</div>' + (!druid && kind === 'cure' ? '<label class="check" style="margin-top:8px"><input type="checkbox" id="cvMe" checked> Heal myself</label>' : '') : '<p class="hint">Nothing left to swap: no prepared spells (or slots) left.</p>'),
    footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Close</button>' });
  mo.addEventListener('click', (e) => {
    const k = e.target.closest('[data-cv]'); if (k) { UI.closeModal(); App().quiet(() => { x.convert = k.dataset.cv; }); return SP.convert(ck); }
    const b = e.target.closest('[data-cvi]'); if (!b) return;
    const o = opts[+b.dataset.cvi], me = !!(mo.querySelector('#cvMe') && mo.querySelector('#cvMe').checked), name = nameFor(o.L);
    UI.closeModal();
    let res = null;
    if (!druid) { const c = CURE[Math.min(8, o.L)]; res = window.Dice.damage(name + (kind === 'cure' && me ? ' (on you)' : ''), c[1] ? c[1] + 'd8+' + Math.min(cl, c[2]) : '1'); }
    App().act('Cast ' + name, (ev) => {
      const y = sd(App().ch.d35, ck);
      if (o.p) { const p = (y.prep || []).find((q) => q.id === o.p.id); if (p) p.used = true; }
      else E.adjustPool(App().ch, 'slot_' + ck + '_' + o.L, -1, ev);
      if (res && kind === 'cure' && me) { const hp = E.healthPool(App().ch); if (hp) E.adjustPool(App().ch, hp.id, res.total, ev); }
      ev.push({ type: 'toast', text: name, sub: druid ? 'Pick the creature from the summon nature’s ally ' + ROMAN[Math.max(1, Math.min(9, o.L))] + ' list.' : res ? (kind === 'cure' ? (me ? 'Healed you for ' : 'Heals ') : 'Deals ') + res.total + (kind === 'cure' ? '' : ' damage (Will half)') : '', kind: 'use', icon: druid ? 'wolf-head' : 'healing' });
      E.log(App().ch, 'Swapped ' + o.label + ' for ' + name + (res ? ' (' + res.total + ')' : ''), 'use');
    });
  });
};
const SITS = [['defensive', 'Casting defensively', 15, '', true], ['hurt', 'Hurt while casting', 10, 'Damage taken'], ['ongoing', 'Ongoing damage (like acid arrow)', 10, 'Last damage dealt (half counts)'], ['distract', 'Distracted by a non-damaging spell', 0, 'That spell’s save DC'], ['grapple', 'Grappling or pinned', 20, '', true], ['entangled', 'Entangled', 15], ['vigorous', 'Vigorous motion (moving mount, wagon)', 10], ['violent', 'Violent motion (galloping horse, rough seas)', 15], ['extreme', 'Extremely violent motion (earthquake)', 20], ['wind', 'Wind with rain or sleet', 5], ['hail', 'Wind-driven hail, dust or debris', 10]];
SP.concentration = (ck) => {
  const ch = App().ch, V = App().V, s = ck ? infoFor(ch, ck) : null;
  const base = V.stats.sk_concentration ? V.stats.sk_concentration.value : (V.stats.con ? V.stats.con.mod : 0);
  const cc = ch.features.some((f) => (f.origin && f.origin.id === 'combat-casting') || /^combat casting$/i.test(f.name));
  const lvls = s ? s.levels.filter((L) => L.base != null).map((L) => L.L) : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const mo = UI.modal({ title: 'Concentration check', icon: 'meditation', cls: 'narrow', body: '<label class="fld"><span>What’s happening</span><select class="in" id="ccS">' + SITS.map((x) => '<option value="' + x[0] + '">' + esc(x[1]) + '</option>').join('') + '</select></label>' +
    '<div class="grid2"><label class="fld"><span>Spell level</span><select class="in" id="ccL">' + lvls.map((L) => '<option value="' + L + '"' + (L === (lvls.find((y) => y > 0) || 0) ? ' selected' : '') + '>' + L + '</option>').join('') + '</select></label><label class="fld" id="ccNf"><span id="ccNl">Damage</span><input class="in" id="ccN" type="number" min="0" value="0"></label></div>' +
    (s ? '<label class="check"><input type="checkbox" id="ccLose" checked> If I fail, the spell is lost (spend the slot)</label>' : '') + '<p class="hint" id="ccOut"></p>',
    footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="ccGo">' + icon('rolling-dices') + ' Roll</button>' });
  const read = () => { const sit = SITS.find((x) => x[0] === mo.querySelector('#ccS').value), L = num(mo.querySelector('#ccL').value), n = num(mo.querySelector('#ccN').value); const dc = sit[2] + L + (sit[0] === 'hurt' ? n : sit[0] === 'ongoing' ? Math.floor(n / 2) : sit[0] === 'distract' ? n : 0); const bonus = cc && sit[4] ? 4 : 0; return { sit, L, n, dc, bonus, mod: base + bonus }; };
  const upd = () => { const r = read(); mo.querySelector('#ccNf').style.display = r.sit[3] ? '' : 'none'; mo.querySelector('#ccNl').textContent = r.sit[3] || ''; mo.querySelector('#ccOut').innerHTML = 'DC <b>' + r.dc + '</b> · your Concentration <b>' + sgn(r.mod) + '</b>' + (r.bonus ? ' (includes +4 Combat Casting)' : '') + ' · you need a ' + Math.max(1, Math.min(20, r.dc - r.mod)) + '+ on the die'; };
  mo.addEventListener('change', upd); mo.addEventListener('input', upd); upd();
  mo.querySelector('#ccGo').onclick = () => {
    const r = read(), lose = s && mo.querySelector('#ccLose') && mo.querySelector('#ccLose').checked; UI.closeModal();
    const rows = [['Concentration', base]]; if (r.bonus) rows.push(['Combat Casting', 4]);
    const res = window.Dice.check('Concentration (' + r.sit[1].toLowerCase() + ') vs DC ' + r.dc, r.mod, { rows });
    const ok = res.total >= r.dc;
    setTimeout(() => {
      if (ok) UI.toast({ text: 'Kept your concentration', sub: res.total + ' vs DC ' + r.dc, kind: 'gold', icon: 'meditation' });
      else if (lose) App().act('Lost a level-' + r.L + ' spell', (ev) => { E.adjustPool(App().ch, 'slot_' + ck + '_' + r.L, -1, ev); ev.push({ type: 'toast', text: 'Concentration broken', sub: res.total + ' vs DC ' + r.dc + '. The level-' + r.L + ' spell is lost.', kind: 'bad', icon: 'meditation' }); E.log(App().ch, 'Concentration failed (' + res.total + ' vs DC ' + r.dc + '): lost a level-' + r.L + ' spell', 'bad'); });
      else UI.toast({ text: 'Concentration broken', sub: res.total + ' vs DC ' + r.dc, kind: 'bad', icon: 'meditation' });
    }, 600);
  };
};
SP.slaAdd = async () => {
  await window.SRD.load('spells');
  const e = await S35.pickFromSRD('spells', 'Add a spell-like ability', { icon: 'magic-swirl', sub: (y) => [y.level, y.school, y.range].filter(Boolean).join(' · ') });
  if (!e) return;
  const lv = D.charLevel(App().ch.d35);
  const mo = UI.modal({ title: e.name + ' as a spell-like ability', icon: 'magic-swirl', cls: 'narrow', body: '<div class="grid2"><label class="fld"><span>How often</span><select class="in" id="slU"><option value="will">At will</option>' + [1, 2, 3, 4, 5].map((n) => '<option value="' + n + '"' + (n === 1 ? ' selected' : '') + '>' + n + '/day</option>').join('') + '</select></label><label class="fld"><span>Caster level</span><input class="in" id="slC" type="number" min="1" placeholder="' + lv + ' (your level)"></label></div><label class="fld"><span>Where it comes from (optional)</span><input class="in" id="slF" placeholder="race, template, an item, a story boon…"></label>',
    footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="slGo">Add</button>' });
  mo.querySelector('#slGo').onclick = () => {
    const u = mo.querySelector('#slU').value, entry = { id: E.uid('sl'), name: e.name, spellId: e.id, per: u === 'will' ? 'will' : 'day', n: u === 'will' ? 0 : +u, cl: num(mo.querySelector('#slC').value) || '', from: mo.querySelector('#slF').value.trim() };
    UI.closeModal(); App().edit((c) => { (c.d35.slas = c.d35.slas || []).push(entry); });
    const f = App().ch.features.find((y) => y.origin && y.origin.slaId === entry.id); if (f && App().hotbarAdd) { App().hotbarAdd('f', f.id, true); App().render(); }
  };
};
// adding spells: show and warn about prohibited schools
S35.spellPicker = async (ck) => {
  const ch = App().ch, V = App().V, info = D.spellInfo(ch, V).find((s) => s.ck === ck); if (!info) return;
  await window.SRD.load('spells');
  const banned = sd(ch.d35, ck).banned || [], list = (info.cast.list || '').split('/');
  const lvlOf = (e) => { const lv = e.levels || {}; for (const k of Object.keys(lv)) if (list.some((l) => k.toLowerCase().split('/').includes(l.toLowerCase())) || k.toLowerCase() === (info.cast.list || '').toLowerCase()) return lv[k]; return null; };
  const e = await S35.pickFromSRD('spells', info.cls.name + ' spells', { icon: 'spell-book', filter: (x) => !info.cast.list || lvlOf(x) != null, sub: (x) => ['level ' + lvlOf(x), x.school, banned.includes(String(x.school || '').toLowerCase()) ? 'PROHIBITED' : '', x.range, x.dur].filter(Boolean).join(' · ') });
  if (!e) return;
  if (banned.includes(String(e.school || '').toLowerCase())) UI.toast({ text: e.name + ' is from a prohibited school', sub: 'Added anyway, since your DM has the final say.', kind: 'warn' });
  const L = lvlOf(e) ?? 0;
  App().edit(() => { const f = FX.spellFeature(e, { cls: ck, level: L, pool: 'slot_' + ck + '_' + L }); ch.features.push(f); if (App().hotbarAdd) App().hotbarAdd('f', f.id, true); });
};

/* ---------- clicks ---------- */
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-sp]'); if (!b || !App() || !App().ch) return;
  e.stopPropagation();
  const ch = App().ch, k = b.dataset.sp, v = b.dataset.v, ck = b.dataset.c;
  if (k === 'conc') return SP.concentration(ck);
  if (k === 'dom') return SP.domainPick(ck);
  if (k === 'spec') return SP.specPick(ck);
  if (k === 'conv') return SP.convert(ck);
  if (k === 'sla-add') return SP.slaAdd();
  if (k === 'sla-rm') return App().act('Removed a spell-like ability', (ev) => { ch.d35.slas = (ch.d35.slas || []).filter((s) => s.id !== v); });
  if (k === 'prep-clear') return App().act('Cleared preparations', () => { sd(ch.d35, ck).prep = []; });
  if (k === 'prep-rm') return App().edit((c) => { const x = sd(c.d35, ck); x.prep = (x.prep || []).filter((p) => p.id !== v); });
  if (k === 'prep+') return SP.prepAdd(v);
  if (k === 'dom-add') {
    await window.SRD.load('spells');
    const r = window.SRD.find('spells', v); if (!r) return UI.toast({ text: 'Couldn’t find ' + v + ' in the SRD', kind: 'warn' });
    return App().edit(() => { const f = FX.spellFeature(r.entry, { cls: ck, level: +b.dataset.l, pool: 'slot_' + ck + '_' + b.dataset.l }); f.origin.domain = b.dataset.d; ch.features.push(f); });
  }
  if (k === 'meta') {
    const f = ch.features.find((y) => y.id === v); if (!f || !f.origin) return;
    const s = infoFor(ch, f.origin.cls), prepared = s && s.cast.type === 'prepared';
    const r = await SP.metaPick(ch, f, prepared ? 'prep' : 'cast'); if (!r) return;
    return prepared ? SP.prepAdd(v, r) : SP.cast(f, b, Object.assign({ force: e.shiftKey }, r));
  }
}, true);

/* ---------- hook in ---------- */
if (S35.VIEWS) S35.VIEWS.spells = SP.view;
SP._origUse = window.App.useFeature;
window.App.useFeature = (fid, anchor, extra) => {
  const ch = window.App.ch, f = ch && ch.features.find((x) => x.id === fid);
  if (f && f.kind === 'spell' && f.origin && f.origin.cls && ch.d35 && !(f.mode === 'toggle' && f.on)) return SP.cast(f, anchor, extra || {});
  return SP._origUse(fid, anchor, extra);
};
// spells and domains are needed for spell-like abilities and domain spells; load them, then rebuild once
if (window.SRD) window.SRD.load('spells', 'domains').then(() => { DOMS = null; NAMES = null; const a = window.App; if (a && a.ch && a.ch.d35) { a.sync35(a.ch); a.render(); } }).catch(() => {});
})();
