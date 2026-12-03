import {markNew} from './new-feature-ui.mjs';
import {normalizeProfileKeys} from './sampling-policy.mjs';
import {createPreflightUI} from './preflight-ui.mjs';
import {installLanguageUI,sourceText,getLanguage,translateText} from './i18n-ui.mjs';
await installLanguageUI();
/* 0.16 DEV: 👤 profilmódban előbb bejelentkezés */{const g=await import('./profile-gate.mjs').catch(()=>null);if(g)await g.ensureLogin();}
import {createFinishUI} from './finish-ui.mjs';
import {createHistoryCompare} from './compare-ui.mjs';
import {createResourceUI} from './resource-ui.mjs';
import {createMotionUI} from './motion-ui.mjs';
import {createVideoContinuity,continuityPrompt,normalizeContinuity,hasActiveVideoStart,START_IMAGE_REQUIRED} from './video-continuity.mjs';import {soundText as soundPlanText,audioCapableFamily,workflowHasAudio} from './sound-plan.mjs';
import {advanceSeriesSeed} from './seed-reservation.mjs';
import {openDirectorContinuation} from './cinedirector-ui.mjs';
import {createVideoActions} from './video-actions-ui.mjs';
let createSceneUI;try{({createSceneUI}=await import('./scene-ui.mjs'));}catch{/* The running backend may still be the previous version during a staged update. */}
import {createTrialUI} from './trial-ui.mjs';
import {createSetupUI,mergeParameters} from './setup-ui.mjs';
import {loraEligibility,removeLora} from './lora-state.mjs';
import {createImageEditorLauncher} from './image-editor-store.mjs';
import {runErrorNotice,describeError} from './diagnostic-text.mjs';
import {createSeedUI} from './seed-ui.mjs';
import {createActiveModelUI,activeModelSummary} from './active-model-ui.mjs';
import {createPreviewImport} from './preview-import.mjs';
import {createStudioUI} from './studio-ui.mjs';
import {createGenerationActions} from './generation-actions-ui.mjs';
import {createWorkspaceUI} from './workspace-ui.mjs';
import {createModelBrowserUI} from './model-browser-ui.mjs';
import {createEngineUI} from './engine-ui.mjs';
import {createHistoryUI} from './history-ui.mjs';
import {createAutomaticUI} from './automatic-ui.mjs';
import {createRecipeUI} from './recipe-ui.mjs';
import {createLibraryUI,familyName} from './library-ui.mjs';
import {createWorkbench} from './workbench-ui.mjs';
const $=id=>document.getElementById(id),activeStates=['submitting','queued','running','cancelling'];
const blank=()=>({source:null,info:null,prompt:'',negative:'',width:1024,height:1024,duration:5,seed:42,image:'',count:1,seedMode:'increment',seedStep:1,controls:{loras:[]}});
let previousCreation=null;
let characterUI=null,nodeUpdating=false,updatesUI=null,resourceUI=null,setupUI=null,trialUI=null,motionUI=null,continuityUI=null,lastEstimatedRun="",sceneUI;
let startImageGuard=null;let state={workspaceId:crypto.randomUUID(),schema:'artoftomworks.creator-hub.project',version:1,mode:'image',backend:$('backend').value,image:blank(),video:{...blank(),width:1024,height:576},tools:[],runId:''},run=null,busy=false,lastMedia='',resultKey='',saveTimer,pollTimer,restoredDraft=false,lastRunNotice='';
let samplingGuard=null,viewMode=null,modelTrial=null,lastFinishNotice='',finishUI,historyCompare,previewImportUI,generationActions,layoutUI,bench,libraryUI,automaticUI,recipeUI,historyUI,engineUI,modelBrowserUI,studioUI,activeModelUI,seedUI;
let runViewVersion=0,activePreviewJob='',frozenFor='';let viewedResult=null;let resultEntries=[],compareSelection=new Set();
let previewPaused=false,previewPeeking=false,previewPeekPending=false,previewDisplayVersion=0;
try{previewPaused=localStorage.getItem('creatorHub.previewPaused')==='true';}catch{}
function ownLivePreview(){const job=run?.jobs.find(j=>activeStates.includes(j.state));return job&&run.live?.preview&&run.live.shotId===job.shotId&&run.live.promptId===job.promptId;}
let backendPreviewControlled=false;async function syncPreviewControl(peek=false){if(!run)return;try{const r=await request('run/preview-control',{id:run.id,paused:previewPaused,peek});backendPreviewControlled=!!r.backendControlled;previewControlsUI();}catch{backendPreviewControlled=false;}}
function previewControlsUI(){for(const id of ['preview','previewVideo','frozenPreview'])$(id).setAttribute('aria-pressed',String(previewPaused));const running=!!run?.jobs.some(j=>activeStates.includes(j.state));$('stage').tabIndex=running?0:-1;$('stage').title=running?'Kattintás: élő előnézet megállítása / folytatása':'';$('previewControls').hidden=!running;$('previewPause').textContent=previewPaused?'▶ Élő előnézet':'Ⅱ Előnézet szüneteltetése';$('previewPause').setAttribute('aria-pressed',String(previewPaused));$('previewRefresh').hidden=!previewPaused;$('previewRefresh').disabled=!running||previewPeeking;$('previewControls').title=backendPreviewControlled?'A szünet a háttér előnézeti dekódolását is kihagyja. A modell memóriában marad.':'A szünet a megjelenítést állítja meg; a háttér vezérlőjéhez az új Hubbal indított ComfyUI szükséges.';if(running&&previewPaused)$('previewContext').textContent=previewPeeking?'Belenézés · a generálás folytatódik.':'Előnézet szünetel · a generálás folytatódik.';}
function freezePreview(){const image=$('preview'),video=$('previewVideo'),source=!video.hidden?video:!image.hidden?image:null;video.pause();video.autoplay=false;previewPeeking=false;previewPeekPending=false;if(source){const width=source.videoWidth||source.naturalWidth,height=source.videoHeight||source.naturalHeight;if(!width||!height){const version=previewDisplayVersion;source.addEventListener(source===video?'loadeddata':'load',()=>{if(previewPaused&&previewDisplayVersion===version)freezePreview();},{once:true});}else try{const canvas=$('frozenPreview'),scale=Math.min(1,2048/Math.max(width,height));canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);canvas.hidden=false;frozenFor=activePreviewJob;image.hidden=video.hidden=true;}catch{/* A not-yet-decoded frame can remain paused without a snapshot. */}}previewControlsUI();}
function finishPreviewPeek(video,version){if(video){$('previewVideo').loop=false;$('previewVideo').onended=()=>{if(previewPaused&&previewDisplayVersion===version)freezePreview();};$('previewVideo').onerror=()=>{if(previewDisplayVersion===version){previewPeeking=false;previewControlsUI();}};}else{const image=$('preview');void image.decode().then(()=>new Promise(resolve=>setTimeout(resolve,200))).then(()=>{if(previewPaused&&previewDisplayVersion===version)freezePreview();}).catch(()=>{if(previewDisplayVersion===version){previewPeeking=false;previewPeekPending=false;previewControlsUI();}});}}
$('previewPause').onclick=()=>{previewPaused=!previewPaused;previewDisplayVersion++;previewPeeking=false;previewPeekPending=false;try{localStorage.setItem('creatorHub.previewPaused',String(previewPaused));}catch{}if(previewPaused)freezePreview();else{lastMedia='';if(run)displayRun(run);}void syncPreviewControl();previewControlsUI();};
$('stage').addEventListener('click',e=>{if((e.target===$('stage')||e.target===$('placeholder'))&&run?.jobs.some(j=>activeStates.includes(j.state)))$('previewPause').click();});$('stage').addEventListener('keydown',e=>{if(e.target===$('stage')&&['Enter',' '].includes(e.key)&&run?.jobs.some(j=>activeStates.includes(j.state))){e.preventDefault();$('previewPause').click();}});
for(const id of ['preview','previewVideo','frozenPreview']){const e=$(id);e.tabIndex=0;e.setAttribute('role','button');e.title='Kattintás: előnézet megállítása / folytatása';const toggle=()=>{if(run?.jobs.some(j=>activeStates.includes(j.state)))$('previewPause').click();};e.addEventListener('click',toggle);e.addEventListener('keydown',event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();toggle();}});}
$('previewRefresh').onclick=()=>{if(!previewPaused||!run?.jobs.some(j=>activeStates.includes(j.state))||previewPeeking)return;previewPeeking=true;previewPeekPending=true;void syncPreviewControl(true);lastMedia='';displayRun(run);};
const current=()=>state[state.mode];
const previewProfile=document.createElement('select');previewProfile.id='previewProfile';previewProfile.title='Élő előnézet részletessége · a következő generálásra';previewProfile.setAttribute('aria-label','Előnézet részletessége');for(const [v,t]of [['light','Kímélő előnézet'],['balanced','Követhető előnézet'],['detail','Részletes · tiny VAE ha elérhető']])previewProfile.add(new Option(t,v));$('previewControls').before(previewProfile);previewProfile.onchange=()=>{current().previewProfile=previewProfile.value;edited();};
async function request(route,data){if(data&&['studio/open','video-tools/open','video-tools/compare'].includes(route))data={...data,language:getLanguage()};if(engineUI&&['connect','inspect','catalog','automatic/catalog','automatic/build','automatic/prepare','prepare','generation/enqueue','generation/check','generation/export','generation/lora-grid','generation/compare-grid','generation/schedule'].includes(route)){const backend=await engineUI.ensure();if(backend&&data)data={...data,backend,...(data.payload?{payload:{...data.payload,backend}}:{})};}if(route==='generation/lora-grid'&&data?.plan&&state.backend)data.plan={...data.plan,payload:{...data.plan.payload,backend:state.backend}};const r=await fetch('/api/'+route,{method:data===undefined?'GET':'POST',...(data===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});const value=await r.json();if(!r.ok)throw Error(value.error||'A kérés nem sikerült.');return value;}
let toastTimer;/* 0.16 DEV: message() darabokat is elfogad (tömb): minden darab külön szövegcsomópont, így a nyelvi katalógus darabonként fordítja; az adatok (nevek, útvonalak) változatlanok maradnak. */
function messageNodes(parts){return parts.filter(p=>p!==''&&p!=null).map(p=>{const e=document.createElement('span');e.textContent=String(p);return e;});}
/* 0.17.1: holt végek ellen – ha egy üzenet egyszerű nézetben rejtett helyre küld, egy gomb oda is visz (a nézetet csak ideiglenesen váltja) */
const GOTO=[[/Készlettár/,'assets','Készlettár megnyitása'],[/Részletek fül/,'advanced','Részletek megnyitása'],[/(Motor|ComfyUI) (fül|beállítás)/,'engine','ComfyUI-beállítások megnyitása']];
function goTo(id){if(viewMode?.mode?.()==='simple'&&!['history','models','loras','reference'].includes(id))viewMode.apply('advanced',{remember:false});(layoutUI?.open||layoutUI?.select)?.(id);}
window.creatorHubGoTo=goTo;
function addGoTo(node,text){const hit=GOTO.find(([re])=>re.test(String(text||'')));if(!hit||!node)return;const b=document.createElement('button');b.type='button';b.className='goToLink';b.textContent=hit[2]+' →';b.onclick=()=>goTo(hit[1]);node.append(' ',b);}
/* 0.17.1: gyors értékelés a kész kép fölött (☆ · 1–5 · 🗑) – ugyanaz az adat, mint az Előzményekben */
const resultActions=document.createElement('div');
resultActions.className='resultContinueActions';
resultActions.id='resultContinueActions';
$('previewContext').after(resultActions);
function addResultAction(label,action){
 const button=document.createElement('button');
 button.type='button';
 button.textContent=label;
 button.hidden=true;
 button.onclick=()=>void act(async()=>{
  const result=viewedResult;
  if(!result||result.video||active()||nodeUpdating||!previewImportUI)return;
  await action(resultHistoryEntry(result));
  layoutUI?.returnToCreation();
 });
 resultActions.append(button);
 return button;
}
const resultStartImage=addResultAction('Kezdőképként',async entry=>{
 await previewImportUI.useEntry(entry);
 message('A képet kezdőképnek állítottam be; a promptot és más receptparamétert nem alkalmaztam.');
});
const resultRestoreRecipe=addResultAction('Beállítások visszatöltése',entry=>previewImportUI.restoreEntry(entry));
function syncResultActions(){
 const image=!!viewedResult?.m?.historyId&&!viewedResult.video;
 for(const button of [resultStartImage,resultRestoreRecipe]){
  button.hidden=!image;
  button.disabled=busy||nodeUpdating||active();
 }
}
let quickRate=null;function syncQuickRate(){syncResultActions();if(!quickRate)return;const e=viewedResult;if(e&&!e.video&&e.m?.historyId)void quickRate.show({id:e.m.historyId,filename:e.m.filename});else quickRate.hide();}
function message(text,error=false,errorContext){hintShown=false;if(Array.isArray(text)){const parts=text;text=parts.join('');if(!error){$('startFeedback').textContent='';$('startFeedback').classList.remove('error');$('message').replaceChildren(...messageNodes(parts));$('message').classList.remove('error');$('message').setAttribute('role','status');return;}}const diagnostic=error?describeError(text,{version:document.querySelector(".brand span")?.textContent,models:(errorContext?.run||run)?.models}):null;if(diagnostic)studioUI?.showError(text,errorContext,diagnostic);if(text.startsWith('✓ Bekapcsolva')){let toast=$('actionToast');if(!toast){toast=document.createElement('div');toast.id='actionToast';toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');document.body.append(toast);}toast.textContent=text;toast.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toast.hidden=true;},4500);}/* 0.16 DEV: emberi hibaüzenet a sávban; a nyers szöveg a Hiba ablakban (Technikai részletek) */const shown=diagnostic?.line??text;$('startFeedback').textContent=error?shown:'';$('startFeedback').classList.toggle('error',error);$('message').textContent=shown;addGoTo($('message'),text);if(error)addGoTo($('startFeedback'),text);$('message').classList.toggle('error',error);$('message').setAttribute('role',error?'alert':'status');}
const active=()=>generationActions?.isRunning()||run?.autoRun||run?.jobs?.some(j=>activeStates.includes(j.state));
function save(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>void request('draft',state).then(r=>{/* 0.16 DEV: take over per-model profiles saved by other open Hub pages */if(r?.modelSamplingProfiles&&typeof r.modelSamplingProfiles==='object')state.modelSamplingProfiles=r.modelSamplingProfiles;}).catch(e=>message('Nem sikerült a piszkozat mentése: '+e.message,true)),400);}
/* 0.16 DEV: az állapotsor a valódi következő lépést mutatja (nem mindig „Válassz modellt…”) */function nextStepHint(){const c=current();if(!c)return '';if(c.blockedModel)return c.blockedModel.reason||'A kiválasztott modell nem használható – válassz másikat.';if(!c.info)return 'Válassz modellt az Alkotás panel „Aktív modell” mezőjében.';if(!String(c.prompt||'').trim())return 'Írd be a Pozitív promptba, mit alkossunk – utána indíthatod a generálást.';return 'Minden kész: a „Generálás indítása” gombbal indíthatod.';}
let lastHint='Válassz modellt, írd be a promptot, és indíthatod az alkotást.';
/* csak a korábbi tippet cseréli; egy valódi üzenetet (pl. „Aktív modell: …”) nem ír felül */let hintShown=true;/* a fordító átírja a szöveget, ezért jelzővel követjük, hogy az üzenetsorban még tipp áll-e */function showHint(){const m=$('message');if(busy||active()||m.classList.contains('error')||!hintShown)return;const t=nextStepHint();if(t&&t!==lastHint){m.textContent=t;lastHint=t;}}
function edited(){continuityUI?.render();refreshGroupPromptUndo();setupUI?.changed();trialUI?.changed();motionUI?.render();current().prepared=false;current().preparedRunId='';$('exportWorkflow').disabled=true;$('start').disabled=nodeUpdating||busy||active()||!current().info||!!current().blockedModel;bench?.summary();layoutUI?.update();save();showHint();}
function capture(){const c=current();for(const key of ['prompt','negative'])c[key]=$(key).value;for(const key of ['width','height','duration','seed'])c[key]=Number($(key).value);c.controls.seed=c.seed;if(c.seed===-1){c.seedMode='random';$('seedMode').value='random';}state.backend=$('backend').value;state.projectName=$('projectName').value.trim();}
/* 0.17: egyetlen „Hiányzók folytatása” – a képernyőn lévő terv hiányzói ÉS a félbemaradt (szünetelő) körök */
let stuckRound=[];const MISSING_STATES=['planned','failed','cancelled','unknown'];
function setStuck(q){const list=q&&!q.armed?(q.entries||[]).filter(e=>['paused','queued'].includes(e.state)):[];if(list.map(e=>e.id+e.state+(e.done||0)).join()!==stuckRound.map(e=>e.id+e.state+(e.done||0)).join()){stuckRound=list;busyUI(busy);}}
function missingSummary(){if(stuckRound.length){let images=0;const models=new Set();for(const e of stuckRound){const n=Number(e.batch?.images)||1;images+=Math.max(0,n-Math.min(n,Number(e.done)||0));if(e.batch?.model)models.add(e.batch.model);}return {images:Math.max(images,stuckRound.length),models:models.size,round:true};}const n=run?.jobs?.filter(j=>MISSING_STATES.includes(j.state)).length||0;return n?{images:n,models:0,round:false}:null;}
function renderMissing(){const b=$('resumeRun');if(!b)return;let info=$('missingInfo'),drop=$('dropMissing');if(!info){info=document.createElement('span');info.id='missingInfo';info.className='muted missingInfo';drop=document.createElement('button');drop.id='dropMissing';drop.type='button';drop.textContent='✕ Elvetés';drop.title='A félbemaradt kör kikerül a sorból; a kész képek megmaradnak';drop.onclick=()=>void act(async()=>{const ids=stuckRound.map(e=>e.id);if(!ids.length)return;await request('generation/cancel',{ids,now:true});stuckRound=[];message('A félbemaradt kör elvetve; a kész képek megmaradtak.');});b.after(drop,info);}
 const m=missingSummary(),sp=t=>{const x=document.createElement('span');x.textContent=t;return x;};drop.hidden=!stuckRound.length;drop.disabled=!!busy;info.hidden=!m;info.replaceChildren(...(m?[m.images+' ',sp('kép hiányzik'),...(m.models>1?[' · '+m.models+' ',sp('modell')]:[])]:[]));}
function busyUI(value){busy=value;continuityUI?.render(value);
 $('newCreation').disabled=$('restorePreviousDraft').disabled=value||nodeUpdating||!!active();
 if(videoStepShortcut){
  videoStepShortcut.hidden=state.mode!=='video'||!videoStepModel();
  videoStepShortcut.disabled=nodeUpdating||value||!!active();
 }resourceUI?.render();const running=active();$('prepare').disabled=nodeUpdating||value||running||!current().info||!!current().blockedModel;$('start').disabled=nodeUpdating||value||running||!current().info||!!current().blockedModel;$('stop').disabled=value||!running;/* 0.17.1: a leállító gombok csak generálás közben látszanak */$('stop').hidden=!running;$('stopAfter').hidden=!running;const stopping=running&&run?.stopAfterCurrent;$('stopAfter').disabled=value||!running||stopping;$('stopAfter').textContent=stopping?'✓ Megáll a mostani kép után':'A mostani kép után';$('stopAfter').classList.toggle('selected',!!stopping);$('stopAfter').setAttribute('aria-pressed',String(!!stopping));$('resumeRun').disabled=nodeUpdating||value||running||!(stuckRound.length||run?.jobs?.some(j=>MISSING_STATES.includes(j.state)));renderMissing();$('exportWorkflow').disabled=value||!run||current().preparedRunId!==run.id;
 for(const id of ['imageMode','videoMode','chooseSource','dasiwa','output','chooseImage','removeImage','prompt','negative','width','height','duration','seed','randomSeed','backend','loadProject','followOrientation','loraSearch','showDisabled','projectName'])$(id).disabled=value;
 for(const e of document.querySelectorAll('#loras input,#loras button,#loras select,#activeLoras button,#activeLoras input'))e.disabled=value||e.dataset.incompatible==='true';bench?.setDisabled(value);automaticUI?.setDisabled(value);recipeUI?.setDisabled(value);seedUI?.setDisabled(value);motionUI?.setDisabled(value);libraryUI?.contextChanged();layoutUI?.update();generationActions?.render();setupUI?.render();trialUI?.render();sceneUI?.update();syncResultActions();
}
window.addEventListener('creator-hub-node-update',e=>{nodeUpdating=!!e.detail?.active;busyUI(busy);});
async function act(fn){if(busy)return;let failed;busyUI(true);try{await fn();}catch(e){failed=e;message(e.message,true);}finally{busyUI(false);if(failed?.field){$(failed.field)?.focus();$(failed.field)?.scrollIntoView({block:'center',behavior:'smooth'});}}}
/* 0.16 DEV: a kezdőkép tájolását nem csak betöltéskor követjük – modellváltás, beállítás- vagy recept-átvétel után is (ha a „Kezdőkép tájolásának követése” be van kapcsolva). */
let orientationProbe={src:'',w:0,h:0,pending:false};
function followStartOrientation(){const c=current();if(!c?.image||c.useImage===false||!$('followOrientation')?.checked)return;
 if(orientationProbe.src!==c.image){if(orientationProbe.pending===c.image)return;orientationProbe.pending=c.image;const img=new Image();img.onload=()=>{orientationProbe={src:img.src===c.image?c.image:img.src,w:img.naturalWidth,h:img.naturalHeight,pending:false};draw();};img.onerror=()=>{orientationProbe.pending=false;};img.src=c.image;return;}
 const portrait=orientationProbe.h>orientationProbe.w*1.05,landscape=orientationProbe.w>orientationProbe.h*1.05;const w=Number(c.width),h=Number(c.height);
 if((portrait&&w>h)||(landscape&&h>w)){[c.width,c.height]=[c.height,c.width];if($('width'))$('width').value=c.width;if($('height'))$('height').value=c.height;save();}}
function draw(){refreshGroupPromptUndo();followStartOrientation();resourceUI?.render();characterUI?.render();const c=current();previewProfile.value=c.previewProfile||'balanced';previewProfile.hidden=state.mode!=='video';if(c.seed===-1)c.seedMode='random';$('imageMode').classList.toggle('selected',state.mode==='image');$('videoMode').classList.toggle('selected',state.mode==='video');for(const key of ['prompt','negative','width','height','duration','seed'])$(key).value=c[key];$('backend').value=state.backend;$('projectName').value=state.projectName||'';
 $('durationLabel').hidden=state.mode!=='video';$('negativeGroup').hidden=!!c.info&&!c.info.negativeAvailable;$('negativeNote').hidden=!$('negativeGroup').hidden;
 const motionSuggestion=$('startImageMotionSuggestion');
 if(motionSuggestion){motionSuggestion.hidden=state.mode!=='video'||!c.image;motionSuggestion.disabled=busy;}
 $('dasiwa').hidden=state.mode!=='video';$('imageDrop').hidden=false;$('outputLabel').hidden=!c.info;
 $('sourceName').textContent=c.sourceName||'Húzd ide a workflow JSON-t';$('output').replaceChildren(...(c.info?.outputs||[]).map(v=>new Option(v.label,v.id)));if(c.info)$('output').value=c.info.output;
 $('modelInfo').textContent=c.info?c.info.family+' · '+(c.info.models.join(' · ')||'A modell neve a forrásban marad'):'A modell és a részletes generálási beállítások a workflow-ból érkeznek.';
 $('inputPreview').hidden=!c.image;if(c.image)$('inputPreview').src=c.image;else $('inputPreview').removeAttribute('src');renderLoras();bench?.render();automaticUI?.render();recipeUI?.render();seedUI?.render();updateComfy();busyUI(busy);libraryUI?.contextChanged();
}
function renderLoras(){activeModelUI?.render();const rows=[...(current().controls.loras||[]),...(current().controls.addedLoras||[])],filter=$('loraSearch').value.toLocaleLowerCase(),show=$('showDisabled').checked;const chosen=rows.find(r=>r.name===$('addLoraSelect').value);if(chosen&&!chosen.on)$('addLoraSelect').value='';$('loraCount').textContent=rows.filter(r=>r.on).length+' bekapcsolva';$('loras').replaceChildren();
 $('activeLoras').replaceChildren();const family=bench?.selectedFamily();let normalized=false;for(const row of rows.filter(r=>!r.stripRemoved)){const eligibility=loraEligibility(current(),row,family);if(row.on&&!eligibility.enabled){row.on=false;if(eligibility.family)row.parked=true;normalized=true;}if(row.parked&&eligibility.enabled){row.on=true;delete row.parked;normalized=true;}if(row.parked&&!eligibility.family){delete row.parked;normalized=true;}const parked=!!row.parked;const chip=document.createElement('div');chip.className='activeLora'+(row.on?'':' inactiveLora')+(parked?' parkedLora':'');chip.dataset.lora=row.name;chip.dataset.active=String(row.on);const toggle=document.createElement('button');toggle.type='button';toggle.className='loraToggle';toggle.textContent=row.on?'● Be':parked?'◐ Vár':'○ Ki';toggle.setAttribute('role','switch');toggle.setAttribute('aria-checked',parked?'mixed':String(row.on));toggle.setAttribute('aria-label',row.name+' be- és kikapcsolása');const famName=eligibility.family?familyName(eligibility.family):'';toggle.title=eligibility.enabled?'A LoRA a sávon marad; csak a használata változik.':parked?translateText('Vár: ${0}-modelleknél lép életbe (pl. több modelles generáláskor).').replace('${0}',famName)+' '+translateText('A sáv a szerkesztett beállítást mutatja – a futó kép a saját, indításkor összeállított tervével készül (lásd: ▶ Most fut).'):eligibility.family?translateText('Bekapcsolás „Vár” állapotba: ${0}-modelleknél lép életbe.').replace('${0}',famName):eligibility.reason;toggle.disabled=busy;/* 0.17.1: a busyUI ezt figyeli – a „Vár”-ba tehető (és a magyarázatot adó) gomb ne legyen letiltva */toggle.dataset.incompatible='false';toggle.onclick=()=>{if(busy)return;if(eligibility.enabled){row.on=!row.on;delete row.parked;}else if(eligibility.family){if(row.parked)delete row.parked;else row.parked=true;}else{message(translateText(eligibility.reason||'Ez a LoRA most nem kapcsolható be.')+' '+translateText('A „◐ Vár” állapothoz a Hubnak tudnia kell, melyik modellcsaládhoz tartozik a LoRA – ezt a LoRA-k fülön, a 🔍 LoRA-k ellenőrzésénél nézheted meg.'),true);return;}edited();renderLoras();libraryUI?.contextChanged();};const label=document.createElement('span');label.textContent=row.name;label.title=row.name+(eligibility.reason?' · '+eligibility.reason:'');const strength=document.createElement('input');strength.type='number';strength.min=-4;strength.max=4;strength.step=.05;strength.value=row.strength;strength.setAttribute('aria-label',row.name+' modellerősség');strength.onchange=()=>{if(busy)return;const v=Number(strength.value);if(!Number.isFinite(v)||Math.abs(v)>4){strength.value=row.strength;return;}row.strength=v;edited();renderLoras();};const remove=document.createElement('button');remove.type='button';remove.className='loraRemove';remove.textContent='×';remove.title='Eltávolítás a projekt összeállításából';remove.setAttribute('aria-label',row.name+' eltávolítása a sávból');remove.onclick=()=>{if(busy)return;removeLora(current(),row);edited();renderLoras();libraryUI?.contextChanged();};chip.append(toggle,label,strength,remove);if(!eligibility.enabled){chip.classList.add('blockedLora');chip.title=eligibility.reason;}$('activeLoras').append(chip);}if(!$('activeLoras').children.length)$('activeLoras').textContent='Nincs kiválasztott LoRA.';const group=$('activeLoras').parentElement.querySelector('strong');if(group){group.textContent='LoRA-k · '+rows.filter(r=>r.on).length+' bekapcsolva';const waiting=rows.filter(r=>r.parked&&!r.on&&!r.stripRemoved).length;if(waiting){const w=document.createElement('span');w.className='loraWaitingCount';w.textContent=' · ◐ '+waiting+' vár';w.title=translateText('Bekapcsolva, de más modellcsaládhoz tartozik: a hozzá illő modelleknél lép életbe.');group.append(w);}}/* 0.17.1: több modelles módban – ⧉ LoRA-k modellenként */{const grp=$('activeLoras').parentElement;let b=document.getElementById('multiLoraOpen');const on=!!window.creatorHubMultiModel?.isOn?.();if(on&&!b){b=document.createElement('button');b.type='button';b.id='multiLoraOpen';b.className='multiLoraOpen';b.textContent='⧉ Modellenként';b.title=translateText('Melyik modell melyik LoRA-t kapja – be/ki és erősség modellcsaládonként');b.onclick=()=>void openMultiLora();grp.insertBefore(b,$('activeLoras'));}if(b)b.hidden=!on;}if(normalized)save();
 for(const row of rows.filter(r=>(r.on||show)&&r.name.toLocaleLowerCase().includes(filter))){const box=document.createElement('div');box.className='lora';const label=document.createElement('label');label.className='check';const on=document.createElement('input');on.type='checkbox';on.checked=row.on;const info=current().catalog?.loras.find(i=>i.name===row.name),family=bench?.selectedFamily();if(info?.family&&family&&info.family!==family){on.disabled=true;on.dataset.incompatible='true';on.title='Másik modellcsalád: '+info.family;}on.onchange=()=>{if(info?.family&&family&&info.family!==family){on.checked=row.on;message('Ez a LoRA másik modellcsaládhoz tartozik.',true);return;}row.on=on.checked;if(row.on)delete row.stripRemoved;if(row.on)message('✓ Bekapcsolva · '+row.name+' · erősség '+row.strength);edited();renderLoras();libraryUI?.contextChanged();};label.append(on,document.createTextNode(row.name));box.append(label);
  const grid=document.createElement('div');grid.className='grid';for(const key of ['strength','clip']){if(row[key]===null)continue;const l=document.createElement('label');l.textContent=key==='strength'?'Modellerősség':'CLIP-erősség';const i=document.createElement('input');i.type='number';i.min=-4;i.max=4;i.step=.05;i.value=row[key];i.onchange=()=>{row[key]=Number(i.value);edited();};l.append(i);grid.append(l);}box.append(grid);if((current().controls.addedLoras||[]).includes(row)){const remove=document.createElement('button');remove.textContent='Hozzáadott LoRA eltávolítása';remove.onclick=()=>{current().controls.addedLoras=current().controls.addedLoras.filter(r=>r!==row);edited();renderLoras();};box.append(remove);}else {const note=document.createElement('small');note.textContent='A forrás workflow LoRA-ja';box.append(note);}$('loras').append(box);
 }
 if(!rows.length)$('loras').textContent='Ebben a workflow-ban nincs felismert LoRA-betöltő.';
 else if(!$('loras').children.length)$('loras').textContent='Nincs találat. A kikapcsoltakhoz pipáld be a megjelenítést.';
}
async function inspect(source,name,adopt=true,output){
 const v=await request('inspect',{backend:state.backend,source,output});if(v.info.mode!==state.mode){state.mode=v.info.mode;}
 const c=current(),previous=c.controls.loras;c.source=v.source;c.sourceName=name;c.info=v.info;c.prepared=false;if(adopt){delete c.sceneOrigin;delete c.automatic;delete c.dependencies;delete c.blockedModel;}
 c.controls.loras=v.info.loras.map(r=>!adopt&&previous?.find(old=>old.node===r.node&&old.key===r.key&&old.name===r.name)||r);
 if(adopt){if(c.motion)c.motion={...c.motion,enabled:false};c.catalog=null;c.controls={loras:v.info.loras,models:[],addedLoras:[]};c.prompt=v.info.prompt||'';c.negative=v.info.negative||'';c.width=v.info.width;c.height=v.info.height;c.seed=Number.isSafeInteger(v.info.seeds[0]?.value)?v.info.seeds[0].value:42;c.controls.seed=c.seed;c.controls.sampling={...v.info.sampling};c.image='';}
 draw();save();message('Workflow betöltve. '+(v.info.mode==='image'?'Kép':v.info.family+' videó')+' készül. Ellenőrizd a promptot, méretet és LoRA-kat.');try{await bench?.catalog();}catch(e){message('A workflow betöltve, a helyi modelllista most nem olvasható: '+e.message,true);}
}
async function loadSource(file){if(!file||file.size>6*1024**2)throw Error('Legfeljebb 6 MiB-os JSON tölthető be.');const raw=JSON.parse(await file.text());await inspect(raw,file.name);}
async function loadImage(file){if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8*1024**2)throw Error('PNG, JPEG vagy WebP kép szükséges, legfeljebb 8 MiB.');const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});const image=new Image();image.src=data;await image.decode();current().image=data;delete current().sceneOrigin;delete current().projectOverride;
 if($('followOrientation').checked){const c=current(),portrait=image.naturalHeight>image.naturalWidth*1.05,landscape=image.naturalWidth>image.naturalHeight*1.05;if((portrait&&c.width>c.height)||(landscape&&c.height>c.width))[c.width,c.height]=[c.height,c.width];else if(!portrait&&!landscape)c.height=c.width;}
 current().useImage=true;current().recipeReading=true;delete current().imageRecipe;delete current().recipeApplyReport;current().recipePicks={};edited();draw();message('Kezdőkép betöltve · '+image.naturalWidth+' × '+image.naturalHeight+'. A recept olvasása…');try{await recipeUI?.read(data);}catch(e){current().recipeReading=false;current().imageRecipe={recipes:[],message:'A recept nem olvasható: '+e.message};draw();save();}message('Kép betöltve. A kiolvasható recept és az átvételi lehetőség közvetlenül a kép alatt található.');
}
function dropZone(id,fn){const e=$(id);e.ondragover=ev=>{ev.preventDefault();e.classList.add('over');};e.ondragleave=()=>e.classList.remove('over');e.ondrop=ev=>{ev.preventDefault();e.classList.remove('over');void act(()=>fn(ev.dataTransfer.files[0]));};}
function download(name,content,type='application/json'){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
function updateComfy(){try{const u=new URL($('backend').value);if(!['localhost','127.0.0.1'].includes(u.hostname)||u.protocol!=='http:')throw Error();$('comfy').href=u.href;}catch{$('comfy').removeAttribute('href');}}
function tools(){if(studioUI){void studioUI.init().catch(e=>message(e.message,true));return;}const base=state.backend.replace(/\/$/,'');const list=state.tools.length?state.tools:[{name:'Scene DNA',url:'http://127.0.0.1:18879'},{name:'Prompt Studio',url:'http://127.0.0.1:18819'},{name:'Take Compare',url:base+'/prophetero_take_compare/studio?language=HU'},{name:'Audio Fix',url:base+'/prophetero_audio_fix/repair?language=HU'},{name:'Final Check',url:base+'/prophetero_final_check/studio?language=HU'},{name:'Test Bench',url:base+'/prophetero_take_compare/bench?language=HU'}];state.tools=list;$('toolList').replaceChildren();
 for(const tool of list){const box=document.createElement('div');box.className='tool';const title=document.createElement('h3');title.textContent=tool.name;const input=document.createElement('input');input.value=tool.url;input.placeholder='A futó eszköz címe…';input.setAttribute('aria-label',tool.name+' címe');const a=document.createElement('a');a.textContent=tool.url?'Megnyitás ↗':'Előbb add meg a címet';a.target='_blank';a.rel='noopener';
  const validate=()=>{try{const u=new URL(input.value);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error();a.href=u.href;a.textContent='Megnyitás ↗';tool.url=u.href;}catch{a.removeAttribute('href');a.textContent='Előbb adj meg érvényes címet';tool.url='';}};validate();input.onchange=()=>{validate();save();};box.append(title,input,a);$('toolList').append(box);
 }
}
function editorPlan(){if(state.mode==='image')capture();const c=state.image;if(!c.source)return null;return structuredClone({mode:c.automatic?'automatic':'workflow',payload:{backend:state.backend,source:c.source,output:c.info?.output,controls:c.controls,sampling:c.controls.sampling,prompt:c.prompt,negative:c.negative,seed:c.seed,seedMode:c.seedMode||'increment',width:c.width,height:c.height,...c.automatic}});}
const imageEditor=createImageEditorLauncher({getPlan:editorPlan,request,notify:message});const editImageButton=document.createElement('button');editImageButton.id='editCurrentImage';editImageButton.textContent='Képműhely · Szerkesztés';editImageButton.onclick=()=>void imageEditor.open(viewedResult&&!viewedResult.video?resultHistoryEntry(viewedResult):null);$('previewContext').after(editImageButton);
const videoActions=createVideoActions({$,onFinish:(ids,tab,extra)=>finishUI.open(ids,tab,extra),onFamily:id=>historyUI.family(id),getEntry:()=>viewedResult?.video?resultHistoryEntry(viewedResult):null,request,ensureBackend:async()=>await engineUI.ensure()||state.backend,notify:message,onDetails:e=>historyUI.show(e,currentResultGallery()),onRecipe:e=>act(()=>previewImportUI.inspectEntry(e)),onContinue:(file,e,segment)=>act(async()=>{
 capture();state.mode='video';if(segment)current().duration=segment.duration;
 draw();await loadImage(file);draw();save();
 if(segment){layoutUI?.returnToCreation();return;}message('Az utolsó képkocka videókezdőképként betöltve · '+e.filename+'. A modell és a prompt megmaradt; generálás nem indult.');})});
function resultHistoryEntry(e){return {id:e.m.historyId,filename:e.m.filename,subfolder:e.m.subfolder,project:run.title,created:e.j.finished||run.created,seed:e.j.seed,width:e.j.width,height:e.j.height,mode:e.video?'video':'image',fps:e.j.fps,url:e.url};}
/* 0.17: „Több modellel” kör végén egy „A kör képei” gomb jelenik meg az eredménysáv fölött; helyet nem foglal, kattintásra
   felugró ablakban mutatja a teljes kört modellenként, nagyban lapozható. Új kör végén frissül. */
async function loadRound(runId,batchId){
 const query=new URLSearchParams(batchId?{roundBatch:batchId}:{roundRun:runId}),items=[];
 for(let page=1;;page++){
  query.set('page',String(page));
  const r=await request('history?'+query);
  items.push(...(r.items||[]).filter(e=>e.url));
  if(page>=(r.pages||1))break;
 }
 const {modelFromFilename}=await import('./ai-review-ui.mjs');
 const modelOf=e=>e.batchModel||e.model||modelFromFilename(e.filename)||'';
 items.sort((a,b)=>modelOf(a).localeCompare(modelOf(b))||a.created-b.created);
 query.delete("page");return {items,modelOf,roundQuery:query.toString()};
}
async function showHistoryRound(entry){
 const round=await loadRound(entry.runId,entry.batchId);
 if(round.items.length)openRound(entry.project,round);
}
function openRound(label,{items,modelOf,showGrid=true,roundQuery}){const d=document.createElement('dialog');d.className='generationDialog roundDialog';const head=document.createElement('div');head.className='sectionTitle';const h=document.createElement('h2');h.textContent='⧉ '+label;const close=document.createElement('button');close.type='button';close.textContent='✕';close.title='Bezárás';close.onclick=()=>d.close();head.append(h,close);const tools=document.createElement('div');tools.className='mmRow';const grid=document.createElement('button');grid.type='button';grid.textContent='▦ Rács';grid.title='Modellek × seedek táblázatban';grid.onclick=()=>{d.close();void import('./grid-ui.mjs').then(m=>m.openGrid({query:roundQuery,title:label,request,notify:message})).catch(e=>message(e.message,true));};if(showGrid)tools.append(grid);
 if(items.some(entry=>entry.mode==='video')){
  const review=document.createElement('button');review.type='button';review.textContent='✦ Videók kiértékelése';
  review.onclick=()=>{d.close();void import('./ai-review-ui.mjs').then(m=>m.openReview({request,label,notify:message,video:true,entries:items})).catch(error=>message(error.message,true));};
  tools.append(review);
 }
 const body=document.createElement('div');body.className='roundBody';
 const gallery=()=>({items,onNavigate:e=>media(e.url,e.mode==='video',true)});
 const thumbnails=new Map();
 function removeThumbnail(id){
  const thumbnail=thumbnails.get(id);
  if(!d.open||!thumbnail)return;
  thumbnails.delete(id);
  const index=items.findIndex(entry=>entry.id===id);
  if(index!==-1)items.splice(index,1);
  const row=thumbnail.parentElement;
  thumbnail.remove();
  if(!row.childElementCount)row.parentElement.remove();
  if(!items.length){
   const empty=document.createElement('p');empty.textContent='A körben nincs megjeleníthető eredmény.';body.append(empty);
  }
 }
 let last=null,row=null;
 for(const e of items){
  const model=modelOf(e);
  if(model!==last||!row){
   last=model;
   const section=document.createElement('section');section.className='roundRow';
   const title=document.createElement('h3');title.textContent=model||'—';
   row=document.createElement('div');row.className='roundThumbs';
   section.append(title,row);body.append(section);
  }
  const mini=historyUI.thumb(e,gallery,async()=>{
   try{
    const location=await request('history/location?'+new URLSearchParams({id:e.id}));
    if(location.missing||location.trashed)removeThumbnail(e.id);
   }catch{/* Keep the preview warning when the file status cannot be verified. */}
  });
  mini.title=[model,e.width&&e.height?e.width+'×'+e.height:'',e.seed!=null?'seed '+e.seed:''].filter(Boolean).join(' · ');
  mini.onclick=()=>{media(e.url,e.mode==='video',true);historyUI.show(e,gallery());};
  thumbnails.set(e.id,mini);
  row.append(mini);
 }
 const onTrash=event=>removeThumbnail(event.detail.id);
 addEventListener('creatorhub:history-trash',onTrash);
 d.append(head,tools,body);
 d.addEventListener('close',()=>{
  removeEventListener('creatorhub:history-trash',onTrash);
  d.remove();
 });
 document.body.append(d);
 d.showModal();
}
let roundRevision=0,roundIdentity='';
function roundButton(count,title,open){
 let button=$('roundButton');
 if(!button){
  button=document.createElement('button');
  button.id='roundButton';button.type='button';button.className='roundButton';
  $('resultStrip').before(button);
 }
 button.hidden=count<2;
 button.title=title;
 button.replaceChildren('⧉ ',Object.assign(document.createElement('span'),{textContent:'A kör képei'}),' · '+count);
 button.onclick=open;
}
function syncRunRoundButton(){
 if(!run)return;
 const {id,title,batch}=run,revision=++roundRevision;
 const grouped=!!batch||/(^| · )Modell-összehasonlítás /.test(title);
 const label=batch?.label||title;
 const open=async()=>{
  if(run?.id!==id)return;
  try{
   if(grouped){
    const round=await loadRound(id,batch?.id);
    if(run?.id===id&&round.items.length){openRound(label,round);return;}
   }
   if(run?.id===id)openRound(title,{items:resultEntries.map(resultHistoryEntry),modelOf:()=>'',showGrid:false});
  }catch(error){message(error.message,true);}
 };
 const existing=$('roundButton'),identity=batch?.id||(grouped?label:id);
 if(!grouped||!existing||roundIdentity!==identity)roundButton(resultEntries.length,label,open);
 else existing.onclick=open;
 roundIdentity=identity;
 if(grouped)void loadRound(id,batch?.id).then(round=>{
  if(run?.id===id&&revision===roundRevision)roundButton(Math.max(resultEntries.length,round.items.length),label,open);
 }).catch(error=>console.warn('round results',error));
}
function currentResultGallery(){return {items:resultEntries.map(resultHistoryEntry),onNavigate:e=>{media(e.url,e.mode==='video',true);for(const b of $('resultStrip').children)b.classList.toggle('selected',b.dataset.historyId===e.id);},onClose:()=>backToLive()};}
/* Creator Hub 2026-12-01 (5): egy kész kép megnézése után (nagy nézet bezárása), ha a sorozat még fut, a nézőkép a készülő képre áll vissza – szüneteltetett élő előnézetnél az utolsó kimerevített kockára vagy a várakozó feliratra. */
function backToLive(){const job=run?.jobs.find(j=>activeStates.includes(j.state));if(!job||!viewedResult)return;viewedResult=null;lastMedia='';previewDisplayVersion++;for(const id of ['preview','previewVideo','resultImage','resultVideo']){$(id).hidden=true;if($(id).tagName==='VIDEO')$(id).pause();}for(const b of $('resultStrip').children)b.classList.remove('selected');const canvas=$('frozenPreview');if(previewPaused&&frozenFor&&frozenFor===activePreviewJob){canvas.hidden=false;$('placeholder').hidden=true;$('previewContext').textContent='Élő előnézet · '+job.number+'. változat';}else{canvas.hidden=true;$('placeholder').hidden=false;$('placeholder').textContent=job.number+'. változat · az aktuális előnézetre várunk.';$('previewContext').textContent='Aktuális sorozat · '+job.number+'. változat';}syncQuickRate();videoActions.update();sceneUI?.update();displayRun(run);}
if(createSceneUI)sceneUI=createSceneUI({request,getEntry:()=>viewedResult?.video?resultHistoryEntry(viewedResult):null,isBusy:()=>busy||nodeUpdating||active(),ensureBackend:()=>engineUI.ensure(),notify:message,onShow:(e,items)=>historyUI.show(e,items),onStart:async()=>{if(busy||nodeUpdating||active()||!current().info||current().blockedModel)throw Error('Most nem indítható a generálás.');busyUI(true);try{return await startCurrent({sceneDirect:true});}finally{busyUI(false);}},onApply:async next=>{if(busy||nodeUpdating||active())throw Error('Várd meg az aktuális művelet végét.');capture();const previous=structuredClone(state);busyUI(true);try{state.video=next;state.mode='video';draw();edited();save();$('prompt').focus();}catch(e){state=previous;draw();throw e;}finally{busyUI(false);}}});
function media(url,video=false,final=false){previewDisplayVersion++;$('frozenPreview').hidden=true;$('previewVideo').onended=null;$('previewVideo').onerror=null;$('previewVideo').autoplay=true;$('previewVideo').loop=true;if(final)previewPeeking=false;previewPeekPending=false;viewedResult=final?resultEntries.find(e=>e.url===url):null;const previewJob=run?.jobs.find(j=>activeStates.includes(j.state));$('previewContext').textContent=final&&viewedResult?'Elkészült · '+viewedResult.j.number+'. változat · seed '+(viewedResult.j.seed??'forrás'):'Élő előnézet · '+(previewJob?.number||'')+'. változat';$('deletePreview').hidden=true;/* 0.17.1: a 🗑 a gyors értékelő sávba került */$('placeholder').hidden=true;for(const id of ['preview','previewVideo','resultImage','resultVideo']){const element=$(id);element.hidden=true;if(element.tagName==='VIDEO')element.pause();}const id=final?(video?'resultVideo':'resultImage'):(video?'previewVideo':'preview');$(id).hidden=false;$(id).src=url;if(video&&!final)void $(id).play().catch(()=>{});seedUI?.render();videoActions.update();sceneUI?.update();syncQuickRate();}
const shownHeal=new Set();function displayRun(r){/* 0.16 DEV: tell the user about an automatic memory repair */for(const j of r.jobs||[]){const n=j.healNote||'';if(n&&!shownHeal.has(r.id+j.shotId+n)){shownHeal.add(r.id+j.shotId+n);message(['↻ ','Önjavítás:',' ',n]);}}const estimateKey=r.id+':'+r.jobs.filter(j=>j.state==='complete').length;if(r.jobs.some(j=>j.state==='complete')&&estimateKey!==lastEstimatedRun){lastEstimatedRun=estimateKey;trialUI?.refresh();}runViewVersion++;const changedRun=run?.id!==r.id;run=r;state.runId=r.id;if(changedRun){void syncPreviewControl();previewDisplayVersion++;previewPeeking=false;previewPeekPending=false;$('frozenPreview').hidden=true;previewImportUI?.clear();lastMedia='';activePreviewJob='';$('deletePreview').hidden=true;viewedResult=null;syncResultActions();resultKey='';resultEntries=[];syncRunRoundButton();
 compareSelection.clear();$('results').replaceChildren();$('resultStrip').replaceChildren();$('compareResults').disabled=true;for(const id of ['preview','previewVideo','resultImage','resultVideo']){$(id).hidden=true;if($(id).tagName==='VIDEO')$(id).pause();}$('placeholder').textContent='A jelenlegi sorozat előnézete és eredménye itt jelenik meg.';$('placeholder').hidden=false;}const job=r.jobs.find(j=>activeStates.includes(j.state))||r.jobs.find(j=>j.state==='planned')||r.jobs.at(-1),live=r.live,phase={loading:'Modell betöltése',sampling:'Generálás',decoding:'Kép / hang dekódolása',saving:'Mentés',waiting:'Várakozás',processing:'Feldolgozás',finishing:'Befejezés'};
 const currentPreviewJob=activeStates.includes(job.state)?r.id+':'+job.shotId+':'+(job.promptId||''):'';if(currentPreviewJob&&currentPreviewJob!==activePreviewJob){previewDisplayVersion++;previewPeeking=false;previewPeekPending=false;$('frozenPreview').hidden=true;activePreviewJob=currentPreviewJob;lastMedia='';for(const id of ['preview','previewVideo','resultImage','resultVideo']){$(id).hidden=true;if($(id).tagName==='VIDEO')$(id).pause();}viewedResult=null;$('deletePreview').hidden=true;$('placeholder').hidden=false;$('placeholder').textContent=job.number+'. változat · az aktuális előnézetre várunk.';$('previewContext').textContent='Aktuális sorozat · '+job.number+'. változat';}
 const names={planned:'Előkészítve',submitting:'Beküldés',queued:'Sorban áll',running:'Fut',cancelling:'Leállítás folyamatban',cancelled:'Megszakítva',complete:'Elkészült',failed:'Hiba',unknown:'Bizonytalan állapot'};
 $('runState').textContent=r.state==='waiting'?'Várakozás: másik feladat fut a háttérben':job.state==='running'?(phase[live?.phase]||'Fut'):names[job.state]||r.state;$('elapsed').textContent=job.started?Math.round(((job.finished||Date.now())-job.started)/1000)+' mp':'';
 if(live?.total&&activeStates.includes(job.state)){$('progress').value=100*live.step/live.total;$('runState').textContent+=' · '+live.step+' / '+live.total;}else if(activeStates.includes(job.state))$('progress').removeAttribute('value');else $('progress').value=job.state==='complete'?100:0;
 /* 2026-12-01: a részletsor darabjai külön fordítva (egyben összerakva a fordító nem találta meg őket) */const T=translateText,runDetailText=job.width+' × '+job.height+(job.mode==='video'?' · '+job.frames+' '+T('képkocka')+' · '+job.seconds.toFixed(3)+' '+T('mp'):' · '+T('kép'))+(live?.nodeType?' · '+live.nodeType:'')+(r.backendActivity?.others?' · '+T('Más munka is fut a háttérben.'):'');$('runDetail').textContent=runDetailText;
 const complete=r.jobs.filter(j=>j.state==='complete').length;if(r.taskType==='finishing'&&r.state==='complete'&&lastFinishNotice!==r.id){lastFinishNotice=r.id;message((r.preview?'A rövid próba':'Az utómunka')+' elkészült. A kész videó az előnézetben megtekinthető.');}if(r.state==='complete'&&sourceText($('message'))==='Generálás indítása…')message('Elkészült: '+complete+' / '+r.jobs.length+' változat. A kész képre kattintva nagyíthatsz.');$('runDetail').textContent=T('Sorozat: '+complete+' / '+r.jobs.length+' kész · '+job.number+'. változat')+' · '+runDetailText;
 $('jobList').replaceChildren();for(const j of r.jobs){const line=document.createElement('p');line.className='job '+j.state;line.textContent=j.number+'. '+T(j.mode==='video'?'videó':'kép')+' · '+T(names[j.state]||j.state)+' · seed '+(j.seed??T('forrás'))+(j.error?' · '+T(j.error):'');$('jobList').append(line);}
 const failedJob=r.jobs.find(j=>j.error&&['failed','unknown'].includes(j.state));
 const notice=runErrorNotice(r,failedJob||job,engineUI?.getStatus()),noticeKey=notice?r.id+':'+notice.kind+':'+notice.text:'';if(notice&&noticeKey!==lastRunNotice)message(notice.text,notice.error,{run:r,job:failedJob||job});lastRunNotice=noticeKey;
 const entries=r.jobs.flatMap(j=>(j.results||[]).map((m,index)=>({m,j,index,key:r.id+':'+j.shotId+':'+index,url:'/api/run/media?'+new URLSearchParams({id:r.id,shot:j.shotId,index:String(index)}),video:/\.(mp4|mov|webm|mkv|m4v)$/i.test(m.filename)}))).filter(e=>!e.m.trashed);
 const key=r.id+':'+JSON.stringify(entries.map(e=>e.m));if(key!==resultKey){resultKey=key;resultEntries=entries;syncRunRoundButton();compareSelection=new Set([...compareSelection].filter(k=>entries.some(e=>e.key===k)));$('results').replaceChildren();$('resultStrip').replaceChildren();
  for(const entry of entries){const {m,j,url,video}=entry,box=document.createElement('div');box.className='result';const title=document.createElement('strong');title.textContent=(j.title?.startsWith('LoRA ')?j.title+' · ':'')+j.number+'. változat · seed '+(j.seed??'forrás')+' · '+[m.subfolder,m.filename].filter(Boolean).join('/');
   const show=document.createElement('button');show.textContent='Megtekintés';show.onclick=()=>{media(url,video,true);historyUI.show(h,currentResultGallery());};const check=document.createElement('input');check.type='checkbox';check.checked=compareSelection.has(entry.key);check.onchange=()=>{if(check.checked&&compareSelection.size>=4){check.checked=false;message('Legfeljebb négy változatot jelölj összehasonlításra.');return;}if(check.checked)compareSelection.add(entry.key);else compareSelection.delete(entry.key);$('compareResults').disabled=compareSelection.size<2;};const label=document.createElement('label');label.className='check';label.append(check,document.createTextNode('Összehasonlítás'));
   const a=document.createElement('a');a.textContent='Fájl letöltése';a.href=url;a.download=m.filename;const h={id:m.historyId,filename:m.filename,subfolder:m.subfolder,project:r.title,created:j.finished||r.created,seed:j.seed,width:j.width,height:j.height,mode:video?'video':'image',url};const mini=historyUI.thumb(h,currentResultGallery);mini.title=j.number+'. változat · seed '+j.seed;mini.onclick=()=>{media(url,video,true);for(const b of $('resultStrip').children)b.classList.toggle('selected',b===mini);if(!video)historyUI.show(h,currentResultGallery());};$('resultStrip').append(mini);box.append(title,historyUI.thumb(h,currentResultGallery),show,label,a,historyUI.actions(h));$('results').append(box);
  }historyUI?.changed();const latest=entries.at(-1);if(latest&&!activeStates.includes(job.state))media(latest.url,latest.video,true);else if(!latest){for(const id of ['preview','previewVideo','resultImage','resultVideo'])$(id).hidden=true;$('deletePreview').hidden=true;viewedResult=null;syncQuickRate();$('placeholder').hidden=false;$('placeholder').textContent=r.jobs.some(j=>j.results?.length)?(r.jobs.flatMap(j=>j.results||[]).every(m=>m.purged)?'A sorozat eredményei véglegesen törölve.':'Az eredmények a Creator Hub lomtárába kerültek. Az Előzményekben visszaállíthatók.'):'A jelenlegi sorozat előnézete és eredménye itt jelenik meg.';}$('resultStrip').lastElementChild?.classList.add('selected');$('compareResults').disabled=compareSelection.size<2;videoActions.update();sceneUI?.update();
 }if(activeStates.includes(job.state)&&!live?.preview){if(job.imagePath){const key='start:'+currentPreviewJob;if(lastMedia!==key){lastMedia=key;media('/api/run/start-image?'+new URLSearchParams({id:r.id,shot:job.shotId}),false);}$('previewContext').textContent='Kiindulókép · '+job.number+'. változat · élő előnézetre várunk.';}else{$('previewContext').textContent=job.number+'. változat · élő előnézetre várunk.';}if(live?.previewIssue==='placeholder')$('runDetail').textContent+=' · A háttér egyelőre csak jelzőképet küld; a generálás folytatódik.';}if(live?.preview&&activeStates.includes(job.state)&&live.shotId===job.shotId&&live.promptId===job.promptId){const key=currentPreviewJob+':'+live.preview.sequence;if((!previewPaused||previewPeekPending)&&key!==lastMedia){lastMedia=key;media('/api/run/preview?'+new URLSearchParams({id:r.id,shot:job.shotId,v:String(live.preview.sequence)}),live.preview.mime==='video/mp4');if(previewPaused&&previewPeeking){previewPeekPending=false;finishPreviewPeek(live.preview.mime==='video/mp4',previewDisplayVersion);}}}previewControlsUI();seedUI?.render();videoActions.update();sceneUI?.update();busyUI(busy);
}
async function poll(){const id=state.runId,version=runViewVersion;if(!id)return;const engine=engineUI?.getStatus();if(engine?.enabled&&engine.mode==='managed'&&(engine.state==='starting'||engineUI.isWaiting())){const key='starting:'+id;if(lastRunNotice!==key){message('A ComfyUI és a bővítmények még indulnak. A korábbi futás ellenőrzése ezután következik.');lastRunNotice=key;}return;}try{const value=await request('run/status?id='+encodeURIComponent(id));if(state.runId===id&&version===runViewVersion)displayRun(value);}catch(e){if(state.runId===id&&version===runViewVersion)message('A futás állapota nem kérdezhető le: '+e.message,true);}}
for(const id of ['prompt','negative','width','height','duration','seed','backend','projectName'])$(id).addEventListener('input',()=>{capture();if(id==='seed'&&current().seed!==-1&&(current().seedMode!=='fixed'||!current().seedModeExplicit)){current().seedMode='increment';$('seedMode').value='increment';}edited();if(id==='backend'){delete state.image.catalog;delete state.video.catalog;state.image.prepared=false;state.video.prepared=false;updateComfy();bench?.render();}if(id==='width'||id==='height')bench?.sizes();if(id==='prompt'&&current().studioApplied&&!current().prompt.includes(current().studioApplied)){delete current().studioApplied;layoutUI?.update();}});
function switchCreationMode(mode){capture();state.mode=mode;draw();save();}
function clearCreationPreview(){
 run=null;
 runViewVersion++;
 previewDisplayVersion++;
 previewPeeking=previewPeekPending=false;
 lastMedia=activePreviewJob=resultKey=lastRunNotice='';
 viewedResult=null;
 resultEntries=[];
 compareSelection.clear();
 previewImportUI?.clear();
 for(const id of ['preview','previewVideo','resultVideo','resultImage','frozenPreview','deletePreview']){
  const element=$(id);
  element.hidden=true;
  if(element.tagName==='VIDEO')element.pause();
  element.removeAttribute('src');
 }
 for(const id of ['previewContext','elapsed','runDetail','jobList','resultStrip','results'])$(id).replaceChildren();
 $('placeholder').textContent='Itt jelenik meg a generálás előnézete és a kész alkotás.';
 $('placeholder').hidden=false;
 $('runState').textContent='Készen állunk';
 $('progress').value=0;
 $('compareResults').disabled=true;
 syncRunRoundButton();
 syncQuickRate();
 previewControlsUI();
 videoActions.update();
}
async function changeCreation(restorePrevious){
 const group=window.creatorHubMultiModel;
 if(!restoredDraft||busy||nodeUpdating||active()||group?.hasPendingPlans())return;
 if(restorePrevious&&!previousCreation)return;
 const inGroup=!!group?.groupModels();
 if(inGroup&&!group.closeGroup())return;
 capture();
 const outgoing={state,inGroup};
 const incoming=restorePrevious?previousCreation:null;
 await act(async()=>{
  if(incoming){
   const {tools,backend,motionPresets,studioSetups,modelSamplingProfiles,memoryProfile,ltxLoraStrengths}=state;
   state={...incoming.state,tools,backend,motionPresets,studioSetups,modelSamplingProfiles,memoryProfile,ltxLoraStrengths};
  }else{
   state={...state,workspaceId:crypto.randomUUID(),projectName:'',runId:'',
    image:{...blank(),freshGroup:true},
    video:{...blank(),height:576,freshGroup:true},
    groupPrompts:{},studioPlan:null,studioLayers:null};
  }
  previousCreation=outgoing;
  groupPromptUndo=null;
  clearCreationPreview();
  draw();
  edited();
  layoutUI?.restore();
  $('restorePreviousDraft').hidden=false;
  if(state.runId)await poll();
 });
 if(incoming?.inGroup??inGroup)await group?.open({allowCustom:true});
 $(restorePrevious?'restorePreviousDraft':'newCreation').focus({preventScroll:true});
}
$('newCreation').onclick=()=>void changeCreation(false);
$('restorePreviousDraft').onclick=()=>void changeCreation(true);
for(const [id,mode]of [['imageMode','image'],['videoMode','video']])$(id).onclick=()=>{const group=window.creatorHubMultiModel;if(group?.groupModels()&&!group.closeGroup())return;switchCreationMode(mode);};
$('connect').onclick=()=>void act(async()=>{capture();const c=await request('connect',{backend:state.backend});$('connectionState').textContent='Kapcsolódva · '+c.nodes+' node · '+c.running+' futó / '+c.pending+' várakozó feladat.';message('A ComfyUI-háttér elérhető.');await automaticUI?.refresh(true);});
$('chooseSource').onclick=()=>$('sourceFile').click();$('sourceFile').onchange=()=>{const file=$('sourceFile').files[0];$('sourceFile').value='';void act(()=>loadSource(file));};dropZone('sourceDrop',loadSource);
/* 0.16 DEV: save target (Hub / ComfyUI list / Save as…), remembered in this browser */try{const t=localStorage.getItem('creatorHub.saveTarget');if(['hub','comfy','custom'].includes(t))$('saveSourceTarget').value=t;}catch{}$('saveSourceTarget').onchange=()=>{try{localStorage.setItem('creatorHub.saveTarget',$('saveSourceTarget').value);}catch{}};let lastSavedWorkflow='';$('saveSourceReveal').onclick=()=>void act(async()=>{if(lastSavedWorkflow)await request('workflow/reveal',{path:lastSavedWorkflow});});$('saveSource').onclick=()=>void act(async()=>{const c=current();if(!c.source||c.automatic)throw Error('Előbb tölts be egy saját workflow-t. Egy kész eredmény workflow-ját az Előzményekben a „⟲ Workflow betöltése” gombbal hozhatod vissza, utána itt menthető.');const target=$('saveSourceTarget').value;if(target==='custom')message('A Windows mentési ablaka megnyílt – ha nem látod, nézd meg a tálcán.');const v=await request('workflow/save-source',{source:c.source.workflow||c.source.prompt,name:c.sourceName||'workflow',target});if(v.cancelled){message('Mentés megszakítva.');return;}lastSavedWorkflow=v.path;$('saveSourceReveal').hidden=false;message(['Workflow mentve:',' '+v.path,...(v.target==='comfy'?[' · ','a ComfyUI Workflows listájában az ArtofTomworks_Hub mappában látod (ha nyitva van, frissítsd a listát).']:[]),...(v.listed?[' · ','a Készlettárban is megjelent.']:[])]);});
$('dasiwa').onclick=()=>void act(async()=>inspect(await request('template'),'DaSiWa H3 · bevált alap'));
$('output').onchange=()=>void act(()=>inspect(current().source,current().sourceName,true,$('output').value));
$('chooseImage').onclick=()=>$('imageFile').click();$('imageFile').onchange=()=>{const file=$('imageFile').files[0];$('imageFile').value='';void act(()=>loadImage(file));};dropZone('imageDrop',loadImage);
$('removeImage').onclick=()=>{current().image='';delete current().imageRecipe;delete current().recipeApplyReport;edited();draw();};
/* 0.16 DEV: quick mirror / rotate for the start image (no external editor needed) */
{const box=$('removeImage').parentElement,row=document.createElement('div');row.className='startImageTools';row.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin-top:6px';
 const tool=(label,title,kind)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.title=title;b.onclick=()=>void act(()=>transformStartImage(kind));row.append(b);};
 tool('↔ Tükrözés','A kezdőkép vízszintes tükrözése (bal ↔ jobb)','flipX');tool('↕ Tükrözés','A kezdőkép függőleges tükrözése (fent ↕ lent)','flipY');tool('↺ 90°','Forgatás 90° balra','left');tool('↻ 90°','Forgatás 90° jobbra','right');
 const motionSuggestion=document.createElement('button');
 motionSuggestion.id='startImageMotionSuggestion';
 motionSuggestion.type='button';
 motionSuggestion.textContent='✦ Mozgásjavaslat a képből';
 motionSuggestion.hidden=true;
 motionSuggestion.onclick=()=>{
  capture();
  if(busy||state.mode!=='video'||!current().image)return;
  dispatchEvent(new CustomEvent('creatorhub:assistant-open',{
   detail:{task:'i2v',target:'video',text:current().prompt||'',useStartImage:true}
  }));
 };
 row.append(markNew(motionSuggestion,"video-motion"));
 box.append(row);}
