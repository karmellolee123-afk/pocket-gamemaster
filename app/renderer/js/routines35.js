/* Buff routines (like Pathfinder WotR's BubbleBuffs): save named lists of buffs and turn them all on in one click.
   "Morning buffs", "Door kick", "Boss fight". Running a routine skips what is already active, uses the same
   costs as clicking each one (slots, uses, pools), and reports what it did and what it couldn't (out of uses).
   Lives on the Abilities page ("Buff routines") and in the command bar ("buff boss fight"). */
(() => {
  'use strict';
  const UI = window.UI, E = window.Engine;
  const R = (window.Routines35 = {});
  const App = () => window.App;
  const esc = (s) => UI.esc(s);
  const list = (ch) => (Array.isArray(ch.buffRoutines) ? ch.buffRoutines : (ch.buffRoutines = []));
  const candidates = (ch) => ch.features.filter((f) => f.kind !== 'condition' && (f.mode === 'toggle' || f.mode === 'use' || f.kind === 'spell'));

  R.run = async (rid) => {
    const a = App(), ch = a.ch, r = list(ch).find((x) => x.id === rid); if (!r) return;
    const done = [], skipped = [], failed = [];
    for (const fid of r.items) {
      const f = ch.features.find((x) => x.id === fid);
      if (!f) { failed.push('(removed ability)'); continue; }
      if (f.on) { skipped.push(f.name); continue; }
      const fv = a.V && a.V.feats && a.V.feats[fid];
      if (fv && fv.ok === false) { failed.push(f.name + (fv.why ? ' (' + fv.why + ')' : '')); continue; }
      const before = JSON.stringify({ on: f.on, u: f.usesLeft });
      try { a.useFeature(fid, null, { act: f.action, n: f.param ? (f.param.def != null ? f.param.def : f.param.min || 1) : undefined, routine: true }); } catch (e) { failed.push(f.name); continue; }
      await new Promise((res) => setTimeout(res, 60));
      const g = a.ch.features.find((x) => x.id === fid);
      if (g && JSON.stringify({ on: g.on, u: g.usesLeft }) !== before) done.push(f.name); else failed.push(f.name);
    }
    UI.toast({ text: r.name + ': ' + done.length + ' on', sub: [done.length ? 'Used ' + done.join(', ') : '', skipped.length ? 'already on: ' + skipped.join(', ') : '', failed.length ? 'couldn’t: ' + failed.join(', ') : ''].filter(Boolean).join(' · '), kind: failed.length ? 'warn' : 'gold', icon: 'magic-swirl' });
  };

  const editor = (r) => {
    const a = App(), ch = a.ch, cands = candidates(ch), sel = new Set(r ? r.items : []);
    const body = '<label class="fld">Name<input class="in" id="rtName" value="' + esc(r ? r.name : '') + '" placeholder="Boss fight"></label>' +
      '<p class="hint">Tick what this routine turns on. Order is the order they’re used.</p><div class="rt-list">' +
      cands.map((f) => '<label class="rt-row"><input type="checkbox" data-rt="' + esc(f.id) + '"' + (sel.has(f.id) ? ' checked' : '') + '> <span>' + esc(f.name) + '</span><small>' + esc(f.kind === 'spell' ? 'spell' : f.mode) + '</small></label>').join('') + '</div>';
    UI.modal({ title: r ? 'Edit routine' : 'New buff routine', icon: 'magic-swirl', body, footer: '<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="rtSave">Save</button>', onMount: (m) => {
      m.querySelector('#rtSave').onclick = () => {
        const name = m.querySelector('#rtName').value.trim() || 'Routine';
        const items = [...m.querySelectorAll('[data-rt]:checked')].map((x) => x.dataset.rt);
        if (!items.length) return UI.toast({ text: 'Pick at least one', kind: 'warn' });
        a.edit((c) => { const L = list(c); if (r) Object.assign(L.find((x) => x.id === r.id), { name, items }); else L.push({ id: E.uid('rt'), name, items }); });
        UI.closeModal(); R.open();
      };
    } });
  };

  R.open = () => {
    const a = App(), ch = a.ch; if (!ch) return;
    const L = list(ch);
    const body = (L.length ? L.map((r) => '<div class="rt-item"><b>' + esc(r.name) + '</b><small>' + r.items.map((id) => { const f = ch.features.find((x) => x.id === id); return f ? esc(f.name) : '?'; }).join(', ') + '</small><span class="rt-acts"><button class="btn sm primary" data-rt-run="' + esc(r.id) + '">Run</button><button class="mini-btn" data-rt-edit="' + esc(r.id) + '">Edit</button><button class="mini-btn" data-rt-del="' + esc(r.id) + '">Delete</button></span></div>').join('')
      : '<p class="empty">No routines yet. Make one for the buffs you always cast before a fight.</p>');
    UI.modal({ title: 'Buff routines', icon: 'magic-swirl', body, footer: '<button class="btn" id="rtNew">+ New routine</button><span class="grow"></span><button class="btn primary" data-close>Done</button>', onMount: (m) => {
      m.querySelector('#rtNew').onclick = () => { UI.closeModal(); editor(null); };
      m.addEventListener('click', async (e) => {
        const run = e.target.closest('[data-rt-run]'), ed = e.target.closest('[data-rt-edit]'), del = e.target.closest('[data-rt-del]');
        if (run) { UI.closeModal(); R.run(run.dataset.rtRun); }
        if (ed) { UI.closeModal(); editor(L.find((x) => x.id === ed.dataset.rtEdit)); }
        if (del && await UI.confirm('Delete this routine?', 'The abilities themselves stay.', 'Delete', true)) { a.edit((c) => { c.buffRoutines = list(c).filter((x) => x.id !== del.dataset.rtDel); }); UI.closeModal(); R.open(); }
      });
    } });
  };
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-a="buff-routines"]')) R.open(); });
})();

