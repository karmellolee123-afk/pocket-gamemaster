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
const catalogs = {magicItems:['spellItems','supplementItems'], weapons:['supplementGear'],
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
  for (const tier of [
  {
    "id": "tier-bag-of-holding-type-i",
    "name": "Bag of Holding (Type I)",
    "price": "2,500 gp",
    "weight": "15 lb.",
    "kind": "wondrous",
    "src": "core",
    "text": "Capacity 250 lb. and 30 cu. ft. See Bag of Holding for full rules.",
    "parentId": "bag-of-holding"
  },
  {
    "id": "tier-bag-of-holding-type-ii",
    "name": "Bag of Holding (Type II)",
    "price": "5,000 gp",
    "weight": "25 lb.",
    "kind": "wondrous",
    "src": "core",
    "text": "Capacity 500 lb. and 70 cu. ft. See Bag of Holding for full rules.",
    "parentId": "bag-of-holding"
  },
  {
    "id": "tier-bag-of-holding-type-iii",
    "name": "Bag of Holding (Type III)",
    "price": "7,400 gp",
    "weight": "35 lb.",
    "kind": "wondrous",
    "src": "core",
    "text": "Capacity 1,000 lb. and 150 cu. ft. See Bag of Holding for full rules.",
    "parentId": "bag-of-holding"
  },
  {
    "id": "tier-bag-of-holding-type-iv",
    "name": "Bag of Holding (Type IV)",
    "price": "10,000 gp",
    "weight": "60 lb.",
    "kind": "wondrous",
    "src": "core",
    "text": "Capacity 1,500 lb. and 250 cu. ft. See Bag of Holding for full rules.",
    "parentId": "bag-of-holding"
  },
  {
    "id": "tier-carpet-of-flying-5-ft-by-5-ft",
    "name": "Carpet of Flying (5 ft. by 5 ft.)",
    "price": "20,000 gp",
    "weight": "8 lb.",
    "kind": "wondrous",
    "src": "core",
    "text": "Capacity 200 lb. Speed 40 ft. See Carpet of Flying for full rules.",
    "parentId": "carpet-of-flying"
  },
  {
    "id": "tier-carpet-of-flying-5-ft-by-10-ft",
    "name": "Carpet of Flying (5 ft. by 10 ft.)",
    "price": "35,000 gp",
    "weight": "15 lb.",
    "kind": "wondrous",
    "src": "core",
    "text": "Capacity 400 lb. Speed 40 ft. See Carpet of Flying for full rules.",
    "parentId": "carpet-of-flying"
  },
  {
    "id": "tier-carpet-of-flying-10-ft-by-10-ft",
    "name": "Carpet of Flying (10 ft. by 10 ft.)",
    "price": "60,000 gp",
    "weight": "10 lb.",
    "kind": "wondrous",
    "src": "core",
    "text": "Capacity 800 lb. Speed 40 ft. See Carpet of Flying for full rules.",
    "parentId": "carpet-of-flying"
  },
  {
    "id": "tier-crystal-ball-standard",
    "name": "Crystal Ball (Standard)",
    "price": "42,000 gp",
    "weight": "7 lb",
    "kind": "wondrous",
    "src": "core",
    "text": "Crystal ball. See Crystal Ball for full rules.",
    "parentId": "crystal-ball"
  },
  {
    "id": "tier-crystal-ball-see-invisibility",
    "name": "Crystal Ball (See invisibility)",
    "price": "50,000 gp",
    "weight": "7 lb",
    "kind": "wondrous",
    "src": "core",
    "text": "Crystal ball with see invisibility. See Crystal Ball for full rules.",
    "parentId": "crystal-ball"
  },
  {
    "id": "tier-crystal-ball-detect-thoughts",
    "name": "Crystal Ball (Detect thoughts)",
    "price": "51,000 gp",
    "weight": "7 lb",
    "kind": "wondrous",
    "src": "core",
    "text": "Crystal ball with detect thoughts (Will DC 13 negates). See Crystal Ball for full rules.",
    "parentId": "crystal-ball"
  },
  {
    "id": "tier-crystal-ball-telepathy",
    "name": "Crystal Ball (Telepathy)",
    "price": "70,000 gp",
    "weight": "7 lb",
    "kind": "wondrous",
    "src": "core",
    "text": "Crystal ball with telepathy. See Crystal Ball for full rules.",
    "parentId": "crystal-ball"
  },
  {
    "id": "tier-crystal-ball-true-seeing",
    "name": "Crystal Ball (True seeing)",
    "price": "80,000 gp",
    "weight": "7 lb",
    "kind": "wondrous",
    "src": "core",
    "text": "Crystal ball with true seeing. See Crystal Ball for full rules.",
    "parentId": "crystal-ball"
  },
  {
    "id": "tier-ioun-stones-clear-spindle",
    "name": "Ioun Stones (Clear Spindle)",
    "price": "4,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "Sustains creature without food or water. See Ioun Stones for full rules.",
    "parentId": "ioun-stones"
  },
  {
    "id": "tier-ioun-stones-dusty-rose-prism",
    "name": "Ioun Stones (Dusty rose Prism)",
    "price": "5,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "+1 insight bonus to AC. See Ioun Stones for full rules.",
    "parentId": "ioun-stones"
  },
  {
    "id": "tier-ioun-stones-deep-red-sphere",
    "name": "Ioun Stones (Deep red Sphere)",
    "price": "8,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "+2 enhancement bonus to Dexterity. See Ioun Stones for full rules.",
    "parentId": "ioun-stones"
  },
  {
    "id": "tier-ioun-stones-incandescent-blue-sphere",
    "name": "Ioun Stones (Incandescent blue Sphere)",
    "price": "8,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "+2 enhancement bonus to Wisdom. See Ioun Stones for full rules.",
    "parentId": "ioun-stones"
  },
  {
    "id": "tier-ioun-stones-pale-blue-rhomboid",
    "name": "Ioun Stones (Pale blue Rhomboid)",
    "price": "8,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "+2 enhancement bonus to Strength. See Ioun Stones for full rules.",
    "parentId": "ioun-stones"
  },
  {
    "id": "tier-ioun-stones-pink-rhomboid",
    "name": "Ioun Stones (Pink Rhomboid)",
    "price": "8,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "+2 enhancement bonus to Constitution. See Ioun Stones for full rules.",
    "parentId": "ioun-stones"
  },
  {
    "id": "tier-ioun-stones-pink-and-green-sphere",
    "name": "Ioun Stones (Pink and green Sphere)",
    "price": "8,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "+2 enhancement bonus to Charisma. See Ioun Stones for full rules.",
    "parentId": "ioun-stones"
  },
  {
    "id": "tier-ioun-stones-scarlet-and-blue-sphere",
    "name": "Ioun Stones (Scarlet and blue Sphere)",
    "price": "8,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "+2 enhancement bonus to Intelligence. See Ioun Stones for full rules.",
    "parentId": "ioun-stones"
  },
  {
    "id": "tier-ioun-stones-dark-blue-rhomboid",
    "name": "Ioun Stones (Dark blue Rhomboid)",
    "price": "10,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "Alertness (as the feat). See Ioun Stones for full rules.",
    "parentId": "ioun-stones"
  },
  {
    "id": "tier-ioun-stones-vibrant-purple-prism",
    "name": "Ioun Stones (Vibrant purple Prism)",
    "price": "36,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "Stores three levels of spells, as a ring of spell storing. See Ioun Stones for full rules.",
    "parentId": "ioun-stones"
  },
  {
    "id": "tier-ioun-stones-iridescent-spindle",
    "name": "Ioun Stones (Iridescent Spindle)",
    "price": "18,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "Sustains creature without air. See Ioun Stones for full rules.",
    "parentId": "ioun-stones"
  },
  {
    "id": "tier-ioun-stones-pale-lavender-ellipsoid",
    "name": "Ioun Stones (Pale lavender Ellipsoid)",
    "price": "20,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "Absorbs spells of 4th level or lower (20 spell levels total). See Ioun Stones for full rules.",
    "parentId": "ioun-stones"
  },
  {
    "id": "tier-ioun-stones-pearly-white-spindle",
    "name": "Ioun Stones (Pearly white Spindle)",
    "price": "20,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "Regenerate 1 point of damage per hour. See Ioun Stones for full rules.",
    "parentId": "ioun-stones"
  },
  {
    "id": "tier-ioun-stones-pale-green-prism",
    "name": "Ioun Stones (Pale green Prism)",
    "price": "30,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "+1 competence bonus on attack rolls, saves, skill checks, and ability checks. See Ioun Stones for full rules.",
    "parentId": "ioun-stones"
  },
  {
    "id": "tier-ioun-stones-orange-prism",
    "name": "Ioun Stones (Orange Prism)",
    "price": "30,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "+1 caster level. See Ioun Stones for full rules.",
    "parentId": "ioun-stones"
  },
  {
    "id": "tier-ioun-stones-lavender-and-green-ellipsoid",
    "name": "Ioun Stones (Lavender and green Ellipsoid)",
    "price": "40,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "Absorbs spells of 8th level or lower (50 spell levels total). See Ioun Stones for full rules.",
    "parentId": "ioun-stones"
  },
  {
    "id": "tier-necklace-of-fireballs-type-i",
    "name": "Necklace of Fireballs (Type I)",
    "price": "1,650 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "Fireballs — 1 × 5d6, 2 × 3d6. See Necklace of Fireballs for full rules.",
    "parentId": "necklace-of-fireballs"
  },
  {
    "id": "tier-necklace-of-fireballs-type-ii",
    "name": "Necklace of Fireballs (Type II)",
    "price": "2,700 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "Fireballs — 1 × 6d6, 2 × 4d6, 2 × 2d6. See Necklace of Fireballs for full rules.",
    "parentId": "necklace-of-fireballs"
  },
  {
    "id": "tier-necklace-of-fireballs-type-iii",
    "name": "Necklace of Fireballs (Type III)",
    "price": "4,350 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "Fireballs — 1 × 7d6, 2 × 5d6, 4 × 3d6. See Necklace of Fireballs for full rules.",
    "parentId": "necklace-of-fireballs"
  },
  {
    "id": "tier-necklace-of-fireballs-type-iv",
    "name": "Necklace of Fireballs (Type IV)",
    "price": "5,400 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "Fireballs — 1 × 8d6, 2 × 6d6, 2 × 4d6, 4 × 2d6. See Necklace of Fireballs for full rules.",
    "parentId": "necklace-of-fireballs"
  },
  {
    "id": "tier-necklace-of-fireballs-type-v",
    "name": "Necklace of Fireballs (Type V)",
    "price": "5,850 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "Fireballs — 1 × 9d6, 2 × 7d6, 2 × 5d6, 2 × 3d6. See Necklace of Fireballs for full rules.",
    "parentId": "necklace-of-fireballs"
  },
  {
    "id": "tier-necklace-of-fireballs-type-vi",
    "name": "Necklace of Fireballs (Type VI)",
    "price": "8,100 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "Fireballs — 1 × 10d6, 2 × 8d6, 2 × 6d6, 4 × 4d6. See Necklace of Fireballs for full rules.",
    "parentId": "necklace-of-fireballs"
  },
  {
    "id": "tier-necklace-of-fireballs-type-vii",
    "name": "Necklace of Fireballs (Type VII)",
    "price": "8,700 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "core",
    "text": "Fireballs — 1 × 10d6, 2 × 9d6, 2 × 7d6, 2 × 5d6, 2 × 3d6. See Necklace of Fireballs for full rules.",
    "parentId": "necklace-of-fireballs"
  },
  {
    "id": "tier-cognizance-crystal-1-power-points",
    "name": "Cognizance Crystal (1 power points)",
    "price": "1,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Stores up to 1 power points. See Cognizance Crystal for full rules.",
    "parentId": "cognizance-crystal"
  },
  {
    "id": "tier-cognizance-crystal-3-power-points",
    "name": "Cognizance Crystal (3 power points)",
    "price": "4,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Stores up to 3 power points. See Cognizance Crystal for full rules.",
    "parentId": "cognizance-crystal"
  },
  {
    "id": "tier-cognizance-crystal-5-power-points",
    "name": "Cognizance Crystal (5 power points)",
    "price": "9,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Stores up to 5 power points. See Cognizance Crystal for full rules.",
    "parentId": "cognizance-crystal"
  },
  {
    "id": "tier-cognizance-crystal-7-power-points",
    "name": "Cognizance Crystal (7 power points)",
    "price": "16,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Stores up to 7 power points. See Cognizance Crystal for full rules.",
    "parentId": "cognizance-crystal"
  },
  {
    "id": "tier-cognizance-crystal-9-power-points",
    "name": "Cognizance Crystal (9 power points)",
    "price": "25,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Stores up to 9 power points. See Cognizance Crystal for full rules.",
    "parentId": "cognizance-crystal"
  },
  {
    "id": "tier-cognizance-crystal-11-power-points",
    "name": "Cognizance Crystal (11 power points)",
    "price": "36,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Stores up to 11 power points. See Cognizance Crystal for full rules.",
    "parentId": "cognizance-crystal"
  },
  {
    "id": "tier-cognizance-crystal-13-power-points",
    "name": "Cognizance Crystal (13 power points)",
    "price": "49,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Stores up to 13 power points. See Cognizance Crystal for full rules.",
    "parentId": "cognizance-crystal"
  },
  {
    "id": "tier-cognizance-crystal-15-power-points",
    "name": "Cognizance Crystal (15 power points)",
    "price": "64,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Stores up to 15 power points. See Cognizance Crystal for full rules.",
    "parentId": "cognizance-crystal"
  },
  {
    "id": "tier-cognizance-crystal-17-power-points",
    "name": "Cognizance Crystal (17 power points)",
    "price": "81,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Stores up to 17 power points. See Cognizance Crystal for full rules.",
    "parentId": "cognizance-crystal"
  },
  {
    "id": "tier-dorje-1st-level",
    "name": "Dorje (1st level)",
    "price": "750 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 1st level power. Adjust for manifester level and XP costs. See Dorje for full rules.",
    "parentId": "dorje"
  },
  {
    "id": "tier-dorje-2nd-level",
    "name": "Dorje (2nd level)",
    "price": "4,500 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 2nd level power. Adjust for manifester level and XP costs. See Dorje for full rules.",
    "parentId": "dorje"
  },
  {
    "id": "tier-dorje-3rd-level",
    "name": "Dorje (3rd level)",
    "price": "11,250 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 3rd level power. Adjust for manifester level and XP costs. See Dorje for full rules.",
    "parentId": "dorje"
  },
  {
    "id": "tier-dorje-4th-level",
    "name": "Dorje (4th level)",
    "price": "21,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 4th level power. Adjust for manifester level and XP costs. See Dorje for full rules.",
    "parentId": "dorje"
  },
  {
    "id": "tier-dorje-5th-level",
    "name": "Dorje (5th level)",
    "price": "33,750 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 5th level power. Adjust for manifester level and XP costs. See Dorje for full rules.",
    "parentId": "dorje"
  },
  {
    "id": "tier-dorje-6th-level",
    "name": "Dorje (6th level)",
    "price": "49,500 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 6th level power. Adjust for manifester level and XP costs. See Dorje for full rules.",
    "parentId": "dorje"
  },
  {
    "id": "tier-dorje-7th-level",
    "name": "Dorje (7th level)",
    "price": "68,250 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 7th level power. Adjust for manifester level and XP costs. See Dorje for full rules.",
    "parentId": "dorje"
  },
  {
    "id": "tier-dorje-8th-level",
    "name": "Dorje (8th level)",
    "price": "90,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 8th level power. Adjust for manifester level and XP costs. See Dorje for full rules.",
    "parentId": "dorje"
  },
  {
    "id": "tier-dorje-9th-level",
    "name": "Dorje (9th level)",
    "price": "114,750 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 9th level power. Adjust for manifester level and XP costs. See Dorje for full rules.",
    "parentId": "dorje"
  },
  {
    "id": "tier-psionic-tattoo-1st-level",
    "name": "Psionic Tattoo (1st level)",
    "price": "50 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 1st level power. Adjust for manifester level and XP costs. See Psionic Tattoo for full rules.",
    "parentId": "psionic-tattoo"
  },
  {
    "id": "tier-psionic-tattoo-2nd-level",
    "name": "Psionic Tattoo (2nd level)",
    "price": "300 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 2nd level power. Adjust for manifester level and XP costs. See Psionic Tattoo for full rules.",
    "parentId": "psionic-tattoo"
  },
  {
    "id": "tier-psionic-tattoo-3rd-level",
    "name": "Psionic Tattoo (3rd level)",
    "price": "750 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 3rd level power. Adjust for manifester level and XP costs. See Psionic Tattoo for full rules.",
    "parentId": "psionic-tattoo"
  },
  {
    "id": "tier-power-stone-1st-level",
    "name": "Power Stone (1st level)",
    "price": "25 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 1st level power. Adjust for manifester level and XP costs. See Power Stone for full rules.",
    "parentId": "power-stone"
  },
  {
    "id": "tier-power-stone-2nd-level",
    "name": "Power Stone (2nd level)",
    "price": "150 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 2nd level power. Adjust for manifester level and XP costs. See Power Stone for full rules.",
    "parentId": "power-stone"
  },
  {
    "id": "tier-power-stone-3rd-level",
    "name": "Power Stone (3rd level)",
    "price": "375 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 3rd level power. Adjust for manifester level and XP costs. See Power Stone for full rules.",
    "parentId": "power-stone"
  },
  {
    "id": "tier-power-stone-4th-level",
    "name": "Power Stone (4th level)",
    "price": "700 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 4th level power. Adjust for manifester level and XP costs. See Power Stone for full rules.",
    "parentId": "power-stone"
  },
  {
    "id": "tier-power-stone-5th-level",
    "name": "Power Stone (5th level)",
    "price": "1,125 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 5th level power. Adjust for manifester level and XP costs. See Power Stone for full rules.",
    "parentId": "power-stone"
  },
  {
    "id": "tier-power-stone-6th-level",
    "name": "Power Stone (6th level)",
    "price": "1,650 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 6th level power. Adjust for manifester level and XP costs. See Power Stone for full rules.",
    "parentId": "power-stone"
  },
  {
    "id": "tier-power-stone-7th-level",
    "name": "Power Stone (7th level)",
    "price": "2,275 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 7th level power. Adjust for manifester level and XP costs. See Power Stone for full rules.",
    "parentId": "power-stone"
  },
  {
    "id": "tier-power-stone-8th-level",
    "name": "Power Stone (8th level)",
    "price": "3,000 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 8th level power. Adjust for manifester level and XP costs. See Power Stone for full rules.",
    "parentId": "power-stone"
  },
  {
    "id": "tier-power-stone-9th-level",
    "name": "Power Stone (9th level)",
    "price": "3,825 gp",
    "weight": "",
    "kind": "wondrous",
    "src": "psionic",
    "text": "Base price for a 9th level power. Adjust for manifester level and XP costs. See Power Stone for full rules.",
    "parentId": "power-stone"
  },
  {
    "id": "tier-figurines-of-wondrous-power-figurine-of-wondrous-power-bronze-griffon-",
    "parentId": "figurines-of-wondrous-power",
    "kind": "wondrous",
    "src": "core",
    "name": "Figurine of Wondrous Power (Bronze Griffon)",
    "price": "10,000 gp",
    "text": "Bronze Griffon: When animated, a bronze griffon acts in all ways like a normal griffon under the command of its possessor. The item can be used twice per week for up to 6 hours per use. When 6 hours have passed or when the command word is spoken, the bronze griffon once again becomes a tiny statuette.",
    "weight": "—"
  },
  {
    "id": "tier-figurines-of-wondrous-power-figurine-of-wondrous-power-ebony-fly-",
    "parentId": "figurines-of-wondrous-power",
    "kind": "wondrous",
    "src": "core",
    "name": "Figurine of Wondrous Power (Ebony Fly)",
    "price": "10,000 gp",
    "text": "Ebony Fly: When animated, an ebony fly is the size of a pony and has all the statistics of a hippogriff but can make no attacks. The item can be used three times per week for up to 12 hours per use. When 12 hours have passed or when the command word is spoken, the ebony fly again becomes a tiny statuette.",
    "weight": "—"
  },
  {
    "id": "tier-figurines-of-wondrous-power-figurine-of-wondrous-power-golden-lions-",
    "parentId": "figurines-of-wondrous-power",
    "kind": "wondrous",
    "src": "core",
    "name": "Figurine of Wondrous Power (Golden Lions)",
    "price": "16,500 gp",
    "text": "Golden Lions: These figurines come in pairs. They become normal adult male lions. If slain in combat, the lions cannot be brought back from statuette form for one full week. Otherwise, they can be used once per day for up to 1 hour. They enlarge and shrink upon speaking the command word.",
    "weight": "—"
  },
  {
    "id": "tier-figurines-of-wondrous-power-figurine-of-wondrous-power-ivory-goats-",
    "parentId": "figurines-of-wondrous-power",
    "kind": "wondrous",
    "src": "core",
    "name": "Figurine of Wondrous Power (Ivory Goats)",
    "price": "21,000 gp",
    "text": "Ivory Goats: These figurines come in threes. Each goat of this trio looks slightly different from the others, and each has a different function:\nThe Goat of Traveling: This statuette provides a speedy and enduring mount equal to that of a heavy horse in every way except appearance. The goat can travel for a maximum of one day each week—continuously or in any combination of periods totaling 24 hours. At this point, or when the command word is uttered, it returns to its statuette form for not less than one day before it can again be used.\nThe Goat of Travail: This statuette becomes an enormous creature, larger than a bull, with the statistics of a nightmare except for the addition of a pair of wicked horns of exceptional size (damage 1d8+4 for each horn). If it is charging to attack, it may only use its horns (but add 6 points of damage to each successful attack in that round). It can be called to life just once per month for up to 12 hours at a time.\nThe Goat of Terror: When called upon with the proper command word, this statuette becomes a destrier-like mount, with the statistics of a light warhorse. However, its rider can employ the goat’s horns as weapons (one horn as a +3 heavy lance, the other as a +5 longsword). When ridden in an attack against an opponent, the goat of terror radiates fear as the spell in a 30-foot radius (Will DC 16 partial). It can be used once every two weeks for up to 3 hours per use.",
    "weight": "—"
  },
  {
    "id": "tier-figurines-of-wondrous-power-figurine-of-wondrous-power-marble-elephant-",
    "parentId": "figurines-of-wondrous-power",
    "kind": "wondrous",
    "src": "core",
    "name": "Figurine of Wondrous Power (Marble Elephant)",
    "price": "17,000 gp",
    "text": "Marble Elephant: This is the largest of the figurines, the statuette being about the size of a human hand. Upon utterance of the command word, a marble elephant grows to the size and specifications of a true elephant. The animal created from the statuette is fully obedient to the figurine’s owner, serving as a beast of burden, a mount, or a combatant. The statuette can be used four times per month for up to 24 hours at a time.",
    "weight": "—"
  },
  {
    "id": "tier-figurines-of-wondrous-power-figurine-of-wondrous-power-obsidian-steed-",
    "parentId": "figurines-of-wondrous-power",
    "kind": "wondrous",
    "src": "core",
    "name": "Figurine of Wondrous Power (Obsidian Steed)",
    "price": "28,500 gp",
    "text": "Obsidian Steed: This figurine appears to be a small, shapeless lump of black stone. Only careful inspection reveals that it vaguely resembles some form of quadruped. On command, the near-formless piece of obsidian becomes a fantastic mount. Treat it as a heavy warhorse with the following additional powers usable once per round at will: overland flight, plane shift, and ethereal jaunt. The steed allows itself to be ridden, but if the rider is of good alignment, the steed is 10% likely per use to carry him to the lower planes and then return to its statuette form. The statuette can be used once per week for one continuous period of up to 24 hours. Note that when an obsidian steed becomes ethereal or plane shifts, its rider and his gear follow suit. Thus, the user can travel to other planes via this means.",
    "weight": "—"
  },
  {
    "id": "tier-figurines-of-wondrous-power-figurine-of-wondrous-power-onyx-dog-",
    "parentId": "figurines-of-wondrous-power",
    "kind": "wondrous",
    "src": "core",
    "name": "Figurine of Wondrous Power (Onyx Dog)",
    "price": "15,500 gp",
    "text": "Onyx Dog: When commanded, this statuette changes into a creature with the same properties as a riding dog except that it is endowed with an Intelligence of 8, can communicate in Common, and has exceptional olfactory and visual abilities. (It has the scent ability and adds +4 to its Spot and Search checks.) It has 60-foot darkvision, and it can see invisibility. An onyx dog can be used once per week for up to 6 hours. It obeys only its owner.",
    "weight": "—"
  },
  {
    "id": "tier-figurines-of-wondrous-power-figurine-of-wondrous-power-serpentine-owl-",
    "parentId": "figurines-of-wondrous-power",
    "kind": "wondrous",
    "src": "core",
    "name": "Figurine of Wondrous Power (Serpentine Owl)",
    "price": "9,100 gp",
    "text": "Serpentine Owl: This figurine becomes either a normal-sized horned owl or a giant owl according to the command word used. The transformation can take place once per day, with a maximum duration of 8 continuous hours. However, after three transformations into giant owl form, the statuette loses all its magical properties. The owl communicates with its owner by telepathic means, informing her of all it sees and hears. (Remember the limitations of its Intelligence.)",
    "weight": "—"
  },
  {
    "id": "tier-figurines-of-wondrous-power-figurine-of-wondrous-power-silver-raven-",
    "parentId": "figurines-of-wondrous-power",
    "kind": "wondrous",
    "src": "core",
    "name": "Figurine of Wondrous Power (Silver Raven)",
    "price": "3,800 gp",
    "text": "Silver Raven: This silver figurine turns into a raven on command (but it retains its metallic consistency, which gives it hardness 10). Another command sends it off into the air, bearing a message just like a creature affected by an animal messenger spell. If not commanded to carry a message, the raven obeys the commands of its owner, although it has no special powers or telepathic abilities. It can maintain its nonfigurine status for only 24 hours per week, but the duration need not be continuous.",
    "weight": "—"
  },
  {
    "id": "tier-golem-manual-clay-golem-manual",
    "parentId": "golem-manual",
    "kind": "wondrous",
    "src": "core",
    "name": "Clay Golem Manual",
    "price": "12,000 gp",
    "text": "Clay Golem Manual: The book contains animate objects, bless, commune, and resurrection. The reader may treat her caster level as two levels higher than normal for the purpose of crafting a clay golem. The book supplies 1,540 XP for the creation of a clay golem.",
    "weight": "5 lb."
  },
  {
    "id": "tier-golem-manual-flesh-golem-manual",
    "parentId": "golem-manual",
    "kind": "wondrous",
    "src": "core",
    "name": "Flesh Golem Manual",
    "price": "8,000 gp",
    "text": "Flesh Golem Manual: The book contains animate dead, bull’s strength, geas/quest, and limited wish. The reader may treat her caster level as one level higher than normal for the purpose of crafting a flesh golem. The book supplies 780 XP for the creation of a flesh golem.",
    "weight": "5 lb."
  },
  {
    "id": "tier-golem-manual-iron-golem-manual",
    "parentId": "golem-manual",
    "kind": "wondrous",
    "src": "core",
    "name": "Iron Golem Manual",
    "price": "35,000 gp",
    "text": "Iron Golem Manual: The book contains cloudkill, geas/quest, limited wish, and polymorph any object. The reader may treat her caster level as four levels higher than normal for the purpose of crafting a iron golem. The book supplies 5,600 XP for the creation of a iron golem.",
    "weight": "5 lb."
  },
  {
    "id": "tier-golem-manual-stone-golem-manual",
    "parentId": "golem-manual",
    "kind": "wondrous",
    "src": "core",
    "name": "Stone Golem Manual",
    "price": "22,000 gp",
    "text": "Stone Golem Manual: The book contains geas/quest, limited wish, polymorph any object, and slow. The reader may treat her caster level as three levels higher than normal for the purpose of crafting a stone golem. The book supplies 3,400 XP for the creation of a stone golem.",
    "weight": "5 lb."
  },
  {
    "id": "tier-golem-manual-stone-golem-manual-greater",
    "parentId": "golem-manual",
    "kind": "wondrous",
    "src": "core",
    "name": "Stone Golem Manual, Greater",
    "price": "44,000 gp",
    "text": "Stone Golem Manual, Greater: The book contains geas/quest, limited wish, polymorph any object, and slow. The reader may treat her caster level as three levels higher than normal for the purpose of crafting a stone golem. The book supplies 7,640 XP for the creation of a greater stone golem.",
    "weight": "5 lb."
  },
  {
    "id": "tier-bag-of-tricks-bag-of-tricks-gray-",
    "parentId": "bag-of-tricks",
    "kind": "wondrous",
    "src": "core",
    "name": "Bag of Tricks (Gray)",
    "price": "900 gp",
    "text": "Use the gray animal table in Bag of Tricks.",
    "weight": "—"
  },
  {
    "id": "tier-bag-of-tricks-bag-of-tricks-rust-",
    "parentId": "bag-of-tricks",
    "kind": "wondrous",
    "src": "core",
    "name": "Bag of Tricks (Rust)",
    "price": "3,000 gp",
    "text": "Use the rust animal table in Bag of Tricks.",
    "weight": "—"
  },
  {
    "id": "tier-bag-of-tricks-bag-of-tricks-tan-",
    "parentId": "bag-of-tricks",
    "kind": "wondrous",
    "src": "core",
    "name": "Bag of Tricks (Tan)",
    "price": "6,300 gp",
    "text": "Use the tan animal table in Bag of Tricks.",
    "weight": "—"
  },
  {
    "id": "tier-horn-of-valhalla-horn-of-valhalla-silver-",
    "parentId": "horn-of-valhalla",
    "kind": "wondrous",
    "src": "core",
    "name": "Horn of Valhalla (Silver)",
    "price": "50,000 gp",
    "text": "Summons barbarians (2d4+2, 2nd level). Prerequisite — None.",
    "weight": "2 lb."
  },
  {
    "id": "tier-horn-of-valhalla-horn-of-valhalla-brass-",
    "parentId": "horn-of-valhalla",
    "kind": "wondrous",
    "src": "core",
    "name": "Horn of Valhalla (Brass)",
    "price": "50,000 gp",
    "text": "Summons barbarians (2d4+1, 3rd level). Prerequisite — Spellcaster level 1st.",
    "weight": "2 lb."
  },
  {
    "id": "tier-horn-of-valhalla-horn-of-valhalla-bronze-",
    "parentId": "horn-of-valhalla",
    "kind": "wondrous",
    "src": "core",
    "name": "Horn of Valhalla (Bronze)",
    "price": "50,000 gp",
    "text": "Summons barbarians (2d4, 4th level). Prerequisite — Proficiency with all martial weapons or bardic music ability.",
    "weight": "2 lb."
  },
  {
    "id": "tier-horn-of-valhalla-horn-of-valhalla-iron-",
    "parentId": "horn-of-valhalla",
    "kind": "wondrous",
    "src": "core",
    "name": "Horn of Valhalla (Iron)",
    "price": "50,000 gp",
    "text": "Summons barbarians (1d4+1, 5th level). Prerequisite — Proficiency with all martial weapons or bardic music ability.",
    "weight": "2 lb."
  },
  {
    "id": "tier-third-eyes-third-eye-powerthieve",
    "parentId": "third-eyes",
    "kind": "wondrous",
    "src": "psionic",
    "name": "Third Eye Powerthieve",
    "price": "10,080 gp",
    "text": "Powerthieve: While worn, a third eye powerthieve allows the wearer to borrow one power from a psionic target within 40 feet once per day. If the target fails a DC 16 Will save, it instantly loses one power of the wearer’s choice, and the wearer instantly gains temporary knowledge of this power.\nThe wearer can manifest the borrowed power normally if she has sufficient power points to pay for its cost. The wearer retains knowledge of the power for up to 70 minutes, at which time she loses knowledge of the power and the former owner regains it, regardless of the distance between them. If the former owner is dead, the wearer still loses the borrowed power.\nModerate telepathy; ML 7th; Craft Universal Item, thieving mindlink; Price 10,080 gp.",
    "weight": "—"
  }
]) {
    if (items.some(x=>x.id===tier.parentId)) items.push(tier);
  }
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
  if (/^(?:arrows|bolts|bullets|shuriken)\b/i.test(e.name)) tags.push('Ammo');
  if (/^(?:bag of holding|portable hole|handy haversack|backpack|chest|sack)\b/i.test(e.name)) tags.push('Container');
  if (/^(?:potion|oil|scroll)\b/i.test(e.name)) tags.push('Consumable');
  const result = [...new Set(tags.filter(Boolean).map(t=>String(t).toLowerCase()))];
  tagCache.set(e,result);
  return result;
};
S.itemFilters = (selected,attr) => {
  const choices = ['all','weapon','armor','shield','gear','magic','masterwork','ranged','ammo',
    'consumable','wand','ring','dorje','power stone','psionic tattoo','container','poison','gem','art object','trade goods','mithral','adamantine','cold iron','alchemical silver','darkwood','dragonhide','manual','core','epic','psionic'];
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