function transformCanvas(img,kind){const w=img.naturalWidth,h=img.naturalHeight,turn=kind==='left'||kind==='right';const cv=document.createElement('canvas');cv.width=turn?h:w;cv.height=turn?w:h;const g=cv.getContext('2d');
 if(kind==='flipX'){g.translate(w,0);g.scale(-1,1);}else if(kind==='flipY'){g.translate(0,h);g.scale(1,-1);}else if(kind==='right'){g.translate(h,0);g.rotate(Math.PI/2);}else if(kind==='left'){g.translate(0,w);g.rotate(-Math.PI/2);}g.drawImage(img,0,0);return cv;}
async function transformHistoryImage(e,kind){const blob=await (await fetch(e.url)).blob(),url=URL.createObjectURL(blob);try{const img=new Image();img.src=url;await img.decode();const cv=transformCanvas(img,kind),png=await new Promise(r=>cv.toBlob(r,'image/png'));
 const suffix={flipX:'tukrozve',flipY:'fejjel_lefele',left:'balra',right:'jobbra'}[kind],name=String(e.filename||'Kep').replace(/\.[^.]+$/,'').slice(0,60)+'_'+suffix;
 const r=await fetch('/api/editor/save',{method:'POST',headers:{'Content-Type':'image/png','X-Editor-Backend':state.backend,'X-Editor-Source':/^[a-f0-9]{32}$/.test(e.id||'')?e.id:'','X-Editor-Name':encodeURIComponent(name),'X-Editor-Width':String(cv.width),'X-Editor-Height':String(cv.height)},body:png}),v=await r.json();if(!r.ok)throw Error(v.error||'A mentés nem sikerült.');
 message([{flipX:'Tükrözött másolat elmentve az Előzményekbe (az eredeti megmaradt):',flipY:'Fejjel lefelé tükrözött másolat elmentve az Előzményekbe (az eredeti megmaradt):',left:'Balra forgatott másolat elmentve az Előzményekbe (az eredeti megmaradt):',right:'Jobbra forgatott másolat elmentve az Előzményekbe (az eredeti megmaradt):'}[kind],' '+v.path]);await historyUI?.refresh?.();}finally{URL.revokeObjectURL(url);}}
