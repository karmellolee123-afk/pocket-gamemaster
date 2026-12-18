import { numberedNames } from './token-library.mjs';
/* PGM scene roster preview. Imported by link.mjs; never sends through the world socket. */
// Only actual same-origin Foundry artwork; never emit active markup or external image URLs.
export function artURL(src) {
  if (!src || typeof src !== 'string' || src.length > 2048) return '';
  try {const u=new URL(src,document.baseURI);return u.origin===window.location.origin && ['http:','https:'].includes(u.protocol) && !u.username && !u.password ? u.href : '';} catch {return '';}
}
export function portraitHTML(t, name, safe) {
  const url=artURL(t?.texture?.src || t?.img || '');
  return '<span style="display:inline-flex;align-items:center;gap:5px">'+(url?'<img src="'+safe(url)+'" alt="" width="40" height="40" style="object-fit:contain;border:0">':'')+'<b>'+safe(name)+'</b></span>';
}
// Larger, bounded image on demand. Only same-origin artwork and raster data are returned.
export function largePortrait(src){
 const url=artURL(src);if(!url)return Promise.reject(Error('No local artwork available.'));
 return new Promise((resolve,reject)=>{const img=new Image();let done=false;
 const finish=(error,data)=>{if(done)return;done=true;clearTimeout(timer);img.onload=img.onerror=null;if(error)reject(Error(error));else resolve(data);};
 const timer=setTimeout(()=>finish('Artwork request timed out.'),6000);
 img.onerror=()=>finish('Unable to load artwork.');
 img.onload=()=>{if(done)return;try{const w=img.naturalWidth,h=img.naturalHeight;if(!w||!h)throw Error('Empty artwork.');
 for(const size of [512,384,256,128]){const ratio=Math.min(1,size/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*ratio));c.height=Math.max(1,Math.round(h*ratio));const ctx=c.getContext('2d');ctx.drawImage(img,0,0,c.width,c.height);const data=c.toDataURL('image/webp',.9);if(data.length<=300000&&/^data:image\/(?:webp|png);base64,[A-Za-z0-9+/=]+$/.test(data)){finish('',data);return;}}
 throw Error('Artwork exceeds transfer limit.');}catch(e){finish(e.message||'Unable to render artwork.');}};
 img.src=url;
 });
}
export function installSceneLink(send) {
  // Thumbnail cache is memory-only; never write images to character saves or world flags.
  const thumbs=new Map();let inFlight=0;
  function thumb(src) {
    const url=artURL(src);if(!url)return '';
    if(thumbs.has(url))return thumbs.get(url)||'';
    if(inFlight>=6)return '';
    if(thumbs.size>=512)thumbs.delete(thumbs.keys().next().value);
    thumbs.set(url,'');inFlight++;
    const img=new Image();let done=false;
    const finish=(data='')=>{if(done)return;done=true;clearTimeout(timeout);inFlight--;if(thumbs.has(url))thumbs.set(url,data);schedule();};
    const timeout=setTimeout(()=>finish(),6000);
    img.onload=()=>{if(done)return;try {const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d');const w=img.naturalWidth,h=img.naturalHeight,ratio=64/Math.max(w,h);if(!w||!h)throw Error('empty image');ctx.drawImage(img,(64-w*ratio)/2,(64-h*ratio)/2,w*ratio,h*ratio);let data=c.toDataURL('image/webp',.76);if(!/^data:image\/(webp|png);base64,/.test(data)||data.length>12000)data='';finish(data);}catch{finish();}};
    img.onerror=()=>finish();img.src=url;return '';
  }
  let timer, last = '', queue = Promise.resolve();
  const gm = () => !!game.user?.isGM;
  const worldKey = () => `${window.location.origin}|${game.world.id}`;
  const number = v => v!==null&&v!==undefined&&v!==''&&['number','string'].includes(typeof v)&&Number.isFinite(Number(v))?Number(v):null;
  const get = (a,p) => foundry.utils.getProperty(a,p);
  function snapshot(force = false) {
    if (!gm()) return;
    const scene = canvas?.ready ? canvas.scene : null;
    let portraitBudget=1800000;
    const tokens = scene ? Array.from(scene.tokens, t => {
      const a = t.actor, hp = get(a || {}, 'system.attributes.hp') || {};
      const cb = game.combat?.combatants?.find(c => c.tokenId === t.id && (c.sceneId || c.token?.parent?.id || game.combat.scene?.id) === scene.id);
      const pc = !!a && game.users.some(u => !u.isGM && (u.character?.id === t.actorId || (a.type === 'character' && a.testUserPermission?.(u,'OWNER'))));
      const pic=thumb(t.texture?.src||a?.img);const portrait=pic.length<=portraitBudget?pic:'';portraitBudget-=portrait.length;
      return { portrait, id:t.id, name:t.name, actorId:t.actorId || '', actorName:a?.name || '', actorType:a?.type || '', art:t.texture?.src || '', linked:!!t.actorLink, player:pc, hidden:!!t.hidden,
        hp:number(hp.value), max:number(hp.max), temp:number(hp.temp)||0, ac:number(get(a||{},'system.attributes.ac.normal.total')??get(a||{},'system.attributes.ac.normal.value')??get(a||{},'system.attributes.ac.value')), statuses:a?.statuses ? [...a.statuses].map(String) : [], initiative:number(cb?.initiative), defeated:!!cb?.isDefeated };
    }) : [];
    const c = game.combat; const same = c && (c.scene?.id || c.scene) === scene?.id;
    const message = {type:'pgm-scene-roster', world:worldKey(), sceneId:scene?.id || '', sceneName:scene?.name || '', tokens, controlledIds:(canvas?.tokens?.controlled||[]).map(t=>t.id), targetIds:[...(game.user.targets || [])].filter(t=>t.document?.parent?.id === scene?.id).map(t=>t.id), combat:same?{id:c.id,started:!!c.started,round:c.round,turn:c.turn,tokenId:c.combatant?.tokenId||'',members:[...c.combatants].map(x=>x.tokenId)}:null};
    const key = JSON.stringify(message);
    if (force || key !== last) { last = key; send(message); }
  }
  function schedule() { if (!gm()) return; clearTimeout(timer); timer = setTimeout(() => snapshot(),120); }
  for (const hook of ['controlToken','targetToken','canvasReady','canvasTearDown','createToken','updateToken','deleteToken','updateActor','createActor','deleteActor','createActiveEffect','updateActiveEffect','deleteActiveEffect','createCombatant','updateCombatant','deleteCombatant','updateCombat','deleteCombat','updateUser','createItem','updateItem','deleteItem']) Hooks.on(hook,schedule);
  // Reconcile synthetic actor changes even if a system does not fire a conventional hook.
  Hooks.once('ready', () => { if (gm()) setInterval(() => snapshot(),3000); });
  async function changeHp(m) {
    let error = '';
    try {
      if (!gm()) throw Error('GM only.');
      const scene = canvas?.ready ? canvas.scene : null;
      if (!scene || m.world !== worldKey() || m.sceneId !== scene.id) throw Error('Scene changed; refresh the roster.');
      const t = scene.tokens.get(m.tokenId), a = t?.actor;
      if (!t || !a || t.actorLink || !a.isOwner) throw Error('Use an independent, unlinked actor token with HP.');
      const pc = game.users.some(u => !u.isGM && (u.character?.id === t.actorId || (a.type === 'character' && a.testUserPermission?.(u,'OWNER'))));
      if (pc) throw Error('Use the existing player character sync.');
      const hp = get(a,'system.attributes.hp');
      if (!hp || number(hp.value) === null || number(hp.max) === null || hp.max <= 0) throw Error('No usable Foundry HP.');
      if (!Number.isSafeInteger(m.delta) || !m.delta || Math.abs(m.delta)>100000000) throw Error('Invalid HP adjustment.');
      if (m.expected !== hp.value) throw Error('HP changed in Foundry; try again with the refreshed value.');
      const value = Math.min(hp.max,hp.value+m.delta);
      await a.update({'system.attributes.hp.value':value},{pocketGamemaster:true});
      if (get(t.actor,'system.attributes.hp.value') !== value) throw Error('The game system adjusted or rejected the requested HP.');
    } catch(e) { error = String(e.message || e); }
    snapshot(true);
    if (gm()) send({type:'pgm-scene-result',requestId:m.requestId,ok:!error,error});
  }
  const processed = new Map();
  const effectsApplied=new Map();
  async function changeTargetHp(m){
    if(!gm())return;let error='',final=null;const key=String(m.effectId||'')+'|'+String(m.tokenId||'');if(effectsApplied.has(key)){send({...effectsApplied.get(key),requestId:m.requestId});return;}
    try{const scene=canvas?.ready?canvas.scene:null;if(!scene||m.world!==worldKey()||m.sceneId!==scene.id)throw Error('Scene changed.');const t=scene.tokens.get(m.tokenId),a=t?.actor,hp=get(a||{},'system.attributes.hp');if(!a?.isOwner||!hp||number(hp.value)===null||number(hp.max)===null||number(hp.max)<=0)throw Error('Target has no writable HP.');if(typeof m.effectId!=='string'||!m.effectId||!Number.isSafeInteger(m.delta)||!m.delta||Math.abs(m.delta)>1000000)throw Error('Invalid effect.');const temp=Number(hp.temp)||0;if(number(hp.value)!==m.expected||number(hp.max)!==m.expectedMax||temp!==m.expectedTemp)throw Error('HP changed. Review again manually.');if(number(hp.value)>number(hp.max)&&m.delta>0)throw Error('Current HP exceeds Foundry maximum. Correct the actor max before healing.');const absorbed=m.delta<0?Math.min(Math.max(0,temp),-m.delta):0,value=m.delta>0?Math.min(number(hp.max),number(hp.value)+m.delta):number(hp.value)+m.delta+absorbed,upd={'system.attributes.hp.value':value};if(absorbed)upd['system.attributes.hp.temp']=temp-absorbed;await a.update(upd,{pgmTargetEffect:true});const now=get(t.actor,'system.attributes.hp');final={hp:number(now?.value),temp:Number(now?.temp)||0};if(final.hp!==value||final.temp!==temp-absorbed)throw Error('System adjusted HP; inspect actual values before any retry.');}catch(e){error=String(e.message||e);}
    snapshot(true);const result={type:'pgm-scene-result',requestId:m.requestId,ok:!error,error,final};if(!error||final){effectsApplied.set(key,result);if(effectsApplied.size>2000)effectsApplied.delete(effectsApplied.keys().next().value);}send(result);
  }
  async function command(m) {
    if (!gm()) return;
    if(m.type==='pgm-scene-combat'&&m.cmd==='portrait'){
      // Read-only request: do not cache large results or broadcast a fresh roster.
      let result={type:'pgm-scene-result',requestId:m.requestId,ok:false,error:''};
      try{const scene=canvas?.ready?canvas.scene:null;if(!scene||m.world!==worldKey()||m.sceneId!==scene.id)throw Error('Scene changed.');if(typeof m.requestId!=='string'||m.requestId.length>100)throw Error('Invalid request.');const t=scene.tokens.get(m.tokenId);if(!t)throw Error('Token no longer exists.');const src=t.texture?.src||t.actor?.img;const data=await largePortrait(src);if(!gm()||!canvas.ready||canvas.scene?.id!==scene.id||worldKey()!==m.world||scene.tokens.get(m.tokenId)!==t||(t.texture?.src||t.actor?.img)!==src)throw Error('Scene or artwork changed.');result={...result,ok:true,portrait:data};}catch(e){result.error=String(e.message||e);}
      if(gm())send(result);return;
    }
    if (processed.has(m.requestId)) { send(processed.get(m.requestId)); return; }
    let error = '';
    try {
      const scene = canvas?.ready ? canvas.scene : null;
      if (!scene || m.world !== worldKey() || m.sceneId !== scene.id) throw Error('Scene changed; refresh.');
      if (typeof m.requestId !== 'string' || m.requestId.length > 100) throw Error('Invalid request.');
      const isPC = t => !!t.actor && game.users.some(u=>!u.isGM && (u.character?.id===t.actorId || (t.actor.type==='character' && t.actor.testUserPermission?.(u,'OWNER'))));
      if (m.type === 'pgm-scene-roll') {
        const src=scene.tokens.get(m.tokenId), target=m.targetId?scene.tokens.get(m.targetId):null;
        if (!src || isPC(src) || (m.targetId && !target)) throw Error('Invalid NPC or target.');
        const safe = x => String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
        const label=String(m.label||'NPC roll').slice(0,120), text=String(m.text||'').slice(0,1600);
        const name=String(m.sourceName||src.name).slice(0,120), targetName=target?String(m.targetName||target.name).slice(0,120):'';
        const portraits=portraitHTML(src,name,safe)+(target?' → '+portraitHTML(target,targetName,safe):'');
        const data={speaker:ChatMessage.getSpeaker({actor:src.actor,token:src.object||src,alias:name}),content:'<div class="pgm-roll"><div>'+portraits+'</div><h3>'+safe(label)+'</h3><p>'+safe(text)+'</p></div>',flags:{'pocket-gamemaster':{roll:true}}};
        // an attack on a player's character goes to that player's app so the damage can be applied there
        if (target && isPC(target) && Array.isArray(m.hits) && m.hits.length) data.flags['pocket-gamemaster'].incoming={targetActorId:target.actorId,from:name,label,img:(()=>{try{return new URL(src.texture?.src||src.actor?.img||'',window.location.origin).href;}catch(e){return '';}})(),hits:m.hits.slice(0,12).filter(h=>h&&Number.isFinite(h.total)&&Number.isFinite(h.dmg)).map(h=>({total:Math.round(h.total),dmg:Math.max(0,Math.round(h.dmg)),d20:Number(h.d20)||0,crit:!!h.crit}))};
        if (src.hidden || target?.hidden || m.secret) data.whisper=ChatMessage.getWhisperRecipients('GM').map(u=>u.id);
        await ChatMessage.create(data);
      } else if (m.cmd==='number-npcs') {
        if(!Array.isArray(m.entries)||!m.entries.length||m.entries.length>300)throw Error('Select 1–300 NPC tokens.');
        const ids=new Set(), rows=[];
        for(const row of m.entries){const t=scene.tokens.get(row.id);if(!t||ids.has(t.id)||isPC(t)||t.name!==row.expectedName)throw Error('Token selection or name changed; refresh.');ids.add(t.id);rows.push(t);}
        // Explicit bulk rename; leave all unselected tokens untouched. Existing numbers are not reused in this operation.
        const names=numberedNames(m.name,rows.length,Array.from(scene.tokens,t=>t.name));
        const changed=await scene.updateEmbeddedDocuments('Token',rows.map((t,i)=>({_id:t.id,name:names[i]})));
        if(changed.length!==rows.length)throw Error('Partial rename; refresh before retrying.');
      } else if (m.cmd==='locate' || m.cmd==='rename') {
        const t=scene.tokens.get(m.tokenId);if(!t)throw Error('Token no longer exists.');
        if(m.cmd==='locate') {
          const obj=t.object;if(!obj||!canvas.ready||typeof obj.control!=='function')throw Error('Token is not on the active canvas.');
          obj.control({releaseOthers:true});const center=obj.center;if(center&&Number.isFinite(center.x)&&Number.isFinite(center.y))await canvas.animatePan({x:center.x,y:center.y,duration:250});
        } else {
          if(isPC(t))throw Error('Player token names are protected.');
          const name=typeof m.name==='string'?m.name.trim():'';if(!name||name.length>120)throw Error('Name must be 1–120 characters.');
          if(t.name!==m.expectedName)throw Error('Token name changed; refresh.');
          await t.update({name});
        }
      } else {
        let c=game.combat;
        if (c && (c.scene?.id||c.scene)!==scene.id) throw Error('Another scene has an active combat. Select the correct Foundry encounter first.');
        if (m.cmd==='initiative' || m.cmd==='add-party') {
          if (!Array.isArray(m.entries) || !m.entries.length || m.entries.length>300) throw Error('Select 1–300 tokens.');
          const ids=new Set(), rows=[];
          for (const row of m.entries) {
            const t=scene.tokens.get(row.id);
            if (!t || ids.has(row.id) || (m.cmd==='initiative'?isPC(t):!isPC(t))) throw Error('Invalid or duplicate token selection.');
            if (!t.actor && m.cmd==='add-party') throw Error('Player token has no actor.');
            if (row.mod!==null && (!Number.isSafeInteger(row.mod)||Math.abs(row.mod)>1000)) throw Error('Invalid initiative modifier.');
            if (m.cmd==='initiative' && !t.actor && row.mod===null) throw Error('Assign a local initiative modifier to artwork-only tokens.');
            ids.add(row.id); rows.push({t,mod:row.mod});
          }
          if (!c) { c=await CONFIG.Combat.documentClass.create({scene:scene.id,active:true}); if(!c)throw Error('Could not create combat.'); if(!c.active)await c.activate(); }
          const missing=rows.filter(({t})=>!c.combatants.find(x=>x.tokenId===t.id && (x.sceneId||x.token?.parent?.id||scene.id)===scene.id));
          if(missing.length) await c.createEmbeddedDocuments('Combatant',missing.map(({t})=>({tokenId:t.id,sceneId:scene.id,actorId:t.actorId||null,name:t.name,hidden:!!t.hidden})));
          if (m.cmd==='initiative') for (const {t,mod} of rows) {
            const cb=c.combatants.find(x=>x.tokenId===t.id && (x.sceneId||x.token?.parent?.id||scene.id)===scene.id);
            if (!cb) throw Error('Could not add '+t.name+' to initiative.');
            if (Number.isFinite(cb.initiative)) continue; // never reroll an existing initiative
            // Local Pocket templates supply their own initiative modifier. Never ask
            // D35E to build actor roll context for an artwork-only combatant.
            const modern=Number(game.release?.generation)>=14 || !!CONFIG.ChatMessage?.modes?.gm;
            const mode=t.hidden?(modern?'gm':'gmroll'):(modern?'public':'publicroll');
            const opts=modern?{messageMode:mode}:{rollMode:mode};
            if(mod!==null){
              const roll=await new Roll('1d20'+(mod>=0?'+':'')+mod).evaluate();
              if(!Number.isFinite(roll.total))throw Error('Invalid initiative result for '+t.name+'.');
              if(!gm()||!canvas.ready||canvas.scene?.id!==scene.id||game.combat?.id!==c.id||scene.tokens.get(t.id)!==t)throw Error('Scene or combat changed while rolling initiative; refresh.');
              const current=c.combatants.find(x=>x.id===cb.id);
              if(!current)throw Error('Combatant removed while rolling initiative.');
              if(Number.isFinite(current.initiative))continue;
              // Core API preserves the current combatant when resorting turns.
              await c.setInitiative(current.id,roll.total);
              if(c.combatants.find(x=>x.id===current.id)?.initiative!==roll.total)throw Error('Foundry rejected the initiative value; inspect the combat tracker.');
              // Chat is optional after a successful tracker write: never retry or reroll
              // because a chat message failed. Do not post a public fallback for hidden NPCs.
              try {
                if(!t.hidden || (modern?!!CONFIG.ChatMessage?.modes?.gm:!!CONFIG.Dice?.rollModes?.gmroll)){
                  await roll.toMessage({speaker:{scene:scene.id,token:t.id,alias:t.name},flavor:'Initiative (Pocket GM)',flags:{'pocket-gamemaster':{roll:true}}},opts);
                }
              } catch(e){console.warn('PGM initiative saved; chat message failed',e);}
            }else{
              if(!t.actor)throw Error('Assign a local initiative modifier to artwork-only tokens.');
              if(t.hidden && modern && !CONFIG.ChatMessage?.modes?.gm)throw Error('Hidden initiative roll mode unavailable.');
              await c.rollInitiative([cb.id],modern?opts:{messageOptions:{rollMode:mode,...(t.hidden?{whisper:game.users.filter(u=>u.isGM).map(u=>u.id)}:{})}});
            }
          }
        } else {
          if (!c || c.id!==m.combatId) throw Error('Combat changed; refresh.');
          if(m.cmd==='start'){if(c.started)throw Error('Combat already started.');if(!c.combatants.size && !c.combatants.length)throw Error('No combatants.');if([...c.combatants].some(x=>!Number.isFinite(x.initiative)))throw Error('All combatants must roll initiative first.');await c.startCombat();}
          else if(m.cmd==='next'){if(!c.started||c.round!==m.round||c.turn!==m.turn)throw Error('Turn changed; refresh.');await c.nextTurn();}
          else throw Error('Unknown combat command.');
        }
      }
    } catch(e) { error=String(e.message||e); }
    snapshot(true);
    const result={type:'pgm-scene-result',requestId:m.requestId,ok:!error,error};
    if(processed.size>=200)processed.delete(processed.keys().next().value);
    processed.set(m.requestId,result); if(gm())send(result);
  }
  return m => {
    if (!gm()) return;
    if (m.type === 'welcome' || m.type === 'pgm-scene-request') snapshot(true);
    if (['pgm-scene-combat','pgm-scene-roll'].includes(m.type)) queue=queue.then(()=>command(m)).catch(e=>console.warn('PGM combat command',e));
    if (m.type === 'pgm-target-hp') queue=queue.then(()=>changeTargetHp(m)).catch(e=>console.warn('PGM effect HP',e));
    if (m.type === 'pgm-scene-hp') queue = queue.then(() => changeHp(m)).catch(e => console.warn('PGM scene HP',e));
  };
}
