/* App: state, persistence, undo, input handling, commands, AI and capability wiring. */
(function () {
'use strict';
const E = window.Engine, UI = window.UI, Sfx = window.Sfx;
const $ = UI.$, esc = UI.esc;
const App = (window.App = { ch: null, V: null, settings: { motion: true }, ai: null, aiImages: false, aiTools: false });
const PG = window.PG, HB = window.HB;
const chars = new Map();
let undoStack = [], redoGuard = false, sceneReturnId = null;

/* ---------- characters ---------- */
App.roster = () => [...chars.values()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).map((c) => ({ id: c.id, name: c.name, subtitle: c.subtitle, portrait: c.portrait }));
App.storageNote = () => (PG.desktop ? 'Saved on this computer in Documents › Pocket Gamemaster › Characters. Every save keeps a backup of the one before.' : 'Saved in this browser. Use Export from the Sheet tab to back up or move a character.');
App.openChar = (id) => {
  const c = chars.get(id); if (!c||deleting34.has(id)) return;
  App.ch = c; undoStack = []; sceneReturnId = null;
  E.normalize(c); migrate(c); E.settle(c, []);
  UI.state.seenEff = new Set(c.features.filter((f) => f.on).map((f) => f.id)); UI.state.bars = {}; UI.state.portrait = null;
  PG.settings.set({ last: id });
  UI.applyTheme(c); App.render();
  setTimeout(()=>{if(App.ch?.id===id){window.Calendar32?.applyRemote();window.Foundry?.syncNow?.(false);}},0);
};
App.openSceneChar = (c) => {
  if (!c?.pgmSceneKey || !App.settings.dm || !window.Foundry?.status?.isGM) return;
  if (!App.ch?.pgmSceneKey) sceneReturnId = App.ch?.id;
  App.ch=c; undoStack=[]; E.normalize(c); migrate(c); E.settle(c,[]);
  UI.state.seenEff=new Set(c.features.filter(f=>f.on).map(f=>f.id));UI.state.bars={};UI.state.portrait=null;
  UI.state.tab='sheet';UI.state.s35='overview';UI.applyTheme(c);App.saveChar(c);App.render();$('#board').scrollTop=0;
};
App.leaveSceneChar=()=>{const id=sceneReturnId||App.roster()[0]?.id;if(!id)return;UI.state.tab='dm';UI.state.dmSub='encounter';App.openChar(id);};
App.addChar = (c, open) => { if(c.pgmSceneKey)delete c.pgmSceneKey; E.normalize(c); chars.set(c.id, c); if (open !== false) App.openChar(c.id); App.saveChar(c); };
App.newCharacter = ({ name, subtitle, kits }) => {
  const c = E.blankCharacter(name); c.subtitle = subtitle || '';
  if (App.ch && App.ch.theme) c.theme = E.clone(App.ch.theme);
  for (const k of kits || []) window.Kits.apply(c, k);
  App.autoHotbar(c);
  App.addChar(c);
  UI.toast({ text: c.name + ' created', kind: 'gold', icon: 'crown', sub: kits && kits.length ? 'Starter kits added' : 'Blank sheet' });
};
App.newCharacter35 = (o) => {
  const D = window.D35, S = window.SRD;
  const c = D.newCharacter(o.name);
  if (App.ch && App.ch.theme) c.theme = E.clone(App.ch.theme);
  const d = c.d35;
  if (o.race && S.get('races', o.race)) d.race = D.raceFromSRD(S.get('races', o.race));
  if (o.gestalt) d.flags.gestalt = true;
  if (o.cls && S.get('classes', o.cls)) { const k = D.classFromSRD(S.get('classes', o.cls), o.level || 1); if (o.gestalt) k.side = 'A'; d.classes.push(k); }
  if (o.gestalt && o.cls2 && S.get('classes', o.cls2)) { const k = D.classFromSRD(S.get('classes', o.cls2), o.level2 || 1); k.side = 'B'; d.classes.push(k); }
  for (const [k, v] of Object.entries(o.abil || {})) if (d.abil[k]) d.abil[k].base = v;
  D.sync(c); E.normalize(c); D.sync(c);
  const hp = E.healthPool(c); if (hp) hp.cur = E.compute(c).pools[hp.id].max;
  c.subtitle = [d.race ? d.race.name : '', d.classes.map((x) => x.name + ' ' + x.level).join(o.gestalt ? ' // ' : ' / ')].filter(Boolean).join(' ');
  App.autoHotbar(c);
  App.addChar(c);
  UI.state.tab = 'sheet'; UI.state.s35 = 'overview'; App.render();
  UI.toast({ text: c.name + ' created', kind: 'gold', icon: 'crown', sub: 'Add feats, skills and gear on the Sheet. Everything adds up by itself.' });
};
App.duplicateChar = (id) => { const c = E.clone(chars.get(id)); delete c.partyPending; c.id = E.uid('c'); c.name += ' (copy)'; c.sample = false; c.createdAt = c.updatedAt = Date.now(); App.addChar(c); };
const deleting34=new Set();
App.deleteChar = async (id) => {
  const c=chars.get(id); if(!c||deleting34.has(id))return false;
  const linked=!!c.pgmCompanionOwner||!!c.d35?.companions?.some(x=>x.fullSheetId);
  const desc=(PG.desktop?'The current file and backup move to Characters > Trash. Use Restore deleted character to recover it.':'This removes the local character. Export it before deleting.')+(linked?' Linked companion records remain intact for recovery; no other sheet is deleted.':'')+' No Foundry actor will be deleted.';
  if(!await UI.confirm('Delete '+c.name+'?',desc,'Move to Trash',true)||chars.get(id)!==c||deleting34.has(id))return false;
  deleting34.add(id); pending.delete(id); failedSaves.delete(id);
  try{
    while(flushing)await new Promise(resolve=>setTimeout(resolve,20));
    if(!c.sample||c.touched){if(await PG.store.save(id,JSON.stringify(c))!==true)throw Error('Latest save was not confirmed.');}
    if(await PG.store.remove(id)!==true)throw Error('Trash operation was not confirmed.');
    chars.delete(id);
    if(App.ch?.id===id){const next=App.roster()[0];if(next)App.openChar(next.id);else{App.ch=null;await boot(true);}}else App.render();
    UI.toast({text:c.name+' removed',sub:PG.desktop?'Recover from Characters > Trash.':'Removed locally.',kind:'gold'});
    return true;
  }catch(e){if(chars.has(id))failedSaves.set(id,c);UI.toast({text:'Character was not removed',sub:String(e?.message||e),kind:'bad',sticky:true});return false;}
  finally{deleting34.delete(id);setDot(failedSaves.size?'error':pending.size?'dirty':'saved');}
};
App.restoreDeleted34=async()=>{
  try{
    const src=await PG.files.openText({kind:'json'});if(!src)return false;
    const c=JSON.parse(src.text);
    if(!c||typeof c.name!=='string'||typeof c.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(c.id)||!Array.isArray(c.stats)||!Array.isArray(c.pools)||!Array.isArray(c.features))throw Error('Choose a Pocket character JSON file.');
    if(chars.has(c.id))throw Error('This character is already in your roster. Use Import for a separate copy.');
    if(!await UI.confirm('Restore '+c.name+'?','Restore this character with its original ID and links. The source file stays in Trash.','Restore',false))return false;
    if(chars.has(c.id))throw Error('This character is already present.');
    c.sample=false;c.touched=true;delete c.pgmSceneKey;E.normalize(c);
    if(await PG.store.save(c.id,JSON.stringify(c))!==true)throw Error('Restored save was not confirmed.');
    App.registerRecovered([c]);App.openChar(c.id);
    UI.toast({text:c.name+' restored',kind:'gold'});return true;
  }catch(e){UI.toast({text:'Could not restore character',sub:String(e?.message||e),kind:'bad',sticky:true});return false;}
};
// every character on this computer, for tools that update them all (homebrew revisions)
App.allChars = () => [...chars.values()];
// Recovery registers only entries already persisted by the recovery workflow.
App.registerRecovered = (entries) => { for (const c of entries) { if (chars.has(c.id)) throw Error('Recovery ID already exists'); } for (const c of entries) chars.set(c.id,c); };
App.themeAll = (theme) => { for (const c of chars.values()) { c.theme = E.clone(theme); App.saveChar(c); } };

/* ---------- saving ---------- */
const pending = new Map(), failedSaves = new Map(); let flushing = false;
App.saveChar = (c) => {
  if (!c||deleting34.has(c.id)) return;
  if(c.pgmSceneKey){try{window.SceneNPC.save(c);}catch(e){UI.toast({text:'NPC sheet could not be saved',sub:e.message,kind:'bad',sticky:true});}return;}
  if (c.sample && !c.touched) return;
  c.updatedAt = Date.now();
  failedSaves.delete(c.id); pending.set(c.id, c);
  setDot('dirty');
  clearTimeout(App._saveT); App._saveT = setTimeout(flush, 650);
};
App.retrySaves = () => {
  for (const [id,c] of failedSaves) if (chars.has(id)) pending.set(id,c);
  failedSaves.clear(); setDot(pending.size ? 'dirty' : 'saved');
  clearTimeout(App._saveT); App._saveT = setTimeout(flush, 0);
};
async function flush() {
  if (flushing) return;
  flushing = true;
  try {
    for (const [id,c] of [...pending]) {
      pending.delete(id);
      if (!chars.has(id)) continue;
      try { if (await PG.store.save(id, JSON.stringify(c)) !== true) throw Error('Save was not confirmed'); failedSaves.delete(id); }
      catch (e) {
        if (!pending.has(id)) failedSaves.set(id,c);
        UI.toast({ text: 'Couldn’t save ' + c.name, kind: 'bad', sticky: true, sub: String((e && e.message) || e).slice(0, 120) + '. Export a recovery file if this continues.', actions: [{label:'Retry save',fn:App.retrySaves}] });
      }
    }
  } finally {
    flushing = false;
    setDot(failedSaves.size ? 'error' : pending.size ? 'dirty' : 'saved');
    if (pending.size) { clearTimeout(App._saveT); App._saveT = setTimeout(flush, 650); }
  }
}
/* Save everything still waiting, and wait until it is written. Used before closing or restarting for an update. */
App.flushAll = async () => {
  clearTimeout(App._saveT);
  for (let i = 0; i < 3 && (flushing || pending.size); i++) {
    while (flushing) await new Promise(r => setTimeout(r, 20));
    if (pending.size) await flush();
  }
  return !pending.size && !failedSaves.size;
};
/* Called by the desktop app before the window closes or restarts for an update.
   true = safe to close. If a save failed, ask: retry, export a recovery file, or close anyway. */
App.confirmClose = async () => {
  const wait = (ms) => new Promise((r) => setTimeout(() => r(false), ms));
  let ok = await Promise.race([App.flushAll().catch(() => false), wait(8000)]);
  while (!ok) {
    const names = [...failedSaves.values(), ...pending.values()].map((c) => c && c.name).filter(Boolean);
    const choice = await new Promise((res) => {
      UI.modal({ title: 'Some changes aren’t saved', icon: 'save', cls: 'narrow',
        body: '<p style="margin:0;color:var(--ink2)">' + esc(names.length ? names.join(', ') : 'A character') + ' couldn’t be saved. If you close now, the latest changes will be lost.</p>',
        footer: '<button type="button" class="btn ghost" id="ccClose">Close anyway</button><span class="grow"></span><button type="button" class="btn" id="ccExport">Export recovery file</button><button type="button" class="btn primary" id="ccRetry">Retry save</button>',
        onClose: () => res('stay'),
        onMount: (m) => { const pick = (v) => () => { UI._onClose = null; UI.closeModal(); res(v); };
          m.querySelector('#ccRetry').onclick = pick('retry'); m.querySelector('#ccExport').onclick = pick('export'); m.querySelector('#ccClose').onclick = pick('close'); } });
    });
    if (choice === 'close') return true;
    if (choice === 'stay') return false;
    if (choice === 'export') { try { await window.Recovery.export(); } catch (e) { /* its own toast explains */ } continue; }
    App.retrySaves(); ok = await Promise.race([App.flushAll().catch(() => false), wait(8000)]);
  }
  return true;
};
function setDot(state) { const d = $('#saveDot'); if (!d) return; d.className = 'save-dot' + (state === 'error' ? ' save-error' : state === 'dirty' ? ' dirty' : PG.desktop ? '' : ' local'); d.title = state === 'error' ? 'Save failed — use Retry save in the notification' : state === 'dirty' ? 'Saving…' : PG.desktop ? 'Saved on this computer' : 'Saved in this browser'; }
App.saveSettings = () => { PG.settings.set({ motion: App.settings.motion !== false, sound: Sfx.on, vol: Sfx.vol, gmName: App.settings.gmName || '', diceSize: App.settings.diceSize || 'both', dm: !!App.settings.dm, otherSystems: !!App.settings.otherSystems, bodyChain: App.settings.bodyChain !== false, pinDelay: App.settings.pinDelay === undefined ? 1000 : Number(App.settings.pinDelay), atkClick: App.settings.atkClick || 'roll', rulings: App.settings.rulings || {}, expect: App.settings.expect || {}, knownTargets: App.settings.knownTargets || {}, campaignDay: Number(App.settings.campaignDay) || 0, fractional: !!App.settings.fractional, laBuyoff: !!App.settings.laBuyoff, uaFeats: !!App.settings.uaFeats, hbTemplates: App.settings.hbTemplates || [], uiMode: App.settings.uiMode === 'adventure' ? 'adventure' : 'classic' }); };

/* ---------- actions, edits, undo ---------- */
function pushUndo() { if (!App.ch) return; const c = E.clone(App.ch); delete c.log; undoStack.push(JSON.stringify(c)); if (undoStack.length > 80) undoStack.shift(); }
App.canUndo = () => undoStack.length > 0;
App.clearUndo=()=>{undoStack=[];};
// Next Round / N / "end turn": one turn while the turn order is running, a whole round otherwise, and nothing
// while Foundry runs the fight (turns35.js)
App.nextRound = () => (window.Turns35 ? window.Turns35.advance() : App.act('Next round', (ev) => E.nextRound(App.ch, ev)));
App.undo = () => {
  if (!undoStack.length || !App.ch) return;
  const prev = JSON.parse(undoStack.pop());
  const log = App.ch.log; Object.keys(App.ch).forEach((k) => { if (k !== 'log') delete App.ch[k]; });
  Object.assign(App.ch, prev, { log });
  E.log(App.ch, 'Undid the last change', 'fade');
  App.ch.touched = true;
  UI.applyTheme(App.ch); App.saveChar(App.ch); App.render();
  UI.toast({ text: 'Undone', kind: 'fade', icon: 'sands-of-time' });
};
App.render = (opts) => { if (!App.ch) return;if(UI.state.tab==='dm'&&(!App.settings.dm||window.Foundry?.dmAllowed?.()===false)){UI.state.tab='battle';} if(App.ch.pgmSceneKey&&UI.state.tab==='dm'){App.leaveSceneChar();return;} App.V = E.compute(App.ch); UI.render(opts);
  let back=document.getElementById('pgmNpcBack');if(!back){back=document.createElement('button');back.id='pgmNpcBack';back.className='btn sm';back.textContent='← Encounter';back.onclick=App.leaveSceneChar;document.querySelector('.topbar')?.appendChild(back);}back.hidden=!App.ch.pgmSceneKey;back.style.display=App.ch.pgmSceneKey?'':'none'; };
App.act = (label, fn) => {
  const ch = App.ch; if (!ch||deleting34.has(ch.id)) return;
  pushUndo();
  const ev = [], before = window.Triggers35 ? window.Triggers35.snap(ch, App.V) : null;
  try { fn(ev, ch); } catch (e) { console.error(e); ev.push({ type: 'toast', text: 'Something went wrong', sub: String(e.message || e), kind: 'bad' }); }
  sync35(ch);
  E.settle(ch, ev);
  for (const f of ch.features) if (f.on && HB.isForm(ch, f) && HB.ensureFormBar(ch, f)) ev.push({ type: 'toast', text: f.name + ' has its own hotbar now', kind: 'gold', icon: f.icon, sub: 'It swaps in while the form is on.' });
  if (!ch.features.some((f) => f.on && HB.isForm(ch, f))) ch.ui.formBarOff = false;
  ch.touched = true;
  App.saveChar(ch); App.render(); process(ev);
  if (before) window.Triggers35.after(ch, before, ev);
};
App.edit = (fn, opts = {}) => {
  const ch = App.ch; if (!ch||deleting34.has(ch.id)) return;
  if (opts.undo !== false) pushUndo();
  try { fn(ch); } catch (e) { console.error(e); UI.toast({ text: 'Could not save that', sub: String(e.message || e), kind: 'bad' }); }
  E.normalize(ch); sync35(ch); const ev = []; E.settle(ch, ev);
  ch.touched = true;
  App.saveChar(ch);
  if (opts.render !== false) App.render(); else App.V = E.compute(ch);
  process(ev);
};
function sync35(ch) { if (ch && ch.d35 && window.D35) { try { const h=App.settings.houseRules;if(h&&JSON.stringify(ch.d35.flags?.house)!==JSON.stringify(h)){ch.d35.flags=ch.d35.flags||{};window.CampaignRules35?.apply(ch,h);} window.D35.sync(ch); } catch (e) { console.error('3.5 sync', e); } } if (window.Foundry && window.Foundry.connected) window.Foundry.afterChange(); }
App.sync35 = sync35;
App.quiet = (fn) => { const ch = App.ch; if (!ch) return; fn(ch); ch.touched = true; App.saveChar(ch); };
function process(ev) {
  let toasts = 0; const sounds = new Set();
  for (const e of ev) {
    if (e.type === 'toast' && toasts < 6) { UI.toast(e); toasts++; }
    else if (e.type === 'sound') sounds.add(e.s);
    else if (e.type === 'float') UI.float(e);
    else if (e.type === 'flash') UI.flash(e);
    else if (e.type === 'save') setTimeout(() => UI.savePrompt(e.fid), 350);
  }
  [...sounds].slice(0, 3).forEach((s, i) => setTimeout(() => Sfx.play(s), i * 90));
  if (window.Chibi) { try { window.Chibi.notice(ev); } catch (e) { console.error(e); } }
  const hp = App.ch && E.healthPool(App.ch);
  if (hp && App.V && App.V.pools[hp.id] && App.V.pools[hp.id].cur > 0 && App.V.pools[hp.id].cur / Math.max(1, App.V.pools[hp.id].max) <= 0.25 && ev.some((e) => e.type === 'float' && e.pool === hp.id && e.kind === 'loss')) Sfx.play('heart');
}
App.process = process;

App.useFeature = (fid, anchor, extra) => {
  const ch = App.ch; const f = ch.features.find((x) => x.id === fid); if (!f) return;
  if (f.origin && f.origin.itemUse && window.Body35) return window.Body35.useItem(f.origin.itemUse);
  if (f.mode === 'toggle' && f.on) return App.act('End ' + f.name, (ev) => E.deactivate(ch, f.id, ev, 'ended'));
  const opts = Object.assign({}, extra || {});
  const acts = [f.action].concat(f.actions || []).filter((a, i, arr) => a && arr.indexOf(a) === i && ch.actionTypes.some((x) => x.id === a));
  if (acts.length > 1 && !opts.act && f.mode !== 'passive') {
    return UI.menuPop('Use ' + f.name + ' as…', acts.map((a) => { const at = ch.actionTypes.find((x) => x.id === a); return { label: at.name, icon: 'hourglass', go: () => App.useFeature(fid, anchor, Object.assign({}, opts, { act: a })) }; }), anchor);
  }
  if (f.param && f.mode !== 'passive' && opts.n === undefined) return UI.paramPop(f, anchor, (n) => App.act(f.name, (ev) => E.activate(ch, f.id, ev, Object.assign({}, opts, { n }))));
  if(f.origin?.type==='campaign-technique'){
    const attack=ch.attacks.find(a=>a.id==='atk_'+f.origin.item), av=attack&&App.V.attacks[attack.id];
    if(!av||!App.V.feats[f.id]?.ok){UI.toast({text:'Technique unavailable',sub:'Equip Jack’s Fullblade and check the once-per-round limit.',kind:'warn'});return;}
    const expr='2d6+'+av.dice.map(dd=>dd.n+'d'+dd.s).join('+')+(av.flat>=0?'+':'')+av.flat+'+'+(App.V.stats.dex?.mod||0);
    const speed=App.V.stats.land?.value??App.V.stats.speed?.value??0,frac=f.origin.id==='jack_horizontal'?1/3:f.origin.id==='jack_vertical'?2/3:1;
    let used=false;App.act(f.name,ev=>{used=E.activate(ch,f.id,ev,{...opts,force:false,free:false});});
    if(used){window.Dice.damage(f.name+' · reach '+Math.floor(speed*frac*100)/100+' ft · '+(f.origin.id==='jack_thrust'?'piercing':'slashing'),expr);UI.toast({text:f.name+' — '+Math.floor(speed*frac*100)/100+' ft',sub:'DM determines affected creatures; apply damage and movement manually.',kind:'gold'});}return;
  }
  App.act(f.name, (ev) => E.activate(ch, f.id, ev, opts));
};
App.hotbarAdd = (k, id, silent, ch) => {
  ch = ch || App.ch;
  E.normalize(ch);
  const { total } = HB.size(ch);
  const slots = silent ? ch.hotbar : HB.main(ch).slots;
  while (slots.length < total) slots.push(null);
  if (slots.some((s) => s && s.k === k && s.id === id)) { if (!silent) UI.toast({ text: 'Already on this hotbar', kind: 'fade' }); return false; }
  const i = slots.findIndex((s) => !s);
  if (i < 0 || i >= total) { if (!silent) UI.toast({ text: 'This hotbar page is full', kind: 'warn', sub: 'Add a page with the ⋯ next to your hotbar, or add a row in Customization.' }); return false; }
  slots[i] = { k, id };
  return true;
};
App.autoHotbar = (ch) => {
  ch = ch || App.ch;
  for (const a of ch.attacks) App.hotbarAdd('a', a.id, true, ch);
  const order = { form: 0, stance: 1, ability: 2, buff: 3, spell: 3, feat: 4, item: 5, trait: 6, condition: 9 };
  for (const f of ch.features.filter((x) => x.mode !== 'passive' && x.kind !== 'condition').sort((a, b) => (order[a.kind] ?? 5) - (order[b.kind] ?? 5))) App.hotbarAdd('f', f.id, true, ch);
};

/* ---------- images ---------- */
App.pickImage = (maxDim) => new Promise((resolve) => {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = async () => {
    const file = inp.files && inp.files[0]; if (!file) return resolve(null);
    try { resolve(await App.prepImage(file, maxDim)); } catch (e) { UI.toast({ text: 'Could not read that image', kind: 'bad' }); resolve(null); }
  };
  inp.click();
});
App.prepImage = async (file, maxDim) => {
  const url = URL.createObjectURL(file);
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const dim = Math.min(maxDim, 1600);
  const s = Math.min(1, dim / Math.max(img.width, img.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  URL.revokeObjectURL(url);
  return cv.toDataURL('image/jpeg', 0.86);
};

/* ---------- export / import ---------- */
App.exportChar = async () => {
  const ch = App.ch; const json = JSON.stringify(ch, null, 1);
  const filename = (E.slug(ch.name) || 'character') + '.json';
  try { const r = await PG.files.saveText({ name: filename, text: json, kind: 'json' }); if (r && r.ok) { UI.toast({ text: 'Exported', kind: 'gold', sub: r.path || filename }); return; } if (r && !r.ok) return; } catch (e) { /* show the text instead */ }
  const m = UI.modal({ title: 'Export ' + ch.name, icon: 'scroll-unfurled', body: '<p class="empty" style="padding:0">Copy this and keep it somewhere safe. Import it from the roster with “Import a saved .json”.</p><textarea class="in mono" rows="12" readonly id="exT">' + esc(json) + '</textarea>', footer: '<span class="grow"></span><button type="button" class="btn" id="exCopy">' + UI.glyph('copy') + ' Copy</button><button type="button" class="btn primary" data-close>Done</button>' });
  m.querySelector('#exCopy').onclick = async () => { try { await navigator.clipboard.writeText(json); UI.toast({ text: 'Copied', kind: 'gold' }); } catch (e) { m.querySelector('#exT').select(); } };
};
App.importJSONFile = async () => {
  try { const f = await PG.files.openText({ kind: 'json' }); if (!f) return; App.importJSON(f.text); }
  catch (e) { UI.toast({ text: 'That file isn’t a character', kind: 'bad' }); }
};
App.importJSON = (text) => {
  const c = JSON.parse(text);
  if (!c || typeof c !== 'object' || !Array.isArray(c.stats || [])) throw new Error('bad');
  if (!c.id || chars.has(c.id)) c.id = E.uid('c');
  c.sample = false; c.touched = true;
  App.addChar(c);
  UI.toast({ text: c.name + ' imported', kind: 'gold', icon: 'scroll-unfurled' });
};

/* ---------- AI (local) ---------- */
App.aiError = (e) => {
  const c = e && e.code;
  if (c === 'no_desktop') return 'The AI runs in the Pocket Gamemaster desktop app.';
  if (c === 'no_model') return 'The AI brain isn’t downloaded yet. Open the AI settings (the spark at the top) to get it.';
  if (c === 'ai_off') return 'The AI is switched off in its settings.';
  if (c === 'invalid_json') return 'The answer came back garbled. Try again, or describe less at once.';
  if (c === 'cancelled') return 'Stopped.';
  if (c === 'crashed') return 'The AI stopped unexpectedly. Try again.';
  return 'Something went wrong while the AI was thinking. Try again.';
};
function ctxSummary(ch, full) {
  const V = App.V || E.compute(ch);
  const L = [];
  L.push('Character: ' + ch.name + (ch.subtitle ? ' (' + ch.subtitle + ')' : ''));
  L.push('Stats (ref=value): ' + ch.stats.map((s) => '@' + s.id + '=' + Math.round(V.stats[s.id].value) + ' ' + s.name + ((s.tags || []).length ? ' [' + s.tags.join(',') + ']' : '')).join('; '));
  L.push('Pools (ref cur/max): ' + ch.pools.map((p) => '@' + p.id + ' ' + V.pools[p.id].cur + '/' + V.pools[p.id].max + ' ' + p.name + (p.kind === 'health' ? ' [health]' : '')).join('; '));
  L.push('Bonus types (id): ' + ch.bonusTypes.map((b) => b.id + (b.stack === 'stack' ? '(stacks)' : '')).join(', '));
  L.push('Action types (id): ' + (ch.actionTypes.map((a) => a.id + '=' + a.name).join(', ') || 'none'));
  L.push('Refreshes (id): round, encounter' + (ch.refreshes.length ? ', ' + ch.refreshes.map((r) => r.id + '=' + r.name).join(', ') : ''));
  L.push('Groups (id): ' + (ch.groups.map((g) => g.id + '=' + g.name).join(', ') || 'none'));
  L.push('Attacks (id [tags]): ' + (ch.attacks.map((a) => a.id + ' ' + a.name + ' [' + (a.tags || []).join(',') + ']').join('; ') || 'none'));
  L.push('Abilities: ' + ch.features.map((f) => f.id + ' "' + f.name + '" ' + f.mode + (E.isOn(f) && f.mode !== 'passive' ? ' (ON' + (typeof f.left === 'number' ? ', ' + f.left + ' rd left' : '') + ')' : '') + (f.cdLeft ? ' (cooldown ' + f.cdLeft + ')' : '') + (full && f.desc ? ': ' + f.desc.slice(0, 260).replace(/\s+/g, ' ') : '')).join(' | '));
  if (ch.combat.inCombat) L.push('In combat, round ' + ch.combat.round);
  return L.join('\n').slice(0, full ? 60000 : 20000);
}
App.ctxSummary = ctxSummary;
App.FEATURE_SCHEMA = 'Feature JSON fields: name (string); icon (game-icons.net name like "magic-swirl","shield","fire","broadsword","bo","fist","muscle-up","run","heart-plus","sun","moon","mountains","tornado","two-shadows","meditation","lotus","hourglass","skull","poison","knockout","terror"); color ("#rrggbb" or ""); cat (category text); kind ("ability"|"buff"|"stance"|"form"|"feat"|"item"|"trait"|"spell"|"condition"); mode ("passive" always on | "toggle" turns on/off with optional duration | "action" one-time use); action (an action type id or ""); costs [{pool: pool id, amt: formula string}]; uses {max: formula string or "", per: "round"|"encounter"| a refresh id |""}; dur {v: formula string or "", u: "rounds"|"minutes"|"hours"|"days"|"encounter"|"perm"}; cd {v: formula or "", after: "use"|"end"}; group (group id or ""); requires [ability ids]; ends [ability ids]; mods [{t: target, v: formula string, bt: bonus type id, op: "add"|"set"|"max"|"min"|"mul", sit: true if situational (shown but not added, e.g. "vs mind-affecting"), note: string, cond: formula when it only applies sometimes, stk: true if it explicitly stacks, dice: "15d10" ONLY for dice targets, dtype: damage type for dice}] where target t is a stat ref (no @), "#tag" for every stat with that tag, "hit:*"/"hit:#tag"/"hit:attackId" to-hit, "dmg:*"/"dmg:#tag"/"dmg:attackId" flat damage, "dice:*"/"dice:#tag"/"dice:attackId" extra damage dice, "max:poolId" pool maximum, "group:groupId" slots, "act:actionId" actions per round; trig [{on: "roundStart"|"roundEnd"|"activate"|"end"|"use"|"encStart"|"encEnd"|"refresh"|"zero", fx: "heal"|"restore"|"damage"|"spend"|"set"|"temp"|"activate"|"deactivate"|"msg", pool: pool id, amt: formula, feat: ability id, text: string, ref: refresh id for on=refresh}]; param {label,min,max,step,def} or null when the player picks a number (use @n in formulas); summon {name,count,max,hp,overflow,endAtZero,persist} or null; activeIf: formula or ""; desc: the full rules text, kept faithful. Formulas may use @ref, @ref.mod, @perm.ref (value without temporary effects), @pool, @pool.max, @round, @n, floor() ceil() min() max().';
function cleanFeature(o, ch) {
  const f = E.blankFeature(Object.assign({}, o, { id: E.uid('f') }));
  const ids = { pools: new Set(ch.pools.map((p) => p.id)), acts: new Set(ch.actionTypes.map((a) => a.id)), bts: new Set(ch.bonusTypes.map((b) => b.id)), groups: new Set(ch.groups.map((g) => g.id)), feats: new Set(ch.features.map((x) => x.id)), refs: new Set(['round', 'encounter'].concat(ch.refreshes.map((r) => r.id))) };
  f.name = String(f.name || 'New ability').slice(0, 80);
  if (!['passive', 'toggle', 'action'].includes(f.mode)) f.mode = 'toggle';
  if (!(window.ICON_SET || {})[f.icon]) f.icon = 'magic-swirl';
  if (!UI.safeColor(f.color)) f.color = '';
  if (!ids.acts.has(f.action)) f.action = '';
  f.costs = (Array.isArray(f.costs) ? f.costs : []).filter((c) => c && ids.pools.has(c.pool)).map((c) => ({ pool: c.pool, amt: String(c.amt ?? '1') }));
  f.uses = { max: String((f.uses && f.uses.max) ?? ''), per: f.uses && ids.refs.has(f.uses.per) ? f.uses.per : (f.uses && f.uses.max ? (ch.refreshes[0] || {}).id || 'encounter' : '') };
  f.dur = { v: String((f.dur && f.dur.v) ?? ''), u: ['rounds', 'minutes', 'hours', 'days', 'encounter', 'perm'].includes(f.dur && f.dur.u) ? f.dur.u : 'rounds' };
  f.cd = { v: String((f.cd && f.cd.v) ?? ''), after: f.cd && f.cd.after === 'end' ? 'end' : 'use' };
  if (!ids.groups.has(f.group)) f.group = '';
  f.requires = (f.requires || []).filter((x) => ids.feats.has(x)); f.ends = (f.ends || []).filter((x) => ids.feats.has(x));
  f.mods = (Array.isArray(f.mods) ? f.mods : []).filter((m) => m && m.t).map((m) => { const x = { t: String(m.t), v: String(m.v ?? '0'), bt: ids.bts.has(m.bt) ? m.bt : 'untyped', op: ['add', 'set', 'max', 'min', 'mul'].includes(m.op) ? m.op : 'add' }; if (m.sit) x.sit = true; if (m.note) x.note = String(m.note); if (m.cond) x.cond = String(m.cond); if (m.stk) x.stk = true; if (m.dice || x.t.startsWith('dice:')) { x.dice = String(m.dice || m.v || ''); if (m.dtype) x.dtype = String(m.dtype); } return x; });
  f.trig = (Array.isArray(f.trig) ? f.trig : []).filter((t) => t && t.on && t.fx).map((t) => ({ on: String(t.on), fx: String(t.fx), pool: ids.pools.has(t.pool) ? t.pool : ((E.healthPool(ch) || {}).id || ''), amt: String(t.amt ?? ''), feat: ids.feats.has(t.feat) ? t.feat : '', text: String(t.text || ''), ref: ids.refs.has(t.ref) ? t.ref : '' }));
  f.on = false; f.left = null; f.cdLeft = 0; f.usesLeft = null;
  if (f.param) { f.param = { label: String(f.param.label || 'Amount'), min: String(f.param.min ?? '0'), max: String(f.param.max ?? ''), step: String(f.param.step ?? '1'), def: String(f.param.def ?? '1') }; f.n = Number(f.param.def) || 0; }
  return f;
}
App.cleanFeature = cleanFeature;
App.aiFeature = async (text, ch, draft) => {
  if (!App.ai) throw { code: 'not_granted' };
  const prompt = 'You turn tabletop RPG rules text into one structured ability for a character-tracking app. The app is rules-free: only use the ids that exist below. Read numbers literally from the text. If a bonus is already part of the character\'s permanent totals, do not add a modifier for it.\n\n' + ctxSummary(ch, false) + '\n\n' + App.FEATURE_SCHEMA + '\n\nRules text from the player:\n"""\n' + text.slice(0, 12000) + '\n"""\n\nReply with ONLY one JSON object with the feature fields. Example: {"name":"Earth Shifting","icon":"mountains","kind":"ability","mode":"toggle","action":"swift","costs":[{"pool":"ki","amt":"6"}],"dur":{"v":"5","u":"rounds"},"cd":{"v":"1","after":"end"},"mods":[{"t":"dice:*","dice":"15d10","dtype":"earth"}],"trig":[],"desc":"…"}';
  const r = await App.ai.json(prompt, { modelTier: 'default' });
  if (!r || typeof r !== 'object' || Array.isArray(r)) throw { code: 'invalid_json' };
  return cleanFeature(r, ch);
};
App.aiAsk = async (q) => {
  if (!App.ai) return;
  const el = UI.answerCard(q, 'Thinking…');
  try {
    const { text } = await App.ai('You are the rules sage inside a player\'s character app. Answer the player\'s question about their own character using only the sheet below and general tabletop knowledge; say when their homebrew text is ambiguous. Keep it short and practical.\n\n' + ctxSummary(App.ch, true) + '\n\nQuestion: ' + q, { onText: ({ text }) => { if (el.isConnected) el.textContent = text; }, cache: false, modelTier: 'default' });
    if (el.isConnected) el.textContent = text;
  } catch (e) { if (el.isConnected) el.textContent = App.aiError(e); }
};
App.aiCommand = async (text) => {
  if (!App.ai) return false;
  const ch = App.ch;
  const st = await App.ai.status().catch(() => null);
  if (!st || !st.ready || st.power === 'off') { UI.toast({ text: 'Didn’t catch that', kind: 'warn', sub: 'Try: next round · rage · take 12 · heal 8 · cast bless · rest · show me #fire' }); return true; }
  const schema = { type: 'object', properties: { action: { enum: ['activate', 'end', 'change_pool', 'temp_hp', 'next_round', 'end_fight', 'rest', 'find', 'none'] }, target: { type: 'string' }, amount: { type: 'number' }, reply: { type: 'string' } } };
  const prompt = 'Turn the player\'s command into one app action. Actions: activate (target = ability name), end (target = active ability), change_pool (target = pool name, amount negative for damage or spending), temp_hp (amount), next_round, end_fight, rest (target = rest name), find (target = words or #tags to search), none (if unclear). Put a very short confirmation in reply.\n\n' + App.ctxSummary(ch, false).slice(0, 6000) + '\n\nCommand: ' + text;
  UI.toast({ text: 'Thinking…', kind: 'fade', icon: 'crystal-ball' });
  try {
    const r = await App.ai.json(prompt, { schema, maxTokens: 200, temperature: 0.1 });
    const a = r.action, tgt = String(r.target || ''), n = Number(r.amount) || 0;
    if (a === 'activate') { const f = findFeature(tgt); if (f) App.useFeature(f.id, $('#cmd')); else throw new Error('no ability ' + tgt); }
    else if (a === 'end') { const f = findFeature(tgt, (x) => x.on); if (f) App.act('End ' + f.name, (ev) => E.deactivate(ch, f.id, ev, 'ended')); else throw new Error('nothing called ' + tgt + ' is on'); }
    else if (a === 'change_pool') { const p = findPool(tgt) || E.healthPool(ch); if (p && n) App.act(p.name, (ev) => E.adjustPool(ch, p.id, Math.round(n), ev)); }
    else if (a === 'temp_hp') { const p = E.healthPool(ch); if (p && n) App.act('Temp HP', (ev) => E.setTemp(ch, p.id, n, ev)); }
    else if (a === 'next_round') App.nextRound();
    else if (a === 'end_fight') App.act('End fight', (ev) => E.endEncounter(ch, ev));
    else if (a === 'rest') { const rr = findRefresh(tgt); if (rr) App.act(rr.name, (ev) => E.refresh(ch, rr.id, ev)); }
    else if (a === 'find') UI.openFind(tgt);
    else throw new Error('unclear');
    if (r.reply && a !== 'find') UI.toast({ text: String(r.reply).slice(0, 140), kind: 'gold', icon: 'crystal-ball' });
  } catch (e) { UI.toast({ text: 'Didn’t catch that', kind: 'warn', sub: e && e.code ? App.aiError(e) : 'Try: next round · rage · take 12 · show me #fire' }); }
  return true;
};

/* ---------- commands ---------- */
const norm = (s) => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
function score(q, name) {
  const a = norm(name), b = norm(q); if (!b) return 0;
  if (a === b) return 100;
  if (a.startsWith(b)) return 85;
  const qw = b.split(' '), nw = a.split(' ');
  if (qw.every((w) => nw.some((x) => x.startsWith(w)))) return 70 - Math.max(0, nw.length - qw.length);
  if (a.includes(b)) return 55;
  const hits = qw.filter((w) => w.length > 2 && nw.some((x) => x.startsWith(w))).length;
  return hits ? 30 + hits * 8 : 0;
}
function findFeature(q, filter) { let best = null, bs = 0; for (const f of App.ch.features) { if (filter && !filter(f)) continue; const s = Math.max(score(q, f.name), score(q, f.id)); if (s > bs) { bs = s; best = f; } } return bs >= 45 ? best : null; }
function findPool(q) { const b = norm(q).replace(/ points?$/, ''); return App.ch.pools.find((p) => norm(p.id) === b || norm(p.abbr) === b || norm(p.name) === b || norm(p.name).startsWith(b)) || null; }
function findRefresh(q) { let best = null, bs = 0; for (const r of App.ch.refreshes) { const s = Math.max(score(q, r.name), score(q, r.id)); if (s > bs) { bs = s; best = r; } } return bs >= 40 ? best : null; }
App.findFeature = findFeature;
App.runCommand = async (raw) => {
  const ch = App.ch; if (!ch) return;
  const text = String(raw || '').trim(); if (!text) return;
  const t = norm(text);
  const hp = E.healthPool(ch);
  let m;
  // pages ("go to spells") and the rules compendium ("rules grapple") come first
  if (window.QoL && window.QoL.command(text, t)) return;
  if (/^#/.test(text.trim()) || (m = /^(?:find|search|show(?: me)?(?: all)?(?: my)?|look up|pull up|what are my|list(?: my)?)\s+(.+)$/.exec(text.trim().toLowerCase()))) {
    const q = m ? m[1].replace(/\b(moves?|abilities|abilitys|stuff|things|skills|powers|techniques)\b/g, '').trim() : text.trim();
    const words = q.split(/\s+/).filter(Boolean);
    const tags = new Set(UI.tagCounts(ch).map(([x]) => x));
    return UI.openFind(words.map((w) => (w.startsWith('#') ? w : tags.has(E.tagSlug(w)) ? '#' + E.tagSlug(w) : w)).join(' '));
  }
  if ((m = /^(?:use|activate|cast|do) (.+?) as (?:an? )?(.+?)(?: action)?$/.exec(t))) {
    const f = findFeature(m[1]); const at = ch.actionTypes.find((a) => norm(a.name) === m[2] || norm(a.abbr) === m[2] || norm(a.id) === m[2].replace(/ /g, ''));
    if (f && at) return App.useFeature(f.id, $('#cmd'), { act: at.id });
  }
  if (/^ready\b/.test(t)) {
    let rest = t.replace(/^ready( an?)?\s*/, '');
    let at = null;
    for (const a of ch.actionTypes.slice().sort((x, y) => norm(y.name).length - norm(x.name).length)) {
      for (const nm of [norm(a.name), norm(a.abbr)].filter(Boolean)) if (rest === nm || rest.startsWith(nm + ' ')) { at = a; rest = rest.slice(nm.length).trim(); break; }
      if (at) break;
    }
    rest = rest.replace(/^action\s*/, '');
    at = at || ch.actionTypes.find((a) => a.id === 'standard') || ch.actionTypes[0];
    if (at) return App.act('Ready', (ev) => E.readyAction(ch, at.id, rest ? text.trim().replace(/^ready\s+(an?\s+)?/i, '').replace(new RegExp('^' + at.name + '\\s*(action\\s*)?', 'i'), '').replace(/^(when|if|for|until)\s+/i, '') : '', ev));
  }
  if (/^(delay|delay my turn|hold my turn)$/.test(t)) return App.act('Delay', () => { ch.combat.delayed = true; E.log(ch, 'Delayed the turn', 'info'); });
  if ((m = /^split (?:my |a |an )?(.+?) (?:into|to|for) (.+)$/.exec(t))) {
    const byName = (x) => ch.actionTypes.find((a) => norm(a.name) === x.trim() || norm(a.abbr) === x.trim() || a.id === x.trim().replace(/ /g, ''));
    const from = byName(m[1]); const to = m[2].split(/ and | \+ |,/).map(byName).filter(Boolean);
    if (from && to.length) return App.act('Split', (ev) => E.split(ch, from.id, to.map((x) => x.id), ev));
  }
  if (/^(next|next round|nr|end turn|end my turn|new round|next turn)$/.test(t)) return App.nextRound();
  if (/^(start|start (the )?(fight|encounter|combat)|roll initiative|initiative|fight)$/.test(t)) return App.act('Start fight', (ev) => E.startEncounter(ch, ev));
  if (/^(end|stop|finish) (the )?(fight|encounter|combat|battle)$/.test(t)) return App.act('End fight', (ev) => E.endEncounter(ch, ev));
  if (t === 'undo') return App.undo();
  if ((m = /^(?:i )?(?:take|took|takes|taking|hit for|got hit for|damage|dmg|ouch|lose|lost) (\d+)(?: (?:damage|dmg|hp|hit points))?(?: .*)?$/.exec(t)) && hp && !/ (ki|pp|mana|points?)$/.test(t.replace(/ damage$/, ''))) {
    const n = +m[1]; const shell = ch.combat.minions.find((x) => x.overflow);
    if (shell) return App.act('Damage', (ev) => { ev.push({ type: 'toast', text: shell.name + ' takes the hit', sub: 'Extra damage carries over to you', kind: 'warn' }); E.minionAdjust(ch, shell.id, -n, ev); E.log(ch, shell.name + ' took ' + n + ' damage', 'bad'); ev.push({ type: 'sound', s: 'hit' }); });
    return App.act('Damage', (ev) => { E.adjustPool(ch, hp.id, -n, ev); E.log(ch, 'Took ' + n + ' damage', 'bad'); ev.push({ type: 'sound', s: 'hit' }); });
  }
  if ((m = /^(?:heal|healed|heals|regain|recover|gain) (\d+)(?: (?:hp|hit points|health))?$/.exec(t)) && hp) {
    const n = +m[1]; return App.act('Heal', (ev) => { const g = E.adjustPool(ch, hp.id, n, ev); E.log(ch, 'Healed ' + g, 'buff'); ev.push({ type: 'sound', s: 'heal' }); });
  }
  if ((m = /^(?:gain |get )?(\d+) temp(?:orary)?(?: hp| hit points)?$/.exec(t) || /^temp(?:orary)?(?: hp)? (\d+)$/.exec(t)) && hp) {
    const n = +m[1]; return App.act('Temp HP', (ev) => E.setTemp(ch, hp.id, n, ev));
  }
  if ((m = /^(?:spend|use|lose|pay|burn) (\d+) (.+)$/.exec(t))) { const p = findPool(m[2]); if (p) { const n = +m[1]; return App.act('Spend', (ev) => { E.adjustPool(ch, p.id, -n, ev); E.log(ch, 'Spent ' + n + ' ' + p.name, 'use'); }); } }
  if ((m = /^(?:gain|regain|restore|recover|get|add) (\d+) (.+)$/.exec(t))) { const p = findPool(m[2]); if (p) { const n = +m[1]; return App.act('Restore', (ev) => { E.adjustPool(ch, p.id, n, ev); E.log(ch, 'Restored ' + n + ' ' + p.name, 'buff'); }); } }
  if ((m = /^set (.+?) (?:to )?(-?\d+)$/.exec(t))) {
    const p = findPool(m[1]); if (p) return App.act('Set', () => { p.cur = +m[2]; E.log(ch, p.name + ' set to ' + m[2], 'info'); });
    const s = ch.stats.find((x) => norm(x.name) === m[1] || norm(x.id) === m[1] || norm(x.abbr) === m[1]); if (s) return App.edit(() => { s.base = +m[2]; });
  }
  if ((m = /^pass (\d+) ?(rounds?|rds?|r|minutes?|mins?|m|hours?|hrs?|h)$/.exec(t))) { const n = +m[1], u = m[2][0]; const r = u === 'h' ? n * 600 : u === 'm' ? n * 10 : n; return App.act('Pass time', (ev) => E.passTime(ch, Math.min(r, 14400), ev)); }
  if ((m = /^(?:take an? |do an? |go |time to )?(.*(?:rest|sleep|dawn|new day|morning).*)$/.exec(t))) { const r = findRefresh(m[1]) || (/(sleep|long|8)/.test(m[1]) ? ch.refreshes.find((x) => x.endTemp) : null); if (r) return App.act(r.name, (ev) => E.refresh(ch, r.id, ev)); }
  if ((m = /^(?:end|stop|drop|deactivate|turn off|cancel|dismiss|exit|leave|shut off) (.+)$/.exec(t))) { const f = findFeature(m[1], (x) => x.on); if (f) return App.act('End ' + f.name, (ev) => E.deactivate(ch, f.id, ev, 'ended')); }
  if ((m = /^(?:activate|turn on|use|cast|enter|go into|go|switch to|trigger|pop|drink|do|start) (.+)$/.exec(t))) { const f = findFeature(m[1]); if (f) return App.useFeature(f.id, $('#cmd')); }
  const direct = findFeature(t);
  if (direct && score(t, direct.name) >= 70) return App.useFeature(direct.id, $('#cmd'));
  if (/\?$/.test(text) || /^(what|how|can|does|do|is|why|when|which|should|tell|explain) /.test(t)) { UI.ensurePanel('gm'); return window.GM.ask(text); }
  if (App.ai) return App.aiCommand(text);
  UI.toast({ text: 'Didn’t catch that', kind: 'warn', sub: 'Try: next round · rage · take 12 · heal 8 · cast bless · rest · show me #fire' });
  Sfx.play('error');
};
function suggestions(q) {
  const t = norm(q); if (!t) return [];
  const out = [];
  const base = ['next round', 'start fight', 'end fight', 'undo', 'take 100 damage', 'heal 50', 'temp 50', 'pass 1 minute', 'ready standard when ', 'delay', 'split standard into move'].concat(UI.tagCounts(App.ch).slice(0, 30).map(([x]) => 'show me #' + x)).concat(App.ch.refreshes.map((r) => r.name.toLowerCase())).concat(App.ch.pools.filter((p) => p.kind !== 'health').map((p) => 'spend 1 ' + (p.abbr || p.name).toLowerCase()));
  for (const b of base) if (b.startsWith(t) || (t.length > 2 && b.includes(t))) out.push({ text: b, note: 'command' });
  const word = t.replace(/^(activate|turn on|use|cast|end|stop|drop|turn off|go) /, '');
  const fs = App.ch.features.map((f) => ({ f, s: score(word, f.name) })).filter((x) => x.s >= 45).sort((a, b) => b.s - a.s).slice(0, 6);
  for (const { f } of fs) out.push({ text: (f.on && f.mode === 'toggle' ? 'end ' : f.mode === 'action' ? 'use ' : 'activate ') + f.name.toLowerCase(), note: f.on ? 'on' : f.mode === 'passive' ? 'passive' : '', icon: f.icon });
  if (window.QoL) for (const x of window.QoL.suggest(q, t)) if (!out.some((o) => o.text === x.text)) out.push(x);
  return out.slice(0, 8);
}

/* ---------- input wiring ---------- */
function wire() {
  const cmd = $('#cmd'), sug = $('#cmdSuggest'); let selI = -1, list = [], hist = [], hi = -1;
  const drawSug = () => { if (!list.length || document.activeElement !== cmd) { sug.hidden = true; return; } sug.hidden = false; sug.innerHTML = list.map((s, i) => '<button type="button" class="' + (i === selI ? 'sel' : '') + '" data-s="' + i + '">' + (s.icon ? UI.icon(s.icon) : '<span style="width:1em"></span>') + esc(s.text) + (s.note ? '<small>' + esc(s.note) + '</small>' : '') + '</button>').join(''); };
  cmd.addEventListener('input', () => { list = suggestions(cmd.value); selI = -1; drawSug(); });
  cmd.addEventListener('blur', () => setTimeout(() => { sug.hidden = true; }, 150));
  cmd.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' && list.length) { selI = (selI + 1) % list.length; drawSug(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { if (list.length && !sug.hidden) { selI = (selI - 1 + list.length) % list.length; drawSug(); } else if (hist.length) { hi = Math.min(hist.length - 1, hi + 1); cmd.value = hist[hi]; } e.preventDefault(); }
    else if (e.key === 'Escape') { cmd.value = ''; list = []; drawSug(); cmd.blur(); }
  });
  sug.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-s]'); if (!b) return; e.preventDefault(); cmd.value = list[+b.dataset.s].text; list = []; drawSug(); $('#cmdForm').requestSubmit(); });
  $('#cmdForm').addEventListener('submit', (e) => { e.preventDefault(); Sfx.unlock(); let v = cmd.value; if (selI >= 0 && list[selI]) v = list[selI].text; if (!v.trim()) return; hist.unshift(v); hist = hist.slice(0, 30); hi = -1; cmd.value = ''; list = []; drawSug(); App.runCommand(v); });

  $('#rosterBtn').onclick = () => UI.roster();
  $('#undoBtn').onclick = () => App.undo();
  $('#skinBtn').onclick = () => { UI.state.tab = 'settings'; App.render(); $('#board').scrollTop = 0; };
$('#tgtBtn').innerHTML = UI.icon('targeted'); $('#tgtBtn').onclick = () => { if (App.ch && window.Extras35) window.Extras35.target(); };
document.addEventListener('keydown', (e) => { if (e.key === 't' && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '') && !document.querySelector('.modal') && App.ch && window.Extras35) window.Extras35.target(); });
  $('#soundBtn').onclick = () => { Sfx.on = !Sfx.on; App.saveSettings(); if (Sfx.on) Sfx.play('ready'); App.render({ board: false }); };
  const board = $('#board');
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; UI.state.tab = b.dataset.tab; App.render(); $('#board').scrollTop = 0; });

  document.addEventListener('click', onClick);
  document.addEventListener('contextmenu', (e) => { const s = e.target.closest('.slot[data-bar][data-i]'); if (!s) return; e.preventDefault(); UI.slotMenu(+s.dataset.i, s, s.dataset.bar); });
  document.addEventListener('submit', (e) => { const f = e.target.closest('[data-gm-form]'); if (!f) return; e.preventDefault(); const inp = f.querySelector('[data-gm-input]'); const v = inp.value.trim(); if (!v) return; inp.value = ''; if (/^(show|find|search|pull up|look up|list)\b/i.test(v) || v.startsWith('#')) App.runCommand(v); else window.GM.ask(v); });
  UI.Layout.wire();
  const aiB = $('#aiBtn'); if (aiB) { aiB.innerHTML = UI.glyph('spark'); aiB.onclick = () => UI.aiSetup(); }
  board.addEventListener('change', onBoardChange);
  board.addEventListener('input', onBoardInput);
  document.addEventListener('keydown', onKey);
  // drag and drop onto the hotbar
  document.addEventListener('dragstart', (e) => { const d = e.target.closest && e.target.closest('[data-drag]'); if (!d) return; e.dataTransfer.setData('text/plain', d.dataset.drag); e.dataTransfer.effectAllowed = 'move'; UI.hideTip(); });
  document.addEventListener('dragover', (e) => { const s = e.target.closest && e.target.closest('[data-drop]'); if (s) { e.preventDefault(); s.classList.add('drag'); } else if (e.target.closest && e.target.closest('#board')) e.preventDefault(); });
  document.addEventListener('dragleave', (e) => { const s = e.target.closest && e.target.closest('[data-drop]'); if (s) s.classList.remove('drag'); });
  document.addEventListener('drop', (e) => {
    const src = e.dataTransfer.getData('text/plain'); if (!src) return;
    const s = e.target.closest('[data-drop]');
    const ch = App.ch; if (!ch) return;
    const lock = (ch.ui || {}).hbLock;
    if (!s) {
      if (src.startsWith('s:') && e.target.closest('#board') && !e.target.closest('.hotbar') && !lock) { e.preventDefault(); const [, bar, j] = src.split(':'); App.edit(() => { const arr = HB.slotsOf(ch, bar); if (arr) arr[+j] = null; }); }
      return;
    }
    e.preventDefault();
    if (lock && src.startsWith('s:')) { UI.toast({ text: 'Hotbars are locked', kind: 'fade', sub: 'Unlock them from the ⋯ next to your hotbar.' }); return; }
    const i = +s.dataset.drop, toBar = s.dataset.bar || 'main';
    App.edit(() => {
      const to = HB.slotsOf(ch, toBar); if (!to) return;
      if (src.startsWith('s:')) {
        const [, fromBar, j] = src.split(':'); const from = HB.slotsOf(ch, fromBar); if (!from) return;
        if (fromBar === toBar) { const tmp = to[i]; to[i] = from[+j]; from[+j] = tmp; }
        else { const it = from[+j]; if (!it) return; if (!to.some((x) => x && x.k === it.k && x.id === it.id)) to[i] = { k: it.k, id: it.id }; }
      } else {
        const [k, id] = [src[0], src.slice(2)];
        for (let q = 0; q < to.length; q++) if (to[q] && to[q].k === k && to[q].id === id) to[q] = null;
        to[i] = { k, id };
      }
    });
  });
  // remember whether the viewer prefers less motion
  window.addEventListener('beforeunload', () => { if (pending.size) flush(); });
}
function onKey(e) {
  if (e.defaultPrevented) return;
  const tag = (e.target.tagName || '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
  if (e.key === 'Escape') { if (!$('#pop').hidden) UI.closePop(); else if ($('#modalRoot').classList.contains('open')) UI.closeModal(); return; }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k' && App.ch && !$('#modalRoot').classList.contains('open')) { e.preventDefault(); $('#cmd').focus(); $('#cmd').select(); return; }
  if (typing || !App.ch || $('#modalRoot').classList.contains('open')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); App.undo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === '/') { e.preventDefault(); $('#cmd').focus(); return; }
  if (e.key === 'n' || e.key === 'N') { e.preventDefault(); Sfx.unlock(); App.nextRound(); return; }
  if (e.key === '[' || e.key === ']') { e.preventDefault(); App.edit(() => HB.setPage(App.ch, (Number(App.ch.ui.hbPage) || 0) + (e.key === ']' ? 1 : -1)), { undo: false }); return; }
  const codes = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];
  const col = codes.indexOf(e.code);
  if (col >= 0) {
    const slots = Number((App.ch.theme || {}).slots) || 12; if (col >= slots) return;
    const i = (e.shiftKey ? slots : 0) + col; const el = document.querySelector('#dock .slot[data-i="' + i + '"]');
    e.preventDefault(); Sfx.unlock(); slotClick(i, el);
  }
}
function slotClick(i, el, bar, shift) {
  const ch = App.ch;
  let s;
  if (bar && bar !== 'main' && !bar.startsWith('form:')) {
    const b = ch.bars.find((x) => x.id === bar);
    s = b && b.auto ? (el && el.dataset.tip ? { k: el.dataset.tip.startsWith('atk:') ? 'a' : 'f', id: el.dataset.tip.split(':')[1] } : null) : (HB.slotsOf(ch, bar) || [])[i];
  } else s = HB.main(ch).slots[i];
  if (!s) { const auto = bar && bar !== 'main' && !bar.startsWith('form:') && ((ch.bars.find((x) => x.id === bar) || {}).auto); if (!auto && window.HotPick) window.HotPick.open(bar || 'main', i); return; }
  Sfx.play('click');
  if (s.k === 'a') { if (ch.d35 && window.Dice) { if ((shift || App.settings.atkClick === 'preview') && UI.attackPreview) { UI.attackPreview(s.id); return; } window.Dice.attack(ch, App.V, s.id); return; } return UI.rollCard(s.id, el); }
  App.useFeature(s.id, el, shift ? { force: true } : undefined);
}
async function onClick(e) {
  Sfx.unlock();
  const el = e.target.closest('[data-a]'); if (!el) return;
  if (el.closest('.modal') && !el.closest('.drawer')) return;
  const a = el.dataset.a, id = el.dataset.id, ch = App.ch; if (!ch) return;
  switch (a) {
    case 'tab': UI.state.tab = el.dataset.tab; App.render(); break;
    case 'sheet-sub': UI.state.sheetSub = id; UI.state.tab = 'sheet'; App.render(); break;
    case 'ab-filter': UI.state.abFilter = id; UI.renderBoard(); break;
    case 'use': App.useFeature(id, el, e.shiftKey ? { force: true } : undefined); break;
    case 'slot': slotClick(+el.dataset.i, el, el.dataset.bar, e.shiftKey); break;
    case 'slot-x': { e.stopPropagation(); const bar = el.dataset.bar || 'main', i = +el.dataset.i; App.edit((c) => { const slots = bar === 'main' ? HB.main(c).slots : HB.slotsOf(c, bar); if (slots && slots[i] !== undefined) slots[i] = null; }, { undo: true }); break; }
    case 'slot-add': { e.stopPropagation(); window.HotPick.open(el.dataset.bar || 'main', +el.dataset.i); break; }
    case 'eff': { const f = ch.features.find((x) => x.id === id); if (!f) break; UI.menuPop(f.name, [{ label: 'End it now', icon: 'cancel', go: () => App.act('End ' + f.name, (ev) => E.deactivate(ch, f.id, ev, 'ended early')) }, { label: 'Edit', icon: 'scroll-unfurled', go: () => UI.editFeature(f.id) }], el); break; }
    case 'end': App.act('End', (ev) => E.deactivate(ch, id, ev, 'ended early')); break;
    case 'next': App.nextRound(); break;
    case 'end-enc': App.act('End fight', (ev) => E.endEncounter(ch, ev)); break;
    case 'pass': UI.passMenu(el); break;
    case 'rest': UI.restMenu(el); break;
    case 'hp-dmg': UI.damagePad('dmg', el); break;
    case 'hp-heal': UI.damagePad('heal', el); break;
    case 'hp-temp': UI.damagePad('temp', el); break;
    case 'pool': UI.poolPop(id, el); break;
    case 'apip': App.act('Action', () => E.toggleAction(ch, id, [])); break;
    case 'm-dmg': case 'm-heal': {
      const p = UI.pop('<h4>' + (a === 'm-dmg' ? 'Damage' : 'Heal') + '</h4><div class="numpad"><input class="in" type="number" id="mVal" placeholder="Amount"><button type="button" class="btn primary" id="mGo">Apply</button></div>', el);
      const go = () => { const n = Math.abs(Math.floor(Number(p.querySelector('#mVal').value) || 0)); if (!n) return; UI.closePop(); App.act('Summon', (ev) => E.minionAdjust(ch, id, a === 'm-dmg' ? -n : n, ev)); };
      p.querySelector('#mGo').onclick = go; p.querySelector('#mVal').addEventListener('keydown', (k) => { if (k.key === 'Enter') go(); }); break;
    }
    case 'm-x': App.act('Dismiss', (ev) => E.dismissMinion(ch, id, ev)); break;
    case 'roll': UI.rollCard(id, el); break;
    case 'edit-f': UI.editFeature(id); break;
    case 'new-f': UI.editFeature(null); break;
    case 'ai-f': UI.aiFeatureModal(); break;
    case 'edit-s': UI.editStat(id); break;
    case 'new-s': UI.editStat(null, el.dataset.sec); break;
    case 'edit-p': UI.editPool(id); break;
    case 'new-p': UI.editPool(null); break;
    case 'edit-a': UI.editAttack(id); break;
    case 'new-a': UI.editAttack(null); break;
    case 'hot-add': App.edit(() => { if (App.hotbarAdd(el.dataset.k || 'f', id)) UI.toast({ text: 'Added to your hotbar', kind: 'gold' }); }, { undo: false }); break;
    case 'kits': UI.kitsModal(); break;
    case 'kit-add': { let n = 0; App.edit(() => { n = window.Kits.apply(ch, id); App.autoHotbar(); }); UI.toast({ text: n ? 'Kit added' : 'Already have everything from that kit', kind: n ? 'gold' : 'fade', sub: n ? n + ' new things' : '' }); break; }
    case 'portrait': UI.portraitMenu(el); break;
    case 'undo': App.undo(); break;
    case 'info-add': App.edit(() => ch.info.push({ k: 'Label', v: '' })); break;
    case 'info-rm': App.edit(() => ch.info.splice(+id, 1)); break;
    case 'rule-add': App.edit(() => {
      const list = ch[id];
      if (id === 'bonusTypes') list.push({ id: UI.uniqueId(list, 'type'), name: 'New type', stack: 'highest' });
      if (id === 'actionTypes') list.push({ id: UI.uniqueId(list, 'action'), name: 'New action', abbr: '', per: '1', shape: 'circle', color: '#9aa5b1' });
      if (id === 'refreshes') list.push({ id: UI.uniqueId(list, 'rest'), name: 'New rest', endTemp: false });
      if (id === 'groups') list.push({ id: UI.uniqueId(list, 'group'), name: 'New group', max: '1', full: 'swap' });
    }); break;
    case 'rule-rm': App.edit(() => { ch[id].splice(+el.dataset.i, 1); }); break;
    case 'act-uses': UI.actUsesPop(+el.dataset.i, el); break;
    case 'sec-up': App.edit(() => { const i = ch.sections.indexOf(id); if (i > 0) { ch.sections.splice(i, 1); ch.sections.splice(i - 1, 0, id); } }); break;
    case 'note-add': App.edit(() => ch.notes.push({ id: E.uid('n'), title: 'New note', text: '' })); break;
    case 'note-rm': if (await UI.confirm('Delete this note?', 'Its text will be gone.', 'Delete', true)) App.edit(() => { ch.notes = ch.notes.filter((n) => n.id !== id); }); break;
    case 'reset-combat': {if(await UI.confirm('Reset local combat tracking?','End the local round tracker, clear spent actions and readied actions. HP, conditions, daily resources and active effects stay unchanged. Foundry combat is managed separately.','Reset',true)&&App.ch?.id===ch.id)App.act('Reset local combat tracking',ev=>{Object.assign(ch.combat,{inCombat:false,round:0,used:{},adj:{},carry:{},ready:null,delayed:false});E.log(ch,'Local combat tracking reset','round');});break;}
    case 'clear-log': if(await UI.confirm('Clear combat log?','Remove this character’s log entries. Character stats and campaign journal are unchanged.','Clear log',true)&&App.ch?.id===ch.id)App.edit(()=>{ch.log=[];});break;
    case 'export': App.exportChar(); break;
    case 'del-char': App.deleteChar(ch.id); break;
    case 'ab-view': App.edit(() => { ch.ui.abView = id; }, { undo: false }); break;
    case 'ab-tag': { const t = UI.state.abTags || (UI.state.abTags = []); const k = t.indexOf(id); if (k >= 0) t.splice(k, 1); else t.push(id); if (UI.state.tab !== 'abilities') UI.state.tab = 'abilities'; App.render(); break; }
    case 'ab-tags-clear': UI.state.abTags = []; UI.renderBoard(); break;
    case 'ab-tags-more': UI.tagPicker(el, (t) => { (UI.state.abTags = UI.state.abTags || []).push(t); UI.renderBoard(); }); break;
    case 'ab-pin': { const f = ch.features.find((x) => x.id === id); if (f) App.edit(() => { f.pin = !f.pin; }, { undo: false }); break; }
    case 'ab-fold': { const fo = ch.ui.folded || (ch.ui.folded = {}); const cur = fo[id] !== undefined ? fo[id] : (id === 'Reference' || id === 'Conditions'); App.edit(() => { fo[id] = !cur; }, { undo: false }); break; }
    case 'find-tag': { const q = (UI.state.find.q || '').split(/\s+/).filter(Boolean); const tg = '#' + id; const k = q.indexOf(tg); if (k >= 0) q.splice(k, 1); else q.push(tg); UI.openFind(q.join(' ')); break; }
    case 'find-clear': UI.openFind(''); break;
    case 'pnl-min': UI.Layout.toggleMin(id); break;
    case 'pnl-menu': UI.Layout.panelMenu(id, el); break;
    case 'lay-presets': UI.Layout.presetsMenu(el); break;
    case 'lay-lock': UI.Layout.toggleLock(); break;
    case 'lay-panels': UI.Layout.panelsMenu(el); break;
    case 'hb-prev': case 'hb-next': App.edit(() => HB.setPage(ch, (Number(ch.ui.hbPage) || 0) + (a === 'hb-next' ? 1 : -1)), { undo: false }); break;
    case 'hb-formoff': App.edit(() => { ch.ui.formBarOff = true; }, { undo: false }); break;
    case 'hb-menu': UI.hotbarMenu(el); break;
    case 'bar-menu': UI.barMenu(id, el); break;
    case 'act-menu': UI.actionMenu(el); break;
    case 'ready-done': App.act('Readied action', () => { E.log(ch, 'Readied action triggered' + (ch.combat.ready && ch.combat.ready.trigger ? ': ' + ch.combat.ready.trigger : ''), 'use'); ch.combat.ready = null; }); break;
    case 'ready-x': App.act('Cancel ready', () => { ch.combat.ready = null; }); break;
    case 'delay-x': App.act('Act now', () => { ch.combat.delayed = false; E.log(ch, 'Stopped delaying', 'info'); }); break;
    case 'cond': UI.condPop(id, el); break;
    case 'gm-stop': window.GM.stop(); break;
    case 'cond-all': App.edit(() => { ch.ui.condAll = !ch.ui.condAll; }, { undo: false }); break;
    case 'immune': UI.immunePop(el); break;
    case 'split-add': UI.splitAddPop(el); break;
    case 'split-rm': App.edit(() => { ch.splits.splice(+el.dataset.i, 1); }); break;
    case 'ai-setup': UI.aiSetup(); break;
  }
}
function onBoardChange(e) {
  const el = e.target, ch = App.ch; if (!ch) return;
  if (el.dataset.ch) return App.edit(() => { ch[el.dataset.ch] = el.value; if (el.dataset.ch === 'subtitle') { ch.subtitleCustom = !!el.value.trim(); if (!ch.subtitleCustom && ch.d35 && window.D35) ch.subtitle = window.D35.classLine(ch); } });
  if (el.dataset.info) { const [i, k] = el.dataset.info.split('.'); return App.edit(() => { ch.info[+i][k] = el.value; }, { render: false }); }
  if (el.dataset.statBase) { const s = ch.stats.find((x) => x.id === el.dataset.statBase); return App.edit(() => { s.base = Number(el.value) || 0; }); }
  if (el.dataset.rule) { const v = el.type === 'checkbox' ? el.checked : el.value; return App.edit(() => UI.setPath(ch, el.dataset.rule, v)); }
  if (el.dataset.noteTitle) { const n = ch.notes.find((x) => x.id === el.dataset.noteTitle); return App.edit(() => { n.title = el.value; }, { render: false }); }
  if (el.dataset.param) { const f = ch.features.find((x) => x.id === el.dataset.param); return App.edit(() => { f.n = Number(el.value) || 0; }, { undo: false }); }
}
let noteT = 0;
function onBoardInput(e) {
  const el = e.target, ch = App.ch; if (!ch) return;
  if (el.dataset.note !== undefined) { const n = ch.notes.find((x) => x.id === el.dataset.note); if (n) { n.text = el.value; clearTimeout(noteT); noteT = setTimeout(() => App.quiet(() => {}), 500); } }
  if (el.dataset.abSearch !== undefined) { UI.state.abSearch = el.value; const g = $('#abGrid'); if (g) g.innerHTML = UI.abilityCards(ch, App.V); }
  if (el.dataset.findSearch !== undefined) { UI.state.find.q = el.value; clearTimeout(App._findT); App._findT = setTimeout(() => { const pos = el.selectionStart; UI.renderBoard(); const n = document.querySelector('[data-find-search]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) { /* ignore */ } } }, 160); }
  if (el.dataset.param) { const o = el.parentElement.querySelector('output'); if (o) o.textContent = el.value; }
}

function migrate(c) {
  const ladder = { shaken: 'frightened', frightened: 'panicked', fatigued: 'exhausted' };
  for (const f of c.features) if (f.kind === 'condition' && ladder[f.id] && !f.ladder && c.features.some((x) => x.id === ladder[f.id])) f.ladder = ladder[f.id];
  const imm = c.actionTypes.find((a) => a.id === 'immediate'); if (imm && (imm.uses || []).includes('swift') && imm.carry === undefined) imm.carry = true;
  c.gm = c.gm || { log: [] };
  if (c.d35 && window.D35) { window.D35.ensure(c.d35); sync35(c); }
}

/* ---------- sample character for first-time visitors ---------- */
function sampleCharacter() {
  const c = E.blankCharacter('Kaelen Ashwind');
  c.subtitle = 'Sample character · Level 8 Monk';
  c.sample = true;
  window.Kits.apply(c, 'd20'); window.Kits.apply(c, 'cond35'); window.Kits.apply(c, 'buffs35');
  const set = (id, v) => { const s = c.stats.find((x) => x.id === id); if (s) s.base = v; };
  set('level', 8); set('str', 12); set('dex', 18); set('con', 14); set('int', 10); set('wis', 16); set('cha', 8); set('bab', 6); set('fort', 6); set('ref', 6); set('will', 6); set('speed', 60);
  c.stats.find((x) => x.id === 'ac').formula = '@dex.mod + @wis.mod + 1';
  c.stats.find((x) => x.id === 'touch').formula = '@dex.mod + @wis.mod + 1';
  c.stats.find((x) => x.id === 'ff').formula = '@wis.mod + 1';
  c.pools[0].max = '8 + 7*5 + @level*@con.mod'; c.pools[0].cur = 59;
  c.pools.push(E.blankPool({ id: 'ki', name: 'Ki', abbr: 'Ki', max: 'floor(@level/2) + @perm.wis.mod', cur: 7, color: '#2e86de', refresh: { rest: 'full' } }));
  c.groups.push({ id: 'stances', name: 'Stances', max: '1', full: 'swap' });
  c.info = [{ k: 'Race', v: 'Human' }, { k: 'Class', v: 'Monk 8' }, { k: 'Alignment', v: 'Lawful Neutral' }];
  const F = (o) => c.features.push(E.blankFeature(o));
  F({ id: 'crane', name: 'Crane Stance', icon: 'body-balance', kind: 'stance', cat: 'Stances', mode: 'toggle', action: 'swift', group: 'stances', color: '#7fb2e5', desc: 'A light, defensive stance. One stance at a time.', mods: [{ t: 'ac', v: '2', bt: 'dodge' }, { t: 'touch', v: '2', bt: 'dodge' }, { t: '#attack', v: '-1' }, { t: 'hit:*', v: '-1' }] });
  F({ id: 'tiger', name: 'Tiger Stance', icon: 'claw-slashes', kind: 'stance', cat: 'Stances', mode: 'toggle', action: 'swift', group: 'stances', color: '#e07b39', desc: 'All-in offence: +2 damage, −2 AC.', mods: [{ t: 'dmg:#melee', v: '2' }, { t: 'ac', v: '-2' }, { t: 'touch', v: '-2' }] });
  F({ id: 'kisurge', name: 'Ki Surge Form', icon: 'aura', kind: 'form', cat: 'Forms', mode: 'toggle', action: 'swift', color: '#f3d79b', costs: [{ pool: 'ki', amt: '2' }], uses: { max: '1', per: 'dawn' }, dur: { v: '3 + @perm.wis.mod', u: 'rounds' }, cd: { v: '1', after: 'end' },
    desc: 'Golden ki floods your body: +4 Dex and Wis, +30 ft speed, heal 5 each round. Stance limit becomes 2 while it lasts.', mods: [{ t: 'dex', v: '4', bt: 'enhancement' }, { t: 'wis', v: '4', bt: 'enhancement' }, { t: 'speed', v: '30', bt: 'enhancement' }, { t: 'group:stances', v: '1' }], trig: [{ on: 'roundStart', fx: 'heal', pool: 'hp', amt: '5' }] });
  F({ id: 'wholeness', name: 'Wholeness of Body', icon: 'healing', kind: 'ability', cat: 'Ki powers', mode: 'action', action: 'standard', costs: [{ pool: 'ki', amt: '2' }], desc: 'Heal hit points equal to twice your level.', trig: [{ on: 'use', fx: 'heal', pool: 'hp', amt: '2*@level' }] });
  F({ id: 'stun', name: 'Stunning Fist', icon: 'punch-blast', kind: 'feat', cat: 'Ki powers', mode: 'action', uses: { max: '@level', per: 'dawn' }, desc: 'Declare before an unarmed attack. On a hit the target makes a Fort save (DC 10 + half level + Wis mod) or is stunned for 1 round.' });
  F({ id: 'flurry', name: 'Flurry of Blows', icon: 'fist', kind: 'ability', cat: 'Ki powers', mode: 'toggle', action: 'fullround', dur: { v: '1', u: 'rounds' }, desc: 'One extra unarmed attack this round at −1.', mods: [{ t: 'hit:#melee', v: '-1' }] });
  F({ id: 'stillmind', name: 'Still Mind', icon: 'meditation', kind: 'trait', cat: 'Class features', mode: 'passive', desc: '+2 on saves against enchantments.', mods: [{ t: '#save', v: '2', sit: true, note: 'vs enchantment' }] });
  F({ id: 'charm', name: 'Charm of Mending', icon: 'gem-pendant', kind: 'item', cat: 'Items', mode: 'passive', desc: 'Regain 1 hit point at the start of each round while worn.', trig: [{ on: 'roundStart', fx: 'heal', pool: 'hp', amt: '1' }] });
  c.attacks.push(E.blankAttack({ id: 'unarmed', name: 'Unarmed Strike', icon: 'punch', tags: ['melee'], stat: 'melee', hit: '0', iter: '5', count: '2', dice: [{ d: '1d10', type: 'bludgeoning' }], flat: '@str.mod', crit: '20/×2' }));
  c.notes[0].text = 'This is a sample character so you can try everything out: switch stances, pop Ki Surge Form, press Next Round and watch the timers, take damage, rest.\n\nWhen you are ready, open the character list (top left) to make your own or import a PDF sheet. You can delete Kaelen any time.';
  App.autoHotbar(c);
  return c;
}
/* the 3.5 sample: a human monk, so the automatic class features, flurry and feats are easy to see */
async function sampleCharacter35() {
  const D = window.D35, FX = window.FX35, S = window.SRD;
  await S.load('classes', 'races', 'feats');
  const c = D.newCharacter('Kaelen Ashwind');
  c.subtitle = 'Sample character · Human Monk 8'; c.sample = true;
  const d = c.d35;
  d.race = D.raceFromSRD(S.get('races', 'human'));
  d.classes.push(D.classFromSRD(S.get('classes', 'monk'), 8));
  [12, 18, 14, 10, 16, 8].forEach((v, i) => { d.abil[D.ABIL[i]].base = v; });
  d.info = { alignment: 'Lawful Neutral', deity: '', player: '' };
  d.langs = ['Common', 'Elven'];
  for (const [n, r] of [['Tumble', 11], ['Balance', 6], ['Jump', 6], ['Move Silently', 11], ['Hide', 6], ['Listen', 8], ['Spot', 8], ['Escape Artist', 4]]) d.skills[E.slug(n)] = { ranks: r };
  d.gear.items.push(
    { id: E.uid('i'), name: 'Kama', equipped: true, weight: 2, slot: 'hand', weapon: { base: 'Kama', dmg: '1d6', crit: '×2', type: 'slashing', light: true, monk: true } },
    { id: E.uid('i'), name: 'Bracers of Armor +1', equipped: true, weight: 1, slot: 'wrists', bonus: 1 },
    { id: E.uid('i'), name: 'Ring of Protection +1', equipped: true, weight: 0, slot: 'ring', bonus: 1 },
    { id: E.uid('i'), name: 'Cloak of Resistance +1', equipped: true, weight: 1, slot: 'shoulders', bonus: 1 },
    { id: E.uid('i'), name: 'Potion of Cure Moderate Wounds', qty: 2, weight: 0.1, use: { heal: '2d8+3' } },
    { id: E.uid('i'), name: 'Backpack', weight: 2, container: { cap: 60 } },
    { id: E.uid('i'), name: 'Bedroll', weight: 5 }, { id: E.uid('i'), name: 'Rations (1 day)', qty: 5, weight: 1 });
  d.gear.coins.gp = 120;
  for (const id of ['improved-unarmed-strike', 'stunning-fist', 'improved-initiative', 'dodge', 'mobility', 'weapon-finesse', 'combat-reflexes', 'improved-trip']) { const e = S.get('feats', id); if (e) c.features.push(FX.featFeature(e)); }
  D.sync(c); E.normalize(c); D.sync(c);
  const hp = E.healthPool(c); if (hp) hp.cur = E.compute(c).pools[hp.id].max;
  c.notes[0].text = 'This sample monk shows how the sheet works: every number adds itself up from race, class levels, feats and gear.\n\nTry it: switch on Flurry of Blows and watch the attacks change, turn on Fight Defensively, take some damage, or hover any number to see where it comes from.\n\nTips for 3.5:\n• A full-round action uses your standard and swift actions; moving is separate.\n• Bonuses of the same type don\'t stack (two enhancement bonuses: only the bigger counts). Dodge, untyped and circumstance bonuses stack.\n• A natural 20 threatens a critical; roll again to confirm.\n• At 0 HP you are disabled, below 0 you are dying, and at −10 you are dead.\n\nWhen you\'re ready, open the character list (top left) to make your own hero or import a sheet.';
  App.autoHotbar(c);
  return c;
}
function welcome() {
  UI.modal({ title: 'Welcome, adventurer', icon: 'crown', cls: 'narrow', body: '<p style="margin:0;color:var(--ink2)">This is your character, played like a video game. Buffs update your numbers, Next Round ticks timers and cooldowns, and everything is customizable, homebrew included.</p><div class="kit-list"><button type="button" class="kit" data-w="pdf" style="text-align:left;grid-template-columns:auto minmax(0,1fr)">' + UI.icon('scroll-unfurled') + '<div><b>Import my character sheet</b><small>Drop in a PDF; it reads the fields and builds the abilities for you.</small></div></button><button type="button" class="kit" data-w="new" style="text-align:left;grid-template-columns:auto minmax(0,1fr)">' + UI.icon('crown') + '<div><b>Make a new character</b><small>Start blank or with a starter kit (3.5e, 5e, spell slots…).</small></div></button><button type="button" class="kit" data-w="sample" style="text-align:left;grid-template-columns:auto minmax(0,1fr)">' + UI.icon('monkey') + '<div><b>Look around with the sample</b><small>Kaelen, a level 8 monk with stances, a form and ki.</small></div></button></div>',
    onMount: (m) => m.addEventListener('click', (e) => { const b = e.target.closest('[data-w]'); if (!b) return; UI.closeModal(); if (b.dataset.w === 'pdf') { UI.state.tab = 'import'; App.render(); } if (b.dataset.w === 'new') UI.newCharacter(); }) });
}

/* ---------- boot ---------- */
async function loadAll() {
  let set = {};
  try { set = (await PG.settings.get()) || {}; } catch (e) { set = {}; }
  if (set.sound === false) Sfx.on = false; if (typeof set.vol === 'number') Sfx.vol = set.vol; if (set.motion === false) App.settings.motion = false;
  if (set.gmName) App.settings.gmName = set.gmName;
  if (window.Homebrew) window.Homebrew.load(set.homebrew);
  App.settings.diceSize = set.diceSize || 'both'; App.settings.dm = !!set.dm; App.settings.otherSystems = !!set.otherSystems;
  if (set.bodyChain === false) App.settings.bodyChain = false; if (set.pinDelay !== undefined) App.settings.pinDelay = Number(set.pinDelay); App.settings.atkClick = set.atkClick || 'roll'; App.settings.rulings = set.rulings || {}; App.settings.expect = set.expect || {};
  App.settings.knownTargets = set.knownTargets || {}; App.settings.campaignDay = Number(set.campaignDay) || 0; App.settings.fractional = !!set.fractional; App.settings.laBuyoff = !!set.laBuyoff; App.settings.uaFeats = !!set.uaFeats; App.settings.hbTemplates = Array.isArray(set.hbTemplates) ? set.hbTemplates : []; App.settings.uiMode = set.uiMode === 'adventure' ? 'adventure' : 'classic';
  if (set.pgmSceneTemplates?.tokens&&set.pgmSceneTemplates?.templates) App.settings.pgmSceneTemplates=set.pgmSceneTemplates;
  if (set.dmState) App.settings.dmState = set.dmState; if (set.houseRules) App.settings.houseRules = set.houseRules;
  setTimeout(() => { if (window.DM35) window.DM35.setVisible(App.settings.dm); }, 0);
  if (set.gm && typeof set.gm === 'object') App.settings.gm = set.gm;
  App._last = set.last;
  let list = [];
  try { list = await PG.store.list(); } catch (e) { list = []; }
  const broken = [];
  for (const json of list) {
    let c = null; try { c = JSON.parse(json); } catch (e) { broken.push('a character file'); continue; }
    if (!c || !c.id) { broken.push('a character file'); continue; }
    try { if(c.pgmSceneKey)delete c.pgmSceneKey; chars.set(c.id, E.normalize(c)); }
    catch (e) { // it parsed but won't load: try its backup copy before giving up
      let ok = false;
      try { const b = PG.store.backup ? await PG.store.backup(c.id) : null; if (b) { chars.set(c.id, E.normalize(JSON.parse(b))); ok = true; } } catch (e2) { /* still broken */ }
      if (ok) App._recovered = (App._recovered || []).concat([{ name: c.name || c.id, how: 'backup' }]); else broken.push(c.name || c.id);
    }
  }
  try { const rec = PG.store.recovered ? await PG.store.recovered() : []; App._recovered = (App._recovered || []).concat(rec || []); } catch (e) { /* older bridge */ }
  for (const r of App._recovered || []) setTimeout(() => UI.toast({ text: r.how === 'lost' ? r.name + ' couldn’t be loaded' : r.name + ' was recovered from its backup', sub: r.how === 'lost' ? 'The file was damaged and had no good backup. It was kept aside in the Characters folder.' : 'The saved file was damaged; the last good copy was loaded and the damaged one kept aside.', kind: r.how === 'lost' ? 'bad' : 'warn' }), 1500);
  for (const n of broken) setTimeout(() => UI.toast({ text: 'Couldn’t load ' + n, sub: 'Its file is damaged.', kind: 'bad' }), 1600);
}
async function boot(skipWelcome) {
  if (!chars.size) { let s; try { s = await sampleCharacter35(); } catch (e) { console.error(e); s = sampleCharacter(); } chars.set(s.id, s); App.openChar(s.id); if (!skipWelcome) welcome(); return; }
  App.openChar(chars.has(App._last) ? App._last : App.roster()[0].id);
}
(async () => {
  App.ai = window.LocalAI && window.LocalAI.available() ? window.LocalAI : null;
  wire();
  await loadAll();
  await boot();
  setDot('saved');
  if (window.Chibi) window.Chibi.start();
  if (window.PG.updates) window.PG.updates.onEvent((u) => {
    if (u.state === 'downloading') { App._updT = UI.toast({ text: 'Downloading update' + (u.version ? ' v' + u.version : ''), sub: 'In the background. Keep playing, it tells you when it\u2019s ready.', icon: 'cycle', kind: 'gold' }); return; }
    if (u.state === 'progress') { const s = document.querySelector('#upd-pct'); if (s) s.textContent = u.percent + '%'; else if (u.percent % 50 === 0 && u.percent < 100) UI.toast({ text: 'Update ' + u.percent + '% downloaded', icon: 'cycle' }); return; }
    if (u.state === 'error') { if (!App._updErrShown) { App._updErrShown = true; UI.toast({ text: 'Couldn\u2019t update right now', sub: 'It tries again in a few hours. (' + (u.message || 'no reason given') + ')', kind: 'warn' }); } return; }
    if (u.state === 'ready') UI.toast({ text: 'Update ready' + (u.version ? ' (v' + u.version + ')' : ''), sub: 'Restart now, or it installs next time you close the app.', icon: 'cycle', kind: 'gold', sticky: true, actions: [{ label: 'Restart now', fn: async () => { let ok = false; try { ok = (await App.confirmClose()) === true; } catch (e) { ok = false; } if (ok) window.PG.updates.install(); else UI.toast({ text: 'Restart cancelled', sub: 'Some changes aren\u2019t saved yet. The update installs the next time you close the app.', kind: 'bad' }); } }, { label: 'Later' }] });
  });
  if (App.ai) App.ai.status().then((st) => { const b = $('#aiBtn'); if (b && st && !st.unavailable && !st.ready) b.classList.add('attn'); }).catch(() => {});
})();
})();
