/* Foundry's clock drives the sheet. When the DM moves time in Foundry (core clock, Simple Calendar, any calendar):
   - effects tick down and expire (outside combat; the combat tracker already handles rounds),
   - every dawn crossed refreshes "New Day (Dawn)" uses,
   - a jump of 8 hours or more offers the 8-hour rest,
   - the in-world date and time sit in the top bar.
   Skipped when the DM uses Pocket's own campaign calendar for this character (it already applies days). */
(() => {
  'use strict';
  const UI = window.UI, E = window.Engine;
  const W = (window.WorldTime35 = { label: '', worldTime: null });
  const App = () => window.App;
  const DAWN = 6 * 3600;

  const chip = () => {
    let el = document.getElementById('worldTimeChip');
    const dot = document.getElementById('saveDot');
    if (!el && dot && dot.parentElement) { el = document.createElement('span'); el.id = 'worldTimeChip'; el.className = 'wt-chip'; el.title = 'In-world time from Foundry'; dot.parentElement.insertBefore(el, dot); }
    if (el) { el.textContent = W.label ? '☀ ' + W.label : ''; el.hidden = !W.label; }
  };
  W.chip = chip;

  const label = (sec) => sec >= 86400 ? Math.round(sec / 86400 * 10) / 10 + ' day' + (sec >= 172800 ? 's' : '') : sec >= 3600 ? Math.round(sec / 3600 * 10) / 10 + ' hour' + (sec >= 7200 ? 's' : '') : sec >= 60 ? Math.round(sec / 60) + ' minute' + (sec >= 120 ? 's' : '') : Math.round(sec) + ' seconds';

  W.onTime = (m) => {
    const prev = W.worldTime;
    W.worldTime = Number(m.worldTime) || 0; W.label = String(m.label || ''); chip();
    window.SessionTable?.onTime(W.worldTime);
    try { if (window.UX35 && window.UX35.checkReminders) window.UX35.checkReminders(W.worldTime); } catch (e) { /* reminders are optional */ }
    const dt = Number(m.dt) || 0;
    const a = App(), ch = a && a.ch;
    if (prev == null || dt <= 0 || m.inCombat || !ch || ch.sample || ch.pgmSceneKey) return;
    // the DM's own Pocket calendar already applies days to enrolled characters
    if (window.Calendar32 && window.Calendar32.remote && window.Calendar32.remote.member) return;
    const rounds = Math.min(4800, Math.floor(dt / 6));
    const dawns = Math.max(0, Math.floor((W.worldTime - DAWN) / 86400) - Math.floor((W.worldTime - dt - DAWN) / 86400));
    if (!rounds && !dawns) return;
    const hasDawn = (ch.refreshes || []).some((r) => r.id === 'dawn');
    a.act('Time passed in Foundry: ' + label(dt), (ev) => {
      if (rounds) E.passTime(ch, rounds, ev);
      if (dawns && hasDawn) E.refresh(ch, 'dawn', ev);
    });
    const bits = [label(dt) + ' passed'];
    if (dawns && hasDawn) bits.push('a new day dawned: daily uses back');
    const rest = (ch.refreshes || []).find((r) => r.endTemp);
    UI.toast({ sticky: dt >= 8 * 3600 && !!rest, text: 'The DM moved time', sub: bits.join(' · ') + (W.label ? ' · now ' + W.label : ''), kind: 'gold', icon: 'sands-of-time',
      actions: dt >= 8 * 3600 && rest ? [{ label: 'Take the 8-hour rest', go: () => window.Grimoire && window.Grimoire.restPreview ? window.Grimoire.restPreview(rest.id) : null }] : undefined });
  };
  const after = UI.afterBoard;
  UI.afterBoard = (t) => { if (after) after(t); try { chip(); } catch (e) { /* no top bar yet */ } };
})();

/* "While you rested": after any rest, one card says what came back and what ended.
   Party rest: the DM presses one button, every linked player gets "The DM calls an 8-hour rest", one tap applies it. */
(() => {
  'use strict';
  const UI = window.UI, E = window.Engine;
  const App = () => window.App;
  const snap = (ch, V) => ({ pools: ch.pools.map((p) => ({ id: p.id, name: p.name, cur: Number(p.cur) || 0, max: V && V.pools[p.id] ? V.pools[p.id].max : Number(p.max) || 0 })), on: ch.features.filter((f) => f.on).map((f) => f.name), uses: ch.features.filter((f) => f.usesLeft != null).map((f) => [f.name, f.usesLeft]) });
  const orig = E.refresh;
  E.refresh = function (ch, rid, events) {
    const r = (ch.refreshes || []).find((x) => x.id === rid);
    const big = r && r.endTemp;
    let before = null; try { if (big) before = snap(ch, E.compute(ch)); } catch (e) { before = null; }
    const out = orig.apply(this, arguments);
    if (before) setTimeout(() => {
      try {
        const after = snap(ch, E.compute(ch)), lines = [];
        for (const p of after.pools) { const b = before.pools.find((x) => x.id === p.id); if (b && p.cur > b.cur) lines.push(p.name + ' ' + b.cur + ' → ' + p.cur + (p.max ? '/' + p.max : '')); }
        const back = after.uses.filter(([n, u]) => { const b = before.uses.find((x) => x[0] === n); return b && u > b[1]; }).map(([n]) => n);
        const ended = before.on.filter((n) => !after.on.includes(n));
        UI.toast({ sticky: true, text: 'While you rested', icon: 'campfire', kind: 'gold', sub: [lines.slice(0, 5).join(' · '), back.length ? 'uses back: ' + back.slice(0, 6).join(', ') + (back.length > 6 ? '…' : '') : '', ended.length ? 'ended: ' + ended.slice(0, 5).join(', ') : ''].filter(Boolean).join(' — ') || 'Nothing needed recovering.', actions: [{ label: 'OK', go: () => {} }] });
      } catch (e) { /* summary is a nicety */ }
    }, 200);
    return out;
  };
  // DM side: one button, everyone rests
  window.PartyRest35 = {
    call: async () => {
      const F = window.Foundry; if (!F || !F.connected || !F.status.isGM) return UI.toast({ text: 'Connect as the Foundry GM first', kind: 'warn' });
      if (!await UI.confirm('Call an 8-hour rest for the party?', 'Every linked player gets a card to apply it to their sheet. Advance Foundry’s clock separately if you track time there.', 'Call the rest')) return;
      const r = await F.sendGM({ rest: { kind: 'rest', hours: 8 } });
      UI.toast({ text: r && r.ok ? 'Rest called' : 'Rest not delivered', sub: r && r.ok ? 'Players see it in their app.' : (r && r.error) || 'Update the Link module in Foundry.', kind: r && r.ok ? 'gold' : 'warn', icon: 'campfire' });
    },
    receive: async (pl, from) => {
      const a = App(), ch = a.ch; if (!ch || ch.pgmSceneKey) return;
      const rest = (ch.refreshes || []).find((r) => (pl.rest.kind === 'dawn' ? r.id === 'dawn' : r.endTemp)); if (!rest) return;
      if (!await UI.confirm((from || 'The DM') + ' calls an ' + (pl.rest.hours || 8) + '-hour rest', 'Rest ' + ch.name + ' now? You’ll see what comes back.', 'Rest')) return;
      a.act(rest.name + ' (party rest)', (ev) => E.refresh(ch, rest.id, ev));
    },
  };
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-a="party-rest"]')) window.PartyRest35.call(); });
})();