async function transformStartImage(kind){const c=current();if(!c.image)throw Error('Nincs kezdőkép. Előbb tölts be egyet.');
 const img=new Image();img.src=c.image;await img.decode();const w=img.naturalWidth,h=img.naturalHeight,turn=kind==='left'||kind==='right';
 const cv=document.createElement('canvas');cv.width=turn?h:w;cv.height=turn?w:h;const g=cv.getContext('2d');
 if(kind==='flipX'){g.translate(w,0);g.scale(-1,1);}else if(kind==='flipY'){g.translate(0,h);g.scale(1,-1);}else if(kind==='right'){g.translate(h,0);g.rotate(Math.PI/2);}else if(kind==='left'){g.translate(0,w);g.rotate(-Math.PI/2);}
 g.drawImage(img,0,0);const type=/^data:image\/(jpeg|webp)/.exec(c.image)?.[0]?.slice(5)||'image/png';c.image=cv.toDataURL(type,0.95);delete c.sceneOrigin;
 if(turn&&$('followOrientation').checked)[c.width,c.height]=[c.height,c.width];
 edited();draw();message([{flipX:'Kezdőkép vízszintesen tükrözve.',flipY:'Kezdőkép függőlegesen tükrözve.',left:'Kezdőkép 90°-kal balra forgatva.',right:'Kezdőkép 90°-kal jobbra forgatva.'}[kind],...(turn&&$('followOrientation').checked?[' ','A méretet is megfordítottam ('+c.width+' × '+c.height+').']:[])]);}

