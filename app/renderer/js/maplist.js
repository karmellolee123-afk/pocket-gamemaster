/* On the map: who's on the Foundry scene, with their Foundry picture.
   Players see names, pictures and conditions only (the module never sends them HP or AC);
   the DM also sees HP and AC. Click someone to target them in Foundry.
   Enemy attacks aimed at your character arrive here and ask before they touch your HP. */
(() => {
  const UI = window.UI, App = () => window.App, E = window.Engine;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ML = {};
  const F = () => window.Foundry || {};
  const nice = (s) => String(s || '').replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  ML.html = () => {
    const f = F(); if (!f.connected || !f.map) return ''; // older Foundry modules never send a map: no box at all
    const map = f.map;
    const toks = (map.tokens || []).filter((t) => !t.pc || map.gm);
    const pcs = (map.tokens || []).filter((t) => t.pc && !map.gm);
    const row = (t) => '<button type="button" class="ml-tok' + (t.targeted ? ' on' : '') + (t.disposition === -1 ? ' foe' : t.disposition === 1 ? ' ally' : '') + (t.hidden ? ' hid' : '') + '" data-ml="' + esc(t.id) + '" title="' + (t.targeted ? 'Targeted · click to clear' : 'Click to target; Ctrl/Shift-click to add') + '">' +
      '<span class="ml-img">' + (/^(https?:|data:)/.test(t.img || '') ? '<img alt="" src="' + esc(F().pic ? F().pic(t.img) : t.img) + '" loading="lazy" data-ml-initial="' + esc((t.name || '?').charAt(0).toUpperCase()) + '">' : esc((t.name || '?').charAt(0))) + '</span>' +
      '<span class="ml-b"><b>' + esc(t.name) + '</b>' +
      (map.gm && Number.isFinite(t.hp) ? '<small class="ml-gm">HP ' + t.hp + (Number.isFinite(t.max) ? ' / ' + t.max : '') + (Number.isFinite(t.ac) ? ' · AC ' + t.ac : '') + '</small>' : '') +
      '<span class="ml-conds">' + ((t.statuses || []).length ? t.statuses.map((c) => '<i>' + esc(nice(c)) + '</i>').join('') : '') + '</span></span>' +
      (t.targeted ? '<span class="ml-tgt">◎</span>' : '') + '</button>';
    return '<section class="s35-card ml-card" data-ip="map"><h3>' + UI.icon('crossed-swords') + 'On the map / Select targets' + (map.sceneName ? ' <small>' + esc(map.sceneName) + '</small>' : '') + '</h3>' +
      (toks.length ? '<div class="ml-list">' + toks.map(row).join('') + '</div>' : '<p class="hint">Nobody else on the scene yet.</p>') +
      (pcs.length ? '<div class="ml-sub">Party</div><div class="ml-list">' + pcs.map(row).join('') + '</div>' : '') +
      '<button type="button" class="btn sm" data-ml="">Clear all targets</button> <small>'+ (f.targetIds||[]).length +' selected</small><p class="hint">' + (map.gm ? 'You see HP and AC because you are the DM; players only see names, pictures and conditions.' : 'Click a creature, then roll from your sheet. Ctrl/Shift-click adds another target.') + '</p></section>';
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-ml]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const multi=!!(e.ctrlKey||e.shiftKey||e.metaKey);F().send && F().send({ type: 'target-token', tokenId: b.dataset.ml,sceneId:F().map?.sceneId,multi });
    if(b.dataset.ml&&!multi&&b.closest('#pgmTargetPicker'))UI.closeModal();
  });
  ML.refreshTargetPicker=()=>{const el=document.getElementById('pgmTargetPicker');if(el)el.innerHTML=ML.html();};
  ML.openTargetPicker=()=>{if(!F().connected||!F().map)return UI.toast({text:'Connect Foundry and open an active scene first',kind:'warn'});const m=UI.modal({title:'Select combat targets',icon:'targeted',cls:'wide',body:'<p class="hint">Choose a target, then use your normal attack or spell button on your character sheet. Ctrl/Shift-click for multiple targets.</p><div id="pgmTargetPicker">'+ML.html()+'</div>',footer:'<button class="btn ghost" id="pgmTargetAdvice">Target advice</button><button class="btn primary" data-close>Done</button>'});m.querySelector('#pgmTargetAdvice').onclick=()=>{UI.closeModal();window.Extras35?.target?.();};};
  document.addEventListener('click',e=>{if(!e.target.closest?.('#tgtBtn')||!F().connected)return;e.preventDefault();e.stopImmediatePropagation();ML.openTargetPicker();},true);
  document.addEventListener('keydown',e=>{if(e.key.toLowerCase()!=='t'||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName||'')||e.target?.isContentEditable||document.querySelector('.modal')||!F().connected)return;e.preventDefault();e.stopImmediatePropagation();ML.openTargetPicker();},true);
  // an enemy's attack on your character: work out hits against your AC, then ask before applying
  const seenIn = (() => { try { return new Set(JSON.parse(localStorage.getItem('pgm-incoming-seen') || '[]')); } catch (e) { return new Set(); } })();
  ML.incoming = (m) => {
    const ch = App().ch; if (!ch || ch.pgmSceneKey) return;
    if (m.id) { if (seenIn.has(m.id)) return; seenIn.add(m.id); try { localStorage.setItem('pgm-incoming-seen', JSON.stringify([...seenIn].slice(-300))); } catch (e) { /* storage off */ } }
    const V = App().V, ac = V.stats.ac ? V.stats.ac.value : 10;
    const hp = E.healthPool(ch); if (!hp) return;
    let total = 0; const lines = (m.hits || []).map((h, i) => { const hit = h.d20 === 20 || (h.d20 !== 1 && h.total >= ac); if (hit) total += Math.max(0, h.dmg); return 'Attack ' + (i + 1) + ': ' + h.total + ' vs AC ' + ac + ' → ' + (hit ? (h.crit ? 'critical, ' : 'hit, ') + h.dmg + ' damage' : 'miss'); });
    if (!total) { UI.toast({ text: (m.from || 'An enemy') + ' missed you', sub: lines.join(' · '), kind: 'gold' }); return; }
    UI.prompt((m.from || 'An enemy') + ' — ' + (m.label || 'attack'), lines.join('\n') + '\n\nDamage to take (change it for DR or resistances):', String(total)).then((v) => {
      if (v == null||App().ch?.id!==ch.id||F().canSync34&&!F().canSync34(ch)) return; const n = Math.max(0, Math.round(Number(v) || 0)); if (!n) return;
      App().act('Damage', (ev) => { E.adjustPool(ch, hp.id, -n, ev); E.log(ch, 'Took ' + n + ' damage from ' + (m.from || 'an enemy'), 'bad'); ev.push({ type: 'sound', s: 'hit' }); });
    });
  };
  // Foundry status names → the app's conditions (only conditions Foundry turned on are turned off by Foundry)
  const SYN = { stun: 'stunned', stunned: 'stunned', daze: 'dazed', dazed: 'dazed', blind: 'blinded', blinded: 'blinded', deaf: 'deafened', deafened: 'deafened', fear: 'frightened', frightened: 'frightened', shaken: 'shaken', panicked: 'panicked', paralysis: 'paralyzed', paralyzed: 'paralyzed', paralysed: 'paralyzed', prone: 'prone', restrain: 'entangled', restrained: 'entangled', entangled: 'entangled', grappled: 'grappling', grappling: 'grappling', grapple: 'grappling', pinned: 'pinned', unconscious: 'unconscious', sleep: 'unconscious', asleep: 'unconscious', helpless: 'helpless', fatigued: 'fatigued', exhausted: 'exhausted', nauseated: 'nauseated', sickened: 'sickened', staggered: 'staggered', confused: 'confused', cowering: 'cowering', dazzled: 'dazzled', fascinated: 'fascinated', flatfooted: 'flat-footed', 'flat-footed': 'flat-footed', invisible: 'invisible', petrified: 'petrified', dying: 'dying', disabled: 'disabled', stable: 'stable', incorporeal: 'incorporeal' };
  ML.statuses = (list) => {
    const app=App(),ch=app?.ch,fv=F();if(!ch||ch.pgmSceneKey||ch.pgmCompanionOwner)return;
    const ck=ch.features.filter(x=>x.origin?.type==='condition'&&x.on).map(x=>x.origin.id).sort().join(',');
    // A local edit is authoritative until its outbound synchronization settles.
    if(fv.last.condChar===ch.id&&ck!==fv.last.conds)return;
    if(fv.condPending?.character===ch.id&&Date.now()<fv.condPending.until)return;
    if(ch.combat?.pgmConditionClear32?.length)list=(Array.isArray(list)?list:[]).filter(x=>{const id=SYN[String(x).toLowerCase().replace(/[^a-z-]/g,'')];return !ch.combat.pgmConditionClear32.some(y=>y===id||(y==='severe_exhaustion'&&id==='exhausted'));});
    const want=new Set((Array.isArray(list)?list:[]).map(x=>SYN[String(x).toLowerCase().replace(/[^a-z-]/g,'')]).filter(Boolean));
    const from=new Set(ch.combat?.fvttConds||[]),R=window.CampaignRules35,progressive=R?.enabled(ch);
    const stage=progressive?R.stage(ch):0,target=want.has('exhausted')?2:want.has('fatigued')?1:0;
    const shouldStage=progressive&&stage<3&&((target>0&&target!==stage)||(target===0&&stage>0&&(from.has('fatigued')||from.has('exhausted'))));
    const regular=id=>!progressive||!['fatigued','exhausted'].includes(id);
    const on=[...want].filter(regular).map(id=>ch.features.find(x=>x.id==='sys_cond_'+id&&!x.on)).filter(Boolean);
    const off=[...from].filter(id=>regular(id)&&!want.has(id)).map(id=>ch.features.find(x=>x.id==='sys_cond_'+id&&x.on)).filter(Boolean);
    const keep=[...want].filter(id=>ch.features.some(x=>x.id==='sys_cond_'+id));
    if(!shouldStage&&!on.length&&!off.length){ch.combat.fvttConds=keep;return;}
    app.act('Conditions from Foundry',ev=>{if(shouldStage)R.set(ch,target,ev);for(const f of on)E.activate(ch,f.id,ev,{force:true,free:true,src:{from:'Foundry'}});for(const f of off)E.deactivate(ch,f.id,ev,'removed in Foundry');ch.combat.fvttConds=keep;});
  };
  window.MapList = ML;
})();
// a token picture that can't load (Foundry offline, private path) shows the creature's initial instead of a broken image
document.addEventListener('error', (e) => { const im = e.target; if (im && im.tagName === 'IMG' && im.dataset && im.dataset.mlInitial) im.replaceWith(document.createTextNode(im.dataset.mlInitial)); }, true);
