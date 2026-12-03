import {guideButton,guides} from './guided-help-ui.mjs';
import {markNew} from './new-feature-ui.mjs';
import {advisorModel} from './ai-review-ui.mjs';
import {stepAdviceChoices,SAMPLING_SOURCE_TEXT,automaticSamplingDefaults} from './sampling-policy.mjs';
import {explicitAspect,presetLabel,sizeAdviceChoices} from './settings.mjs';
import {imageSize} from './preflight-ui.mjs';
import {openOnlineLoras} from './lora-suggest-ui.mjs';
import {getLanguage} from './i18n-ui.mjs';

function element(tag,text){
 const node=document.createElement(tag);
 if(text)node.textContent=text;
 return node;
}

export function openCreativeAdvice({title,task,apply,applyText,applySize,applySuggestion,trySteps,onlineLoras,applyLabel='Darab modellenként',promptLabel,placeholder='',autoRun=false,model:modelOverride,intro,request,notify}){
 const model=modelOverride||advisorModel();
 if(!model){notify(modelOverride===''?'Adj meg felhős modellt az MI-segítőben.':'Válassz helyi modellt a MI-segítőben.',true);return;}
 const dialog=element('dialog');
 dialog.className='generationDialog creativeAdviceDialog';
 const header=element('div');header.className='sectionTitle';
 const close=element('button','Bezárás');close.type='button';
 close.onclick=()=>dialog.close();
 header.append(element('h2',title),close);
 const input=element('input');input.maxLength=500;if(placeholder)input.placeholder=placeholder;input.onkeydown=e=>{if(e.key==='Enter'&&!run.disabled){e.preventDefault();run.click();}};
 const question=element('label',promptLabel);
 question.append(input);
 const run=element('button','Javaslat készítése');run.type='button';
 const status=element('p');status.setAttribute('role','status');
 const output=element('textarea');output.rows=7;output.hidden=true;
 const extra=element('div');
 dialog.append(header,guideButton(title,[{...guides.advice[0],target:()=>input.isConnected?input:run},{...guides.advice[1],target:()=>output}]));
 if(intro)dialog.append(intro);
 if(promptLabel)dialog.append(question);
 dialog.append(run);
 if(onlineLoras){
  const web=element('button','LoRA keresése az interneten');web.type='button';
  web.onclick=()=>openOnlineLoras({request,notify,...onlineLoras(input.value.trim())});
  dialog.append(markNew(web,"online-loras"));
 }
 dialog.append(status,output,extra);
 dialog.addEventListener('close',()=>dialog.remove());
 document.body.append(dialog);
 dialog.showModal();
 run.onclick=async()=>{
  run.disabled=true;status.textContent='Ellenőrzés…';
  output.hidden=true;extra.replaceChildren();
  try{
   const result=await task(model,input.value.trim());
   if(!dialog.open)return;
   output.value=result.text;output.hidden=!result.text;status.textContent='';
   for(const row of result.entries||[]){
    const link=element('a',row.label);link.href=row.url;link.target='_blank';link.rel='noopener';
    const line=element('p');line.append(link);extra.append(line);
   }
   if(applyText&&result.suggestion){
    const field=element('textarea');field.rows=4;field.value=result.suggestion;
    const label=element('label','Javaslat');label.append(field);
    const take=element('button','Javaslat alkalmazása');take.type='button';
    take.onclick=()=>{
     if(!field.value.trim())return;
     try{applyText(field.value.trim());dialog.close();}
     catch(error){status.textContent=error.message;}
    };
    extra.append(label,take);
    if(trySteps){
     const trial=element('button','Két rövid videó összehasonlítása');trial.type='button';
     const updateTrial=()=>{trial.disabled=!count.checkValidity()||!Number.isInteger(count.valueAsNumber)||count.valueAsNumber===result.plan.steps;};
     count.oninput=updateTrial;
     updateTrial();
     trial.onclick=async()=>{
      const value=count.valueAsNumber;
      if(!count.checkValidity()||!Number.isInteger(value)||value===result.plan.steps)return;
      trial.disabled=true;take.disabled=true;run.disabled=true;
      try{await trySteps(value,result.plan);dialog.close();}
      catch(error){status.textContent=error.message;}
      finally{updateTrial();take.disabled=false;run.disabled=false;}
     };
     extra.append(markNew(trial,"video-step-trial"));
    }
   }
   /* Creator Hub 2026-12-02: konkrét javaslatok indoklással – egyenként vagy együtt alkalmazhatók; magától semmi nem változik */
   if(applySuggestion&&result.suggestions?.length){
    const list=element('div');list.className='adviceSuggestions';const rows=[];
    for(const item of result.suggestions){
     const row=element('div');row.className='adviceSuggestion';const take=element('button','Alkalmaz');take.type='button';
     const what=element('strong',item.label);const why=element('span',item.why||'');
     const done=()=>{take.disabled=true;take.textContent='✓ Alkalmazva';updateRest();};
     take.onclick=()=>{try{applySuggestion(item);done();status.textContent='';}catch(error){status.textContent=error.message;}};
     row.append(what,why,take);rows.push({item,take,done});list.append(row);
    }
    /* 2026-12-02: amit nem alkalmazol, az marad – „A többi alkalmazása (n)” csak a maradékra vonatkozik, a „Kész – a többit kihagyom” pedig bezár, és semmit nem állít át */
    const all=element('button','Mind alkalmazása');all.type='button';all.hidden=rows.length<2;all.onclick=()=>{for(const r of rows){if(r.take.disabled)continue;try{applySuggestion(r.item);r.done();}catch(error){status.textContent=error.message;}}};
    const finish=element('button','Kész – a többit kihagyom');finish.type='button';finish.onclick=()=>dialog.close();
    function updateRest(){const left=rows.filter(r=>!r.take.disabled).length,used=rows.length-left;all.hidden=rows.length<2||!left;all.textContent=used?'A többi alkalmazása ('+left+')':'Mind alkalmazása';finish.textContent=left?'Kész – a többit kihagyom':'Kész';}
    const actions=element('div');actions.className='adviceSuggestionActions';actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin-top:6px';actions.append(all,finish);list.append(actions);updateRest();
    extra.append(element('strong','Javasolt beállítások'),list);
   }else if(applySuggestion&&!result.suggestions?.length)extra.append(element('small','Nincs javasolt változtatás – a mostani beállítás megfelel a leírt célnak.'));
   if(result.summary)extra.append(element('p',result.summary));
   if(applySize&&result.size){
    const take=element('button','Méret átvétele');take.type='button';
    take.onclick=()=>{
     try{applySize(result.size);dialog.close();}
     catch(error){status.textContent=error.message;}
    };
    extra.append(take);
   }
   if(apply&&result.count){
    const count=element('input');count.type='number';count.min=1;count.max=result.maxCount||8;count.step=1;count.value=result.count;
    const label=element('label',applyLabel);label.append(count);
    const take=element('button','Javaslat alkalmazása');take.type='button';
    take.onclick=()=>{
     if(!count.checkValidity()||!Number.isInteger(count.valueAsNumber))return;
     try{apply(count.valueAsNumber,result);dialog.close();}catch(error){status.textContent=error.message;}
    };
    extra.append(label,take);
    if(trySteps){
     const trial=element('button','Két rövid videó összehasonlítása');trial.type='button';
     const updateTrial=()=>{trial.disabled=!count.checkValidity()||!Number.isInteger(count.valueAsNumber)||count.valueAsNumber===result.plan.steps;};
     count.oninput=updateTrial;
     updateTrial();
     trial.onclick=async()=>{
      const value=count.valueAsNumber;
      if(!count.checkValidity()||!Number.isInteger(value)||value===result.plan.steps)return;
      trial.disabled=true;take.disabled=true;run.disabled=true;
      try{await trySteps(value,result.plan);dialog.close();}
      catch(error){status.textContent=error.message;}
      finally{updateTrial();take.disabled=false;run.disabled=false;}
     };
     extra.append(markNew(trial,"video-step-trial"));
    }
   }
  }catch(error){if(dialog.open)status.textContent=error.message;}
  finally{run.disabled=false;}
 };
 if(autoRun)queueMicrotask(()=>run.click());else input.focus();
 return dialog;
}

