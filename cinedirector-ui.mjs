import {filmButton,openFilm,filmAddedText} from './film-ui.mjs';
import {markLatest,latestBadge} from './new-feature-ui.mjs';
import {MEMORY_NAMES} from './resource-policy.mjs';
import {exactFrame} from './finish-model.mjs';
import {openPanelAdvice} from './creative-advice-ui.mjs';
import {guideButton} from './guided-help-ui.mjs';
import {fileActions} from './file-actions-ui.mjs';
const FULL_KEY='creatorHub.directorFull';
const readFull=()=>{try{return localStorage.getItem(FULL_KEY)==='1';}catch{return false;}};
const drafts=new WeakMap();
// 2026-12-01: memóriamód, gyűjtő eredménysáv, élő előnézet, LoRA-k
const MEMORY_KEY='creatorHub.directorMemory',QUALITY_KEY='creatorHub.directorQuality',RECENT_LIMIT=12,LORA_LIMIT=6;
// 2026-12-01 (2): szakmai szintek (rövidebb oldal), képarány, leadás – a szerver director-project.mjs párja.
const QUALITIES={p384:'384p · Vázlat, gyors',p540:'540p',p720:'720p · HD',p1080:'1080p · Full HD'};
const DELIVERIES={p720:'720p · HD',p1080:'1080p · Full HD',p1440:'1440p · QHD',p2160:'2160p · 4K UHD'};
const ASPECT_LABELS={auto:'A kezdőkép szerint','16:9':'16:9 · fekvő','9:16':'9:16 · álló','1:1':'1:1 · négyzet','4:5':'4:5 · portré','2.39:1':'2,39:1 · mozis'};
const ASPECT_RATIO={'16:9':16/9,'9:16':9/16,'1:1':1,'4:5':.8,'2.39:1':2.39};
const SHORT={p384:384,p540:540,p720:720,p1080:1080,p1440:1440,p2160:2160};
const LEGACY_LEVEL={trial:'p384',normal:'p540',high:'p720'};
export const levelOf=v=>LEGACY_LEVEL[v]||(Object.hasOwn(SHORT,v)?v:'p384');
const readQuality=()=>{try{const raw=localStorage.getItem(QUALITY_KEY);if(!raw)return '';const v=levelOf(raw);return Object.hasOwn(QUALITIES,v)?v:'';}catch{return '';}};
export function sizeFor(level,ratio){const short=SHORT[levelOf(level)],r=Math.min(3,Math.max(1/3,ratio||5/3)),snap=v=>Math.max(256,Math.round(v/32)*32);return {width:snap(r>=1?short*r:short),height:snap(r>=1?short:short/r)};}
export function upscaleFactor(generation,delivery){const g=SHORT[levelOf(generation)],d=SHORT[delivery];if(!g||!d)return null;if(d===g)return 'off';if(Math.abs(d/g-1.5)<.01)return '1.5x';if(Math.abs(d/g-2)<.01)return '2x';return null;}
const FACTOR_TEXT={'1.5x':'1,5×','2x':'2×'};
const two=n=>String(n).padStart(2,'0');
export const takeLabel=r=>r&&Number.isInteger(r.scene)&&Number.isInteger(r.shot)&&Number.isInteger(r.take)?'J'+two(r.scene)+' · S'+two(r.shot)+' · T'+two(r.take):'';
const readMemory=()=>{try{const v=localStorage.getItem(MEMORY_KEY);return Object.hasOwn(MEMORY_NAMES,v)?v:'auto';}catch{return 'auto';}};
const PHASES={waiting:'Sorban vár',loading:'Modellek betöltése',sampling:'Videó generálása',decoding:'Videó visszaalakítása',saving:'Videó mentése',finishing:'Utolsó lépések',processing:'Feldolgozás'};
const slash=v=>String(v||'').replaceAll('\\','/').toLowerCase();
const baseName=v=>String(v||'').replaceAll('\\','/').split('/').at(-1);
export function matchLoraChoice(path,choices){
 const p=slash(path);let best='';
 for(const choice of choices||[]){const c=slash(choice);if((p===c||p.endsWith('/'+c))&&c.length>best.length)best=choice;}
 return best||null;
}
export async function lastDirectorFrame(url){
 const video=document.createElement('video');
 video.preload='auto';video.muted=true;
 function wait(event,action){
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(fail,10000);
   function cleanup(){clearTimeout(timer);video.removeEventListener(event,done);video.removeEventListener('error',fail);}
   function done(){cleanup();resolve();}
   function fail(){cleanup();reject(Error('Az utolsó képkocka nem olvasható.'));}
   video.addEventListener(event,done);video.addEventListener('error',fail);action();
  });
 }
 try{
  await wait('loadeddata',()=>{video.src=url;});
  if(!Number.isFinite(video.duration)||!video.videoWidth)throw Error('Az utolsó képkocka nem olvasható.');
  const end=Math.max(0,video.duration-.001);
  if(end>0)await wait('seeked',()=>{video.currentTime=end;});
  const canvas=document.createElement('canvas');
  canvas.width=video.videoWidth;canvas.height=video.videoHeight;
  canvas.getContext('2d').drawImage(video,0,0);
  return canvas.toDataURL('image/png');
 }finally{video.removeAttribute('src');video.load();}
}
/* Creator Hub 2026-12-02: legutóbbi kezdőkép – a ComfyUI-ra már feltöltött kép neve (nem maga a kép), így oldalfrissítés után is megvan */
const LAST_START_KEY='creatorHub.directorLastStart';
export function readLastStart(store=globalThis.localStorage){try{const v=JSON.parse(store?.getItem(LAST_START_KEY)||'null');return v&&typeof v.source==='string'&&v.source&&v.source.length<=512&&!v.source.split('/').includes('..')?{source:v.source,name:typeof v.name==='string'?v.name.slice(0,200):''}:null;}catch{return null;}}
export function rememberStart(source,name,store=globalThis.localStorage){if(typeof source!=='string'||!source||source.length>512)return;try{store?.setItem(LAST_START_KEY,JSON.stringify({source,name:String(name||'').slice(0,200),at:Date.now()}));}catch{}}
export function openDirectorContinuation({recipe,clip,backend,request,openPrompt,initialImage,pickLora=globalThis.creatorHubLoraPicker}){
 const draft=drafts.get(recipe)||{};
 drafts.set(recipe,draft);
 const node=(tag,text)=>{const element=document.createElement(tag);if(text)element.textContent=text;return element;};
 const button=text=>{const element=node('button',text);element.type='button';return element;};
 const label=(text,field)=>{const element=node('label',text);element.append(field);return element;};
 /* felirat + kis „Új ×” egy sorban, a mező alatta */
 const newLabel=(text,field,id)=>{const element=node('label');const head=node('span');head.className='directorLabelHead';head.append(node('span',text),latestBadge(id));element.append(head,field);return element;};
 let kind=draft.kind||recipe.kind;
 const alternate=()=>kind==='h3'?'ltx':'h3';
 const dialog=node('dialog');dialog.className='generationDialog directorContinuation';
 const header=node('div');header.className='sectionTitle';
 const close=button('Bezárás');close.onclick=()=>dialog.close();
 /* 2026-12-01: nagyobb munkafelület – a választás megmarad a következő megnyitásra */
 const grow=button('');
 const setFull=on=>{dialog.classList.toggle('directorFull',on);grow.textContent=on?'Kisebb ablak ↙':'Nagyobb ablak ⤢';grow.setAttribute('aria-pressed',String(on));try{localStorage.setItem(FULL_KEY,on?'1':'0');}catch{}};
 grow.onclick=()=>setFull(!dialog.classList.contains('directorFull'));
 /* 2026-12-01: a film innen is egy kattintás */const filmOpen=button('🎞 Film megnyitása');filmOpen.onclick=()=>{try{openFilm();}catch(e){status.textContent=e.message;}};
 const headerTools=node('div');headerTools.className='inline directorHeaderTools';headerTools.append(filmOpen,markLatest(grow,'director-full'),close);
 header.append(node('h2',recipe.fresh?'CineDirector':(recipe.tail?'Folytatás az utolsó képkockától':'Új videóváltozat')+' · '+kind.toUpperCase()+' CineDirector'),headerTools);
 setFull(readFull());
 const from=node('video');if(clip)from.src=clip;from.controls=true;from.playsInline=true;from.preload='metadata';
 const still=node('img');still.alt='A következő videó kezdőképe';still.hidden=true;
 const picker=node('input');picker.type='file';picker.accept='image/png,image/jpeg,image/webp';
 const startLabel=node('small');startLabel.textContent='Kezdőkép keresése…';
 const stillPanel=node('div');stillPanel.className='directorStillDrop';
 const last=readLastStart(),lastStart=button('Legutóbbi kezdőkép használata');lastStart.title='A legutóbb használt kezdőkép (a ComfyUI-ra már feltöltve)'+(last?.name?' · '+last.name:'');const lastGroup=markLatest(lastStart,'director-last-start'),showLast=v=>{lastStart.hidden=lastGroup.hidden=!v;};showLast(false);
 stillPanel.append(node('strong','Kezdőkép'),still,startLabel,lastGroup,node('small','Húzd ide az új kezdőképet.'),label('Másik kezdőkép',picker));
 const clipPanel=node('div');clipPanel.append(node('strong','Eredeti videó'),from);
 const media=node('div');media.className='directorMedia';media.append(...(clip?[clipPanel]:[]),stillPanel);if(!clip)media.classList.add('directorNewMedia');
 const prompt=node('textarea');prompt.rows=7;prompt.maxLength=16000;prompt.value=draft.prompt??recipe.prompt??'';
 const seconds=node('input');seconds.type='number';seconds.min=2;seconds.max=5;seconds.step='any';
 seconds.value=draft.seconds??(Number.isFinite(recipe.seconds)?Math.min(60,Math.max(1,recipe.seconds)):3);
 const camera=node('select'),speed=node('select'),model=node('p');
 const settings=node('div');settings.className='directorSettings';
 const modelKind=node('select');
 if(recipe.fresh){
  modelKind.add(new Option('H3','h3'));modelKind.add(new Option('LTX','ltx'));modelKind.value=kind;
  settings.append(label('CineDirector modell',modelKind));
 }
 /* 2026-12-01: memóriamód – a Hub meglévő Automatikus / Kímélő / Nagy memória módja */
 const memory=node('select');for(const [value,text] of Object.entries(MEMORY_NAMES))memory.add(new Option(text,value));memory.value=readMemory();
 const memoryLabel=newLabel('Memóriamód',memory,'director-memory');
 /* 2026-12-01: minőség (felbontás) – a tájolás a kezdőképből jön */
 const quality=node('select');for(const [value,text] of Object.entries(QUALITIES))quality.add(new Option(text,value));quality.value=draft.quality||readQuality()||'p384';
 const qualityLabel=newLabel('Minőség',quality,'director-quality');
 const secondsLabel=label('Hossz (mp)',seconds);
 settings.append(qualityLabel,secondsLabel,label('Kameramozgás',camera),label('Kamera tempója',speed),memoryLabel);
 /* 2026-12-01 (2): seed – a sablonok fix 42-je helyett; új take = új seed, vagy rögzített */
 const seedInput=node('input');seedInput.type='number';seedInput.min='0';seedInput.max='4294967295';seedInput.step='1';seedInput.value=draft.seed??'';seedInput.placeholder='véletlen';
 const newSeed=node('input');newSeed.type='checkbox';newSeed.checked=draft.newSeed!==false;
 const newSeedLabel=node('label');newSeedLabel.className='check';newSeedLabel.append(newSeed,node('span','Új seed minden take-hez'));
 const seedLabel=newLabel('Seed',seedInput,'director-seed');
 settings.append(seedLabel,newSeedLabel);
 /* 2026-12-01 (2): projekt – formátum, leadás, jelenet/snitt. A szerveren tárolva (director-project.mjs). */
 let project=null;
 const projectBar=node('div');projectBar.className='directorProject';
 const projectName=node('input');projectName.maxLength=60;
 const aspect=node('select');for(const [value,text] of Object.entries(ASPECT_LABELS))aspect.add(new Option(text,value));
 const delivery=node('select');for(const [value,text] of Object.entries(DELIVERIES))delivery.add(new Option(text,value));
 const finalLevel=node('select');
 const autoUp=node('input');autoUp.type='checkbox';const autoUpLabel=node('label');autoUpLabel.className='check';autoUpLabel.append(autoUp,node('span','Kész klip automatikus nagyítása a leadási méretre'));
 /* 2026-12-02: bizalmas (NDA-s) projekt – felhős MI tiltva, a szerver is ellenőrzi */const localOnlyProj=node('input');localOnlyProj.type='checkbox';const localOnlyLabel=node('label');localOnlyLabel.className='check';localOnlyLabel.append(localOnlyProj,node('span','🔒 Csak helyi MI ennél a projektnél'));
 const sceneIn=node('input'),shotIn=node('input');for(const f of [sceneIn,shotIn]){f.type='number';f.min='1';f.max='999';f.step='1';}
 const nextShot=button('Következő snitt ▸'),nextScene=button('Új jelenet ▸');
 const formatLine=node('div');formatLine.className='directorFormatLine';formatLine.setAttribute('role','status');
 const projectNote=node('small');
 const projectGrid=node('div');projectGrid.className='directorSettings';
 const aspectLabel=label('Képarány',aspect),deliveryLabel=label('Leadás',delivery),finalLabel=label('Végleges generálás',finalLevel),sceneLabel=label('Jelenet',sceneIn),shotLabel=label('Snitt',shotIn);
 projectGrid.append(newLabel('Projekt',projectName,'director-project'),aspectLabel,deliveryLabel,finalLabel,sceneLabel,shotLabel);
 const sceneTools=node('div');sceneTools.className='inline directorSceneTools';sceneTools.append(nextShot,nextScene,autoUpLabel,markLatest(localOnlyLabel,'director-local-only'));
 projectBar.append(projectGrid,sceneTools,formatLine,projectNote);
 /* 2026-12-01 (2): Look – kamera, LoRA-k, minőség, memória, stílus egy csomagban */
 const lookSelect=node('select'),lookSave=button('Mentés Look-ként'),lookRemove=button('Look törlése');
 const style=node('input');style.maxLength=600;style.placeholder='pl. 35 mm film, meleg tónus, finom szemcse';style.value=draft.style||'';
 const lookRow=node('div');lookRow.className='directorSettings directorLookRow';
 const lookLabel=newLabel('Look',lookSelect,'director-look');
 lookRow.append(lookLabel,label('Stílus · a prompt végére kerül',style));
 const lookTools=node('div');lookTools.className='inline';lookTools.append(lookSave,lookRemove);
 const secondsHint=node('small');secondsHint.className='directorSecondsHint';
 const risk=node('div');risk.className='directorRisk';risk.setAttribute('role','status');risk.hidden=true;
 /* 2026-12-01: LoRA-k – modellenként külön lista, a Könyvtár LoRA-választójával */
 draft.loras??={h3:[],ltx:[]};
 const loraBox=node('div');loraBox.className='directorLoras';
 const loraHead=node('div');loraHead.className='inline directorLoraHead';
 const addLora=button('+ LoRA hozzáadása');
 loraHead.append(node('strong','LoRA-k'),markLatest(addLora,'director-loras'));
 const loraList=node('div');loraList.className='directorLoraList';
 const loraNote=node('small');loraNote.setAttribute('role','status');
 loraBox.append(loraHead,loraList,loraNote);
 const status=node('p');status.setAttribute('role','status');
 const ai=button('MI-segítő');ai.hidden=!openPrompt;
 const run=button('Új videó indítása');run.className='primary';run.disabled=true;
 const compare=button('H3 és LTX összehasonlítása');compare.disabled=true;
 /* 2026-12-01: gyűjtő eredménysáv – az új klip felülre kerül, a korábbiak maradnak */
 const resultsHead=node('div');resultsHead.className='inline directorResultsHead';
 const resultsTitle=node('h3','Klipek');
 /* 2026-12-01 (2): take-ek szűrése és a megjelöltek a filmbe */
 const filter=node('select');for(const [value,text] of [['all','Minden klip'],['shot','Csak az aktuális snitt'],['circled','Csak a megjelölt take-ek']])filter.add(new Option(text,value));
 const circledToFilm=button('🎞 Megjelölt take-ek a filmbe');
 const resultsStatus=node('small');resultsStatus.setAttribute('role','status');
 resultsHead.append(resultsTitle,latestBadge('director-results'),filter,circledToFilm,resultsStatus);
 const results=node('div');results.className='directorMedia directorResults';
 const optionsByKind={};
 /* Creator Hub 2026-12-02: „?” magyarázatok a mezők mellett – egyben az MI tudásanyaga (a kis helyi modellek se találgassanak) */
 const HELP={
  'Képarány':'A kész film képaránya. „A kezdőkép szerint” a kép saját arányát tartja; fix aránynál a kezdőképet középről vágjuk.',
  'Leadás':'A kész film mérete – ezt adod ki a kezedből (pl. 1080p = 1920 × 1080).',
  'Végleges generálás':'Ekkora méretben készíti a gép a végleges take-et. Ha kisebb a leadásnál, a Hub a végén 1,5×-re vagy 2×-re nagyítja – így gyorsabb és kevesebb memóriát kér.',
  'Jelenet':'Egy helyszín vagy esemény a filmben. Új jelenetnél a snitt újra 1-ről indul.',
  'Snitt':'Egy kameraállás a jeleneten belül. Minden futás új take ugyanabban a snittben; a jót ★-gal jelölöd.',
  'Minőség':'Ennek a futásnak a mérete. Próbához elég a kicsi: gyors, és megmutatja, jó-e a mozgás. A tetszőből a kártyán „Végleges változat” készül.',
  'Hossz (mp)':'A klip hossza. A hosszabb klip több memóriát és időt kér; a határt a ComfyUI CineDirector-eleme adja.',
  'Memóriamód':'Automatikus: a Hub a géped alapján dönt. Kímélő: kevesebb videómemória, lassabb. Nagy memória: gyorsabb, de több memóriát kér.',
  'Seed':'A véletlen kezdőpontja. Rögzített seeddel ugyanaz a beállítás nagyon hasonló videót ad – így lehet egyetlen dolgot összehasonlítani.',
  'Look':'Elmentett beállításcsomag (kamera, tempó, LoRA-k, minőség, memóriamód, stílus) – egy kattintással újra alkalmazható.'};
 const helpLine=node('div');helpLine.className='directorHelpLine';helpLine.setAttribute('role','status');helpLine.hidden=true;
 const addHelp=(labelEl,key)=>{const b=button('?');b.className='directorHelpBtn';b.title=HELP[key];b.setAttribute('aria-label','Magyarázat');
  b.onclick=e=>{e.preventDefault();e.stopPropagation();const same=!helpLine.hidden&&helpLine.dataset.key===key;helpLine.hidden=same;if(same)return;helpLine.dataset.key=key;helpLine.replaceChildren(node('strong',key+':'),document.createTextNode(' '),node('span',HELP[key]));(labelEl.closest('.directorSettings')||labelEl.parentElement).after(helpLine);};
  let head=labelEl.querySelector('.directorLabelHead');if(!head){head=node('span');head.className='directorLabelHead';labelEl.insertBefore(head,labelEl.firstChild);head.append(head.nextSibling);}head.append(b);};
 for(const [el,key] of [[aspectLabel,'Képarány'],[deliveryLabel,'Leadás'],[finalLabel,'Végleges generálás'],[sceneLabel,'Jelenet'],[shotLabel,'Snitt'],[qualityLabel,'Minőség'],[secondsLabel,'Hossz (mp)'],[memoryLabel,'Memóriamód'],[seedLabel,'Seed'],[lookLabel,'Look']])addHelp(el,key);
 /* „✦ Kérdezd az MI-t” – a közös MI-javaslat (creative-advice-ui.mjs openPanelAdvice): a cél felől konkrét, egyenként alkalmazható beállítások */
 const AI_FIELDS={model:modelKind,aspect,delivery,finalLevel,quality,seconds,camera,speed,memory},AI_ORDER=Object.keys(AI_FIELDS);
 const choicesOf=sel=>[...sel.options].map(o=>({value:o.value,label:o.textContent}));
 const aiActions=()=>{const list=[],add=(id,lab,el,choices)=>{if(el&&!el.disabled&&choices.length)list.push({id,label:lab,current:String(el.value),choices});};
  if(recipe.fresh)add('model','CineDirector modell',modelKind,choicesOf(modelKind));
  if(project){add('aspect','Képarány',aspect,choicesOf(aspect));add('delivery','Leadás',delivery,choicesOf(delivery));add('finalLevel','Végleges generálás',finalLevel,choicesOf(finalLevel));}
  add('quality','Minőség',quality,choicesOf(quality));
  const lo=Math.max(1,Math.ceil(Number(seconds.min)||2)),hi=Math.min(Math.floor(Number(seconds.max)||5),30);add('seconds','Hossz (mp)',seconds,Array.from({length:Math.max(0,hi-lo+1)},(_,i)=>({value:String(lo+i),label:String(lo+i)})));
  add('camera','Kameramozgás',camera,choicesOf(camera));add('speed','Kamera tempója',speed,choicesOf(speed));add('memory','Memóriamód',memory,choicesOf(memory));
  return list;};
 const aiSettings=()=>({model:kind.toUpperCase(),startImage:readyImage&&still.naturalWidth?still.naturalWidth+' × '+still.naturalHeight:'none',prompt:prompt.value.slice(0,800),style:style.value.slice(0,200),loras:activeLoras(kind).map(r=>(r.label||r.name)+' '+(r.strength??1)).join(', '),format:formatLine.textContent.slice(0,400),durationLimits:secondsHint.textContent.slice(0,200),memoryRisk:risk.hidden?'':risk.textContent.slice(0,600),project:project?project.format.name:'(no project – server restart needed)'});
 const aiApply=(id,value)=>{const el=AI_FIELDS[id];if(!el||el.disabled)throw Error('Ez a beállítás most nem módosítható.');if(el.tagName==='SELECT'&&![...el.options].some(o=>o.value===value))throw Error('Ez az érték most nem választható.');el.value=value;el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));};
 const aiNote=node('small');aiNote.setAttribute('role','status');
 const askAI=button('✦ Kérdezd az MI-t');askAI.title='Írd le a célod – az MI konkrét, egyenként alkalmazható beállításokat javasol. Magától semmit nem változtat.';
 askAI.onclick=()=>{aiNote.textContent='';openPanelAdvice({title:'Kérdezd az MI-t · CineDirector',panel:'CineDirector',projectLocalOnly:localOnlyProj.checked,describe:()=>({settings:aiSettings(),help:HELP,actions:aiActions()}),apply:aiApply,order:AI_ORDER,request,notify:m=>{aiNote.textContent=m;},placeholder:'pl. 10 mp-es álló videó Instára, 12 GB-os kártyán'});};
 /* „Vezess végig” a panelen belül – a projektsáv fogalmaitól az első take-ig */
 const gstep=(hu,target)=>({hu,target});
 const guide=guideButton('CineDirector – projekt és első videó',()=>[
  gstep('Adj nevet a projektnek – a klipek fájlneve és a take-számozás ehhez igazodik.',()=>projectName),
  gstep('Válaszd ki a film képarányát. Ha a kezdőkép más arányú, középről vágjuk.',()=>aspect),
  gstep('Válaszd ki a leadást: ekkora lesz a kész film. A legtöbb munkához az 1080p jó választás.',()=>delivery),
  gstep('A végleges generálás ennél lehet kisebb – a Hub a végén felnagyítja. A 720p gyorsabb és kevesebb memóriát kér.',()=>finalLevel),
  gstep('Próbákhoz válassz kis minőséget: gyors, és megmutatja, működik-e a mozgás.',()=>quality),
  gstep('Húzd be a kezdőképet, vagy használd a legutóbbit.',()=>stillPanel),
  gstep('Írd le egy-két mondatban, mi történjen a videóban.',()=>prompt),
  gstep('Indítsd el. A jó take-et jelöld ★-gal; a kártyán a „Végleges változat” elkészíti nagyban.',()=>run),
  gstep('Bármikor kérdezheted az MI-t: leírod a célod, és konkrét, egy kattintással alkalmazható beállításokat javasol.',()=>askAI)]);
 const assist=node('div');assist.className='inline directorAssist';assist.append(markLatest(askAI,'director-ai-advice'),guide,aiNote);
 projectBar.insertBefore(helpLine,sceneTools);helpLine.hidden=true;
 dialog.append(header,assist,projectBar,media,label('Mit csináljon a videó?',prompt),lookRow,lookTools,settings,secondsHint,risk,loraBox,model,ai,run,compare,status,resultsHead,results);
 document.body.append(dialog);
 let startSource=recipe.source||'';
 let image=draft.image||initialImage||'',readyImage=false,readyOptions=false,busy=false,submitting=false,revision=0,lastRisk=null,checkTimer=0,checkVersion=0;
 const jobs=draft.jobs??=(draft.job?[{kind,id:draft.job}]:[]);
 const cards=new Map();
 const readImage=file=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
 const mediaURL=params=>'/api/cinedirector/media?'+new URLSearchParams({backend,...params});
 const activeLoras=variant=>(draft.loras[variant]||[]).filter(row=>row.on!==false);
 /* A régi (újra nem indított) Hub-szerver nem küld LoRA-listát, és a LoRA-kat némán elhagyná. */
 const serverReady=()=>!optionsByKind[kind]||Array.isArray(optionsByKind[kind].loras);
 const sync=()=>{run.disabled=submitting||!readyImage||!readyOptions||!prompt.value.trim()||!seconds.validity.valid;modelKind.disabled=submitting;compare.disabled=run.disabled||optionsByKind[alternate()]?.ready===false||!optionsByKind[alternate()]?.cameras.includes(camera.value)||!optionsByKind[alternate()]?.speeds.includes(speed.value);addLora.disabled=submitting||!pickLora||!serverReady()||(draft.loras[kind]||[]).length>=LORA_LIMIT;};
 /* ── 2026-12-01 (2): projekt, formátum, Look-ok, take-szűrő ── */
 const ratioNow=()=>aspect.value!=='auto'?ASPECT_RATIO[aspect.value]:(still.naturalWidth&&still.naturalHeight?still.naturalWidth/still.naturalHeight:5/3);
 function fillFinalLevels(){
  const keep=finalLevel.value||project?.format.generation;
  finalLevel.replaceChildren(...Object.keys(QUALITIES).filter(level=>upscaleFactor(level,delivery.value)!==null).map(level=>new Option(QUALITIES[level],level)));
  if([...finalLevel.options].some(o=>o.value===keep))finalLevel.value=keep;
 }
 /* 2026-12-02: a leadás pontos mérete – ugyanaz a számítás, mint a Befejezésben (finish-model.mjs exactFrame) */const deliveryText=(fin,k)=>{const w=Math.round(fin.width*k),h=Math.round(fin.height*k),e=exactFrame({short:SHORT[delivery.value],ratio:aspect.value!=='auto'?ASPECT_RATIO[aspect.value]:null},w,h);return e.width+' × '+e.height+(e.width!==w||e.height!==h?' ('+w+' × '+h+' ✂)':'');};
 function updateFormat(){
  const r=ratioNow(),now=sizeFor(quality.value,r),fin=sizeFor(finalLevel.value||'p720',r),f=upscaleFactor(finalLevel.value,delivery.value),k=f==='1.5x'?1.5:f==='2x'?2:1;
  const lines=[node('div','Ez a futás: '+now.width+' × '+now.height)];
  if(project)lines.push(node('div',f&&f!=='off'?'Végleges: '+fin.width+' × '+fin.height+' → leadás: '+deliveryText(fin,k)+' ('+FACTOR_TEXT[f]+' nagyítás)':'Végleges: '+fin.width+' × '+fin.height+', nagyítás nélkül'));
  lines.push(node('small','A modellek 32-vel osztható méretet kérnek, ezért pl. 720 helyett 736. A 4K mindig nagyítással készül.'));
  /* 2026-12-02: a leadás pontos méretre vág */if(project&&f&&f!=='off'){const exact=node('small','Leadáskor a kép középről, pontos méretre vágódik (pl. 1920 × 1104 → 1920 × 1080).');exact.append(' ',latestBadge('director-exact-frame'));lines.push(exact);}
  formatLine.replaceChildren(...lines);
  const fixed=aspect.value!=='auto';still.style.aspectRatio=fixed?String(ASPECT_RATIO[aspect.value]):'';still.style.objectFit=fixed?'cover':'';
 }
 let projectTimer=0;
 function saveProject(){
  if(!project)return;clearTimeout(projectTimer);
  projectTimer=setTimeout(async()=>{try{project=await request('cinedirector/project-save',{format:{name:projectName.value,aspect:aspect.value,delivery:delivery.value,generation:finalLevel.value,autoUpscale:autoUp.checked,localOnly:localOnlyProj.checked},scene:Number(sceneIn.value)||1,shot:Number(shotIn.value)||1});projectNote.textContent='';applyFilter();}catch(e){projectNote.textContent=e.message;}},400);
 }
 function renderLooks(){
  const keep=lookSelect.value;
  lookSelect.replaceChildren(new Option('— nincs —',''),...(project?.looks||[]).map(look=>{const o=new Option(look.name,look.id);o.dataset.i18nIgnore='true';return o;}));
  if([...lookSelect.options].some(o=>o.value===keep))lookSelect.value=keep;
  lookRemove.disabled=!project||!lookSelect.value;lookSave.disabled=!project;
 }
 function applyFilter(){
  const s=Number(sceneIn.value)||1,h=Number(shotIn.value)||1,circled=new Set(project?.circled||[]);
  for(const [plain,c] of cards){c.update?.(circled);const r=c.recipe||{};c.element.hidden=filter.value==='shot'?!(r.scene===s&&r.shot===h):filter.value==='circled'?!circled.has(plain):false;}
  circledToFilm.disabled=!project;
 }
 async function loadProject(){
  try{project=await request('cinedirector/project',{});}
  catch{
   project=null;projectNote.textContent='A projektbeállítások, a take-ek és a Look-ok a Hub újraindítása után működnek.';
   for(const field of [projectName,aspect,delivery,finalLevel,autoUp,localOnlyProj,sceneIn,shotIn,nextShot,nextScene,lookSelect,lookSave,lookRemove,circledToFilm,filter])field.disabled=true;
   updateFormat();applyFilter();return;
  }
  if(!dialog.open)return;
  projectName.value=project.format.name;aspect.value=project.format.aspect;delivery.value=project.format.delivery;fillFinalLevels();finalLevel.value=project.format.generation;autoUp.checked=project.format.autoUpscale;localOnlyProj.checked=project.format.localOnly===true;
  sceneIn.value=String(project.scene);shotIn.value=String(project.shot);
  if(!draft.quality&&!readQuality())quality.value=project.format.generation;
  renderLooks();updateFormat();applyFilter();scheduleCheck();
 }
 projectName.onchange=saveProject;
 aspect.onchange=()=>{updateFormat();saveProject();scheduleCheck();};
 delivery.onchange=()=>{fillFinalLevels();updateFormat();saveProject();applyFilter();};
 finalLevel.onchange=()=>{updateFormat();saveProject();applyFilter();};
 autoUp.onchange=saveProject;localOnlyProj.onchange=saveProject;
 sceneIn.onchange=shotIn.onchange=()=>{saveProject();applyFilter();};
 nextShot.onclick=()=>{shotIn.value=String(Math.min(999,(Number(shotIn.value)||1)+1));saveProject();applyFilter();};
 nextScene.onclick=()=>{sceneIn.value=String(Math.min(999,(Number(sceneIn.value)||1)+1));shotIn.value='1';saveProject();applyFilter();};
 filter.onchange=applyFilter;
 style.oninput=()=>{draft.style=style.value;};
 seedInput.oninput=()=>{draft.seed=seedInput.value;if(seedInput.value!=='')newSeed.checked=false;draft.newSeed=newSeed.checked;};
 newSeed.onchange=()=>{draft.newSeed=newSeed.checked;};
 lookSelect.onchange=()=>{
  const look=project?.looks.find(l=>l.id===lookSelect.value);lookRemove.disabled=!look;if(!look)return;
  if(look.camera){draft.camera=look.camera;if([...camera.options].some(o=>o.value===look.camera))camera.value=look.camera;}
  if(look.speed){draft.speed=look.speed;if([...speed.options].some(o=>o.value===look.speed))speed.value=look.speed;}
  for(const k of ['h3','ltx'])draft.loras[k]=(look.loras?.[k]||[]).map(row=>({name:row.name,label:baseName(row.name),strength:row.strength,on:true,size:0,triggers:[]}));
  if(look.generation&&Object.hasOwn(QUALITIES,look.generation))quality.value=draft.quality=look.generation;
  if(look.memory&&Object.hasOwn(MEMORY_NAMES,look.memory))memory.value=look.memory;
  style.value=draft.style=look.style||'';
  renderLoras();updateFormat();scheduleCheck();sync();
  status.replaceChildren(node('span','A Look alkalmazva:'),' ',Object.assign(node('span',look.name),{}));status.lastChild.dataset.i18nIgnore='true';
 };
 lookSave.onclick=async()=>{
  const current=project?.looks.find(l=>l.id===lookSelect.value);
  const name=window.prompt('A Look neve (azonos névvel felülírja):',current?.name||'');
  if(!name||!name.trim())return;
  try{
   project=await request('cinedirector/look-save',{look:{name:name.trim(),camera:camera.value,speed:speed.value,generation:quality.value,memory:memory.value,style:style.value,loras:{h3:activeLoras('h3').map(row=>({name:row.name,strength:row.strength??1})),ltx:activeLoras('ltx').map(row=>({name:row.name,strength:row.strength??1}))}}});
   renderLooks();lookSelect.value=project.looks.find(l=>l.name===name.trim())?.id||'';lookRemove.disabled=!lookSelect.value;
   status.textContent='A Look elmentve.';
  }catch(e){status.textContent=e.message;}
 };
 lookRemove.onclick=async()=>{
  const look=project?.looks.find(l=>l.id===lookSelect.value);
  if(!look||!confirm('Törlöd a kiválasztott Look-ot? A már elkészült klipeket nem érinti.'))return;
  try{project=await request('cinedirector/look-remove',{id:look.id});renderLooks();status.textContent='A Look törölve.';}catch(e){status.textContent=e.message;}
 };
 circledToFilm.onclick=async()=>{
  const circled=new Set(project?.circled||[]);
  const list=[...cards].filter(([plain])=>circled.has(plain)).sort(([,a],[,b])=>{const x=a.recipe||{},y=b.recipe||{};return (x.scene||0)-(y.scene||0)||(x.shot||0)-(y.shot||0)||(x.take||0)-(y.take||0);}).map(([plain])=>plain);
  if(!list.length){resultsStatus.textContent='Még nincs megjelölt take. Jelöld meg a jókat a ☆ Jó take gombbal.';return;}
  circledToFilm.disabled=true;
  try{const r=await request('film/add',{directors:list.slice(0,24),source:'cinedirector'});dispatchEvent(new Event('creatorhub:film-changed'));resultsStatus.textContent=filmAddedText(r.added,r.pending);}
  catch(e){resultsStatus.textContent=e.message;}
  finally{circledToFilm.disabled=!project;}
 };
 function scheduleCheck(){clearTimeout(checkTimer);checkTimer=setTimeout(()=>void check(),350);}
 async function check(){
  if(!dialog.open)return;
  const version=++checkVersion;
  try{
   const r=await request('cinedirector/check',{backend,kind,quality:quality.value,aspect:project?aspect.value:'auto',seconds:seconds.valueAsNumber||3,width:still.naturalWidth||0,height:still.naturalHeight||0,memoryProfile:memory.value,loras:activeLoras(kind).map(row=>({size:row.size||0}))});
   if(version!==checkVersion||!dialog.open)return;
   lastRisk=r.risk;
   const lines=[];
   const level={ok:'✓ A becslés szerint elfér a videókártya memóriájában.',tight:'⚠ Szoros lehet a videókártya memóriája.',risky:'⚠ A becslés szerint nem fér el a videókártya memóriájában.',unknown:'A gép memóriája nem ismert, ezért a Hub nem tud becsülni.'}[r.risk.level];
   lines.push(level);
   const num=v=>{try{return new Intl.NumberFormat(document.documentElement.lang||'hu',{maximumFractionDigits:1}).format(v);}catch{return String(v);}};
   if(r.risk.have)lines.push('Becslés: kb. '+num(r.risk.need)+' GB kell, '+num(r.risk.have)+' GB van.');
   if(memory.value==='auto'){const line=node('div');line.append(node('span','Automatikusan választott mód:'),' ',node('span',MEMORY_NAMES[r.memory.effective]));lines.push(line);}
   if(r.memory.warning)lines.push(r.memory.warning);
   if(r.size)lines.push('Videóméret: '+r.size.width+' × '+r.size.height);
   lines.push(...r.risk.suggestions);
   risk.replaceChildren(...lines.map(line=>typeof line==='string'?node('div',line):line));
   risk.dataset.level=r.risk.level;risk.hidden=false;
  }catch(e){if(version===checkVersion){lastRisk=null;risk.hidden=true;}}
 }
 const chooseStill=(url,label)=>{readyImage=false;still.hidden=true;startLabel.textContent='Kezdőkép betöltése…';showLast(!!last&&!(!image&&startSource===last.source));sync();
  still.onload=()=>{still.hidden=false;readyImage=true;startLabel.textContent=label;sync();scheduleCheck();updateFormat();};
  still.onerror=()=>{startLabel.textContent='A kezdőkép nem érhető el. Válaszd ki az eredeti képet vagy adj meg egy újat.';sync();};
  still.src=url;
 };
 const useLast=()=>{if(!last)return;image='';draft.imageName=last.name||'';startSource=last.source;chooseStill(mediaURL({source:last.source}),'Legutóbbi kezdőkép');};
 lastStart.onclick=useLast;
 if(image)chooseStill(image,draft.imageName||(recipe.tail?'A videó utolsó képkockája':''));
 else if(recipe.source)chooseStill(mediaURL({source:recipe.source}),clip?'A klip eredeti kezdőképe':'Az eredeti kezdőkép');
 /* üres megnyitás: a legutóbbi kezdőkép (egy kattintással cserélhető) */else if(last&&!clip)useLast();
 else{startLabel.textContent='Válassz kezdőképet a folytatáshoz.';showLast(!!last);}
 async function loadStill(file){
  if(!file)return;
  const version=++revision;
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8*1024**2){status.textContent='PNG, JPEG vagy WebP képet válassz, legfeljebb 8 MiB méretben.';return;}
  try{
   const data=await readImage(file);
   if(version!==revision||!dialog.open)return;
   image=data;draft.imageName=file.name;status.textContent='';chooseStill(data,file.name);
  }catch{if(version===revision&&dialog.open)status.textContent='A kiválasztott kép nem olvasható.';}
 }
 picker.onchange=()=>{const file=picker.files[0];picker.value='';void loadStill(file);};
 stillPanel.ondragover=event=>{
  if(!event.dataTransfer?.types.includes('Files'))return;
  event.preventDefault();
  event.dataTransfer.dropEffect='copy';
  stillPanel.classList.add('isDropping');
 };
 stillPanel.ondragleave=event=>{
  if(!stillPanel.contains(event.relatedTarget))stillPanel.classList.remove('isDropping');
 };
 stillPanel.ondrop=event=>{
  stillPanel.classList.remove('isDropping');
  if(!event.dataTransfer?.types.includes('Files'))return;
  event.preventDefault();
  event.stopPropagation();
  void loadStill(event.dataTransfer.files[0]);
 };
 if(recipe.fresh){
  const projectPicker=node('input');projectPicker.type='file';projectPicker.accept='.json,application/json';
  media.before(label('Scene Planner-projekt betöltése',projectPicker));
  projectPicker.onchange=async()=>{
   const file=projectPicker.files[0];projectPicker.value='';
   if(!file)return;
   const version=++revision;
   try{
    if(file.size>32*1024**2)throw Error('A Scene Planner-projekt legfeljebb 32 MiB lehet.');
    const project=JSON.parse(await file.text());
    const selected=project?.images?.[project.selected]||project?.images?.find(item=>item.role==='start');
    if(project?.version!==1||!Array.isArray(project.images)||!Array.isArray(project.events)||typeof project.prompt!=='string'||
       !selected||typeof selected.data!=='string'||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(selected.data)||
       selected.data.length>Math.ceil(8*1024**2/3)*4)throw Error('Érvényes Scene Planner-projektet válassz.');
    if(!dialog.open||version!==revision)return;
    image=selected.data;draft.imageName=selected.name||file.name;chooseStill(image,draft.imageName);
    prompt.value=(project.prompt||String(project.base||'')).slice(0,prompt.maxLength);
    if(Number.isFinite(project.seconds))seconds.value=Math.max(2,Math.min(5,project.seconds));
    status.textContent='A Scene Planner-jelenet képe és promptja betöltve. Ellenőrizd a videó hosszát.';sync();
   }catch(e){if(dialog.open&&version===revision)status.textContent=e instanceof SyntaxError?'Érvényes Scene Planner-projektet válassz.':e.message;}
  };
 }
 prompt.oninput=camera.onchange=speed.onchange=sync;
 seconds.oninput=()=>{sync();scheduleCheck();};
 memory.onchange=()=>{try{localStorage.setItem(MEMORY_KEY,memory.value);}catch{}scheduleCheck();};
 quality.onchange=()=>{draft.quality=quality.value;try{localStorage.setItem(QUALITY_KEY,quality.value);}catch{}updateFormat();scheduleCheck();};
 function renderLoras(){
  const rows=draft.loras[kind]||[];
  loraList.replaceChildren(...rows.map(row=>{
   const line=node('div');line.className='inline directorLoraRow';
   const on=node('input');on.type='checkbox';on.checked=row.on!==false;on.setAttribute('aria-label','Bekapcsolva');
   const name=node('span',row.label||baseName(row.name));name.dataset.i18nIgnore='true';name.title=row.name;
   const strength=node('input');strength.type='number';strength.min='0';strength.max='2';strength.step='0.05';strength.value=String(row.strength??1);strength.setAttribute('aria-label','Erősség');
   const remove=button('×');remove.title='Eltávolítás';remove.setAttribute('aria-label','Eltávolítás');
   on.onchange=()=>{row.on=on.checked;scheduleCheck();};
   strength.onchange=()=>{const v=Number(strength.value);row.strength=Number.isFinite(v)?Math.max(0,Math.min(2,v)):1;strength.value=String(row.strength);};
   remove.onclick=()=>{draft.loras[kind]=rows.filter(r=>r!==row);renderLoras();scheduleCheck();sync();};
   line.append(on,name,label('Erősség',strength),remove);
   for(const word of (row.triggers||[]).slice(0,4)){
    const insert=button('+ '+word);insert.className='directorTrigger';insert.dataset.i18nIgnore='true';insert.title='Kulcsszó beszúrása a promptba';
    insert.onclick=()=>{if(!prompt.value.includes(word)){prompt.value=(prompt.value.trim()+(prompt.value.trim()?', ':'')+word).slice(0,prompt.maxLength);sync();}};
    line.append(insert);
   }
   return line;
  }));
  if(!serverReady())loraNote.textContent='A LoRA-k, a memóriamód és az élő előnézet a Hub újraindítása után működnek.';
  else if(!pickLora)loraNote.textContent='A LoRA-választó a fő Creator Hub felületről érhető el.';
  else if(!rows.length)loraNote.textContent='Nincs LoRA. A LoRA-k modellenként külön listában vannak (H3 / LTX).';
  else loraNote.textContent='';
  sync();
 }
 addLora.onclick=()=>{
  if(!pickLora)return;
  const variant=kind;
  pickLora(variant,item=>{
   const choices=optionsByKind[variant]?.loras||[];
   const name=matchLoraChoice(item.path||item.name,choices);
   if(!name){loraNote.textContent='Ez a LoRA nincs a ComfyUI LoRA-mappájában, ezért a CineDirector nem tudja használni.';return false;}
   const rows=draft.loras[variant]||=[];
   if(rows.length>=LORA_LIMIT)return false;
   if(!rows.some(row=>slash(row.name)===slash(name))){
    const row={name,label:item.name||baseName(name),strength:1,on:true,size:Number(item.size)||0,triggers:[]};rows.push(row);
    if(item.id)void request('library/detail?id='+encodeURIComponent(item.id)).then(detail=>{if(Array.isArray(detail?.triggers)){row.triggers=detail.triggers.filter(t=>typeof t==='string').slice(0,4);if(variant===kind)renderLoras();}}).catch(()=>{});
   }
   if(variant===kind)renderLoras();
   scheduleCheck();
   return true;
  });
 };
 const target={mode:'video',read:()=>prompt.value,apply:text=>{prompt.value=text;sync();},available:()=>dialog.open,readImage:()=>target.image||''};
 ai.onclick=async()=>{
  ai.disabled=true;
  try{
   target.image=image;
   if(!target.image&&readyImage&&startSource){
    const response=await fetch(mediaURL({source:startSource}));
    if(response.ok){const blob=await response.blob();if(blob.size<=8*1024**2)target.image=await readImage(blob);}
   }
   if(dialog.open)await openPrompt(target);
  }catch(e){status.textContent=e.message;}
  finally{ai.disabled=false;}
 };
 function restoreSettings(clipRecipe){
  if(!clipRecipe)return;
  if(clipRecipe.kind&&clipRecipe.kind!==kind){
   if(!recipe.fresh){status.textContent='Ez a klip másik modellel készült; a beállításai itt nem tölthetők vissza.';return;}
   kind=clipRecipe.kind;modelKind.value=kind;applyOptions();
  }
  if(typeof clipRecipe.prompt==='string')prompt.value=clipRecipe.prompt.slice(0,prompt.maxLength);
  if(Number.isFinite(clipRecipe.seconds))seconds.value=String(Math.min(Number(seconds.max)||5,Math.max(Number(seconds.min)||2,clipRecipe.seconds)));
  if(clipRecipe.quality&&Object.hasOwn(QUALITIES,levelOf(clipRecipe.quality)))quality.value=draft.quality=levelOf(clipRecipe.quality);
  if(Number.isSafeInteger(clipRecipe.seed))seedInput.value=String(clipRecipe.seed);
  if(project&&Number.isInteger(clipRecipe.scene)&&Number.isInteger(clipRecipe.shot)){sceneIn.value=String(clipRecipe.scene);shotIn.value=String(clipRecipe.shot);saveProject();}
  style.value=draft.style='';updateFormat();applyFilter();
  draft.camera=clipRecipe.camera;draft.speed=clipRecipe.speed;
  if([...camera.options].some(o=>o.value===clipRecipe.camera))camera.value=clipRecipe.camera;
  if([...speed.options].some(o=>o.value===clipRecipe.speed))speed.value=clipRecipe.speed;
  if(Array.isArray(clipRecipe.loras))draft.loras[kind]=clipRecipe.loras.map(row=>({name:row.name,label:baseName(row.name),strength:row.strength,on:true,size:0,triggers:[]}));
  if(clipRecipe.memory&&Object.hasOwn(MEMORY_NAMES,clipRecipe.memory))memory.value=clipRecipe.memory;
  renderLoras();scheduleCheck();sync();
  status.textContent='A klip beállításai visszatöltve. Módosíthatod, majd indíthatsz új változatot.';
  prompt.scrollIntoView({block:'center'});
 }
 async function continueFrom(clipRecipe,url,statusLine){
  try{
   statusLine.textContent='Az utolsó képkocka kiolvasása…';
   const frame=await lastDirectorFrame(url);
   if(!dialog.open)return;
   dialog.close();
   openDirectorContinuation({recipe:{...clipRecipe,fresh:false,source:'',prompt:'',tail:true},clip:url,backend,request,openPrompt,initialImage:frame,pickLora});
  }catch(e){statusLine.textContent=e.message;}
 }
 function card({id,kind:clipKind,clipRecipe,url,created,width,height,model:modelName,trashed=false,running=false}){
  const plain=String(id).replaceAll('-','');
  if(cards.has(plain))return cards.get(plain);
  const element=node('div');element.className='directorCard';
  const title=node('strong',[takeLabel(clipRecipe),clipKind.toUpperCase(),created?new Date(created).toLocaleTimeString(document.documentElement.lang||'hu',{hour:'2-digit',minute:'2-digit'}):''].filter(Boolean).join(' · '));title.dataset.i18nIgnore='true';
  const description=node('small');
  const promptLine=node('small');promptLine.className='directorCardPrompt';promptLine.dataset.i18nIgnore='true';
  const text=clipRecipe?.prompt||'';promptLine.textContent=text.length>160?text.slice(0,157)+'…':text;promptLine.title=text;
  const loraLine=node('small');loraLine.dataset.i18nIgnore='true';
  if(clipRecipe?.loras?.length)loraLine.textContent='LoRA: '+clipRecipe.loras.map(row=>baseName(row.name).replace(/\.safetensors$/i,'')+' '+row.strength).join(', ');
  const metaLine=node('small');metaLine.dataset.i18nIgnore='true';metaLine.textContent=[clipRecipe?.quality?(QUALITIES[levelOf(clipRecipe.quality)]||'').split(' ·')[0]:'',clipRecipe?.aspect&&clipRecipe.aspect!=='auto'?clipRecipe.aspect:'',Number.isSafeInteger(clipRecipe?.seed)?'seed '+clipRecipe.seed:''].filter(Boolean).join(' · ');
  /* 2026-12-01 (2): take-döntés, végleges változat, nagyítás a leadási méretre */
  const star=button('☆ Jó take'),finalBtn=button('Végleges változat'),upBtn=button('Nagyítás leadási méretre');star.className='directorStar';
  star.onclick=async()=>{const on=!(project?.circled||[]).includes(plain);star.disabled=true;try{project=await request('cinedirector/circle',{id:plain,on});applyFilter();}catch(e){keepStatus.textContent=e.message;}finally{star.disabled=false;}};
  finalBtn.onclick=()=>void runFinal(clipRecipe,keepStatus);
  upBtn.onclick=()=>{const f=upscaleFactor(clipRecipe?.quality||'p384',delivery.value);if(['1.5x','2x'].includes(f))void upscaleClip(plain,f,keepStatus);};
  const live=node('img');live.className='directorLive';live.alt='Élő előnézet';live.hidden=true;
  const progress=node('small');progress.className='directorProgress';
  const video=node('video');video.controls=true;video.playsInline=true;video.preload='metadata';video.hidden=true;
  const download=node('a','Új videó letöltése');download.hidden=true;
  /* 2026-12-02: Megnyitás Explorerben · Útvonal másolása – mint mindenhol, ahol fájl van */const files=fileActions({request,director:plain,notify:m=>{keepStatus.textContent=m;}});files.hidden=true;
  const filmStatus=node('small'),film=filmButton({request:(route,data)=>request(route,{...data,director:plain}),getIds:()=>[plain],source:'cinedirector',status:filmStatus});film.element.hidden=true;
  const discard=button('🗑 Lomtárba'),keep=button('↩ Visszaállítás'),keepStatus=node('small');keepStatus.setAttribute('role','status');
  const reuse=button('Beállítások visszatöltése'),next=button('Folytatás innen');
  reuse.hidden=next.hidden=!clipRecipe;
  const choice=node('div');choice.className='inline directorChoice';choice.append(star,markLatest(discard,'director-trash'),keep,reuse,next,finalBtn,upBtn);choice.hidden=true;keep.hidden=true;
  const setTrashed=on=>{element.classList.toggle('directorTrashed',on);discard.hidden=on;keep.hidden=!on;next.hidden=on||!clipRecipe;video.hidden=download.hidden=film.element.hidden=on;files.hidden=on;if(on)video.pause();};
  discard.onclick=async()=>{
   if(!confirm('A Creator Hub lomtárába teszed ezt a klipet? Az Előzményekben vagy itt visszaállítható.'))return;
   discard.disabled=true;keepStatus.textContent='';
   try{await request('history/trash',{director:plain,confirmed:true});setTrashed(true);results.append(element);keepStatus.textContent='A klip a lomtárban van. Visszaállítható.';}
   catch(e){keepStatus.textContent=e.message;}
   finally{discard.disabled=false;}
  };
  keep.onclick=async()=>{
   keep.disabled=true;keepStatus.textContent='';
   try{await request('history/restore',{director:plain});video.src=(url||mediaURL({id}))+'&r='+Date.now();setTrashed(false);keepStatus.textContent='A klip visszakerült.';}
   catch(e){keepStatus.textContent=e.message;}
   finally{keep.disabled=false;}
  };
  reuse.onclick=()=>restoreSettings(clipRecipe);
  next.onclick=()=>void continueFrom(clipRecipe,video.currentSrc||video.src,keepStatus);
  element.append(title,description,promptLine,loraLine,metaLine,live,progress,video,download,files,film.element,filmStatus,choice,keepStatus);
  const show=(src,info)=>{
   video.src=download.href=src;video.hidden=download.hidden=false;film.element.hidden=false;files.hidden=false;choice.hidden=false;live.hidden=true;progress.textContent='';
   description.textContent=info.join(' · ')||'Az új videó elkészült.';
   video.onloadedmetadata=()=>{description.textContent=[...info,video.videoWidth+' × '+video.videoHeight].join(' · ');};
   video.onerror=()=>{description.textContent='Az új videó előnézete nem érhető el.';};
  };
  const update=(circled=new Set(project?.circled||[]))=>{
   const on=circled.has(plain);star.textContent=on?'★ Jó take':'☆ Jó take';element.classList.toggle('directorCircled',on);star.hidden=!project;
   const level=levelOf(clipRecipe?.quality||'p384');
   finalBtn.hidden=!clipRecipe||!project||!(SHORT[level]<SHORT[finalLevel.value]);
   const f=upscaleFactor(level,delivery.value);upBtn.hidden=!clipRecipe||!project||!['1.5x','2x'].includes(f);
   if(!upBtn.hidden)upBtn.title=DELIVERIES[delivery.value]+' · '+FACTOR_TEXT[f];
   /* a rejtett gomb „Új ×” jelölése se látsszon */
   for(const b of [star,finalBtn])if(b.parentElement?.classList.contains('featureNewGroup'))b.parentElement.hidden=b.hidden;
  };
  const entry={element,description,progress,live,show,setTrashed,download,recipe:clipRecipe,update,keepStatus};update();
  cards.set(plain,entry);
  if(running)results.prepend(element);else results.append(element);
  if(url&&!running){show(url,[modelName].filter(Boolean));if(trashed)setTrashed(true);}
  return entry;
 }
 async function watch(entry){
  const view=card({id:entry.id,kind:entry.kind,clipRecipe:entry.recipe,created:entry.created||Date.now(),model:entry.model,running:true});
  view.description.textContent='A ComfyUI várólistáján vagy futásban…';
  let failures=0,shown=0;
  while(dialog.open){
   try{
    const r=await request('cinedirector/status',{backend,id:entry.id});
    if(!dialog.open)return;
    failures=0;
    if(r.state==='error'){view.description.textContent=r.error;view.live.hidden=true;view.progress.textContent='';return;}
    if(r.state==='done'){
     view.download.download=r.filename;
     view.show(mediaURL({id:entry.id}),[entry.model||optionsByKind[entry.kind]?.model,Number.isFinite(r.elapsed)?Math.round(r.elapsed)+' mp':null].filter(Boolean));
     /* a projekt kérésére: automatikus nagyítás a leadási méretre (meglévő Befejezés) */
     if(entry.autoUpscale){entry.autoUpscale=false;const f=upscaleFactor(entry.recipe?.quality,delivery.value);if(['1.5x','2x'].includes(f))void upscaleClip(String(entry.id).replaceAll('-',''),f,view.keepStatus);}
     return;
    }
    /* élő előnézet és lépésszámláló (meglévő render-live) */
    const live=r.live;
    if(live){
     const phase=PHASES[live.phase]||PHASES.processing;
     const steps=Number.isFinite(live.step)&&Number.isFinite(live.total)&&live.total>0?' · '+live.step+' / '+live.total:'';
     if(view.progress.dataset.phase!==live.phase||!view.progress.lastChild){view.progress.dataset.phase=live.phase;view.progress.replaceChildren(node('span',phase),node('span'));}
     view.progress.lastChild.textContent=steps;
     if(live.preview&&live.preview.sequence!==shown){shown=live.preview.sequence;view.live.src='/api/cinedirector/preview?'+new URLSearchParams({id:entry.id,s:String(shown)});view.live.hidden=false;}
    }
   }catch(e){
    if(++failures>3){view.description.textContent=e.message+' · Futásazonosító '+entry.id;return;}
   }
   await new Promise(resolve=>setTimeout(resolve,1500));
  }
 }
 async function loadRecent(){
  try{
   const h=await request('history?'+new URLSearchParams({project:'CineDirector',mode:'video',page:'1'}));
   if(!dialog.open)return;
   const items=(h.items||[]).filter(item=>item.director&&item.shotId==='director').sort((a,b)=>(b.created||0)-(a.created||0)).slice(0,RECENT_LIMIT);
   for(const item of items){
    const plain=String(item.runId||'');
    if(!/^[a-f0-9]{32}$/.test(plain)||cards.has(plain))continue;
    card({id:plain,kind:item.director.kind||'h3',clipRecipe:item.director,url:item.url,created:item.created,model:item.director.model});
   }
  }catch{}
  resultsHead.hidden=!results.children.length;
 }
 /* 2026-12-01 (2): egy változat sorba állítása – a normál indítás és a „Végleges változat” közös útja */
 async function queueVariant(variant,payload,{loras,autoUpscale=false}={}){
  const list=(loras??activeLoras(variant)).map(row=>({name:row.name,strength:row.strength??1}));
  const r=await request('cinedirector/queue',{...payload,kind:variant,loras:list});
  const recipeOut=r.recipe||{kind:variant,prompt:payload.prompt,seconds:payload.seconds,camera:payload.camera,speed:payload.speed,source:startSource,model:optionsByKind[variant]?.model,loras:r.loras||list,memory:r.memory?.effective,quality:payload.quality};
  const entry={kind:variant,id:r.id,model:optionsByKind[variant]?.model,created:Date.now(),recipe:recipeOut,autoUpscale};
  if(r.recipe?.source)rememberStart(r.recipe.source,payload.image?draft.imageName:(last?.source===r.recipe.source?last.name:''));
  jobs.unshift(entry);jobs.splice(RECENT_LIMIT);
  resultsHead.hidden=false;
  if(newSeed.checked&&Number.isSafeInteger(recipeOut.seed))seedInput.value=String(recipeOut.seed);
  return {done:dialog.open?watch(entry):Promise.resolve()};
 }
 const wantsAutoUpscale=level=>!!project&&autoUp.checked&&levelOf(level)===finalLevel.value&&['1.5x','2x'].includes(upscaleFactor(finalLevel.value,delivery.value));
 function runImage(){
  if(aspect.value==='auto'||!still.naturalWidth)return image||undefined;
  const target=ASPECT_RATIO[aspect.value],w=still.naturalWidth,h=still.naturalHeight,current=w/h;
  if(Math.abs(current/target-1)<.01)return image||undefined;
  let cw=w,ch=h;if(current>target)cw=Math.round(h*target);else ch=Math.round(w/target);
  const canvas=document.createElement('canvas');canvas.width=cw;canvas.height=ch;
  canvas.getContext('2d').drawImage(still,Math.round((w-cw)/2),Math.round((h-ch)/2),cw,ch,0,0,cw,ch);
  let data=canvas.toDataURL('image/png');
  if(data.length>Math.ceil(8*1024**2/3)*4-64)data=canvas.toDataURL('image/jpeg',.92);
  return data;
 }
 async function runJobs(kinds){
  if(!serverReady()&&activeLoras(kind).length){status.textContent='A LoRA-k, a memóriamód és az élő előnézet a Hub újraindítása után működnek.';return;}
  if(lastRisk?.level==='risky'&&!confirm('A becslés szerint ez a beállítás nem fér el a videókártya memóriájában. Mégis elindítod?'))return;
  submitting=close.disabled=true;
  busy=true;sync();
  status.textContent='A beállítások ellenőrzése…';
  if(kinds.length>1&&activeLoras(kinds[0]).length!==activeLoras(kinds[1]).length)status.textContent='Figyelem: a két modell LoRA-beállítása eltér, az összehasonlítás nem azonos feltételekkel fut.';
  const fullPrompt=prompt.value.trim()+(style.value.trim()?', '+style.value.trim():'');
  let cropped;try{cropped=runImage();}catch{cropped=image||undefined;}
  const fixedSeed=!newSeed.checked&&seedInput.value!==''&&Number.isSafeInteger(Number(seedInput.value))?Number(seedInput.value):undefined;
  const payload={backend,round:crypto.randomUUID(),prompt:fullPrompt,seconds:seconds.valueAsNumber,camera:camera.value,speed:speed.value,image:cropped,source:startSource,memoryProfile:memory.value,quality:quality.value,...(project?{aspect:aspect.value,scene:Number(sceneIn.value)||1,shot:Number(shotIn.value)||1}:{}),...(fixedSeed!==undefined?{seed:fixedSeed}:{})};
  const watchers=[],errors=[];
  for(const variant of kinds){
   if(!dialog.open)break;
   try{const queued=await queueVariant(variant,payload,{autoUpscale:wantsAutoUpscale(quality.value)});watchers.push(queued.done);}
   catch(e){errors.push(variant.toUpperCase()+' · '+e.message);}
  }
  submitting=close.disabled=false;
  if(dialog.open&&(errors.length||!status.textContent.startsWith('Figyelem')))status.textContent=errors.join('\n')||(watchers.length?'A ComfyUI átvette a feladatot. Közben a korábbi klipek is megmaradnak.':'');
  sync();
  await Promise.all(watchers);
  busy=false;sync();
 }
 /* „Végleges változat”: a vázlat promptja, kamerája, LoRA-i és seedje, a projekt végleges minőségében */
 async function runFinal(r,statusLine){
  if(!project){statusLine.textContent='A projektbeállítások a Hub újraindítása után működnek.';return;}
  const payload={backend,round:crypto.randomUUID(),prompt:r.prompt,seconds:r.seconds,camera:r.camera,speed:r.speed,source:r.source,memoryProfile:memory.value,quality:finalLevel.value,aspect:r.aspect||'auto',...(Number.isInteger(r.scene)&&Number.isInteger(r.shot)?{scene:r.scene,shot:r.shot}:{}),...(Number.isSafeInteger(r.seed)?{seed:r.seed}:{})};
  statusLine.textContent='Végleges változat indítása…';
  try{const queued=await queueVariant(r.kind||kind,payload,{loras:r.loras||[],autoUpscale:wantsAutoUpscale(finalLevel.value)});statusLine.textContent='A végleges változat a sorba került. Ugyanaz a seed és beállítás, nagyobb felbontásban – hasonló lesz, de nem képpontra azonos.';await queued.done;}
  catch(e){statusLine.textContent=e.message;}
 }
 async function upscaleClip(plain,factor,statusLine){
  try{statusLine.textContent='Nagyítás sorba állítása…';await request('cinedirector/upscale',{director:plain,scale:factor,backend,memoryProfile:memory.value});statusLine.textContent='A nagyítás a sorba került ('+FACTOR_TEXT[factor]+'). Az eredmény az Előzményekben jelenik meg.';}
  catch(e){statusLine.textContent=e.message;}
 }
 run.onclick=()=>void runJobs([kind]);
 compare.onclick=()=>void runJobs([kind,alternate()]);
 dialog.addEventListener('cancel',event=>{if(submitting)event.preventDefault();});
 dialog.addEventListener('close',()=>{
  clearTimeout(checkTimer);
  Object.assign(draft,{kind,image,prompt:prompt.value,seconds:seconds.value,camera:camera.value||draft.camera,speed:speed.value||draft.speed});
  from.pause();for(const video of results.querySelectorAll('video'))video.pause();dialog.remove();
 },{once:true});
 dialog.showModal();
 resultsHead.hidden=true;
 if(jobs.length){
  busy=true;sync();
  void Promise.all([...jobs].reverse().map(watch)).finally(()=>{busy=false;sync();});
 }
 void loadRecent().then(()=>applyFilter());
 void loadProject();
 const optionErrors={};
 function applyOptions(){
  if(!dialog.open)return;
  const options=optionsByKind[kind];
  readyOptions=false;
  renderLoras();
  if(!options){camera.replaceChildren();speed.replaceChildren();model.textContent=optionErrors[kind]||'A CineDirector beállításainak betöltése…';sync();return;}
  for(const [field,values,initial,fallback] of [[camera,options.cameras,camera.value||draft.camera||recipe.camera,'Locked camera'],[speed,options.speeds,speed.value||draft.speed||recipe.speed,'Slow']]){
   field.replaceChildren(...values.map(value=>new Option(({ 'Locked camera':'Rögzített kamera', Slow:'Lassú', Normal:'Normál', Fast:'Gyors' })[value]||value,value)));
   if(values.includes(initial))field.value=initial;
   else if(recipe.fresh&&values.includes(fallback))field.value=fallback;
  }
  if(options.ready===false){model.textContent=['Hiányzó összetevők',...options.missingNodes,...options.missingModels].join(' · ');sync();return;}
  /* a hossz határa a ComfyUI-elem saját beállításából jön (régi szervernél 2–5 mp) */
  const minSeconds=Number.isFinite(options.durationMin)?options.durationMin:2,maxSeconds=Number.isFinite(options.durationMax)?options.durationMax:5;
  seconds.min=String(minSeconds);seconds.max=String(maxSeconds);secondsHint.textContent=maxSeconds>5?'Legfeljebb '+maxSeconds+' mp. A hosszabb klip több memóriát és időt kér.':'';
  if(seconds.valueAsNumber>maxSeconds)seconds.value=String(maxSeconds);
  quality.disabled=!Array.isArray(options.qualities);
  model.textContent=options.model?'A következő futás modellje · '+options.model:'A következő futás a CineDirector alapbeállításait használja.';
  readyOptions=!!camera.options.length&&!!speed.options.length;sync();
 }
 modelKind.onchange=()=>{kind=modelKind.value;applyOptions();scheduleCheck();};
 applyOptions();
 scheduleCheck();
 for(const variant of [kind,alternate()]){
  void request('cinedirector/options',{backend,kind:variant}).then(value=>{
   optionsByKind[variant]=value;if(variant===kind)applyOptions();else sync();
  }).catch(e=>{optionErrors[variant]=e.message;if(variant===kind)applyOptions();});
 }
}
