import {contextText} from './i18n-ui.mjs';
const getLanguage=()=>document.documentElement.lang.slice(0,2).toUpperCase()||'HU';

// 2026-12-01: egy szótár – a lépésekben csak a magyar forrásszöveg van; a fordítás a locales/*.json-ban („guide.step::…”).
const step=(hu,target,done)=>({hu,target,done});
const openTool=step('Nyisd meg az eszközt. Ha külön ablak nyílik, itt továbbra is elolvashatod a következő lépést.');
const tools={
 'hub-cinedirector':[
  step('Húzz egy kezdőképet a panelre, majd írd le egy mondatban, mi történjen a videóban.'),
  step('Válassz egy rövid hosszt és rögzített kamerát, majd kattints a H3 és LTX összehasonlítása gombra.'),
  step('Nézd meg egymás mellett a két változatot. Az Előzményekben jelöld kedvencnek a jobbat, majd nyisd vissza a CineDirectorban.')],
 'prompt-studio':[
  step('Válaszd ki a feladatot, például Képből videó. Töltsd be a kezdőképet, ha a feladat kéri.'),
  step('Adj meg egy rövid ötletet, kérj promptjavaslatot, majd olvasd át és másold át az alkotásba.')],
 'scene-dna':[
  step('Hozz létre egy projektet, majd adj hozzá egy jelenetet és egy beállítást.'),
  /* 2026-12-02: egyszerű nézet */step('Írd le a jelenetet (cím és ötlet), válaszd ki a képarányt és a snittek számát, majd nyomd meg a „Snittek javaslata” gombot.'),
  step('Minden snitthez adj kezdőképet. Ha valami hiányzik, a lap tetején a „Videó készítése a Hubbal” doboz kiírja, és a „Mutasd, hol” odavisz.'),
  step('Válaszd ki a modellt (H3: gyorsabb, LTX: részletesebb) és a minőséget, majd nyomd meg a „▶ Küldés a Hubnak” gombot. A futást a Hub „Most fut” sávja mutatja, a kész videók a Hub Előzményeibe és a CineDirectorba kerülnek.')],
 'video-studio':[
  step('Tölts be egy videót, majd helyezd az idővonalra.'),
  step('Tekintsd meg a vágást, majd válaszd ki az export beállításait.')],
 'loop-lab':[step('Tölts be egy klipet, állítsd be a hurok két végét, és ellenőrizd az átmenetet export előtt.')],
 'image-editor':[step('Nyiss meg egy képet, próbáld ki a szerkesztőeszközöket, majd mentsd a változatot.')],
 upscale:[step('Nyisd meg a letöltött workflow-t a ComfyUI-ban, válassz képet, és ellenőrizd a workflow-ban jelzett modellt.')],
 detail:[step('Válassz képet, és nézd meg nagyítva a fontos részleteket.')],
 'prophetero-scene-planner':[
  step('Válassz H3-workflow-t vagy tölts be egy mentett Planner-projektet. Add meg a kezdőképet és a jelenet eseményeit.'),
  step('Ellenőrizd az időzítést, majd exportáld a kész workflow-t a ComfyUI-hoz.')],
 'prophetero-video-studio':[step('Nyisd meg a letöltött workflow-t a ComfyUI-ban. Rövid klipen próbáld ki a mozgássimítást vagy a felskálázást.')],
 'prophetero-take-mixer':[step('Nyisd meg a letöltött workflow-t a ComfyUI-ban. Válaszd ki külön a képet és a hangot adó klipet.')],
 'take-compare':[step('Válassz legalább két változatot, játszd le őket, és jelöld meg a kedvencedet.')],
 'audio-fix':[step('Válassz egy klipet, hallgasd meg a hangot, majd ellenőrizd a javított változatot.')],
 'final-check':[step('Töltsd be a kész változatot, és export előtt ellenőrizd a képet, a hangot és a vágásokat.')],
 'test-bench':[step('Jelölj ki egy tesztet, és egyszerre csak egy beállítást változtass az összehasonlításhoz.')],
 'hub-finishing':[step('Az Előzményekben jelölj ki kész videókat, válassz utómunkát, és ellenőrizd a kapott változatot.')],
};
export const workshopGuide=id=>tools[id]?[openTool,...tools[id]]:null;

