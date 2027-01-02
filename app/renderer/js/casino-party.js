// Shared casino. Only the dealer owns the deck, hands of dice, clock and ledger.
(function () {
'use strict';
const C = window.Casino35, F = window.Foundry, { esc, toast } = window.UI;
const uid = () => window.Engine.uid('cas');
const die = () => 1 + Math.floor(Math.random() * 6);
const choices = {
  ou: ['under','seven','over'],
  wheel: ['red','black','odd','even','high','low','d1','d2','d3', ...Array.from({length:37}, (_,i)=>String(i))]
};
const warn = text => toast({text, kind:'warn'});
const byId = id => document.getElementById(id);
const rsa = {name:'RSA-OAEP', hash:'SHA-256'};
let timer, pending, queue = Promise.resolve();
// Multiple GMs can receive the same peer message. Only answer for hands we hosted.
const hosted = new Set();
const tickets = new Set();
const payments = new Map();
const failures = [];
function refresh() {
  if (byId('partyCasino')) byId('partyCasino').innerHTML = C.sharedView(C.dealing, true);
  if (byId('casBody')) byId('casBody').innerHTML = C.html();
}
// Serialize writes to the single Foundry command flag. Retry the same ticket safely.
function send(payload, to = 'all') {
  const p = payload.casinoPayout;
  if (p) {
    payments.set(to+':'+p.ticket,p);
    if (payments.size>500) payments.delete(payments.keys().next().value);
  }
  queue = queue.then(async () => {
    const reply = await F.sendGM(payload, to);
    if (reply?.ok === false) throw Error(reply.error);
  }).catch(() => {
    if (payload.casinoPayout) failures.push({payload,to});
    warn('Casino delivery failed. Check the link and resend.');
    refresh();
  });
}
function publish(t) {
  t.seq++;
  const {id, game, phase, round, turn, seq, paused, deadline, min, max, cut, edge, pot, bid} = t;
  const seats = t.seats.map(({userId,name,bet,status,cards,remaining,result}) =>
    ({userId,name,bet,status,cards:[...cards],remaining,result}));
  const dealer = {cards:t.dealer.cards.slice(0, phase === 'settled' ? undefined : 1)};
  send({casinoTable:{id,game,phase,round,turn,seq,paused,deadline,min,max,cut,edge,pot,bid,
    seats,dealer,log:t.log.slice(-24)}});
  if (phase === 'closed') C.dealing = null;
  refresh();
}
function clock(t, ms = t.seconds * 1000) {
  clearTimeout(timer);
  t.deadline = 0;
  if (!t.turn || t.paused) return;
  t.deadline = Date.now() + ms;
  timer = setTimeout(() => {
    if (C.dealing === t && !t.paused) C.control('skip');
  }, ms);
}
function lobby(options, round) {
  const id = uid();
  hosted.add(id);
  return {...options,id,round,seq:0,phase:'betting',turn:'',deadline:0,paused:false,
    seats:[],dealer:{cards:[]},pot:0,log:[],bid:null,removed:new Set()};
}
C.host = (game, seconds = 60, cut = 0, rules = C.table()) => {
  if (C.dealing || !['bj','liar','ou','wheel'].includes(game) || !rules.games.includes(game))
    return warn('Choose a game enabled at this table.');
  const min = Math.max(1,C.toCp(rules.min)), max = Math.min(1e9,C.toCp(rules.max));
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min > max) return warn('Check the table limits.');
  const options = {game,seconds:Math.max(1,Math.min(600,Math.round(seconds)||60)),
    cut:Math.max(0,Math.min(10,Math.round(cut)||0)),min,max,edge:rules.edge};
  C.dealing = lobby(options,1);
  C.dealing.options = options;
  publish(C.dealing);
};
function transfer(t,s,amount,refund=false) {
  const {userId,ticket} = s;
  send({casinoPayout:{id:t.id,round:t.round,userId,ticket,amount,refund}},userId);
  s.result = refund ? 'Refund '+C.cpText(amount) : amount===0 ? 'Lost '+C.cpText(s.bet) : amount===s.bet ? 'Push · bet back' : 'Won '+C.cpText(amount-s.bet);
  t.log.push(s.name + ' · ' + s.result);
  if (!refund) C.onResult({game:t.game,bet:s.bet,net:amount-s.bet,what:s.status},s.name);
}
function finish(t, multiplier) {
  t.phase = 'settled';
  t.turn = '';
  clock(t);
  for (const s of t.seats) {
    if (t.game === 'liar') {
      transfer(t,s,s.remaining ? t.pot - Math.floor(t.pot*t.cut/100) : 0);
    } else {
      const m = multiplier(s);
      const amount = m > 1 ? s.bet + Math.round(s.bet*(m-1)*C.EDGES[t.edge].f) : m*s.bet;
      transfer(t,s,amount);
    }
  }
  t.pot = 0;
}
function blackjack(t) {
  const next = t.seats.find(s=>s.status === 'Playing');
  if (next) {
    t.turn = next.userId;
    return clock(t);
  }
  C.dealerPlay(t.deck,t.dealer.cards);
  finish(t,s=>C.bjResult(s.cards,t.dealer.cards,s.cards.length===2 && C.handValue(s.cards)===21));
}
const active = t => t.seats.filter(s=>s.remaining);
function nextDie(t,s) {
  const i = t.seats.indexOf(s);
  return [...t.seats.slice(i+1),...t.seats.slice(0,i+1)].find(x=>x.remaining);
}
// User flags can be inspected by other clients, even with a recipient filter.
async function rollCups(t,first) {
  t.bid = null;
  t.bidder = null;
  t.turn = '';
  clock(t);
  const round = t.round;
  const cups = await Promise.all(active(t).map(async s=>{
    s.dice = Array.from({length:s.remaining},die);
    const bytes = await crypto.subtle.encrypt({name:rsa.name},s.key,new Uint8Array(s.dice));
    return {id:t.id,round,userId:s.userId,ticket:s.ticket,box:btoa(String.fromCharCode(...new Uint8Array(bytes)))};
  }));
  if (C.dealing !== t || round !== t.round || t.phase !== 'playing') return;
  t.cups = cups;
  for (const cup of cups) send({casinoDice:cup},cup.userId);
  t.turn = first.userId;
  clock(t);
  publish(t);
}
function deal(t) {
  t.phase = 'playing';
  if (t.game === 'liar') return rollCups(t,t.seats[0]);
  if (t.game === 'bj') {
    t.deck = Array.from({length:Math.ceil(t.seats.length/3)},C.deck).flat();
    t.dealer.cards = [t.deck.pop(),t.deck.pop()];
    for (const s of t.seats) {
      s.cards = [t.deck.pop(),t.deck.pop()];
      s.status = C.handValue(s.cards)===21 ? 'Natural' : 'Playing';
    }
    blackjack(t);
  } else {
    const wheel = t.game==='wheel';
    const n = wheel ? Math.floor(Math.random()*37) : die()+die();
    t.log.push((wheel?'Spin':'Roll')+' · '+n);
    finish(t,s=>wheel ? C.wheelResult(s.status,n) : C.ouResult(s.status,n));
  }
  publish(t);
}
function play(t,s,move,v) {
  if (t.game === 'bj') {
    if (!['hit','stand'].includes(move)) return;
    if (move==='hit') s.cards.push(t.deck.pop());
    const n = C.handValue(s.cards);
    if (move==='stand' || n>=21) s.status = n>21?'Bust':'Standing';
    blackjack(t);
  } else if (move==='bid') {
    const {q,f} = v;
    const total = active(t).reduce((a,x)=>a+x.remaining,0);
    if (!Number.isInteger(q)||!Number.isInteger(f)||q<1||q>total||f<1||f>6 ||
        (t.bid && (q<t.bid.q || (q===t.bid.q && f<=t.bid.f)))) return;
    t.bid = {q,f};
    t.bidder = s;
    t.log.push(s.name+' bids '+q+' × '+f);
    t.turn = nextDie(t,s).userId;
    clock(t);
  } else if ((move==='call' && t.bid) || move==='pass') {
    let loser = s;
    if (move==='call') {
      const count = active(t).reduce((a,x)=>a+C.count(x.dice,t.bid.f),0);
      if (count<t.bid.q) loser = t.bidder;
      t.log.push(s.name+' calls · '+count+' × '+t.bid.f);
    }
    loser.remaining--;
    t.log.push(loser.name+' loses a die');
    if (!loser.remaining) loser.status = 'Out';
    if (active(t).length===1) finish(t);
    else {
      t.round++;
      return rollCups(t,loser.remaining?loser:nextDie(t,loser));
    }
  } else return;
  publish(t);
}
C.control = (action,userId) => {
  const t = C.dealing;
  if (action==='retry') {
    for (const f of failures.splice(0)) send(f.payload,f.to);
    if (t) publish(t);
    return refresh();
  }
  if (!t) return;
  if (action==='close') {
    clearTimeout(timer);
    if (t.phase!=='settled') for (const s of t.seats) transfer(t,s,s.bet,true);
    t.phase='closed';
    t.pot=0;
    t.turn='';
    t.deadline=0;
  } else if (action==='next' && t.phase==='settled') {
    C.dealing = lobby(t.options,t.round+1);
    C.dealing.options = t.options;
    return publish(C.dealing);
  } else if (action==='pause' && t.phase!=='settled') {
    t.paused = !t.paused;
    if (t.paused) t.left = t.deadline ? Math.max(1,t.deadline-Date.now()) : undefined;
    clock(t,t.left);
  } else if (action==='remove' && t.phase!=='settled') {
    const s = t.seats.find(x=>x.userId===userId);
    if (!s) return;
    t.removed.add(userId);
    t.seats.splice(t.seats.indexOf(s),1);
    transfer(t,s,s.bet,true);
    t.pot-=s.bet;
    if (t.phase==='playing') {
      if (t.game==='bj') blackjack(t);
      else if (active(t).length<=1) finish(t);
      else {
        t.round++;
        return rollCups(t,active(t)[0]);
      }
    }
  } else if (t.paused) return;
  else if (action==='start' && t.phase==='betting') {
    if (t.seats.length < (t.game==='liar'?2:1)) return warn('Waiting for players.');
    return deal(t);
  } else if ((action==='act-hit' || action==='act-stand') && t.game==='bj' && t.phase==='playing' && t.turn===userId) {
    const s = t.seats.find(x=>x.userId===userId);
    if (!s) return;
    t.log.push('Dealer '+(action==='act-hit'?'hits':'stands')+' for '+s.name);
    return play(t,s,action==='act-hit'?'hit':'stand');
  } else if (action==='skip' && t.turn) {
    const s = t.seats.find(x=>x.userId===t.turn);
    return play(t,s,t.game==='bj'?'stand':'pass');
  } else return;
  publish(t);
};
// Identity comes from the authenticated peer envelope, never from the move.
C.move = async m => {
  const {tableId,move,value:v} = m.payload;
  const userId = m.fromUserId;
  if (!userId || !v || typeof v!=='object') return;
  const t = C.dealing;
  if (!hosted.has(tableId)) return;
  if (move==='sync' && typeof v.ticket==='string') {
    const payment = payments.get(userId+':'+v.ticket);
    if (payment?.id===tableId) return send({casinoPayout:payment},userId);
    if (t?.id===tableId && t.seats.some(s=>s.userId===userId && s.ticket===v.ticket)) {
      const cup = t.cups?.find(c=>c.userId===userId && c.round===t.round);
      if (cup) send({casinoDice:cup},userId);
      publish(t);
    } else if (!tickets.has(userId+':'+v.ticket)) {
      // A lost join can be replayed with its original ticket, without charging again.
      return C.move({...m,payload:{tableId,move:'join',value:v}});
    }
    return;
  }
  if (move==='join') {
    const {ticket,bet,pick} = v;
    if (typeof ticket!=='string' || !ticket || ticket.length>60 || typeof tableId!=='string' ||
        !Number.isSafeInteger(bet) || bet<1 || bet>1e9) return;
    const keyId = userId+':'+ticket;
    if (tickets.has(keyId)) return;
    tickets.add(keyId);
    let key;
    if (t?.game==='liar' && tableId===t.id && typeof v.n==='string' && v.n.length===342) {
      try {
        key = await crypto.subtle.importKey('jwk',{kty:'RSA',n:v.n,e:'AQAB'},rsa,false,['encrypt']);
      } catch { /* Reject and return the stake below. */ }
    }
    if (!t || C.dealing!==t || t.id!==tableId || t.phase!=='betting' || t.paused ||
        t.removed.has(userId) || t.seats.length>=12 || t.seats.some(s=>s.userId===userId) ||
        bet<t.min || bet>t.max || (choices[t.game] && !choices[t.game].includes(pick)) ||
        (t.game==='liar' && (!key || (t.seats.length && bet!==t.seats[0].bet)))) {
      return send({casinoPayout:{id:tableId,userId,ticket,amount:bet,refund:true}},userId);
    }
    const name = String(m.fromName||m.fromUser||userId).slice(0,80);
    t.seats.push({userId,name,ticket,bet,key,status:choices[t.game]?pick:'Ready',cards:[],
      remaining:key?5:0,result:''});
    t.pot += bet;
    t.log.push(name+' paid '+C.cpText(bet));
    return publish(t);
  }
  if (!t || tableId!==t.id || t.phase!=='playing' || t.paused || t.turn!==userId ||
      v.seq!==t.seq || !['hit','stand','bid','call'].includes(move)) return;
  return play(t,t.seats.find(s=>s.userId===userId),move,v);
};
const me = () => F.status.userId34;
function pay(p) {
  if (!pending || p.ticket!==pending.ticket || p.id!==pending.id || p.userId!==pending.userId ||
      !Number.isSafeInteger(p.amount) || p.amount<0 || (p.refund && p.amount!==pending.bet)) return;
  if (window.App.ch?.id!==pending.char) {
    pending.payment = p;
    return warn('Open the character who placed the bet to collect payment.');
  }
  const {game,bet} = pending;
  pending = null;
  const label = C.name(game)+' · DM '+(p.refund?'refunded ':'paid ')+C.cpText(p.amount);
  window.App.act(label, (ev,c)=>{
    if (p.amount) window.UX35.addCoins(c.d35.gear.coins,C.cpCoins(p.amount));
    if (!p.refund) {
      c.casino ||= {hands:0,net:0};
      c.casino.hands++;
      c.casino.net+=p.amount-bet;
    }
    window.Engine.log(c,label+' on '+C.cpText(bet),'gold');
  });
  refresh();
}
C.receive = p => {
  if (p.casinoPayout) pay(p.casinoPayout);
  if (p.casinoDice) {
    const d = p.casinoDice, seat = pending;
    if (seat?.privateKey && seat.ticket===d.ticket && seat.id===d.id && d.userId===me()) {
      crypto.subtle.decrypt({name:rsa.name},seat.privateKey,Uint8Array.from(atob(d.box),c=>c.charCodeAt(0)))
        .then(bytes=>{
          if (pending!==seat || seat.round>d.round) return;
          seat.round=d.round;
          seat.dice=Array.from(new Uint8Array(bytes));
          refresh();
        }).catch(()=>warn('Could not open your dice cup.'));
    }
  }
  const t = p.casinoTable;
  if (t && (C.live?.id!==t.id || t.seq>C.live.seq)) {
    if (t.phase==='closed' && C.live?.id!==t.id) return true;
    if (!C.live && t.phase==='betting') toast({text:'Join the DM’s table · '+C.name(t.game),sub:'Campfire → Games of chance'});
    C.live = t.phase==='closed'?null:t;
    refresh();
  }
  return true;
};
C.intent = async (move,value={}) => {
  const t = C.live, ch = window.App.ch;
  if (!me() || !F.connected || !ch) return;
  if (F.status.session34 && !F.canSync34(ch)) return warn('Open your linked character first.');
  if (move==='sync' && pending) {
    if (pending.payment) return pay(pending.payment);
    return F.send({type:'to-gm-result',fromName:ch.name,
      payload:{kind:'casino-move',tableId:pending.id,move,value:pending.join}});
  }
  if (!t || t.paused) return;
  if (move==='join') {
    if (pending || t.phase!=='betting' || t.seats.some(s=>s.userId===me())) return;
    let pair,n;
    if (t.game==='liar') {
      pair = await crypto.subtle.generateKey({...rsa,modulusLength:2048,publicExponent:new Uint8Array([1,0,1])},false,['encrypt','decrypt']);
      n = (await crypto.subtle.exportKey('jwk',pair.publicKey)).n;
      if (pending || t.id!==C.live?.id || C.live.paused || C.live.phase!=='betting' || ch.id!==window.App.ch?.id) return;
    }
    const bet = C.bet(t.game,value.gp,{games:[t.game],min:t.min/100,max:t.max/100});
    if (!bet) return;
    const ticket = uid();
    value = {ticket,bet,pick:value.pick,n};
    pending = {ticket,bet,id:t.id,game:t.game,userId:me(),char:ch.id,privateKey:pair?.privateKey,join:value};
    refresh();
  }
  const payload = {kind:'casino-move',tableId:t.id,move,value:{...value,seq:t.seq}};
  const sent = await F.send({type:'to-gm-result',fromName:ch.name,payload}).catch(()=>0);
  if (sent===0 && move==='join' && pending?.ticket===value.ticket)
    pay({...pending,refund:true,amount:value.bet});
};
C.hasStake = () => !!pending;
const button = (k,label,id='') => '<button type="button" class="btn" data-party-cas="'+k+'" data-seat="'+esc(id)+'">'+label+'</button>';
const field = (label,id,value,max,min=1) => '<label class="fld">'+label+'<input class="in sm" type="number" id="'+id+'" min="'+min+'" max="'+max+'" value="'+value+'" step="any"></label>';
const select = (id,items,label=x=>x,sel) => '<select class="in" id="'+id+'">'+items.map(x=>'<option value="'+x+'"'+(sel!=null&&String(x)===String(sel)?' selected':'')+'>'+esc(label(x))+'</option>').join('')+'</select>';
const cards = hand => hand.map(c=>C.cardH(c)).join('');
// plain words for picks and phases (the table stores short codes)
const PICK = {under:'Under 7',seven:'Exactly 7',over:'Over 7',red:'Red',black:'Black',odd:'Odd',even:'Even',high:'19–36',low:'1–18',d1:'1–12',d2:'13–24',d3:'25–36'};
const pickName = p => p==null||p==='' ? '' : PICK[p] || ('Number '+p);
const PHASE = {betting:'Taking bets',playing:'Hand in play',settled:'Hand over'};
const SHARED_HOW = {
  bj:'Everyone plays their own hand against one dealer. On your turn: Hit for a card, Stand to stop. Beat the dealer without going over 21.',
  ou:'Pick Under 7, Exactly 7 or Over 7 when you join. The DM rolls two dice once for the whole table.',
  wheel:'Pick where your bet goes when you join. The DM spins once for the whole table.',
  liar:'Everyone antes the same bet into one pot and gets hidden dice. On your turn, raise the claim (how many dice of one face are on the whole table) or call the last claim a lie. Losers of a challenge lose a die; the last player with dice takes the pot.'
};
const START = {bj:'Deal the cards',ou:'Roll the dice',wheel:'Spin the wheel',liar:'Roll everyone’s cups'};
const btnc = (k,label,cls='',id='') => '<button type="button" class="btn '+cls+'" data-party-cas="'+k+'" data-seat="'+esc(id)+'">'+label+'</button>';
const initials = n => String(n||'?').trim().split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
const seenSpin = new Map();
function outcome(t) {
  for (let i=t.log.length-1;i>=0;i--) { const m=/^(Spin|Roll) · (\d+)/.exec(t.log[i]); if (m) return {kind:m[1],n:+m[2]}; }
  return null;
}
C.sharedView = (t,dm) => {
  const retry = dm && failures.length ? btnc('retry','Retry payments') : '';
  if (!dm && !t) return '<p>Waiting for the DM to settle your bet.</p>'+button('sync','Check payment');
  if (!t) return retry+'<div class="pt-open"><h3>Open a live table</h3><p class="hint">Like an online casino: everyone sits at one table through Foundry, you deal. Bets come out of each player’s purse and winnings go straight back.</p><div class="grid3">'+
    '<label class="fld">Game'+select('partyGame',['bj','ou','wheel','liar'],C.name)+'</label>'+field('Seconds per turn','partyTime',60,600)+
    field('House cut of the pot (%) — Liar’s Dice only','partyCut',0,10,0)+'</div>'+btnc('host','Open the table','primary')+'</div>';
  const betting = t.phase==='betting', done=t.phase==='settled', liar=t.game==='liar', picks=!!choices[t.game];
  const mine = t.seats.find(s=>s.userId===me()), turnSeat = t.seats.find(s=>s.userId===t.turn);
  const canJoin = !dm && betting && !pending && !t.paused && t.seats.length<12 && !mine;
  const step = t.paused ? 'Paused by the DM' : betting ? (dm ? (t.seats.length ? t.seats.length+' seated. Press “'+START[t.game]+'” when everyone is in.' : 'Waiting for players to sit down…') : mine ? 'You’re in! Waiting for the dealer.' : 'Take a seat: set your bet below and join.') :
    done ? 'Hand over — winnings are paid.' : t.turn===me() ? 'Your turn!' : turnSeat ? esc(turnSeat.name)+'’s turn' : 'Dealing…';
  const left = t.deadline && !done && !t.paused ? Math.max(0,Math.round((t.deadline-Date.now())/1000)) : 0;
  // dealer + centre
  let dealer = '<div class="pt-dealer"><span class="pt-av dealer">'+(dm?'You':'D')+'</span><b>Dealer</b>';
  if (t.dealer.cards.length) {
    dealer += '<div class="pt-cards">'+t.dealer.cards.map((c,i)=>!done && i===1 && dm ? '<span class="pt-peek" title="Only you can see this">'+C.cardH(c)+'</span>' : C.cardH(c)).join('')+(!done && !dm ? C.cardH(null,true) : '')+'</div>';
    if (done || dm) dealer += '<small>'+C.handValue(t.dealer.cards)+(dm&&!done?' (hole card hidden from players)':'')+'</small>';
  }
  dealer += '</div>';
  const out = outcome(t);
  let centre = '<div class="pt-centre"><div class="pt-pot"><span class="pt-chips"><i></i><i></i><i></i></span>Pot <b>'+C.cpText(t.pot)+'</b></div>';
  const spinKey = t.id+':'+t.round, freshSpin = t.game==='wheel' && out && !betting && seenSpin.get(dm?'dm':'me')!==spinKey;
  if (freshSpin) seenSpin.set(dm?'dm':'me',spinKey);
  if (t.game==='wheel' && !done && !out) centre += '<div class="pt-out">'+C.wheelSvg(0,false)+'</div>';
  if (out && (done || t.game==='wheel' || t.game==='ou') && !betting) centre += t.game==='wheel' ? '<div class="pt-out pt-wheel">'+C.wheelSvg(out.n,freshSpin)+'<small class="'+(freshSpin?'rw-late':'')+'">'+out.n+' '+(out.n===0?'green':C.RED.has(out.n)?'red':'black')+'</small></div>' : '<div class="pt-out"><b class="pt-big">'+out.n+'</b><small>rolled</small></div>';
  if (t.bid && !done) centre += '<div class="pt-claim">Claim: at least <b>'+t.bid.q+' × '+C.dieF(t.bid.f,true)+'</b><small>of '+t.seats.reduce((a,s)=>a+s.remaining,0)+' dice</small></div>';
  centre += '<div class="pt-rules">'+esc(C.name(t.game))+' · '+(liar?'house cut '+t.cut+'%':esc(C.EDGES[t.edge].name))+' · bets '+C.cpText(t.min)+'–'+C.cpText(t.max)+'</div></div>';
  // seats around the rail
  const n = Math.max(t.seats.length + (canJoin?1:0), 4), slots = [];
  for (let i=0;i<n;i++) slots.push(t.seats[i] || null);
  const seatHtml = slots.map((s,i)=>{
    const ang = Math.PI*(0.92 - 0.84*(n===1?0.5:i/(n-1))), x = 50 + 41*Math.cos(ang), y = 47 + 30*Math.sin(ang);
    const pos = ' style="left:'+x.toFixed(1)+'%;top:'+y.toFixed(1)+'%"';
    if (!s) return '<div class="pt-seat empty"'+pos+'>'+(canJoin?'<button type="button" class="pt-sit" data-party-cas="sit">Sit here</button>':'<span>Open seat</span>')+'</div>';
    const turn = s.userId===t.turn && !done, you = s.userId===me();
    const res = s.result||'', win = /^(Won|Paid [1-9])/.test(res), lost = /^Lost|^Paid 0/.test(res);
    return '<div class="pt-seat'+(turn?' turn':'')+(you?' you':'')+(s.status==='Out'||s.status==='Bust'?' out':'')+'"'+pos+'>'+
      '<span class="pt-av">'+esc(initials(s.name))+'</span><b>'+esc(s.name)+(you?' <small>(you)</small>':'')+'</b>'+
      '<span class="pt-bet"><i></i>'+C.cpText(s.bet)+'</span>'+
      (picks ? '<span class="pt-pick">on '+esc(pickName(s.status))+'</span>' : '')+
      (s.cards&&s.cards.length ? '<div class="pt-cards">'+s.cards.map(c=>C.cardH(c)).join('')+'</div><small>'+C.handValue(s.cards)+'</small>' : '')+
      (liar ? '<span class="pt-dice">'+Array.from({length:s.remaining||0},()=>C.dieBack()).join('')+'</span>' : '')+
      (!picks && s.status && s.status!=='Playing' && s.status!=='Ready' ? '<span class="pt-tag">'+esc(s.status)+'</span>' : '')+
      (res ? '<span class="pt-tag '+(win?'win':lost?'lose':'')+'">'+esc(res)+'</span>' : '')+
      (turn && left ? '<span class="pt-timer"><i style="animation-duration:'+left+'s"></i></span>' : '')+
      (dm && turn && t.game==='bj' && !t.paused ? '<span class="pt-dmact">'+btnc('act-hit','Hit for them','sm',s.userId)+btnc('act-stand','Stand','sm',s.userId)+'</span>' : '')+
      (dm && !done ? btnc('remove','Kick','sm ghost pt-kick',s.userId) : '')+
      '</div>';
  }).join('');
  let html = '<div class="ptable g-'+t.game+'"><div class="pt-head"><b>'+esc(C.name(t.game))+'</b><span>Hand '+t.round+'</span>'+(left?'<span>⏱ '+left+'s</span>':'')+'</div>'+
    '<p class="pc-step'+(t.turn===me()&&!t.paused?' go':'')+'">'+step+'</p>'+
    '<div class="pt-felt">'+dealer+centre+seatHtml+'</div>';
  if (dm) {
    html += '<div class="pt-bar">'+retry+
      (done ? btnc('next','Next hand','primary') : betting && !t.paused ? btnc('start',START[t.game],'primary') : '')+
      (!done ? btnc('pause',t.paused?'Resume':'Pause') : '')+
      (!done && !betting && !t.paused && t.turn ? btnc('skip','Skip '+esc((turnSeat||{}).name||'turn')) : '')+
      btnc('close','Close table','ghost')+btnc('retry','Resend to players','ghost')+'</div>'+
      '<p class="hint">Kick refunds that player’s bet. Closing mid-hand refunds everyone.</p>';
  } else {
    html += '<div class="pt-bar"><span>Your purse <b>'+C.cpText(C.purseCp(window.App.ch))+'</b></span>'+(pending?btnc('sync','Check my seat','ghost'):'')+'</div>';
    if (pending) html += '<p class="hint">Your bet is with the dealer. If your seat doesn’t appear in a few seconds, press Check my seat.</p>';
    if (canJoin) {
      const ante=liar && t.seats[0]?.bet;
      html += '<div class="pc-join" id="ptJoin"><b>Join this hand</b>'+(ante?'<p class="hint">Everyone antes the same: '+C.cpText(ante)+'.</p>':'')+
        '<div class="row35">'+field('Your bet (gp)','partyBet',(ante||t.min)/100,(ante||t.max)/100,(ante||t.min)/100)+
        (picks?'<label class="fld">Bet on'+select('partyPick',choices[t.game],pickName)+'</label>':'')+btnc('join','Join the table','primary')+'</div></div>';
    }
    if (liar && pending?.round===t.round && pending?.id===t.id) html+='<div class="cas-hand"><small>Your dice</small>'+pending.dice.map(n=>C.dieF(n)).join('')+'<em>only you can see these</em></div>';
    if (t.turn===me() && !t.paused) {
      html+='<div class="pc-turn"><b>Your turn</b>';
      if (liar) {
        const total=t.seats.reduce((a,s)=>a+s.remaining,0);
        const q = t.bid ? t.bid.q + (t.bid.f===6 ? 1 : 0) : 1;
        const f = t.bid ? t.bid.f%6+1 : 1;
        html+=(q<=total ? '<div class="row35">'+field('At least how many dice','partyQ',q,total)+'<label class="fld">Showing'+select('partyF',[1,2,3,4,5,6],x=>x+' ('+C.FACE[x]+')',f)+'</label>'+btnc('bid',t.bid?'Raise the claim':'Make a claim','primary')+'</div>' : '')+
          (t.bid?btnc('call','Liar! Show the dice','danger'):'')+'<p class="hint">A higher claim = more dice, or the same number of a higher face. Run out of time and you lose a die.</p>';
      } else html+='<div class="row35">'+btnc('hit','Hit (take a card)','primary')+btnc('stand','Stand (stop)')+'</div>';
      html+='</div>';
    }
  }
  return html+(t.log.length?'<details class="pt-log"><summary>Table log</summary><ul class="cas-log">'+t.log.slice(-12).reverse().map(l=>'<li>'+esc(l)+'</li>').join('')+'</ul></details>':'')+'</div>';
};
document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-party-cas]');
  if (!b) return;
  const k=b.dataset.partyCas;
  if (k==='sit') { const f=byId('partyBet'); if (f) { f.focus(); f.select?.(); } return; }
  const val=id=>byId(id)?.value;
  if (k==='host') {
    if (!F.connected || !F.status.isGM) return warn('Link Foundry as the GM first.');
    if (F.moduleVersion() && !F.moduleAtLeast('1.8.17')) return warn('Update Pocket Gamemaster Link to 1.8.17 or later.');
    const games=Array.from(document.querySelectorAll('[data-cas-dmg]:checked'),x=>x.dataset.casDmg);
    return C.host(val('partyGame'),+val('partyTime'),+val('partyCut'),
      {games,min:+val('casDmMin'),max:+val('casDmMax'),edge:val('casDmEdge')});
  }
  if (k==='sync') return C.intent(k);
  if (k==='join') return C.intent(k,{gp:+val('partyBet'),pick:val('partyPick')});
  if (k==='bid') return C.intent(k,{q:+val('partyQ'),f:+val('partyF')});
  if (['hit','stand','call'].includes(k)) return C.intent(k);
  C.control(k,b.dataset.seat);
});
})();
