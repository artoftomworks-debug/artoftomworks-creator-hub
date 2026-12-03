import {guideButton,guides,creationGuide,workshopGuide} from './guided-help-ui.mjs';
import {markNew,latestBadge} from './new-feature-ui.mjs';
import {createFavoriteStore,starButton,createFavoriteBar} from './favorites-ui.mjs';
import {sourceText,translateText,getLanguage,contextText} from './i18n-ui.mjs';
import {openDirectorContinuation} from './cinedirector-ui.mjs';
import {createAssistantUI} from './assistant-ui.mjs';
import {shareableError} from './diagnostic-text.mjs';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
/* 2026-12-02: a Scene DNA MI-javaslata ugyanazt a modellt használja, amit az MI-segítőben választottál – csak a név megy át a címben (#), kulcs soha */
const hubChoice=id=>{if(id!=='scene-dna')return '';try{const v={model:localStorage.getItem('creatorHub.assistantModel')||'',provider:localStorage.getItem('creatorHub.assistantProvider')||'',remote:localStorage.getItem('creatorHub.assistantRemoteModel')||''};return '#hub-ai='+encodeURIComponent(JSON.stringify(v));}catch{return '';}};
export function createStudioUI({$,request,getState,getPromptModel,getRun,ensureBackend,selectTab,capture,setPrompt,notify,loadWorkflow,openMotion,openFinish}){
 let lastError='',errorVersion=0,tools=[],dead=false;
 const backend=()=>getState().backend;
 const directorRecipe={kind:'h3',fresh:true};
 function dialog(title){const d=el('dialog',null,'studioDialog'),head=el('div',null,'sectionTitle'),close=el('button','Bezárás');head.append(el('h2',title),close);d.append(head);close.onclick=()=>d.close();d.addEventListener('click',e=>{if(e.target===d)d.close();});document.body.append(d);return d;}
 const errors=dialog('Hiba történt'),errorText=el('p'),errorLog=el('textarea');
 const copyError=el('button','Hiba másolása','primary'),explain=el('button','✦ Magyarázd el');
 const errorTitle=errors.querySelector('h2'),errorHint=el('p',null,'errorHint');
 const errorActions=el('div',null,'inline errorActions'),helpActions=el('div',null,'inline');
 const errorDetails=el('details'),errorSummary=el('summary','Technikai részletek');
 errors.id='studioError';
 errorLog.id='studioErrorLog';
 errorLog.readOnly=true;
 errorLog.rows=8;
 errorHint.setAttribute('role','status');
 explain.classList.add('errorExplanation');
 helpActions.append(copyError,markNew(explain,"error-explanation"));
 errorDetails.append(errorSummary,errorLog);
 const errorModel=el('p',null,'muted');errors.append(errorModel,errorText,helpActions,guideButton('Hiba értelmezése',guides.diagnostics),errorHint,errorActions,errorDetails);
 copyError.onclick=async()=>{
  try{await navigator.clipboard.writeText(errorLog.value);copyError.textContent='Kimásolva ✓';}
  catch{errorDetails.open=true;errorLog.focus();errorLog.select();copyError.textContent='Jelöld ki és másold: Ctrl+C';}
 };
 const fixes={
  free:['Memória felszabadítása',async()=>{await request('engine/free',{});notify('A ComfyUI memóriája felszabadítva. Indítsd újra a generálást.');}],
  size:['Kisebb méret választása',async()=>{errors.close();const p=document.getElementById('sizePreset');p?.scrollIntoView({behavior:'smooth',block:'center'});p?.focus();}],
  engine:['ComfyUI indítása',async()=>{const r=await request('engine/start',{});notify(r.state==='ready'?'A ComfyUI fut.':'A ComfyUI indul… (a betöltés eltarthat egy ideig)');}],
  models:['Keresés a Modellek ablakban',async f=>{window.open('/?models=1&q='+encodeURIComponent(String(f.file||'').split(/[\\/]/).pop().replace(/\.[^.]+$/,'')),'_blank','noopener');}],
  nodes:['Node-frissítések megnyitása',async()=>{errors.close();const n=document.getElementById('nodeUpdateSearch');const d=n?.closest('details');if(d)d.open=true;if(n)n.scrollIntoView({behavior:'smooth',block:'center'});else notify('A Node-frissítések a Beállítások között találhatók.');}],
  preflight:['✦ Ellenőrzés megnyitása',async()=>{errors.close();const b=document.querySelector('.preflightButton');if(b){b.scrollIntoView({behavior:'smooth',block:'center'});b.click();}}]};
 function showError(text,{job}={},diagnostic){
  const key=getState().runId+':'+(job?.shotId||'')+':'+text;
  if(key===lastError||dead)return;
  lastError=key;
  const version=++errorVersion,{title,known,fix:friendly,modelLine,report,advice}=diagnostic;
  errorTitle.textContent=title;
  errorText.textContent=diagnostic.text;
  errorModel.textContent=modelLine;
  errorModel.hidden=!modelLine;
  errorLog.value=report;
  errorDetails.open=!known;
  copyError.textContent='Hiba másolása';
  errorHint.hidden=true;
  explain.disabled=false;
  explain.onclick=async()=>{
   const model=$('assistantModel')?.value;
   errorHint.hidden=false;
   if(!model){errorHint.textContent='Válassz helyi modellt az MI-segítőben.';return;}
   explain.disabled=true;
   errorHint.textContent='Az MI átnézi a hibaüzenetet…';
   try{
    const result=await request('studio/assistant',{action:'creativeAdvice',kind:'generationError',model,context:advice});
    if(!dead&&version===errorVersion)errorHint.textContent=result.text;
   }catch(e){
    if(!dead&&version===errorVersion)errorHint.textContent=shareableError(e.message);
   }finally{if(version===errorVersion)explain.disabled=false;}
  };
  errorActions.replaceChildren(...(friendly?.actions||[]).filter(a=>fixes[a]).map(action=>{
   const button=el('button',fixes[action][0]);
   button.type='button';
   button.onclick=async()=>{
    button.disabled=true;
    try{await fixes[action][1](friendly);}
    catch(e){errorHint.hidden=false;errorHint.textContent=shareableError(e.message);}
    finally{button.disabled=false;}
   };
   return button;
  }));
  errorActions.hidden=!errorActions.children.length;
  if(!errors.open)errors.showModal();
 }
 errors.addEventListener('close',()=>{errorVersion++;});
 const safe=fn=>async()=>{try{await fn();}catch(e){notify(e.message,true);}};
 const server=dialog('Szerver és ComfyUI'),serverInfo=el('pre'),refreshServer=el('button','Állapot frissítése'),copyServer=el('button','Szerverinformáció másolása');server.id='studioServer';server.append(el('p','Itt követhető a motor kapcsolata, verziója, erőforrásai és naplója.'),refreshServer,copyServer,serverInfo);
 const refresh=async()=>{serverInfo.textContent='Állapot lekérdezése…';serverInfo.textContent=JSON.stringify(await request('studio/diagnostics?'+new URLSearchParams({backend:backend()})),null,2);};refreshServer.onclick=safe(refresh);copyServer.onclick=safe(async()=>{await navigator.clipboard.writeText(serverInfo.textContent);copyServer.textContent='Kimásolva ✓';});
 async function openComfy(){const tab=window.open('about:blank','_blank');try{const url=await ensureBackend()||backend();if(tab)tab.location.href=url;else notify('A ComfyUI itt nyitható meg: '+url);}catch(e){tab?.close();throw e;}}
 const toolStatus=el('p',null,'muted');toolStatus.id='studioToolStatus';toolStatus.setAttribute('role','status');$('toolList').after(toolStatus);
 async function openTool(tool,onProgress){
  if(tool.id==='hub-cinedirector')return openDirectorContinuation({recipe:directorRecipe,backend:backend(),request,openPrompt:target=>helper.openPrompt(target)});
  if(tool.id==='hub-finishing')return openFinish();const tab=tool.file?null:window.open('about:blank','_blank');let timer,watching=true;
  const report=text=>{toolStatus.textContent=text;onProgress?.(text);try{if(tab?.document?.body&&tab.location.href==='about:blank')tab.document.body.textContent=text;}catch{}};
  try{
   if(tool.id==='prompt-studio'){
    report('Helyi MI ellenőrzése…');
    timer=setInterval(()=>{void request('studio/local-ai').then(info=>{if(watching&&['checking','starting'].includes(info.state))report(info.message);}).catch(()=>{});},450);
   }
   const b=tool.route&&!tool.service?await ensureBackend()||backend():backend(),r=await request('studio/open',{id:tool.id,backend:b,language:getLanguage()});
   watching=false;clearInterval(timer);
   if(r.workflow){await loadWorkflow(r.workflow,tool.name);notify(tool.name+' JSON letöltve. A ComfyUI gombbal megnyithatod a szerkesztőt, és behúzhatod a fájlt.');}
   else if(tab){tab.opener=null;tab.location.href=r.url+hubChoice(tool.id);}else notify('Megnyitás: '+r.url);
   if(r.localAI){toolStatus.textContent=r.localAI.message;notify(r.localAI.message);}else toolStatus.textContent=tool.name+' megnyitva.';
  }catch(e){toolStatus.textContent=e.message;tab?.close();throw e;}finally{watching=false;clearInterval(timer);}
 }

 const search=dialog('Mit keresel?'),searchInput=el('input'),matches=el('div',null,'commandMatches');search.id='studioSearch';searchInput.id='studioSearchInput';searchInput.placeholder='ComfyUI, LoRA, seed, felbontás, műhely…';searchInput.setAttribute('aria-label','Funkció keresése');search.append(searchInput,matches);let commands=[];
 const categories={all:'Mind',fav:'★ Kedvencek',image:'Kép',video:'Videó',audio:'Hang',upscale:'Felskálázás',planning:'Tervezés'};
 const toolCategories={
  'hub-cinedirector':['planning'],'prophetero-scene-planner':['planning'],'scene-dna':['planning'],
  'prophetero-take-mixer':['audio'],'audio-fix':['audio'],'video-studio':['audio'],
  'hub-finishing':['audio','upscale'],'prophetero-video-studio':['upscale'],upscale:['upscale']
 };
 const categoryBar=el('div',null,'commandCategories');
 categoryBar.setAttribute('role','group');categoryBar.setAttribute('aria-label','Keresési kategóriák');
 let activeCategory='all';
 const categoryButtons=Object.entries(categories).map(([id,label])=>{
  const button=el('button',label);button.type='button';button.dataset.category=id;
  button.onclick=()=>{activeCategory=id;renderMatches();};categoryBar.append(button);return button;
 });
 searchInput.after(categoryBar);
 /* 2026-12-01: Kedvencek – ★ a kereső minden eleménél (eszköz és gyors művelet), fejléc-gyorssáv, „Gyakran használt” */
 const favorites=createFavoriteStore({request});
 categoryButtons.find(b=>b.dataset.category==='fav')?.after(latestBadge('favorites'));
 const barToggle=el('input'),barToggleLabel=el('label',null,'check favoriteBarToggle');barToggle.type='checkbox';barToggleLabel.append(barToggle,el('span','Kedvencek a fejlécben (az első 5)'));categoryBar.after(barToggleLabel);
 barToggle.onchange=()=>favorites.setBar(barToggle.checked);
 favorites.onChange(state=>{barToggle.checked=state.bar;if(search.open)renderMatches();renderToolFavorites();});
 function command(label,words,action,categories=[],id='cmd:'+label){return {id,label,words,action,categories};}
 const runCommand=c=>{favorites.use(c.id);return c.action();};
 const resolveFavorite=id=>{const c=commands.find(x=>x.id===id);return c?{label:c.label,run:safe(async()=>runCommand(c))}:null;};
 function commandRow(c){const row=el('div',null,'commandRow'),b=el('button',c.label);b.onclick=safe(async()=>{search.close();await runCommand(c);});row.append(b,starButton(favorites,c.id));return row;}
 function renderToolFavorites(){
  const list=$('toolList');if(!list)return;list.querySelector('.toolFavorites')?.remove();
  const ids=favorites.state.items.filter(id=>id.startsWith('tool:'));if(!ids.length)return;
  const section=el('section',null,'workshopGroup toolFavorites');section.append(el('h3','★ Kedvencek'));
  for(const id of ids){const original=list.querySelector('[data-tool-id="'+CSS.escape(id.slice(5))+'"]');if(!original)continue;const b=el('button',original.textContent);b.type='button';b.onclick=()=>original.click();section.append(b);}
  if(section.children.length>1)list.prepend(section);
 }
 const normalizeSearch=text=>text.toLocaleLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
 const focus=id=>()=>{const e=$(id);if(e){const pane=e.closest('.dockPane');if(pane)selectTab(pane.id.replace('pane-',''));const details=e.closest('details');if(details)details.open=true;e.scrollIntoView({block:'center'});e.focus();}};
 function renderMatches(){
  for(const button of categoryButtons)button.setAttribute('aria-pressed',String(button.dataset.category===activeCategory));
  matches.replaceChildren();
  const terms=normalizeSearch(searchInput.value).trim().split(/\s+/).filter(Boolean);
  const list=commands.filter(c=>{
   if(activeCategory==='fav'&&!favorites.has(c.id))return false;
   if(activeCategory!=='all'&&activeCategory!=='fav'&&!c.categories.includes(activeCategory))return false;
   const labels=c.categories.map(id=>categories[id]).join(' ');
   const index=normalizeSearch([c.label,c.words,translateText(c.label),translateText(c.words),labels,...c.categories.map(id=>translateText(categories[id]))].join(' '));
   return terms.every(term=>index.includes(term));
  });
  const order=id=>favorites.state.items.indexOf(id);
  if(activeCategory==='fav'){
   list.sort((a,b)=>order(a.id)-order(b.id));
   if(!list.length){matches.textContent='Még nincs kedvenced. A ☆ jellel jelölheted meg az eszközöket és funkciókat.';return;}
  }
  if(!terms.length&&activeCategory==='all'){
   /* üres keresésnél: előbb a kedvencek, ha még nincs, a gyakran használtak, utána minden más */
   const favs=list.filter(c=>favorites.has(c.id)).sort((a,b)=>order(a.id)-order(b.id));
   const frequent=favs.length?[]:favorites.frequent(3).map(id=>list.find(c=>c.id===id)).filter(Boolean);
   const rest=list.filter(c=>!favs.includes(c)&&!frequent.includes(c));
   for(const [title,group] of [['★ Kedvencek',favs],['Gyakran használt',frequent],['Minden funkció',rest]]){if(!group.length)continue;if(favs.length||frequent.length)matches.append(el('h3',title,'commandGroup'));for(const c of group)matches.append(commandRow(c));}
   return;
  }
  for(const c of list)matches.append(commandRow(c));
  if(!list.length)matches.textContent='Nincs ilyen funkció. Próbálj rövidebb kifejezést.';
 }
 searchInput.oninput=renderMatches;searchInput.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();matches.querySelector('button')?.click();}if(e.key==='ArrowDown'){e.preventDefault();matches.querySelector('button')?.focus();}};
 function openSearch(){activeCategory='all';searchInput.value='';renderMatches();search.showModal();searchInput.focus();}
 const nav=document.querySelector('header nav'),findButton=el('button','⌕ Keresés'),comfyButton=el('button','ComfyUI ↗'),serverButton=el('button','Szerver');findButton.id='studioSearchButton';comfyButton.id='studioComfyButton';serverButton.id='studioServerButton';findButton.title='Funkciókereső · Ctrl+K';findButton.onclick=openSearch;comfyButton.onclick=safe(openComfy);serverButton.onclick=safe(async()=>{server.showModal();await refresh();});nav.prepend(findButton,comfyButton,serverButton);
 const favoriteBar=createFavoriteBar({store:favorites,nav,resolve:resolveFavorite});
 const shortcut=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!search.open)openSearch();}};document.addEventListener('keydown',shortcut);
 const inventory=el('details',null,'studioInventory'),inventoryHead=el('div',null,'sectionTitle'),checkInventory=el('button','Helyi készlet és motor összevetése'),inventoryRows=el('div'),inventoryNote=el('p');inventory.id='studioInventory';inventory.append(el('summary','Helyi készlet és motor · darabszámok, hiányzó tételek'));inventoryHead.append(el('h3','Mi található a gépen?'),checkInventory);inventory.append(inventoryHead,inventoryNote,inventoryRows);if($('libraryInventoryDialog')){$('libraryInventoryDialog').append(inventory);inventory.open=true;}else $('library').prepend(inventory);
 checkInventory.onclick=safe(async()=>{checkInventory.disabled=true;try{inventoryNote.textContent='A beállított könyvtárak összevetése…';const d=await request('studio/inventory?'+new URLSearchParams({backend:backend()}));inventoryRows.replaceChildren();inventoryNote.textContent=d.scope+' · '+d.roots+' aktív könyvtár · '+(d.backendAvailable?'A motor válaszol.':'A motor nem érhető el; a helyi darabszámok ettől még látszanak.');const table=el('table'),head=el('tr');for(const label of ['Típus','Helyben','ComfyUI listája','Helyben megvan, listából hiányzik'])head.append(el('th',label));table.append(head);for(const row of d.rows.filter(r=>r.local||r.backend)){const tr=el('tr');for(const v of [row.label,row.local,row.backend??'—',row.listed===null?'Nem ellenőrizhető':row.missing.length])tr.append(el('td',String(v)));table.append(tr);if(row.missing.length){const detail=el('details'),summary=el('summary',row.label+' · '+row.missing.length+' hiányzó tétel');detail.append(summary);for(const i of row.missing){const p=el('p',i.name+' · '+i.path),open=el('button','Fájl helye');open.onclick=safe(()=>request('library/open',{id:i.id}));p.append(open);detail.append(p);}inventoryRows.append(detail);}}inventoryRows.prepend(table);}finally{checkInventory.disabled=false;}});
 const firstCreation=el('div',null,'guidedCreation');
 const paths=[
  ['image','🧭 Első képem lépésenként'],
  ['video','🧭 Első videóm képből lépésenként']
 ];
 for(const [mode,entry] of paths){
  /* 2026-12-01: egy szótár – a felirat a közös szótárból („studio.guide.<mód>::…”) */const label=()=>contextText('studio.guide.'+mode,entry);
  firstCreation.append(guideButton(label(),()=>creationGuide(mode,getState),{
   entry:label,
   reveal:field=>{
    if(field.id==='chooseImage')selectTab('reference');
    if(field.id==='monitor'&&matchMedia('(max-width: 760px)').matches)document.body.classList.add('mobilePreview');
   }
  }));
 }
 $('workspace').querySelector('.controls .sectionTitle').after(firstCreation);
 const helper=createAssistantUI({$,request,getState,getPromptModel,capture,setPrompt,notify}),assistant=helper.workshop;
 const saved=el('details'),savedList=el('select'),savePrompt=el('button','Jelenlegi prompt mentése'),usePrompt=el('button','Mentett prompt alkalmazása');saved.append(el('summary','Saját promptkönyvtár'),savedList,savePrompt,usePrompt);assistant.append(saved);let promptLibrary=[];try{promptLibrary=JSON.parse(localStorage.getItem('creatorHub.promptLibrary')||'[]');}catch{}const drawPrompts=()=>savedList.replaceChildren(...promptLibrary.map((p,i)=>new Option(p.slice(0,90),String(i))));drawPrompts();savePrompt.onclick=()=>{capture();const s=getState(),p=s[s.mode].prompt;if(p&&!promptLibrary.includes(p)){promptLibrary.unshift(p);promptLibrary=promptLibrary.slice(0,200);localStorage.setItem('creatorHub.promptLibrary',JSON.stringify(promptLibrary));drawPrompts();}};usePrompt.onclick=()=>{const p=promptLibrary[Number(savedList.value)];if(p)setPrompt(p);};
 async function init(){tools=[{id:'hub-cinedirector',name:'CineDirector · H3 és LTX',group:'video'},...(await request('studio/tools')).items];if(openFinish)tools.unshift({id:'hub-finishing',name:'Videójavító · hang, FPS, méret, változatok',group:'video'});const list=$('toolList');list.replaceChildren();for(const [group,title]of [['image','Képműhely'],['video','Videóműhely']]){const section=el('section',null,'workshopGroup');section.append(el('h3',title));for(const tool of tools.filter(t=>t.group===group)){const b=el('button',tool.name+(tool.file?' · JSON ↓':tool.id==='hub-cinedirector'?'':' ↗'));b.dataset.toolId=tool.id;b.onclick=safe(async()=>{b.disabled=true;const label=b.textContent;b.textContent='Megnyitás…';try{await openTool(tool,text=>{b.textContent=text;});}finally{b.disabled=false;b.textContent=label;}});const card=el('div',null,'workshopTool');
 const steps=workshopGuide(tool.id);
 card.append(b,starButton(favorites,'tool:'+tool.id));
 if((tool.route&&!tool.service)||tool.folder==='prophetero'){
  const check=el('button','Összetevők ellenőrzése');check.type='button';
  const output=el('small');output.setAttribute('role','status');
  check.onclick=safe(async()=>{
   check.disabled=true;output.textContent='Ellenőrzés…';
   try{
    const state=await request('studio/readiness',{id:tool.id,backend:backend()});
    output.textContent=state.ready?'A szükséges bővítmények elérhetők.': ['Hiányzó összetevők',...state.missing].join(' · ');
   }catch(e){output.textContent=e.message;}
   finally{check.disabled=false;}
  });
  card.append(check,output);
 }
 if(steps)card.append(guideButton(tool.name,steps,{launch:()=>b.click()}));
 section.append(card);}list.append(section);}for(const t of getState().tools||[])if(!tools.some(d=>d.name===t.name)){try{const u=new URL(t.url);if(!['http:','https:'].includes(u.protocol))continue;const a=el('a',t.name+' ↗');a.href=u.href;a.target='_blank';a.rel='noopener';list.append(a);}catch{}}
  const findNewCreation=()=>{
   const button=$('newCreation');
   if(!button.getClientRects().length)$('backToCreation')?.click();
   focus('newCreation')();
  };
  commands=[command('Új alkotás','új kép új videó kiürítés tiszta lap új projekt',findNewCreation),command('Frissítések · Hub, ComfyUI és node-csomagok','frissítés update updates verzió version github node csomag',()=>document.getElementById('softwareUpdates')?.click()),...(openMotion?[command('Jelenet és kameramozgás','kamera zoom dolly mozgás kompozíció fókusz sebesség jelenet',openMotion,['video','planning'])]:[]),command('Modellfájlok kijelölése és törlése','fájl takarítás törlés',()=>{selectTab('assets');if(!$('library').classList.contains('assetSelecting'))$('assetDeleteBar').querySelector('button').click();$('assetDeleteBar').scrollIntoView({block:'center'});}),command('Hub-lomtár és modell visszaállítása','lomtár visszaállítás törlés',()=>{selectTab('assets');[...$('assetDeleteBar').querySelectorAll('button')].find(b=>sourceText(b)==='Hub-lomtár').click();}),command('ComfyUI indítása / megnyitása','szerkesztő motor config',openComfy),command('Szerverinformáció és napló','hiba log vram ram',async()=>{server.showModal();await refresh();}),...Object.entries({models:'Modellek',loras:'LoRA-k',history:'Előzmények',control:'ControlNet / Vezérlők',pose:'Póz / Stúdió',reference:'Kezdőkép',engine:'Motorbeállítások',tools:'Műhely'}).map(([id,label])=>command(label,label,()=>selectTab(id))),...['prompt','negative','width','height','seed','steps','cfg','sampler','scheduler','count','duration'].map(id=>command(({prompt:'Pozitív prompt',negative:'Negatív prompt',width:'Szélesség / felbontás',height:'Magasság / felbontás',seed:'Seed / kezdőszám',steps:'Lépésszám',cfg:'CFG',sampler:'Mintavételezés / sampler',scheduler:'Ütemező / scheduler',count:'Képek / videók darabszáma',duration:'Videóhossz'})[id],id,focus(id))),...tools.map(t=>command(t.name,'műhely '+t.group,()=>openTool(t),[t.group,...(toolCategories[t.id]||[])],'tool:'+t.id)),command('Helyi készletellenőrzés','darabszám checkpoint lora hiányzó',()=>{selectTab('assets');inventory.open=true;if($('libraryInventoryDialog')&&!$('libraryInventoryDialog').open)$('libraryInventoryDialog').showModal();inventory.scrollIntoView({block:'start'});checkInventory.focus();}),command('Promptműhely és DeepSeek','fordítás asszisztens promptkönyvtár',()=>helper.open())];
  /* kedvencek betöltése, miután az eszközök és parancsok listája kész */
  void favorites.load().then(()=>{favoriteBar.render();renderToolFavorites();});
 }
 return {init,showError,openSearch,openPrompt:helper.openPrompt,destroy(){dead=true;firstCreation.remove();helper.destroy();document.removeEventListener('keydown',shortcut);for(const d of [search,server,errors])d.remove();}};
}
