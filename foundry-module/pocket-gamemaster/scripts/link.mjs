import { installTokenLibrary } from './token-library.mjs';
import {policy,house,grant,publicSheet,health,validCommand,parseRecord,sheetForPolicy} from './permissions.mjs';
import { installSceneLink, portraitHTML } from './scene-link.mjs';
/* Pocket Gamemaster Link: connects this Foundry tab to the Pocket Gamemaster app on the same computer
   (ws://127.0.0.1, protected by the link code shown in the app). */
const MOD = 'pocket-gamemaster';
const SOCK = 'module.' + MOD;
const sceneLink = installSceneLink(m => toApp(m));
const tokenLibrary=installTokenLibrary(m=>toApp(m),()=>linked);
const seenCommands=new Set();
const currentPolicy=()=>policy(game.settings.get(MOD,'pgmPolicy'));
const sendPolicy=()=>{toApp({type:'pgm-policy',policy:currentPolicy(),house:Object.keys(game.settings.get(MOD,'pgmHouse')||{}).length?house(game.settings.get(MOD,'pgmHouse')):null,world:window.location.origin+'|'+game.world.id});};
const adminResult=(m,ok,error='')=>toApp({type:'pgm-admin-result',id:m.id||'',ok,error});
let ws = null, linked = false, retry = 0, timer = null, warned = false, lastSheetSave = 0, pendingSheet = null;

Hooks.once('init', () => {
  game.settings.register(MOD,'pgmPolicy',{scope:'world',config:false,type:Object,default:{},onChange:()=>{if(!game.ready)return;sendPolicy();sendParty();sendTarget();if(pendingSheet)saveSheetSoon();if(game.combat?.started)sendCombat(game.combat);}});
  game.settings.register(MOD,'pgmCalendar32',{scope:'world',config:false,type:Object,default:{},onChange:sendCalendar32});
  game.settings.register(MOD,'pgmHouse',{scope:'world',config:false,type:Object,default:{},onChange:sendPolicy});
  game.settings.register(MOD, 'updatePublisher', { name: 'Update publisher (optional)', hint: 'Legacy setting; remote program updates disabled.', scope: 'world', config: false, type: String, default: '' });
  game.settings.register(MOD, 'token', { name: 'Link code', hint: 'The 6-digit code shown in Pocket Gamemaster (top bar → Foundry).', scope: 'client', config: true, type: String, default: '', onChange: () => connect(true) });
  game.settings.register(MOD, 'port', { name: 'Port', hint: 'Only change this if you changed it in the app too.', scope: 'client', config: true, type: Number, default: 47817, onChange: () => connect(true) });
  game.settings.register(MOD, 'syncHp', { name: 'Sync HP and conditions to my character', scope: 'client', config: true, type: Boolean, default: true });
  game.settings.register(MOD, 'rollsToChat', { name: 'Post app rolls to chat', scope: 'client', config: true, type: Boolean, default: true });
});
Hooks.once('ready', () => {
  if(game.user.getFlag(MOD,'sheet'))game.user.unsetFlag(MOD,'sheet').catch(console.warn);
  game.socket.on(SOCK, onSocket);
  connect();
  Hooks.on('combatStart', (c) => sendCombat(c));
  Hooks.on('combatRound', (c) => sendCombat(c));
  Hooks.on('combatTurn', (c) => sendCombat(c));
  // reinforcements, removals, initiative edits and defeated marks reach the app straight away
  for (const h of ['createCombatant', 'deleteCombatant', 'updateCombatant']) Hooks.on(h, (cb) => { const c = cb?.parent || game.combat; if (c && c.active) sendCombat(c); });
  // Foundry's clock drives the app: when the DM moves time (core clock, Simple Calendar or any calendar module), each linked app ticks
  Hooks.on('updateWorldTime', (worldTime, dt) => sendTime(Number(dt) || 0));
  Hooks.on('updateCombat', (c, ch) => { if ('round' in ch || 'turn' in ch || 'started' in ch) sendCombat(c); });
  Hooks.on('deleteCombat', () => toApp({ type: 'combat', active: false, ended: true }));
  Hooks.on('updateActor', (actor, change, options) => {
    if (options && options.pocketGamemaster) return;
    const me = myActor(); if (!me || actor.id !== me.id) return;
    const hp = foundry.utils.getProperty(change, 'system.attributes.hp'); if (!hp&&!Object.keys(change||{}).some(k=>k.startsWith('system.attributes.hp.'))) return;
    const cur = foundry.utils.getProperty(actor, 'system.attributes.hp') || {};
    toApp({ type: 'actor-hp', value: Number(cur.value), max: Number(cur.max), temp: Number(cur.temp || 0) });
  });
  Hooks.on('createChatMessage', (msg) => {
    if(game.user.isGM){relayPlayerAttack(msg);relayEffect(msg);relayCondition32(msg);}
    try{nativeIncoming(msg);}catch(e){console.warn('PGM native attack',e);}
    try{const inc=msg.flags?.[MOD]?.incoming;const me=myActor();if(inc&&me&&!game.user.isGM&&inc.targetActorId===me.id)toApp({type:'incoming',from:String(inc.from||'').slice(0,120),label:String(inc.label||'').slice(0,120),img:String(inc.img||'').slice(0,400),hits:Array.isArray(inc.hits)?inc.hits.slice(0,12).filter(h=>h&&[h.total,h.dmg].every(Number.isFinite)).map(h=>({total:h.total,dmg:h.dmg,d20:Number(h.d20)||0,crit:!!h.crit})):[],id:msg.id});}catch(e){console.warn('PGM incoming',e);}
    if (!msg.rolls || !msg.rolls.length || (msg.flags && msg.flags[MOD]) || msg.isContentVisible===false) return;
    if(!game.user.isGM && ((msg.whisper?.length&&!msg.whisper.includes(game.user.id))||msg.blind))return;
    if(!game.user.isGM&&msg.speaker?.token&&game.scenes.get(msg.speaker.scene)?.tokens.get(msg.speaker.token)?.hidden)return;
    const d20 = msg.rolls.flatMap((r) => r.dice || []).find((d) => d.faces === 20);
    if (!d20 || !d20.results || !d20.results.length) return;
    const v = d20.results.find((x) => x.active !== false)?.result;
    const mine = msg.speaker && msg.speaker.actor && myActor() && msg.speaker.actor === myActor().id;
    if (v === 20 || v === 1) toApp({ type: 'event', kind: v === 20 ? (mine ? 'crit' : 'party-crit') : (mine ? 'fumble' : 'party-fumble'), who: msg.speaker?.alias || '' });
  });
  Hooks.on('updateUser', (u,change,options,author) => { onPeer(u,change,author); sendParty(); if (change?.flags?.[MOD]?.update2 !== undefined) checkUpdates(); const flag=change?.flags?.[MOD]?.pgmCommand ?? change?.['flags.'+MOD+'.pgmCommand']; if(flag===undefined)return; const c=parseRecord(u.getFlag(MOD,'pgmCommand')); if(!linked||!validCommand(u,author,c,game.user.id,seenCommands)||u.id===game.user.id)return; seenCommands.add(c.id); if(seenCommands.size>1000)seenCommands.delete(seenCommands.values().next().value); toApp({type:'gm',verified:true,commandId:c.id,payload:grant(c.payload),from:u.name}); });
  Hooks.on('targetToken', (user) => { if(user.id===game.user.id){sendTarget();queueMap();} });
  Hooks.on('canvasReady',sendTarget);
  // the map list: who's on the scene (players: names, pictures, conditions; the GM also gets HP and AC)
  for (const h of ['canvasReady','createToken','updateToken','deleteToken','targetToken','createActiveEffect','deleteActiveEffect']) Hooks.on(h, queueMap);
  Hooks.on('updateActor', queueMap);
  Hooks.on('sightRefresh', queueMap);
  Hooks.on('canvasTearDown', () => toApp({type:'map',sceneId:'',tokens:[]}));
  // conditions the DM puts on (or takes off) your character
  for (const h of ['createActiveEffect','deleteActiveEffect','updateActiveEffect','updateActor','refreshToken']) Hooks.on(h, queueStatuses);
  Hooks.on('canvasReady', queueStatuses);
  Hooks.on('updateActor', (a) => {queueParty();if([...(game.user.targets||[])].some(t=>t.actor?.id===a.id))sendTarget();});
});

