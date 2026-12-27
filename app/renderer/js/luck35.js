/* luck35.js — "Tonight's rolls" (Journal). Every d20 you roll this session: nat 20s, nat 1s, average,
   best and worst moments, and a little bar of how the dice treated you. A new session starts on its own after
   8 hours without a roll, or with "Start a new session". Kept on the character (last 400 d20s). */
(() => {
  const esc = (s) => (window.UI && UI.esc ? UI.esc(s) : String(s == null ? '' : s));
  const L = (window.Luck35 = {});
  const GAP = 8 * 3600 * 1000;
  const book = (ch) => { ch.luck = ch.luck && Array.isArray(ch.luck.rolls) ? ch.luck : { start: Date.now(), rolls: [] }; return ch.luck; };

  /* turn one roll result into d20 entries (an attack can hold several swings) */
  L.d20sOf = (res) => {
    if (!res || res.secret) return [];
    if (res.kind === 'check' && Number(res.d20)) return [{ d: Number(res.d20), label: res.label || 'Check', total: Number(res.total) || 0 }];
    if (res.kind === 'attack' && Array.isArray(res.hits)) return res.hits.filter((h) => Number(h.d20)).map((h) => ({ d: Number(h.d20), label: (res.label || 'Attack') + ' (attack)', total: Number(h.total) || 0 }));
    return [];
  };
  L.record = (ch, res, now = Date.now()) => {
    const list = L.d20sOf(res); if (!ch || !list.length) return;
    const b = book(ch); const last = b.rolls.length ? b.rolls[b.rolls.length - 1].t : 0;
    if (last && now - last > GAP) { b.start = now; b.rolls = []; }
    for (const x of list) b.rolls.push({ t: now, d: x.d, l: String(x.label).slice(0, 60), v: x.total });
    if (b.rolls.length > 400) b.rolls.splice(0, b.rolls.length - 400);
  };
  L.stats = (ch) => {
    const r = (ch && ch.luck && ch.luck.rolls) || [];
    const n = r.length, sum = r.reduce((a, x) => a + x.d, 0);
    const counts = Array.from({ length: 20 }, (_, i) => r.filter((x) => x.d === i + 1).length);
    let streak = 0, worst = 0; for (const x of r) { streak = x.d <= 5 ? streak + 1 : 0; worst = Math.max(worst, streak); }
    const best = r.slice().sort((a, b) => b.v - a.v)[0] || null;
    return { n, avg: n ? sum / n : 0, nat20: counts[19], nat1: counts[0], counts, coldest: worst, best, recent: r.slice(-12).reverse() };
  };
  L.verdict = (s) => !s.n ? 'No d20s yet tonight.' : s.n < 5 ? 'Too early to judge the dice.' : s.avg >= 12.5 ? 'The dice love you tonight.' : s.avg >= 10.5 ? 'Fair dice. Right around average (10.5).' : s.avg >= 8.5 ? 'A bit cold. Average is 10.5.' : 'The dice are out to get you.';

  document.addEventListener('pg:roll', (e) => { const A = window.App; if (!A || !A.ch) return; try { const res = e.detail; if (A.quiet) A.quiet((ch) => L.record(ch, res)); else L.record(A.ch, res); } catch (err) { /* never break a roll */ } });

  if (window.UI && UI.views) {
    UI.views.luck = (ch) => {
      const s = L.stats(ch), mx = Math.max(1, ...s.counts);
      const since = ch.luck && ch.luck.rolls && ch.luck.rolls.length ? new Date(ch.luck.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
      let h = '<div class="tb-page luck"><header class="pg-h"><h2>Tonight\u2019s rolls</h2>' + (since ? '<small class="muted">since ' + since + '</small>' : '') + '<span class="grow"></span><button type="button" class="btn sm" data-luck-reset>Start a new session</button></header>';
      h += '<p class="luck-verdict">' + esc(L.verdict(s)) + '</p>';
      h += '<div class="luck-stats">' + [['d20s', s.n], ['Average', s.n ? s.avg.toFixed(1) : '—'], ['Natural 20s', s.nat20], ['Natural 1s', s.nat1], ['Coldest streak', s.coldest ? s.coldest + ' in a row ≤5' : '—']].map(([k, v]) => '<div class="luck-stat"><b>' + v + '</b><small>' + k + '</small></div>').join('') + '</div>';
      h += '<div class="luck-bars" aria-label="How often each number came up">' + s.counts.map((c, i) => '<div class="luck-col' + (i === 19 ? ' n20' : i === 0 ? ' n1' : '') + '" title="' + (i + 1) + ': ' + c + '×"><i style="height:' + ((c / mx) * 100).toFixed(0) + '%"></i><small>' + (i + 1) + '</small></div>').join('') + '</div>';
      if (s.best) h += '<p class="muted">Best moment: <b>' + esc(s.best.l) + '</b> for ' + s.best.v + ' (rolled ' + s.best.d + ').</p>';
      if (s.recent.length) h += '<h3>Latest</h3><div class="luck-recent">' + s.recent.map((x) => '<span class="' + (x.d === 20 ? 'n20' : x.d === 1 ? 'n1' : '') + '" title="' + esc(x.l) + ' · total ' + x.v + '">' + x.d + '</span>').join('') + '</div>';
      return h + '</div>';
    };
  }
  document.addEventListener('click', async (e) => {
    if (!(e.target.closest && e.target.closest('[data-luck-reset]'))) return;
    const A = window.App; if (!A || !A.ch) return;
    if (!(await UI.confirm('Start a new session?', 'Tonight\u2019s roll stats clear. Your rolls themselves stay in the log.', 'Start new'))) return;
    A.act('New roll session', () => { A.ch.luck = { start: Date.now(), rolls: [] }; });
  });
  const addLink = () => { const N = window.RPGNav; if (!N || !N.nav) return setTimeout(addLink, 50); const g = N.nav.find((x) => x.id === 'chronicle'); if (g && !g.links.some((l) => l[0] === 'luck')) g.links.push(['luck', 'Tonight\u2019s rolls']); };
  addLink();
})();
