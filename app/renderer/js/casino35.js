/* Games of chance, played with your real coins.
   Players: Campfire → Games of chance. Twenty-One, Over/Under Seven, the Wheel, Liar's Dice, Three-Card Monte.
   Bets come out of your purse and winnings go back in (undo works, everything is logged).
   The DM: Game Master → Casino. Open a table for the party (its name, minimum and maximum bet, which games, how much
   the house favours itself), close it, and see every bet and result as it happens. The house setting shows on the table
   and applies to everyone; the DM can't fix a single roll. Without Foundry the Campfire games still work on their own. */
(function () {
'use strict';
const C = (window.Casino35 = {});
const App = () => window.App, UI = window.UI, E = window.Engine, esc = UI.esc, icon = UI.icon;
const num = (x) => Number(x) || 0;
const r = (n) => 1 + Math.floor(Math.random() * n);

C.GAMES = [
  { id: 'bj', name: 'Twenty-One', icon: 'card-ace-spades', sub: 'Get closer to 21 than the dealer without going over. A natural 21 pays 3 to 2.' },
  { id: 'ou', name: 'Over/Under Seven', icon: 'rolling-dices', sub: 'Two dice. Under or over 7 pays even money; exactly 7 pays 4 to 1.' },
  { id: 'wheel', name: 'The Wheel', icon: 'wheel', sub: '37 pockets. Red/black, odd/even, high/low pay even; a dozen pays 2 to 1; one number pays 35 to 1.' },
  { id: 'liar', name: 'Liar’s Dice', icon: 'dice-six-faces-five', sub: 'Five dice each, hidden. Bid how many of a face are on the table; call the dealer a liar. Sense Motive can read a bluff.' },
  { id: 'monte', name: 'Three-Card Monte', icon: 'card-random', sub: 'Find the queen: pays 2 to 1. The dealer may cheat — Spot can catch the switch.' },
];
C.EDGES = { generous: { name: 'Generous house', f: 1.25, cheat: 0.15 }, standard: { name: 'Standard house', f: 1, cheat: 0.35 }, stingy: { name: 'Stingy house', f: 0.75, cheat: 0.55 } };

/* the table: from the DM (Foundry) or the default one */
const DEF = { open: false, name: 'The campfire table', min: 1, max: 500, edge: 'standard', games: C.GAMES.map((g) => g.id), solo: true };
C.table = () => { try { const t = JSON.parse(localStorage.getItem('pgm-casino-table') || 'null'); if (t && typeof t === 'object') return Object.assign({}, DEF, t); } catch (e) { /* */ } return Object.assign({}, DEF); };
C.setTable = (t) => { try { localStorage.setItem('pgm-casino-table', JSON.stringify(t)); } catch (e) { /* */ } };
C.canPlay = () => { const t = C.table(); return t.open || t.solo !== false; };

/* ---------- money ---------- */
const VAL = { pp: 1000, gp: 100, sp: 10, cp: 1 };
C.toCp = (gp) => Math.round(num(gp) * 100);
C.cpCoins = (cp) => { cp = Math.max(0, Math.round(cp)); const o = { gp: Math.floor(cp / 100) }; cp %= 100; o.sp = Math.floor(cp / 10); o.cp = cp % 10; return o; };
C.cpText = (cp) => { const neg = cp < 0; cp = Math.abs(Math.round(cp)); const g = Math.floor(cp / 100), s = Math.floor((cp % 100) / 10), c = cp % 10; return (neg ? '−' : '') + ([g ? g + ' gp' : '', s ? s + ' sp' : '', c ? c + ' cp' : ''].filter(Boolean).join(' ') || '0 gp'); };
const purseCp = (ch) => { const c = (ch.d35 && ch.d35.gear.coins) || {}; return ['pp', 'gp', 'sp', 'cp'].reduce((t, k) => t + num(c[k]) * VAL[k], 0); };
C.purseCp = purseCp;
// take the bet out of the purse; returns the bet in copper, or 0 when it can't be placed
C.bet = (game, gp, shared) => {
  const a = App(), ch = a.ch; if (!ch || !ch.d35) { UI.toast({ text: 'Games of chance need a 3.5e character with coins', kind: 'warn' }); return 0; }
  const t = shared || C.table(); if (!shared && !C.canPlay()) { UI.toast({ text: 'The table is closed', sub: 'The DM has closed the games for now.', kind: 'warn' }); return 0; }
  if (!t.games.includes(game)) { UI.toast({ text: 'Not at this table', sub: 'The DM hasn’t opened that game.', kind: 'warn' }); return 0; }
  const cp = C.toCp(gp);
  if (cp < C.toCp(t.min)) { UI.toast({ text: 'Minimum bet is ' + C.cpText(C.toCp(t.min)), kind: 'warn' }); return 0; }
  if (cp > C.toCp(t.max)) { UI.toast({ text: 'Maximum bet is ' + C.cpText(C.toCp(t.max)), kind: 'warn' }); return 0; }
  if (cp > purseCp(ch)) { UI.toast({ text: 'Not enough coins', sub: 'You have ' + C.cpText(purseCp(ch)) + '.', kind: 'warn' }); return 0; }
  const U = window.UX35;
  a.act('Bet ' + C.cpText(cp) + ' on ' + C.name(game), (ev, c) => { U.spendCoins(c.d35.gear.coins, C.cpCoins(cp)); });
  return cp;
};
C.name = (id) => (C.GAMES.find((g) => g.id === id) || { name: id }).name;
// pay back: back = how many times the bet comes back (0 lose, 1 push, 2 even money…). The house setting scales winnings only.
C.settle = (game, betCp, back, what) => {
  const a = App(), ch = a.ch, t = C.table(), ed = C.EDGES[t.edge] || C.EDGES.standard;
  let ret = 0; if (back > 1) ret = betCp + Math.round(betCp * (back - 1) * ed.f); else if (back === 1) ret = betCp;
  const net = ret - betCp;
  a.act((net > 0 ? 'Won ' : net < 0 ? 'Lost ' : 'Push ') + C.cpText(Math.abs(net)) + ' at ' + C.name(game), (ev, c) => {
    if (ret > 0) window.UX35.addCoins(c.d35.gear.coins, C.cpCoins(ret));
    c.casino = c.casino || { net: 0, hands: 0 }; c.casino.net = num(c.casino.net) + net; c.casino.hands = num(c.casino.hands) + 1;
    E.log(c, '🎰 ' + C.name(game) + ': ' + (what ? what + ' · ' : '') + (net > 0 ? 'won ' : net < 0 ? 'lost ' : 'push, ') + C.cpText(Math.abs(net)), net > 0 ? 'gold' : 'info');
  });
  try { if (window.Sfx && window.Sfx.on) window.Sfx.play(net > 0 ? 'crit' : 'dice'); } catch (e) { /* */ }
  const F = window.Foundry;
  if (F && F.connected) { try { F.send({ type: 'to-gm-result', fromName: ch.name, payload: { kind: 'casino-result', char: ch.name, game, bet: betCp, net, what: String(what || '').slice(0, 120), table: t.name } }); } catch (e) { /* */ } }
  return net;
};

/* ---------- the games (pure logic, tested) ---------- */
const SUITS = ['♠', '♥', '♦', '♣'], RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
C.deck = () => { const d = []; for (const s of SUITS) for (const k of RANKS) d.push({ k, s }); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; };
C.handValue = (h) => { let v = 0, aces = 0; for (const c of h) { if (c.k === 'A') { aces++; v += 11; } else v += /[JQK]/.test(c.k) ? 10 : Number(c.k); } while (v > 21 && aces) { v -= 10; aces--; } return v; };
C.dealerPlay = (deck, h) => { while (C.handValue(h) < 17) h.push(deck.pop()); return h; };
C.bjResult = (p, d, natural) => { const pv = C.handValue(p), dv = C.handValue(d), dNat = d.length === 2 && dv === 21; if (pv > 21) return 0; if (natural && !dNat) return 2.5; if (natural && dNat) return 1; if (dNat) return 0; if (dv > 21 || pv > dv) return 2; if (pv === dv) return 1; return 0; };
C.ouResult = (pick, total) => (pick === 'seven' ? (total === 7 ? 5 : 0) : pick === 'under' ? (total < 7 ? 2 : 0) : (total > 7 ? 2 : 0));
C.RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
C.wheelResult = (bet, n) => {
  if (/^\d+$/.test(String(bet))) return Number(bet) === n ? 36 : 0;
  if (n === 0) return 0;
  switch (bet) { case 'red': return C.RED.has(n) ? 2 : 0; case 'black': return !C.RED.has(n) ? 2 : 0; case 'odd': return n % 2 ? 2 : 0; case 'even': return n % 2 ? 0 : 2; case 'low': return n <= 18 ? 2 : 0; case 'high': return n >= 19 ? 2 : 0; case 'd1': return n <= 12 ? 3 : 0; case 'd2': return n >= 13 && n <= 24 ? 3 : 0; case 'd3': return n >= 25 ? 3 : 0; default: return 0; }
};
C.count = (dice, face) => dice.filter((x) => x === face).length;
// the dealer's turn in Liar's Dice: call or raise, from what it holds and the odds on the rest
C.liarDealer = (mine, bid) => {
  const expect = (face) => C.count(mine, face) + 5 / 6;
  if (bid) {
    const need = bid.q - C.count(mine, bid.f), p = need <= 0 ? 1 : need > 5 ? 0 : binomAtLeast(5, need, 1 / 6);
    if (p < 0.38) return { call: true };
  }
  const faces = [1, 2, 3, 4, 5, 6].sort((a, b) => expect(b) - expect(a) || b - a);
  for (const f of faces) {
    const q = bid ? (f > bid.f ? bid.q : bid.q + 1) : Math.max(1, Math.round(expect(f)));
    const need = q - C.count(mine, f), p = need <= 0 ? 1 : binomAtLeast(5, need, 1 / 6);
    if (p >= 0.45 || (!bid && q <= 2)) return { bid: { q, f }, bluff: C.count(mine, f) < Math.max(1, q - 1) };
  }
  if (bid) return { call: true };
  return { bid: { q: 1, f: faces[0] }, bluff: false };
};
function binomAtLeast(n, k, p) { let s = 0; for (let i = k; i <= n; i++) s += comb(n, i) * Math.pow(p, i) * Math.pow(1 - p, n - i); return s; }
function comb(n, k) { let c = 1; for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1); return c; }
C.bidOk = (bid, prev) => bid.q >= 1 && bid.q <= 10 && bid.f >= 1 && bid.f <= 6 && (!prev || bid.q > prev.q || (bid.q === prev.q && bid.f > prev.f));

/* a skill roll (Sense Motive, Spot) with the character's own bonus */
const skill = (name) => {
  const a = App(), ch = a.ch, V = a.V; const st = ch.stats.find((s) => String(s.name).toLowerCase() === name.toLowerCase()) || ch.stats.find((s) => String(s.name).toLowerCase().startsWith(name.toLowerCase()));
  const mod = st && V.stats[st.id] ? (st.display === 'score' ? V.stats[st.id].mod : V.stats[st.id].value) : 0;
  return window.Dice.check(name, mod, { noAdv: true });
};

/* ---------- the window ---------- */
let S = { game: null, bet: 5 };
const betRow = () => { const t = C.table(); return '<label class="cas-bet"><span>Bet (gp)</span><input class="in sm" type="number" min="' + t.min + '" max="' + t.max + '" step="0.1" id="casBet" value="' + esc(S.bet) + '"><small>' + C.cpText(C.toCp(t.min)) + ' – ' + C.cpText(C.toCp(t.max)) + '</small></label>'; };
const cardH = (c, hide) => hide ? '<span class="cas-card back" title="Face down">?</span>' : '<span class="cas-card' + (/[♥♦]/.test(c.s) ? ' red' : '') + '">' + c.k + '<small>' + c.s + '</small></span>';
// a real die face with pips (easier to read than the tiny ⚀ characters)
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const dieF = (n, small) => '<span class="cas-die' + (small ? ' sm' : '') + '" role="img" aria-label="' + n + '">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => '<i' + (PIPS[n] && PIPS[n].includes(i) ? ' class="on"' : '') + '></i>').join('') + '</span>';
const dieBack = () => '<span class="cas-die back" title="Hidden">?</span>';
C.cardH = cardH; C.dieF = dieF; C.dieBack = dieBack;
// a real roulette wheel: 37 pockets in European order; it spins and the ball drops into the pocket that came up
C.WHEEL_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
C.wheelSvg = (n, spin) => {
  const O = C.WHEEL_ORDER, step = 360 / 37, R = 100, r1 = 74, r2 = 58;
  const pt = (a, rad) => [(110 + rad * Math.sin(a * Math.PI / 180)).toFixed(2), (110 - rad * Math.cos(a * Math.PI / 180)).toFixed(2)];
  let segs = '';
  O.forEach((num, i) => {
    const a0 = i * step - step / 2, a1 = a0 + step, [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R), [x2, y2] = pt(a1, r1), [x3, y3] = pt(a0, r1);
    const fill = num === 0 ? '#1f7a3a' : C.RED.has(num) ? '#b3261e' : '#161616';
    const [tx, ty] = pt(i * step, 87);
    segs += '<path d="M' + x0 + ' ' + y0 + ' A' + R + ' ' + R + ' 0 0 1 ' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2 + ' A' + r1 + ' ' + r1 + ' 0 0 0 ' + x3 + ' ' + y3 + 'Z" fill="' + fill + '" stroke="#d4aa50" stroke-width=".6"/>' +
      '<text x="' + tx + '" y="' + ty + '" transform="rotate(' + (i * step).toFixed(2) + ' ' + tx + ' ' + ty + ')" text-anchor="middle" dominant-baseline="central" font-size="8" font-weight="700" fill="#fff">' + num + '</text>';
  });
  const idx = Math.max(0, O.indexOf(n)), end = -idx * step;
  return '<div class="rw' + (spin ? ' spin' : '') + '" style="--rw-end:' + end.toFixed(2) + 'deg"><svg viewBox="0 0 220 220" role="img" aria-label="Roulette wheel, ' + n + ' came up">' +
    '<circle cx="110" cy="110" r="108" fill="#5a3a1e" stroke="#c9a45c" stroke-width="3"/>' +
    '<g class="rw-rot">' + segs + '<circle cx="110" cy="110" r="' + r1 + '" fill="#3b2614" stroke="#d4aa50" stroke-width="1.2"/><circle cx="110" cy="110" r="' + r2 + '" fill="#2a1b0e" stroke="#8a6a35"/>' +
    [0, 1, 2, 3].map((k) => '<rect x="107" y="' + (110 - r2 + 4) + '" width="6" height="' + (r2 * 2 - 8) + '" rx="3" fill="#c9a45c" transform="rotate(' + (k * 45) + ' 110 110)"/>').join('') +
    '<circle cx="110" cy="110" r="12" fill="#d4aa50" stroke="#fff3c4"/></g>' +
    '<g class="rw-ball"><circle cx="110" cy="' + (110 - 80) + '" r="4.2" fill="#fafafa" stroke="#999" stroke-width=".5"/></g>' +
    '<path d="M104 4 L116 4 L110 14 Z" fill="#f3d27a"/></svg></div>';
};
const FACE = ['', 'ones', 'twos', 'threes', 'fours', 'fives', 'sixes'];
C.FACE = FACE;
// plain step-by-step help shown above each game
C.HOW = {
  bj: ['Set your bet and press Deal.', 'Hit to take another card, Stand to stop. Go over 21 and you lose.', 'The dealer then draws to 17. Closer to 21 wins. Double = double your bet for exactly one more card.'],
  ou: ['Set your bet.', 'Tap Under 7, Exactly 7 or Over 7. Two dice roll straight away.', 'Under/over pays your bet back plus the same again; exactly 7 pays 4 times your bet.'],
  wheel: ['Set your bet.', 'Tap where to put it (a colour, odd/even, a half, a dozen, or type one number). The wheel spins straight away.', '0 is green: only a bet on the number 0 wins then.'],
  liar: ['Set your bet and roll. You see your 5 dice; the dealer’s 5 stay hidden.', 'Take turns claiming how many dice of one face are on the WHOLE table (yours + his). Each claim must be higher: more dice, or the same number of a higher face.', 'If you think his claim is a lie, press Liar!. All dice are shown: if there are fewer than he claimed you win, otherwise he does. He can call you a liar too.'],
  monte: ['Set your bet and watch the shuffle.', 'One of the three cards is the queen. Tap the card you think it is. Finding her pays 2 to 1.', 'He may cheat. Watch his hands (a Spot check) first; if you catch the switch you can call him out and get paid.'],
};
C.html = () => {
  const ch = App().ch, t = C.table(), ed = C.EDGES[t.edge] || C.EDGES.standard, games = C.GAMES.filter((g) => t.games.includes(g.id));
  const head = '<div class="cas-head"><div><b>' + esc(t.name) + '</b><small>' + (t.open ? 'Opened by the DM' : 'No DM table open — playing on your own') + ' · ' + esc(ed.name) + (ed.f !== 1 ? ' (winnings ×' + ed.f + ')' : '') + '</small></div><div class="cas-purse">Purse <b>' + C.cpText(purseCp(ch)) + '</b>' + (ch.casino && ch.casino.hands ? '<small>Overall ' + (ch.casino.net >= 0 ? '+' : '') + C.cpText(ch.casino.net) + ' over ' + ch.casino.hands + ' games</small>' : '') + '</div></div>';
  const stake = (cp) => '<p class="cas-stake">Your bet on the table: <b>' + C.cpText(cp) + '</b></p>';
  if (!S.game && (C.live || C.hasStake())) return C.sharedView(C.live, false);
  if (!C.canPlay()) return head + '<p class="hint">The DM has closed the games. They’ll tell you when the table opens again.</p>';
  if (!S.game) return head + '<div class="cas-games">' + games.map((g) => '<button type="button" class="cas-game" data-cas-go="' + g.id + '">' + icon(g.icon) + '<span><b>' + esc(g.name) + '</b><small>' + esc(g.sub) + '</small></span></button>').join('') + '</div>' + (games.length ? '' : '<p class="hint">The DM hasn’t opened any games at this table.</p>');
  const g = C.GAMES.find((x) => x.id === S.game), st = S.st || {};
  let body = '';
  if (g.id === 'bj') {
    if (!st.live && !st.done) body = betRow() + '<button type="button" class="btn primary" data-cas="bj-deal">Deal</button>';
    else {
      body = '<div class="cas-hand"><small>Dealer</small>' + st.d.map((c, i) => cardH(c, st.live && i === 1)).join('') + (st.live ? '<em>one card face down</em>' : '<b>' + C.handValue(st.d) + '</b>') + '</div><div class="cas-hand"><small>You</small>' + st.p.map((c) => cardH(c)).join('') + '<b>' + C.handValue(st.p) + '</b></div>' + (st.live ? stake(st.bet) : '');
      body += st.live ? '<div class="row35"><button type="button" class="btn primary" data-cas="bj-hit">Hit</button><button type="button" class="btn" data-cas="bj-stand">Stand</button>' + (st.p.length === 2 && purseCp(ch) >= st.bet ? '<button type="button" class="btn" data-cas="bj-double" title="Adds the same bet again; you get exactly one more card">Double (+' + C.cpText(st.bet) + ', one card)</button>' : '') + '</div>' : '<p class="cas-out ' + (st.net > 0 ? 'win' : st.net < 0 ? 'lose' : '') + '">' + esc(st.msg) + '</p>' + betRow() + '<button type="button" class="btn primary" data-cas="bj-deal">Deal again</button>';
    }
  }
  if (g.id === 'ou') body = (st.roll ? '<div class="cas-hand">' + dieF(st.roll[0]) + dieF(st.roll[1]) + '<b>' + (st.roll[0] + st.roll[1]) + '</b></div><p class="cas-out ' + (st.net > 0 ? 'win' : 'lose') + '">' + esc(st.msg) + '</p>' : '') + betRow() + '<div class="cas-choices"><button type="button" class="btn" data-cas="ou" data-v="under"><b>Under 7</b><small>2–6 · wins your bet</small></button><button type="button" class="btn" data-cas="ou" data-v="seven"><b>Exactly 7</b><small>wins 4× your bet</small></button><button type="button" class="btn" data-cas="ou" data-v="over"><b>Over 7</b><small>8–12 · wins your bet</small></button></div>';
  if (g.id === 'wheel') {
    const bets = [['red', 'Red', '1:1'], ['black', 'Black', '1:1'], ['odd', 'Odd', '1:1'], ['even', 'Even', '1:1'], ['low', '1–18', '1:1'], ['high', '19–36', '1:1'], ['d1', '1–12', '2:1'], ['d2', '13–24', '2:1'], ['d3', '25–36', '2:1']];
    const fresh = !!st.fresh; st.fresh = false;
    body = (st.n != null ? '<div class="rw-wrap">' + C.wheelSvg(st.n, fresh) + '<div class="rw-side' + (fresh ? ' rw-late' : '') + '"><span class="cas-pocket ' + (st.n === 0 ? 'green' : C.RED.has(st.n) ? 'red' : 'black') + '">' + st.n + '</span><p class="cas-out ' + (st.net > 0 ? 'win' : 'lose') + '">' + esc(st.msg) + '</p></div></div>' : '<div class="rw-wrap">' + C.wheelSvg(0, false) + '<div class="rw-side"><p class="hint">Place a bet to spin.</p></div></div>') + betRow() + '<div class="cas-wbets">' + bets.map(([k, l, pay]) => '<button type="button" class="btn sm' + (k === 'red' ? ' w-red' : k === 'black' ? ' w-black' : '') + '" data-cas="wheel" data-v="' + k + '"><b>' + l + '</b><small>pays ' + pay + '</small></button>').join('') + '<span class="cas-num"><input class="in sm" type="number" min="0" max="36" id="casNum" placeholder="0–36" aria-label="One number"><button type="button" class="btn sm" data-cas="wheel-num"><b>That number</b><small>pays 35:1</small></button></span></div>';
  }
  if (g.id === 'liar') {
    if (!st.live && !st.done) body = betRow() + '<button type="button" class="btn primary" data-cas="liar-start">Roll the dice</button>';
    else {
      body = '<div class="cas-hand"><small>Your dice</small>' + st.mine.map((n) => dieF(n)).join('') + '</div><div class="cas-hand"><small>Dealer</small>' + (st.live ? st.his.map(dieBack).join('') + '<em>hidden</em>' : st.his.map((n) => dieF(n)).join('')) + '</div>' + (st.live ? stake(st.bet) : '');
      const mineOf = (f) => C.count(st.mine, f);
      body += '<div class="cas-bid">' + (st.bid ? '<span>' + (st.bidBy === 'dealer' ? 'The dealer claims' : 'You claimed') + ' there are at least</span><b>' + st.bid.q + ' × ' + dieF(st.bid.f, true) + ' ' + FACE[st.bid.f] + '</b><span>among all 10 dice.' + (st.live ? ' You hold ' + mineOf(st.bid.f) + ' of those yourself.' : '') + '</span>' : '<span>No claim yet — you go first.</span>') + '</div>' + (st.read ? '<p class="hint">' + esc(st.read) + '</p>' : '');
      if (st.live) {
        const nf = st.bid ? (st.bid.f === 6 ? 1 : st.bid.f + 1) : (st.mine.slice().sort((a, b) => mineOf(b) - mineOf(a))[0]);
        body += '<div class="cas-claim"><span>' + (st.bid ? 'Raise the claim:' : 'Your claim:') + ' there are at least</span><input class="in sm" type="number" min="1" max="10" id="casQ" value="' + (st.bid ? st.bid.q + (st.bid.f === 6 ? 1 : 0) : Math.max(1, mineOf(nf))) + '" aria-label="How many dice"><span>dice showing</span><span class="cas-faces" role="radiogroup">' + [1, 2, 3, 4, 5, 6].map((f) => '<label title="' + FACE[f] + '"><input type="radio" name="casF" value="' + f + '"' + (f === nf ? ' checked' : '') + '>' + dieF(f, true) + '</label>').join('') + '</span></div>' +
          '<div class="row35"><button type="button" class="btn primary" data-cas="liar-bid">Make this claim</button>' + (st.bid && st.bidBy === 'dealer' ? '<button type="button" class="btn danger" data-cas="liar-call" title="Show all dice: fewer than he claimed and you win">Liar! Show the dice</button>' + (st.readUsed ? '' : '<button type="button" class="btn ghost" data-cas="liar-read">Read his face (Sense Motive)</button>') : '') + '</div>' +
          '<p class="hint">A higher claim means more dice, or the same number of a higher face.</p>';
      }
      else body += '<p class="cas-out ' + (st.net > 0 ? 'win' : 'lose') + '">' + esc(st.msg) + '</p>' + betRow() + '<button type="button" class="btn primary" data-cas="liar-start">Play again</button>';
    }
  }
  if (g.id === 'monte') {
    if (!st.live && !st.done) body = betRow() + '<button type="button" class="btn primary" data-cas="monte-start">Watch the shuffle</button>';
    else {
      body = '<div class="cas-hand">' + [0, 1, 2].map((i) => st.live ? '<button type="button" class="cas-card back pick" data-cas="monte-pick" data-v="' + i + '" aria-label="Card ' + (i + 1) + '">' + (i + 1) + '</button>' : '<span class="cas-card' + (i === st.queen ? ' red' : '') + '">' + (i === st.queen ? 'Q♥' : (i === st.pick ? 'J♠' : '7♣')) + '</span>').join('') + '</div>';
      body += st.live ? stake(st.bet) + '<p class="hint">Tap the card you think is the queen.' + (st.watched ? ' <b>' + esc(st.watched) + '</b>' : '') + '</p><div class="row35">' + (st.watchedDone ? '' : '<button type="button" class="btn ghost" data-cas="monte-watch">Watch his hands first (Spot)</button>') + (st.caught ? '<button type="button" class="btn" data-cas="monte-call">Call him out</button>' : '') + '</div>' : '<p class="cas-out ' + (st.net > 0 ? 'win' : st.net < 0 ? 'lose' : '') + '">' + esc(st.msg) + '</p>' + betRow() + '<button type="button" class="btn primary" data-cas="monte-start">Again</button>';
    }
  }
  const how = C.HOW[g.id] || [];
  return head + '<div class="cas-play"><div class="cas-gh"><button type="button" class="btn sm ghost" data-cas="back">← All games</button>' + icon(g.icon) + '<b>' + esc(g.name) + '</b></div>' +
    (how.length ? '<details class="cas-how"' + (st.live || st.done || st.roll || st.n != null ? '' : ' open') + '><summary>How to play</summary><ol>' + how.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ol></details>' : '') + body + '</div>';
};
let modal = null;
C.open = () => { S = { game: null, bet: S.bet || 5 }; modal = UI.modal({ title: 'Games of chance', icon: 'rolling-dices', cls: 'cas-modal', body: '<div id="casBody">' + C.html() + '</div>', footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Leave the table</button>' }); bind(); };
const draw = () => { const b = document.getElementById('casBody'); if (b) b.innerHTML = C.html(); };
const readBet = () => { const el = document.getElementById('casBet'); const v = el ? num(el.value) : S.bet; S.bet = v; return v; };
const bind = () => {
  const box = document.getElementById('casBody'); if (!box) return;
  box.addEventListener('click', (e) => {
    const go = e.target.closest('[data-cas-go]'); if (go) { S.game = go.dataset.casGo; S.st = {}; return draw(); }
    const b = e.target.closest('[data-cas]'); if (!b) return;
    C.act(b.dataset.cas, b.dataset.v);
  });
};
C.act = (k, v) => {
  const st = S.st || (S.st = {});
  if (k === 'back') { S.game = null; S.st = {}; return draw(); }
  if (k === 'bj-deal') { const bet = C.bet('bj', readBet()); if (!bet) return draw(); const d = C.deck(); S.st = { deck: d, bet, p: [d.pop(), d.pop()], d: [d.pop(), d.pop()], live: true }; if (C.handValue(S.st.p) === 21) return bjEnd(true); return draw(); }
  if (k === 'bj-hit') { st.p.push(st.deck.pop()); if (C.handValue(st.p) > 21) return bjEnd(); if (C.handValue(st.p) === 21) return bjEnd(); return draw(); }
  if (k === 'bj-stand') return bjEnd();
  if (k === 'bj-double') { const more = C.bet('bj', st.bet / 100); if (!more) return draw(); st.bet += more; st.p.push(st.deck.pop()); return bjEnd(); }
  if (k === 'ou') { const bet = C.bet('ou', readBet()); if (!bet) return draw(); const roll = [r(6), r(6)], tot = roll[0] + roll[1], back = C.ouResult(v, tot); const net = C.settle('ou', bet, back, 'rolled ' + tot + ' on ' + v); S.st = { roll, net, msg: (net > 0 ? 'You win ' : 'You lose ') + C.cpText(Math.abs(net)) + '.' }; return draw(); }
  if (k === 'wheel' || k === 'wheel-num') {
    let pick = v; if (k === 'wheel-num') { const el = document.getElementById('casNum'); const n = Math.floor(num(el && el.value)); if (!el || el.value === '' || n < 0 || n > 36) return UI.toast({ text: 'Pick a number from 0 to 36', kind: 'warn' }); pick = String(n); }
    const bet = C.bet('wheel', readBet()); if (!bet) return draw();
    const n = Math.floor(Math.random() * 37), back = C.wheelResult(pick, n); const net = C.settle('wheel', bet, back, n + ' came up on ' + pick); S.st = { n, net, fresh: true, msg: n + (n === 0 ? ' (green)' : C.RED.has(n) ? ' red' : ' black') + '. ' + (net > 0 ? 'You win ' : 'You lose ') + C.cpText(Math.abs(net)) + '.' }; return draw();
  }
  if (k === 'liar-start') { const bet = C.bet('liar', readBet()); if (!bet) return draw(); S.st = { bet, mine: [r(6), r(6), r(6), r(6), r(6)].sort(), his: [r(6), r(6), r(6), r(6), r(6)], bid: null, live: true }; return draw(); }
  if (k === 'liar-bid') {
    const fEl = document.querySelector('[name="casF"]:checked') || document.getElementById('casF');
    const bid = { q: Math.floor(num(document.getElementById('casQ').value)), f: Math.floor(num(fEl && fEl.value)) };
    if (!C.bidOk(bid, st.bid)) return UI.toast({ text: 'Bid higher', sub: 'More dice, or the same number of a higher face.', kind: 'warn' });
    st.bid = bid; st.bidBy = 'you'; st.read = '';
    const dl = C.liarDealer(st.his, bid);
    if (dl.call) return liarEnd('dealer');
    st.bid = dl.bid; st.bidBy = 'dealer'; st.bluff = dl.bluff; st.readUsed = false; return draw();
  }
  if (k === 'liar-call') return liarEnd('you');
  if (k === 'liar-read') { const res = skill('Sense Motive'); st.readUsed = true; st.read = res.total >= 15 ? (st.bluff ? 'You read him: he’s stretching that bid.' : 'You read him: he believes that bid.') : 'You can’t read him (Sense Motive ' + res.total + ' vs 15).'; return draw(); }
  if (k === 'monte-start') { const bet = C.bet('monte', readBet()); if (!bet) return draw(); const ed = C.EDGES[C.table().edge] || C.EDGES.standard; S.st = { bet, live: true, queen: Math.floor(Math.random() * 3), cheat: Math.random() < ed.cheat }; return draw(); }
  if (k === 'monte-watch') { const res = skill('Spot'); st.watchedDone = true; if (st.cheat && res.total >= 18) { st.caught = true; st.watched = 'You saw it: he palmed the queen!'; } else st.watched = res.total >= 18 ? 'His hands look honest (Spot ' + res.total + ').' : 'Too quick to follow (Spot ' + res.total + ' vs 18).'; return draw(); }
  if (k === 'monte-call') { st.live = false; st.done = true; const net = C.settle('monte', st.bet, 2, 'caught the dealer cheating'); st.queen = -1; st.msg = 'Caught red-handed. He pays up to keep you quiet: +' + C.cpText(net) + '.'; st.net = net; return draw(); }
  if (k === 'monte-pick') {
    const pick = Number(v); st.pick = pick; st.live = false; st.done = true;
    if (st.cheat && pick === st.queen) st.queen = (pick + 1 + Math.floor(Math.random() * 2)) % 3; // the switch
    const back = pick === st.queen ? 3 : 0, net = C.settle('monte', st.bet, back, pick === st.queen ? 'found the queen' : 'missed the queen');
    st.net = net; st.msg = pick === st.queen ? 'The queen! +' + C.cpText(net) + '.' : 'Not the queen. ' + C.cpText(-net) + ' lost.' + (st.cheat ? ' (Was that a switch?)' : ''); return draw();
  }
};
function bjEnd(natural) {
  const st = S.st; st.live = false; st.done = true;
  if (C.handValue(st.p) <= 21 && !natural) C.dealerPlay(st.deck, st.d);
  const back = C.bjResult(st.p, st.d, !!natural && st.p.length === 2);
  const pv = C.handValue(st.p), dv = C.handValue(st.d);
  st.net = C.settle('bj', st.bet, back, 'you ' + pv + ', dealer ' + dv);
  st.msg = (pv > 21 ? 'Bust. ' : back === 2.5 ? 'Natural 21! ' : dv > 21 ? 'Dealer busts. ' : '') + (st.net > 0 ? 'You win ' + C.cpText(st.net) : st.net < 0 ? 'You lose ' + C.cpText(-st.net) : 'Push: your bet comes back') + '.';
  draw();
}
function liarEnd(caller) {
  const st = S.st; st.live = false; st.done = true;
  const all = st.mine.concat(st.his), have = C.count(all, st.bid.f), bidOk = have >= st.bid.q;
  // the caller wins when the bid was too high
  const youWin = caller === 'you' ? !bidOk : bidOk;
  st.net = C.settle('liar', st.bet, youWin ? 2 : 0, (caller === 'you' ? 'you called ' : 'dealer called ') + st.bid.q + '×' + st.bid.f + ', there were ' + have);
  st.msg = (caller === 'you' ? 'You call it. ' : 'The dealer calls you a liar. ') + 'There were ' + have + ' × ' + st.bid.f + '. ' + (youWin ? 'You win ' + C.cpText(st.net) + '.' : 'You lose ' + C.cpText(-st.net) + '.');
  draw();
}

/* ---------- the DM side: Game Master → Casino ---------- */
const DMK = 'pgm-casino-dm';
const dmState = () => { let s = null; try { s = JSON.parse(localStorage.getItem(DMK) || 'null'); } catch (e) { /* */ } return Object.assign({ table: Object.assign({}, DEF, { name: 'The Gilded Dragon' }), log: [] }, s || {}); };
const dmSave = (s) => { try { localStorage.setItem(DMK, JSON.stringify(s)); } catch (e) { /* */ } };
C.dmState = dmState;
C.dmView = () => {
  const s = dmState(), t = s.table, F = window.Foundry, linked = F && F.connected;
  const totals = {}; for (const x of s.log) { const k = x.char || '?'; totals[k] = totals[k] || { net: 0, n: 0 }; totals[k].net += num(x.net); totals[k].n++; }
  return '<div id="partyCasino" class="s35-card">' + C.sharedView(C.dealing, true) + '</div><div class="s35-grid"><section class="s35-card"><h3>Casino table</h3>' +
    '<label class="fld"><span>Name</span><input class="in" id="casDmName" value="' + esc(t.name) + '"></label>' +
    '<div class="grid3"><label class="fld"><span>Minimum bet (gp)</span><input class="in" id="casDmMin" type="number" min="0" step="0.1" value="' + t.min + '"></label><label class="fld"><span>Maximum bet (gp)</span><input class="in" id="casDmMax" type="number" min="0" value="' + t.max + '"></label>' +
    '<label class="fld"><span>The house</span><select class="in" id="casDmEdge">' + Object.entries(C.EDGES).map(([k, x]) => '<option value="' + k + '"' + (t.edge === k ? ' selected' : '') + '>' + esc(x.name) + (x.f !== 1 ? ' (winnings ×' + x.f + ')' : '') + '</option>').join('') + '</select></label></div>' +
    '<div class="sec-title">Games at this table</div><div class="dl35">' + C.GAMES.map((g) => '<label class="check"><input type="checkbox" data-cas-dmg="' + g.id + '"' + (t.games.includes(g.id) ? ' checked' : '') + '> ' + esc(g.name) + '</label>').join('') + '</div>' +
    '<label class="check"><input type="checkbox" id="casDmSolo"' + (t.solo !== false ? ' checked' : '') + '> Players may play at their Campfire when no table is open</label>' +
    '<p class="hint">The house setting shows on every player’s table and applies to everyone. Bets and winnings move real coins in their purses.</p>' +
    '<div class="row35"><button type="button" class="btn primary" data-cas-dm="open">' + (t.open ? 'Update the table' : 'Open the table') + '</button>' + (t.open ? '<button type="button" class="btn" data-cas-dm="close">Close the table</button>' : '') + '<button type="button" class="btn ghost" data-cas-dm="play">Try it yourself</button></div>' +
    (linked ? '' : '<p class="hint">Link Foundry as the GM to send the table to your players.</p>') + '</section>' +
    '<section class="s35-card"><h3>At the table' + (t.open ? ' <small class="ok">open</small>' : ' <small>closed</small>') + '</h3>' +
    (Object.keys(totals).length ? '<ul class="cond35">' + Object.entries(totals).map(([k, x]) => '<li><b>' + esc(k) + '</b> ' + (x.net >= 0 ? '+' : '') + C.cpText(x.net) + '<small>' + x.n + ' games</small></li>').join('') + '</ul>' : '<p class="hint">Results show here as your players play.</p>') +
    (s.log.length ? '<div class="sec-title">Latest</div><ul class="cas-log">' + s.log.slice(-25).reverse().map((x) => '<li><b>' + esc(x.char) + '</b> · ' + esc(C.name(x.game)) + ' · bet ' + C.cpText(x.bet) + ' → <span class="' + (x.net > 0 ? 'win' : x.net < 0 ? 'lose' : '') + '">' + (x.net > 0 ? '+' : '') + C.cpText(x.net) + '</span><small>' + esc(x.what || '') + '</small></li>').join('') + '</ul><button type="button" class="btn sm ghost" data-cas-dm="clear">Clear the log</button>' : '') + '</section></div>';
};
const readDm = (s) => {
  const t = s.table, g = (id) => document.getElementById(id);
  t.name = (g('casDmName').value || 'The table').slice(0, 80); t.min = Math.max(0, num(g('casDmMin').value)); t.max = Math.max(t.min, num(g('casDmMax').value) || t.min);
  t.edge = C.EDGES[g('casDmEdge').value] ? g('casDmEdge').value : 'standard';
  t.games = [...document.querySelectorAll('[data-cas-dmg]')].filter((x) => x.checked).map((x) => x.dataset.casDmg); t.solo = g('casDmSolo').checked;
};
C.broadcast = async (t) => {
  const F = window.Foundry; if (!F || !F.connected || !F.sendGM) return false;
  const r = await F.sendGM({ casino: { id: 'cas' + Date.now().toString(36), open: !!t.open, name: t.name, min: t.min, max: t.max, edge: t.edge, games: t.games, solo: t.solo !== false } }, 'all');
  if (!r || !r.ok) { UI.toast({ text: 'Table not sent', sub: (r && r.error) || 'Foundry didn’t answer.', kind: 'warn' }); return false; }
  return true;
};
document.addEventListener('click', async (e) => {
  const b = e.target.closest && e.target.closest('[data-cas-dm],[data-casino]'); if (!b) return;
  if (b.hasAttribute('data-casino')) { e.preventDefault(); return C.open(); }
  const k = b.dataset.casDm, s = dmState();
  if (k === 'close' && C.dealing) C.control('close');
  if (k === 'open' || k === 'close') {
    readDm(s); s.table.open = k === 'open'; dmSave(s); C.setTable(s.table);
    const sent = await C.broadcast(s.table);
    UI.toast({ text: k === 'open' ? 'Table open: ' + s.table.name : 'Table closed', sub: sent ? 'Sent to your players.' : 'Saved here (link Foundry as GM to send it).', kind: 'gold', icon: 'rolling-dices' });
  }
  if (k === 'clear') { s.log = []; dmSave(s); }
  if (k === 'play') { readDm(s); dmSave(s); C.setTable(s.table); return C.open(); }
  if (window.App) window.App.render();
});

/* messages: the DM's table reaches players; players' results reach the DM */
C.onTable = (p) => {
  const t = { open: !!p.open, name: String(p.name || 'The table').slice(0, 80), min: Math.max(0, num(p.min)), max: Math.max(0, num(p.max)) || 500, edge: C.EDGES[p.edge] ? p.edge : 'standard', games: Array.isArray(p.games) ? p.games.filter((g) => C.GAMES.some((x) => x.id === g)) : DEF.games, solo: p.solo !== false };
  C.setTable(t);
  UI.toast({ text: t.open ? 'The DM opened a table: ' + t.name : 'The DM closed ' + t.name, sub: t.open ? 'Campfire → Games of chance · ' + (C.EDGES[t.edge].name) : (t.solo ? 'You can still play at your Campfire.' : 'Games are closed for now.'), kind: 'gold', icon: 'rolling-dices', actions: t.open ? [{ label: 'Go play', go: () => C.open() }] : undefined });
  if (document.getElementById('casBody')) draw();
};
C.onResult = (p, from) => {
  const s = dmState(); s.log.push({ at: Date.now(), char: String(from || p.char || '?').slice(0, 80), game: String(p.game || ''), bet: num(p.bet), net: num(p.net), what: String(p.what || '').slice(0, 120) }); s.log = s.log.slice(-300); dmSave(s);
  if (window.UI && UI.state && UI.state.tab === 'dm' && window.RPGNav && window.RPGNav.route() === 'dm:casino' && window.App) window.App.render();
};
const hook = () => {
  let ok = true;
  const T = window.Table35;
  if (T && T.onGrant && !T.__cas) { const old = T.onGrant; T.onGrant = function (p, from) { if (p && (p.casinoTable || p.casinoDice || p.casinoPayout)) return C.receive(p); if (p && p.casino) { C.onTable(p.casino); const rest = Object.assign({}, p); delete rest.casino; const left = Object.keys(rest).filter((k) => !['to', 'toName', 'charName', 'note'].includes(k) || (k === 'note' && rest.note)); if (!left.length) return true; return old.call(this, rest, from); } return old.apply(this, arguments); }; T.__cas = true; } else if (!T) ok = false;
  const DM = window.DM35;
  if (DM && DM.fromPlayer && !DM.__cas) { const old = DM.fromPlayer; DM.fromPlayer = function (m) { const p = (m && m.payload) || {}; if (p.kind === 'casino-move') return C.move(m); if (p.kind === 'casino-result') return C.onResult(p, m.fromName); return old.apply(this, arguments); }; DM.__cas = true; } else if (!DM) ok = false;
  if (DM && DM.VIEWS && !DM.VIEWS.casino) DM.VIEWS.casino = () => C.dmView();
  return ok;
};
if (!hook()) { const t = setInterval(() => { if (hook()) clearInterval(t); }, 200); setTimeout(() => clearInterval(t), 10000); }
})();
