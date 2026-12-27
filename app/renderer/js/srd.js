/* The 3.5 SRD, built in (data/srd/*.js, made from dndsrd.net). Loads on demand and matches names from
   character sheets ("Imp. Initiative", "Weapon Focus (Ruyi)", "Cloak of Resistance +3") to SRD entries. */
(function () {
'use strict';
const S = (window.SRD = {});
const TYPES = ['feats', 'spells', 'powers', 'classes', 'races', 'skills', 'weapons', 'armor', 'goods', 'magicItems', 'conditions', 'domains', 'monsters', 'rules', 'martial', 'sourcebooks', 'sourceSections', 'specialMagic'];
S.TYPES = TYPES;
const loading = {};
const store = () => (window.__SRD = window.__SRD || {});
function loadOne(name) {
  if (store()[name]) return Promise.resolve(store()[name]);
  if (loading[name]) return loading[name];
  loading[name] = new Promise((res, rej) => {
    const el = document.createElement('script');
    el.src = 'data/srd/' + name + '.js';
    el.onload = () => { indexes[name] = null; delete loading[name]; if (!Array.isArray(store()[name]) || !store()[name].length) { delete store()[name]; el.remove(); rej(new Error('No entries in SRD ' + name)); } else res(store()[name]); };
    el.onerror = () => { delete loading[name]; el.remove(); rej(new Error('Could not load the SRD ' + name)); };
    document.head.appendChild(el);
  });
  return loading[name];
}
// Merge once even when the picker and the rules browser start at the same time.
// Single-power items at the base manifester level in the SRD market tables.
// Use a full manifester list when available. Personal tattoos cost double.
function psionicGear(rows,powers) {
  const ids=new Set(rows.map(e=>e.id));
  for(const p of powers){
    if (p.src!=='psionic') continue;
    const lists=Object.entries(p.levels||{});
    const chosen=lists.find(([k])=>/^(psion\/wilder|seer|egoist|telepath|nomad|kineticist|shaper)$/i.test(k))
      || lists.find(([k])=>/^psychic warrior$/i.test(k));
    if(!chosen)continue;
    const [list,level]=chosen, ml=level*2-1;
    if(!Number.isInteger(level)||level<1||level>9)continue;
    const add=(type,factor,activation)=>{
      const id=type.toLowerCase().replace(' ','-')+'-of-'+p.id;
      if(ids.has(id))return;
      ids.add(id);
      const price=(factor*level*ml).toLocaleString('en-US')+' gp';
      rows.push({id,name:type+' of '+p.name,group:type,kind:type.toLowerCase(),src:'psionic',
        powerId:p.id,sourceBook:p.sourceBook,price:/XP/i.test(p.pp||'')?price+' + XP surcharge':price,
        weight:'—',text:list+' '+level+', manifester level '+ml+'. '+activation+
          ' Apply the power manually. Base price excludes any XP cost.'});
    };
    add('Dorje',750,'50 charges, expend one per use.');
    add('Power Stone',25,'One use.');
    if(level<=3 && /^you$/i.test(p.target||'') && /^personal$/i.test(p.range||''))
      add('Psionic Tattoo',100,'One use. Personal power pricing included.');
  }
}
const catalogs = {magicItems:['spellItems','itemTiers','supplementItems'], weapons:['supplementGear'],
  goods:['supplementGear'], armor:['supplementGear']};
const merged = new WeakSet();
async function loadCatalog(name) {
  const extras = catalogs[name];
  if (!extras) return loadOne(name);
  const [rows,...sets] = await Promise.all([name,...extras].map(loadOne));
  const powers = name==='magicItems' ? await loadOne('powers') : null;
  if (!merged.has(rows)) {
    const ids = new Set(rows.map(e=>e.id));
    for (const entries of sets) for (const e of entries) {
      if ((e.catalog && e.catalog !== name) || ids.has(e.id)) continue;
      rows.push(e);
      ids.add(e.id);
    }
    if(powers) psionicGear(rows,powers);
    merged.add(rows);
    indexes[name] = null;
  }
  return S.list(name);
}
S.load = (...names) => Promise.all(names.flat().filter(n=>TYPES.includes(n)).map(loadCatalog));
S.loadCore = () => S.load('feats', 'spells', 'classes', 'races', 'skills', 'weapons', 'armor', 'magicItems', 'conditions', 'domains', 'powers');
S.ready = (name) => !!store()[name];
const normalized = new WeakSet();
// Preserve stable IDs and parent entries, but show only the chosen tier's effect and cost.
function itemVariants(items) {
  const ring = items.find(x=>x.id==='ring-of-protection');
  if (ring && !items.some(x=>x.variantOf===ring.id)) {
    const prices = [...ring.text.matchAll(/([\d,]+ gp) \(ring (\+\d+)\)/g)];
    if (prices.length===5) {
      ring.price=prices.map(m=>m[0]).join(', ');
      for (const [,price,variant] of prices) items.push({...ring,
        id:'variant-ring-of-protection-'+variant.slice(1),variantOf:ring.id,variant,price,
        name:ring.name+' ('+variant+')',automation:'Reference variant. Apply effects manually.'});
    }
  }
  for (const e of items) {
    if(e.price)e.price=e.price.replace(/(\d) \((\+\d+)\)/g,'$1 gp ($2)');
    if(!e.variantOf)continue;
    if(e.variantOf==='ring-of-wizardry'){
      const n=['I','II','III','IV'].indexOf(e.variant)+1;
      if(n){
        e.name='Ring of Wizardry ('+n+')';
        e.text='Doubles daily arcane spell slots of spell level '+n+'. Bonus spells from ability scores or specialization are unaffected. Price '+e.price+'.';
      }
      continue;
    }
    if(!/^\+\d+$/.test(e.variant))continue;
    const id=e.variantOf.replace('-epic-','-');
    const ability = {health:'Constitution',strength:'Strength',charisma:'Charisma',dexterity:'Dexterity',
      intellect:'Intelligence',wisdom:'Wisdom','bodily-health':'Constitution','gainful-exercise':'Strength',
      'quickness-in-action':'Dexterity','clear-thought':'Intelligence','leadership-and-influence':'Charisma',understanding:'Wisdom'};
    const stat=ability[id.split('-of-')[1]?.replace('giant-','')];
    const book=/^(manual|tome)-/.test(id);
    const effect = id.includes('natural-armor')?'enhancement bonus to natural armor':
      id.startsWith('bracers-of-armor')?'armor bonus to AC when both bracers are worn':
      id.includes('resistance')?'resistance bonus on saving throws':
      id.includes('protection')?'deflection bonus to AC':
      id.includes('mighty-fists')?'enhancement bonus on attack and damage rolls with natural weapons and unarmed strikes':
      stat?(book?'inherent':'enhancement')+' bonus to '+stat:'';
    if(!effect)continue;
    e.text=e.variant+' '+effect+'. Price '+e.price+'.'+(book?' Read for 48 hours over at least six days. The magic is then expended.':'')+
      '\nSee the base entry for prerequisites and special rules.';
  }
}
// DMG base-price tables. Keep base records first for import matching.
// Double weapons here have both ends upgraded equally. No arbitrary ability combinations.
function equipmentTiers(type, rows) {
  const armor = type === 'armor';
  for (const base of rows.slice()) {
    if (base.catalog || base.kind === 'extra' || base.referenceOnly || base.id.startsWith('campaign-') ||
        base.name === 'Unarmed strike' || base.cost === 'special' || base.masterwork) continue;
    const m = /^([\d,]+) (gp|sp|cp)$/.exec(base.cost);
    if (!m && !['Quarterstaff','Club','Sling'].includes(base.name)) continue;
    const gp = m ? Number(m[1].replace(/,/g,'')) / ({gp:1,sp:10,cp:100}[m[2]]) : 0;
    const pack = /^(?:Arrows|Bolts|Bullets|Shuriken).*?\((\d+)\)/i.exec(base.name);
    const ends = /quarterstaff|two-bladed|dire flail|gnome hooked|orc double|urgrosh/i.test(base.name) ? 2 : 1;
    const units = pack ? Number(pack[1])/50 : ends;
    for (let enh=0;enh<=5;enh++) {
      const tier = enh ? '+'+enh : 'Masterwork';
      const price = gp + units * (armor ? 150 + 1000*enh*enh : 300 + 2000*enh*enh);
      const note = armor ? 'Includes the masterwork reduction to armor check penalty.' :
        (pack ? 'Price for the whole pack.' : ends===2 ? 'Both ends upgraded.' : 'Includes masterwork quality.');
      rows.push({...base, id:'gear-'+base.id+'-'+enh, baseName:base.name,
        name:base.name+' '+tier, cost:price.toLocaleString('en-US')+' gp',
        masterwork:true, enh, ...(armor ? {acp:Math.min(0,Number(base.acp)+1)} : {}),
        text:[base.text,note,enh ? tier+' enhancement bonus to '+(armor?'AC.':'attack and damage.') :
          armor?'':'+1 enhancement bonus to attack rolls.'].filter(Boolean).join(' ')});
    }
  }
}
// Shared by Gear and the reference browser. Preserve dataset IDs on every result.
S.itemTypes = ['weapons','armor','goods','magicItems'];
S.itemLabels = {weapons:'Weapon',armor:'Armor',goods:'Gear',magicItems:'Magic'};
// SRD Special Materials. Only enumerate compatible base items. Material-specific
// exceptions such as hardness, DR and cold iron enchantment costs stay explicit.
function materialGear(type, rows) {
  const byId = new Map(rows.map(e=>[e.id,e]));
  const series = (ids, material, adjust) => {
    for (const id of ids.split(' ')) {
      const base=byId.get(id);
      if (!base) continue;
      const gp = parseFloat(base.cost.replace(/,/g,'')) * (/sp$/.test(base.cost)?0.1:1) || 0;
      const lb = base.weight==='1/2 lb.' ? 0.5 : parseFloat(base.weight);
      const count=Number(base.name.match(/\((\d+)\)/)?.[1]||0);
      const {extra,detail,...patch}=adjust(base,lb,count,gp);
      rows.push({...base,id:material.toLowerCase().replace(/ /g,'-')+'-gear-'+id,
        name:material+' '+base.name,baseName:base.name,material,
        cost:(gp+extra).toLocaleString('en-US')+' gp',text:detail,...patch});
    }
  };
  const half=lb=>(lb/2)+' lb.';
  if(type==='armor'){
    const metal='chain-shirt scale-mail chainmail breastplate splint-mail banded-mail half-plate full-plate';
    series(metal+' buckler shield-light-steel shield-heavy-steel','Mithral',(b,lb)=>({
      extra:({light:1000,medium:4000,heavy:9000,shield:1000})[b.kind],weight:half(lb),
      masterwork:true,kind:({heavy:'medium',medium:'light'})[b.kind]||b.kind,
      maxDex:b.maxDex==='—'?'—':String(Number(b.maxDex)+2),acp:Math.min(0,b.acp+3),
      asf:Math.max(0,parseInt(b.asf,10)-10)+'%',...(b.kind==='shield'?{}:b.kind==='heavy'?{speed30:'20 ft.',speed20:'15 ft.'}:{speed30:'30 ft.',speed20:'20 ft.'}),
      detail:'Masterwork. Reduced weight, check penalty and spell failure included. Use the base armor proficiency.'}));
    series(metal.replace(' breastplate',''),'Adamantine',b=>{
      const dr=({light:1,medium:2,heavy:3})[b.kind];
      return {extra:5000*dr,masterwork:true,acp:Math.min(0,b.acp+1),
        detail:'Masterwork. Apply damage reduction '+dr+'/– manually.'};
    });
    series('shield-light-wooden shield-heavy-wooden','Darkwood',(b,lb)=>({
      extra:150+lb*10,weight:half(lb),masterwork:true,acp:Math.min(0,b.acp+2),
      detail:'Masterwork wooden shield. Weight and check penalty adjusted.'}));
    series('hide banded-mail half-plate full-plate breastplate','Dragonhide',(b,lb,count,gp)=>({
      extra:gp+300,masterwork:true,acp:Math.min(0,b.acp+1),
      detail:'Nonmetal masterwork armor suitable for druids. Requires a sufficiently large dragon hide.'}));
    return;
  }
  const blades='dagger dagger-punching gauntlet gauntlet-spiked sickle kukri sword-short longsword rapier scimitar falchion greatsword sword-bastard chain-spiked sai shuriken-5';
  const metal=blades+' mace-light mace-heavy morningstar shortspear longspear spear axe-throwing hammer-light handaxe pick-light battleaxe flail pick-heavy trident warhammer glaive greataxe flail-heavy guisarme halberd ranseur scythe kama waraxe-dwarven arrows-20 bolts-crossbow-10 bolts-5 bolts-10';
  series(metal,'Cold iron',(b,lb,c,gp)=>({extra:gp,detail:'Add 2,000 gp when enchanting this weapon.'}));
  series(metal,'Alchemical silver',(b,lb,c)=>({extra:c?2*c:b.hand==='light'?20:b.hand==='two'?180:90,
    dmgMisc:-1,detail:'Silvered. Reduce damage by 1 (minimum 1). Apply ammunition adjustments manually.'}));
  series(metal.split(' ').filter(id=>!['battleaxe','dagger'].includes(id)).join(' '),'Adamantine',(b,lb,c)=>({
    extra:c?60*c:3000,masterwork:true,detail:'Masterwork. Ignores hardness below 20 when damaging objects.'}));
  series(blades,'Mithral',(b,lb)=>({extra:500*lb,weight:half(lb),masterwork:true,
    detail:'Masterwork. Half weight, original weapon category.'}));
  series('club greatclub longbow shortbow longbow-composite shortbow-composite quarterstaff shortspear longspear spear arrows-20','Darkwood',(b,lb,c)=>({
    extra:lb*10+(c?6*c:b.id==='quarterstaff'?600:300),weight:half(lb),masterwork:true,
    detail:'Masterwork. Half the weight of the original wooden weapon.'}));
}
const tagCache = new WeakMap();
S.itemTags = (k,e) => {
  if (!S.itemTypes.includes(k)) return [];
  if (tagCache.has(e)) return tagCache.get(e);
  const tags = [S.itemLabels[k],e.src==='supplemental-reference' ? 'Supplement' : e.src,e.kind,e.cat,e.group,e.hand,e.type,e.material,e.sourceCode,
    e.sourceBook || e.sourceCode || e.src || 'Core',e.masterwork && 'Masterwork',e.enh && 'Magic',
    (e.name.match(/\+\d+/)||[])[0],e.referenceOnly && 'Reference', (e.manual || e.referenceOnly) && 'Manual', e.ammo && 'Ammo', e.category];
  if (!/^\+?\d/.test(String(e.weight??'').trim())) tags.push('Weight unlisted');
  if (!/[0-9]\s*[pgsc]p\b/i.test(e.cost||e.price||'')) tags.push('Price unlisted');
  if (e.powerId && e.kind!=='dorje') tags.push('Consumable');
  if (/^(?:arrows|bolts|bullets|shuriken)\b/i.test(e.name)) tags.push('Ammo');
  if (/^(?:bag of holding|portable hole|handy haversack|backpack|chest|sack)\b/i.test(e.name)) tags.push('Container');
  if (/^(?:potion|oil|scroll)\b/i.test(e.name)) tags.push('Consumable');
  const result = [...new Set(tags.filter(Boolean).map(t=>String(t).toLowerCase()))];
  tagCache.set(e,result);
  return result;
};
S.itemFilters = (selected,attr) => {
  const choices = ['all','weapon','armor','shield','gear','magic','masterwork','ranged','ammo',
    'consumable','wand','ring','dorje','power stone','psionic tattoo','container','poison','gem','art object','trade goods','mithral','adamantine','cold iron','alchemical silver','darkwood','dragonhide','manual','index only','price unlisted','weight unlisted','core','epic','psionic'];
  const esc=window.UI.esc;
  const button=t=>'<button type="button" '+attr+'="'+esc(t)+'" aria-pressed="'+(selected===t)+
    '" class="btn '+(selected===t?'primary':'ghost')+'">'+esc(t[0].toUpperCase()+t.slice(1))+'</button>';
  const quick=choices.slice(0,6);
  if(!quick.includes(selected)) quick.push(selected);
  const other=choices.filter(t=>!quick.includes(t));
  const sources=new Set();
  for(const k of S.itemTypes)for(const e of S.list(k)){
    const source=e.sourceBook||e.sourceCode;
    if(source)sources.add(source.toLowerCase());
  }
  const group=list=>'<div style="display:flex;flex-wrap:wrap;gap:4px;margin:6px 0">'+list.map(button).join('')+'</div>';
  return group(quick)+'<details><summary style="cursor:pointer">More tags and sources</summary>'+
    group(other)+'<div style="max-height:9em;overflow:auto">'+group([...sources].sort())+'</div></details>';
};
S.list = (name) => {
  const a=store()[name] || [];
  if((name==='weapons'||name==='armor') && a.length && !normalized.has(a)){
    equipmentTiers(name,a);
    materialGear(name,a);
    normalized.add(a);
  }
  if(name==='goods' && a.length && !normalized.has(a)){
    const lock=a.find(i=>i.id==='lock'&&i.referenceOnly);
    if(lock) lock.text=a.filter(i=>i.name.startsWith('Lock, ')).map(i=>i.name+' — '+i.cost).join('; ');
    normalized.add(a);
  }
  if(name==='magicItems' && a.length && !normalized.has(a)){itemVariants(a);normalized.add(a);}
  if(name==='rules' && !normalized.has(a)){const ids=new Set(a.map(e=>e.id)),seen=new Set();for(const e of a){if(seen.has(e.id)){e.sourceId=e.id;let i=2;while(ids.has(e.sourceId+'--'+i))i++;e.id=e.sourceId+'--'+i;ids.add(e.id);}seen.add(e.id);}normalized.add(a);}
  return a;
};
S.get = (name, id) => S.list(name).find((x) => x.id === id) || null;

/* ---------- name matching ---------- */
const ABBR = [
  [/\bimp\b\.?/g, 'improved'], [/\bimpr\b\.?/g, 'improved'], [/\bgr\b\.?/g, 'greater'], [/\bgrt\b\.?/g, 'greater'], [/\bgtr\b\.?/g, 'greater'],
  [/\bspec\b\.?/g, 'specialization'], [/\bwpn\b\.?/g, 'weapon'], [/\bweap\b\.?/g, 'weapon'], [/\bw\.?\s*focus\b/g, 'weapon focus'], [/\binit\b\.?/g, 'initiative'],
  [/\bcrit\b\.?/g, 'critical'], [/\btwf\b/g, 'two weapon fighting'], [/\bitwf\b/g, 'improved two weapon fighting'], [/\bgtwf\b/g, 'greater two weapon fighting'],
  [/\bprof\b\.?/g, 'proficiency'], [/\bunarmed\b(?! strike)/g, 'unarmed strike'], [/\bsf\b/g, 'spell focus'], [/\bsp\b\.?\s*pen\b\.?/g, 'spell penetration'],
  [/\bpa\b/g, 'power attack'], [/\bpbs\b/g, 'point blank shot'], [/\bmw\b/g, 'masterwork'], [/\bcom\b\.?\s*ref\b\.?/g, 'combat reflexes'], [/\bcombat ref\b\.?/g, 'combat reflexes'],
  [/\bsupr?\b\.?/g, 'superior'], [/\bref\b\.?(?=\s*$)/g, 'reflexes'],
];
const norm = (s) => {
  let t = String(s || '').toLowerCase().replace(/[’'`]/g, '').replace(/&/g, ' and ').replace(/[–—]/g, '-');
  for (const [re, rep] of ABBR) t = t.replace(re, rep);
  return t.replace(/[^a-z0-9()+/ -]+/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
};
S.norm = norm;
const key = (s) => norm(s).replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
const indexes = {};
function index(name) {
  if (indexes[name]) return indexes[name];
  const m = new Map();
  for (const e of S.list(name)) {
    const k = key(e.name);
    if (!m.has(k)) m.set(k, e);
    // "Dagger, punching" also matches "punching dagger"; "Ring of Protection" also "protection ring"
    const comma = /^(.+?),\s*(.+)$/.exec(e.name);
    if (comma) { const k2 = key(comma[2] + ' ' + comma[1]); if (!m.has(k2)) m.set(k2, e); }
  }
  return (indexes[name] = m);
}
/* Find an SRD entry by a name as written on a sheet. Returns { entry, choice, bonus, name } or null. */
// Unearthed Arcana feats, traits and flaws only count when the table turns them on (Settings › Table rules)
const optionalOff = (e) => !!(e && e.src === 'ua' && !(window.App && window.App.settings && window.App.settings.uaFeats));
S.optionalOff = optionalOff;
S.find = (type, raw) => {
  if (!raw || !S.ready(type)) return null;
  let s = String(raw).trim().replace(/\s+/g, ' ');
  const full = index(type), idx = { get: (k) => { const e = full.get(k); return optionalOff(e) ? undefined : e; } };
  let bonus = null;
  const pm = /\s*([+-]\d+)\s*$/.exec(s) || /^\s*([+-]\d+)\s+/.exec(s);
  if (pm && type !== 'feats' && type !== 'spells') { bonus = parseInt(pm[1], 10); s = s.replace(pm[0], ' ').trim(); }
  let e = idx.get(key(s));
  if (e) return { entry: e, choice: '', bonus, name: e.name };
  // "Weapon Focus (Ruyi)" → Weapon Focus, choice Ruyi
  const par = /^(.+?)\s*\(([^)]*)\)\s*(.*)$/.exec(s);
  if (par) {
    e = idx.get(key(par[1] + ' ' + par[3]));
    if (e) return { entry: e, choice: par[2].trim(), bonus, name: e.name + ' (' + par[2].trim() + ')' };
  }
  // "Weapon Focus: longsword" / "Skill Focus - Hide"
  const col = /^(.+?)\s*[:–-]\s+(.+)$/.exec(s);
  if (col) { e = idx.get(key(col[1])); if (e) return { entry: e, choice: col[2].trim(), bonus, name: e.name + ' (' + col[2].trim() + ')' }; }
  // ring names written without "Ring of"
  if (type === 'magicItems') {
    for (const pre of ['ring of ', 'rod of ', 'staff of ', 'wand of ']) { e = idx.get(key(pre + s)); if (e) return { entry: e, choice: '', bonus, name: e.name }; }
  }
  return null;
};
/* A misspelled name ("Powr Atack", "Improved Critcal (longsword)") finds the closest entry.
   The part in brackets or after a colon is kept as the choice. Returns
   { entry, choice, name, score, sure, alts:[{entry, score}] } or null when nothing is close enough,
   so unrelated homebrew is never turned into an SRD entry. sure=false means two entries are about
   equally close and the player should pick. */
const dl = (a, b) => { // Damerau–Levenshtein distance (adjacent swaps count as one edit)
  const n = a.length, m = b.length; if (!n) return m; if (!m) return n;
  const d = []; for (let i = 0; i <= n; i++) { d[i] = [i]; } for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const c = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[n][m];
};
const simOf = (a, b) => { if (a === b) return 1; const L = Math.max(a.length, b.length); if (!L) return 0; let s = 1 - dl(a, b) / L;
  // same words in a different order ("Critical Improved") still count
  const ta = a.split(' ').sort().join(' '), tb = b.split(' ').sort().join(' '); if (ta === tb) s = Math.max(s, 0.95);
  return s; };
S.similarity = simOf;
S.fuzzy = (type, raw, opts = {}) => {
  if (!raw || !S.ready(type)) return null;
  const exact = S.find(type, raw); if (exact) return Object.assign({ score: 1, sure: true, alts: [] }, exact);
  let s = String(raw).trim().replace(/\s+/g, ' '), choice = '';
  const par = /^(.+?)\s*\(([^)]*)\)\s*$/.exec(s) || /^(.+?)\s*[:–]\s+(.+)$/.exec(s);
  if (par) { s = par[1]; choice = par[2].trim(); }
  const k = key(s); if (k.length < 4) return null;
  // compare plain spellings too: the normaliser expands some short forms, which can add words to a typo
  const plain = (x) => String(x).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(), pk = plain(s);
  const min = opts.min || 0.78, scored = [];
  for (const [ek, e] of index(type)) {
    if (optionalOff(e)) continue;
    const pe = plain(e.name);
    if (Math.abs(ek.length - k.length) > Math.max(3, k.length * 0.35) && Math.abs(pe.length - pk.length) > Math.max(3, pk.length * 0.35)) continue;
    const sc = Math.max(simOf(k, ek), simOf(pk, pe)); if (sc >= min - 0.1) scored.push({ entry: e, score: sc });
  }
  scored.sort((a, b) => b.score - a.score);
  const uniq = scored.filter((x, i) => scored.findIndex((y) => y.entry === x.entry) === i);
  const best = uniq[0]; if (!best || best.score < min) return null;
  const second = uniq[1], sure = best.score >= 0.86 && (!second || best.score - second.score >= 0.06);
  return { entry: best.entry, choice, name: best.entry.name + (choice ? ' (' + choice + ')' : ''), score: Math.round(best.score * 100) / 100, sure, alts: uniq.slice(1, 4).filter((x) => x.score >= min - 0.05) };
};
/* Split a sheet line like "Dodge / Mobility / Mythic Mobility" or "NEW 45: Power Attack" into names. */
S.splitNames = (line) => {
  let t = String(line || '').trim();
  if (!t || /\b(not owned|future|planned|wishlist)\b/i.test(t)) return [];
  t = t.replace(/^(new|lvl|level)\s*\d+\s*[:.-]\s*/i, '').replace(/^\d+(st|nd|rd|th)?\s*[:.-]\s*/i, '');
  return t.split(/\s+\/\s+|\s*;\s*|,\s+(?=[A-Z])/).map((x) => x.replace(/\((recorded|from|via|bonus)[^)]*\)/ig, '').trim()).filter(Boolean);
};
S.search = (q, types, limit = 40) => {
  const k = key(q); if (!k) return [];
  const out = [];
  for (const t of types || ['feats', 'spells', 'magicItems', 'weapons', 'armor', 'goods', 'classes', 'races', 'skills', 'conditions', 'powers', 'monsters', 'domains']) {
    for (const e of S.list(t)) {
      const nk = key(e.name);
      const score = nk === k ? 100 : nk.startsWith(k) ? 80 : nk.includes(k) ? 60 : 0;
      if (score) out.push({ type: t, e, score });
    }
  }
  return out.sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name)).slice(0, limit);
};
S.docText = (doc) => (doc || []).map((d) => d.p || (d.h ? d.h.toUpperCase() : '') || (d.li ? d.li.map((x) => '• ' + x).join('\n') : '') || (d.t ? d.t.map((r) => r.join(' | ')).join('\n') : '')).filter(Boolean).join('\n');
})();
