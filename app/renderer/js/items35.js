/* Item categories and tags.
   Every item gets a place in a small tree (Ammunition › Arrows, Consumables › Potions, Magic items › Rings…)
   and descriptive tags (acid, fire, magic, +1…). Tags only describe; the numbers still come from the item's
   own mods, so a tag never changes math. Items are never treated as spells: a potion, scroll or wand of a
   spell is an item that casts that spell. */
(function () {
'use strict';
const IT = (window.Items35 = {});
// Only convert explicit enhancement tokens. Spell levels and bag types are separate rules.
IT.numeric = value => String(value || '').replace(/\+\s*([IVXⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+)(?![\w])/g,(raw,roman)=>{
  const ranks=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI','XVII','XVIII','XIX','XX'];
  const rank=ranks.indexOf(roman.normalize('NFKC'));
  return rank<0?raw:'+'+(rank+1);
});
// Extradimensional containers (SRD): bag of holding I–IV 250/500/1,000/1,500 lb; handy haversack 20 + 20 + 80 = 120 lb;
// portable hole effectively unlimited.
IT.holdingCap = (name) => { const n = String(name || ''); return /portable hole/i.test(n) ? 9999 : /haversack/i.test(n) ? 120 : /type iv/i.test(n) ? 1500 : /type iii/i.test(n) ? 1000 : /type ii/i.test(n) ? 500 : 250; };
const lc = (s) => String(s || '').toLowerCase().replace(/[’‘`]/g, "'");

// [category, sub-category, test on the name (and SRD kind)]
const TREE = [
  ['Ammunition', 'Arrows', /\barrows?\b/], ['Ammunition', 'Bolts', /\bbolts?\b(?! of)/], ['Ammunition', 'Sling bullets', /\b(sling )?bullets?\b|\bsling stones?\b/], ['Ammunition', 'Darts and shuriken', /\b(darts?|shuriken)\b/], ['Ammunition', 'Other ammunition', /\bammo|ammunition|\bquiver\b/],
  ['Consumables', 'Potions', /\bpotions?\b|\belixirs?\b|\boils? of\b|\bphilters?\b/], ['Consumables', 'Scrolls', /\bscrolls?\b/], ['Consumables', 'Alchemical items', /\balchemist'?s? fire|\bacid flask|\bflask of acid|holy water|tanglefoot|thunderstone|smokestick|sunrod|antitoxin|tindertwig/],
  ['Consumables', 'Food and drink', /\brations?\b|\bwine\b|\bale\b|\bfood\b|\bwaterskin\b/],
  ['Charged items', 'Wands', /\bwands?\b/], ['Charged items', 'Staffs', /\bstaff of\b|\bstaves\b/], ['Charged items', 'Rods', /\brod of\b|\brods?\b(?! and)/],
  ['Magic items', 'Rings', /\brings?\b/], ['Magic items', 'Amulets and necklaces', /\bamulets?\b|\bnecklaces?\b|\bperiapts?\b|\bmedallions?\b|\bpendants?\b|\bscarabs?\b/],
  ['Magic items', 'Cloaks and capes', /\bcloaks?\b|\bcapes?\b|\bmantles?\b|\brobes?\b/], ['Magic items', 'Belts', /\bbelts?\b|\bgirdles?\b/], ['Magic items', 'Boots', /\bboots\b|\bslippers\b|\bshoes\b/],
  ['Magic items', 'Gloves and bracers', /\bgloves?\b|\bgauntlets? of\b|\bbracers?\b|\bbracelets?\b/], ['Magic items', 'Headwear', /\bhelms?\b|\bhats?\b|\bcircleting?s?\b|\bcrowns?\b|\bheadbands?\b|\bgoggles\b|\blenses\b|\bmask\b/],
  ['Magic items', 'Artifacts', /\bartifacts?\b/], ['Magic items', 'Wondrous items', /\bbag of\b|\bhorn of\b|\bdeck of\b|\bfigurines?\b|\bstone of\b|\bioun\b|\bcarpet\b|\bbroom\b|\bmirror\b|\bhandy haversack\b|\bportable hole\b/],
  ['Armor', 'Shields', /\bshields?\b|\bbuckler\b/], ['Armor', 'Heavy armor', /\bfull plate\b|\bhalf-plate\b|\bsplint mail\b|\bbanded mail\b/], ['Armor', 'Medium armor', /\bchainmail\b|\bbreastplate\b|\bscale mail\b|\bhide armor\b/], ['Armor', 'Light armor', /\bpadded\b|\bleather armor\b|\bstudded leather\b|\bchain shirt\b/], ['Armor', 'Armor', /\barmou?r\b|\bmail\b|\bplate\b/],
  ['Weapons', 'Bows and crossbows', /\b(long|short)?bows?\b|\bcrossbows?\b|\bslings?\b/], ['Weapons', 'Swords and blades', /swords?\b|blades?\b|\bkatana\b|scimitars?\b|\brapiers?\b|daggers?\b|\bkukri\b|\bfalchion\b|\bsickle\b|\bkama\b/],
  ['Weapons', 'Axes', /\baxes?\b|\bhandaxe\b|\bwaraxe\b/], ['Weapons', 'Hammers, maces and clubs', /\bhammers?\b|\bmaces?\b|\bclubs?\b|\bflails?\b|\bmorningstars?\b|\bnunchaku\b/],
  ['Weapons', 'Spears, staffs and polearms', /\bspears?\b|\blances?\b|\bglaives?\b|\bhalberds?\b|\bguisarmes?\b|\branseurs?\b|\bpikes?\b|\btridents?\b|\bjavelins?\b|\bquarterstaff\b|\bstaff\b|\bbo staff\b|\bstaves?\b/],
  ['Weapons', 'Other weapons', /\bwhips?\b|\bnets?\b|\bbolas\b|\bsiangham\b|\bgauntlets?\b|\bspiked chain\b|\bweapon\b/],
  ['Tools and kits', 'Tools and kits', /\bkits?\b|\btools?\b|\bthieves'? tools\b|\blockpicks?\b|\binstruments?\b|\blute\b|\bflute\b|\bspell ?book\b|\bholy symbol\b|\bcomponent pouch\b/],
  ['Containers', 'Containers', /\bbackpack\b|\bsacks?\b|\bpouch(es)?\b|\bchests?\b|\bbarrels?\b|\bcase\b|\bquiver\b/],
];
IT.CATEGORIES = ['Weapons', 'Ammunition', 'Armor', 'Consumables', 'Charged items', 'Magic items', 'Tools and kits', 'Containers', 'Gear'];
const TAGS = [['acid', /\bacid(ic)?\b|\bcorrosive\b/], ['fire', /\bfire\b|\bflam(e|ing)\b|\bburning\b|\binferno\b/], ['cold', /\bcold\b(?! iron)|\bfrost\b|\bice\b|\bicy\b/], ['electricity', /\belectric(ity)?\b|\bshock(ing)?\b|\blightning\b|\bthunder\b/],
  ['sonic', /\bsonic\b|\bthundering\b/], ['force', /\bforce\b/], ['holy', /\bholy\b|\bgood\b(?=.*\b(weapon|arrow|bolt)\b)/], ['unholy', /\bunholy\b/], ['poison', /\bpoison(ed|ous)?\b|\bvenom\b/],
  ['healing', /\bheal(ing)?\b|\bcure\b|\brestoration\b/], ['slaying', /\bslaying\b|\bbane\b/], ['returning', /\breturning\b/], ['silvered', /\bsilver(ed)?\b/], ['cold iron', /\bcold iron\b/], ['adamantine', /\badamantine\b/], ['mithral', /\bmithral\b/],
  ['cursed', /\bcursed\b/], ['intelligent', /\bintelligent\b|\bego\b/], ['epic', /\bepic\b/], ['divine', /\bdivine\b|\bartifact\b/]];

// a spell named in "potion/scroll/wand/staff of X": the item casts X
IT.castsOf = (name) => {
  const m = /\b(potion|scroll|wand|oil|elixir|staff|rod)s?\s+of\s+(.+?)(?:\s*\((?:cl|caster level)\s*(\d+)\))?\s*$/i.exec(String(name || '').replace(/\s*[×x]\s*\d+\s*$/i, ''));
  if (!m || /^(the|a)\b/i.test(m[2])) return null;
  const spell = m[2].replace(/\s*\(.*\)\s*$/, '').trim(); let entry = null;
  try { if (window.SRD && window.SRD.ready('spells')) { const r = window.SRD.find('spells', spell); if (r && r.entry && window.SRD.norm(r.entry.name) === window.SRD.norm(spell)) entry = r.entry; } } catch (e) { /* no SRD yet */ }
  // staffs and rods hold several powers with their own names: only link them when the SRD knows the spell
  if (!entry && /staff|rod/i.test(m[1])) return null;
  return { spell: entry ? entry.name : spell, spellId: entry ? entry.id : '', cl: m[3] ? +m[3] : null, via: m[1].toLowerCase() };
};

// SRD table weights are in pounds and may include fractions and footnote markers.
IT.weightOf = (raw) => {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 ? raw : 0;
  const t = String(raw || '').trim(), m = /^(?:(\d+)\s*[- ]\s*)?(\d+)\/(\d+)/.exec(t);
  if (m) return +m[3] ? +(m[1] || 0) + +m[2] / +m[3] : 0;
  const n = /^\+?(\d+(?:\.\d+)?)/.exec(t); return n ? +n[1] : 0;
};
IT.srdItem = (type, e) => {
  const it = {name:e.name,qty:1,weight:IT.weightOf(e.weight),srdId:e.id,srdType:type,value:e.cost || e.price || '',srdKind:e.kind || e.cat || e.group || ''};
  it.weightUnknown=!/^\+?\d/.test(String(e.weight??'').trim());
  if(window.SRD?.itemTags) it.catalogTags=window.SRD.itemTags(type,e);
  if (e.masterwork) { it.masterwork=true; it.enh=e.enh; }
  if (e.manual || e.referenceOnly) {
    it.approvedAutomation=true;
    it.mods=[];
    it.desc=[e.text, e.stats, e.sourceBook || e.sourceCode, e.reference, 'Manual item. Check the source before applying effects.'].filter(Boolean).join(' · ');
    if (e.ammo) it.ammo=true;
    return it;
  }
  if (e.catalog && !e.manual) it.desc=e.text||'';
  if (e.material) { it.desc=e.text; if(e.dmgMisc)it.dmgMisc=e.dmgMisc; }
  if (e.parentId || type==='goods' || e.kind==='extra') it.desc=e.text||'';
  if(type !== 'weapons') return it;
  const pack = /\((\d+)\)/.exec(e.name), ammunition = /^(arrows|bolts|bullets)\b/i.test(e.name) && !!pack;
  if(pack && /^shuriken/i.test(e.name)){it.qty=+pack[1];it.weight/=it.qty;it.value+=' / '+it.qty;}
  if(ammunition){it.ammo=true;it.qty=+pack[1];it.weight/=it.qty;it.value += ' / '+it.qty;return it;}
  const hand=e.hand || '', range=/^\d+/.test(String(e.range || '')), projectile=/bow|crossbow|sling|blowgun/i.test(e.name);
  it.weapon={base:e.baseName || e.name,dmg:e.dmgM || e.dmg || '1d6',crit:e.crit || '×2',type:e.type || '',light:hand==='light',twoHanded:hand==='two' || (hand==='ranged' && /bow/i.test(e.name) && !/hand crossbow|crossbow, hand/i.test(e.name)),ranged:hand==='ranged',range:range?e.range:'',thrown:range&&!projectile,monk:/kama|nunchaku|quarterstaff|sai|shuriken|siangham/i.test(e.name),double:/two-bladed|dire flail|gnome hooked|orc double|urgrosh/i.test(e.name)};
  if(e.id==='campaign-blackthorn-whistle-dagger'){it.masterwork=true;it.dmgMisc=-1;it.note='Silvered masterwork dagger (standard silver damage penalty). Signals: attack, pursue, hold, retreat, circle, defend, flank, found target.';}
  return it;
};
IT.classify = (it) => {
  const name = lc(it.name), kind = lc((it.srdKind || '') + ' ' + (it.kindHint || '')), text = name + ' ' + lc(it.desc).slice(0, 300);
  let path = null;
  if (kind.startsWith('dorje ')) path=['Charged items','Dorjes'];
  else if (/^(power stone|psionic tattoo) /.test(kind)) path=['Consumables','Psionic'];
  else if (it.ammo) path = ['Ammunition', (TREE.find((t) => t[0] === 'Ammunition' && t[2].test(name)) || [0, 'Other ammunition'])[1]];
  else if (it.container) path = ['Containers', 'Containers'];
  else if (it.armor) path = ['Armor', it.armor.kind === 'shield' ? 'Shields' : it.armor.kind === 'heavy' ? 'Heavy armor' : it.armor.kind === 'medium' ? 'Medium armor' : 'Light armor'];
  else if (/\bartifact\b/.test(kind)) path = ['Magic items', 'Artifacts'];
  // potions, scrolls and wands win over the weapon tests ("scroll of acid arrow" is a scroll)
  if (!path) { const c = IT.castsOf(it.name); if (c) path = c.via === 'scroll' ? ['Consumables', 'Scrolls'] : c.via === 'wand' ? ['Charged items', 'Wands'] : c.via === 'staff' ? ['Charged items', 'Staffs'] : c.via === 'rod' ? ['Charged items', 'Rods'] : ['Consumables', 'Potions']; }
  if (!path && /^staff of\b/.test(name)) path = ['Charged items', 'Staffs'];
  if (!path && /^rod of\b/.test(name)) path = ['Charged items', 'Rods'];
  if (!path && /\b(arrows?|bolts?|bullets?|darts?|shuriken)\b/.test(name) && !/\bof\s+\w+ing\b/.test(name)) path = ['Ammunition', (TREE.find((t) => t[0] === 'Ammunition' && t[2].test(name)) || [0, 'Other ammunition'])[1]];
  if (!path && it.weapon) path = ['Weapons', (TREE.find((t) => t[0] === 'Weapons' && t[2].test(lc(it.weapon.base) + ' ' + name)) || [0, 'Other weapons'])[1]];
  if (!path) { const hit = TREE.find((t) => t[2].test(name)); if (hit) path = [hit[0], hit[1]]; }
  if (!path && /wondrous|ring|rod|staff/.test(kind)) path = ['Magic items', /ring/.test(kind) ? 'Rings' : 'Wondrous items'];
  if (!path) path = ['Gear', 'Gear'];
  const tags = [...(Array.isArray(it.customTags)?it.customTags:[]),...(it.catalogTags || [])];
  if(it.junk)tags.unshift('wares');
  if(it.saleLocked)tags.unshift('protected');
  if(it.favorite)tags.unshift('favorite');
  for(const id of it.enchantments||[])if(!tags.includes(id))tags.push(id);
  for (const [t, re] of TAGS) if (re.test(text) && !tags.includes(t)) tags.push(t);
  const plus = /(?:^|\s)\+(\d+)\b/.exec(it.name || ''); const mundane = ['goods','weapons','armor'].includes(it.srdType) || (!!it.srdId && window.SRD && ['goods','weapons','armor'].some(t=>window.SRD.get(t,it.srdId)));
  if (plus || it.enh || it.srdType === 'magicItems' || (it.srdId && window.SRD && window.SRD.get('magicItems',it.srdId)) || (!mundane && (/\bmagic(al)?\b|\benchanted\b/.test(text) || /^(Magic items|Charged items)$/.test(path[0]) || tags.includes('divine') || tags.includes('epic') || ['Potions', 'Scrolls'].includes(path[1])))) tags.unshift('magic');
  if (plus) tags.push('+' + plus[1]); else if (it.enh) tags.push('+' + it.enh);
  return { path, tags: tags.filter((t, i) => tags.indexOf(t) === i) };
};
// what to call it in a list: "Ammunition › Arrows"
IT.label = (it) => { const c = IT.classify(it); return c.path[0] === c.path[1] ? c.path[0] : c.path[0] + ' › ' + c.path[1]; };

// for importers: does this "ability" read like a thing you carry rather than something you do?
IT.looksLikeItem = (name, desc) => {
  const n = lc(name).replace(/\s*\(.*?\)\s*/g, ' ').trim(), d = lc(desc);
  if (!n) return false;
  if (IT.castsOf(name)) return true; // potion / scroll / wand of a spell
  if (/\b(arrows?|bolts?|sling bullets?|darts|shuriken|javelins)\b/.test(n) && !/\b(volley|shot|rain|storm|strike|barrage|technique|style|form|stance)\b/.test(n)) return /\b\d+\b|×|\bx\d|\bquiver\b|\bammunition\b|\bammo\b/.test(lc(name) + ' ' + d) || !/\b(spell|cast|ability|feat|power)\b/.test(d);
  if (/^(ring|amulet|cloak|boots|gloves|bracers|belt|headband|periapt|necklace|bag|rope|backpack|potion|scroll|wand|staff|rod) of\b/.test(n)) return true;
  if (/\b(lb\.?|gp|pounds?)\b/.test(d) && /\b(weight|price|cost|market)\b/.test(d)) return true;
  return false;
};
})();
