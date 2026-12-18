/* Corrections that also reach characters saved before them (their features carry copies of the old rules).
   Each one was checked against the 3.5 SRD after ChatGPT's audit of 0.3.7 flagged it. */
(function () {
  'use strict';
  const D = window.D35; if (!D || !D.sync) return;
  const fix = (ch) => {
    for (const f of ch.features || []) {
      const id = (f.origin && (f.origin.id || f.origin.srd)) || '', name = String(f.name || '');
      for (const m of f.mods || []) {
        // Divine Power, Tenser's Transformation: BAB from the unmodified BAB (the old formula fed on itself)
        if (m.t === 'bab' && m.v === 'max(0, @level - @bab)') m.v = 'max(0, @level - @bab.base)';
        // Haste: one extra attack per full attack, not stacking
        if (m.t === 'extra:*' && /\bhaste\b/i.test(name) && (!m.bt || m.bt === 'untyped')) m.bt = 'haste';
      }
      // Power Attack: unarmed strikes are light but still get the damage
      if ((/power-attack/.test(String(id)) || /^power attack$/i.test(name)) && (f.mods || []).some((m) => m.t === 'dmg:#light') && !(f.mods || []).some((m) => m.t === 'dmg:#unarmed'))
        f.mods.push({ t: 'dmg:#unarmed', v: '@n', bt: 'untyped', op: 'add', note: 'unarmed strikes still get it' });
    }
  };
  const sync = D.sync;
  // Size changes (3.5 Monster Manual, Table 4-2): growing or shrinking from your race's size changes Str, Dex, Con and natural armor.
  // Only for the Size override on the Progression page; spells such as Enlarge Person carry their own changes.
  const STEP = { // going UP from this size to the next one
    Fine: { str: 0, dex: -2, con: 0, na: 0 }, Diminutive: { str: 2, dex: -2, con: 0, na: 0 }, Tiny: { str: 4, dex: -2, con: 0, na: 0 },
    Small: { str: 4, dex: -2, con: 2, na: 0 }, Medium: { str: 8, dex: -2, con: 4, na: 2 }, Large: { str: 8, dex: -2, con: 4, na: 3 },
    Huge: { str: 8, dex: 0, con: 4, na: 4 }, Gargantuan: { str: 8, dex: 0, con: 4, na: 5 } };
  const sizeChange = (ch) => {
    const d = ch.d35; if (!d) return;
    const names = D.SIZES.map((x) => x.name);
    const from = D.size((d.race && d.race.size) || 'Medium').name, to = d.size ? D.size(d.size).name : from;
    let i = names.indexOf(from), j = names.indexOf(to);
    const tot = { str: 0, dex: 0, con: 0, na: 0 };
    if (i >= 0 && j >= 0 && i !== j && d.sizeAbil !== false) {
      if (j > i) for (let k = i; k < j; k++) { const st = STEP[names[k]]; for (const x in tot) tot[x] += st[x]; }
      else for (let k = i - 1; k >= j; k--) { const st = STEP[names[k]]; for (const x in tot) tot[x] -= st[x]; }
    }
    const idx = ch.features.findIndex((f) => f.id === 'sys_size_change');
    const mods = [];
    if (tot.str) mods.push({ t: 'str', v: String(tot.str), bt: 'size', op: 'add' });
    if (tot.dex) mods.push({ t: 'dex', v: String(tot.dex), bt: 'size', op: 'add' });
    if (tot.con) mods.push({ t: 'con', v: String(tot.con), bt: 'size', op: 'add' });
    if (tot.na) mods.push({ t: 'ac', v: String(tot.na), bt: 'natural', op: 'add', note: 'natural armor from size' });
    if (!mods.length) { if (idx >= 0) ch.features.splice(idx, 1); return; }
    const sz = D.size(to), sgn = (n) => (n > 0 ? '+' : '') + n;
    const desc = from + ' → ' + to + ' (3.5 size change): ' + [tot.str && 'Str ' + sgn(tot.str), tot.dex && 'Dex ' + sgn(tot.dex), tot.con && 'Con ' + sgn(tot.con), tot.na && 'natural armor ' + sgn(tot.na)].filter(Boolean).join(', ') + '. Space ' + sz.space + ', reach ' + sz.reach + ' ft (tall). Size modifiers to AC, attack, grapple and Hide apply separately.';
    const f = idx >= 0 ? ch.features[idx] : null;
    const want = { id: 'sys_size_change', name: 'Size change (' + to + ')', icon: 'upgrade', mode: 'passive', kind: 'feat', cat: 'Size', tags: ['size'], desc, mods, origin: { type: 'size', id: 'size-change' } };
    if (f) Object.assign(f, want); else ch.features.push(window.Engine.blankFeature(want));
  };
  // the player's edits to built attacks (extra damage dice, names, notes, costs) survive every rebuild
  const atkEdits = (ch, only) => {
    const ed = ch.atkEdits; if (!ed) return;
    for (const a of ch.attacks || []) {
      if(only&&!only(a))continue;const ov = ed[a.id]; if (!ov || a._edited === JSON.stringify(ov) + JSON.stringify(a.dice.length)) continue;
      if (ov.dice) a.dice = JSON.parse(JSON.stringify(ov.dice));
      else if (ov.extraDice && ov.extraDice.length) { const extra = JSON.parse(JSON.stringify(ov.extraDice)); const has = a.dice.slice(-extra.length); if (JSON.stringify(has) !== JSON.stringify(extra)) a.dice = a.dice.concat(extra); }
      Object.assign(a, JSON.parse(JSON.stringify(ov.fields || {})));
    }
    for (const a of ch.attacks || []) { const t = (a.dice || []).filter((x) => x && x.temp); const base = String(a.note || '').replace(/\s*⏳ Temporary:[^\n]*$/, ''); a.note = t.length ? (base ? base + ' ' : '') + '⏳ Temporary: ' + t.map((x) => '+' + x.d + ' (' + lasts(Number(x.left) || 0) + ' left)').join(', ') : base; }
  };
  // temporary damage dice count down with rounds and passing time, then drop off
  const lasts = (r) => (r >= 600 && r % 600 === 0 ? r / 600 + ' h' : r >= 10 && r % 10 === 0 ? r / 10 + ' min' : r + ' rd');
  const tick = (ch, rounds, events) => {
    if (!ch || !(rounds > 0)) return;
    const gone = [];
    const step = (list, owner) => { if (!Array.isArray(list)) return list; return list.filter((x) => { if (!x || !x.temp) return true; x.left = (Number(x.left) || 0) - rounds; if (x.left > 0) return true; gone.push(x.d + ' on ' + owner); return false; }); };
    for (const a of ch.attacks || []) if (!/^atk_/.test(a.id || '')) a.dice = step(a.dice, a.name);
    for (const [id, ov] of Object.entries(ch.atkEdits || {})) { const a = (ch.attacks || []).find((x) => x.id === id), nm = (ov.fields && ov.fields.name) || (a && a.name) || 'an attack'; if (ov.extraDice) ov.extraDice = step(ov.extraDice, nm); if (ov.dice) ov.dice = step(ov.dice, nm);
      if (a) a.dice = a.dice.filter((x) => !x || !x.temp || (ov.extraDice || ov.dice || []).includes(x) || (ov.extraDice || ov.dice || []).some((y) => y.d === x.d && y.temp && y.left > 0)); }
    if (gone.length && events) events.push({ type: 'toast', text: 'Temporary dice ended', sub: gone.join(', '), kind: 'fade' });
  };
  window.TempDice = { tick, lasts };
  const E = window.Engine;
  if (E && E.nextRound) { const nr = E.nextRound; E.nextRound = function (ch, events) { const r = nr.apply(this, arguments); try { tick(ch, 1, events); } catch (e) { console.warn('temp dice', e); } return r; }; }
  if (E && E.passTime) { const pt = E.passTime; E.passTime = function (ch, rounds, events) { const r = pt.apply(this, arguments); try { tick(ch, Number(rounds) || 0, events); } catch (e) { console.warn('temp dice', e); } return r; }; }
  const jackAttacks=ch=>{const item=ch.d35&&D.equipped(ch.d35).find(i=>i.srdId==='campaign-jack-fullblade'&&i.weapon);if(!item)return;const a=ch.attacks.find(x=>x.id==='atk_'+item.id);if(!a)return;
    // Canonical ability modifiers, including old imported Weapon Finesse features. Do not erase other custom edits.
    if(ch.features.some(f=>!f.off&&(f.origin?.id==='weapon-finesse'||E.tagSlug(f.name)==='weapon-finesse')))a.stat='finesse';
    if(!/@dex\.mod/.test(a.flat||''))a.flat='floor(@dex.mod*1.5)'+(item.dmgMisc?' + '+item.dmgMisc:'');
    for(const [id,name,type,reach] of [['horizontal','Horizontal Slash','slashing','1/3 current movement speed'],['vertical','Vertical Slash','slashing','2/3 current movement speed; 3 ft. line'],['thrust','Thrusting Stab','piercing','Full current movement speed']]){const fid='sys_jack_'+id;if(!ch.features.some(f=>f.id===fid))continue;const t=E.clone(a);Object.assign(t,{id:'atk_jack_'+id,fid,name,count:'1',iter:'0',noExtra:true,sys:true,reach,note:'Normal Fullblade damage + 2d6 + DEX modifier; extra technique damage does not multiply. Choose targets and resolve movement manually.',tags:[...(a.tags||[]),'technique','fullblade'],jackTechnique:true});t.dice=(t.dice||[]).map((d,i)=>i===0?{...d,type}:d);t.dice.push({d:'2d6',type,nocrit:true});ch.attacks.push(t);}
  };
  D.sync = function (ch) { try { if (ch) fix(ch); } catch (e) { /* never block a sync */ } const r = sync.apply(this, arguments); try { if (ch) sizeChange(ch); } catch (e) { console.warn('size change', e); } try { if (ch) { atkEdits(ch); jackAttacks(ch); atkEdits(ch,a=>a.jackTechnique); for(const a of ch.attacks.filter(x=>x.jackTechnique)){a.fid='sys_jack_'+a.id.slice('atk_jack_'.length);a.count='1';a.noExtra=true;} } } catch (e) { console.warn('attack edits', e); } return r; };
})();

