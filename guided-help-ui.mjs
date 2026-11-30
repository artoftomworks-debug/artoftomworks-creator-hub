const getLanguage=()=>document.documentElement.lang.slice(0,2).toUpperCase()||'HU';

const step=(hu,en,target,done)=>({hu,en,target,done});
const openTool=step('Nyisd meg az eszközt. Ha külön ablak nyílik, itt továbbra is elolvashatod a következő lépést.','Open the tool. If it opens in a separate tab, the remaining steps stay here.');
const tools={
 'prompt-studio':[
  step('Válaszd ki a feladatot, például Képből videó. Töltsd be a kezdőképet, ha a feladat kéri.','Choose a task such as Image to Video. Load a start image if the task calls for one.'),
  step('Adj meg egy rövid ötletet, kérj promptjavaslatot, majd olvasd át és másold át az alkotásba.','Enter a short idea, request a prompt, then review it and copy it into your creation.')],
 'scene-dna':[
  step('Hozz létre egy projektet, majd adj hozzá egy jelenetet és egy beállítást.','Create a project, then add a scene and a shot.'),
  step('Írd le a jelenetet, állítsd be a képkivágást és a kamerát, majd ellenőrizd a tervet a renderelés előtt.','Describe the scene, set framing and camera, and review the plan before rendering.')],
 'video-studio':[
  step('Tölts be egy videót, majd helyezd az idővonalra.','Import a clip and place it on the timeline.'),
  step('Tekintsd meg a vágást, majd válaszd ki az export beállításait.','Preview the edit, then choose your export settings.')],
 'loop-lab':[step('Tölts be egy klipet, állítsd be a hurok két végét, és ellenőrizd az átmenetet export előtt.','Load a clip, set both ends of the loop, and preview the transition before exporting.')],
 'image-editor':[step('Nyiss meg egy képet, próbáld ki a szerkesztőeszközöket, majd mentsd a változatot.','Open an image, try the editing tools, then save a version.')],
 upscale:[step('Nyisd meg a letöltött workflow-t a ComfyUI-ban, válassz képet, és ellenőrizd a workflow-ban jelzett modellt.','Open the downloaded workflow in ComfyUI, choose an image and check the model named in the workflow.')],
 detail:[step('Válassz képet, és nézd meg nagyítva a fontos részleteket.','Choose an image and zoom in to inspect important details.')],
 'take-compare':[step('Válassz legalább két változatot, játszd le őket, és jelöld meg a kedvencedet.','Choose at least two takes, play them back and mark your preferred version.')],
 'audio-fix':[step('Válassz egy klipet, hallgasd meg a hangot, majd ellenőrizd a javított változatot.','Choose a clip, listen to its audio and review the repaired version.')],
 'final-check':[step('Töltsd be a kész változatot, és export előtt ellenőrizd a képet, a hangot és a vágásokat.','Load the finished version and check picture, sound and edits before exporting.')],
 'test-bench':[step('Jelölj ki egy tesztet, és egyszerre csak egy beállítást változtass az összehasonlításhoz.','Choose a test and change one setting at a time for comparison.')],
 'hub-finishing':[step('Az Előzményekben jelölj ki kész videókat, válassz utómunkát, és ellenőrizd a kapott változatot.','Select finished clips in History, choose a finishing operation and review the result.')],
};
export const workshopGuide=id=>tools[id]?[openTool,...tools[id]]:null;

