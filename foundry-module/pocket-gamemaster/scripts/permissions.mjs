// Public campaign policy and reward transport. Foundry user documents supply authorization.
export const DEFAULTS=Object.freeze({alliedHp:true,alliedAc:false,alliedConditions:true,enemyInitiative:true,enemyConditions:true,enemyHealth:true,playerSharing:true});
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v);
const text=(v,max=2000)=>typeof v==='string'?v.slice(0,max):'';
const integer=(v,max=100000000)=>Number.isSafeInteger(v)&&v>=0&&v<=max?v:0;
export function policy(v){const o={...DEFAULTS};for(const k of Object.keys(o))if(typeof v?.[k]==='boolean')o[k]=v[k];return o;}
export function house(v){if(!plain(v))return null;const o={};for(const k of ['maxHp','fullRest','progressiveExhaustion','autoFastHealing'])if(typeof v[k]==='boolean')o[k]=v[k];if([-10,0,'-con'].includes(v.deathAt))o.deathAt=v.deathAt;for(const k of ['startingLevel','startingGold'])if(Number.isSafeInteger(v[k])&&v[k]>=0)o[k]=integer(v[k]);o.variants={};o.stacking={};for(const [k,x] of Object.entries(v.variants||{}).slice(0,80))if(/^[a-zA-Z0-9_-]{1,50}$/.test(k)&&!['__proto__','constructor','prototype'].includes(k)&&typeof x==='boolean')o.variants[k]=x;for(const [k,x] of Object.entries(v.stacking||{}).slice(0,80))if(/^[a-zA-Z0-9_-]{1,50}$/.test(k)&&!['__proto__','constructor','prototype'].includes(k)&&typeof x==='boolean')o.stacking[k]=x;return o;}
// Public reward data only. Never pass through arbitrary modifiers, scripts or DM notes.
function rewardStats(x,i){
  if(x.homebrew!==true)return i;
  const signed=v=>Number.isSafeInteger(v)&&Math.abs(v)<=1000?v:0;
  const amount=v=>Number.isFinite(v)&&v>=0?Math.min(v,1e6):0;
  const dice=v=>typeof v==='string' && /^(?:\d{1,2}d\d{1,4}|\d{1,5})(?:\s*[+-]\s*\d{1,4})?$/i.test(v.trim())?v.trim():'';
  i.homebrew=true;
  if(typeof x.bonusText==='string')i.bonusText=text(x.bonusText,1000);
  if(Array.isArray(x.customTags))i.customTags=x.customTags.slice(0,30).map(t=>text(t,60)).filter(Boolean);
  if(['common','uncommon','rare','very rare','legendary','artifact'].includes(x.rarity))i.rarity=x.rarity;
  if(x.ammo===true)i.ammo=true;
  if(plain(x.weapon)){
    const w=x.weapon;
    i.weapon={base:text(w.base,150)||i.name,dmg:dice(w.dmg),crit:text(w.crit,30),type:text(w.type,100)};
    for(const k of ['light','twoHanded','ranged','double','thrown','monk'])i.weapon[k]=w[k]===true;
  }
  if(plain(x.armor)&&['light','medium','heavy','shield'].includes(x.armor.kind)){
    const a=x.armor;
    i.armor={kind:a.kind,bonus:signed(a.bonus),maxDex:text(a.maxDex,16),acp:signed(a.acp),asf:text(a.asf,16)};
  }
  if(i.weapon||i.armor)i.enh=signed(x.enh);
  if(typeof x.img==='string'&&x.img.length<=50000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(x.img))i.img=x.img;
  if(i.enh>=1&&i.enh<=5&&Array.isArray(x.enchantments)){
    const allowed=i.weapon?['flaming','frost','shock','keen']:i.armor?.kind==='shield'?[]:['shadow','silent','slick'];
    i.enchantments=[...new Set(x.enchantments.slice(0,7).filter(k=>allowed.includes(k)))];
    if(Number.isFinite(x.baseGp))i.baseGp=amount(x.baseGp);
  }
  if(plain(x.container))i.container={cap:amount(x.container.cap),extradim:x.container.extradim===true};
  if(plain(x.use)){
    const buff=text(x.use.buff,60);
    i.use={heal:dice(x.use.heal),buff:/^[a-z][a-z0-9-]*$/.test(buff)?buff:'',text:text(x.use.text,2000)};
  }
  if(plain(x.charges)&&integer(x.charges.max,10000))
    i.charges={max:x.charges.max,cur:Math.min(x.charges.max,integer(x.charges.cur,10000))};
  return i;
}
export function grant(p){if(!plain(p)||p.houseRules)return null;const o={};
// Public party ledger. Receipts go to the requesting player only.
const ledger=p.partyLedger;
const shortList=(a,n)=>Array.isArray(a)?a.slice(0,n):[];
if(plain(ledger)&&text(ledger.id,60)){
  const poll=ledger.poll;
  o.partyLedger={
    shares:Object.fromEntries(Object.entries(plain(ledger.shares)?ledger.shares:{}).filter(([k])=>/^u-[a-zA-Z0-9_-]{1,64}$/.test(k)).slice(0,100).map(([k,v])=>[k,integer(v,1e8)])),
    id:text(ledger.id,60), revision:integer(ledger.revision),balance:integer(ledger.balance,1e9),
    poll:plain(poll)&&text(poll.id,60)?{id:text(poll.id,60),item:text(poll.item,60),question:text(poll.question,140),
      closed:poll.closed===true,choices:shortList(poll.choices,8).filter(plain).map(c=>({label:text(c.label,60),count:integer(c.count,1000)}))}:null,
    jobs:shortList(ledger.jobs,40).filter(plain).map(j=>({
      id:text(j.id,60),name:text(j.name,100),player:text(j.player,64),skill:text(j.skill,40),
      done:integer(j.done,10),steps:integer(j.steps,10),turn:integer(j.turn,1000),
      paused:j.paused===true,brief:text(j.brief,400),last:text(j.last,100)
    })),
    merchants:shortList(ledger.merchants,50).filter(m=>plain(m)&&text(m.name,120).trim()&&['any','pp','gp','sp','cp'].includes(m.coin))
      .map(m=>({name:text(m.name,120),coin:m.coin,greeting:text(m.greeting,180)})),
    wares:shortList(ledger.wares,50).filter(i=>plain(i)&&text(i.merchant,120).trim()&&text(i.id,60)&&Number.isSafeInteger(i.price)&&i.price>=0&&i.price<=1e8)
      .map(i=>({id:text(i.id,60),merchant:text(i.merchant,120),desc:text(i.desc,500),rarity:text(i.rarity,20),name:text(i.name,80),qty:integer(i.qty,10000),price:i.price})),
    stock:shortList(ledger.stock,50).filter(plain).map(i=>({id:text(i.id,60),name:text(i.name,80),
      desc:text(i.desc,500),cost:text(i.cost,40),wt:text(i.wt,40),price:integer(i.price,1e8),qty:integer(i.qty,10000),reserved:text(i.reserved,64)})),
    log:shortList(ledger.log,20).map(l=>text(l,180)),closed:shortList(ledger.closed,16).map(l=>text(l,32))
  };
}
const appraisal=p.appraisal;
if(plain(appraisal)&&text(appraisal.ticket,60)&&text(appraisal.userId,64)){
  o.appraisal={ticket:text(appraisal.ticket,60),userId:text(appraisal.userId,64),id:text(appraisal.id,60),
    result:text(appraisal.result,800),untrained:appraisal.untrained===true};
}
const receipt=p.partyReceipt;
if(plain(receipt)&&text(receipt.ticket,60)&&text(receipt.userId,64)){
  o.partyReceipt={ticket:text(receipt.ticket,60),userId:text(receipt.userId,64),accepted:receipt.accepted===true};
}
// a check the DM asks for: secret (the player never sees it) or a group check everyone rolls in their own app
const ck=p.check||p.secretCheck;if(plain(ck)&&text(ck.stat,60)){o.check={id:text(ck.id,60)||String(Date.now()),stat:text(ck.stat,60),label:text(ck.label,80),secret:!!(ck.secret||p.secretCheck),dc:integer(ck.dc,99)||null};}
// a quest the DM hands the party
if(plain(p.quest)&&text(p.quest.title,150)){o.quest={id:text(p.quest.id,60),title:text(p.quest.title,150),notes:text(p.quest.notes,4000),giver:text(p.quest.giver,80),reward:text(p.quest.reward,300),steps:Array.isArray(p.quest.steps)?p.quest.steps.slice(0,30).map(x=>text(x,200)).filter(Boolean):[]};}
// a loot pile the party can claim from (items only shown; each claim is checked by the GM's app)
if(plain(p.lootPile)&&text(p.lootPile.id,60)){o.lootPile={id:text(p.lootPile.id,60),title:text(p.lootPile.title,120),closed:!!p.lootPile.closed,items:Array.isArray(p.lootPile.items)?p.lootPile.items.slice(0,60).filter(x=>plain(x)&&text(x.name,150)).map(x=>({key:text(x.key,60),name:text(x.name,150),qty:integer(x.qty,10000)||1,desc:text(x.desc,600),claimedBy:text(x.claimedBy,80)})):[]};}
// a casino table the DM opens (name, bet limits, which games, the house setting)
if(plain(p.casino)){const cs=p.casino,edges=['generous','standard','stingy'],ids=['bj','ou','wheel','liar','monte'];o.casino={id:text(cs.id,60),open:!!cs.open,name:text(cs.name,80)||'The table',min:Math.max(0,Math.min(1e6,Number(cs.min)||0)),max:Math.max(0,Math.min(1e7,Number(cs.max)||0)),edge:edges.includes(cs.edge)?cs.edge:'standard',games:Array.isArray(cs.games)?cs.games.filter(g=>ids.includes(g)):ids,solo:cs.solo!==false};}
// Build public snapshots field by field. Never forward the dealer's deck or seat secrets.
const t = p.casinoTable;
const money = n => integer(n, 5e10);
const list = (a, n) => Array.isArray(a) ? a.slice(0, n) : [];
const cards = a => list(a, 21).filter(c => plain(c) &&
  ['A','2','3','4','5','6','7','8','9','10','J','Q','K'].includes(c.k) &&
  ['♠','♥','♦','♣'].includes(c.s)).map(({k,s}) => ({k,s}));
if (plain(t) && text(t.id,60) && ['bj','liar','ou','wheel'].includes(t.game) &&
    ['betting','playing','settled','closed'].includes(t.phase)) {
  o.casinoTable = {
    id:text(t.id,60), game:t.game, phase:t.phase, round:integer(t.round), turn:text(t.turn,64),
    seq:integer(t.seq), paused:t.paused===true, deadline:integer(t.deadline,Number.MAX_SAFE_INTEGER),
    min:integer(t.min,1e9), max:integer(t.max,1e9), cut:integer(t.cut,10),
    edge:['generous','stingy'].includes(t.edge)?t.edge:'standard',
    seats:list(t.seats,12).filter(plain).map(s=>({
      userId:text(s.userId,64), name:text(s.name,80), bet:integer(s.bet,1e9),
      status:text(s.status,30), cards:cards(s.cards), remaining:integer(s.remaining,5),
      result:text(s.result,100)
    })),
    dealer:{cards:cards(t.dealer?.cards)}, pot:money(t.pot),
    log:list(t.log,24).map(l=>text(l,180)), bid:plain(t.bid)?{q:integer(t.bid.q,60),f:integer(t.bid.f,6)}:null
  };
}
for (const key of ['casinoDice','casinoPayout']) {
  const v=p[key];
  if (!plain(v) || !text(v.id,60) || !text(v.ticket,60) || !text(v.userId,64)) continue;
  const base={id:text(v.id,60),ticket:text(v.ticket,60),userId:text(v.userId,64),round:integer(v.round)};
  if (key==='casinoDice' && text(v.box,400)) o[key]={...base,box:text(v.box,400)};
  if (key==='casinoPayout' && money(v.amount)===v.amount) o[key]={...base,amount:v.amount,refund:v.refund===true};
}
if(Number.isFinite(p.inspiration))o.inspiration=Math.max(-20,Math.min(20,Math.trunc(p.inspiration)));
if(p.note)o.note=text(p.note,4000);if(p.xp)o.xp=integer(p.xp);if(p.level===true)o.level=true;if(plain(p.coins)){o.coins={};for(const k of ['pp','gp','sp','cp'])if(integer(p.coins[k]))o.coins[k]=p.coins[k];}if(Array.isArray(p.items)){o.items=p.items.slice(0,30).filter(x=>plain(x)&&text(x.name,150)).map(x=>{const i={name:text(x.name,150),desc:text(x.desc,6000),qty:integer(x.qty,10000)||1,weight:Number.isFinite(x.weight)&&x.weight>=0?Math.min(x.weight,1e6):0};for(const k of ['srd','srdId','kind','slot','base','category'])if(typeof x[k]==='string')i[k]=text(x[k],150);for(const k of ['price','cost'])if(Number.isFinite(x[k])&&x[k]>=0)i[k]=Math.min(x[k],1e8);if(typeof x.value==='string')i.value=text(x.value,100);return rewardStats(x,i);});}if(plain(p.rest)&&['rest','dawn'].includes(p.rest.kind))o.rest={kind:p.rest.kind,hours:Math.min(24,integer(p.rest.hours)||8)};if(plain(p.unlock)){o.unlock={id:text(p.unlock.id,150),name:text(p.unlock.name,150),choice:text(p.unlock.choice,150),text:text(p.unlock.text,4000)};}if(plain(p.boon)&&text(p.boon.name,150))o.boon={name:text(p.boon.name,150),text:text(p.boon.text,4000),oaths:Array.isArray(p.boon.oaths)?p.boon.oaths.slice(0,10).map(x=>text(x,400)):[]};if(plain(p.adjust)&&['str','dex','con','int','wis','cha'].includes(p.adjust.ability)&&Number.isSafeInteger(p.adjust.score)&&p.adjust.score>=1&&p.adjust.score<=1000&&text(p.adjust.character,150))o.adjust={ability:p.adjust.ability,score:p.adjust.score,character:text(p.adjust.character,150)};if(plain(p.condition32)&&text(p.condition32.character,150)&&/^[a-z][a-z_-]{0,79}$/.test(p.condition32.condition||'')&&!['dead','fatal_exhaustion'].includes(p.condition32.condition)&&typeof p.condition32.approved==='boolean')o.condition32={character:text(p.condition32.character,150),condition:p.condition32.condition,approved:p.condition32.approved};if(plain(p.downtime)&&integer(p.downtime.days,3650))o.downtime={days:integer(p.downtime.days,3650),travel:p.downtime.travel===true};return Object.keys(o).length?o:null;}
export function publicSheet(s){if(!plain(s))return null;const o={name:text(s.name,150),img:text(s.img,400),level:integer(s.level,1000)||null};for(const k of ['hp','max','temp','ac'])if(Number.isFinite(s[k]))o[k]=Math.max(-1e9,Math.min(1e9,s[k]));o.conditions=Array.isArray(s.conditions)?s.conditions.slice(0,50).map(x=>text(x,80)):[];o.pools=Array.isArray(s.pools)?s.pools.slice(0,20).filter(plain).map(x=>({name:text(x.name,60),abbr:text(x.abbr,12),cur:Number.isFinite(x.cur)?Math.max(-1e9,Math.min(1e9,x.cur)):0,max:Number.isFinite(x.max)?Math.max(0,Math.min(1e9,x.max)):0,color:/^#[0-9a-f]{3,8}$/i.test(String(x.color||''))?x.color:''})):[];if(plain(s.skills)){o.skills={};for(const [k,v] of Object.entries(s.skills).slice(0,29))if(Number.isFinite(v))o.skills[text(k,40)]=Math.max(-999,Math.min(999,Math.round(v)));}return o;}
export function health(hp,max){if(!Number.isFinite(hp)||!Number.isFinite(max)||max<=0)return '';const n=hp/max;return n<=0?'Down':n>=1?'Uninjured':n>=.75?'Lightly wounded':n>=.5?'Wounded':n>=.25?'Heavily wounded':'Near death';}
export function validCommand(owner,author,c,recipient,seen){return !!(owner?.isGM&&owner.id===author&&plain(c)&&typeof c.id==='string'&&c.id.length<=100&&!seen.has(c.id)&&(c.to==='all'||c.to===recipient)&&grant(c.payload));}

export function parseRecord(v){try{return typeof v==='string'?JSON.parse(v):null;}catch{return null;}}
export function sheetForPolicy(v,p){const s=publicSheet(v);if(!s)return null;if(!p.alliedHp){for(const k of ['hp','max','temp'])delete s[k];delete s.pools;}if(!p.alliedAc)delete s.ac;if(!p.alliedConditions)delete s.conditions;return s;}
