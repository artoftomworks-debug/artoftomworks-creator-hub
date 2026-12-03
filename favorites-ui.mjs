// 2026-12-01 (Claude) · Kedvencek a felületen: ★ jelölés, „Gyakran használt”, fejléc-gyorssáv (az első 5),
// húzással rendezhető sorrend. A tár a szerveren van (favorites.mjs); régi (újra nem indított) szervernél
// a böngésző tárolja, és az első alkalommal átkerül a szerverre.
const LOCAL='creatorHub.favorites';
export const BAR_SIZE=5;
const readLocal=()=>{try{return JSON.parse(localStorage.getItem(LOCAL)||'null');}catch{return null;}};
const writeLocal=v=>{try{localStorage.setItem(LOCAL,JSON.stringify(v));}catch{}};
export function shortLabel(label){return String(label||'').split(' · ')[0].trim();}
export function createFavoriteStore({request}){
 let state={items:[],bar:true,uses:{}},server=true,timer=0;const listeners=new Set();
 const emit=()=>{for(const fn of listeners)try{fn(state);}catch{}};
 const persist=()=>{clearTimeout(timer);writeLocal(state);timer=setTimeout(()=>{if(server)void request('favorites-save',state).catch(()=>{server=false;});},300);};
 async function load(){
  try{
   const remote=await request('favorites',{});server=true;
   const local=readLocal();
   if(!remote.items.length&&local?.items?.length){state={...remote,...local};persist();}else state=remote;
  }catch{server=false;state={items:[],bar:true,uses:{},...(readLocal()||{})};}
  emit();return state;
 }
 return {
  load,
  get state(){return state;},
  has:id=>state.items.includes(id),
  toggle(id){state={...state,items:state.items.includes(id)?state.items.filter(x=>x!==id):[...state.items,id]};persist();emit();},
  move(id,toIndex){const items=state.items.filter(x=>x!==id);items.splice(Math.max(0,Math.min(items.length,toIndex)),0,id);state={...state,items};persist();emit();},
  setBar(on){state={...state,bar:!!on};persist();emit();},
  use(id){const uses={...state.uses,[id]:(state.uses[id]||0)+1};state={...state,uses};persist();},
  frequent(n=3){return Object.entries(state.uses).sort((a,b)=>b[1]-a[1]).map(([id])=>id).filter(id=>!state.items.includes(id)).slice(0,n);},
  onChange(fn){listeners.add(fn);return ()=>listeners.delete(fn);}
 };
}
// Egy ☆/★ gomb – kattintásra a kedvencek közé tesz / kivesz; a fő gomb kattintását nem indítja el.
export function starButton(store,id,{label='Kedvencekhez'}={}){
 const b=document.createElement('button');b.type='button';b.className='favoriteStar';b.dataset.favorite=id;
 const paint=()=>{const on=store.has(id);b.textContent=on?'★':'☆';b.setAttribute('aria-pressed',String(on));b.title=on?'Eltávolítás a kedvencek közül':label;b.setAttribute('aria-label',b.title);};
 b.onclick=e=>{e.stopPropagation();e.preventDefault();store.toggle(id);};
 paint();const off=store.onChange(()=>{if(!b.isConnected){off();return;}paint();});return b;
}
// Fejléc-gyorssáv: az első BAR_SIZE kedvenc. Húzással rendezhető; elrejthető a keresőből.
export function createFavoriteBar({store,nav,resolve}){
 const bar=document.createElement('div');bar.className='favoriteBar';bar.id='favoriteBar';bar.setAttribute('role','toolbar');bar.setAttribute('aria-label','Kedvenc eszközök');
 let dragId='';
 function render(){
  const items=store.state.items.map(id=>({id,command:resolve(id)})).filter(x=>x.command).slice(0,BAR_SIZE);
  bar.replaceChildren();bar.hidden=!store.state.bar||!items.length;
  for(const [index,{id,command}] of items.entries()){
   const b=document.createElement('button');b.type='button';b.className='favoriteBarItem';b.textContent=shortLabel(command.label);b.title=command.label;b.draggable=true;b.dataset.favorite=id;
   b.onclick=()=>void command.run();
   b.ondragstart=e=>{dragId=id;e.dataTransfer.setData('text/plain',id);e.dataTransfer.effectAllowed='move';};
   b.ondragover=e=>{if(dragId){e.preventDefault();b.classList.add('isDropTarget');}};
   b.ondragleave=()=>b.classList.remove('isDropTarget');
   b.ondrop=e=>{e.preventDefault();b.classList.remove('isDropTarget');if(dragId&&dragId!==id)store.move(dragId,index);dragId='';};
   b.ondragend=()=>{dragId='';};
   bar.append(b);
  }
 }
 store.onChange(render);
 const place=()=>{if(!nav)return;const anchor=nav.querySelector('#studioSearchButton');if(anchor)anchor.after(bar);else nav.prepend(bar);};
 place();render();
 return {element:bar,render};
}