const activeImage=s=>!!s[s.mode]?.image&&s[s.mode].useImage!==false;
export function creationGuide(mode,state,targets={}){
 const {selector=mode==='video'?'#videoMode':'#imageMode',image='#chooseImage',model='#automaticModel',prompt='#prompt',start='#start',modelDone,promptDone}=targets;
 return [
  step(mode==='video'?'Válaszd a Videó módot.':'Válaszd a Kép módot.',mode==='video'?'Select Video mode.':'Select Image mode.',selector,()=>state().mode===mode),
  ...(mode==='video'?[step('Tölts be egy kezdőképet, és kapcsold be a használatát.','Load a start image and enable it.',image,()=>activeImage(state()))]:[]),
  step('Válassz elérhető modellt az alkotáshoz.','Choose an available generation model.',model,modelDone||(()=>{
    const value=state()[mode];
    return !!value?.automatic?.id&&!value.blockedModel;
  })),
  step(mode==='video'?'Írd le, mi mozduljon meg. A prompt melletti MI-segítő a kezdőképből is tud javasolni.':'Írd le, mit szeretnél látni. Ötletért nyisd meg a prompt melletti MI-segítőt.',mode==='video'?'Describe what should move. The AI assistant by the prompt can suggest motion from the start image.':'Describe what you want to see. Open the AI assistant by the prompt if you need ideas.',prompt,promptDone||(()=>!!state()[mode]?.prompt?.trim())),
  step('Nézd át a beállításokat, majd indítsd el a generálást.','Review your settings, then start generation.',start),
  step('Az előnézetnél követheted a haladást, és ott nyithatod meg az elkészült eredményt.','Follow progress and open the finished result in the preview panel.','#monitor')
 ];
}
export const guides={
 tags:[
  step('Kapcsold be a címkézést. Képelemzéshez válassz helyi képfelismerő modellt.','Enable tags. For image analysis, choose a local vision model.','.aiTagModel'),
  step('Ha a régebbi képeket is címkéznéd, engedélyezd a háttérfeldolgozást.','Enable background processing if you also want to tag older images.')],
 diagnostics:[
  step('Olvasd el a hibát. Ha további magyarázat kell, kérd a helyi segítő értelmezését.','Read the error. Ask the local assistant to explain it if you need more help.','#studioError .errorExplanation'),
  step('Olvasd át a javasolt teendőket, és válaszd ki a helyzetednek megfelelőt.','Review the suggested actions and choose the one that fits your situation.')],
 ideas:[
  step('Jegyezz fel egy ötletet. Képet és címkéket is adhatsz hozzá.','Capture an idea. You can add a reference image and tags.','#ideaDialog textarea'),
  step('Mentsd el, majd a találat műveleteivel készíts belőle promptot vagy jelenetet.','Save it, then use its actions to turn it into a prompt or shot.')],
 motion:[
  step('Kapcsold be a kameramozgást, és válassz egy mozgást, ami illik a jelenethez.','Enable camera motion and choose a move that suits the scene.','#motionEnabled'),
  step('Nézd át, hogyan egészíti ki a videópromptot, majd térj vissza az alkotáshoz.','Review how the motion complements the video prompt, then return to creation.')],
 sound:[
  step('Játszd le a klipet, és állítsd be a hangerőt vagy adj hozzá háttérzenét.','Play the clip, adjust the volume or add background music.','#soundDialog video'),
  step('Készíts új változatot, majd hallgasd vissza az Előzményekben.','Create a new version, then listen to it in History.')],
 assistant:[
  step('Válassz helyi segítőmodellt. Képes feladathoz képet fogadó modell kell.','Choose a local assistant model. Image tasks require a vision-capable model.','#assistantModel',()=>!!document.querySelector('#assistantModel')?.value),
  step('Válassz feladatot. Kezdőképből videóhoz ellenőrizd a kezdőkép bélyegképét.','Choose a task. For image to video, check the start-image thumbnail.','#assistantTask'),
  step('Írd le a szándékodat, majd kérj javaslatot.','Describe your intent, then request a suggestion.','#assistantRun'),
  step('Olvasd át a javaslatot, majd alkalmazd vagy másold ki.','Review the suggestion, then apply or copy it.','#assistantResult')],
 scene:[
  step('Írd le, mi történjen az előző videó után.','Describe what happens after the previous clip.','#sceneNextPrompt'),
  step('Állítsd be a kameramozgást és a jelenet hosszát.','Set camera movement and scene duration.','#sceneCamera'),
  step('Töltsd be a jelenettervet, majd az Alkotásban nézd át a kezdőképet és a promptot.','Load the plan, then review the start image and prompt in Creation.','#sceneApply')],
 storyboard:[
  step('Adj hozzá egy jelenetet, és írd le röviden, mi történik benne.','Add a shot and briefly describe the action.'),
  step('Készíts kulcsképet, válaszd ki a változatot, majd indíts videót a képből.','Generate a keyframe, choose the take and use it to start a video.'),
  step('Ellenőrizd a jelenetek sorrendjét és a kiválasztott videókat összeállítás előtt.','Check shot order and selected clips before assembling.')],
 nextScene:[
  step('Töltsd ki a folytonossági lapot. Az MI leírhatja az előző képen látható részleteket.','Fill in the continuity sheet. AI can describe the previous image.','.nsSheet'),
  step('Írd le, mi történjen ezután, és ellenőrizd a következő jelenet promptját.','Describe what happens next and review the next-scene prompt.'),
  step('Készíts jelölteket, és válaszd ki a folytatáshoz illő képet.','Generate candidates and choose the image that best continues the scene.','.nsCands')],
 advice:[
  step('Add meg, miben kérsz segítséget, majd kérj javaslatot.','Describe what you need help with and request a suggestion.'),
  step('Olvasd át az eredményt. Csak azokat a beállításokat alkalmazd, amelyeket ki szeretnél próbálni.','Review the result. Apply the settings you want to try.')],
 review:[
  step('Várd meg a kiválasztott képek vagy videók kiértékelését.','Wait for the selected images or videos to be reviewed.','.arList'),
  step('Nézd meg a javasolt sorrendet, majd válaszd ki a számodra megfelelő változatot.','Review the suggested ranking and choose the take that works for you.')],
 lora:[
  step('Nézd át a modellcsaládhoz illő LoRA-javaslatokat.','Review the LoRA suggestions for your model family.'),
  step('Válassz LoRA-t és erősséget. Nézd át a trigger szavakat, mielőtt a prompthoz adod őket.','Choose a LoRA and its strength. Review trigger words before adding them to the prompt.')],
};

