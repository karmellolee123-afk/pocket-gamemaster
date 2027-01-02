const test = require('node:test');
const assert = require('node:assert/strict');
const {webcrypto} = require('node:crypto');
const {loadApp} = require('./harness');
const wait = ms=>new Promise(r=>setTimeout(r,ms));
const apps=[], broadcasts=[], deliveries=[];
let dm,a,b,D,grant;
const coins = w=>w.Casino35.purseCp(w.App.ch);
const total = ()=>coins(a)+coins(b);
async function setup(id) {
  const app=await loadApp(), w=app.w;
  apps.push(app);
  Object.defineProperty(w.crypto,'subtle',{value:webcrypto.subtle});
  w.CSS ||= {escape:String};
  [...w.document.querySelectorAll('#modalRoot button')].find(x=>/sample/i.test(x.textContent))?.click();
  for(let i=0;i<60 && !w.App.ch;i++) await wait(50);
  w.Foundry.connected=true;
  w.Foundry.status={userId34:id,isGM:id==='dm'};
  w.Foundry.send=async m=>{
    if(m.type==='to-gm-result') await dm.DM35.fromPlayer({...m,fromUserId:id,fromName:id});
    return 1;
  };
  return w;
}
test.before(async()=>{
  ({grant}=await import('../foundry-module/pocket-gamemaster/scripts/permissions.mjs'));
  dm=await setup('dm'); a=await setup('a'); b=await setup('b');
  D=dm.Casino35;
  dm.Foundry.sendGM=async(p,to)=>{
    if(to==='all') broadcasts.push(structuredClone(p));
    else deliveries.push({to,p});
    for(const w of [a,b]) if(to==='all'||w.Foundry.status.userId34===to)
      w.Table35.onGrant(grant(structuredClone(p)),'DM');
    return {ok:true};
  };
});
test.after(()=>apps.forEach(app=>app.close()));
async function join(game,seconds=60) {
  D.host(game,seconds,5);
  await wait(10);
  for(const w of [a,b]) await w.Casino35.intent('join',{gp:2,pick:game==='wheel'?'red':'over'});
  await wait(15);
  assert.equal(D.dealing.seats.length,2);
}
test('private cups, challenge, one winner and a single 5% cut',async()=>{
  const before=total();
  await join('liar');
  assert.equal(total(),before-400);
  await D.control('start');
  await wait(60);
  for(const w of [a,b]) assert.match(w.Casino35.html(),/Your dice/);
  assert.deepEqual(deliveries.map(x=>x.to),['a','b']);
  assert.ok(deliveries.every(({p,to})=>p.casinoDice.userId===to && p.casinoDice.box.length>300));
  await b.Casino35.intent('bid',{q:2,f:3});
  assert.equal(D.dealing.bid,null);
  await a.Casino35.intent('bid',{q:10,f:6});
  await b.Casino35.intent('call');
  assert.equal(D.dealing.round,2);
  while(D.dealing.phase==='playing') await D.control('skip');
  await wait(20);
  assert.doesNotMatch(JSON.stringify(broadcasts),/"(dice|key|box|ticket|deck)"/);
  assert.equal(total(),before-20);
  const last=deliveries.at(-1);
  (last.to==='a'?a:b).Table35.onGrant(last.p,'DM');
  D.control('close');
  await wait(10);
  assert.equal(total(),before-20);
});
test('one dealer, hidden hole, pause and automatic stand, removal and closing refunds',async()=>{
  const before=total();
  const deck=D.deck;
  D.deck=()=>Array.from({length:52},()=>({k:'8',s:'♠'}));
  await join('bj',1);
  D.control('start');
  await wait(10);
  assert.equal(a.Casino35.live.dealer.cards.length,1);
  D.control('pause');
  await wait(1050);
  assert.equal(D.dealing.turn,'a');
  D.control('pause');
  await wait(1050);
  assert.equal(D.dealing.turn,'b');
  D.control('remove','a');
  D.control('close');
  await wait(20);
  assert.equal(total(),before);
  assert.equal(a.Casino35.live,null);
  D.deck=deck;
});
for(const game of ['ou','wheel']) test(game+' uses a single outcome and ignores player payouts',async()=>{
  const before=total();
  await join(game);
  dm.DM35.fromPlayer({fromUserId:'a',payload:{kind:'casino-move',tableId:D.dealing.id,move:'payout',value:{amount:999}}});
  assert.equal(total(),before-400);
  D.control('start');
  await wait(20);
  const seats=D.dealing.seats;
  assert.equal(seats[0].result,seats[1].result);
  assert.equal(D.dealing.log.filter(l=>/^(Spin|Roll)/.test(l)).length,1);
  D.control('next');
  await wait(10);
  const balance=total();
  await a.Casino35.intent('join',{gp:1,pick:game==='wheel'?'red':'over'});
  D.control('close');
  await wait(20);
  assert.equal(total(),balance);
});
test('the DM can hit or stand for the player whose turn it is, and the table view shows seats',async()=>{
  const before=total();
  const deck=D.deck;
  D.deck=()=>Array.from({length:52},()=>({k:'8',s:'♠'}));
  await join('bj');
  D.control('start');
  await wait(10);
  assert.equal(D.dealing.turn,'a');
  D.control('act-stand','b');
  assert.equal(D.dealing.turn,'a','only the player on turn');
  D.control('act-hit','a');
  assert.equal(D.dealing.seats[0].status,'Bust');
  assert.equal(D.dealing.turn,'b');
  const html=D.sharedView(D.dealing,true);
  assert.match(html,/pt-felt/);
  assert.match(html,/Hit for them/);
  assert.match(html,/only you can see|hole card hidden/i);
  await wait(10);
  assert.match(a.Casino35.html(),/pt-seat/);
  D.control('act-stand','b');
  await wait(10);
  assert.equal(D.dealing.phase,'settled');
  D.control('close');
  await wait(20);
  assert.ok(total()<=before);
  D.deck=deck;
});
test('a missed refund can be collected once after the DM closes',async()=>{
  const before=coins(a);
  D.host('ou');
  await wait(10);
  await a.Casino35.intent('join',{gp:1,pick:'seven'});
  const send=dm.Foundry.sendGM;
  dm.Foundry.sendGM=async(p,to)=>p.casinoPayout?{ok:true}:send(p,to);
  D.control('close');
  await wait(20);
  assert.equal(coins(a),before-100);
  dm.Foundry.sendGM=send;
  await a.Casino35.intent('sync');
  await wait(20);
  assert.equal(coins(a),before);
  assert.equal(a.Casino35.hasStake(),false);
});
test('the Foundry whitelist drops private fields and invalid values',()=>{
  const {casinoTable:t}=grant({casinoTable:{game:'bj',id:'x',phase:'playing',deck:[1],
    seats:[{userId:'a',bet:-10,dice:[6],cards:[{k:'A',s:'♠',secret:true},{k:'bad',s:'♥'}]}],
    deadline:Infinity,cut:11,log:['x'.repeat(500)]}});
  assert.equal(t.cut,0);
  assert.equal(t.deadline,0);
  assert.equal(t.log[0].length,180);
  assert.equal(t.seats[0].bet,0);
  assert.deepEqual(t.seats[0].cards,[{k:'A',s:'♠'}]);
  assert.ok(!('deck' in t) && !('dice' in t.seats[0]));
});
