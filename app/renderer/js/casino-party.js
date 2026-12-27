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
  s.result = (refund?'Refund ':'Paid ') + C.cpText(amount);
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
const select = (id,items,label=x=>x) => '<select class="in" id="'+id+'">'+items.map(x=>'<option value="'+x+'">'+esc(label(x))+'</option>').join('')+'</select>';
const cards = hand => hand.map(c=>esc(c.k+c.s)).join(' ');
C.sharedView = (t,dm) => {
  const retry = dm && failures.length ? button('retry','Retry payments') : '';
  if (!dm && !t) return '<p>Waiting for the DM to settle your bet.</p>'+button('sync','Check payment');
  if (!t) return retry+'<h3>Party game</h3><div class="grid3">'+
    select('partyGame',['bj','ou','wheel','liar'],C.name)+field('Seconds per turn','partyTime',60,600)+
    field('Pot cut (%)','partyCut',0,10,0)+'</div>'+button('host','Open shared table');
  const betting = t.phase==='betting', done=t.phase==='settled', liar=t.game==='liar';
  let html='<h3>'+esc(C.name(t.game))+' · Round '+t.round+' · '+(t.paused?'Paused':t.phase)+'</h3>'+
    '<p>Pot '+C.cpText(t.pot)+' · '+(liar?'House cut '+t.cut+'%':esc(C.EDGES[t.edge].name))+
    (t.deadline?' · Turn ends '+new Date(t.deadline).toLocaleTimeString():'')+'</p>';
  if (t.dealer.cards.length) html+='<p>Dealer · '+cards(t.dealer.cards)+(done?'':' 🂠')+'</p>';
  html+='<ul class="cas-log">'+t.seats.map(s=>'<li><b>'+(s.userId===t.turn?'▶ ':'')+esc(s.name)+'</b> · '+
    C.cpText(s.bet)+' · '+esc(s.status)+' '+cards(s.cards)+(liar?' · '+s.remaining+' dice':'')+' '+esc(s.result)+
    (dm&&!done?button('remove','Remove',s.userId):'')+'</li>').join('')+'</ul>';
  if (dm) {
    html+=retry+(done?button('next','Next'):button('pause',t.paused?'Resume':'Pause')+
      (t.paused?'':betting?button('start','Start hand'):button('skip','Skip turn')))+button('close','Close')+button('retry','Resend table');
  } else {
    html+='<p>Purse · '+C.cpText(C.purseCp(window.App.ch))+'</p>';
    if (pending) html+=button('sync','Check seat or payment');
    if (betting && !pending && !t.paused && t.seats.length<12 && !t.seats.some(s=>s.userId===me())) {
      const ante=liar && t.seats[0]?.bet;
      html+='<p>'+C.cpText(t.min)+' – '+C.cpText(t.max)+'</p>'+
        field('Bet (gp)','partyBet',(ante||t.min)/100,(ante||t.max)/100,(ante||t.min)/100)+
        (choices[t.game]?select('partyPick',choices[t.game]):'')+button('join',"Join the DM's table");
    }
    if (liar && pending?.round===t.round && pending?.id===t.id) html+='<p>Your dice · '+pending.dice.join(' · ')+'</p>';
    if (t.turn===me() && !t.paused) {
      html+='<b>Your turn</b> ';
      if (liar) {
        const total=t.seats.reduce((a,s)=>a+s.remaining,0);
        const q = t.bid ? t.bid.q + (t.bid.f===6 ? 1 : 0) : 1;
        const f = t.bid ? t.bid.f%6+1 : 1;
        html+=(q<=total ? field('Quantity','partyQ',q,total)+field('Face','partyF',f,6)+button('bid',t.bid?'Raise bid':'Bid') : '')+
          (t.bid?button('call','Call liar'):'')+'<p>Raise the quantity or the face at the same quantity. A timeout costs one die.</p>';
      } else html+=button('hit','Hit')+button('stand','Stand');
    }
  }
  if (t.bid && !done) html+='<p>Bid · '+t.bid.q+' × '+t.bid.f+'</p>';
  return html+'<ul class="cas-log">'+t.log.slice(-8).reverse().map(l=>'<li>'+esc(l)+'</li>').join('')+'</ul>';
};
document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-party-cas]');
  if (!b) return;
  const k=b.dataset.partyCas;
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