$('loraSearch').oninput=renderLoras;$('showDisabled').onchange=renderLoras;
$('randomSeed').onclick=()=>{const a=new Uint32Array(1);crypto.getRandomValues(a);$('seed').value=a[0];capture();current().seedMode='increment';draw();edited();};
function collectCurrentPlan(){capture();return buildPlan(current(),state.mode,{interactive:true});}
function videoStepSource(){
 const c=current(),steps=c.controls.sampling?.steps;
 if(c.modelRecommendation?.values?.steps===steps&&Number.isInteger(steps))return 'modellajánlás';
 return samplingGuard?.summary()||'kézi beállítás';
}
async function openModelTrial(id,options){
 const t=await import('./model-trial-ui.mjs');
 modelTrial??=t.createTrial({request,collectPlan:collectCurrentPlan,automatic:automaticUI,state:()=>state,current,notify:message,isBusy:()=>busy||active()||nodeUpdating,
  onQueued:()=>{dispatchEvent(new Event('creatorhub:generation-start'));void generationActions?.init?.();},
  onChosen:({modelId,steps})=>{
   if(current().automatic?.id===modelId)(current().controls.sampling||={}).steps=steps;
   edited();draw();
  }});
 return options?modelTrial.restart(id,options):modelTrial.open(id);
}
function openCreationPlanAdvice(){
 void import('./creative-advice-ui.mjs').then(ui=>ui.openCreativeAdvice({title:'Terv átnézése MI-vel',request,notify:message,
  promptLabel:'Mit szeretnél összehasonlítani?',
  onlineLoras:query=>({query,families:[automaticUI?.selectedModel()?.family]}),
  async task(model,question){
   const plan=collectCurrentPlan(),c=current(),p=plan.payload;
   return ui.advice(request,model,'plan',{
    model:automaticUI?.selectedModel()?.name||c.sourceName,
    video:plan.video,prompt:p.prompt,width:p.width,height:p.height,duration:p.duration,steps:p.controls?.sampling?.steps,
    cfg:p.controls?.sampling?.cfg,sampler:p.controls?.sampling?.sampler,
    startImage:!!p.image,loras:[...(p.controls?.loras||[]),...(p.controls?.addedLoras||[])].filter(l=>l.on).map(({name,strength})=>({name,strength}))
   },question);
  }
 })).catch(error=>message(error.message,true));
}
function videoStepModel(){
 const c=current(),info=c.info;
 if(state.mode!=='video'||!info?.samplingFields?.some(field=>field.control==='steps'))return null;
 return automaticUI?.selectedModel()||{
  id:info.sourceHash+'|'+info.output,
  name:info.models?.filter(Boolean).join(' + ')||c.sourceName,
  family:info.videoFamily==='ltx'?'ltx':'h3'
 };
}
const videoStepShortcut=document.createElement('button');
videoStepShortcut.type='button';
videoStepShortcut.textContent='✦ Videós lépésszám ajánlása';
videoStepShortcut.className='videoStepShortcut';
videoStepShortcut.hidden=true;
videoStepShortcut.onclick=()=>{if(!videoStepShortcut.disabled)openVideoStepAdvice();};
const stepControls=document.createElement('div');
$('stepsLabel').before(stepControls);
stepControls.append($('stepsLabel'),videoStepShortcut);

