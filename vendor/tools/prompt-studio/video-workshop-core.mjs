import {videoLookCore} from "./video-look-core.mjs";
import {videoBrandCore} from './video-brand-core.mjs';
export function videoWorkshopCore(lookFactory=videoLookCore,brandFactory=videoBrandCore){
 const L=lookFactory(),B=brandFactory();
 const clone=x=>JSON.parse(JSON.stringify(x)),num=(v,a,b,d)=>Number.isFinite(Number(v))?Math.max(a,Math.min(b,Number(v))):d;
 const clean=(v,n=160)=>String(v??'').replace(/[\u0000-\u001f]/g,' ').slice(0,n),id=()=>globalThis.crypto.randomUUID();
 function asset(raw){if(!raw||typeof raw.id!=='string'||!/^[a-f0-9-]{36}$/.test(raw.id)||!/^([a-f0-9]{64})$/.test(raw.hash)||!Number.isFinite(raw.duration)||raw.duration<=0||raw.duration>7200)throw Error('asset');return {id:raw.id,name:clean(raw.name),hash:raw.hash,duration:raw.duration,bytes:num(raw.bytes,1,2147483648,1),video:raw.video===true,audio:raw.audio===true,hdr:raw.hdr===true,width:num(raw.width,0,8192,0),height:num(raw.height,0,8192,0),fps:num(raw.fps,0,120,0),channels:num(raw.channels,0,8,2),codec:clean(raw.codec,40)};}
 const fresh=()=>({version:1,name:'Video workshop',assets:[],clips:[],sounds:[],branding:[],output:{mode:'render',resolution:'source',fps:0,quality:18,masterGain:0,crossfade:0}});
 /* Creator Hub 2026-12-01 (2): átmenettípusok (ffmpeg xfade) és hosszak másodpercben */
 const TRANSITIONS={none:'',fade:'fade',black:'fadeblack',white:'fadewhite',slide:'slideleft'},LENGTHS={short:.3,medium:.6,long:1.2};
 const transitionOf=v=>v&&Object.hasOwn(TRANSITIONS,v.type)&&Object.hasOwn(LENGTHS,v.length)?{type:v.type,length:v.length}:null;
 function baseTransition(p){const own=transitionOf(p.output?.transition);if(own)return own;const x=Number(p.output?.crossfade)||0;return x>0?{type:'fade',seconds:x}:{type:'none',length:'medium'};}
 function normalize(raw){
  if(raw?.version!==1||!Array.isArray(raw.assets)||raw.assets.length>64||!Array.isArray(raw.clips)||raw.clips.length>24||!Array.isArray(raw.sounds)||raw.sounds.length>12)throw Error('format');
  const assets=raw.assets.map(asset),map=new Map(assets.map(a=>[a.id,a]));if(map.size!==assets.length)throw Error('format');const ids=new Set();
  const entry=(s,kind)=>{const a=map.get(s?.asset);if(!a||kind==='clip'&&!a.video||kind==='sound'&&!a.audio||typeof s.id!=='string'||!s.id||s.id.length>100||ids.has(s.id))throw Error('asset');ids.add(s.id);const start=num(s.in,0,a.duration,0),end=num(s.out,0,a.duration,a.duration);if(end-start<.08)throw Error('range');return {id:s.id,asset:a.id,in:start,out:end,gain:num(s.gain,-60,18,0),...(kind==='clip'?{speed:num(s.speed,.5,2,1),mute:s.mute===true,fade:num(s.fade,0,2,0),...(s.levelAudio===true?{levelAudio:true}:{}),...(s.audioFadeOut>0?{audioFadeOut:num(s.audioFadeOut,0,2,0)}:{}),brightness:num(s.brightness,-.2,.2,0),contrast:num(s.contrast,.5,1.5,1),saturation:num(s.saturation,0,2,1),look:s.look==null?null:L.normalize(s.look),lookStrength:num(s.lookStrength,0,100,100),...(Object.hasOwn(TRANSITIONS,s.transition)?{transition:s.transition}:{})}:{at:num(s.at,0,1800,0),fadeIn:num(s.fadeIn,0,5,0),fadeOut:num(s.fadeOut,0,5,0),loop:s.loop===true,...(Number.isFinite(s.span)&&s.span>=.08?{span:num(s.span,.08,1800,0)}:{}),...(s.duck===true?{duck:true}:{}),...(Array.isArray(s.clipIds)?{clipIds:[...new Set(s.clipIds.filter(id=>typeof id==='string'))].slice(0,24)}:{})})};};
  const clips=raw.clips.map(s=>entry(s,'clip')),sounds=raw.sounds.map(s=>entry(s,'sound')).filter(s=>!s.clipIds||s.clipIds.some(id=>clips.some(c=>c.id===id))),o=raw.output||{};
  if(!['render','copy','wav'].includes(o.mode)||!['source','1080','720'].includes(o.resolution)||![0,24,25,30,60].includes(Number(o.fps)))throw Error('format');
  const used=new Set([...clips,...sounds].map(c=>c.asset));const p={version:1,name:clean(raw.name)||'Video workshop',assets:assets.filter(a=>used.has(a.id)),clips,sounds,branding:B.normalize(raw.branding),output:{mode:o.mode,resolution:o.resolution,fps:Number(o.fps),quality:num(o.quality,16,25,18),masterGain:num(o.masterGain,-30,12,0),...(o.levelAudio===true?{levelAudio:true}:{}),...(o.muteAudio===true?{muteAudio:true}:{}),crossfade:num(o.crossfade,0,2,0),...(transitionOf(o.transition)?{transition:transitionOf(o.transition)}:{})}};
  for(const sound of sounds)if(sound.clipIds){
   sound.clipIds=sound.clipIds.filter(id=>clips.some(c=>c.id===id));
   const first=soundRanges(p,sound.clipIds)[0];sound.at=first.at;sound.span=first.span;
  }
  if(duration(p)>1800)throw Error('duration');return p;
 }
 /* Creator Hub 2026-12-01 (2): átmenetek érthető nevekkel – az egész filmre (output.transition: típus + rövid/közepes/hosszú),
    vágásonként felülírható (clip.transition = a klip ELŐTTI vágás típusa). A régi számos output.crossfade továbbra is érvényes.
    A tényleges hossz a szomszédos snittek rövidebbikének kb. felénél nem lehet több. */
 function cuts(p,ds=p.clips.map(c=>(c.out-c.in)/c.speed)){const base=baseTransition(p),want=base.seconds??LENGTHS[base.length];const list=[];for(let i=1;i<ds.length;i++){const type=Object.hasOwn(TRANSITIONS,p.clips[i]?.transition)?p.clips[i].transition:base.type,seconds=type==='none'?0:Math.min(want,Math.min(ds[i-1],ds[i])/2.2);list.push({type,seconds:seconds>0?seconds:0,own:Object.hasOwn(TRANSITIONS,p.clips[i]?.transition)});}return list;}
 function transitionGraph(ds,list,audioOnly=false){if(ds.length<2||!list.some(c=>c.seconds>0))return null;const t=v=>v.toFixed(3),parts=[];let v='[0:v]',a='[0:a]',acc=ds[0];for(let i=1;i<ds.length;i++){const c=list[i-1],last=i===ds.length-1,vo=last?'[vout]':'[v'+i+']',ao=last?'[aout]':'[a'+i+']';if(c.seconds>0){if(!audioOnly)parts.push(v+'['+i+':v]xfade=transition='+(TRANSITIONS[c.type]||'fade')+':duration='+t(c.seconds)+':offset='+t(acc-c.seconds)+vo);parts.push(a+'['+i+':a]acrossfade=d='+t(c.seconds)+ao);acc+=ds[i]-c.seconds;}else{parts.push(audioOnly?a+'['+i+':a]concat=n=2:v=0:a=1'+ao:v+a+'['+i+':v]['+i+':a]concat=n=2:v=1:a=1'+vo+ao);acc+=ds[i];}v=vo;a=ao;}return {graph:parts.join(';'),length:acc};}
 function crossfadeFor(p,ds=p.clips.map(c=>(c.out-c.in)/c.speed)){return Math.max(0,...cuts(p,ds).map(c=>c.seconds));}
 function crossfadeGraph(ds,x,audioOnly=false){if(ds.length<2||!(x>0))return null;return transitionGraph(ds,ds.slice(1).map(()=>({type:'fade',seconds:x})),audioOnly);}
 const duration=p=>p.clips.reduce((n,c)=>n+(c.out-c.in)/c.speed,0)-cuts(p).reduce((n,c)=>n+c.seconds,0);
 function timeline(p){const list=cuts(p);let at=0;return p.clips.map((c,i)=>{const d=(c.out-c.in)/c.speed,item={...c,at,duration:d};at+=d-(list[i]?.seconds||0);return item;});}
 function soundRanges(p,ids){
  const wanted=new Set(ids),ranges=[];
  let group=null;
  for(const clip of timeline(p)){
   if(!wanted.has(clip.id)){group=null;continue;}
   if(!group){group={at:clip.at,span:clip.duration};ranges.push(group);}
   else group.span=Math.max(group.span,clip.at+clip.duration-group.at);
  }
  return ranges;
 }
 function replaceSound(raw,ids,asset,settings){
  const next=normalize(raw),wanted=new Set(ids);
  if(!soundRanges(next,ids).length)throw Error('Select at least one shot.');
  for(const clip of next.clips)if(wanted.has(clip.id))clip.mute=true;
  next.sounds=next.sounds.flatMap(sound=>{
   if(!sound.clipIds)return [sound];
   const clipIds=sound.clipIds.filter(id=>!wanted.has(id));
   return clipIds.length?[{...sound,clipIds}]:[];
  });
  const result=add(next,asset,'sound');
  Object.assign(result.sounds.at(-1),settings,{loop:true,duck:false,clipIds:next.clips.filter(c=>wanted.has(c.id)).map(c=>c.id)});
  return normalize(result);
 }
 function add(raw,value,kind='clip'){const p=normalize(raw),a=asset(value);if(!p.assets.some(x=>x.id===a.id))p.assets.push(a);const item={id:id(),asset:a.id,in:0,out:a.duration,gain:0,...(kind==='clip'?{speed:1,mute:false,fade:0,brightness:0,contrast:1,saturation:1}:{at:0,fadeIn:0,fadeOut:0,loop:false})};p[kind==='clip'?'clips':'sounds'].push(item);return normalize(p);}
 function pictureCopyAllowed(p){if(B.active(p.branding,duration(p)).length||p.clips.length!==1)return false;const c=p.clips[0],a=p.assets.find(a=>a.id===c.asset);return !!a&&c.in===0&&Math.abs(c.out-a.duration)<.02&&c.speed===1&&c.fade===0&&c.brightness===0&&c.contrast===1&&c.saturation===1&&(!c.look||c.lookStrength===0)&&p.output.resolution==='source'&&p.output.fps===0;}
 function dimensions(p){const a=p.assets.find(a=>a.id===p.clips[0]?.asset);if(!a||!a.width||!a.height)throw Error('asset');const limit=p.output.resolution==='source'?Infinity:Number(p.output.resolution),scale=Math.min(1,limit/Math.min(a.width,a.height));return {width:Math.ceil(a.width*scale/2)*2,height:Math.ceil(a.height*scale/2)*2,fps:p.output.fps||a.fps||24};}
 function rebind(raw,library){const p=normalize(raw),mapping=new Map();for(const a of p.assets){const hit=library.find(x=>x.hash===a.hash);if(hit)mapping.set(a.id,asset(hit));}const missing=p.assets.filter(a=>!mapping.has(a.id)).map(a=>a.name);if(missing.length)return {project:p,missing};p.assets=p.assets.map(a=>mapping.get(a.id));for(const c of [...p.clips,...p.sounds])c.asset=mapping.get(c.asset).id;return {project:normalize(p),missing:[]};}
 function history(initial=fresh()){let p=normalize(initial),past=[],future=[];return {get:()=>clone(p),commit:v=>{const n=normalize(v);if(JSON.stringify(n)!==JSON.stringify(p)){past.push(p);if(past.length>40)past.shift();future=[];}p=n;return clone(p);},undo:()=>{if(past.length){future.push(p);p=past.pop();}return clone(p);},redo:()=>{if(future.length){past.push(p);p=future.pop();}return clone(p);},canUndo:()=>!!past.length,canRedo:()=>!!future.length,reset:v=>{p=normalize(v);past=[];future=[];return clone(p);}};}
 return {clone,num,clean,id,asset,fresh,normalize,duration,timeline,soundRanges,replaceSound,add,pictureCopyAllowed,dimensions,rebind,history,crossfadeFor,crossfadeGraph,cuts,transitionGraph,TRANSITIONS,LENGTHS};
}
