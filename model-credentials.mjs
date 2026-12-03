import {readFile,stat,readdir,link,unlink} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {atomicJSON} from './storage.mjs';
const providers=['civitai','hf','github'];
const failure=()=>Error('A Windows nem tudta megvédeni vagy feloldani a kulcsot. Ugyanazzal a Windows-fiókkal indítsd a Hubot, vagy add meg újra a kulcsot.');

export async function windowsProtect(action,value,{spawnImpl=spawn}={}){
 if(!['encrypt','decrypt'].includes(action)||typeof value!=='string'||value.length>20000)throw failure();
 const child=spawnImpl('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',fileURLToPath(new URL('./model-credentials.ps1',import.meta.url))],{windowsHide:true,shell:false,stdio:['pipe','pipe','pipe']});
 return new Promise((resolve,reject)=>{let output='',settled=false;const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);error?reject(error):resolve(value);};const timer=setTimeout(()=>{child.kill();finish(failure());},10000);
  child.stdout.on('data',chunk=>{output+=chunk.toString('utf8');if(output.length>30000){child.kill();finish(failure());}});child.stderr.on('data',()=>{});child.stdin.on('error',()=>finish(failure()));
  child.once('error',()=>finish(failure()));child.once('close',code=>{let data;try{data=JSON.parse(output.trim().replace(/^\uFEFF/,''));}catch{}if(code!==0||typeof data?.value!=='string'||!data.value||data.value.length>20000)finish(failure());else finish(null,data.value);});
  // Credentials never appear in process arguments or an environment variable.
  child.stdin.end(JSON.stringify({action,value}));
 });
}

/* 2026-12-02: ugyanez a tároló a felhős MI-kulcsokhoz is (külön fájlban): providerList / fileName / schema */
export function createModelCredentials({root,platform=process.platform,protect=windowsProtect,sharedDirectory,providerList=providers,fileName='model-credentials.dpapi.json',schema='creator-hub.model-credentials.dpapi'}={}){
 if(platform==='win32'&&sharedDirectory&&providerList===providers)return createSharedCredentials({root,protect,directory:sharedDirectory});
 const file=path.join(root,'data',fileName),tokens=new Map(),remembered=new Set(),issues=new Map();let encrypted={},initializing,serial=Promise.resolve(),storeError=false;
 async function init(){if(!initializing)initializing=(async()=>{
  try{if((await stat(file)).size>100000)throw Error();const data=JSON.parse(await readFile(file,'utf8'));if(data.schema!==schema||!data.providers||typeof data.providers!=='object')throw Error();encrypted=data.providers;
   for(const provider of providerList)if(encrypted[provider]){remembered.add(provider);try{if(platform!=='win32')throw Error();const payload=JSON.parse(await protect('decrypt',encrypted[provider])),token=payload.token;if(payload.provider!==provider||typeof token!=='string'||!token.trim()||token.length>2000||/[\r\n\0]/.test(token))throw Error();tokens.set(provider,token);}catch{issues.set(provider,'unlock_failed');}}
  }catch(e){if(e.code!=='ENOENT')storeError=true;}
 })();await initializing;}
 const persist=values=>atomicJSON(file,{schema,version:1,providers:values});
 async function set({provider,token,remember=false}={}){
  if(!providerList.includes(provider)||typeof token!=='string'||token.length>2000||/[\r\n\0]/.test(token)||typeof remember!=='boolean')throw Error('Érvénytelen forráskulcs.');token=token.trim();
  const next=serial.catch(()=>{}).then(async()=>{await init();if(storeError)throw Error('A mentett kulcstár nem olvasható. A meglévő fájlt érintetlenül hagytuk.');if(remember&&platform!=='win32')throw Error('Tartós kulcsmentés ezen a rendszeren nem érhető el. A munkameneti használat választható.');
   const values={...encrypted};if(remember&&token){const payload=JSON.stringify({provider,token});values[provider]=await protect('encrypt',payload);if(typeof values[provider]!=='string'||!values[provider]||values[provider]===payload||values[provider]===token)throw failure();}else delete values[provider];
   if(remember||encrypted[provider])await persist(values);
   encrypted=values;if(token)tokens.set(provider,token);else tokens.delete(provider);if(values[provider])remembered.add(provider);else remembered.delete(provider);issues.delete(provider);
   return {saved:!!token,temporary:!remember,remembered:remember&&!!token,removed:!token};
  });serial=next;return next;
 }
 return {ready:init,get:provider=>tokens.get(provider),set,async status(){await init();return {canRemember:platform==='win32',storeError,providers:Object.fromEntries(providerList.map(p=>[p,{configured:tokens.has(p),remembered:remembered.has(p),error:issues.get(p)||null}]))};},clear(){tokens.clear();}};
}