function openVideoStepAdvice(){
 void import('./creative-advice-ui.mjs').then(({openStepAdvice})=>openStepAdvice({request,notify:message,
  getPlan(){
   capture();
   const c=current(),model=videoStepModel();
   if(!model)throw Error('A lépésszám ennél a workflow-nál nem állítható.');
   return {model,steps:Number($('steps').value),source:videoStepSource(),prompt:positivePrompt(c,state.mode),
    width:c.width,height:c.height,duration:c.duration,negative:c.negative,
    sampling:c.controls.sampling,startImage:!!c.image&&c.useImage!==false,twoStage:!!c.info.twoStage,
    loras:[...(c.controls.loras||[]),...(c.controls.addedLoras||[])].filter(row=>row.on&&!row.stripRemoved).map(({name,strength})=>({name,strength}))};
  },
  trial:current().automatic?function(value,plan){
   if(busy||active()||state.mode!=='video'||automaticUI?.selectedModel()?.id!==plan.model.id)throw Error('A terv időközben megváltozott.');
   return openModelTrial(plan.model.id,{steps:[plan.steps,value],plan:collectCurrentPlan()});
  }:undefined,
  apply(value,plan){
   if(busy||active()||videoStepModel()?.id!==plan.model.id)throw Error('A terv időközben megváltozott.');
   $('steps').value=value;
   $('steps').dispatchEvent(new Event('change',{bubbles:true}));
  }
 })).catch(error=>message(error.message,true));
}
function collectGroupPlan(prompts,model){
 capture();
 return buildPlan({...current(),...prompts},state.mode,{group:true,groupFamily:model?.family||''});
}
let groupPromptUndo=null;
const undoGroupPrompt=document.createElement('button');
undoGroupPrompt.type='button';
undoGroupPrompt.textContent='Prompt átvitelének visszavonása';
undoGroupPrompt.hidden=true;

function refreshGroupPromptUndo(){
 const snapshot=groupPromptUndo;
 const c=current();
 undoGroupPrompt.hidden=!snapshot||snapshot.mode!==state.mode||
  c.prompt!==snapshot.applied.prompt||c.negative!==snapshot.applied.negative;
}
function transferGroupPrompt(mode,applied){
 $('positivePromptField').after(undoGroupPrompt);
 capture();
 const c=state[mode];
 groupPromptUndo={mode,applied:{prompt:applied.prompt,negative:applied.negative},previous:{prompt:c.prompt,negative:c.negative}};
 Object.assign(c,applied);
 state.mode=mode;
 draw();edited();
}
async function continueGroupInSingle(mode,values,modelId){
 return act(async()=>{
  transferGroupPrompt(mode,values);
  if(modelId)await automaticUI.select(modelId,{strict:true});
  message('A kör beállításai átkerültek az egymodelles Alkotásba. Generálás még nem indult.');
 });
}
async function startVideoFromHistory(entry){
 const group=window.creatorHubMultiModel;
 let reopen=false;
 await act(async()=>{
  const response=await fetch(entry.url);
  if(!response.ok)throw Error('A kép nem érhető el.');
  const blob=await response.blob();
  if(group?.groupModels()&&state.mode!=='video'){
   if(!group.closeGroup())return;
   reopen=true;
  }
  document.querySelector('.roundDialog[open]')?.close();
  switchCreationMode('video');
  await loadImage(new File([blob],entry.filename,{type:blob.type}));
  draw();save();
  message('A kép videókezdőképként betöltve. Válassz videómodellt és promptot; generálás még nem indult.');
 });
 if(reopen)await group.open({allowCustom:true});
}
undoGroupPrompt.onclick=()=>{
 capture();
 refreshGroupPromptUndo();
 if(undoGroupPrompt.hidden)return;
 Object.assign(current(),groupPromptUndo.previous);
 groupPromptUndo=null;
 draw();edited();
 $('prompt').focus();
};
/* 0.16 DEV: a terv egy adott módhoz (pl. a Kép fül állapotából, miközben a Videó fül látszik) – a felület mezőinek visszaolvasása nélkül */
/* 0.16 DEV: 🔊 hangterv – csak hangot is adó modellnél kerül a promptba */function audioCapable(c){if(!c)return false;if(c.automatic?.id){const m=automaticUI?.inventory?.()?.models?.find(x=>x.id===c.automatic.id);return audioCapableFamily(m?.family);}return workflowHasAudio(c.source);}
function soundExtraFor(c){return c?.soundPlan?.enabled&&audioCapable(c)?soundPlanText(c.soundPlan):'';}
function positivePrompt(c,mode,prompt=c.prompt,groupFamily){
 const audio=groupFamily===undefined?soundExtraFor(c):c.soundPlan?.enabled&&audioCapableFamily(groupFamily)?soundPlanText(c.soundPlan):'';
 return mode==='video'?continuityPrompt(prompt,c.motion,audio,c.continuity,hasActiveVideoStart(c)):prompt;
}
window.creatorHubSoundText=()=>{const c=current(),models=window.creatorHubMultiModel?.groupModels();return state.mode!=='video'?'':models?(c.soundPlan?.enabled&&models.some(model=>audioCapableFamily(model.family))?soundPlanText(c.soundPlan):''):soundExtraFor(c);};
function buildPlan(c,mode,{interactive=false,group=false,groupFamily}={}){if(mode==='video'&&normalizeContinuity(c.continuity).start){
 if(!hasActiveVideoStart(c))throw Error(START_IMAGE_REQUIRED);
 if(!group&&!c.automatic&&!c.info?.needsImage)throw Error('A kezdőkép használatához válassz képből videó workflow-t.');
}if(c.blockedModel)throw Error(c.blockedModel.reason);if(!c.source&&!group)throw Error('Válassz modellt az automatikus alkotáshoz, vagy tölts be saját workflow-t.');if(!c.prompt.trim()){if(interactive)$('prompt').focus();throw Object.assign(Error('Írj pozitív promptot az indításhoz.'),{field:'prompt'});}/* 0.17: automatikus módban a szerver a useImage szerint újraépít – a régi (képes) terv nem követelhet kezdőképet */if(c.info?.needsImage&&!c.image&&!c.automatic&&!group){if(interactive)$('imageDrop').scrollIntoView({block:'center'});throw Error('Húzz be egy kezdőképet.');}const automatic=group||!!c.automatic;const common={memoryProfile:state.memoryProfile||'auto',h3Acceleration:mode==='video'?(c.h3Acceleration||'standard'):'standard',previewProfile:c.previewProfile||'balanced',projectName:c.projectOverride||state.projectName,backend:state.backend,...(mode==='video'?{sceneOrigin:c.sceneOrigin,sceneIntent:{prompt:c.prompt,motion:c.motion||{enabled:false},continuity:normalizeContinuity(c.continuity)}}:{}),prompt:positivePrompt(c,mode,c.prompt,groupFamily),negative:c.negative,width:c.width,height:c.height,duration:c.duration,image:c.useImage===false?'':c.image,controls:c.controls,count:c.count??1,seedMode:c.seedMode||'increment',seedStep:c.seedStep??1};return structuredClone({mode:automatic?'automatic':'workflow',video:mode==='video',payload:automatic?{...common,...c.automatic,sampling:c.controls.sampling,seed:c.seed,useImage:c.useImage!==false&&!!c.image,...(mode==='image'&&c.character?.enabled&&c.character.image?{character:{image:c.character.image,weight:c.character.weight??0.9}}:{})}:{...common,seed:c.seed,source:c.source,output:c.info.output}});}
async function prepareCurrent(){const plan=collectCurrentPlan(),c=current();message('Ellenőrzés és előkészítés…');const r=await request(plan.mode==='automatic'?'automatic/prepare':'prepare',plan.payload);displayRun(r);c.prepared=true;c.preparedRunId=r.id;c.preparedTiming={seconds:r.jobs[0].seconds,frames:r.jobs[0].frames,fps:r.jobs[0].fps};bench?.summary();save();message('Előkészítve: '+r.jobs.length+' '+(state.mode==='video'?'videó':'kép')+' · '+c.width+' × '+c.height+(state.mode==='video'?' · tényleges hossz '+r.jobs[0].seconds.toFixed(3)+' mp':'')+'. Még nem indult generálás.'+(r.resourcePolicy?' Memória: '+({low:'Kímélő',high:'Nagy'}[r.resourcePolicy.effective]||'eredeti')+'. '+[...r.resourcePolicy.applied,...r.resourcePolicy.notes].join(' · '):''));}
$('prepare').onclick=()=>void act(prepareCurrent);
/* 0.16 DEV: több videó egyszerre → rövid kérdés (kikapcsolható: „Ne kérdezze többet”, visszakapcsolás a ⚙ Beállításokban). */
function videoCountAsk(){try{return localStorage.getItem('creatorHub.askVideoCount')!=='off';}catch{return true;}}
function confirmVideoCount(){const c=current(),n=Number(c.count)||1;if(state.mode!=='video'||n<2||!videoCountAsk())return Promise.resolve(true);
 return new Promise(resolve=>{const d=document.createElement('dialog');d.className='studioDialog videoCountDialog';const h=document.createElement('h2'),p=document.createElement('p'),est=[...document.querySelectorAll('.generationFooter *')].find(e=>!e.children.length&&/^Becsült sorozatidő/.test(e.textContent||'')),row=document.createElement('div'),all=document.createElement('button'),one=document.createElement('button'),cancel=document.createElement('button'),lab=document.createElement('label'),chk=document.createElement('input');
  h.append(document.createTextNode(String(n)+' '),Object.assign(document.createElement('span'),{textContent:'videót indítasz.'}));p.append(Object.assign(document.createElement('span'),{textContent:'Biztosan ennyit szeretnél? A darabszám a képekről maradhatott itt.'}));if(est){p.append(' ');p.append(Object.assign(document.createElement('span'),{textContent:est.textContent}));}
  all.type=one.type=cancel.type='button';all.append(Object.assign(document.createElement('span'),{textContent:'Mind'}),' '+n);one.textContent='Csak 1';one.className='primary';cancel.textContent='Mégse';chk.type='checkbox';lab.className='check';lab.append(chk,Object.assign(document.createElement('span'),{textContent:'Ne kérdezze többet'}));row.className='inline';row.append(one,all,cancel);d.append(h,p,row,lab);document.body.append(d);
  let answered=false;const done=v=>{if(answered)return;answered=true;if(chk.checked){try{localStorage.setItem('creatorHub.askVideoCount','off');}catch{}}d.close();d.remove();resolve(v);};
  one.onclick=()=>{c.count=1;if($('count'))$('count').value='1';edited();draw();done(true);};all.onclick=()=>done(true);cancel.onclick=()=>done(false);d.addEventListener('cancel',e=>{e.preventDefault();done(false);});d.showModal();one.focus();});}