function sendTarget(){const p=currentPolicy();const ts=[...(game.user.targets||[])].filter(t=>t.document?.parent?.id===canvas?.scene?.id&&(game.user.isGM||(!t.document.hidden&&t.visible!==false)));const t=ts[0];toApp({type:'target',name:t?.name||'',tokenId:ts.length===1?t.id:null,targetIds:ts.map(t=>t.id),sceneId:canvas?.scene?.id||'',elevation:t?.document?.elevation||0,statuses:(game.user.isGM||p.enemyConditions)&&t?.actor?.statuses?[...t.actor.statuses]:[],health:!game.user.isGM&&p.enemyHealth&&t?.actor?(()=>{const hp=foundry.utils.getProperty(t.actor,'system.attributes.hp')||{};return health(hp.value,hp.max);})():''});}
// your character: the one assigned to you; players without one use the first character they own (the DM never borrows one)
function myActor() { if (game.user.character) return game.user.character; if (game.user.isGM) return null; const owned=game.actors.filter(a=>a.type==='character'&&a.testUserPermission(game.user,'OWNER'));return owned.length===1?owned[0]:null; }
function connect(force) {
  if (force && ws) { try { ws.close(); } catch (e) { /* closed */ } }
  clearTimeout(timer);
  const token = game.settings.get(MOD, 'token');
  if (!token) { if (!warned) { warned = true; ui.notifications.info('Pocket Gamemaster: open Module Settings and enter the link code from the app to connect.'); } return; }
  const port = game.settings.get(MOD, 'port') || 47817;
  try { ws = new WebSocket('ws://127.0.0.1:' + port); } catch (e) { return schedule(); }
  ws.onopen = () => { retry = 0; thumbsSent.clear(); ws.send(JSON.stringify({ type: 'hello', module: game.modules.get(MOD)?.version || '', token, user: game.user.name, userId: game.user.id, isGM: game.user.isGM, world: game.world.title, system: game.system.id, url: window.location.origin, actor: actorSummary(myActor()) })); };
  ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } onApp(m); };
  ws.onclose = () => { tokenLibrary.reset(); if (linked) ui.notifications.warn('Pocket Gamemaster disconnected. Reconnecting…'); linked = false; schedule(); };
  ws.onerror = () => { /* onclose follows */ };
}
function schedule() { clearTimeout(timer); retry = Math.min(retry + 1, 6); timer = setTimeout(() => connect(), 1500 * retry * retry); }
function toApp(m) { if (ws && linked && ws.readyState === 1) ws.send(JSON.stringify(m)); }
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function actorSummary(a) {
  if (!a) return null;
  const hp = foundry.utils.getProperty(a, 'system.attributes.hp') || {};
  return { id: a.id, name: a.name, img: a.img, hp: Number(hp.value) || 0, max: Number(hp.max) || 0 };
}

