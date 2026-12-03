// Creator Hub 2026-12-02 – kiadás előtti ellenőrzés (AGENTS.md: „a csomagból maradjanak ki a helyi piszkozatok,
// előzmények, profilok, naplók, kulcsok és magánfájlok”). Használat: node release-guard.mjs <kibontott csomag mappája>
// Kilépési kód 1, ha bármi gyanús; a fájlok tartalmát nem írja ki, csak a helyét és az okát.
import {readdir,readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const FOLDERS=new Set(['data','Mentett_workflowk','.git','.runtime','logs','node_modules']);
const BUNDLED_PROFILES=/^comfy_nodes\/(?:artoftomworks-h3-profiles|artoftomworks-ltx-cinedirector)\/profiles\.json$/;
const FILES=[/\.dpapi\.json$/i,/\.log$/i,/(^|[\\/])\.env(\.|$)/i,/\.(pem|key|pfx|p12)$/i,/(^|[\\/])id_(rsa|ed25519)$/i,/(^|[\\/])(engine|draft|privacy|favorites|profiles|history)\.json$/i,/(^|[\\/])VISSZAALLITAS\.txt$/i,/(^|[\\/])ATADASI_NAPLO\.md$/i];
const TEXT=/\.(mjs|js|json|html|css|md|txt|ps1|cmd|py|yml|yaml)$/i;
const SECRETS=[['OpenAI-kulcs',/\bsk-(?:proj-)?[A-Za-z0-9_-]{24,}/],['Claude-kulcs',/\bsk-ant-[A-Za-z0-9_-]{20,}/],['Google-kulcs',/\bAIza[0-9A-Za-z_-]{35}\b/],['Hugging Face-token',/\bhf_[A-Za-z0-9]{30,}\b/],['GitHub-token',/\bgh[pousr]_[A-Za-z0-9]{36,}\b/],['Civitai-kulcs',/civitai[^\n]{0,40}["'][0-9a-f]{32}["']/i]];
// Saját útvonal: valódi felhasználónév a Windows profilútvonalban (a példa-helyőrzők, pl. <név>, %USERPROFILE%, nem számítanak)
const PERSONAL=/[A-Za-z]:\\{1,2}Users\\{1,2}(?!<|%|Public\\|Default\\|\{|\$)[^\\\s"'`<>]{2,}\\{1,2}/;

export function excludedPath(relative){const parts=relative.split(/[\\/]/);return parts.some(p=>FOLDERS.has(p))||(!BUNDLED_PROFILES.test(parts.join('/'))&&FILES.some(r=>r.test(relative)));}
export function contentProblems(text){const out=[];for(const [name,re] of SECRETS)if(re.test(text))out.push(name);if(PERSONAL.test(text))out.push('saját (felhasználói) útvonal');return out;}

export async function checkReleaseTree(root,{maxBytes=8*1024**2}={}){
 const problems=[];let files=0;
 async function walk(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const full=path.join(dir,entry.name),rel=path.relative(root,full);
  if(entry.isSymbolicLink()){problems.push({file:rel,reason:'szimbolikus hivatkozás'});continue;}
  if(entry.isDirectory()){if(FOLDERS.has(entry.name))problems.push({file:rel,reason:'helyi adatmappa nem kerülhet a csomagba'});else await walk(full);continue;}
  files++;if(excludedPath(rel)){problems.push({file:rel,reason:'helyi / magánfájl nem kerülhet a csomagba'});continue;}
  if(TEXT.test(entry.name)&&(await stat(full)).size<=maxBytes){for(const reason of contentProblems(await readFile(full,'utf8')))problems.push({file:rel,reason});}}}
 await walk(root);return {files,problems};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const dir=process.argv[2];if(!dir){console.error('Használat: node release-guard.mjs <kibontott csomag mappája>');process.exit(2);}
 const {files,problems}=await checkReleaseTree(path.resolve(dir));
 if(!problems.length){console.log(`Rendben: ${files} fájl, nincs adat, kulcs, napló vagy saját útvonal.`);process.exit(0);}
 for(const p of problems)console.log('✗ '+p.file+' – '+p.reason);console.log(`${problems.length} probléma – a csomag így nem adható ki.`);process.exit(1);
}
