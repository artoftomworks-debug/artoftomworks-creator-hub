// 2026-12-02 (Claude) · Creator Hub a Scene DNA-ban. Két dolog, mindkettő a Hub közös elemeivel:
// 1) Az eredménykártyákon „📂 Megnyitás Explorerben”, „⧉ Útvonal másolása” (file-actions-ui.mjs) és „🗑 Lomtárba” / „↩ Visszaállítás”.
// 2) A „Snittek futtatása” részben „?” magyarázatok és „✦ Kérdezd az MI-t” (openPanelAdvice – helyi vagy a választott felhős MI).
// A Scene DNA saját szervere továbbít a Hubhoz (scene-dna-bridge.mjs): innen csak futás-/snittazonosító és a beállítások
// szövege megy ki – útvonal, kép és kulcs soha. Ha a Scene DNA a Hub nélkül fut, ezek nem jelennek meg.
import {fileActions} from './file-actions-ui.mjs';
import {setLanguage,translateText as tr,getLanguage} from './i18n-ui.mjs';
import {openPanelAdvice} from './creative-advice-ui.mjs';
import {markNew} from './new-feature-ui.mjs';

const known=new Map(),records=new WeakMap();
const pageLanguage=()=>(document.documentElement.lang||'hu').slice(0,2).toUpperCase();
async function syncLanguage(){if(pageLanguage()!==getLanguage())await setLanguage(pageLanguage()).catch(()=>{});}
// A Hub-elemek (gombok, MI-ablak) magyar forrásszövegét a közös szótárból fordítjuk – csak a saját elemeinken belül.
function localize(root){
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;
 while((n=walker.nextNode())){if(n.parentElement?.closest('textarea,pre,[data-i18n-ignore]'))continue;const old=records.get(n),source=old&&n.nodeValue===old.out?old.src:n.nodeValue,out=tr(source);records.set(n,{src:source,out});if(out!==n.nodeValue)n.nodeValue=out;}
 for(const el of [root,...(root.querySelectorAll?.('[title],[placeholder]')||[])])for(const a of ['title','placeholder']){if(!el.hasAttribute?.(a))continue;const k='hubSrc'+a,cur=el.getAttribute(a);if(el.dataset[k+'Out']!==cur)el.dataset[k]=cur;const out=tr(el.dataset[k]);el.dataset[k+'Out']=out;if(out!==cur)el.setAttribute(a,out);}
}
const watched=new WeakSet();
function watch(root){localize(root);if(watched.has(root))return;watched.add(root);let q=false;new MutationObserver(()=>{if(q)return;q=true;queueMicrotask(()=>{q=false;localize(root);});}).observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['title','placeholder']});}
const relocalize=()=>{for(const el of document.querySelectorAll('.hub-files,.hub-files-status,.hub-ask-bar,.hub-help,.hub-help-text,dialog.creativeAdviceDialog'))localize(el);};

async function call(url,data){
 const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const body=await r.json().catch(()=>({}));if(!r.ok)throw Error(body.error||'A Creator Hub most nem válaszol.');return body;
}
const hub=data=>call('/api/hub/files',data);

// ── 1) Fájlműveletek az eredménykártyákon ──
function decorate(link){
 const params=new URL(link.href,location.origin).searchParams,target={run:params.get('id')||'',shot:params.get('shot')||'',index:Number(params.get('index')||0)};
 if(!/^[a-f0-9]{32}$/.test(target.run))return;
 const row=document.createElement('div');row.className='hub-files';row.dataset.hubFiles='1';
 const status=document.createElement('p');status.className='muted hub-files-status';status.setAttribute('role','status');
 const note=(text,error=false)=>{status.textContent=text;status.classList.toggle('hub-files-error',error);};
 // A közös elem: a kérés a Hub-útvonalak helyett a Scene DNA saját továbbítójához megy (csak azonosítók).
 const request=async path=>path.startsWith('history/open')?hub({...target,action:'reveal'}):hub({...target,action:'path'});
 const common=fileActions({request,id:target.run+':'+target.shot+':'+target.index,notify:note});
 const bin=document.createElement('button');bin.type='button';bin.textContent='🗑 Lomtárba';
 const back=document.createElement('button');back.type='button';back.textContent='↩ Visszaállítás';back.hidden=true;
 row.append(common,bin,back);link.after(row,status);watch(row);watch(status);
 const key=target.run+':'+target.shot+':'+target.index;let shared=0;
 function show(s){shared=s.shared||0;bin.hidden=!!s.trashed;back.hidden=!s.trashed;for(const b of common.querySelectorAll('button'))b.disabled=!s.available;
  if(s.trashed)note('A fájl a Creator Hub lomtárában van. Visszaállítható.');else if(!s.available)note(s.message||'A fájl most nem érhető el.',true);else note('');}
 async function refresh(force=false){const old=known.get(key);if(!force&&old&&Date.now()-old.at<5000)return show(old.state);try{const state=await hub({...target,action:'state'});known.set(key,{state,at:Date.now()});show(state);}catch{row.hidden=true;note('');}}
 bin.onclick=async()=>{
  const ask=tr('A videó a Creator Hub lomtárába kerül (visszaállítható), és az Előzményekből is eltűnik.')+(shared?'\n\n'+tr('Figyelem: ezt a snittet a Scene DNA egy másik futása is használja (változatlan snittként átvette). Ott is eltűnik.'):'');
  if(!confirm(ask))return;bin.disabled=true;
  try{const r=await hub({...target,action:'trash',confirmed:true});await refresh(true);note(r.message||'A fájl a Creator Hub lomtárába került. Visszaállítható.');}catch(e){note(e.message,true);}finally{bin.disabled=false;}
 };
 back.onclick=async()=>{back.disabled=true;try{const r=await hub({...target,action:'restore'});await refresh(true);note(r.message||'A kép visszaállítva az eredeti helyére.');}catch(e){note(e.message,true);}finally{back.disabled=false;}};
 void refresh();
}
function scan(){for(const link of document.querySelectorAll('article.render-result a[download][href^="/api/render/media?"]'))if(!link.nextElementSibling?.dataset?.hubFiles)decorate(link);}