const activeImage=s=>!!s[s.mode]?.image&&s[s.mode].useImage!==false;
export function creationGuide(mode,state,targets={}){
 const {selector=mode==='video'?'#videoMode':'#imageMode',image='#chooseImage',model='#automaticModel',prompt='#prompt',start='#start',modelDone,promptDone}=targets;
 return [
  step(mode==='video'?'Válaszd a Videó módot.':'Válaszd a Kép módot.',selector,()=>state().mode===mode),
  ...(mode==='video'?[step('Tölts be egy kezdőképet, és kapcsold be a használatát.',image,()=>activeImage(state()))]:[]),
  step('Válassz elérhető modellt az alkotáshoz.',model,modelDone||(()=>{
    const value=state()[mode];
    return !!value?.automatic?.id&&!value.blockedModel;
  })),
  step(mode==='video'?'Írd le, mi mozduljon meg. A prompt melletti MI-segítő a kezdőképből is tud javasolni.':'Írd le, mit szeretnél látni. Ötletért nyisd meg a prompt melletti MI-segítőt.',prompt,promptDone||(()=>!!state()[mode]?.prompt?.trim())),
  step('Nézd át a beállításokat, majd indítsd el a generálást.',start),
  step('Az előnézetnél követheted a haladást, és ott nyithatod meg az elkészült eredményt.','#monitor')
 ];
}
export const guides={
 tags:[
  step('Kapcsold be a címkézést. Képelemzéshez válassz helyi képfelismerő modellt.','.aiTagModel'),
  step('Ha a régebbi képeket is címkéznéd, engedélyezd a háttérfeldolgozást.')],
 diagnostics:[
  step('Olvasd el a hibát. Ha további magyarázat kell, kérd a helyi segítő értelmezését.','#studioError .errorExplanation'),
  step('Olvasd át a javasolt teendőket, és válaszd ki a helyzetednek megfelelőt.')],
 ideas:[
  step('Jegyezz fel egy ötletet. Képet és címkéket is adhatsz hozzá.','#ideaDialog textarea'),
  step('Mentsd el, majd a találat műveleteivel készíts belőle promptot vagy jelenetet.')],
 motion:[
  step('Kapcsold be a kameramozgást, és válassz egy mozgást, ami illik a jelenethez.','#motionEnabled'),
  step('Nézd át, hogyan egészíti ki a videópromptot, majd térj vissza az alkotáshoz.')],
 sound:[
  step('Játszd le a klipet, és állítsd be a hangerőt vagy adj hozzá háttérzenét.','#soundDialog video'),
  step('Készíts új változatot, majd hallgasd vissza az Előzményekben.')],
 assistant:[
  step('Válassz helyi segítőmodellt. Képes feladathoz képet fogadó modell kell.','#assistantModel',()=>!!document.querySelector('#assistantModel')?.value),
  step('Válassz feladatot. Kezdőképből videóhoz ellenőrizd a kezdőkép bélyegképét.','#assistantTask'),
  step('Írd le a szándékodat, majd kérj javaslatot.','#assistantRun'),
  step('Olvasd át a javaslatot, majd alkalmazd vagy másold ki.','#assistantResult')],
 scene:[
  step('Írd le, mi történjen az előző videó után.','#sceneNextPrompt'),
  step('Állítsd be a kameramozgást és a jelenet hosszát.','#sceneCamera'),
  step('Töltsd be a jelenettervet, majd az Alkotásban nézd át a kezdőképet és a promptot.','#sceneApply')],
 storyboard:[
  step('Adj hozzá egy jelenetet, és írd le röviden, mi történik benne.'),
  step('Készíts kulcsképet, válaszd ki a változatot, majd indíts videót a képből.'),
  step('Ellenőrizd a jelenetek sorrendjét és a kiválasztott videókat összeállítás előtt.')],
 nextScene:[
  step('Töltsd ki a folytonossági lapot. Az MI leírhatja az előző képen látható részleteket.','.nsSheet'),
  step('Írd le, mi történjen ezután, és ellenőrizd a következő jelenet promptját.'),
  step('Készíts jelölteket, és válaszd ki a folytatáshoz illő képet.','.nsCands')],
 advice:[
  step('Add meg, miben kérsz segítséget, majd kérj javaslatot.'),
  step('Olvasd át az eredményt. Csak azokat a beállításokat alkalmazd, amelyeket ki szeretnél próbálni.')],
 review:[
  step('Várd meg a kiválasztott képek vagy videók kiértékelését.','.arList'),
  step('Nézd meg a javasolt sorrendet, majd válaszd ki a számodra megfelelő változatot.')],
 lora:[
  step('Nézd át a modellcsaládhoz illő LoRA-javaslatokat.'),
  step('Válassz LoRA-t és erősséget. Nézd át a trigger szavakat, mielőtt a prompthoz adod őket.')],
};

const COPY_HU=['Vezess végig','Előző','Következő','Befejezés','Bezárás','Mutasd a mezőt','Eszköz megnyitása','A mező akkor jelenik meg, amikor elérhetővé válik.'];
export function insideWorkshopGuide(id,targets){
 const steps=tools[id];
 return steps?.map((item,index)=>({...item,target:targets[index]}));
}

const element=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
const button=(text,action)=>Object.assign(element('button',text),{type:'button',onclick:action});

