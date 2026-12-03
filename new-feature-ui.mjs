// „Új ×” jelölés az újdonságok mellett. Kattintásra eltűnik; a ⚙ menüben mind látottnak jelölhető, és újra megjeleníthető.
// 2026-12-01 (Claude): hullámok. A „mind látott” csak az addig ismert hullámokra vonatkozik, így egy későbbi
// fejlesztés újdonságai akkor is megjelennek, ha korábban valaki mindent látottnak jelölt.
const storageKey='creatorhub.seenFeatures.2026-11-26';
export const WAVES=['2026-11-26','2026-12-01','2026-12-02'];
export const LATEST_WAVE=WAVES[WAVES.length-1];
const seen=new Set();
let allSeenWave='';
try{
 const saved=JSON.parse(localStorage.getItem(storageKey)||'[]');
 if(Array.isArray(saved))for(const id of saved){
  if(id==='*')allSeenWave=allSeenWave||WAVES[0];
  else if(typeof id==='string'&&id.startsWith('*@')){const w=id.slice(2);if(w>allSeenWave)allSeenWave=w;}
  else seen.add(id);
 }
 if(localStorage.getItem('creatorhub.gridNavigationSeen')==='1')seen.add('grid-navigation');
}catch{}

const hiddenFor=(id,wave)=>seen.has(id)||(!!allSeenWave&&allSeenWave>=wave);

function save(){
 try{localStorage.setItem(storageKey,JSON.stringify([...seen,...(allSeenWave?['*@'+allSeenWave]:[])]));}catch{}
 const gear=document.getElementById('hubGearButton');
 if(gear)gear.dataset.newFeatures=newFeaturesAvailable()?'available':'hidden';
 for(const badge of document.querySelectorAll('[data-new-feature]')){
  badge.hidden=hiddenFor(badge.dataset.newFeature,badge.dataset.newWave||WAVES[0]);
 }
}

export function newBadge(id,{wave=WAVES[0]}={}){
 const badge=document.createElement('button');
 badge.type='button';
 badge.className='featureNewBadge';
 if(wave===LATEST_WAVE)badge.classList.add('featureNewLatest');
 badge.dataset.newFeature=id;
 badge.dataset.newWave=wave;
 badge.textContent='Új ×';
 badge.title='Az Új jelölés elrejtése';
 badge.setAttribute('aria-label',badge.title);
 badge.hidden=hiddenFor(id,wave);
 badge.onclick=e=>{
  e.preventDefault();
  e.stopPropagation();
  seen.add(id);
  save();
 };
 return badge;
}

export function markNew(control,id,options){
 const group=document.createElement('span');
 group.className='featureNewGroup';
 group.append(control,newBadge(id,options));
 return group;
}

// A legfrissebb hullám újdonsága: rövidítés a 2026-12-01 óta bekerült elemekhez.
export const markLatest=(control,id)=>markNew(control,id,{wave:LATEST_WAVE});
export const latestBadge=id=>newBadge(id,{wave:LATEST_WAVE});

export function markAllSeen(){
 allSeenWave=LATEST_WAVE;
 save();
}

export function showNewFeatures(){
 seen.clear();
 allSeenWave='';
 try{localStorage.removeItem('creatorhub.gridNavigationSeen');}catch{}
 save();
}

export const newFeaturesAvailable=()=>allSeenWave<LATEST_WAVE;
