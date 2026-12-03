export const schema='artoftomworks.ltx25-profiles';
export const key=name=>String(name||'').replaceAll('\\','/').toLocaleLowerCase('en-US');
export const clone=value=>JSON.parse(JSON.stringify(value));
export const profileBundle=profiles=>({schema,version:1,profiles:clone(profiles)});
export function chooseProfile(model,{workflow=[],personal=[],builtins=[]}={}){
 for(const rows of [workflow,personal,builtins]){const match=rows.find(p=>key(p.model)===key(model));if(match)return clone(match);}
 return null;
}
export function mergeProfiles(existing,incoming){const map=new Map(existing.map(p=>[key(p.model),clone(p)]));for(const p of incoming)map.set(key(p.model),clone(p));return [...map.values()];}
export function canonical(catalog,group,value){for(const row of Object.values(catalog))for(const[code,label]of Object.entries(row.options[group]))if(code===value||label===value)return code;return value;}
export function cameraTranslation(catalog,language,group,value){const code=canonical(catalog,group,value);return catalog[language].options[group][code]||value;}
export function samplingEstimate(previous,value,max,now){
 if(!Number.isFinite(value)||!Number.isFinite(max)||max<=0)return previous;
 if(!previous||value<previous.value)return {value,max,time:now,average:null,eta:null};
 if(value===previous.value)return previous;
 const sample=(now-previous.time)/(value-previous.value),average=sample>0?(previous.average===null?sample:previous.average*.7+sample*.3):previous.average;
 return {value,max,time:now,average,eta:average===null?null:Math.max(0,max-value)*average};
}
