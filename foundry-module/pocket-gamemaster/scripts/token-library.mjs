// PGM Token Library: direct local bridge only; no world socket commands.
const DIR='pgm-tokens';
const MAX_DATA=1800000;
const idOK=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{16,80}$/.test(v);
const number=(v,min,max,integer=false)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max&&(!integer||Number.isInteger(v));
export function tokenOptions(m){
 const name=typeof m.name==='string'?m.name.trim():'';
 if(!name||name.length>100||!number(m.width,0.5,12)||!number(m.height,0.5,12)||!number(m.scale,0.25,4)||!number(m.quantity,1,40,true)||typeof m.hidden!=='boolean'||typeof m.hideName!=='boolean')throw Error('Invalid token configuration.');
 return {name,width:m.width,height:m.height,scale:m.scale,quantity:m.quantity,hidden:m.hidden,hideName:m.hideName};
}
export function decodeImage(data){
 if(typeof data!=='string'||data.length>MAX_DATA)throw Error('Artwork exceeds upload limit.');
 const m=/^data:image\/(webp|png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(data);if(!m)throw Error('Only raster images are supported.');
 const b=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));
 const ascii=(i,n)=>String.fromCharCode(...b.slice(i,i+n));
 const ok=m[1]==='webp'?ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP':m[1]==='png'?b[0]===137&&ascii(1,3)==='PNG'&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10:b[0]===255&&b[1]===216&&b[2]===255;
 if(!ok||b.length<16)throw Error('Invalid image data.');return {bytes:b,mime:'image/'+m[1],ext:m[1]==='jpeg'?'jpg':m[1]};
}
function bounds(c){const d=c.dimensions||c.scene?.dimensions||{},r=d.sceneRect||{x:d.sceneX,y:d.sceneY,width:d.sceneWidth,height:d.sceneHeight};if(![r.x,r.y,r.width,r.height].every(Number.isFinite)||r.width<=0||r.height<=0)throw Error('Scene bounds are unavailable.');return r;}
export function placements(c,o,x,y){
 const r=bounds(c),g=Number(c.grid?.size||c.dimensions?.size||c.scene?.grid?.size);if(!(g>0))throw Error('Scene grid size unavailable.');
 const w=o.width*g,h=o.height*g,cols=Math.ceil(Math.sqrt(o.quantity)),rows=Math.ceil(o.quantity/cols);
 if(w*cols>r.width||h*rows>r.height)throw Error('Requested group does not fit in the scene.');
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<r.x||y<r.y||x>r.x+r.width||y>r.y+r.height)throw Error('Drop inside the scene.');
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));let left=clamp(x-w/2,r.x,r.x+r.width-w*cols),top=clamp(y-h/2,r.y,r.y+r.height-h*rows);
 // Align to square grid where possible; non-square grids use unsnapped coordinates.
 if(c.grid?.isSquare){const ax=Math.ceil(r.x/g)*g,ay=Math.ceil(r.y/g)*g,bx=Math.floor((r.x+r.width-w*cols)/g)*g,by=Math.floor((r.y+r.height-h*rows)/g)*g;if(ax<=bx)left=clamp(Math.round(left/g)*g,ax,bx);if(ay<=by)top=clamp(Math.round(top/g)*g,ay,by);}
 return Array.from({length:o.quantity},(_,i)=>({x:Math.round(left+i%cols*w),y:Math.round(top+Math.floor(i/cols)*h)}));
}
// Scene-wide numbering is independent of art and template identity. Never rename existing tokens on placement.
export function numberedNames(base, quantity, existing) {
 const name=String(base??'').trim();
 if(!name||name.length>100||!Number.isInteger(quantity)||quantity<1||quantity>300)throw Error('Invalid numbering request.');
 const norm=x=>String(x??'').trim().toLowerCase(); const prefix=norm(name)+' ';
 const used=new Set(Array.from(existing,norm));let max=0;
 for(const v of used){if(!v.startsWith(prefix))continue;const suffix=v.slice(prefix.length);if(!/^[1-9]\d*$/.test(suffix))continue;const n=Number(suffix);if(Number.isSafeInteger(n))max=Math.max(max,n);}
 if(max>Number.MAX_SAFE_INTEGER-quantity)throw Error('Token numbering limit reached. Choose a different base name.');
 return Array.from({length:quantity},()=>`${name} ${++max}`);
}
export function installTokenLibrary(send,isLinked){
 const tickets=new Map(),uploads=new Map(),processed=new Map();let queue=Promise.resolve(),generation=0;
 const gm=()=>!!game.user?.isGM&&isLinked();
 const world=()=>`${window.location.origin}|${game.world.id}`;
 const scene=()=>canvas?.ready?canvas.scene:null;
 const reset=()=>{generation++;tickets.clear();processed.clear();uploads.clear();};
 Hooks.on('canvasTearDown',reset);Hooks.on('canvasReady',reset);
 const check=(m,g)=>{if(!gm())throw Error('Foundry GM link required.');const s=scene();if(!s||m.world!==world()||m.sceneId!==s.id||g!==generation)throw Error('Scene or connection changed.');return s;};
 const result=(m,r)=>{if(gm())send({type:'pgm-token-result',requestId:m.requestId,...r});};
 async function prepare(m,g){
  check(m,g);const o=tokenOptions(m);if(!idOK(m.artId))throw Error('Invalid artwork ID.');const image=decodeImage(m.image);
  const picker=globalThis.foundry?.applications?.apps?.FilePicker?.implementation||globalThis.FilePicker?.implementation||globalThis.FilePicker;if(!picker?.upload||!picker?.createDirectory)throw Error('Foundry file upload API unavailable.');
  const key=m.artId+'-'+image.ext;let path=uploads.get(key);
  if(!path){try{await picker.createDirectory('data',DIR);}catch(e){/* already exists or upload will report failure */}check(m,g);
   const name='token-'+m.artId+'.'+image.ext;const res=await picker.upload('data',DIR,new File([image.bytes],name,{type:image.mime}),{}, {notify:false});
   path=res?.path;if(path!==DIR+'/'+name)throw Error('Foundry did not confirm the expected upload path.');check(m,g);if(uploads.size>=500)uploads.delete(uploads.keys().next().value);uploads.set(key,path);
  }
  for(const [k,v] of tickets)if(v.expires<Date.now()||v.artId===m.artId)tickets.delete(k);if(tickets.size>=50)tickets.delete(tickets.keys().next().value);
  const ticket=foundry.utils.randomID(32);tickets.set(ticket,{...o,path,artId:m.artId,world:m.world,sceneId:m.sceneId,expires:Date.now()+600000,g});return {ok:true,ticket};
 }
 async function place(ticket,x,y,g){
  if(!gm())throw Error('Foundry GM link required.');const t=tickets.get(ticket);if(!t||t.expires<Date.now()||t.g!==g)throw Error('Placement expired; prepare the artwork again.');const s=check(t,g);
  const points=placements(canvas,t,x,y);tickets.delete(ticket); // one use even if server result is uncertain
  const names=numberedNames(t.name,t.quantity,Array.from(s.tokens,x=>x.name));
  const data=points.map((p,i)=>({...p,name:names[i],width:t.width,height:t.height,hidden:t.hidden,displayName:t.hideName?0:50,actorId:null,actorLink:false,texture:{src:t.path,scaleX:t.scale,scaleY:t.scale}}));
  const created=await s.createEmbeddedDocuments('Token',data);return {ok:created.length===data.length,count:created.length,error:created.length===data.length?'':'Partial placement; check scene before retrying.'};
 }
 async function resize(m,g){
  const s=check(m,g);if(!number(m.width,.5,12)||!number(m.height,.5,12)||!number(m.scale,.25,4))throw Error('Invalid token dimensions.');
  const ids=[...new Set((canvas.tokens?.controlled||[]).map(t=>t.id))];if(!ids.length||ids.length>200)throw Error('Select 1–200 tokens in Foundry.');
  if(ids.some(id=>!s.tokens.get(id)))throw Error('Selection changed.');
  const updates=ids.map(_id=>({_id,width:m.width,height:m.height,'texture.scaleX':m.scale,'texture.scaleY':m.scale}));const changed=await s.updateEmbeddedDocuments('Token',updates);return {ok:changed.length===ids.length,count:changed.length,error:changed.length===ids.length?'':'Partial resize; check scene.'};
 }
 async function run(m,g){
  if(!gm()||!idOK(m.requestId))return;
  if(processed.has(m.requestId)){result(m,processed.get(m.requestId));return;}
  let r;try{check(m,g);if(m.type==='pgm-token-prepare')r=await prepare(m,g);else if(m.type==='pgm-token-center'){const rect=bounds(canvas);r=await place(m.ticket,rect.x+rect.width/2,rect.y+rect.height/2,g);}else if(m.type==='pgm-token-resize')r=await resize(m,g);else throw Error('Unknown token action.');}catch(e){r={ok:false,error:String(e.message||e)};}
  if(g!==generation)return;if(processed.size>=200)processed.delete(processed.keys().next().value);processed.set(m.requestId,r);result(m,r);
 }
 Hooks.on('dropCanvasData',(c,d)=>{if(d?.type!=='PGMToken')return;const g=generation;if(gm()&&idOK(d.ticket)){queue=queue.then(async()=>{try{const r=await place(d.ticket,Number(d.x),Number(d.y),g);if(!r.ok)throw Error(r.error);ui.notifications.info(`Placed ${r.count} PGM token(s).`);if(gm())send({type:'pgm-token-placed',ticket:d.ticket,count:r.count});}catch(e){ui.notifications.error(String(e.message||e));if(gm())send({type:'pgm-token-placed',ticket:d.ticket,error:String(e.message||e)});}}).catch(console.error);}return false;});
 return {handle(m){if(!gm())return;const g=generation;queue=queue.then(()=>run(m,g)).catch(console.error);},reset};
}
