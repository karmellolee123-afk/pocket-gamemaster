/* Library provenance and three-way updates. No generated code or implicit rule execution. */
(function(root){'use strict';
const R=root.LibraryRevisions={};
const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const canonical=v=>v===undefined?'undefined':v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
const eq=(a,b)=>canonical(a)===canonical(b);
const key=v=>String(v||'').normalize('NFKC').toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
R.key=(kind,name)=>kind+':'+key(name);
const featureKind=k=>k==='feats'?'feat':'spell';
R.fields=(kind,entry)=>{
 if(kind==='classes')return {name:entry.name,def:clone(entry.def),note:entry.note||''};
 if(kind==='races'){const r=clone(entry.race||{});delete r.homebrew;delete r.libraryLink;return {name:r.name||entry.name,race:r};}
 if(kind==='items'){const item=clone(entry.item||{name:entry.name,desc:entry.text||''});delete item.id;delete item.qty;delete item.equipped;return item;}
 const explicit=!!entry.automation, text=(kind==='spells'&&entry.level!=null?'Level '+entry.level+'. ':'')+(entry.text||'');
 const mods=explicit?(entry.automation==='manual'?[]:clone(entry.mods||[])):root.FX35.parseMods(entry.bonusText||entry.text||'');
 return {name:entry.name,desc:text,mods,mode:explicit?(entry.automation==='manual'?'passive':entry.mode||'passive'):(kind==='spells'?(entry.buff?'toggle':'action'):'passive'),action:entry.automation==='manual'?'':entry.action||(kind==='spells'?'standard':''),costs:explicit&&entry.automation!=='manual'?clone(entry.costs||[]):[],dur:explicit&&entry.automation!=='manual'?clone(entry.dur||{v:'',u:'rounds'}):{v:'',u:'rounds'},level:entry.level??null};
};
R.project=(kind,obj,fields)=>{if(kind==='races'){const race=clone(obj);delete race.libraryLink;delete race.homebrew;return {name:obj.name,race};}const out={};for(const k of Object.keys(fields)){if(k==='level'&&(kind==='spells'||kind==='feats'))out[k]=obj.origin?.level??null;else out[k]=clone(obj[k]);}return out;};
R.link=(kind,obj,entry)=>{const fields=R.fields(kind,entry);if(kind==='races'){const r=clone(obj);delete r.homebrew;delete r.libraryLink;fields.race=r;fields.name=obj.name;}obj.libraryLink={id:R.key(kind,entry.name),base:R.project(kind,obj,fields)};return obj;};
R.instances=(characters,kind,entry)=>{const id=R.key(kind,entry.name),out=[];for(const c of characters){if(!c.d35)continue;const a=kind==='classes'?c.d35.classes:kind==='races'?[c.d35.race]:kind==='items'?c.d35.gear?.items:c.features;for(const o of a||[]){if(!o)continue;const linked=o.libraryLink?.id===id;const legacy=!o.libraryLink&&key(o.name)===key(entry.name)&&((kind==='classes'&&(o.src==='library'||o.homebrew&&o.def?.sourceText&&entry.def?.sourceText))||((kind==='feats'||kind==='spells')&&o.origin?.lib&&o.origin.type===featureKind(kind)));if(linked||legacy)out.push({c,o,legacy});}}return out;};
// Merge individual object fields; arrays are atomic where ordering and identity are ambiguous.
function merge3(base,local,incoming,path,conflicts){
 if(eq(base,incoming))return clone(local);if(eq(local,base)||eq(local,incoming))return clone(incoming);
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 if(obj(base)&&obj(local)&&obj(incoming)){const out={};for(const k of new Set([...Object.keys(base),...Object.keys(local),...Object.keys(incoming)])){const v=merge3(base[k],local[k],incoming[k],[...path,k],conflicts);if(v!==undefined)out[k]=v;}return out;}
 conflicts.push({field:path.join('.'),path,local:clone(local),incoming:clone(incoming)});return clone(local);
}
function setPath(obj,path,v){let target=obj;for(const k of path.slice(0,-1)){if(!target[k]||typeof target[k]!=='object')target[k]={};target=target[k];}const k=path.at(-1);if(v===undefined)delete target[k];else target[k]=clone(v);}
R.plan=(kind,oldEntry,newEntry,characters)=>{if(!oldEntry||kind==='rules')return [];const old=R.fields(kind,oldEntry),next=R.fields(kind,newEntry);return R.instances(characters,kind,oldEntry).map(({c,o,legacy})=>{const baseline={...old,...(o.libraryLink?.base||{})},current=R.project(kind,o,{...baseline,...next}),patch={},conflicts=[];for(const k of Object.keys(next)){if(eq(baseline[k],next[k]))continue;const v=merge3(baseline[k],current[k],next[k],[k],conflicts);if(!eq(v,current[k]))patch[k]=v;}
if(kind==='classes'&&!eq(baseline.def,next.def)&&Number(o.level)>Number(next.def?.maxLevel||Infinity)){for(let j=conflicts.length-1;j>=0;j--)if(conflicts[j].path[0]==='def')conflicts.splice(j,1);conflicts.push({field:'def',path:['def'],local:o.def,incoming:next.def,reason:'New maximum is below the character level; keep the local definition or adjust the level first.'});delete patch.def;}
return {kind,c,o,patch,conflicts,next,legacy,newEntry};});};
R.apply=(plans,choice={})=>{const touched=new Set();for(let i=0;i<plans.length;i++){const p=plans[i];for(const v of p.conflicts){const pick=choice[i]?.[v.field];if(pick!=='local'&&pick!=='incoming')throw Error('Unresolved conflict: '+p.c.name+' / '+v.field);if(pick==='incoming'&&v.reason)throw Error(v.reason);}}
for(let i=0;i<plans.length;i++){const p=plans[i],patch=clone(p.patch);for(const v of p.conflicts)if(choice[i]?.[v.field]==='incoming'){const top=v.path[0];if(v.path.length>1&&!(top in patch))patch[top]=R.project(p.kind,p.o,p.next)[top];setPath(patch,v.path,v.incoming);}for(const [k,v] of Object.entries(patch)){if(p.kind==='races'&&k==='race'){const link=p.o.libraryLink;for(const a of Object.keys(p.o))delete p.o[a];Object.assign(p.o,clone(v),{homebrew:true,libraryLink:link});}else if(k==='level'&&(p.kind==='spells'||p.kind==='feats')){p.o.origin=p.o.origin||{};p.o.origin.level=v;}else p.o[k]=clone(v);}p.o.libraryLink={id:R.key(p.kind,p.newEntry.name),base:clone(p.next)};touched.add(p.c);}return [...touched];};
})(typeof window!=='undefined'?window:globalThis);
