/* Hotbars: the main bar has pages, every form can bring its own bar that swaps in while the form is on,
   and extra bars (Bar 2, Bar 3, Items) live in movable boxes on the Battle board. */
(function () {
'use strict';
const E = window.Engine, UI = window.UI;
const esc = (s) => UI.esc(s), icon = (n) => UI.icon(n);
const HB = (window.HB = {});

HB.size = (ch) => { const th = ch.theme || {}; const slots = Math.max(6, Math.min(16, Number(th.slots) || 12)), rows = Math.max(1, Math.min(3, Number(th.rows) || 2)); return { slots, rows, total: slots * rows }; };
const fill = (arr, n) => { while (arr.length < n) arr.push(null); return arr; };
const isForm = (ch, f) => f.kind === 'form' || !!f.portrait || (f.group && /form|transform|shape/i.test(((ch.groups.find((g) => g.id === f.group) || {}).name || '')));
HB.isForm = isForm;

HB.activeForm = (ch) => {
  if ((ch.ui || {}).formSwap === false) return null;
  const forms = ch.features.filter((f) => f.on && isForm(ch, f) && Array.isArray(ch.formBars[f.id]));
  return forms.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0))[0] || null;
};
/* what the main bar is showing right now */
HB.main = (ch) => {
  const { total } = HB.size(ch);
  const form = HB.activeForm(ch);
  if (form && !(ch.ui || {}).formBarOff) return { slots: fill(ch.formBars[form.id], total), form, page: 0, pages: 1 + ch.hotbarPages.length, label: form.name };
  const pages = 1 + ch.hotbarPages.length;
  const page = Math.max(0, Math.min(pages - 1, Number((ch.ui || {}).hbPage) || 0));
  const slots = page === 0 ? fill(ch.hotbar, total) : fill(ch.hotbarPages[page - 1], total);
  return { slots, form: null, page, pages, label: pages > 1 ? 'Page ' + (page + 1) : '' };
};
HB.setPage = (ch, p) => { const pages = 1 + ch.hotbarPages.length; ch.ui.hbPage = ((p % pages) + pages) % pages; ch.ui.formBarOff = true; };
HB.addPage = (ch) => { ch.hotbarPages.push([]); ch.ui.hbPage = ch.hotbarPages.length; ch.ui.formBarOff = true; };
HB.removePage = (ch) => { const p = Number(ch.ui.hbPage) || 0; if (p === 0) return false; ch.hotbarPages.splice(p - 1, 1); ch.ui.hbPage = p - 1; return true; };

/* every bar by id: 'main', a form bar 'form:<featId>', or an extra bar */
HB.slotsOf = (ch, bar) => {
  if (!bar || bar === 'main') return HB.main(ch).slots;
  if (bar.startsWith('form:')) return fill(ch.formBars[bar.slice(5)] || (ch.formBars[bar.slice(5)] = []), HB.size(ch).total);
  const b = ch.bars.find((x) => x.id === bar); if (!b) return null;
  b.slots = fill(b.slots || [], b.size || 8);
  return b.slots;
};
HB.barOfMain = (ch) => { const m = HB.main(ch); return m.form ? 'form:' + m.form.id : 'main'; };

/* build a form's own bar the first time it's switched on: its own techniques first, then attacks */
HB.ensureFormBar = (ch, f) => {
  if (!f || !isForm(ch, f) || (ch.ui || {}).formSwap === false || Array.isArray(ch.formBars[f.id])) return false;
  const { total } = HB.size(ch);
  const key = E.tagSlug(f.name);
  const mine = ch.features.filter((x) => x.id !== f.id && x.mode !== 'passive' && x.kind !== 'condition' && ((x.requires || []).includes(f.id) || (x.tags || []).includes(key) || E.tagSlug(x.cat) === key || E.tagSlug(x.name).includes(key)));
  const slots = [{ k: 'f', id: f.id }];
  for (const a of ch.attacks) slots.push({ k: 'a', id: a.id });
  for (const x of mine) slots.push({ k: 'f', id: x.id });
  if (mine.length < 2) {
    // nothing specific to this form: start from a copy of the main bar so nothing goes missing
    for (const s of fill(ch.hotbar, total)) if (s && !slots.some((y) => y.k === s.k && y.id === s.id)) slots.push(s);
  }
  ch.formBars[f.id] = fill(slots.slice(0, total), total);
  ch.ui.formBarOff = false;
  return true;
};

HB.fillFromTag = (ch, bar, tag) => {
  const slots = HB.slotsOf(ch, bar); if (!slots) return 0;
  const t = E.tagSlug(tag);
  const have = new Set(slots.filter(Boolean).map((s) => s.k + ':' + s.id));
  let n = 0;
  const cands = ch.features.filter((f) => f.mode !== 'passive' && E.featTags(ch, f).includes(t)).map((f) => ({ k: 'f', id: f.id }))
    .concat(ch.attacks.filter((a) => (a.tags || []).map(E.tagSlug).includes(t)).map((a) => ({ k: 'a', id: a.id })));
  for (const c of cands) {
    if (have.has(c.k + ':' + c.id)) continue;
    const i = slots.findIndex((s) => !s); if (i < 0) break;
    slots[i] = c; have.add(c.k + ':' + c.id); n++;
  }
  return n;
};

HB.addBar = (ch, kind) => {
  if (kind === 'items') { if (ch.bars.some((b) => b.id === 'items')) return null; const b = { id: 'items', name: 'Items', size: 8, auto: true, slots: [] }; ch.bars.push(b); return b; }
  let n = 2; while (ch.bars.some((b) => b.id === 'bar' + n)) n++;
  const b = { id: 'bar' + n, name: 'Bar ' + n, size: 8, vertical: false, slots: [] };
  ch.bars.push(b); return b;
};

/* consumables for the item bar: item abilities you use, anything tagged potion/consumable/scroll/wand */
HB.itemsFor = (ch) => ch.features.filter((f) => f.mode !== 'passive' && (f.kind === 'item' || E.featTags(ch, f).some((t) => ['consumable', 'potion', 'scroll', 'wand', 'item', 'charges'].includes(t))));

HB.barHtml = (ch, V, bar) => {
  const b = ch.bars.find((x) => x.id === bar); if (!b) return '';
  let slots;
  if (b.auto) {
    const items = HB.itemsFor(ch);
    slots = fill((b.slots || []).slice(), Math.max(b.size || 8, 0));
    const have = new Set(slots.filter(Boolean).map((s) => s.id));
    for (const f of items) { if (have.has(f.id)) continue; const i = slots.findIndex((s) => !s); if (i < 0) break; slots[i] = { k: 'f', id: f.id, auto: true }; }
  } else slots = HB.slotsOf(ch, bar);
  return '<div class="hotbar xbar' + (b.vertical ? ' vertical' : '') + '" style="--slots:' + (b.vertical ? 1 : Math.min(16, b.size || 8)) + '" data-bar="' + esc(b.id) + '">' + slots.map((s, i) => UI.slotHtml(ch, V, s, i, 0, b.id)).join('') + '</div>' +
    (b.auto && !HB.itemsFor(ch).length ? '<p class="empty" style="padding:6px 0 0">Item abilities and anything tagged potion, scroll or wand show up here.</p>' : '');
};
})();
