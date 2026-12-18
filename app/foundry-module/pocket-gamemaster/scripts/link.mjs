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
  game.settings.register(MOD,'pgmHouse',{scope:'world',config:false,type:Object,default:{},onChange:sendPolicy});
  game.settings.register(MOD, 'updatePublisher', { name: 'Update publisher (optional)', hint: 'Player name allowed to publish Pocket Gamemaster updates besides the DM. Leave empty for DM only.', scope: 'world', config: true, type: String, default: '' });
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
    if(game.user.isGM){relayPlayerAttack(msg);relayEffect(msg);}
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
  Hooks.on('updateUser', (u,change,options,author) => { sendParty(); if (change?.flags?.[MOD]?.update2 !== undefined) checkUpdates(); const flag=change?.flags?.[MOD]?.pgmCommand ?? change?.['flags.'+MOD+'.pgmCommand']; if(flag===undefined)return; const c=parseRecord(u.getFlag(MOD,'pgmCommand')); if(!linked||!validCommand(u,author,c,game.user.id,seenCommands)||u.id===game.user.id)return; seenCommands.add(c.id); if(seenCommands.size>1000)seenCommands.delete(seenCommands.values().next().value); toApp({type:'gm',verified:true,commandId:c.id,payload:grant(c.payload),from:u.name}); });
  Hooks.on('targetToken', (user) => { if(user.id===game.user.id){sendTarget();queueMap();} });
  Hooks.on('canvasReady',sendTarget);
  // the map list: who's on the scene (players: names, pictures, conditions; the GM also gets HP and AC)
  for (const h of ['canvasReady','createToken','updateToken','deleteToken','targetToken','createActiveEffect','deleteActiveEffect']) Hooks.on(h, queueMap);
  Hooks.on('updateActor', queueMap);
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
  ws.onopen = () => { retry = 0; ws.send(JSON.stringify({ type: 'hello', module: game.modules.get(MOD)?.version || '', token, user: game.user.name, userId: game.user.id, isGM: game.user.isGM, world: game.world.title, system: game.system.id, url: window.location.origin, actor: actorSummary(myActor()) })); };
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
  if (m.type === 'welcome') { tokenLibrary.reset(); linked = true; ui.notifications.info('Pocket Gamemaster linked.'); sendPolicy(); sendParty(); sceneLink(m); sendTarget(); sendMap(); checkUpdates(); const c = game.combat; if (c && c.started) sendCombat(c); return; }
  if (m.type === 'denied') { ui.notifications.error('Pocket Gamemaster: ' + m.reason); return; }
  if (m.type === 'roll' && (m.pgmEffect||game.settings.get(MOD, 'rollsToChat'))) {try{return await postRoll(m);}catch(e){if(m.pgmEffect)toApp({type:'pgm-effect-status',ok:false,error:String(e.message||e)});console.warn('PGM roll',e);return;}}
  if (m.type === 'hp' && game.settings.get(MOD, 'syncHp')) return setHp(m);
  if (m.type === 'conditions' && game.settings.get(MOD, 'syncHp')) return setConditions(m.on || []);
  if (m.type === 'sheet') { if(!game.user.isGM){pendingSheet=publicSheet(m.summary);saveSheetSoon();} return; }
  if(m.type==='pgm-clear-snapshots'){if(!game.user.isGM)return adminResult(m,false,'Foundry GM required');try{for(const u of game.users)if(u.getFlag(MOD,'sheet'))await u.unsetFlag(MOD,'sheet');adminResult(m,true);}catch(e){adminResult(m,false,String(e.message||e));}return;}
  if(m.type==='pgm-policy-set'){if(!game.user.isGM)return adminResult(m,false,'Foundry GM required');try{await game.settings.set(MOD,'pgmPolicy',policy(m.policy));sendPolicy();adminResult(m,true);}catch(e){adminResult(m,false,String(e.message||e));}return;}
  if (m.type === 'gm') { if(!game.user.isGM)return adminResult(m,false,'Foundry GM required'); try { if(m.payload?.houseRules){const h=house(m.payload.houseRules);if(!h)throw Error('Invalid rules');await game.settings.set(MOD,'pgmHouse',h);sendPolicy();}else{const p=grant(m.payload);if(!p)throw Error('Unsupported or confidential command; use local DM tools');const to=m.to||'all';if(to!=='all'&&(!game.users.get(to)||game.users.get(to).isGM))throw Error('Choose a player');const id=foundry.utils.randomID(24);await game.user.setFlag(MOD,'pgmCommand',JSON.stringify({id,to,payload:p}));}adminResult(m,true);}catch(e){adminResult(m,false,String(e.message||e));}return; }
  if (m.type === 'to-gm') return; // unauthenticated legacy channel disabled
  if (m.type === 'share') { if(currentPolicy().playerSharing)game.socket.emit(SOCK, { kind: 'share', from: game.user.name, payload: m.payload }); return; }
  if (m.type === 'combat-cmd' && game.user.isGM) { const c = game.combat; if (!c) return; if (m.cmd === 'next') c.nextTurn(); if (m.cmd === 'round') c.nextRound(); if (m.cmd === 'start') c.startCombat(); return; }
  if (m.type === 'publish-update') return toApp({type:'publish-result',ok:false,error:'This app is too old to publish. Update it first.'});
  if (m.type === 'publish-start') return pubStart(m);
  if (m.type === 'publish-blob') return pubBlob(m);
  if (m.type === 'publish-done') return pubDone(m);
  if (m.type === 'party?') return sendParty();
  if (m.type === 'map?') return sendMap();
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
  await ChatMessage.create(data);if(m.pgmEffect)toApp({type:'pgm-effect-status',ok:true});
}
const seenEffects=new Set();
function validEffect(a){return !!a&&typeof a.id==='string'&&a.id.length<=100&&typeof a.sceneId==='string'&&Array.isArray(a.targetIds)&&a.targetIds.length>0&&a.targetIds.length<=80&&new Set(a.targetIds).size===a.targetIds.length&&a.targetIds.every(id=>typeof id==='string'&&id.length<=100)&&['attack','damage','heal'].includes(a.kind)&&typeof a.label==='string'&&a.label.length<=240&&(a.kind==='attack'?Number.isInteger(a.lo)&&a.lo>=2&&a.lo<=20&&Array.isArray(a.hits)&&a.hits.length>0&&a.hits.length<=40&&a.hits.every(h=>h&&[h.d20,h.total,h.damage,h.extra].every(Number.isSafeInteger)&&h.d20>=1&&h.d20<=20&&[h.total,h.damage,h.extra].every(n=>Math.abs(n)<=1000000)):Number.isSafeInteger(a.amount)&&a.amount>=0&&a.amount<=1000000);}
function relayEffect(msg){const a=msg.flags?.[MOD]?.targetEffect;if(!validEffect(a)||!canvas?.ready||a.sceneId!==canvas.scene?.id||msg.speaker?.scene!==a.sceneId||msg.speaker?.token!==a.sourceId||seenEffects.has(a.id)||game.users.activeGM&&game.users.activeGM.id!==game.user.id)return;const author=msg.author||msg.user,u=typeof author==='string'?game.users.get(author):author,src=canvas.scene.tokens.get(a.sourceId);if(!u||!src||(!u.isGM&&!src.actor?.testUserPermission?.(u,'OWNER'))||!u.isGM&&src.hidden||a.targetIds.some(id=>{const t=canvas.scene.tokens.get(id);return !t||!u.isGM&&t.hidden;}))return;if(!linked)return;seenEffects.add(a.id);if(seenEffects.size>2000)seenEffects.delete(seenEffects.values().next().value);toApp({type:'pgm-scene-result',targetEffect:{id:a.id,world:window.location.origin+'|'+game.world.id,sceneId:a.sceneId,sourceId:a.sourceId,targetIds:a.targetIds,kind:a.kind,lo:a.lo,hits:a.hits,amount:a.amount,label:a.label,note:String(a.note||'').slice(0,500),gm:!!u.isGM,author:u.name}});}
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
async function setConditions(on) {
  const a = myActor(); if (!a || !a.isOwner) return;
  const want = new Set(on.map((x) => String(x).toLowerCase()));
  for (const se of CONFIG.statusEffects || []) {
    const id = String(se.id || '').toLowerCase(); if (!id) continue;
    const known = ['blinded', 'confused', 'cowering', 'dazed', 'dazzled', 'deafened', 'disabled', 'dying', 'stable', 'entangled', 'exhausted', 'fatigued', 'fascinated', 'flat-footed', 'frightened', 'grappling', 'pinned', 'helpless', 'invisible', 'nauseated', 'panicked', 'paralyzed', 'petrified', 'prone', 'shaken', 'sickened', 'staggered', 'stunned', 'turned', 'unconscious', 'incorporeal', 'energy-drained', 'dead'];
    if (!known.includes(id)) continue;
    const has = a.statuses ? a.statuses.has(se.id) : false;
    const should = want.has(id);
    if (has === should) continue;
    try { if (a.toggleStatusEffect) await a.toggleStatusEffect(se.id, { active: should }); else { const t = a.getActiveTokens()[0]; if (t) await t.toggleEffect(se, { active: should }); } } catch (e) { console.warn(MOD, 'condition', id, e); }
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
  toApp({ type: 'combat', active: true, started: !!c.started, round: c.round, turn: c.turn, current: cb && orderVisible(cb) ? cb.name : '', mine, order: c.turns.filter(orderVisible).map((t) => ({ name: t.name, init: t.initiative, defeated: t.isDefeated, mine: !!(a && t.actor && t.actor.id === a.id) })) });
}
let partyT = null;
function queueParty() { clearTimeout(partyT); partyT = setTimeout(sendParty, 600); }
function sendParty() {
  const pol=currentPolicy();const members = game.users.filter(u=>!u.isGM).map((u) => {
    const s = publicSheet(parseRecord(u.getFlag(MOD, 'pgmPublicSheet'))), a = u.character;
    const hp = a ? foundry.utils.getProperty(a, 'system.attributes.hp') || {} : {};
    const own=game.user.isGM||u.id===game.user.id;const showHp=own||pol.alliedHp,showAc=own||pol.alliedAc,showCond=own||pol.alliedConditions;return { userId:u.id,user:u.name,active:u.active,isGM:false,app:!!s,name:s?s.name:a?a.name:u.name,img:(s&&s.img)||(a&&a.img)||'',hp:showHp?(s?.hp??(Number(hp.value)||0)):null,max:showHp?(s?.max??(Number(hp.max)||0)):null,temp:showHp?(s?.temp??(Number(hp.temp)||0)):null,ac:showAc?s?.ac??null:null,conditions:showCond?(s?.conditions||(a?.statuses?[...a.statuses]:[])):[],pools:showHp?(s?.pools||[]):[],level:s?.level??null,sheet:game.user.isGM?s:null };
  });
  toApp({ type: 'party', members });
}
/* ---------- messages between players (DM tools, sharing) ---------- */
function onSocket(m) {
  if (!m || !m.kind) return;
  // Raw socket messages cannot authorize grants, house rules, or secret checks.
  if(m.kind==='share'&&currentPolicy().playerSharing)toApp({type:'share',from:'Unverified table share',payload:m.payload});
}
/* ---------- app updates published through Foundry ---------- */
/* ---------- app updates: only the files that changed travel ----------
   Each program file is stored once under its SHA-256 in Data/pocket-gamemaster/updates/files, so a new
   version only uploads what's new, and players only download what differs from their copy. The list of
   files is signed by the publisher's app and checked there; this module just stores and announces it. */
const UPD = 'pocket-gamemaster/updates', FILES = UPD + '/files';
const FPk = () => foundry.applications?.apps?.FilePicker?.implementation || FilePicker;
const canPublish = (u) => !!u && (u.isGM || (String(game.settings.get(MOD, 'updatePublisher') || '').trim().toLowerCase() === String(u.name).toLowerCase() && !!u.name));
async function updDirs() { for (const d of ['pocket-gamemaster', UPD, FILES]) { try { await FPk().createDirectory('data', d); } catch (e) { /* already there */ } } }
async function pubStart(m) {
  if (!canPublish(game.user)) return toApp({ type: 'publish-result', ok: false, error: 'Only the DM, or the player named as update publisher in the module settings, can publish updates.' });
  try {
    await updDirs();
    const r = await FPk().browse('data', FILES);
    const have = new Set((r.files || []).map((f) => decodeURIComponent(String(f).split('/').pop()).replace(/\.json$/, '')));
    const need = (m.hashes || []).filter((h) => /^[0-9a-f]{64}$/.test(h) && !have.has(h));
    toApp({ type: 'publish-need', version: m.version, need });
  } catch (e) { toApp({ type: 'publish-result', ok: false, error: String(e.message || e) }); }
}
async function pubBlob(m) {
  if (!canPublish(game.user) || !/^[0-9a-f]{64}$/.test(m.sha || '')) return;
  try {
    const f = new File([JSON.stringify({ d: m.data })], m.sha + '.json', { type: 'application/json' });
    const res = await FPk().upload('data', FILES, f, {}, { notify: false });
    toApp({ type: 'publish-blob-ok', sha: m.sha, ok: !!(res && (res.path || res.url)), error: res ? '' : 'Upload refused (does this account have permission to upload files?)' });
  } catch (e) { toApp({ type: 'publish-blob-ok', sha: m.sha, ok: false, error: String(e.message || e) }); }
}
async function pubDone(m) {
  if (!canPublish(game.user)) return;
  try {
    await updDirs();
    const name = 'manifest-' + String(m.version).replace(/[^\w.\-]/g, '') + '.json';
    const res = await FPk().upload('data', UPD, new File([m.manifest], name, { type: 'application/json' }), {}, { notify: false });
    const p = res && (res.path || res.url); if (!p) throw new Error('Upload failed (does this account have permission to upload files?)');
    await game.user.setFlag(MOD, 'update2', { version: m.version, path: p, sig: m.sig, pub: m.pub, at: Date.now(), changed: m.changed || 0, bytes: m.bytes || 0 });
    ui.notifications.info('Pocket Gamemaster ' + m.version + ' is published to your group.');
    toApp({ type: 'publish-result', ok: true, version: m.version, changed: m.changed || 0, bytes: m.bytes || 0 });
  } catch (e) { ui.notifications.error('Pocket Gamemaster: ' + (e.message || e)); toApp({ type: 'publish-result', ok: false, error: String(e.message || e) }); }
}
function checkUpdates() {
  let best = null;
  for (const u of game.users) { if (!canPublish(u)) continue; const f = u.getFlag(MOD, 'update2'); if (f && f.version && f.path && (!best || cmp(f.version, best.version) > 0)) best = Object.assign({ from: u.name }, f); }
  if (!best) return;
  const manifestUrl = new URL(best.path, window.location.origin + '/').href;
  toApp({ type: 'update-offer2', version: best.version, manifestUrl, filesUrl: new URL('files/', manifestUrl).href, sig: best.sig, pub: best.pub, from: best.from });
}
const cmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };

