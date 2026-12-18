/* SRD creature templates you can apply to a character (half-dragon, half-celestial, vampire, lich…). Their
   effects follow your Hit Dice, so DR, resistances and spell resistance grow as you level. */
(function () {
'use strict';
const E = window.Engine, D = window.D35;
const T = (window.Templates35 = {});
const m = (t, v, bt, o) => Object.assign({ t, v: String(v), bt: bt || 'untyped', op: 'add' }, o || {});
const sk = (n) => 'sk_' + E.slug(n);
const abil = (o, bt) => Object.entries(o).map(([a, v]) => m(a, v, bt || 'untyped', { note: 'template' }));
const racial8 = (list) => list.map((n) => m(sk(n), 8, 'racial'));
const drMagic = (hd) => (hd >= 12 ? 10 : hd >= 4 ? 5 : 0);
const LIST = [
  { id: 'celestial', name: 'Celestial', srd: 'monstersBtoC#creating-a-celestial-creature', la: 2, fx: (hd) => ({ mods: [m('sr', Math.min(25, hd + 5), 'untyped', { op: 'max' })], adds: { senses: ['darkvision 60 ft.'], dr: drMagic(hd) ? [{ amt: drMagic(hd), by: 'magic' }] : [], er: ['acid', 'cold', 'electricity'].map((type) => ({ type, amt: hd >= 8 ? 10 : 5 })) }, smite: 'evil' }) },
  { id: 'fiendish', name: 'Fiendish', srd: 'monstersEtoF#creating-a-fiendish-creature', la: 2, fx: (hd) => ({ mods: [m('sr', Math.min(25, hd + 5), 'untyped', { op: 'max' })], adds: { senses: ['darkvision 60 ft.'], dr: drMagic(hd) ? [{ amt: drMagic(hd), by: 'magic' }] : [], er: ['cold', 'fire'].map((type) => ({ type, amt: hd >= 8 ? 10 : 5 })) }, smite: 'good' }) },
  { id: 'half-celestial', name: 'Half-Celestial', srd: 'monstersHtoI#creating-a-half-celestial', la: 4, fx: (hd) => ({ mods: abil({ str: 4, dex: 2, con: 4, int: 2, wis: 4, cha: 4 }).concat([m('ac', 1, 'natural', { note: 'natural armor +1' }), m('sr', Math.min(35, hd + 10), 'untyped', { op: 'max' }), m('fly', '@land * 2', 'untyped', { op: 'max', note: 'feathered wings (good)' }), m('fort', 4, 'racial', { sit: true, note: 'vs. poison' })]), adds: { senses: ['darkvision 60 ft.'], dr: [{ amt: hd >= 12 ? 10 : 5, by: 'magic' }], er: ['acid', 'cold', 'electricity'].map((type) => ({ type, amt: 10 })), immune: ['disease'] }, extra: ['wings'], flyMan: 'good' }) },
  { id: 'half-fiend', name: 'Half-Fiend', srd: 'monstersHtoI#creating-a-half-fiend', la: 4, fx: (hd) => ({ mods: abil({ str: 4, dex: 4, con: 2, int: 4, cha: 2 }).concat([m('ac', 1, 'natural', { note: 'natural armor +1' }), m('sr', Math.min(35, hd + 10), 'untyped', { op: 'max' }), m('fly', '@land', 'untyped', { op: 'max', note: 'bat wings (average)' })]), adds: { senses: ['darkvision 60 ft.'], dr: [{ amt: hd >= 12 ? 10 : 5, by: 'magic' }], er: ['acid', 'cold', 'electricity', 'fire'].map((type) => ({ type, amt: 10 })), immune: ['poison'] }, natural: [{ name: 'Bite', dice: '1d6', type: 'piercing', primary: true }, { name: 'Claw', dice: '1d4', type: 'slashing', count: 2, primary: true }], extra: ['wings', 'horns'], flyMan: 'average' }) },
  { id: 'half-dragon', name: 'Half-Dragon', srd: 'monstersHtoI#creating-a-half-dragon', la: 3, choice: { label: 'Dragon colour (energy immunity)', opts: ['red (fire)', 'gold (fire)', 'brass (fire)', 'blue (electricity)', 'bronze (electricity)', 'black (acid)', 'copper (acid)', 'green (acid)', 'white (cold)', 'silver (cold)'] }, fx: (hd, d, opt) => { const en = (/\(([^)]+)\)/.exec(opt || '') || [0, 'fire'])[1]; return { mods: abil({ str: 8, con: 2, int: 2, cha: 2 }).concat([m('ac', 4, 'natural', { note: 'natural armor +4' })]), adds: { senses: ['darkvision 60 ft.', 'low-light vision'], immune: ['sleep', 'paralysis', en] }, natural: [{ name: 'Bite', dice: '1d6', type: 'piercing', primary: true }, { name: 'Claw', dice: '1d4', type: 'slashing', count: 2, primary: true }], breath: { dice: '6d8', type: en, uses: 1 }, extra: ['tail', 'horns'] }; } },
  { id: 'lich', name: 'Lich', srd: 'monstersKtoL#creating-a-lich', la: 4, fx: (hd) => ({ mods: abil({ int: 2, wis: 2, cha: 2 }).concat([m('ac', 5, 'natural', { note: 'natural armor +5' })], racial8(['Hide', 'Listen', 'Move Silently', 'Search', 'Sense Motive', 'Spot'])), adds: { dr: [{ amt: 15, by: 'bludgeoning and magic' }], immune: ['cold', 'electricity', 'polymorph', 'mind-affecting'], senses: ['darkvision 60 ft.'] }, notes: 'Undead. Turn resistance +4. Fear aura, paralyzing touch (1d8+5 negative energy).' }) },
  { id: 'vampire', name: 'Vampire', srd: 'monstersTtoZ#creating-a-vampire', la: 8, fx: (hd) => ({ mods: abil({ str: 6, dex: 4, int: 2, wis: 2, cha: 4 }).concat([m('ac', 6, 'natural', { note: 'natural armor +6' })], racial8(['Bluff', 'Hide', 'Listen', 'Move Silently', 'Search', 'Sense Motive', 'Spot'])), adds: { dr: [{ amt: 10, by: 'silver and magic' }], er: [{ type: 'cold', amt: 10 }, { type: 'electricity', amt: 10 }], senses: ['darkvision 60 ft.'], fastHealing: 5 }, natural: [{ name: 'Slam', dice: '1d6', type: 'bludgeoning', primary: true }], notes: 'Undead. Turn resistance +4. Energy drain, blood drain, dominate, children of the night, alternate form, gaseous form, spider climb.' }) },
  { id: 'ghost', name: 'Ghost', srd: 'monstersG#creating-a-ghost', la: 5, fx: (hd) => ({ mods: abil({ cha: 4 }).concat([m('ac', 'max(1, @cha.mod)', 'deflection', { note: 'while incorporeal' })], racial8(['Hide', 'Listen', 'Search', 'Spot'])), adds: {}, notes: 'Undead, incorporeal. Turn resistance +4. Manifestation, rejuvenation.' }) },
  { id: 'lycanthrope', name: 'Lycanthrope', srd: 'monstersKtoL#creating-a-lycanthrope', la: 2, fx: (hd) => ({ mods: abil({ wis: 2 }), adds: { senses: ['low-light vision', 'scent'], dr: [{ amt: 5, by: 'silver (animal or hybrid form)' }] }, notes: 'Alternate form, lycanthropic empathy, curse of lycanthropy.' }) },
  { id: 'skeleton', name: 'Skeleton', srd: 'monstersS#creating-a-skeleton', la: 0, fx: (hd) => ({ mods: abil({ dex: 2 }).concat([m('ac', 2, 'natural', { note: 'natural armor (Medium)' })]), adds: { dr: [{ amt: 5, by: 'bludgeoning' }], immune: ['cold'] }, notes: 'Mindless undead.' }) },
  { id: 'zombie', name: 'Zombie', srd: 'monstersTtoZ#creating-a-zombie', la: 0, fx: (hd) => ({ mods: abil({ str: 2, dex: -2 }).concat([m('ac', 2, 'natural', { note: 'natural armor (Medium)' })]), adds: { dr: [{ amt: 5, by: 'slashing' }] }, notes: 'Mindless undead. Single actions only.' }) },
  { id: 'paragon', name: 'Paragon', srd: 'epicNonAbominations#creating-a-paragon-creature', la: 0, fx: (hd) => ({ mods: [m('max:hp', 12 * hd, 'untyped', { note: '+12 hp per HD' }), m('speed', 3, 'untyped', { op: 'mul' }), m('ac', 12, 'insight'), m('ac', 12, 'luck'), m('ac', 5, 'natural'), m('hit:*', 25, 'luck'), m('#attack', 25, 'luck'), m('dmg:#melee', 20, 'luck'), m('dmg:#thrown', 20, 'luck')], adds: {}, notes: 'Maximum hit points. Greater dispel magic, haste and see invisibility 3/day (CL 15).' }) },
  { id: 'pseudonatural', name: 'Pseudonatural', srd: 'epicNonAbominations#creating-a-pseudonatural-creature', la: 0, fx: (hd) => ({ mods: [m('speed', 2, 'untyped', { op: 'mul' }), m('ac', 35, 'natural'), m('hit:*', 15, 'insight'), m('#attack', 15, 'insight')], adds: {}, natural: [{ name: 'Tentacle rake', dice: '2d8', type: 'slashing', count: 2, primary: true }] }) },
  { id: 'phrenic', name: 'Phrenic', srd: 'psionicMonsters#creating-a-phrenic-creature', la: 2, fx: (hd) => ({ mods: [m('pr', hd + 10, 'untyped', { op: 'max' })], adds: {}, notes: 'Psionic subtype; psi-like abilities by HD.' }) },
  { id: 'demilich', name: 'Demilich', srd: 'epicNonAbominations#creating-a-demilich', la: 0, fx: (hd) => ({ mods: [], adds: {} }) },
  { id: 'worm-that-walks', name: 'Worm That Walks', srd: 'epicNonAbominations#creating-a-worm-that-walks', la: 0, fx: (hd) => ({ mods: [], adds: {} }) },
  { id: 'petitioner', name: 'Petitioner', srd: 'divineMinions#creating-a-petitioner', la: 0, fx: (hd) => ({ mods: [], adds: {} }) },
];
T.LIST = LIST;
const docText = (doc) => (doc || []).map((b) => (typeof b === 'string' ? b : Object.values(b).map((v) => (typeof v === 'string' ? v : Array.isArray(v) ? v.map((r) => (Array.isArray(r) ? r.join(' ') : String(r))).join(' | ') : '')).join(' '))).join('\n');
T.text = (t) => { const def = LIST.find((x) => x.id === t.id); if (!def || !window.SRD.ready('rules')) return ''; const r = window.SRD.list('rules').find((x) => x.id === def.srd); return r ? docText(r.doc) : ''; };
// read ability changes from the SRD text when the table above has none (Demilich, Worm That Walks, Petitioner…)
const fromText = (txt) => {
  const out = []; const a = /Abilities?:\s*([^.]*?(?:Str|Dex|Con|Int|Wis|Cha)[^.]*)\./i.exec(txt || '');
  if (a) { const re = /(Str|Dex|Con|Int|Wis|Cha)(?:ength|terity|stitution|elligence|dom|risma)?\s*([+\-−]\d+)/gi; let mm; while ((mm = re.exec(a[1]))) out.push(m(mm[1].toLowerCase().slice(0, 3), mm[2].replace('−', '-'), 'untyped', { note: 'template' })); }
  const na = /natural armou?r (?:bonus )?(?:improves|increases) by \+?(\d+)/i.exec(txt || '') || /gains? an? \+(\d+) natural armou?r/i.exec(txt || '');
  if (na) out.push(m('ac', na[1], 'natural', { note: 'natural armor +' + na[1] }));
  return out;
};
/* homebrew templates are plain data (no code): kept in the campaign settings and copied onto the character that uses
   them, so the character still works on a friend's computer */
const num = (v) => E.num(v);
const split = (v) => String(v || '').split(/[,;]/).map((x) => x.trim()).filter(Boolean);
T.customFx = (c, hd) => {
  const mods = [];
  for (const [a, v] of Object.entries(c.abil || {})) if (num(v)) mods.push(m(a, num(v), 'untyped', { note: 'template' }));
  if (num(c.nat)) mods.push(m('ac', num(c.nat), 'natural', { note: 'natural armor +' + num(c.nat) }));
  const sr = String(c.sr || '').trim();
  if (sr) { const v = /hd/i.test(sr) ? hd + num(sr.replace(/hd/i, '').replace(/\s+/g, '')) : num(sr); if (v > 0) mods.push(m('sr', v, 'untyped', { op: 'max' })); }
  for (const x of split(c.skills)) { const mm = /^(.+?)\s*([+\-]\d+)$/.exec(x); if (mm) mods.push(m(sk(mm[1]), num(mm[2]), 'racial')); }
  const dr = []; for (const x of split(c.dr)) { const mm = /(\d+)\s*\/\s*(.+)/.exec(x); if (mm) dr.push({ amt: num(mm[1]), by: mm[2].trim() }); }
  const er = []; for (const x of split(c.er)) { const mm = /([a-z]+)\s*(\d+)/i.exec(x); if (mm) er.push({ type: mm[1].toLowerCase(), amt: num(mm[2]) }); }
  return { mods, adds: { senses: split(c.senses), immune: split(c.immune), dr, er }, notes: [c.type ? 'Type becomes ' + c.type : '', c.special || ''].filter(Boolean).join('. ') };
};
T.custom = () => (window.App && window.App.settings && window.App.settings.hbTemplates) || [];
T.editor = (orig) => new Promise((resolve) => {
  const UI = window.UI, App = window.App, esc = UI.esc, c = Object.assign({ abil: {} }, orig ? JSON.parse(JSON.stringify(orig)) : {});
  const ab = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  const f = (k, label, ph, hint) => '<label class="fld"><span>' + label + '</span><input class="in" data-tf="' + k + '" value="' + esc(c[k] == null ? '' : c[k]) + '" placeholder="' + esc(ph || '') + '">' + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</label>';
  const m2 = UI.modal({ title: orig ? 'Edit homebrew template' : 'New homebrew template', icon: 'person', cls: 'wide', body:
    '<div class="grid3">' + f('name', 'Name', 'Shadowborn') + f('la', 'Level adjustment', '+1') + f('cr', 'CR change (for the DM)', '+1') + '</div>' +
    '<div class="sec-title">Ability changes</div><div class="grid6">' + ab.map((a) => '<label class="fld"><span>' + a.toUpperCase() + '</span><input class="in" type="number" data-ta="' + a + '" value="' + esc((c.abil || {})[a] || '') + '" placeholder="0"></label>').join('') + '</div>' +
    '<div class="grid3">' + f('nat', 'Natural armor', '+2') + f('sr', 'Spell resistance', 'HD + 5, or 18', 'Write “HD + 5” and it grows with Hit Dice.') + f('dr', 'Damage reduction', '5/magic, 10/silver') + '</div>' +
    '<div class="grid3">' + f('er', 'Energy resistance', 'fire 10, cold 10') + f('immune', 'Immunities', 'poison, sleep') + f('senses', 'Senses', 'darkvision 60 ft.') + '</div>' +
    '<div class="grid2">' + f('skills', 'Skill bonuses', 'Hide +4, Move Silently +4') + f('type', 'Type becomes', 'outsider (native)') + '</div>' +
    '<label class="fld"><span>Special attacks, qualities and anything else</span><textarea class="in" rows="3" data-tf="special" placeholder="Shadow step (Su): 3/day teleport 30 ft. between shadows.">' + esc(c.special || '') + '</textarea></label>',
    footer: (orig ? '<button type="button" class="btn ghost danger" data-tdel>Delete</button>' : '') + '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" data-tsave>Save</button>' });
  m2.addEventListener('click', async (e) => {
    if (e.target.closest('[data-tdel]')) {
      if (!(await UI.confirm('Delete ' + (c.name || 'this template') + '?', 'Characters that already have it keep their copy.', 'Delete', true))) return;
      App.settings.hbTemplates = T.custom().filter((x) => x.id !== c.id); App.saveSettings(); UI.closeModal(); resolve(null); return;
    }
    if (!e.target.closest('[data-tsave]')) return;
    m2.querySelectorAll('[data-tf]').forEach((el) => { c[el.dataset.tf] = el.value.trim(); });
    c.abil = {}; m2.querySelectorAll('[data-ta]').forEach((el) => { if (num(el.value)) c.abil[el.dataset.ta] = num(el.value); });
    if (!c.name) { UI.toast({ text: 'Give it a name first', kind: 'warn' }); return; }
    c.la = num(c.la); c.id = c.id || 'hb-' + E.uid('tp');
    const list = T.custom().filter((x) => x.id !== c.id); list.push(c); App.settings.hbTemplates = list; App.saveSettings();
    UI.closeModal(); resolve(c);
  });
});
T.applyCustom = (c) => {
  const App = window.App, UI = window.UI; if (!App.ch || !App.ch.d35) return;
  App.edit((ch) => { const dd = ch.d35; dd.templates = (dd.templates || []).filter((x) => x.id !== c.id); dd.templates.push({ id: c.id, name: c.name, la: num(c.la), custom: JSON.parse(JSON.stringify(c)), summary: (num(c.la) ? 'LA +' + num(c.la) + ' · ' : '') + 'homebrew template' }); });
  UI.toast({ text: c.name + ' applied', kind: 'gold', icon: 'person', sub: 'Its bonuses are on your Sheet now.' });
};
T.effects = (t, d, hd) => {
  if (t.custom) return T.customFx(t.custom, Math.max(1, hd || 1));
  const def = LIST.find((x) => x.id === t.id); if (!def) return null;
  const fx = def.fx(Math.max(1, hd || 1), d, t.opt) || { mods: [], adds: {} };
  if (!fx.mods.length) fx.mods = fromText(T.text(t));
  return fx;
};
T.pick = async () => {
  const UI = window.UI, App = window.App; if (!App.ch || !App.ch.d35) return;
  await window.SRD.load('rules');
  const m2 = UI.modal({ title: 'Apply a template', icon: 'person', cls: 'wide', body: '<div class="pk35">' + LIST.map((t) => '<button type="button" class="pk-i" data-tp="' + t.id + '"><b>' + UI.esc(t.name) + '</b><small>' + (t.la ? 'Level adjustment +' + t.la : 'No level adjustment listed') + '</small><small>' + UI.esc((T.text(t) || '').replace(/\s+/g, ' ').slice(0, 120)) + '…</small></button>').join('') + '</div>' + (T.custom().length ? '<div class="sec-title">Homebrew templates</div><div class="pk35">' + T.custom().map((t) => '<button type="button" class="pk-i" data-tph="' + UI.esc(t.id) + '"><b>' + UI.esc(t.name) + ' <span class="badge hb">HB</span></b><small>' + (num(t.la) ? 'Level adjustment +' + num(t.la) : 'No level adjustment') + '</small><small>' + UI.esc([Object.entries(t.abil || {}).map(([a, v]) => (v > 0 ? '+' : '') + v + ' ' + a.toUpperCase()).join(', '), t.nat ? 'natural armor ' + t.nat : '', t.dr ? 'DR ' + t.dr : '', t.special || ''].filter(Boolean).join(' · ').slice(0, 120)) + '</small></button>').join('') + '</div>' : '') +
    '<p class="hint">A template changes your scores, defenses and attacks. Its numbers follow your Hit Dice, so they grow as you level.</p>', footer: '<button type="button" class="btn ghost" data-tnew>' + UI.glyph('plus') + ' Make a homebrew template</button>' + (T.custom().length ? '<button type="button" class="btn ghost" data-tedit>Edit one…</button>' : '') + '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button>' });
  m2.addEventListener('click', async (e) => {
    if (e.target.closest('[data-tnew]')) { UI.closeModal(); const c = await T.editor(null); if (c) T.applyCustom(c); return; }
    if (e.target.closest('[data-tedit]')) { const pick = await new Promise((res) => UI.menuPop('Edit which?', T.custom().map((t) => ({ label: t.name, go: () => res(t) })), e.target.closest('[data-tedit]'))); if (!pick) return; UI.closeModal(); await T.editor(pick); return; }
    const h = e.target.closest('[data-tph]');
    if (h) { const c = T.custom().find((x) => x.id === h.dataset.tph); UI.closeModal(); if (c) T.applyCustom(c); return; }
    const b = e.target.closest('[data-tp]'); if (!b) return;
    const def = LIST.find((x) => x.id === b.dataset.tp);
    let opt = '';
    if (def.choice) { opt = await new Promise((res) => UI.menuPop(def.choice.label, def.choice.opts.map((o) => ({ label: o, go: () => res(o) })), b)); if (!opt) return; }
    UI.closeModal();
    App.edit((c) => { const dd = c.d35; dd.templates = (dd.templates || []).filter((x) => x.id !== def.id); dd.templates.push({ id: def.id, name: def.name + (opt ? ' (' + opt + ')' : ''), opt, la: def.la, summary: (def.la ? 'LA +' + def.la + ' · ' : '') + 'from the SRD' }); });
    UI.toast({ text: def.name + ' applied', kind: 'gold', icon: 'person', sub: 'Its bonuses are on your Sheet now.' });
  });
};
})();
