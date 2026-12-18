/* The homebrew library: classes, races, feats, spells and items you made, read from files, or got from your
   group. Add them to a character, share them through Foundry, or read a whole sourcebook (PDF, Word or text). */
(function () {
'use strict';
const E = window.Engine, UI = window.UI;
const esc = UI.esc, icon = UI.icon, glyph = UI.glyph;
const L = (window.HBLib = {});
const TABS = [['feats', 'Feats', 'upgrade'], ['spells', 'Spells', 'spell-book'], ['items', 'Items', 'swap-bag'], ['classes', 'Classes', 'crown'], ['races', 'Races', 'person']];
const HB = () => window.Homebrew;
L.open = (tab) => {
  let cur = tab || 'feats';
  const m = UI.modal({ title: 'Homebrew library', icon: 'quill-ink', cls: 'wide', body: '<div id="hblBody"></div>', footer: '<button type="button" class="btn ghost" data-hbl="read">' + icon('book-cover') + ' Read a sourcebook (PDF, Word or text)</button><span class="grow"></span><button type="button" class="btn primary" data-close>Done</button>' });
  const body = m.querySelector('#hblBody');
  const draw = () => {
    const list = HB().list(cur);
    body.innerHTML = '<div class="seg" style="margin-bottom:10px">' + TABS.map(([k, n]) => '<button type="button" class="' + (k === cur ? 'on' : '') + '" data-hbl="tab" data-v="' + k + '">' + n + ' (' + HB().list(k).length + ')</button>').join('') + '</div>' +
      '<div class="row35" style="margin-bottom:8px">' + (cur === 'feats' ? '<button type="button" class="btn sm" data-hbl="new" data-v="feats">' + glyph('plus') + ' New feat</button>' : cur === 'spells' ? '<button type="button" class="btn sm" data-hbl="new" data-v="spells">' + glyph('plus') + ' New spell</button>' : cur === 'items' ? '<button type="button" class="btn sm" data-hbl="new" data-v="items">' + glyph('plus') + ' New item</button>' : cur === 'classes' ? '<button type="button" class="btn sm" data-hbl="classdoc">' + icon('crown') + ' Read a class from a file</button>' : '') + '</div>' +
      (list.length ? '<ul class="ft35">' + list.map((x, i) => '<li><span class="ft-ic">' + icon(TABS.find((t) => t[0] === cur)[2]) + '</span><span class="ft-n"><b>' + esc(x.name) + '</b> <span class="badge hb">HB</span>' + (x.from ? ' <small>from ' + esc(x.from) + '</small>' : '') + '<small>' + esc(String(x.text || x.desc || x.note || (x.def ? 'd' + x.def.hd + ' · ' + (x.def.table || []).length + ' levels' : '') || '').replace(/\s+/g, ' ').slice(0, 150)) + '</small></span>' +
        (window.App.ch && window.App.ch.d35 ? '<button type="button" class="mini-btn" data-hbl="use" data-v="' + i + '">Add to ' + esc(window.App.ch.name) + '</button>' : '') + '<button type="button" class="mini-btn" data-hbl="revise" data-v="' + i + '" title="Change it and see who uses it">Revise</button><button type="button" class="mini-btn" data-hbl="share" data-v="' + i + '" title="Send to everyone in your Foundry game">Share</button><button type="button" class="mini-btn" data-hbl="del" data-v="' + i + '">×</button></li>').join('') + '</ul>' : '<p class="hint">Nothing here yet. Make one, read a sourcebook, or wait for your group to share theirs.</p>');
  };
  body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-hbl]'); if (!b) return;
    const k = b.dataset.hbl, v = b.dataset.v, list = HB().list(cur);
    if (k === 'tab') { cur = v; draw(); }
    if (k === 'revise') L.revise(cur, list[+v], () => L.open(cur));
    if (k === 'new') { const x = await maker(v); if (x) { HB().add(v, x); UI.toast({ text: x.name + ' saved to your library', kind: 'gold', icon: 'quill-ink' }); } L.open(cur); } // the maker replaced this window, so open it again
    if (k === 'classdoc') { UI.closeModal(); window.ClassDoc.pick(); }
    if (k === 'del') { const x = list[+v]; if (x && await confirmInline(b, 'Delete ' + x.name + '?')) { HB().remove(cur, x.name); draw(); } }
    if (k === 'share') { const x = list[+v]; if (!x) return; if (!window.Foundry.connected) return UI.toast({ text: 'Link Foundry first', sub: 'Sharing goes through your Foundry game.', kind: 'warn' }); window.Foundry.shareHomebrew(cur, x); }
    if (k === 'use') { const x = list[+v]; if (x) { L.use(cur, x); b.textContent = 'Added ✓'; b.disabled = true; } }
  });
  m.querySelector('[data-hbl="read"]').onclick = () => { UI.closeModal(); L.readBook(); };
  draw();
};
// asks inside the library instead of opening a second window (which would close this one)
function confirmInline(btn, text) { return new Promise((res) => { const old = btn.textContent; btn.textContent = 'Sure?'; btn.classList.add('warn'); const t = setTimeout(() => { btn.textContent = old; btn.classList.remove('warn'); res(false); }, 2500); btn.onclick = (e) => { e.stopPropagation(); clearTimeout(t); btn.onclick = null; res(true); }; }); }
L.use = (type, x) => {
  const App = window.App;
  App.edit((c) => {
    const d = c.d35; if (!d) return;
    if (type === 'feats') { const f = window.FX35.homebrewFeature(x.name, x.text || '', 'feat'); if (x.bonusText) f.mods = window.FX35.parseMods(x.bonusText); f.origin.lib = true; c.features.push(f); }
    if (type === 'spells') { const f = window.FX35.homebrewFeature(x.name, (x.level != null ? 'Level ' + x.level + '. ' : '') + (x.text || ''), 'spell'); f.mode = x.buff ? 'toggle' : 'action'; f.action = x.action || 'standard'; if (x.bonusText) f.mods = window.FX35.parseMods(x.bonusText); f.origin.lib = true; c.features.push(f); }
    if (type === 'items') d.gear.items.push(Object.assign({ id: E.uid('i'), qty: 1, weight: 0, homebrew: true }, E.clone(x.item || { name: x.name, desc: x.text || '' })));
    if (type === 'classes') d.classes.push({ id: E.uid('cl'), key: x.key || 'hb-' + E.slug(x.name), name: x.name, level: 1, homebrew: true, src: 'library', def: E.clone(x.def), note: x.note || '', side: d.flags.gestalt ? 'A' : undefined });
    if (type === 'races') d.race = Object.assign(E.clone(x.race || x), { homebrew: true });
  });
  UI.toast({ text: x.name + ' added', kind: 'gold', icon: 'quill-ink' });
};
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
L.revise = (type, x, back) => {
  const UI = window.UI, App = window.App, esc = UI.esc, FX = window.FX35;
  const fields = type === 'spells' ? [['name', 'Name'], ['level', 'Level'], ['text', 'Text']] : [['name', 'Name'], ['text', 'Text'], ['bonusText', 'Bonuses (e.g. +2 to Fortitude saves)']];
  const m = UI.modal({ title: 'Revise ' + x.name, icon: 'quill-ink', cls: 'wide', body: fields.map(([k, l]) => '<label class="fld"><span>' + esc(l) + '</span>' + (k === 'text' ? '<textarea class="in" rows="6" data-rv="' + k + '">' + esc(x[k] || '') + '</textarea>' : '<input class="in" data-rv="' + k + '" value="' + esc(x[k] == null ? '' : x[k]) + '">') + '</label>').join('') + '<div id="rvWho"></div><label class="check" style="margin-top:8px"><input type="checkbox" id="rvSend"' + (window.Foundry && window.Foundry.connected ? ' checked' : '') + '> Also send the revision to your group in Foundry (each player chooses to update or keep)</label>',
    footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="rvGo">Save revision</button>' });
  const users = () => App.allChars().map((c) => ({ c, f: (c.features || []).find((f) => f.origin && f.origin.lib && f.name === x.name) })).filter((u) => u.f);
  const draft = () => { const y = Object.assign({}, x); m.querySelectorAll('[data-rv]').forEach((el) => { y[el.dataset.rv] = el.value; }); return y; };
  const diff = (y) => { const out = []; if (y.name !== x.name) out.push('renamed to ' + y.name); if ((y.text || '') !== (x.text || '')) out.push('new text'); if ((y.bonusText || '') !== (x.bonusText || '')) out.push('bonuses: ' + (FX.parseMods(y.bonusText || '').map((mm) => (mm.v > 0 ? '+' : '') + mm.v + ' ' + mm.t).join(', ') || 'none')); if (String(y.level ?? '') !== String(x.level ?? '')) out.push('level ' + (x.level ?? '—') + ' → ' + y.level); return out; };
  const drawWho = () => { const u = users(), d = diff(draft()); m.querySelector('#rvWho').innerHTML = '<div class="sec-title">Who uses it (' + u.length + ')</div>' + (u.length ? '<p class="hint">' + esc(d.length ? 'Changes: ' + d.join('; ') + '.' : 'No changes yet.') + ' Untick anyone who should keep the old version (grandfathered).</p>' + u.map(({ c, f }) => '<label class="check"><input type="checkbox" data-rvc="' + esc(c.id) + '" checked> ' + esc(c.name) + (f.desc !== x.text && f.desc !== (x.level != null ? 'Level ' + x.level + '. ' : '') + (x.text || '') ? ' <small>(has their own edits: tick to overwrite them)</small>' : '') + '</label>').join('') : '<p class="hint">No characters on this computer use it yet.</p>'); };
  drawWho(); m.addEventListener('input', () => { clearTimeout(L._rv); L._rv = setTimeout(drawWho, 300); });
  m.querySelector('#rvGo').onclick = () => {
    const y = draft(), pick = new Set([...m.querySelectorAll('[data-rvc]:checked')].map((el) => el.dataset.rvc)); let n = 0;
    Object.assign(x, y); window.Homebrew.save && window.Homebrew.save();
    for (const c of App.allChars()) {
      if (!pick.has(c.id)) continue;
      const f = (c.features || []).find((ff) => ff.origin && ff.origin.lib && (ff.name === y.name || ff.name === m.dataset.oldName)); if (!f) continue;
      f.name = y.name; f.desc = (type === 'spells' && y.level != null ? 'Level ' + y.level + '. ' : '') + (y.text || ''); if (type !== 'spells') f.mods = y.bonusText ? FX.parseMods(y.bonusText) : f.mods;
      App.saveChar(c); n++;
    }
    if (m.querySelector('#rvSend') && m.querySelector('#rvSend').checked && window.Foundry && window.Foundry.shareHomebrew) window.Foundry.shareHomebrew(type, x, m.dataset.oldName);
    UI.closeModal(); App.render(); UI.toast({ text: x.name + ' revised', sub: n ? 'Updated on ' + n + ' character' + (n > 1 ? 's' : '') : 'No characters updated', kind: 'gold' });
    if (back) back();
  };
  m.dataset.oldName = x.name;
};
})();
