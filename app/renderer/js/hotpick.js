/* Hotbar picker: click an empty slot (or its +) to choose anything you can use,
   sorted into tabs like Baldur's Gate: attacks, items, spells, spell-like (Sp),
   supernatural (Su), extraordinary (Ex), and other abilities. */
(() => {
  const UI = window.UI, App = () => window.App;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TABS = [['all', 'All', 'stack'], ['atk', 'Attacks', 'broadsword'], ['item', 'Items', 'swap-bag'], ['spell', 'Spells', 'spell-book'], ['sp', 'Spell-like (Sp)', 'magic-swirl'], ['su', 'Supernatural (Su)', 'sunbeams'], ['ex', 'Extraordinary (Ex)', 'muscle-up'], ['other', 'Feats & other', 'upgrade']];
  // SRD text marks powers like "Wholeness of Body (Su)"; build a name → type map once
  let typeMap = null;
  const srdTypes = () => {
    if (typeMap) return typeMap;
    typeMap = {};
    const src = window.__SRD || {};
    const txt = ['classes', 'races', 'monsters'].map((k) => { try { return JSON.stringify(src[k] || ''); } catch (e) { return ''; } }).join(' ') + ' ' + (window.NativeClasses35 ? (() => { try { return JSON.stringify(window.NativeClasses35); } catch (e) { return ''; } })() : '');
    const re = /([A-Z][A-Za-z'’\- ]{2,40}?) \((Su|Ex|Sp)\)/g; let m;
    while ((m = re.exec(txt))) { const k = m[1].trim().toLowerCase(); if (!typeMap[k]) typeMap[k] = m[2].toLowerCase(); }
    return typeMap;
  };
  const kindOf = (f) => {
    const o = f.origin || {}, txt = (f.name || '') + ' ' + (f.desc || '') + ' ' + (f.desc2 || '');
    if (String(f.id).startsWith('sys_use_') || f.kind === 'item' || o.type === 'item') return 'item';
    if (o.sla || o.type === 'sla' || /\(Sp\)/.test(f.name || '')) return 'sp';
    if (f.kind === 'spell' || o.type === 'spell') return 'spell';
    if (/\(Su\)/.test(txt)) return 'su';
    if (/\(Ex\)/.test(txt)) return 'ex';
    if (/\(Sp\)/.test(txt)) return 'sp';
    const t = srdTypes()[String(f.name || '').replace(/\s*\(.*\)\s*$/, '').trim().toLowerCase()];
    if (t) return t;
    return 'other';
  };
  const onBarSet = (c) => new Set([].concat(c.hotbar || [], ...(c.hotbarPages || []), ...(c.bars || []).map((b) => b.slots || [])).filter(Boolean).map((s) => s.k + ':' + s.id));
  const entries = (c) => {
    const on = onBarSet(c);
    return c.attacks.map((a) => ({ k: 'a', id: a.id, name: a.name, icon: a.icon || 'broadsword', cat: 'atk', on: on.has('a:' + a.id) }))
      .concat(c.features.filter((f) => f.mode !== 'passive' && f.kind !== 'condition' && !(f.origin && f.origin.type === 'condition'))
        .map((f) => ({ k: 'f', id: f.id, name: f.name, icon: f.icon || 'upgrade', cat: kindOf(f), on: on.has('f:' + f.id), color: f.color })))
      .sort((a, b) => a.name.localeCompare(b.name));
  };
  let tab = 'all';
  const HP = {
    kindOf,
    open(bar, i) {
      const c = App().ch; if (!c) return;
      bar = bar || 'main';
      let q = '';
      const m = UI.modal({ title: 'Put on the hotbar', icon: 'stack', cls: 'wide hp-pick', body: '<div class="hp-tabs" role="tablist"></div><input class="in hp-q" type="search" placeholder="Search…" aria-label="Search"><div class="hp-grid"></div><p class="hp-tip">Items show up here once they can be used (charges or a “use” on the item). Things already on your hotbar are dimmed: you can still add them to this slot.</p>' });
      const root = m;
      const draw = () => {
        const all = entries(App().ch);
        const counts = {}; for (const e of all) counts[e.cat] = (counts[e.cat] || 0) + 1;
        root.querySelector('.hp-tabs').innerHTML = TABS.filter(([k]) => k === 'all' || counts[k]).map(([k, n, ic]) => '<button type="button" role="tab" class="hp-tab' + (k === tab ? ' on' : '') + '" data-hp-tab="' + k + '">' + UI.icon(ic) + '<span>' + esc(n) + '</span><b>' + (k === 'all' ? all.length : counts[k]) + '</b></button>').join('');
        const list = all.filter((e) => (tab === 'all' || e.cat === tab) && (!q || e.name.toLowerCase().includes(q)));
        root.querySelector('.hp-grid').innerHTML = list.length ? list.map((e) => '<button type="button" class="hp-cell' + (e.on ? ' is-on' : '') + '" data-hp-k="' + e.k + '" data-hp-id="' + esc(e.id) + '" title="' + esc(e.name) + '"' + (e.color ? ' style="--hpc:' + esc(e.color) + '"' : '') + '>' + UI.icon(e.icon) + '<span>' + esc(e.name) + '</span></button>').join('') : '<p class="hp-none">Nothing here yet.</p>';
      };
      if (!TABS.some(([k]) => k === tab)) tab = 'all';
      draw();
      root.querySelector('.hp-q').addEventListener('input', (ev) => { q = ev.target.value.trim().toLowerCase(); draw(); });
      root.addEventListener('click', (ev) => {
        const t = ev.target.closest('[data-hp-tab]'); if (t) { tab = t.dataset.hpTab; draw(); return; }
        const b = ev.target.closest('[data-hp-id]'); if (!b) return;
        const k = b.dataset.hpK, id = b.dataset.hpId;
        App().edit((cc) => { const slots = bar === 'main' ? window.HB.main(cc).slots : window.HB.slotsOf(cc, bar); while (slots.length <= i) slots.push(null); slots[i] = { k, id }; });
        UI.closeModal();
        UI.toast({ text: 'Added to your hotbar', kind: 'gold' });
      });
      setTimeout(() => { const s = root.querySelector('.hp-q'); s && s.focus(); }, 30);
    },
  };
  window.HotPick = HP;
})();
