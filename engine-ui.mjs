// Első indítás: kell-e az összekapcsoló ablak (nincs beállított mappa, és nem fut motor).
export const needsEngineSetup=s=>!!s&&s.enabled!==false&&s.mode==='managed'&&!s.config?.directory&&s.state!=='ready'&&s.state!=='starting';
export function createEngineUI({$,request,adopt,notify,isBusy=()=>false}){
 let status=null,waiting=null,timer,stopped=false,dirty=false;
 const names={stopped:'A motor nem fut',starting:'ComfyUI indul…',ready:'ComfyUI üzemkész',error:'ComfyUI-hiba',stopping:'ComfyUI leállítása…',external:'Külső motor'};
 function render(s){status=s;$('engineState').textContent=s.mode==='external'?'Külső motor · kézi kapcsolat':names[s.state]||s.state;$('engineState').dataset.state=s.state;$('engineMessage').textContent=s.error||(s.state==='starting'?'A ComfyUI és a telepített node-ok betöltése folyamatban. Ez eltarthat néhány percig.':s.state==='ready'?(s.owned?(s.adopted?'A ComfyUI a Hub újraindítása után is tovább futott; a Hub visszavette a felügyeletét (a modellek betöltve maradtak).':'A motort ez a Hub indította és felügyeli. A Hub újraindításakor tovább fut.'):'Már futó ComfyUI-motorhoz csatlakoztunk.'):'A Hub indítja és felügyeli a helyi ComfyUI-t. SwarmUI nem szükséges.');$('engineLog').textContent=s.logs||'A motor indítási naplója itt jelenik meg.';$('engineStart').disabled=s.state==='starting'||s.state==='stopping'||s.state==='ready'||isBusy();$('engineStop').disabled=!s.owned||s.state==='stopping'||isBusy();$('engineSave').disabled=s.owned||s.state==='starting'||isBusy();if(!dirty&&!$('engineDetails').contains(document.activeElement)){$('engineMode').value=s.mode||'managed';$('engineDirectory').value=s.config?.directory||'';$('enginePython').value=s.config?.python||'';$('enginePort').value=s.config?.port||8190;$('engineInstallations').replaceChildren(new Option('Talált telepítések…',''),...(s.installations||[]).map((v,i)=>new Option(v.directory,String(i))));}$('backend').readOnly=s.enabled&&s.mode==='managed';if(s.enabled&&s.mode==='managed'&&s.backend)adopt(s.backend);}
 async function poll(){if(stopped)return;try{render(await request('engine/status'));}catch(e){$('engineMessage').textContent=e.message;}timer=setTimeout(()=>void poll(),status?.state==='starting'?1000:3000);}
 // 2026-11-30 (Claude) · Első indítás: ha még nincs beállítva ComfyUI-mappa és nem fut motor, a nyers
 // „Válaszd ki a ComfyUI mappáját…” hibaablak helyett barátságos összekapcsoló ablak jön. A félbehagyott művelet
 // (pl. a modellek betöltése) a sikeres összekapcsolás után magától folytatódik.
 const needsSetup=needsEngineSetup;
 let connecting=null;
 function connectDialog(){
  if(connecting)return connecting;
  connecting=new Promise((resolve,reject)=>{
   const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
   const d=el('dialog',undefined,'viewModeDialog engineConnect');d.setAttribute('aria-labelledby','engineConnectTitle');
   const title=el('h2','Kapcsoljuk össze a ComfyUI-jal');title.id='engineConnectTitle';
   const intro=el('p','A Creator Hub a gépeden futó ComfyUI-val készíti a képeket és a videókat. Válaszd ki, melyiket használja – ezt csak egyszer kell megtenni.');
   const list=el('div',undefined,'ecList'),note=el('p','',  'ecNote');note.setAttribute('role','status');
   const row=el('div',undefined,'ecActions');
   const browse=el('button','📁 Megkeresem a mappát'),rescan=el('button','↻ Újrakeresés'),later=el('button','Később');
   for(const b of [browse,rescan,later])b.type='button';
   row.append(browse,rescan,later);
   const help=el('details',undefined,'ecHelp');const sum=el('summary','Még nincs ComfyUI-d?');
   const steps=el('ol');
   const link=(text,href)=>{const a=el('a',text);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;};
   const li1=el('li');li1.append(el('span','Telepítsd a hivatalos Comfy Desktop alkalmazást, vagy töltsd le a hordozható (portable) változatot:'),el('br'),link('Comfy Desktop ↗','https://comfy.org/download'),' · ',link('Hordozható változat ↗','https://docs.comfy.org/installation/comfyui_portable_windows'));
   const li2=el('li','Indítsd el egyszer, hogy befejezze a telepítést, majd zárd be.');
   const li3=el('li','Itt kattints az „Újrakeresés” gombra – a Hub megkeresi, vagy a „Megkeresem a mappát” gombbal kiválaszthatod azt a mappát, amelyben a main.py van.');
   steps.append(li1,li2,li3);help.append(sum,steps);
   let busy=false,done=false;
   const finish=(ok,value)=>{if(done)return;done=true;try{d.close();}catch{}d.remove();connecting=null;ok?resolve(value):reject(value);};
   const lock=v=>{busy=v;for(const b of d.querySelectorAll('button'))b.disabled=v;};
   async function use(directory,python){
    if(busy)return;lock(true);note.classList.remove('error');note.textContent='Beállítás és indítás…';
    try{render(await request('engine/configure',{mode:'managed',directory,python:python||''}));finish(true);}
    catch(e){note.classList.add('error');note.textContent=e.message;lock(false);}
   }
   function fill(s){
    list.replaceChildren();const found=s?.installations||[];
    if(!found.length){list.append(el('p','A szokásos helyeken nem találtam ComfyUI-t. Válaszd ki a mappáját, vagy nézd meg lent, hogyan telepítheted.','ecEmpty'));return;}
    list.append(el('p',found.length===1?'Ezt a ComfyUI-t találtam a gépeden:':'Ezeket a ComfyUI-telepítéseket találtam a gépeden:','ecLead'));
    for(const item of found){const b=el('button',undefined,'ecFound');b.type='button';b.append(el('b','▶ Ezt használom'),el('span',item.directory));b.onclick=()=>void use(item.directory,item.python);list.append(b);}
   }
   browse.onclick=async()=>{if(busy)return;try{const r=await request('library/folder',{});if(r?.path)await use(r.path,'');}catch(e){note.classList.add('error');note.textContent=e.message;}};
   rescan.onclick=async()=>{if(busy)return;lock(true);note.classList.remove('error');note.textContent='Keresés…';try{const s=await request('engine/discover',{});render(s);fill(s);note.textContent='';}catch(e){note.classList.add('error');note.textContent=e.message;}lock(false);};
   later.onclick=()=>{const e=Error('A Hub még nincs összekapcsolva a ComfyUI-jal. A következő műveletnél újra felajánlom.');e.quiet=true;finish(false,e);};
   d.addEventListener('cancel',e=>{e.preventDefault();later.onclick();});
   d.append(title,intro,list,row,note,help);fill(status);if(!(status?.installations||[]).length)void rescan.onclick();
   // Ne nyíljon egy másik (pl. üdvözlő) ablak tetejére: megvárja, amíg az bezárul.
   // Az üdvözlő ablak kb. 0,6 mp-cel az indulás után jön: előbb annak adunk teret, utána nyílunk.
   const show=(tries=0)=>{if(done)return;if(document.querySelector('dialog[open]:not(.engineConnect)')&&tries<240)return void setTimeout(()=>show(tries+1),500);document.body.append(d);d.showModal();};
   setTimeout(show,1500);
  });
  return connecting;
 }
 async function ensure(){if(!status)render(await request('engine/status'));if(!status.enabled||status.mode==='external')return null;if(waiting)return waiting;
  waiting=(async()=>{let s=await request('engine/status');if(s.state!=='ready'&&needsSetup(s)){let live=null;try{live=await request('engine/start',{});}catch{}if(live&&!needsSetup(live))s=live;else{await connectDialog();s=await request('engine/status');}}if(s.state!=='ready')s=await request('engine/start',{});render(s);const deadline=Date.now()+250000;while(s.state!=='ready'){if(s.mode==='external')return null;if(['stopped','stopping'].includes(s.state))throw Error('A ComfyUI indítása megszakadt. A „ComfyUI indítása” gombbal újrapróbálhatod.');if(s.state==='error')throw Error(s.error||'A ComfyUI nem indult el.');if(Date.now()>deadline)throw Error('A ComfyUI még nem üzemkész. Ellenőrizd a motornaplót.');await new Promise(r=>setTimeout(r,900));s=await request('engine/status');render(s);}adopt(s.backend);return s.backend;})().catch(e=>{if(e.quiet){notify(e.message);$('engineMessage').textContent=e.message;throw e;}notify(e.message,true);$('engineMessage').textContent=e.message;$('engineDetails').open=true;throw e;}).finally(()=>{waiting=null;});return waiting;
 }
 const action=fn=>async()=>{try{await fn();}catch(e){notify(e.message,true);$('engineMessage').textContent=e.message;}};
 $('engineStart').onclick=action(ensure);$('engineStop').onclick=action(async()=>{render(await request('engine/stop',{}));});$('engineDiscover').onclick=action(async()=>{const s=await request('engine/discover',{});render(s);if(s.installations.length===1){$('engineDirectory').value=s.installations[0].directory;$('enginePython').value=s.installations[0].python;}});
 $('engineInstallations').onchange=()=>{const found=status?.installations[Number($('engineInstallations').value)];if(found){dirty=true;$('engineDirectory').value=found.directory;$('enginePython').value=found.python;}};
 $('engineBrowse').onclick=action(async()=>{const r=await request('library/folder',{});if(r.path){dirty=true;$('engineDirectory').value=r.path;$('enginePython').value='';}});
 $('engineSave').onclick=action(async()=>{const mode=$('engineMode').value;const updated=await request('engine/configure',{mode,directory:$('engineDirectory').value,python:$('enginePython').value,port:Number($('enginePort').value)});dirty=false;render(updated);notify('Motorbeállítások mentve.');if(mode==='managed')await ensure();});
 for(const id of ['engineMode','engineDirectory','enginePython','enginePort'])$(id).addEventListener('input',()=>{dirty=true;});
 return {ensure,getStatus:()=>status,isWaiting:()=>!!waiting,async init(){render(await request('engine/status'));void poll();},destroy(){stopped=true;clearTimeout(timer);}};
}
