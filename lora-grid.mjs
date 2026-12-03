export function trialStrengths(value){
 const strength=Math.round(value*100)/100;
 if(!Number.isFinite(strength)||strength===0||Math.abs(strength)>4)throw Error('A LoRA-próbához adj meg nullától eltérő erősséget.');
 const alternate=Math.round((strength+(Math.abs(strength)>=3.8?-.15:.15)*Math.sign(strength))*100)/100;
 return [0,strength,alternate];
}
export function loraGrid(plan,{lora,strengths,seed,syncClip=true}){if(!Array.isArray(strengths)||strengths.length<1||strengths.length>8||new Set(strengths).size!==strengths.length||strengths.some(v=>!Number.isFinite(v)||Math.abs(v)>4)||!Number.isSafeInteger(seed)||seed<0)throw Error('Hibás LoRA-próbarács: 1–8 erősség és érvényes közös seed szükséges.');const base=plan.shots[0],rows=[...(base.controls?.loras||[]),...(base.controls?.addedLoras||[])];if(!rows.some(r=>r.on&&r.name===lora))throw Error('Bekapcsolt, kompatibilis LoRA-t válassz a próbához.');if(plan.shots.length!==1)throw Error('A próba egyetlen alapképből indul.');return {...plan,title:'LoRA-próbarács · '+lora,projectName:'LoraTrial',shots:strengths.map((strength,i)=>{const s=structuredClone(base);s.id='trial-'+(i+1);s.title='LoRA '+strength+' · '+lora;s.controls.seed=seed;setLoraStrength(s,lora,strength,syncClip);return s;})};}

// Közös LoRA-erősség-állító: a LoRA-próbarács és az általános összehasonlító rács is ezt használja.
export function setLoraStrength(shot,lora,strength,syncClip=true){for(const row of [...(shot.controls.loras||[]),...(shot.controls.addedLoras||[])])if(row.name===lora){row.on=strength!==0;row.strength=strength;if(syncClip&&row.clip!==null)row.clip=strength;}}

// 2026-11-30 (Claude) · Általános összehasonlító rács: egy vagy két beállítás értékei egymás ellen,
// azonos prompttal, modellel és közös seeddel. Legfeljebb 16 kép.
export const GRID_PARAMS={cfg:{label:'CFG',min:0,max:30},steps:{label:'Lépésszám',min:1,max:200,int:true},denoise:{label:'Denoise',min:.01,max:1},guidance:{label:'Guidance',min:0,max:30},sampler:{label:'Sampler',text:true},scheduler:{label:'Scheduler',text:true},seed:{label:'Seed',min:0,max:Number.MAX_SAFE_INTEGER,int:true}};
export function gridAxisLabel(param){return String(param).startsWith('lora:')?'LoRA '+String(param).slice(5):(GRID_PARAMS[param]?.label||param);}
export function parseGridValues(param,text){
 const raw=String(text).split(/[,;\s]+/).map(v=>v.trim()).filter(Boolean);
 if(!raw.length||raw.length>8||new Set(raw).size!==raw.length)throw Error('Tengelyenként 1–8 különböző értéket adj meg, vesszővel elválasztva.');
 if(String(param).startsWith('lora:')){const v=raw.map(Number);if(v.some(n=>!Number.isFinite(n)||Math.abs(n)>4))throw Error('A LoRA-erősség −4 és 4 közötti szám legyen.');return v;}
 const def=GRID_PARAMS[param];if(!def)throw Error('Ismeretlen beállítás a rácsban.');
 if(def.text){if(raw.some(v=>!/^[\w.+-]{1,60}$/.test(v)))throw Error('Érvénytelen sampler- vagy scheduler-név.');return raw;}
 const v=raw.map(Number);if(v.some(n=>!Number.isFinite(n)||n<def.min||n>def.max||(def.int&&!Number.isInteger(n))))throw Error(gridAxisLabel(param)+': '+def.min+' és '+(def.max>1e6?'∞':def.max)+' közötti '+(def.int?'egész ':'')+'számokat adj meg.');return v;
}
export function compareGrid(plan,{x,y=null,seed}){
 if(!x||!Array.isArray(x.values))throw Error('Válaszd ki az első tengely beállítását és értékeit.');
 if(y&&(!Array.isArray(y.values)||y.param===x.param))throw Error('A két tengely különböző beállítás legyen.');
 const axes=[x,...(y?[y]:[])];for(const a of axes)a.values=parseGridValues(a.param,a.values.join(','));
 const total=axes.reduce((n,a)=>n*a.values.length,1);if(total<2||total>16)throw Error('A rács 2–16 képből állhat (most '+total+').');
 if(!Number.isSafeInteger(seed)||seed<0)throw Error('Érvényes közös seed szükséges.');
 if(plan.shots.length!==1)throw Error('A rács egyetlen alapképből indul.');
 const base=plan.shots[0];
 for(const a of axes){if(a.param.startsWith('lora:')){const name=a.param.slice(5);if(![...(base.controls?.loras||[]),...(base.controls?.addedLoras||[])].some(r=>r.on&&r.name===name))throw Error('Bekapcsolt LoRA-t válassz a rácshoz.');}
  else if(a.param!=='seed'&&!(a.param in (base.controls?.sampling||{})))throw Error('Ez a modell nem használja ezt a beállítást: '+gridAxisLabel(a.param));}
 const apply=(s,a,v)=>{if(a.param.startsWith('lora:'))setLoraStrength(s,a.param.slice(5),v);else if(a.param==='seed')s.controls.seed=v;else s.controls.sampling={...s.controls.sampling,[a.param]:v};};
 const shots=[];for(const vy of (y?y.values:[null]))for(const vx of x.values){const s=structuredClone(base);s.controls.seed=seed;apply(s,x,vx);if(y)apply(s,y,vy);s.id='grid-'+(shots.length+1);s.title=gridAxisLabel(x.param)+' '+vx+(y?' · '+gridAxisLabel(y.param)+' '+vy:'');shots.push(s);}
 return {...plan,title:'Összehasonlító rács · '+axes.map(a=>gridAxisLabel(a.param)).join(' × '),projectName:'CompareGrid',shots};
}