export async function advice(request,model,kind,context,question=''){
 return request('studio/assistant',{action:'creativeAdvice',model,kind,context,question});
}
export function openStepAdvice({request,notify,getPlan,apply,trial}){
 return openCreativeAdvice({title:'Videós lépésszám ajánlása',request,notify,applyLabel:'Lépésszám',trySteps:trial,
  async task(assistant){
   const plan=await getPlan();
   const {model,steps,source,prompt,width,height,duration,negative,sampling,startImage,twoStage,loras}=plan;
   const choices=stepAdviceChoices(model,steps);
   if(!choices.length)throw Error('A lépésszám ennél a workflow-nál nem állítható.');
   const result=await advice(request,assistant,'steps',{
    model:model.name,family:model.family,variant:model.variant,catalogTitle:model.catalogTitle,
    current:steps,source,baseline:automaticSamplingDefaults(model).steps,choices,
    prompt:String(prompt||'').slice(0,2200),negative:String(negative||'').slice(0,400),width,height,duration,
    ...(sampling?{sampler:sampling.sampler,scheduler:sampling.scheduler,cfg:sampling.cfg}:{}),
    startImage,twoStage,loras:loras?.slice(0,8)
   });
   const summary=String(steps)+' · '+(SAMPLING_SOURCE_TEXT[source]||source);
   return {...result,summary,maxCount:1000,plan};
  },
  apply(value,result){apply(value,result.plan);}
 });
}

