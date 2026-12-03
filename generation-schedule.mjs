// 2026-11-30 (Claude) · Időzített sorozat: a terveket a megadott időpontban teszi a generálási sorba.
// A szerver végzi (a böngészőablak bezárható), és fájlba ment, így a Hub újraindítása után is megmarad.
// 2026-12-01 (Claude) · Adagolás és biztonság:
//  - a sorban egyszerre legfeljebb 20 terv várhat, ezért a tételeket fokozatosan adja át: ha a sor tele van,
//    vár, és a következő körben folytatja (nem bukik el a 21. tételnél);
//  - az azonnali indítás („Sorba állítás most”) is ezen az úton megy, így 100 promptos lista is végigfut;
//  - ha az időpontban a Hub nem futott, és 2 óránál többet késne, „Lekésve” lesz – csak kérésre indul;
//  - hiba vagy lekésés után „Folytatás” a következő, még be nem adott tételtől;
//  - minden tétel sorozatjelölést kap, így egy összeomlás után sem kerül kétszer a sorba.
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {atomicJSON} from './storage.mjs';

const MAX_AHEAD=7*24*3600*1000,KEEP=20,MISS_AFTER=2*3600*1000;
export const QUEUE_FULL=/Legfeljebb \d+ terv várakozhat/;
export function createGenerationSchedule({root,run,free=async()=>Infinity,already=async()=>false,now=Date.now,tickMS=30000,log=()=>{}}){
 const file=path.join(root,'data','generation-schedule.json');let db=null,timer=null,current=null,closed=false,again=false;
 // Egyszer olvas be; a párhuzamos hívások ugyanarra a betöltésre várnak (különben egy késve befejeződő betöltés felülírná a közben felvett sorozatot).
 let loading=null;
 function init(){return loading||=(async()=>{try{const d=JSON.parse(await readFile(file,'utf8'));db=Array.isArray(d.entries)?d:{entries:[]};}catch{db={entries:[]};}})();}
 const persist=()=>atomicJSON(file,{schema:'creator-hub.generation-schedule',version:2,entries:db.entries});
 const view=e=>({id:e.id,at:e.at,label:e.label,state:e.state,items:e.items.length,images:e.items.reduce((n,i)=>n+((i.payload||i)?.count||1),0),done:e.done||0,waiting:!!e.waiting,immediate:!!e.immediate,started:e.started||null,error:e.error||'',created:e.created});
 const active=e=>e.state==='scheduled'||e.state==='running';
 async function add({at,items,label='',immediate=false}){await init();
  const when=immediate?now():Number(at);if(!Number.isFinite(when)||when<now()-60000||when>now()+MAX_AHEAD)throw Error('Az időpont a következő 7 napon belül legyen.');
  if(!Array.isArray(items)||!items.length||items.length>100)throw Error('Az időzített sorozat 1–100 tételből állhat.');
  if(db.entries.filter(active).length>=10)throw Error('Egyszerre legfeljebb 10 időzített sorozat lehet.');
  const e={id:'sch-'+now().toString(36)+'-'+Math.random().toString(36).slice(2,7),at:when,label:String(label).slice(0,120),state:'scheduled',immediate:!!immediate,items:structuredClone(items),created:now(),done:0};
  db.entries.push(e);trim();await persist();ensure();if(immediate)void tick();return view(e);}
 function trim(){while(db.entries.length>KEEP){const i=db.entries.findIndex(x=>!active(x)&&x.state!=='missed'&&x.state!=='failed');const j=i>=0?i:db.entries.findIndex(x=>!active(x));if(j<0)break;db.entries.splice(j,1);}}
 async function list(){await init();return {items:db.entries.map(view).sort((a,b)=>a.at-b.at)};}
 async function cancel(id){await init();const e=db.entries.find(x=>x.id===id);if(!e)throw Error('Ismeretlen időzítés.');if(!['scheduled','running','missed','failed'].includes(e.state))throw Error('Ez az időzítés már elindult vagy lezárult.');e.state='cancelled';e.waiting=false;await persist();return view(e);}
 // Lekésett vagy hibára futott sorozat folytatása a következő, még be nem adott tételtől.
 async function resume(id){await init();const e=db.entries.find(x=>x.id===id);if(!e)throw Error('Ismeretlen időzítés.');if(!['missed','failed'].includes(e.state))throw Error('Csak lekésett vagy hibára futott sorozat folytatható.');
  if(db.entries.filter(active).length>=10)throw Error('Egyszerre legfeljebb 10 időzített sorozat lehet.');
  e.state='scheduled';e.at=now();e.immediate=true;e.error='';e.waiting=false;await persist();ensure();void tick();return view(e);}
 async function feed(e){
  e.state='running';e.started||=now();
  for(let i=e.done||0;i<e.items.length;i++){
   if(closed||e.state!=='running')return;
   if((await free())<=0){if(!e.waiting){e.waiting=true;await persist();}return;}
   const batch={id:e.id,index:i,total:e.items.length,label:e.label};
   // Egy összeomlás az átadás és a mentés között ne adja be kétszer ugyanazt a tételt.
   if(e.inflight===i&&await already(e.id,i)){e.done=i+1;delete e.inflight;await persist();continue;}
   e.inflight=i;e.waiting=false;await persist();
   try{await run(e.items[i],batch);}catch(err){delete e.inflight;if(QUEUE_FULL.test(String(err?.message))){e.waiting=true;await persist();return;}throw err;}
   e.done=i+1;delete e.inflight;await persist();
  }
  e.state='done';e.waiting=false;log('Sorozat kész: '+(e.label||e.id));
 }
 // Egyszerre egy adagolási kör fut; a közben érkező kérés ugyanarra a körre vár, és utána még egy kör jön.
 function tick(){if(closed)return Promise.resolve();if(current){again=true;return current;}current=round().finally(()=>{current=null;});return current;}
 async function round(){await init();
  do{again=false;
   for(const e of db.entries.filter(x=>x.state==='running'||x.state==='scheduled'&&x.at<=now())){
    if(e.state==='scheduled'&&!e.started&&!e.immediate&&now()-e.at>MISS_AFTER){e.state='missed';e.error='';await persist();log('Lekésett sorozat (nem indult el magától): '+(e.label||e.id));continue;}
    if(e.state==='scheduled')log('Sorozat indul: '+(e.label||e.id));
    try{await feed(e);}catch(err){e.state='failed';e.waiting=false;e.error=String(err?.message||err).slice(0,500);}
    await persist();
   }
  }while(again&&!closed);
 }
 function ensure(){if(!timer&&!closed){timer=setInterval(()=>void tick(),tickMS);timer.unref?.();}}
 void init().then(()=>{if(db.entries.some(active))ensure();});
 return {add,list,cancel,resume,tick,close(){closed=true;clearInterval(timer);timer=null;return current||Promise.resolve();}};
}
