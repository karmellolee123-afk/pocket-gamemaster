/* Little games to play with your gamemaster while you wait for your turn. */
(function () {
'use strict';
const G = (window.Games = {});
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const her = () => (window.Chibi ? window.Chibi.cfg().name || 'your gamemaster' : 'your gamemaster');
const say = (t, expr) => { if (window.Chibi) window.Chibi.say(t, { expr: expr || 'talk', ms: 2200 }); };
const icon = (n) => (window.UI && window.UI.icon ? window.UI.icon(n) : '');
let timer = null;

G.open = () => {
  clearInterval(timer);
  const m = window.UI.modal({ title: 'Play with ' + her(), icon: 'rolling-dices', cls: 'games', body: '<div class="gm-tabs"><button type="button" class="btn sm" data-g="rps">Rock, paper, scissors</button><button type="button" class="btn sm" data-g="d20">Guess the d20</button><button type="button" class="btn sm" data-g="memory">Memory match</button><button type="button" class="btn sm" data-g="catch">Catch the dice</button></div><div class="g-area"><p class="hint">Pick a game! She keeps score.</p></div>', footer: '<button type="button" class="btn ghost" data-close>Done</button>', onClose: () => clearInterval(timer) });
  const area = m.querySelector('.g-area');
  m.addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) { clearInterval(timer); GAMES[b.dataset.g](area); } });
};

const GAMES = {};
GAMES.rps = (area) => {
  let you = 0, me = 0;
  const draw = (msg) => { area.innerHTML = '<div class="g-score">You ' + you + ' · ' + her() + ' ' + me + '</div><div class="g-row">' + ['rock', 'paper', 'scissors'].map((k) => '<button type="button" class="btn" data-rps="' + k + '">' + { rock: '✊ Rock', paper: '✋ Paper', scissors: '✌️ Scissors' }[k] + '</button>').join('') + '</div><p class="g-msg">' + (msg || 'Best of five?') + '</p>'; };
  draw();
  area.onclick = (e) => {
    const b = e.target.closest('[data-rps]'); if (!b) return;
    const a = b.dataset.rps, c = rnd(['rock', 'paper', 'scissors']);
    const win = (a === 'rock' && c === 'scissors') || (a === 'paper' && c === 'rock') || (a === 'scissors' && c === 'paper');
    if (a === c) { draw('She picked ' + c + ' too. Tie!'); say(rnd(['Great minds!', 'Tie! Again!', 'Jinx!'])); }
    else if (win) { you++; draw('She picked ' + c + '. You win!'); say(rnd(['No fair!', 'Lucky!', 'Okay, you got me.']), 'pout'); }
    else { me++; draw('She picked ' + c + '. She wins!'); say(rnd(['Ha! Too easy!', 'Victory!', 'I read you like a rulebook.']), 'laugh'); }
  };
};
GAMES.d20 = (area) => {
  let secret = 1 + Math.floor(Math.random() * 20), left = 5;
  const draw = (msg) => { area.innerHTML = '<p class="g-msg">I rolled a d20 behind my back. Guess it! (' + left + ' tries left)</p><div class="g-grid20">' + Array.from({ length: 20 }, (_, i) => '<button type="button" class="btn sm" data-n="' + (i + 1) + '">' + (i + 1) + '</button>').join('') + '</div><p class="g-msg">' + (msg || '') + '</p>'; };
  draw();
  say('No peeking!', 'smug');
  area.onclick = (e) => {
    const b = e.target.closest('[data-n]'); if (!b) { if (e.target.closest('[data-again]')) GAMES.d20(area); return; }
    const n = Number(b.dataset.n); left--;
    if (n === secret) { area.innerHTML = '<p class="g-msg big">It was ' + secret + '! You got it!</p><button type="button" class="btn" data-again>Again</button>'; say(rnd(['Whoa, are you psychic?!', 'Natural guess!', 'How did you know?!']), 'surprised'); return; }
    if (!left) { area.innerHTML = '<p class="g-msg big">It was ' + secret + '!</p><button type="button" class="btn" data-again>Again</button>'; say(rnd(['Better luck next roll!', 'The dice favor me today.']), 'smug'); return; }
    draw(n < secret ? 'Higher!' : 'Lower!');
  };
};
GAMES.memory = (area) => {
  const faces = ['dragon-head', 'crystal-ball', 'crossed-swords', 'potion-ball', 'shield', 'rolling-dices'];
  const deck = faces.concat(faces).sort(() => Math.random() - 0.5);
  const open = [], done = new Set(); let moves = 0, lock = false;
  const draw = () => { area.innerHTML = '<div class="g-score">Moves: ' + moves + '</div><div class="g-mem">' + deck.map((f, i) => '<button type="button" class="g-card' + (open.includes(i) || done.has(i) ? ' up' : '') + '" data-c="' + i + '">' + (open.includes(i) || done.has(i) ? icon(f) : '?') + '</button>').join('') + '</div>'; };
  draw();
  area.onclick = (e) => {
    const b = e.target.closest('[data-c]'); if (!b || lock) return;
    const i = Number(b.dataset.c); if (open.includes(i) || done.has(i)) return;
    open.push(i); draw();
    if (open.length === 2) {
      moves++; lock = true;
      setTimeout(() => {
        if (deck[open[0]] === deck[open[1]]) { done.add(open[0]); done.add(open[1]); }
        open.length = 0; lock = false; draw();
        if (done.size === deck.length) { area.insertAdjacentHTML('beforeend', '<p class="g-msg big">All matched in ' + moves + ' moves!</p>'); say(moves <= 9 ? 'Incredible memory!' : 'You did it!', 'happy'); }
      }, 650);
    }
  };
};
GAMES.catch = (area) => {
  let score = 0, missed = 0, t = 20;
  area.innerHTML = '<div class="g-score">Caught: <b data-s>0</b> · Missed: <b data-m>0</b> · <b data-t>20</b>s</div><div class="g-sky"></div>';
  const sky = area.querySelector('.g-sky');
  say('Catch the falling dice! Go!', 'happy');
  const spawn = () => {
    const d = document.createElement('button'); d.type = 'button'; d.className = 'g-die'; d.textContent = '🎲';
    d.style.left = (5 + Math.random() * 85) + '%'; d.style.animationDuration = (1.6 + Math.random() * 1.4) + 's';
    d.onclick = () => { score++; area.querySelector('[data-s]').textContent = score; d.remove(); };
    d.addEventListener('animationend', () => { if (d.isConnected) { missed++; area.querySelector('[data-m]').textContent = missed; d.remove(); } });
    sky.appendChild(d);
  };
  let tick = 0;
  timer = setInterval(() => {
    tick++; if (tick % 2 === 0) spawn();
    if (tick % 4 === 0) { t--; const el = area.querySelector('[data-t]'); if (el) el.textContent = t; }
    if (t <= 0) { clearInterval(timer); sky.innerHTML = '<p class="g-msg big">You caught ' + score + ' dice!</p>'; say(score >= 15 ? 'Lightning reflexes!' : score >= 8 ? 'Nice catching!' : 'The dice escaped! Again?', score >= 8 ? 'happy' : 'pout'); }
  }, 250);
};
})();
