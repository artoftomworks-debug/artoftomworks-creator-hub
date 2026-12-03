// 2026-12-01 (Claude) · Közös filmidővonal.
// A Hub bármely pontjáról (Előzmények, CineDirector, jelenetsor, storyboard) a „🎞 Filmhez” gomb ide teszi a
// kész videót. A klipek egy várólistába kerülnek; a Videóműhely film-módja (/video-studio?film=1) megnyitáskor
// átveszi őket, és a közös film idővonalának végére fűzi. Az export (vágás vagy áttűnés) a Videóműhelyé –
// nincs külön filmexportáló. A forrásvideók érintetlenek maradnak.
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {atomicJSON} from './storage.mjs';
import {isLanguage} from './i18n.mjs';
import {videoWorkshopCore} from './vendor/tools/prompt-studio/video-workshop-core.mjs';

export const FILM_LIMIT=24;
export function filmURL(language='HU'){const lang=isLanguage(language)?language:'EN';return '/video-studio?film=1&lang='+lang;}
export function createFilmTimeline({root,history}){
 const file=path.join(root,'data','film-timeline.json');let db=null,serial=Promise.resolve(),loading=null;
 function init(){return loading||=(async()=>{try{const d=JSON.parse(await readFile(file,'utf8'));db=d?.schema==='creator-hub.film-timeline'&&Array.isArray(d.pending)?d:null;}catch{}db||={schema:'creator-hub.film-timeline',version:1,pending:[]};
  const seen=new Set();
  db.pending=db.pending.filter(entry=>{if(seen.has(entry.id))return false;seen.add(entry.id);return true;});
 })();}
 const persist=()=>atomicJSON(file,db);
 const locked=fn=>{const next=serial.catch(()=>{}).then(fn);serial=next;return next;};
 const view=()=>({pending:db.pending.length,limit:FILM_LIMIT});
 // Csak elkészült, helyben elérhető, nem lomtárban lévő videó kerülhet a filmre.
 async function check(id){const e=await history.item(String(id));if(e.mode!=='video'||e.incomplete||e.preview||e.trashed)throw Error('Csak elkészült videó kerülhet a filmre.');const loc=await history.location(e.id);if(!loc.available)throw Error(loc.message||'A videó nem érhető el.');return e;}
 function add({ids,source=''}={}){return locked(async()=>{await init();
  if(!Array.isArray(ids)||!ids.length||ids.length>FILM_LIMIT)throw Error('1–24 videót adhatsz egyszerre a filmhez.');
  const queued=new Set(db.pending.map(e=>e.id));const list=[...new Set(ids.map(String))].filter(id=>!queued.has(id));if(db.pending.length+list.length>FILM_LIMIT)throw Error('Legfeljebb 24 klip várhat a filmre. Nyisd meg a filmet, hogy átvegye őket.');
  const added=[];for(const id of list){const e=await check(id);added.push({id:e.id,filename:e.filename,source:String(source).slice(0,40),added:Date.now(),token:randomUUID()});}
  if(added.length){const pending=[...db.pending,...added];await atomicJSON(file,{...db,pending});db.pending=pending;}return {...view(),added:added.length};});}
 // A Videóműhely legfeljebb `max` klipet vesz át (a film 24 klipes korlátja miatt); a többi várva marad.
 function take({max=FILM_LIMIT}={}){return locked(async()=>{await init();const n=Math.max(0,Math.min(FILM_LIMIT,Number.isInteger(max)?max:FILM_LIMIT));const out=db.pending.slice(0,n);db.pending=db.pending.slice(n);if(out.length)await persist();return {ids:out.map(e=>e.id),...view()};});}
 async function status(){await init();return {...view(),clips:(await project()).project?.clips.length||0,items:db.pending.map(({id,filename,source})=>({id,filename,source}))};}
 // A film idővonala (Videóműhely-projekt) a szerveren: automatikus mentés, így megnyitásról megnyitásra megmarad.
 const projectFile=path.join(root,'data','film-project.json'),C=videoWorkshopCore();
 async function project(){try{const raw=JSON.parse(await readFile(projectFile,'utf8'));return {project:C.normalize(raw.project),saved:raw.saved||0,versions:raw.versions||null};}catch{return {project:null,saved:0};}}
 function saveProject({project:value,versions}={}){return locked(async()=>{if(!value||typeof value!=='object')throw Error('Hiányzó filmprojekt.');if(JSON.stringify(value).length>4500000)throw Error('A filmprojekt túl nagy.');let p;try{p=C.normalize(value);}catch{throw Error('A filmprojekt nem érvényes.');}const saved=Date.now();const prior=await readFile(projectFile,'utf8').then(JSON.parse).catch(()=>null);const previous=versions===undefined?prior?.versions:versions;const kept=previous?{raw:C.normalize(previous.raw),first:C.normalize(previous.first)}:null;await atomicJSON(projectFile,{schema:'creator-hub.film-project',version:1,saved,project:p,versions:kept,receipts:prior?.receipts||[]});return {saved,clips:p.clips.length};});}
 async function accept({fallback}={},importClip){
  return locked(async()=>{
   await init();
   const saved=await project();
   let next=saved.project||C.normalize(fallback||C.fresh());
   const receipts=(await readFile(projectFile,'utf8').then(JSON.parse).catch(()=>null))?.receipts||[];
   const completed=new Set(receipts);
   const failures=[];
   let added=0;
   const key=entry=>entry.token||JSON.stringify([entry.id,entry.added]);
   for(const entry of db.pending){
    if(completed.has(key(entry)))continue;
    if(next.clips.length>=FILM_LIMIT)break;
    try{
     const {asset}=await importClip({id:entry.id});
     next=C.add(next,asset,'clip');
     completed.add(key(entry));
     added++;
    }catch{failures.push(entry.filename);}
   }
   const removed=db.pending.filter(entry=>completed.has(key(entry)));
   if(added){
    await atomicJSON(projectFile,{schema:'creator-hub.film-project',version:1,saved:Date.now(),project:next,versions:saved.versions,receipts:removed.map(key)});
   }
   const pending=db.pending.filter(entry=>!completed.has(key(entry)));
   if(pending.length!==db.pending.length){
    await atomicJSON(file,{...db,pending});
    db.pending=pending;
   }
   return {project:next,versions:saved.versions,added,failures,...view()};
  });
 }
 return {add,take,accept,status,project,saveProject};
}
