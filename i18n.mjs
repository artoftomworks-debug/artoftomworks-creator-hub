// 2026-12-01: EZ AZ EGYETLEN NYELVLISTA. Új nyelv: ide egy kód (+ név és területi kód), és egy locales/<KÓD>.json.
// Minden más modul (szerver, felület, műhelylapok) innen olvassa; a tesztek megmondják, mi hiányzik még.
export const LANGUAGES=['HU','EN','DE','FR','ES','IT','PT','PL'];
export const LOCALES={HU:'hu-HU',EN:'en-GB',DE:'de-DE',FR:'fr-FR',ES:'es-ES',IT:'it-IT',PT:'pt-PT',PL:'pl-PL'};
export const isLanguage=code=>LANGUAGES.includes(code);
export const LANGUAGE_NAMES={HU:'Magyar',EN:'English',DE:'Deutsch',FR:'Français',ES:'Español',IT:'Italiano',PT:'Português',PL:'Polski'};
// Helyhez kötött szöveg: ha ugyanaz a magyar szó máshol mást jelent (pl. „Letöltés” gomb ↔ állapot),
// a katalógusban „<hely>::<magyar>” kulccsal külön fordítása lehet; ha nincs, a sima fordítás érvényes.
// Sorrend: a nyelv helyhez kötött fordítása → a nyelv sima fordítása → az angol helyhez kötött → az angol sima.
export function createContextTranslator(target={},english={},options={}){const t=createTranslator(target,english,options),loc=options.locale||'en-GB';return (context,hu,count)=>{if(typeof hu!=='string')return hu;const key=normalize(hu),padding=hu.match(/^(\s*)[\s\S]*?(\s*)$/),wrap=v=>(padding?.[1]||'')+v+(padding?.[2]||''),ck=context+'::'+key;
 if(isEntry(target[ck]))return wrap(pluralForm(target[ck],count,loc));if(Object.hasOwn(target,key))return t(hu);if(isEntry(english[ck]))return wrap(pluralForm(english[ck],count,'en-GB'));return t(hu);};}
export function languageCode(value,fallback='EN'){const code=String(value||'').split(/[-_]/)[0].toUpperCase();return LANGUAGES.includes(code)?code:fallback;}
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),normalize=s=>s.replace(/\s+/g,' ').trim();
// Többes szám: a katalógusban egy érték lehet {one,few,many,other} is; a ${0} értéke dönti el az alakot
// (a böngésző/Node beépített nyelvi szabályai szerint, pl. lengyel: 1 obraz, 2 obrazy, 5 obrazów).
const pluralRules=new Map();
export function pluralForm(value,count,locale='en-GB'){if(typeof value==='string')return value;if(!value||typeof value!=='object')return undefined;const n=Number(String(count??'').replace(/\s/g,'').replace(',','.'));let form='other';if(Number.isFinite(n)){if(!pluralRules.has(locale))pluralRules.set(locale,new Intl.PluralRules(locale));form=pluralRules.get(locale).select(n);}return value[form]??value.other??Object.values(value).find(v=>typeof v==='string');}
const isEntry=v=>typeof v==='string'||(v&&typeof v==='object'&&typeof v.other==='string');
export function createTranslator(target={},english={},{locale}={}){
 const values={...english,...target},patterns=[],fragments=[],loc=locale||'en-GB';
 for(const [key,value]of Object.entries(values)){
  if(!isEntry(value))continue;const slots=[...key.matchAll(/\$\{(\d+)\}/g)];
  if(slots.length&&slots.length<=12){const fixed=key.replace(/\$\{\d+\}/g,'');if(fixed.length<5)continue;let at=0,source='^';for(const slot of slots){source+=escape(key.slice(at,slot.index))+'([\\s\\S]*?)';at=slot.index+slot[0].length;}source+=escape(key.slice(at))+'$';patterns.push({regex:new RegExp(source),slots:slots.map(s=>Number(s[1])),value,key,fixed:fixed.length});}
  else if(typeof value==='string'&&key.length>=5&&value!==key&&!key.includes('::'))fragments.push([key,value]);
 }
 patterns.sort((a,b)=>b.fixed-a.fixed);fragments.sort((a,b)=>b[0].length-a[0].length);
 return text=>{
  if(typeof text!=='string'||!text.trim()||text.length>6000)return text;const key=normalize(text),padding=text.match(/^(\s*)[\s\S]*?(\s*)$/),wrap=value=>(padding?.[1]||'')+value+(padding?.[2]||'');
  if(isEntry(values[key]))return wrap(pluralForm(values[key],undefined,loc));
  if(key.length<=2400)for(const p of patterns){const match=p.regex.exec(key);if(match){const captures=new Map(p.slots.map((n,i)=>[n,match[i+1]]));return wrap(pluralForm(p.value,captures.get(0),Object.hasOwn(target,p.key)?loc:'en-GB').replace(/\$\{(\d+)\}/g,(_,n)=>captures.get(Number(n))??''));}}
  // Only fixed UI fragments at a boundary; captured filenames and user text are opaque.
  for(const [source,value]of fragments){if(key.startsWith(source)&&/^[\s:·/—(\d]/.test(key.slice(source.length)))return wrap(value+key.slice(source.length));if(key.endsWith(source)&&/[\s·—]$/.test(key.slice(0,-source.length)))return wrap(key.slice(0,-source.length)+value);}
  return text;
 };
}
