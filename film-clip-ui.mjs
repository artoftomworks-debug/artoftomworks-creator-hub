
const words=["Snittek","Jelölj ki snitteket a közös műveletekhez.","Kijelölés","Rövidítés","Csere","Kihagyás","Hangcsere","Azonos hangerő","Vágás","Áttűnés","Átmenet előnézete","Snitt kezdete (mp)","Snitt vége (mp)","Alkalmaz","Hangjelzés","Előrébb","Hátrébb","Első snitt","Válassz cserevideót","Feketébe úszás","Fehérbe úszás","Elcsúsztatás"];
export function mountFilmClips({host,tr,C,getProject,getLibrary,isBusy,change,goTo,openSound,openFinding}){
 const w=words.map(tr);
 const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
 const button=(text,action)=>{
  const control=el('button',text);
  control.type='button';control.onclick=action;return control;
 };
 const row=()=>{const n=el('div');n.className='vw-row';return n;};
 const root=el('section'),heading=el('h2',w[0]),bar=row(),list=el('div'),editor=el('div');
 heading.dataset.hubNew='film-shot-cards';
 list.className='film-shot-cards';
 root.className='film-clip-picker';
 root.append(heading,list,bar,editor);
 host.after(root);
 const style=el('style',[
 '.film-shot-cards{display:flex;align-items:stretch;overflow-x:auto;gap:.45rem;padding:6px 2px}',
 '.film-shot-card{display:flex;flex-direction:column;gap:6px;min-width:145px;max-width:175px;padding:8px;border:1px solid var(--line);border-radius:8px;background:var(--panel)}',
 '.film-shot-card[data-selected]{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}',
 '.film-shot-thumb{display:block;width:100%;aspect-ratio:16/9;background:#09121a center/1000% 100% no-repeat;background-position:left center;border-radius:4px}',
 '.film-shot-name{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:150px}',
 '.film-clip-picker h2{margin-bottom:3px}.film-cut-select{align-self:center;max-width:150px}.film-cut-select select{max-width:145px}'
 ].join(''));
 document.head.append(style);
 const selected=new Set();
 let notices=[],findingsSource='',last='',dragId='';
 const noticeKey=p=>JSON.stringify([p.clips,p.sounds,p.output]);
 const action=fn=>{if(!isBusy()){change(fn);refresh();}};
 function move(id,to){action(next=>{
  const from=next.clips.findIndex(c=>c.id===id);
  if(from<0||to<0||to>=next.clips.length||from===to)return;
  next.clips.splice(to,0,next.clips.splice(from,1)[0]);
 });}
 function knob(title,input){const label=el('label',title);label.append(input);return label;}
 function clearEditor(){editor.replaceChildren();}
 function trim(clip,asset){
  clearEditor();
  const fields=row(),numeric=value=>Object.assign(el('input'),{type:'number',step:'0.01',min:'0',max:asset.duration,value});
  const from=numeric(clip.in),to=numeric(clip.out);
  const apply=button(w[13],()=>{
   const a=from.valueAsNumber,b=to.valueAsNumber;
   if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b>asset.duration||b-a<.08){to.setCustomValidity(w[12]);to.reportValidity();return;}
   action(next=>{const target=next.clips.find(c=>c.id===clip.id);if(target){target.in=a;target.out=b;}});
   clearEditor();
  });
  const reset=()=>to.setCustomValidity('');
  from.oninput=to.oninput=reset;
  fields.append(knob(w[11],from),knob(w[12],to),apply);editor.append(fields);from.focus();
 }
 function replace(clip){
  clearEditor();const fields=row(),picker=el('select');
  const library=getLibrary().filter(a=>a.video&&a.id!==clip.asset);
  picker.append(...library.map(a=>new Option(a.name,a.id)));
  const apply=button(w[13],()=>{
   const asset=library.find(a=>a.id===picker.value);if(!asset)return;
   action(next=>{
    const target=next.clips.find(c=>c.id===clip.id);if(!target)return;
    if(!next.assets.some(a=>a.id===asset.id))next.assets.push(asset);
    target.asset=asset.id;target.in=0;target.out=asset.duration;
   });
   clearEditor();
  });
  apply.disabled=!library.length;
  fields.append(knob(w[18],picker),apply);editor.append(fields);picker.focus();
 }
 function renderActions(p){
  bar.replaceChildren();
  const ids=[...selected],clip=p.clips.find(c=>c.id===ids[0]);
  if(!clip){bar.append(el('span',w[1]));return;}
  if(ids.length===1){
   const asset=p.assets.find(a=>a.id===clip.asset);
   bar.append(button(w[3],()=>trim(clip,asset)),button(w[4],()=>replace(clip)));
  }
  const skip=button(w[5],()=>action(next=>{next.clips=next.clips.filter(c=>!selected.has(c.id));}));
  skip.disabled=p.clips.length<=ids.length;
  bar.append(skip,button(w[6],()=>openSound(ids)),button(w[7],()=>action(next=>{for(const c of next.clips)if(selected.has(c.id))c.levelAudio=true;})));
 }
 function refresh(){
  const p=getProject(),timeline=C.timeline(p),cuts=C.cuts(p),busy=isBusy();
  if(notices.length&&findingsSource!==noticeKey(p))notices=[];
  if(busy&&editor.firstChild)clearEditor();
  for(const id of selected)if(!p.clips.some(c=>c.id===id))selected.delete(id);
  const key=JSON.stringify([timeline,p.assets.map(a=>[a.id,a.name]),cuts,[...selected],notices,busy]);
  if(last===key)return;
  last=key;
  const focused=document.activeElement?.dataset?.clipFocus;
  list.replaceChildren();
  for(const [index,entry] of timeline.entries()){
   const asset=p.assets.find(a=>a.id===entry.asset);
   if(index){
    const cut=row();cut.className='film-cut-select';
    const type=el('select'),options={none:w[8],fade:w[9],black:w[19],white:w[20],slide:w[21]};
    type.append(...Object.entries(options).map(([v,n])=>new Option(n,v)));
    type.value=cuts[index-1].type;type.setAttribute('aria-label',w[10]+' '+index+'–'+(index+1));
    type.dataset.clipFocus='transition-'+entry.id;
    type.onchange=()=>action(next=>{next.clips.find(c=>c.id===entry.id).transition=type.value;});
    cut.append(type,button('▶',()=>goTo(entry,Math.max(0,entry.at-1))));
    cut.lastChild.title=w[10];cut.lastChild.setAttribute('aria-label',w[10]);list.append(cut);
   }
   const card=el('article');
   card.className='film-shot-card';
   if(selected.has(entry.id))card.dataset.selected='';
   card.draggable=!busy;
   card.ondragstart=event=>{dragId=entry.id;event.dataTransfer.setData('text/plain',entry.id);};
   card.ondragend=()=>{dragId='';};
   card.ondragover=event=>{if(dragId)event.preventDefault();};
   card.ondrop=event=>{if(dragId){event.preventDefault();move(dragId,index);dragId='';}};
   const open=button('',()=>goTo(entry)),thumb=el('span'),name=el('span',(index+1)+'. '+asset.name);
   thumb.className='film-shot-thumb';
   thumb.style.backgroundImage='url("/api/video/filmstrip?id='+encodeURIComponent(asset.id)+'")';
   name.className='film-shot-name';name.title=asset.name;
   open.dataset.clipFocus='shot-'+entry.id;
   open.append(thumb,name,el('span',entry.duration.toFixed(2)+' s'));
   const select=Object.assign(el('input'),{type:'checkbox',checked:selected.has(entry.id)});
   select.dataset.clipFocus='pick-'+entry.id;
   select.onchange=()=>{if(select.checked)selected.add(entry.id);else selected.delete(entry.id);clearEditor();refresh();};
   const earlier=button('←',()=>move(entry.id,index-1)),later=button('→',()=>move(entry.id,index+1));
   earlier.title=w[15];later.title=w[16];earlier.setAttribute('aria-label',w[15]);later.setAttribute('aria-label',w[16]);
   earlier.disabled=busy||index===0;later.disabled=busy||index===timeline.length-1;
   const actions=row();actions.append(earlier,later);
   card.append(open,knob(w[2],select),actions);
   if(notices.some(n=>index+1>=n.first&&index+1<=n.last))card.append(button(w[14],()=>openFinding(index+1)));
   list.append(card);
  }
  renderActions(p);
  for(const control of root.querySelectorAll('button,select,input')){
   if(busy)control.disabled=true;
   if(!busy&&focused&&control.dataset.clipFocus===focused)control.focus({preventScroll:true});
  }
 }
 refresh();
 return {refresh,setFindings:value=>{notices=value;findingsSource=noticeKey(getProject());refresh();}};
}

