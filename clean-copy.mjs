// Creator Hub 2026-12-02 – „Tiszta példány ügyfélnek”: metaadat nélküli MÁSOLAT kiadáshoz.
// Az eredeti fájl érintetlen marad (a Hub abból tölti vissza a receptet). A másolat az eredeti mellé,
// a „Tiszta_peldanyok” almappába kerül; meglévő fájlt soha nem ír felül.
//  • PNG: a szöveges blokkok (tEXt / iTXt / zTXt – prompt, workflow, paraméterek, Civitai-adat) és az EXIF (eXIf) kimaradnak, a kép bájtra azonos.
//  • Videó: ffmpeg, újrakódolás nélkül (-c copy), minden metaadat és fejezet nélkül.
import {readFile,writeFile,mkdir,stat,realpath} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import path from 'node:path';

export const CLEAN_FOLDER='Tiszta_peldanyok';
const PNG_SIGNATURE=Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
const DROP=new Set(['tEXt','iTXt','zTXt','eXIf','tIME']);
const VIDEO=/\.(mp4|mov|m4v|webm|mkv)$/i;

export function stripPngMetadata(buf){
 if(!Buffer.isBuffer(buf)||buf.length<8||!buf.subarray(0,8).equals(PNG_SIGNATURE))throw Error('Nem PNG-fájl.');
 const parts=[PNG_SIGNATURE];let p=8;
 while(p+12<=buf.length){const n=buf.readUInt32BE(p),type=buf.toString('latin1',p+4,p+8),end=p+12+n;if(end>buf.length)throw Error('Sérült PNG-fájl.');if(!DROP.has(type))parts.push(buf.subarray(p,end));p=end;if(type==='IEND')break;}
 return Buffer.concat(parts);
}
export function pngTextChunks(buf){const out=[];let p=8;while(p+12<=buf.length){const n=buf.readUInt32BE(p),type=buf.toString('latin1',p+4,p+8);if(DROP.has(type))out.push(type);p+=12+n;if(type==='IEND')break;}return out;}

async function freeName(folder,name){const ext=path.extname(name),base=path.basename(name,ext);for(let i=0;i<1000;i++){const candidate=path.join(folder,i?`${base}_${i+1}${ext}`:name);try{await stat(candidate);}catch(e){if(e.code==='ENOENT')return candidate;throw e;}}throw Error('Túl sok azonos nevű tiszta példány.');}

export async function cleanCopy(source,{ffmpeg,execImpl=execFile}={}){
 const real=await realpath(source);if(!(await stat(real)).isFile())throw Error('A forrás nem fájl.');
 const folder=path.join(path.dirname(real),CLEAN_FOLDER);await mkdir(folder,{recursive:true});
 const target=await freeName(folder,path.basename(real));
 if(/\.png$/i.test(real)){await writeFile(target,stripPngMetadata(await readFile(real)),{flag:'wx'});return target;}
 if(VIDEO.test(real)){
  if(!ffmpeg)throw Error('A videó tiszta példányához ffmpeg kell (a Videóműhely beállításainál adható meg).');
  await new Promise((resolve,reject)=>execImpl(ffmpeg,['-hide_banner','-nostdin','-loglevel','error','-i',real,'-map','0','-map_metadata','-1','-map_chapters','-1','-c','copy','-fflags','+bitexact','-flags:v','+bitexact','-flags:a','+bitexact','-n',target],{windowsHide:true,timeout:600000},e=>e?reject(Error('A tiszta példány nem készült el: '+String(e.message).slice(-400))):resolve()));
  return target;
 }
 throw Error('Ehhez a fájltípushoz nincs tiszta példány (PNG és videó támogatott).');
}
