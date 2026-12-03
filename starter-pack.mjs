// 2026-11-30 (Claude) · Kezdőcsomag: ha még nincs képmodell, a gép videómemóriájához (VRAM) illő,
// szabadon letölthető (belépés nélküli, nyílt licencű) modellt ajánl. A letöltést a meglévő modellböngésző végzi
// (/?models=1&url=…), így ugyanaz az ellenőrzött út fut, mint kézi letöltésnél.
export const STARTERS=[
 {id:'flux1-schnell-fp8',title:'FLUX.1 schnell · fp8',family:'flux1',minVram:12,sizeGB:17,
  why:'Nagyon jó képminőség és szövegértés, 4 lépésben is szép kép. Nagyobb letöltés.',
  license:'Apache-2.0',url:'https://huggingface.co/Comfy-Org/flux1-schnell/blob/main/flux1-schnell-fp8.safetensors'},
 {id:'sdxl-base-1.0',title:'Stable Diffusion XL 1.0',family:'sdxl',minVram:8,sizeGB:7,
  why:'Sokoldalú, megbízható alapmodell, rengeteg hozzá illő LoRA-val.',
  license:'CreativeML Open RAIL++-M',url:'https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/blob/main/sd_xl_base_1.0.safetensors'},
 {id:'sd15',title:'Stable Diffusion 1.5',family:'sd15',minVram:4,sizeGB:4,
  why:'Kis gépeken is gyors. Egyszerűbb képekhez és tanuláshoz ideális.',
  license:'CreativeML Open RAIL-M',url:'https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5/blob/main/v1-5-pruned-emaonly.safetensors'},
];
// A legjobb illő modell elöl; ami nem fér el, az kimarad. Ismeretlen VRAM esetén a közepes (SDXL) az első.
export function starterFor(vramGB){
 const v=Number(vramGB);
 if(!Number.isFinite(v)||v<=0)return [STARTERS[1],STARTERS[2]];
 const fits=STARTERS.filter(s=>v>=s.minVram);
 return fits.length?fits:[STARTERS[2]];
}
export const downloaderLink=s=>'/?models=1&url='+encodeURIComponent(s.url);
