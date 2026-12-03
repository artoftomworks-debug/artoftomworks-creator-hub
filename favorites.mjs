// 2026-12-01 (Claude) · Kedvencek: a kereső elemei (eszközök és gyors műveletek) ★-gal megjelölve,
// sorrendben; a fejléc-gyorssáv be/ki; használati számláló a „Gyakran használt” sorhoz.
// Egy fájl a Hub adatmappájában, így böngészőcsere és Hub-újraindítás után is megmarad.
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {atomicJSON} from './storage.mjs';

export const FAVORITE_LIMIT=40,USE_LIMIT=200,BAR_SIZE=5;
const ID=/^(tool|cmd):[^\u0000-\u001f]{1,120}$/;
export const isFavoriteId=v=>typeof v==='string'&&ID.test(v);
export function normalizeFavorites(raw={}){
 const items=[...new Set((Array.isArray(raw.items)?raw.items:[]).filter(isFavoriteId))].slice(0,FAVORITE_LIMIT);
 const uses={};
 for(const [id,count] of Object.entries(raw.uses&&typeof raw.uses==='object'?raw.uses:{}).slice(0,USE_LIMIT*2))if(isFavoriteId(id)&&Number.isInteger(count)&&count>0)uses[id]=Math.min(count,1e6);
 const kept=Object.entries(uses).sort((a,b)=>b[1]-a[1]).slice(0,USE_LIMIT);
 return {items,bar:raw.bar!==false,uses:Object.fromEntries(kept)};
}
export function createFavorites(root){
 const file=path.join(root,'data','favorites.json');let pending=Promise.resolve();
 async function load(){try{return normalizeFavorites(JSON.parse(await readFile(file,'utf8')));}catch(e){if(e.code==='ENOENT')return normalizeFavorites();throw Error('A kedvencek fájlja sérült.');}}
 return {
  get:load,
  save:data=>{const next=pending.catch(()=>{}).then(async()=>{const value=normalizeFavorites(data);await atomicJSON(file,{schema:'creator-hub.favorites',version:1,...value});return value;});pending=next;return next;}
 };
}
