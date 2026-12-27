/* Dice: rolling d20 checks, attacks with crit confirmation, and damage. Results show as a roll card
   (small, or a big d20 for important rolls), go to the combat log, and to Foundry when it's connected. */
(function () {
'use strict';
const E = window.Engine, UI = window.UI;
const Dice = (window.Dice = {});
const esc = (s) => UI.esc(s);
const r = (n) => 1 + Math.floor(Math.random() * n);
Dice.roll = r;
/* "2d6+1d4+3" → { total, parts:[{d:'2d6', rolls:[..], sum}], flat } */
Dice.expr = (src, mult = 1) => {
  const s = String(src || '').replace(/\s+/g, '').replace(/−/g, '-');
  const parts = []; let flat = 0; let total = 0;
  const re = /([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/gi; let m;
  while ((m = re.exec(s))) {
    if (m[3]) {
      // every die counts, however many there are (500d10 rolls 500 dice); a crit's extra copies multiply the flat part too
      const sign = m[1] === '-' ? -1 : 1, n = Math.max(0, parseInt(m[2] || '1', 10)) * mult, sides = parseInt(m[3], 10);
      const rolls = []; let raw = 0; for (let i = 0; i < n; i++) { const x = r(sides); raw += x; if (i < 500) rolls.push(x); }
      const sum = raw * sign;
      parts.push({ d: n + 'd' + sides, rolls, more: Math.max(0, n - 500), sum, sign }); total += sum;
    } else if (m[5]) { const v = parseInt(m[5], 10) * (m[4] === '-' ? -1 : 1) * mult; flat += v; total += v; }
  }
  return { total, parts, flat };
};
/* a d20 check: label, modifier, breakdown rows */
Dice.check = (label, mod, opts = {}) => {
  const d20 = r(20);
  const total = d20 + Math.round(mod);
  const res = { kind: 'check', label, d20, mod: Math.round(mod), total, nat20: d20 === 20, nat1: d20 === 1, rows: opts.rows || [], big: opts.big, secret: !!opts.secret, dc: opts.dc != null && Number.isFinite(Number(opts.dc)) ? Number(opts.dc) : null, noAdv: !!opts.noAdv };
  if (typeof opts.onAdv === 'function') Object.defineProperty(res, 'onAdv', { value: opts.onAdv });
  Dice.show(res, opts);
  return res;
};
/* advantage / disadvantage, picked after the roll: roll one more d20 and keep the higher (or lower) */
Dice.applyAdvantage = (res, mode) => {
  if (!res || res.kind !== 'check' || res.adv) return res;
  const second = r(20), first = res.d20;
  const keep = mode === 'dis' ? Math.min(first, second) : Math.max(first, second);
  res.adv = mode === 'dis' ? 'dis' : 'adv';
  res.dropped = keep === first ? second : first;
  res.d20 = keep; res.total = keep + res.mod; res.nat20 = keep === 20; res.nat1 = keep === 1;
  const ch = window.App && window.App.ch;
  if (ch && !res.secret) E.log(ch, '🎲 ' + textOf(res), res.nat20 ? 'gold' : 'info');
  try { if (window.Sfx && window.Sfx.on) window.Sfx.play(res.nat20 ? 'crit' : res.nat1 ? 'fail' : 'dice'); } catch (e) { /* no sound */ }
  if (window.Foundry && window.Foundry.connected && !res.secret) window.Foundry.sendRoll(res, textOf(res));
  if (res.onAdv) { try { res.onAdv(res); } catch (e) { /* caller's own update */ } }
  document.dispatchEvent(new CustomEvent('pg:roll', { detail: res }));
  return res;
};
/* a full attack with crit confirmation on threats */
Dice.attack = (ch, V, aid, opts = {}) => {
  if(window.CampaignRules35?.dead(ch)){UI.toast({text:'Fatal exhaustion — resurrection required',kind:'bad'});return null;}
  opts={...opts,noConfirm:true,pgmSelection:opts.pgmSelection||window.Foundry?.selection?.()};
  if(ch.pgmSceneKey)opts=window.SceneNPC?.attackOptions(ch,opts)||{...opts,noConfirm:true};
  const a = ch.attacks.find((x) => x.id === aid); if (!a) return null;
  const av = V.attacks[a.id];
  // techniques can carry a save: shown with its DC worked out from your current stats
  const saveTxt = (sv) => { if (!sv) return ''; let dc = 0; try { dc = Math.round(window.Engine.evalIn(V, sv.dc)); } catch (e) { dc = 0; } return sv.kind + ' DC ' + dc + (sv.half ? ' for half' : sv.effect ? ' or ' + sv.effect : ''); };
  if (a.area && av) {
    const expr = av.dice.map((dd) => dd.n + 'd' + dd.s).join('+') + (av.flat ? (av.flat >= 0 ? '+' : '') + av.flat : '');
    const res = Dice.damage(a.name + (a.save ? ' — ' + saveTxt(a.save) : ''), expr, {...opts,pgmEffectKind:opts.pgmSelection?.ids?.length?'damage':opts.pgmEffectKind,pgmNote:a.save?saveTxt(a.save)+'; DM review final damage.':opts.pgmNote});
    try { document.dispatchEvent(new CustomEvent('pg:attackResolved', { detail: { aid: a.id, area: true, total: res.total } })); } catch (e) {}
    return res;
  }
  const crit = (window.FX35 && window.FX35.parseCrit) ? window.FX35.parseCrit(a.crit) : { lo: 20, mult: 2 };
  const hits = (opts.single ? av.hits.slice(0, 1) : av.hits).map((bonus, i) => {
    const d20 = r(20), total = d20 + bonus;
    const ac = opts.ac != null && Number.isFinite(Number(opts.ac)) ? Number(opts.ac) : null;
    const hit = d20 === 1 ? false : d20 === 20 ? true : ac == null ? null : total >= ac;
    const threat = d20 !== 1 && d20 >= crit.lo && hit !== false;
    let confirm = null;
    if (threat && opts.noConfirm) confirm={d20:null,total:0,auto:true,nat1:false,skipped:true};
    else if (threat) { const c20 = r(20); confirm = { d20: c20, total: c20 + bonus, auto: c20 === 20, nat1: c20 === 1 }; }
    const diceStr = av.dice.map((dd) => dd.n + 'd' + dd.s).join('+');
    const confirmed = !threat || hit === false || (confirm && confirm.nat1) ? false : hit === true && (confirm.auto || ac != null && confirm.total >= ac) ? true : ac != null ? false : null;
    const crits = confirmed === true && opts.autoConfirm !== false;
    const base = Dice.expr(diceStr + (av.flat ? (av.flat >= 0 ? '+' : '') + av.flat : ''));
    let critExtra = null;
    if (crits) { const extraDice = av.dice.filter((dd) => !/sneak|precision/i.test(dd.type || '') && dd.src === a.name && !dd.nocrit).map((dd) => dd.n + 'd' + dd.s).join('+'); const keepFlat = (av.flatParts || []).filter((p) => p.applied && p.nocrit && (p.op || 'add') === 'add').reduce((s, p) => s + (Number(p.v) || 0), 0); const multFlat = (Number(av.flat) || 0) - keepFlat; critExtra = Dice.expr((extraDice || '0') + (multFlat ? (multFlat > 0 ? '+' : '') + multFlat : ''), crit.mult - 1); }
    return { i, bonus, d20, total, nat20: d20 === 20, nat1: d20 === 1, hit, threat, confirm, confirmed, dmg: base, critExtra, types: av.dice.map((dd) => dd.type).filter(Boolean) };
  });
  const res = { kind: 'attack', label: a.name + (a.save ? ' — ' + saveTxt(a.save) : ''), aid: a.id, hits, crit, big: opts.big, secret: !!opts.secret, characterId: ch.id, pgmAttack:opts.pgmAttack, pgmSelection:opts.pgmSelection };
  Object.defineProperty(res, '_rollExtra', {value: () => { const dice=av.dice.filter(dd=>dd.src===a.name&&!dd.nocrit&&!/sneak|precision/i.test(dd.type||'')).map(dd=>dd.n+'d'+dd.s).join('+'); const excluded=(av.flatParts||[]).filter(p=>p.applied&&p.nocrit&&(p.op||'add')==='add').reduce((v,p)=>v+(Number(p.v)||0),0); const flat=(Number(av.flat)||0)-excluded; return Dice.expr((dice||'0')+(flat?(flat>0?'+':'')+flat:''),crit.mult-1); }});
  for(const h of hits) if(h.hit!==null && (!h.threat || h.confirmed!==null)) h._resolved=true;
  Dice.show(res, opts);
  return res;
};
Dice.damage = (label, expr, opts = {}) => { const res = Object.assign({ kind: 'damage', label, secret: !!opts.secret,pgmEffectKind:opts.pgmEffectKind,pgmNote:opts.pgmNote,pgmSelection:opts.pgmSelection }, Dice.expr(expr)); Dice.show(res, opts); return res; };

/* ---------- showing results ---------- */
const cardHtml = (res) => {
  if (res.kind === 'check') {
    return '<div class="rc-h"><b>' + esc(res.label) + '</b>' + (res.nat20 ? '<span class="rc-badge crit">Natural 20</span>' : res.nat1 ? '<span class="rc-badge fail">Natural 1</span>' : '') + '</div>' +
      '<div class="rc-main">' + (res.adv ? '<span class="rc-d20 sm drop" title="Not kept">' + res.dropped + '</span>' : '') + '<span class="rc-d20' + (res.nat20 ? ' crit' : res.nat1 ? ' fail' : '') + '">' + res.d20 + '</span><span class="rc-op">' + (res.mod >= 0 ? '+' : '−') + '</span><span class="rc-mod">' + Math.abs(res.mod) + '</span><span class="rc-eq">=</span><span class="rc-total">' + res.total + '</span></div>' +
      (res.rows && res.rows.length ? '<div class="rc-rows">' + res.rows.map((x) => '<span>' + esc(x[0]) + ' <b>' + (x[1] >= 0 ? '+' : '−') + Math.abs(x[1]) + '</b></span>').join('') + '</div>' : '') +
      (res.adv ? '<div class="rc-adv-done">' + (res.adv === 'adv' ? 'Advantage (picked after the roll): kept the higher' : 'Disadvantage (picked after the roll): kept the lower') + '</div>' : res.noAdv ? '' : '<div class="rc-adv"><button type="button" class="mini-btn" data-adv="adv">▲ Advantage</button><button type="button" class="mini-btn" data-adv="dis">▼ Disadvantage</button></div>');
  }
  if (res.kind === 'attack') {
    const shownN = res._step ? Math.max(1, Math.min(res.hits.length, res._shown || 1)) : res.hits.length;
    const stepFoot = res.hits.length > 1 ? '<div class="rc-step">' + (res._step && shownN < res.hits.length ? '<button type="button" class="mini-btn" data-next-swing>Next swing (' + (shownN + 1) + ' of ' + res.hits.length + ', ' + (res.hits[shownN].bonus >= 0 ? '+' : '−') + Math.abs(res.hits[shownN].bonus) + ')</button>' : '') + '<button type="button" class="mini-btn" data-swing-mode title="Show the swings one at a time or all at once (remembered)">' + (res._step ? 'All at once' : 'One swing at a time') + '</button></div>' : '';
    return '<div class="rc-h"><b>' + esc(res.label) + '</b><small>' + res.hits.length + (res.hits.length === 1 ? ' attack' : ' attacks') + '</small></div>' +
      res.hits.slice(0, shownN).map((h) => (h._tgt ? '<div class="rc-swing-tgt">→ ' + esc(h._tgt) + '</div>' : '') + '<div class="rc-atk' + (h.threat ? ' threat' : '') + '"><span class="rc-d20 sm' + (h.nat20 ? ' crit' : h.nat1 ? ' fail' : '') + '">' + h.d20 + '</span><span>' + (h.bonus >= 0 ? '+' : '−') + Math.abs(h.bonus) + ' =</span><b class="rc-hit">' + h.total + '</b>' +
        '<span class="rc-dmg">' + (h._resolved&&!h.hit?0:h.dmg.total) + (h.critExtra ? ' <i class="crit">+' + h.critExtra.total + ' crit</i>' : '') + (h._resolved?(h.hit?' rolled dmg':' dmg (miss)'):' potential dmg') + '</span>' +
        (h.threat ? '<span class="rc-badge crit">' + (h.confirm.skipped?'Critical threat (no confirmation)':'Threat · confirm ' + h.confirm.total + (h.confirm.auto ? ' (nat 20)' : '')) + '</span>' : '') + (h.nat1 ? '<span class="rc-badge fail">Natural 1</span>' : '') + (h._resolved ? '<small>'+(h.hit?(h.confirmed?'Confirmed critical':'Hit'):'Miss')+'</small>' : '<div class="rc-resolve"><button type="button" class="mini-btn" data-resolve="'+h.i+':hit" '+(h.nat1?'disabled':'')+'>Hit</button><button type="button" class="mini-btn" data-resolve="'+h.i+':miss" '+(h.nat20?'disabled':'')+'>Miss</button>'+(h.threat&&!h.confirm.nat1?'<button type="button" class="mini-btn" data-resolve="'+h.i+':crit">Crit</button>':'')+'</div>') + '</div>').join('') +
      stepFoot + '<div class="rc-foot">' + (res.hits.some((h) => h.types.length) ? esc([...new Set(res.hits.flatMap((h) => h.types))].join(', ')) : '') + '</div>';
  }
  return '<div class="rc-h"><b>' + esc(res.label) + '</b></div><div class="rc-main"><span class="rc-total">' + res.total + '</span></div><div class="rc-rows">' + res.parts.map((p) => '<span>' + p.d + ': ' + p.rolls.join(', ') + (p.more ? ' … and ' + p.more + ' more dice' : '') + '</span>').join('') + (res.flat ? '<span>' + (res.flat >= 0 ? '+' : '') + res.flat + '</span>' : '') + '</div>';
};
const textOf = (res) => {
  if (res.kind === 'check') return res.label + (res.adv ? ' (' + (res.adv === 'adv' ? 'advantage' : 'disadvantage') + ' picked after the roll: ' + res.d20 + ' and ' + res.dropped + ')' : '') + ': ' + res.d20 + (res.mod >= 0 ? ' + ' : ' − ') + Math.abs(res.mod) + ' = ' + res.total + (res.nat20 ? ' (natural 20)' : res.nat1 ? ' (natural 1)' : '');
  if (res.kind === 'attack') return res.label + ': ' + res.hits.map((h) => h.total + ' to hit, ' + (h._resolved&&!h.hit?0:h.dmg.total) + (h.critExtra ? '+' + h.critExtra.total : '') + (h._resolved?' rolled damage':' potential damage') + (h.threat ? (h.confirm.skipped?' (no confirmation)':' (threat, confirm ' + h.confirm.total + ')') : '')).join('; ');
  return res.label + ': ' + res.total;
};
Dice.textOf = textOf;
Dice.cardHtml = cardHtml;
let host = null;
Dice.show = (res, opts = {}) => {
  const ch = window.App && window.App.ch;
  if (ch && !res.secret) { E.log(ch, '🎲 ' + textOf(res), res.nat20 || (res.hits && res.hits.some((h) => h.threat)) ? 'gold' : 'info'); }
  const identity=window.SceneNPC?.rollIdentity?.(res);
  const normalName=ch?.name||'';
  const normalSrc=ch&&!ch.pgmSceneKey?E.activePortrait?.(ch)?.src:'';
  const safeSrc=typeof normalSrc==='string'&&normalSrc.length<2000000&&/^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(normalSrc)?normalSrc:'';
  const normal=normalName? (safeSrc?'<img src="'+esc(safeSrc)+'" alt="" style="width:36px;height:36px;object-fit:contain;vertical-align:middle"> ':'')+'<b>'+esc(normalName)+'</b>':'';
  /* attacks: who you're hitting, from your Foundry target (face + name), so the card says "you → Goblin Boss" */
  const tg=!identity&&res.kind==='attack'&&window.Target35?window.Target35.state():null;
  const tgPic=tg&&typeof tg.img==='string'&&(/^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(tg.img)||/^https?:\/\//.test(tg.img))?tg.img:'';
  const tgHTML=tg?' <span class="rc-tgt">→ '+(tgPic?'<img src="'+esc(tgPic)+'" alt="" data-ml-initial="'+esc((tg.name||'?').charAt(0).toUpperCase())+'"> ':'')+'<b>'+esc(tg.name)+'</b>'+(tg.count>1?' <small>+'+(tg.count-1)+'</small>':'')+'</span>':'';
  const identityHTML=identity?identity.source+(identity.target?' → '+identity.target:''):normal+tgHTML;
  const big = opts.big != null ? opts.big : Dice.bigFor(res);
  /* full attacks: one swing at a time by default (like a video game), so you can pick a new target between swings */
  if (res.kind === 'attack' && res.hits && res.hits.length > 1 && res._step == null) { let pref = '1'; try { pref = localStorage.getItem('pgm-swing-step') || '1'; } catch (e) { /* */ } res._step = pref === '1'; res._shown = 1; const tg0 = window.Target35 && window.Target35.state(); if (tg0 && res._step) res.hits[0]._tgt = tg0.name; }
  if (!host) { host = document.createElement('div'); host.id = 'rollHost'; document.body.appendChild(host); }
  const card = document.createElement('div');
  card.className = 'rollcard' + (big ? ' big' : '');
  if (res.secret) card.classList.add('secret');
  card.innerHTML = (big ? '<div class="rc-spin"><svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="50,4 93,28 93,72 50,96 7,72 7,28" /><text x="50" y="60" text-anchor="middle">' + (res.d20 || (res.hits && res.hits[0] && res.hits[0].d20) || '') + '</text></svg></div>' : '') + '<div style="flex:1;min-width:0">'+(identityHTML?'<div class="rc-h">'+identityHTML+'</div>':'')+'<div class="rc-body">' + cardHtml(res) + '</div></div><button type="button" class="rc-x" aria-label="Close">×</button>';
  card.querySelector('.rc-x').onclick = () => card.remove();
  card.addEventListener('click', e => {
    const ab = e.target.closest('[data-adv]');
    if (ab && res.kind === 'check' && !res.adv) { Dice.applyAdvantage(res, ab.dataset.adv); card.querySelector('.rc-body').innerHTML = cardHtml(res); const sp = card.querySelector('.rc-spin text'); if (sp) sp.textContent = res.d20; return; }
    if (res.kind === 'attack' && e.target.closest('[data-next-swing]')) { res._shown = (res._shown || 1) + 1; const h = res.hits[res._shown - 1]; const tg = window.Target35 && window.Target35.state(); if (h && tg) h._tgt = tg.name; card.querySelector('.rc-body').innerHTML = cardHtml(res); return; }
    if (res.kind === 'attack' && e.target.closest('[data-swing-mode]')) { res._step = !res._step; res._shown = res._step ? 1 : res.hits.length; try { localStorage.setItem('pgm-swing-step', res._step ? '1' : '0'); } catch (err) { /* */ } card.querySelector('.rc-body').innerHTML = cardHtml(res); return; }
    const btn=e.target.closest('[data-resolve]'); if(!btn || res.kind!=='attack')return;
    const [i,mode]=btn.dataset.resolve.split(':'); const h=res.hits[Number(i)];
    if(!h||h._resolved||(!window.App||!window.App.ch||window.App.ch.id!==res.characterId))return;
    if((mode==='miss'&&h.nat20)||(mode!=='miss'&&h.nat1)||(mode==='crit'&&(!h.threat||h.confirm.nat1)))return;
    h.hit=mode!=='miss'; h.confirmed=mode==='crit'; h._resolved=true;
    h.critExtra=h.confirmed?(h.pgmCritExtra||(h.pgmCritExtra=res._rollExtra())):null;
    card.querySelector('.rc-body').innerHTML=cardHtml(res);
    document.dispatchEvent(new CustomEvent('pg:attackResolved',{detail:{hit:h,aid:res.aid,characterId:res.characterId,secret:res.secret}}));
  });
  const F=window.Foundry;
  if(res.kind==='attack'&&!res.secret&&F?.connected&&res.pgmSelection?.ids?.length){const note=document.createElement('div');note.className='hint';note.textContent='Targeted sheet attack — DM resolves the existing roll against the selected target(s). No second attack is needed.';card.appendChild(note);}
  if(res.kind==='damage'&&!res.secret&&!res.pgmEffectKind&&!ch?.pgmSceneKey&&F?.connected&&F.supportsEffects?.()){
    const sel=res.pgmSelection||F.selection();if(sel.ids.length){const controls=document.createElement('div');controls.className='row35';for(const kind of ['damage','heal']){const b=document.createElement('button');b.type='button';b.className='btn sm';b.textContent=(kind==='heal'?'Apply healing':'Apply damage')+' ('+sel.ids.length+')';b.onclick=async()=>{if(App.ch?.id!==ch?.id)return UI.toast({text:'Character changed',kind:'warn'});if(!await UI.confirm('Send '+kind+'?','Use this existing roll ('+res.total+') on '+sel.ids.length+' selected token(s), for DM approval.','Send',false))return;try{await F.requestEffect(res,kind,sel);for(const x of controls.querySelectorAll('button'))x.disabled=true;}catch(e){UI.toast({text:e.message,kind:'warn'});}};controls.appendChild(b);}card.appendChild(controls);res.pgmKeepCard=true;}
  }
  host.appendChild(card);
  while (host.children.length > 4) host.firstChild.remove();
  if(!res.pgmKeepCard&&(res.kind!=='attack'||res.hits.every(h=>h._resolved))) {
    // stays put while your mouse is on it, so there is time to pick Advantage
    let tm = null; const arm = () => { clearTimeout(tm); tm = setTimeout(() => { card.classList.add('out'); setTimeout(() => card.remove(), 400); }, big ? 6500 : 9000); };
    card.addEventListener('mouseenter', () => clearTimeout(tm)); card.addEventListener('mouseleave', arm); arm();
  }
  try { if (window.Sfx && window.Sfx.on) window.Sfx.play(res.nat20 || (res.hits && res.hits.some((h) => h.nat20)) ? 'crit' : res.nat1 ? 'fail' : 'dice'); } catch (e) { /* no sound */ }
  if (window.Foundry && window.Foundry.connected && !res.secret) window.Foundry.sendRoll(res, textOf(res));
  document.dispatchEvent(new CustomEvent('pg:roll', { detail: res }));
};
// big d20 for important rolls (saves, initiative, crits) when the setting says "both"
Dice.bigFor = (res) => {
  const mode = (window.App && window.App.settings && window.App.settings.diceSize) || 'both';
  if (mode === 'big') return true; if (mode === 'small') return false;
  return res.kind === 'check' && /save|fortitude|reflex|will|initiative/i.test(res.label) || res.nat20 || (res.hits && res.hits.some((h) => h.nat20));
};
})();