// ── 2) „?” és „✦ Kérdezd az MI-t” a Snittek futtatása részben ──
// A „?” szövegek egyben az MI tudásanyaga – így a kis helyi modell sem találgat.
const HELP={
 size:'Képméret (szélesség × magasság): a videó mérete pixelben, 32-vel osztható érték. Nagyobb méret részletesebb, de lassabb, és több videómemóriát kér. Álló videóhoz (pl. Instagram, TikTok) a magasság legyen a nagyobb.',
 mode:'Próba vagy teljes hossz: a próba rövid, gyors futás, hogy a mozgást és a kivágást olcsón ellenőrizd; a teljes a tervezett hosszt generálja.',
 promptMode:'Prompt forrása: az eredeti a jelenetrecept automatikus promptja; a megjelenített az, ami a kártyán látszik (az általad szerkesztett vagy alkalmazott szöveg).',
 follow:'Igazodás a kezdőképhez: bekapcsolva álló kezdőképnél álló, fekvőnél fekvő videó készül, a méret a kép tájolásához fordul.'
};
const FIELDS={size:'renderWidth',mode:'renderMode',promptMode:'renderPromptMode',follow:'renderFollowOrientation'};
const SIZES=[[1024,576,'16:9'],[576,1024,'9:16'],[768,768,'1:1'],[1280,704,'16:9'],[704,1280,'9:16'],[832,480,'16:9'],[480,832,'9:16'],[960,544,'16:9'],[544,960,'9:16']];
const $=id=>document.getElementById(id);
function helpButton(field,text){
 const input=$(field);const label=input?.closest('label');if(!label||label.nextElementSibling?.classList.contains('hub-help-text'))return;
 const b=document.createElement('button');b.type='button';b.className='hub-help';b.textContent='?';b.title='Magyarázat';
 const p=document.createElement('p');p.className='hint hub-help-text';p.hidden=true;p.textContent=text;
 b.onclick=e=>{e.preventDefault();p.hidden=!p.hidden;};label.after(p);(label.firstElementChild||label).after(b);watch(b);watch(p);
}
function snapshot(){try{return window.sceneDnaSnapshot?.()||{};}catch{return {};}}
export function describeSceneRender(s=snapshot(),field=$){
 const g=s.generation||{},shots=Array.isArray(s.shots)?s.shots:[],selected=new Set(g.selected||[]),use=shots.filter(x=>selected.has(x.id));
 const w=Number(field('renderWidth')?.value)||g.width,h=Number(field('renderHeight')?.value)||g.height,size=w+'x'+h;
 const durations=use.map(x=>Number(x.duration)||0),images=use.filter(x=>g.images?.[x.id]||x.image).length;
 const opt=id=>[...(field(id)?.options||[])].map(o=>({value:o.value,label:o.textContent}));
 const sizes=SIZES.map(([a,b,r])=>({value:a+'x'+b,label:a+' × '+b+' ('+r+')'}));if(!sizes.some(o=>o.value===size))sizes.unshift({value:size,label:w+' × '+h});
 return {
  settings:{snittek_szama:shots.length,kijelolt_snittek:use.length,snitthosszak_mp:durations.join(', '),osszes_hossz_mp:durations.reduce((a,b)=>a+b,0),kezdokepes_snittek:images,meret:w+' × '+h,tajolas:w>h?'fekvő':w<h?'álló':'négyzet',futas:field('renderMode')?.value||'',prompt_forrasa:field('renderPromptMode')?.value||'',igazodas_kezdokephez:!!field('renderFollowOrientation')?.checked},
  help:{...HELP},
  actions:[
   {id:'size',label:tr('Képméret'),current:size,choices:sizes},
   {id:'mode',label:tr('Próba vagy teljes hossz'),current:field('renderMode')?.value||'',choices:opt('renderMode')},
   {id:'promptMode',label:tr('Prompt forrása'),current:field('renderPromptMode')?.value||'',choices:opt('renderPromptMode')},
   {id:'follow',label:tr('Igazodás a kezdőképhez'),current:field('renderFollowOrientation')?.checked?'on':'off',choices:[{value:'on',label:tr('Bekapcsolva')},{value:'off',label:tr('Kikapcsolva')}]}
  ].filter(a=>a.choices.length)
 };
}
// Az alkalmazás a mező saját eseményét futtatja – a Scene DNA ugyanúgy ellenőriz és ment, mintha kézzel állítanád.
function apply(id,value){
 const fire=el=>el.dispatchEvent(new Event('change',{bubbles:true}));
 if(id==='size'){const [w,h]=String(value).split('x').map(Number);if(!(w>=256&&h>=256))return;const W=$('renderWidth'),H=$('renderHeight');W.value=w;fire(W);H.value=h;fire(H);return;}
 if(id==='follow'){const el=$('renderFollowOrientation');el.checked=value==='on';fire(el);return;}
 const el=$(FIELDS[id]);if(el&&[...el.options].some(o=>o.value===value)){el.value=value;fire(el);}
}
function readHubChoice(){
 // A Hub a megnyitáskor a címben (#hub-ai=…) átadja, melyik MI-t választottad az MI-segítőben (csak a nevét, kulcsot soha).
 const m=/[#&]hub-ai=([^&]+)/.exec(location.hash);if(!m)return;
 try{const v=JSON.parse(decodeURIComponent(m[1]));for(const [k,key] of [['model','creatorHub.assistantModel'],['provider','creatorHub.assistantProvider'],['remote','creatorHub.assistantRemoteModel']])if(typeof v[k]==='string'&&v[k].length<=200)localStorage.setItem(key,v[k]);}catch{}
 history.replaceState(history.state,'',location.pathname+location.search);
}
function mountAdvice(){
 const panel=$('renderPanel');if(!panel||!$('renderWidth'))return;
 for(const [key,field] of Object.entries(FIELDS))helpButton(field,HELP[key]);
 if(panel.querySelector('.hub-ask'))return;
 const status=document.createElement('p');status.className='hint';status.setAttribute('role','status');
 const notify=(text,error)=>{status.textContent=text;status.classList.toggle('hub-files-error',!!error);};
 const request=async(path,data)=>path==='privacy'?call('/api/hub/advice',{op:'privacy'}):call('/api/hub/advice',{op:'assistant',data});
 const ask=document.createElement('button');ask.type='button';ask.className='hub-ask';ask.textContent='✦ Kérdezd az MI-t';ask.title='MI-javaslat a futtatás beállításaihoz (méret, próba, prompt forrása). Magától semmit nem állít át.';
 ask.onclick=async()=>{const r=await openPanelAdvice({panel:'Scene DNA',describe:()=>describeSceneRender(),apply,request,notify,placeholder:'pl. 10 mp-es álló videó Instára, 12 GB-os kártya',order:['size','mode','follow','promptMode']});const open=document.querySelector('dialog.creativeAdviceDialog');if(open)watch(open);return r;};
 const bar=document.createElement('div');bar.className='hub-ask-bar';bar.append(markNew(ask,'scene-dna-ai'),status);panel.prepend(bar);watch(bar);
}

// ── 3) A Scene DNA tervez, a Hub generál: „▶ Küldés a Hubnak” (H3 vagy LTX) és jól látható „Vezess végig” a lap tetején ──
const QUALITIES={p384:'384p · Vázlat, gyors',p540:'540p',p720:'720p · HD',p1080:'1080p · Full HD'};
function plan(){
 const snap=snapshot(),g=snap.generation||{},shots=Array.isArray(snap.shots)?snap.shots:[];
 if(!shots.length)return {error:tr('Még nincs snitt: hozz létre egy jelenetet és benne snitteket.')};
 const chosen=shots.filter(x=>(g.selected||shots.map(y=>y.id)).includes(x.id));if(!chosen.length)return {error:tr('Nincs kijelölt snitt: a Snittek futtatása részben jelöld ki, melyeket küldjük.')};
 const noImage=chosen.filter(x=>!(g.images?.[x.id]||x.result?.data||snap.reference?.data));
 if(noImage.length)return {error:tr('Kezdőkép hiányzik ezeknél a snitteknél: ${0}.').replace('${0}',noImage.map(shot=>(shots.indexOf(shot)+1)+'. '+shot.title).join(', ')),target:'shot-'+noImage[0].id};
 try{const p=window.sceneDnaRenderPlan?.();if(!p)return {error:'A Scene DNA még töltődik.'};return {plan:p};}catch(e){return {error:e.message};}}
const remember=(key,value)=>{try{if(value===undefined)return localStorage.getItem(key);localStorage.setItem(key,value);}catch{}return value;};
// A Hub „Vezess végig” gombja eddig kicsiben, a Gyors útmutató alatt ült – áttesszük a doboz elejére, nagy gombnak.
function adoptGuide(){const row=document.querySelector('.hub-start-row'),host=[...document.querySelectorAll('.guidedHelp')].find(h=>!h.closest('dialog'));if(!row||!host||host.parentElement===row)return;row.prepend(host);host.querySelector('button')?.classList.add('hub-start-guide');}
function mountQuickShot(){
 const form=$('recipeForm');
 if(!form||document.querySelector('.hub-quick-shot'))return;
 const section=document.createElement('section');section.className='hub-quick-shot';
 const title=document.createElement('h3');title.textContent='Egy snitt készítése';
 const hint=document.createElement('p');hint.textContent='Készíts egy rövid videót a referenciaképből és a Jelenetötlet mező szövegéből. Ide kerül a kész snitt is.';
 const start=document.createElement('button');start.type='button';start.className='primary';start.textContent='▶ Snitt készítése';
 const message=document.createElement('p');message.setAttribute('role','status');
 const output=document.createElement('div');output.hidden=true;
 const player=document.createElement('video');player.controls=true;player.preload='metadata';
 const download=document.createElement('a');download.textContent='Videó letöltése';download.download='Scene-DNA.mp4';
 const reveal=document.createElement('button');reveal.type='button';reveal.textContent='Megnyitás Explorerben';
 const trash=document.createElement('button');trash.type='button';trash.textContent='🗑 Lomtárba';
 const fileActions=document.createElement('div');fileActions.className='toolbar';
 const addToFilm=document.createElement('button');addToFilm.type='button';addToFilm.textContent='🎞 Filmhez';
 const openFilm=document.createElement('a');openFilm.textContent='Film megnyitása ↗';openFilm.target='_blank';openFilm.rel='noopener';openFilm.hidden=true;
 fileActions.append(download,markNew(addToFilm,'scene-dna-quick-film',{wave:'2026-12-03'}),reveal,trash,openFilm);output.append(player,fileActions);
 section.append(title,hint,markNew(start,'scene-dna-quick-shot',{wave:'2026-12-03'}),message,output);
 form.after(section);watch(section);document.body.classList.add('hub-quick-enabled');
 let id='',active=false,misses=0;
 const key='creatorHub.sceneQuickShot';
 function rememberShot(value){try{sessionStorage.setItem(key,value);}catch{}}
 function notify(text){const translated=tr(text);if(message.textContent!==translated){message.textContent=text;localize(message);}}
 function update(){const state=snapshot();start.disabled=active||!state.reference?.data||!state.idea?.trim();if(!id&&!active&&message.dataset.result!=='1')notify(start.disabled?'Válassz referenciaképet, és írd be vagy alkalmazd a jelenetötletet.':'');}
 function showFilm(result){
  if(!Number.isInteger(result?.filmPort)||result.filmPort<1||result.filmPort>65535)return;
  openFilm.href='http://127.0.0.1:'+result.filmPort+'/video-studio?'+new URLSearchParams({film:1,lang:pageLanguage()});
  openFilm.hidden=false;
  addToFilm.disabled=true;
 }
 async function actOnShot(action){
  if(active||!id||output.hidden)return;
  if(action==='trash'&&!confirm(tr('A videó a Creator Hub lomtárába kerül (visszaállítható), és az Előzményekből is eltűnik.')))return;
  active=true;reveal.disabled=trash.disabled=addToFilm.disabled=true;update();
  try{
   const result=await hub({quickId:id,action,...(action==='trash'?{confirmed:true}:{})});
   if(action==='film'){
    showFilm(result);
    notify(tr('${0} klip a filmre vár (összesen ${1}). A film megnyitásakor az idővonal végére kerülnek.').replace('${0}',result.added).replace('${1}',result.pending));
   }
   if(result.trashed){
    output.hidden=true;
    player.pause();player.removeAttribute('src');player.load();download.removeAttribute('href');
    id='';rememberShot('');
    message.dataset.result='1';
    notify('A fájl a Creator Hub lomtárába került. Visszaállítható.');
   }
  }catch(error){notify(error.message);}
  finally{active=false;reveal.disabled=trash.disabled=false;addToFilm.disabled=!openFilm.hidden;update();}
 }
 reveal.onclick=()=>actOnShot('reveal');
 trash.onclick=()=>actOnShot('trash');
 addToFilm.onclick=()=>actOnShot('film');
 async function poll(){
  try{
   const status=await call('/api/hub/quick-status',{id});
   misses=0;
   if(status.state==='done'){
    active=false;
    const url='/api/hub/quick-media?'+new URLSearchParams({id});
    player.src=download.href=url;output.hidden=false;
    showFilm(status.film);
    notify('A snitt elkészült.');
   }else if(status.state==='error'){
    active=false;rememberShot('');message.dataset.result='1';
    notify(status.error||'A snitt készítése sikertelen.');
   }else{
    notify('A snitt sorban áll vagy készül. Ez eltarthat néhány percig.');
    setTimeout(poll,3000);
   }
  }catch(error){
   if(++misses<5){notify('Nem érhető el a futás állapota. Újra megpróbálom…');setTimeout(poll,3000);}
   else{active=false;rememberShot('');message.dataset.result='1';notify(error.message);}
  }finally{update();}
 }
 start.onclick=async()=>{
  const state=snapshot(),prompt=state.idea?.trim(),image=state.reference?.data;
  if(active||!prompt||!image)return;
  active=true;output.hidden=true;openFilm.hidden=true;addToFilm.disabled=false;misses=0;message.dataset.result='';update();notify('A Hub sorába küldöm…');
  try{
   const sent=await call('/api/hub/send',{quick:true,kind:'h3',quality:'p384',shots:[{title:state.title,prompt,seconds:5,image}]});
   id=sent.queued[0].id;rememberShot(id);await poll();
  }catch(error){active=false;message.dataset.result='1';notify(error.message||'A snitt készítése sikertelen.');update();}
 };
 try{id=sessionStorage.getItem(key)||'';}catch{}
 if(id){active=true;void poll();}
 update();
 document.addEventListener('input',update);
 setInterval(update,1000);
}
function mountStart(caps){
 if(document.querySelector('.hub-start'))return;
 const anchor=document.querySelector('#guide');if(!anchor)return;
 const box=document.createElement('section');box.className='hub-start';
 const title=document.createElement('h2');title.textContent='Videó készítése a Hubbal';
 const lead=document.createElement('p');lead.className='hint';lead.textContent='A Scene DNA megtervezi a jelenetet, a Creator Hub legenerálja. Írd le a jelenetet, adj kezdőképet a snitteknek, majd küldd el – a modellt (H3 vagy LTX) itt választod.';
 const row=document.createElement('div');row.className='hub-start-row';
 const kind=document.createElement('select');kind.className='hub-start-kind';for(const [v,t] of [['h3','H3 · gyorsabb, könnyebb'],['ltx','LTX · részletesebb, hosszabb']])kind.add(new Option(t,v));kind.value=remember('creatorHub.sceneDnaKind')==='ltx'?'ltx':'h3';kind.onchange=()=>{remember('creatorHub.sceneDnaKind',kind.value);check();};
 const quality=document.createElement('select');quality.className='hub-start-quality';for(const [v,t] of Object.entries(QUALITIES))quality.add(new Option(t,v));quality.value=QUALITIES[remember('creatorHub.sceneDnaQuality')]?remember('creatorHub.sceneDnaQuality'):'p384';quality.onchange=()=>remember('creatorHub.sceneDnaQuality',quality.value);
 const lk=document.createElement('label');lk.append(Object.assign(document.createElement('span'),{textContent:'Modell'}),kind);const lq=document.createElement('label');lq.append(Object.assign(document.createElement('span'),{textContent:'Minőség'}),quality);
 const go=document.createElement('button');go.type='button';go.className='hub-start-send';go.textContent='▶ Küldés a Hubnak';
 const missing=document.createElement('p');missing.className='hub-start-missing';missing.setAttribute('role','status');
 const jump=document.createElement('button');jump.type='button';jump.className='hub-start-jump';jump.textContent='Mutasd, hol';jump.hidden=true;jump.onclick=()=>{const target=$(plan().target||'recipe');target?.scrollIntoView({behavior:'smooth',block:'center'});target?.querySelector('button,input,textarea')?.focus({preventScroll:true});};
 const done=document.createElement('p');done.className='hint';done.setAttribute('role','status');
 row.append(lk,lq,go);box.append(title,lead,row,missing,jump,done);
 // A Hub útmutatója a Scene DNA „Gyors útmutató” dobozánál jelent meg – most ide, jól látható helyre kerül.
 anchor.before(box);watch(box);adoptGuide();mountSimple(box);mountSteps();if(caps.quickShot)mountQuickShot();
 if(!caps.send){go.hidden=true;lk.hidden=true;lq.hidden=true;lead.textContent='Lépésről lépésre végigvezet a kezdőképtől a generálásig.';}
 let footer,picker,trialButton,reviewButton,reviewNote,result,applied=new Map(),reviewing=false;
 function one(id=picker?.value){if(!id)return null;try{const p=window.sceneDnaRenderPlan?.(id);return p?.shots.length===1?p.shots[0]:null;}catch{return null;}}
 function signature(s){return [snapshot().id,s.id,s.prompt,s.image,s.duration];}
 function matches(s,key){return !!s&&signature(s).every((part,i)=>part===key[i]);}
 function outgoing(s){const item=applied.get(s.id);return item&&matches(s,item.key)?item.prompt:s.prompt;}
 function syncFinal(){
  if(!picker)return;
  const state=snapshot(),shots=(state.shots||[]).filter(s=>!state.generation?.selected||state.generation.selected.includes(s.id));
  const options=shots.map((s,i)=>[s.id,(i+1)+'. '+s.title]);
  if(JSON.stringify(options)!==picker.dataset.options){
   const old=picker.value;
   picker.replaceChildren(...options.map(([id,title])=>new Option(title,id)));
   if(options.some(([id])=>id===old))picker.value=old;
   picker.dataset.options=JSON.stringify(options);
  }
  const picked=one();
  trialButton.disabled=reviewButton.disabled=pending||reviewing||!picked;
  picker.disabled=pending||reviewing||!options.length;
  check();
  if(reviewing)go.disabled=true;
 }
 async function reviewImage(source){
  if(source.length<=1500000)return source;
  const img=new Image();img.src=source;await img.decode();
  const canvas=document.createElement('canvas'),scale=Math.min(1,768/Math.max(img.width,img.height));
  canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/jpeg',.78);
 }
 function showReview(shot,key,response){
  if(!matches(one(),key)){reviewNote.textContent='A snitt megváltozott. Ellenőrizd újra.';return;}
  result.replaceChildren();
  if(!response.issue||response.prompt===outgoing(shot)){
   reviewNote.textContent='A kiválasztott promptban nem találtam javítandó ütközést.';return;
  }
  const issue=document.createElement('p');issue.textContent=response.issue;issue.dataset.i18nIgnore='';
  const original=document.createElement('pre');original.textContent=outgoing(shot);
  const proposed=document.createElement('pre');proposed.textContent=response.prompt;
  const label=text=>Object.assign(document.createElement('strong'),{textContent:text});
  const apply=Object.assign(document.createElement('button'),{type:'button',textContent:'Alkalmaz'});
  const undo=Object.assign(document.createElement('button'),{type:'button',textContent:'Visszavonás',hidden:true});
  apply.dataset.sceneReviewApply='';undo.dataset.sceneReviewUndo='';
  const previous=applied.get(shot.id);
  apply.onclick=()=>{
   if(!matches(one(),key)){reviewNote.textContent='A snitt megváltozott. Ellenőrizd újra.';return;}
   applied.set(shot.id,{key,prompt:response.prompt});
   apply.disabled=true;undo.hidden=false;
   reviewNote.textContent='Küldéskor a javított prompt megy a Hubnak.';
  };
  undo.onclick=()=>{
   if(previous&&matches(shot,previous.key))applied.set(shot.id,previous);else applied.delete(shot.id);
   apply.disabled=false;undo.hidden=true;reviewNote.textContent='';
  };
  reviewNote.textContent='';
  result.append(label(shot.title),issue,label('Eredeti prompt'),original,label('Javasolt prompt'),proposed,apply,undo);
 }
 async function reviewShot(){
  const shot=one();if(!shot||reviewing||pending)return;
  const key=signature(shot);reviewing=true;syncFinal();
  result.replaceChildren();reviewNote.textContent='A helyi MI ellenőrzi a kiválasztott snittet…';
  try{
   const response=await fetch('/api/vision-models');
   const {models}=await response.json();
   if(!response.ok||!models?.length){reviewNote.textContent='A helyi képértő modell nem érhető el.';return;}
   let preferences={};try{preferences=JSON.parse(localStorage.getItem('artoftomworks.scene-dna.scene-ai')||'{}')||{};}catch{}
   const model=preferences.modelChosen&&models.includes(preferences.model)?preferences.model:models.find(name=>/^promptstudio-vision:/i.test(name))||models[0];
   const image=await reviewImage(shot.image);
   const answer=await call('/api/scene',{mode:'review',base:outgoing(shot),image,duration:shot.duration,model,cpu:preferences.cpu!==false,settings:{category:'cinematic',motion:'subtle',mood:'',direction:'',customCategory:'',source:'reference',language:pageLanguage()}});
   showReview(shot,key,answer);
  }catch(error){reviewNote.textContent=error.message;}finally{reviewing=false;syncFinal();}
 }
 function mountFinalStep(){
  footer=document.createElement('section');footer.className='hub-final-step hub-start';
  const heading=document.createElement('h2');heading.textContent='4. Ellenőrzés és küldés';
  picker=document.createElement('select');picker.setAttribute('aria-label',tr('Snitt'));
  picker.onchange=()=>{result.replaceChildren();reviewNote.textContent='';syncFinal();};
  trialButton=document.createElement('button');trialButton.type='button';trialButton.textContent='Próba egy snittel';
  trialButton.onclick=()=>{const shot=one();if(shot)void sendPlan([shot],true);};
  reviewButton=document.createElement('button');reviewButton.type='button';reviewButton.textContent='MI-ellenőrzés';
  reviewButton.onclick=reviewShot;
  reviewNote=document.createElement('p');reviewNote.setAttribute('role','status');
  result=document.createElement('div');result.className='hub-review';
  const tools=document.createElement('div');tools.className='toolbar';
  const label=document.createElement('label');label.textContent='Snitt';label.append(picker);
  tools.append(label,trialButton,markNew(reviewButton,'scene-dna-prompt-check',{wave:'2026-12-03'}));
  const guide=row.querySelector('.guidedHelp');
  if(guide)box.querySelector('.hub-simple-bar')?.prepend(guide);
  row.className='hub-final-row toolbar';row.append(go);
  footer.append(heading,row,missing,jump,tools,reviewNote,result,done);
  $('storyboard')?.after(footer);
  const multi=document.createElement('button');multi.type='button';multi.className='hub-multi-toggle';multi.textContent='Több snitt készítése';
  multi.onclick=()=>{
   const on=document.body.classList.toggle('hub-multi');
   multi.setAttribute('aria-expanded',String(on));
   (on?$('planning'):$('recipe'))?.scrollIntoView({behavior:'smooth',block:'center'});
  };
  multi.setAttribute('aria-expanded','false');
  box.querySelector('.hub-simple-bar')?.append(multi);
  watch(footer);
 }
 let pending=false;
 function check(){
  const r=plan();jump.hidden=!r.error;
  if(r.error){missing.textContent=tr('Mi hiányzik még?')+' '+r.error;missing.classList.add('hub-files-error');go.disabled=true;return null;}
  missing.classList.remove('hub-files-error');missing.textContent=tr('Küldésre kész – snittek száma: ${0}.').replace('${0}',r.plan.shots.length)+' · '+kind.value.toUpperCase()+' · '+quality.value.slice(1)+'p'+(r.plan.shots.some(s=>outgoing(s)!==s.prompt)?' · '+tr('Küldéskor a javított prompt megy a Hubnak.'):'');go.disabled=pending;return r.plan;
 }
 async function sendPlan(shots,trial=false){
  if(pending||!shots.length)return;pending=true;syncFinal();done.textContent=tr('Küldés a Hubnak…');
  try{const r=await call('/api/hub/send',{kind:kind.value,quality:trial?'p384':quality.value,shots:shots.map(s=>({title:s.title,prompt:outgoing(s),seconds:trial?Math.min(2,s.duration):s.duration,image:s.image}))});
   const short=r.queued.filter(q=>q.shortened).length;
   done.textContent=tr('Elküldve a Hub sorába (${1}) – snittek száma: ${0}. Az eredmények a Hub Előzményeiben és a CineDirectorban jelennek meg; a futást a Hub „Most fut” sávja mutatja.').replace('${0}',r.queued.length).replace('${1}',kind.value==='ltx'?'LTX':'H3')+(short?' '+tr('Figyelem: ez a modell ${1}–${2} mp-es klipet tud, ezért néhány snitt rövidebb lesz (${0}).').replace('${0}',short).replace('${1}',r.range.min).replace('${2}',r.range.max):'');
  }catch(e){done.textContent=e.message;}finally{pending=false;syncFinal();}
 }
 go.onclick=()=>{const p=check();if(p)void sendPlan(p.shots);};
 if(caps.send){mountFinalStep();syncFinal();setInterval(syncFinal,1500);}else check();
 // A Scene DNA saját futtatója haladóknak marad.
 const panel=$('renderPanel');if(panel&&!panel.querySelector('.hub-advanced')){const n=document.createElement('p');n.className='hint hub-advanced';n.textContent='Haladó: futtatás saját ComfyUI-workflow-val. Egyszerűbb út: az utolsó lépésben a „▶ Küldés a Hubnak”.';panel.prepend(n);watch(n);}
}

// ── 4) „↑ Vissza a tetejére” – ugyanaz, mint az Előzményekben; csak legörgetve látszik, és nem takarja a Scene DNA élő-nézet gombját ──
function mountToTop(){
 if(document.querySelector('.hub-to-top'))return;
 const up=document.createElement('button');up.type='button';up.className='hub-to-top';up.textContent='↑ Vissza a tetejére';up.hidden=true;
 up.onclick=()=>{const box=document.querySelector('.hub-start');if(box)box.scrollIntoView({block:'start',behavior:'smooth'});else window.scrollTo({top:0,behavior:'smooth'});};
 document.body.append(up);watch(up);
 const place=()=>{up.hidden=window.scrollY<600;const live=document.querySelector('.render-live-jump');const busy=live&&!live.hidden&&live.offsetParent!==null;up.classList.toggle('hub-to-top-raised',!!busy);};
 window.addEventListener('scroll',place,{passive:true});setInterval(place,1500);place();
}

// ── 5) Egyszerű nézet (alapból be): csak a 4 lépés látszik – jelenet, snittek, kezdőkép, küldés –, minden más a „Haladó eszközök” mögött ──
const SIMPLE_KEY='creatorHub.sceneDnaSimple';
const isSimple=()=>remember(SIMPLE_KEY)!=='0';
const STEPS=[['.setup-grid','1. Írd le a jelenetet','Elég a cím és a jelenet ötlete. Utána válaszd ki a képarányt és a snittek számát, majd „Snittek javaslata”.'],
 ['#storyboard','2. Snittek','A Scene DNA ezekből készíti a videópromptokat. Itt átírhatod, mi történjen az egyes snittekben.'],
 ['.reference-panel','3. Kezdőkép','Egy kép elég az összes snitthez. Ha snittenként mást szeretnél, a snitt kártyáján add hozzá.']];
function mountSteps(){
 for(const [sel,title,hint] of STEPS){const el=document.querySelector(sel);if(!el||el.previousElementSibling?.classList.contains('hub-step'))continue;const h=document.createElement('div');h.className='hub-step';const b=document.createElement('strong');b.textContent=title;const p=document.createElement('span');p.textContent=hint;h.append(b,p);el.before(h);watch(h);}
}
function stepState(){
 const snap=snapshot(),shots=Array.isArray(snap.shots)?snap.shots:[],idea=document.querySelector('#recipeForm>label:nth-child(2) textarea')?.value?.trim(),r=plan();
 const images=shots.length&&!(r.error&&/kezdőkép|start image/i.test(r.error));
 return [!!idea,shots.length>0,!!images,!r.error];
}
function mountSimple(box){
 if(box.querySelector('.hub-simple-bar'))return;
 const bar=document.createElement('div');bar.className='hub-simple-bar';
 const list=document.createElement('ol');list.className='hub-checklist';
 const names=['Jelenet leírva','Snittek megvannak','Kezdőkép megvan','Küldésre kész'],targets=['#recipe','#storyboard','.reference-panel','.hub-start-send'];
 const items=names.map((n,i)=>{const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.className='hub-check';b.dataset.hu=n;b.onclick=()=>document.querySelector(targets[i])?.scrollIntoView({behavior:'smooth',block:'center'});li.append(b);list.append(li);return b;});
 const toggle=document.createElement('button');toggle.type='button';toggle.className='hub-simple-toggle';
 const length=document.createElement('select');length.className='hub-start-length';
 const lengthLabel=document.createElement('label');lengthLabel.append(Object.assign(document.createElement('span'),{textContent:'Hossz'}),length);
 bar.append(list,toggle);box.querySelector('.hub-start-row')?.append(lengthLabel);box.querySelector('h2').after(bar);watch(bar);watch(lengthLabel);
 // A hossz ugyanaz a beállítás, mint a „Snittek futtatása” részben (próba ~2 mp / teljes) – onnan olvassuk, oda írjuk vissza.
 function syncLength(){const src=$('renderMode');if(!src)return;if(length.options.length!==src.options.length){length.replaceChildren(...[...src.options].map(o=>new Option(o.textContent,o.value)));}length.value=src.value;}
 length.onchange=()=>{const src=$('renderMode');if(src){src.value=length.value;src.dispatchEvent(new Event('change',{bubbles:true}));}};
 function apply(){const on=isSimple();document.body.classList.toggle('hub-simple',on);toggle.textContent=tr(on?'⚙ Haladó eszközök megjelenítése':'✓ Vissza az egyszerű nézetre');}
 toggle.onclick=()=>{remember(SIMPLE_KEY,isSimple()?'0':'1');apply();};
 function refresh(){syncLength();stepState().forEach((ok,i)=>{const n=tr(items[i].dataset.hu);items[i].textContent=(ok?'✓ ':'○ ')+n;items[i].classList.toggle('hub-check-ok',ok);});}
 apply();refresh();setInterval(refresh,2000);
}

const CSS='.hub-quick-shot{margin:18px 0;padding:16px;border:1px solid var(--line);border-radius:12px}.hub-quick-shot video{display:block;width:100%;margin-bottom:8px}.hub-quick-shot p:empty,body:not(.hub-simple) .hub-quick-shot{display:none}body.hub-quick-enabled.hub-simple:not(.hub-multi) :is(.hub-checklist,.hub-step,#planning,#build,#example,#example+p,#storyboard,.hub-final-step),body:not(.hub-simple) .hub-multi-toggle,body.hub-multi.hub-simple .hub-quick-shot{display:none!important}.hub-final-step pre{white-space:pre-wrap;overflow-wrap:anywhere;padding:10px;background:var(--input);border-radius:8px}.hub-final-step .toolbar{margin:8px 0}.hub-final-step p:empty{display:none}'+'.hub-files{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.hub-files .fileActions{display:contents}.hub-files-error{color:#c0392b}.hub-help{margin-left:6px;min-width:1.8em;padding:0 6px;border-radius:50%}.hub-help-text{margin:2px 0 8px}.hub-ask-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 10px}'+
 'dialog.creativeAdviceDialog{max-width:min(720px,94vw);border-radius:10px;padding:14px}dialog.creativeAdviceDialog label{display:block;margin:8px 0}dialog.creativeAdviceDialog input,dialog.creativeAdviceDialog textarea{width:100%;box-sizing:border-box}.adviceWhere{margin:6px 0;padding:6px 8px;border-left:3px solid #6f8b9e}.adviceWhere[data-cloud]{border-left-color:#d68910}.adviceOutgoing{max-height:30vh;overflow:auto;white-space:pre-wrap}.sectionTitle{display:flex;justify-content:space-between;align-items:center;gap:8px}'+
 '.hub-start{margin:12px 0;padding:14px 16px;border:2px solid #e3b26a;border-radius:12px}.hub-start h2{margin:0 0 4px;font-size:1.15em}.hub-start-row .guidedHelp{display:contents}.hub-start-row label{display:flex;align-items:center;gap:6px}.hub-start-row{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:8px 0}.hub-start-guide,.hub-start-send{font-size:1.05em;font-weight:600;padding:8px 14px}.hub-start-send{background:#e3b26a;color:#111}.hub-start-send:disabled{opacity:.55}.hub-start-missing{margin:4px 0}.adviceSuggestions{display:grid;gap:8px;margin:6px 0 12px}.adviceSuggestion{display:grid;grid-template-columns:1fr auto;gap:2px 12px;align-items:center;padding:8px 10px;border:1px solid rgba(255,255,255,.14);border-radius:8px}.adviceSuggestion strong{grid-column:1}.adviceSuggestion span{grid-column:1;opacity:.85}.adviceSuggestion button{grid-column:2;grid-row:1/span 2}.hub-to-top{position:fixed;right:24px;bottom:24px;z-index:79;padding:8px 14px;border-radius:999px;font-weight:600;box-shadow:0 4px 16px #0008}.hub-to-top[hidden]{display:none}.hub-to-top-raised{bottom:84px}'+
  'body.hub-simple #guide,body.hub-simple .feature-toolbar,body.hub-simple #soundPanel,body.hub-simple #directorPanel,body.hub-simple #renderPanel,body.hub-simple .checks-panel,body.hub-simple #recipe>.hint,body.hub-simple #recipeForm>.fields,body.hub-simple #profileForm,body.hub-simple #shots>.shot>:is(.fields,details,.prompts,.shot-tools),body.hub-simple #shots>.shot>.mini-toolbar~.mini-toolbar,body.hub-simple #storyboard .section-head button{display:none!important}.hub-step{display:flex;flex-direction:column;gap:2px;margin:18px 0 6px;padding:8px 12px;border-left:4px solid #e3b26a;background:rgba(227,178,106,.08);border-radius:6px}.hub-step strong{font-size:1.1em}.hub-step span{opacity:.85}body:not(.hub-simple) .hub-step{display:none}.hub-simple-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin:6px 0}.hub-checklist{display:flex;flex-wrap:wrap;gap:6px;list-style:none;margin:0;padding:0}.hub-check{padding:4px 10px;border-radius:999px;opacity:.8}.hub-check-ok{opacity:1;border-color:#7fbf7f}.hub-simple-toggle{font-size:.9em}.hub-start p.hint:empty{display:none}';

export async function mountSceneDnaHub(){
 let caps={};try{caps=await (await fetch('/api/hub/capabilities',{cache:'no-store'})).json();}catch{}
 if(!caps.files&&!caps.advice&&!caps.send)return false;
 readHubChoice();await syncLanguage();
 const style=document.createElement('style');style.textContent=CSS;document.head.append(style);
 let queued=false;new MutationObserver(()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;if(caps.files)scan();if(caps.advice)mountAdvice();mountStart(caps);adoptGuide();mountSteps();const d=document.querySelector('dialog.creativeAdviceDialog');if(d)watch(d);});}).observe(document.body,{childList:true,subtree:true});
 new MutationObserver(()=>void syncLanguage().then(relocalize)).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 if(caps.files)scan();if(caps.advice)mountAdvice();mountStart(caps);mountToTop();return true;
}
