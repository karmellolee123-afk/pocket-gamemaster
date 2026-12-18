/* The homebrew library: classes, races, feats, spells and items you made, read from files, or got from your
   group. Add them to a character, share them through Foundry, or read a whole sourcebook (PDF, Word or text). */
(function () {
'use strict';
const E = window.Engine, UI = window.UI;
const esc = UI.esc, icon = UI.icon, glyph = UI.glyph;
const L = (window.HBLib = {});
const TABS = [['feats', 'Feats', 'upgrade'], ['spells', 'Spells', 'spell-book'], ['items', 'Items', 'swap-bag'], ['classes', 'Classes', 'crown'], ['races', 'Races', 'person'], ['rules', 'Rules', 'scroll-unfurled']];
const HB = () => window.Homebrew;
L.open = (tab, initialQuery='') => {
  let cur = TABS.some(t=>t[0]===tab)?tab:'feats', query=String(initialQuery||'');
  const m = UI.modal({ title: 'Homebrew library', icon: 'quill-ink', cls: 'wide', body: '<div id="hblBody"></div>', footer: '<button type="button" class="btn ghost" data-hbl="read">' + icon('book-cover') + ' Import with local AI</button><span class="grow"></span><button type="button" class="btn primary" data-close>Done</button>' });
  const body = m.querySelector('#hblBody');
  const draw = () => {
    const list = HB().list(cur), visible=list.map((x,i)=>({x,i})).filter(({x})=>L.matches(x,query));
    body.innerHTML = '<div class="seg" style="margin-bottom:10px">' + TABS.map(([k, n]) => '<button type="button" class="' + (k === cur ? 'on' : '') + '" data-hbl="tab" data-v="' + k + '">' + n + ' (' + HB().list(k).length + ')</button>').join('') + '</div><label class="fld"><span>Search '+esc(cur)+'</span><input id="hblSearch" type="search" class="in" value="'+esc(query)+'" placeholder="Name or rules text"></label>' +
      '<div class="row35" style="margin-bottom:8px">' + (cur === 'feats' ? '<button type="button" class="btn sm" data-hbl="new" data-v="feats">' + glyph('plus') + ' New feat</button>' : cur === 'spells' ? '<button type="button" class="btn sm" data-hbl="new" data-v="spells">' + glyph('plus') + ' New spell</button>' : cur === 'items' ? '<button type="button" class="btn sm" data-hbl="new" data-v="items">' + glyph('plus') + ' New item</button>' : cur === 'classes' ? '<button type="button" class="btn sm" data-hbl="classdoc">' + icon('crown') + ' Read a class from a file</button>' : '') + '</div>' +
      (visible.length ? '<ul class="ft35">' + visible.map(({x, i}) => '<li><span class="ft-ic">' + icon(TABS.find((t) => t[0] === cur)[2]) + '</span><span class="ft-n"><b>' + esc(x.name) + '</b> <span class="badge hb">HB</span>' + (x.from ? ' <small>from ' + esc(x.from) + '</small>' : '') + '<small>' + esc(String(x.text || x.desc || x.note || (x.def ? 'd' + x.def.hd + ' · ' + (x.def.table || []).length + ' levels' : '') || '').replace(/\s+/g, ' ').slice(0, 150)) + '</small></span>' +
        (cur !== 'rules' && window.App.ch && window.App.ch.d35 ? '<button type="button" class="mini-btn" data-hbl="use" data-v="' + i + '">Add to ' + esc(window.App.ch.name) + '</button>' : '') + '<button type="button" class="mini-btn" data-hbl="revise" data-v="' + i + '" title="Change it and see who uses it">Revise</button><button type="button" class="mini-btn" data-hbl="share" data-v="' + i + '" title="Send to everyone in your Foundry game">Share</button><button type="button" class="mini-btn" data-hbl="del" data-v="' + i + '">×</button></li>').join('') + '</ul>' : '<p class="hint">'+(query?'No matching library entries.':'Nothing here yet. Make one, read a sourcebook, or wait for your group to share theirs.')+'</p>');
  };
  body.addEventListener('input',e=>{if(e.target.id!=='hblSearch')return;query=e.target.value;const pos=e.target.selectionStart;draw();const input=body.querySelector('#hblSearch');input.focus();try{input.setSelectionRange(pos,pos);}catch(_){};});
  body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-hbl]'); if (!b) return;
    const k = b.dataset.hbl, v = b.dataset.v, list = HB().list(cur);
    if (k === 'tab') { cur = v; draw(); }
    if (k === 'revise') L.revise(cur, list[+v], () => L.open(cur,query));
    if (k === 'new') { const x = await maker(v); if (x) { HB().add(v, x); UI.toast({ text: x.name + ' saved to your library', kind: 'gold', icon: 'quill-ink' }); } L.open(cur); } // the maker replaced this window, so open it again
    if (k === 'classdoc') { UI.closeModal(); window.ClassDoc.pick(); }
    if (k === 'del') { const x = list[+v]; if (x && await confirmInline(b, 'Delete ' + x.name + '?')) { HB().remove(cur, x.name); draw(); } }
    if (k === 'share') { const x = list[+v]; if (!x) return; if (!window.Foundry.connected) return UI.toast({ text: 'Link Foundry first', sub: 'Sharing goes through your Foundry game.', kind: 'warn' }); window.Foundry.shareHomebrew(cur, x); }
    if (k === 'use') { const x = list[+v]; if (x) L.reviewUse(cur,x,()=>L.open(cur,query)); }
  });
  // the AI sourcebook studio when a local model is ready; otherwise the rules-based reader still works
  m.querySelector('[data-hbl="read"]').onclick = async () => {
    let ai = false; try { const st = window.App.ai && await window.App.ai.status(); ai = !!(st && st.ready && st.power !== 'off'); } catch (e) { ai = false; }
    if (ai && window.SourceStudio) { UI.closeModal(); window.SourceStudio.pick(); } else L.readBook();
  };
  draw();
};
// asks inside the library instead of opening a second window (which would close this one)
function confirmInline(btn, text) { return new Promise((res) => { const old = btn.textContent; btn.textContent = 'Sure?'; btn.classList.add('warn'); const t = setTimeout(() => { btn.textContent = old; btn.classList.remove('warn'); res(false); }, 2500); btn.onclick = (e) => { e.stopPropagation(); clearTimeout(t); btn.onclick = null; res(true); }; }); }
L.matches=(x,query)=>{const q=String(query||'').normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);const text=[x.name,x.text,x.note,x.desc,x.from,x.item?.desc].filter(Boolean).join(' ').normalize('NFKC').toLowerCase();return q.every(word=>text.includes(word));};
L.maxLevel=x=>{const n=Number(x.def?.maxLevel||0),rows=(x.def?.table||[]).map(r=>Number(r.lvl)).filter(Number.isFinite);return Math.max(1,n||Math.max(1,...rows));};
L.reviewUse=(type,x,back)=>{const a=window.App,ch=a.ch;if(!ch?.d35||type==='rules')return;const clazz=type==='classes',race=type==='races';const max=clazz?L.maxLevel(x):1;const exists=window.LibraryRevisions.instances([ch],type,x).length;const m=UI.modal({title:'Review '+x.name,icon:'quill-ink',cls:'wide',body:'<p>Apply to <b>'+esc(ch.name)+'</b>?</p><p class="hint">'+esc(x.text||x.note||x.item?.desc||'Review the class or item details before applying.')+'</p>'+(clazz?'<label class="fld"><span>Class level (1–'+max+')</span><input id="hblLevel" type="number" class="in" min="1" max="'+max+'" step="1" value="1"></label>'+(ch.d35.flags.gestalt?'<label class="fld"><span>Gestalt track</span><select id="hblSide" class="in"><option value="A">Track A</option><option value="B">Track B</option></select></label>':''):'')+(race?'<p class="hint">This replaces the existing ancestry: '+esc(ch.d35.race?.name||'None')+'. Race-derived statistics and features will recalculate.</p>':'')+(exists?'<p class="hint">This character already has '+exists+' linked instance(s). Confirm only if adding another is intentional; repeatable feats and copies of items may be valid.</p>':'')+'<label class="check"><input type="checkbox" id="hblConfirm"> I approve these changes.</label><p id="hblApplyError" aria-live="polite"></p>',footer:'<button class="btn" id="hblBack">Back</button><button class="btn primary" id="hblApply" disabled>Apply to character</button>'});const get=id=>m.querySelector('#'+id);get('hblConfirm').onchange=()=>get('hblApply').disabled=!get('hblConfirm').checked;get('hblBack').onclick=()=>{UI.closeModal();back();};get('hblApply').onclick=()=>{try{if(a.ch!==ch)throw Error('Character changed. Reopen the library.');if(!get('hblConfirm').checked)return;const level=clazz?Number(get('hblLevel').value):1,side=get('hblSide')?.value||'A';L.validateUse(type,x,ch,{level,side});get('hblApply').disabled=true;L.use(type,x,{level,side});UI.closeModal();back();}catch(e){get('hblApplyError').textContent=e.message;get('hblApply').disabled=false;}};};
L.validateUse=(type,x,ch,opts={})=>{if(!ch?.d35||!['feats','spells','items','classes','races'].includes(type)||!x||!String(x.name||'').trim())throw Error('Invalid library entry or character.');if(type==='classes'){if(!x.def)throw Error('Class definition is missing.');const level=opts.level??1;if(!Number.isInteger(level)||level<1||level>L.maxLevel(x))throw Error('Choose a valid class level.');if(ch.d35.flags.gestalt&&!['A','B'].includes(opts.side||'A'))throw Error('Choose a gestalt track.');}if(type==='races'&&!x.race)throw Error('Race definition is missing.');return true;};
L.use=(type,x,opts={})=>{const App=window.App,R=window.LibraryRevisions;L.validateUse(type,x,App.ch,opts);App.edit(c=>{const d=c.d35;let obj;if(type==='feats'||type==='spells'){const f=window.FX35.homebrewFeature(x.name,x.text||'',type==='feats'?'feat':'spell');const {level,...rest}=R.fields(type,x);Object.assign(f,rest);f.origin.lib=true;f.origin.level=level;f.origin.id=E.slug(x.name);obj=f;c.features.push(f);}if(type==='items'){obj=Object.assign({qty:1,weight:0,homebrew:true},E.clone(x.item||{name:x.name,desc:x.text||''}),{id:E.uid('i'),qty:1,equipped:false,homebrew:true});d.gear.items.push(obj);}if(type==='classes'){obj={id:E.uid('cl'),key:x.key||'hb-'+E.slug(x.name),name:x.name,level:opts.level??1,homebrew:true,src:'library',def:E.clone(x.def),note:x.note||'',side:d.flags.gestalt?(opts.side||'A'):undefined};d.classes.push(obj);}if(type==='races'){obj=Object.assign(E.clone(x.race),{homebrew:true});d.race=obj;}if(obj)R.link(type,obj,x);});UI.toast({text:x.name+' added',kind:'gold',icon:'quill-ink'});};
async function maker(type) {
  return new Promise((res) => {
    const spell = type === 'spells', item = type === 'items';
    const m = UI.modal({ title: spell ? 'New homebrew spell' : item ? 'New homebrew item' : 'New homebrew feat', icon: 'quill-ink', cls: 'narrow', onClose: () => res(null),
      body: '<label class="fld"><span>Name</span><input class="in" id="hmN"></label>' + (spell ? '<div class="grid3"><label class="fld"><span>Level</span><input class="in" id="hmL" type="number" min="0" max="9" value="1"></label><label class="fld"><span>Casting time</span><select class="in" id="hmA"><option value="standard">Standard</option><option value="swift">Swift</option><option value="fullround">Full round</option><option value="immediate">Immediate</option></select></label><label class="check" style="align-self:end"><input type="checkbox" id="hmBuff"> A buff you switch on</label></div>' : '') +
        '<label class="fld"><span>What it does</span><textarea class="in" id="hmT" rows="5" placeholder="' + (spell ? 'Range, duration, saving throw and effect…' : item ? 'What the item does…' : 'Prerequisites and benefit…') + '"></textarea></label><label class="fld"><span>Bonuses it gives (optional; like “+2 morale bonus on attack rolls”)</span><input class="in" id="hmB"></label>' + (item ? '<div class="grid2"><label class="fld"><span>Weight (lb)</span><input class="in" id="hmW" type="number" step="0.1" value="1"></label><label class="fld"><span>Worn on</span><select class="in" id="hmS"><option value="">Not worn</option>' + window.Body35.SLOTS.filter((s) => !/ring2|main|off|ranged/.test(s[0])).map(([v, l]) => '<option value="' + (v === 'ring1' ? 'ring' : v) + '">' + l + '</option>').join('') + '</select></label></div>' : ''),
      footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="hmGo">Save to library</button>' });
    m.querySelector('#hmGo').onclick = () => {
      const g = (id) => m.querySelector('#' + id); const name = g('hmN').value.trim(); if (!name) return;
      const x = { name, text: g('hmT').value.trim(), bonusText: g('hmB').value.trim() };
      if (spell) Object.assign(x, { level: Number(g('hmL').value) || 0, action: g('hmA').value, buff: g('hmBuff').checked });
      if (item) x.item = { name, desc: x.text, weight: Number(g('hmW').value) || 0, slot: g('hmS').value, mods: x.bonusText ? window.FX35.parseMods(x.bonusText) : null, bonusText: x.bonusText };
      UI._onClose = null; UI.closeModal(); res(x);
    };
  });
}
// "Slot: ring" / "Slot: eyes" from a magic item entry -> a Body tab slot (only worn items get always-on bonuses)
const SLOT_WORDS = [[/ring/, 'ring'], [/head|helm|circlet|crown/, 'head'], [/eyes?|face|goggles|lenses/, 'face'], [/neck|throat|amulet/, 'neck'], [/shoulders?|cloak|cape/, 'shoulders'], [/torso|shirt|vest/, 'torso'], [/body|robe/, 'body'], [/arms?|wrists?|bracers/, 'wrists'], [/hands?|gloves|gauntlets/, 'hands'], [/waist|belt/, 'waist'], [/feet|boots|slippers/, 'feet']];
function slotFrom(text) { const m = /\bslot[:\s]+([a-z ]{2,20})/i.exec(text); if (!m || /none|—|-/.test(m[1])) return ''; const w = m[1].toLowerCase(); const hit = SLOT_WORDS.find(([re]) => re.test(w)); return hit ? hit[1] : ''; }
/* read a sourcebook: every titled block becomes a feat, spell or item by what it contains */
L.readBook = () => {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.pdf,.docx,.txt,.md';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    UI.toast({ text: 'Reading ' + f.name + '…', kind: 'fade' });
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      let text = '';
      if (/\.pdf$/i.test(f.name)) { const data = await window.Importer._test.readPdf(bytes.buffer.slice(0), () => {}); text = data.pages.map((p) => p.text).join('\n\n'); }
      else if (/\.docx$/i.test(f.name)) { const blocks = await window.ClassDoc._docxBlocks(bytes); text = blocks.map((b) => (b.type === 'h' ? '\n' + b.text.toUpperCase() + '\n' : b.type === 'table' ? b.rows.map((r) => r.join(' | ')).join('\n') : b.text)).join('\n'); }
      else text = new TextDecoder().decode(bytes);
      const blocks = window.Importer._test.splitBlocks(text).filter((b) => b.title.length < 70 && b.text.length > 25);
      const kind = (b) => (/casting time|components|school|saving throw|spell resistance/i.test(b.text) ? 'spells' : /\bprice\b|\baura\b|caster level|\bslot\b|market price|weight/i.test(b.text) ? 'items' : 'feats');
      const found = blocks.map((b) => ({ type: kind(b), name: b.title.replace(/\s*\[[^\]]*\]\s*$/, '').replace(/\b([A-Z])([A-Z']+)\b/g, (m0, a, r) => a + r.toLowerCase()).replace(/(?!^)\b(Of|The|And|To|In|On|A|An|For|With|From)\b/g, (w) => w.toLowerCase()).trim(), text: b.text, on: true }));
      if (!found.length) return UI.toast({ text: 'Couldn’t find entries in that file', sub: 'Titles on their own line help (a feat or spell name, then its text).', kind: 'warn' });
      const m = UI.modal({ title: 'From ' + f.name, icon: 'book-cover', cls: 'wide', body: '<p class="hint">' + found.length + ' entries found. Untick anything that isn’t a real feat, spell or item, or change its type.</p><div class="hbl-found">' + found.map((x, i) => '<div class="hbl-row"><input type="checkbox" checked data-i="' + i + '"><select class="in sm" data-t="' + i + '">' + [['feats', 'Feat'], ['spells', 'Spell'], ['items', 'Item']].map(([v, l]) => '<option value="' + v + '"' + (x.type === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select><b>' + esc(x.name) + '</b><small>' + esc(x.text.replace(/\s+/g, ' ').slice(0, 120)) + '</small></div>').join('') + '</div>',
        footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="hblSave">Save to library</button>' });
      m.querySelector('#hblSave').onclick = () => {
        let n = 0;
        for (const [i, x] of found.entries()) {
          if (!m.querySelector('[data-i="' + i + '"]').checked) continue;
          const t = m.querySelector('[data-t="' + i + '"]').value;
          const entry = { name: x.name, text: x.text, from: f.name.replace(/\.[^.]+$/, '') };
          if (t === 'items') { const slot = slotFrom(x.text); entry.item = { name: x.name, desc: x.text, weight: parseFloat((/weight[:\s]+([\d.]+)/i.exec(x.text) || [])[1]) || 0, slot }; if (slot) { const mods = window.FX35.parseMods(x.text); if (mods.length) { entry.item.mods = mods; entry.item.bonusText = x.text; } } }
          if (t === 'spells') entry.level = window.D35.firstInt((/level[:\s]+[A-Za-z/ ]*?(\d)/i.exec(x.text) || [])[1]) || 0;
          HB().add(t, entry); n++;
        }
        UI.closeModal(); UI.toast({ text: n + ' entries saved to your homebrew library', kind: 'gold', icon: 'quill-ink', sub: 'Open the library from the Sheet (Feats tab) to add them to a character or share them.' });
      };
    } catch (err) { console.error(err); UI.toast({ text: 'Couldn’t read that file', sub: String(err.message || err), kind: 'bad' }); }
  };
  inp.click();
};
})();

/* Revise a library entry: show who uses it and what would change, update them, or leave some alone */
(function () {
const L = window.HBLib;
L.revise = (type,x,back) => {
  const UI=window.UI, esc=UI.esc;
  const m=UI.modal({title:'Revise '+x.name,cls:'wide',body:'<label class="fld"><span>Rules text</span><textarea id="lrText" class="in" rows="10">'+esc(x.text||'')+'</textarea></label><label class="fld"><span>Confirmed numeric bonuses (optional)</span><input id="lrBonus" class="in" value="'+esc(x.bonusText||'')+'"></label><p class="hint">Class tables and race statistics are edited in their dedicated character editors. This revision changes the library rules text and confirmed bonuses.</p>',footer:'<button class="btn" data-close>Cancel</button><button id="lrSave" class="btn primary">Review revision</button>'});
  m.querySelector('#lrSave').onclick=()=>{const next=window.Engine.clone(x);next.text=m.querySelector('#lrText').value;next.bonusText=m.querySelector('#lrBonus').value;if(next.automation==='guided')next.mods=window.FX35.parseMods(next.bonusText);if(type==='items'&&next.item){next.item.desc=next.text;next.item.mods=next.automation==='manual'?[]:window.FX35.parseMods(next.bonusText);}try{window.SourceStudio.commit([[type,next]],back);}catch(e){UI.toast({text:'Revision not saved',sub:e.message,kind:'warn'});}};
};
})();
