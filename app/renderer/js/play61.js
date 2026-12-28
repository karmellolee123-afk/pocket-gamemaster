// Context tools use the current character, the normal action dispatcher and the existing editors.
(() => {
'use strict';
const {App:A,UI,Engine:E,Foundry:F}=window;
const P=window.Play61={};
const esc=v=>UI.esc(String(v??''));
const btn=(id,label,v='')=>'<button type="button" class="btn sm" data-play="'+id+'" data-key="'+esc(v)+'">'+esc(label)+'</button>';
const row=content=>'<div class="play-row">'+content+'</div>';
const field=(id,label,value='',type='text')=>'<label>'+esc(label)+'<input class="in" id="'+id+'" type="'+type+'" maxlength="180" value="'+esc(value)+'"></label>';
const select=(id,label,options)=>'<label>'+esc(label)+'<select class="in" id="'+id+'">'+options+'</select></label>';
const option=(id,name)=>'<option value="'+esc(id)+'">'+esc(name)+'</option>';
const modal=(title,body)=>UI.modal({title,cls:'wide',body:'<div class="play-tools" data-owner="'+esc(A.ch.id)+'">'+body+'</div>'});
const warn=text=>UI.toast({text,kind:'warn'});
const dm=()=>RPGNav.visible().some(g=>g.id==='dm');
const act=(label,fn)=>A.act(label,(_,ch)=>{fn(ch);E.log(ch,label,'info');});
const mode=ch=>ch.ui?.detailMode||'Standard';
const routes={
  glance:['turn','Turn overview'],battle:['turn','Turn overview'],'sheet:combat':['turn','Turn overview'],
  'sheet:classes':['growth','Compare level choices'],'sheet:overview':['growth','Compare level choices'],
  'sheet:feats':['feats','Feat prerequisites'],'sheet:spells':['spells','Spell finder'],
  'sheet:companions':['crew','Companion orders'],adventure:['camp','Camp duties'],
  settings:['health','Connection & updates'],library:['formula','Test a formula'],
  'dm:calendar':['schedule','Campaign events'],'dm:encounter':['waves','Reinforcements'],'dm:party':['challenge','Group challenges']
};
P.attach=(board,ch,V)=>{
  syncPad();
  const route=RPGNav.route(), target=routes[route];
  board.dataset.detail=mode(ch);
  if(!target||route.startsWith('dm:')&&!dm())return;
  if(route==='dm:calendar'){
    const count=P.due(DM35.state().agenda||[],Calendar32.state()).length;
    if(count)board.insertAdjacentHTML('afterbegin',row('<b>'+count+' campaign event(s) due</b>'));
  }
  const fight=target[0]==='turn';
  let h=btn(...target);
  if(fight){
    if(mode(ch)!=='Simple')h+=btn('guide','Quick access');
    if(ch.combat.inCombat && mode(ch)!=='Simple')h+=P.budget(ch,V);
    if(ch.lastFight)h+=btn('recap','Last encounter');
    if(ch.combat.inCombat&&mode(ch)==='Advanced')h+=btn('reactions','Reactions');
  }
  if(route==='library')h+=btn('stages','Conditional ability');
  if(route==='settings')h+=btn('modes','Interface detail · '+mode(ch));
  board.insertAdjacentHTML('afterbegin','<div class="play-strip">'+h+'</div>');
};
P.budget=(ch,V)=>ch.actionTypes.filter(a=>V.actions[a.id]&&Number.isFinite(V.actions[a.id].max)).map(a=>{
  const ids=[a.id,...(a.needs||[])];
  const left=Math.max(0,Math.min(...ids.map(id=>V.actions[id]?V.actions[id].max-V.actions[id].used:Infinity)));
  return '<span class="chip35">'+esc(a.name)+' · '+left+' left</span>';
}).join('');
function active(ch){
  return ch.features.filter(f=>f.on&&f.left).sort((a,b)=>(+a.left||Infinity)-(+b.left||Infinity))
    .map(f=>row(esc(f.name)+' · '+esc(f.left==='enc'?'Until combat ends':f.left+' rounds'))).join('');
}
function turn(ch){
  const state=Turns35.state(ch),hp=E.healthPool(ch);
  const list=state.list.map(x=>esc((x.now?'▶ ':'')+x.name+(x.down?' (down)':''))).join(' → ');
  const down=hp&&hp.cur<=0?'<p>HP '+esc(hp.cur)+' · Check your campaign’s dying rules. Under standard 3.5 rules, a dying character rolls a 10% stabilization chance each round.</p>'+btn('stabilize','Roll stabilization'):'';
  modal('Turn overview',down+row(P.budget(ch,A.V))+'<p>'+esc(state.source)+' · Round '+esc(state.round||ch.combat.round)+' · '+list+'</p>'+
    row(btn('actions','Actions')+btn('sequences','Attack sequences')+btn('reactions','Reactions')+btn('spells','Spells')+btn('crew','Companions'))+
    '<h3>Expiring effects</h3>'+(active(ch)||'No timed effects.')+'<h3>Recent events</h3>'+ch.log.slice(0,8).map(e=>row(esc(e.text))).join(''));
}
function finder(ch,type){
  const spells=type==='spells';
  const slots=spells?ch.pools.filter(x=>x.id.startsWith('slot_')).map(x=>row(esc(x.name)+' · '+esc(x.cur)+' / '+esc(A.V.pools[x.id]?.max))).join(''):'';
  const m=modal(spells?'Spell finder':type==='reactions'?'Reactions':'Actions',
    (slots?'<details><summary>Spell slots</summary>'+slots+'</details>':'')+field('playSearch','Search names, actions, ranges and effects')+
    row('<label><input type="checkbox" id="playReady"> Hide blocked actions</label>')+
    (spells?row(btn('resist','Spell resistance')+btn('dispel','Dispel check')+btn('area','Area preview')):'')+'<div id="playResults"></div>');
  const features=ch.features.filter(f=>f.mode!=='passive'&&(spells?f.kind==='spell':type==='reactions'?
    [f.action,...(f.actions||[])].includes('immediate')||/counterspell|opportunity/i.test(f.name):true));
  const draw=()=>{
    const terms=m.querySelector('#playSearch').value.toLowerCase().split(/\s+/);
    const ready=m.querySelector('#playReady').checked;
    const rows=[];
    for(const f of features){
      const v=A.V.feats[f.id];if(!v)continue;
      const entry=spells&&f.origin?.id?SRD.get('spells',f.origin.id):null;
      const detail=[f.action,entry?.range,entry?.time,entry?.school,entry?.area,f.desc].filter(Boolean).join(' · ');
      if(!terms.every(t=>(f.name+' '+detail).toLowerCase().includes(t)))continue;
      const prep=ch.d35.spells?.[f.origin?.cls]?.prep;
      const blocked=!v.ok?v.why:spells&&!f.on&&prep?.length&&!prep.some(x=>x.fid===f.id&&!x.used)?'No unused prepared copy':'';
      if(ready&&blocked)continue;
      rows.push(row((blocked?'<b>'+esc(f.name)+'</b> · '+esc(blocked):btn('use',f.name,f.id))+
        '<small>'+esc(detail.slice(0,220))+'</small>'));
    }
    m.querySelector('#playResults').innerHTML=rows.join('')||'<p>No matching actions.</p>';
  };
  m.oninput=draw;draw();
}
function sequences(ch){
  const options=option('','Skip')+ch.attacks.map(a=>option(a.id,a.name)).join('');
  const renderStep=id=>{
    const a=ch.attacks.find(x=>x.id===id),view=A.V.attacks[id];
    if(!a||!view)return row('Attack unavailable · check equipped weapons');
    return row(btn('attackStep',a.name,id)+esc(view.hits.join('/')+' · '+view.text));
  };
  modal('Attack sequences','<p>Save up to three attacks in order. Each opens the full preview with current bonuses. Check the available actions before rolling. These shortcuts grant no extra attacks.</p>'+
    (ch.ui.sequences||[]).map(s=>'<h3>'+esc(s.name)+'</h3>'+s.steps.map(renderStep).join('')+btn('discardSequence','Remove sequence',s.id)).join('')+
    row(field('seqName','Sequence name')+[1,2,3].map(n=>select('step'+n,'Step '+n,options)).join('')+btn('saveSequence','Save sequence')));
}
function area(ch){
  const m=modal('Area preview','<p>Approximate coverage on a 5-foot grid. Origin is at the center, facing right. Verify corners and line of effect with the DM.</p>'+
    row(select('shape','Shape',['Burst','Cone','Line'].map(x=>option(x,x)).join(''))+
    field('feet','Feet',20,'number'))+'<div class="play-map" role="img"></div>');
  const draw=()=>{
    const shape=m.querySelector('#shape').value,feet=+m.querySelector('#feet').value,map=m.querySelector('.play-map');
    if(!Number.isInteger(feet)||feet<5||feet>120||feet%5){map.textContent='Enter a multiple of 5 from 5 to 120.';return;}
    const radius=feet/5;
    map.style.gridTemplateColumns='repeat('+(radius*2+1)+',1fr)';
    let html='',covered=0;
    for(let y=-radius;y<=radius;y++)for(let x=-radius;x<=radius;x++){
      const origin=!x&&!y;
      const hit=Math.max(Math.abs(x),Math.abs(y))+Math.floor(Math.min(Math.abs(x),Math.abs(y))/2)<=radius&&
        (shape==='Burst'||(x>0&&(shape==='Line'?y===0:Math.abs(y)<=x)));
      if(hit)covered++;
      html+='<i class="'+(origin?'origin':hit?'affected':'')+'"></i>';
    }
    map.setAttribute('aria-label',shape+' · approximately '+covered+' squares');
    map.innerHTML=html;
  };m.oninput=draw;draw();
}
function guide(ch){
  const history=recent.get(ch)||[];
  modal('Quick access',row(history.map(([key,name])=>btn(key,name)).join(''))+
    '<p>Use the Field to review your turn, spell checks and recent encounters. Campfire records duties. Journal holds your objectives and their outcomes.</p>'+
    RPGNav.visible().map(g=>'<h3>'+esc(g.name)+'</h3>'+row(RPGNav.links(g).filter(([r])=>!r.startsWith('codex:')).map(([r,n])=>btn('navigate',n,r)).join(''))).join(''));
}
const recent=new WeakMap();
const padEnabled=()=>!!A.ch?.ui?.padEnabled;
let padTimer=null,oldButtons=[];
function pollPad(){
  if(!padEnabled()||document.hidden||!document.hasFocus())return;
  const pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.mapping==='standard');
  if(!pad){oldButtons=[];return;}
  const down=pad.buttons.map(x=>x.pressed);
  const prev=oldButtons;
  oldButtons=down;
  const edge=i=>down[i]&&!prev[i];
  if(!prev.length||!down.some((x,i)=>x&&!prev[i]))return;
  const root=document.querySelector('dialog[open]')||document.querySelector('#modalRoot .modal')||document.querySelector('#app');
  if(!root)return;
  if(edge(1)&&root.matches('.modal'))return root.querySelector('[data-close]')?.click();
  if(edge(9)&&root.id==='app')return guide(A.ch);
  const controls=[...root.querySelectorAll('button:not(:disabled),select,input[type=checkbox]')].filter(el=>el.getClientRects().length&&el.tabIndex>=0);
  if(!controls.length)return;
  const index=controls.indexOf(document.activeElement);
  const direction=edge(12)||edge(14)?-1:edge(13)||edge(15)?1:0;
  if(direction){
    const el=controls[index<0?0:(index+direction+controls.length)%controls.length];
    el.focus();el.scrollIntoView({block:'nearest'});
  }else if(edge(0)&&index>=0)controls[index].click();
}
function syncPad(){
  if(padEnabled()&&!padTimer)padTimer=setInterval(pollPad,70);
  else if(!padEnabled()&&padTimer){clearInterval(padTimer);padTimer=null;oldButtons=[];}
}

function growth(ch){
  const opts=Plan35.classOptions(ch,ch.d35.classes[0]?.def?.srdId||'');
  const m=modal('Compare level choices',row(select('classA','Path A',opts)+select('classB','Path B',opts))+
    '<p>Preview the next level before choosing feats or skill ranks.</p><div id="compareGrowth"></div>'+
    btn('plan','Open full build planner')+'<h3>Level history</h3>'+
    (ch.d35.levelLog||[]).map(x=>row(esc(['Level '+x.level,(x.classes||[]).join(', '),x.abil,(x.feats||[]).join(', '),Object.entries(x.ranks||{}).map(([k,n])=>k+' +'+n).join(', ')].filter(Boolean).join(' · ')))).join(''));
  const draw=()=>{
    const rows=['classA','classB'].map(id=>Plan35.simulate(ch,[{cls:m.querySelector('#'+id).value}]).rows[0]);
    m.querySelector('#compareGrowth').innerHTML='<table><thead><tr><th>Stat</th>'+rows.map(x=>'<th>'+esc(x.cls)+'</th>').join('')+'</tr></thead><tbody>'+
      Object.keys(rows[0].nums).map(k=>'<tr><th>'+esc(k.toUpperCase())+'</th>'+rows.map(x=>'<td>'+esc(x.nums[k])+'</td>').join('')+'</tr>').join('')+
      '</tbody></table>'+rows.map(x=>x.issues.length?row(esc(x.cls+' · '+x.issues.join(', '))):'').join('');
  };
  const b=m.querySelector('#classB');
  const other=[...b.options].find(o=>o.value!==b.value);
  if(other)b.value=other.value;
  m.onchange=draw;draw();
}
function feats(ch){
  const list=SRD.list('feats').filter(x=>!SRD.optionalOff(x));
  const m=modal('Feat prerequisites',field('featQ','Search feats')+'<div id="featTree"></div>');
  function branch(f,seen){
    if(seen.has(f.id)||seen.size>=5)return '';
    const status=Sheet35.featStatus(ch,A.V,f);
    const need=String(f.prereq||'').toLowerCase();
    const children=need?list.filter(x=>need.split(/[,;]/).some(p=>p.trim()===x.name.toLowerCase())):[];
    return '<li><b>'+esc(f.name)+'</b> · '+esc(status.ok?'Check manual requirements':status.missing.join(', '))+
      '<br>'+esc(f.prereq||'No listed prerequisites')+(children.length?'<ul>'+children.map(x=>branch(x,new Set([...seen,f.id]))).join('')+'</ul>':'')+'</li>';
  }
  m.oninput=()=>{const q=m.querySelector('#featQ').value.toLowerCase().trim();
    m.querySelector('#featTree').innerHTML='<ul>'+list.filter(x=>x.name.toLowerCase().includes(q)).slice(0,12).map(x=>branch(x,new Set())).join('')+'</ul>';};
  m.oninput();
}
const duties=['Watch','Cook','Forage','Treat injuries','Train','Research','Hunt','Carouse','Rest','Maintain stronghold','Run business'];
function camp(ch){
  const list=ch.d35.duties||[];
  modal('Camp duties','<p>Plan watches and projects. The DM resolves checks and advances the clock.</p>'+
    row(field('who','Assigned to',ch.name)+select('duty','Activity',duties.map(x=>option(x,x)).join(''))+
    field('when','Watch or deadline')+btn('assign','Assign'))+
    list.map(x=>row('<b>'+esc(x.who)+'</b>'+esc(x.duty+' · '+x.when)+btn('finishDuty','Record in journal',x.id)+btn('cancelDuty','Cancel',x.id))).join(''));
}
function crew(ch){
  const list=[...(ch.d35.companions||[]),...(ch.combat.minions||[])];
  modal('Companions and summons',list.map((x,i)=>{
    const f=x.fid&&ch.features.find(y=>y.id===x.fid);
    return row('<b>'+esc(x.name)+'</b>'+esc([x.hp!=null?'HP '+x.hp:'',f?.left?f.left+' rounds':'',x.order].filter(Boolean).join(' · '))+
      field('order'+i,'Next order',x.order)+btn('order','Set order',x.id));
  }).join('')+btn('companions','Open companion sheets'));
}
const targets=[['str','Strength'],['dex','Dexterity'],['ac','Armor Class'],['speed','Speed'],['hit:*','Attack rolls'],['dmg:*','Damage'],['extra:*','Extra full attacks']];
P.threshold=(hp,percent,t,value)=>{
  if(!checkNum(percent,1,100)||!checkNum(value,-100,100)||!targets.some(([k])=>k===t))return null;
  return {t,v:String(value),op:'add',bt:'untyped',cond:'@'+hp+' * 100 < @'+hp+'.max * '+percent,note:'Below '+percent+'% HP'};
};
function stages(ch){
  const hp=E.healthPool(ch);if(!hp)return warn('Add an HP pool first.');
  const m=modal('Conditional ability',field('stageName','Name','Blood Frenzy')+
    '<p>Optional homebrew. Each enabled bonus applies below its threshold and drops off on recovery. Review stacking and get DM approval before saving.</p>'+
    [[50,'str',2],[50,'speed',10],[25,'extra:*',1]].map(([pct,target,n],i)=>
      row('<input type="checkbox" aria-label="Enable stage '+(i+1)+'" id="enabled'+i+'" checked>'+
       field('percent'+i,'Below HP %',pct,'number')+select('bonus'+i,'Effect',targets.map(([t,label])=>option(t,label)).join(''))+
       field('amount'+i,'Change',n,'number'))).join('')+btn('buildStages','Review in ability editor'));
  ['str','speed','extra:*'].forEach((t,i)=>m.querySelector('#bonus'+i).value=t);
}
P.notify=(ch,events)=>{
  if(ch!==A.ch)return;
  if(events.has('confirmedCrit')&&ch.ui.critEffects&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
    const banner=document.createElement('div');banner.className='play-critical';banner.textContent='Critical hit';
    document.body.appendChild(banner);setTimeout(()=>banner.remove(),1100);
  }
  if(events.has('combatEnd')&&ch.lastFight)UI.toast({text:'Encounter complete · '+ch.lastFight.rounds+' rounds',actions:[{label:'Review',fn:()=>{if(ch===A.ch)run('recap');}}]});
  if(mode(ch)==='Simple')return;
  if(events.has('down'))UI.toast({text:'Check stabilization and your campaign rules',actions:[{label:'Review HP',fn:()=>{if(ch===A.ch)turn(ch);}}]});
  if(events.has('hitReceived')&&ch.features.some(f=>f.action==='immediate'&&A.V.feats[f.id]?.ok))
    UI.toast({text:'Hit received · check available reactions',actions:[{label:'Reactions',fn:()=>{if(ch===A.ch)finder(ch,'reactions');}}]});
};
// Private preparation lives outside Calendar32.public and is keyed to the campaign.
const clock=c=>c.elapsed*1440+c.minute;
P.due=(events,c)=>events.filter(x=>x.calendar===c.id&&!x.done&&x.at<=clock(c));
const wilderness={
  Forest:['Lost courier','Wolf tracks','Fallen tree','Hidden shrine','Abandoned camp','Patrol'],
  City:['Guild dispute','Wanted poster','Pickpocket','Festival','City guard','Rival adventurers'],
  Mountains:['Rock slide','Old mine','Broken bridge','Griffon nest','Pilgrims','Stone giant tracks'],
  Dungeon:['Locked passage','Alarm trap','Wandering sentries','Collapsed stairs','Resting monster','Captive guide']
};
function schedule(){
  const s=DM35.state(),c=Calendar32.state(),events=(s.agenda||[]).filter(x=>x.calendar===c.id);
  modal('Campaign events','<p>DM reminders follow the campaign calendar. They remain on this device. Generated events are suggestions for the DM to resolve.</p>'+
    row(select('terrain61','Region',Object.keys(wilderness).map(x=>option(x,x)).join(''))+btn('weather','Roll weather')+btn('random','Roll encounter'))+
    row(field('event61','Event')+field('hours61','Hours from now',1,'number')+btn('scheduleAdd','Schedule'))+
    events.sort((a,b)=>a.at-b.at).map(x=>{
      const left=x.at-clock(c);
      return row('<b>'+esc(x.text)+'</b>'+esc(x.done?'Resolved':left<=0?'Due now':Math.floor(left/60)+'h '+left%60+'m')+
        btn('toggleEvent',x.done?'Reopen':'Resolve',x.id)+btn('removeEvent','Remove',x.id));
    }).join(''));
}
function waves(){
  const s=DM35.state();
  modal('Reinforcement waves','<p>Select monsters to hold back. Deploy a wave when its trigger occurs. Held monsters leave the active encounter until deployed.</p>'+
    s.enc.map(x=>row('<label><input type="checkbox" data-wave-id="'+esc(x.id)+'">'+esc(x.name)+' · HP '+esc(x.hp)+'</label>')).join('')+
    row(field('trigger','Trigger, e.g. round 3 or alarm bell')+btn('hold','Hold selected'))+
    (s.waves||[]).map(w=>row('<b>'+esc(w.trigger)+'</b>'+esc(w.monsters.map(x=>x.name).join(', '))+btn('deploy','Deploy',w.id))).join(''));
}
function challenge(){
  const s=DM35.state(),c=s.challenge;
  modal('Group challenge',c?'<h3>'+esc(c.name)+'</h3><p>DC '+c.dc+' · '+c.scores.filter(x=>x.total>=c.dc).length+' of '+c.goal+' successes</p>'+
    c.scores.map(x=>row(esc(x.who+' · '+x.total+(x.total>=c.dc?' ✓':' ×'))+btn('undoScore','Retract',x.id))).join('')+
    row(field('who','Character')+field('score','Check total','','number')+btn('score','Record roll'))+
    row(btn('request','Request party rolls')+btn('endChallenge','Finish challenge')):
    row(field('name','Check, e.g. Survival')+field('dc','DC',15,'number')+field('goal','Successes needed',3,'number')+btn('startChallenge','Start'))+
    (s.challengeHistory||[]).map(x=>row(esc(x.name)+' · '+x.scores.filter(y=>y.total>=x.dc).length+' / '+x.goal+' successes')).join(''));
}
const checkNum=(n,min=0,max=1000)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
P.check=(type,level,target,roll)=> {
  const bonus=type==='dispel'?Math.min(10,level):level;
  const dc=type==='dispel'?11+target:target;
  return {bonus,dc,total:roll+bonus,pass:roll+bonus>=dc};
};
function check(type){
  modal(type==='dispel'?'Dispel magic':'Spell resistance',row(field('level','Your caster level',1,'number')+
    field('target',type==='dispel'?'Effect caster level':'Spell resistance',1,'number')+btn('rollCheck','Roll d20',type))+'<p id="checkResult" role="status"></p>');
}
let update='No update event yet';
window.PG.updates?.onEvent?.(ev=>{update=[ev.state,ev.version,ev.message].filter(Boolean).join(' · ');});
async function health(ch){
  const info=await PG.info().catch(()=>({}));
  if(A.ch!==ch)return;
  const status=F.connected?(F.canSync34(ch)?'Paired':'Connected · verify the character pairing'):'Offline';
  const version=F.moduleVersion();
  modal('Connection & updates',row('Desktop '+esc(info.version||'unknown')+' · '+esc(update))+
    row(esc(status)+' · Link '+esc(version||'unknown')+(version&&!F.moduleAtLeast('1.8.21')?' · Update Link for enchanted rewards':''))+
    row(btn('link','Foundry connection')+btn('checkUpdate','Check for updates'))+
    '<p>Automatic updates require the Windows Setup installer. If a download fails, check updates.log in the app data folder. Confirm the world, actor and character before syncing.</p>'+
    row('Sheet issues · '+esc(A.V.errors.join(', ')||'None reported')));
}
async function run(k,id,m){
  const ch=A.ch;
  if(!ch?.d35||m&&m.dataset.owner!==ch.id)return;
  const val=key=>m.querySelector('#'+key).value.trim();
  const num=key=>val(key)===''?NaN:Number(val(key));
  const fight=ch.lastFight;
  if(['growth','feats','spells'].includes(k)){
    await SRD.load(...(k==='spells'?['spells']:['classes','feats']));
    if(A.ch!==ch)return;
  }
  const title=({turn:'Turn overview',growth:'Compare levels',spells:'Spell finder',crew:'Companions',camp:'Camp duties',sequences:'Attack sequences',feats:'Feat prerequisites',formula:'Test formula',area:'Area preview'})[k];
  if(title)recent.set(ch,[[k,title],...(recent.get(ch)||[]).filter(([key])=>key!==k)].slice(0,5));
  switch(k){
    case 'guide':return guide(ch);
    case 'navigate':if(RPGNav.visible().some(g=>RPGNav.links(g).some(([r])=>r===id))){UI.closeModal();RPGNav.go(id);}return;
    case 'area':return area(ch);
    case 'sequences':return sequences(ch);
    case 'saveSequence':{
      const steps=[1,2,3].map(n=>val('step'+n)).filter(Boolean),name=val('seqName');
      if(!steps.length||!name)return warn('Name your sequence and choose an attack.');
      act('Saved sequence '+name,c=>(c.ui.sequences||=[]).push({id:E.uid('seq'),name,steps}));return sequences(ch);
    }
    case 'discardSequence':act('Removed sequence',c=>{c.ui.sequences=c.ui.sequences.filter(x=>x.id!==id);});return sequences(ch);
    case 'attackStep':if(A.V.attacks[id]){UI.closeModal();UI.attackPreview(id);}return;
    case 'pad':case 'critEffects':{
      const key=k==='pad'?'padEnabled':'critEffects';
      A.edit(c=>{c.ui[key]=!c.ui[key];});syncPad();return run('modes');
    }
    case 'turn':return turn(ch);
    case 'recap':if(fight)return modal('Last encounter',row(esc(fight.rounds+' rounds · HP '+(fight.start??'—')+' → '+(fight.end??'—')))+
      fight.events.map(x=>row(esc('Round '+x.r+' · '+x.text))).join(''));return;
    case 'actions':case 'reactions':case 'spells':return finder(ch,k);
    case 'use':if(A.V.feats[id]?.ok){UI.closeModal();A.useFeature(id,document.querySelector('#cmd'));}return;
    case 'stabilize':{
      const n=Dice.expr('1d100').total;
      const msg='Stabilization '+n+' · '+(n<=10?'success':'failed · lose 1 HP under standard rules');
      act(msg,()=>{});UI.closeModal();return UI.toast({text:msg});
    }
    case 'resist':case 'dispel':return check(k);
    case 'rollCheck':{
      const level=num('level'),target=num('target');
      if(!checkNum(level,1)||!checkNum(target))return warn('Enter whole levels and a target.');
      const roll=Dice.expr('1d20').total,r=P.check(id,level,target,roll);
      const msg=(id==='dispel'?'Dispel':'Spell resistance')+' · '+roll+' + '+r.bonus+' = '+r.total+' vs '+r.dc+' · '+(r.pass?'success':'failure');
      act(msg,()=>{});m.querySelector('#checkResult').textContent=msg;return;
    }
    case 'growth':return growth(ch);
    case 'plan':UI.closeModal();return Plan35.open();
    case 'feats':return feats(ch);
    case 'health':return health(ch);
    case 'link':UI.closeModal();return F.panel();
    case 'checkUpdate':{
      const ok=await PG.updates?.check?.();
      return UI.toast({text:ok?'Update check completed':'Check unavailable. Verify your installed build and network.'});
    }
    case 'modes':return modal('Interface detail','<p>Simple keeps the Field shortcut. Standard adds live action counts. Advanced adds a direct reaction shortcut.</p>'+
      row(['Simple','Standard','Advanced'].map(x=>btn('mode',x,x)).join(''))+
      row(btn('pad',ch.ui.padEnabled?'Disable controller':'Enable controller')+btn('critEffects',ch.ui.critEffects?'Disable critical effects':'Enable critical effects'))+
      '<p>Standard gamepad · D-pad moves focus, A activates a focused button, B closes a tool and Start opens quick access. Use keyboard or mouse for text and dropdowns.</p>');
    case 'mode':if(['Simple','Standard','Advanced'].includes(id))A.edit(c=>{c.ui.detailMode=id;});return UI.closeModal();
    case 'stages':return stages(ch);
    case 'buildStages':{
      const hp=E.healthPool(ch),mods=[];
      for(let i=0;i<3;i++)if(m.querySelector('#enabled'+i).checked)
        mods.push(P.threshold(hp.id,num('percent'+i),val('bonus'+i),num('amount'+i)));
      if(!mods.length||mods.some(x=>!x)||!val('stageName'))return warn('Name the ability and use whole thresholds from 1 to 100 with changes from −100 to 100.');
      const name=val('stageName');
      UI.closeModal();return UI.editFeature(null,{name,mode:'passive',mods,cat:'Homebrew',desc:'Conditional bonuses based on current HP.'});
    }
    case 'formula':return modal('Test a formula',field('formula','Expression using this sheet','@bab + @str.mod')+btn('eval','Preview')+'<p id="preview" role="status"></p>');
    case 'eval':{
      const src=val('formula'),error=E.formulaError(src);
      const V=E.compute(E.clone(ch));
      m.querySelector('#preview').textContent=error||('Result · '+E.evalIn(V,src));return;
    }
    case 'crew':return crew(ch);
    case 'companions':UI.closeModal();return RPGNav.go('sheet:companions');
    case 'order':{
      const list=[...(ch.d35.companions||[]),...(ch.combat.minions||[])],i=list.findIndex(x=>x.id===id);
      if(i>=0){const order=val('order'+i);act('Updated order for '+list[i].name,()=>{list[i].order=order;});}
      return crew(ch);
    }
    case 'camp':return camp(ch);
    case 'assign':{
      const who=val('who'),duty=val('duty'),when=val('when');
      if(!who)return warn('Choose a character.');
      act('Assigned '+duty,c=>(c.d35.duties||=[]).push({who,duty,when,id:E.uid('duty')}));
      return camp(ch);
    }
    case 'finishDuty':case 'cancelDuty':{
      const duty=ch.d35.duties?.find(x=>x.id===id);if(!duty)return;
      act((k==='finishDuty'?'Completed ':'Cancelled ')+duty.duty,c=>{
        c.d35.duties=c.d35.duties.filter(x=>x.id!==id);
        if(k==='finishDuty'){
          const book=c.sessionBook||={entries:[],pins:[]};
          book.entries.push({id:E.uid('note'),type:'Note',title:duty.duty+' · '+duty.who+' #'+(book.entries.length+1),body:duty.when,at:Date.now(),done:true});
        }
      });return camp(ch);
    }
  }
  if(!dm())return;
  const s=DM35.state(),c=s.challenge;
  switch(k){
    case 'schedule':return schedule();
    case 'weather':case 'random':{
      const choices=k==='weather'?['Clear skies','Steady rain','High winds','Dense fog','Thunderstorm','Unseasonable heat']:wilderness[val('terrain61')];
      m.querySelector('#event61').value=choices[Dice.expr('1d6').total-1];return;
    }
    case 'scheduleAdd':case 'toggleEvent':case 'removeEvent':{
      const cal=Calendar32.state(),events=s.agenda||=[];
      if(k==='scheduleAdd'){
        const text=val('event61'),hours=num('hours61');
        if(!text||!checkNum(hours,0,87600))return warn('Enter an event and a whole number of hours.');
        events.push({calendar:cal.id,id:E.uid('event'),text,at:clock(cal)+hours*60});
      }else{
        const i=events.findIndex(x=>x.id===id&&x.calendar===cal.id);
        if(i<0)return;
        if(k==='removeEvent')events.splice(i,1);else events[i].done=!events[i].done;
      }
      DM35.save();A.render();return schedule();
    }
    case 'waves':return waves();
    case 'hold':{
      const ids=new Set([...m.querySelectorAll('[data-wave-id]:checked')].map(x=>x.dataset.waveId));
      const monsters=s.enc.filter(x=>ids.has(x.id)),trigger=val('trigger');
      if(!monsters.length||!trigger)return warn('Select monsters and enter a trigger.');
      (s.waves||=[]).push({id:E.uid('wave'),trigger,monsters});
      s.enc=s.enc.filter(x=>!ids.has(x.id));break;
    }
    case 'deploy':{
      const index=s.waves?.findIndex(x=>x.id===id);
      if(index>=0)s.enc.push(...s.waves.splice(index,1)[0].monsters);break;
    }
    case 'challenge':return challenge();
    case 'startChallenge':{
      const name=val('name'),dc=num('dc'),goal=num('goal');
      if(!name||!checkNum(dc)||!checkNum(goal,1,100))return warn('Enter a check, DC and goal from 1 to 100.');
      s.challenge={name,dc,goal,scores:[]};break;
    }
    case 'score':{
      const who=val('who'),total=num('score');
      if(!who||!checkNum(total,-1000))return warn('Enter the participant and a whole roll total.');
      c.scores.push({id:E.uid('roll'),who,total});break;
    }
    case 'undoScore':c.scores=c.scores.filter(x=>x.id!==id);break;
    case 'request':{
      if(!F.connected||!F.status.isGM)return warn('Connect as GM to request rolls.');
      if(!await UI.confirm('Request party rolls?',c.name+' · DC '+c.dc+' will be posted publicly.','Send'))return;
      const result=await F.sendGM({note:'Please roll '+c.name+' against DC '+c.dc},'all');
      UI.toast({text:result?.ok?'Rolls requested':'Request failed'});return challenge();
    }
    case 'endChallenge':(s.challengeHistory||=[]).unshift(c);s.challengeHistory.length=Math.min(s.challengeHistory.length,30);delete s.challenge;break;
    default:return;
  }
  DM35.save();A.render();return ['hold','deploy'].includes(k)?waves():challenge();
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-play]');if(!b)return;
  run(b.dataset.play,b.dataset.key,b.closest('.play-tools')).catch(err=>{console.error(err);warn('Could not open this tool. Check the current character.');});
});
})();
