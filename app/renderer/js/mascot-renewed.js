/* Azalea's illustrated, interactive reference library. All navigation uses the real compendium. */
(function(){'use strict';
const C=window.Chibi, UI=window.UI, APP=window.App, esc=UI.esc||((v)=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
const folder='mascots/bard-library/', scene=folder+'library-room.webp', blink=folder+'library-blink.webp', portrait=folder+'library-portrait.webp';
const tabs=new Set(['srd','library','find','import']);
const media=window.matchMedia?.('(prefers-reduced-motion: reduce)');
const route=()=>UI.state?.tab, motion=()=>APP.settings?.motion!==false&&!media?.matches&&!document.hidden;
function active(){const g=C.cfg(),s=C.sprite();return !!(tabs.has(route())&&g.setup&&!g.hidden&&s?.look?.urls?.['renewed-idle-f01']);}
// Coordinates in the 836 × 470 visual reference, converted to percentages of the exact image.
const books=[
 ['classes','Classes',[[38,94],[76,86],[210,117],[213,153],[83,135],[38,138]]],
 ['feats','Feats',[[34,139],[83,137],[216,154],[220,191],[81,174],[29,177]]],
 ['spells','Spells',[[28,178],[82,175],[220,193],[222,227],[80,215],[26,219]]],
 ['races','Races',[[26,220],[81,217],[224,229],[225,261],[79,255],[24,258]]],
 ['subraces','Subraces',[[27,260],[80,257],[224,263],[223,294],[80,293],[27,294]]],
 ['equipment','Equipment',[[61,296],[222,296],[219,332],[62,331]]],
 ['magicItems','Items',[[626,116],[779,87],[803,116],[804,138],[628,153]]],
 ['monsters','Monsters',[[623,155],[786,139],[810,157],[809,177],[621,192]]],
 ['conditions','Conditions',[[620,193],[787,178],[811,196],[815,215],[617,228]]],
 ['rules','Rules & Mechanics',[[615,230],[789,216],[816,232],[817,254],[613,264]]],
 ['@settings','Settings',[[613,266],[790,254],[812,269],[807,292],[611,296]]],
 ['@library','Homebrew',[[612,298],[785,294],[779,330],[614,333]]]
];
const more=[['skills','Skills'],['powers','Psionic powers'],['domains','Domains'],['weapons','Weapons'],['armor','Armor & shields'],['goods','Adventuring gear'],['all','All references'],['@find','Search character'],['@import','Import character']];
let visible=false,lastRoute='',preloaded=false,refreshing=false,lastSpeech='',draft='',blinkTimer=0,blinkEnd=0,blinkNode=null,flip=null;
function stopBlink(){clearTimeout(blinkTimer);clearTimeout(blinkEnd);blinkTimer=blinkEnd=0;if(blinkNode)blinkNode.classList.remove('az-closed');blinkNode=null;}
function scheduleBlink(node){if(!node||!motion()){stopBlink();return;}if(blinkNode===node&&blinkTimer)return;stopBlink();blinkNode=node;const next=()=>{blinkTimer=setTimeout(()=>{if(blinkNode!==node||!node.isConnected||!motion()){stopBlink();return;}if(node.complete&&node.naturalWidth){node.classList.add('az-closed');blinkEnd=setTimeout(()=>node.classList.remove('az-closed'),105+Math.random()*45);}next();},3500+Math.random()*4400);};next();}
function cancelFlip(){flip?.cancel();flip=null;}
function revealResult(){cancelFlip();const result=document.querySelector('.srd-results');if(!result||!motion())return;const leaf=document.createElement('div');leaf.className='az-page-reveal';leaf.setAttribute('aria-hidden','true');leaf.innerHTML='<span class="az-leaf-edge"></span>';result.appendChild(leaf);const a=leaf.animate([{transform:'perspective(1300px) rotateY(0deg)',opacity:.86},{transform:'perspective(1300px) rotateY(48deg)',opacity:.72,offset:.38},{transform:'perspective(1300px) rotateY(90deg)',opacity:0}],{duration:380,easing:'cubic-bezier(.22,.7,.18,1)'});flip=a;const end=()=>{leaf.remove();if(flip===a)flip=null;};a.onfinish=end;a.oncancel=end;}
function preload(){if(preloaded)return;preloaded=true;for(const src of [scene,blink,portrait]){const i=new Image();i.src=src;}}
function roomHTML(){preload();return '<div class="rpg-page az-room-page"><section class="az-room" aria-label="Azalea’s reference library"><div class="az-scene"><img class="az-background" src="'+scene+'" alt="Azalea at her desk surrounded by twelve labeled reference books" draggable="false"><img class="az-blink" src="'+blink+'" alt="" aria-hidden="true" draggable="false"><div class="az-tome-glow" aria-hidden="true"></div><div class="az-lamp left" aria-hidden="true"></div><div class="az-lamp right" aria-hidden="true"></div><div class="az-motes" aria-hidden="true">'+Array.from({length:8},(_,i)=>'<i style="--i:'+i+';left:'+(29+i*6)+'%;top:'+(71-(i%3)*9)+'%"></i>').join('')+'</div>'+books.map(([k,n,points])=>{const poly=points.map(([x,y])=>(x/836*100).toFixed(3)+'% '+(y/470*100).toFixed(3)+'%').join(',');const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);const l=Math.min(...xs)/836*100,t=Math.min(...ys)/470*100,w=(Math.max(...xs)-Math.min(...xs))/836*100,h=(Math.max(...ys)-Math.min(...ys))/470*100;const local=points.map(([x,y])=>((x-Math.min(...xs))/(Math.max(...xs)-Math.min(...xs))*100).toFixed(3)+'% '+((y-Math.min(...ys))/(Math.max(...ys)-Math.min(...ys))*100).toFixed(3)+'%').join(',');return '<button type="button" class="az-book" data-az-book="'+esc(k)+'" aria-label="Open '+esc(n)+'" title="Open '+esc(n)+'" style="--l:'+l+'%;--t:'+t+'%;--w:'+w+'%;--h:'+h+'%;--bw:'+10000/w+'%;--bh:'+10000/h+'%;--bx:'+l/(100-w)*100+'%;--by:'+t/(100-h)*100+'%;--shape:polygon('+local+')"><span class="az-book-face" aria-hidden="true"></span><span class="az-book-shine" aria-hidden="true"></span></button>';}).join('')+'</div><div class="az-desk-controls"><div class="az-dialogue" aria-live="polite"><b>Azalea</b><span class="az-message">'+esc(lastSpeech||'Choose a volume, or ask the library to find a rule.')+'</span></div><form class="az-search" data-az-search><label for="azQuery">Search all references</label><div><input id="azQuery" class="in" type="search" placeholder="Find a spell, feat, rule…" maxlength="300" value="'+esc(draft)+'"><button class="btn primary" type="submit">Search</button></div></form></div></section><section class="az-extra" aria-label="Additional reference volumes"><h2>More volumes</h2><div class="az-extra-books">'+more.map(([k,n])=>'<button type="button" class="az-volume" data-az-book="'+esc(k)+'">'+esc(n)+'</button>').join('')+'</div></section><details class="az-access"><summary>All book categories (text navigation)</summary><div class="az-extra-books">'+books.map(([k,n])=>'<button type="button" data-az-book="'+esc(k)+'" class="btn">'+esc(n)+'</button>').join('')+'</div></details></div>';}
function sync(){const t=route(),wanted=active(),was=visible;visible=wanted;C.setLibraryMode(wanted);const board=document.getElementById('board');if(!board)return;board.classList.toggle('az-no-motion',!motion());
 if(!wanted){stopBlink();cancelFlip();board.querySelector('#mascotLibraryHost')?.remove();lastRoute=t;if(board.querySelector('.az-room')&&!refreshing){refreshing=true;try{UI.renderBoard();}finally{refreshing=false;}}return;}
 preload();if(t==='srd'&&!board.querySelector('.az-room')&&window.SRDCompendium?.isRoom?.()&&!refreshing){refreshing=true;try{UI.renderBoard();}finally{refreshing=false;}return;}
 if(board.querySelector('.az-room')){board.querySelector('#mascotLibraryHost')?.remove();fitRoom();const el=board.querySelector('.az-room');scheduleBlink(el.querySelector('.az-blink'));if(!was||lastRoute!==t)el.classList.add('az-enter');}
 else {stopBlink();if(!motion())cancelFlip();const host=board.querySelector(':scope > .rpg-page,:scope > .ws-page')||board;let p=host.querySelector('#mascotLibraryHost');if(!p){p=document.createElement('section');p.id='mascotLibraryHost';p.className='az-compact';p.innerHTML='<img src="'+portrait+'" alt="Azalea" draggable="false"><div><b>Azalea</b><p class="az-message" aria-live="polite"></p></div>';host.prepend(p);}p.querySelector('.az-message').textContent=lastSpeech||'Let’s find what you need.';}
 lastRoute=t;
}
function fitRoom(){const board=document.getElementById('board'),room=board?.querySelector('.az-room');if(room&&board.clientHeight>0)room.style.setProperty('--az-max',Math.max(360,(board.clientHeight-110)*1672/941)+'px');}
window.addEventListener('resize',fitRoom);
function speech(text){if(!visible)return;lastSpeech=String(text||'').slice(0,500);document.querySelectorAll('#board .az-message').forEach(e=>e.textContent=lastSpeech);}
function thinking(on){if(on)speech('I’m looking through the rules…');else if(lastSpeech==='I’m looking through the rules…')speech('Let’s take a look.');}
function reaction(kind){const lines={nat20:'A natural 20! Nicely done.',crit:'A critical hit!',levelUp:'A new level! Let’s see what you unlocked.',fightEnd:'The encounter is over.'};if(lines[kind])speech(lines[kind]);}
function open(k){if(k.startsWith('@')){const t=k.slice(1);UI.state.tab=t;document.getElementById('board').scrollTop=0;APP.render();return;}
 if(window.SRDCompendium?.open(k)){revealResult();document.getElementById('srdSearch')?.focus({preventScroll:true});}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-az-book],[data-az-shelves]');if(!b)return;if(b.hasAttribute('data-az-shelves')){cancelFlip();window.SRDCompendium?.shelves();document.querySelector('.az-book')?.focus({preventScroll:true});}else open(b.dataset.azBook);});
document.addEventListener('input',e=>{if(e.target.id==='azQuery')draft=e.target.value;});
document.addEventListener('submit',e=>{if(!e.target.matches('[data-az-search]'))return;e.preventDefault();const q=e.target.querySelector('input').value;draft='';if(window.SRDCompendium?.open('all',q))revealResult();document.getElementById('srdSearch')?.focus({preventScroll:true});});
window.MascotRework={sync,active,speech,thinking,reaction,preload,roomHTML};
media?.addEventListener?.('change',sync);document.addEventListener('visibilitychange',sync);if(APP.ch)sync();
})();