async function startCurrent({sceneDirect=false}={}){/* 0.17: előző kör „Több modellel” volt → kérdés */{/* 0.17.1: a „⧉ Több modellel” kapcsoló dönt – bekapcsolva a kijelölt modellekkel indul, kérdés nélkül */const mm=window.creatorHubMultiModel;if(!sceneDirect&&mm?.isOn?.()){setTimeout(()=>void mm.run(),0);return;}}/* 0.16 DEV: eltérés a mentett lépésszámtól/CFG-től → kérdés */if(samplingGuard&&!(await samplingGuard.confirmStart()))return;if(!(await confirmVideoCount()))return;/* 0.16 DEV: ottfelejtett kezdőkép? */const anchor=state.mode==='video'&&normalizeContinuity(current().continuity).start;const imgChoice=!sceneDirect&&startImageGuard&&!anchor?await startImageGuard.confirm():'with';if(imgChoice==='cancel')return;const skipImage=imgChoice==='without',c0=current();if(skipImage){c0.useImage=false;c0.prepared=false;}try{if(!current().prepared||!run||current().preparedRunId!==run.id)await prepareCurrent();message('Generálás indítása…');const c=current(),reservation={seed:c.seed,seedMode:c.seedMode,seedStep:c.seedStep??1,count:run.jobs.length};displayRun(await request('start',{id:run.id,contextKey:run.contextKey}));if(advanceSeriesSeed(c,reservation))draw();if(!skipImage)startImageGuard?.markUsed();}finally{if(skipImage){c0.useImage=true;c0.prepared=false;}}current().prepared=false;bench?.summary();save();$('monitor').scrollIntoView({behavior:'smooth',block:'start'});return true;}
$('start').onclick=()=>void act(startCurrent);
/* 0.17.1: egy leállítás mindenre – a futó kép és a több modelles kör várakozó része is megáll; a hiányzók a „Hiányzók folytatása” gombbal pótolhatók */
$('stop').onclick=()=>void act(async()=>{let queued=null;try{queued=(await request('generation/stop',{all:true,cancel:true}))?.run||null;}catch{}if(run&&run.jobs?.some(j=>activeStates.includes(j.state)))displayRun(await request('stop',{id:run.id,cancel:true}));else if(queued)displayRun(queued);message(run?.error||'Leállítva. A hiányzó képeket a „Hiányzók folytatása” gombbal pótolhatod.');});
$('stopAfter').onclick=()=>void act(async()=>{const value=await request('generation/stop',{cancel:false});if(value.run)displayRun(value.run);message('Az aktuális kép vagy videó befejeződik és mentődik. Utána a teljes várakozó sor szünetel.');});
$('resumeRun').onclick=()=>void act(async()=>{/* 0.17: előbb a félbemaradt kör (minden modell), kérdés nélkül */if(stuckRound.length){const ids=stuckRound.map(e=>e.id);await request('generation/resume',{ids});stuckRound=[];message('Folytatás: a hiányzó képek elkészülnek.');return;}if(current().preparedRunId!==run?.id)throw Error('A beállítások közben változtak. Indítsd újra a generálást; a kész képek megmaradnak.');displayRun(await request('start',{id:run.id,contextKey:run.contextKey,retry:true}));});
$('exportWorkflow').onclick=()=>void act(async()=>{if(current().preparedRunId!==run?.id)throw Error('A beállítások változtak. Készítsd elő újra a workflow-t.');const out=await request('export',{id:run.id});if(out.files.length>1){const {renderZip}=await import('/render-model.mjs');const blob=renderZip(out.files),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='CreatorHub_Sorozat_JSON.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}else download('CreatorHub_'+(state.mode==='video'?'Video':'Image')+(out.files[0].name.endsWith('.api.json')?'.api.json':'.json'),out.files[0].content);});
$('resultImage').style.cursor='zoom-in';$('resultImage').tabIndex=0;$('resultImage').setAttribute('role','button');$('resultImage').title='Kép nagyítása · bezárás a kép mellé kattintva vagy Escape-pel';$('resultImage').onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();$('resultImage').click();}};$('resultImage').onclick=()=>{const e=viewedResult;if(e)historyUI.show(resultHistoryEntry(e),currentResultGallery());};
$('deletePreview').onclick=()=>void act(async()=>{if(viewedResult)await historyUI.remove({id:viewedResult.m.historyId,filename:viewedResult.m.filename});});
$('large').onclick=()=>{const expanded=$('monitor').classList.toggle('expanded');$('large').textContent=expanded?'Vissza a műhelyhez ⤡':'Nagy nézet ⤢';};document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('monitor').classList.contains('expanded'))$('large').click();});
$('compareResults').onclick=()=>{const entries=resultEntries.filter(e=>compareSelection.has(e.key));if(entries.length<2)return;$('compareItems').replaceChildren();for(const e of entries){const box=document.createElement('article'),title=document.createElement('h3');title.textContent=e.j.number+'. változat · seed '+e.j.seed;const preview=document.createElement(e.video?'video':'img');preview.src=e.url;if(e.video){preview.controls=true;preview.playsInline=true;preview.loop=$('compareLoop').checked;preview.playbackRate=Number($('compareSpeed').value);}else preview.alt=title.textContent;box.append(title,preview);$('compareItems').append(box);}$('compareDialog').showModal();};
const comparisonVideos=()=>[...$('compareItems').querySelectorAll('video')];$('compareClose').onclick=()=>{comparisonVideos().forEach(v=>v.pause());$('compareDialog').close();};$('compareDialog').addEventListener('close',()=>comparisonVideos().forEach(v=>v.pause()));$('comparePlay').onclick=()=>{const list=comparisonVideos(),pause=list.some(v=>!v.paused);for(const v of list)if(pause)v.pause();else void v.play().catch(()=>{});};$('compareSpeed').onchange=()=>comparisonVideos().forEach(v=>v.playbackRate=Number($('compareSpeed').value));$('compareLoop').onchange=()=>comparisonVideos().forEach(v=>v.loop=$('compareLoop').checked);
$('saveProject').onclick=()=>{capture();download('CreatorHub_Project.json',JSON.stringify(state,null,2));};$('loadProject').onclick=()=>$('projectFile').click();
async function restore(raw){if(raw.schema!=='artoftomworks.creator-hub.project'||!['image','video'].includes(raw.mode))throw Error('Ez nem Creator Hub projekt.');state={...state,...raw,workspaceId:/^[a-f0-9-]{36}$/.test(raw.workspaceId||'')?raw.workspaceId:crypto.randomUUID()};/* Creator Hub 2026-12-01 (6): a modellenkénti beállítások portfüggetlen kulccsal, még a modell beolvasása előtt */state.modelSamplingProfiles=normalizeProfileKeys(state.modelSamplingProfiles);for(const mode of ['image','video'])state[mode]={...blank(),...raw[mode],prepared:false,recipeReading:false};for(const mode of ['image','video'])if(state[mode].seedMode==='fixed'&&/seedhez Azonos seed/.test(state[mode].recipeApplyReport||''))state[mode].seedMode='increment';draw();tools();layoutUI?.restore();if(current().source&&!current().automatic)await inspect(current().source,current().sourceName,false,current().info?.output);save();}
$('projectFile').onchange=()=>void act(async()=>{const file=$('projectFile').files[0];if(file.size>64*1024**2)throw Error('Túl nagy projekt.');await restore(JSON.parse(await file.text()));});
$('addTool').onclick=()=>{const name=prompt('Az eszköz neve:');if(!name?.trim())return;state.tools.push({name:name.trim().slice(0,80),url:''});tools();save();};
function favoriteChanged(item){const norm=s=>s.replaceAll('\\','/').toLowerCase();for(const mode of ['image','video'])for(const l of state[mode].catalog?.loras||[])if(l.localId===item.id||item.path&&norm(item.path).endsWith('/'+norm(l.name)))l.favorite=item.favorite;automaticUI?.favoriteChanged(item);bench?.render();libraryUI?.favoritesChanged();}
async function showLoraTriggers(item){try{const d=await request('library/detail?id='+encodeURIComponent(item.id));const words=(d.triggers||[]).filter(Boolean);if(!words.length)return;const box=$('message');const wrap=document.createElement('span');wrap.className='loraTriggers';const lbl=document.createElement('span');lbl.textContent='Kulcsszó a promptba:';wrap.append(' ',lbl);
 for(const w of words){const b=document.createElement('button');b.type='button';b.className='goToLink';b.textContent='+ '+w;b.dataset.i18nIgnore='';b.setAttribute('data-i18n-ignore','');b.title='Hozzáadja a prompt végéhez';b.onclick=()=>{const p=$('prompt');if(!p)return;const cur=p.value.trim();if(cur.toLowerCase().includes(w.toLowerCase())){b.disabled=true;return;}p.value=cur?(cur.replace(/[,\s]+$/,'')+', '+w):w;p.dispatchEvent(new Event('input',{bubbles:true}));p.dispatchEvent(new Event('change',{bubbles:true}));b.disabled=true;b.textContent='✓ '+w;};wrap.append(' ',b);}
 box.append(wrap);}catch{}}
async function openMultiLora(){const [m,mm]=await Promise.all([import('./multi-lora-ui.mjs'),import('./multi-model-ui.mjs')]);m.createMultiLoraUI({current,models:()=>automaticUI?.models?.()||[],chosenIds:()=>mm.loadLast(state.mode==='video'?'video':'image')?.models||[],activeFamily:()=>bench?.selectedFamily(),edited,render:renderLoras,isBusy:()=>busy,translate:translateText}).open();}
window.addEventListener('creatorhub:multimodel',()=>{try{renderLoras();}catch{}});
/* 0.17.1: ✦ LoRA-ajánlás – közös belépő (LoRA-k fül és a csoportos ablak családonkénti blokkja) */
function addTriggerToPrompt(w){const p=$('prompt');if(!p)return;const cur=p.value.trim();if(cur.toLowerCase().includes(String(w).toLowerCase()))return;p.value=cur?(cur.replace(/[,\s]+$/,'')+', '+w):w;p.dispatchEvent(new Event('input',{bubbles:true}));}
async function openLoraSuggestFor(family,after=()=>{},group=null){if(!family){message('Előbb válassz modellt – a LoRA-ajánláshoz tudni kell a modellcsaládot.',true);return;}capture();const [ui,mlu,rv]=await Promise.all([import('./lora-suggest-ui.mjs'),import('./multi-lora-ui.mjs'),import('./ai-review-ui.mjs').catch(()=>null)]);
 const targets=(group?.models||[automaticUI?.selectedModel()]).filter(m=>m?.family===family);
 async function prepareTrial(target,p){
  if(busy||active()||nodeUpdating)throw Error('Várd meg az aktuális művelet végét.');
  const {trialStrengths}=await import('./lora-grid.mjs');
  const {nearestSize}=await import('./settings.mjs');
  const strengths=trialStrengths(p.strength);
  const plan=group?collectGroupPlan(group.prompts()):collectCurrentPlan();
  const payload=plan.payload,video=plan.video;
  const original=group?.requestedSize?.()||payload;
  const size=video?nearestSize(original.width*.6,original.height*.6):nearestSize(original.width,original.height);
  const selected=await automaticUI.planFor(target,size);
  const seed=payload.seed===-1||payload.seedMode==='random'?crypto.getRandomValues(new Uint32Array(1))[0]:payload.seed;
  const duration=video?Math.min(3,Number(payload.duration)||3):undefined;
  const rows=[{name:p.name,on:true,strength:p.strength,clip:null}];
  Object.assign(payload,size,{id:target,seed,seedMode:'fixed',count:1,
    sampling:selected.sampling,controls:{...selected.controls,seed,addedLoras:rows}});
  if(video)payload.duration=duration;
  delete payload.sceneOrigin;
  return {model:selected.model.name,...size,duration,seed,strengths,
   async start(){
    if(busy||active()||nodeUpdating)throw Error('Várd meg az aktuális művelet végét.');
    await request('generation/lora-grid',{plan,lora:p.name,strengths,seed,videoTrial:video});
    dispatchEvent(new Event('creatorhub:generation-start'));
    void generationActions?.init?.();
   }};
 }
 const strengthKey=(target,name)=>JSON.stringify([state.backend,target,name]);
 const savedStrength=(target,name)=>state.ltxLoraStrengths?.[strengthKey(target,name)];
 const saveStrength=(target,name,value)=>{
  (state.ltxLoraStrengths||={})[strengthKey(target,name)]=value;
  save();
 };
 await ui.openLoraSuggest({request,targets,savedStrength,saveStrength,prepareTrial,prompt:positivePrompt(current(),state.mode,group?group.prompt():current().prompt),family,familyLabel:familyName(family),backend:state.backend,model:rv?.advisorModel?.()||'',translate:translateText,notify:message,onTrigger:group?.onTrigger||addTriggerToPrompt,
  onAdd:p=>{if(busy)throw Error('Egy beállítás frissítése még folyamatban van.');const row=mlu.addLoraRow(current(),p.name,family,bench?.selectedFamily());row.strength=p.strength;edited();renderLoras();libraryUI?.contextChanged?.();after();}});}
