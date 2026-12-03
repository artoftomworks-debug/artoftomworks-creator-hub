import { LANGUAGES } from './i18n.mjs';

const words=["Hang hozzáadása","Hangellenőrzés","Környezeti hang","Hanghatás","Zene","Saját hangfájl","Hangtár","Egyszerű hang készítése","Nyugodt","Feszült","Lendületes","Kezdés (mp)","Hossz (mp)","Hangerő (dB)","Halkítás az eredeti hang alatt","Meghallgatás a képpel","Alkalmaz hangsávként","Néma vagy nagyon halk szakasz","Hirtelen csend az előző snitt után","Nagy hangerőváltás","Javaslat használata","Nem találtam javítandó hangváltást.","A hangsáv bekerült a filmbe. A Visszavonás gombbal kiveheted.","A film megváltozott. Ellenőrizd újra.","Hang előkészítése…","A hangellenőrzés folyamatban…","A helyi MI a képből ajánlott hangtári mintát.","Kiegyenlítés bekapcsolása","Leúsztatás az előző snitt végén"];
const fieldWords=["Hang típusa","Hang forrása","Hangminta a hangtárból","Hangulat","Választás a hangtárból"];
export function mountFilmSound({host,lang,tr,C,getProject,change,perform,upload,rememberAsset,preview,post,fail,onFindings=()=>{}}){
 const w=words.map(tr);
 const [typeText,sourceText,sampleText,moodText,libraryText]=fieldWords.map(tr);
 const el=(name,text)=>{const n=document.createElement(name);if(text)n.textContent=text;return n;};
 const row=()=>{const n=el('div');n.className='vw-row';return n;};
 const btn=(text,action)=>{const n=el('button',text);n.type='button';n.onclick=action;return n;};
 const select=(pairs)=>{const n=el('select');n.append(...pairs.map(([value,text])=>new Option(text,value)));return n;};
 const label=(title,input)=>{const n=el('label',title);n.append(input);return n;};
 const number=(min,max,value,step)=>Object.assign(el('input'),{type:'number',min,max,value,step});
 const panel=el('details'),summary=el('summary',w[0]),bar=row(),findings=el('div'),form=row();
 summary.dataset.hubNew='film-sound-assistant';
 const kind=select([['ambience',w[2]],['effect',w[3]],['music',w[4]],['file',w[5]]]);
 const method=select([['sample',libraryText],['create',w[7]]]);
 const sample=select([]),mood=select([['calm',w[8]],['dramatic',w[9]],['energetic',w[10]]]);
 const file=Object.assign(el('input'),{type:'file',accept:'audio/*,.wav,.mp3,.ogg,.m4a,.flac'});
 const at=number(0,1800,0,.1),span=number(.1,1800,5,.1),gain=number(-60,12,-16,1);
 const duck=Object.assign(el('input'),{type:'checkbox',checked:true});
 const notice=el('p');notice.setAttribute('role','status');
 const check=btn(w[1],()=>{panel.open=true;void checkFilm();}),listen=btn(w[15],()=>void use(false)),apply=btn(w[16],()=>void use(true));
 const listenOriginal=btn(w[12]+' · '+w[15],()=>{const p=getProject();if(p.clips.length)void preview(p);});
 listenOriginal.textContent=tr('Eredeti lejátszása');
 const sourceField=label(sourceText,method),sampleField=label(sampleText,sample),moodField=label(moodText,mood),fileField=label(w[5],file);
 host.append(check);bar.append(listenOriginal);form.append(label(typeText,kind),sourceField,sampleField,moodField,fileField,label(w[11],at),label(w[12],span),label(w[13],gain),label(w[14],duck));
 panel.append(summary,bar,findings,form,row(),notice);
 panel.children[4].append(listen,apply);host.after(panel);
 const sampleTitlesOrder=['EN',...LANGUAGES.filter(code=>code!=='EN')];
 let samples=[],catalog=null,savedAsset=null,queued=false,initialized=false,replacing=[];
 const normalTitle=summary.textContent;
 const replaceCount=tr('Hangcsere – kijelölt snittek');
 const cancelReplace=btn(tr('Vissza a hang hozzáadásához'),()=>setReplacement([]));
 cancelReplace.hidden=true;bar.append(cancelReplace);
 function setReplacement(ids){
  replacing=[...ids];summary.firstChild.textContent=ids.length?replaceCount+' ('+ids.length+')':normalTitle;
  cancelReplace.hidden=!ids.length;
  at.parentElement.style.display=span.parentElement.style.display=ids.length?'none':'';
  if(ids.length){panel.open=true;void load().catch(fail);panel.scrollIntoView({block:'nearest',behavior:'smooth'});}
 }
 function signature(){return JSON.stringify(getProject());}
 function title(a){return a.title?.[Math.max(0,sampleTitlesOrder.indexOf(lang))]||a.id;}
 async function json(url,settings){const response=await fetch(url,settings),body=await response.json();if(!response.ok)throw Error(body.error);return body;}
 function load(){return catalog??=json('/api/sound/status').then(result=>{samples=result.samples||[];update();}).catch(error=>{catalog=null;throw error;});}
 function update(){
  const key=sample.value;
  sample.replaceChildren(...samples.filter(a=>a.kind===kind.value).map(a=>new Option(title(a),a.id)));
  if([...sample.options].some(o=>o.value===key))sample.value=key;
  const own=kind.value==='file',usingSample=method.value==='sample';
  sourceField.style.display=own?'none':'';
  sampleField.style.display=own||!usingSample?'none':'';
  moodField.style.display=own||usingSample?'none':'';
  fileField.style.display=own?'':'none';
  duck.parentElement.hidden=kind.value!=='music';
 }
 kind.onchange=()=>{sample.value='';update();};
 method.onchange=update;
 file.onchange=()=>{savedAsset=null;};
 panel.ontoggle=()=>{
  if(!panel.open)return;
  if(!initialized){const p=getProject();span.value=Math.max(.1,C.duration(p)).toFixed(2);initialized=true;}
  void load().catch(fail);
 };
 function options(){
  const p=getProject(),ranges=C.soundRanges(p,replacing);
  const start=replacing.length?ranges[0]?.at:Number(at.value),length=replacing.length?Math.max(0,...ranges.map(v=>v.span)):Number(span.value),volume=Number(gain.value),total=C.duration(p);
  if(!p.clips.length||!Number.isFinite(start)||start<0||start>=total||!Number.isFinite(length)||length<.1||!Number.isFinite(volume)||volume< -60||volume>12){[at,span,gain].forEach(n=>n.reportValidity());throw Error(w[23]);}
  return {p,start,length:Math.min(length,total-start),volume};
 }
 async function assetFor(length){
  const key=JSON.stringify([kind.value,method.value,sample.value,mood.value,kind.value==='file'?'file':method.value==='create'?length:null]);
  if(savedAsset?.key===key)return savedAsset.asset;
  let asset;
  if(kind.value==='file'){
   const selected=file.files[0];if(!selected)throw Error(w[5]);
   asset=await upload(selected);
  }else if(method.value==='create'){
   ({asset}=await post('audio-create',{kind:kind.value,mood:mood.value,seconds:length}));
  }else{
   await load();if(!sample.value)throw Error(w[6]);
   const headers={'Content-Type':'application/json','X-Prompt-Studio-Action':'sound-workshop'};
   const result=await json('/api/sound/prepare',{method:'POST',headers,body:JSON.stringify({name:title(samples.find(a=>a.id===sample.value)),tracks:[{key:'sample:'+sample.value}]})});
   asset=result.transfer.items[0].asset;
  }
  if(!asset.audio||asset.video)throw Error(w[5]);
  asset=C.asset(asset);rememberAsset(asset);savedAsset={key,asset};return asset;
 }
 function running(value){queued=value;for(const b of [check,listen,apply,listenOriginal])b.disabled=value;}
 async function use(save){
  if(queued)return;
  running(true);notice.textContent=w[24];
  try{
   const expected=signature(),selected=[...replacing],{p,start,length,volume}=options(),loop=kind.value==='music'||kind.value==='ambience';
   const lower=kind.value==='music'&&duck.checked,asset=await perform(()=>assetFor(length));
   if(!asset)return;
   if(expected!==signature())throw Error(w[23]);
   const settings={at:start,span:length,loop,gain:volume,fadeIn:loop?.15:.02,fadeOut:loop?.35:.1,duck:lower};
   const next=selected.length?C.replaceSound(p,selected,asset,settings):C.add(p,asset,'sound');
   if(!selected.length)Object.assign(next.sounds.at(-1),settings);
   if(save){change(value=>Object.assign(value,next));notice.textContent=w[22];}
   else{notice.textContent='';await preview(next);}
  }catch(error){notice.textContent=tr(error.message);}finally{running(false);}
 }
 async function checkFilm(){
  if(queued)return;
  running(true);notice.textContent=w[25];findings.replaceChildren();onFindings([]);
  try{
   const expected=signature();
   await load();
   const result=await perform(signal=>post('audio-check',{project:getProject()},false,signal));
   if(!result)return;
   if(expected!==signature())throw Error(w[23]);
   onFindings(result.findings);
   notice.textContent=result.reviewed?w[26]:result.findings.length?'':w[21];
   for(const finding of result.findings){
    const wrapper=row(),range=finding.first===finding.last?String(finding.first):finding.first+'–'+finding.last;
    wrapper.dataset.first=finding.first;wrapper.dataset.last=finding.last;
    wrapper.append(el('span',range+'. · '+w[{silent:17,gap:18,jump:19}[finding.type]]));
    const suggestion=samples.find(a=>a.id===finding.sample);
    if(finding.type==='jump')wrapper.append(btn(w[27],()=>{if(signature()!==expected){notice.textContent=w[23];return;}change(next=>{next.output.levelAudio=true;});notice.textContent=tSaved();}));
    else{
     wrapper.append(btn(w[20]+(suggestion?' · '+title(suggestion):''),()=>{
      if(signature()!==expected){notice.textContent=w[23];return;}
      setReplacement([]);
      kind.value=suggestion?.kind||'ambience';method.value='sample';update();if(suggestion)sample.value=suggestion.id;
      at.value=finding.at.toFixed(2);span.value=Math.max(.1,finding.end-finding.at).toFixed(2);kind.focus();
     }));
     if(finding.type==='gap')wrapper.append(btn(w[28],()=>{
      if(signature()!==expected){notice.textContent=w[23];return;}
      change(next=>{const before=next.clips[finding.first-2];if(before)before.audioFadeOut=.35;});
      notice.textContent=tSaved();
     }));
    }
    findings.append(wrapper);
   }
  }catch(error){notice.textContent=tr(error.message);}finally{running(false);}
 }
 function tSaved(){return tr('A módosítás alkalmazva.');}
 update();
 return {setReplacement,open:()=>{panel.open=true;panel.scrollIntoView({block:'center'});},showFinding:shot=>{panel.open=true;const item=[...findings.children].find(n=>shot>=Number(n.dataset.first)&&shot<=Number(n.dataset.last));(item||findings).scrollIntoView({block:'center',behavior:'smooth'});item?.querySelector('button')?.focus({preventScroll:true});}};
}