export function openSizeAdvice({request,notify,prompt,mode,current,families,image,apply}){
 if(!prompt.trim()){notify('Írj promptot a méretajánláshoz.');return;}
 const requested=explicitAspect(prompt);
 const choices=sizeAdviceChoices(mode,current,families,requested);
 return openCreativeAdvice({title:'✦ Méretajánlás',request,notify,applySize:apply,
  async task(model){
   const start=await imageSize(image);
   const result=await advice(request,model,'size',{
    prompt:prompt.slice(0,2200),mode,choices:Object.keys(choices),
    availableSizes:choices,image:start?{width:start.width,height:start.height}:null
   });
   const orientation=requested?.orientation||result.orientation;
   const size=choices[orientation];
   if(!size)throw Error('Az MI nem adott használható képarányt. Próbáld újra.');
   const differs=start?.width&&start?.height&&
    Math.abs(Math.log((start.width/start.height)/(size.width/size.height)))>.12;
   const labels={landscape:'Fekvő',portrait:'Álló',square:'Négyzetes'};
   const approximate=requested&&size.width*requested.height!==size.height*requested.width;
   return {...result,size,summary:labels[orientation]+' · '+presetLabel(size.width,size.height)+
    (approximate?' · A modellkorlátok miatt közelítő arány.':'')+
    (differs?' · A kezdőkép eltérő aránya miatt levágás lehet.':'')};
  }
 });
}

/* Creator Hub 2026-12-02: közös MI-javaslat bármely felülethez (CineDirector, később Scene DNA és a többi).
   describe() → {settings, help, actions:[{id,label,current,choices:[{value,label}]}]}; apply(id,value) állítja át a mezőt.
   A szerver csak a megengedett mezőt és értéket adja vissza; a felület magától semmit nem változtat. */
/* a felület nyelvén válaszol – ugyanúgy, mint a MI-segítő (assistant-ui.mjs noteLanguage): az angol nyelvnév az Intl-ből, nincs saját nyelvlista */
const answerLanguage=()=>{try{return new Intl.DisplayNames(['en'],{type:'language'}).of(String(getLanguage?.()||'HU').toLowerCase())||'Hungarian';}catch{return 'Hungarian';}};
export function panelSuggestionLabels(suggestions,actions){
 return (suggestions||[]).map(s=>{const a=actions.find(x=>x.id===s.action),c=a?.choices.find(o=>o.value===s.value);return a&&c?{...s,label:a.label+': '+c.label}:null;}).filter(Boolean);
}
export async function openPanelAdvice({title='✦ Kérdezd az MI-t',panel,describe,apply,request,notify,placeholder='',order=[],projectLocalOnly=false}){
 /* 2026-12-02: helyi vagy felhős MI – amit a felhasználó az MI-segítőben választott. Felhőnél jól látható jelzés és „Mi megy ki?”; „Csak helyi MI” (stúdió vagy projekt) mellett mindig helyi. */
 let provider='ollama',remoteModel='';try{provider=localStorage.getItem('creatorHub.assistantProvider')||'ollama';remoteModel=localStorage.getItem('creatorHub.assistantRemoteModel')||'';}catch{}
 let privacy={localOnly:false};try{privacy=await request('privacy');}catch{}
 const cloud=['openai','claude','gemini'].includes(provider)&&!privacy.localOnly&&!projectLocalOnly;
 if(cloud&&!remoteModel){notify('Adj meg felhős modellt az MI-segítőben.',true);return null;}
 const intro=document.createElement('div');intro.className='adviceWhere';
 if(cloud){const name={openai:'OpenAI',claude:'Claude',gemini:'Gemini'}[provider];intro.dataset.cloud='1';intro.append(element('strong','☁ Felhős MI: '+name+' · '+(remoteModel||'?')),element('small','Ez a kérés a szolgáltatóhoz megy. Csak szöveg: a beállítások, a magyarázó szövegek és a kérdésed – kép, fájl, útvonal és kulcs nem.'));
  const what=document.createElement('details');what.append(element('summary','Mi megy ki?'));const pre=element('pre');pre.className='adviceOutgoing';what.append(pre);what.addEventListener('toggle',()=>{if(what.open){const d=describe();pre.textContent=JSON.stringify({panel,settings:d.settings,actions:(d.actions||[]).map(a=>({id:a.id,current:a.current,choices:a.choices.map(c=>c.value)}))},null,1).slice(0,6000);}});intro.append(what);}
 else intro.append(element('small',privacy.localOnly||projectLocalOnly?'🔒 Csak helyi MI – a kérés nem hagyja el a gépet.':'💻 Helyi MI – a kérés nem hagyja el a gépet.'));
 let actions=[];
 return openCreativeAdvice({title,request,notify,placeholder,intro,...(cloud?{model:remoteModel}:{}),promptLabel:'Mi a célod? (üresen hagyva átnézi a mostani beállítást)',
  async task(model,question){
   const d=describe();actions=d.actions||[];
   const result=await request('studio/assistant',{action:'creativeAdvice',model,kind:'panel',context:{panel,language:answerLanguage(),...d},question,...(cloud?{provider}:{})});
   const sorted=[...(result.suggestions||[])].sort((a,b)=>(order.indexOf(a.action)+1||99)-(order.indexOf(b.action)+1||99));
   return {text:result.text||'',suggestions:panelSuggestionLabels(sorted,actions)};
  },
  applySuggestion:item=>apply(item.action,item.value)});
}
