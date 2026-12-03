// 2026-11-30 (Claude) · ☰ Promptlista-sorozat: sok prompt egyszerre (lista vagy CSV), változó szavakkal ({a|b}),
// azonnali sorba állítással vagy időzítve (a szerver indítja, a böngészőablak bezárható).
import {parsePromptList,buildBatch,planForItem,hasWildcards} from './batch-prompts.mjs';
// 2026-12-01 (Claude): a „Sorba állítás most” is a szerver adagolóján megy (a 20-as sorkorlát miatt), élő állapotlista, Lekésve / Folytatás.
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const pad=n=>String(n).padStart(2,'0');
// A megadott óra:perc következő előfordulása (ma, vagy ha már elmúlt, holnap).
export function nextTime(hhmm,now=new Date()){const m=/^(\d{1,2}):(\d{2})$/.exec(String(hhmm||''));if(!m||+m[1]>23||+m[2]>59)throw Error('Az időpontot ÓÓ:PP alakban add meg.');const t=new Date(now);t.setHours(+m[1],+m[2],0,0);if(t<=now)t.setDate(t.getDate()+1);return t;}
// Futás közben összerakott üzenetek – a fordítási katalógus sablonkulcsaihoz igazodnak (${0}…).
export const batchStartedText=n=>'A sorozat elindult: '+n+' kép kerül fokozatosan a sorba. Az ablak bezárható.';
export const progressText=(done,total)=>done+' / '+total+' tétel átadva';
export function scheduleStateText(i){if(i.state==='running'&&i.waiting)return 'Fut · vár szabad helyre a sorban';return ({scheduled:'Vár',running:'Fut',done:'Kész',failed:'Hiba',cancelled:'Visszavonva',missed:'Lekésve'})[i.state]||i.state;}
export function openBatch({getPlan,request,notify=()=>{}}){
 let base;try{base=getPlan();}catch(e){notify(e.message,true);return;}
 const d=el('dialog',null,'generationDialog batchDialog'),head=el('div',null,'sectionTitle'),close=el('button','Bezárás');close.type='button';close.onclick=()=>d.close();
 head.append(el('h2','☰ Promptlista-sorozat'),close);
 const intro=el('p','Soronként egy prompt (a # kezdetű sor megjegyzés), vagy CSV „prompt” fejléccel (opcionálisan „negative” és „count” oszloppal). Változó szavak: {piros|kék|zöld}. A modell és a többi beállítás a mostani marad.','muted');
 const area=el('textarea');area.rows=8;area.placeholder='a red fox in the snow, {morning|sunset} light\nportrait of an old fisherman, {35mm|85mm} lens';
 const file=el('input');file.type='file';file.accept='.txt,.csv,text/plain,text/csv';
 const fileLab=el('label','Fájl betöltése · .txt vagy .csv');fileLab.append(file);
 const row=el('div',null,'bRow');
 const modeLab=el('label','Változó szavak'),mode=el('select');mode.append(new Option('Véletlen választás képenként','random'),new Option('Minden kombináció','all'));modeLab.append(mode);
 const perLab=el('label','Kép promptonként'),per=el('input');per.type='number';per.min='1';per.max='24';per.value=String(Math.max(1,Math.min(24,Number((base.payload||base).count)||1)));perLab.append(per);
 row.append(modeLab,perLab);
 const review=el('p','',  'bReview'),status=el('p','',  'bStatus');status.setAttribute('role','status');
 const now=el('button','Sorba állítás most','primary');now.type='button';
 const when=el('input');when.type='time';when.value='23:00';
 const later=el('button','Időzítés');later.type='button';
 const timeRow=el('div',null,'bRow');const timeLab=el('label','Indítás időpontja');timeLab.append(when);timeRow.append(timeLab,later);
 const listBox=el('div',null,'bScheduled');
 let batch=null;
 function check(){try{const rows=parsePromptList(area.value);batch=buildBatch(rows,{mode:mode.value,perPrompt:Number(per.value)});const w=rows.some(r=>hasWildcards(r.prompt));review.textContent=rows.length+' prompt · '+batch.items.length+' tétel · összesen '+batch.total+' kép'+(w?' · változó szavakkal':'');now.disabled=later.disabled=false;}catch(e){batch=null;review.textContent=area.value.trim()?e.message:'';now.disabled=later.disabled=true;}}
 area.oninput=mode.onchange=per.oninput=check;
 file.onchange=async()=>{const f=file.files?.[0];if(!f)return;if(f.size>2*1024*1024){status.textContent='A fájl legfeljebb 2 MB lehet.';return;}area.value=await f.text();check();};
 const plans=()=>batch.items.map(it=>planForItem(base,it));
 now.onclick=async()=>{if(!batch)return;now.disabled=true;try{await request('generation/schedule',{immediate:true,items:plans(),label:batch.total+' kép · '+(area.value.trim().split(/\r?\n/)[0]||'').slice(0,60)});status.textContent=batchStartedText(batch.total);notify(batchStartedText(batch.total));await refresh();}catch(e){status.textContent=e.message;}now.disabled=false;};
 later.onclick=async()=>{if(!batch)return;later.disabled=true;try{const t=nextTime(when.value);await request('generation/schedule',{at:t.getTime(),items:plans(),label:batch.total+' kép · '+(area.value.trim().split(/\r?\n/)[0]||'').slice(0,60)});status.textContent='Időzítve: '+t.toLocaleDateString()+' '+pad(t.getHours())+':'+pad(t.getMinutes())+'. A böngészőablak bezárható – a Hub (és a gép) fusson.';await refresh();}catch(e){status.textContent=e.message;}later.disabled=false;};
 async function refresh(){try{const r=await request('generation/scheduled',{});listBox.replaceChildren();const items=(r.items||[]).filter(i=>['scheduled','running','missed','failed'].includes(i.state)||Date.now()-i.at<24*3600e3);if(!items.length)return;listBox.append(el('h3','Futó és időzített sorozatok'));
  const act=(label,route,i)=>{const x=el('button',label);x.type='button';x.onclick=async()=>{x.disabled=true;try{await request(route,{id:i.id});await refresh();}catch(e){status.textContent=e.message;x.disabled=false;}};return x;};
  for(const i of items){const line=el('div',null,'bItem');const t=new Date(i.at);line.append(el('span',t.toLocaleDateString()+' '+pad(t.getHours())+':'+pad(t.getMinutes())+' · '+i.images+' kép'),el('b',scheduleStateText(i)));if(i.state==='running'||i.done&&i.state!=='done')line.append(el('span',progressText(i.done,i.items)));if(i.state==='missed')line.append(el('span','A Hub nem futott az időpontban.'));if(i.error)line.append(el('span',i.error));
   if(['scheduled','running'].includes(i.state))line.append(act('Visszavonás','generation/schedule-cancel',i));if(i.state==='missed')line.append(act('Indítás most','generation/schedule-run',i));if(i.state==='failed')line.append(act('Folytatás','generation/schedule-run',i));listBox.append(line);}}catch{}}
 const poll=setInterval(()=>{if(d.open)void refresh();},4000);
 const style=el('style');style.textContent='.batchDialog{width:min(680px,95vw)}.batchDialog textarea{width:100%;box-sizing:border-box;font-family:inherit}.batchDialog .bRow{display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin:8px 0}.batchDialog .bRow label{display:grid;gap:4px}.batchDialog .bReview{font-weight:600;min-height:1.2em}.batchDialog .bStatus{min-height:1.2em}.batchDialog .bScheduled h3{margin:12px 0 6px;font-size:15px}.batchDialog .bItem{display:flex;gap:8px;align-items:center;justify-content:space-between;border-top:1px solid #ffffff1a;padding:4px 0;font-size:13px}';
 d.append(style,head,intro,area,fileLab,row,review,now,timeRow,status,listBox);d.addEventListener('close',()=>{clearInterval(poll);d.remove();});document.body.append(d);check();void refresh();d.showModal();area.focus();
}