export function guideButton(title,steps,{language,launch,reveal,prepare,entry}={}){
 const strings=()=>COPY_HU.map((hu,i)=>contextText('guide.copy'+i,hu));
 const triggerLabel=()=>typeof entry==='function'?entry():strings()[0];
 const panel=element('section');
 panel.className='guidedPanel';
 panel.dataset.i18nIgnore='';
 panel.hidden=true;
 /* 2026-12-01: a panel címe is a közös szótárból (korábban minden nyelven magyar maradt) */const titleText=()=>contextText('guide.title',title);
 panel.setAttribute('aria-label',titleText());
 const trigger=button(triggerLabel(),()=>{
  if(!panel.hidden){close();return;}
  activeClose.get(panel.closest('dialog')||document.body)?.(false);
  stepsForRun=typeof steps==='function'?steps():steps;
  if(!stepsForRun?.length)return;
  const root=panel.closest('dialog')||document.body;
  panel.hidden=false;
  if(root!==document.body)root.addEventListener('close',()=>close(false),{once:true});
  activeClose.set(root,close);
  trigger.setAttribute('aria-expanded','true');
  index=nextIncomplete(0);
  render();
  text.focus();
 });
 trigger.setAttribute('aria-expanded','false');
 const host=element('div');host.className='guidedHelp';
 const heading=element('strong',titleText()),position=element('span'),text=element('p'),feedback=element('p'),nav=element('div');
 position.setAttribute('aria-hidden','true');
 text.tabIndex=-1;
 text.setAttribute('aria-live','polite');
 feedback.setAttribute('role','status');
 nav.className='inline guidedActions';
 let index=0,stepsForRun=[],highlighted=null;
 function clearHighlight(){highlighted?.classList.remove('guidedTarget');highlighted=null;}
 function close(restoreFocus=true){
  clearHighlight();panel.hidden=true;trigger.setAttribute('aria-expanded','false');
  const root=panel.closest('dialog')||document.body;
  if(activeClose.get(root)===close)activeClose.delete(root);
  if(restoreFocus)trigger.focus();
 }
 function nextIncomplete(from){
  while(from<stepsForRun.length-1&&stepsForRun[from].done?.())from++;
  return from;
 }
 function render(){
  clearHighlight();
  trigger.textContent=triggerLabel();
  const locale=language?.()||getLanguage(),l=strings(),current=stepsForRun[index];
  position.textContent=(index+1)+' / '+stepsForRun.length;
  text.textContent=contextText('guide.step',current.hu);
  feedback.textContent='';
  const back=button(l[1],()=>{index--;render();text.focus();});back.disabled=index===0;
  const next=button(index===stepsForRun.length-1?l[3]:l[2],()=>{
   if(index===stepsForRun.length-1){close();return;}
   index=nextIncomplete(index+1);render();text.focus();
  });
  nav.replaceChildren(back);
  if(index===0&&launch)nav.append(button(l[6],launch));
  if(current.target)nav.append(button(l[5],()=>{
   prepare?.(current.target);
   const field=typeof current.target==='function'?current.target():document.querySelector(current.target);
   if(field){
    reveal?.(field);
    const closed=[...ancestors(field)].filter(node=>node.matches('details:not([open])'));
    for(const item of closed)item.open=true;
   }
   if(!field?.getClientRects().length){
    feedback.textContent=l[7];return;
   }
   clearHighlight();highlighted=field;
   field.classList.add('guidedTarget');
   field.scrollIntoView({block:'center'});
   if(field.matches('button,input,textarea,select')&&!field.disabled)field.focus({preventScroll:true});
  }));
  nav.append(next,button(l[4],()=>close()));
 }
 const header=element('div');header.className='guidedHeading';header.append(heading,position);
 panel.append(header,text,feedback,nav);
 host.append(trigger,panel);
 host.addEventListener('keydown',event=>{if(event.key==='Escape'&&!panel.hidden){event.stopPropagation();event.preventDefault();close();}});
 host.closeGuide=()=>close(false);
 /* 2026-12-01: nyelvváltáskor a gomb felirata és a nyitott panel is azonnal átvált (korábban a régi nyelven maradt) */
 const relabel=()=>{if(!host.isConnected&&!trigger.isConnected)return;trigger.textContent=triggerLabel();heading.textContent=titleText();panel.setAttribute('aria-label',titleText());if(!panel.hidden&&stepsForRun.length)render();};
 window.addEventListener('creator-hub-language',relabel);
 return host;
}
const activeClose=new WeakMap();
function* ancestors(field){for(let node=field.parentElement;node;node=node.parentElement)yield node;}
export function mountWorkshopGuide(id,title,anchor,targets){
 const steps=insideWorkshopGuide(id,targets);
 if(!steps)return;
 const link=document.createElement('link');
 link.rel='stylesheet';
 link.href='/guided-help.css';
 document.head.append(link);
 const host=guideButton(title,steps);
 const heading=document.querySelector(anchor);
 if(heading)heading.after(host);
 else document.body.prepend(host);
}
