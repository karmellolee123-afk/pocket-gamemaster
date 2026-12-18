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
      '<span class="ml-img">' + (/^(https?:|data:)/.test(t.img || '') ? '<img alt="" src="' + esc(t.img) + '" loading="lazy">' : esc((t.name || '?').charAt(0))) + '</span>' +
      '<span class="ml-b"><b>' + esc(t.name) + '</b>' +
      (map.gm && Number.isFinite(t.hp) ? '<small class="ml-gm">HP ' + t.hp + (Number.isFinite(t.max) ? ' / ' + t.max : '') + (Number.isFinite(t.ac) ? ' · AC ' + t.ac : '') + '</small>' : '') +
      '<span class="ml-conds">' + ((t.statuses || []).length ? t.statuses.map((c) => '<i>' + esc(nice(c)) + '</i>').join('') : '<em>No conditions</em>') + '</span></span>' +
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
  // an enemy's attack on your character: work out hits against your AC, then ask before applying
  const seenIn = (() => { try { return new Set(JSON.parse(localStorage.getItem('pgm-incoming-seen') || '[]')); } catch (e) { return new Set(); } })();
  const queued = [];
  ML.incoming = (m) => {
    let ch = App().ch; if (!ch || ch.pgmSceneKey) return;
    // the attack is for the character linked in Foundry: if a different one is open, hold it and offer to switch
    const linked = String((window.Foundry && window.Foundry.status && window.Foundry.status.actor && window.Foundry.status.actor.name) || '').trim();
    if (linked && ch.name && ch.name.trim().toLowerCase() !== linked.toLowerCase()) {
      const target = (App().allChars ? App().allChars() : []).find((c) => String(c.name || '').trim().toLowerCase() === linked.toLowerCase());
      if (target) { if (m.id && seenIn.has(m.id)) return; queued.push(m);
        if (queued.length === 1) UI.confirm('Incoming attack for ' + target.name, (m.from || 'An enemy') + ' attacked ' + target.name + ', but ' + ch.name + ' is open. Switch to ' + target.name + ' and resolve it?', 'Switch').then((ok) => { if (!ok) { queued.length = 0; return; } App().openChar(target.id); setTimeout(() => { const q = queued.splice(0); q.forEach((x) => ML.incoming(x)); }, 400); });
        return; }
    }
    if (m.id) { if (seenIn.has(m.id)) return; seenIn.add(m.id); try { localStorage.setItem('pgm-incoming-seen', JSON.stringify([...seenIn].slice(-300))); } catch (e) { /* storage off */ } }
    const V = App().V, val = (k) => (V.stats[k] ? V.stats[k].value : 10);
    const hp = E.healthPool(ch); if (!hp) return;
    const hits = m.hits || [];
    const hpAtArrival = Number(hp.cur) || 0;
    let mode = 'ac', conceal = 0;
    // your DR/— (the best one) comes off each physical hit; temporary HP is used up first when the damage is applied
    const drNow = () => Math.max(0, ...[...((ch.d35 && ch.d35.dr) || []), ...((ch.d35 && ch.d35.auto && ch.d35.auto.dr) || []), ...((V.adds && V.adds.dr) || [])].filter((x) => !x.by || x.by === '—' || x.by === '-').map((x) => Number(x.amt) || 0));
    let useDR = true;
    const work = () => { const ac = val(mode === 'touch' ? 'touch' : mode === 'ff' ? 'ff' : 'ac'); let total = 0; const dr = useDR ? drNow() : 0;
      const lines = hits.map((h, i) => { const hit = h.d20 === 20 || (h.d20 !== 1 && h.total >= ac); const after = Math.max(0, h.dmg - dr); if (hit) total += after; return '<li>Attack ' + (i + 1) + ': <b>' + h.total + '</b> vs ' + ({ ac: 'AC', touch: 'touch AC', ff: 'flat-footed AC' }[mode]) + ' ' + ac + ' → ' + (hit ? (h.crit ? 'critical, ' : 'hit, ') + h.dmg + (dr ? ' − DR ' + dr + ' = <b>' + after + '</b>' : ' <b>damage</b>') : 'miss') + '</li>'; });
      return { total, lines }; };
    const first = work();
    if (!first.total && hits.every((h) => h.d20 !== 20)) { UI.toast({ text: (m.from || 'An enemy') + ' missed you', sub: hits.map((h, i) => 'Attack ' + (i + 1) + ': ' + h.total).join(' · '), kind: 'gold' }); return; }
    const md = UI.modal({ title: (m.from || 'An enemy') + ' — ' + (m.label || 'attack'), icon: 'crossed-swords', body:
      '<div class="inc-opts"><label>Against <select class="in" id="incMode"><option value="ac">Normal AC (' + val('ac') + ')</option><option value="touch">Touch AC (' + val('touch') + ')</option><option value="ff">Flat-footed AC (' + val('ff') + ')</option></select></label>' +
      '<label class="inc-dr"><span><input type="checkbox" id="incDR" checked> Apply my DR ' + drNow() + '/— to each hit</span></label><label>Your concealment <select class="in" id="incCon"><option value="0">None</option><option value="20">20% (concealment)</option><option value="50">50% (total concealment)</option></select></label></div>' +
      '<ul class="inc-lines" id="incLines"></ul><div id="incCon2" class="hint"></div><label class="inc-dmg">Damage to take <small>(change it for resistances or anything else; temporary HP is used up first)</small><input class="in mono" type="number" min="0" id="incDmg"></label>',
      footer: '<button type="button" class="btn ghost" data-close>Ignore</button><button type="button" class="btn primary" id="incGo">Take the damage</button>' });
    const draw = () => { const r = work(); md.querySelector('#incLines').innerHTML = r.lines.join(''); md.querySelector('#incDmg').value = r.total;
      md.querySelector('#incCon2').textContent = conceal ? 'Roll a d100 for each hit: ' + (conceal === 50 ? '01–50' : '01–20') + ' misses. Lower the damage for any that miss.' : ''; };
    draw();
    md.querySelector('#incMode').onchange = (e) => { mode = e.target.value; draw(); };
    md.querySelector('#incCon').onchange = (e) => { conceal = Number(e.target.value); draw(); };
    md.querySelector('#incDR').onchange = (e) => { useDR = e.target.checked; draw(); };
    md.querySelector('#incGo').onclick = async () => { const n = Math.max(0, Math.round(Number(md.querySelector('#incDmg').value) || 0)); UI.closeModal(); if (!n) return;
      // Foundry may already have applied it (the DM clicked apply-damage there): don't take it twice without asking
      const drop = hpAtArrival - (Number(hp.cur) || 0);
      if (drop > 0 && UI.confirm && !(await UI.confirm('Already applied in Foundry?', 'Your HP already went down by ' + drop + ' since this attack arrived. Take another ' + n + ' damage anyway?', 'Take it anyway'))) return;
      App().act('Damage', (ev) => { E.adjustPool(ch, hp.id, -n, ev); E.log(ch, 'Took ' + n + ' damage from ' + (m.from || 'an enemy'), 'bad'); ev.push({ type: 'sound', s: 'hit' }); }); };
  };
  // Foundry status names → the app's conditions (only conditions Foundry turned on are turned off by Foundry)
  const SYN = { stun: 'stunned', stunned: 'stunned', daze: 'dazed', dazed: 'dazed', blind: 'blinded', blinded: 'blinded', deaf: 'deafened', deafened: 'deafened', fear: 'frightened', frightened: 'frightened', shaken: 'shaken', panicked: 'panicked', paralysis: 'paralyzed', paralyzed: 'paralyzed', paralysed: 'paralyzed', prone: 'prone', restrain: 'entangled', restrained: 'entangled', entangled: 'entangled', grappled: 'grappling', grappling: 'grappling', grapple: 'grappling', pinned: 'pinned', unconscious: 'unconscious', sleep: 'unconscious', asleep: 'unconscious', helpless: 'helpless', fatigued: 'fatigued', exhausted: 'exhausted', nauseated: 'nauseated', sickened: 'sickened', staggered: 'staggered', confused: 'confused', cowering: 'cowering', dazzled: 'dazzled', fascinated: 'fascinated', flatfooted: 'flat-footed', 'flat-footed': 'flat-footed', invisible: 'invisible', petrified: 'petrified', dying: 'dying', disabled: 'disabled', stable: 'stable', incorporeal: 'incorporeal' };
  ML.statuses = (list) => {
    const ch = App().ch; if (!ch || ch.pgmSceneKey) return;
    const want = new Set(list.map((x) => SYN[String(x).toLowerCase().replace(/[^a-z-]/g, '')]).filter(Boolean));
    const from = new Set((ch.combat && ch.combat.fvttConds) || []);
    const on = [], off = [];
    for (const id of want) { const f = ch.features.find((x) => x.id === 'sys_cond_' + id); if (f && !f.on) on.push(f); }
    for (const id of from) if (!want.has(id)) { const f = ch.features.find((x) => x.id === 'sys_cond_' + id); if (f && f.on) off.push(f); }
    const keep = [...want].filter((id) => ch.features.some((x) => x.id === 'sys_cond_' + id));
    if (!on.length && !off.length) { ch.combat.fvttConds = keep; return; }
    App().act('Conditions from Foundry', (ev) => {
      for (const f of on) E.activate(ch, f.id, ev, { force: true });
      for (const f of off) E.deactivate(ch, f.id, ev, 'removed in Foundry');
      ch.combat.fvttConds = keep;
      ev.push({ type: 'toast', text: 'Foundry: ' + [on.length ? on.map((f) => f.name).join(', ') + ' on' : '', off.length ? off.map((f) => f.name).join(', ') + ' off' : ''].filter(Boolean).join(' · '), kind: 'warn' });
    });
  };
  window.MapList = ML;
})();
