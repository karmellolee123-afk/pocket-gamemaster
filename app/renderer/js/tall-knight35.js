/* Tall Knight preview 1: additive extension, original source text is authoritative. */
(function(){'use strict';
const E=window.Engine,D=window.D35,FX=window.FX35;
if(!E||!D||!FX||window.TallKnight35)return;
const M=window.TallKnight35={version:1};
const knight=x=>x.def?.tallKnightVersion===1;
const prefix='tk35_';
const poolId=x=>prefix+E.slug(x.c.id||x.c.key||x.c.name)+'_challenge';
const canonical=s=>String(s).toLowerCase().replace(/[’]/g,"'").replace(/\s+\+?\d.*$/,'').trim();
const rank=(L,rows)=>rows.filter(r=>r[0]<=L).at(-1)?.[1]||0;
M.challengeMax=(L,cha)=>Math.max(1,Math.floor(L/2)+Math.max(0,cha));
M.moveUses=L=>rank(L,[[4,1],[8,2],[12,3],[16,4],[20,5],[21,6]]);
M.majorAura=L=>rank(L,[[2,1],[7,2],[14,3],[20,4],[22,5],[28,6],[35,7],[40,8]]);
// Existing pool cleanup is unaware of extensions. Preserve only our own pool across sync.
const sync=D.sync;D.sync=function(ch){if(!ch.d35)return sync.apply(this,arguments);const keep=new Set(D.calcClasses(ch.d35).list.filter(knight).map(poolId));ch.pools=ch.pools.filter(p=>!p.id.startsWith(prefix)||keep.has(p.id));for(const p of ch.pools)if(keep.has(p.id))p.sys=false;try{return sync.apply(this,arguments);}finally{for(const p of ch.pools)if(keep.has(p.id))p.sys=true;}};
// Apply armor mastery only when armor, not encumbrance, is the cause of the movement penalty.
const pre=FX.preflags;FX.preflags=function(ch,d,cc){const fl=pre.apply(this,arguments);const armor=D.armorWorn(d);if(armor&&D.loadInfo(ch,null).cat==='light'&&cc.list.some(x=>knight(x)&&(armor.armor.kind==='medium'&&x.L>=4||armor.armor.kind==='heavy'&&x.L>=9)))fl.noArmorSlow=true;return fl;};
FX.extraFeatures=FX.extraFeatures||[];FX.extraFeatures.push((ch,d,cc,add,want)=>{
for(const x of cc.list.filter(knight)){
 const L=x.L,id=poolId(x),key='c'+x.i+'_tk35_',cat=x.c.name||'Tall Knight';
 const source=name=>x.def.features.find(f=>canonical(f.name)===canonical(name))?.text||'';
 let p=ch.pools.find(q=>q.id===id);if(!p){p=E.blankPool({id,cur:99999,color:'#b59a61'});ch.pools.push(p);}
 Object.assign(p,{name:"Knight's Challenge",abbr:'KC',max:'max(1, floor('+L+'/2)+max(0,@cha.mod))',refresh:{dawn:'full'},sys:true,hud:true,desc:'Shared challenge uses per day. DM confirms lawful status and target eligibility.'});
 const addFeature=(slug,name,mode,action,opts={})=>{
  // Replace generated reference card for the same named ability, keeping only one actionable version.
  const old=want.find(f=>f.origin?.type==='class'&&f.id.startsWith('sys_c'+x.i+'_')&&canonical(f.name)===canonical(name));
  const o=Object.assign({name,mode,action,cat,kind:'ability',tags:['class','tall-knight'],desc:source(name)+'\n\nTarget eligibility, effects on other creatures and DM adjudication remain manual.'},opts);
  if(old)Object.assign(old,o);else add(key+slug,o,{type:'class',id:'tall-knight:'+slug,hb:true});
 };
 if(L>=2){
  const entry=window.SRD?.get('feats','mounted-combat');
  if(entry&&!ch.features.some(f=>!f.origin?.sys&&f.origin?.type==='feat'&&f.origin?.id==='mounted-combat')&&!want.some(f=>f.origin?.type==='feat'&&f.origin?.id==='mounted-combat')){
   const feat=FX.featFeature(entry);add(key+'mounted',feat,Object.assign({},feat.origin,{grantedBy:x.c.id}));
  }
 }
 const cost=[{pool:id,amt:'1'}],duration={v:'5+max(0,@cha.mod)',u:'rounds'};
 const challenge=(slug,name,lv,action,mode='action',extra={})=>{if(L>=lv)addFeature(slug,name,mode,action,Object.assign({costs:cost},extra));};
 challenge('fight','Fighting Challenge',1,'swift','toggle',{dur:duration});
 challenge('mettle','Test of Mettle',4,'swift','toggle',{dur:duration,desc:source('Test of Mettle')+'\nSave DC: 10 + floor('+L+'/2) + CHA modifier. Target saves and targeting restrictions are manual.'});
 challenge('call','Call to Battle',8,'swift');challenge('daunt','Daunting Challenge',12,'swift','action',{desc:source('Daunting Challenge')+'\nSave DC: 10 + floor('+L+'/2) + CHA modifier. Target saves manual.'});
 challenge('loyalty','Bond of Loyalty',16,'free','action',{uses:{max:'1',per:'round'}});
 challenge('beyond','Loyal Beyond Death',20,'','action',{desc:source('Loyal Beyond Death')+'\nConfirm body intact and HP threshold manually each round; survival and death adjudication are manual.'});
 addFeature('minor','Minor Aura','toggle','swift',{kind:'stance',desc:source('Minor Aura')+'\nRecord the chosen aura manually. No automatic party or self bonuses.'});
 if(L>=2)addFeature('major','Major Aura','toggle','swift',{kind:'stance',desc:source('Major Aura')+'\nCurrent magnitude +'+M.majorAura(L)+'. Record chosen aura manually; apply bonuses only to eligible rolls.'});
 if(L>=32)addFeature('major2','Major Aura (second slot)','toggle','swift',{kind:'stance',desc:'Aura Mastery permits a second major aura. Current magnitude +'+M.majorAura(L)+'. Choose effect and eligible recipients manually.'});
 if(L>=4)addFeature('move','Grant Move Action','action',L>=30?'swift':'standard',{uses:{max:String(M.moveUses(L)),per:'dawn'}});
 if(L>=6)addFeature('shield','Shield Ally','toggle','immediate',{dur:{v:'1',u:'rounds'},desc:source('Shield Ally')+'\n'+(L>=38?source('Shield Ally (Perfect)'):L>=28?source('Shield Ally (Mass)'):L>=14?source('Improved Shield Ally'):'')+'\nDamage redirection is manual.'});
 if(L>=18)addFeature('gallant','Gallant Nature','action','',{uses:{max:'1',per:'dawn'}});
 if(L>=39){addFeature('rally','Eternal Rally','action','',{uses:{max:'1',per:'encounter'}});addFeature('immortal','Immortal Defender','toggle','',{uses:{max:'1',per:'encounter'},dur:{v:'5',u:'rounds'},desc:source('Immortal Defender')+'\nConfirm triggering HP and set HP to 1 manually; fast healing is manual.'});}
 // Explicit ability for the currently calculated save DC, not an automatic target roll.
 if(L>=4)addFeature('dc','Challenge save DC','passive','',{desc:'Test of Mettle / Daunting Challenge / Overwhelming Presence: 10 + floor('+L+'/2) + CHA modifier.',mods:[]});
}
});
})();
