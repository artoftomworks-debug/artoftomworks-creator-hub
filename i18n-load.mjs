// 2026-12-01 (Claude) · Közös szótár olyan lapokon, ahol nincs a Hub teljes nyelvi felülete (pl. műhelylapok).
// Ugyanazt a locales/<KÓD>.json katalógust és fordítót használja, mint a Hub – nincs külön szótár.
import {LOCALES,languageCode,createTranslator,createContextTranslator} from './i18n.mjs';
const cache=new Map();
export function loadLanguage(code,fetchImpl=globalThis.fetch){
 const lang=languageCode(code||'EN');
 if(!cache.has(lang))cache.set(lang,(async()=>{
  if(lang==='HU')return {lang,t:v=>v,ctx:(context,hu)=>hu};
  const get=c=>fetchImpl('/locales/'+c+'.json').then(r=>r.ok?r.json():{}).catch(()=>({}));
  const en=await get('EN'),selected=lang==='EN'?en:await get(lang),options={locale:LOCALES[lang]};
  return {lang,t:createTranslator(selected,en,options),ctx:createContextTranslator(selected,en,options)};
 })());
 return cache.get(lang);
}
