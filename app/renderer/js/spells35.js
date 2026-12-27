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
  const have = SP.metaFeats(ch), L0 = num(f.origin.level), s = infoFor(ch, f.origin.cls), spont = s && s.cast.type !== 'prepared' && !window.Rules33.has(ch,'rapid-metamagic');
  if (!have.length) { UI.toast({ text: 'You have no metamagic feats', kind: 'fade' }); return res(null); }
  const mo = UI.modal({ title: (purpose === 'prep' ? 'Prepare ' : 'Cast ') + f.name + ' with metamagic', icon: 'magic-swirl', cls: 'narrow', onClose: () => res(null),
    body: '<div class="meta35">' + have.map((x) => '<label class="check"><input type="checkbox" data-mm="' + x.id + '"> <b>' + esc(x.name) + '</b> <small>' + (x.id === 'heighten-spell' ? 'to level <input class="in sm" id="mmH" type="number" min="' + Math.min(9, L0 + 1) + '" max="9" value="' + Math.min(9, L0 + 1) + '">' : '+' + x.adj + (x.adj === 1 ? ' level' : ' levels')) + ' · ' + esc(META[x.id][1]) + '</small></label>').join('') + '</div><p class="hint" id="mmOut"></p>',
    footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="mmGo">' + (purpose === 'prep' ? 'Prepare' : 'Cast') + '</button>' });
  const read = () => { const meta = [...mo.querySelectorAll('[data-mm]:checked')].map((i) => i.dataset.mm); const h = mo.querySelector('#mmH'); const hTo = h ? num(h.value) : 0; return { meta, heighten: hTo, L: metaLevel(L0, meta, hTo) }; };
  const upd = () => {
    const r = read(), quick = r.meta.includes('quicken-spell');
    mo.querySelector('#mmOut').innerHTML = r.meta.length ? 'Uses a <b>level ' + r.L + '</b> slot' + (quick ? ' · swift action' : purpose !== 'prep' && spont ? ' · takes a full-round action (spontaneous casters need the extra time)' : '') + (r.L > 9 ? ' · <b class="bad">there are no slots above 9th level</b>' : '') : 'Tick the metamagic you want to add.';
    mo.querySelector('#mmGo').disabled = !r.meta.length || r.L > 9 || (r.meta.includes('heighten-spell')&&(!Number.isInteger(r.heighten)||r.heighten<=L0));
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
SP.castStats=(ch,V,f,s,c={})=>{
 const read=k=>num(V.stats[k]?.value),r=window.Rules33,meta=c.meta||[],base=num(f.origin.level);
 const level=meta.includes('heighten-spell')?Math.max(base,num(c.heighten)):base;
 const school=String(f.origin.school||'').toLowerCase().split(/\s/)[0],boosts=SP.clBoost(ch,f).slice(0,1);
 const dc=read(s.ck+'_dc')+level+read('dc_all')+read('dc_'+school);
 if(f.origin.domain&&r.all(ch,'domain-focus').some(g=>g.origin?.choice===f.origin.domain))boosts.push('Domain Focus');
 const tags=String(window.SRD.get('spells',f.origin.id)?.schoolLine||String(f.desc||'').split('\n')[0]).toLowerCase();
 const reserve={acid:'acidic-splatter',water:'aquatic-breath',sonic:'clap-of-thunder',fire:'fiery-burst',force:'invisible-needle',electricity:'storm-bolt',cold:'winters-blast'};
 for(const [tag,id] of Object.entries(reserve))if(tags.split(/[^a-z]+/).includes(tag)&&r.has(ch,id))boosts.push(id.replaceAll('-',' '));
 const cl=s.cl+boosts.length;
 return {dc,level,cl,boosts,sr:cl+read('clsr'),extraHeal:r.has(ch,'augment-healing')?2*level:0};
};
SP.modifyPreset=(p,z)=>{
 if(!p||p.blocked)return p;
 if(p.kind==='heal'&&z.extraHeal)p.formula=p.formula.replace(/\+(\d+)$/,(_,n)=>'+'+(+n+z.extraHeal));
 if(p.sr)p.cl=z.sr;
 return p;
};
SP.rollPreset=(label,p,meta,selection)=>{
 const note=[p.save==='half'?'Reflex half DC '+p.dc:'',p.sr?'SR check +'+p.cl:'','GM checks targets and final amount'].filter(Boolean).join(' · ');
 const data={pgmEffectKind:p.kind,pgmSelection:selection,pgmNote:note};
 const dice=window.Dice;
 if(!meta.includes('maximize-spell')&&!meta.includes('empower-spell'))return dice.damage(label,p.formula,data);
 const m=/^(\d+)d(\d+)(?:\+(\d+))?$/.exec(p.formula),raw=dice.expr(p.formula);
 const mx=meta.includes('maximize-spell')&&m,extra=meta.includes('empower-spell')?Math.floor(raw.total/2):0;
 const total=(mx?Number(m[1])*Number(m[2])+Number(m[3]||0):raw.total)+extra;
 return dice.show({...raw,...data,label:label+' · '+p.formula,kind:'damage',total,pgmNote:note+' · '+label+' = '+total},{});
};

function doCast(ch, f, s, c) {
  const ck = s.ck, spont = s.cast.type !== 'prepared' && !window.Rules33.has(ch,'rapid-metamagic'), quick = c.meta.includes('quicken-spell');
  const label = f.name + (c.meta.length ? ' (' + c.meta.map(mn).join(', ') + ')' : '');
  let direct=null;
  if(App().ch!==ch||!ch.features.includes(f))return;
  const current=E.compute(ch),z=SP.castStats(ch,current,f,s,c),slot='slot_'+ck+'_'+c.L;
  if(!c.force){
   if(c.prep&&!(sd(ch.d35,ck).prep||[]).some(p=>p.id===c.prep&&p.fid===f.id&&!p.used))return UI.toast({text:'Prepared copy unavailable',kind:'warn'});
   if(!Number.isInteger(c.L)||c.L<0||c.L>9||!current.pools[slot]?.max)return UI.toast({text:'No usable level '+c.L+' slot',kind:'warn'});
   const action=quick?'swift':c.meta.length&&spont&&(!f.action||f.action==='standard')?'fullround':f.action;
   const check=E.featView(ch,current,{...f,costs:[{pool:slot,amt:'1'}],action});
   if(!check.ok)return UI.toast({text:check.why,kind:'warn'});
  }
  const canRoll=!c.force&&!c.meta.some(id=>['intensify-spell','enhance-spell'].includes(id));
  const pending=canRoll&&!c.meta.some(id=>['empower-spell','maximize-spell'].includes(id))?SP.modifyPreset(window.SceneNPC?.captureCast(ch,f,z.cl,z.dc),z):null;
  const F=window.Foundry,sel=F?.selection?.(),shared=!ch.pgmSceneKey&&canRoll&&f.origin?.srd===true&&f.mode==='action'&&F?.connected&&F.supportsEffects?.()?SP.modifyPreset(window.SceneNPC?.spellPreset(f.origin.id,z.cl,z.dc),z):null;
  if(pending?.blocked||(shared&&(!sel?.ids?.length||shared.single&&sel.ids.length!==1)))return UI.toast({text:'Choose '+(shared?.single?'exactly one target':'valid targets')+' before casting',sub:'No slot spent. Shift-click to cast and resolve manually.',kind:'warn'});
  const offline=canRoll&&!ch.pgmSceneKey&&!F?.connected&&f.origin?.srd===true&&f.mode==='action'?SP.modifyPreset(window.SceneNPC?.spellPreset(f.origin.id,z.cl,z.dc),z):null;
  let sharedCast=false;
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
    const keep = { costs: f.costs, action: f.action, actions: f.actions, dur:f.dur };
    if(z.cl!==s.cl&&f.dur?.v)f.dur={...f.dur,v:String(f.dur.v).replaceAll('@'+ck+'_cl',String(z.cl))};
    if (hasPool) f.costs = [{ pool: pid, amt: '1' }];
    if (quick) { f.action = 'swift'; f.actions = []; } else if (c.meta.length && spont && (!f.action || f.action === 'standard')) { f.action = 'fullround'; f.actions = []; }
    let ok = false;
    try { ok = E.activate(ch, f.id, ev, { force: c.force, act: c.meta.length ? undefined : c.act }); } finally { f.costs = keep.costs; f.action = keep.action; f.actions = keep.actions; f.dur=keep.dur; }
    if (!ok) return;
    direct=pending;sharedCast=!!(shared||offline);E.log(ch,label+' · CL '+z.cl+' · DC '+z.dc+' · SR check +'+z.sr+(z.boosts.length?' · '+z.boosts.join(', '):''),'info');
    const p = c.prep && (x.prep || []).find((y) => y.id === c.prep); if (p) p.used = true;
    if (c.meta.includes('extend-spell') && f.mode === 'toggle' && typeof f.left === 'number') f.left *= 2;
    if (c.meta.length) E.log(ch, label + ' (level ' + c.L + ' slot): ' + c.meta.map((id) => META[id][1]).join('; '), 'info');
  });
  if(direct)window.SceneNPC?.resolveCast(direct);
  if(sharedCast)SP.rollPreset(label,shared||offline,c.meta,shared?sel:{ids:[],sceneId:''});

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
/* prepared spell sets: save today's preparations under a name ("Dungeon day") and load them in one click later.
   Loading replaces the current preparations with fresh (uncast) copies; spells you no longer know are skipped. */
SP.prepSets = (ck) => {
  const ch = App().ch; if (!ch || !ch.d35) return; const x = sd(ch.d35, ck); x.prepSets = x.prepSets || [];
  const items = x.prepSets.map((set) => ({ label: 'Load "' + set.name + '" (' + set.list.length + ' spells)', fn: async () => {
    const known = new Set(ch.features.map((f) => f.id)); const keep = set.list.filter((p) => known.has(p.fid)); const lost = set.list.length - keep.length;
    if ((x.prep || []).some((p) => !p.used) && !(await UI.confirm('Load "' + set.name + '"?', 'Your current preparations are replaced.', 'Load'))) return;
    App().act('Prepared "' + set.name + '"', () => { const y = sd(ch.d35, ck); y.prep = keep.map((p) => ({ id: E.uid('pp'), fid: p.fid, L: p.L, meta: (p.meta || []).slice(), heighten: p.heighten || 0, used: false, dom: !!p.dom })); });
    UI.toast({ text: 'Prepared "' + set.name + '"', sub: lost ? lost + ' spell' + (lost === 1 ? ' is' : 's are') + ' no longer in your spellbook, skipped.' : keep.length + ' spells ready.', kind: lost ? 'warn' : 'gold' });
  } }));
  if ((x.prep || []).length) items.push({ label: 'Save today\u2019s preparations as a set…', fn: async () => {
    const name = await UI.prompt('Save spell set', 'A name, like "Dungeon day" or "Travel day".', ''); if (!name || !String(name).trim()) return;
    const nm = String(name).trim().slice(0, 40);
    App().act('Saved spell set "' + nm + '"', () => { const y = sd(ch.d35, ck); y.prepSets = (y.prepSets || []).filter((q) => q.name.toLowerCase() !== nm.toLowerCase()); y.prepSets.push({ name: nm, list: (y.prep || []).map((p) => ({ fid: p.fid, L: p.L, meta: (p.meta || []).slice(), heighten: p.heighten || 0, dom: !!p.dom })) }); });
  } });
  for (const set of x.prepSets) items.push({ label: 'Delete "' + set.name + '"', fn: () => App().act('Deleted spell set', () => { const y = sd(ch.d35, ck); y.prepSets = (y.prepSets || []).filter((q) => q !== set && q.name !== set.name); }) });
  if (!items.length) return UI.toast({ text: 'Prepare some spells first', sub: 'Then save them as a set to load in one click next time.', kind: 'info' });
  return UI.menuPop('Spell sets', items.map((i) => ({ label: i.label, icon: 'spell-book', go: i.fn })));
};
// prepared spells come back after a night's rest (slots refill on the same rest)
const origRefresh = E.refresh;
E.refresh = (ch, rid, events) => { const r = origRefresh(ch, rid, events); if (r !== false && rid === 'rest' && ch.d35) for (const x of Object.values(ch.d35.spells || {})) for (const p of (x && x.prep) || []) p.used = false; return r; };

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
    (conv ? btn('conv', s.ck, icon('healing') + ' ' + conv) : '') + (usesPrep ? btn('prep-clear', s.ck, 'Clear preparations') : '') + (prepared ? btn('prep-sets', s.ck, icon('spell-book') + ' Spell sets' + ((x.prepSets || []).length ? ' (' + x.prepSets.length + ')' : '')) : '') + '</div>';
  if (prepared && !usesPrep && list.length) h += '<p class="hint sp35-hint">Use <b>Prepare</b> on a spell to get it ready for the day. Until you prepare something, Cast just spends a slot of that level.</p>';
  h += '<table class="t35 sp35"><thead><tr><th>Level</th><th>Per day</th><th>Bonus</th>' + (prepared ? '<th>Prepared</th>' : '<th>Known</th>') + '<th>Save DC</th><th>Slots</th></tr></thead><tbody>';
  for (const L of s.levels.filter((y) => y.base != null)) {
    const pool = ch.pools.find((p) => p.id === 'slot_' + s.ck + '_' + L.L), pv = pool ? V.pools[pool.id] : null, left = pool && pv ? Math.min(num(pool.cur), pv.max) : 0;
    const prepN = (x.prep || []).filter((p) => p.L === L.L).length, onList = list.filter((f) => num(f.origin.level) === L.L).length;
    const domEmpty = usesPrep && L.domain && !(x.prep || []).some((p) => p.L === L.L && p.dom);
    h += '<tr><th>' + L.L + '</th><td>' + (L.canCast ? L.perDay : '<small>needs ' + D.ABIL_ABBR[s.cast.abil] + ' ' + (10 + L.L) + '</small>') + '</td><td>' + [L.bonus ? '+' + L.bonus + ' ' + D.ABIL_ABBR[s.cast.abil] : '', L.extra ? '+' + L.extra + ' extra' : ''].filter(Boolean).join(' · ') + (L.domain ? ((L.bonus || L.extra) ? ' · ' : '') + '+1 domain' + (domEmpty ? ' <small class="warn35" title="Your domain slot needs a domain spell">empty</small>' : '') : '') + (L.spec ? ((L.bonus || L.extra || L.domain) ? ' · ' : '') + '+1 ' + esc(x.school) : '') + '</td>' +
      (prepared ? '<td class="' + (prepN > L.perDay ? 'warn35' : '') + '">' + (usesPrep ? prepN + ' / ' + L.perDay : '—') + '</td>' : '<td class="' + (L.known != null && onList > L.known ? 'warn35' : '') + '">' + (L.known != null ? onList + ' / ' + L.known : onList || '—') + '</td>') +
      '<td>' + (L.dc+num(V.stats.dc_all?.value)) + '</td><td class="pips35">' + (pv ? Array.from({ length: Math.min(pv.max, 30) }, (_, i) => '<span class="' + (i < left ? 'on' : '') + '"></span>').join('') : '') + '</td></tr>';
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
    const preps = (x.prep || []).filter((p) => p.fid === f.id), unused = preps.filter((p) => !p.used).length, calc33=SP.castStats(ch,V,f,s),boost=calc33.boosts, school = f.origin.school || '';
    const chips = preps.map((p) => '<span class="chip35' + (p.used ? ' used' : '') + '" title="' + (p.used ? 'Cast already; back after a rest' : 'Ready') + '">' + (p.meta && p.meta.length ? esc(p.meta.map(mn).join('+')) + ' · ' : '') + 'L' + p.L + (p.used ? ' ✓' : '') + '<button type="button" data-sp="prep-rm" data-c="' + esc(s.ck) + '" data-v="' + esc(p.id) + '" title="Unprepare">×</button></span>').join('');
    return '<li data-tip="feat:' + esc(f.id) + '"><span class="ft-ic">' + icon(f.icon) + '</span><span class="ft-n"><span class="ft-t"><b>' + esc(f.name) + '</b> <small>level ' + num(f.origin.level) + '</small> ' + S35.badge(f) +
      (school ? ' <span class="badge">' + esc(cap(school)) + '</span>' : '') + (banned.includes(school) ? ' <span class="badge warn">prohibited</span>' : '') + (f.origin.domain ? ' <span class="badge">domain</span>' : '') +
      ('<small class="good35"> CL '+calc33.cl+' · DC '+calc33.dc+' · SR check +'+calc33.sr+(boost.length?' ('+esc(boost.join(', '))+')':'')+'</small>') + '</span>' +
      (chips ? '<span class="chips35">' + chips + '</span>' : '') + (() => { const w = window.Wave3 ? window.Wave3.spellWarn(ch, f.name, school + ' ' + (f.desc || '').slice(0, 200)) : ''; return w ? '<small class="' + (/good pick/.test(w) ? 'good35' : 'warn35') + '">🎯 ' + esc(w) + '</small>' : ''; })() + '<small>' + esc(String(f.desc || '').split('\n').slice(0, 2).join(' · ').slice(0, 140)) + '</small></span>' +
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
    const q=opts[+b.dataset.cvi],pid='slot_'+ck+'_'+q.L;
    if(App().ch!==ch||num(ch.pools.find(t=>t.id===pid)?.cur)<1||q.p?.used)return UI.toast({text:'No slot available',kind:'warn'});
    const check=E.featView(ch,E.compute(ch),E.blankFeature({action:druid?'fullround':'standard',mode:'action'}));if(!check.ok)return UI.toast({text:check.why,kind:'warn'});
    const o = opts[+b.dataset.cvi], me = !!(mo.querySelector('#cvMe') && mo.querySelector('#cvMe').checked), name = nameFor(o.L);
    UI.closeModal();
    let res = null;
    if (!druid) { const c = CURE[Math.min(8, o.L)]; res = window.Dice.damage(name + (kind === 'cure' && me ? ' (on you)' : ''), c[1] ? c[1] + 'd8+' + (Math.min(cl, c[2])+(kind==='cure'&&window.Rules33.has(ch,'augment-healing')?2*o.L:0)) : '1'); }
    App().act('Cast ' + name, (ev) => {
      const y = sd(App().ch.d35, ck);
      if (o.p) { const p = (y.prep || []).find((q) => q.id === o.p.id); if (p) p.used = true; }
      E.adjustPool(ch,pid,-1,ev);if(ch.combat.inCombat)E.spendAction(ch,E.compute(ch),druid?'fullround':'standard',ev);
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
    const res = window.Dice.check('Concentration (' + r.sit[1].toLowerCase() + ') vs DC ' + r.dc, r.mod, { rows, noAdv: true });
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
  const lvlOf = (e) => { const lv = e.levels || {}; for (const k of Object.keys(lv)) if (list.some((l) => k.toLowerCase().replace('blackguard','blk').replace('assassin','asn').split('/').includes(l.toLowerCase().replace('blackguard','blk').replace('assassin','asn'))) || k.toLowerCase() === (info.cast.list || '').toLowerCase()) return lv[k]; return null; };
  const e = await S35.pickFromSRD('spells', info.cls.name + ' spells', { supplements:true, icon: 'spell-book', filter: (x) => !info.cast.list || lvlOf(x) != null, sub: (x) => ['level ' + lvlOf(x), x.school,x.sourceBook,x.referenceOnly?'GM review':'', banned.includes(String(x.school || '').toLowerCase()) ? 'PROHIBITED' : '', x.range, x.dur].filter(Boolean).join(' · ') });
  if (!e) return;
  if(e.referenceOnly&&!await UI.confirm('Add sourcebook spell?',(e.sourceBook||'Supplement')+' '+(e.sourcePage||'')+'. Confirm the level and spell text with your GM. Track slots here and resolve effects from the book.','Add spell'))return;
  if(App().ch!==ch)return;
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
  if (k === 'prep-sets') return SP.prepSets(ck);
  if (k === 'prep-rm') return App().edit((c) => { const x = sd(c.d35, ck); x.prep = (x.prep || []).filter((p) => p.id !== v); });
  if (k === 'prep+') return SP.prepAdd(v);
  if (k === 'dom-add') {
    await window.SRD.load('spells');
    const clean=v.replace(/\s+[FMX]{1,3}\s*$/,'').trim(),r=window.SRD.find('spells',clean)||window.SRD.find('spells',v); if (!r) return UI.toast({ text: 'Couldn’t find ' + v + ' in the SRD', kind: 'warn' });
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

/* 0.3.27 — Psionics workspace: actual class PP pools, per-manifestation augmentation,
   focus slots, selected metapsionic feats, and explicitly modeled SRD effects. */
;(function(root){'use strict';
const E=root.Engine,D=root.D35,S=root.SRD,UI=root.UI,A=root.App,FX=root.FX35,S35=root.Sheet35;
const P=root.Psionics27={}, esc=UI.esc, n=x=>Number(x)||0, mod=(V,k)=>n(V.stats[k]?.mod), val=(V,k)=>n(V.stats[k]?.value);
const has=root.Rules33.has,count=(ch,k)=>root.Rules33.all(ch,k).length;
const state=ch=>ch.d35.pgmPsi||(ch.d35.pgmPsi={focus:false,crystal:false,disciplines:{}});
const getState=ch=>ch.d35.pgmPsi||{};
const classes=ch=>D.calcClasses(ch.d35).list.filter(x=>x.L>0&&x.def.psi?.abil).map(x=>{
 const mind=x.c.key==='divine-mind',ard=x.c.key==='ardent',base=mind?Math.max(0,x.L-4):x.L;
 const ml=base?base+root.Rules33.practiced(ch,x.c,'psi',base):0;
 return {...x,ck:'c'+x.i,pool:'pp_c'+x.i,abil:x.def.psi.abil,ml,maxPower:ard?Math.min(9,Math.ceil(ml/2)):parseInt(x.row?.cols?.['Maximum Power Level Known'],10)||0,known:parseInt(x.row?.cols?.['Powers Known'],10)||0};
});
const findClass=(ch,origin)=>classes(ch).find(x=>x.c.id===origin.classId)||(!origin.classId&&classes(ch).find(x=>x.ck===origin.cls));
const listName=x=>x.c.key==='psychic-warrior'?'psychic warrior':x.c.key==='psion'||x.c.key==='wilder'?'psion/wilder':x.c.key==='lurk'?'lurk':'';
const hasMantles=x=>['ardent','divine-mind'].includes(x.c.key);
const mantleCount=x=>x.c.key==='divine-mind'?(1+Number(x.L>=6)+Number(x.L>=12)):(2+Number(x.L>=2)+Number(x.L>=5)+Number(x.L>=10)+Number(x.L>=15));
const chosen=(ch,x)=>(getState(ch).mantles?.[x.c.id]||[]).slice(0,mantleCount(x));
const allMantles=()=>Array.from(new Set(S.list('powers').flatMap(e=>Object.keys(e.mantleLevels||{})))).sort();
function editMantles(ch,x){
 const m=allMantles(),current=chosen(ch,x),ard=x.c.key==='ardent';
 const name=(i)=>ard&&i<=1?'Primary '+(i+1):'Mantle '+(i+1);
 const mo=UI.modal({title:x.c.name+' · Mantles',cls:'narrow',body:'<p class="hint">'+(ard?'Keep at least as many powers in each primary mantle as in any secondary mantle. Confirm priority changes with your GM.':'Choose from your deity’s mantles. Before level 5 the reserve contains Wild Talent only.')+' Check granted abilities manually. Changing access keeps learned powers for GM review.</p>'+Array.from({length:mantleCount(x)},(_,i)=>'<label class="fld">'+name(i)+'<select id="mt33_'+i+'" class="in"><option value="">Choose…</option>'+m.map(k=>'<option '+(current[i]===k?'selected':'')+'>'+esc(k)+'</option>').join('')+'</select></label>').join(''),footer:'<button class="btn ghost" data-close>Cancel</button><button id="saveMt33" class="btn primary">Save mantles</button>'});
 mo.querySelector('#saveMt33').onclick=()=>{
  const picks=Array.from({length:mantleCount(x)},(_,i)=>mo.querySelector('#mt33_'+i).value),nonempty=picks.filter(Boolean);
  if(new Set(nonempty).size!==nonempty.length)return UI.toast({text:'Choose distinct mantles.',kind:'warn'});
  if(ch!==A.ch)return;
  UI.closeModal();A.edit(c=>{const ps=state(c);(ps.mantles??={})[x.c.id]=picks;});
 };
}
P.mantles=allMantles;
async function browse(ch,x){
 const e=await S35.pickFromSRD('powers','All powers · search a class, discipline, mantle or title',{
  sub:e=>{const L=classLevel(ch,x,e);return (L!=null?L<=x.maxPower?'On your list · L'+L:'Later · L'+L:'Other list')+' · '+e.level+' · '+(e.sourceBook||'SRD');}});
 if(!e||ch!==A.ch)return;
 const L=classLevel(ch,x,e),access=L==null?'Other list. Check your discipline, mantles or Expanded Knowledge.':L>x.maxPower?'On your list at power level '+L+'.':'Available at power level '+L+'. Use Add known power to learn it.';
 UI.modal({title:e.name,body:'<p>'+esc(access)+'</p><p class="hint">'+esc([e.level,e.discipline,e.sourceBook,e.sourcePage&&'p. '+e.sourcePage].filter(Boolean).join(' · '))+'</p><p>'+esc([e.pp&&'PP '+e.pp,e.time,e.range,e.dur,e.save,e.pr&&'PR '+e.pr].filter(Boolean).join(' · '))+'</p><p style="white-space:pre-wrap">'+esc(e.text||'')+'</p>',footer:'<button class="btn ghost" data-close>Close</button><button class="btn primary" id="browseAgain33">Browse powers</button>'}).querySelector('#browseAgain33').onclick=()=>{UI.closeModal();browse(ch,x);};
}
function controls33(ch,x){
 const cl=esc(x.c.id),levelCount=S.list('powers').filter(e=>{const L=classLevel(ch,x,e);return L!=null&&L<=x.maxPower;}).length;
 return '<div class="row35">'+(hasMantles(x)?'<button class="btn sm" data-psi27="mantles" data-class="'+cl+'">Choose mantles</button><small>'+esc(chosen(ch,x).filter(Boolean).join(', ')||'None selected')+'</small>':'')+
 '<button class="btn sm" data-psi27="browse" data-class="'+cl+'">Browse all powers</button><small>'+levelCount+' on your list through this level</small></div>'+
 (x.c.key==='psion'&&!getState(ch).disciplines?.[x.c.id]?'<p class="hint">Choose a discipline to include its exclusive powers alongside the Psion/Wilder list.</p>':'')+
 (x.c.key==='divine-mind'&&x.L<5?'<p class="hint">Wild Talent only. Class manifesting begins at level 5.</p>':'');
}

const classEntry=(ch,x,e)=>{if(hasMantles(x))return Object.entries(e.mantleLevels||{}).filter(([k])=>chosen(ch,x).includes(k)).sort((a,b)=>a[1]-b[1])[0];const levels=Object.entries(e.levels||{}),names=[listName(x)];if(x.c.key==='psion')names.push(String(getState(ch).disciplines?.[x.c.id]||'').toLowerCase());return levels.filter(([k])=>names.includes(k.toLowerCase())).sort((a,b)=>a[1]-b[1])[0];};
const classLevel=(ch,x,e)=>classEntry(ch,x,e)?.[1]??null;P.classLevel=classLevel;
const ppPools=ch=>ch.pools.filter(p=>/^pp_c\d+$/.test(p.id)||p.id==='pgm_psi_reserve');
const reserve=(ch,V)=>ppPools(ch).reduce((s,p)=>s+Math.max(0,Math.min(n(p.cur),n(V.pools[p.id]?.max))),0);
const focusSlots=ch=>[...(getState(ch).focus?['focus']:[]),...(has(ch,'psicrystal-containment')&&getState(ch).crystal?['crystal']:[])];
const needsReview=e=>!!e.manualEffect||!/^1 (?:standard\s*action|swift action|move action|immediate action|round)(?:$|;)/i.test(e.time||'')||/\bXP\b/i.test(e.pp||'');
const baseCost=(e,L,o)=>{
 if(e.manualEffect||e.verifyLists?.includes(o?.powerList))return null;
 if(e.ppByList){
  const entry=Object.entries(e.ppByList).find(([k])=>k.toLowerCase()===String(o?.powerList||'').toLowerCase());
  if(entry)return entry[1];
  const v=Object.entries(e.ppByList).filter(([k])=>Number(e.levels?.[k])===Number(L));
  if(v.length&&v.every(t=>t[1]===v[0][1]))return v[0][1];
  return null;
 }
 const v=/^(\d+)(?:\s*[;,]|$)/.exec(e.pp||'');return v?Number(v[1]):null;
};
P.baseCost=baseCost;
const META={'empower-power':2,'maximize-power':4,'quicken-power':6,'extend-power':2,'enlarge-power':0,'widen-power':4};
const metaAllowed=(e,id)=>id==='extend-power'?/\b(round|min|hour|day)/i.test(e.dur||'')&&!/concentration/i.test(e.dur||''):id==='enlarge-power'?/^(close|medium|long)\b/i.test(e.range||''):id==='widen-power'?/burst|emanation|line|spread/i.test(e.area||e.effect||''):id==='quicken-power'?/standard action|move action|1 round/i.test(e.time||''):true;
const damagePowers={'amethyst-burst':{die:6,base:2,step:2,save:'Reflex half',type:'force',dcStep:2,area:true},'energy-arc':{die:4,base:1,step:2,energy:true,save:'Reflex half',dcStep:2,area:true}, 'mind-thrust':{die:10,base:1,step:1,save:'Will negates',dcStep:2},'crystal-shard':{die:6,base:1,step:1,touch:true,type:'piercing'},'energy-ray':{die:6,base:1,step:1,touch:true,energy:true},'energy-missile':{die:6,base:3,step:1,energy:true,save:'Reflex half',dcStep:2,multi:5},'energy-burst':{die:6,base:5,step:1,energy:true,save:'Reflex half',dcStep:2,area:true},'energy-ball':{die:6,base:7,step:1,energy:true,save:'Reflex half',dcStep:2,area:true},'energy-cone':{die:6,base:5,step:1,energy:true,save:'Reflex half',dcStep:2,area:true},'concussion-blast':{die:6,base:1,step:2,type:'force',multi:1},'body-adjustment':{die:12,base:1,step:2,heal:true}};
const buffs={'thicken-skin':{stat:'ac',bt:'enhancement',base:1,step:3,dur:100},'precognition-offensive':{stat:'hit:*',bt:'insight',base:1,step:3,dur:10},'prescience-offensive':{stat:'dmg:*',bt:'insight',base:2,step:3,dur:10},'inertial-armor':{stat:'ac',bt:'armor',base:4,step:2,dur:600},'force-screen':{stat:'ac',bt:'shield',base:4,step:4,dur:10},'animal-affinity':{stat:'ability',bt:'enhancement',base:4,step:5,dur:10}};
const model=(e,L,aug,energy,ability)=>{
 const a=damagePowers[e.id],b=buffs[e.id];if(a){if(aug%a.step)throw Error('Augmentation for this preset uses increments of '+a.step+' PP.');const dice=a.base+aug/a.step,flat=a.energy?(energy==='sonic'?-dice:energy==='electricity'?0:dice):0;
 return {kind:a.heal?'heal':'damage',dice,die:a.die,flat,type:a.energy?energy:a.type||'untyped',touch:!!a.touch,save:a.energy&&energy==='cold'&&e.id!=='energy-arc'&&a.save?'Fortitude half':a.save||'',dcBonus:(a.dcStep?Math.floor(aug/a.dcStep):0)+(a.energy&&energy==='electricity'&&a.save?2:0),prBonus:a.energy&&energy==='electricity'?2:0,multi:a.multi||1,area:!!a.area};}
 if(b){if(e.id==='animal-affinity'&&aug!==0)throw Error('Multiple ability choices need manual manifestation; select Manual effect.');if(aug%b.step)throw Error('Augmentation uses increments of '+b.step+' PP.');return {kind:'buff',stat:b.stat==='ability'?ability:b.stat,bt:b.bt,bonus:b.base+aug/b.step,dur:b.dur};}
 if(e.id==='urban-strider'){
  if(aug!==0&&aug!==8)throw Error('Urban Strider takes eight additional PP for the advanced option.');
  return {kind:'buff',bt:'competence',bonus:5,dur:10,mods:['sk_balance','sk_jump'].map(t=>({t,v:'5',bt:'competence',op:'add'}))};
 }
 if(e.id==='psionic-repair-damage'){if(aug%2)throw Error('Repair uses two PP per extra die.');return {kind:'repair',dice:3+aug/2,die:8,flat:0,multi:1,type:'Eligible construct with at least 1 HP, touch required'};}
 if(e.id==='adrenaline-boost'||e.id==='precognition-defensive'){
  if(aug%3)throw Error('The bonus increases every 3 extra PP. Use Manual effect for alternate costs.');
  const a=e.id==='adrenaline-boost',bonus=(a?2:1)+aug/3;
  return {kind:'buff',bt:'insight',bonus,dur:a?0:10,mods:(a?['str','dex']:['ac','#save']).map(t=>({t,v:String(bonus),bt:'insight',op:'add'}))};
 }
 if(e.id==='vigor')return {kind:'vigor',temp:5*(1+aug),dur:10};
 if(e.id==='astral-construct'){if(aug%2||aug>16)throw Error('Astral Construct uses +2 PP per construct level, maximum 9th-level construct.');return {kind:'construct',level:1+aug/2};}
 return {kind:'manual'};
};
P.model=model;P.classes=classes;P.reserve=reserve;P.focusSlots=focusSlots;
P.talentBonus=ch=>{const k=count(ch,'psionic-talent');return k*(k+3)/2;};
const oldSync=D.sync;D.sync=function(ch,...args){const out=oldSync.call(this,ch,...args);if(!ch?.d35)return out;
 const minds=ch.d35.classes.map((c,i)=>({c,i})).filter(({c})=>c.key==='divine-mind'&&c.level>0&&root.Rules33.extended(c));
 for(const {c,i} of minds){
  const p=ch.pools.find(p=>p.id==='pp_c'+i),L=Math.min(c.level,20);
  if(p)p.max=L<5?'0':E.num(D.rowAt(c.def,L)?.pp)+' + floor(max(0, @wis.mod) * '+(L-4)+' / 2)';
 }
 const bonus=P.talentBonus(ch)+(has(ch,'wild-talent')||minds.length?2:0),main=ppPools(ch).find(p=>p.id!=='pgm_psi_reserve'),old=ch.pools.find(p=>p.psi33);
 if(main||!bonus){if(old)ch.pools=ch.pools.filter(p=>p!==old);if(main&&bonus)main.max='('+main.max+') + '+bonus;}
 else if(old)old.max=String(bonus);
 else if(!ppPools(ch).length)ch.pools.push(E.blankPool({id:'pgm_psi_reserve',name:'Psionic reserve',abbr:'PP',max:String(bonus),cur:bonus,psi33:true,refresh:{rest:'999'}}));
 if(ch.d35.companions?.some(c=>c.temporary33&&!ch.features.some(f=>f.id===c.temporary33&&f.on)))ch.d35.companions=ch.d35.companions.filter(c=>!c.temporary33||ch.features.some(f=>f.id===c.temporary33&&f.on));
 const ps=getState(ch), heavy=D.armorWorn(ch.d35)?.armor?.kind==='heavy';
 const speed=ch.features.find(f=>f.id==='pgm_psi_speed');if(speed)ch.features=ch.features.filter(f=>f!==speed);
 if(ps.focus&&has(ch,'speed-of-thought')&&!heavy)ch.features.push(E.blankFeature({id:'pgm_psi_speed',name:'Speed of Thought (focused)',mode:'passive',kind:'ability',mods:[{t:'land',v:'10',bt:'insight',op:'add'}],desc:'Active while personally focused and not wearing heavy armor.',tags:['psionic'],origin:{type:'pgm-psi-system'}}));
 if(ps.vigor){const hp=E.healthPool(ch);if(!hp||n(hp.temp)>ps.vigor.remaining)delete ps.vigor;else{ps.vigor.remaining=n(hp.temp);if(!ch.features.some(f=>f.id===ps.vigor.fid&&f.on)){hp.temp=0;delete ps.vigor;}}}
 return out;};
const oldAdjust=E.adjustPool;E.adjustPool=function(ch,pid,delta,ev,opts){const r=oldAdjust.call(this,ch,pid,delta,ev,opts),hp=E.healthPool(ch),ps=ch.d35?.pgmPsi;if(ps?.vigor&&hp?.id===pid){if(n(hp.temp)>ps.vigor.remaining)delete ps.vigor;else ps.vigor.remaining=n(hp.temp);}return r;};
const oldTemp=E.setTemp;E.setTemp=function(ch,pid,amt,ev,mode){const ps=ch.d35?.pgmPsi,hp=E.healthPool(ch);if(ps?.vigor&&hp?.id===pid)delete ps.vigor;return oldTemp.call(this,ch,pid,amt,ev,mode);};
const oldDeactivate=E.deactivate;E.deactivate=function(ch,fid,ev,why){const ps=ch.d35?.pgmPsi,hp=E.healthPool(ch);if(ps?.vigor?.fid===fid){if(hp&&n(hp.temp)===ps.vigor.remaining)hp.temp=0;delete ps.vigor;}const result=oldDeactivate.call(this,ch,fid,ev,why);if(ch.d35?.companions?.some(c=>c.temporary33===fid)&&!ch.features.some(f=>f.id===fid&&f.on))ch.d35.companions=ch.d35.companions.filter(c=>c.temporary33!==fid);return result;};
function acquireFocus(ch,crystal){if(root.CampaignRules35?.dead(ch))return;const V=E.compute(ch),ps=getState(ch),k=crystal?'crystal':'focus';if(ps[k])return UI.toast({text:'Already focused',kind:'info'});if(crystal&&!has(ch,'psicrystal-containment'))return;if(!ppPools(ch).length||reserve(ch,V)<1)return UI.toast({text:'Need at least 1 remaining PP to gain focus',kind:'warn'});
 const action=crystal?'fullround':has(ch,'psionic-meditation')?'move':'fullround',bonus=val(V,'sk_concentration')+(has(ch,'narrow-mind')?4:0);let result;
 if(ch.combat.inCombat){const check=E.featView(ch,V,E.blankFeature({mode:'action',action}));if(!check.ok)return UI.toast({text:check.why,kind:'warn'});}
 A.act('Gain psionic focus',ev=>{if(ch.combat.inCombat)E.spendAction(ch,V,action,ev);result=root.Dice.roll(20);state(ch)[k]=result+bonus>=20;E.log(ch,'Concentration '+(result+bonus)+' vs DC 20 — '+(state(ch)[k]?'focused':'failed'),'info');});
 UI.toast({text:(crystal?'Psicrystal':'Personal')+' focus: '+(getState(ch)[k]?'gained':'failed'),sub:'Concentration '+result+' + '+bonus+' = '+(result+bonus)+' vs DC 20 · '+action,kind:getState(ch)[k]?'gold':'warn'});
}
function spendPP(ch,V,x,cost,ev){if(cost>reserve(ch,V))throw Error('Insufficient power points.');let left=cost;const pools=ppPools(ch).sort((a,b)=>Number(b.id===x.pool)-Number(a.id===x.pool));for(const p of pools){const pay=Math.min(left,Math.max(0,Math.min(n(p.cur),n(V.pools[p.id]?.max))));if(pay){E.adjustPool(ch,p.id,-pay,ev,{V});left-=pay;}if(!left)break;}if(left)throw Error('Insufficient power points.');}
P.spendPP=spendPP;
const dieMax=(v)=>v.dice*v.die+v.flat;
function resolveDamage(ch,e,p,plan,sel){const expr=p.dice+'d'+p.die+(p.flat?(p.flat>=0?'+':'')+p.flat:'');const raw=root.Dice.expr(expr);let total=plan.meta.includes('maximize-power')?dieMax(p):raw.total;if(plan.meta.includes('empower-power'))total+=Math.floor(raw.total/2);total=Math.max(0,total);
 const note=[p.type,p.save?p.save+' DC '+plan.dc:'',p.touch?'Ranged touch attack required; review hit against TOUCH AC before approving.':'',e.pr&&e.pr.toLowerCase()!=='no'?'PR: manifester check +'+plan.pr:'', 'Review immunity, saves, resistance, range and targeting.'].filter(Boolean).join(' · ');
 if(p.heal){const hp=E.healthPool(ch);A.act(e.name+' healing',ev=>{E.adjustPool(ch,hp.id,total,ev);if(ch.d35.hp)ch.d35.hp.nonlethal=Math.max(0,n(ch.d35.hp.nonlethal)-total);E.log(ch,e.name+' healed '+total,'good');});UI.toast({text:e.name+' — '+total+' HP healing',kind:'gold'});return;}
 // A touch attack is rolled once and sent with the packet for GM adjudication. Do not compare it to normal AC.
 const touch=p.touch?root.Dice.roll(20):null, V=E.compute(ch), touchTotal=touch==null?null:touch+val(V,'ranged');
 if(touch===1){UI.toast({text:e.name+' missed (natural 1)',kind:'warn'});root.Dice.show({kind:'damage',label:e.name+' — miss',total:0,parts:[],flat:0,pgmSelection:{sceneId:'',ids:[]}},{});return;}
 const msg=note+(touch!=null?' · Touch roll '+touch+' → '+touchTotal+(e.id==='energy-ray'&&plan.energy==='electricity'?' (+3 if target wears metal armor)':''):'');
 const eligible=!!sel?.ids?.length&&(!p.touch||sel.ids.length===1)&&(p.area||sel.ids.length<=p.multi);
 // Preserve actual rolls; DM approves the final amount after touch AC, saving throws and PR.
 const result={kind:'damage',label:e.name+' — '+expr+(touch!=null?' · touch '+touchTotal:''),total,parts:raw.parts,flat:raw.flat,pgmNote:msg,pgmSelection:eligible?sel:{sceneId:'',ids:[]},pgmEffectKind:eligible?(p.kind==='repair'?'heal':'damage'):undefined};
 root.Dice.show(result,{});UI.toast({text:e.name,sub:msg+(eligible?'':' · No valid target selection; resolve manually.'),kind:'info'});
}
function execute(ch,x,f,e,plan){if(A.ch!==ch||!ch.features.includes(f))return;const V=E.compute(ch);if(root.CampaignRules35?.dead(ch))return;const p=plan.effect;if(reserve(ch,V)<plan.total)throw Error('Insufficient PP.');if((plan.focus==='both'?['focus','crystal']:plan.focus?[plan.focus]:[]).some(k=>!focusSlots(ch).includes(k)))throw Error('Focus is no longer available.');const sel=root.Foundry?.selection?.();
 if(['damage','repair'].includes(p.kind)&&root.Foundry?.connected&&root.Foundry.supportsEffects?.()&&(!sel?.ids?.length||!p.area&&sel.ids.length>(p.multi||1)))throw Error('Choose eligible targets first, or use Manual effect. No PP spent.');
 if(ch.combat.inCombat&&plan.action){const check=E.featView(ch,V,E.blankFeature({action:plan.action,mode:'action'}));if(!check.ok)throw Error(check.why);}
 if(p.kind==='vigor'&&n(E.healthPool(ch)?.temp)>0&&!getState(ch).vigor)throw Error('Other temporary HP already exists; use Manual effect to adjudicate the sources.');let ok=false;
 A.act('Manifest '+e.name,ev=>{if(plan.focus==='both'){state(ch).focus=false;state(ch).crystal=false;}else if(plan.focus)state(ch)[plan.focus]=false;spendPP(ch,V,x,plan.total,ev);if(ch.combat.inCombat)E.spendAction(ch,V,plan.action,ev);if(plan.over&&!plan.talented){const hp=E.healthPool(ch);const dmg=root.Dice.expr(([0,1,3,5][plan.over])+'d8').total;E.adjustPool(ch,hp.id,-dmg,ev);E.log(ch,'Overchannel damage '+dmg,'bad');}
 if(p.kind==='buff'||p.kind==='vigor'){
   if(f.on)E.deactivate(ch,f.id,ev,'re-manifested');f.mode='toggle';f.mods=p.mods||(p.kind==='buff'?[{t:p.stat,v:String(p.bonus),bt:p.bt,op:'add'}]:[]);f.dur={v:String((p.dur?plan.ml*p.dur:1)*(plan.meta.includes('extend-power')?2:1)),u:'rounds'};f.on=true;f.startedAt=Date.now();f.startRound=ch.combat.round;f.left=Number(f.dur.v);
   if(p.kind==='vigor'){const hp=E.healthPool(ch);if(hp){hp.temp=p.temp;state(ch).vigor={fid:f.id,remaining:p.temp};}}
 }
 if(p.kind==='construct')root.Companions35.place33(ch,f,p.level,plan.build,plan.ml*(plan.meta.includes('extend-power')?2:1),ev);
 E.log(ch,'Manifested '+e.name+' · '+plan.total+' PP · ML '+plan.ml+' · DC '+plan.dc,'use');ok=true;});
 if(!ok)return;if(['damage','heal','repair'].includes(p.kind))resolveDamage(ch,e,p,plan,sel);else if(p.kind==='construct')UI.toast({text:'Astral Construct level '+p.level,sub:'Companions · '+f.left+' rounds. Place the token manually on the map.',kind:'gold'});else UI.toast({text:e.name+' manifested',sub:plan.total+' PP · ML '+plan.ml+' · DC '+plan.dc+(p.kind==='manual'?' · Resolve effects and targeting manually.':p.kind==='vigor'?' · '+p.temp+' temporary HP (review other temp HP sources).':' · '+p.bonus+' '+p.bt+' bonus'),kind:'gold'});
}
// Supplemental source summaries must never guess PP, action or effect. Explicitly reviewed manual manifest.
function manualManifest(ch,x,f,e){
 const L=n(f.origin.level),V=E.compute(ch);
 if(L<1||L>9||!x.ml||x.maxPower&&L>x.maxPower)return UI.toast({text:'Power level exceeds current progression',kind:'warn'});
 const b=UI.modal({title:'Manifest '+e.name+' (manual effect)',body:'<p class="hint">Verify access, exact power-point cost, augmentation, metapsionic feats, action and other requirements in the sourcebook with the DM. The app will spend PP and the chosen action only; resolve effects separately.</p><p>'+esc([e.level,e.sourceBook,e.sourcePage,e.pp&&'Listed PP '+e.pp,e.time].filter(Boolean).join(' · '))+' · ML '+x.ml+' · '+reserve(ch,V)+' PP available</p><label class="fld"><span>Total verified PP cost</span><input class="in" id="psiReviewedCost" type="number" min="1" step="1" placeholder="Enter cost from book"></label><label class="fld"><span>Action (from source)</span><select class="in" id="psiReviewedAction"><option value="">Select action</option><option value="standard">Standard</option><option value="move">Move</option><option value="swift">Swift</option><option value="immediate">Immediate</option><option value="fullround">Full-round</option><option value="manual">Other / track manually</option></select></label><label class="fld"><span>Focus expenditure (if required)</span><select class="in" id="psiReviewedFocus"><option value="">None</option>'+focusSlots(ch).map(k=>'<option value="'+esc(k)+'">'+esc(k)+'</option>').join('')+'</select></label><label><input type="checkbox" id="psiReviewedConfirm"> Source and DM requirements checked</label><p id="psiReviewedStatus" class="hint"></p><details><summary>Power summary</summary><p style="white-space:pre-wrap">'+esc(e.text||'')+'</p></details>',footer:'<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="psiReviewedCast" disabled>Manifest</button>'});
 const g=id=>b.querySelector('#'+id);
 const plan=()=>{const v=E.compute(ch),total=Number(g('psiReviewedCost').value),action=g('psiReviewedAction').value,focus=g('psiReviewedFocus').value;if(A.ch!==ch||!ch.features.includes(f)||root.CampaignRules35?.dead(ch))throw Error('Character or power unavailable.');if(!g('psiReviewedConfirm').checked)throw Error('Confirm the source requirements.');if(!Number.isSafeInteger(total)||total<1||total>x.ml||total>reserve(ch,v))throw Error('PP must be a whole positive number within ML and remaining reserve.');if(val(v,x.abil)<10+L)throw Error('Manifesting ability score too low.');if(!action)throw Error('Choose the action from the source.');if(focus&&!focusSlots(ch).includes(focus))throw Error('Focus is unavailable.');return {total,ml:x.ml,action:action==='manual'?'':action,focus:focus||null,over:0,meta:[],effect:{kind:'manual'},dc:10+L+mod(v,x.abil),pr:x.ml};};
 function update(){try{const p=plan();g('psiReviewedStatus').textContent=p.total+' PP · Manual effects; base save DC '+p.dc+' (review modifiers).';g('psiReviewedCast').disabled=false;}catch(err){g('psiReviewedStatus').textContent=err.message;g('psiReviewedCast').disabled=true;}}
 b.addEventListener('input',update);b.addEventListener('change',update);update();g('psiReviewedCast').onclick=()=>{try{const p=plan();UI.closeModal();execute(ch,x,f,e,p);}catch(err){UI.toast({text:err.message,kind:'warn'});}};
}
function manifest(ch,f){const x=findClass(ch,f.origin),e=S.get('powers',f.origin.id);if(!x||!e)return UI.toast({text:'Power or manifesting class unavailable',kind:'warn'});const L=n(f.origin.level),base=baseCost(e,L,f.origin);if(!f.origin.otherList&&!f.origin.expanded33&&classLevel(ch,x,e)!==L)return manualManifest(ch,x,f,e);if(needsReview(e)||!base||f.origin.otherList)return manualManifest(ch,x,f,e);
 if(L<1||L>9||!x.ml||x.maxPower&&L>x.maxPower)return UI.toast({text:'Power level exceeds current progression',kind:'warn'});const V=E.compute(ch),slots=focusSlots(ch),hasOver=has(ch,'overchannel'),overMax=hasOver?(D.charLevel(ch.d35)>=15?3:D.charLevel(ch.d35)>=8?2:1):0;
 const field=(id,label,value)=>'<label class="fld"><span>'+label+'</span><input class="in" type="number" min="0" step="1" id="'+id+'" value="'+value+'"></label>';
 const option=(id,text)=>'<label class="check"><input type="checkbox" id="psi'+id+'"> '+esc(text)+'</label>';
 const extra=(has(ch,'power-penetration')?option('Pen','Spend focus for +'+(has(ch,'greater-power-penetration')?8:4)+' to overcome PR'):'')+(has(ch,'earth-power')&&getState(ch).focus?option('Earth','Earth Power on qualifying natural ground (save 1 PP, keep focus)'):'')+(has(ch,'power-specialization')&&damagePowers[e.id]?.touch?option('Spec','Spend focus to replace +2 damage with ability bonus'):'')+(has(ch,'greater-power-specialization')&&damagePowers[e.id]&&!damagePowers[e.id].heal?option('Near','All targets within 30 ft (+2 damage)'):'')+(e.id==='psionic-repair-damage'?option('Repair','Target is a construct with 1+ HP that can be repaired'):'')+(e.id==='precognition-defensive'?'<p>End or adjust the bonus when denied Dexterity to AC.</p>':'');
 const opts=(a)=>a.map(k=>'<option value="'+esc(k)+'">'+esc(k)+'</option>').join('');const b=UI.modal({title:'Manifest '+e.name,body:'<p>'+esc(e.level+' · '+e.discipline+' · '+e.time+' · '+e.dur)+'</p><p class="hint">'+esc(e.range||'')+' · '+esc(e.save||'No save listed')+' · PR '+esc(e.pr||'—')+'</p><p>Base '+base+' PP · reserve '+reserve(ch,V)+' PP · ML '+x.ml+'</p>'+field('psiAug','Additional augmentation PP',0)+extra+(overMax?'<label class="fld"><span>Overchannel</span><select id="psiOver" class="in">'+opts(Array.from({length:overMax+1},(_,i)=>String(i)))+'</select></label>':'')+(has(ch,'talented')&&overMax?'<label><input type="checkbox" id="psiTalented"> Talented (focus; powers level 3 or lower)</label>':'')+'<label class="fld"><span>Energy type (energy powers)</span><select id="psiEnergy" class="in">'+opts(['fire','cold','electricity','sonic'])+'</select></label><label class="fld"><span>Ability (Animal Affinity)</span><select id="psiAbility" class="in">'+opts(D.ABIL)+'</select></label>'+Object.entries(META).filter(([id])=>has(ch,id)&&metaAllowed(e,id)).map(([id,cost])=>'<label><input type="checkbox" data-psi-meta="'+id+'"> '+esc(id.replaceAll('-',' '))+' (+ '+cost+' PP)</label>').join('')+(has(ch,'psionic-endowment')?'<label><input type="checkbox" id="psiEndow"> '+(has(ch,'greater-psionic-endowment')?'Greater ':'')+'Psionic Endowment</label>':'')+'<label class="fld"><span>Focus source (if required; crystal must be within 5 ft)</span><select id="psiFocus" class="in"><option value="">None</option>'+opts(slots)+(slots.length===2?'<option value="both">Both (two expenditures)</option>':'')+'</select></label><label><input type="checkbox" id="psiManual"> Manual effect (for unmodeled choices or augmentations)</label><p id="psiPlan" class="hint"></p><details><summary>Power reference</summary><p style="white-space:pre-wrap">'+esc(e.text||'')+'</p></details>',footer:'<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="psiCast">Manifest</button>'});
 const g=id=>b.querySelector('#'+id);function read(){const aug=Number(g('psiAug').value),over=Number(g('psiOver')?.value||0),meta=[...b.querySelectorAll('[data-psi-meta]:checked')].map(el=>el.dataset.psiMeta),focus=g('psiFocus').value,endo=!!g('psiEndow')?.checked,talented=!!g('psiTalented')?.checked,energy=g('psiEnergy').value,ability=g('psiAbility').value,manual=g('psiManual').checked;
 if(String(g('psiAug').value).trim()===''||!Number.isSafeInteger(aug)||aug<0||!Number.isSafeInteger(over)||over<0||over>overMax)throw Error('Use whole, nonnegative augmentation and valid Overchannel.');const pen=!!g('psiPen')?.checked,earth=!!g('psiEarth')?.checked,spec=!!g('psiSpec')?.checked;
 const ml=x.ml+over,total=Math.max(1,base+aug+meta.reduce((s,k)=>s+META[k],0)-Number(earth));if(total>ml||total>reserve(ch,E.compute(ch)))throw Error('Total '+total+' PP exceeds effective ML '+ml+' or remaining reserve.');if(val(E.compute(ch),x.abil)<10+L)throw Error('Manifesting ability score too low.');
 const spent=meta.length+Number(endo)+Number(talented)+Number(pen)+Number(spec);if(earth&&(!getState(ch).focus||spent))throw Error('Earth Power requires personal focus without spending focus.');if(focus==='both'&&(spent<2||slots.length!==2))throw Error('Select Both only for two or more compatible focus costs.');
 if(spent&&focus!=='both'&&!slots.includes(focus))throw Error('Select an available focus source.');
 if(spent>(focus==='both'?2:1)*(1+count(ch,'epic-psionic-focus')))throw Error('Choose enough focus sources for the selected feats.');if(talented&&(!over||L>3))throw Error('Talented requires Overchannel and a power level 3 or lower.');
 const effect=manual||e.manualEffect?{kind:'manual'}:model(e,L,aug,energy,ability);if(effect.kind==='repair'){if(!g('psiRepair')?.checked)throw Error('Confirm the construct can be repaired.');effect.flat=ml;}
 if(effect.kind==='damage'){if(damagePowers[e.id]?.energy&&root.Rules33.all(ch,'privileged-energy').some(g=>g.origin.choice===energy))effect.flat+=effect.dice;if(effect.touch&&has(ch,'power-specialization'))effect.flat+=spec?Math.max(0,mod(V,x.abil)):2;if(g('psiNear')?.checked)effect.flat+=2;}
 if(effect.kind==='buff'&&e.id==='animal-affinity'&&classes(ch).some(y=>y.abil===ability))throw Error('Manifesting-ability enhancement must be handled manually; no temporary bonus PP.');if(effect.kind==='vigor'&&n(E.healthPool(ch)?.temp)>0&&!getState(ch).vigor)throw Error('Other temporary HP exists; choose Manual effect to adjudicate.');if((meta.includes('empower-power')||meta.includes('maximize-power'))&&!['damage','heal','manual','repair'].includes(effect.kind))throw Error('Empower/Maximize require variable numeric effects.');
 let action=meta.includes('quicken-power')?'swift':/immediate/i.test(e.time||'')?'immediate':/move action/i.test(e.time||'')?'move':/swift/i.test(e.time||'')?'swift':/1 round|full.round/i.test(e.time||'')?'fullround':'standard';if(meta.includes('quicken-power')&&ch.combat.inCombat&&n(ch.combat.used.swift)>=1)throw Error('Swift action already used.');
 return {aug,over,ml,total,meta,focus:spent?focus:null,talented,energy,action,effect,dc:10+L+mod(E.compute(ch),x.abil)+(effect.dcBonus||0)+(endo?(has(ch,'greater-psionic-endowment')?2:1):0),pr:ml+(pen?(has(ch,'greater-power-penetration')?8:4):0)+(effect.prBonus||0)};}
 function update(){try{const p=read(),v=p.effect;g('psiPlan').textContent=p.total+' PP · ML '+p.ml+' · Save DC '+p.dc+' · PR check +'+p.pr+' · '+p.action+(v.dice?' · '+v.dice+'d'+v.die+(v.flat?' '+(v.flat>=0?'+':'')+v.flat:''):v.temp?' · '+v.temp+' temp HP':v.bonus?' · +'+v.bonus+' '+v.bt:v.level?' · Construct level '+v.level:' · Manual resolution');g('psiCast').disabled=false;}catch(err){g('psiPlan').textContent=err.message;g('psiCast').disabled=true;}}
 b.addEventListener('input',update);b.addEventListener('change',update);update();g('psiCast').onclick=async()=>{try{const plan=read();UI.closeModal();if(plan.effect.kind==='construct'){plan.build=await root.Companions35.prepare33(ch,plan.effect.level,has(ch,'boost-construct'));if(!plan.build||A.ch!==ch)return;}execute(ch,x,f,e,plan);}catch(err){UI.toast({text:err.message,kind:'warn'});}};
}
P.manifest=manifest;
const prevUse=A.useFeature;A.useFeature=function(fid,anchor,extra){const ch=A.ch,f=ch?.features.find(x=>x.id===fid);if(f?.origin?.type==='pgm-power'){if(f.on)return A.act('End '+f.name,ev=>E.deactivate(ch,f.id,ev,'ended'));return manifest(ch,f);}return prevUse.call(this,fid,anchor,extra);};
const availableBonus=ch=>Math.max(0,count(ch,'expanded-knowledge')-ch.features.filter(f=>f.origin?.type==='pgm-power'&&f.origin.expanded33).length);
const modeled=id=>!!(damagePowers[id]||buffs[id]||['vigor','astral-construct','psionic-repair-damage','adrenaline-boost','precognition-defensive','urban-strider'].includes(id));
function pinfo(e,L,key,manual=false){
 if(!e)return 'Source unavailable';
 const cost=baseCost(e,L,{powerList:key});
 return [cost?cost+' PP':'Check PP',manual||needsReview(e)||!cost?'Verify cost & action':modeled(e.id)?'Effect supported':'Resolve effect manually',e.sourceBook||'XPH / SRD'].join(' · ');
}
async function addPower(ch,x,other=false,expanded=false){
 if(!x.ml)return UI.toast({text:'Class manifesting begins at level 5.',kind:'warn'});
 if(hasMantles(x)&&!other&&!chosen(ch,x).some(Boolean))return editMantles(ch,x);
 if(expanded&&(!availableBonus(ch)||x.maxPower<2))return UI.toast({text:'Expanded Knowledge needs an unused feat and access to 2nd-level powers',kind:'warn'});
 const choices=e=>Object.entries(e.levels||{}).filter(([k,v])=>v>0&&v<=(x.maxPower||9)-(expanded?1:0));
 const e=await S35.pickFromSRD('powers',expanded?'Expanded Knowledge · level '+(x.maxPower-1)+' or lower':other?'Other-list power (GM approval)':'Add a power — '+x.c.name,{
  filter:e=>other?choices(e).length>0:classLevel(ch,x,e)!=null&&classLevel(ch,x,e)<=(x.maxPower||9),
  sub:e=>(other?e.level:'Level '+classLevel(ch,x,e))+' · '+e.discipline+' · '+pinfo(e,other?choices(e)[0][1]:classLevel(ch,x,e),other?choices(e)[0][0]:classEntry(ch,x,e)?.[0],other&&!expanded)
 });
 if(!e||A.ch!==ch)return;
 let powerList=classEntry(ch,x,e)?.[0];
 if(other){
  const valid=choices(e);
  const pick=valid.length>1?await UI.prompt('Power list for '+e.name,valid.map(([k,v],i)=>(i+1)+'. '+k+' (level '+v+')').join('\n')+'\nEnter the list number.','1'):'1';
  if(pick==null)return;
  const i=Number(pick)-1;if(!Number.isInteger(i)||!valid[i])return UI.toast({text:'Invalid power list',kind:'warn'});
  powerList=valid[i][0];
  if(!await UI.confirm(expanded?'Use Expanded Knowledge?':'Other-list power',e.name+' · '+powerList+' '+valid[i][1]+'. '+(expanded?'Uses one bonus power choice.':'Confirm access with your GM. Verify cost and effect from the book.'),'Add power'))return;
 }
 const L=Number(e.levels?.[powerList]??classLevel(ch,x,e));
 if(!L||x.maxPower&&L>x.maxPower||expanded&&(L>=x.maxPower||!availableBonus(ch)))return UI.toast({text:'Power level or bonus choice unavailable',kind:'warn'});
 if(ch.features.some(f=>f.origin?.type==='pgm-power'&&f.origin.classId===x.c.id&&f.origin.id===e.id))return UI.toast({text:'Already known',kind:'warn'});
 const learned=ch.features.filter(f=>f.origin?.type==='pgm-power'&&f.origin.classId===x.c.id&&!f.origin.expanded33).length;
 if(!expanded&&x.known&&learned>=x.known&&!await UI.confirm('Power count exceeded','Confirm a legitimate bonus power or house-rule exception.','Add anyway'))return;
 if(A.ch!==ch)return;
 A.edit(c=>{c.features.push(E.blankFeature({name:e.name,kind:'ability',cat:'Psionic powers',mode:'action',action:'standard',icon:'brain',tags:['power','psionic'],desc:[e.discipline,e.level,pinfo(e,L,powerList,other&&!expanded),e.time,e.range,e.dur,e.save&&'Save '+e.save,e.pr&&'PR '+e.pr,e.text].filter(Boolean).join('\n'),origin:{type:'pgm-power',id:e.id,classId:x.c.id,cls:x.ck,level:L,powerList,otherList:other&&!expanded,expanded33:expanded,srd:true}}));});
}
P.addPower=addPower;
function panel(ch,V){if(!ch.d35)return '';const xs=classes(ch);if(!xs.length&&!ppPools(ch).length)return '';const ps=getState(ch),featNames=['psionic-meditation','narrow-mind','psicrystal-affinity','psicrystal-containment','psionic-talent','psionic-endowment','greater-psionic-endowment','power-penetration','greater-power-penetration','overchannel','talented','boost-construct','earth-power','power-specialization','greater-power-specialization','expanded-knowledge','practiced-manifester','psionic-body','wild-talent','improved-psicrystal','privileged-energy','focused-skill-user',...Object.keys(META)].filter(id=>has(ch,id));
 let h='<section class="s35-card"><div class="sp35-top"><h3>Psionics</h3><b>'+reserve(ch,V)+' / '+ppPools(ch).reduce((s,p)=>s+n(V.pools[p.id]?.max),0)+' PP</b></div><p class="hint">Power points can be spent from the shared reserve; the selected class determines manifester level and save DC. Effects with unusual rules need DM review.</p><div class="row35"><button class="btn sm" data-psi27="focus">'+(ps.focus?'Release personal focus':'Gain focus (DC 20)')+'</button>'+(has(ch,'psicrystal-containment')?'<button class="btn sm" data-psi27="crystal">'+(ps.crystal?'Release crystal focus':'Focus psicrystal (DC 20)')+'</button>':'')+'</div><p>Personal focus: '+(ps.focus?'Ready':'Unfocused')+(has(ch,'psicrystal-containment')?' · Psicrystal: '+(ps.crystal?'Ready':'Unfocused')+' (within 5 ft to spend)':'')+'</p><p class="hint">Recognized feats: '+esc(featNames.join(', ')||'None')+'</p>';
 for(const x of xs){const powers=ch.features.filter(f=>f.origin?.type==='pgm-power'&&findClass(ch,f.origin)?.c.id===x.c.id);h+='<div class="s35-card"><b>'+esc(x.c.name)+' · ML '+x.ml+'</b><p>'+powers.filter(f=>!f.origin.expanded33).length+(x.known?' / '+x.known:'')+' powers known · maximum power level '+(x.maxPower||(x.ml?'review':'none'))+' · '+esc(x.abil.toUpperCase())+'</p>'+(x.c.key==='psion'?'<label class="fld"><span>Psion discipline</span><select class="in" data-psi-discipline="'+esc(x.c.id)+'">'+['','Egoist','Kineticist','Nomad','Seer','Shaper','Telepath'].map(k=>'<option '+((ps.disciplines?.[x.c.id]||'')===k?'selected':'')+'>'+esc(k)+'</option>').join('')+'</select></label>':'')+controls33(ch,x)+'<button class="btn sm" data-psi27="add" data-class="'+esc(x.c.id)+'">Add known power</button><button class="btn sm" data-psi27="add-other" data-class="'+esc(x.c.id)+'">Add other-list power (DM)</button>'+(availableBonus(ch)?'<button class="btn sm" data-psi27="expanded" data-class="'+esc(x.c.id)+'">Expanded Knowledge ('+availableBonus(ch)+')</button>':'')+powers.map(f=>'<div class="row35"><span class="grow">'+esc(f.name)+' (level '+f.origin.level+(f.origin.expanded33?' · Expanded Knowledge':'')+')<small> '+esc(pinfo(S.get('powers',f.origin.id),f.origin.level,f.origin.powerList,f.origin.otherList))+'</small></span>'+S35.hotBtn(ch,f)+'<button class="btn sm" data-a="use" data-id="'+esc(f.id)+'">'+(f.on?'End':'Manifest')+'</button><button class="mini-btn" data-psi27="remove" data-id="'+esc(f.id)+'">×</button></div>').join('')+'</div>';}
 return h+'</section>';}
const oldView=S35.VIEWS.spells;S35.VIEWS.spells=(ch,V)=>panel(ch,V)+oldView(ch,V);
document.addEventListener('click',async ev=>{const b=ev.target.closest('[data-psi27]');if(!b||!A.ch?.d35)return;const ch=A.ch,k=b.dataset.psi27;try{if(k==='mantles'||k==='browse'){
 const x=classes(ch).find(y=>y.c.id===b.dataset.class);if(!x)return;await S.load('powers');if(A.ch!==ch)return;
 if(k==='mantles')return editMantles(ch,x);
 return await browse(ch,x);
 }else if(k==='add'||k==='add-other'||k==='expanded'){const x=classes(ch).find(x=>x.c.id===b.dataset.class);if(x)await addPower(ch,x,k!=='add',k==='expanded');}else if(k==='focus'||k==='crystal'){const ps=getState(ch);if(ps[k])A.edit(c=>state(c)[k]=false);else acquireFocus(ch,k==='crystal');}else if(k==='remove'){const f=ch.features.find(x=>x.id===b.dataset.id&&x.origin?.type==='pgm-power');if(f?.on)return UI.toast({text:'End the active power before removing it',kind:'warn'});if(f&&await UI.confirm('Remove '+f.name+'?','Remove this known power from the sheet.','Remove'))A.edit(c=>{c.features=c.features.filter(x=>x.id!==f.id);});}}catch(err){UI.toast({text:err.message,kind:'warn'});}});
document.addEventListener('change',ev=>{const b=ev.target;if(!b.dataset?.psiDiscipline||!A.ch?.d35)return;A.edit(c=>{const ps=state(c);ps.disciplines=ps.disciplines||{};ps.disciplines[b.dataset.psiDiscipline]=b.value;});});
// Load source data before the first use; existing sourcebook content remains unchanged.
S.load('powers','feats').catch(()=>{});
})(window);
;(function(root){
'use strict';
const E=root.Engine,A=root.App,UI=root.UI,old=A.useFeature;
const warn=text=>UI.toast({text,kind:'warn'});
A.useFeature=function(fid,anchor,extra){
 const ch=A.ch,f=ch?.features.find(g=>g.id===fid),hands=f?.origin?.id==='paladin:layonhands';
 if(!f||(!hands&&f.origin?.id!=='monk:wholeness')||!f.origin.sys||f.mode!=='action'||!f.uses?.max)return old.call(this,fid,anchor,extra);
 if(root.CampaignRules35?.dead(ch))return warn('Resurrection required first.');
 const V=E.compute(ch),hp=E.healthPool(ch),left=E.usesLeft(V,f);
 if(!V.feats[fid]?.ok)return warn(V.feats[fid]?.why||'No healing available.');
 const missing=Math.max(0,(V.pools[hp?.id]?.max||0)-E.num(hp?.cur));
 const m=UI.modal({title:f.name,cls:'narrow',body:'<p>'+left+' points left today · '+missing+' HP missing</p><label class="fld">Healing amount<input class="in" id="heal33" type="number" min="1" step="1" max="'+left+'" value="'+Math.min(left,missing||1)+'"></label>'+(hands?'<label class="fld">Recipient<select id="who33" class="in"><option value="self">My character</option><option value="target">One selected Foundry ally</option><option value="manual">Track spending only</option></select></label><small>Only heal eligible living targets. Resolve other uses manually.</small>':''),
 footer:'<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="apply33">Spend healing</button>'});
 m.querySelector('#apply33').onclick=()=>{
  if(A.ch!==ch||!ch.features.includes(f))return warn('The sheet changed. Reopen the ability.');
  const who=hands?m.querySelector('#who33').value:'self',n=Number(m.querySelector('#heal33').value);
  const current=E.compute(ch),available=E.usesLeft(current,f),F=root.Foundry,sel=F?.selection?.();
  if(!Number.isSafeInteger(n)||n<1||n>available)return warn('Choose a whole number within the remaining allowance.');
  if(who==='self'&&(!hp||n>current.pools[hp.id].max-hp.cur))return warn('Choose an amount up to your missing HP.');
  if(who==='target'&&(ch.pgmSceneKey||!F?.connected||!F.supportsEffects?.()||sel?.ids?.length!==1))return warn('Select one eligible ally in Foundry first.');
  UI.closeModal();let ok=false;
  A.act(f.name,ev=>{
   if(!E.activate(ch,fid,ev))return;
   f.usesLeft=available-n;
   if(who==='self'){
    E.adjustPool(ch,hp.id,n,ev);ch.d35.hp.nonlethal=Math.max(0,E.num(ch.d35.hp.nonlethal)-n);
   }
   E.log(ch,f.name+' · '+n+' points · '+f.usesLeft+' remaining today','use');ok=true;
  });
  if(ok&&who==='target')root.Dice.damage(f.name,String(n),{pgmEffectKind:'heal',pgmSelection:sel,pgmNote:'Verify eligible ally and touch range. Healing points already spent.'});
 };
};
})(window);