const copy={
 HU:['Vezess végig','Előző','Következő','Befejezés','Bezárás','Mutasd a mezőt','Eszköz megnyitása','A mező akkor jelenik meg, amikor elérhetővé válik.'],
 EN:['Guide me','Back','Next','Finish','Close','Show me','Open tool','The control will appear when this step becomes available.'],
 DE:['Anleitung','Zurück','Weiter','Fertig','Schließen','Zeigen','Werkzeug öffnen'],
 FR:['Me guider','Précédent','Suivant','Terminer','Fermer','Afficher','Ouvrir l’outil'],
 ES:['Guíame','Atrás','Siguiente','Finalizar','Cerrar','Mostrar','Abrir herramienta'],
 IT:['Guidami','Indietro','Avanti','Fine','Chiudi','Mostra','Apri strumento'],
 PT:['Guia-me','Anterior','Seguinte','Concluir','Fechar','Mostrar','Abrir ferramenta'],
 PL:['Poprowadź mnie','Wstecz','Dalej','Zakończ','Zamknij','Pokaż','Otwórz narzędzie']
};
export function insideWorkshopGuide(id,targets){
 const steps=tools[id];
 return steps?.map((item,index)=>({...item,target:targets[index]}));
}

const element=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
const button=(text,action)=>Object.assign(element('button',text),{type:'button',onclick:action});

export function guideButton(title,steps,{language,launch,reveal,prepare,entry}={}){
 const strings=()=>copy[language?.()||getLanguage()]||copy.EN;
 const triggerLabel=()=>entry?.[getLanguage()]||entry?.EN||strings()[0];
 const panel=element('section');
 panel.className='guidedPanel';
 panel.dataset.i18nIgnore='';
 panel.hidden=true;
 panel.setAttribute('aria-label',title);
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
 const heading=element('strong',title),position=element('span'),text=element('p'),feedback=element('p'),nav=element('div');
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
  text.textContent=locale==='HU'?current.hu:current.en;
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
    feedback.textContent=l[7]||copy.EN[7];return;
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
