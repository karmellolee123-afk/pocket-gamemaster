/* The Body tab: gear slots around a figure (my own drawing, laid out like a paper sheet's worn-items page),
   hover an area to see its small parts (fingers, toes, eyes, organs…) and click one to injure, lose, heal or
   replace it. Injuries stack on a part and carry editable 3.5-style penalties. Beside it, the inventory:
   a game-style grid or a list, bags with weight limits, coins, a board to lay things out on, item cards with
   compare, and using consumables and charged items. */
(function () {
'use strict';
const E = window.Engine, UI = window.UI, D = window.D35;
const esc = UI.esc, icon = UI.icon, glyph = UI.glyph;
const B = (window.Body35 = {});
const num = E.num;
const m = (t, v, bt, o) => Object.assign({ t, v: String(v), bt: bt || 'untyped', op: 'add' }, o || {});
const sk = (n) => 'sk_' + E.slug(n);

/* ---------- the body: areas and their parts. Each part names the part it hangs from, so losing one takes everything below it. ---------- */
const P = (id, name, kind, parent) => ({ id, name, kind, parent: parent || null });
const ARM = (s, two) => { const n = two ? '2' : '', side = s === '-r' ? 'right' : 'left', id = (k) => k + n + s, nm = (x) => (two ? 'Lower ' + x.toLowerCase() : x) + ' (' + side + ')';
  return [P(id('shoulder'), nm('Shoulder'), 'arm'), P(id('upperarm'), nm('Upper arm'), 'arm', id('shoulder')), P(id('elbow'), nm('Elbow'), 'arm', id('upperarm')), P(id('forearm'), nm('Forearm'), 'arm', id('elbow')), P(id('wrist'), nm('Wrist'), 'arm', id('forearm')), P(id('hand'), nm('Hand'), 'hand', id('wrist')),
    P(id('thumb'), nm('Thumb'), 'finger', id('hand')), P(id('index'), nm('Index finger'), 'finger', id('hand')), P(id('middle'), nm('Middle finger'), 'finger', id('hand')), P(id('ring'), nm('Ring finger'), 'finger', id('hand')), P(id('pinky'), nm('Little finger'), 'finger', id('hand'))]; };
const LEG = (s) => { const side = s === '-r' ? 'right' : 'left', id = (k) => k + s, nm = (x) => x + ' (' + side + ')';
  return [P(id('hip'), nm('Hip'), 'leg'), P(id('thigh'), nm('Thigh'), 'leg', id('hip')), P(id('knee'), nm('Knee'), 'leg', id('thigh')), P(id('shin'), nm('Shin'), 'leg', id('knee')), P(id('ankle'), nm('Ankle'), 'leg', id('shin')), P(id('foot'), nm('Foot'), 'foot', id('ankle')),
    P(id('bigtoe'), nm('Big toe'), 'toe', id('foot')), P(id('toe2'), nm('2nd toe'), 'toe', id('foot')), P(id('toe3'), nm('3rd toe'), 'toe', id('foot')), P(id('toe4'), nm('4th toe'), 'toe', id('foot')), P(id('toe5'), nm('Little toe'), 'toe', id('foot'))]; };
const REGIONS = [
  { id: 'head', name: 'Head', parts: [P('skull', 'Skull', 'skull', 'neck'), P('eye-r', 'Eye (right)', 'eye', 'skull'), P('eye-l', 'Eye (left)', 'eye', 'skull'), P('ear-r', 'Ear (right)', 'ear', 'skull'), P('ear-l', 'Ear (left)', 'ear', 'skull'), P('nose', 'Nose', 'nose', 'skull'), P('jaw', 'Jaw', 'jaw', 'skull'), P('tongue', 'Tongue', 'tongue', 'jaw'), P('neck', 'Neck', 'neck')] },
  { id: 'torso', name: 'Torso', parts: [P('chest', 'Chest', 'torso'), P('heart', 'Heart', 'organ'), P('lung-r', 'Lung (right)', 'organ'), P('lung-l', 'Lung (left)', 'organ'), P('ribs', 'Ribs', 'ribs'), P('stomach', 'Stomach', 'organ'), P('liver', 'Liver', 'organ'), P('spine', 'Spine', 'spine'), P('groin', 'Groin', 'torso')] },
  { id: 'arm-r', name: 'Right arm', parts: ARM('-r'), sub: 'hand-r' },
  { id: 'arm-l', name: 'Left arm', parts: ARM('-l'), sub: 'hand-l' },
  { id: 'leg-r', name: 'Right leg', parts: LEG('-r'), sub: 'foot-r' },
  { id: 'leg-l', name: 'Left leg', parts: LEG('-l'), sub: 'foot-l' },
  { id: 'tail', name: 'Tail', extra: 'tail', parts: [P('tail-base', 'Tail (base)', 'tail'), P('tail-mid', 'Tail (middle)', 'tail', 'tail-base'), P('tail-tip', 'Tail (tip)', 'tail', 'tail-mid')] },
  { id: 'wings', name: 'Wings', extra: 'wings', parts: [P('wing-r', 'Wing (right)', 'wing'), P('wing-l', 'Wing (left)', 'wing')] },
  { id: 'horns', name: 'Horns', extra: 'horns', parts: [P('horn-r', 'Horn (right)', 'horn', 'skull'), P('horn-l', 'Horn (left)', 'horn', 'skull')] },
  { id: 'antennae', name: 'Antennae', extra: 'antennae', parts: [P('antenna-r', 'Antenna (right)', 'antenna', 'skull'), P('antenna-l', 'Antenna (left)', 'antenna', 'skull')] },
  { id: 'arm2-r', name: 'Lower right arm', extra: 'arms2', parts: ARM('-r', true), sub: 'hand2-r' },
  { id: 'arm2-l', name: 'Lower left arm', extra: 'arms2', parts: ARM('-l', true), sub: 'hand2-l' },
];
const PART = Object.fromEntries(REGIONS.flatMap((r) => r.parts.map((p) => [p.id, Object.assign({ region: r.id }, p)])));
B.REGIONS = REGIONS; B.PART = PART;
const EXTRAS = [['tail', 'Tail'], ['wings', 'Wings'], ['horns', 'Horns'], ['ears', 'Pointed ears'], ['antennae', 'Antennae'], ['arms2', 'Extra arms']];
B.EXTRAS = EXTRAS;
const curD = () => (window.App && window.App.ch && window.App.ch.d35) || null;
const customOf = (d) => ((d && d.body && d.body.custom) || []).map((c) => Object.assign({ kind: 'custom' }, c));
// a part by id: the built-in ones, then parts added for this character's race
const PT = (pid, d) => PART[pid] || customOf(d || curD()).find((x) => x.id === pid) || null;
B.part = PT;


/* ---------- injuries: D&D-style types with editable 3.5-style penalties ---------- */
const armPen = (v) => [m('hit:*', v, 'untyped', { note: 'attacks with that arm' })];
const legPen = (v) => [m(sk('Balance'), v), m(sk('Jump'), v), m(sk('Tumble'), v)];
const INJ = [
  { id: 'bruised', name: 'Bruised', fx: () => [] },
  { id: 'cut', name: 'Cut', fx: () => [] },
  { id: 'deep', name: 'Deep wound', fx: (k) => (/arm|hand|finger/.test(k) ? armPen(-1) : /leg|foot|toe/.test(k) ? legPen(-2) : /organ|torso|ribs/.test(k) ? [m('fort', -1), m(sk('Concentration'), -2)] : []) },
  { id: 'burned', name: 'Burned', fx: (k) => (/hand|finger|arm/.test(k) ? [m('#skill-dex', -2, 'untyped', { note: 'using that hand' })] : /eye/.test(k) ? [m(sk('Spot'), -2), m(sk('Search'), -2)] : [m(sk('Concentration'), -1)]) },
  { id: 'frostbite', name: 'Frostbitten', fx: (k) => (/hand|finger|foot|toe/.test(k) ? [m('#skill-dex', -2, 'untyped', { note: 'using that part' })] : [m('#skill-dex', -1)]) },
  { id: 'sprained', name: 'Sprained', fx: (k) => (/arm|hand|finger/.test(k) ? armPen(-2) : /leg|foot|toe/.test(k) ? legPen(-2).concat([m('speed', -5)]) : []) },
  { id: 'dislocated', name: 'Dislocated', fx: (k) => (/arm|hand|finger/.test(k) ? armPen(-4) : /leg|foot/.test(k) ? legPen(-4).concat([m('speed', 0.5, 'untyped', { op: 'mul' })]) : []) },
  { id: 'broken', name: 'Broken', fx: (k) => (/finger/.test(k) ? armPen(-1).concat([m(sk('Sleight of Hand'), -2), m(sk('Open Lock'), -2)]) : /arm|hand/.test(k) ? armPen(-4).concat([m(sk('Climb'), -4), m(sk('Swim'), -4)]) : /leg|foot/.test(k) ? legPen(-4).concat([m('speed', 0.5, 'untyped', { op: 'mul' })]) : /toe/.test(k) ? legPen(-1) : /ribs|spine|torso/.test(k) ? [m('fort', -2), m(sk('Concentration'), -4), m('#skill-str', -2)] : /skull|jaw/.test(k) ? [m('will', -2), m('#skill-int', -2)] : /nose/.test(k) ? [m(sk('Survival'), -2)] : /wing/.test(k) ? [m('fly', 0, 'untyped', { op: 'set', note: 'can’t fly' })] : /tail/.test(k) ? [m(sk('Balance'), -2), m(sk('Climb'), -2)] : []) },
  { id: 'pierced', name: 'Pierced', fx: (k) => (/organ/.test(k) ? [m('con', -2), m('fort', -2)] : /eye/.test(k) ? [m(sk('Spot'), -4), m(sk('Search'), -4), m('hit:#ranged', -2)] : armPen(-1)) },
  { id: 'infected', name: 'Infected', fx: () => [m('fort', -2), m('con', -1)] },
  { id: 'poisoned', name: 'Poisoned', fx: () => [m('con', -2)] },
  { id: 'paralyzed', name: 'Paralyzed (this part)', fx: (k) => (/arm|hand/.test(k) ? armPen(-8).concat([m(sk('Climb'), -8)]) : /leg|foot/.test(k) ? [m('speed', 0.5, 'untyped', { op: 'mul' })].concat(legPen(-8)) : []) },
  { id: 'scarred', name: 'Scarred', fx: () => [] },
  { id: 'lost', name: 'Lost / severed', fx: (k, part) => LOST(k, part) },
];
function LOST(k, part) {
  if (k === 'finger') return armPen(-1).concat([m(sk('Sleight of Hand'), -2), m(sk('Open Lock'), -2), m(sk('Disable Device'), -2)]);
  if (k === 'hand') return armPen(-4).concat([m(sk('Climb'), -4), m(sk('Swim'), -2), m(sk('Sleight of Hand'), -8)]);
  if (k === 'arm') return armPen(-4).concat([m(sk('Climb'), -8), m(sk('Swim'), -4), m('grapple', -4)]);
  if (k === 'foot') return legPen(-4).concat([m('speed', -10)]);
  if (k === 'leg') return legPen(-8).concat([m('speed', 0.5, 'untyped', { op: 'mul', note: 'with a crutch' })]);
  if (k === 'toe') return [m(sk('Balance'), -1), m(sk('Tumble'), -1)];
  if (k === 'eye') return [m(sk('Spot'), -4), m(sk('Search'), -4), m('hit:#ranged', -2, 'untyped', { note: 'no depth perception' })];
  if (k === 'ear') return [m(sk('Listen'), -4)];
  if (k === 'nose') return [m(sk('Survival'), -2, 'untyped', { note: 'tracking by scent' }), m(sk('Diplomacy'), -1)];
  if (k === 'tongue') return [m(sk('Bluff'), -4), m(sk('Diplomacy'), -4)];
  if (k === 'tail') return [m(sk('Balance'), -2), m(sk('Climb'), -2)];
  if (k === 'wing') return [m('fly', 0, 'untyped', { op: 'set', note: 'can’t fly' })];
  if (k === 'horn' || k === 'antenna' || k === 'custom') return [];
  return [m('fort', -2)];
}
B.INJ = INJ;
const injName = (t) => (INJ.find((x) => x.id === t) || { name: t }).name;
const penText = (mods) => (mods || []).map((x) => E.modText(window.App.ch, x)).join(', ');
// "Lost" also counts for the smaller parts on it: a lost hand loses its fingers
// everything that hangs from a part (an elbow takes the forearm, wrist, hand and fingers)
const childrenOf = (pid, d) => { d = d || curD(); const all = Object.values(PART).concat(customOf(d)), out = []; const walk = (id) => { for (const p of all) if (p.parent === id && !out.includes(p.id)) { out.push(p.id); walk(p.id); } }; walk(pid); return out; };
B.childrenOf = childrenOf;
const partState = (d, pid) => (d.body.parts || []).find((x) => x.id === pid) || null;
// campaign rule (Settings): losing a part also takes everything below it
const chainOn = () => !(window.App && window.App.settings && window.App.settings.bodyChain === false);
const GONE = (st) => st && (st.status === 'lost' || st.status === 'regrowing');
const isLost = (d, pid) => { const st = partState(d, pid); if (st && st.status === 'lost') return 'lost'; if (st && st.status === 'regrowing') return 'regrowing'; if (st && st.status === 'replaced') return 'replaced';
  if (!chainOn()) return null;
  let p = PT(pid, d), guard = 0; while (p && p.parent && guard++ < 30) { if (GONE(partState(d, p.parent))) return 'lost-parent'; p = PT(p.parent, d); } return null; };
B.isLost = isLost;
const RACE_EXTRAS = [['tail', /\btail|vanara|kobold|lizardfolk|tiefling|catfolk|ratfolk|dragonborn|half-dragon|kitsune|naga/], ['wings', /\bwing|avariel|raptoran|half-celestial|half-fiend|gargoyle|aasimar.*wing/], ['horns', /\bhorn|minotaur|tiefling|satyr|half-fiend/],
  ['ears', /\belf\b|\belves\b|elven|half-elf|drow|eladrin|wild elf|wood elf|gray elf|sun elf/], ['antennae', /antenna|thri-kreen|formian/], ['arms2', /four arms|four-armed|thri-kreen|girallon|marilith|multi-armed/]];
const extrasOf = (d) => { const ex = new Set(d.body.extra || []); const race = d.race || {}; const txt = ((race.name || '') + ' ' + (race.traits || []).join(' ') + ' ' + (race.parts || []).join(' ')).toLowerCase();
  for (const [k, re] of RACE_EXTRAS) if (re.test(txt)) ex.add(k);
  for (const t of d.templates || []) { const fx = window.Templates35 ? window.Templates35.effects(t, d, 1) : null; for (const x of (fx && fx.extra) || []) ex.add(x); }
  for (const x of d.body.noExtra || []) ex.delete(x); return ex; };
B.extrasOf = extrasOf;


/* ---------- the figure: a blank body. Click an area for a close-up of its parts. ---------- */
const BFig = () => window.BodyFig35;
const injOn = (d, pid) => (d.body.injuries || []).filter((j) => !j.healed && j.part === pid);
const stateCls = (d, pid) => { const l = isLost(d, pid); if (l === 'lost') return 'lost'; if (l === 'regrowing') return 'regrow'; if (l === 'lost-parent') return 'lostp'; if (l === 'replaced') return 'repl'; const inj = injOn(d, pid); return inj.some((j) => j.type === 'paralyzed') ? 'para' : inj.length ? 'inj' : 'ok'; };
const stateText = (d, pid) => { const l = isLost(d, pid), inj = injOn(d, pid).filter((j) => !j.lostPart);
  if (l === 'lost') return 'Lost'; if (l === 'regrowing') return 'Regrowing' + (partState(d, pid).note ? ' · ' + partState(d, pid).note : ''); if (l === 'lost-parent') return 'Gone with the part above it';
  if (l === 'replaced') return 'Replaced by ' + (((d.gear.items.find((x) => x.id === partState(d, pid).by) || {}).name) || 'an item');
  return inj.length ? inj.map((j) => j.label || injName(j.type)).join(', ') : 'Fine'; };
B.stateText = stateText;
function figOpts(ch) {
  const d = ch.d35, ex = extrasOf(d), cls = {}, ghosts = [], ghostParts = [];
  for (const r of REGIONS) {
    if (r.extra && !ex.has(r.extra)) continue;
    const ids = r.parts.map((q) => q.id).concat(customOf(d).filter((c) => c.region === r.id).map((c) => c.id));
    if (ids.some((id) => injOn(d, id).length || ['lost', 'regrowing', 'replaced'].includes(isLost(d, id)))) cls[r.id] = 'hurt';
  }
  for (const st of d.body.parts || []) { if (!GONE(st) || !PART[st.id]) continue; if (/^(wing|horn|antenna|tail)-/.test(st.id)) ghostParts.push(st.id); else ghosts.push(st.id); }
  const scale = { Fine: 0.55, Diminutive: 0.62, Tiny: 0.7, Small: 0.84 }[D.sizeName(d)] || 1;
  return { fig: d.body.figure === 'slender' ? 'slender' : 'broad', extras: ex, cls, ghosts, ghostParts, scale };
}
function figure(ch) { return BFig().svg(figOpts(ch)); }
B.figure = figure;
// the parts listed in a close-up: an area (hands and feet get their own close-up) or a hand or foot
function zoomIds(d, zid) {
  const r = REGIONS.find((x) => x.id === zid);
  if (r) { const under = r.sub ? childrenOf(r.sub, d) : []; return r.parts.map((q) => q.id).filter((id) => !under.includes(id)).concat(customOf(d).filter((c) => c.region === zid && !under.includes(c.id)).map((c) => c.id)); }
  return PART[zid] ? [zid].concat(childrenOf(zid, d)) : [];
}
function zoomPanel(ch, zid) {
  const d = ch.d35, o = figOpts(ch), r = REGIONS.find((x) => x.id === zid), base = !r && PART[zid];
  const ids = zoomIds(d, zid), F = BFig(), zb = F.figOf(o.fig).zoom[zid] || [0, 0, 100, 100];
  let extraN = 0;
  o.zoom = zid; o.label = r ? r.name : base ? base.name : zid;
  o.marks = ids.map((id, i) => { let at = null; const q = PT(id, d); if (!PART[id]) { const par = q.parent && F.pos(o.fig, q.parent); extraN++; at = par ? [par[0] + zb[2] * 0.07 * extraN, par[1] - zb[3] * 0.05 * extraN] : [zb[0] + zb[2] * (0.15 + 0.12 * extraN), zb[1] + zb[3] * 0.1]; } return { id, n: i + 1, cls: stateCls(d, id), at }; });
  const backTo = base ? PART[zid].region : '';
  let h = '<div class="b-zoom"><div class="b-zhead"><button type="button" class="btn sm ghost" data-b35="zoom" data-v="' + esc(backTo) + '">‹ ' + esc(base ? REGIONS.find((x) => x.id === backTo).name : 'Whole body') + '</button><h3>' + esc(o.label) + '</h3></div>';
  h += '<div class="b-zfig">' + F.svg(o) + '</div><ol class="b-zlist">' + ids.map((id, i) => { const q = PT(id, d); return '<li class="' + stateCls(d, id) + '"><button type="button" data-b35="part" data-v="' + esc(id) + '" data-tip="b35part:' + esc(id) + '"><span class="n">' + (i + 1) + '</span><span class="t"><b>' + esc(q.name) + '</b><small>' + esc(stateText(d, id)) + '</small></span></button></li>'; }).join('') + '</ol><div class="b-zacts">';
  if (r && r.sub) h += '<button type="button" class="btn sm" data-b35="zoom" data-v="' + r.sub + '">' + (/hand/.test(r.sub) ? 'Hand and fingers' : 'Foot and toes') + ' ›</button>';
  h += '<button type="button" class="btn sm ghost" data-b35="addpart" data-v="' + esc(zid) + '">＋ Add a part here</button></div></div>';
  return h;
}
B.zoomPanel = zoomPanel;
if (UI.TT) UI.TT.b35part = (ch, V, id) => {
  if (!ch.d35) return '';
  const d = ch.d35, p = PT(id, d); if (!p) return '';
  const inj = injOn(d, id).filter((j) => !j.lostPart), par = p.parent && PT(p.parent, d), kids = childrenOf(id, d);
  let h = '<h4>' + esc(p.name) + '</h4><div class="sub">' + esc(stateText(d, id)) + '</div>';
  for (const j of inj) h += '<div class="row"><span>' + esc(j.label || injName(j.type)) + '</span><b>' + esc(penText(j.mods) || '—') + '</b></div>';
  if (par) h += '<div class="row"><span>Attached to</span><b>' + esc(par.name) + '</b></div>';
  if (kids.length) h += '<div class="row"><span>If lost, also takes</span><b>' + kids.length + ' part' + (kids.length > 1 ? 's' : '') + '</b></div>';
  return h + '<div class="sub">Click to injure, heal, lose or replace it</div>';
};

/* ---------- gear slots ---------- */
const SLOTS = [['head', 'Head'], ['face', 'Face & eyes'], ['neck', 'Neck'], ['shoulders', 'Shoulders'], ['body', 'Body (armor or robe)'], ['torso', 'Torso (shirt or vest)'], ['wrists', 'Arms & wrists'], ['hands', 'Hands'], ['ring1', 'Ring'], ['ring2', 'Ring'], ['waist', 'Waist'], ['feet', 'Feet'], ['main', 'Main hand'], ['off', 'Off hand'], ['ranged', 'Ranged']];
B.SLOTS = SLOTS;
// Stable IDs keep equipment attached through renames.
B.extraSlots = d => (Array.isArray(d.gear.extraSlots) ? d.gear.extraSlots : [])
  .filter(x=>x && /^custom-[\w-]+$/.test(x.id) && typeof x.name==='string');
B.saveSlot = (name,id) => {
  const slots=B.extraSlots(window.App.ch.d35);
  name=String(name||'').trim().replace(/\s+/g,' ');
  if (!name || name.length>60 || slots.some(x=>x.id!==id && x.name.toLowerCase()===name.toLowerCase())){
    UI.toast({text:'Choose a unique slot name between 1 and 60 characters.',kind:'warn'});
    return;
  }
  if(id && !slots.some(x=>x.id===id))return;
  const key=id || 'custom-'+E.uid('s');
  window.App.act(id?'Rename equipment slot':'Add equipment slot',(ev,ch)=>{
    ch.d35.gear.extraSlots=id ? slots.map(x=>x.id===id?{id,name}:x) : slots.concat({id:key,name});
    E.log(ch,(id?'Renamed slot to ':'Added slot ')+name,'info');
  });
  return key;
};
B.removeSlot = id => {
  const slot=B.extraSlots(window.App.ch.d35).find(x=>x.id===id);
  if(!slot)return;
  window.App.act('Remove equipment slot',(ev,ch)=>{
    const gear=ch.d35.gear;
    gear.extraSlots=gear.extraSlots.filter(x=>x.id!==id);
    for(const item of gear.items)if(item.slot===id){
      if(item.equipped){item.equipped=false;item.in=null;}
      item.slot=item.previousSlot||'';
      delete item.previousSlot;
    }
    E.log(ch,'Removed slot '+slot.name,'info');
  });
};
async function slotName(id){
  const slot=B.extraSlots(window.App.ch.d35).find(x=>x.id===id);
  const name=await UI.prompt(slot?'Rename equipment slot':'Add equipment slot',
    'For example, Tail ring, Left horn or Charm 3',slot?.name||'');
  if(name!=null)B.saveSlot(name,id);
}
function changeSlot(d,item,target){
  if(String(target).startsWith('custom-')){
    if(!B.extraSlots(d).some(x=>x.id===target))return false;
    if(!String(item.slot).startsWith('custom-'))item.previousSlot=item.slot||'';
    for(const other of d.gear.items)if(other!==item && other.slot===target && other.equipped){
      other.equipped=false;other.in=null;
    }
    item.in=null;
  }else delete item.previousSlot;
  item.slot=target;
  return true;
}

B.slotOf = (it) => {
  const s = it.slot || '';
  if (typeof s==='string' && s.startsWith('custom-')) return s;
  if (s === 'ring') { const rings = (window.App.ch.d35.gear.items || []).filter((x) => x.equipped && x.slot === 'ring'); return rings.indexOf(it) === 1 ? 'ring2' : 'ring1'; }
  if (s === 'hand' || (it.weapon && !s)) return it.weapon && it.weapon.ranged && !it.weapon.thrown ? 'ranged' : it.hand === 'off' ? 'off' : 'main';
  if (s === 'offhand' || (it.armor && it.armor.kind === 'shield')) return 'off';
  if (it.armor && it.armor.kind) return 'body';
  return s;
};
const RARITY = { common: '#c9c2b4', uncommon: '#6fbf73', rare: '#5aa2e8', 'very rare': '#a777e8', legendary: '#f0a040', artifact: '#e8c24a', homebrew: '#f0a6ff' };
function rarityOf(it) {
  if (it.rarity) return it.rarity;
  const n = it.name || '', b = Number(it.enh || it.bonus || (/[+](\d+)/.exec(n) || [])[1] || 0);
  if (/artifact|divine|of the (gods?|heavens?)/i.test(n)) return 'artifact';
  if (b >= 6 || /epic/i.test(n)) return 'legendary';
  if (b >= 4) return 'very rare'; if (b >= 2) return 'rare'; if (b >= 1 || it.srdId && /ring|amulet|cloak|boots|wand|staff|rod/i.test(n)) return 'uncommon';
  return 'common';
}
const rarityColor = (it) => RARITY[rarityOf(it)] || RARITY.common;
B.rarityOf = rarityOf; B.rarityColor = rarityColor;
const ICON_GUESS = [[/sword|blade|katana|scimitar|rapier/i, 'broadsword'], [/axe/i, 'battle-axe'], [/bow/i, 'bow-arrow'], [/crossbow/i, 'crossbow'], [/staff|bo\b|quarterstaff|ruyi/i, 'bo'], [/spear|lance|pike|trident/i, 'spear-hook'], [/dagger|knife|kama|sai/i, 'plain-dagger'], [/mace|hammer|club|flail/i, 'flanged-mace'], [/unarmed|fist/i, 'punch'],
  [/shield/i, 'checked-shield'], [/plate|mail|armor|breastplate/i, 'breastplate'], [/robe|vest|shirt|cloth/i, 'robe'], [/cloak|cape|mantle/i, 'cape'], [/ring/i, 'ring'], [/amulet|necklace|periapt|pendant|medallion/i, 'gem-pendant'], [/boots?|shoes|sandals/i, 'boots'], [/gloves?|gauntlets?/i, 'gloves'], [/belt|girdle/i, 'belt'], [/helm|hat|circlet|crown|headband/i, 'crowned-helmet'],
  [/potion|elixir|philter/i, 'potion-ball'], [/scroll/i, 'scroll-unfurled'], [/wand/i, 'magic-wand'], [/rod/i, 'wizard-staff'], [/bag|sack|pouch|backpack|haversack/i, 'swap-bag'], [/arrow|bolt|bullet/i, 'arrow-flights'], [/ration|food|bread/i, 'meal'], [/rope/i, 'rope-coil'], [/torch|lantern|lamp/i, 'torch'], [/gem|jewel|diamond|ruby/i, 'cut-diamond'], [/book|tome/i, 'book-cover'], [/key/i, 'key'], [/bedroll|blanket/i, 'sleeping-bag']];
B.iconOf = (it) => it.icon || (ICON_GUESS.find(([re]) => re.test(it.name || '')) || [0, it.weapon ? 'broadsword' : it.armor ? 'breastplate' : it.container ? 'swap-bag' : 'swap-bag'])[1];
const itemPic = (it, cls) => '<span class="it-pic ' + (cls || '') + '" style="--rc:' + rarityColor(it) + '">' + (it.img ? '<img alt="" src="' + esc(it.img) + '">' : icon(B.iconOf(it))) + (num(it.qty) > 1 ? '<i class="qty">' + num(it.qty) + '</i>' : '') + (it.charges ? '<i class="chg">' + num(it.charges.cur) + '/' + num(it.charges.max) + '</i>' : '') + '</span>';

/* ---------- the view ---------- */
// a close-up stays open only while its area exists (a turned-off tail closes it)
const zoomOk = (d, ex) => { const z = UI.state.bodyZoom; if (!z) return false; const r = REGIONS.find((x) => x.id === z) || (PART[z] && REGIONS.find((x) => x.id === PART[z].region)); if (!r || (r.extra && !ex.has(r.extra))) { UI.state.bodyZoom = null; return false; } return true; };
B.view = (ch, V) => {
  const d = ch.d35; if (!d) return '<section class="panel"><p class="empty">The Body tab is for 3.5 characters.</p></section>';
  D.ensure(d); if (!d.body.extra) d.body.extra = [];
  const eq = D.equipped(d);
  const slotBox = (id, label) => { const it = eq.find((x) => B.slotOf(x) === id); return '<button type="button" class="b-slot' + (it ? ' full' : '') + '" data-b35="slot" data-v="' + id + '" data-drop35="slot:' + id + '"' + (it ? ' data-tip="item:' + esc(it.id) + '" draggable="true" data-drag35="' + esc(it.id) + '"' : '') + '>' + (it ? itemPic(it) : '<span class="it-pic empty">' + icon(SLOT_ICON[id] || 'swap-bag') + '</span>') + '<span class="b-sl"><small>' + esc(label) + '</small><b>' + (it ? esc(it.name) : '—') + '</b></span></button>'; };
  const left = SLOTS.slice(0, 6), right = SLOTS.slice(6, 12), bottom = SLOTS.slice(12);
  const ex = extrasOf(d);
  const injuries = (d.body.injuries || []).filter((j) => !j.healed);
  const lost = (d.body.parts || []).filter((p) => p.status === 'lost' || p.status === 'replaced' || p.status === 'regrowing');
  let h = '<div class="body35"><section class="b-sheet"><div class="b-top"><h2>' + esc(ch.name) + '</h2><span>' + esc([d.race ? d.race.name : '', D.sizeName(d)].filter(Boolean).join(' · ')) + '</span><span class="grow"></span>' + (window.Loadouts35 ? window.Loadouts35.button() : '') +
    '</div><div class="b-figbar"><span class="lbl">Figure</span>' + [['broad', 'Broad'], ['slender', 'Slender']].map(([k, l]) => '<button type="button" class="chip' + ((d.body.figure || 'broad') === k ? ' on' : '') + '" data-b35="figure" data-v="' + k + '">' + l + '</button>').join('') + '<span class="lbl" style="margin-left:8px">Race parts</span>' +
    EXTRAS.map(([x, l]) => '<button type="button" class="chip' + (ex.has(x) ? ' on' : '') + '" data-b35="extra" data-v="' + x + '" aria-pressed="' + ex.has(x) + '">' + l + '</button>').join('') + '</div>';
  h += '<div class="b-grid"><div class="b-col">' + left.map(([id, l]) => slotBox(id, l)).join('') + '</div><div class="b-figwrap" data-b35="figwrap">' + (zoomOk(d, ex) ? zoomPanel(ch, UI.state.bodyZoom) : figure(ch) + '<div class="b-hint">Click an area to see its parts</div>') + '</div><div class="b-col">' + right.map(([id, l]) => slotBox(id, l)).join('') + '</div></div>';
  h += '<div class="b-bottom">' + bottom.map(([id, l]) => slotBox(id, l)).join('') + '</div>';
  const stones=eq.filter(x=>x.slot==='orbit');
  if(stones.length)h+='<div class="b-bottom">'+stones.map(it=>'<button type="button" class="b-slot full" data-b35="item" data-v="'+esc(it.id)+'">'+itemPic(it)+'<span class="b-sl"><small>Orbiting</small><b>'+esc(it.name)+'</b></span></button>').join('')+'</div>';
  h += '<div class="row"><h3>Extra slots</h3><button type="button" class="btn sm" data-b35="addslot">+ Add slot</button></div>';
  for(const slot of B.extraSlots(d)){
    h+='<div class="row" style="gap:6px;flex-wrap:wrap">'+slotBox(slot.id,slot.name)+
      '<button type="button" class="btn sm" data-b35="renameslot" data-v="'+slot.id+'">Rename</button>'+
      '<button type="button" class="btn sm" data-b35="removeslot" data-v="'+slot.id+'">Remove</button></div>';
  }
  h += '<div class="b-inj"><h3>Injuries</h3>' + (injuries.length || lost.length ? '<ul>' + lost.map((p) => '<li class="lost"><b>' + esc((PT(p.id, d) || { name: p.id }).name) + '</b> ' + (p.status === 'replaced' ? 'replaced by ' + esc(((d.gear.items.find((x) => x.id === p.by) || {}).name) || 'an item') : p.status === 'regrowing' ? 'regrowing' : 'lost') + '<button type="button" class="mini-btn" data-b35="part" data-v="' + esc(p.id) + '">…</button></li>').join('') + injuries.map((j) => '<li><b>' + esc((PART[j.part] || { name: j.part }).name) + ':</b> ' + esc(j.label || injName(j.type)) + ' <small>' + esc(penText(j.mods) || 'no penalty') + '</small><button type="button" class="mini-btn" data-b35="heal" data-v="' + esc(j.id) + '">Heal</button></li>').join('') + '</ul>' : '<p class="hint">No injuries. Click a dot on the body to add one.</p>') + '</div></section>';
  h += '<section class="b-inv">' + inventory(ch, V) + (window.Calendar32?.sheetView(ch) || '') + '</section></div>';
  return h;
};
const SLOT_ICON = { head: 'crowned-helmet', face: 'domino-mask', neck: 'gem-pendant', shoulders: 'cape', body: 'breastplate', torso: 'shirt', wrists: 'bracers', hands: 'gloves', ring1: 'ring', ring2: 'ring', waist: 'belt', feet: 'boots', main: 'broadsword', off: 'checked-shield', ranged: 'bow-arrow' };

/* ---------- inventory ---------- */
function contents(d, cid) { return (d.gear.items || []).filter((it) => (it.in || null) === cid && !it.equipped && !it.board && !it.stored && !it.dropped); }
function boxWeight(d, box) { let w = 0; const byId = Object.fromEntries(d.gear.items.map((x) => [x.id, x])); for (const it of d.gear.items) { let p = it.in ? byId[it.in] : null, g = 0; while (p && g++ < 20) { if (p === box) { w += num(it.weight) * (it.qty == null ? 1 : num(it.qty)); break; } p = p.in ? byId[p.in] : null; } } return Math.round(w * 100) / 100; }
B.boxWeight = boxWeight;
function inventory(ch, V) {
  const d = ch.d35, L = D.loadInfo(ch, V), mode = UI.state.invMode || 'grid';
  const pct = Math.min(100, (L.weight / Math.max(1, L.heavy)) * 100);
  let h = '<div class="inv-top"><h3>Inventory</h3>' + (window.UX35 ? window.UX35.sortBar() : '') + '<div class="seg"><button type="button" class="' + (mode === 'grid' ? 'on' : '') + '" data-b35="mode" data-v="grid">Grid</button><button type="button" class="' + (mode === 'list' ? 'on' : '') + '" data-b35="mode" data-v="list">List</button></div><span class="grow"></span><button type="button" class="btn sm" data-b35="add">' + glyph('plus') + ' Add item</button></div>';
  h += '<div class="load35"><div class="load-bar"><span style="flex:' + L.light + '" class="lt"></span><span style="flex:' + (L.medium - L.light) + '" class="md"></span><span style="flex:' + (L.heavy - L.medium) + '" class="hv"></span><i style="left:' + pct + '%"></i></div><div class="load-t"><span><b>' + L.weight + ' lb</b> carried · <b class="ld-' + L.cat + '">' + ({ light: 'Light load', medium: 'Medium load', heavy: 'Heavy load', over: 'Overloaded' })[L.cat] + '</b></span><span>Heavy at ' + L.heavy + ' lb</span></div></div>';
  // coins
  const cIn = d.gear.coinsIn ? d.gear.items.find((x) => x.id === d.gear.coinsIn) : null;
  h += '<div class="coins35">' + ['pp', 'gp', 'sp', 'cp'].map((c) => '<span class="coin-box"><label class="coin ' + c + '"><span>' + c + '</span><input class="in sm" type="text" inputmode="numeric" value="' + num(d.gear.coins[c]) + '" data-b35p="gear.coins.' + c + '" data-coin="' + c + '" title="Type a number, or +200 to add / −50 to spend"></label><button type="button" class="coin-pm" data-coin-add="' + c + '" title="Add ' + c + '" aria-label="Add ' + c + '">＋</button><button type="button" class="coin-pm" data-coin-spend="' + c + '" title="Spend ' + c + '" aria-label="Spend ' + c + '">−</button></span>').join('') +
    (window.UX35 ? window.UX35.coinButtons() : '') + '<label class="coin-in">in <select class="in sm" data-b35="coins-in"><option value="">your purse</option>' + d.gear.items.filter((x) => x.container).map((x) => '<option value="' + esc(x.id) + '"' + (cIn === x ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select></label><small class="hint">' + (cIn && (cIn.container || {}).extradim ? 'Weightless in ' + esc(cIn.name) : D.coinWeight(d.gear.coins) + ' lb (50 coins = 1 lb)') + '</small>' +
    (Object.values(d.gear.bankCoins || {}).some((x) => num(x)) ? '<small class="hint">Banked: ' + ['pp', 'gp', 'sp', 'cp'].filter((c) => num(d.gear.bankCoins[c])).map((c) => num(d.gear.bankCoins[c]).toLocaleString() + ' ' + c).join(', ') + '</small>' : '') + '</div>';
  h += '<div class="rpg-inv-search"><label for="rpgInventorySearch">Find an item</label><input type="search" class="in" id="rpgInventorySearch" placeholder="Search inventory by name or tag" value="' + esc(UI.state.invQuery || '') + '"><small id="rpgInventoryCount" aria-live="polite"></small></div>';
  const IT = window.Items35, catF = UI.state.invCat || '';
  if (IT) { const counts = {}; for (const it of d.gear.items) { const c = IT.classify(it).path[0]; counts[c] = (counts[c] || 0) + 1; }
    h += '<div class="inv-cats"><button type="button" class="chip' + (!catF ? ' on' : '') + '" data-b35="invcat" data-v="">All</button>' + IT.CATEGORIES.filter((c) => counts[c]).map((c) => '<button type="button" class="chip' + (catF === c ? ' on' : '') + '" data-b35="invcat" data-v="' + esc(c) + '">' + esc(c) + ' <small>' + counts[c] + '</small></button>').join('') + '</div>'; }
  const shown = (list) => { const l = catF && IT ? list.filter((it) => it.container || IT.classify(it).path[0] === catF) : list; return window.UX35 ? window.UX35.sortItems(l) : l; };
  const tagLine = (it) => { if (!IT) return ''; const c = IT.classify(it); return '<small class="it-kind">' + esc(IT.label(it)) + (c.tags.length ? ' · ' + esc(c.tags.slice(0, 4).join(', ')) : '') + '</small>'; };
  const section = (title, cid, list0, opts = {}) => {
    const list = shown(list0);
    const box = cid && cid !== 'board' && cid !== 'dropped' ? d.gear.items.find((x) => x.id === cid) : null;
    const cap = box && box.container ? num(box.container.cap) : 0, used = box ? boxWeight(d, box) : 0;
    let s = '<div class="inv-sec' + (opts.cls ? ' ' + opts.cls : '') + '" data-drop35="' + (cid || 'root') + '"><div class="inv-h">' + (box ? itemPic(box, 'sm') : icon(opts.icon || 'knapsack')) + '<b>' + esc(title) + '</b>' + (box && box.container ? '<small>' + used + (cap ? ' / ' + cap : '') + ' lb' + (box.container.extradim ? ' · weightless inside' : '') + '</small>' + (cap ? '<span class="capbar"><i style="width:' + Math.min(100, (used / cap) * 100) + '%"></i></span>' : '') : opts.sub ? '<small>' + esc(opts.sub) + '</small>' : '') + '</div>';
    if (mode === 'grid') s += '<div class="inv-grid">' + list.map((it) => '<button type="button" class="inv-tile' + (B.canEquip(it) ? ' can-equip' : '') + (it.junk ? ' junk' : '') + '" data-rpg-itemname="' + esc(it.name) + '" data-item-tags="' + esc(window.Items35.classify(it).tags.join(' ')) + '" draggable="true" data-drag35="' + esc(it.id) + '" data-tip="item:' + esc(it.id) + '" data-b35="item" data-v="' + esc(it.id) + '">' + itemPic(it) + '</button>').join('') + (list.length ? '' : '<span class="inv-empty">' + (opts.empty || 'Drag items here') + '</span>') + '</div>';
    else s += '<ul class="inv-list">' + list.map((it) => '<li data-rpg-itemname="' + esc(it.name) + '" data-item-tags="' + esc(window.Items35.classify(it).tags.join(' ')) + '" draggable="true" data-drag35="' + esc(it.id) + '" data-tip="item:' + esc(it.id) + '" data-b35="item" data-v="' + esc(it.id) + '">' + itemPic(it, 'sm') + '<span class="nm" style="color:' + rarityColor(it) + '">' + esc(it.name) + tagLine(it) + '</span><span>' + (num(it.qty) > 1 ? '×' + num(it.qty) : '') + '</span><span>' + (Math.round(num(it.weight) * (it.qty == null ? 1 : num(it.qty)) * 100) / 100) + ' lb</span></li>').join('') + (list.length ? '' : '<li class="inv-empty">' + (opts.empty || 'Drag items here') + '</li>') + '</ul>';
    return s + '</div>';
  };
  h += section('On you', null, contents(d, null), { icon: 'knapsack', sub: 'Carried loose or in your hands' });
  for (const box of d.gear.items.filter((x) => x.container && !x.stored && !x.dropped)) h += section(box.name, box.id, contents(d, box.id));
  h += section('Laid out on the board', 'board', d.gear.items.filter((x) => x.board && !x.equipped), { icon: 'table', cls: 'board', sub: 'Still counts as carried', empty: 'Drag things here to lay them out' });
  const chest = d.gear.items.filter((x) => x.stored && !x.dropped && !x.equipped);
  const gone = d.gear.items.filter((x) => x.dropped && !x.equipped);
  h += section('Camp chest', 'chest', chest, { icon: 'chest', cls: 'gone', sub: 'Left at camp: doesn’t count toward your load', empty: 'Right-click an item → Put in the camp chest' });
  h += section('Dropped', 'dropped', gone, { icon: 'drop', cls: 'gone', sub: 'Not carried (doesn’t count)', empty: 'Right-click an item → Drop it' });
  return h;
}

/* ---------- item card (hover) with compare ---------- */
const statLines = (it) => {
  const out = [];
  if (it.weapon) { const w = it.weapon; out.push(['Damage', (w.dmg || '') + (it.enh ? ' +' + it.enh : '') + (it.dmgMisc ? ' (+' + it.dmgMisc + ' sheet)' : '')], ['Critical', w.crit || '×2']); if (w.range) out.push(['Range', w.range]); if (w.type) out.push(['Type', w.type]); }
  if (it.armor) { const a = it.armor; out.push([a.kind === 'shield' ? 'Shield bonus' : 'Armor bonus', '+' + (num(a.bonus) + num(it.enh))], ['Max Dex', a.maxDex === '' || a.maxDex == null ? '—' : a.maxDex], ['Armor check', String(a.acp || 0)], ['Spell failure', a.asf || '—']); }
  const mods = it.approvedAutomation ? (it.mods||[]) : it.mods && it.mods.length ? it.mods : (window.FX35.itemMods(it.name, it.bonus) || []);
  for (const x of mods) out.push([(x.bt && x.bt !== 'untyped' ? x.bt + ' ' : '') + 'bonus', E.modText(window.App.ch, x)]);
  return out;
};
if (UI.TT) UI.TT.item = (ch, V, id) => {
  const d = ch.d35; if (!d) return '';
  const it = d.gear.items.find((x) => x.id === id); if (!it) return '';
  const r = rarityOf(it);
  let h = '<div class="itcard" style="--rc:' + rarityColor(it) + '"><h4>' + esc(it.name) + '</h4><div class="sub">' + esc([r.charAt(0).toUpperCase() + r.slice(1), B.slotOf(it) ? (SLOTS.find((s) => s[0] === B.slotOf(it)) || [0, ''])[1] : '', it.homebrew || (!it.srdId && (it.desc || '').length) ? 'Homebrew' : ''].filter(Boolean).join(' · ')) + '</div>';
  const IT = window.Items35, cl = IT ? IT.classify(it) : null, casts = it.casts || (IT ? IT.castsOf(it.name) : null);
  if (cl) h += '<div class="row"><span>Kind</span><b>' + esc(IT.label(it)) + '</b></div>' + (cl.tags.length ? '<div class="it-tags">' + cl.tags.map((t) => '<span class="tag">' + esc(t) + '</span>').join('') + '</div>' : '');
  if (casts) h += '<div class="row"><span>Casts</span><b>' + esc(casts.spell) + (casts.cl ? ' (CL ' + casts.cl + ')' : '') + '</b></div>';
  for (const [k, v] of statLines(it)) h += '<div class="row"><span>' + esc(k) + '</span><b>' + esc(v) + '</b></div>';
  h += '<div class="row"><span>Weight</span><b>' + num(it.weight) + ' lb' + (num(it.qty) > 1 ? ' each' : '') + '</b></div>' + (it.value ? '<div class="row"><span>Value</span><b>' + esc(it.value) + '</b></div>' : '') + (it.charges ? '<div class="row"><span>Charges</span><b>' + num(it.charges.cur) + ' / ' + num(it.charges.max) + '</b></div>' : '');
  if (it.desc) h += '<p>' + esc(String(it.desc).slice(0, 420)) + (String(it.desc).length > 420 ? '…' : '') + '</p>';
  const srd = it.srdId && window.SRD.ready('magicItems') ? window.SRD.get('magicItems', it.srdId) : null;
  if (srd && srd.text && !it.desc?.includes(srd.text)) h += '<div class="sub">Item rules</div><p class="srdtxt">' + esc(String(srd.text).slice(0, 300)) + '…</p>';
  // compare with what's in the same slot
  const slot = B.slotOf(it);
  const cur = !it.equipped && slot && slot!=='orbit' ? D.equipped(d).find((x) => x !== it && B.slotOf(x) === slot) : null;
  if (cur) {
    const a = Object.fromEntries(statLines(it)), b = Object.fromEntries(statLines(cur));
    const keys = [...new Set(Object.keys(a).concat(Object.keys(b)))];
    h += '<div class="cmp"><div class="sub">Compared with ' + esc(cur.name) + '</div>' + keys.map((k) => { const x = a[k] ?? '—', y = b[k] ?? '—'; const nx = parseFloat(String(x).replace(/[^\d.-]/g, '')), ny = parseFloat(String(y).replace(/[^\d.-]/g, '')); const cls = isNaN(nx) || isNaN(ny) || nx === ny ? '' : (k === 'Armor check' ? nx > ny : nx > ny) ? 'up' : 'down'; return '<div class="row ' + cls + '"><span>' + esc(k) + '</span><b>' + esc(x) + ' <small>vs ' + esc(y) + '</small></b></div>'; }).join('') + '</div>';
  }
  return h + '<div class="sub">' + (it.use || it.charges ? 'Click to use · ' : '') + 'Right-click for more</div></div>';
};

/* ---------- actions ---------- */
const edit = (fn) => window.App.edit(() => { fn(window.App.ch.d35, window.App.ch); });
const findItem = (id) => window.App.ch.d35.gear.items.find((x) => x.id === id);
B.equip = (id, slotId) => edit((d) => {
  const it = d.gear.items.find((x) => x.id === id); if (!it) return;
  if (slotId) {
    const map = { main: 'hand', off: it.armor && it.armor.kind === 'shield' ? 'offhand' : 'hand', ranged: 'hand', ring1: 'ring', ring2: 'ring' };
    if(!changeSlot(d,it,map[slotId] || slotId))return;
    if (slotId === 'off' && it.weapon) it.hand = 'off'; if (slotId === 'main') it.hand = 'main';
    for (const o of D.equipped(d)) if (slotId!=='orbit' && o !== it && B.slotOf(o) === slotId) { o.equipped = false; o.in = null; }
  }
  it.equipped = true; it.board = false; it.stored = false; it.dropped = false;
});
// one place that knows where an item goes, used by the menu, double-click and the quick Equip button
B.equipSlotFor = (it) => {
  if(it.slot==='ring'&&!it.equipped&&D.equipped(App.ch.d35).filter(x=>x.slot==='ring').length===1)return 'ring2';
  const slot = B.slotOf(it) || (it.weapon ? 'main' : ''); return slot || (it.armor ? (it.armor.kind === 'shield' ? 'off' : 'body') : ''); };
B.canEquip = (it) => !!(it && !it.container && (B.slotOf(it) || it.weapon || it.armor));
B.toggleEquip = (id) => { const it = findItem(id); if (!it) return; if (it.equipped) B.unequip(id); else if (B.canEquip(it)) { B.equip(id, B.equipSlotFor(it)); UI.toast && UI.toast({ text: 'Equipped ' + it.name, kind: 'gold' }); } };
document.addEventListener('dblclick', (e) => { const t = e.target.closest && e.target.closest('[data-b35="item"]'); if (!t || !window.App || !window.App.ch || !window.App.ch.d35) return; const it = findItem(t.dataset.v); if (it && (it.equipped || B.canEquip(it))) { e.preventDefault(); UI.closePop && UI.closePop(); B.toggleEquip(it.id); } });
B.unequip = (id) => edit((d) => { const it = d.gear.items.find((x) => x.id === id); if (it) { it.equipped = false; it.in = null; } });
B.move = (id, target) => {
  const d = window.App.ch.d35, it = d.gear.items.find((x) => x.id === id); if (!it) return;
  if (target && target.startsWith('slot:')) return B.equip(id, target.slice(5));
  if (target !== 'root' && target !== 'board' && target !== 'dropped') {
    const box = d.gear.items.find((x) => x.id === target); if (!box || box === it) return;
    let p = box, g = 0; while (p && g++ < 20) { if (p.in === it.id) { UI.toast({ text: 'A bag can’t go inside itself', kind: 'warn' }); return; } p = p.in ? d.gear.items.find((x) => x.id === p.in) : null; }
    const cap = box.container ? num(box.container.cap) : 0, add = num(it.weight) * (it.qty == null ? 1 : num(it.qty)) + (it.container ? boxWeight(d, it) : 0);
    if (cap && boxWeight(d, box) + add > cap) { UI.toast({ text: box.name + ' is full', sub: 'It holds ' + cap + ' lb and has ' + boxWeight(d, box) + ' lb in it.', kind: 'warn', icon: 'swap-bag' }); return; }
  }
  edit((dd) => { const x = dd.gear.items.find((y) => y.id === id); x.equipped = false; x.board = target === 'board'; x.dropped = target === 'dropped'; x.stored = false; x.in = ['root', 'board', 'dropped'].includes(target) ? null : target; });
};
B.useItem = (id) => {
  const ch = window.App.ch, it = findItem(id); if (!it) return;
  const u = it.use || {};
  if (it.charges && num(it.charges.cur) <= 0) { UI.toast({ text: it.name + ' has no charges left', kind: 'bad', sub: 'Recharge it from its menu if it recharges.' }); return; }
  window.App.act('Use ' + it.name, (ev) => {
    let text = 'Used ' + it.name;
    if (u.heal) { const r = window.Dice.expr(u.heal); const hp = E.healthPool(ch); if (hp) { const V = E.compute(ch); hp.cur = Math.min(V.pools[hp.id].max, num(hp.cur) + r.total); ev.push({ type: 'float', pool: hp.id, text: '+' + r.total, kind: 'heal' }); } text += ': healed ' + r.total + ' (' + u.heal + ')'; }
    if (u.buff && window.FX35.BUFFS[u.buff]) { const b = window.FX35.BUFFS[u.buff]; const f = E.blankFeature({ id: 'itbuff_' + it.id, name: it.name, icon: B.iconOf(it), kind: 'buff', mode: 'toggle', mods: b.mods.map((x) => Object.assign({}, x)), dur: b.dur }); f.origin = { type: 'item-buff', item: it.id }; ch.features = ch.features.filter((x) => x.id !== f.id); ch.features.push(f); E.activate(ch, f.id, ev, { free: true }); }
    if (u.text) text += ': ' + u.text;
    if (it.charges) it.charges.cur = num(it.charges.cur) - 1;
    else if (u.consume !== false) { it.qty = Math.max(0, num(it.qty == null ? 1 : it.qty) - 1); if (it.qty <= 0) ch.d35.gear.items = ch.d35.gear.items.filter((x) => x !== it); }
    E.log(ch, text, 'info'); ev.push({ type: 'toast', text, kind: 'use', icon: B.iconOf(it), sub: it.charges ? num(it.charges.cur) + ' charges left' : it.qty > 0 ? it.qty + ' left' : 'That was the last one' });
  });
};
// ammunition counts down when a ranged weapon attacks
B.spendAmmo = (ch, aid, n) => {
  const d = ch.d35; if (!d) return;
  const a = ch.attacks.find((x) => x.id === aid); if (!a || !(a.tags || []).includes('ranged')) return;
  const wid = String(aid).replace(/^atk_/, '').replace(/_off2?$/, ''); const w = d.gear.items.find((x) => x.id === wid); if (!w || !w.weapon || w.weapon.thrown) return;
  const kind = /crossbow/i.test(w.name + (w.weapon.base || '')) ? /bolt/i : /sling/i.test(w.name + (w.weapon.base || '')) ? /bullet|stone/i : /bow/i.test(w.name + (w.weapon.base || '')) ? /arrow/i : /dart|shuriken|ammo/i;
  const ammo = (w.ammoId && d.gear.items.find((x) => x.id === w.ammoId)) || d.gear.items.find((x) => (x.ammo || kind.test(x.name)) && kind.test(x.name) && num(x.qty) > 0 && !x.dropped && !x.stored);
  if (!ammo) { UI.toast({ text: 'No ammunition for ' + w.name, kind: 'warn', icon: 'arrow-flights' }); return; }
  window.App.quiet(() => { ammo.qty = Math.max(0, num(ammo.qty) - n); const sp = ch.combat.ammoSpent || (ch.combat.ammoSpent = {}); sp[ammo.id] = num(sp[ammo.id]) + n; });
  if (ammo.qty <= 0) UI.toast({ text: 'Out of ' + ammo.name, kind: 'bad', icon: 'arrow-flights' }); else if (ammo.qty <= 5) UI.toast({ text: ammo.qty + ' ' + ammo.name + ' left', kind: 'warn', icon: 'arrow-flights' });
};
document.addEventListener('pg:roll', (e) => { const r = e.detail; const ch = window.App && window.App.ch; if (r && r.kind === 'attack' && ch && r.aid) B.spendAmmo(ch, r.aid, r.hits.length); });
// after a fight, offer to pick up what can be found (3.5: arrows and bolts that miss have a 50% chance to be recovered; we offer half of all fired)
B.offerAmmoBack = (ch) => {
  const sp = ch && ch.combat && ch.combat.ammoSpent; if (!sp || !ch.d35) return;
  const rows = Object.entries(sp).map(([id, n]) => ({ it: ch.d35.gear.items.find((x) => x.id === id), back: Math.floor(num(n) / 2) })).filter((r) => r.it && r.back > 0);
  delete ch.combat.ammoSpent;
  if (!rows.length) return;
  UI.toast({ sticky: true, text: 'Pick up your ammunition?', sub: rows.map((r) => r.back + ' ' + r.it.name).join(', ') + ' can be found (half of what you fired).', icon: 'arrow-flights', kind: 'gold',
    actions: [{ label: 'Pick them up', go: () => window.App.act('Picked up ammunition', () => { for (const r of rows) r.it.qty = num(r.it.qty) + r.back; }) }, { label: 'Leave them', go: () => {} }] });
};

/* ---------- part menu: injure, lose, heal, replace ---------- */
B.partMenu = (pid, anchor) => {
  const ch = window.App.ch, d = ch.d35, p = PT(pid, d); if (!p) return;
  const lost = isLost(d, pid), inj = injOn(d, pid).filter((j) => !j.lostPart), kids = childrenOf(pid, d);
  const kinds = INJ.filter((t) => t.id !== 'lost' && (t.fx(p.kind, p).length || ['bruised', 'cut', 'scarred', 'infected', 'poisoned', 'deep', 'broken'].includes(t.id)));
  const by = () => ((d.gear.items.find((x) => x.id === partState(d, pid).by) || {}).name) || 'an item';
  let h = '<h4>' + esc(p.name) + '</h4>';
  if (lost === 'lost-parent') h += '<p class="hint">Gone along with the part above it. Restore that part first.</p>';
  else if (lost === 'lost' || lost === 'regrowing') h += '<p class="hint">' + (lost === 'regrowing' ? 'Regrowing' + (partState(d, pid).note ? ' (' + esc(partState(d, pid).note) + ')' : '') + '. It still counts as missing until it’s back.' : 'Lost' + (kids.length ? ', along with ' + kids.length + ' part' + (kids.length > 1 ? 's' : '') + ' below it' : '') + '.') + '</p><div class="menu"><button type="button" data-pm="restore">' + icon('healing') + '<span>' + (lost === 'regrowing' ? 'It’s fully regrown' : 'It’s healed or regrown') + '</span></button>' + (lost === 'lost' ? '<button type="button" data-pm="regrow">' + icon('sprout') + '<span>It’s regrowing…</span></button>' : '') + '<button type="button" data-pm="replace">' + icon('mechanical-arm') + '<span>Replace it with an item…</span></button></div>';
  else if (lost === 'replaced') h += '<p class="hint">Replaced by ' + esc(by()) + '.</p><div class="menu"><button type="button" data-pm="restore">' + icon('healing') + '<span>It’s healed or regrown</span></button></div>';
  if (inj.length) h += '<div class="sub">Injuries</div>' + inj.map((j) => '<div class="preview-line"><span>' + esc(j.label || injName(j.type)) + ' <small>' + esc(penText(j.mods) || 'no penalty') + '</small></span><span><button type="button" class="mini-btn" data-pm="edit" data-j="' + esc(j.id) + '">Edit</button><button type="button" class="mini-btn" data-pm="heal" data-j="' + esc(j.id) + '">Heal</button></span></div>').join('');
  if (!lost) h += '<div class="sub">Add an injury</div><div class="chips">' + kinds.map((t) => '<button type="button" class="chip" data-pm="add" data-t="' + t.id + '">' + esc(t.name) + '</button>').join('') + '</div><div class="menu"><button type="button" data-pm="lose">' + icon('broken-bone') + '<span>Lost or cut off' + (kids.length && chainOn() ? ' <small>(and the ' + kids.length + ' part' + (kids.length > 1 ? 's' : '') + ' below it)</small>' : '') + '</span></button></div>';
  if (!PART[pid]) h += '<div class="menu"><button type="button" data-pm="rmcustom">' + icon('trash-can') + '<span>Remove this part from the body</span></button></div>';
  const pop = UI.pop(h, anchor);
  pop.onclick = async (e) => {
    const b = e.target.closest('[data-pm]'); if (!b) return;
    const a = b.dataset.pm; UI.closePop();
    if (a === 'add') { const t = INJ.find((x) => x.id === b.dataset.t); edit((dd) => { dd.body.injuries.push({ id: E.uid('j'), part: pid, type: t.id, label: t.name, mods: t.fx(p.kind, p), note: '', at: Date.now() }); }); }
    if (a === 'heal') edit((dd) => { dd.body.injuries = dd.body.injuries.filter((j) => j.id !== b.dataset.j); });
    if (a === 'edit') B.injuryEditor(b.dataset.j);
    if (a === 'lose') edit((dd) => { const below = chainOn() ? childrenOf(pid, dd) : []; dd.body.parts = dd.body.parts.filter((x) => x.id !== pid).concat([{ id: pid, status: 'lost', at: Date.now() }]); dd.body.injuries = dd.body.injuries.filter((j) => !(j.part === pid || below.includes(j.part))); dd.body.injuries.push({ id: E.uid('j'), part: pid, type: 'lost', label: 'Lost', mods: LOST(p.kind, p), lostPart: true }); });
    if (a === 'restore') edit((dd) => { dd.body.parts = dd.body.parts.filter((x) => x.id !== pid); dd.body.injuries = dd.body.injuries.filter((j) => !(j.part === pid && j.lostPart)); });
    if (a === 'regrow') { const note = await UI.prompt('Regrowing', 'How long until it’s back? Optional, e.g. “3 days” or “1 round with regeneration”.', ''); if (note === null) return; edit((dd) => { const st = dd.body.parts.find((x) => x.id === pid); if (st) { st.status = 'regrowing'; st.note = String(note || '').trim(); } }); }
    if (a === 'rmcustom') { if (!(await UI.confirm('Remove ' + p.name + '?', 'It comes off the body, along with its injuries and anything attached to it.', 'Remove', true))) return; edit((dd) => { const gone = [pid].concat(childrenOf(pid, dd)); dd.body.custom = (dd.body.custom || []).filter((x) => !gone.includes(x.id)); dd.body.parts = dd.body.parts.filter((x) => !gone.includes(x.id)); dd.body.injuries = dd.body.injuries.filter((j) => !gone.includes(j.part)); }); }
    if (a === 'replace') {
      const items = d.gear.items.filter((x) => !x.weapon || /hand|arm|leg|foot|eye/i.test(x.name));
      UI.menuPop('Replace ' + p.name + ' with…', items.map((it) => ({ label: it.name, icon: B.iconOf(it), go: () => edit((dd) => { const x = dd.gear.items.find((y) => y.id === it.id); x.equipped = true; x.slot = 'part:' + pid; dd.body.parts = dd.body.parts.filter((q) => q.id !== pid).concat([{ id: pid, status: 'replaced', by: it.id }]); dd.body.injuries = dd.body.injuries.filter((j) => !(j.part === pid && j.lostPart)); }) })).concat([{ label: 'Make a new item for it…', icon: 'plus', go: async () => { const nm = await UI.prompt('What replaces it?', 'Like “Iron hand” or “Glass eye”', ''); if (nm) edit((dd) => { const it2 = { id: E.uid('i'), name: nm, qty: 1, weight: 1, equipped: true, slot: 'part:' + pid }; dd.gear.items.push(it2); dd.body.parts = dd.body.parts.filter((q) => q.id !== pid).concat([{ id: pid, status: 'replaced', by: it2.id }]); dd.body.injuries = dd.body.injuries.filter((j) => !(j.part === pid && j.lostPart)); }); } }]), anchor);
    }
  };
};
B.addPartEditor = (zid) => {
  const d = window.App.ch.d35, r = REGIONS.find((x) => x.id === zid), region = r ? r.id : PART[zid] ? PART[zid].region : 'torso';
  const near = (r ? zoomIds(d, zid) : [zid].concat(childrenOf(zid, d))).map((id) => PT(id, d)).filter(Boolean);
  const m2 = UI.modal({ title: 'Add a body part', icon: 'body-balance', cls: 'narrow', body: '<p class="hint" style="margin-top:0">For anything your race has that a plain body doesn’t: antlers, a third eye, gills, a stinger, tentacles…</p><label class="fld"><span>Name</span><input class="in" id="apN" maxlength="40" placeholder="e.g. Third eye"></label>' +
    '<label class="fld"><span>Attached to</span><select class="in" id="apP"><option value="">' + esc((REGIONS.find((x) => x.id === region) || { name: 'the body' }).name) + ' (nothing in particular)</option>' + near.map((q) => '<option value="' + esc(q.id) + '"' + (q.id === zid ? ' selected' : '') + '>' + esc(q.name) + '</option>').join('') + '</select></label><p class="hint">If the part it’s attached to is lost, this goes with it.</p>',
    footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="apGo">Add</button>' });
  const go = () => { const name = m2.querySelector('#apN').value.trim(); if (!name) { m2.querySelector('#apN').focus(); return; } const parent = m2.querySelector('#apP').value || null; UI.closeModal(); edit((dd) => { (dd.body.custom = dd.body.custom || []).push({ id: 'cp_' + E.uid('p'), name, parent, region }); }); };
  m2.querySelector('#apGo').onclick = go; m2.querySelector('#apN').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
};
B.injuryEditor = (jid) => {
  const d = window.App.ch.d35, j = d.body.injuries.find((x) => x.id === jid); if (!j) return;
  const rows = (j.mods || []).map((x) => (Number(x.v) >= 0 && x.op !== 'mul' && x.op !== 'set' ? '+' : '') + (x.op === 'mul' ? '×' : x.op === 'set' ? '=' : '') + x.v + ' ' + x.t + (x.note ? ' (' + x.note + ')' : '')).join('\n');
  const m2 = UI.modal({ title: 'Edit injury', icon: 'bandage-roll', cls: 'narrow', body: '<label class="fld"><span>Name</span><input class="in" id="ijN" value="' + esc(j.label || injName(j.type)) + '"></label><label class="fld"><span>Penalties (one per line: −2 sk_balance, ×0.5 speed, −1 hit:*)</span><textarea class="in" id="ijM" rows="5">' + esc(rows) + '</textarea></label><label class="fld"><span>Notes</span><textarea class="in" id="ijT" rows="2">' + esc(j.note || '') + '</textarea></label>',
    footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="ijGo">Save</button>' });
  m2.querySelector('#ijGo').onclick = () => {
    const mods = m2.querySelector('#ijM').value.split('\n').map((ln) => { const mm = /^\s*([×x=]?)\s*([+\-−]?\d+(?:\.\d+)?)\s+(\S+)(?:\s*\((.*)\))?/.exec(ln); if (!mm) return null; return m(mm[3], String(mm[2]).replace('−', '-'), 'untyped', { op: mm[1] === '=' ? 'set' : /[×x]/.test(mm[1]) ? 'mul' : 'add', note: mm[4] || '' }); }).filter(Boolean);
    const label = m2.querySelector('#ijN').value.trim(), note = m2.querySelector('#ijT').value;
    UI.closeModal(); edit((dd) => { const x = dd.body.injuries.find((y) => y.id === jid); Object.assign(x, { label, mods, note }); });
  };
};

/* ---------- item menu (right-click) and editor ---------- */
B.itemMenu = (id, anchor) => {
  const d = window.App.ch.d35, it = findItem(id); if (!it) return;
  const items = [];
  if(!it.unid&&!it.unidentified&&!it.giving)items.push({label:'Inspect & compare',go:()=>Workshop35.inspect(it)});
  for(const [key,label] of [['favorite',it.favorite?'Unfavorite':'Favorite'],['saleLocked',it.saleLocked?'Unlock sales':'Protect from sale']])
    items.push({label,go:()=>App.act(label+' · '+it.name,(_,c)=>{
      const x=c.d35.gear.items.find(y=>y.id===id);x[key]=!x[key];if(x.saleLocked)x.junk=false;
    })});
  if (window.SessionTable?.canAppraise(it)) items.push({label:'Appraise',icon:'magnifying-glass',go:()=>SessionTable.appraise(id)});
  if (it.use || it.charges) items.push({ label: 'Use', icon: 'potion-ball', go: () => B.useItem(id) });
  const slot = B.slotOf(it) || (it.weapon ? 'main' : '');
  if (it.equipped) items.push({ label: 'Take off', icon: 'cancel', go: () => B.unequip(id) }); else if (B.canEquip(it)) items.push({ label: 'Equip (or double-click)', icon: 'checked-shield', go: () => B.equip(id, B.equipSlotFor(it)) });
  if (it.weapon && !it.equipped) items.push({ label: 'Equip in off hand', icon: 'crossed-swords', go: () => B.equip(id, 'off') });
  if(!it.giving && !it.broken) for(const x of B.extraSlots(d))if(x.id!==it.slot || !it.equipped)
    items.push({label:'Equip in '+x.name,icon:'checked-shield',go:()=>B.equip(id,x.id)});
  if (window.Gifts35) items.push({ label: it.giving ? 'Offered — waiting for an answer' : 'Give to…', icon: 'swap-bag', go: () => window.Gifts35.open(id, anchor) });
  if (window.Gifts35 && !it.giving && window.Foundry && window.Foundry.connected) items.push({ label: 'Sell to a friend…', icon: 'two-coins', go: () => window.Gifts35.open(id, anchor, { sell: true }) });
  items.push(it.stored ? { label: 'Take out of the camp chest', icon: 'chest', go: () => window.App.edit(() => { it.stored = false; delete it.storedAt; it.in = null; }) } : { label: 'Put in the camp chest', icon: 'chest', go: () => window.App.edit(() => { it.equipped = false; it.board = false; it.dropped = false; it.stored = true; it.storedAt = 'Camp chest'; it.in = null; }) });
  items.push({ label: it.board ? 'Put back in your pack' : 'Lay out on the board', icon: 'table', go: () => B.move(id, it.board ? 'root' : 'board') });
  for (const box of d.gear.items.filter((x) => x.container && x !== it && x.id !== it.in)) items.push({ label: 'Move to ' + box.name, icon: 'swap-bag', go: () => B.move(id, box.id) });
  if (it.in) items.push({ label: 'Take out of the bag', icon: 'knapsack', go: () => B.move(id, 'root') });
  items.push(it.dropped || it.stored ? { label: 'Pick it back up', icon: 'hand', go: () => B.move(id, 'root') } : { label: 'Drop it (stops counting)', icon: 'drop', go: () => B.move(id, 'dropped') });
  if (num(it.qty) > 1) items.push({ label: 'Split the stack', icon: 'split-cross', go: async () => { const n = Number(await UI.prompt('How many to split off?', 'Out of ' + num(it.qty), '1')) || 0; if (n > 0 && n < num(it.qty)) edit((dd) => { const x = dd.gear.items.find((y) => y.id === id); x.qty -= n; dd.gear.items.push(Object.assign(E.clone(x), { id: E.uid('i'), qty: n, equipped: false })); }); } });
  if (it.charges) items.push({ label: 'Recharge', icon: 'cycle', go: () => edit((dd) => { const x = dd.gear.items.find((y) => y.id === id); x.charges.cur = num(x.charges.max); }) });
  if (it.use || it.charges) items.push({ label: 'Add to hotbar', icon: 'plus', go: () => { window.App.edit((c) => { window.D35.sync(c); window.App.hotbarAdd('f', 'sys_use_' + id); }); } });
  items.push({ label: 'Duplicate', icon: 'copy', go: () => window.App.act('Duplicated ' + it.name, () => { const c = E.clone(it); c.id = E.uid('i'); c.equipped = false; delete c.giving; ch.d35.gear.items.push(c); }) });
  if(!it.saleLocked) items.push({ label: it.junk ? 'Remove from wares' : 'Mark as wares', icon: 'trash-can', go: () => window.App.edit(() => { it.junk = !it.junk; }) });
  if(!it.giving && !it.unid && !it.unidentified)items.push({label:'Use as template',icon:'files',go:()=>B.itemEditor(null,B.template(it))});
  items.push({ label: 'Edit', icon: 'scroll-unfurled', go: () => B.itemEditor(id) }, { label: 'Delete', icon: 'trash-can', go: async () => { if (await UI.confirm('Delete ' + it.name + '?', 'This removes it from your inventory.', 'Delete', true)) edit((dd) => { dd.gear.items = dd.gear.items.filter((x) => x.id !== id); for (const x of dd.gear.items) if (x.in === id) x.in = null; }); } });
  if (window.QoL) items.push({ label: 'Ask the Gamemaster', icon: 'crystal-ball', go: () => window.QoL.ask(it.name, window.QoL.itemText(it)) }, { label: 'Look it up in the rules', icon: 'spell-book', go: () => window.QoL.lookup(it.name) });
  UI.menuPop(it.name, items, anchor);
};
// Only copy design fields. Never duplicate ownership, shop tickets, appraisal or location.
B.template = source => {
  const draft={name:source.name,qty:1};
  for(const key of ['weight','slot','rarity','value','desc','weapon','armor','container','use','charges',
    'baseGp','enchantments','bonusText','mods','enh','img','customTags','masterwork','dmgMisc','ammo','approvedAutomation']){
    if(source[key]!=null)draft[key]=E.clone(source[key]);
  }
  if(draft.weapon)delete draft.weapon.ammoId;
  return draft;
};
B.itemEditor = (id, draft, rewardSave) => {
  const d = window.App.ch.d35, it = id ? findItem(id) : { name: '', qty: 1, weight: 0, ...draft, id:E.uid('i') };
  const w = it.weapon || {}, a = it.armor || {}, u = it.use || {};
  const sel = (idv, cur, opts) => '<select class="in" id="' + idv + '">' + opts.map(([v, l]) => '<option value="' + v + '"' + (String(cur || '') === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>';
  let body = '<div class="grid3"><label class="fld"><span>Name</span><input class="in" id="ieN" value="' + esc(it.name) + '"></label><label class="fld"><span>Quantity</span><input class="in" id="ieQ" type="number" min="0" value="' + num(it.qty == null ? 1 : it.qty) + '"></label><label class="fld"><span>Weight (lb each)</span><input class="in" id="ieW" type="number" step="any" min="0" value="' + (it.weightUnknown?'':num(it.weight)) + '"></label>' +
    '<label class="fld"><span>Worn on</span>' + sel('ieS', it.slot, [['', 'Not worn']].concat(SLOTS.filter((s) => !/ring2|main|off|ranged/.test(s[0])).map(([v, l]) => [v === 'ring1' ? 'ring' : v, l.replace('Ring', 'Ring finger')])).concat([['hand', 'In hand (weapon)'], ['offhand', 'Off hand (shield)'],['orbit','Orbiting stone']]).concat((rewardSave?[]:B.extraSlots(d)).map(x=>[x.id,esc(x.name)]))) + '</label><label class="fld"><span>Rarity</span>' + sel('ieR', it.rarity, [['', 'Automatic'], ['common', 'Common'], ['uncommon', 'Uncommon'], ['rare', 'Rare'], ['very rare', 'Very rare'], ['legendary', 'Legendary'], ['artifact', 'Artifact']]) + '</label><label class="fld"><span>Value</span><input class="in" id="ieV" value="' + esc(it.value || '') + '" placeholder="50 gp"></label></div>' +
    '<label class="fld"><span>Custom tags</span><input class="in" id="ieTags" placeholder="quest, fire, heirloom" value="'+esc((it.customTags||[]).join(', '))+'"></label>'+
    '<details' + (it.weapon ? ' open' : '') + '><summary>Weapon</summary><div class="grid3"><label class="check"><input type="checkbox" id="ieWp"' + (it.weapon ? ' checked' : '') + '> It’s a weapon</label><label class="fld"><span>Damage (Medium)</span><input class="in" id="ieWd" value="' + esc(w.dmg || '') + '" placeholder="1d8"></label><label class="fld"><span>Critical</span><input class="in" id="ieWc" value="' + esc(w.crit || '') + '" placeholder="19–20/×2"></label><label class="fld"><span>Damage type</span><input class="in" id="ieWt" value="' + esc(w.type || '') + '" placeholder="slashing"></label><label class="fld"><span>Enhancement</span><input class="in" id="ieWe" type="number" value="' + num(it.enh) + '"></label>' +
    '<label class="fld"><span>Kind</span>' + sel('ieWk', w.ranged ? 'ranged' : w.twoHanded ? 'two' : w.light ? 'light' : 'one', [['light', 'Light'], ['one', 'One-handed'], ['two', 'Two-handed'], ['ranged', 'Ranged']]) + '</label><label class="check"><input type="checkbox" id="ieWdb"' + (w.double ? ' checked' : '') + '> Double weapon</label><label class="check"><input type="checkbox" id="ieWth"' + (w.thrown ? ' checked' : '') + '> Thrown</label><label class="check"><input type="checkbox" id="ieWm"' + (w.monk ? ' checked' : '') + '> Monk weapon</label></div></details>' +
    '<details' + (it.armor ? ' open' : '') + '><summary>Armor or shield</summary><div class="grid3"><label class="fld"><span>Kind</span>' + sel('ieAk', a.kind, [['', 'Not armor'], ['light', 'Light armor'], ['medium', 'Medium armor'], ['heavy', 'Heavy armor'], ['shield', 'Shield']]) + '</label><label class="fld"><span>Bonus</span><input class="in" id="ieAb" type="number" value="' + num(a.bonus) + '"></label><label class="fld"><span>Enhancement</span><input class="in" id="ieAe" type="number" value="' + (it.weapon ? 0 : num(it.enh)) + '"></label><label class="fld"><span>Max Dex</span><input class="in" id="ieAd" value="' + esc(a.maxDex == null ? '' : a.maxDex) + '"></label><label class="fld"><span>Armor check</span><input class="in" id="ieAc" type="number" value="' + num(a.acp) + '"></label><label class="fld"><span>Spell failure</span><input class="in" id="ieAs" value="' + esc(a.asf || '') + '"></label></div></details>' +
    '<details' + (it.container ? ' open' : '') + '><summary>Bag or container</summary><div class="grid3"><label class="check"><input type="checkbox" id="ieC"' + (it.container ? ' checked' : '') + '> Holds things</label><label class="fld"><span>Holds up to (lb)</span><input class="in" id="ieCc" type="number" value="' + num((it.container || {}).cap) + '"></label><label class="check"><input type="checkbox" id="ieCx"' + ((it.container || {}).extradim ? ' checked' : '') + '> Extradimensional (contents weigh nothing)</label></div></details>' +
    '<details' + (it.use || it.charges ? ' open' : '') + '><summary>Use</summary><div class="grid3"><label class="fld"><span>Heals</span><input class="in" id="ieUh" value="' + esc(u.heal || '') + '" placeholder="2d8+3"></label><label class="fld"><span>Buff (SRD spell)</span>' + sel('ieUb', u.buff, [['', 'None']].concat(Object.keys(window.FX35.BUFFS).sort().map((k) => [k, k.replace(/-/g, ' ')]))) + '</label><label class="fld"><span>Charges (max)</span><input class="in" id="ieUc" type="number" min="0" value="' + num((it.charges || {}).max) + '"></label><label class="fld"><span>What happens</span><input class="in" id="ieUt" value="' + esc(u.text || '') + '"></label></div></details>' +
    '<label class="fld"><span>Bonuses it gives (like “+2 enhancement bonus to Strength”)</span><input class="in" id="ieB" value="' + esc(it.bonusText || '') + '"></label><label class="fld"><span>Description</span><textarea class="in" id="ieD" rows="3">' + esc(it.desc || '') + '</textarea></label>' +
    '<div class="row35"><button type="button" class="btn sm" id="iePic">' + icon('photo-camera') + ' Use my own picture</button>' + (it.img ? '<button type="button" class="btn sm ghost" id="iePicX">Remove picture</button>' : '') + '</div>';
  const kind=it.ammo?'Ammunition':it.kind || (it.weapon?'Weapon':it.armor?.kind==='shield'?'Shield':it.armor?'Armor':it.container?'Container':it.use?'Consumable':'Gear');
  const types=['Gear','Weapon','Armor','Shield','Wondrous item','Consumable','Container','Ammunition'];
  body='<label class="fld"><span>Item type</span>'+sel('ieKind',kind,types.map(k=>[k,k]))+'</label>'+body;
  if(rewardSave)body+='<label class="fld"><span>Private DM notes (never sent)</span><textarea class="in" id="ieHidden">'+esc(it.hidden||'')+'</textarea></label>';
  body+=Workshop35.fields(it);
  if(rewardSave)body+='<details><summary>Private identification & curse</summary><p>Track these in DM Secrets. Stats above are public and active immediately.</p><label>Identify DC<input class="in" type="number" min="1" max="1000" id="ieDC" value="'+esc(String(it.identifyDC||''))+'"></label><label>Curse<textarea class="in" id="ieCurse">'+esc(it.curse||'')+'</textarea></label></details>';
  const m2 = UI.modal({ title: rewardSave?'Custom reward':id ? 'Edit ' + it.name : draft?'Customize item':'New item', icon: 'swap-bag', cls: 'wide', body, footer: '<div class="grow" style="min-width:0;overflow-wrap:anywhere" aria-live="polite"><b id="ieSummary"></b><div class="hint" id="ieWarnings"></div></div><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="ieGo">Save</button>' });
  let pic = it.img || '';
  m2.querySelector('#iePic').onclick = async () => { const img = await window.App.pickImage(rewardSave?128:256); if (img) { pic = img; window.UI.toast({ text: 'Picture added', kind: 'gold' }); } };
  const px = m2.querySelector('#iePicX'); if (px) px.onclick = () => { pic = ''; };
  const field=k=>m2.querySelector('#'+k);
  if(rewardSave){

    field('ieGo').textContent='Save reward';
  }
  field('ieKind').onchange=()=>{
    const type=field('ieKind').value;
    field('ieWp').checked=type==='Weapon';
    field('ieAk').value=type==='Armor'?'light':type==='Shield'?'shield':'';
    field('ieC').checked=type==='Container';
    const panel=({'Weapon':'ieWp','Armor':'ieAk','Shield':'ieAk','Container':'ieC','Consumable':'ieUh'})[type];
    if(panel)field(panel).closest('details').open=true;
    preview();
  };
  const customTags=()=>[...new Set(field('ieTags').value.split(',').map(s=>s.trim().toLowerCase()).filter(Boolean))];
  function preview(){
    const qty=+field('ieQ').value, weight=+field('ieW').value, charges=+field('ieUc').value;
    const parts=[Items35.numeric(field('ieN').value.trim())||'Unnamed item',qty+' × '+weight+' lb = '+Number((qty*weight).toFixed(4))+' lb'];
    const notes=[];
    if(!field('ieV').value.trim())notes.push('No value listed');
    if(!field('ieW').value)notes.push('Unknown weight counts as zero');
    if(field('ieWp').checked){
      const enh=+field('ieWe').value;
      parts.push((field('ieWd').value.trim()||'1d6')+(enh?' + '+enh:'')+' damage');
      if(!field('ieWd').value.trim())notes.push('Using default weapon damage');
    }
    if(field('ieAk').value)parts.push((+field('ieAb').value + +field('ieAe').value)+' AC');
    if(charges)parts.push((it.charges?Math.min(num(it.charges.cur),charges):charges)+'/'+charges+' charges');
    if(field('ieS').value)parts.push(field('ieS').selectedOptions[0].textContent);
    if(customTags().length)parts.push(customTags().join(', '));
    const validDice=v=>/^(?:\d{1,2}d\d{1,4}|\d{1,5})(?:\s*[+-]\s*\d{1,4})?$/i.test(v.trim());
    const issue=Workshop35.quote(m2,field).error;
    const error=issue?issue:rewardSave && !field('ieDC').validity.valid?'Check identification DC':rewardSave && ((field('ieWp').checked && field('ieWd').value && !validDice(field('ieWd').value)) ||
      (field('ieUh').value && !validDice(field('ieUh').value)))?'Enter damage and healing as dice such as 2d6+3 or a number':
      rewardSave && ['ieWe','ieAe','ieAb','ieAc'].some(k=>!Number.isInteger(+field(k).value)||Math.abs(+field(k).value)>1000)?'Check the armor and weapon numbers':
      rewardSave && (qty<1 || qty>10000 || weight>1e6 || charges>10000)?'Check reward quantity (1–10,000), weight and charges':
      rewardSave && (field('ieN').value.length>150 || field('ieD').value.length>6000 || field('ieB').value.length>1000)?'Shorten the name, description or bonus text':
      !field('ieN').value.trim()?'Enter an item name':
      !Number.isSafeInteger(qty)||qty<0||!field('ieQ').value?'Quantity must be a whole number of zero or more':
      weight<0||!Number.isFinite(qty*weight)||field('ieW').validity.badInput?'Check the weight':
      !Number.isSafeInteger(charges)||charges<0?'Charges must be a whole number of zero or more':'';
    field('ieSummary').textContent=parts.join(' · ');
    field('ieWarnings').textContent=error||notes.join(' · ');
    field('ieGo').disabled=!!error;
    return !error;
  }
  m2.addEventListener('input',preview);
  m2.addEventListener('change',preview);
  preview();
  m2.querySelector('#ieGo').onclick = () => {
    if(!preview())return;
    const g = (k) => m2.querySelector('#' + k), ck = (k) => g(k).checked;
    const o = { customTags:customTags(),weightUnknown:!field('ieW').value,name: Items35.numeric(g('ieN').value.trim()) || 'Item', qty: Number(g('ieQ').value) || 0, weight: Number(g('ieW').value) || 0, slot: g('ieS').value, rarity: g('ieR').value, value: g('ieV').value.trim(), desc: g('ieD').value, img: pic, bonusText: g('ieB').value.trim(), enh: Number(g('ieWe').value) || 0 };
    o.weapon = ck('ieWp') ? Object.assign({}, w, { base: w.base || o.name, dmg: g('ieWd').value.trim() || '1d6', crit: g('ieWc').value.trim() || '×2', type: g('ieWt').value.trim(), light: g('ieWk').value === 'light', twoHanded: g('ieWk').value === 'two', ranged: g('ieWk').value === 'ranged', double: ck('ieWdb'), thrown: ck('ieWth'), monk: ck('ieWm') }) : null;
    o.armor = g('ieAk').value ? { kind: g('ieAk').value, bonus: Number(g('ieAb').value) || 0, maxDex: g('ieAd').value.trim(), acp: Number(g('ieAc').value) || 0, asf: g('ieAs').value.trim() } : null;
    o.container = ck('ieC') ? { cap: Number(g('ieCc').value) || 0, extradim: ck('ieCx') } : null;
    const heal = g('ieUh').value.trim(), buff = g('ieUb').value, chg = Number(g('ieUc').value) || 0, utext = g('ieUt').value.trim();
    o.use = heal || buff || utext ? { heal, buff, text: utext } : null;
    o.charges = chg ? { max: chg, cur: it.charges ? Math.min(num(it.charges.cur), chg) : chg } : null;
    o.mods = o.bonusText ? window.FX35.parseMods(o.bonusText) : (it.bonusText ? null : (it.mods || null));
    if (!o.weapon) { if (o.armor) o.enh = Number(g('ieAe').value) || 0; else delete o.enh; }
    o.kind=o.weapon?'Weapon':o.armor?(o.armor.kind==='shield'?'Shield':'Armor'):o.container?'Container':g('ieKind').value;
    o.enchantments=Workshop35.quote(m2,field).ids;
    o.baseGp=g('ieBase').value===''?null:+g('ieBase').value;
    o.ammo=o.kind==='Ammunition';
    if(rewardSave){
      o.hidden=g('ieHidden').value.trim();
      o.homebrew=true;
      delete o.mods;
      o.identifyDC=+g('ieDC').value; o.curse=g('ieCurse').value.trim();
      UI.closeModal();
      rewardSave(o);
      return;
    }
    UI.closeModal();
    edit((dd) => { const x = dd.gear.items.find((y) => y.id === it.id); if (x) { if (x.slot!==o.slot) {
        if (x.equipped && !changeSlot(dd,x,o.slot))return;
        if (!x.equipped && o.slot.startsWith('custom-') && !String(x.slot).startsWith('custom-')) x.previousSlot=x.slot||'';
        if (!o.slot.startsWith('custom-')) delete x.previousSlot;
      } Object.assign(x, o); } else dd.gear.items.push(Object.assign({},it,o)); });
  };
};
B.addItem = async () => {
  const S=window.SRD;
  try { await S.load(...S.itemTypes); }
  catch (_) { UI.toast({text:'Could not load the item catalog. Try again.',kind:'warn'}); return; }
  const names=new Intl.Collator(undefined,{numeric:true});
  const rows=S.itemTypes.flatMap(type=>S.list(type).filter(e=>!e.referenceOnly || type==='magicItems').map(e=>{
    const tags=S.itemTags(type,e);
    return {type,e,tags,search:[e.name,...tags,e.cost,e.price,e.stats,e.note,e.text,e.desc].join(' ').toLowerCase()};
  })).sort((a,b)=>names.compare(a.e.name,b.e.name));
  const modal=UI.modal({title:'All items',icon:'swap-bag',cls:'wide',
    body:'<input class="in" type="search" aria-label="Search all items" placeholder="Search names, tags, sources or effects…">'+
      '<label class="check"><input type="checkbox" id="customizePick"> Customize before adding</label><div id="itemFilters"></div><div id="itemMatches"></div>',
    footer:'<button class="btn" id="makeItem">Make my own</button>'});
  const input=modal.querySelector('input[type=search]'), list=modal.querySelector('#itemMatches');
  let tag='all', page=0;
  function draw() {
    const words=input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches=rows.filter(r=>(tag==='all'||r.tags.includes(tag))&&words.every(w=>r.search.includes(w)));
    if(words.length) {
      const rank=r=>words.every(w=>r.e.name.toLowerCase().includes(w))?0:1;
      matches.sort((a,b)=>rank(a)-rank(b));
    }
    modal.querySelector('#itemFilters').innerHTML=S.itemFilters(tag,'data-item-filter');
    const visible=matches.slice(page*30,page*30+30);
    list.innerHTML='<div class="row"><span role="status">'+matches.length+' matches</span>'+
      '<button class="btn" data-step="-1" '+(!page?'disabled':'')+'>Previous</button>'+
      '<button class="btn" data-step="1" '+((page+1)*30>=matches.length?'disabled':'')+'>Next</button></div>'+
      '<div class="srd-entries" style="max-height:42vh;overflow:auto">'+visible.map(({e,tags},i)=>
        '<button type="button" class="srd-entry" data-choose="'+i+'"><span><b>'+esc(e.name)+'</b><small>'+
        esc(tags.join(' · ')+(e.stats?' — '+e.stats:''))+'</small></span><span>'+esc(e.cost||e.price||'')+'</span></button>').join('')+'</div>';
    list.onclick=ev=>{
      const b=ev.target.closest('button');
      if(!b || b.disabled)return;
      if(b.dataset.step){page+=Number(b.dataset.step);draw();return;}
      const row=visible[b.dataset.choose];
      if(!row)return;
      const customize=modal.querySelector('#customizePick').checked;
      if(row.type==='weapons' && row.e.manual && row.e.dmgM && row.e.crit && row.e.type){
        list.innerHTML='<button class="btn" data-back>Back</button><h3>'+esc(row.e.name)+'</h3><p>'+
          esc(row.e.stats)+' · Check the source for handedness and special rules.</p>'+
          [['light','Light weapon'],['one','One-handed'],['two','Two-handed'],['','Store without setup']]
            .map(([hand,label])=>'<button class="btn" data-hand="'+hand+'">'+label+'</button>').join('');
        list.onclick=event=>{
          if(event.target.closest('[data-back]'))return draw();
          const hand=event.target.closest('[data-hand]');
          if(hand){UI.closeModal();B.addFromSRD(row.type,{...row.e,chosenHand:hand.dataset.hand},customize);}
        };
        return;
      }
      UI.closeModal();B.addFromSRD(row.type,row.e,customize);
    };
  }
  modal.querySelector('#makeItem').onclick=()=>{UI.closeModal();B.itemEditor(null);};
  modal.querySelector('#itemFilters').onclick=ev=>{
    const b=ev.target.closest('[data-item-filter]');
    if(b){tag=b.dataset.itemFilter;page=0;draw();}
  };
  input.oninput=()=>{page=0;draw();};
  draw();input.focus();
};
B.addFromSRD = async (type, chosen, customize=false) => {
  const e = chosen || await window.Sheet35.pickFromSRD(type, 'Add ' + ({ weapons: 'a weapon', armor: 'armor or a shield', magicItems: 'a magic item', goods: 'gear' })[type], { filter: x => !x.referenceOnly, sub: (x) => [x.group || x.cat || x.kind || '', x.cost || x.price || '', x.weight || ''].filter(Boolean).join(' · ') });
  if (!e) return;
  const prepare=()=>{
    const it = Object.assign({id:E.uid('i')},window.Items35.srdItem(type,e));
    if (e.manual || e.referenceOnly) {
      if(e.dmgM && e.crit && e.type && type==='weapons' && e.chosenHand){
        it.weapon={base:e.name,dmg:e.dmgM,crit:e.crit,type:e.type,
          light:e.chosenHand==='light',twoHanded:e.chosenHand==='two'};
      }
      return it;
    }
    if (e.powerId) it.desc=e.text;
    if (e.powerId && e.kind!=='dorje') it.use={text:e.text};
    const casts = window.Items35.castsOf(e.name); if (casts && type === 'magicItems') it.casts = casts;
    if (type === 'armor' && e.kind !== 'extra') { const k = /shield/i.test(e.name + (e.kind || '')) ? 'shield' : /heavy/i.test(e.kind || '') ? 'heavy' : /medium/i.test(e.kind || '') ? 'medium' : 'light'; it.armor = { kind: k, bonus: D.firstInt(e.bonus) || 0, maxDex: e.maxDex || '', acp: D.firstInt(e.acp) || 0, asf: e.asf || '' }; }
    if (type === 'magicItems') { const mi = /^(potion|oil)\b/i.test(e.name); if (mi) it.use = { text: (e.text || '').slice(0, 140) }; if (/^(wand of |dorje\b)/i.test(e.name)) it.charges = { max: 50, cur: 50 }; const s = /\bring\b/i.test(e.name) ? 'ring' : /amulet|periapt|necklace|scarab/i.test(e.name) ? 'neck' : /cloak|cape|mantle/i.test(e.name) ? 'shoulders' : /boots|slippers/i.test(e.name) ? 'feet' : /gloves|gauntlets/i.test(e.name) ? 'hands' : /bracers|bracelet/i.test(e.name) ? 'wrists' : /belt|girdle/i.test(e.name) ? 'waist' : /headband|helm|hat|circlet/i.test(e.name) ? 'head' : /goggles|lenses|eyes/i.test(e.name) ? 'face' : /robe|vest|shirt/i.test(e.name) ? 'body' : ''; if (s) it.slot = s; if(e.parentId==='ioun-stones')it.slot='orbit'; if(/^(crystal mask of|third eye )/i.test(e.name))it.slot='face'; const bm = /\+(\d+)/.exec(e.name); if (bm) it.bonus = +bm[1]; }
    if (/bag of holding|portable hole|haversack/i.test(e.name)) it.container = { cap: window.Items35.holdingCap(e.name), extradim: true };
    else if (/backpack|sack|pouch|chest/i.test(e.name) && type === 'goods') it.container = { cap: /backpack/i.test(e.name) ? 60 : /chest/i.test(e.name) ? 100 : 30 };
    if (/^(potion|scroll|wand) of cure (light|moderate|serious|critical) wounds$/i.test(e.name)) { const dice = { light: '1d8+1', moderate: '2d8+3', serious: '3d8+5', critical: '4d8+7' }[(/(light|moderate|serious|critical)/i.exec(e.name) || [])[1] ? (/(light|moderate|serious|critical)/i.exec(e.name)[1]).toLowerCase() : 'light']; it.use = { heal: dice }; }
    return it;
  };
  const item=prepare();
  if(customize)return B.itemEditor(null,item);
  edit(d=>d.gear.items.push(item));
  window.UI.toast({ text: e.name + ' added', kind: 'gold', icon: 'swap-bag' });
};

/* ---------- events ---------- */

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-b35]'); if (!el || !window.App || !window.App.ch) return;
  const k = el.dataset.b35, v = el.dataset.v;
  if (el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
  switch (k) {
    case 'part': B.partMenu(v, el); break;
    case 'region': UI.state.bodyZoom = v; window.App.render(); break;
    case 'zoom': UI.state.bodyZoom = v || null; window.App.render(); break;
    case 'figure': edit((d) => { d.body.figure = v; }); break;
    case 'addslot': slotName(); break;
    case 'renameslot': slotName(v); break;
    case 'removeslot': UI.confirm('Remove this equipment slot?', 'Any equipped item will return to your pack.').then(ok=>{if(ok)B.removeSlot(v);}); break;
    case 'addpart': B.addPartEditor(v); break;
    case 'slot': { const it = D.equipped(window.App.ch.d35).find((x) => B.slotOf(x) === v); if (it) B.itemMenu(it.id, el); else { const fits = window.App.ch.d35.gear.items.filter((x) => !x.equipped && ((v.startsWith('custom-') && !x.giving && !x.broken && !x.stored && !x.dropped) || B.slotOf(x) === v || (v.startsWith('ring') && x.slot === 'ring') || ((v === 'main' || v === 'off') && x.weapon) || (v === 'off' && x.armor && x.armor.kind === 'shield') || (v === 'body' && x.armor && x.armor.kind && x.armor.kind !== 'shield') || (v === 'ranged' && x.weapon && x.weapon.ranged))); UI.menuPop(fits.length ? 'Equip' : 'Nothing fits here yet', fits.map((x) => ({ label: x.name, icon: B.iconOf(x), go: () => B.equip(x.id, v) })).concat([{ label: 'Add an item…', icon: 'plus', go: () => B.addItem(el) }]), el); } break; }
    case 'item': { const it = findItem(v); if (it && (it.use || it.charges)) B.useItem(v); else B.itemMenu(v, el); break; }
    case 'mode': UI.state.invMode = v; window.App.render(); break;
    case 'invcat': UI.state.invCat = v || ''; window.App.render(); break;
    case 'add': B.addItem(el); break;
    case 'heal': edit((d) => { d.body.injuries = d.body.injuries.filter((j) => j.id !== v); }); break;
    case 'extra': edit((d) => { const ex = extrasOf(d); d.body.extra = d.body.extra || []; d.body.noExtra = d.body.noExtra || []; if (ex.has(v)) { d.body.extra = d.body.extra.filter((x) => x !== v); if (!d.body.noExtra.includes(v)) d.body.noExtra.push(v); } else { d.body.noExtra = d.body.noExtra.filter((x) => x !== v); d.body.extra.push(v); } }); break;
  }
});
document.addEventListener('contextmenu', (e) => {
  const el = e.target.closest('[data-drag35], [data-b35="item"]'); if (!el || !window.App || !window.App.ch || !window.App.ch.d35) return;
  e.preventDefault(); B.itemMenu(el.dataset.drag35 || el.dataset.v, el);
});
document.addEventListener('change', (e) => {
  const el = e.target; if (!window.App || !window.App.ch || !window.App.ch.d35) return;
  if (el.matches('[data-b35p]')) { const val = el.type === 'number' ? Math.max(0, Number(el.value) || 0) : el.value; edit((d) => { E.setPath(d, el.dataset.b35p, val); }); }
  if (el.matches('[data-b35="coins-in"]')) edit((d) => { d.gear.coinsIn = el.value || null; });
});
// drag and drop between bags, slots, the board and the dropped pile
let dragId = null;
document.addEventListener('dragstart', (e) => { const el = e.target.closest && e.target.closest('[data-drag35]'); if (!el) return; dragId = el.dataset.drag35; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', 'item:' + dragId); } catch (err) { /* ignore */ } el.classList.add('dragging'); });
document.addEventListener('dragend', (e) => { dragId = null; document.querySelectorAll('.dragging, .drop-on').forEach((x) => x.classList.remove('dragging', 'drop-on')); });
document.addEventListener('dragover', (e) => { if (!dragId) return; const t = e.target.closest && e.target.closest('[data-drop35]'); if (!t) return; e.preventDefault(); document.querySelectorAll('.drop-on').forEach((x) => x !== t && x.classList.remove('drop-on')); t.classList.add('drop-on'); });
document.addEventListener('drop', (e) => { if (!dragId) return; const t = e.target.closest && e.target.closest('[data-drop35]'); if (!t) return; e.preventDefault(); const id = dragId; dragId = null; t.classList.remove('drop-on'); B.move(id, t.dataset.drop35); });

/* ---------- the board on the Battle screen ---------- */
B.boardInner = (ch) => {
  const d = ch.d35; if (!d) return '';
  const laid = d.gear.items.filter((x) => x.board && !x.equipped);
  const usable = d.gear.items.filter((x) => (x.use || x.charges) && !x.dropped && !x.stored).slice(0, 10);
  return '<div class="board35" data-drop35="board"><div class="inv-grid">' + laid.map((it) => '<button type="button" class="inv-tile' + (B.canEquip(it) ? ' can-equip' : '') + (it.junk ? ' junk' : '') + '" data-rpg-itemname="' + esc(it.name) + '" data-item-tags="' + esc(window.Items35.classify(it).tags.join(' ')) + '" draggable="true" data-drag35="' + esc(it.id) + '" data-tip="item:' + esc(it.id) + '" data-b35="item" data-v="' + esc(it.id) + '">' + itemPic(it) + '</button>').join('') + (laid.length ? '' : '<span class="inv-empty">Drag items here from the Body tab to lay them out</span>') + '</div>' +
    (usable.length ? '<div class="sec-title" style="margin-top:10px">Quick use</div><div class="inv-grid">' + usable.map((it) => '<button type="button" class="inv-tile" data-tip="item:' + esc(it.id) + '" data-b35="item" data-v="' + esc(it.id) + '">' + itemPic(it) + '</button>').join('') + '</div>' : '') + '</div>';
};
B.boardPanel = (ch) => {
  const d = ch.d35; if (!d) return '';
  const laid = d.gear.items.filter((x) => x.board && !x.equipped);
  const usable = d.gear.items.filter((x) => (x.use || x.charges) && !x.dropped && !x.stored).slice(0, 8);
  if (!laid.length && !usable.length) return '';
  return '<section class="panel board35" data-drop35="board"><h2>' + icon('table') + 'Board<small>laid out · still carried</small></h2><div class="inv-grid">' + laid.map((it) => '<button type="button" class="inv-tile' + (B.canEquip(it) ? ' can-equip' : '') + (it.junk ? ' junk' : '') + '" data-rpg-itemname="' + esc(it.name) + '" data-item-tags="' + esc(window.Items35.classify(it).tags.join(' ')) + '" draggable="true" data-drag35="' + esc(it.id) + '" data-tip="item:' + esc(it.id) + '" data-b35="item" data-v="' + esc(it.id) + '">' + itemPic(it) + '</button>').join('') + '</div>' +
    (usable.length ? '<div class="sub">Quick use</div><div class="inv-grid">' + usable.map((it) => '<button type="button" class="inv-tile" data-tip="item:' + esc(it.id) + '" data-b35="item" data-v="' + esc(it.id) + '">' + itemPic(it) + '</button>').join('') + '</div>' : '') + '</section>';
};
if (UI.views) UI.views.body = (ch, V) => B.view(ch, V);
})();