window.creatorHubLoraSuggest=()=>{
 if(busy)return;
 const family=bench?.selectedFamily()||automaticUI?.selectedModel()?.family;
 return openLoraSuggestFor(family).catch(error=>message(error.message,true));
};
/* 0.17.1: ▶ Most fut – a futó terv modellje és LoRA-i a sáv alatt */setTimeout(()=>{if(!$('activeAccessories')||new URLSearchParams(location.search).has('library'))return;void import('./now-running-ui.mjs').then(m=>{m.installStopDock({translate:translateText,notify:(t,err)=>message(t,!!err)});return m;}).then(m=>m.installNowRunning({anchor:()=>$('activeAccessories'),strip:()=>$('activeLoras'),familyName,translate:translateText,modelFamily:name=>{const b=String(name).toLowerCase();return (automaticUI?.models?.()||[]).find(x=>String(x.name).split(/[\\/]/).pop().toLowerCase()===b)?.family||null;}})).catch(e=>console.warn('now-running',e));},1500);
async function useAsset(item){
 if(busy)throw Error('Egy beállítás frissítése még folyamatban van.');
 if(item.kind==='workflow'){busyUI(true);try{const value=await request('library/workflow',{id:item.id});await inspect(value.source,item.name);}finally{busyUI(false);}return;}
 if(['checkpoint','diffusion'].includes(item.kind)){busyUI(true);try{await automaticUI.useAsset(item);}finally{busyUI(false);}return;}
 const c=current();if(c.blockedModel)throw Error(c.blockedModel.reason);if(!c.source)throw Error('Előbb válassz egy modellt az Alkotás résznél.');
 busyUI(true);try{if(!c.automatic)await bench.catalog();const added=await bench.useAsset(item);draw();save();message(added==='parked'?'LoRA hozzáadva „◐ Vár” állapotban: a hozzá illő modelleknél lép életbe (több modelles generáláskor).':'LoRA hozzáadva a generáláshoz.');}finally{busyUI(false);}
 /* 0.17.1: a LoRA kulcsszavai – egy kattintással a prompt végére (enélkül sok LoRA alig hat) */void showLoraTriggers(item);
}
const modelsOnly=new URLSearchParams(location.search).has('models');const libraryOnly=new URLSearchParams(location.search).has('library')||modelsOnly;if(!libraryOnly)layoutUI=createWorkspaceUI({$,getState:()=>state,isReady:()=>restoredDraft,save,notify:message,onPoseApply:text=>{if(busy)return;capture();const c=current();if(c.studioApplied&&c.prompt.includes(c.studioApplied))c.prompt=c.prompt.replace(c.studioApplied,'').trim();if(c.studioApplied)c.studioText=c.studioApplied;if(text){c.studioText=text;c.studioApplied=text;c.prompt=[c.prompt,text].filter(Boolean).join('\n\n');}else delete c.studioApplied;edited();draw();},onPoseRemove:()=>{if(busy)return;capture();const c=current();if(c.studioApplied&&c.prompt.includes(c.studioApplied))c.prompt=c.prompt.replace(c.studioApplied,'').trim();delete c.studioApplied;delete c.studioText;edited();draw();}});if(!libraryOnly){
 continuityUI=createVideoContinuity({
  getState:()=>state,getPrompt:()=>window.creatorHubMultiModel?.groupPrompt()??$('prompt').value,
  getSound:()=>window.creatorHubSoundText?.()||'',onChange:edited
 });
 $('positivePromptField').after(continuityUI.element);
}
if(!libraryOnly)motionUI=createMotionUI({$,getState:()=>state,current,capture,edited,save,getPrompt:()=>window.creatorHubMultiModel?.groupPrompt()??$('prompt').value,getEffectivePrompt:base=>continuityPrompt(base,current().motion,window.creatorHubSoundText?.()||'',current().continuity,hasActiveVideoStart(current())),isBusy:()=>busy,notify:message});if(!libraryOnly)activeModelUI=createActiveModelUI({$,current,inventory:()=>automaticUI?.inventory(),request,onChoose:()=>(layoutUI.open||layoutUI.select)('models')});if(!libraryOnly)bench=createWorkbench({$,current,getState:()=>state,request,act,edited,capture,save,renderLoras,draw,notify:message,onFavorite:favoriteChanged,samplingInfo:()=>{const r=samplingGuard?.summary()||'';showHint();viewMode?.refresh();return r;}});
$('openLibrary').onclick=()=>{$('library').open=true;};if(libraryOnly){document.body.classList.add('libraryOnly');$('library').open=true;}
/* 0.16 DEV: 👤 profil menü */void Promise.all([import('./profile-gate.mjs'),import('./i18n-ui.mjs').catch(()=>null)]).then(([m,i])=>m.createProfileMenu({notify:message,translate:i?.translateText||(t=>t)})).catch(e=>console.warn('profiles',e));
/* 0.16 DEV: 🙈 vészkapcsoló */void Promise.all([import('./privacy-ui.mjs'),import('./i18n-ui.mjs').catch(()=>null)]).then(([m,i])=>m.createPrivacy({translate:i?.translateText||(t=>t)})).catch(e=>console.warn('privacy',e));
if(!libraryOnly)import('./header-menu.mjs').then(m=>m.installHeaderMenu()).catch(e=>console.warn('header-menu',e));
if(!libraryOnly)import('./layout-mode-ui.mjs').then(m=>m.createLayoutMode()).catch(e=>console.warn('layout-mode',e));
if(!libraryOnly)import('./view-mode-ui.mjs').then(m=>{viewMode=m.createViewMode({$,current,getState:()=>state,model:()=>automaticUI?.selectedModel?.(),onSimple:()=>{const sel=document.querySelector('.dockTabs [aria-selected="true"]');if(sel&&['tab-control','tab-reference','tab-assets','tab-pose','tab-tools','tab-advanced','tab-engine'].includes(sel.id))layoutUI?.select('history');}});}).catch(e=>console.warn('view-mode',e));
if(!libraryOnly)import('./guard-ui.mjs').then(m=>{samplingGuard=m.createSamplingGuard({$,current,getState:()=>state,model:()=>automaticUI?.selectedModel?.(),edited,draw,onTrial:id=>void openModelTrial(id).catch(error=>message(error.message,true))});bench?.summary();}).catch(e=>console.warn('guard-ui',e));
if(!libraryOnly){automaticUI=createAutomaticUI({$,current,state:()=>state,request,act,capture,edited,draw,save,notify:message,renderLoras});/* 0.16 DEV: MI-ellenőrzés indítás előtt */try{createPreflightUI({$,current,mode:()=>state.mode,model:()=>automaticUI?.selectedModel?.(),stepSource:videoStepSource,onStepAdvice:openVideoStepAdvice,onPlanAdvice:openCreationPlanAdvice,isBusy:()=>nodeUpdating||busy||active()});}catch(e){console.warn('preflight',e);}/* loaded dynamically: an older server without this file must not break the page */{/* 0.16 DEV: ▦ Rács for the current history filter */const hb=document.createElement('button');hb.type='button';hb.textContent='▦ Rács';hb.title='Az Előzmények jelenlegi szűrésének képei táblázatban: sorok a modellek, oszlopok a seedek';hb.onclick=()=>void import('./grid-ui.mjs').then(m=>m.openGrid({compact:true,query:historyUI?.query?.()||'',title:($('historyProject')?.value||$('historySearch')?.value||'Előzmények'),request,notify:message})).catch(e=>message(e.message,true));$('historyRefresh')?.before(markNew(hb,'grid-navigation'));/* 0.16 DEV: 🎞 Storyboard */{const sbBtn=document.createElement('button');sbBtn.type='button';sbBtn.id='storyboardButton';sbBtn.textContent='🎞 Storyboard';sbBtn.title='Jelenetek megtervezése kulcsképekkel, mielőtt videó készül';document.querySelector('.mobileViewToggle')?.before(sbBtn);let sbUI=null;
 /* 0.16 DEV: „Ugyanez, csak…” – egy kattintásos változtatások a megjelenített eredményen (képnél). A prompt a szokásos módon látható és átírható marad. */
 {const TWEAKS=[['↻ Még egy ilyen','',true],['☀ Világosabb','brighter, well lit, soft daylight'],['🌑 Sötétebb, hangulatosabb','darker, moody low-key lighting'],['🔍 Közelebbről','close-up shot, fine details'],['🌙 Este','at night, evening atmosphere, warm city lights'],['📐 Más szögből','different camera angle, low angle wide shot',true]];
  const strip=p=>{let v=String(p||'');for(const [,t] of TWEAKS)if(t)v=v.split(', '+t).join('');return v.trim();};
  const bar=document.createElement('div');bar.id='tweakBar';bar.className='tweakBar';const label=document.createElement('span');label.className='tweakLabel';label.textContent='Ugyanez, csak…';bar.append(label);
  const st=document.createElement('style');st.textContent='.tweakBar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0}.tweakBar[hidden]{display:none}.tweakBar .tweakLabel{font-size:13px;color:#a8beca;margin-right:2px}.tweakBar button{min-height:28px;padding:2px 10px;font-size:13px;margin:0;width:auto}';document.head.append(st);
  for(const [name,text,newSeed] of TWEAKS){const b=document.createElement('button');b.type='button';b.textContent=name;b.title=text?'+ „'+text+'”':'Ugyanaz a prompt, új seed';b.onclick=()=>{try{capture();const c=current(),seed=viewedResult?.j?.seed;c.prompt=strip(c.prompt)+(text?', '+text:'');$('prompt').value=c.prompt;if(newSeed)$('randomSeed').click();else if(Number.isFinite(Number(seed))){c.seed=Number(seed);c.controls.seed=c.seed;$('seed').value=c.seed;}edited();draw();
    if($('start').disabled){message(['A változtatás beállítva.',' ','Amint a mostani generálás végez, indítsd el a Generálás indítása gombbal.']);return;}$('start').click();}catch(e){message(e.message,true);}};bar.append(b);}
  {/* 0.16 DEV: 💡 Ötletnek */const ib=document.createElement('button');ib.type='button';ib.textContent='💡 Ötletnek';ib.title='Ez a kép és a prompt felírása az Ötlettárba, későbbre';ib.onclick=()=>{if(!viewedResult)return;dispatchEvent(new CustomEvent('creatorhub:idea-capture',{detail:{text:current().prompt||'',image:viewedResult.url,ref:/^[a-f0-9]{32}$/.test(String(run?.id||''))?run.id:'',tags:['kép']}}));};bar.append(ib);}
  $('resumeRun')?.parentElement?.before(bar);/* 0.16 DEV: 🔊 a megjelenített videóhoz */const sbar=document.createElement('div');sbar.className='tweakBar';const sb=document.createElement('button');sb.type='button';sb.textContent='🔊 Hang';sb.title='Úsztatás, hangerő-kiegyenlítés, háttérzene – új változatként';sb.onclick=()=>{if(viewedResult?.video)dispatchEvent(new CustomEvent('creatorhub:sound-open',{detail:{entry:{...resultHistoryEntry(viewedResult),seconds:viewedResult.j?.seconds}}}));};sbar.append(sb);bar.after(sbar);const show=()=>{bar.hidden=state.mode!=='image'||!viewedResult||!!viewedResult.video;sbar.hidden=!viewedResult?.video||!viewedResult?.m?.historyId;};setInterval(show,800);show();}
 /* 0.16 DEV: „Következő jelenet” asszisztens – jelöltek a Kép fül modelljével, az előző képből indulva */
 async function nextSceneCandidates({prompt,count,denoise,source,project}){const img=state.image;if(!img?.automatic||!img.source)throw Error('A jelöltekhez válassz képmodellt a Kép fülön (automatikus modellválasztással).');
  const ns=await import('./next-scene-ui.mjs');const start=await ns.toDataURL(source,1536);const dims=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res([i.naturalWidth,i.naturalHeight]);i.onerror=()=>rej(Error('Az előző kép nem olvasható.'));i.src=start;});
  let w=img.width,h=img.height;if((dims[0]>dims[1]*1.05&&h>w)||(dims[1]>dims[0]*1.05&&w>h))[w,h]=[h,w];
  const plan=buildPlan({...img,prompt,image:start,useImage:true,count,seedMode:'increment',seedStep:1,seed:Math.floor(Math.random()*2147483647),projectOverride:project,width:w,height:h},'image');
  plan.payload.sampling={...plan.payload.sampling,denoise};if(plan.payload.controls?.sampling)plan.payload.controls.sampling={...plan.payload.controls.sampling,denoise};
  const batchId=crypto.randomUUID(),t0=Date.now()-5000;await request('generation/enqueue',{...plan,batch:{id:batchId,label:project,index:0,total:1,images:count,model:String(img.automatic.id||'').split(/[\\/|]/).pop(),format:'jelöltek'}});dispatchEvent(new Event('creatorhub:generation-start'));void generationActions?.init?.();
  return {status:async()=>{const s=await request('generation/status');const e=(s.entries||[]).find(x=>x.batch?.id===batchId);if(!e)return {done:0,total:count,finished:false};const finished=['complete','failed','cancelled','paused'].includes(e.state);let items=[];
   if(finished){const hh=await request('history?'+new URLSearchParams({project,page:'1'}));items=(hh.items||[]).filter(x=>x.mode==='image'&&(x.created||0)>=t0).slice(0,count);if(!items.length&&e.state!=='complete')throw Error(e.state==='paused'?'A jelöltek sora megállt. A generálás sávján a ▶ Folytatás gombbal folytathatod, aztán indítsd újra a jelölteket.':(e.error||'A jelöltek nem készültek el.'));}
   return {done:e.done||0,total:count,finished,items};}};}
 window.creatorHubNextScene={open:async o=>{const m=await import('./next-scene-ui.mjs');const project=o.project||('Következő jelenet · '+new Date().toLocaleTimeString('hu-HU',{hour:'2-digit',minute:'2-digit'}));return m.openNextScene({request,notify:message,...o,makeCandidates:p=>nextSceneCandidates({...p,project})});}};
 /* 0.16 DEV: reggeli válogatás */void import('./morning-ui.mjs').then(m=>m.createMorning({request,onOpen:x=>{document.getElementById('tab-history')?.click();if(x)historyUI?.show?.(x);}})).catch(e=>console.warn('morning',e));
 /* 0.16 DEV: értesítés, ha kész */void Promise.all([import('./notify-ui.mjs'),import('./i18n-ui.mjs').catch(()=>null)]).then(([m,i])=>m.createNotify({request,translate:i?.translateText||(t=>t)})).catch(e=>console.warn('notify',e));
 /* 0.16 DEV: első kép varázsló */void import('./first-image-ui.mjs').then(m=>m.createFirstImage({$,state:()=>state,current,models:()=>automaticUI?.models?.()||[],request,notify:message})).catch(e=>console.warn('first-image',e));
 /* 0.16 DEV: 🔊 hang a videókhoz */void import('./sound-ui.mjs').then(m=>m.createSoundUI({request,notify:message,onDone:()=>void historyUI?.refresh?.()})).catch(e=>console.warn('sound',e));
 /* 0.16 DEV: 📷 kamera / selfie */void Promise.all([import('./camera-ui.mjs'),import('./i18n-ui.mjs').catch(()=>null)]).then(([m,i])=>m.createCamera({$,request,notify:message,translate:i?.translateText||(t=>t),switchMode:mode=>{if(state.mode!==mode)$(mode==='video'?'videoMode':'imageMode')?.click();},loadStart:async f=>{capture();await loadImage(f);draw();save();},applyStyle:({prompt,denoise})=>{capture();const c=current();c.prompt=prompt;$('prompt').value=prompt;const d=$('denoise');if(d&&!d.disabled&&denoise){d.value=String(denoise);d.dispatchEvent(new Event('input',{bubbles:true}));d.dispatchEvent(new Event('change',{bubbles:true}));}edited();draw();save();}})).catch(e=>console.warn('camera',e));
 /* 0.16 DEV: kezdőkép-figyelő */void Promise.all([import('./start-image-guard.mjs'),import('./i18n-ui.mjs').catch(()=>null)]).then(([m,i])=>{startImageGuard=m.createStartImageGuard({$,current,getState:()=>state,translate:i?.translateText||(t=>t)});}).catch(e=>console.warn('start-image-guard',e));
 /* 0.16 DEV: 🔊 hangterv */void Promise.all([import('./sound-plan-ui.mjs'),import('./i18n-ui.mjs').catch(()=>null)]).then(([m,i])=>m.createSoundPlan({$,getState:()=>state,current,edited,save,capable:c=>window.creatorHubMultiModel?.groupModels()?.some(model=>audioCapableFamily(model.family))??audioCapable(c),translate:i?.translateText||(t=>t)})).catch(e=>console.warn('sound-plan',e));
 /* 0.16 DEV: 🎨 témák */void Promise.all([import('./theme-ui.mjs'),import('./i18n-ui.mjs').catch(()=>null)]).then(([m,i])=>m.createThemes({notify:message,translate:i?.translateText||(t=>t)})).catch(e=>console.warn('theme',e));
 /* 2026-12-01: 🎞 Film – állandó bejárat a fejlécben */void import('./film-ui.mjs').then(m=>m.installFilmHeader({request})).catch(e=>console.warn('film',e));
 /* 0.16 DEV: 💡 Ötlettár */void Promise.all([import('./ideas-ui.mjs'),import('./i18n-ui.mjs').catch(()=>null)]).then(([m,i])=>m.createIdeas({request,notify:message,translate:i?.translateText||(t=>t),setPrompt:text=>{capture();current().prompt=text;$('prompt').value=text;edited();draw();save();message('Az ötlet a promptba került.');}})).catch(e=>console.warn('ideas',e));
 /* 0.16 DEV: ✦ kiegészítők */void import('./enhancers-ui.mjs').then(m=>m.createEnhancers({$,state:()=>state,current,edited,selectedModel:()=>automaticUI?.selectedModel?.()})).catch(e=>console.warn('enhancers',e));
 /* 0.16 DEV: karakter-hűség */void import('./character-ui.mjs').then(m=>{characterUI=m.createCharacterUI({$,state:()=>state,current,request,edited,notify:message,selectedModel:()=>automaticUI?.selectedModel?.()});}).catch(()=>{});
 sbBtn.onclick=()=>void import('./storyboard-ui.mjs').then(async m=>{sbUI??=m.createStoryboardUI({request,collectPlan:collectCurrentPlan,automatic:automaticUI,state:()=>state,current,notify:message,isBusy:()=>busy,onQueued:()=>{dispatchEvent(new Event('creatorhub:generation-start'));void generationActions?.init?.();},onVideo:(e,{prompt,duration,project,mirror})=>act(async()=>{const response=await fetch(e.url);if(!response.ok)throw Error('A kép nem érhető el.');const blob=await response.blob();capture();state.mode='video';await loadImage(new File([blob],e.filename,{type:blob.type}));const c=current();c.prompt=prompt;if(Number.isFinite(duration))c.duration=duration;if(project)c.projectOverride=String(project).slice(0,160);if(mirror)await transformStartImage('flipX');draw();save();message(['A storyboard kulcsképe videó-kezdőképként betöltve, a jelenet szövegével.',' ','Válassz videómodellt; generálás még nem indult.']);})});await sbUI.open();}).catch(e=>message(e.message,true));}