/* Equipment loadouts: save what you're wearing and wielding as a named set ("Two-handed", "Sword and board",
   "Bow"), switch with one click. Missing items are reported, nothing is created. */
(() => {
  'use strict';
  const UI = window.UI, E = window.Engine;
  const L = (window.Loadouts35 = {});
  const App = () => window.App;
  const esc = (s) => UI.esc(s);
  const sets = (ch) => (Array.isArray(ch.d35.loadouts) ? ch.d35.loadouts : (ch.d35.loadouts = []));
  L.save = async () => {
    const a = App(), ch = a.ch; if (!ch || !ch.d35) return;
    const name = await UI.prompt('Name this loadout', 'Saves everything you have equipped right now.', ''); if (!name) return;
    const B = window.Body35, items = window.D35.equipped(ch.d35).map((it) => ({ id: it.id, slot: B ? B.slotOf(it) : '' }));
    a.edit((c) => { const S = sets(c); const old = S.find((x) => x.name.toLowerCase() === name.trim().toLowerCase()); if (old) old.items = items; else S.push({ id: E.uid('lo'), name: name.trim(), items }); });
    UI.toast({ text: 'Saved loadout “' + name.trim() + '”', sub: items.length + ' items', kind: 'gold', icon: 'checked-shield' });
  };
  L.apply = (lid) => {
    const a = App(), ch = a.ch, lo = sets(ch).find((x) => x.id === lid); if (!lo) return;
    const B = window.Body35, missing = [];
    const keepIds = new Set(lo.items.map((x) => x.id));
    a.act('Switched to ' + lo.name, () => {
      const items = ch.d35.gear.items;
      for (const it of items) if (it.equipped && !keepIds.has(it.id)) { it.equipped = false; it.in = null; }
      for (const x of lo.items) { const it = items.find((y) => y.id === x.id); if (!it || it.dropped || it.stored) { missing.push(it ? it.name : 'an item you no longer have'); continue; } it.equipped = true; it.board = false; }
    });
    UI.toast({ text: 'Loadout: ' + lo.name, sub: missing.length ? 'Missing: ' + missing.join(', ') : 'Swapping gear takes actions in a fight (draw, don, sheathe).', kind: missing.length ? 'warn' : 'gold', icon: 'checked-shield' });
  };
  L.menu = (anchor) => {
    const a = App(), ch = a.ch; if (!ch || !ch.d35) return;
    const S = sets(ch);
    UI.menuPop('Loadouts', S.map((lo) => ({ label: lo.name, note: lo.items.length + ' items', icon: 'checked-shield', go: () => L.apply(lo.id) }))
      .concat([{ label: 'Save what I’m wearing…', icon: 'plus', go: L.save }], S.length ? [{ label: 'Delete a loadout…', icon: 'cancel', go: () => UI.menuPop('Delete which?', S.map((lo) => ({ label: lo.name, go: () => a.edit((c) => { c.d35.loadouts = sets(c).filter((x) => x.id !== lo.id); }) })), anchor) }] : []), anchor);
  };
  L.button = () => '<button type="button" class="btn sm" data-a="loadouts">' + 'Loadouts ▾</button>';
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-a="loadouts"]'); if (b) L.menu(b); });
})();
