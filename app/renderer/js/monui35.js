/* DM windows for monsters: "Scale" (advance with a preview, applied only to the encounter copy) and
   "Sheet" (every number, the name, items and notes, editable like a player's sheet). */
(function () {
'use strict';
const UI = window.UI, esc = UI.esc, MA = () => window.MonAdv35, DM = () => window.DM35;
const MU = (window.MonUI35 = {});
const sgn = (n) => (n >= 0 ? '+' : '') + n;

MU.scale = ({ id, srd }) => {
  const s = DM().state(), mo = id ? s.enc.find((x) => x.id === id) : null;
  const e = window.SRD.get('monsters', srd || (mo && mo.srd)); if (!e) { UI.toast({ text: 'Scaling needs an SRD monster', sub: 'Edit homebrew monsters on their Sheet instead.', kind: 'warn' }); return; }
  const b = MA().parse(e), adv = mo && mo.adv;
  if(!b.validHD){UI.toast({text:"This stat block has mixed or unsupported Hit Dice",sub:"Use the editable Sheet; verify racial and class HD separately.",kind:"warn"});return;}
  // the whole recipe is kept on the encounter copy, so scaling again builds on what's there
  const rec = (adv && adv.recipe) || {};
  const st = Object.assign({ mode: 'hd', hd: adv && adv.hd ? adv.hd : b.hd + Math.max(1, Math.round(b.hd / 2)), cr: '', tpl: '', cls: '', lv: 4, assoc: true, bossOn: false, boss: { hpX: 4, atk: 0, ac: 0, saves: 0, dmgX: 1, dcs: 0, legendary: 3, extraTurns: 0, phases: '', cr: '' } }, JSON.parse(JSON.stringify(rec)), { mode: 'hd' });
  const MODES = [['hd', 'More Hit Dice'], ['cr', 'Target CR'], ['tpl', 'Template'], ['cls', 'Class levels'], ['boss', 'Boss']];
  const result = () => {
    const A = MA(); let r;
    if (st.mode === 'cr' && st.cr) { r = A.forCR(b, st.cr); st.hd = r.hd; } else r = A.advanceHD(b, Math.min(999, Math.max(1, Math.floor(Number(st.hd) || b.hd))));
    if (st.tpl) r = A.applyTemplate(b, r, st.tpl);
    if (st.cls && Number(st.lv) > 0) r = A.addClass(b, r, st.cls, Math.max(0, Number(st.lv) || 0), st.assoc);
    if (st.bossOn) r = A.boss(r, st.boss);
    return r;
  };
  const row = (label, a, z) => '<tr' + (String(a) !== String(z) ? ' class="chg"' : '') + '><th>' + esc(label) + '</th><td>' + esc(a) + '</td><td>' + esc(z) + '</td></tr>';
  const draw = (m) => {
    const r = result(), A = MA();
    const inputs = st.mode === 'hd' ? '<label class="fld"><span>Hit Dice</span><input class="in" type="number" min="1" max="999" data-sc="hd" value="' + esc(st.hd) + '"></label><p class="hint">' + (b.adv.length ? 'SRD advancement: ' + b.adv.map((x) => x.from + '–' + x.to + ' HD (' + x.size + ')').join(', ') + '. Beyond that is epic/custom.' : 'This monster has no SRD advancement range; extra Hit Dice are custom.') + '</p>'
      : st.mode === 'cr' ? '<label class="fld"><span>Target CR</span><input class="in" data-sc="cr" placeholder="e.g. 12, 1/2, 35" value="' + esc(st.cr) + '"></label><p class="hint">Adds racial Hit Dice until it reaches the CR (fractions and epic CRs work).</p>'
      : st.mode === 'tpl' ? '<label class="fld"><span>Template</span><select class="in" data-sc="tpl"><option value="">None</option>' + A.TEMPLATES.map((t) => '<option value="' + t + '"' + (st.tpl === t ? ' selected' : '') + '>' + esc(t.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())) + '</option>').join('') + '</select></label>'
      : st.mode === 'cls' ? '<div class="grid3"><label class="fld"><span>Class</span><select class="in" data-sc="cls"><option value="">None</option>' + A.CLASSES.map((c) => '<option value="' + c + '"' + (st.cls === c ? ' selected' : '') + '>' + esc(c.charAt(0).toUpperCase() + c.slice(1)) + '</option>').join('') + '</select></label><label class="fld"><span>Levels</span><input class="in" type="number" min="0" max="60" data-sc="lv" value="' + esc(st.lv) + '"></label><div class="fld"><span>Associated class</span><label class="check"><input type="checkbox" data-sc="assoc"' + (st.assoc ? ' checked' : '') + '> Adds its full level to CR</label></div></div>'
      : '<label class="check" style="margin-bottom:6px"><input type="checkbox" data-sc="bossOn"' + (st.bossOn ? ' checked' : '') + '> Use boss scaling</label><div class="grid4">' + [['hpX', 'HP ×'], ['atk', 'Attack +'], ['ac', 'AC +'], ['saves', 'Saves +'], ['dmgX', 'Damage ×'], ['dcs', 'Save DCs +'], ['legendary', 'Legendary resistance /day'], ['extraTurns', 'Extra turns per round']].map(([k, l]) => '<label class="fld"><span>' + esc(l) + '</span><input class="in" type="number" step="any" data-scb="' + k + '" value="' + esc(st.boss[k]) + '"></label>').join('') + '</div><div class="grid2"><label class="fld"><span>Phases (one per line)</span><textarea class="in" rows="3" data-scb="phases" placeholder="At 50% HP: summons two elementals">' + esc(st.boss.phases) + '</textarea></label><label class="fld"><span>CR to show (optional)</span><input class="in" data-scb="cr" value="' + esc(st.boss.cr) + '" placeholder="leave blank to keep"></label></div>';
    const cur = adv ? { hd: adv.hd, size: adv.size } : { hd: b.hd, size: b.size };
    m.querySelector('#scBody').innerHTML = '<div class="seg" style="margin-bottom:8px">' + MODES.map(([k, l]) => '<button type="button" class="' + (st.mode === k ? 'on' : '') + '" data-scm="' + k + '">' + esc(l) + '</button>').join('') + '</div>' + inputs +
      '<table class="t35 sc-prev"><thead><tr><th></th><th>' + esc(b.name) + ' (SRD)</th><th>Scaled</th></tr></thead><tbody>' +
      row('Hit Dice', b.hd + ' (' + b.die + ')', r.hd + (r.classes ? ' + ' + r.classes : '')) + row('Size', b.size, r.size) + row('CR', b.crText, A.crText(r.cr)) + row('HP (published → campaign)', b.hp, r.hp) + row('AC', b.ac, r.ac) + row('Initiative', sgn(b.init), sgn(r.init)) +
      row('Base attack / grapple', sgn(b.bab) + ' / ' + (b.grapple == null ? '—' : sgn(b.grapple)), sgn(r.bab) + ' / ' + (r.grapple == null ? '—' : sgn(r.grapple))) + row('Fort / Ref / Will', [b.fort, b.ref, b.will].map(sgn).join(' / '), [r.fort, r.ref, r.will].map(sgn).join(' / ')) +
      row('Attack', b.attack, r.attack) + row('Full attack', b.full, r.full) + row('Space/reach', b.space, r.space) + (r.ab ? row('Abilities', Object.entries(b.ab).map(([k, v]) => k.toUpperCase() + ' ' + (v == null ? '—' : v)).join(' '), Object.entries(r.ab).map(([k, v]) => k.toUpperCase() + ' ' + (v == null ? '—' : v)).join(' ')) : '') +
      '</tbody></table>' + ((r.notes || []).length ? '<ul class="hint sc-notes">' + r.notes.map((n) => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '') +
      (mo && s.combat && s.combat.inCombat ? '<p class="hint" style="color:#f0a040">This monster is in a running fight. Nothing changes until you press Apply; damage it has taken is kept as a share of its new HP.</p>' : '') +
      (adv && adv.edited ? '<p class="hint" style="color:#f0a040">You changed some of its numbers by hand on its Sheet. Applying replaces them with the scaled numbers.</p>' : '') +
      '<p class="hint">The SRD monster is never changed. ' + (mo ? 'Apply updates ' + esc(mo.name) + ' in this encounter only.' : 'Apply adds a new copy to the encounter.') + '</p>';
  };
  const m = UI.modal({ title: 'Scale ' + (mo ? mo.name : e.name), icon: 'upgrade', cls: 'wide', body: '<div id="scBody"></div>', footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="scGo">' + (mo ? 'Apply to this monster' : 'Add to encounter') + '</button>' });
  draw(m);
  m.addEventListener('click', (ev) => { const b2 = ev.target.closest('[data-scm]'); if (b2) { st.mode = b2.dataset.scm; draw(m); } });
  m.addEventListener('input', (ev) => { const el = ev.target; if (el.dataset.sc) { st[el.dataset.sc] = el.type === 'checkbox' ? el.checked : el.value; clearTimeout(MU._t); MU._t = setTimeout(() => { const f = document.activeElement && document.activeElement.dataset.sc; draw(m); if (f) { const n = m.querySelector('[data-sc="' + f + '"]'); if (n) { n.focus(); if (n.setSelectionRange && n.type !== 'number') n.setSelectionRange(n.value.length, n.value.length); } } }, 250); } if (el.dataset.scb) { st.boss[el.dataset.scb] = el.value; clearTimeout(MU._t); MU._t = setTimeout(() => { const f = el.dataset.scb; draw(m); const n = m.querySelector('[data-scb="' + f + '"]'); if (n) n.focus(); }, 400); } });
  m.addEventListener('change', (ev) => { const el = ev.target; if (el.dataset.sc && (el.tagName === 'SELECT' || el.type === 'checkbox')) { st[el.dataset.sc] = el.type === 'checkbox' ? el.checked : el.value; draw(m); } });
  m.querySelector('#scGo').onclick = () => {
    const r = result(), A = MA(), D2 = DM();
    const recipe = { hd: st.hd, tpl: st.tpl, cls: st.cls, lv: st.lv, assoc: st.assoc, bossOn: st.bossOn, boss: st.boss };
    if (mo) { Object.assign(mo, A.toEncounter(mo, r, b)); mo.adv.recipe = recipe; mo.adv.edited = false; UI.toast({ text: mo.name + ' scaled', sub: 'CR ' + mo.cr + ', ' + mo.max + ' HP', kind: 'gold' }); }
    else { const base = D2.fromSRD(e), n = A.toEncounter(Object.assign(base, { hp: 1, max: 1 }), r, b); n.hp = n.max; n.adv.recipe = recipe; const same = s.enc.filter((y) => y.srd === e.id).length; n.name = e.name + (same ? ' ' + (same + 1) : '') + ' (CR ' + n.cr + ')'; s.enc.push(n); UI.toast({ text: n.name + ' added to the encounter', kind: 'gold' }); }
    D2.save(); UI.closeModal(); window.App.render();
  };
};

/* the full sheet of an encounter monster */
MU.sheet = (id) => {
  const s = DM().state(), mo = s.enc.find((x) => x.id === id); if (!mo) return;
  const e = mo.srd ? window.SRD.get('monsters', mo.srd) : null, adv = mo.adv || {};
  mo.items = mo.items || []; mo.notes = mo.notes || '';
  const atkText = adv.attackText != null ? adv.attackText : (e && e.stats && e.stats.Attack) || '', fullText = adv.fullText != null ? adv.fullText : (e && e.stats && e.stats['Full Attack']) || '';
  const fld = (k, l, v, type) => '<label class="fld"><span>' + esc(l) + '</span><input class="in" data-ms="' + k + '"' + (type ? ' type="' + type + '"' : '') + ' value="' + esc(v == null ? '' : v) + '"></label>';
  const itemsHtml = () => (mo.items.length ? mo.items.map((it, i) => '<div class="ms-item"><input class="in sm" data-mi="' + i + '" data-k="name" value="' + esc(it.name) + '"><input class="in sm" data-mi="' + i + '" data-k="note" placeholder="notes (bonus, charges, who gets it)" value="' + esc(it.note || '') + '"><button type="button" class="mini-btn" data-mirm="' + i + '">×</button></div>').join('') : '<p class="hint">No items yet.</p>') + '<button type="button" class="btn sm" data-miadd>＋ Item</button>';
  const body = '<div class="grid4">' + fld('name', 'Name', mo.name) + fld('cr', 'CR', mo.cr) + fld('hp', 'HP', mo.hp, 'number') + fld('max', 'Max HP', mo.max, 'number') + '</div>' +
    '<div class="grid4">' + fld('ac', 'AC', mo.ac, 'number') + fld('init', 'Initiative', mo.init, 'number') + fld('fort', 'Fort', mo.fort, 'number') + fld('ref', 'Ref', mo.ref, 'number') + '</div><div class="grid4">' + fld('will', 'Will', mo.will, 'number') + fld('type', 'Type', mo.type) + '</div>' +
    '<label class="fld"><span>Attack</span><input class="in" data-ms="attackText" value="' + esc(atkText) + '"></label><label class="fld"><span>Full attack</span><input class="in" data-ms="fullText" value="' + esc(fullText) + '"></label>' +
    '<p class="hint">Write attacks like the SRD (“2 claws +13 melee (1d6+6) and bite +8 melee (1d8+3)”); the attack buttons follow.</p>' +
    '<div class="grid2"><label class="fld"><span>Special attacks</span><textarea class="in" rows="3" data-ms="sa">' + esc(mo.sa || '') + '</textarea></label><label class="fld"><span>Special qualities</span><textarea class="in" rows="3" data-ms="sq">' + esc(mo.sq || '') + '</textarea></label></div>' +
    '<div class="sec-title">Items</div><div id="msItems">' + itemsHtml() + '</div>' +
    '<label class="fld"><span>DM notes</span><textarea class="in" rows="3" data-ms="notes">' + esc(mo.notes) + '</textarea></label>' +
    (adv.hd || adv.template || adv.classes || adv.boss ? '<div class="sec-title">Scaling</div><p class="hint">' + esc([adv.hd ? adv.hd + ' HD' : '', adv.size, adv.template, adv.classes, adv.boss ? 'boss' + (adv.boss.legendary ? ', legendary resistance ' + adv.boss.legendary + '/day' : '') + (adv.boss.extraTurns ? ', ' + adv.boss.extraTurns + ' extra turn(s)' : '') : ''].filter(Boolean).join(' · ')) + '</p>' + (adv.boss && adv.boss.phases && adv.boss.phases.length ? '<ul class="hint">' + adv.boss.phases.map((p) => '<li>' + esc(p) + '</li>').join('') + '</ul>' : '') : '') +
    (e ? '<details><summary>SRD stat block (' + esc(e.name) + ')</summary><table class="t35">' + Object.entries(e.stats || {}).map(([k, v]) => '<tr><th>' + esc(k) + '</th><td>' + esc(v) + '</td></tr>').join('') + '</table></details>' : '');
  const m = UI.modal({ title: mo.name, icon: 'dragon-head', cls: 'wide', body, footer: '<button type="button" class="btn ghost" data-mscale>Scale…</button><span class="grow"></span><button type="button" class="btn primary" data-close>Done</button>' });
  const commit = () => { DM().save(); window.App.render(); };
  m.addEventListener('change', (ev) => {
    const el = ev.target, k = el.dataset.ms;
    if (k) {
      if (['max', 'ac', 'init', 'fort', 'ref', 'will', 'attackText', 'fullText', 'cr'].includes(k)) mo.adv = Object.assign(mo.adv || {}, { edited: true });
      if (['hp', 'max', 'ac', 'init', 'fort', 'ref', 'will'].includes(k)) mo[k] = Number(el.value) || 0;
      else if (k === 'attackText' || k === 'fullText') { mo.adv = Object.assign(mo.adv || {}, { [k]: el.value }); mo[k === 'attackText' ? 'attacks' : 'full'] = DM().parseAttacks(el.value); }
      else mo[k] = el.value;
      if (k === 'name') m.querySelector('header h3').textContent = el.value;
      commit();
    }
    if (el.dataset.mi != null) { const it = mo.items[+el.dataset.mi]; if (it) { it[el.dataset.k] = el.value; commit(); } }
  });
  m.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-miadd]')) { mo.items.push({ name: 'New item', note: '' }); m.querySelector('#msItems').innerHTML = itemsHtml(); commit(); }
    const rm = ev.target.closest('[data-mirm]'); if (rm) { mo.items.splice(+rm.dataset.mirm, 1); m.querySelector('#msItems').innerHTML = itemsHtml(); commit(); }
    if (ev.target.closest('[data-mscale]')) { UI.closeModal(); MU.scale({ id }); }
  });
};
})();
