// Creator Hub 2026-12-02 – közös fájlműveletek mindenhol, ahol fájl jelenik meg:
// „📂 Megnyitás Explorerben” és „⧉ Útvonal másolása”.
// Biztonság: a szerverre csak a Hub-azonosító megy (Előzmények-azonosító vagy CineDirector-futás), soha nem útvonal;
// az útvonalat a Hub keresi ki és csak a saját kimeneti mappáin belül nyit meg. Az útvonal csak kattintásra kerül a vágólapra.
export function fileActions({request,id,director,notify=()=>{},compact=false}){
 const query=id?{id}:director?{director}:null;
 const wrap=document.createElement('span');wrap.className='fileActions inline';
 if(!query)return wrap;
 const make=(text,title,run)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.title=title;if(compact)b.setAttribute('aria-label',title);
  b.onclick=async e=>{e.preventDefault();e.stopPropagation();b.disabled=true;try{await run();}catch(error){notify(error.message,true);}finally{b.disabled=false;}};return b;};
 const open=make(compact?'📂':'📂 Megnyitás Explorerben','Megnyitás Explorerben',async()=>{await request('history/open',{...query,action:'folder'});notify('Megnyitva az Explorerben.');});
 const copy=make(compact?'⧉':'⧉ Útvonal másolása','Útvonal másolása',async()=>{const v=await request('history/location?'+new URLSearchParams(query));if(!v.path)throw Error(v.message||'A fájl most nem érhető el.');await navigator.clipboard.writeText(v.path);notify('A teljes mentési útvonal a vágólapon.');});
 wrap.append(open,copy);
 return wrap;
}