/* 0.3.29: opt-in Kidō Shinigami supplement. Source: supplied Bleach D20 PDF pp. 16–26;
   Zero/Yuki handoff pp. 1–2. No changes to existing characters' personal abilities. */
(function(root){'use strict';
const E=root.Engine,D=root.D35,S=root.SRD,UI=root.UI,A=root.App,Sheet=root.Sheet35;
if(!E||!D||!S||!Sheet?.VIEWS)return;
const K=root.Kido29={}, ID='campaign-kido-shinigami', poolId='pgm_kido_sep', esc=UI.esc;
const base=[[0,0,0,2,2,4,4,8],[0,0,1,6,7,9,10,14],[0,1,3,11,14,17,19,28],[1,3,5,17,22,25,30,44],[3,5,7,25,32,37,44,64],[5,7,11,35,46,52,63,92],[7,11,15,46,61,69,84,122],[11,15,19,58,77,87,106,154],[15,19,23,72,95,108,131,190],[19,23,27,88,115,132,159,230],[23,27,35,106,141,159,194,282],[27,35,43,126,169,189,261,338],[35,43,51,147,198,220,271,396],[43,51,59,170,229,255,314,458],[51,59,67,195,262,292,359,524],[59,67,79,221,300,331,410,600],[67,79,91,250,341,375,466,682],[79,91,103,280,383,420,523,766],[91,103,115,311,426,466,581,852],[103,115,127,343,470,514,641,940]];
const known=[3,5,7,9,11,13,15,17,19,21,22,24,25,27,28,30,31,33,34,36];
const printed=[1,1,2,2,3,5,4,4,5,5,6,6,7,7,8,8,9,9,9,9];
const defense=[2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11];
const dice=['1d4','1d4','1d4','1d4','1d6','1d6','1d6','1d6','1d6','1d8','1d8','1d8','1d8','1d8','1d10','1d10','1d10','1d10','1d10','2d6'];
const bonus=[1,2,5,8,11,14,17,20];
const special=['Shinigami subtype (reference); Bonus Feat; Zanpakutō (reference); Alternate Form (reference); Kidō Spellcasting','Bonus Feat; Zanpakutō Awakening (reference)','Zanpakutō +1 (reference)','Zanpakutō +1 (reference)','Bonus Feat; Shikai Ability (reference)','Shunpo (reference)','Shikai Ability (reference)','Zanpakutō +2 (reference); Bonus Feat','Shikai Ability (reference)','Zanpakutō Manifestation (reference)','Final Shikai Ability (reference); Bonus Feat','Zanpakutō +3 (reference); Bankai (reference)','Shikai Ability (reference)','Bankai Ability (reference); Bonus Feat','Bonus Feat; Shikai Ability (reference)','Zanpakutō +4 (reference); Bankai Ability (reference)','Shikai Ability (reference); Bonus Feat','Bankai Ability (reference)','Shikai Ability (reference)','Bonus Feat; Zanpakutō +5 (reference); Final Bankai Ability (reference)'];
const feats=[['Kidō Spellcasting',1,'Spontaneous Charisma casting; minimum CHA 10 + spell level; save DC 10 + spell level + CHA modifier. Additional spells may be studied. The supplied PDF does not contain the complete universal spell list. Use the Kidō panel to record DM-approved known spells and costs.'],['Weapon and Armor Proficiency',1,'Proficient with simple and martial weapons and own Zanpakutō; no armor proficiency from this class. Existing weapon proficiency controls remain authoritative.'],['Shinigami subtype (reference)',1,'Source subtype choice is not automatically applied in this campaign; no change to race, death threshold or incorporeality.'],['Zanpakutō (reference)',1,'The source class has a scaling soul-bound weapon. Campaign override: keep existing personal weapons; do not grant a new sword or enhancement automatically.'],['Alternate Form (reference)',1,'Cosmetic sealed-form choice only in the source; no mechanical changes applied.'],['Zanpakutō Awakening (reference)',2,'Source awakening and masterwork at level 2; no duplicate weapon or automatic change to existing weapon.'],['Shikai Ability (reference)',5,'Source table first lists a Shikai ability at 5; release timing and personal abilities require DM approval. No automatic release granted.'],['Shunpo (reference)',6,'Source: 3 SEP, 5 ft per character level, swift or part of a move; destination visible. Reference only until approved.'],['Zanpakutō Manifestation (reference)',10,'Source: manifestation for up to one hour per character level per day. Campaign locks remain authoritative.'],['Final Shikai Ability (reference)',11,'Source last-resort attack; weapon shatters. Manual adjudication only.'],['Bankai (reference)',12,'Source second release: 20 SEP, 2 rounds per level; activation and HP restoration clauses conflict. No automatic activation, HP doubling or personal unlock.'],['Bankai Ability (reference)',14,'Source ability choice; manual and DM gated.'],['Final Bankai Ability (reference)',20,'Source final Bankai attack; manual and DM gated.']].map(([name,lvl,text])=>({name,lvl,text,reviewRequired:true}));
const table=known.map((n,i)=>({lvl:i+1,bab:'+'+Math.floor((i+1)/2),special:special[i],cols:{'Good save':String(2+Math.floor((i+1)/2)),'Poor save':String(Math.floor((i+1)/3)),'Kidō known':String(n),'Max Kidō level (printed)':String(printed[i]),'Defense bonus (optional)':String(defense[i]),'Zanpakutō damage (reference)':dice[i]}}));
const entry={id:ID,name:'Kidō Shinigami (Kido Shinigami)',kind:'base',src:'Bleach D20 3.5 — supplied PDF pp. 16–26',hd:4,skillPts:4,levels:20,bab:'poor',fort:'poor',ref:'poor',will:'poor',chooseSaves:1,chooseSkills:9,classSkills:['Craft'],table,features:feats,desc:'Optional campaign supplement. Choose one good save and nine class skills plus Craft. Charisma-based spontaneous Kidō, SEP; personal weapons and release rules are not automatically applied.'};
const oldList=S.list;S.list=function(t){const a=oldList.call(this,t);return t==='classes'?a.filter(x=>x.id!==ID).concat([entry]):a;};
const oldClass=D.classFromSRD;D.classFromSRD=function(e,L){if(e?.id!==ID)return oldClass.call(this,e,L);const c=oldClass.call(this,e,Math.max(1,Math.min(20,Math.floor(Number(L)||1))));c.name='Kidō Shinigami';c.homebrew=true;c.src='campaign-native';c.def.maxLevel=20;c.def.kido29=true;c.def.reviewRequired=true;c.def.explicitColumnMappings=true;c.def.features=E.clone(feats);c.note='Bleach D20 PDF pp. 16–26. Choose good save and nine class skills in Sheet. SEP settings in Spells. No automatic subtype, extra weapon or personal release.';return c;};
const isK=c=>c?.def?.kido29===true;
// For the simple one-class-per-side pairings in the handoff, choose the better total of each printed progression.
// Do not change the existing multiclass/epic gestalt algorithm for unrelated characters.
const oldCalc=D.calcClasses;D.calcClasses=function(d){const cc=oldCalc.call(this,d);if(!cc.gestalt||cc.level>20)return cc;const active=(d.classes||[]).filter(c=>Number(c.level)>0),a=active.filter(c=>c.side!=='B'),b=active.filter(c=>c.side==='B');if(a.length!==1||b.length!==1||!active.some(isK)||a[0].level!==b[0].level)return cc;for(const k of ['bab','fort','ref','will'])cc[k]=Math.max(...active.map(c=>D.classVal(c.def,c.level,k,c.homebrew)));return cc;};
const classes=ch=>(ch.d35?.classes||[]).filter(c=>isK(c)&&Number(c.level)>0);
const cls=ch=>classes(ch)[0];
const st=ch=>ch.d35?.pgmKido29||{};
const state=ch=>ch.d35.pgmKido29||(ch.d35.pgmKido29={});
const validInt=(v,a,b)=>Number.isInteger(Number(v))&&v!==''&&v!=null&&Number(v)>=a&&Number(v)<=b;
function progression(c,s={}){const l=Math.max(1,Math.min(20,Math.floor(Number(c.level)||1))), i=l-1;const approved=validInt(s.level6,1,9)?Number(s.level6):null;return {level:l,known:known[i],maxSpell:l===6?(approved??3):printed[i],pending:l===6&&approved===null,printed:printed[i],defense:defense[i],bonusFeats:bonus.filter(x=>x<=l).length,dice:dice[i]};}
function sepModel(ch,V){const c=cls(ch),s=st(ch);if(!c)return null;const level=D.charLevel(ch.d35);const ready=validInt(s.rating,1,8)&&['int','wis','cha'].includes(s.reiatsu)&&level>0;const score=ready?Number(V?.stats?.[s.reiatsu]?.value??10):0;const b=ready&&level<=20?base[level-1][Number(s.rating)-1]:null;const bonusSEP=ready&&level<=20&&score>=10?Math.floor(level*(Math.min(16,Math.floor(score/2))-2)/2):0;
const override=validInt(s.maxOverride,0,1000000)?Number(s.maxOverride):null;
return {level,ready:ready&&(level<=20||override!==null),base:b,bonus:bonusSEP,max:override!==null?override:b===null?0:b+bonusSEP,override,spe:validInt(s.spe,1,100)?Number(s.spe):1};}
K.progression=progression;K.sepModel=sepModel;K.entry=entry;
// Source bonus table: score 10–11 gives 1.5/level, increasing by 0.5 per two points up to 7/level at 32+.
const oldSync=D.sync;
D.sync=function(ch,...args){const d=ch?.d35;if(d)for(const c of d.classes||[])if(isK(c)){c.def.maxLevel=20; c.level=Math.max(0,Math.min(20,Math.floor(Number(c.level)||0)));}
 const r=oldSync.call(this,ch,...args);if(!d)return r;const c=cls(ch);if(!c){ch.pools=ch.pools.filter(p=>p.id!==poolId);return r;}
 const s=st(ch),pr=progression(c,s);if(s.defense===true){for(const stat of ch.stats){if(stat.id==='ac'||stat.id==='touch'||(stat.id==='ff'&&d.flags?.uncannyDodge)){stat.terms=stat.terms||[];stat.terms.push({label:'Kidō Shinigami defense (optional)',v:pr.defense});}}}
 const V=E.compute(ch),m=sepModel(ch,V);let p=ch.pools.find(x=>x.id===poolId);
 if(!p&&m.ready){p=E.blankPool({id:poolId,name:'Spiritual Energy Points',abbr:'SEP',kind:'resource',color:'#4b90cf',cur:m.max,max:String(m.max),lastMax:m.max,refresh:{rest:'full'},desc:'Bleach D20 SEP, separate from PP and Valtarran RP.'});ch.pools.push(p);}
 if(p){p.name='Spiritual Energy Points';p.abbr='SEP';p.max=String(m.max);p.refresh=m.ready?{rest:'full'}:{};p.nonSpendable=!m.ready;}
 for(const f of ch.features||[]){if(f.origin?.type!=='pgm-kido29')continue;const o=f.origin;f.costs=[{pool:poolId,amt:String(Math.ceil(Number(o.sep)/m.spe))}];}
 return r;};
// Source bonus SEP table is based on permanent or current Reiatsu as configured here. Fatigue/starvation can prevent rest recovery.
const oldRefresh=E.refresh;E.refresh=function(ch,rid,events){const p=ch.pools?.find(x=>x.id===poolId);if(rid!=='rest'||!p||!cls(ch))return oldRefresh.call(this,ch,rid,events);const blocked=st(ch).starved===true||ch.features.some(f=>f.on&&( /^(fatigued|exhausted|severely exhausted|fatal exhaustion)$/i.test(f.name)||/sys_cond_(fatigued|exhausted|severe_exhaustion|fatal_exhaustion)/.test(f.id)));const refresh=p.refresh;if(blocked)p.refresh={};try{return oldRefresh.call(this,ch,rid,events);}finally{p.refresh=refresh;}};
const spellList=ch=>ch.features.filter(f=>f.origin?.type==='pgm-kido29');
function why(ch,V,f){const c=cls(ch),s=st(ch),o=f.origin;if(!c)return 'Requires Kidō Shinigami';const p=progression(c,s),m=sepModel(ch,V);if(!m.ready)return 'Set SEP rating and Reiatsu attribute first';if(p.pending&&o.level>3)return 'Level 6 spell cap disputed: choose the approved value in Kidō settings';if(!validInt(o.level,1,9)||o.level>p.maxSpell)return 'Spell level exceeds approved class progression';if((V.stats.cha?.value||0)<10+o.level)return 'Charisma too low';if(!validInt(o.sep,0,1000000))return 'Set verified SEP cost';if(Math.ceil(o.sep/m.spe)>m.level)return 'Exceeds SEP per-action limit';if(!ch.pools.some(x=>x.id===poolId))return 'SEP pool not configured';return '';}
K.why=why;
const oldView=E.featView;E.featView=function(ch,V,f){const v=oldView.call(this,ch,V,f);if(f.origin?.type==='pgm-kido29'){const w=why(ch,V,f);if(w){v.ok=false;v.why=w;}}return v;};
const oldAct=E.activate;E.activate=function(ch,fid,ev,opts={}){const f=ch.features.find(x=>x.id===fid);if(f?.origin?.type==='pgm-kido29'){const V=E.compute(ch),w=why(ch,V,f),v=E.featView(ch,V,f);if(w||!v.ok){ev.push({type:'toast',text:w||v.why,kind:'warn'});return false;}return oldAct.call(this,ch,fid,ev,{...opts,force:false,free:false});}return oldAct.call(this,ch,fid,ev,opts);};
function panel(ch,V){const c=cls(ch);if(!c)return '';const s=st(ch),p=progression(c,s),m=sepModel(ch,V),pool=V.pools[poolId],sp=spellList(ch);const option=(arr,cur)=>arr.map(([v,n])=>'<option value="'+esc(v)+'"'+(String(cur??'')===String(v)?' selected':'')+'>'+esc(n)+'</option>').join('');const sel=(k,name,arr,cur)=>'<label class="fld"><span>'+esc(name)+'</span><select class="in" data-kido29-setting="'+k+'">'+option(arr,cur)+'</select></label>';const inp=(k,name,v,mi,ma)=>'<label class="fld"><span>'+esc(name)+'</span><input class="in" type="number" min="'+mi+'" max="'+ma+'" value="'+esc(v??'')+'" data-kido29-setting="'+k+'"></label>';const cb=(k,name,v)=>'<label class="check"><input type="checkbox" data-kido29-setting="'+k+'"'+(v?' checked':'')+'> '+esc(name)+'</label>';
 return '<section class="s35-card"><h3>Kidō Shinigami — Spiritual Energy</h3><p><b>Level '+p.level+' · '+(pool?pool.cur+' / '+pool.max:'Not configured')+' SEP</b> · '+sp.length+' / '+p.known+' level-granted known spells · Max spell level '+(p.pending?'3 (provisional; DM decision pending)':p.maxSpell)+' · '+p.bonusFeats+' cumulative class bonus feat selections</p><p>CHA-based casting · Spell save DC = '+(10+(V.stats.cha?.mod||0))+' + spell level · SEP action cap '+m.level+' actual points, efficiency '+m.spe+' · Source defense +'+p.defense+' (optional).</p>'+(p.level===6?'<p class="hint">Printed maximum spell level 5 conflicts with level 7 (4). Levels 1–3 remain usable provisionally; select the approved cap below before using higher levels.</p>':'')+sel('rating','Spiritual Energy Rating',[['','Choose (roll 1d8 or DM assign)'],...['Pathetic','Low','Average','Medium','High','Extraordinary','Extreme','Insane'].map((n,i)=>[i+1,(i+1)+' — '+n])],s.rating)+sel('reiatsu','Reiatsu attribute',[['','Choose'],['int','Intelligence'],['wis','Wisdom'],['cha','Charisma']],s.reiatsu)+sel('primary','Primary aspect',[['','Unassigned'],...['Hadō','Bakudō','Concealment','Kaidō','Other'].map(n=>[n,n])],s.primary)+sel('secondary','Secondary aspect',[['','Unassigned'],...['Hadō','Bakudō','Concealment','Kaidō','Other'].map(n=>[n,n])],s.secondary)+inp('spe','Spiritual Pressure Efficiency (default 1)',s.spe??1,1,100)+inp('maxOverride','DM total SEP override (blank = table; needed above level 20)',s.maxOverride,0,1000000)+(p.level===6?sel('level6','DM-approved level 6 spell cap',[['','Not decided'],...[1,2,3,4,5,6,7,8,9].map(n=>[n,n])],s.level6):'')+cb('defense','Enable source defense bonus (not flat-footed unless uncanny dodge)',s.defense)+cb('starved','Starved: block SEP rest recovery',s.starved)+'<details><summary>Source progression (levels 1–20)</summary><table class="t35"><thead><tr><th>Lvl</th><th>BAB</th><th>Good/Poor</th><th>Known</th><th>Max spell*</th><th>Defense</th><th>Weapon*</th></tr></thead><tbody>'+table.map((r,i)=>'<tr><td>'+r.lvl+'</td><td>'+r.bab+'</td><td>'+r.cols['Good save']+' / '+r.cols['Poor save']+'</td><td>'+known[i]+'</td><td>'+printed[i]+(i===5?'*':'')+'</td><td>'+defense[i]+'</td><td>'+dice[i]+'</td></tr>').join('')+'</tbody></table><p class="hint">*Printed level 6 cap conflicts with level 7. Weapon stats are reference only.</p></details><p class="hint">Source pp. 16–26. Aspects are preferences, not restrictions. No automatic subtype, Zanpakutō, Shikai or Bankai. Choose the good save on the Classes page; select nine extra class skills on Skills. Spell list absent from supplied PDF: add only verified spells. Effects resolve manually unless separately configured.</p><button class="btn sm" data-kido29="add">Add verified known Kidō</button>'+sp.map(f=>'<div class="row35"><span class="grow">'+esc(f.name)+' · level '+f.origin.level+' · '+Math.ceil(f.origin.sep/m.spe)+' SEP · DC '+(10+f.origin.level+(V.stats.cha?.mod||0))+'</span><button class="btn sm" data-a="use" data-id="'+esc(f.id)+'">Cast</button><button class="mini-btn" data-kido29="remove" data-id="'+esc(f.id)+'">×</button></div>').join('')+'</section>';}
K.panel=panel;const oldPanel=Sheet.VIEWS.spells;Sheet.VIEWS.spells=(ch,V)=>panel(ch,V)+oldPanel(ch,V);
function addSpell(ch){const c=cls(ch);if(!c)return;const p=progression(c,st(ch));const mo=UI.modal({title:'Add verified Kidō',cls:'narrow',body:'<p class="hint">Enter source-verified values; the supplied PDF does not contain a complete spell list. This records costs and casting only. Use your existing damage/healing controls for effects.</p><label class="fld"><span>Name</span><input id="k29name" class="in"></label><label class="fld"><span>Spell level (1–9)</span><input id="k29level" class="in" type="number" min="1" max="9"></label><label class="fld"><span>Base SEP cost</span><input id="k29cost" class="in" type="number" min="0"></label><label class="fld"><span>Action</span><select id="k29action" class="in"><option value="">Manual / not specified</option><option>standard</option><option>move</option><option>swift</option><option>immediate</option><option>fullround</option><option>free</option></select></label><label class="fld"><span>Source and effects</span><textarea id="k29desc" class="in"></textarea></label><label class="check"><input id="k29study" type="checkbox"> Additional studied or DM-approved bonus spell</label>',footer:'<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="k29save">Add</button>'});mo.querySelector('#k29save').onclick=()=>{if(A.ch!==ch)return;const get=id=>mo.querySelector('#k29'+id);const name=get('name').value.trim(),l=get('level').value,sep=get('cost').value,desc=get('desc').value.trim(),action=get('action').value,study=get('study').checked;if(!name||!desc||!validInt(l,1,9)||!validInt(sep,0,1000000)||!p.maxSpell||Number(l)>p.maxSpell)return UI.toast({text:'Enter name, verified source/effects, legal spell level and SEP cost',kind:'warn'});if(spellList(ch).some(f=>f.name.toLowerCase()===name.toLowerCase()))return UI.toast({text:'Already known',kind:'warn'});if(!study&&spellList(ch).filter(f=>!f.origin.study).length>=p.known)return UI.toast({text:'Level-granted known spell limit reached',kind:'warn'});if((E.compute(ch).stats.cha?.value||0)<10+Number(l))return UI.toast({text:'Charisma too low to learn this spell',kind:'warn'});UI.closeModal();A.edit(c=>{c.features.push(E.blankFeature({name,mode:'action',kind:'ability',cat:'Kidō',action,desc,icon:'magic-swirl',tags:['kido','spiritual'],origin:{type:'pgm-kido29',level:Number(l),sep:Number(sep),study}}));});};}
document.addEventListener('change',ev=>{const el=ev.target,k=el.dataset?.kido29Setting,ch=A.ch;if(!k||!cls(ch))return;const v=el.type==='checkbox'?el.checked:el.value;const ranges={rating:[1,8],spe:[1,100],maxOverride:[0,1000000],level6:[1,9]};if(ranges[k]&&v!==''&&!validInt(v,...ranges[k]))return UI.toast({text:'Invalid value',kind:'warn'});A.edit(c=>{const s=state(c);if(v==='')delete s[k];else s[k]=ranges[k]?Number(v):v;});});
document.addEventListener('click',async ev=>{const b=ev.target.closest('[data-kido29]'),ch=A.ch;if(!b||!cls(ch))return;if(b.dataset.kido29==='add')addSpell(ch);else if(b.dataset.kido29==='remove'){const f=spellList(ch).find(f=>f.id===b.dataset.id);if(f&&await UI.confirm('Remove '+f.name+'?','Remove this known Kidō entry only.','Remove')&&A.ch===ch)A.edit(c=>{c.features=c.features.filter(x=>x.id!==f.id);});}});
})(window);


/* 0.3.30 — migrate campaign's full-rest rule without overwriting other settings. */
(function(){'use strict';const D=window.D35,R=window.CampaignRules35,old=D.sync;
D.sync=function(ch,...args){if(ch?.d35){ch.d35.flags=ch.d35.flags||{};ch.d35.flags.house=R.normalizeFullRest(ch.d35.flags.house);}return old.call(this,ch,...args);};
})();
