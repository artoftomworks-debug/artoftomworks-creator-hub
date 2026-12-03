import {guideButton,guides} from './guided-help-ui.mjs';
import {getLanguage,translateText} from './i18n-ui.mjs';
import {latestBadge,markLatest} from './new-feature-ui.mjs';
// 2026-12-01: a magyarázat (mit javított / honnan vette) a felület nyelvén jön.
const noteLanguage=()=>{try{return new Intl.DisplayNames(['en'],{type:'language'}).of(getLanguage().toLowerCase())||'English';}catch{return 'English';}};
const NOTE_TASKS=['review','i2v'];
const INPUT_LABELS={refine:['A finomítandó prompt',''],translate:['A fordítandó szöveg',''],scene:['Az ötleted · írd le pár mondatban, bármilyen nyelven','Például: esti utca esőben, egy idős zenész hegedül egy kapualjban, meleg fények.'],describe:['Kiegészítés a képhez (opcionális)',''],i2v:['Az elképzelésem · mi történjen a videóban?','Például: a lány lassan felém fordul és elmosolyodik, a haja meglebben a szélben.'],review:['Az átnézendő prompt','Illeszd be vagy vedd át az aktuális promptot.']};
const el=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
const running=j=>j&&['checking','running','releasing','downloading'].includes(j.state);
export function createAssistantUI({$,request,getState,getPromptModel,capture,setPrompt,notify}){
 let dead=false,job=null,download=null,polling=false,loading=false,context=null,lastRefresh=0,opened=false,stoppingId=null;
 const button=el('button','✦ MI-segítő');button.id='openAssistant';button.title='Prompt finomítása, fordítás, jelenetjavaslat';(document.querySelector('.setupToolbar')||$('automaticControls')).append(button);
 const workshop=el('details');workshop.className='studioAssistant';workshop.append(el('summary','Közös MI-segítő · DeepSeek és helyi modellek'));const workshopOpen=el('button','MI-segítő megnyitása');workshop.append(el('p','A kép- és videóprompt mellől is elérhető. A javaslatot külön alkalmazhatod.'),workshopOpen);$('tools').append(workshop);
 const dialog=el('dialog');dialog.className='studioDialog assistantDialog';dialog.id='assistantDialog';
 dialog.innerHTML='<div class="sectionTitle"><h2>MI-segítő</h2><button id="closeAssistant">Vissza az alkotáshoz</button></div><p class="muted">A javaslat elkészítése nem indít kép- vagy videógenerálást.</p><div class="assistantGrid"><label>Segítőmodell<select id="assistantModel"></select></label><button id="assistantModels">Lista frissítése</button><label>Feladat<select id="assistantTask"><option value="refine">Prompt finomítása</option><option value="review">Átnézés és javítás</option><option value="translate">Fordítás</option><option value="scene">Ötletből kép / videó</option><option value="describe">Képből prompt</option><option value="i2v">Képből videó</option></select></label><label>Cél<select id="assistantTarget"><option value="auto">A nyitott fül szerint</option><option value="image">Kép (t2i)</option><option value="video">Videó (t2v)</option></select></label><label>A javaslat nyelve<select id="assistantLanguage"><option value="English">Angol</option><option value="Hungarian">Magyar</option><option value="German">Deutsch</option><option value="French">Français</option><option value="Spanish">Español</option><option value="Italian">Italiano</option><option value="Portuguese">Português</option><option value="Polish">Polski</option></select></label></div><button id="assistantCurrent">Aktuális prompt átvétele</button><label><span id="assistantInputLabel">Ötlet vagy prompt</span><textarea id="assistantInput" rows="4" maxlength="24000"></textarea></label><label class="check"><input id="assistantImage" type="checkbox">Az aktuális kezdőképet is használja</label><p id="assistantImageNote" class="muted"></p><div class="inline"><button id="assistantRun" class="primary">Javaslat készítése</button><button id="assistantCancel" disabled>Megszakítás</button><span id="assistantContext"></span></div><p id="assistantStatus" role="status"></p><label>Javaslat<textarea id="assistantResult" readonly rows="6"></textarea></label><div class="inline"><button id="assistantUse" class="primary" disabled>Javaslat alkalmazása</button><button id="assistantCopy" disabled>Másolás</button></div><details><summary>Modell és teljesítmény</summary><label>Futtatás<select id="assistantExecution"><option value="auto">Automatikus · a szabad videómemória szerint</option><option value="gpu">Gyors · videókártya</option><option value="cpu">Kímélő · processzor, lassabb</option></select></label><p>A generálás elsőbbséget kap. A Hub a saját MI-kérése végén felszabadítja annak memóriáját. Hosszabb kérésekhez a kisebb segítő gyorsabb lehet.</p><button id="assistantInstall">DeepSeek hozzáadása · kb. 7 GB</button><a id="assistantCard" target="_blank" rel="noopener">A DeepSeek-változat adatlapja ↗</a><p id="assistantDownload" role="status"></p></details>';
 document.body.append(dialog);
 function setupLink(label,url){
  const link=el('a',label);
  link.href=url;link.target='_blank';link.rel='noopener';
  return link;
 }
 function ollamaLink(){
  return setupLink('Ollama letöltése Windowsra','https://ollama.com/download/windows');
 }
 const toolDownloads=el('p',null,'inline');
 toolDownloads.append(ollamaLink(),setupLink('ComfyUI telepítési útmutató','https://docs.comfy.org/installation/desktop/windows'));
 workshop.before(toolDownloads);
 const ollamaSetup=el('p',null,'muted');
 ollamaSetup.append(ollamaLink(),' ',el('span','Telepítés után indítsd el az Ollamát, majd az MI-segítőben kattints a Lista frissítése gombra.'));
 $('assistantModel').closest('.assistantGrid').before(guideButton('MI-segítő',guides.assistant),ollamaSetup);
 const provider=el('select');provider.append(new Option('Helyi · Ollama','ollama'),new Option('Felhő · OpenAI','openai'),new Option('Felhő · Claude','claude'),new Option('Felhő · Gemini','gemini'));
 const providerLabel=el('label','MI-szolgáltató');providerLabel.append(provider);
 const remoteFields=el('div',null,'assistantGrid');
 const defaultModels={openai:'gpt-4.1-mini',claude:'claude-haiku-4-5',gemini:'gemini-3.5-flash-lite'};
 const remoteModel=el('input');remoteModel.value=defaultModels.openai;remoteModel.maxLength=200;
 const apiKey=el('input');apiKey.type='password';apiKey.autocomplete='off';apiKey.maxLength=512;
 for(const [name,field] of [['Felhős modell',remoteModel],['API-kulcs',apiKey]]){const label=el('label',name);label.append(field);remoteFields.append(label);}
 const cloudNote=el('p','☁ Felhős kérésnél a szöveg a kiválasztott szolgáltatóhoz kerül; kép csak külön jóváhagyással. A kulcs a Hubnál marad: a munkamenet végéig, vagy ha kéred, Windows-titkosítással megjegyezve. Naplóba és exportba soha nem kerül.');
 const keyPages={openai:'https://platform.openai.com/api-keys',claude:'https://platform.claude.com/settings/keys',gemini:'https://aistudio.google.com/api-keys'};
 const keyLink=setupLink('Kulcs beszerzése',keyPages.openai);
 const connection=el('button','Kapcsolat ellenőrzése');connection.type='button';
 const connectionStatus=el('p');connectionStatus.setAttribute('role','status');
 const connectionTools=el('div',null,'inline');connectionTools.append(keyLink,connection);
 remoteFields.append(connectionTools,el('small','Az ellenőrzés egy rövid szöveges API-kérést küld, amelynek lehet díja.'),connectionStatus);
 /* 2026-12-02: adatvédelem – „Csak helyi MI” a stúdió egészére (a szerver kényszeríti ki), a kulcs a Hubnál (munkamenet / titkosítva), a választott szolgáltató és modell megjegyezve (a kulcs NEM) */
 const PROVIDER_KEY='creatorHub.assistantProvider',REMOTE_MODEL_KEY='creatorHub.assistantRemoteModel';
 const store=(k,v)=>{try{v?localStorage.setItem(k,v):localStorage.removeItem(k);}catch{}};
 const localOnly=el('input');localOnly.type='checkbox';const localOnlyLabel=el('label');localOnlyLabel.className='check';localOnlyLabel.append(localOnly,el('span','🔒 Csak helyi MI – felhős MI tiltva a stúdió egészére (bizalmas, NDA-s munkához)'));
 const privacyBox=el('div');privacyBox.className='assistantPrivacy';privacyBox.append(markLatest(localOnlyLabel,'ai-local-only'));
 const rememberKey=el('input');rememberKey.type='checkbox';const rememberLabel=el('label');rememberLabel.className='check';rememberLabel.append(rememberKey,el('span','Kulcs megjegyzése ezen a gépen (Windows-titkosítással)'));
 const useKey=el('button','Kulcs használata');useKey.type='button';const forgetKey=el('button','Kulcs törlése');forgetKey.type='button';const keyState=el('small');keyState.setAttribute('role','status');
 const keyTools=el('div');keyTools.className='inline';keyTools.append(useKey,forgetKey,rememberLabel);remoteFields.append(keyTools,keyState);
 let privacy={localOnly:false,keys:{},canRemember:false};
 const keyText=()=>{const k=privacy.keys?.[provider.value];keyState.textContent=k?.remembered?'🔑 Kulcs megjegyezve (titkosítva ezen a gépen).':k?.configured?'🔑 Kulcs megadva erre a munkamenetre.':'Nincs kulcs megadva ehhez a szolgáltatóhoz.';forgetKey.hidden=!k?.configured&&!k?.remembered;rememberLabel.hidden=!privacy.canRemember;};
 async function loadPrivacy(){try{privacy=await request('privacy');}catch{}localOnly.checked=!!privacy.localOnly;for(const o of provider.options)o.disabled=privacy.localOnly&&o.value!=='ollama';if(privacy.localOnly&&isCloud()){provider.value='ollama';store(PROVIDER_KEY,'ollama');}keyText();render();}
 localOnly.onchange=async()=>{try{privacy={...privacy,...await request('privacy-save',{localOnly:localOnly.checked})};}catch(e){connectionStatus.textContent=e.message;localOnly.checked=!localOnly.checked;}await loadPrivacy();};
 const sendKey=async token=>{privacy={...privacy,...await request('ai-credentials',{provider:provider.value,token,remember:rememberKey.checked&&!!token})};apiKey.value='';keyText();};
 useKey.onclick=async()=>{if(!apiKey.value.trim())return;try{await sendKey(apiKey.value.trim());}catch(e){keyState.textContent=e.message;}};
 forgetKey.onclick=async()=>{try{await sendKey('');}catch(e){keyState.textContent=e.message;}};
 let testing=false;
 const toolbar=$('assistantModel').closest('.assistantGrid');toolbar.before(privacyBox,providerLabel,remoteFields,cloudNote);
 try{const saved=localStorage.getItem(PROVIDER_KEY);if(saved&&[...provider.options].some(o=>o.value===saved)){provider.value=saved;remoteModel.value=localStorage.getItem(REMOTE_MODEL_KEY)||defaultModels[saved]||'';}}catch{}
 void loadPrivacy();
 const localModelLabel=$('assistantModel').closest('label'),localDetails=$('assistantExecution').closest('details');
 const isCloud=()=>Object.hasOwn(defaultModels,provider.value);
 const promptHelper=$('promptHelper');
 const directionsLabel=el('label','Min változtasson? (opcionális)');
 const directions=el('textarea');
 directions.rows=2;
 directions.maxLength=2000;
 directions.placeholder='Például: legyen lágyabb a fény és tágabb a képkivágás.';
 directionsLabel.append(directions);
 $('assistantInput').closest('label').after(directionsLabel);
 const startPreview=el('img');
 startPreview.alt='Aktuális kezdőkép';
 startPreview.hidden=true;
 startPreview.style.cssText='display:block;max-width:160px;max-height:100px;object-fit:contain;margin-block:.5rem';
 $('assistantImageNote').before(startPreview);
 const resultContextNote=el('p');
 resultContextNote.className='muted';
 resultContextNote.setAttribute('role','status');
 $('assistantResult').closest('label').after(resultContextNote);
 const notesBox=el('div');notesBox.className='assistantNotes';notesBox.hidden=true;
 const notesTitle=el('strong'),notesText=el('p');notesText.dataset.i18nIgnore='true';notesText.style.whiteSpace='pre-wrap';notesText.style.marginTop='.25rem';
 notesBox.append(notesTitle,notesText);resultContextNote.after(notesBox);
 $('assistantTask').before(latestBadge('assistant-review-idea'));
 let promptShortcut=false,externalPrompt=null;
 function startImage(state,mode=state.mode){
  if(externalPrompt?.readImage)return externalPrompt.readImage()||'';
  const c=state[mode];
  return c.useImage===false?'':c.image||'';
 }
 const canApply=()=>!!context&&context.externalPrompt===externalPrompt&&
  (!externalPrompt||externalPrompt.available());
 if(promptHelper){
  promptHelper.hidden=false;
  promptHelper.onclick=()=>{
   void open({promptShortcut:true}).catch(error=>notify(error.message,true));
  };
 }
 // 2026-12-01: egy kattintásos átnézés a prompt mező mellől (kép és videó).
 const reviewButton=el('button','🔍 Átnézés');reviewButton.type='button';reviewButton.id='promptReview';
 reviewButton.title='A prompt átnézése és javítása: ellentmondások, ismétlések, a modellnek nem való forma';
 reviewButton.setAttribute('aria-haspopup','dialog');
 const reviewGroup=promptHelper?markLatest(reviewButton,'prompt-review'):null;
 if(reviewGroup){
  // A két promptgomb együtt marad a címsor jobb oldalán.
  const tools=el('span');tools.className='promptHeadingTools';tools.style.cssText='display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap';
  promptHelper.before(tools);tools.append(promptHelper,reviewGroup);
  reviewButton.onclick=()=>void (async()=>{
   await open({promptShortcut:true,task:'review'});
   if($('assistantTask').value==='review'&&$('assistantInput').value.trim()&&!$('assistantRun').disabled)$('assistantRun').click();
  })().catch(error=>notify(error.message,true));
 }
 const cameraLabel=el('label','Kameramozgás');
 const camera=el('select');
 camera.add(new Option('A segítő javasolja','auto'));
 camera.add(new Option('Követő kamera','follow'));
 camera.add(new Option('Álló kamera','static'));
 cameraLabel.append(camera);cameraLabel.hidden=true;
 $('assistantInput').closest('label').after(cameraLabel);
 const stopTop=el('button','MI leállítása');stopTop.id='assistantStopTop';stopTop.type='button';stopTop.className='assistantStop';stopTop.disabled=true;dialog.querySelector('.sectionTitle').insertBefore(stopTop,$('closeAssistant'));
 $('assistantCancel').textContent='MI leállítása';$('assistantCancel').classList.add('assistantStop');
 const taskNames={review:'Átnézés és javítás',refine:'Prompt finomítása',translate:'Fordítás',scene:'Ötletből kép / videó',describe:'Képből prompt',i2v:'Képből videó'};
 const starting=new Set();
 function render(){
  const busy=loading||running(job)||testing;
  connection.disabled=busy||!remoteModel.value.trim();
  const remote=isCloud();provider.disabled=remoteModel.disabled=apiKey.disabled=busy;
  remoteFields.hidden=cloudNote.hidden=!remote;localModelLabel.hidden=$('assistantModels').hidden=localDetails.hidden=ollamaSetup.hidden=remote;
  camera.disabled=busy;
  directions.disabled=busy;
  directionsLabel.hidden=!promptShortcut||$('assistantTask').value!=='refine';
  cameraLabel.hidden=$('assistantTask').value!=='i2v'||
    cameraLabel.dataset.shortcut!=='true';for(const id of ['assistantModel','assistantModels','assistantTask','assistantInput','assistantLanguage','assistantExecution','assistantCurrent'])$(id).disabled=busy;
  $('assistantRun').disabled=busy||!(remote?remoteModel.value.trim():$('assistantModel').value);const stopping=job&&(job.state==='releasing'||stoppingId===job.id);$('assistantCancel').disabled=stopTop.disabled=!running(job)||stopping;$('assistantCancel').textContent=stopTop.textContent=running(job)&&stopping?'Leállítás folyamatban…':'MI leállítása';$('assistantCopy').disabled=!$('assistantResult').value;
  const completed=job?.state==='complete'&&!!$('assistantResult').value.trim();
  $('assistantUse').disabled=!completed||!canApply();
  const state=getState();
  resultContextNote.textContent=!completed||!context?'':!canApply()
    ?'A javaslat másik promptmezőhöz készült. Innen kimásolhatod.'
    :context.image&&context.image!==startImage(state,context.imageMode)?'A javaslat az előző kezdőképhez készült.':'';
  resultContextNote.hidden=!resultContextNote.textContent;

  const task=$('assistantTask').value,[inputLabel,inputHint]=INPUT_LABELS[task]||['Ötlet vagy prompt',''];
  // Csak feladatváltáskor írjuk át, hogy a fordító ne kapjon folyamatos módosítást.
  if($('assistantInputLabel').dataset.task!==task){$('assistantInputLabel').dataset.task=task;$('assistantInputLabel').textContent=inputLabel;if(inputHint)$('assistantInput').placeholder=inputHint;else $('assistantInput').removeAttribute('placeholder');}
  const notesKind=job?.task==='review'?'review':'i2v';if(notesTitle.dataset.kind!==notesKind){notesTitle.dataset.kind=notesKind;notesTitle.textContent=notesKind==='review'?'Mit javított és miért:':'Honnan vette a segítő:';}
  notesBox.hidden=!(NOTE_TASKS.includes(job?.task)&&notesText.textContent.trim());
  const tgt=$('assistantTask').value==='i2v'?'video':$('assistantTarget').value==='auto'?state.mode:$('assistantTarget').value;$('assistantContext').textContent=(running(job)?job.mode:tgt)==='video'?'Videóprompt':'Képprompt';$('assistantTarget').disabled=busy||!!externalPrompt||$('assistantTask').value==='i2v';const image=startImage(state),imageInput=$('assistantImage');
  imageInput.disabled=busy||!image;
  if(!image)imageInput.checked=false;
  const usingImage=!!image&&imageInput.checked;
  startPreview.hidden=!usingImage;
  if(usingImage&&startPreview.getAttribute('src')!==image)startPreview.src=image;
  if(!usingImage)startPreview.removeAttribute('src');
  if(['i2v','describe'].includes($('assistantTask').value)&&!usingImage)$('assistantRun').disabled=true;
  $('assistantImageNote').textContent=image?'A képes működéshez képfogadásra alkalmas segítőmodell szükséges. A DeepSeek képes útját is ellenőrzi a kiválasztott futtatón.':'Képelemzéshez tölts be egy kezdőképet, és kapcsold be a használatát az alkotási felületen.';
 }
 function showJob(j){if(!j)return;if(stoppingId===j.id&&['checking','running'].includes(j.state))return;const wasComplete=job?.id===j.id&&job.state==='complete';job=j;const info=j.execution==='gpu'?' · GPU':j.execution==='cpu'?' · CPU':'';const T=translateText;/* 2026-12-01: darabonként fordítva – az összerakott sor egészben nincs a szótárban */$('assistantStatus').textContent=(taskNames[j.task]?T(taskNames[j.task])+' · ':'')+T(j.error||j.message||'Ellenőrzés…')+info+' · '+Math.round(j.elapsed||0)+' '+T('mp')+(j.stats?.tokensPerSecond?' · '+j.stats.tokensPerSecond+' token/'+T('mp'):'');$('assistantStatus').classList.toggle('error',['failed','cancelled'].includes(j.state));if(!wasComplete||j.state!=='complete')$('assistantResult').value=j.text||'';notesText.textContent=j.notes||'';$('assistantResult').readOnly=j.state!=='complete';render();}
 function clearUnfinishedSuggestion(){
  if(job?.state==='complete')return;
  job=context=null;
  $('assistantResult').value='';
  notesText.textContent='';
  $('assistantResult').readOnly=true;
 }
 async function refresh(){
  loading=true;render();$('assistantStatus').textContent='Helyi MI ellenőrzése…';
  try{const d=await request('studio/assistant',{action:'models'}),old=$('assistantModel').value;let preference;try{preference=localStorage.getItem('creatorHub.assistantModel');}catch{}
   $('assistantModel').replaceChildren(...d.details.map(m=>new Option((m.deepseek?'DeepSeek / Qwen3.5 · 9B Q4':m.name)+(m.size?' · '+(m.size/1e9).toFixed(1)+' GB':''),m.name)));
   const preferred=[old,preference,d.details.find(m=>m.name==='promptstudio-vision:4b')?.name,d.models[0]].find(v=>v&&d.models.includes(v));if(preferred)$('assistantModel').value=preferred;
   $('assistantInstall').disabled=!!d.candidate.installed||running(download);$('assistantInstall').textContent=d.candidate.installed?'✓ DeepSeek telepítve':'DeepSeek hozzáadása · kb. 7 GB';$('assistantCard').href=d.candidate.url;
   $('assistantStatus').textContent=d.models.length?'Válassz segítőt és feladatot. A DeepSeek választható próbamodell.':'Az Ollama fut, de nincs telepített helyi modell.';lastRefresh=Date.now();
  }catch(e){$('assistantStatus').textContent=e.message;$('assistantStatus').classList.add('error');}finally{loading=false;render();}
 }
 async function open(options={}){
  if(options.externalPrompt&&externalPrompt!==options.externalPrompt&&(loading||running(job))){
   throw Error('A helyi segítő még dolgozik vagy a generálásnak adja át a memóriát.');
  }
  capture();
  const state=getState();
  if(!loading&&!running(job)){
   if(externalPrompt&&externalPrompt!==options.externalPrompt){
    clearUnfinishedSuggestion();
   }
   externalPrompt=options.externalPrompt||null;
   for(const option of $('assistantTask').options)option.hidden=!!externalPrompt&&!['refine','review','scene'].includes(option.value)&&!(externalPrompt.mode==='video'&&option.value==='i2v');
   promptShortcut=!!options.promptShortcut;
   if(promptShortcut){
    const text=(externalPrompt?externalPrompt.read():state[state.mode].prompt)||'';
    clearUnfinishedSuggestion();
    opened=true;
    const imageToVideo=(externalPrompt?.mode||state.mode)==='video'&&!!startImage(state);
    cameraLabel.dataset.shortcut=String(imageToVideo);
    if(imageToVideo)camera.value='auto';
    $('assistantInput').value=text;
    $('assistantTask').value=options.task||(imageToVideo?'i2v':text.trim()?'refine':'scene');
    if(options.task==='review')cameraLabel.dataset.shortcut='false';
    $('assistantTarget').value=externalPrompt?.mode||state.mode;
    $('assistantLanguage').value='English';
    $('assistantImage').checked=imageToVideo&&!isCloud()&&options.task!=='review';
    $('assistantUse').textContent='Beillesztés';
    $('assistantStatus').textContent='';
    $('assistantStatus').classList.remove('error');
    directions.value='';
   }else{
    $('assistantUse').textContent='Javaslat alkalmazása';
   }
  }
  if(!opened){$('assistantInput').value=state[state.mode].prompt||'';$('assistantImage').checked=false;opened=true;}if(!dialog.open)dialog.showModal();render();if(!isCloud()&&Date.now()-lastRefresh>15000)await refresh();try{const shared=await request('studio/assistant/state');if(job?.state!=='complete'&&!running(job)&&running(shared.current)){job=shared.current;context=null;}if(running(shared.download))download=shared.download;}catch{}if(job)showJob(job);}
 button.onclick=workshopOpen.onclick=()=>void open();$('closeAssistant').onclick=()=>dialog.close();dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
 $('assistantCurrent').onclick=()=>{capture();const s=getState();$('assistantInput').value=(externalPrompt?externalPrompt.read():s[s.mode].prompt)||'';};
 provider.onchange=()=>{keyLink.href=keyPages[provider.value]||keyPages.openai;connectionStatus.textContent='';apiKey.value='';remoteModel.value=defaultModels[provider.value]||'';store(PROVIDER_KEY,provider.value);store(REMOTE_MODEL_KEY,isCloud()?remoteModel.value:'');keyText(); $('assistantImage').checked=false;render();if(!isCloud()&&Date.now()-lastRefresh>15000)void refresh(); };remoteModel.oninput=apiKey.oninput=()=>{connectionStatus.textContent='';if(isCloud())store(REMOTE_MODEL_KEY,remoteModel.value.trim());render();};
 connection.onclick=async()=>{
  testing=true;render();connectionStatus.textContent='Kapcsolat ellenőrzése…';
  try{await request('studio/assistant',{action:'testConnection',provider:provider.value,model:remoteModel.value.trim(),apiKey:apiKey.value});connectionStatus.textContent='A kapcsolat működik.';}
  catch(e){connectionStatus.textContent=e.message;}
  finally{testing=false;render();}
 };
 $('assistantModels').onclick=()=>void refresh();$('assistantTask').onchange=()=>{if(!isCloud()&&['describe','i2v'].includes($('assistantTask').value)&&!$('assistantImage').disabled)$('assistantImage').checked=true;if($('assistantTask').value==='i2v')$('assistantTarget').value='video';if($('assistantTask').value==='review')$('assistantImage').checked=false;render();};$('assistantTarget').onchange=$('assistantImage').onchange=render;addEventListener('creatorhub:assistant-open',e=>{
  const options=e.detail||{};
  const opening=open();
  if(!running(job)){
   cameraLabel.dataset.shortcut=String(!!options.useStartImage);
   if(options.useStartImage){
    camera.value='auto';
    clearUnfinishedSuggestion();
   }
   if(options.text!=null)$('assistantInput').value=options.text;
   if(options.task)$('assistantTask').value=options.task;
   if(options.target)$('assistantTarget').value=options.target;
   if(options.useStartImage&&!isCloud())$('assistantImage').checked=true;
   render();
  }
  void opening.catch(error=>notify(error.message,true));
 });$('assistantModel').onchange=()=>{try{localStorage.setItem('creatorHub.assistantModel',$('assistantModel').value);}catch{}render();};
 function assistantInputText(task,target){
  const text=$('assistantInput').value;
  if(promptShortcut&&['scene','refine'].includes(task)&&text.trim()){
   const direction=task==='refine'?directions.value.trim():'';
   const selectedModel=(externalPrompt?externalPrompt.model:getPromptModel?.(target))||{};
   const modelContext=[selectedModel.name?.split(/[\\/]/).at(-1)?.slice(0,200),selectedModel.family?.slice(0,50)].filter(Boolean).join(' · ');
   const heading=task==='refine'?'Existing prompt:':'User idea:';
   const guidance=[
    externalPrompt&&!externalPrompt.model&&'Write a model-agnostic prompt using natural language. Avoid model-specific syntax and trigger tokens.',
    modelContext&&'Target generation model (use only as formatting context, never as prompt content): '+modelContext,
    direction&&'Apply this requested change, keeping all other details: '+direction,
    heading
   ].filter(Boolean).join('\n\n')+'\n';
   return guidance+text.slice(0,24000-guidance.length);
  }
  if(task==='review'&&text.trim()){
   const selectedModel=(externalPrompt?externalPrompt.model:getPromptModel?.(target))||{};
   const modelContext=[selectedModel.name?.split(/[\\/]/).at(-1)?.slice(0,200),selectedModel.family?.slice(0,50)].filter(Boolean).join(' · ');
   const guidance=[modelContext?'Target generation model (use only as formatting context, never as prompt content): '+modelContext:'Target generation model: unknown. Judge the syntax by the prompt itself.','Prompt to review:'].join('\n\n')+'\n';
   return guidance+text.slice(0,24000-guidance.length);
  }
  if(task!=='i2v'||cameraLabel.hidden||camera.value==='auto')return text;
  const direction=camera.value==='follow'?'The camera smoothly follows the main subject.':'Keep the camera completely static.';
  return [direction,text].filter(Boolean).join('\n\n').slice(0,24000);
 }
 $('assistantRun').onclick=async()=>{if(loading||running(job))return;if(promptShortcut&&!$('assistantInput').value.trim()&&!$('assistantImage').checked||$('assistantTask').value==='review'&&!$('assistantInput').value.trim()){$('assistantStatus').textContent=$('assistantTask').value==='review'?'Írj be vagy vegyél át egy promptot az átnézéshez.':'Írj be egy ötletet vagy promptot.';$('assistantInput').focus();return;}capture();const state=getState(),task=$('assistantTask').value,target=task==='i2v'?'video':$('assistantTarget').value==='auto'?state.mode:$('assistantTarget').value,tc=state[target]||state[state.mode],id=crypto.randomUUID().replaceAll('-',''),input={action:'start',id,task:$('assistantTask').value,model:isCloud()?remoteModel.value.trim():$('assistantModel').value,...(isCloud()?{provider:provider.value,apiKey:apiKey.value,sendImage:$('assistantImage').checked}:{}),text:assistantInputText(task,target),mode:target,language:$('assistantLanguage').value,notesLanguage:noteLanguage(),execution:$('assistantExecution').value,...($('assistantImage').checked&&task!=='review'?{image:startImage(state)}:{})};context={mode:target,prompt:externalPrompt?externalPrompt.read():tc.prompt,externalPrompt,image:input.image||'',imageMode:state.mode};stoppingId=null;showJob({id,state:'checking',task:input.task,mode:target,execution:input.execution,text:'',message:'A kérés ellenőrzése…',elapsed:0});starting.add(id);try{const r=await request('studio/assistant',input);if(job?.id===id&&job.state!=='cancelled')showJob(r);}catch(e){if(job?.id===id&&stoppingId!==id)showJob({...job,state:'failed',error:e.message});}finally{starting.delete(id);render();}};
 async function stop(){if(!job||!running(job)||stoppingId===job.id)return;const id=job.id;stoppingId=id;context=null;showJob({...job,state:'releasing',message:'A MI-kérés megállítása és a memória felszabadítása…'});try{const r=await request('studio/assistant',{action:'cancel',id});if(job?.id===id)showJob(r);}catch(e){if(job?.id===id){stoppingId=null;job={...job,state:'checking'};$('assistantStatus').textContent='A leállítás nem igazolható: '+e.message;render();}}}
 $('assistantCancel').onclick=stopTop.onclick=()=>void stop();
 $('assistantUse').onclick=()=>{const suggestion=$('assistantResult').value.trim();if(job?.state!=='complete'||!suggestion||!canApply())return;capture();const s=getState();if(context.externalPrompt){
  const target=context.externalPrompt;
  if(target.read()!==context.prompt&&!confirm('A prompt időközben megváltozott. Lecseréled a javaslatra?'))return;
  target.apply(suggestion);
  dialog.close();
  return;
 }if(s.mode!==context.mode){/* 0.16 DEV: a javaslat céljához (Kép/Videó) váltunk */$(context.mode==='video'?'videoMode':'imageMode')?.click();}const s2=getState();if(s2[s2.mode].prompt!==context.prompt&&!confirm('A prompt időközben megváltozott. Lecseréled a javaslatra?'))return;setPrompt(suggestion);dialog.close();};
 $('assistantResult').oninput=render;
 $('assistantCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('assistantResult').value);$('assistantCopy').textContent='Kimásolva ✓';}catch{$('assistantResult').focus();$('assistantResult').select();}};
 $('assistantInstall').onclick=async()=>{if(!confirm('Letöltöd a kb. 7 GB-os DeepSeek / Qwen3.5 modellt? A helyi Ollama modellkönyvtárába kerül. Internet és elegendő szabad lemezhely szükséges.'))return;$('assistantInstall').disabled=true;try{download=await request('studio/assistant',{action:'install',confirmed:true});$('assistantInstall').disabled=true;$('assistantDownload').textContent=download.message||'Letöltés indul…';}catch(e){$('assistantDownload').textContent=e.message;$('assistantInstall').disabled=false;}};
 async function poll(){if(dead||polling)return;polling=true;try{if(running(job)){const id=job.id,r=await request('studio/assistant/state?id='+id);if(job?.id===id){if(r)showJob(r);else if(!starting.has(id))showJob({...job,state:'failed',error:'A Hub újraindult; a MI-kérés már nem követhető. Indíts új kérést.'});}}if(running(download)){const r=await request('studio/assistant/state?id='+download.id);if(r){download=r;$('assistantDownload').textContent=r.error||r.message+(r.progress?' · '+Math.min(100,Math.floor(100*r.progress.completed/r.progress.total))+'%':'');if(r.state==='complete')await refresh();if(r.state==='failed')$('assistantInstall').disabled=false;}}}catch(e){$('assistantStatus').textContent='A MI-kapcsolat nem érhető el: '+e.message;}finally{polling=false;}}
 const timer=setInterval(()=>void poll(),500);render();
 return {open,openPrompt:externalPrompt=>open({promptShortcut:true,externalPrompt}),button,workshop,destroy(){dead=true;clearInterval(timer);if(promptHelper){promptHelper.onclick=null;promptHelper.hidden=true;}dialog.remove();button.remove();workshop.remove();toolDownloads.remove();if(reviewGroup){const tools=reviewGroup.parentElement;tools?.before(promptHelper);tools?.remove();}}};
}