/* 0.16 DEV: ✦ Mi vált be? */import('./taste-ui.mjs').then(m=>m.installTaste({request,current,models:()=>automaticUI?.models?.()||[],selectModel:id=>{const sel=$('automaticModel');if(!sel)return;sel.value=id;sel.dispatchEvent(new Event('change'));}})).catch(e=>console.warn('taste',e));}import('./series-ui.mjs').then(m=>m.createSeriesUI({$,request,notify:message,getRun:()=>run,onQueue:setStuck,onVideoReview:label=>void import('./ai-review-ui.mjs').then(m=>m.openReview({request,label,notify:message,video:true})).catch(error=>message(error.message,true)),onCompareVideos:label=>void act(async()=>{const h=await request('history?'+new URLSearchParams({project:label,mode:'video',page:'1'}));const ids=(h.items||[]).slice(0,4).map(e=>e.id);if(ids.length<2)throw Error('Az összehasonlításhoz legalább két kész videó kell.');await historyCompare.open(ids);}),onResults:label=>{const q=$('historySearch');if(q){q.value=label;q.dispatchEvent(new Event('input',{bubbles:true}));q.dispatchEvent(new Event('change',{bubbles:true}));}document.querySelector('[data-pane="history"],#tab-history')?.click?.();$('history')?.scrollIntoView({block:'start'});},onGrid:label=>void import('./grid-ui.mjs').then(m=>m.openGrid({query:new URLSearchParams({project:label}).toString(),title:label,request,notify:message})).catch(e=>message(e.message,true)),onReview:label=>void import('./ai-review-ui.mjs').then(m=>m.openReview({request,label,notify:message})).catch(e=>message(e.message,true))})).catch(e=>console.warn('series',e));import('./multi-model-ui.mjs').then(m=>m.createMultiModelUI({$,current,state:()=>state,request,automatic:automaticUI,collectPlan:collectGroupPlan,saveDraft:save,openPrompt:target=>studioUI?.openPrompt(target),readSinglePrompts:()=>({prompt:$('prompt').value,negative:$('negative').value}),loadGroupResults:async id=>(await loadRound('',id)).items,groupThumbnail:(entry,items)=>historyUI.thumb(entry,items),showGroupRound:async id=>{const round=await loadRound('',id);if(round.items.length)openRound(round.items[0].project,round);},onTransfer:transferGroupPrompt,onContinueSingle:continueGroupInSingle,onSwitchMode:switchCreationMode,onStepTrial:openModelTrial,notify:message,isBusy:()=>busy,loraBlock:({prompt,prompts,requestedSize,onTrigger})=>import('./multi-lora-ui.mjs').then(x=>x.createLoraBlock({current,activeFamily:()=>bench?.selectedFamily(),edited,render:renderLoras,isBusy:()=>busy,translate:translateText,inventory:()=>automaticUI?.loras?.()||[],openPicker:(family,select)=>libraryUI.openLoraPicker(family,select),suggest:(family,after,models)=>openLoraSuggestFor(family,after,{prompt,prompts,requestedSize,onTrigger,models})})),startImageGuard:()=>startImageGuard,onQueued:()=>{dispatchEvent(new Event('creatorhub:generation-start'));void generationActions?.init?.();}})).catch(e=>console.warn('multi-model',e));;recipeUI=createRecipeUI({$,current,state:()=>state,replaceState:raw=>{state=raw;draw();save();},request,automatic:()=>automaticUI,act,capture,edited,draw,save,notify:message,active});}
if(!libraryOnly)$('copyPositive').onclick=()=>void act(async()=>{capture();await navigator.clipboard.writeText(positivePrompt(current(),state.mode));message('A teljes pozitív prompt másolva.');});
if(!libraryOnly)seedUI=createSeedUI({$,current,capture,edited,draw,getRun:()=>run,getViewed:()=>viewedResult,notify:message});
if(modelsOnly){document.body.classList.add('modelsOnly');$('openLibrary').href='/?library=1';$('openLibrary').target='_blank';$('openLibrary').rel='noopener';$('openLibrary').onclick=null;modelBrowserUI=createModelBrowserUI({$,request,notify:message});await modelBrowserUI.init();}
if(!modelsOnly)libraryUI=createLibraryUI({$,request,useAsset,notify:message,getActiveAsset:()=>activeModelSummary(current(),automaticUI?.inventory()).name,onFavorite:favoriteChanged,onAssetsChanged:async result=>{const norm=s=>String(s).replaceAll('\\','/').toLowerCase(),match=(file,name)=>norm(file).endsWith('/'+norm(name));for(const mode of ['image','video']){const c=state[mode];for(const item of result.done){const file=item.original||item.path;if(result.mode==='restore'){if(c.blockedModel?.deleted&&norm(c.blockedModel.path)===norm(file))delete c.blockedModel;}else{if(c.info?.models?.some(name=>match(file,name)))c.blockedModel={id:c.automatic?.id||'',name:item.name,path:file,deleted:true,reason:'A kiválasztott modellfájlt eltávolítottad. Válassz másik modellt, vagy állítsd vissza a Hub-lomtárból.'};for(const row of [...(c.controls.loras||[]),...(c.controls.addedLoras||[])])if(match(file,row.name))row.on=false;}}c.prepared=false;}automaticUI?.assetsChanged(result);edited();draw();const engine=await request('engine/status');if(engine.state==='ready')try{await automaticUI?.refresh(true);}catch{}save();},getContext:()=>({family:bench?.selectedFamily(),ready:!!current().source&&!current().blockedModel&&!busy,reason:busy?'Egy beállítás frissítése még folyamatban van.':current().blockedModel?.reason,allowUnknown:!!current().controls.allowUnknownLoras,loras:current().catalog?.loras,rows:[...(current().controls.loras||[]),...(current().controls.addedLoras||[])]})});/* 2026-12-01: a CineDirector a Könyvtár LoRA-választóját használja */if(libraryUI)globalThis.creatorHubLoraPicker=(family,select)=>libraryUI.openLoraPicker(family,select);void libraryUI?.init();
if(!libraryOnly){engineUI=createEngineUI({$,request,notify:message,isBusy:()=>nodeUpdating||busy||active(),adopt:backend=>{if(state.backend!==backend){state.backend=backend;$('backend').value=backend;delete state.image.catalog;delete state.video.catalog;state.image.prepared=false;state.video.prepared=false;updateComfy();if(restoredDraft)save();}}});await engineUI.init();try{const {createUpdatesUI}=await import('./updates-ui.mjs');updatesUI=createUpdatesUI({request});updatesUI.init();}catch{message('A háttér frissítése szükséges; a Ctrl+F5 önmagában nem indítja újra.',true);}historyUI=createHistoryUI({$,request,onRound:entry=>void showHistoryRound(entry).catch(error=>message(error.message,true)),notify:message,backend:()=>state.backend,onFinish:(ids,tab,extra)=>finishUI.open(ids,tab,extra),onCompare:ids=>historyCompare.open(ids),onChange:async()=>{await poll();},onImageDrop:file=>void act(()=>previewImportUI.load(file)),onReuse:e=>void act(()=>previewImportUI.inspectEntry(e)),onTransform:(e,kind)=>transformHistoryImage(e,kind),onSaveWorkflow:(e,target)=>void act(async()=>{const v=await request('history/workflow',{id:e.id});if(target==='custom')message('A Windows mentési ablaka megnyílt – ha nem látod, nézd meg a tálcán.');const r=await request('workflow/save-source',{source:v.source,name:v.name.replace(/^Előzmény · /,''),target});if(r.cancelled){message('Mentés megszakítva.');return;}lastSavedWorkflow=r.path;$('saveSourceReveal').hidden=false;message('Workflow mentve: '+r.path+(r.target==='comfy'?' · a ComfyUI Workflows listájában az ArtofTomworks_Hub mappában látod (ha nyitva van, frissítsd a listát).':'')+(r.listed?' · a Készlettárban is megjelent.':''));}),onLoadWorkflow:e=>void act(async()=>{if(e.director){if($('historyDialog')?.open)$('historyDialog').close();openDirectorContinuation({recipe:e.director,clip:e.url,backend:e.backend,request,openPrompt:target=>studioUI?.openPrompt(target)});return;}const v=await request('history/workflow',{id:e.id});await inspect(v.source,v.name);if(v.seed!==null&&v.seed!==undefined&&v.seed!==''){const c=current();c.seed=Number(v.seed);c.seedMode='fixed';}if(v.duration&&(v.mode==='video'||state.mode==='video')){current().duration=Number(v.duration);}let image=false;if(v.hasStartImage){try{const r=await fetch('/api/run/start-image?'+new URLSearchParams({id:v.runId,shot:v.shotId}));if(r.ok){const b=await r.blob();const type=['image/png','image/jpeg','image/webp'].includes(b.type)?b.type:'image/png';await loadImage(new File([b],'kezdokep.png',{type}));image=true;}}catch{}}edited();draw();if(v.mode==='video'){if($('historyDialog')?.open)$('historyDialog').close();layoutUI?.returnToCreation();}message(['Workflow betöltve az eredményből:',' '+v.name+(v.seed!=null?' · seed '+v.seed:''),...(v.seed!=null?[' ','(rögzítve)']:[]),...(v.duration&&(v.mode==='video'||state.mode==='video')?[' · ',v.duration+' mp']:[]),...(image?[' · ','a kezdőkép is.']:['.']),' ','Módosíthatsz, majd generálhatsz.']);}),onInit:e=>void act(()=>previewImportUI.useEntry(e)),onEdit:e=>void imageEditor.open(e),onLoop:e=>window.open('/loop-lab?history='+encodeURIComponent(e.id),'_blank'),onVideo:e=>void startVideoFromHistory(e),onSettings:()=>{if(!active()){state.image.prepared=false;state.video.prepared=false;edited();}}});previewImportUI=createPreviewImport({$,request,act,applyRecipe:data=>recipeUI.applyFrom(data),useInit:loadImage,onOpen:e=>historyUI.show(e),notify:message,getBackend:()=>state.backend,openPrompt:target=>studioUI?.openPrompt(target)});void historyUI.refresh();draw();tools();try{const draft=await request('draft');if(draft.schema)await restore(draft);}catch(e){message('A mentett munkát nem sikerült teljesen visszatölteni: '+e.message,true);}restoredDraft=true;layoutUI?.restore();setupUI=createSetupUI({$,getState:()=>state,current,capture,save,persist:async()=>{clearTimeout(saveTimer);await request('draft',state);},notify:message,isBusy:()=>busy,apply:async(snapshot,options)=>{if(busy)throw Error('Egy beállítás frissítése még folyamatban van.');busyUI(true);const old=structuredClone(state),mode=options.mode||state.mode;try{const next=mergeParameters(state[mode],snapshot,options),requiredLoras=structuredClone([...(next.controls?.loras||[]),...(next.controls?.addedLoras||[])].filter(r=>r.on&&!r.stripRemoved));state[mode]=next;state.mode=mode;if(next.automatic){await automaticUI.refresh(true);const selected=automaticUI.inventory()?.models.find(m=>m.id===next.automatic.id);if(!selected||selected.status!=='ready')throw Error(selected?.reason||'A mentett modell most nem érhető el.');for(const row of requiredLoras){const eligibility=loraEligibility(next,row,selected.family);if(!eligibility.enabled)throw Error('A recept nem alkalmazható: '+row.name+' — '+eligibility.reason);}}else if(next.source){next.catalog=await request('catalog',{backend:state.backend,source:next.source,output:next.info?.output,refresh:true});}draw();edited();save();}catch(e){state=old;draw();throw e;}finally{busyUI(false);}}});setupUI.baseline();trialUI=createTrialUI({$,current,getState:()=>state,getPlan:collectCurrentPlan,request,act,notify:message,isBusy:()=>busy,models:()=>activeModelSummary(current(),automaticUI?.inventory()).names});trialUI.changed();generationActions=createGenerationActions({$,request,getPlan:collectCurrentPlan,act,notify:message,onEnqueued:(input,extra)=>{if(['preview','continuous'].includes(extra.kind))return;const c=state[input.video?'video':'image'];if(advanceSeriesSeed(c,input.payload)){if(c===current())draw();save();}},onRun:r=>{displayRun(r);save();},onCurrent:async id=>{if(id!==state.runId){state.runId=id;runViewVersion++;await poll();save();}busyUI(busy);},isBusy:()=>nodeUpdating||busy,getRun:()=>run,getViewVersion:()=>runViewVersion});await generationActions.init();historyCompare=createHistoryCompare({$,request,notify:message,onRestore:entry=>void act(async()=>{
 await previewImportUI.restoreEntry(entry);layoutUI?.returnToCreation();
}),ensureBackend:()=>engineUI.ensure(),onFinish:(ids,tab,extra)=>void act(()=>finishUI.open(ids,tab,extra))});finishUI=createFinishUI({$,request,getState:()=>state,onQueued:r=>{if(r&&!active()){displayRun(r);save();}},ensureBackend:()=>engineUI.ensure(),onCompare:ids=>historyCompare.open(ids),onChange:()=>historyUI.refresh(),notify:message});$('compareResults').onclick=()=>void act(()=>historyCompare.open(resultEntries.filter(e=>compareSelection.has(e.key)).map(e=>resultHistoryEntry(e).id)));resourceUI=createResourceUI({$,getState:()=>state,current,request,edited,draw,notify:message,isBusy:()=>busy,getRun:()=>run});void automaticUI.refresh().then(()=>{bench?.summary();showHint();}).catch(e=>{$('automaticStatus').textContent=e.message;});studioUI=createStudioUI({$,request,getPromptModel:mode=>activeModelSummary(state[mode],automaticUI?.inventory()),openFinish:()=>{layoutUI.select('history');message('Az Előzményekben jelöld ki a kész videókat, majd kattints az Utómunka gombra. A megjelenített videó alatt közvetlenül is eléred.');},getState:()=>state,getRun:()=>run,openMotion:()=>{if(busy)throw Error('Várd meg a beállítás frissítését.');capture();state.mode='video';draw();if(document.body.classList.contains('assetBrowserExpanded'))$('maximizeToolDock').click();if(document.body.classList.contains('mobilePreview'))$('monitor').querySelector('.mobileViewToggle')?.click();save();$('motionPanel').scrollIntoView({block:'nearest'});$('motionCamera').focus();},ensureBackend:()=>engineUI.ensure(),selectTab:id=>layoutUI.select(id),capture,setPrompt:text=>{capture();current().prompt=text;edited();draw();message('A kiválasztott prompt alkalmazva.');},notify:message,loadWorkflow:async(raw,name)=>{const blob=new Blob([JSON.stringify(raw,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}});await studioUI.init();await poll();pollTimer=setInterval(()=>void poll(),1400);}window.addEventListener('pagehide',()=>{clearInterval(pollTimer);finishUI?.destroy();historyCompare?.destroy();resourceUI?.destroy();motionUI?.destroy();videoActions?.destroy();sceneUI?.destroy();trialUI?.destroy();setupUI?.destroy();seedUI?.destroy();activeModelUI?.destroy();studioUI?.destroy();generationActions?.destroy();previewImportUI?.destroy();libraryUI?.destroy();historyUI?.destroy();engineUI?.destroy();modelBrowserUI?.destroy();layoutUI?.destroy();});document.body.dataset.ready='true';
if(!libraryOnly)import('./quick-rate-ui.mjs').then(m=>{quickRate=m.createQuickRate({request,notify:message,onTrash:async e=>{if(await historyUI.remove({id:e.id,filename:e.filename}))quickRate.hide();}});$('previewContext').after(quickRate.element);syncQuickRate();}).catch(err=>console.warn('quick-rate',err));
