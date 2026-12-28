(function(){
'use strict';
const W=window.Workshop35={}, esc=UI.esc;
const props=W.properties={
  flaming:{damage:'fire'}, frost:{damage:'cold'}, shock:{damage:'electricity'},
  keen:{note:'Double threat range for piercing or slashing weapons'},
  shadow:{skill:'Hide'}, silent:{skill:'Move Silently'}, slick:{skill:'Escape Artist'}
};
W.dice=it=>Object.entries(props).filter(([id,p])=>p.damage && it.enchantments?.includes(id))
  .map(([,p])=>({d:'1d6',type:p.damage}));
W.fields=it=>'<details><summary>Enchantment workshop</summary><p class="hint">Select a weapon or armor above and set its enhancement to +1 or higher. Prices include masterwork. Price double weapons separately per end.</p>'+
  '<label>Ordinary base price in gp <input class="in" type="number" id="ieBase" min="0" step="0.01" value="'+esc(String(it.baseGp??''))+'"></label>'+
  Object.entries(props).map(([id,p])=>'<label style="display:block"><input type="checkbox" data-enchant="'+id+'" '+(it.enchantments?.includes(id)?'checked':'')+'> '+id+' · '+
  (p.skill?'armor +5 competence on '+p.skill+' (3,750 gp)':(p.note||'+1d6 '+p.damage)+' (+1 equivalent)')+'</label>').join('')+
  '<p id="iePrice"></p><button type="button" class="mini-btn" id="ieApply">Use calculated value</button></details>';
W.quote=(m,f)=>{
  const ids=[...m.querySelectorAll('[data-enchant]:checked')].map(x=>x.dataset.enchant);
  const weapon=f('ieWp').checked, armor=f('ieAk').value;
  const base=+f('ieBase').value, enh=+f(weapon?'ieWe':'ieAe').value;
  const effective=enh+(weapon?ids.length:0), master=weapon?300:150;
  const magic=effective**2*(weapon?2000:1000)+(weapon?0:3750*ids.length);
  const price=Math.round((base+master+magic)*100)/100;
  const error=weapon===!!armor?'Choose either weapon or armor':
    ids.some(id=>props[id].skill?weapon||armor==='shield':!weapon)?'Remove incompatible properties':
    ids.includes('keen')&&!/slashing|piercing|\b[ps]\b/i.test(f('ieWt').value)?'Keen needs slashing or piercing damage':
    !Number.isInteger(enh)||enh<1||enh>5||effective>10?'Use +1 to +5 enhancement and up to +10 equivalent':
    base<0||base>1e6?'Check the base price':'';
  const manual=weapon&&f('ieWdb').checked;
  f('iePrice').textContent=error||(manual?'Price each end manually':!f('ieBase').value?'Enter the ordinary price first':
    base+' base + '+master+' masterwork + '+magic+' magic (+'+effective+' equivalent) = '+price+' gp');
  f('ieApply').disabled=!!error||manual||!f('ieBase').value;
  f('ieApply').onclick=()=>{f('ieV').value=price+' gp';f('ieV').dispatchEvent(new Event('input',{bubbles:true}));};
  return {ids,error:ids.length?error:''};
};
W.studio=queue=>{
  const key='pg.itemStudio.v1';
  let items;
  try {items=JSON.parse(localStorage.getItem(key)||'[]');}
  catch {return UI.toast({text:'Cannot read item studio',kind:'warn'});}
  const save=()=>{
    try {localStorage.setItem(key,JSON.stringify(items));}
    catch {return UI.toast({text:'Storage full. Template was not saved.',kind:'warn'});}
    UI.closeModal();W.studio(queue);
  };
  const m=UI.modal({title:'Item studio',body:'<p>Templates stay on this device. Queue a copy to customize a reward. Exports include private DM notes.</p>'+
    items.map((it,i)=>'<section class="panel"><strong>'+esc(it.name)+'</strong> · '+esc(it.kind)+' · '+esc(it.value||'Unpriced')+
      '<p>'+esc((it.enchantments||[]).join(', '))+'</p>'+['Queue','Edit','Delete'].map(a=>'<button class="mini-btn" data-studio="'+a+'" data-index="'+i+'">'+a+'</button>').join('')+'</section>').join(''),
    footer:'<button class="btn" data-studio="Export">Export DM collection</button><button class="btn primary" data-studio="New">New template</button>'});
  m.onclick=async e=>{
    const b=e.target.closest('[data-studio]');if(!b)return;
    const i=Number(b.dataset.index), action=b.dataset.studio;
    if(action==='Export'){
      try {if((await PG.files.saveText({name:'DM-items.json',kind:'json',text:JSON.stringify(items,null,2)}))?.ok)return;}
      catch {}
      return UI.toast({text:'Collection was not exported',kind:'warn'});
    }
    if(action==='Delete'){
      if(!window.confirm('Delete '+items[i].name+'?'))return;
      items.splice(i,1);return save();
    }
    UI.closeModal();
    if(action==='Queue')return queue(Engine.clone(items[i]));
    Body35.itemEditor(null,items[i],it=>{items[action==='New'?items.length:i]=it;save();});
    document.querySelector('#ieGo').textContent='Save template';
  };
};
W.inspect=it=>{
  const B=Body35,slot=B.equipSlotFor(it);
  const current=!it.equipped&&slot&&slot!=='orbit'&&D35.equipped(App.ch.d35).find(x=>B.slotOf(x)===slot);
  const card=(x,title)=>{
    if(x.unid||x.unidentified)return '<section class="panel">Unidentified</section>';
    const w=x.weapon,a=x.armor;
    const lines=[x.kind,x.rarity,x.value||x.cost||x.price,x.weightUnknown?'Weight unknown':(x.weight||0)+' lb',
      w&&[w.dmg,w.type,w.crit].join(' · '),a&&('AC +'+a.bonus+' · check penalty '+a.acp+' · spell failure '+a.asf),
      x.enh&&'Enhancement +'+x.enh,...(x.enchantments||[]),x.bonusText,x.charges&&x.charges.cur+'/'+x.charges.max+' charges',x.desc];
    return '<section class="panel" style="flex:1;overflow-wrap:anywhere"><small>'+title+'</small><h3>'+esc(x.name)+'</h3>'+
      lines.filter(Boolean).map(v=>'<p>'+esc(String(v))+'</p>').join('')+'</section>';
  };
  const can=(!it.broken&&B.canEquip(it))||it.equipped;
  const changes=can&&!current?.unidentified&&!current?.unid?SessionBook.compare(it.id):[];
  const modal=UI.modal({title:'Inspect equipment',cls:'wide',body:'<div style="display:flex;gap:12px">'+card(it,it.equipped?'Equipped':'Selected')+
    (current?card(current,'Currently equipped'):'')+'</div>'+changes.map(([stat,a,b])=>'<p>'+esc(stat)+' '+esc(String(a??'—'))+' → '+esc(String(b??'—'))+'</p>').join(''),
    footer:can?'<button class="btn primary" id="inspectEquip">'+(it.equipped?'Take off':'Equip')+'</button>':''});
  if(can)modal.querySelector('#inspectEquip').onclick=()=>{UI.closeModal();B.toggleEquip(it.id);};
};
})();