/* ---------- messages from the app ---------- */
async function onApp(m) {
  if (['pgm-token-prepare','pgm-token-center','pgm-token-resize'].includes(m.type)) return tokenLibrary.handle(m);
  if (['pgm-scene-request','pgm-scene-hp','pgm-target-hp','pgm-scene-combat','pgm-scene-roll'].includes(m.type)) return sceneLink(m);
  if (m.type === 'welcome') { tokenLibrary.reset(); linked = true; ui.notifications.info('Pocket Gamemaster linked.'); sendPolicy(); sendParty(); sendTime(0); sceneLink(m); sendTarget(); sendMap(); sendCalendar32(); sendStatuses(); const c = game.combat; if (c && c.started) sendCombat(c); return; }
  if (m.type === 'denied') { ui.notifications.error('Pocket Gamemaster: ' + m.reason); return; }
  if (m.type === 'roll' && (m.pgmEffect||game.settings.get(MOD, 'rollsToChat'))) {try{return await postRoll(m);}catch(e){if(m.pgmEffect)toApp({type:'pgm-effect-status',ok:false,error:String(e.message||e)});console.warn('PGM roll',e);return;}}
  if (m.type === 'hp' && game.settings.get(MOD, 'syncHp')) return setHp(m);
  if (m.type === 'conditions') {if(!game.settings.get(MOD,'syncHp'))return toApp({type:'pgm-condition-ack32',seq:m.seq,ok:false,error:'Condition sync is disabled'}); conditionWork=conditionWork.then(()=>applyConditions32(m)).catch(e=>console.warn('PGM conditions',e));return;}
  if(m.type==='pgm-calendar32'){if(!game.user.isGM)return adminResult(m,false,'Foundry GM required');try{const c=cleanCalendar32(m.calendar),old=game.settings.get(MOD,'pgmCalendar32');if(old?.id&&(old.id!==c.id||old.rev>c.rev||Object.entries(old.members||{}).some(([id,v])=>c.members[id]&&c.members[id].days<v.days)))throw Error('Calendar differs from world or would rewind a player counter; reconcile manually.');if(old?.id&&old.rev===c.rev&&JSON.stringify(old)!==JSON.stringify(c))throw Error('Calendar revision collision; change calendar settings and retry.');await game.settings.set(MOD,'pgmCalendar32',c);sendCalendar32();adminResult(m,true);}catch(e){adminResult(m,false,String(e.message||e));}return;}
  if(m.type==='pgm-condition-request32'){try{const a=myActor(),q=conditionRequest32(m);if(game.user.isGM||!a?.isOwner||!q)throw Error('An owned character and valid request are required');const gm=game.users.filter(u=>u.isGM&&u.active).map(u=>u.id);if(!gm.length)throw Error('No active GM');await ChatMessage.create({content:'Pocket GM condition removal request (see DM Requests).',whisper:gm,flags:{[MOD]:{conditionRequest32:q}}});}catch(e){ui.notifications.warn('Pocket GM: '+String(e.message||e));}return;}
  if (m.type === 'sheet') { if(!game.user.isGM){pendingSheet=publicSheet(m.summary);saveSheetSoon();} return; }
  if(m.type==='pgm-clear-snapshots'){if(!game.user.isGM)return adminResult(m,false,'Foundry GM required');try{for(const u of game.users)if(u.getFlag(MOD,'sheet'))await u.unsetFlag(MOD,'sheet');adminResult(m,true);}catch(e){adminResult(m,false,String(e.message||e));}return;}
  if(m.type==='pgm-policy-set'){if(!game.user.isGM)return adminResult(m,false,'Foundry GM required');try{await game.settings.set(MOD,'pgmPolicy',policy(m.policy));sendPolicy();adminResult(m,true);}catch(e){adminResult(m,false,String(e.message||e));}return;}
  if (m.type === 'gm') { if(!game.user.isGM)return adminResult(m,false,'Foundry GM required'); try { if(m.payload?.houseRules){const h=house(m.payload.houseRules);if(!h)throw Error('Invalid rules');await game.settings.set(MOD,'pgmHouse',h);sendPolicy();}else{const p=grant(m.payload);if(!p)throw Error('Unsupported or confidential command; use local DM tools');const to=m.to||'all';if(to!=='all'&&(!game.users.get(to)||game.users.get(to).isGM))throw Error('Choose a player');const id=foundry.utils.randomID(24);await game.user.setFlag(MOD,'pgmCommand',JSON.stringify({id,to,payload:p}));}adminResult(m,true);}catch(e){adminResult(m,false,String(e.message||e));}return; }
  if (m.type === 'to-gm') return; // unauthenticated legacy channel disabled
  // player <-> player and player -> GM messages (giving items/coins, loot claims, check results). Written as a flag on the
  // sender's own User; Foundry tells every client who made that change, so the receiver can trust who sent it.
  if (['give-item','gift-reply','to-gm-result','loot-claim'].includes(m.type)) { sendPeer(m); return; }
  if (m.type === 'share') { if(currentPolicy().playerSharing)game.socket.emit(SOCK, { kind: 'share', from: game.user.name, payload: m.payload }); return; }
  if (m.type === 'combat-cmd' && game.user.isGM) { const c = game.combat; if (!c) return; if (m.cmd === 'next') c.nextTurn(); if (m.cmd === 'round') c.nextRound(); if (m.cmd === 'start') c.startCombat(); return; }
  if (m.type === 'publish-update') return toApp({type:'publish-result',ok:false,error:'This app is too old to publish. Update it first.'});
  if (['publish-start','publish-blob','publish-done'].includes(m.type)) return toApp({type:'publish-result',ok:false,error:'Remote program updates disabled; use verified local installer.'});
  if (m.type === 'party?') return sendParty();
  if (m.type === 'map?') return sendMap();
  /* ping a token on everyone's map (Foundry's own ping), so the table sees who you mean */
  if (m.type === 'ping') { try { const t=canvas?.tokens?.get(String(m.tokenId||'')); if(t&&(game.user.isGM||(!t.document.hidden&&t.visible!==false))&&canvas.ping)canvas.ping(t.center); } catch(e){console.warn('PGM ping',e);} return; }
  if (m.type === 'target-token') { try { const layer=canvas?.tokens; if(!layer||m.sceneId&&m.sceneId!==canvas.scene?.id)return; if(!m.tokenId){for(const t of [...(game.user.targets||[])])t.setTarget(false,{releaseOthers:false,groupSelection:false});sendTarget();queueMap();return;} const t=layer.get(String(m.tokenId)); if(t&&(game.user.isGM||(!t.document.hidden&&t.visible!==false)))t.setTarget(!t.isTargeted,{releaseOthers:!m.multi,groupSelection:false});sendTarget();queueMap(); } catch(e){console.warn('PGM target',e);} return; }
}
async function postRoll(m) {
  let actor=myActor();
  // GM may use an artwork-only NPC or a uniquely named map token. Players still require their owned actor.
  const docs=canvas?.ready?[...canvas.scene.tokens]:[];
  const owned=actor?docs.filter(t=>t.actorId===actor.id&&(!t.hidden||game.user.isGM)):[];
  const controlled=owned.filter(t=>t.object?.controlled);
  let src=controlled.length===1?controlled[0]:owned.length===1?owned[0]:null;
  if(game.user.isGM&&m.pgmEffect){const norm=x=>String(x||'').trim().toLowerCase(),name=norm(m.sourceName),matches=name?docs.filter(t=>norm(t.name)===name||norm(t.actor?.name)===name):[],selected=docs.filter(t=>t.object?.controlled),matchingSelected=matches.filter(t=>t.object?.controlled);src=matchingSelected.length===1?matchingSelected[0]:matches.length===1?matches[0]:src&&(!matches.length||matches.includes(src))?src:!matches.length&&selected.length===1&&(m.pgmEffect.kind==='heal'||!m.pgmEffect.targetIds?.includes(selected[0].id))?selected[0]:null;if(src)actor=src.actor||null;}
  const targets=[...(game.user.targets||[])].filter(t=>t.document?.parent?.id===canvas?.scene?.id && (!t.document.hidden||game.user.isGM));
  const target=targets.length===1?targets[0].document:null;
  const secret=!!m.secret||!!src?.hidden||!!target?.hidden;
  const name=actor?.name||game.user.name;
  const portraits=portraitHTML(src||actor,src?.name||name,esc)+(target?' → '+portraitHTML(target,target.name,esc):'');
  const rows = (m.rows || []).map((r) => '<div class="row"><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b></div>').join('');
  const content = '<div class="pgm-roll"><div>'+portraits+'</div><h3>' + esc(m.label) + '</h3><div class="tot">' + esc(m.total ?? '') + (m.nat20 ? ' <span class="crit">natural 20</span>' : m.nat1 ? ' <span class="fail">natural 1</span>' : '') + '</div><small>' + esc(m.text || '') + '</small>' + rows + '</div>';
  const data = { content, speaker: src?{scene:canvas.scene.id,token:src.id,actor:src.actorId||null,alias:src.name}:ChatMessage.getSpeaker({ actor }), flags: { [MOD]: { roll: true } } };
  if(m.pgmEffect){if(!game.users.some(u=>u.isGM&&u.active))throw Error('No active GM in Foundry.');const a=m.pgmEffect;if(!src||(!game.user.isGM&&!actor?.testUserPermission?.(game.user,'OWNER'))||!validEffect(a)||a.sceneId!==canvas.scene?.id||(!game.user.isGM&&src.hidden)||a.targetIds.some(id=>{const t=canvas.scene.tokens.get(id);return !t||(!game.user.isGM&&(t.hidden||t.object?.visible===false));}))throw Error('Effect needs an owned source token and valid targets in the active scene.');data.speaker={...data.speaker,scene:canvas.scene.id,token:src.id,actor:src.actorId||null,alias:src.name};data.flags[MOD].targetEffect={...a,sourceId:src.id};if(m.effectOnly||!game.settings.get(MOD,'rollsToChat')||a.targetIds.some(id=>canvas.scene.tokens.get(id)?.hidden))data.whisper=ChatMessage.getWhisperRecipients('GM').map(u=>u.id);}

  if(!game.user.isGM&&!secret&&src&&target&&m.pgmPlayerAttack?.targetId===target.id&&m.pgmPlayerAttack.sceneId===canvas.scene.id&&actor?.testUserPermission?.(game.user,'OWNER')){
    const a=m.pgmPlayerAttack;data.flags[MOD].playerAttack={sceneId:canvas.scene.id,sourceId:src.id,targetId:target.id,lo:a.lo,hits:a.hits};
  }
  if (secret) data.whisper = ChatMessage.getWhisperRecipients('GM').map((u) => u.id);
  if (m.sound !== false) data.sound = CONFIG.sounds.dice;
  const created=await ChatMessage.create(data);if(m.pgmEffect&&game.user.isGM&&created)relayEffect(created);if(m.pgmEffect)toApp({type:'pgm-effect-status',ok:true});
}
const seenEffects=new Set();
function validEffect(a){return !!a&&typeof a.id==='string'&&a.id.length<=100&&typeof a.sceneId==='string'&&Array.isArray(a.targetIds)&&a.targetIds.length>0&&a.targetIds.length<=80&&new Set(a.targetIds).size===a.targetIds.length&&a.targetIds.every(id=>typeof id==='string'&&id.length<=100)&&['attack','damage','heal'].includes(a.kind)&&typeof a.label==='string'&&a.label.length<=240&&(a.kind==='attack'?Number.isInteger(a.lo)&&a.lo>=2&&a.lo<=20&&Array.isArray(a.hits)&&a.hits.length>0&&a.hits.length<=40&&a.hits.every(h=>h&&[h.d20,h.total,h.damage,h.extra].every(Number.isSafeInteger)&&h.d20>=1&&h.d20<=20&&[h.total,h.damage,h.extra].every(n=>Math.abs(n)<=1000000)):Number.isSafeInteger(a.amount)&&a.amount>=0&&a.amount<=1000000);}
function relayEffect(msg){const a=msg.flags?.[MOD]?.targetEffect;if(!validEffect(a)||!canvas?.ready||a.sceneId!==canvas.scene?.id||msg.speaker?.scene!==a.sceneId||msg.speaker?.token!==a.sourceId||seenEffects.has(a.id)||game.users.activeGM&&game.users.activeGM.id!==game.user.id)return;const author=msg.author||msg.user,u=typeof author==='string'?game.users.get(author):author,src=canvas.scene.tokens.get(a.sourceId);if(!u||!src||(!u.isGM&&!src.actor?.testUserPermission?.(u,'OWNER'))||!u.isGM&&src.hidden||a.targetIds.some(id=>{const t=canvas.scene.tokens.get(id);return !t||!u.isGM&&t.hidden;}))return;if(!linked)return;seenEffects.add(a.id);if(seenEffects.size>2000)seenEffects.delete(seenEffects.values().next().value);sceneLink({type:'pgm-scene-request'});toApp({type:'pgm-scene-result',targetEffect:{id:a.id,world:window.location.origin+'|'+game.world.id,sceneId:a.sceneId,sourceId:a.sourceId,targetIds:a.targetIds,kind:a.kind,lo:a.lo,hits:a.hits,amount:a.amount,label:a.label,note:String(a.note||'').slice(0,500),gm:!!u.isGM,author:u.name}});}
function relayPlayerAttack(msg){
  const a=msg.flags?.[MOD]?.playerAttack; if(!a||!msg.id||!canvas?.ready||a.sceneId!==canvas.scene?.id||msg.speaker?.scene!==a.sceneId||msg.speaker?.token!==a.sourceId)return;
  const author=msg.author||msg.user;const u=typeof author==='string'?game.users.get(author):author;
  const src=canvas.scene.tokens.get(a.sourceId),target=canvas.scene.tokens.get(a.targetId);
  if(!u||u.isGM||!src||src.hidden||!target||target.hidden||src.id===target.id||!src.actor?.testUserPermission?.(u,'OWNER'))return;
  if(!Number.isInteger(a.lo)||a.lo<2||a.lo>20||!Array.isArray(a.hits)||a.hits.length<1||a.hits.length>40||a.hits.some(h=>![h.d20,h.total,h.damage,h.extra].every(Number.isSafeInteger)||h.d20<1||h.d20>20||[h.total,h.damage,h.extra].some(n=>Math.abs(n)>1000000)))return;
  toApp({type:'pgm-scene-result',playerAttack:{id:msg.id,author:u.name,sceneId:a.sceneId,world:window.location.origin+'|'+game.world.id,sourceId:src.id,targetId:target.id,lo:a.lo,hits:a.hits,label:String(msg.content||'').slice(0,0)}});
}
async function setHp(m) {
  const a = myActor(); if (!a || !a.isOwner) return;
  const cur = foundry.utils.getProperty(a, 'system.attributes.hp'); if (!cur) return;
  const upd = {};
  if (Number.isFinite(m.cur) && Number(cur.value) !== m.cur) upd['system.attributes.hp.value'] = m.cur;
  if (Number.isFinite(m.temp) && 'temp' in cur && Number(cur.temp || 0) !== m.temp) upd['system.attributes.hp.temp'] = m.temp;
  if (Number.isFinite(m.nonlethal) && 'nonlethal' in cur && Number(cur.nonlethal || 0) !== m.nonlethal) upd['system.attributes.hp.nonlethal'] = m.nonlethal;
  if (Object.keys(upd).length) await a.update(upd, { pocketGamemaster: true });
}
async function setConditions(on,remove=null) {
  const a = myActor(); if(game.user.isGM)return; if (!a || !a.isOwner) throw Error('No owned actor');
  const want = new Set(on.map((x) => conditionId32(String(x).toLowerCase()))),rem=remove===null?null:new Set(remove.map(x=>conditionId32(String(x).toLowerCase())));
  for (const se of CONFIG.statusEffects || []) {
    const id = String(se.id || '').toLowerCase(); if (!id) continue;
    const known = ['blinded', 'confused', 'cowering', 'dazed', 'dazzled', 'deafened', 'disabled', 'dying', 'stable', 'entangled', 'exhausted', 'fatigued', 'fascinated', 'flat-footed', 'frightened', 'grappling', 'pinned', 'helpless', 'invisible', 'nauseated', 'panicked', 'paralyzed', 'petrified', 'prone', 'shaken', 'sickened', 'staggered', 'stunned', 'turned', 'unconscious', 'incorporeal', 'energy-drained', 'dead'];
    if (!known.includes(id)) continue;
    const has = a.statuses ? a.statuses.has(se.id) : false;
    const should = want.has(id);
    if (has === should || (!should&&rem&&!rem.has(id))) continue;
    try { if (a.toggleStatusEffect) await a.toggleStatusEffect(se.id, { active: should }); else { const t = a.getActiveTokens()[0]; if (t) await t.toggleEffect(se, { active: should }); } } catch (e) { throw Error('Condition '+id+': '+String(e.message||e)); }
  }
}
function saveSheetSoon() {
  const now = Date.now(); const wait = Math.max(0, 4000 - (now - lastSheetSave));
  clearTimeout(saveSheetSoon.t);
  saveSheetSoon.t = setTimeout(async () => { lastSheetSave = Date.now(); if (pendingSheet) { try { await game.user.setFlag(MOD, 'pgmPublicSheet', JSON.stringify(sheetForPolicy(pendingSheet,currentPolicy()))); } catch (e) { console.warn(MOD, e); } } }, wait);
}
function sendCombat(c) {
  if (!c) return;
  const cb = c.combatant, a = myActor();
  const visible = t => game.user.isGM || !(t.hidden || t.token?.hidden);const pc=t=>!!t.actor&&game.users.some(u=>!u.isGM&&(u.character?.id===t.actor.id||(t.actor.type==='character'&&t.actor.testUserPermission?.(u,'OWNER'))));const orderVisible=t=>visible(t)&&(game.user.isGM||currentPolicy().enemyInitiative||pc(t));
  const mine = !!(cb && visible(cb) && a && cb.actor && cb.actor.id === a.id);
  toApp({ type: 'combat', active: true, started: !!c.started, round: c.round, turn: c.turn, current: cb && orderVisible(cb) ? cb.name : '', mine, order: c.turns.filter(orderVisible).map((t) => ({ name: t.name, init: t.initiative, defeated: t.isDefeated, mine: !!(a && t.actor && t.actor.id === a.id), now: !!(c.started && cb && t.id === cb.id) })) });
}
let partyT = null;
function queueParty() { clearTimeout(partyT); partyT = setTimeout(sendParty, 600); }
const seenPeer = new Set();
const PEER_KIND = { 'give-item': 'gift', 'gift-reply': 'gift-reply', 'to-gm-result': 'from-player', 'loot-claim': 'loot-claim' };
async function sendPeer(m) {
  const policy = currentPolicy();
  if ((m.type === 'give-item' || m.type === 'gift-reply') && policy.itemGiving === false) return;
  const to = m.type === 'to-gm-result' || m.type === 'loot-claim' ? 'gm' : String(m.to || '');
  if (to !== 'gm' && (!game.users.get(to) || to === game.user.id)) return;
  const rec = { id: foundry.utils.randomID(16), at: Date.now(), to, kind: PEER_KIND[m.type], fromName: String(m.fromName || game.user.name).slice(0, 80), giftId: String(m.giftId || '').slice(0, 60), ok: !!m.ok, reason: String(m.reason || '').slice(0, 120), paid: Math.max(0, Math.min(1e7, Number(m.paid) || 0)), payload: m.payload };
  let raw = ''; try { raw = JSON.stringify(rec); } catch (e) { return; }
  if (raw.length > 300000) return toApp({ type: 'peer-error', error: 'Too big to send' });
  try { await game.user.setFlag(MOD, 'pgmPeer', raw); } catch (e) { toApp({ type: 'peer-error', error: e.message }); }
}
function onPeer(u, change, author) {
  const flag = change?.flags?.[MOD]?.pgmPeer ?? change?.['flags.' + MOD + '.pgmPeer'];
  if (flag === undefined || !linked) return;
  if (author !== u.id || u.id === game.user.id) return; // only the player themselves may write their outbox
  let c = null; try { c = JSON.parse(u.getFlag(MOD, 'pgmPeer')); } catch (e) { return; }
  if (!c || !c.id || seenPeer.has(c.id) || Date.now() - Number(c.at || 0) > 600000) return;
  const mine = c.to === game.user.id || (c.to === 'gm' && game.user.isGM);
  if (!mine) return;
  seenPeer.add(c.id); if (seenPeer.size > 1000) seenPeer.delete(seenPeer.values().next().value);
  toApp({ type: c.kind, fromUserId: u.id, fromUser: u.name, fromName: String(c.fromName || u.name).slice(0, 80), giftId: c.giftId, ok: !!c.ok, reason: c.reason, paid: Math.max(0, Number(c.paid) || 0), payload: c.payload });
}
function timeLabel() {
  const t = Number(game.time.worldTime) || 0;
  try { const sc = globalThis.SimpleCalendar?.api?.currentDateTimeDisplay?.(); if (sc && (sc.date || sc.time)) return String([sc.date, sc.time].filter(Boolean).join(' · ')).slice(0, 80); } catch (e) {}
  try { const cal = game.time.calendar; if (cal?.format) { const f = cal.format(t); if (f) return String(f).slice(0, 80); } } catch (e) {}
  const day = Math.floor(t / 86400) + 1, sec = ((t % 86400) + 86400) % 86400;
  return 'Day ' + day + ' · ' + String(Math.floor(sec / 3600)).padStart(2, '0') + ':' + String(Math.floor(sec / 60) % 60).padStart(2, '0');
}
function sendTime(dt) { toApp({ type: 'world-time', worldTime: Number(game.time.worldTime) || 0, dt: Number(dt) || 0, inCombat: !!game.combat?.started, label: timeLabel() }); }
function sendParty() {
  const pol=currentPolicy();const members = game.users.filter(u=>!u.isGM).map((u) => {
    const s = publicSheet(parseRecord(u.getFlag(MOD, 'pgmPublicSheet'))), a = u.character;
    const hp = a ? foundry.utils.getProperty(a, 'system.attributes.hp') || {} : {};
    const own=game.user.isGM||u.id===game.user.id;const showHp=own||pol.alliedHp,showAc=own||pol.alliedAc,showCond=own||pol.alliedConditions;return { userId:u.id,user:u.name,active:u.active,isGM:false,app:!!s,name:s?s.name:a?a.name:u.name,img:(s&&s.img)||(a&&a.img)||'',hp:showHp?(s?.hp??(Number(hp.value)||0)):null,max:showHp?(s?.max??(Number(hp.max)||0)):null,temp:showHp?(s?.temp??(Number(hp.temp)||0)):null,ac:showAc?s?.ac??null:null,skills:s&&s.skills?s.skills:null,conditions:showCond?(s?.conditions||(a?.statuses?[...a.statuses]:[])):[],pools:showHp?(s?.pools||[]):[],level:s?.level??null,sheet:game.user.isGM?s:null };
  });
  toApp({ type: 'party', members });
}
/* ---------- messages between players (DM tools, sharing) ---------- */
function onSocket(m) {
  if (!m || !m.kind) return;
  // Raw socket messages cannot authorize grants, house rules, or secret checks.
  if(m.kind==='share'&&currentPolicy().playerSharing)toApp({type:'share',from:'Unverified table share',payload:m.payload});
}
/* Remote program publishing/download is deliberately disabled. */
function checkUpdates(){}
const integer32=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
function cleanCalendar32(c){
 const txt=(v,n=80)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
 if(!c||!txt(c.id,100)||!txt(c.name)||!integer32(c.year,-1000000,1000000)||!integer32(c.elapsed,0,100000000)||!integer32(c.rev,0,100000000)||!integer32(c.minute,0,1439)||!integer32(c.weekdayOffset,-1000000,1000000))throw Error('Invalid calendar');
 if(!Array.isArray(c.months)||c.months.length<1||c.months.length>48||c.months.some(m=>!txt(m?.name)||!integer32(m.days,1,400))||!integer32(c.month,0,c.months.length-1)||!integer32(c.day,1,c.months[c.month].days))throw Error('Invalid calendar months');
 if(!Array.isArray(c.weekdays)||!c.weekdays.length||c.weekdays.length>20||c.weekdays.some(w=>!txt(w)))throw Error('Invalid weekdays');
 if(!Array.isArray(c.moons)||c.moons.length>20||c.moons.some(m=>!txt(m?.name)||!integer32(m.cycle,1,10000)||!integer32(m.offset,-1000000,1000000)||!/^#[a-f0-9]{6}$/i.test(m.color)))throw Error('Invalid moons');
 const members={};if(!c.members||typeof c.members!=='object'||Array.isArray(c.members)||Object.keys(c.members).length>200)throw Error('Invalid participants');
 for(const [id,m] of Object.entries(c.members)){if(!/^[a-zA-Z0-9_-]{1,100}$/.test(id)||['__proto__','constructor','prototype'].includes(id)||!txt(m?.name,150)||!integer32(m.days,0,100000000))throw Error('Invalid participant');members[id]={name:m.name,days:m.days};}
 return {id:c.id,name:c.name,year:c.year,month:c.month,day:c.day,minute:c.minute,elapsed:c.elapsed,weekdayOffset:c.weekdayOffset,months:c.months.map(m=>({name:m.name,days:m.days})),weekdays:c.weekdays.slice(),moons:c.moons.map(m=>({name:m.name,cycle:m.cycle,offset:m.offset,color:m.color})),members,rev:c.rev};
}
function sendCalendar32(){try{const c=game.settings.get(MOD,'pgmCalendar32');if(!c?.id)return;const {members,...calendar}=cleanCalendar32(c);toApp({type:'pgm-calendar32',calendar,member:members[game.user.id]||null});}catch(e){console.warn('PGM calendar',e);}}
function conditionRequest32(m){if(typeof m?.character!=='string'||!m.character.trim()||m.character.length>150||!/^[a-z][a-z_-]{0,79}$/.test(m.condition||'')||['dead','fatal_exhaustion'].includes(m.condition))return null;return {character:m.character,condition:m.condition,reason:String(m.reason||'').slice(0,400)};}
function relayCondition32(msg){try{const q=conditionRequest32(msg.flags?.[MOD]?.conditionRequest32),id=msg.author?.id||msg.user?.id||msg.user;const u=game.users.get(id);if(!q||!u||u.isGM||!msg.whisper?.includes(game.user.id))return;const owned=game.actors.filter(a=>a.type==='character'&&a.testUserPermission(u,'OWNER'));const a=u.character||(owned.length===1?owned[0]:null);if(!a||!a.testUserPermission(u,'OWNER'))return;const ps=parseRecord(u.getFlag(MOD,'pgmPublicSheet'));if(q.character!==a.name&&q.character!==ps?.name)return;toApp({type:'pgm-condition-request32',id:msg.id,userId:u.id,...q});}catch(e){console.warn('PGM request',e);}}
let conditionWork=Promise.resolve(),conditionBusy=false;
const conditionId32=x=>({severe_exhaustion:'exhausted',fatal_exhaustion:'dead',flat_footed:'flat-footed',energy_drained:'energy-drained'})[x]||x;
async function applyConditions32(m){conditionBusy=true;let ok=true,error='';try{await setConditions(m.on||[],m.seq?m.remove||[]:null);}catch(e){ok=false;error=String(e.message||e);}finally{conditionBusy=false;toApp({type:'pgm-condition-ack32',seq:m.seq,ok,error});sendStatuses();}}

let mapT=null;
function queueMap(){clearTimeout(mapT);mapT=setTimeout(sendMap,300);}
/* token pictures for the app: Foundry already has them loaded, so make a small copy with Foundry's own thumbnail maker
   and send each picture once. Works whatever the server address, certificate or file type (animated tokens get a frame).
   The app shows these instead of fetching the address itself, which often fails on self-hosted games. */
const thumbsSent=new Set();let thumbBusy=false;const thumbQueue=[];
function queueThumbs(urls,srcOf){for(const u of urls){if(!u||thumbsSent.has(u)||thumbQueue.some(q=>q.url===u))continue;thumbQueue.push({url:u,src:srcOf[u]||u});}pumpThumbs();}
async function pumpThumbs(){
  if(thumbBusy)return;thumbBusy=true;
  try{
    const IH=foundry.helpers?.media?.ImageHelper||globalThis.ImageHelper;if(!IH?.createThumbnail){thumbQueue.length=0;return;}
    while(thumbQueue.length){
      if(!(ws&&linked&&ws.readyState===1))return; /* not linked yet: keep the queue, the next map send pumps it again */
      const batch=thumbQueue.splice(0,8),out={};
      for(const q of batch){thumbsSent.add(q.url);try{const r=await IH.createThumbnail(q.src,{width:96,height:96,format:'image/webp',quality:0.8});if(r?.thumb&&r.thumb.length<60000)out[q.url]=r.thumb;}catch(e){/* that picture can't be read: the app shows the initial */}}
      if(Object.keys(out).length)toApp({type:'thumbs',thumbs:out});
    }
  }finally{thumbBusy=false;}
}
function sendMap(){
  try{
    const scene=canvas?.ready?canvas.scene:null;if(!scene){toApp({type:'map',sceneId:'',tokens:[]});return;}
    const abs=src=>{try{return src?new URL(src,window.location.origin).href:'';}catch(e){return '';}};
    const mine=new Set([...(game.user.targets||[])].map(t=>t.id));
    const isPC=t=>!!t.actor&&game.users.some(u=>!u.isGM&&(u.character?.id===t.actorId||(t.actor.type==='character'&&t.actor.testUserPermission?.(u,'OWNER'))));
    const tokens=scene.tokens.filter(t=>game.user.isGM||(!t.hidden&&t.object?.visible===true)).slice(0,80).map(t=>{
      const a=t.actor,statuses=[...(a?.statuses||[])].map(String).slice(0,20);
      const gs=canvas?.grid?.size||scene.grid?.size||100;const o={id:t.id,name:String(t.name||'').slice(0,120),img:abs(t.texture?.src||a?.img||''),statuses,pc:isPC(t),disposition:t.disposition,targeted:mine.has(t.id),hidden:!!t.hidden,gx:Math.round((Number(t.x)||0)/gs),gy:Math.round((Number(t.y)||0)/gs),gw:Math.max(1,Math.round(Number(t.width)||1)),gh:Math.max(1,Math.round(Number(t.height)||1)),mine:!game.user.isGM&&!!a?.isOwner};
      if(game.user.isGM){const hp=foundry.utils.getProperty(a||{},'system.attributes.hp')||{};const ac=foundry.utils.getProperty(a||{},'system.attributes.ac');const numeric=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v):null;o.hp=numeric(hp.value);o.max=numeric(hp.max);o.ac=numeric(ac?.normal?.total??ac?.normal?.value??ac?.value??(typeof ac==='number'?ac:null));}
      return o;});
    toApp({type:'map',sceneId:scene.id,sceneName:String(scene.name||'').slice(0,120),gm:game.user.isGM,tokens});
    const srcOf={};for(const t of scene.tokens){const u=abs(t.texture?.src||t.actor?.img||'');if(u)srcOf[u]=t.texture?.src||t.actor?.img;}
    queueThumbs(tokens.map(t=>t.img),srcOf);
  }catch(e){console.warn('PGM map',e);}
}

let statT=null;
function queueStatuses(){clearTimeout(statT);statT=setTimeout(sendStatuses,250);}
function sendStatuses(){
  if(conditionBusy)return;
  try{const me=myActor();if(!me||game.user.isGM)return;
    const list=new Set([...(me.statuses||[])].map(String));
    for(const e of me.effects||[]){if(e.disabled||e.isSuppressed)continue;for(const st of e.statuses||[])list.add(String(st));if(e.name&&!e.disabled)list.add(String(e.name));}
    toApp({type:'statuses',list:[...list].slice(0,60)});
  }catch(e){console.warn('PGM statuses',e);}
}
// a GM attack rolled in plain Foundry (not through Pocket Gamemaster) at your token
const seenNative=new Set();
function nativeIncoming(msg){
  if(game.user.isGM||!msg?.id||seenNative.has(msg.id)||msg.flags?.[MOD])return;
  const author=msg.author||msg.user;const u=typeof author==='string'?game.users.get(author):author;if(!u?.isGM)return;
  if(!msg.rolls?.length||msg.isContentVisible===false)return;if((msg.whisper?.length&&!msg.whisper.includes(game.user.id))||msg.blind)return;
  const me=myActor();if(!me)return;
  const targeted=[...(u.targets||[])].some(t=>t.actor?.id===me.id);if(!targeted)return;
  const attacks=[],damage=[];
  for(const r of msg.rolls){const d20=(r.dice||[]).find(d=>d.faces===20);if(d20){attacks.push({total:Math.round(r.total),d20:Number(d20.results?.find(x=>x.active!==false)?.result)||0});}else if(Number.isFinite(r.total))damage.push(Math.max(0,Math.round(r.total)));}
  const what=(String(msg.flavor||'')+' '+msg.rolls.map(r=>String(r.options?.flavor||'')+' '+String(r.formula||'')).join(' ')).toLowerCase();
  if(/\b(save|saving throw|check|skill|initiative|ability|concentration|caster level|spell resistance|confirm)\b/.test(what)&&!/\battack\b/.test(what))return;
  if(!attacks.length||!damage.length)return;seenNative.add(msg.id);
  const hits=attacks.map((a,i)=>({total:a.total,d20:a.d20,dmg:damage.length===attacks.length?damage[i]:(i===0?damage.reduce((x,y)=>x+y,0):0),crit:false}));
  toApp({type:'incoming',from:String(msg.speaker?.alias||u.name||'').slice(0,120),label:String(msg.flavor||'').replace(/<[^>]*>/g,'').slice(0,120),hits,id:msg.id,native:true});
}
