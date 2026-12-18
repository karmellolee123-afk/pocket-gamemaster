/* Portable, non-destructive character and homebrew recovery. No machine credentials or settings exported. */
(function(root){'use strict';
const R=root.Recovery={};
const kinds=['classes','races','feats','spells','items','rules'];
const clone=x=>JSON.parse(JSON.stringify(x));
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const safeId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
const nameKey=x=>String(x||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const canonical=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canonical).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
const eq=(a,b)=>canonical(a)===canonical(b);
const charContent=c=>{const x=clone(c);delete x.updatedAt;delete x.touched;return x;};
const limit=45*1024*1024;
R.snapshot=(characters,library)=>({format:'pocket-gamemaster-recovery',version:1,createdAt:new Date().toISOString(),characters:clone(characters.filter(c=>!c.sample||c.touched)),library:Object.fromEntries(kinds.map(k=>[k,clone(library[k]||[])]))});
R.encode=s=>{const text=JSON.stringify(s);if(new TextEncoder().encode(text).length>limit)throw Error('Recovery file exceeds 45 MB. Export large characters individually.');return text;};
R.decode=text=>{
 if(typeof text!=='string'||text.length>limit)throw Error('Recovery file exceeds 45 MB.');
 const s=JSON.parse(text,(k,v)=>{if(['__proto__','constructor','prototype'].includes(k))throw Error('Unsafe object key in recovery file.');return v;});
 if(!obj(s)||s.format!=='pocket-gamemaster-recovery'||s.version!==1||!Array.isArray(s.characters)||!obj(s.library))throw Error('Not a supported Pocket Gamemaster recovery file.');
 const seen=new Set();for(const c of s.characters){if(!obj(c)||!safeId(c.id)||typeof c.name!=='string'||!Array.isArray(c.stats)||!Array.isArray(c.features)||!Array.isArray(c.pools)||!Array.isArray(c.attacks)||seen.has(c.id))throw Error('Invalid or duplicate character in recovery file.');seen.add(c.id);}
 for(const k of kinds){if(!Array.isArray(s.library[k]))throw Error('Missing library category: '+k);const names=new Set();for(const e of s.library[k]){if(!obj(e)||typeof e.name!=='string'||!nameKey(e.name)||names.has(nameKey(e.name)))throw Error('Invalid or duplicate '+k+' entry.');if(k==='classes'&&!obj(e.def))throw Error('Missing class definition for '+e.name);if(k==='races'&&!obj(e.race))throw Error('Missing race definition for '+e.name);if(k==='items'&&!obj(e.item))throw Error('Missing item definition for '+e.name);names.add(nameKey(e.name));}}
 return s;
};
R.plan=(snapshot,characters,library,makeId)=>{
 const existing=new Map(characters.map(c=>[c.id,c])),used=new Set([...existing.keys(),...snapshot.characters.map(c=>c.id)]);const adds=[],copies=[],skipped=[],conflicts=[],libraryAdds=[],librarySkipped=[];
 const next=Object.fromEntries(kinds.map(k=>[k,clone(library[k]||[])]));const baseLibrary=clone(next);
 for(const c of snapshot.characters){const old=existing.get(c.id);if(old&&eq(charContent(old),charContent(c))){skipped.push(c.name);continue;}const n=clone(c);n.sample=false;n.touched=true;if(old){let id;for(let i=0;i<100;i++){id=makeId();if(safeId(id)&&!used.has(id))break;id=null;}if(!id)throw Error('Could not allocate a new character ID.');used.add(id);n.id=id;n.name+=' (recovered copy)';copies.push(n.name);}adds.push(n);}
 for(const k of kinds){const map=new Map(next[k].map(e=>[nameKey(e.name),e]));for(const e of snapshot.library[k]){const old=map.get(nameKey(e.name));if(old){if(eq(old,e))librarySkipped.push(k+': '+e.name);else conflicts.push(k+': '+e.name);continue;}next[k].push(clone(e));map.set(nameKey(e.name),e);libraryAdds.push(k+': '+e.name);}}
 return {adds,copies,skipped,conflicts,libraryAdds,librarySkipped,library:next,baseLibrary};
};
R.apply=async(plan,api)=>{
 // Save each new character before registering it with the active roster. Existing characters are never overwritten.
 const saved=[],oldLibrary=clone(api.library());let libraryWritten=false;if(!eq(oldLibrary,plan.baseLibrary))throw Error('The library changed during review. Open the recovery file again.');if(api.exists&&plan.adds.some(c=>api.exists(c.id)))throw Error('A character ID changed during review. Open the recovery file again.');
 try{for(const c of plan.adds){await api.save(c);saved.push(c);}if(plan.libraryAdds.length){await api.saveLibrary(plan.library);libraryWritten=true;}api.register(saved);return {characters:saved.length,library:plan.libraryAdds.length};}
 catch(error){const failures=[];if(libraryWritten)try{await api.saveLibrary(oldLibrary);}catch(e){failures.push('library');}for(const c of saved.reverse())try{await api.remove(c.id);}catch(e){failures.push(c.name);}throw Error('Recovery stopped: '+(error.message||error)+(failures.length?'. Rollback could not remove: '+failures.join(', '):'. No existing entries were replaced.'));}
};
if(!root.UI||!root.App)return;
const UI=root.UI,App=root.App,PG=root.PG,E=root.Engine,HB=root.Homebrew,esc=UI.esc;
const toast=(text,sub,kind='gold')=>UI.toast({text,sub,kind});
let busy=false;
R.export=async()=>{if(busy)return;busy=true;try{const s=R.snapshot(App.allChars(),HB.data);const text=R.encode(s);const r=await PG.files.saveText({name:'Pocket-Gamemaster-Recovery-'+new Date().toISOString().slice(0,10)+'.json',text,kind:'json'});if(r?.ok)toast('Recovery file exported',s.characters.length+' characters and '+kinds.reduce((n,k)=>n+s.library[k].length,0)+' library entries.');}catch(e){toast('Could not export recovery file',e.message,'bad');}finally{busy=false;}};
R.open=async()=>{if(busy)return;busy=true;try{const f=await PG.files.openText({kind:'json'});if(!f)return;const s=R.decode(f.text);const plan=R.plan(s,App.allChars(),HB.data,()=>E.uid('c'));
 // Validate mechanics using the existing normalization and calculation paths, before any writes.
 for(const c of plan.adds){E.normalize(c);if(c.d35)root.D35.sync(c);E.compute(c);}
 const detail=(label,entries)=>entries.length?'<details class="recovery-detail"><summary>'+esc(label)+' ('+entries.length+')</summary><ul>'+entries.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul></details>':'';
 const html='<p>Review the changes before importing. Existing characters and library entries are never replaced.</p><div class="ws-metrics"><div class="ws-metric"><small>Characters to add</small><b>'+plan.adds.length+'</b></div><div class="ws-metric"><small>Library entries to add</small><b>'+plan.libraryAdds.length+'</b></div></div>'+detail('Existing character IDs — recover as separate copies',plan.copies)+detail('Identical characters skipped',plan.skipped)+detail('New library entries',plan.libraryAdds)+detail('Identical library entries skipped',plan.librarySkipped)+detail('Conflicting library entries — keep current version',plan.conflicts)+(plan.conflicts.length?'<p class="hint">Recovered characters retain their saved mechanics. Conflicting source entries remain in the recovery file for manual review.</p>':'');
 const m=UI.modal({title:'Review recovery file',icon:'scroll-unfurled',cls:'wide',body:html,footer:'<button class="btn ghost" data-close>Cancel</button><span class="grow"></span><button class="btn primary" id="recoveryApply" '+(!plan.adds.length&&!plan.libraryAdds.length?'disabled':'')+'>Import new entries</button>'});
 m.querySelector('#recoveryApply').onclick=async()=>{if(busy)return;busy=true;UI.closeModal();try{const result=await R.apply(plan,{library:()=>HB.data,exists:id=>App.allChars().some(c=>c.id===id),save:async c=>{if(await PG.store.save(c.id,JSON.stringify(c))!==true)throw Error('Character save failed.');},remove:id=>PG.store.remove(id),saveLibrary:async data=>{await PG.settings.set({homebrew:data});HB.load(data);},register:cs=>App.registerRecovered(cs)});toast('Recovery complete',result.characters+' characters and '+result.library+' library entries added.');if(plan.adds.length)App.openChar(plan.adds[0].id);else App.render();}catch(e){toast('Recovery failed',e.message,'bad');}finally{busy=false;}};
 }catch(e){toast('Cannot read recovery file',e.message,'bad');}finally{busy=false;}};
})(typeof window!=='undefined'?window:globalThis);
