// 2026-12-02 (Claude) · Scene DNA ↔ Creator Hub híd.
// A Scene DNA saját szerverén fut (a Hub folyamatán belül). Az eredménykártyái fájlműveletet és MI-javaslatot
// ezen át kérnek a Hubtól: a böngészőből csak futás- és snittazonosító jön, útvonal soha; az útvonalat
// a Hub Előzményei keresik ki, és csak a saját, ellenőrzött kimeneti mappájukban dolgoznak.
import {resultID} from './history.mjs';
import {profileContext} from './profiles.mjs';

const ACTIONS=new Set(['state','path','reveal','trash','restore']);
// A Scene DNA eredményei nem profilhoz kötöttek – rendszerként olvassuk őket (mint az MI-címkézés).
const asSystem=fn=>profileContext.run({system:true},fn);

export function createSceneDnaBridge({history,assistant,privacy,generate,shotStatus,shotMedia,reconcileShots,addShotToFilm}={}){
 if(!history)throw Error('A Scene DNA-hídhoz az Előzmények szükségesek.');
 function target(data={}){return {run:String(data.run||''),shot:String(data.shot||''),index:Number(data.index)};}
 async function state(data){
  const e=await history.sceneResult(target(data));
  const loc=e.trashed?null:await history.location(e.id).catch(()=>null);
  return {id:e.id,trashed:!!e.trashed,available:!!loc?.available,shared:Math.max(0,(e.sharedRuns||1)-1),message:loc&&!loc.available?loc.message:''};
 }
 async function files(data={}){
  if(data.quickId!==undefined)return quickFiles(data);
  if(!ACTIONS.has(data.action))throw Error('Ismeretlen fájlművelet.');
  return asSystem(async()=>{
   if(data.action==='state')return state(data);
   const e=await history.sceneResult(target(data));
   if(data.action==='path'){const loc=await history.location(e.id);if(!loc.available)throw Error(loc.message);return {path:loc.path};}
   if(data.action==='reveal')return history.open({id:e.id,action:'folder'});
   if(data.action==='trash'){if(data.confirmed!==true)throw Error('A törléshez külön megerősítés szükséges.');const r=await history.trash({id:e.id,confirmed:true});return {trashed:true,message:r.message};}
   const r=await history.restore({id:e.id});return {restored:true,message:r.message};
  });
 }
 /* MI-javaslat a Scene DNA beállításaihoz: ugyanaz a közös út, mint a CineDirectornál (creativeAdvice, kind:'panel').
    Csak ez az egy feladat (és a helyi modell elengedése) mehet át; a „Csak helyi MI” szabályt a szerver is betartatja. */
 async function advice({op,data}={}){
  if(op==='privacy'){const p=await privacy();return {localOnly:p?.localOnly===true};}
  if(op!=='assistant'||!data||typeof data!=='object')throw Error('Ismeretlen MI-kérés.');
  if(data.action==='release')return assistant({action:'release',model:String(data.model||'').slice(0,200)});
  if(data.action!=='creativeAdvice'||data.kind!=='panel'||data.context?.panel!=='Scene DNA')throw Error('Ismeretlen MI-kérés.');
  return assistant({action:'creativeAdvice',kind:'panel',model:String(data.model||'').slice(0,200),question:String(data.question||'').slice(0,500),context:data.context,...(data.provider?{provider:String(data.provider)}:{})});
 }
 /* „Küldés a Hubnak”: a Scene DNA tervét a Hub generálja (CineDirector-út, H3 vagy LTX). Csak szöveg és a kezdőkép (data URL) jön, útvonal soha. */
 const quickShots=new Map();
 function quickJob(id){
  if(typeof id!=='string'||!quickShots.has(id))throw Object.assign(Error('Ismeretlen snitt.'),{code:'BAD_REQUEST'});
  return quickShots.get(id);
 }
 async function quickFiles({quickId,action,confirmed}){
  if(!reconcileShots||!['reveal','trash','film'].includes(action))throw Error('Ismeretlen fájlművelet.');
  const job=quickJob(quickId);
  if(action==='trash'&&confirmed!==true)throw Error('A törléshez külön megerősítés szükséges.');
  await reconcileShots();
  const id=resultID(quickId.replaceAll('-',''),'director',0);
  if(action==='film'){
   if(!addShotToFilm)throw Error('Ismeretlen fájlművelet.');
   job.filmRequest??=asSystem(async()=>{
    try{return job.filmResult=await addShotToFilm(id);}
    catch(error){delete job.filmRequest;throw error;}
   });
   return job.filmRequest;
  }
  return asSystem(async()=>{
   if(action==='reveal')return history.open({id,action:'folder'});
   const result=await history.trash({id,confirmed:true});
   quickShots.delete(quickId);
   return {trashed:true,message:result.message};
  });
 }
 async function quickStatus({id}={}){const job=quickJob(id);const status=await shotStatus({id,backend:job.backend});return job.filmResult?{...status,film:job.filmResult}:status;}
 async function quickMedia(id,res,range){return shotMedia(new URLSearchParams({id,backend:quickJob(id).backend}),res,range);}
 async function send(data={}){
  const shots=(Array.isArray(data.shots)?data.shots:[]).slice(0,6).map(s=>({title:String(s?.title||'').slice(0,180),prompt:String(s?.prompt||'').slice(0,16000),seconds:Number(s?.seconds),image:typeof s?.image==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(s.image)?s.image:undefined}));
  if(shots.some(s=>!s.image))throw Error('Minden kijelölt snitthez kell kezdőkép.');
  if(shots.some(s=>!s.prompt.trim()))throw Error('Minden kijelölt snitthez kell videóprompt.');
  const quick=data.quick===true;
  if(quick&&(!shotStatus||!shotMedia||shots.length!==1))throw Error('Egyetlen snittet válassz.');
  const result=await generate({kind:data.kind,quality:data.quality,aspect:data.aspect,shots});
  const {backend,...response}=result;
  if(quick){
   const id=response.queued[0].id;
   quickShots.set(id,{backend});
   if(quickShots.size>100)quickShots.delete(quickShots.keys().next().value);
  }
  return response;
 }
 return {files,...(assistant&&privacy?{advice}:{}),...(generate?{send}:{}),...(generate&&shotStatus&&shotMedia?{quickStatus,quickMedia}:{})};
}
