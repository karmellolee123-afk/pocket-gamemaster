/* Zoom the whole app like a web page: Ctrl + / Ctrl − / Ctrl 0, or Ctrl + mouse wheel.
   Remembered between sessions; also in Settings → Appearance. */
(function () {
  'use strict';
  const A = window.App, UI = window.UI;
  const STEPS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
  const cur = () => Number(A.settings.zoom) || 1;
  const apply = (f) => { try { window.PG.zoom.set(f); } catch (e) { /* no zoom here */ } };
  let tip = 0;
  const set = (f, quiet) => {
    f = Math.min(2, Math.max(0.5, Math.round(f * 100) / 100));
    A.settings.zoom = f; apply(f);
    try { window.PG.settings.set({ zoom: f }); } catch (e) { /* preview */ }
    if (!quiet) { clearTimeout(tip); tip = setTimeout(() => UI.toast({ text: 'Zoom ' + Math.round(f * 100) + '%', sub: 'Ctrl 0 resets it.', kind: 'fade' }), 120); }
    const z = document.getElementById('setZoomVal'); if (z) z.textContent = Math.round(f * 100) + '%';
  };
  const step = (dir) => { const c = cur(); const next = dir > 0 ? STEPS.find((s) => s > c + 0.001) : [...STEPS].reverse().find((s) => s < c - 0.001); if (next) set(next); };
  window.Zoom = { set, step, cur, reset: () => set(1) };
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    if (e.key === '=' || e.key === '+') { e.preventDefault(); step(1); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); step(-1); }
    else if (e.key === '0') { e.preventDefault(); set(1); }
  }, true);
  window.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); step(e.deltaY < 0 ? 1 : -1); }, { passive: false });
  if (cur() !== 1) apply(cur());
  // settings load a moment after start-up
  setTimeout(() => { if (cur() !== 1) apply(cur()); }, 1500);
})();
