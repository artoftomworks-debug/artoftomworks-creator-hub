import {composeVideoPrompt,motionConflicts,motionText} from './motion-model.mjs';

export const START_IMAGE_REQUIRED='A kezdőkép megtartásához tölts be egy képet, és engedélyezd a használatát.';
export const VIDEO_CONTINUITY=[
 {id:'start',label:'Hűség a kezdőképhez',text:'Use the supplied image as the exact first frame and visual reference. Preserve its subject identities, clothing, setting and lighting throughout the shot. Animate the requested action without redesigning the scene.'},
 {id:'setting',label:'Környezet megtartása',text:'Keep the same location, background layout and set dressing throughout the shot.'},
 {id:'people',label:'Ne jelenjen meg új szereplő',text:'Keep the cast identical throughout the shot. No additional people, background extras or duplicate subjects appear.'},
 {id:'identity',label:'Arc és öltözék megtartása',text:'Maintain each subject’s facial features, hairstyle and clothing consistently throughout the shot.'},
 {id:'lighting',label:'Fények és színek megtartása',text:'Maintain the same lighting direction, color palette and exposure throughout the shot.'},
 {id:'shot',label:'Egyetlen folyamatos snitt',text:'Use one continuous shot with no cuts, transitions or scene changes.'},
 {id:'camera',label:'Rögzített kamera',text:'Keep the camera fixed throughout the shot while the subject moves as directed.'}
];
const compact=text=>String(text||'').toLowerCase().replace(/\s+/g,' ').trim();
const newPeople=/\b(?:a\s+(?:new|second|third|different)\s+(?:person|character|man|woman)|(?:a|another)\s+(?:person|man|woman|stranger)\s+(?:enters|joins|walks in|steps in)|a crowd (?:appears|gathers))\b|(?:új|második|egy másik)\s+(?:szereplő|ember|személy)|(?:valaki|egy idegen)\s+belép/iu;
const cuts=/\b(?:cuts? to|jump cut|scene transition|switch(?:es)? to a (?:new|different) scene)\b|(?:vágás egy|átvág|jelenetváltás)/iu;

export function normalizeContinuity(raw){
 const result={};
 for(const {id,text} of VIDEO_CONTINUITY){
  const value=raw?.[id];
  if(value===true)result[id]=true;
  else if(typeof value==='string'&&value.trim())result[id]=value.trim().slice(0,500)===text?true:value.trim().slice(0,500);
 }
 return result;
}
export const hasActiveVideoStart=clip=>!!clip?.image&&clip.useImage!==false;
export function continuityPrompt(base,motion,sound,raw,hasStart){
 const pieces=normalizeContinuity(raw);
 let text=composeVideoPrompt(base,motion,sound);
 for(const {id,text:defaultText} of VIDEO_CONTINUITY){
  const selected=pieces[id];
  if(!selected||id==='start'&&!hasStart)continue;
  const addition=selected===true?defaultText:selected;
  if(!compact(text).includes(compact(addition)))text=[text.trim(),addition].filter(Boolean).join('\n\n');
 }
 return text;
}
export function continuityWarnings(prompt,motion,raw,hasStart){
 const choices=normalizeContinuity(raw),warnings=[];
 if(choices.start&&!hasStart)warnings.push(START_IMAGE_REQUIRED);
 if(choices.people&&newPeople.test(prompt))warnings.push('A promptban új szereplő jelenhet meg, miközben a kapcsoló megtartaná az eredeti szereplőket.');
 if(choices.shot&&cuts.test(prompt))warnings.push('A prompt vágást vagy jelenetváltást kér, miközben egyetlen folyamatos snittet választottál.');
 if(choices.camera&&motionConflicts([prompt,motion?.enabled?motionText(motion):''].join('\n'),{
  enabled:true,camera:'static'
 }).some(issue=>issue.field==='camera'))warnings.push('A prompt vagy a jelenetbeállítás mozgó kamerát kér, miközben rögzített kamerát választottál.');
 return warnings;
}

export function createVideoContinuity({getState,getPrompt,getSound,onChange}){
 const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
 const panel=el('details');
 panel.id='videoContinuity';
 panel.className='videoContinuity';
 panel.hidden=true;
 const title=el('summary','Mit tartson meg a videó?');
 const options=el('div');
 options.className='videoContinuityOptions';
 const fields=VIDEO_CONTINUITY.map(option=>{
  const row=el('label'),input=el('input');
  row.className='check';
  input.type='checkbox';
  row.append(input,el('span',option.label));
  input.onchange=()=>{
   const clip=getState().video,selection=normalizeContinuity(clip.continuity);
   if(input.checked)selection[option.id]=true;
   else delete selection[option.id];
   clip.continuity=selection;
   onChange();
   render();
  };
  options.append(row);
  return {option,input};
 });
 const warnings=el('div');
 warnings.className='videoContinuityWarnings';
 warnings.setAttribute('role','status');
 const customize=el('details');
 const editTitle=el('summary','Kiegészítések szerkesztése');
 const editors=el('div');
 customize.append(editTitle,editors);
 const textFields=fields.map(({option})=>{
  const label=el('label',option.label),text=el('textarea');
  label.hidden=true;
  text.rows=2;text.maxLength=500;
  label.append(text);editors.append(label);
  text.oninput=()=>{
   const clip=getState().video,selection=normalizeContinuity(clip.continuity);
   if(!selection[option.id])return;
   selection[option.id]=text.value.trim()?text.value:true;
   clip.continuity=selection;
   onChange();
   render();
  };
  return {option,label,text};
 });
 const previewDetails=el('details');
 const preview=el('textarea');
 preview.rows=5;preview.readOnly=true;
 preview.setAttribute('aria-label','Teljes videóprompt előnézete');
 previewDetails.append(el('summary','Teljes videóprompt előnézete'),preview);
 const copy=el('button','Prompt másolása');
 copy.type='button';
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(preview.value);}catch{preview.focus();preview.select();}};
 previewDetails.append(copy);
 panel.append(title,options,warnings,customize,previewDetails);
 function render(disabled=panel.hasAttribute('aria-disabled')){
  const state=getState(),clip=state.video;
  panel.hidden=state.mode!=='video';
  panel.toggleAttribute('aria-disabled',disabled);
  if(panel.hidden)return;
  const selection=normalizeContinuity(clip.continuity),active=hasActiveVideoStart(clip),prompt=getPrompt();
  for(const {option,input} of fields){
   input.checked=!!selection[option.id];
   input.disabled=disabled;
  }
  for(const {option,label,text} of textFields){
   const value=selection[option.id];
   label.hidden=!value;
   text.disabled=disabled;
   if(document.activeElement!==text)text.value=typeof value==='string'?value:option.text;
  }
  customize.hidden=!Object.keys(selection).length;
  warnings.replaceChildren(...continuityWarnings(prompt,clip.motion,selection,active).map(text=>el('p',text)));
  preview.value=continuityPrompt(prompt,clip.motion,getSound(),selection,active);
 }
 addEventListener('creatorhub:group-prompt',()=>render());
 return {element:panel,render};
}
