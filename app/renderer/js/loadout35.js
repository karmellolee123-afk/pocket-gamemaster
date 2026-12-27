/* Hotbar loadouts: name your hotbar pages ("Combat", "Exploring", "Talking"), switch from a list,
   make a new one from a template, pin slots that stay on every page, and switch automatically when a
   fight starts or ends. Builds on the existing pages (ch.hotbar + ch.hotbarPages); nothing moves. */
(function () {
'use strict';
const L = (window.Loadout35 = {});
const App = () => window.App, UI = window.UI, E = window.Engine, esc = UI.esc;
const HB = () => window.HB;

L.pages = (ch) => 1 + (ch.hotbarPages || []).length;
L.name = (ch, i) => { const n = (ch.hotbarNames || [])[i]; return n && String(n).trim() ? String(n) : (i === 0 ? 'Main' : 'Page ' + (i + 1)); };
L.slotsAt = (ch, i) => (i === 0 ? ch.hotbar : ch.hotbarPages[i - 1]);
L.cur = (ch) => Math.max(0, Math.min(L.pages(ch) - 1, Number((ch.ui || {}).hbPage) || 0));

/* shared slots: the same thing in the same spot on every page */
L.isShared = (ch, idx) => (ch.hotbarShared || []).includes(idx);
L.sync = (ch, from) => {
  const sh = ch.hotbarShared || []; if (!sh.length) return false;
  const src = L.slotsAt(ch, from == null ? L.cur(ch) : from); if (!src) return false;
  let changed = false;
  for (let p = 0; p < L.pages(ch); p++) {
    const arr = L.slotsAt(ch, p); if (!arr || arr === src) continue;
    for (const i of sh) { const v = src[i] || null; while (arr.length <= i) arr.push(null); const was = arr[i]; if (JSON.stringify(was || null) !== JSON.stringify(v)) { arr[i] = v ? Object.assign({}, v) : null; changed = true; } }
  }
  return changed;
};
L.toggleShared = (ch, idx) => {
  const sh = new Set(ch.hotbarShared || []); if (sh.has(idx)) sh.delete(idx); else sh.add(idx);
  ch.hotbarShared = [...sh].sort((a, b) => a - b); L.sync(ch);
};

/* templates for a new page */
const isAct = (f) => f.mode !== 'passive' && f.kind !== 'condition' && !(f.origin && /condition|tactic/.test(f.origin.type || ''));
L.template = (ch, kind, total) => {
  const out = [];
  const push = (s) => { if (out.length < total && !out.some((x) => x.k === s.k && x.id === s.id)) out.push(s); };
  if (kind === 'copy') return (L.slotsAt(ch, L.cur(ch)) || []).slice(0, total).map((s) => (s ? Object.assign({}, s) : null));
  if (kind === 'combat') {
    for (const a of ch.attacks) push({ k: 'a', id: a.id });
    for (const f of ch.features.filter(isAct)) if (/^(std|standard|full|swift|imm|immediate|move)$/i.test(f.action || '') || f.mode === 'toggle') push({ k: 'f', id: f.id });
  }
  if (kind === 'calm') {
    for (const f of ch.features.filter(isAct)) if (!f.action || /^(none|free|long|minute|hour)$/i.test(f.action) || (f.origin && f.origin.itemUse)) push({ k: 'f', id: f.id });
    for (const f of ch.features.filter(isAct)) if (/heal|cure|wholeness|rest|detect|light|mending|scout|track/i.test(f.name || '')) push({ k: 'f', id: f.id });
  }
  return out;
};
L.newPage = (ch, kind, name) => {
  const total = HB().size(ch).total;
  const slots = kind === 'empty' ? [] : L.template(ch, kind, total);
  ch.hotbarPages.push(slots);
  const i = ch.hotbarPages.length; ch.hotbarNames = ch.hotbarNames || []; ch.hotbarNames[i] = name || '';
  ch.ui.hbPage = i; ch.ui.formBarOff = true;
  // shared slots land on the new page too
  const sh = ch.hotbarShared || []; if (sh.length) L.sync(ch, 0);
  return i;
};
L.remove = (ch, i) => {
  if (i <= 0 || i >= L.pages(ch)) return false;
  ch.hotbarPages.splice(i - 1, 1); if (ch.hotbarNames) ch.hotbarNames.splice(i, 1);
  const au = ch.hotbarAuto || {}; for (const k of Object.keys(au)) { if (au[k] === i) delete au[k]; else if (au[k] > i) au[k]--; }
  ch.ui.hbPage = Math.max(0, i - 1); return true;
};

L.menu = (anchor) => {
  const a = App(), ch = a.ch; if (!ch) return;
  const cur = L.cur(ch), n = L.pages(ch), au = ch.hotbarAuto || {};
  const items = [];
  for (let i = 0; i < n; i++) items.push({ label: (i === cur ? '● ' : '') + L.name(ch, i), icon: 'stack', note: (au.fight === i ? 'fights' : '') + (au.calm === i ? (au.fight === i ? ' + ' : '') + 'after fights' : '') + (i < 9 ? '' : ''), go: () => a.edit((c) => { L.sync(c); HB().setPage(c, i); }, { undo: false }) });
  items.push({ label: 'Rename “' + L.name(ch, cur) + '”', icon: 'quill', go: async () => { const v = await UI.prompt('Name this hotbar page', 'Like Combat, Exploring, Talking, Bear form…', L.name(ch, cur)); if (v == null) return; a.edit((c) => { c.hotbarNames = c.hotbarNames || []; c.hotbarNames[cur] = String(v).trim().slice(0, 20); }); } });
  items.push({ label: 'New page: Combat', icon: 'crossed-swords', note: 'attacks + actions you use in a fight', go: () => a.edit((c) => L.newPage(c, 'combat', 'Combat')) });
  items.push({ label: 'New page: Out of a fight', icon: 'compass', note: 'utility, healing, items', go: () => a.edit((c) => L.newPage(c, 'calm', 'Exploring')) });
  items.push({ label: 'New page: copy of this one', icon: 'files', go: () => a.edit((c) => L.newPage(c, 'copy', L.name(c, cur) + ' 2')) });
  items.push({ label: 'New empty page', icon: 'plus', go: () => a.edit((c) => L.newPage(c, 'empty', '')) });
  items.push({ label: (au.fight === cur ? '✓ ' : '') + 'Switch here when a fight starts', icon: 'swords-emblem', go: () => a.edit((c) => { c.hotbarAuto = Object.assign({}, c.hotbarAuto); if (c.hotbarAuto.fight === cur) delete c.hotbarAuto.fight; else c.hotbarAuto.fight = cur; }) });
  items.push({ label: (au.calm === cur ? '✓ ' : '') + 'Switch here when a fight ends', icon: 'campfire', go: () => a.edit((c) => { c.hotbarAuto = Object.assign({}, c.hotbarAuto); if (c.hotbarAuto.calm === cur) delete c.hotbarAuto.calm; else c.hotbarAuto.calm = cur; }) });
  if (cur > 0) items.push({ label: 'Delete “' + L.name(ch, cur) + '”', icon: 'trash-can', go: async () => { if (await UI.confirm('Delete the ' + L.name(ch, cur) + ' page?', 'Its slots go; the abilities themselves stay.', 'Delete')) a.edit((c) => L.remove(c, cur)); } });
  UI.menuPop('Hotbar pages', items, anchor);
};

/* the page counter becomes the page's name, and opens the list */
L.decorate = () => {
  const a = App(), ch = a && a.ch, dock = document.getElementById('dock'); if (!ch || !dock) return;
  const n = dock.querySelector('.hb-side .hb-n'); const m = HB() && HB().main(ch);
  if (n && m && !m.form) {
    const cur = L.cur(ch), txt = L.name(ch, cur), want = txt + (L.pages(ch) > 1 ? ' ' + (cur + 1) + '/' + L.pages(ch) : '');
    if (n.dataset.lo !== want) { n.dataset.lo = want; n.innerHTML = '<b>' + esc(txt) + '</b>' + (L.pages(ch) > 1 ? '<small>' + (cur + 1) + '/' + L.pages(ch) + '</small>' : ''); }
    n.classList.add('lo-n'); n.setAttribute('role', 'button'); n.tabIndex = 0; n.title = 'Hotbar pages: switch, rename, add (' + txt + ')'; n.dataset.lo35 = '1';
    // one page: dock2 hides the counter with the arrows; keep the name button visible so pages can be added
    n.style.display = '';
  }
  const sh = new Set(ch.hotbarShared || []);
  if (m && !m.form) dock.querySelectorAll('.hotbar .slot').forEach((el, i) => { el.classList.toggle('lo-sh', sh.has(i)); });
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-lo35]'); if (b) { e.preventDefault(); e.stopPropagation(); L.menu(b); } }, true);
document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-lo35]')) { e.preventDefault(); L.menu(e.target); } });

/* slot menu: "On every page" */
const hookSlot = () => {
  if (!UI.slotMenu || UI.__loSlot) return;
  const old = UI.slotMenu;
  UI.slotMenu = function (i, anchor, bar) {
    const a = App(), ch = a && a.ch, m = ch && HB().main(ch);
    if (ch && (!bar || bar === 'main') && m && !m.form && UI.menuPop) {
      const mp = UI.menuPop;
      UI.menuPop = function (title, items, anc) {
        UI.menuPop = mp;
        const on = L.isShared(ch, Number(i));
        items = (items || []).concat([{ label: (on ? '✓ ' : '') + 'On every page', icon: 'pin', note: on ? 'click to keep it on this page only' : 'same slot on all your hotbar pages', go: () => a.edit((c) => L.toggleShared(c, Number(i))) }]);
        return mp.call(this, title, items, anc);
      };
      try { return old.apply(this, arguments); } finally { UI.menuPop = mp; }
    }
    return old.apply(this, arguments);
  };
  UI.slotMenu.__lo = true; UI.__loSlot = true;
};

/* keep shared slots in step, and switch pages when a fight starts or ends */
let wasFight = null;
const tick = () => {
  const a = App(), ch = a && a.ch; if (!ch || !HB()) return;
  const F = window.Foundry, fight = !!((ch.combat && ch.combat.inCombat) || (F && F.connected && F.combat && F.combat.active));
  if (wasFight !== null && fight !== wasFight) {
    const to = (ch.hotbarAuto || {})[fight ? 'fight' : 'calm'];
    if (to != null && to < L.pages(ch) && to !== L.cur(ch)) { setTimeout(() => { a.edit((c) => { L.sync(c); HB().setPage(c, to); }, { undo: false }); UI.toast({ text: 'Hotbar: ' + L.name(ch, to), sub: fight ? 'A fight started.' : 'The fight is over.', kind: 'fade', icon: 'stack' }); }, 0); }
  }
  wasFight = fight;
  if (L.sync(ch)) { ch.touched = true; }
};
const wrap = () => {
  hookSlot();
  if (HB() && HB().removePage && !HB().__loRm) { HB().__loRm = true; const rp = HB().removePage; HB().removePage = function (ch) { const p = Number((ch.ui || {}).hbPage) || 0; const ok = rp.apply(this, arguments); if (ok && ch.hotbarNames) ch.hotbarNames.splice(p, 1); return ok; }; HB().removePage.__lo = true; }
  if (HB() && HB().setPage && !HB().__loSp) { HB().__loSp = true; const sp = HB().setPage; HB().setPage = function (ch, p) { try { L.sync(ch); } catch (e) { /* */ } return sp.apply(this, arguments); }; HB().setPage.__lo = true; }
  if (UI.render && !UI.__loRender) { UI.__loRender = true; const old = UI.render; UI.render = function () { try { tick(); } catch (e) { /* */ } const r = old.apply(this, arguments); try { L.decorate(); } catch (e) { console.warn('loadout', e); } return r; }; UI.render.__lo = true; }
};
wrap(); setTimeout(wrap, 0); setTimeout(wrap, 500);
})();
