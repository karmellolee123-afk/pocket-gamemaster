// One ledger per Foundry world and GM. Requests are replayable, settlements are not.
(() => {
  'use strict';
  const T = (window.SessionTable = {}),
    F = window.Foundry,
    E = window.Engine,
    A = window.App;
  const uid = () => E.uid('ledger') + E.uid('t');
  const esc = (x) => window.UI.esc(String(x == null ? '' : x));
  const scope = () => JSON.stringify([F.status.url, F.status.world, F.status.userId34]);
  const key = () => 'party-v1-' + scope();
  const mine = () => F.status.userId34;
  const host = () => F.connected && F.status.isGM;
  const cp = (n) => Casino35.cpText(n);
  // Only plain, loose supplies can be represented by this schema. Magical gear,
  // charged items, worn equipment and containers stay on the full trading path.
  const supplies = () =>
    A.ch.d35?.gear.items.filter(
      (i) =>
        i.name &&
        i.name.length <= 80 &&
        Number.isInteger(i.qty || 1) &&
        (i.qty || 1) > 0 &&
        (i.qty || 1) <= 10000 &&
        Object.keys(i).every(
          (k) => ['id', 'qty', 'name', 'cost', 'wt', 'weight', 'desc', 'history'].includes(k) || !i[k],
        ) &&
        String(i.desc || '').length <= 500 &&
        String(i.cost || '').length <= 40 &&
        String(i.wt || i.weight || '').length <= 40,
    ) || [];
  const validMoney = (n) => Number.isSafeInteger(n) && n > 0 && n <= 1e8;
  const save = (t) => localStorage.setItem(key(), JSON.stringify(t));
  function read() {
    const raw = localStorage.getItem(key());
    if (raw) return JSON.parse(raw);
    const t = {
      id: uid(),
      revision: 0,
      stock: [],
      log: [],
      balance: 0,
      poll: null,
      closed: [],
      receipts: {},
      shares: {},
    };
    save(t);
    return t;
  }
  let remote, remoteScope;
  const current = () => (host() ? read() : remoteScope === scope() ? remote : null);
  T.closed = () => (F.connected ? current()?.closed || [] : []);
  // The DM's world ledger owns stock, sales and private discoveries.
  const units = { pp:1000, gp:100, sp:10, cp:1 };
  const rules = { any:'All coins · change given', pp:'Platinum only', gp:'Gold only', sp:'Silver only', cp:'Copper only' };
  const normalize = name => String(name || '').trim().normalize('NFC').toLowerCase();
  const merchantFor = (t,name) => t.merchants?.find(m => normalize(m.name) === normalize(name));
  const present = name => !!F.connected && !!F.map?.sceneId &&
    F.map.tokens.some(x => !x.pc && !x.hidden && normalize(x.name) === normalize(name));
  const openShop = (t,name) => !!merchantFor(t,name)?.open && present(name) && !t.closed?.includes('Marketplace');
  const purse = c => Object.keys(units).map(k => (c[k] || 0)+' '+k).join(' · ');
  const priceText = (amount,rule) => rule==='any'?cp(amount):(amount/units[rule])+' '+rule;
  T.quote = (coins,amount,rule='any') => {
    if (!Object.hasOwn(rules,rule) || (!validMoney(amount) && amount !== 0)) return null;
    const next = {};
    for (const k of Object.keys(units)) {
      const n = coins[k] ?? 0;
      if (!Number.isSafeInteger(n) || n < 0) return null;
      next[k]=n;
    }
    if (rule !== 'any') {
      const count=amount/units[rule];
      if (!Number.isInteger(count) || next[rule]<count) return null;
      next[rule]-=count;
      return next;
    }
    let due=amount;
    for (const [k,value] of Object.entries(units)) {
      const used=Math.min(next[k],Math.floor(due/value));
      due-=used*value;
      next[k]-=used;
    }
    if (due) {
      const coin=Object.keys(units).reverse().find(k=>next[k] && units[k]>due);
      if (!coin) return null;
      next[coin]--;
      UX35.addCoins(next,Casino35.cpCoins(units[coin]-due));
    }
    return next;
  };
  const visibleShops = t => (t?.merchants || []).filter(m=>openShop(t,m.name));
  T.shopLabel = () => {
    if (!F.connected) return 'No shops available';
    const shops=visibleShops(current());
    return shops.length===1 ? shops[0].name+'’s Shop' : shops.length ? 'Shops ('+shops.length+')' : 'No shops available';
  };
  function redrawShop(){
    document.querySelectorAll('[data-w3-shop]').forEach(b=>{b.textContent=T.shopLabel();});
  }
  let lastMap='';
  T.mapChanged = () => {
    const sig=JSON.stringify([scope(),F.status.session34,F.map?.sceneId,F.map?.tokens?.filter(x=>!x.pc&&!x.hidden).map(x=>x.name)]);
    if(sig===lastMap)return;
    lastMap=sig;
    if (!F.connected) { remote=null; remoteScope=null; }
    redrawShop();
    SessionBook.refresh();
    if (!F.connected || !A.ch) return;
    if (host()) {
      if(localStorage.getItem(key()) && read().merchants?.length) publish(read());
    } else if (!current()) sendPlayer({op:'shops'}).catch(()=>{});
  };
  const skillReady = () => Number(A.ch?.d35?.skills?.appraise?.ranks)>=1;
  T.canAppraise = item => !!(F.connected && !host() && F.canSync34() && skillReady() &&
    item?.shopTicket && item.shopScope===scope() && !item.appraisal);
  T.appraise = async id => {
    const item=A.ch?.d35?.gear.items.find(x=>x.id===id);
    if (!T.canAppraise(item))return false;
    return sendPlayer({op:'appraise',id:item.shopLedger,ticket:item.shopTicket});
  };
  function appraisal(t,userId,p){
    if (typeof p.ticket!=='string') return;
    const sale=t.sales?.[userId+':'+p.ticket];
    if (!sale) return;
    const bonus=F.party.find(x=>x.active&&x.userId===userId)?.skills?.Appraise;
    const answer={userId,ticket:p.ticket,id:t.id};
    if (!Number.isInteger(bonus) || Math.abs(bonus)>999)
      return send({appraisal:{...answer,untrained:true}},userId);
    if (!sale.result) {
      sale.roll=1+Math.floor(Math.random()*20);
      sale.bonus=bonus;
      sale.result=sale.secret && sale.roll+bonus>=sale.dc ? sale.secret : 'No hidden properties identified.';
      save(t);
    }
    return send({appraisal:{...answer,result:sale.result}},userId);
  }
  function receiveAppraisal(a){
    if(a.userId!==mine() || !skillReady())return;
    if(a.untrained)return UI.toast({text:'Sync your Appraise skill with the DM first.'});
    const item=A.ch?.d35?.gear.items.find(i=>i.shopScope===scope()&&i.shopTicket===a.ticket&&i.shopLedger===a.id);
    if(!item || !a.result || item.appraisal)return;
    A.act('Appraised '+item.name,(ev,ch)=>{
      const it=ch.d35.gear.items.find(i=>i.id===item.id);
      it.appraisal=a.result;
      it.desc=[it.desc,'Appraisal: '+a.result].filter(Boolean).join('\n');
      E.log(ch,it.name+' · '+a.result,'gold');
    });
    UI.toast({text:'Appraisal · '+item.name,sub:a.result});
  }
  T.jobsView=({btn,line,card,field,esc,dm})=>{
    if(!F.connected)return card('Craft commissions','Link Foundry to receive commissions.');
    if(host()&&!dm())return '';
    const t=current();
    if(!t)return btn('party-shops','Check for assignments');
    const members=F.party.filter(x=>x.active&&!x.isGM&&x.userId);
    const choices=members.flatMap(x=>Object.keys(x.skills||{}).filter(k=>/^Craft(?: |$)/.test(k))
      .map(k=>'<option value="'+esc(JSON.stringify([x.userId,k]))+'">'+esc((x.name||x.user)+' · '+k)+'</option>'));
    const jobs=(t.jobs||[]).filter(j=>host()||j.player===mine());
    return (host()?card('Assign a commission',choices.length?
      '<label>Crafter and skill<select id="crafter">'+choices.join('')+'</select></label>'+
      field('jobname','Item or task')+field('brief','Materials, deadline and reward')+
      field('jobdc','Hidden DC',15,'number')+field('steps','Successful stages required',1,'number')+
      btn('party-commission','Assign job'):'No trained crafters linked. Add a full rank in a Craft skill and sync.'):'')+
      card('Commissions',jobs.map(j=>line('<b>'+esc(j.name)+'</b> · '+esc(j.skill)+' · '+j.done+'/'+j.steps+
        (host()?' · '+esc(F.party.find(x=>x.userId===j.player)?.name||j.player)+' · DC '+j.dc:'')+
        '<p>'+esc(j.brief)+'</p>'+esc(j.last||''), (j.done===j.steps?'Complete':j.paused?
          (host()?btn('party-resume','Allow retry',j.id):'Waiting for DM'):host()?'Assigned':
          btn('party-work','Attempt stage',j.id))+(host()?btn('party-archive','Archive',j.id):''))).join('')||
        'No commissions yet.')+'<p>Each stage is a DM roll. Agree on materials and rewards separately.</p>';
  };
  T.dmShops = () => {
    const h='<section class="s35-card"><h3>NPC shops</h3>';
    if(!host())return h+'<p>Connect to Foundry as GM to manage this world’s merchants.</p></section>';
    const t=read();
    return h+'<p>Match the exact token name. Returning NPCs keep their stock across scenes.</p>'+
      '<button class="btn primary" data-session-open="Shop">Manage shops</button> <button class="btn" data-session-open="Guide">Guide</button> <button class="btn" data-session-open="Jobs">Craft commissions</button>'+
      (t.merchants||[]).map(m=>'<p><b>'+UI.esc(m.name)+'</b> · '+rules[m.coin]+' · '+
        (!m.open?'Closed':openShop(t,m.name)?'On scene':'Away')+' · '+
        t.stock.filter(i=>i.merchant===m.name).reduce((n,i)=>n+i.qty,0)+' units</p>').join('')+
      '<h3>Recent sales</h3>'+Object.values(t.sales||{}).slice(-15).reverse().map(s=>
        '<p>'+UI.esc(s.merchant+' · '+s.buyer+' · '+s.qty+' × '+s.name+' · '+cp(s.amount))+
        (s.roll?' · Appraise '+s.roll+' + '+s.bonus+' vs DC '+s.dc:'')+'</p>').join('')+'</section>';
  };
  T.shopView = ({btn,line,card,field,esc,dm})=>{
    const button=(k,label,id='')=>btn('party-'+k,label,id);
    if(host() && !dm())return card('Shops','Enable Game Master mode to manage stock.');
    if(!F.connected)return card('No shops available','Link Foundry and visit a merchant on the map.');
    const t=current();
    if (!host() && A.ch.partyPending?.char===A.ch.id)
      return card('Waiting for the DM',esc(A.ch.partyPending.name||'Transfer')+' '+button('retry','Check receipt'));
    if(!t)return card('No shops available',button('shops','Check again'));
    const merchants=host()?t.merchants||[]:visibleShops(t);
    const shopCards=merchants.map(m=>{
      const items=t.stock.filter(i=>i.merchant===m.name);
      const contents='<p>'+esc(m.greeting||'')+'</p><b>'+rules[m.coin]+'</b>'+
        (host()?button('toggle-shop',m.open?'Close shop':'Reopen',m.name):'')+
        items.map(i=>{
          const summary='<b>'+esc(i.name)+'</b> · '+esc(i.rarity)+' · '+priceText(i.price,m.coin)+
            ' · '+i.qty+' left<br>'+esc(i.desc||'');
          if(host())return line(summary+(i.secret?'<br>DM only · DC '+i.dc+' · '+esc(i.secret):''),
            button('restock','Restock',i.id)+button('remove','Remove',i.id));
          if(!i.qty)return line(summary,'Sold out');
          return '<div data-offer="'+esc(i.id)+'">'+line(summary,
            '<label>Quantity<input type="number" min="1" max="'+i.qty+'" value="1" id="count-'+esc(i.id)+'"></label>'+
            button('purchase','Buy',i.id))+'<small data-price></small></div>';
        }).join('');
      return card(m.name+'’s Shop',contents+(items.length?'':'<p>No stock yet.</p>'));
    }).join('');
    if(!host()) return (shopCards?'<p>Your purse · '+purse(A.ch.d35?.gear.coins||{})+'</p>'+shopCards:
      card('No shops available','Visit an open merchant on the map. '+button('shops','Check again')));
    const options=list=>list.map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join('');
    return '<div class="grid">'+card('Merchant settings',
      '<label>NPC token name<input id="merchant" maxlength="120" list="shop-names"></label>'+
      '<datalist id="shop-names">'+options([...new Set([...merchants.map(m=>m.name),...(F.map?.tokens||[]).filter(x=>!x.pc).map(x=>x.name)])])+'</datalist>'+
      field('greeting','Greeting')+'<label>Accepted coins<select id="coin">'+Object.entries(rules).map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join('')+
      '</select></label><small>Use the same name to update an existing shop. Single-coin prices must be payable exactly.</small>'+button('merchant','Save merchant'))+
      (merchants.length?card('Add merchandise','<label>Shop<select id="seller">'+options(merchants.map(m=>m.name))+'</select></label>'+
        field('item','Item name')+field('desc','Public description')+
        '<label>Rarity<select id="rarity">'+options(['Common','Uncommon','Rare','Very rare','Legendary'])+'</select></label>'+
        field('cost','Price in gp · 0.01 gp = 1 cp','0','number')+field('qty','Stock',1,'number')+
        field('days','Restock interval in game days · 0 for manual',0,'number')+
        field('secret','Private discovery or enchantment')+field('dc','Hidden Appraise DC',15,'number')+
        button('ware','Add item')):'')+(merchants.length?T.srdPickCard(options(merchants.map(m=>m.name)),button):'')+'</div>'+shopCards;
  };
  /* the DM picks many items at once from the rulebook (gear, weapons, armour, magic items) */
  const SRD_KINDS={goods:'Gear',weapons:'Weapons',armor:'Armour',magicItems:'Magic items'};
  T._sel = T._sel || new Map();
  T._seen = T._seen || new Map();
  const srdGp = x=>{ const raw=String(x.cost||x.price||''); if(/^\s*\+/.test(raw)||/bonus/i.test(raw))return null; const m=/([\d,.]+)\s*(pp|gp|sp|cp)/i.exec(raw); return m?Number(m[1].replace(/,/g,''))*({pp:10,gp:1,sp:.1,cp:.01})[m[2].toLowerCase()]:null; };
  const rarityFor = (kind,gp)=>kind!=='magicItems'?'Common':gp<16000?'Uncommon':gp<50000?'Rare':gp<200000?'Very rare':'Legendary';
  T.srdList = (q,cat)=>{
    const S=window.SRD; if(!S)return [];
    const words=String(q||'').toLowerCase().split(/\s+/).filter(Boolean), out=[];
    for(const k of Object.keys(SRD_KINDS)){
      if(cat&&cat!==k)continue;
      for(const x of S.list(k)||[]){
        const gp=srdGp(x); if(gp==null||gp<=0)continue;
        const hay=(x.name+' '+(x.group||'')+' '+(x.kind||'')).toLowerCase();
        if(words.every(w=>hay.includes(w)))out.push({id:k+':'+(x.id||x.name),kind:k,name:x.name,gp,group:x.group||SRD_KINDS[k],desc:String(x.text||x.desc||x.note||'').replace(/\s+/g,' ').slice(0,300)});
      }
    }
    const q1=words.join(' '), rank=x=>{const n=x.name.toLowerCase();return (n===q1?0:n.startsWith(q1)?1:new RegExp('\\b'+q1.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).test(n)?2:3)+(/cursed|^[–-]/i.test(x.name+' '+x.group)&&!/curse/.test(q1)?4:0);};
    const shown=out.sort((a,b)=>rank(a)-rank(b)||a.gp-b.gp||a.name.localeCompare(b.name)).slice(0,80);
    for(const x of shown)T._seen.set(x.id,x);
    return shown;
  };
  const gpText = gp=>gp>=1?(Math.round(gp*100)/100).toLocaleString()+' gp':gp>=.1?Math.round(gp*10)+' sp':Math.round(gp*100)+' cp';
  T.srdRows = (q,cat)=>{
    const list=T.srdList(q,cat);
    if(!window.SRD)return '<p class="hint">The rulebook isn’t loaded.</p>';
    if(!list.length)return '<p class="hint">Nothing matches.</p>';
    return list.map(x=>{const on=T._sel.has(x.id);return '<label class="srd-row'+(on?' on':'')+'"><input type="checkbox" data-srd-pick="'+esc(x.id)+'"'+(on?' checked':'')+'><span><b>'+esc(x.name)+'</b><small>'+esc(x.group)+'</small></span><em>'+gpText(x.gp)+'</em></label>';}).join('');
  };
  T.srdSelHtml = ()=>{
    if(!T._sel.size)return '<p class="hint">Tick items above. You can set how many of each here.</p>';
    return [...T._sel.values()].map(x=>'<div class="srd-sel"><b>'+esc(x.name)+'</b><span>'+gpText(x.gp)+'</span><label>Stock <input type="number" min="1" max="10000" value="'+x.qty+'" data-srd-qty="'+esc(x.id)+'"></label><button type="button" class="mini-btn" data-srd-drop="'+esc(x.id)+'" aria-label="Remove">×</button></div>').join('');
  };
  T.srdPickCard = (shopOptions,button)=>{
    const S=window.SRD; if(S)Promise.all(Object.keys(SRD_KINDS).map(k=>S.load(k).catch(()=>null))).then(()=>{const r=document.getElementById('srdResults');if(r&&r.dataset.loaded!=='1'){r.dataset.loaded='1';r.innerHTML=T.srdRows(document.getElementById('srdQ')?.value,document.getElementById('srdCat')?.value);}});
    return '<section class="card srd-pick"><h3>Add from the rulebook</h3>'+
      '<div class="srd-bar"><input id="srdQ" type="search" placeholder="Search: longsword, potion, cloak…" autocomplete="off"><select id="srdCat"><option value="">Everything</option>'+Object.entries(SRD_KINDS).map(([k,l])=>'<option value="'+k+'">'+l+'</option>').join('')+'</select></div>'+
      '<div id="srdResults" class="srd-results">'+T.srdRows('', '')+'</div>'+
      '<h4>Picked (<span id="srdCount">'+T._sel.size+'</span>)</h4><div id="srdSel">'+T.srdSelHtml()+'</div>'+
      '<div class="srd-opts"><label>Shop<select id="srdSeller">'+shopOptions+'</select></label><label>Price % of the book price<input id="srdRate" type="number" min="1" max="1000" value="100"></label><label>Restock every (game days, 0 = manual)<input id="srdDays" type="number" min="0" max="365" value="0"></label></div>'+
      button('srd-add','Add picked items')+' '+button('srd-clear','Clear picks')+
      '<small style="display:block;margin-top:6px">Prices round up to coins the shop accepts. Up to 50 items per world.</small></section>';
  };
  const srdRefresh=()=>{const c=document.getElementById('srdCount');if(c)c.textContent=T._sel.size;const s=document.getElementById('srdSel');if(s)s.innerHTML=T.srdSelHtml();};
  document.addEventListener('input',e=>{
    if(e.target.id==='srdQ'||e.target.id==='srdCat'){const r=document.getElementById('srdResults');if(r)r.innerHTML=T.srdRows(document.getElementById('srdQ')?.value,document.getElementById('srdCat')?.value);}
    const q=e.target.dataset&&e.target.dataset.srdQty; if(q&&T._sel.has(q)){T._sel.get(q).qty=Math.max(1,Math.min(10000,Math.floor(Number(e.target.value)||1)));}
  });
  document.addEventListener('change',e=>{
    const id=e.target.dataset&&e.target.dataset.srdPick; if(!id)return;
    if(e.target.checked){const x=T._seen.get(id);if(x)T._sel.set(id,Object.assign({qty:1},x));}
    else T._sel.delete(id);
    e.target.closest('.srd-row')?.classList.toggle('on',e.target.checked); srdRefresh();
  });
  document.addEventListener('click',e=>{const d=e.target.closest&&e.target.closest('[data-srd-drop]');if(!d)return;T._sel.delete(d.dataset.srdDrop);const cb=document.querySelector('[data-srd-pick="'+CSS.escape(d.dataset.srdDrop)+'"]');if(cb){cb.checked=false;cb.closest('.srd-row')?.classList.remove('on');}srdRefresh();});
  T.updateQuotes = dialog=>{
    if(host()||!F.connected)return;
    const t=current();
    for(const el of dialog.querySelectorAll('[data-offer]')){
      const i=t?.stock.find(x=>x.id===el.dataset.offer);
      const n=Number(el.querySelector('input').value);
      const m=i&&merchantFor(t,i.merchant);
      const total=n*i?.price;
      const next=m && openShop(t,m.name) && Number.isInteger(n) && n>=1 && n<=i.qty && A.ch?.d35 &&
        T.quote(A.ch.d35.gear.coins,total,m.coin);
      el.querySelector('button').disabled=!next;
      el.querySelector('[data-price]').textContent=next?
        'Total '+priceText(total,m.coin)+' · After purchase: '+purse(next):
        !Number.isInteger(n)||n<1||n>i?.qty?'Check quantity.':'Not enough accepted coins or shop unavailable.';
    }
  };
  T.fillMerchant = dialog=>{
    if(!host())return;
    const m=merchantFor(read(),dialog.querySelector('#merchant').value);
    dialog.querySelector('#coin').value=m?.coin||'any';
    dialog.querySelector('#greeting').value=m?.greeting||'';
  };
  let outbox = Promise.resolve();
  function send(payload, to = 'all') {
    // Each command replaces the same Foundry user flag. Serialize and scope it.
    const origin = scope();
    outbox = outbox
      .then(async () => {
        if (!host() || scope() !== origin) return;
        const result = await F.sendGM(payload, to);
        if (!result?.ok) throw Error('Link failure');
      })
      .catch(() => UI.toast({ text: 'Delivery failed. Reopen Party and retry.', kind: 'warn' }));
    return outbox;
  }
  T.restock = (t, time) => {
    if (!Number.isFinite(time)) return false;
    let changed = false;
    for (const item of t.stock) {
      if (item.period && time >= item.due) {
        item.qty = item.initial;
        item.due += item.period * (1 + Math.floor((time - item.due) / item.period));
        changed = true;
      }
    }
    return changed;
  };
  T.onTime = (time) => {
    try {
      if (!host() || !localStorage.getItem(key())) return;
      const t = read();
      if (T.restock(t, time)) publish(t);
    } catch (e) {
      UI.toast({ text: 'Party ledger unavailable', sub: e.message, kind: 'warn' });
    }
  };
  function publish(t) {
    t.revision++;
    t.log = t.log.slice(-20);
    save(t);
    SessionBook.refresh();
    const { id, revision, balance, log, closed } = t;
    redrawShop();
    const stock = t.stock.filter(i=>!i.merchant).map(({ id, name, price, qty, reserved, desc, cost, wt }) => ({
      id,
      name,
      price,
      qty,
      reserved,
      desc,
      cost,
      wt,
    }));
    const poll = t.poll ? { ...t.poll } : null;
    if (poll) delete poll.votes;
    const jobs=(t.jobs||[]).map(({id,name,player,skill,done,steps,turn,paused,brief,last})=>
      ({id,name,player,skill,done,steps,turn,paused,brief,last}));
    const merchants=visibleShops(t).map(({name,coin,greeting})=>({name,coin,greeting}));
    const wares=t.stock.filter(i=>i.merchant && openShop(t,i.merchant)).map(
      ({id,name,merchant,qty,price,rarity,desc})=>({id,name,merchant,qty,price,rarity,desc}));
    return send({ partyLedger: { id, revision, balance, jobs, merchants, wares, stock, log, closed, poll, shares: t.shares } });
  }
  T.request = async (m) => {
    if (!host() || !localStorage.getItem(key())) return;
    const userId = m.fromUserId,
      p = m.payload;
    if (!userId || typeof p !== 'object' || !p || p.kind !== 'party-request') return;
    const t = read();
    if(p.op==='shops')return publish(t);
    if (p.id !== t.id) return;
    if(p.op==='craft'){
      const job=t.jobs?.find(j=>j.id===p.job && j.player===userId);
      if(!job || job.paused || job.done>=job.steps || p.turn!==job.turn)return;
      const bonus=F.party.find(x=>x.userId===userId&&x.active)?.skills?.[job.skill];
      if(!Number.isInteger(bonus)||Math.abs(bonus)>999)return;
      const roll=Math.floor(Math.random()*20)+1;
      job.turn++;
      if(roll+bonus>=job.dc)job.done++;
      else job.paused=true;
      job.last='Rolled '+roll+' + '+bonus+' = '+(roll+bonus)+(job.paused?' · retry requires DM approval':' · success');
      return publish(t);
    }
    if (p.op==='appraise')return appraisal(t,userId,p);
    if (p.op === 'vote') {
      const poll = t.poll;
      if (!poll || poll.closed || poll.id !== p.poll || !Number.isInteger(p.choice) || !poll.choices[p.choice])
        return;
      poll.votes['u-' + userId] = p.choice;
      poll.choices.forEach((c, i) => (c.count = Object.values(poll.votes).filter((v) => v === i).length));
      return publish(t);
    }
    if (
      !['purchase', 'deposit', 'collect', 'store'].includes(p.op) ||
      (!validMoney(p.amount) && p.amount !== 0) ||
      typeof p.ticket !== 'string' ||
      !/^ledger[\w-]{3,50}$/.test(p.ticket)
    )
      return;
    const k = userId + ':' + p.ticket;
    let receipt = t.receipts[k];
    if (!receipt) {
      let accepted = false;
      const item = t.stock.find((x) => x.id === p.item);
      const qty=item?.merchant?p.qty:1;
      const seller=item?.merchant && merchantFor(t,item.merchant);
      let label;
      if (
        p.op === 'purchase' &&
        item &&
        Number.isInteger(qty) && qty>0 && qty<=item.qty &&
        (!item.merchant || (seller && openShop(t,item.merchant) && p.coin===seller.coin &&
          p.scene===F.map?.sceneId && p.merchant===item.merchant)) &&
        !(t.poll?.item === item.id && !t.poll.closed) &&
        item.price * qty === p.amount &&
        (!item.reserved || item.reserved === userId)
      ) {
        item.qty-=qty;
        if(seller){
          t.sales ||= {};
          t.sales[k]={name:item.name,merchant:item.merchant,qty,amount:p.amount,
            buyer:String(m.fromUser||userId).slice(0,60),secret:item.secret,dc:item.dc};
        }
        accepted = true;
        label = 'took ' + item.name + ' · ' + cp(item.price);
      } else if (
        p.op === 'store' &&
        p.amount === 0 &&
        t.stock.length < 50 &&
        typeof p.name === 'string' &&
        p.name.trim() &&
        p.name.length <= 80 &&
        Number.isInteger(p.qty) &&
        p.qty > 0 &&
        p.qty <= 10000
      ) {
        const text = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '');
        t.stock.push({
          id: uid(),
          name: p.name,
          qty: p.qty,
          price: 0,
          reserved: '',
          desc: text(p.desc, 500),
          wt: text(p.wt, 40),
          cost: text(p.cost, 40),
        });
        accepted = true;
        label = 'stored ' + p.name + ' × ' + p.qty;
      } else if (p.op === 'deposit' && validMoney(p.amount) && t.balance + p.amount <= 1e9) {
        t.balance += p.amount;
        accepted = true;
        label = 'deposited ' + cp(p.amount);
      } else if (p.op === 'collect' && validMoney(p.amount) && t.shares['u-' + userId] === p.amount) {
        delete t.shares['u-' + userId];
        accepted = true;
        label = 'collected ' + cp(p.amount);
      }
      if (accepted && !(p.op==="purchase" && seller)) t.log.push(String(m.fromUser || userId).slice(0, 60) + ' ' + label);
      receipt = t.receipts[k] = { userId, ticket: p.ticket, accepted };
      save(t);
    }
    const delivery = send({ partyReceipt: receipt }, userId);
    const update = publish(t);
    await Promise.all([delivery, update]);
  };
  T.receive = (p) => {
    if (F.status.isGM) return;
    if(p.appraisal)return receiveAppraisal(p.appraisal);
    const t = p.partyLedger;
    if (t && (remoteScope !== scope() || remote?.id !== t.id || remote.revision < t.revision)) {
      remote = {...t,stock:[...t.stock,...(t.wares||[])],
        merchants:(t.merchants||[]).map(m=>({...m,open:true}))};
      remoteScope = scope();
      redrawShop();
      SessionBook.refresh();
    }
    const r = p.partyReceipt,
      pending = A.ch?.partyPending;
    if (
      !r ||
      !pending ||
      pending.scope !== scope() ||
      pending.char !== A.ch.id ||
      r.ticket !== pending.ticket ||
      r.userId !== mine()
    )
      return;
    A.act('Party receipt', (ev, c) => {
      delete c.partyPending;
      const payout = pending.op === 'collect' ? r.accepted : !r.accepted;
      if (payout && pending.amount) {
        const coins=c.d35.gear.coins;
        if(pending.before && Object.keys(units).every(k=>coins[k]===pending.after[k]))
          Object.assign(coins,pending.before);
        else UX35.addCoins(coins,pending.coin && pending.coin!=='any' ?
          {[pending.coin]:pending.amount/units[pending.coin]}:Casino35.cpCoins(pending.amount));
      }
      if (r.accepted && pending.op === 'purchase')
        c.d35.gear.items.push({
          id: E.uid('i'),
          name: pending.name,
          ...(pending.merchant?{rarity:pending.rarity,shopTicket:pending.ticket,shopLedger:pending.id,shopScope:scope()}:{}),
          qty: pending.qty || 1,
          wt: pending.wt || '',
          cost: pending.cost || '',
          desc: pending.desc || 'Party stock',
          equipped: false,
        });
      if (!r.accepted && pending.op === 'store') c.d35.gear.items.push(pending.original);
      E.log(
        c,
        (r.accepted ? 'Completed ' : 'Declined ') +
          pending.op +
          ' · ' +
          (pending.name || '') +
          ' ' +
          cp(pending.amount),
        'gold',
      );
    });
    A.clearUndo();
    SessionBook.refresh();
  };
  const sendPlayer = (p) =>
    F.send({ type: 'to-gm-result', fromName: A.ch.name, payload: { kind: 'party-request', ...p } });
  async function retry(warn) {
    const p = A.ch.partyPending;
    if (!p || p.scope !== scope() || p.char !== A.ch.id)
      return warn('Return to the original character and world.');
    if (!(await A.flushAll()) || A.ch.partyPending !== p || p.scope !== scope())
      return warn('Check the save status before retrying.');
    const { id, ticket, op, item, amount, name, qty, desc, wt, cost, merchant, coin, scene } = p;
    if (!(await sendPlayer({ id, ticket, op, item, amount, name, qty, desc, wt, cost, merchant, coin, scene })))
      warn('Link unavailable. Your request is saved.');
  }
  T.view = ({ btn, line, card, field, esc, dm }) => {
    const button = (k, label, v = '') => btn('party-' + k, label, v);
    if (!F.connected)
      return card(
        'Party ledger',
        '<p>Link Foundry to share votes, stock and treasure. Your journal and rules work offline.</p>' +
          btn('launch', 'Connect', 'foundry'),
      );
    if (host() && !dm()) return 'Enable Game Master mode to manage the ledger.';
    const t = current();
    if (A.ch.partyPending?.char === A.ch.id && !host())
      return card(
        'Pending transaction',
        '<p>' +
          esc(A.ch.partyPending.name || A.ch.partyPending.op) +
          ' · ' +
          cp(A.ch.partyPending.amount) +
          '</p>' +
          button('retry', 'Check receipt'),
      );
    if (!t) return card('Waiting for the DM', 'Ask the DM to open Journal → Party ledger and send the ledger.');
    const poll = t.poll;
    const people = F.party.filter((x) => x.active && !x.isGM && x.userId);
    return (
      '<div class="row strip">' +
      (host() ? button('publish', 'Send ledger') : '') +
      button('refresh', 'Refresh') +
      '<small>Shared transfers are final and clear sheet undo history. Stock creates simple inventory entries.</small></div><div class="grid">' +
      card(
        'Party vote',
        (poll
          ? '<p>' +
            esc(poll.question) +
            '</p>' +
            poll.choices
              .map((c, i) =>
                line(esc(c.label) + ' · ' + c.count, host() || poll.closed ? '' : button('vote', 'Vote', i)),
              )
              .join('') +
            (poll.closed ? 'Closed' : host() ? button('end', 'Close vote') : '')
          : 'No active vote.') +
          (host() && (!poll || poll.closed)
            ? field('question', 'Question') +
              field('options', 'Choices separated by commas') +
              button('poll', 'Start vote')
            : ''),
      ) +
      card(
        'Treasury · ' + cp(t.balance),
        host()
          ? '<p>Split equally among ' +
              people.length +
              ' active players. Remainders stay here.</p>' +
              button('split', 'Allocate shares')
          : field('deposit', 'Deposit in gp', '', 'number') +
              button('deposit', 'Deposit') +
              (t.shares?.['u-' + mine()] ? button('collect', 'Collect ' + cp(t.shares['u-' + mine()])) : ''),
      ) +
      card(
        'Party vault',
        t.stock.filter(i=>!i.merchant)
          .map((i) =>
            line(
              esc(i.name) + ' × ' + i.qty + ' · ' + cp(i.price) + (i.reserved ? ' · reserved' : ''),
              host()
                ? '<div>' +
                    (i.initial ? button('restock', 'Restock', i.id) : '') +
                    (i.reserved
                      ? button('release', 'Unreserve', i.id)
                      : !i.price && i.qty
                        ? button('contest', 'Vote', i.id)
                        : '') +
                    (i.initial || !i.qty ? button('remove', 'Remove', i.id) : '') +
                    '</div>'
                : t.poll?.item === i.id && !t.poll.closed
                  ? 'Voting'
                  : i.qty && (!i.reserved || i.reserved === mine())
                    ? button('purchase', i.price ? 'Buy' : 'Claim', i.id)
                    : '',
            ),
          )
          .join('') +
          (host()
            ? field('item', 'Item name') +
              field('cost', 'Price in gp · zero for loot', 0, 'number') +
              field('qty', 'Quantity', 1, 'number') +
              field('days', 'Restock after this many game days (0 for manual)', 0, 'number') +
              field('rate', 'Regional price (%)', 100, 'number') +
              '<label>Reserve for<select id="reserve"><option value="">Anyone</option>' +
              people
                .map((x) => '<option value="' + esc(x.userId) + '">' + esc(x.name || x.user) + '</option>')
                .join('') +
              '</select></label>' +
              button('stock', 'Add stock')
            : ''),
      ) +
      (!host() && supplies().length
        ? card(
            'Store supplies',
            '<small>Moves a whole stack into the public vault. Use regular trades for gear with effects.</small>' +
              supplies()
                .map((i) => line(esc(i.name) + ' × ' + (i.qty || 1), button('store', 'Store stack', i.id)))
                .join(''),
          )
        : '') +
      card(
        'Receipts',
        t.log
          .slice()
          .reverse()
          .map((l) => line(esc(l)))
          .join('') || 'No transactions yet.',
      ) +
      '</div>'
    );
  };
  T.action = async (k, v, { val, warn, draw }) => {
    if (!F.connected) return warn('Connect to Foundry first.');
    if (k === 'refresh') return draw();
    if(k==='shops'&&!host())return sendPlayer({op:'shops'});
    const t = current();
    if (host()) {
      if (!RPGNav.visible().some((g) => g.id === 'dm')) return;
      if (k === 'poll') {
        if (t.poll && !t.poll.closed) return warn('Close the previous vote first.');
        const labels = [
          ...new Set(
            val('options')
              .split(',')
              .map((x) => x.trim().slice(0, 60))
              .filter(Boolean),
          ),
        ];
        if (!val('question') || labels.length < 2 || labels.length > 8)
          return warn('Enter a question and 2–8 choices.');
        t.poll = {
          id: uid(),
          question: val('question'),
          choices: labels.map((label) => ({ label, count: 0 })),
          votes: {},
          closed: false,
        };
      }
      if (k === 'contest') {
        const item = t.stock.find((i) => i.id === v);
        if (!item || item.price || !item.qty || item.reserved || (t.poll && !t.poll.closed))
          return warn('Finish any open vote first.');
        t.poll = {
          id: uid(),
          item: v,
          question: 'Who needs ' + item.name + '?',
          choices: ['Need', 'Greed', 'Pass'].map((label) => ({ label, count: 0 })),
          votes: {},
          closed: false,
        };
      }
      if (k === 'end' && t.poll && !t.poll.closed) {
        t.poll.closed = true;
        const item = t.stock.find((i) => i.id === t.poll.item);
        if (item) {
          const votes = Object.entries(t.poll.votes);
          const priority = votes.some(([, n]) => n === 0) ? 0 : 1;
          const eligible = votes.filter(([, n]) => n === priority);
          if (eligible.length) {
            item.reserved = eligible[Math.floor(Math.random() * eligible.length)][0].slice(2);
            const player = F.party.find((x) => x.userId === item.reserved);
            t.log.push(item.name + ' reserved for ' + (player?.name || player?.user || item.reserved));
          }
        }
      }
      if (k === 'release') {
        const item = t.stock.find((i) => i.id === v);
        if (item) item.reserved = '';
      }
      if (k === 'remove') {
        if (t.poll?.item === v && !t.poll.closed) return warn('Close the vote first.');
        t.stock = t.stock.filter((x) => x.id !== v);
      }
      if(k==='commission'){
        const name=val('jobname').slice(0,100),dc=Number(val('jobdc')),steps=Number(val('steps'));
        const [player,skill]=JSON.parse(val('crafter')||'[]');
        const member=F.party.find(x=>x.active&&x.userId===player);
        if(!name||!/^Craft(?: |$)/.test(skill)||!Number.isInteger(member?.skills?.[skill])||
           !Number.isInteger(dc)||dc<1||dc>99||!Number.isInteger(steps)||steps<1||steps>10)
          return warn('Choose a trained crafter, a job, DC 1–99 and 1–10 stages.');
        t.jobs ||= [];
        if(t.jobs.length>=40)return warn('Archive an old job first.');
        t.jobs.push({id:uid(),name,player,skill,dc,steps,turn:0,done:0,brief:val('brief').slice(0,400)});
      }
      if(k==='archive')t.jobs=(t.jobs||[]).filter(j=>j.id!==v);
      if(k==='resume'){
        const job=t.jobs?.find(j=>j.id===v);
        if(job?.paused){job.paused=false;job.turn++;}
      }
      if(k==='merchant'){
        t.merchants ||= [];
        const name=val('merchant').trim(), coin=val('coin');
        if(!name || name.length>120 || !Object.hasOwn(rules,coin))return warn('Choose a token name and payment rule.');
        let shop=merchantFor(t,name);
        if(!shop){
          if(t.merchants.length>=50)return warn('Limit of 50 merchants per world.');
          shop={name,open:true};
          t.merchants.push(shop);
        }
        if(t.stock.some(i=>i.merchant===shop.name && i.price%(units[coin]||1)))
          return warn('Some prices cannot be paid exactly with that coin. Adjust stock first.');
        shop.coin=coin;
        shop.greeting=val('greeting').slice(0,180);
      }
      if(k==='toggle-shop'){
        const shop=merchantFor(t,v);
        if(!shop)return;
        shop.open=!shop.open;
      }
      if (k === 'srd-clear') { T._sel.clear(); draw(); return; }
      if (k === 'srd-add') {
        const shop=merchantFor(t,val('srdSeller')); if(!shop)return warn('Choose a shop first.');
        if(!T._sel.size)return warn('Tick some items first.');
        const rate=Number(val('srdRate')||100), days=Number(val('srdDays')||0), time=window.WorldTime35.worldTime;
        if(!(rate>0&&rate<=1000))return warn('Use a price of 1–1000% of the book price.');
        if(!Number.isInteger(days)||days<0||days>365||(days&&!Number.isFinite(time)))return warn('Use 0–365 days. Scheduled stock needs Foundry world time.');
        const unit=units[shop.coin]||1; let added=0; const left=[];
        for(const x of T._sel.values()){
          if(t.stock.length>=50){left.push(x.name);continue;}
          let price=Math.round(x.gp*100*rate/100); price=Math.max(unit,Math.ceil(price/unit)*unit);
          if(!validMoney(price))continue;
          t.stock.push({id:uid(),merchant:shop.name,desc:x.desc.slice(0,500),rarity:rarityFor(x.kind,x.gp),secret:'',dc:15,name:Items35.numeric(x.name).slice(0,80),price,qty:x.qty,reserved:'',initial:x.qty,period:days*86400,due:time+days*86400});
          added++;
        }
        T._sel.clear();
        t.log.push('Added '+added+' item'+(added===1?'':'s')+' to '+shop.name+'’s shop.');
        if(left.length)warn('Shop is full (50 items): '+left.length+' not added ('+left.slice(0,3).join(', ')+(left.length>3?'…':'')+').');
      }
      if (k === 'stock' || k==='ware') {
        if (k==='ware' && !/^\d*(?:\.\d{1,2})?$/.test(val('cost')))return warn('Use up to two decimal places in gp.');
        const name = Items35.numeric(val('item')).slice(0, 80),
          price = Math.round(+val('cost') * Number(val('rate') || 100)),
          qty = +val('qty');
        if (
          !name ||
          !val('cost') ||
          (!validMoney(price) && price !== 0) ||
          !Number.isInteger(qty) ||
          qty < 1 ||
          qty > 10000 ||
          t.stock.length >= 50
        )
          return warn('Check name, price, quantity and the 50 item limit.');
        const days = Number(val('days')),
          time = window.WorldTime35.worldTime;
        if (!Number.isInteger(days) || days < 0 || days > 365 || (days && !Number.isFinite(time)))
          return warn('Use 0–365 days. Scheduled stock needs Foundry world time.');
        if (+val('cost') < 0 || Number(val('rate') || 100) <= 0) return warn('Check cost and price percentage.');
        const shop=k==='ware'?merchantFor(t,val('seller')):null;
        const dc=Number(val('dc'));
        if(k==='ware'&&(!shop || price%(units[shop.coin]||1)))
          return warn('Choose a shop and a price payable in accepted coins.');
        if(shop && val('secret') && (!Number.isInteger(dc)||dc<1||dc>99))
          return warn('Use an Appraise DC from 1 to 99.');
        t.stock.push({
          id: uid(),
          ...(shop?{merchant:shop.name,desc:val('desc').slice(0,500),rarity:val('rarity').slice(0,20),
            secret:val('secret').slice(0,800),dc}:{}),
          name,
          price,
          qty,
          reserved: val('reserve'),
          initial: qty,
          period: days * 86400,
          due: time + days * 86400,
        });
      }
      if (k === 'restock') {
        const item = t.stock.find((i) => i.id === v);
        if (item?.initial) item.qty = item.initial;
      }
      if (k === 'split') {
        const ids = [...new Set(F.party.filter((x) => x.active && !x.isGM && x.userId).map((x) => x.userId))];
        const part = Math.floor(t.balance / ids.length);
        if (!ids.length || !validMoney(part) || ids.some((id) => (t.shares['u-' + id] || 0) + part > 1e8))
          return warn('Check active players and available funds. Maximum outstanding share is 1 million gp.');
        for (const id of ids) t.shares['u-' + id] = (t.shares['u-' + id] || 0) + part;
        t.balance -= part * ids.length;
        t.log.push('Allocated ' + cp(part) + ' each to ' + ids.length + ' players.');
      }
      t.closed = A.ch.sessionBook?.closed || [];
      const result = publish(t);
      draw();
      return result;
    }
    if (!F.canSync34()) return warn('Open your linked sheet first.');
    if (k === 'retry') return retry(warn);
    if (!t) return;
    if(k==='work'){
      const j=t.jobs?.find(j=>j.id===v && j.player===mine());
      if(!j||j.paused||j.done>=j.steps||!Number.isInteger(F.partySkills(A.ch)?.[j.skill]))
        return warn('A trained, linked crafter is required.');
      return sendPlayer({op:'craft',id:t.id,job:j.id,turn:j.turn});
    }
    if (k === 'vote') return sendPlayer({ op: k, id: t.id, poll: t.poll.id, choice: +v });
    if (
      !A.ch.d35 ||
      A.ch.partyPending?.char === A.ch.id ||
      !['deposit', 'purchase', 'collect', 'store'].includes(k)
    )
      return;
    const item = k === 'store' ? supplies().find((x) => x.id === v) : t.stock.find((x) => x.id === v);
    if (k === 'store' && !item) return;
    const seller=k==='purchase' && item?.merchant && merchantFor(t,item.merchant);
    const quantity=seller?Number(val('count-'+v)):1;
    if(k==='purchase' && item?.merchant && (!seller || !openShop(t,seller.name) ||
      !Number.isInteger(quantity) || quantity<1 || quantity>item.qty)) return warn('Shop or quantity unavailable.');
    const amount =
      k === 'store'
        ? 0
        : k === 'purchase'
          ? item?.price * quantity
          : k === 'collect'
            ? t.shares['u-' + mine()]
            : Math.round(+val('deposit') * 100);
    if (!validMoney(amount) && !(amount === 0 && item)) return warn('Check the amount.');
    if (k !== 'collect' && amount > Casino35.purseCp(A.ch)) return warn('Not enough coins.');
    const before=Object.fromEntries(Object.keys(units).map(k=>[k,A.ch.d35.gear.coins[k]||0]));
    const after=seller && T.quote(before,amount,seller.coin);
    if(seller&&!after)return warn('Not enough accepted coins. '+rules[seller.coin]);
    A.act('Pending party transaction', (ev, c) => {
      if(seller)Object.assign(c.d35.gear.coins,after);
      else if (k !== 'collect' && !UX35.spendCoins(c.d35.gear.coins, Casino35.cpCoins(amount))) return;
      c.partyPending = {
        scope: scope(),
        char: c.id,
        id: t.id,
        ticket: uid(),
        op: k,
        item: v,
        name: item?.name,
        ...(seller?{merchant:seller.name,rarity:item.rarity,coin:seller.coin,qty:quantity,scene:F.map.sceneId,before,after}:{}),
        amount,
        desc: item?.desc,
        wt: String(item?.wt || item?.weight || ''),
        cost: String(item?.cost || (seller ? cp(item.price) : '')),
      };
      if (k === 'store') {
        c.partyPending.original = E.clone(item);
        c.partyPending.qty = item.qty || 1;
        c.d35.gear.items = c.d35.gear.items.filter((x) => x !== item);
      }
    });
    A.clearUndo();
    draw();
    return retry(warn);
  };
})();