async function legacyCredentialFiles(root){
 const file=base=>path.join(base,'data','model-credentials.dpapi.json');
 const files=new Set([file(root)]);
 // Public ZIPs have a branded container and application folder. Check adjacent
 // Creator Hub installs only, leaving unrelated projects and accounts alone.
 for(const parent of new Set([path.dirname(root),path.dirname(path.dirname(root))])){
  const names=await readdir(parent,{withFileTypes:true}).catch(()=>[]);
  for(const entry of names.filter(e=>e.isDirectory()&&/^artoftomworks[-_]creator[-_]?hub/i.test(e.name)).slice(0,80)){
   const base=path.join(parent,entry.name);
   files.add(file(base));
   files.add(file(path.join(base,'ArtofTomworks_CreatorHub')));
  }
 }
 const found=[];
 for(const name of files)try{
  const info=await stat(name);
  if(info.isFile()&&info.size<=100000)found.push({name,mtime:info.mtimeMs});
 }catch{}
 const own=file(root);
 found.sort((a,b)=>Number(b.name===own)-Number(a.name===own)||b.mtime-a.mtime);
 return found;
}

function createSharedCredentials({root,protect,directory}){
 const cached=new Map(),temporary=new Map(),issues=new Map();
 let migration,pending,serial=Promise.resolve();
 const file=provider=>path.join(directory,provider+'.dpapi.json');
 async function unlock(provider,value){
  if(typeof value!=='string'||!value||value.length>20000)throw failure();
  const result=JSON.parse(await protect('decrypt',value)),token=result.token;
  if(result.provider!==provider||typeof token!=='string'||!token.trim()||token.length>2000||/[\r\n\0]/.test(token))throw failure();
  return token;
 }
 async function migrate(){
  for(const {name} of await legacyCredentialFiles(root)){
   let legacy;
   try{legacy=JSON.parse(await readFile(name,'utf8'));}catch{continue;}
   if(legacy.schema!=='creator-hub.model-credentials.dpapi')continue;
   for(const provider of providers){
    const value=legacy.providers?.[provider],target=file(provider);
    if(!value||await stat(target).catch(()=>null))continue;
    try{await unlock(provider,value);}catch{continue;}
    const staging=target+'.'+randomUUID()+'.tmp';
    try{
     await atomicJSON(staging,{value});
     try{await link(staging,target);}catch(e){if(e.code!=='EEXIST')throw e;}
    }finally{await unlink(staging).catch(()=>{});}
   }
  }
 }
 async function refresh(){
  migration??=migrate().catch(error=>{migration=null;throw error;});
  await migration;
  for(const provider of providers){
   let value;
   try{
    const target=file(provider);
    if((await stat(target)).size>30000)throw failure();
    value=JSON.parse(await readFile(target,'utf8')).value;
    if(value!==null&&typeof value!=='string')throw failure();
    if(value&&cached.get(provider)?.value!==value){
     const token=await unlock(provider,value);
     cached.set(provider,{value,token});
    }else if(!value)cached.delete(provider);
    issues.delete(provider);
   }catch(error){
    cached.delete(provider);
    if(error.code==='ENOENT')issues.delete(provider);
    else issues.set(provider,'unlock_failed');
   }
  }
 }
 function ready(){
  pending??=refresh().finally(()=>{pending=null;});
  return pending;
 }
 function get(provider){return temporary.get(provider)||cached.get(provider)?.token;}
 async function set({provider,token,remember=false}={}){
  if(!providers.includes(provider)||typeof token!=='string'||token.length>2000||/[\r\n\0]/.test(token)||typeof remember!=='boolean')throw Error('Érvénytelen forráskulcs.');
  token=token.trim();
  const next=serial.catch(()=>{}).then(async()=>{
   await ready();
   if(issues.has(provider)&&token)throw failure();
   if(remember||!token){
    const payload=JSON.stringify({provider,token}),value=token?await protect('encrypt',payload):null;
    if(token&&(typeof value!=='string'||!value||value===payload||value===token))throw failure();
    await atomicJSON(file(provider),{value});
    temporary.delete(provider);
    if(value)cached.set(provider,{value,token});
    else cached.delete(provider);
    issues.delete(provider);
   }else temporary.set(provider,token);
   return {saved:!!token,temporary:!!token&&!remember,remembered:!!token&&remember,removed:!token};
  });
  serial=next;
  return next;
 }
 return {ready,get,set,async status(){
  await ready();
  return {canRemember:true,storeError:false,providers:Object.fromEntries(providers.map(provider=>[provider,{
   configured:!!get(provider),remembered:cached.has(provider)||issues.has(provider),error:issues.get(provider)||null
  }]))};
 },clear(){cached.clear();temporary.clear();}};
}