let mapT=null;
function queueMap(){clearTimeout(mapT);mapT=setTimeout(sendMap,300);}
function sendMap(){
  try{
    const scene=canvas?.ready?canvas.scene:null;if(!scene){toApp({type:'map',sceneId:'',tokens:[]});return;}
    const abs=src=>{try{return src?new URL(src,window.location.origin).href:'';}catch(e){return '';}};
    const mine=new Set([...(game.user.targets||[])].map(t=>t.id));
    const isPC=t=>!!t.actor&&game.users.some(u=>!u.isGM&&(u.character?.id===t.actorId||(t.actor.type==='character'&&t.actor.testUserPermission?.(u,'OWNER'))));
    const tokens=scene.tokens.filter(t=>game.user.isGM||(!t.hidden&&t.object?.visible!==false)).slice(0,80).map(t=>{
      const a=t.actor,statuses=[...(a?.statuses||[])].map(String).slice(0,20);
      const o={id:t.id,name:String(t.name||'').slice(0,120),img:abs(t.texture?.src||a?.img||''),statuses,pc:isPC(t),disposition:t.disposition,targeted:mine.has(t.id),hidden:!!t.hidden};
      if(game.user.isGM){const hp=foundry.utils.getProperty(a||{},'system.attributes.hp')||{};const ac=foundry.utils.getProperty(a||{},'system.attributes.ac');const numeric=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v):null;o.hp=numeric(hp.value);o.max=numeric(hp.max);o.ac=numeric(ac?.normal?.total??ac?.normal?.value??ac?.value??(typeof ac==='number'?ac:null));}
      return o;});
    toApp({type:'map',sceneId:scene.id,sceneName:String(scene.name||'').slice(0,120),gm:game.user.isGM,tokens});
  }catch(e){console.warn('PGM map',e);}
}

let statT=null;
function queueStatuses(){clearTimeout(statT);statT=setTimeout(sendStatuses,250);}
function sendStatuses(){
  try{const me=myActor();if(!me||game.user.isGM)return;
    const list=new Set([...(me.statuses||[])].map(String));
    for(const e of me.effects||[]){for(const st of e.statuses||[])list.add(String(st));if(e.name&&!e.disabled)list.add(String(e.name));}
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
