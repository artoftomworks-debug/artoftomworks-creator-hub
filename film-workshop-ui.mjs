export async function mountFilmWorkshop({state,C,H,D,el,fail,say,refresh,header,stage,preview,left,right,grid,videoTrack,soundTrack,player,start,commit,missing,uploadOne,select,t,exportButton,undo}){
const lang=new URLSearchParams(location.search).get('lang')||'EN';
try{
 const {t:tr}=await import('/i18n-load.mjs').then(m=>m.loadLanguage(lang));
 async function post(route,body={},keepalive=false,signal){
  const response=await fetch('/api/film/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),keepalive,signal});
  const value=await response.json();
  if(!response.ok)throw Error(value.error);
  return value;
 }
 say(tr('Klipek betöltése a filmhez…'));
 const received=await post('accept',{fallback:state.p});
 let versions=received.versions||null;
 const receivedAssets=new Set(received.project.assets.map(asset=>asset.id));
 state.library=[...state.library.filter(asset=>!receivedAssets.has(asset.id)),...received.project.assets];
 state.p=H.reset(received.project);
 refresh();
 let last=JSON.stringify({project:C.normalize(state.p),versions});
 function push(keepalive=false){
  const raw=JSON.stringify({project:C.normalize(state.p),versions});
  if(raw===last)return;
  last=raw;
  void post('project-save',JSON.parse(raw),keepalive&&raw.length<60000).catch(error=>{if(last===raw)last=null;fail(error);});
 }
 setInterval(push,1500);
 addEventListener('pagehide',()=>push(true));
 D.addEventListener('visibilitychange',()=>{if(D.visibilityState==='hidden')push(true);});
 const newFilm=el('button',tr('🎞 Új film kezdése'));
 newFilm.dataset.hubNew='video-film-new';
 newFilm.onclick=()=>{
  if(state.busy||!confirm(tr('Új, üres filmet kezdesz? A mostani film idővonala kiürül; a klipek az Előzményekben megmaradnak.')))return;
  state.p=H.reset(C.fresh());
  versions=null;
  refresh();
  push();
 };
 header.append(newFilm);
 if(received.failures.length)say(tr('Ezek a snittek a várólistán maradtak. Nyisd meg újra a filmet az újrapróbáláshoz.')+' '+received.failures.join(', '));
 else if(received.pending)say(tr('Az idővonal megtelt (24 klip). A még váró klipek a következő megnyitáskor jönnek, ha helyet csinálsz.'));
 else if(received.added)say(tr(received.added+' új klip került a film idővonalára. Az áttűnést az Export részben állíthatod be.'));
 else if(state.p.clips.length)say(tr('A film betöltve. Az áttűnést az Export részben állíthatod be.'));
 else say(tr('Ez a közös film idővonala. A Hubban a „🎞 Filmhez” gombbal tehetsz ide klipeket.'));
const firstCutWords=["Első vágás készítése","Teljes film előnézete","Snitt kihagyása","Áttűnés kikapcsolása","Film némítása","Hangerő kiegyenlítése","Részletes szerkesztés","Nyers összeállítás","Első vágás visszaállítása","A helyi MI ellenőrzi a snitthatárokat…","Az MI nem tudott minden határt ellenőrizni. A többi helyen egyszerű vágás maradt.","Válassz snittet","Előnézet frissítése"];
const [makeText,playText,skipText,cutText,muteText,levelText,detailText,rawText,firstText,workingText,partialText,pickerText,refreshText]=firstCutWords.map(tr);
const filmBar=el('div','','vw-row'),filmNotice=el('p','','vw-help'),clipPicker=D.createElement('select');
filmNotice.setAttribute('role','status');
clipPicker.setAttribute('aria-label',pickerText);
const make=el('button',makeText,'primary'),play=el('button',playText),skip=el('button',skipText),cut=el('button',cutText);
const originals=el('details'),originalRow=el('div','','vw-row'),rawVersion=el('button',rawText),firstVersion=el('button',firstText);
originals.append(el('summary',rawText+' / '+firstText),originalRow);originalRow.append(rawVersion,firstVersion);
function flag(label){const box=D.createElement('input'),host=el('label',label);box.type='checkbox';host.prepend(box);return {box,host};}
const mute=flag(muteText),level=flag(levelText),detail=flag(detailText);
filmBar.append(make,play,clipPicker,skip,cut,mute.host,level.host,detail.host);
stage.after(filmBar,filmNotice,originals);
make.dataset.hubNew='video-film-first-cut';
preview.hidden=true;
const detailNodes=[left,right,clipPicker,skip,cut,videoTrack.previousElementSibling,videoTrack,soundTrack.previousElementSibling,soundTrack].filter(Boolean);
function setDetails(){
 for(const node of detailNodes)node.style.display=detail.box.checked?'':'none';
 grid.style.gridTemplateColumns=detail.box.checked?'':'minmax(0,1fr)';
}
detail.box.onchange=setDetails;setDetails();
let previewJob='',previewState='',clipState='',chosen='';
function timelineClip(){
 const items=C.timeline(state.p),selectedClip=items.find(c=>c.id===clipPicker.value);
 return selectedClip||items[0];
}
function updateBar(){
 const clipKey=JSON.stringify(state.p.clips.map(c=>[c.id,state.p.assets.find(a=>a.id===c.asset)?.name]));
 if(clipKey!==clipState){
  clipState=clipKey;
  clipPicker.replaceChildren(...state.p.clips.map((c,i)=>new Option((i+1)+'. '+(state.p.assets.find(a=>a.id===c.asset)?.name||''),c.id)));
  clipPicker.value=state.p.clips.some(c=>c.id===chosen)?chosen:state.p.clips[0]?.id||'';
 }
 const current=timelineClip(),index=state.p.clips.findIndex(c=>c.id===current?.id);
 make.disabled=play.disabled=state.busy||!state.ready||!state.p.clips.length||!!missing().length;
 skip.disabled=state.busy||state.p.clips.length<2;
 cut.disabled=state.busy||index<1||!C.cuts(state.p)[index-1]?.seconds;
 clipPicker.disabled=state.busy||!state.p.clips.length;
 rawVersion.disabled=firstVersion.disabled=state.busy||!versions;
 originals.hidden=!versions;
 mute.box.disabled=level.box.disabled=state.busy;
 mute.box.checked=state.p.output.muteAudio===true;
 level.box.checked=state.p.output.levelAudio===true;
 play.textContent=previewJob&&previewState!==JSON.stringify(state.p)?refreshText:playText;
}
clipPicker.onchange=()=>{chosen=clipPicker.value;player.pause();updateBar();};
player.addEventListener('timeupdate',()=>{
 if(player.paused||!previewJob||state.resultId!==previewJob||previewState!==JSON.stringify(state.p))return;
 const clip=C.timeline(state.p).filter(c=>c.at<=player.currentTime).at(-1);
 if(clip){chosen=clip.id;clipPicker.value=clip.id;updateBar();}
});
async function renderFilm(candidate=state.p){
 if(state.busy||!state.p.clips.length)return;
 if(!candidate.clips)candidate=state.p;
 previewState=JSON.stringify(candidate);await start('film',candidate);previewJob=state.jobId;updateBar();
}
play.onclick=renderFilm;
make.onclick=async()=>{
 if(state.busy||!state.p.clips.length)return;
 state.busy=true;state.analysisAbort=new AbortController();updateBar();refresh();filmNotice.textContent=workingText;
 try{
  const result=await post('first-cut',{project:state.p},false,state.analysisAbort.signal);
  versions={raw:result.raw,first:result.first};
  commit(result.first);push();
  filmNotice.textContent=result.checked<result.total?partialText:'';
 }catch(e){if(e.name==='AbortError')filmNotice.textContent=t.cancelled;else{fail(e);filmNotice.textContent=t.failed;}return;}
 finally{state.analysisAbort=null;state.busy=false;updateBar();refresh();}
 await renderFilm();
};
function changeFilm(change){
 if(state.busy)return;
 player.pause();
 const next=C.clone(state.p);change(next);commit(next);push();updateBar();
}
skip.onclick=()=>{const id=timelineClip()?.id;if(id&&state.p.clips.length>1)changeFilm(next=>{next.clips=next.clips.filter(c=>c.id!==id);});};
cut.onclick=()=>{const id=timelineClip()?.id;if(id)changeFilm(next=>{const clip=next.clips.find(c=>c.id===id);if(clip)clip.transition='none';});};
mute.box.onchange=()=>changeFilm(next=>{next.output.muteAudio=mute.box.checked;});
level.box.onchange=()=>changeFilm(next=>{next.output.levelAudio=level.box.checked;});
rawVersion.onclick=()=>{if(!state.busy&&versions)changeFilm(next=>Object.assign(next,C.rebind(versions.raw,state.library).project));};
firstVersion.onclick=()=>{if(!state.busy&&versions)changeFilm(next=>Object.assign(next,C.rebind(versions.first,state.library).project));};
updateBar();setInterval(updateBar,400);
if(versions&&state.ready&&state.p.clips.length&&!missing().length)void renderFilm();
const {mountFilmSound}=await import('/film-sound-ui.mjs');
const {mountFilmClips}=await import('/film-clip-ui.mjs');
let clipsUI;
const audioUI=mountFilmSound({host:filmBar,lang,tr,C,getProject:()=>state.p,change:changeFilm,upload:uploadOne,preview:renderFilm,post,fail,onFindings:value=>clipsUI?.setFindings(value),
 rememberAsset:a=>{state.library=[...state.library.filter(x=>x.id!==a.id),a];},
 perform:async operation=>{
  if(state.busy)return;
  state.busy=true;state.analysisAbort=new AbortController();refresh();updateBar();
  try{return await operation(state.analysisAbort.signal);}
  finally{state.analysisAbort=null;state.busy=false;refresh();updateBar();}
 }
});
let transitionStop=null;
player.addEventListener('timeupdate',()=>{if(transitionStop!==null&&player.currentTime>=transitionStop){transitionStop=null;player.pause();}});
function goToCard(entry,transitionTime){
 transitionStop=null;
 if(state.busy)return;
 if(transitionTime===undefined&&(!previewJob||state.resultId!==previewJob||previewState!==JSON.stringify(state.p))){
  select('clip',entry.id);return;
 }
 const position=transitionTime??entry.at;
 const playHead=()=>{try{player.currentTime=Math.max(0,position);if(transitionTime!==undefined){transitionStop=position+3;void player.play().catch(()=>{});}else player.pause();}catch{}};
 if(previewJob&&state.resultId===previewJob&&previewState===JSON.stringify(state.p)){playHead();return;}
 void (async()=>{await renderFilm();const target=previewJob;if(!target)return;
  player.addEventListener('loadedmetadata',()=>{if(state.resultId===target)playHead();},{once:true});
 })();
}
clipsUI=mountFilmClips({host:stage,tr,C,getProject:()=>state.p,getLibrary:()=>state.library,isBusy:()=>state.busy,change:changeFilm,goTo:goToCard,
 openSound:ids=>audioUI.setReplacement(ids),openFinding:shot=>audioUI.showFinding(shot)});
const steps=el('nav','','vw-row'),soundStep=el('button',tr('Hang')),exportStep=el('button',tr('Exportálás'));
const allSound=el('button',tr('Hangcsere a teljes filmben')), undoSound=el('button',tr('Visszavonás'));
allSound.onclick=()=>audioUI.setReplacement(state.p.clips.map(clip=>clip.id));
undoSound.onclick=()=>undo.click();
const exportPanel=el('section','','vw-output'),exportHeading=el('h2',tr('Exportálás'));
const destination=el('p','','vw-help'),openFolder=el('button',tr('Megnyitás Explorerben'));
openFolder.hidden=true;
const exportNow=el('button',tr('Film exportálása'),'primary');
exportPanel.append(exportHeading,destination,exportNow,openFolder);
stage.after(steps);steps.append(make,soundStep,allSound,undoSound,exportStep);
originals.after(exportPanel);
soundStep.onclick=()=>audioUI.open();
exportStep.onclick=()=>exportPanel.scrollIntoView({block:'center'});
exportNow.onclick=()=>exportButton.click();
let exported='';
const renderStatus=async()=>{
 exportNow.disabled=exportButton.disabled;
 undoSound.disabled=undo.disabled;
 allSound.disabled=state.busy||!state.p.clips.length;
 const id=state.resultId;
 if(!id||exported===id)return;
 exported=id;
 try{
  const result=await post('export-location',{id});
  if(state.resultId!==id)return;
  destination.textContent=result.folder;
  openFolder.hidden=false;
  openFolder.onclick=()=>void post('export-reveal',{id}).catch(fail);
 }catch{}
};
void post('export-location').then(result=>{if(!exported)destination.textContent=result.folder;}).catch(fail);
setInterval(()=>{clipsUI?.refresh();void renderStatus();},350);
void window.hubFilmBadges?.(lang,true);}catch(e){fail(e);}finally{document.body.dataset.ready='true';}
}
