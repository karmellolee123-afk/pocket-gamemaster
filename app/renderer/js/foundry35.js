/* The app side of the Foundry link: status and link code, rolls to chat, HP and conditions sync, Foundry's combat
   tracker driving rounds, party frames, things the DM hands out, the gamemaster reacting, and updates. */
(function () {
'use strict';
const E = window.Engine, UI = window.UI, PG = window.PG;
const esc = UI.esc, icon = UI.icon;
const F = (window.Foundry = { connected: false, status: {}, party: [], combat: null, secrets: [], last: {} });
/* token pictures: Foundry sends small copies (Link 1.8.14+); use one when we have it, else try the address */
F.thumbs = {};
F.pic = (u) => (u && F.thumbs[u]) || u || '';
const B = PG.bridge || { status: async () => ({}), send: async () => 0, onMsg: () => {}, onStatus: () => {} };
// what the DM's Foundry module can do: older modules (before 1.8) don't report a version and ignore the newer messages
F.moduleVersion = () => String((F.status && F.status.module) || '');
F.moduleAtLeast = (v) => { const a = F.moduleVersion().split('.').map(Number), b = String(v).split('.').map(Number); if (!a[0] && a.length < 2) return false; for (let i = 0; i < 3; i++) { if ((a[i] || 0) > (b[i] || 0)) return true; if ((a[i] || 0) < (b[i] || 0)) return false; } return true; };
// Binding is scoped to the authenticated Foundry site/world/user and actor id.
const bindings34=(()=>{try{return new Map(JSON.parse(localStorage.getItem('pgm_actor_bindings34')||'[]'));}catch(e){return new Map();}})();
const key34=()=>{const s=F.status;return F.connected&&s.session34&&s.url&&s.world&&s.userId34&&s.actor34?.id?JSON.stringify([s.url,s.world,s.userId34,s.actor34.id]):'';};
const regular34=c=>!!c&&(!c.sample||c.touched)&&!c.pgmSceneKey&&!c.pgmCompanionOwner;
const persist34=(k,id)=>{bindings34.set(k,id);try{localStorage.setItem('pgm_actor_bindings34',JSON.stringify(Array.from(bindings34)));}catch(e){/* session still guarded */}};
const selected34=()=>{const k=key34();if(!k)return '';if(bindings34.has(k))return bindings34.get(k);
 const a=F.status.actor34,name=String(a.name||'').trim().toLowerCase(),matches=(window.App?.allChars?.()||[]).filter(c=>regular34(c)&&String(c.name||'').trim().toLowerCase()===name);
 if(name&&matches.length===1){persist34(k,matches[0].id);return matches[0].id;}return '';};
F.canSync34=(ch=window.App?.ch)=>regular34(ch)&&!!key34()&&selected34()===ch.id;
const block34=()=>UI.toast({text:'This sheet is not linked to the Foundry actor',sub:'Open the linked character or choose Link this sheet. The roll stays local.',kind:'warn'});
F.bindingHtml34=(ch)=>{if(!F.connected||ch?.pgmSceneKey||ch?.pgmCompanionOwner||F.status.isGM&&!F.status.actor34?.id)return '';
 const actor=F.status.actor34,ok=F.canSync34(ch),id=selected34(),local=window.App?.allChars?.().find(c=>c.id===id);
 return '<section class="s35-card"><h3>Foundry character link</h3><p title="If the GM changes the assigned Foundry actor, refresh the Foundry tab before using Pocket.">'+esc(actor?.name||'No assigned actor')+' · '+(ok?'This sheet is linked':local?'Sync paused — linked to '+esc(local.name):'Sync paused — choose your sheet')+'</p>'+(actor?.id&&regular34(ch)&&!ok?'<button type="button" class="btn sm" data-bind34>Link this sheet</button>':'')+(key34()&&ok?'<button type="button" class="btn sm" data-unbind34>Pause sync</button>':'')+'</section>';};
F.bind34=async(ch=window.App?.ch)=>{const k=key34(),session=F.status.session34;if(!k||!regular34(ch))return block34();
 if(!await UI.confirm('Link '+ch.name+'?', 'Use this Pocket sheet for '+F.status.actor34.name+' in '+F.status.world+'. Pocket HP and conditions will be sent to the assigned actor.','Link sheet',false)||key34()!==k||F.status.session34!==session||window.App?.ch?.id!==ch.id)return;
 persist34(k,ch.id);F.last={};F.condPending=null;F.condFailed32=false;F.syncNow(true);window.Calendar32?.applyRemote?.();window.App?.render();};
document.addEventListener('click',async e=>{const b=e.target.closest?.('[data-bind34],[data-unbind34]');if(!b)return;
 if(b.hasAttribute('data-bind34'))return F.bind34();
 const k=key34();if(k&&await UI.confirm('Pause character sync?','Rolls, HP and condition updates stay local until you link a sheet again.','Pause',false)&&key34()===k){persist34(k,'');F.last={};F.condPending=null;window.App?.render();}});
F.send = (msg) => { if (!F.connected) return Promise.resolve(0);
 if(['hp','conditions','sheet','pgm-condition-request32'].includes(msg.type)||(!F.status.isGM&&msg.type==='roll')){
   if(!F.canSync34())return Promise.resolve(0);
   msg={...msg,session34:F.status.session34,actor34:F.status.actor34.id};
 }
 return B.send(msg);
};
// the DM sends something to every player (downtime, grants)
const pendingAdmin=new Map();
F.admin=(msg)=>new Promise(resolve=>{if(!F.connected||!F.status.isGM)return resolve({ok:false,error:'Connect as Foundry GM'});const id=E.uid('admin');const timer=setTimeout(()=>{pendingAdmin.delete(id);resolve({ok:false,error:'No server confirmation; check Foundry before retrying.'});},10000);pendingAdmin.set(id,r=>{clearTimeout(timer);resolve(r);});F.send({...msg,id}).then(n=>{if(!n){pendingAdmin.get(id)?.({ok:false,error:'No active GM link'});pendingAdmin.delete(id);}}).catch(e=>{pendingAdmin.get(id)?.({ok:false,error:String(e.message||e)});pendingAdmin.delete(id);});});
F.sendGM=(payload,to)=>F.admin({type:'gm',to:to||'all',payload});
F.dmAllowed=()=>!(F.connected&&!F.status.isGM);
F.policy={alliedHp:true,alliedAc:false,alliedConditions:true,enemyInitiative:true,enemyConditions:true,enemyHealth:true,playerSharing:true};
const seenGrant=new Set();
function rememberCommand(id){
  seenGrant.add(id);
  if(seenGrant.size>4096)seenGrant.delete(seenGrant.values().next().value);
}

/* ---------- status ---------- */
let lastRound = 0;
const setStatus = (s) => {
  const was = F.connected,previous34=F.status?.session34;
  F.status = s || {}; F.connected = !!(s && s.connected);if(previous34!==F.status.session34){F.last={};F.condPending=null;F.condFailed32=false;F.targetIds=[];F.targetScene='';F.target=null;F.map=null;F.combat=null;lastRound=0;}if(window.App?.settings){window.DM35?.setVisible(window.App.settings.dm);if(F.connected&&!F.status.isGM&&window.App.ch?.pgmSceneKey)window.App.leaveSceneChar();}
  const dot = document.getElementById('fvttBtn'); if (dot) { dot.classList.toggle('on', F.connected); dot.title = F.connected ? 'Foundry: linked as ' + (s.user || '?') + ' in ' + (s.world || '?') : 'Foundry: not linked'; }
  if (F.connected && (!was||previous34!==F.status.session34)) { UI.toast({ text: 'Foundry linked', sub: (s.world || '') + (s.user ? ' · as ' + s.user : '') + (s.isGM ? ' (DM)' : ''), kind: 'gold', icon: 'd20' }); F.syncNow(true); setTimeout(() => F.send({ type: 'map?' }), 400); F.send({ type: 'party?' }); }
  if(!F.connected){if(window.Calendar32)window.Calendar32.remote=null;F.condPending=null;F.targetIds=[];F.targetScene='';F.target=null;F.map=null;}
  if (!F.connected || previous34 !== F.status.session34) window.SessionTable?.mapChanged();
  if (!F.connected && was) UI.toast({ text: 'Foundry link lost', sub: 'It reconnects by itself when Foundry is open.', kind: 'warn' });
  if (['battle','glance','sheet','dm'].includes(UI.state.tab)) window.App && window.App.render && window.App.render();
};
B.onStatus(setStatus);
B.status().then(setStatus).catch(() => {});

/* ---------- rolls go to chat ---------- */
F.sendRoll = (res, text) => {
  if(F.connected&&!F.status.isGM&&!F.canSync34())return block34();
  if(window.App?.ch?.pgmCompanionOwner)return; // local full companion sheets must never impersonate the assigned PC
  if(window.App?.ch?.pgmSceneKey){window.SceneNPC?.sendRoll(res,text);return;}
  const msg = { type: 'roll', label: res.label, text, secret: !!res.secret,sourceName:String(window.App?.ch?.name||'').slice(0,120) };
  if (res.kind === 'check') Object.assign(msg, { total: res.total, nat20: res.nat20, nat1: res.nat1, rows: [['d20', res.d20], ['Modifier', (res.mod >= 0 ? '+' : '') + res.mod]] });
  else if (res.kind === 'attack') Object.assign(msg, { total: res.hits.map((h) => h.total).join(' / '), nat20: res.hits.some((h) => h.nat20), nat1: res.hits.some((h) => h.nat1), rows: res.hits.map((h, i) => ['Attack ' + (i + 1) + ' (d20 ' + h.d20 + ')', h.total + ' to hit · ' + (h._resolved&&!h.hit?0:h.dmg.total) + (h.critExtra ? '+' + h.critExtra.total : '') + (h._resolved?' rolled dmg':' potential dmg') + (h.threat ? (h.confirm?.skipped?' · threat (no confirmation)':' · threat, confirm '+h.confirm.total) : '')]) });
  else Object.assign(msg, { total: res.total });
  const sel=res.pgmSelection||F.selection();
  if(!res.secret&&sel.ids.length&&res.kind==='attack'&&res.characterId===window.App?.ch?.id){
    const multi=window.App.ch.attacks.find(a=>a.id===res.aid)?.jackTechnique===true;if(sel.ids.length>1&&!multi){UI.toast({text:'Multiple targets selected',sub:'Normal weapon attacks need one target. Roll posted only; allocate hits manually without rerolling.',kind:'warn'});F.send(msg);return;}
    const hits=res.hits.map(h=>({d20:h.d20,total:h.total,damage:h.dmg.total,extra:h.threat?(h.critExtra||h.pgmCritExtra||(h.pgmCritExtra=res._rollExtra())).total:0}));
    if(F.supportsEffects())msg.pgmEffect={id:E.uid('effect'),sceneId:sel.sceneId,targetIds:sel.ids,kind:'attack',lo:res.crit.lo,hits,label:res.label};
    else if(!F.status.isGM&&sel.ids.length===1)msg.pgmPlayerAttack={targetId:sel.ids[0],sceneId:sel.sceneId,lo:res.crit.lo,hits};
  }else if(res.kind==='damage'&&res.pgmEffectKind&&F.supportsEffects()&&sel.ids.length){msg.pgmEffect={id:E.uid('effect'),sceneId:sel.sceneId,targetIds:sel.ids,kind:res.pgmEffectKind,amount:Math.max(0,res.total),label:res.label,note:res.pgmNote||''};}
  if(msg.pgmEffect)res.pgmSubmitted=true;

  F.send(msg).then(n=>{if(msg.pgmEffect&&!n)UI.toast({text:'Effect not delivered',sub:'No active Foundry connector. Resolve manually.',kind:'warn'});}).catch(e=>UI.toast({text:'Foundry roll not delivered',sub:String(e.message||e),kind:'warn'}));
};
F.supportsEffects=()=>{const p=String(F.status?.module||'').split('.').map(Number);return p[0]>1||p[0]===1&&(p[1]>8||p[1]===8&&p[2]>=3);};
F.selection=()=>{const sceneId=F.targetScene||F.map?.sceneId||'';if(!F.connected||(!F.status.isGM&&!F.canSync34())||!sceneId||F.map?.sceneId&&F.map.sceneId!==sceneId)return {sceneId:'',ids:[]};const ids=F.targetScene===sceneId?(F.targetIds||[]):(F.map?.tokens||[]).filter(t=>t.targeted).map(t=>t.id);return {sceneId,ids:[...new Set(ids)]};};
F.requestEffect=async(res,kind,sel)=>{if(F.connected&&!F.status.isGM&&!F.canSync34())throw Error('Link this character to the Foundry actor first.');if(window.App?.ch?.pgmCompanionOwner)throw Error("Full companion sheet is local; use GM scene targeting manually.");if(!F.connected||!F.supportsEffects()||!sel?.ids?.length||sel.sceneId!==F.selection().sceneId)throw Error('No valid target selection or updated Foundry link.');if(res.pgmSubmitted)throw Error('This roll already has an effect request.');if(F.status.isGM&&window.SceneNPC?.applySelectedRoll){await window.SceneNPC.applySelectedRoll(res,kind,sel);UI.toast({text:'Targeted roll queued for GM review',kind:'info'});return;}const msg={type:'roll',sourceName:String(window.App?.ch?.name||'').slice(0,120),label:res.label,text:'Apply previously rolled '+kind+' (no reroll)',total:res.total,effectOnly:true,pgmEffect:{id:E.uid('effect'),sceneId:sel.sceneId,targetIds:sel.ids,kind,amount:Math.max(0,res.total),label:res.label}};res.pgmSubmitted=true;try{if(!await F.send(msg))throw Error('No active Foundry connector.');UI.toast({text:'Effect sent to connector',sub:'Await Foundry and DM review.',kind:'info'});}catch(e){UI.toast({text:'Delivery uncertain — check Foundry before retrying',sub:String(e.message||e),kind:'warn'});}};


/* ---------- keep Foundry's actor in step with the app ---------- */
const condIds = (ch) => ch.features.filter((f) => f.origin && f.origin.type === 'condition' && f.on).map((f) => f.origin.id);
/* the skills the party compares (who should roll Spot?): shared with your table, numbers only */
F.PARTY_SKILLS = ['Spot', 'Listen', 'Search', 'Sense Motive', 'Diplomacy', 'Bluff', 'Intimidate', 'Gather Information', 'Hide', 'Move Silently', 'Survival', 'Heal', 'Knowledge (arcana)', 'Knowledge (religion)', 'Spellcraft', 'Use Magic Device'];
F.partySkills = (ch) => { const V = window.App && window.App.V; if (!ch || !ch.d35 || !V || !V.stats) return null; const out = {};
  if (Number(ch.d35.skills?.appraise?.ranks) >= 1 && Number.isFinite(V.stats.sk_appraise?.value))
    out.Appraise = Math.floor(V.stats.sk_appraise.value);
  for (const def of D35.skillDefs(ch.d35).filter(s=>s.id==='craft').slice(0,12)) {
    const bonus=V.stats['sk_'+def.key]?.value;
    if(Number(ch.d35.skills[def.key]?.ranks)>=1 && Number.isFinite(bonus))out[def.label.slice(0,40)]=Math.floor(bonus);
  }
  for (const n of F.PARTY_SKILLS) { const st = (ch.stats || []).find((x) => String(x.name || '').toLowerCase() === n.toLowerCase()); const sv = st && V.stats[st.id]; if (sv && Number.isFinite(Number(sv.value))) out[n] = Math.round(Number(sv.value)); } return out; };
F.summary = (ch) => {
  const V = window.App.V, d = ch.d35, hp = E.healthPool(ch), pv = hp ? V.pools[hp.id] : { cur: 0, max: 0, temp: 0 };
  const s = (id) => (V.stats[id] ? V.stats[id].value : null);
  const out = { name: ch.name, img: (E.activePortrait(ch) || {}).src && String((E.activePortrait(ch) || {}).src).length < 400 ? E.activePortrait(ch).src : '', hp: num(hp && hp.cur), max: pv.max, temp: num(hp && hp.temp), ac: s('ac'), touch: s('touch'), ff: s('ff'), conditions: condIds(ch), level: d ? window.D35.charLevel(d) : null, pools: ch.pools.filter((p) => p !== hp && V.pools[p.id] && V.pools[p.id].max > 0).slice(0, 20).map((p) => ({ name: p.name || '', abbr: p.abbr || '', cur: num(V.pools[p.id].cur), max: num(V.pools[p.id].max), color: /^#[0-9a-f]{3,8}$/i.test(String(p.color || '')) ? p.color : '' })) };
  if (d) Object.assign(out, { race: d.race ? d.race.name : '', classes: d.classes.map((c) => c.name + ' ' + c.level).join(' / '), fort: s('fort'), ref: s('ref'), will: s('will'), init: s('init'), bab: s('bab'), sr: s('sr'), speed: s('land'), abil: Object.fromEntries(window.D35.ABIL.map((a) => [a, V.stats[a] ? V.stats[a].value : null])),
    skills: Object.fromEntries(window.D35.skillDefs(d).filter((x) => V.stats['sk_' + x.key]).map((x) => [x.label, V.stats['sk_' + x.key].value]).filter(([k, v]) => v || /spot|listen|search|sense motive/i.test(k))), feats: ch.features.filter((f) => f.origin && f.origin.type === 'feat').map((f) => f.name), xp: d.xp || 0, injuries: (d.body.injuries || []).filter((j) => !j.healed).length });
  return out;
};
const num = (v) => Number(v) || 0;
let syncT = null;
F.syncNow = (force) => {
  const ch = window.App && window.App.ch; if (!F.connected || !window.App?.V || !F.canSync34(ch)) return;
  const hp = E.healthPool(ch); const V = window.App.V;
  const msgHp = { type: 'hp', cur: hp ? num(hp.cur) : 0, max: hp ? V.pools[hp.id].max : 0, temp: hp ? num(hp.temp) : 0, nonlethal: ch.d35 ? num(ch.d35.hp.nonlethal) : 0 };
  const key = JSON.stringify(msgHp);
  if (force || key !== F.last.hp) { F.last.hp = key; F.send(msgHp); }
  const conds = condIds(ch).sort(); const ck = conds.join(',');
  const clear=(ch.combat.pgmConditionClear32||[]).filter(x=>!conds.includes(x));
  if (force || ck !== F.last.conds || F.last.condChar!==ch.id || (clear.length&&!F.condPending&&!F.condFailed32)) { const prev=F.last.condChar===ch.id?String(F.last.conds||'').split(',').filter(Boolean):[];F.last.conds=ck;F.last.condChar=ch.id;const seq=E.uid('cond');if(F.moduleAtLeast('1.8.8'))F.condPending={seq,character:ch.id,until:Date.now()+10000,clear};F.condFailed32=false;F.send({ type: 'conditions', on: conds, remove:[...new Set([...prev,...clear])].filter(x=>!conds.includes(x)),seq }); }
  if(F.status.isGM)return;const all=F.summary(ch);const sum=Object.fromEntries(['name','img','hp','max','temp','ac','conditions','level'].map(k=>[k,all[k]]));try{sum.skills=F.partySkills(ch);}catch(e){/* skills are a bonus */} const sk = JSON.stringify(sum);
  if (force || sk !== F.last.sheet) { F.last.sheet = sk; F.send({ type: 'sheet', summary: sum }); }
};
F.afterChange = () => { clearTimeout(syncT); syncT = setTimeout(() => F.syncNow(false), 350); };

/* ---------- messages from Foundry ---------- */
const handleMsg = (m) => {
  const App = window.App, ch = App && App.ch; if(!m)return;
  if(m.session34&&m.session34!==F.status.session34)return;
  if(!F.status.isGM&&['actor-hp','statuses','incoming','combat','gm'].includes(m.type)&&!F.canSync34(ch)){if(m.type==='gm')UI.toast({text:'DM delivery not applied',sub:'Open the linked character and ask the GM to resend.',kind:'warn'});return;}
  if(F.status.isGM&&['actor-hp','statuses','incoming'].includes(m.type)&&!F.canSync34(ch))return;
  if(m.type==='pgm-admin-result'){const cb=pendingAdmin.get(m.id);pendingAdmin.delete(m.id);cb?.(m);return;}
  if(m.type==='pgm-policy'){F.policy={...F.policy,...m.policy};if(m.house&&App?.settings&&JSON.stringify(App.settings.houseRules)!==JSON.stringify(m.house)){App.settings.houseRules=m.house;PG.settings.set({houseRules:m.house});if(ch&&!ch.pgmSceneKey)App.edit(c=>applyHouse(c,m.house));}if(ch)App.render();return;}
  if(m.type==='pgm-calendar32'){window.Calendar32?.receive(m);return;}
  if(m.type==='pgm-condition-request32'){window.Condition32?.receive(m);return;}
  if(m.type==='pgm-condition-ack32'){if(F.condPending?.seq===m.seq){const pending=F.condPending;F.condPending=null;F.condFailed32=m.ok===false;if(m.ok!==false&&ch?.id===pending.character&&pending.clear?.length){ch.combat.pgmConditionClear32=(ch.combat.pgmConditionClear32||[]).filter(x=>!pending.clear.includes(x));App.saveChar(ch);}if(m.ok===false)UI.toast({text:'Foundry condition update not confirmed',sub:m.error||'',kind:'warn'});}return;}
  if (!ch) return;
  if(ch.pgmCompanionOwner&&['combat','actor-hp','statuses','incoming','gm'].includes(m.type))return;
  if(ch.pgmSceneKey&&['combat','actor-hp','gm','share'].includes(m.type)){if(m.type==='combat')F.combat=m;return;}
  if (m.type === 'combat') {
    F.combat = m;
    if (m.ended || !m.active) { if (ch.combat && ch.combat.inCombat) App.act('End fight', (ev) => E.endEncounter(ch, ev)); lastRound = 0; return; }
    // Foundry's round is the table's round. Your own round turns over when YOUR turn comes up (effects tick, actions
    // come back), the same as the local turn order. Joining a fight late keeps Foundry's round number; if you aren't
    // in the fight's order, time passes once per Foundry round, even when several rounds go by between messages.
    const rnd = Math.max(1, Number(m.round) || 1), inOrder = Array.isArray(m.order) && m.order.some((o) => o.mine);
    if (m.started && !(ch.combat && ch.combat.inCombat)) {
      App.act('Start fight', (ev) => { E.startEncounter(ch, ev); ch.combat.round = rnd; ch.combat.meRound = m.mine ? rnd : null; ch.combat.fRound = rnd; });
    } else if (m.started && inOrder) {
      if (m.mine && ch.combat.meRound !== rnd) { const first = ch.combat.meRound == null;
        App.act(first ? 'Your turn' : 'Round ' + rnd, (ev) => { if (!first && rnd > ch.combat.meRound) { ch.combat.round = rnd - 1; E.nextRound(ch, ev); } ch.combat.meRound = rnd; ch.combat.fRound = rnd; }); }
    } else if (m.started && rnd > (Number(ch.combat.fRound) || rnd)) {
      const steps = Math.min(10, rnd - Number(ch.combat.fRound));
      App.act('Round ' + rnd, (ev) => { for (let k = 0; k < steps; k++) E.nextRound(ch, ev); ch.combat.fRound = rnd; });
    }
    lastRound = rnd;
    if (m.mine) gmReact('turn');
    // the Combat screen shows the turn order, so redraw it (the Field's tab is 'glance' since the menu redesign)
    if (['battle', 'glance'].includes(UI.state.tab)) App.render();
    if (window.Turns35) window.Turns35.drawTable();
    return;
  }
  if(m.type==='pgm-effect-status'){UI.toast({text:m.ok?'Effect request posted to Foundry':'Effect request not delivered',sub:m.error||'Await DM app review; posting does not confirm HP changed.',kind:m.ok?'info':'warn'});return;}
  if (m.type === 'actor-hp') {
    const hp = E.healthPool(ch); if (!hp || !Number.isFinite(m.value)) return;
    if (num(hp.cur) !== m.value || (Number.isFinite(m.temp) && num(hp.temp) !== m.temp)) {
      const delta = m.value - num(hp.cur);
      App.act(delta < 0 ? 'Took ' + -delta + ' (Foundry)' : 'Healed ' + delta + ' (Foundry)', (ev) => { hp.cur = m.value; if (Number.isFinite(m.temp)) hp.temp = m.temp; ev.push({ type: 'float', pool: hp.id, text: (delta >= 0 ? '+' : '') + delta, kind: delta < 0 ? 'loss' : 'heal' }); if (delta < 0) ev.push({ type: 'sound', s: 'hit' }); });
      F.last.hp = ''; // our next sync echoes the same value harmlessly
    }
    return;
  }
  if (m.type === 'event') return gmReact(m.kind, m.who);
  if (m.type === 'thumbs') { F.thumbs = F.thumbs || {}; for (const [u, d] of Object.entries(m.thumbs || {})) if (typeof d === 'string' && d.startsWith('data:image/')) F.thumbs[u] = d; const k = Object.keys(F.thumbs); if (k.length > 400) for (const x of k.slice(0, k.length - 400)) delete F.thumbs[x]; window.MapList?.refreshTargetPicker?.(); if (['sheet','dm','battle','glance'].includes(UI.state.tab)) App.render(); return; }
  if (m.type === 'map') { F.map = { sceneId: m.sceneId || '', sceneName: m.sceneName || '', gm: !!m.gm, tokens: Array.isArray(m.tokens) ? m.tokens : [] }; if (['sheet','dm','battle','glance'].includes(UI.state.tab)) App.render(); window.MapList?.refreshTargetPicker?.();window.SessionTable?.mapChanged();return; }
  if (m.type === 'statuses') { if (window.MapList) window.MapList.statuses(m.list || []); return; }
  if (m.type === 'incoming') { if (window.MapList) window.MapList.incoming(m); return; }
  if (m.type === 'party') { F.party = m.members || []; if (['battle','glance','dm'].includes(UI.state.tab)) App.render(); return; }
  if (m.type === 'target') { F.targetScene=m.sceneId||'';F.targetIds=Array.isArray(m.targetIds)?m.targetIds:(m.tokenId?[m.tokenId]:[]);if(F.map?.sceneId===F.targetScene)for(const t of F.map.tokens)t.targeted=F.targetIds.includes(t.id);const old=F.target;F.target = m.name ? { name: m.name, tokenId:m.tokenId||null, sceneId:m.sceneId||null, elevation: Number(m.elevation) || 0, statuses: m.statuses || [],health:m.health||'' } : null; if (F.target&&(old?.tokenId!==F.target.tokenId||old?.health!==F.target.health||old?.name!==F.target.name)) UI.toast({ text: 'Targeting ' + F.target.name, sub: [F.target.health,'Roll an attack or cast a spell directly from your sheet.'].filter(Boolean).join(' · '), kind: 'fade', icon: 'targeted' }); window.MapList?.refreshTargetPicker?.();return; }
  if(m.type==='gm'){if(m.verified!==true||!m.commandId||seenGrant.has(m.commandId)||F.status.isGM)return;rememberCommand(m.commandId);const pl=m.payload||{},id=ch.id;if(Object.keys(pl).length===1 && (pl.partyLedger || pl.partyReceipt || pl.appraisal))return window.SessionTable.receive(pl);if(Object.keys(pl).length===1 && (pl.casinoTable || pl.casinoDice || pl.casinoPayout))return onGrant(pl,m.from);if(pl.condition32){window.Condition32?.applyGrant(pl.condition32);return;}if(pl.rest&&window.PartyRest35){window.PartyRest35.receive(pl,m.from);return;}if(pl.secretCheck&&Object.keys(pl).length===1){onGrant(pl,m.from||'Your DM');return;}if(ch.receivedRewards?.includes(m.commandId))return;
    if(pl.adjust&&pl.adjust.character!==ch.name)return UI.toast({text:'DM adjustment not applied',sub:'Open '+pl.adjust.character+' and ask the DM to resend.',kind:'warn'});UI.confirm('Reward / update from '+(m.from||'DM'),'Apply this public campaign delivery to '+ch.name+'? Check you have the correct character open. '+(pl.adjust?pl.adjust.ability.toUpperCase()+' base score → '+pl.adjust.score+'. ':'')+(pl.note||''),'Accept',false).then(ok=>{if(!ok||App.ch?.id!==id)return;if(pl.downtime&&window.Extras35)return window.Extras35.advance(Number(pl.downtime.days)||1,!!pl.downtime.travel,m.from||'Your DM');onGrant(pl,m.from||'Your DM',m.commandId);});return;}
  if (m.type === 'from-player') { if (m.payload?.kind==='party-request' && F.status.isGM) return window.SessionTable.request(m).catch(e=>UI.toast({text:'Party request failed',sub:e.message,kind:'warn'})); if (window.DM35) window.DM35.fromPlayer(m); return; }
  if (m.type === 'loot-claim') { if (window.Table35) window.Table35.onClaim(m); return; }
  if (m.type === 'peer-error') { UI.toast({ text: 'Couldn’t send that through Foundry', sub: m.error || '', kind: 'warn' }); return; }
  if(m.type==='share'){if(!F.policy.playerSharing)return;const p=m.payload||{};if(p.homebrew?.entry?.name)UI.confirm('Unverified homebrew share','Import '+p.homebrew.entry.name+'? Only accept content you recognize and have approved.','Import',false).then(ok=>{if(ok)onShare(p,m.from||'Someone');});return;}
  if (m.type === 'world-time') { if (window.WorldTime35) window.WorldTime35.onTime(m); return; }
  if (m.type === 'gift' || m.type === 'gift-reply') { if (window.Gifts35) window.Gifts35.onMsg(m); return; }
  if (m.type === 'update-available') return offerUpdate(m);
  if (m.type === 'publish-result') { pubBar(null); UI.toast({ text: m.ok ? 'Version ' + m.version + ' published to your group' : 'Publishing failed', sub: m.error || ((m.changed ? m.changed + ' changed files (' + mb(m.bytes) + ') uploaded. ' : 'Nothing new to upload. ') + 'Everyone gets it the next time they open Foundry.'), kind: m.ok ? 'gold' : 'bad' }); return; }
  if (m.type === 'publish-progress') return pubBar(m);
  if (m.type === 'update-progress') { const b = document.querySelector('#updGo'); if (b) b.textContent = 'Downloading ' + m.done + ' / ' + m.total + '…'; return; }
  if (m.type === 'hello') return;
};
B.onMsg(handleMsg); F._handle = handleMsg;

/* ---------- the gamemaster reacts to the table ---------- */
function gmReact(kind, who) {
  const C = window.Chibi; if (!C || !C.say) return;
  const lines = { crit: ['A natural 20! Make it count!', 'Critical! I felt that one from here.', 'Twenty! The dice love you today.'], fumble: ['A natural 1… shake it off.', 'Oof. The dice giveth, the dice taketh.', 'We don’t talk about that roll.'],
    'party-crit': [(who || 'Someone') + ' rolled a natural 20!', 'Big roll from ' + (who || 'the party') + '!'], 'party-fumble': ['Poor ' + (who || 'them') + '… a natural 1.'], turn: ['Your turn! Standard, move, swift: what’s the plan?', 'You’re up!', 'Your move, hero.'] };
  const list = lines[kind]; if (!list) return;
  try { C.say(list[Math.floor(Math.random() * list.length)], { exp: kind === 'fumble' || kind === 'party-fumble' ? 'sad' : 'happy' }); } catch (e) { /* she might be hidden */ }
}
F.gmReact = gmReact;

/* ---------- things the DM hands out ---------- */
function onGrant(p, from, commandId) {
  const App = window.App, ch = App.ch; if (!ch) return;
  if (p.to && p.toName && p.toName !== ch.name && p.charName && p.charName !== ch.name) return;
  // checks, quests, loot piles and inspiration from the DM are handled in table35.js
  if (window.Table35 && window.Table35.onGrant(p, from)) return;
  const done = [];
  App.edit((c) => {
    if(commandId&&(p.xp||p.items||p.coins||p.boon||p.unlock)){
      if(c.receivedRewards?.includes(commandId))return;
      c.receivedRewards=[commandId,...(c.receivedRewards||[])].slice(0,512);
    }
    const d = c.d35;
    if(p.adjust&&d&&p.adjust.character===c.name&&['str','dex','con','int','wis','cha'].includes(p.adjust.ability)&&Number.isSafeInteger(p.adjust.score)&&p.adjust.score>=1&&p.adjust.score<=1000&&d.abil[p.adjust.ability]){d.abil[p.adjust.ability].base=p.adjust.score;done.push(p.adjust.ability.toUpperCase()+' base '+p.adjust.score);}
    if (p.xp && d) { d.xp = num(d.xp) + num(p.xp); done.push(p.xp + ' XP'); }
    if (p.items && d) for (const it of p.items) { const item=Object.assign({qty:1,weight:0},it,{id:E.uid('i'),fromDM:true,equipped:false});
      if(item.bonusText)item.mods=window.FX35.parseMods(item.bonusText);
      if(item.kind)item.srdKind=item.kind;
      d.gear.items.push(item);
      done.push(it.name); }
    if (p.coins && d) for (const k of ['pp', 'gp', 'sp', 'cp']) if (p.coins[k]) { d.gear.coins[k] = num(d.gear.coins[k]) + num(p.coins[k]); done.push(p.coins[k] + ' ' + k); }
    if (p.unlock && window.SRD.ready('feats')) { const e = window.SRD.get('feats', p.unlock.id) || window.SRD.find('feats', p.unlock.name || '').entry; if (e) { const f = window.FX35.featFeature(e, p.unlock.choice || ''); f.origin.story = true; f.origin.fromDM = true; c.features.push(f); done.push(e.name + ' (story unlock)'); } }
    if (p.unlock && p.unlock.text) { const f = window.FX35.homebrewFeature(p.unlock.name || 'Story unlock', p.unlock.text, 'feat'); f.origin.story = true; f.origin.fromDM = true; c.features.push(f); done.push(f.name); }
    if (p.boon && d) { d.boons.push(Object.assign({ id: E.uid('b'), broken: false, oaths: [] }, p.boon)); done.push(p.boon.name); }
    if (p.houseRules) { applyHouse(c, p.houseRules); done.push('house rules'); }
  });
  if (p.houseRules) { App.settings.houseRules = p.houseRules; PG.settings.set({ houseRules: p.houseRules }); }
  if (p.level) { done.push('a level'); setTimeout(() => window.LevelUp && window.LevelUp.open(), 300); }
  if (done.length) UI.toast({ text: from + ' gave you ' + done.join(', '), sub: p.note || '', kind: 'gold', icon: 'chest' });
  if (p.note && !done.length) UI.toast({ text: 'Message from ' + from, sub: p.note, kind: 'info' });
}
function applyHouse(ch, h) {
  window.CampaignRules35?.apply(ch,h);
}
F.applyHouse = applyHouse;
function onShare(p, from) {
  if (p.homebrew && window.Homebrew) { const { type, entry, revisedFrom } = p.homebrew; if (type && entry && entry.name) { window.Homebrew.add(type, entry);
    // a revision: offer to update the characters on this computer that use it (players can keep the old version)
    const users = revisedFrom && window.App.allChars ? window.App.allChars().filter((c) => (c.features || []).some((f) => f.origin && f.origin.lib && (f.name === revisedFrom || f.name === entry.name))) : [];
    if (users.length) UI.confirm(from + ' revised “' + entry.name + '”', 'Update it on ' + users.map((c) => c.name).join(', ') + '? Choose Keep to stay on the old version.', 'Update', false).then((ok) => {
      if (!ok) return; const FX = window.FX35;
      for (const c of users) { const f = c.features.find((x) => x.origin && x.origin.lib && (x.name === revisedFrom || x.name === entry.name)); if (!f) continue; f.name = entry.name; f.desc = (type === 'spells' && entry.level != null ? 'Level ' + entry.level + '. ' : '') + (entry.text || ''); if (type !== 'spells' && entry.bonusText) f.mods = FX.parseMods(entry.bonusText); window.App.saveChar(c); }
      window.App.render(); UI.toast({ text: entry.name + ' updated', kind: 'gold' });
    });
    else UI.toast({ text: from + (revisedFrom ? ' revised “' : ' shared “') + entry.name + '”', sub: 'Saved to your homebrew library.', kind: 'gold', icon: 'quill-ink' }); } }
}
F.shareHomebrew = async (type, entry, revisedFrom) => { if(!F.policy.playerSharing)return UI.toast({text:'Table sharing disabled',kind:'warn'});if(!await UI.confirm('Share public homebrew?','Everyone in the world may receive this entry. Remove all DM-only details before sharing.','Share',false))return;F.send({ type: 'share', payload: { homebrew: { type, entry, revisedFrom: revisedFrom || null } } }); UI.toast({ text: 'Shared “' + entry.name + '” with your group', kind: 'gold' }); };

/* ---------- updates published through Foundry (only changed files are downloaded) ---------- */
const mb = (n) => (n || 0) < 1048576 ? Math.max(1, Math.round((n || 0) / 1024)) + ' KB' : Math.round((n || 0) / 104857.6) / 10 + ' MB';
function pubBar(m) {
  let t = document.querySelector('#pgPubBar');
  if (!m) { if (t) t.remove(); return; }
  if (!t) { t = document.createElement('div'); t.id = 'pgPubBar'; t.className = 'toast info'; t.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:90;padding:10px 14px'; document.body.appendChild(t); }
  t.textContent = m.total ? 'Publishing: uploading ' + m.done + ' / ' + m.total + ' changed files…' : 'Publishing: finishing up…';
}
async function offerUpdate(m) {
  const body = '<p>Pocket Gamemaster <b>' + esc(m.version) + '</b> was published' + (m.from ? ' by <b>' + esc(m.from) + '</b>' : '') + ' in your Foundry game.</p>' + (m.changed ? '<p>Only what changed gets downloaded: <b>' + m.changed + ' file' + (m.changed === 1 ? '' : 's') + ', about ' + mb(m.bytes) + '</b>.</p>' : '') + (m.trusted ? '<p class="hint">It’s signed by the publisher you trust.</p>' : m.firstKey ? '<p class="hint">This is the first update you’ve received. If you install it, updates from this publisher are trusted from now on, and ones signed by anyone else are refused.</p>' : '<p class="hint" style="color:var(--warn)">Careful: this one is signed by a different publisher than the one you trust. Only install it if you know why the key changed.</p>');
  const mm = UI.modal({ title: 'Update available', icon: 'download', cls: 'narrow', body, footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Later</button><button type="button" class="btn primary" id="updGo">Install and restart</button>' });
  mm.querySelector('#updGo').onclick = async () => { const b = mm.querySelector('#updGo'); b.disabled = true; b.textContent = 'Installing…'; const r = await B.installUpdate(!m.trusted); if (!r || !r.ok) { UI.closeModal(); UI.toast({ text: 'Update not installed', sub: (r && r.error) || 'Unknown problem.', kind: 'bad' }); } };
}

/* ---------- guided connection and live diagnostics ---------- */
let wizard = null;
const timeLabel = v => v ? new Date(v).toLocaleTimeString() : 'None yet';
function diagnosticText(s) {
  if (s.connected) return ['Connected', 'Foundry is linked as ' + (s.user || 'your user') + (s.isGM ? ' (DM).' : ' (player).')];
  if (!s.listening) return ['Local server unavailable', s.error || 'Start or restart the local listener. In the browser preview, linking requires the desktop app.'];
  if (s.stage === 'denied') return ['Link code rejected', 'Foundry reached this computer, but the code was incorrect. Copy your own current code into your Foundry client settings.'];
  if (s.stage === 'handshake') return ['Connection reached this computer', 'The WebSocket opened, but authentication has not finished. Verify the module settings and refresh your Foundry tab.'];
  if (s.lastLinked) return ['Connection lost', 'The last session was linked. Keep the correct Foundry tab open and refresh it to reconnect.'];
  return ['Waiting for your Foundry session', 'No WebSocket has reached the app yet. Check the module is enabled and your browser allows local or loopback network access for the Foundry site.'];
}
function paintWizard(s) {
  if (!wizard || !wizard.isConnected) return;
  const d = diagnosticText(s), q = k => wizard.querySelector(k);
  q('#fvState').textContent = d[0]; q('#fvDetail').textContent = d[1];
  q('#fvStateBox').classList.toggle('on', !!s.connected);
  q('#fvCode').textContent = s.token || '—';
  q('#fvLocal').textContent = s.listening ? 'Ready · 127.0.0.1:' + s.port : 'Not listening';
  q('#fvAttempt').textContent = timeLabel(s.lastAttempt);
  q('#fvAuth').textContent = s.connected ? 'Accepted' : s.stage === 'denied' ? 'Rejected' : 'Not connected';
  q('#fvUser').textContent = s.connected ? (s.user || 'Unknown') + ' · ' + (s.world || 'Foundry') + (s.isGM ? ' · DM' : ' · Player') : '—';
  q('#fvOpen').disabled = !s.listening;
  if (s.probe) q('#fvProbe').textContent = (s.probe.ok ? 'Passed: ' : 'Failed: ') + s.probe.detail;
  if (s.configError) q('#fvResult').textContent = s.configError;
}
B.onStatus(s => paintWizard(s));
F.panel = async () => {
  const s = await B.status().catch(e => ({ error: String(e.message || e) })) || {};
  const body = '<div class="fv-status" id="fvStateBox"><span class="dot"></span><b id="fvState"></b></div><p id="fvDetail" class="hint" role="status"></p>' +
    '<div class="fv-code"><small>Your personal link code</small><b id="fvCode">—</b><button type="button" class="mini-btn" id="fvCopy">Copy code</button><button type="button" class="mini-btn" id="fvNew">New code</button></div>' +
    '<h3>1. Connect your own Foundry session</h3><ol class="fv-steps"><li>Keep Pocket Gamemaster open on this computer.</li><li>Open your DM’s Foundry world and log in as your own player (or DM).</li><li>In Foundry: Game Settings → Configure Settings → Pocket Gamemaster Link. Enter the code above and the same port shown in Live diagnostics. Save, then refresh Foundry.</li><li>If the browser asks for local or loopback network access, allow it for your trusted Foundry site only.</li></ol>' +
    '<h3>2. Live diagnostics</h3><div class="grid2"><div class="fld"><span>Local server</span><b id="fvLocal"></b></div><div class="fld"><span>Last browser attempt</span><b id="fvAttempt"></b></div><div class="fld"><span>Authentication</span><b id="fvAuth"></b></div><div class="fld"><span>Linked session</span><b id="fvUser"></b></div></div>' +
    '<p class="hint" id="fvProbe" role="status">Checking local server…</p><div class="row" style="flex-wrap:wrap;gap:6px"><button type="button" class="btn sm" id="fvCheck">Run checks</button><button type="button" class="btn sm" id="fvOpen">Open local test in browser</button><button type="button" class="btn sm" id="fvRestart">Restart listener</button></div><p class="hint" id="fvResult" role="status"></p>' +
    '<details><summary>Browser or Wi-Fi troubleshooting</summary><p class="hint">Chrome and Edge: while on your Foundry site, open the site settings icon next to the address bar → Site settings → Local network access or Loopback network access (if available). Allow for your trusted game site and reload. The local test opening successfully does not prove that the Foundry site has permission.</p><p class="hint">Boingo or other shared Wi-Fi may affect access to the remote Foundry game, but 127.0.0.1 stays on this computer. If Foundry itself fails to load, try a mobile hotspot. Do not disable your firewall, browser security, or forward router ports.</p><p class="hint">If settings are missing, ask your DM to enable Pocket Gamemaster Link. If linked but your character does not sync, ask your DM to assign your actor and ownership.</p></details>' +
    '<details><summary>Advanced port and DM module setup</summary><label class="fld"><span>Local port (match the Foundry client setting)</span><input class="in" id="fvPort" type="number" min="1024" max="65535" step="1" value="' + esc(s.port || 47817) + '"></label><button type="button" class="btn sm" id="fvApplyPort">Apply port</button><p class="hint">The DM installs and enables the module once. Self-hosted: copy the pocket-gamemaster folder into Foundry Data/modules and restart. Forge: use the module zip and manifest via the Forge Assets Library, then enable the module in the world. Players do not need their own server.</p><button type="button" class="btn sm" id="fvFolder">' + icon('folder') + ' Open the module folder</button></details>' +
    '<details><summary>Updates through Foundry</summary><p class="hint">Publish: sends this version to your group. Only files that changed since your last publish are uploaded, and each player downloads only what differs from their copy. Needs the DM account (or the player named as update publisher in the module settings) and upload permission.</p><button type="button" class="btn sm" id="fvPub">' + icon('upload') + ' Publish this version</button> <button type="button" class="btn sm ghost" id="fvUndo" hidden>' + icon('back-forth') + ' Undo last update</button><p class="hint" id="fvUndoInfo"></p></details>';
  const mm = UI.modal({ title: 'Foundry connection', icon: 'd20', body, footer: '<span class="grow"></span><button type="button" class="btn primary" data-close>Done</button>' });
  wizard = mm; paintWizard(s);
  const run = async (o, label) => { const out = mm.querySelector('#fvResult'); if (!PG.desktop) { out.textContent = 'This action requires Pocket Gamemaster desktop.'; return; } try { out.textContent = ''; const r = await B.config(o); paintWizard(r); if (!r.configError && label) out.textContent = label; } catch (e) { out.textContent = String(e.message || e); } };
  const check = async () => { const q=mm.querySelector('#fvProbe'); q.textContent='Checking local server…'; try { const r=await B.config({diagnose:true}); if (!r.probe) q.textContent='Local diagnostic requires the updated desktop app.'; else paintWizard(r); } catch(e) { q.textContent='Check failed: '+String(e.message||e); } };
  mm.querySelector('#fvCopy').onclick = () => run({copyCode:true}, 'Personal link code copied.');
  mm.querySelector('#fvNew').onclick = () => { if (confirm('Generate a new link code? Existing sessions will disconnect.')) run({newToken:true}, 'New code created. Update your Foundry client setting.'); };
  mm.querySelector('#fvCheck').onclick = check;
  mm.querySelector('#fvOpen').onclick = () => run({openTest:true}, 'Browser test opened. It checks local access, not Foundry-site permissions.');
  mm.querySelector('#fvRestart').onclick = async () => { await run({restart:true}, 'Listener restart requested.'); setTimeout(check, 300); };
  mm.querySelector('#fvApplyPort').onclick = async () => { await run({port:Number(mm.querySelector('#fvPort').value)}, 'Port applied. Match it in Foundry.'); setTimeout(check, 300); };
  mm.querySelector('#fvFolder').onclick = () => PG.files.openFolder('foundry');
  mm.querySelector('#fvPub').onclick = async () => { if (!F.connected) return UI.toast({ text: 'Link Foundry first', kind: 'warn' }); const r=await B.publish(); if (r.ok) pubBar({ done: 0, total: 0 }); else UI.toast({ text: 'Could not publish', sub:r.error||'',kind:'bad' }); };
  if (B.lastUpdate) B.lastUpdate().then((u) => { const b = mm.querySelector('#fvUndo'); if (!u || !b) return; b.hidden = false; mm.querySelector('#fvUndoInfo').textContent = 'Last update: ' + u.from + ' → ' + u.to + '. Undo puts the previous files back and restarts.'; b.onclick = async () => { if (!await UI.confirm('Undo the last update?', 'Goes back to version ' + u.from + ' and restarts the app.', 'Undo update')) return; const r = await B.rollback(); if (!r.ok) UI.toast({ text: 'Couldn’t undo', sub: r.error, kind: 'bad' }); }; }).catch(() => {});
  check();
};

/* ---------- party frames on the Battle screen ---------- */
if (UI.Layout) UI.Layout.register('party35', { title: 'Party', icon: 'three-friends', col: 1, order: 12, sub: () => (F.connected ? 'from Foundry' : ''), show: () => F.connected && F.party.length > 0, render: (ch) => '<div class="party35">' + F.party.filter((p) => !p.isGM || p.app).map((p) => {
  const pct = p.max ? Math.max(0, Math.min(100, (p.hp / p.max) * 100)) : 0;
  return '<div class="pm' + (p.active ? '' : ' away') + (p.name === ch.name ? ' me' : '') + '" data-tip="text:' + esc(p.user + (p.app ? ' · Pocket Gamemaster' : ' · Foundry only') + (p.level ? ' · level ' + p.level : '')) + '"><span class="pm-img">' + (p.img && /^(data:|https?:|\/)/.test(p.img) ? '<img alt="" src="' + esc(p.img) + '">' : esc((p.name || '?').charAt(0))) + '</span><span class="pm-b"><b>' + esc(p.name) + '</b><span class="pm-bar"><i style="width:' + pct + '%"></i>' + (p.temp ? '<em style="width:' + Math.min(100, (p.temp / Math.max(1, p.max)) * 100) + '%"></em>' : '') + '<small>' + (p.hp==null?'Hidden':num(p.hp) + ' / ' + num(p.max) + (p.temp ? ' +' + p.temp : '')) + '</small></span><span class="pm-c">' + (p.ac != null ? '<i>AC ' + p.ac + '</i>' : '') + (p.conditions || []).slice(0, 4).map((c) => '<i class="cond">' + esc(c) + '</i>').join('') + '</span></span></div>';
}).join('') + '</div>' });
// a small "Foundry" button in the top bar
document.addEventListener('DOMContentLoaded', () => {});
const addBtn = () => {
  if (document.getElementById('fvttBtn')) return;
  const bar = document.querySelector('.tb-right');
  const b = document.createElement('button'); b.type = 'button'; b.id = 'fvttBtn'; b.className = 'icon-btn fvtt'; b.setAttribute('aria-label', 'Foundry'); b.innerHTML = icon('d20') + '<span class="fdot"></span>'; b.onclick = () => F.panel();
  if (bar) { const undo = bar.querySelector('#undoBtn'); bar.insertBefore(b, undo || bar.firstChild); } else { b.classList.add('floating'); document.body.appendChild(b); }
  setStatus(F.status);
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addBtn); else setTimeout(addBtn, 0);
})();
