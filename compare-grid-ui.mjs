// 2026-11-30 (Claude) · ▦ Összehasonlító rács: egy vagy két beállítás értékei egymás ellen (legfeljebb 16 kép),
// azonos prompttal, modellel és közös seeddel. A LoRA-próbarács általánosítása; a szerveroldali logika a lora-grid.mjs-ben van.
import {GRID_PARAMS,gridAxisLabel,parseGridValues} from './lora-grid.mjs';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
export const GRID_DEFAULTS={cfg:'3, 5, 7',steps:'12, 20, 30',denoise:'0.5, 0.75, 1',guidance:'2.5, 3.5, 4.5',sampler:'euler, dpmpp_2m',scheduler:'normal, karras',seed:'1, 2, 3, 4',lora:'0, 0.5, 0.8, 1'};
export function gridParamsFor(payload){
 const out=Object.keys(GRID_PARAMS).map(id=>({id,label:gridAxisLabel(id)}));
 const rows=[...(payload?.controls?.loras||[]),...(payload?.controls?.addedLoras||[])].filter(r=>r.on&&r.name);
 for(const r of rows)out.push({id:'lora:'+r.name,label:'LoRA · '+String(r.name).split(/[\\/]/).pop().replace(/\.safetensors$/i,'')});
 return out;
}
export function gridCount(x,y){return x.length*(y?y.length:1);}
export function openCompareGrid({getPlan,request,notify=()=>{}}){
 let plan;try{plan=getPlan();}catch(e){notify(e.message,true);return;}
 const payload=plan?.payload||{};
 const d=el('dialog',null,'generationDialog compareGridDialog'),head=el('div',null,'sectionTitle'),close=el('button','Bezárás');close.type='button';close.onclick=()=>d.close();
 head.append(el('h2','▦ Összehasonlító rács'),close);
 const intro=el('p','Ugyanaz a prompt, modell és seed – csak a kiválasztott beállítás változik. Legfeljebb 16 kép.','muted');
 const params=gridParamsFor(payload);
 const info=el('p','',  'cgReview'),status=el('p','',  'cgStatus');status.setAttribute('role','status');
 const start=el('button','Rács indítása','primary');start.type='button';
 let seed=Number(payload.seed);if(!Number.isSafeInteger(seed)||seed<0||payload.seedMode==='random'){const a=new Uint32Array(1);crypto.getRandomValues(a);seed=a[0];}
 let parsed=null;
 const axis=(title,optional)=>{const box=el('fieldset',null,'cgAxis');box.append(el('legend',title));const sel=el('select');if(optional)sel.append(new Option('— nincs —',''));for(const p of params)sel.append(new Option(p.label,p.id));const lab=el('label','Értékek · vesszővel');const input=el('input');input.type='text';lab.append(input);box.append(sel,lab);
  sel.onchange=()=>{input.value=sel.value?(GRID_DEFAULTS[sel.value.startsWith('lora:')?'lora':sel.value]||''):'';input.disabled=!sel.value;review();};input.oninput=()=>review();return {box,sel,input};};
 const X=axis('Vízszintes tengely',false),Y=axis('Függőleges tengely · opcionális',true);
 X.sel.value=params.some(p=>p.id==='cfg')?'cfg':params[0].id;X.sel.onchange();Y.sel.value='';Y.input.disabled=true;
 function review(){try{const x={param:X.sel.value,values:parseGridValues(X.sel.value,X.input.value)};const y=Y.sel.value?{param:Y.sel.value,values:parseGridValues(Y.sel.value,Y.input.value)}:null;if(y&&y.param===x.param)throw Error('A két tengely különböző beállítás legyen.');const n=gridCount(x.values,y?.values);if(n<2||n>16)throw Error('A rács 2–16 képből állhat (most '+n+').');parsed={x,y};info.textContent=n+' kép · '+(payload.width||'?')+' × '+(payload.height||'?')+' · közös seed '+seed;start.disabled=false;}catch(e){parsed=null;info.textContent=e.message;start.disabled=true;}}
 start.onclick=async()=>{if(!parsed)return;start.disabled=true;status.textContent='Sorba állítás…';try{await request('generation/compare-grid',{plan,x:parsed.x,y:parsed.y,seed});d.close();notify('Az összehasonlító rács a sorba került. A képfeliratokon látszik, melyik érték melyik képhez tartozik.');}catch(e){status.textContent=e.message;start.disabled=false;}};
 const style=el('style');style.textContent='.compareGridDialog{width:min(620px,94vw)}.compareGridDialog .cgAxis{border:1px solid #ffffff22;border-radius:10px;margin:0 0 10px;padding:8px 12px;display:grid;gap:6px}.compareGridDialog .cgAxis label{display:grid;gap:4px}.compareGridDialog .cgReview{font-weight:600}.compareGridDialog .cgStatus{min-height:1.2em}';
 d.append(style,head,intro,X.box,Y.box,info,start,status);d.addEventListener('close',()=>d.remove());document.body.append(d);review();d.showModal();
}
