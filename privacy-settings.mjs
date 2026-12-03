// Creator Hub 2026-12-02 – adatvédelmi beállítások a stúdió egészére (data/privacy.json).
// localOnly: „Csak helyi MI” – bekapcsolva semmilyen felhős MI-kérés nem indul (a szerver kényszeríti ki, nem csak a felület).
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {atomicJSON} from './storage.mjs';

export function createPrivacySettings(root){
 const file=path.join(root,'data','privacy.json');let cache=null;
 async function get(){if(cache)return {...cache};try{const d=JSON.parse(await readFile(file,'utf8'));cache={localOnly:d.localOnly===true};}catch{cache={localOnly:false};}return {...cache};}
 async function set(data={}){if(typeof data.localOnly!=='boolean')throw Error('Érvénytelen beállítás.');const next={...(await get()),localOnly:data.localOnly};await atomicJSON(file,{schema:'creator-hub.privacy',version:1,...next});cache=next;return {...next};}
 return {get,set};
}
export const CLOUD_PROVIDERS=['openai','claude','gemini'];
export const LOCAL_ONLY_MESSAGE='A „Csak helyi MI” be van kapcsolva: felhős MI-kérés nem indul. (MI-segítő → Adatvédelem)';
