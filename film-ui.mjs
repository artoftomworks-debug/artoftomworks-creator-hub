// 2026-12-01 (Claude) · 🎞 „Filmhez” – közös felületi segéd. Minden belépési pont (Előzmények, a megjelenített
// videó, CineDirector, jelenetsor, storyboard) ugyanezt használja, így egy helyen változik a viselkedés.
import {getLanguage} from './i18n-ui.mjs';
import {latestBadge,markLatest} from './new-feature-ui.mjs';
import {isLanguage} from './i18n.mjs';

export const filmURL=(language='HU')=>'/video-studio?film=1&lang='+(isLanguage(language)?language:'EN');
// Futás közben összerakott üzenetek – a fordítási katalógus sablonkulcsaihoz igazodnak (${0}…).
export const filmAddedText=(added,pending)=>added===0?'A kijelölt klipek már a Film várólistáján vannak.':added+' klip a filmre vár (összesen '+pending+'). A film megnyitásakor az idővonal végére kerülnek.';

export async function addToFilm({request,ids,source}){
 const list=[...new Set((ids||[]).filter(Boolean))];if(!list.length)throw Error('Válassz legalább egy elkészült videót.');
 return request('film/add',{ids:list,source});
}
export function openFilm(){const tab=window.open(filmURL(getLanguage()),'_blank');if(!tab)throw Error('A böngésző letiltotta az új lapot. Engedélyezd a felugró ablakot a helyi Hubnak.');tab.opener=null;}
// Gomb + „Új” jelölés. A kattintás hozzáadja a klip(ek)et, és felajánlja a film megnyitását.
export function filmButton({request,getIds,source,notify=()=>{},label='🎞 Filmhez',id='',status}){
 const b=document.createElement('button');b.type='button';b.textContent=label;if(id)b.id=id;b.title='A közös film idővonalára teszi (Videóműhely). A forrásvideó nem változik.';
 b.onclick=async()=>{b.disabled=true;try{const r=await addToFilm({request,ids:getIds(),source});const text=filmAddedText(r.added,r.pending);notify(text);dispatchEvent(new Event('creatorhub:film-changed'));if(status)status.replaceChildren(text+' ',openLink());}catch(e){notify(e.message,true);if(status)status.textContent=e.message;}finally{b.disabled=false;}};
 const group=document.createElement('span');group.className='featureNewGroup filmGroup';group.append(b,latestBadge('film-'+source));return {button:b,element:group};
}
// 2026-12-01: állandó bejárat – „🎞 Film” a fejlécben, a filmre váró klipek számával. Bárhonnan elérhető,
// akkor is, ha a klipet adó ablakot már bezárták.
export function installFilmHeader({request,interval=30000}={}){
 if(document.getElementById('filmHeaderButton'))return null;
 const button=document.createElement('button');button.type='button';button.id='filmHeaderButton';
 const label=document.createElement('span');label.textContent='🎞 Film';
 const count=document.createElement('span');count.className='filmHeaderCount';count.dataset.i18nIgnore='true';count.hidden=true;
 button.append(label,count);button.title='A közös film megnyitása (Videóműhely). A szám a filmben lévő és a várólistán álló snitteket mutatja.';
 button.onclick=()=>{try{openFilm();}catch(e){alert(e.message);}};
 const group=markLatest(button,'film-header');
 async function refresh(){try{const r=await request('film/status',{});const n=(Number(r?.clips)||0)+(Number(r?.pending)||0);count.textContent=n?' · '+n:'';count.hidden=!n;}catch{}}
 const place=()=>{const nav=document.querySelector('body>header nav');if(!nav)return false;if(!nav.contains(group)){const gear=nav.querySelector('.hubGear');gear?nav.insertBefore(group,gear):nav.append(group);}return true;};
 if(!place()){const t=setInterval(()=>{if(place())clearInterval(t);},500);setTimeout(()=>clearInterval(t),15000);}else setTimeout(place,1500);
 addEventListener('creatorhub:film-changed',()=>void refresh());addEventListener('focus',()=>void refresh());
 const timer=setInterval(()=>void refresh(),interval);void refresh();
 return {refresh,element:group,destroy(){clearInterval(timer);group.remove();}};
}
export function openLink(text='Film megnyitása ↗'){const a=document.createElement('a');a.href=filmURL(getLanguage());a.target='_blank';a.rel='noopener';a.textContent=text;a.className='filmOpenLink';return a;}
