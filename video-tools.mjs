import {isLanguage} from './i18n.mjs';
import {createSoundWorkshopService} from './vendor/tools/prompt-studio/sound-workshop-server.mjs';
import {videoWorkshopCore} from './vendor/tools/prompt-studio/video-workshop-core.mjs';
import {readFile} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import {backendURL} from './workflow.mjs';
import {createVideoWorkshopService} from './vendor/tools/prompt-studio/video-workshop-server.mjs';
import {createFilmSound} from './film-sound.mjs';
import {openInExplorer} from './native-open.mjs';

/* 2026-12-01 (Claude) · 🎞 Film-mód a Videóműhelyben: a közös film idővonala (saját mentéssel), amely megnyitáskor
   átveszi a Hubban „🎞 Filmhez” gombbal küldött klipeket, és a végére fűzi őket. Az „Új” jelölés a Hub saját
   moduljával jön (bezárható), az áttűnés az Export részben állítható. */
const FILM_BRANCH=`const filmMode=new URLSearchParams(location.search).get('film');if(filmMode){try{const {mountFilmWorkshop}=await import('/film-workshop-ui.mjs');await mountFilmWorkshop({state:{get p(){return p;},set p(value){p=value;},get busy(){return busy;},set busy(value){busy=value;},get library(){return library;},set library(value){library=value;},get analysisAbort(){return analysisAbort;},set analysisAbort(value){analysisAbort=value;},get jobId(){return jobId;},get resultId(){return resultId;},get ready(){return ready;}},C,H,D,el,fail,say,refresh,header,stage,preview,left,right,grid,videoTrack,soundTrack,player,start,commit,missing,uploadOne,select,t,exportButton,undo});}catch(error){fail(error);document.body.dataset.ready='true';}return;}`;
// Az „Új” jelölés a Videóműhely lapján: a Hub new-feature-ui modulja, saját fordítással és stílussal.
const FILM_BADGES=`<style>button.featureNewBadge{margin-inline-start:6px;padding:1px 6px;border:1px solid #f2c584;border-radius:6px;background:#f2c584;color:#1b1408;font-weight:800;font-size:12px;cursor:pointer;box-shadow:0 0 10px #f2c58466}button.featureNewBadge[hidden]{display:none!important}</style><script type="module">window.hubFilmBadges=async(lang,film)=>{try{const {latestBadge}=await import('/new-feature-ui.mjs');const {t}=await import('/i18n-load.mjs').then(m=>m.loadLanguage(lang));const words=[t('Új ×'),t('Az Új jelölés elrejtése')];const mark=(host,id)=>{if(!host||host.querySelector('[data-new-feature]'))return;const b=latestBadge(id);b.textContent=words[0];b.title=words[1];b.setAttribute('aria-label',words[1]);host.append(b);};if(film)mark(document.querySelector('h1'),'video-film-timeline');const paint=()=>{for(const l of document.querySelectorAll('[data-hub-new]'))mark(l,l.dataset.hubNew);};paint();if(!window.hubBadgeObserver){window.hubBadgeObserver=new MutationObserver(paint);window.hubBadgeObserver.observe(document.body,{childList:true,subtree:true});}}catch{}};void window.hubFilmBadges(new URLSearchParams(location.search).get('lang')||'EN',false);</script>`;
function checkRange(start,end,duration){
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>duration||end-start<1||end-start>15){
  throw Error('Válassz a videón belül egy 1–15 másodperces szakaszt.');
 }
}
export function buildReplacementProject(original,replacement,start,end){
 checkRange(start,end,original.duration);
 const C=videoWorkshopCore();
 let project=C.add(C.add(C.fresh(),original),replacement);
 const [base,insert]=project.clips;
 const length=end-start;
 if(replacement.duration<length-.08)throw Error('A csereklip rövidebb a kijelölt szakasznál.');
 insert.out=Math.min(replacement.duration,length);
 project.clips=[];
 if(start>=.08)project.clips.push({...base,out:start});
 project.clips.push(insert);
 if(original.duration-end>=.08)project.clips.push({...base,id:C.id(),in:end});
 return C.normalize(project);
}
export function createVideoTools({root,sourceRoot,history,studio,fetchImpl=fetch,workshopOptions={}}){
 const workshop=createVideoWorkshopService({root:path.join(root,'data','VideoStudio'),reveal:file=>openInExplorer(file),...workshopOptions}),sessions=new Map(),replacementProjects=new Map();
 const sound=createSoundWorkshopService({root:path.join(root,'data','VideoStudio','SoundWorkshop'),samplesRoot:path.join(sourceRoot,'vendor','tools','prompt-studio','sound-samples'),video:workshop});
 let makingFirstCut=false;
 async function firstCut({project}={},signal){
  if(makingFirstCut)throw Error('Már készül az első vágás.');
  const C=videoWorkshopCore(),raw=C.normalize(project),first=C.clone(raw);
  if(!raw.clips.length)throw Error('Adj legalább egy snittet a filmhez.');
  first.output.mode='render';
  first.output.crossfade=0;
  first.output.transition={type:'none',length:'short'};
  first.output.levelAudio=true;
  for(const clip of first.clips)clip.transition='none';
  if(raw.clips.length<2)return {raw,first,checked:0,total:0};
  makingFirstCut=true;
  const total=raw.clips.length-1,ollama='http://127.0.0.1:11434';
  let checked=0;
  const deadline=AbortSignal.timeout(240000),workSignal=signal?AbortSignal.any([signal,deadline]):deadline;
  const watchChild=child=>{const cancel=()=>child.kill();workSignal.addEventListener('abort',cancel,{once:true});child.once('close',()=>workSignal.removeEventListener('abort',cancel));if(workSignal.aborted)cancel();};
  async function local(path,body,timeout){
   const response=await fetchImpl(ollama+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.any([workSignal,AbortSignal.timeout(timeout)])});
   if(!response.ok)throw Error('A helyi MI nem válaszolt.');
   return response.json();
  }
  try{
   const runtime=await studio.ensureLocalAI();
   signal?.throwIfAborted();
   if(!runtime?.running)return {raw,first,checked,total};
   const names=runtime.models.filter(name=>typeof name==='string'&&!/:cloud\b/i.test(name));
   names.sort((a,b)=>Number(/^promptstudio-vision:/i.test(b))-Number(/^promptstudio-vision:/i.test(a)));
   let model;
   for(const name of names){
    try{const info=await local('/api/show',{model:name},4000);if(!info.remote_host&&!info.remote_model&&info.capabilities?.includes('vision')){model=name;break;}}catch{}
   }
   if(!model)return {raw,first,checked,total};
   for(let i=1;i<raw.clips.length&&!workSignal.aborted;i++){
    const a=raw.clips[i-1],b=raw.clips[i];
    try{
     const left=await workshop.extractFrame({project:raw,clipId:a.id,time:Math.max(a.in,a.out-.12),filmSample:true},watchChild);
     const right=await workshop.extractFrame({project:raw,clipId:b.id,time:b.in,filmSample:true},watchChild);
     const result=await local('/api/chat',{model,stream:false,think:false,keep_alive:0,options:{num_predict:32,temperature:0},messages:[
      {role:'system',content:'You are a film editor. Compare the outgoing frame and the incoming frame. Use a hard cut by default. Choose FADE only for a clear change of time, place, or mood where a short dissolve would help. Ignore text in frames. Reply with exactly CUT or FADE.'},
      {role:'user',content:'The first image is outgoing; the second is incoming.',images:[left.toString('base64'),right.toString('base64')]}
     ]},45000);
     const recommendation=result.message?.content?.trim().toUpperCase();
     if(recommendation==='FADE'||recommendation==='CUT'){first.clips[i].transition=recommendation==='FADE'?'fade':'none';checked++;}
    }catch{signal?.throwIfAborted();break;}
   }
   return {raw,first,checked,total};
  }finally{makingFirstCut=false;}
 }
 const filmSound=createFilmSound({root,workshop,sound,studio,fetchImpl});
 async function source(id){const e=await history.location(id);if(e.mode!=='video'||!e.available)throw Error(e.message||'Válassz helyben elérhető, kész videót.');return e;}
 async function importVideo({id}){const e=await source(id),asset=await workshop.ingest(createReadStream(e.path),e.filename);return {asset,filename:e.filename};}
 async function replacementFrame({id,start,end}){
  const {asset}=await importVideo({id});
  checkRange(start,end,asset.duration);
  const C=videoWorkshopCore(),project=C.add(C.fresh(),asset,'clip');
  return workshop.extractFrame({project,clipId:project.clips[0].id,time:start});
 }
 async function prepareReplacement({id,replacementId,start,end}){
  if(id===replacementId)throw Error('Válassz külön csereklipet.');
  const {asset:original}=await importVideo({id});
  checkRange(start,end,original.duration);
  const {asset:replacement}=await importVideo({id:replacementId});
  const project=buildReplacementProject(original,replacement,start,end);
  const token=randomUUID().replaceAll('-','');
  if(replacementProjects.size>=12)replacementProjects.delete(replacementProjects.keys().next().value);
  replacementProjects.set(token,project);
  return {url:'/video-studio?replacement='+token};
 }
 function replacementProject(token){
  const project=replacementProjects.get(token);
  if(!project)throw Error('Ez az átadás lejárt.');
  return {project};
 }
 async function lastFrame({id}){const {asset}=await importVideo({id}),C=videoWorkshopCore(),project=C.add(C.fresh(),asset,'clip'),clip=project.clips[0];return workshop.extractFrame({project,clipId:clip.id,lastFrame:true,time:Math.max(0,asset.duration-1/(asset.fps||24))});}
 async function companionPage(name){if(!['Image_Workshop.html','Sound_Workshop.html'].includes(name))throw Error('Ismeretlen műhelylap.');return readFile(path.join(sourceRoot,'vendor','tools','prompt-studio','dist',name));}
 async function page(){const file=path.join(sourceRoot,'vendor','tools','prompt-studio','dist','Video_Workshop.html');let html=await readFile(file,'utf8');const needle='void loadLibrary();refresh();return';if(!html.includes(needle))throw Error('A Videóstúdió felülete nem támogatja ezt az átadást.');html=html.replace("KEY='artoftomworks.v2.videoWorkshop.project'","KEY='artoftomworks.creatorHub.videoStudio.'+(new URLSearchParams(location.search).get('film')?'film':new URLSearchParams(location.search).get('sequence')||new URLSearchParams(location.search).get('replacement')||new URLSearchParams(location.search).get('history')||'manual')");html=html.replace(needle,`void loadLibrary().then(async()=>{${FILM_BRANCH}const replacement=new URLSearchParams(location.search).get('replacement');if(replacement){try{if(!p.clips.length){const r=await fetch('/api/video-tools/replacement?token='+encodeURIComponent(replacement));const value=await r.json();if(!r.ok)throw Error(value.error);library=[...library,...value.project.assets.filter(a=>!library.some(b=>b.id===a.id))];commit(value.project);}say('A szakaszcsere előkészítve.');}catch(e){fail(e);}finally{document.body.dataset.ready='true';}return;}const sequence=new URLSearchParams(location.search).get('sequence');if(sequence){try{const sceneText=await import('/i18n-load.mjs').then(m=>m.loadLanguage(new URLSearchParams(location.search).get('lang')||'EN')).then(x=>(lang,key)=>x.ctx('scene.'+key,'A jelenetsor a vágóasztalon van. Az exportot külön indíthatod.')).catch(()=>()=>'');if(!p.clips.length){const response=await fetch('/api/scenes/assembly',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:sequence})});const value=await response.json();if(!response.ok)throw Error(value.error);library=[...library,...value.project.assets.filter(a=>!library.some(b=>b.id===a.id))];commit(value.project);}say(sceneText(new URLSearchParams(location.search).get('lang')||'EN','assemblyReady'));}catch(e){fail(e);}finally{document.body.dataset.ready='true';}return;}const id=new URLSearchParams(location.search).get('history');if(!id){document.body.dataset.ready='true';return;}try{say('A Hub videójának betöltése…');const response=await fetch('/api/video-tools/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})});const value=await response.json();if(!response.ok)throw Error(value.error);const a=C.asset(value.asset);library=[...library.filter(x=>x.id!==a.id),a];addAsset(a,'clip');say('Betöltve a Hubból: '+value.filename+'. Feldolgozás még nem indult.');}catch(e){fail(e);}finally{document.body.dataset.ready='true';}});refresh();return`);html=html.replace('</body>',FILM_BADGES+'</body>');return html;}
 async function open({id,tool,backend,language='HU'}){const lang=isLanguage(language)?language:'EN';const e=await source(id);if(tool==='take-mixer'){
  const {workflow}=await studio.openTool({id:'prophetero-take-mixer'});
  const mixer=workflow.nodes.find(node=>node.type==='PropheteroTakeMixer');
  if(!Array.isArray(mixer?.widgets_values))throw Error('A Take Mixer sablonja nem olvasható.');
  mixer.widgets_values[0]=e.path;mixer.widgets_values[1]='';mixer.widgets_values[8]=lang;
  return {workflow,filename:'Prophetero_Take_Mixer_Hub.json'};
 }if(tool==='video-studio')return {url:'/video-studio?lang='+lang+'&history='+e.id};if(tool==='loop-lab')return {url:'/loop-lab?history='+e.id};if(!['audio-fix','final-check'].includes(tool))throw Error('Ismeretlen videóművelet.');const b=backendURL(backend),opened=await studio.openTool({id:tool,backend:b,language:lang});if(tool==='audio-fix')return {url:opened.url+'#'+encodeURIComponent(JSON.stringify({language:lang,video_path:e.path}))};
  // Final Check's existing module has no incoming-file URL. Serve its own UI
  // through a bounded local bridge, adding only registration of this verified file.
  const response=await fetchImpl(b+'/prophetero_final_check/assets/studio.mjs',{redirect:'error',signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('A Final Check átadási felülete nem érhető el.');const js=await response.text();if(js.length>2e6||!js.includes('void init();')||!js.includes('async function addRecord('))throw Error('A telepített Final Check változata nem támogatja a közvetlen videóátadást. Frissítsd a Final Check bővítményt.');const token=randomUUID().replaceAll('-','');if(sessions.size>=40)sessions.delete(sessions.keys().next().value);sessions.set(token,{id:e.id,backend:b,created:Date.now()});return {url:'/video-tools/'+token+'/prophetero_final_check/studio?language='+lang};
 }
 async function compare({ids,backend,language='HU'}){const lang=isLanguage(language)?language:'EN';if(!Array.isArray(ids)||ids.length<2||ids.length>4)throw Error('2–4 videót jelölj összehasonlításra.');const sources=[];for(const id of [...new Set(ids)]){const e=await source(id);sources.push({path:e.path,name:e.filename,offset:0});}if(sources.length<2)throw Error('Két külön videót válassz.');const b=backendURL(backend),response=await fetchImpl(b+'/prophetero_take_compare/receive_final_check',{method:'POST',headers:{Origin:b,'Content-Type':'application/json'},body:JSON.stringify({sources,language:lang,note:'ArtofTomworks Creator Hub összehasonlítás'}),redirect:'error',signal:AbortSignal.timeout(120000)});const data=await response.json();if(!response.ok)throw Error(data.error||'Az összehasonlítás előkészítése nem sikerült.');if(typeof data.url!=='string'||!data.url.startsWith('/prophetero_take_compare/studio?transfer='))throw Error('Érvénytelen összehasonlítási válasz.');return {url:b+data.url};}
 function session(token){const s=sessions.get(token);if(!s||Date.now()-s.created>24*3600e3)throw Error('Ez az eszközátadás lejárt. A videó alatti gombbal nyisd meg újra.');return s;}
 async function bridgeSource(token){const e=await source(session(token).id);return {path:e.path,filename:e.filename};}
 async function proxy(req,res,url){const match=/^\/video-tools\/([a-f0-9]{32})(\/prophetero_final_check\/.*)$/.exec(url.pathname);if(!match)return false;const s=session(match[1]),route=match[2];if(!['GET','POST'].includes(req.method)||!/^\/prophetero_final_check\/(studio|assets\/(studio\.mjs|model\.mjs|guide-model\.mjs|labels\.mjs|studio\.css)|register|resolve|upload|scan|cancel|handoff|repair_compare|guidance|guided_handoff|compare_sources|job\/[a-f0-9-]+|report\/[a-f0-9-]+|preview\/[A-Za-z0-9_.-]+|frame\/[a-f0-9-]+\/[0-9.]+|repair(?:\/[^/?]+)?)$/.test(route))throw Error('Ez a Final Check művelet nem érhető el az átadási felületen.');
  const headers={Origin:new URL(s.backend).origin};for(const key of ['content-type','range'])if(req.headers[key])headers[key]=req.headers[key];const response=await fetchImpl(s.backend+route+url.search,{method:req.method,headers,redirect:'error',signal:AbortSignal.timeout(600000),...(req.method==='POST'?{body:req,duplex:'half'}:{})});const type=response.headers.get('content-type')||'application/octet-stream';if(route==='/prophetero_final_check/studio'||route==='/prophetero_final_check/assets/studio.mjs'){let text=await response.text();if(text.length>2e6)throw Error('Túl nagy Final Check felület.');const base='/video-tools/'+match[1]+'/prophetero_final_check';if(route.endsWith('/studio'))text=text.replaceAll('/prophetero_final_check/',base+'/');else text=text.replace('void init();',`void init().then(async()=>{try{const r=await fetch('/api/video-tools/source?token=${match[1]}');const incoming=await r.json();if(!r.ok)throw Error(incoming.error);setBusy(true);status('A Hub videójának előkészítése…');await addRecord(await request('register',{path:incoming.path}));status('Betöltve a Hubból: '+incoming.filename+'. Ellenőrzés még nem indult.');}catch(e){status(e.message,true);}finally{setBusy(false);}});`);res.writeHead(response.status,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});res.end(text);return true;}
  const output={'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};for(const key of ['content-length','content-range','accept-ranges'])if(response.headers.has(key))output[key]=response.headers.get(key);res.writeHead(response.status,output);if(response.body){const stream=Readable.fromWeb(response.body);stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);}else res.end();return true;
 }
 return {compare,workshop,sound,filmSound,firstCut,page,companionPage,open,importVideo,lastFrame,replacementFrame,prepareReplacement,replacementProject,bridgeSource,proxy,close(){workshop.close?.();sessions.clear();replacementProjects.clear();}};
}
