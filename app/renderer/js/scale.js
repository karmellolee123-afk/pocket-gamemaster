/* Scaling without formulas.
   Every formula box in the editors gets a small "Grows…" button. It opens plain choices:
   start at · grows with (character level, a class's level, BAB or an ability bonus) · by how much · every how many levels ·
   from which level · up to · plus one-click presets and a live preview by level. It writes the formula for you;
   the formula itself stays visible and editable under "Formula". */
(function () {
  'use strict';
  const UI = window.UI, A = window.App, E = window.Engine, esc = UI.esc;
  const ABIL = [['str', 'Strength'], ['dex', 'Dexterity'], ['con', 'Constitution'], ['int', 'Intelligence'], ['wis', 'Wisdom'], ['cha', 'Charisma']];
  const LEVELS = [1, 3, 5, 7, 10, 13, 15, 17, 20];
  const n = (v, d) => { const x = Number(v); return Number.isFinite(x) ? x : d; };

  const sources = () => {
    const out = [['none', 'Doesn’t grow'], ['@level', 'Character level']];
    const ch = A.ch; if (ch && ch.d35) ch.d35.classes.forEach((c, i) => out.push(['@c' + i + '_lvl', c.name + ' level']));
    out.push(['@bab', 'Base attack bonus']);
    for (const [k, l] of ABIL) out.push(['@' + k + '.mod', l + ' bonus']);
    return out;
  };
  const isLevel = (src) => src === '@level' || /^@c\d+_lvl$/.test(src) || src === '@bab';

  // the plain settings → a formula
  function build(s) {
    let grow = '';
    if (s.src !== 'none') {
      if (isLevel(s.src)) {
        const every = Math.max(1, n(s.every, 1)), from = Math.max(1, n(s.from, 1)), by = n(s.by, 1);
        const steps = every === 1 && from === 1 ? s.src : 'max(0, floor((' + s.src + ' - ' + from + ') / ' + every + ') + 1)';
        grow = by === 1 ? steps : steps + ' * ' + by;
      } else {
        const by = n(s.by, 1);
        grow = (s.min0 ? 'max(0, ' + s.src + ')' : s.src) + (by === 1 ? '' : ' * ' + by);
      }
    }
    const base = n(s.base, 0);
    let expr = grow ? (base ? base + ' + ' + grow : grow) : String(base);
    if (s.cap !== '' && s.cap != null && Number.isFinite(Number(s.cap))) expr = 'min(' + Number(s.cap) + ', ' + expr + ')';
    if (s.atLeast !== '' && s.atLeast != null && Number.isFinite(Number(s.atLeast))) expr = 'max(' + Number(s.atLeast) + ', ' + expr + ')';
    return s.dice ? (/^\d+$/.test(expr) ? expr : '(' + expr + ')') + 'd' + Math.max(2, n(s.sides, 6)) : expr;
  }
  // what it gives at a level, worked out here so the preview needs no formula engine
  function at(s, level) {
    let g = 0;
    if (s.src !== 'none') {
      if (isLevel(s.src)) { const every = Math.max(1, n(s.every, 1)), from = Math.max(1, n(s.from, 1)); const L = s.src === '@bab' ? level : level; g = Math.max(0, Math.floor((L - from) / every) + 1) * n(s.by, 1); }
      else g = null; // ability bonuses don't follow level
    }
    if (g === null) return null;
    let v = n(s.base, 0) + g;
    if (s.cap !== '' && Number.isFinite(Number(s.cap))) v = Math.min(Number(s.cap), v);
    if (s.atLeast !== '' && Number.isFinite(Number(s.atLeast))) v = Math.max(Number(s.atLeast), v);
    return s.dice ? v + 'd' + n(s.sides, 6) : String(v);
  }
  // the rule in one plain sentence
  function say(s) {
    const src = (sources().find(([v]) => v === s.src) || [, 'level'])[1].toLowerCase();
    const unit = s.dice ? 'd' + n(s.sides, 6) : '';
    const base = n(s.base, 0);
    let t = s.src === 'none' ? 'Always ' + (s.dice ? base + unit : base) : isLevel(s.src)
      ? (base ? 'Starts at ' + base + unit + ', adds ' : 'Adds ') + n(s.by, 1) + unit + ' every ' + (n(s.every, 1) === 1 ? '' : n(s.every, 1) + ' ') + src.replace(/ level$/, '') + (n(s.every, 1) === 1 ? ' level' : ' levels') + (n(s.from, 1) > 1 ? ', first increase at level ' + n(s.from, 1) : '')
      : (base ? base + ' plus ' : '') + (n(s.by, 1) === 1 ? 'your ' : n(s.by, 1) + '× your ') + src + (s.min0 ? ' (never below 0)' : '');
    if (s.cap !== '' && Number.isFinite(Number(s.cap))) t += ', up to ' + s.cap + unit;
    if (s.atLeast !== '' && Number.isFinite(Number(s.atLeast))) t += ', at least ' + s.atLeast + unit;
    return t + '.';
  }
  const now = (formula) => { try { const p = E.parseDice(formula); if (p) return Math.floor(E.evalIn(A.V, p.count)) + 'd' + p.sides; return String(Math.floor(E.evalIn(A.V, formula))); } catch (e) { return '—'; } };

  const PRESETS = [
    { label: 'Your level', s: { src: '@level', base: 0, by: 1, every: 1, from: 1 } },
    { label: 'Half your level', s: { src: '@level', base: 0, by: 1, every: 2, from: 2 } },
    { label: '+1 per 4 levels', s: { src: '@level', base: 0, by: 1, every: 4, from: 4 } },
    { label: '1d6, +1d6 per 2 levels', dice: true, s: { src: '@level', base: 1, by: 1, every: 2, from: 3, sides: 6 } },
    { label: 'Strength bonus', s: { src: '@str.mod', base: 0, by: 1 } },
    { label: 'Wisdom bonus (min 0)', s: { src: '@wis.mod', base: 0, by: 1, min0: true } },
  ];

  function open(input) {
    const cur = input.value || '';
    const pd = E.parseDice(cur);
    const diceField = !!pd || /dice|\.d$/.test(input.dataset.k || '');
    const s = { dice: diceField, sides: pd ? pd.sides : 6, src: '@level', base: diceField ? 1 : 0, by: 1, every: diceField ? 2 : 1, from: 1, cap: '', atLeast: '', min0: false };
    const draw = () => {
      const f = build(s), lvl = isLevel(s.src) || s.src === 'none';
      const srcSel = '<select class="in" data-sc="src">' + sources().map(([v, l]) => '<option value="' + esc(v) + '"' + (s.src === v ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>';
      const numIn = (k, v, w) => '<input class="in sc-num" data-sc="' + k + '" value="' + esc(String(v)) + '" style="width:' + (w || 64) + 'px">';
      let h = '<div class="sc sc-growth"><h4>Growth rule</h4>' +
        '<div class="sc-presets">' + PRESETS.filter((p) => s.dice || !p.dice).map((p) => '<button type="button" class="chip" data-sc-preset="' + PRESETS.indexOf(p) + '">' + esc(p.label) + '</button>').join('') + '</div>' +
        '<div class="sc-row"><span>Starts at</span>' + numIn('base', s.base) + (s.dice ? '<span>d</span>' + numIn('sides', s.sides, 54) : '') + '</div>' +
        '<div class="sc-row"><span>Grows with</span>' + srcSel + '</div>' +
        (s.src === 'none' ? '' : lvl ? '<div class="sc-row"><span>Adds</span>' + numIn('by', s.by) + '<span>' + (s.dice ? 'dice' : '') + ' every</span>' + numIn('every', s.every) + '<span>levels, first increase at level</span>' + numIn('from', s.from) + '</div>'
          : '<div class="sc-row"><span>Times</span>' + numIn('by', s.by) + '<label class="check"><input type="checkbox" data-sc="min0"' + (s.min0 ? ' checked' : '') + '> never below 0</label></div>') +
        '<div class="sc-row"><span>Up to</span>' + numIn('cap', s.cap) + '<span>At least</span>' + numIn('atLeast', s.atLeast) + '<small>(leave blank for no limit)</small></div>';
      const pips = lvl && s.src !== 'none' ? LEVELS.map((L) => '<div class="sc-pip"><small>Lv ' + L + '</small><b>' + esc(at(s, L)) + '</b></div>').join('') : '';
      h += '<p class="sc-say">' + esc(say(s)) + '</p>' + (pips ? '<div class="sc-pips">' + pips + '</div>' : '') + '<div class="sc-now">Right now: <b>' + esc(now(f)) + '</b></div>' +
        '<details class="sc-adv"><summary>Formula</summary><code>' + esc(f) + '</code>' + (cur ? '<small>Was: <code>' + esc(cur) + '</code></small>' : '') + '</details>' +
        '<div class="row35"><button type="button" class="btn ghost sm" data-sc-act="cancel">Cancel</button><button type="button" class="btn primary sm" data-sc-act="use">Use this</button></div></div>';
      return h;
    };
    const p = UI.pop(draw(), input);
    const redraw = () => { p.innerHTML = draw(); };
    p.oninput = (e) => { const k = e.target.dataset.sc; if (!k || k === 'src') return; s[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; const keep = k; const pos = e.target.selectionStart; redraw(); const el = p.querySelector('[data-sc="' + keep + '"]'); if (el && el.type !== 'checkbox') { el.focus(); try { el.setSelectionRange(pos, pos); } catch (er) { /* number */ } } };
    p.onchange = (e) => { const k = e.target.dataset.sc; if (k === 'src') { s.src = e.target.value; if (!isLevel(s.src) && s.src !== 'none') { s.every = 1; s.from = 1; } redraw(); } else if (k === 'min0') { s.min0 = e.target.checked; redraw(); } };
    p.onclick = (e) => {
      const pr = e.target.closest('[data-sc-preset]');
      if (pr) { const P = PRESETS[+pr.dataset.scPreset]; Object.assign(s, { cap: '', atLeast: '', min0: false, base: 0, by: 1, every: 1, from: 1 }, P.s, { dice: s.dice }); redraw(); return; }
      const b = e.target.closest('[data-sc-act]'); if (!b) return;
      if (b.dataset.scAct === 'use') { input.value = build(s); input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); }
      UI.closePop();
    };
  }
  window.Scale = { build, at, open };

  // a "Grows…" button beside every formula box in an editor
  const attach = (root) => {
    for (const input of root.querySelectorAll('.modal input.in.mono[data-k]')) {
      if (input.dataset.scOn) continue; input.dataset.scOn = '1';
      const b = document.createElement('button'); b.type = 'button'; b.className = 'sc-btn'; b.textContent = 'Grows…'; b.title = 'Make this grow with level or an ability, without writing a formula';
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); open(input); });
      input.insertAdjacentElement('afterend', b);
    }
  };
  const root = document.getElementById('modalRoot') || document.body;
  new MutationObserver(() => attach(root)).observe(root, { childList: true, subtree: true });
})();
