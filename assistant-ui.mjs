import {guideButton,guides} from './guided-help-ui.mjs';
const el=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
const running=j=>j&&['checking','running','releasing','downloading'].includes(j.state);
export function createAssistantUI({$,request,getState,getPromptModel,capture,setPrompt,notify}){
 let dead=false,job=null,download=null,polling=false,loading=false,context=null,lastRefresh=0,opened=false,stoppingId=null;
 const button=el('button','✦ MI-segítő');button.id='openAssistant';button.title='Prompt finomítása, fordítás, jelenetjavaslat';(document.querySelector('.setupToolbar')||$('automaticControls')).append(button);
 const workshop=el('details');workshop.className='studioAssistant';workshop.append(el('summary','Közös MI-segítő · DeepSeek és helyi modellek'));const workshopOpen=el('button','MI-segítő megnyitása');workshop.append(el('p','A kép- és videóprompt mellől is elérhető. A javaslatot külön alkalmazhatod.'),workshopOpen);$('tools').append(workshop);
 const dialog=el('dialog');dialog.className='studioDialog assistantDialog';dialog.id='assistantDialog';
 dialog.innerHTML='<div class="sectionTitle"><h2>MI-segítő</h2><button id="closeAssistant">Vissza az alkotáshoz</button></div><p class="muted">Helyi feldolgozás. A javaslat elkészítése nem indít kép- vagy videógenerálást.</p><div class="assistantGrid"><label>Segítőmodell<select id="assistantModel"></select></label><button id="assistantModels">Lista frissítése</button><label>Feladat<select id="assistantTask"><option value="refine">Prompt finomítása</option><option value="translate">Fordítás</option><option value="scene">Ötletből kép / videó</option><option value="describe">Képből prompt</option><option value="i2v">Képből videó</option></select></label><label>Cél<select id="assistantTarget"><option value="auto">A nyitott fül szerint</option><option value="image">Kép (t2i)</option><option value="video">Videó (t2v)</option></select></label><label>A javaslat nyelve<select id="assistantLanguage"><option value="English">Angol</option><option value="Hungarian">Magyar</option><option value="German">Deutsch</option><option value="French">Français</option><option value="Spanish">Español</option><option value="Italian">Italiano</option><option value="Portuguese">Português</option><option value="Polish">Polski</option></select></label></div><button id="assistantCurrent">Aktuális prompt átvétele</button><label>Ötlet vagy prompt<textarea id="assistantInput" rows="4" maxlength="24000"></textarea></label><label class="check"><input id="assistantImage" type="checkbox">Az aktuális kezdőképet is használja</label><p id="assistantImageNote" class="muted"></p><div class="inline"><button id="assistantRun" class="primary">Javaslat készítése</button><button id="assistantCancel" disabled>Megszakítás</button><span id="assistantContext"></span></div><p id="assistantStatus" role="status"></p><label>Javaslat<textarea id="assistantResult" readonly rows="6"></textarea></label><div class="inline"><button id="assistantUse" class="primary" disabled>Javaslat alkalmazása</button><button id="assistantCopy" disabled>Másolás</button></div><details><summary>Modell és teljesítmény</summary><label>Futtatás<select id="assistantExecution"><option value="auto">Automatikus · a szabad videómemória szerint</option><option value="gpu">Gyors · videókártya</option><option value="cpu">Kímélő · processzor, lassabb</option></select></label><p>A generálás elsőbbséget kap. A Hub a saját MI-kérése végén felszabadítja annak memóriáját. Hosszabb kérésekhez a kisebb segítő gyorsabb lehet.</p><button id="assistantInstall">DeepSeek hozzáadása · kb. 7 GB</button><a id="assistantCard" target="_blank" rel="noopener">A DeepSeek-változat adatlapja ↗</a><p id="assistantDownload" role="status"></p></details>';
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
 let promptShortcut=false,externalPrompt=null;
 function startImage(state){
  const c=state[state.mode];
  return c.useImage===false?'':c.image||'';
 }
 if(promptHelper){
  promptHelper.hidden=false;
  promptHelper.onclick=()=>{
   void open({promptShortcut:true}).catch(error=>notify(error.message,true));
  };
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
 const taskNames={refine:'Prompt finomítása',translate:'Fordítás',scene:'Ötletből kép / videó',describe:'Képből prompt',i2v:'Képből videó'};
 const starting=new Set();
 function render(){
  const busy=loading||running(job);
  camera.disabled=busy;
  directions.disabled=busy;
  directionsLabel.hidden=!promptShortcut||$('assistantTask').value!=='refine';
  cameraLabel.hidden=$('assistantTask').value!=='i2v'||
    cameraLabel.dataset.shortcut!=='true';for(const id of ['assistantModel','assistantModels','assistantTask','assistantInput','assistantLanguage','assistantExecution','assistantCurrent'])$(id).disabled=busy;
  $('assistantRun').disabled=busy||!$('assistantModel').value;const stopping=job&&(job.state==='releasing'||stoppingId===job.id);$('assistantCancel').disabled=stopTop.disabled=!running(job)||stopping;$('assistantCancel').textContent=stopTop.textContent=running(job)&&stopping?'Leállítás folyamatban…':'MI leállítása';$('assistantUse').disabled=job?.state!=='complete'||!$('assistantResult').value.trim()||!context;$('assistantCopy').disabled=!$('assistantResult').value;

  const state=getState();const tgt=$('assistantTask').value==='i2v'?'video':$('assistantTarget').value==='auto'?state.mode:$('assistantTarget').value;$('assistantContext').textContent=(job?.mode||tgt)==='video'?'Videóprompt':'Képprompt';$('assistantTarget').disabled=busy||!!externalPrompt||$('assistantTask').value==='i2v';const image=startImage(state),imageInput=$('assistantImage');
  imageInput.disabled=busy||!image;
  if(!image)imageInput.checked=false;
  const usingImage=!!image&&imageInput.checked;
  startPreview.hidden=!usingImage;
  if(usingImage&&startPreview.getAttribute('src')!==image)startPreview.src=image;
  if(!usingImage)startPreview.removeAttribute('src');
  if(['i2v','describe'].includes($('assistantTask').value)&&!usingImage)$('assistantRun').disabled=true;
  $('assistantImageNote').textContent=image?'A képes működéshez képfogadásra alkalmas segítőmodell szükséges. A DeepSeek képes útját is ellenőrzi a kiválasztott futtatón.':'Képelemzéshez tölts be egy kezdőképet, és kapcsold be a használatát az alkotási felületen.';
 }
 function showJob(j){if(!j)return;if(stoppingId===j.id&&['checking','running'].includes(j.state))return;job=j;const info=j.execution==='gpu'?' · GPU':j.execution==='cpu'?' · CPU':'';$('assistantStatus').textContent=(taskNames[j.task]?taskNames[j.task]+' · ':'')+(j.error||j.message||'Ellenőrzés…')+info+' · '+Math.round(j.elapsed||0)+' mp'+(j.stats?.tokensPerSecond?' · '+j.stats.tokensPerSecond+' token/mp':'');$('assistantStatus').classList.toggle('error',['failed','cancelled'].includes(j.state));$('assistantResult').value=j.text||'';$('assistantResult').readOnly=j.state!=='complete';render();}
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
    job=null;
    context=null;
    $('assistantResult').value='';
    $('assistantResult').readOnly=true;
   }
   externalPrompt=options.externalPrompt||null;
   for(const option of $('assistantTask').options)option.hidden=!!externalPrompt&&!['refine','scene'].includes(option.value)&&!(externalPrompt.mode==='video'&&option.value==='i2v');
   promptShortcut=!!options.promptShortcut;
   if(promptShortcut){
    const text=(externalPrompt?externalPrompt.read():state[state.mode].prompt)||'';
    job=null;
    context=null;
    opened=true;
    const imageToVideo=(externalPrompt?.mode||state.mode)==='video'&&!!startImage(state);
    cameraLabel.dataset.shortcut=String(imageToVideo);
    if(imageToVideo)camera.value='auto';
    $('assistantInput').value=text;
    $('assistantTask').value=imageToVideo?'i2v':text.trim()?'refine':'scene';
    $('assistantTarget').value=externalPrompt?.mode||state.mode;
    $('assistantLanguage').value='English';
    $('assistantImage').checked=imageToVideo;
    $('assistantResult').value='';
    $('assistantResult').readOnly=true;
    $('assistantUse').textContent='Beillesztés';
    $('assistantStatus').textContent='';
    $('assistantStatus').classList.remove('error');
    directions.value='';
   }else{
    $('assistantUse').textContent='Javaslat alkalmazása';
   }
  }
  if(!opened){$('assistantInput').value=state[state.mode].prompt||'';$('assistantImage').checked=false;opened=true;}if(!dialog.open)dialog.showModal();render();if(Date.now()-lastRefresh>15000)await refresh();try{const shared=await request('studio/assistant/state');if(!running(job)&&running(shared.current)){job=shared.current;context=null;}if(running(shared.download))download=shared.download;}catch{}if(job)showJob(job);}
 button.onclick=workshopOpen.onclick=()=>void open();$('closeAssistant').onclick=()=>dialog.close();dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
 $('assistantCurrent').onclick=()=>{capture();const s=getState();$('assistantInput').value=(externalPrompt?externalPrompt.read():s[s.mode].prompt)||'';};
 $('assistantModels').onclick=()=>void refresh();$('assistantTask').onchange=()=>{if(['describe','i2v'].includes($('assistantTask').value)&&!$('assistantImage').disabled)$('assistantImage').checked=true;if($('assistantTask').value==='i2v')$('assistantTarget').value='video';render();};$('assistantTarget').onchange=$('assistantImage').onchange=render;addEventListener('creatorhub:assistant-open',e=>{
  const options=e.detail||{};
  const opening=open();
  if(!running(job)){
   cameraLabel.dataset.shortcut=String(!!options.useStartImage);
   if(options.useStartImage){
    camera.value='auto';
    job=null;context=null;$('assistantResult').value='';$('assistantResult').readOnly=true;
   }
   if(options.text!=null)$('assistantInput').value=options.text;
   if(options.task)$('assistantTask').value=options.task;
   if(options.target)$('assistantTarget').value=options.target;
   if(options.useStartImage)$('assistantImage').checked=true;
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
  if(task!=='i2v'||cameraLabel.hidden||camera.value==='auto')return text;
  const direction=camera.value==='follow'?'The camera smoothly follows the main subject.':'Keep the camera completely static.';
  return [direction,text].filter(Boolean).join('\n\n').slice(0,24000);
 }
 $('assistantRun').onclick=async()=>{if(loading||running(job))return;if(promptShortcut&&!$('assistantInput').value.trim()&&!$('assistantImage').checked){$('assistantStatus').textContent='Írj be egy ötletet vagy promptot.';$('assistantInput').focus();return;}capture();const state=getState(),task=$('assistantTask').value,target=task==='i2v'?'video':$('assistantTarget').value==='auto'?state.mode:$('assistantTarget').value,tc=state[target]||state[state.mode],id=crypto.randomUUID().replaceAll('-',''),input={action:'start',id,task:$('assistantTask').value,model:$('assistantModel').value,text:assistantInputText(task,target),mode:target,language:$('assistantLanguage').value,execution:$('assistantExecution').value,...($('assistantImage').checked?{image:startImage(state)}:{})};context={mode:target,prompt:externalPrompt?externalPrompt.read():tc.prompt,externalPrompt};stoppingId=null;showJob({id,state:'checking',task:input.task,mode:target,execution:input.execution,text:'',message:'A kérés ellenőrzése…',elapsed:0});starting.add(id);try{const r=await request('studio/assistant',input);if(job?.id===id&&job.state!=='cancelled')showJob(r);}catch(e){if(job?.id===id&&stoppingId!==id)showJob({...job,state:'failed',error:e.message});}finally{starting.delete(id);render();}};
 async function stop(){if(!job||!running(job)||stoppingId===job.id)return;const id=job.id;stoppingId=id;context=null;showJob({...job,state:'releasing',message:'A MI-kérés megállítása és a memória felszabadítása…'});try{const r=await request('studio/assistant',{action:'cancel',id});if(job?.id===id)showJob(r);}catch(e){if(job?.id===id){stoppingId=null;job={...job,state:'checking'};$('assistantStatus').textContent='A leállítás nem igazolható: '+e.message;render();}}}
 $('assistantCancel').onclick=stopTop.onclick=()=>void stop();
 $('assistantUse').onclick=()=>{const suggestion=$('assistantResult').value.trim();if(job?.state!=='complete'||!suggestion)return;capture();const s=getState();if(!context)return;if(context.externalPrompt){
  const target=context.externalPrompt;
  if(!target.available())return;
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
 return {open,openPrompt:externalPrompt=>open({promptShortcut:true,externalPrompt}),button,workshop,destroy(){dead=true;clearInterval(timer);if(promptHelper){promptHelper.onclick=null;promptHelper.hidden=true;}dialog.remove();button.remove();workshop.remove();toolDownloads.remove();}};
}
