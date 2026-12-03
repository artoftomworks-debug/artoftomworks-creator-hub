// 2026-11-30 (Claude) · Stílusgaléria: a ✦ Minőség és stílus kifejezései képes kártyaként.
// A kártyán a felhasználó SAJÁT korábbi képe látszik, amelynek a promptjában az adott kifejezés szerepel;
// ha még nincs ilyen, egy jellegzetes színátmenet + ikon illusztrálja (nem hamis mintakép).
export const VISUAL_GROUPS=['Fotó / objektív','Fény','Stílus','Hangulat','Mozgás','Tempó'];
const S=(icon,a,b,c='')=>({icon,bg:`linear-gradient(135deg,${a},${b}${c?','+c:''})`});
const SWATCHES=[
 [/golden hour|sunset/i,S('🌅','#f7b267','#f4845f','#7b2d26')],
 [/neon/i,S('🌃','#1a0b3d','#ff2e88','#22d3ee')],
 [/rim light|backlight/i,S('✨','#0b0f1a','#3b4a6b','#ffd38a')],
 [/low-key|moody/i,S('🌑','#05070a','#1d2633','#4b5563')],
 [/studio light|soft (diffused )?(studio )?light|soft lighting/i,S('💡','#f5f5f4','#d6d3d1','#a8a29e')],
 [/85mm|depth of field|close-up/i,S('📷','#1f2937','#6b7280','#e5e7eb')],
 [/35mm|film/i,S('🎞','#3f3a2f','#a68a64','#e8d8b0')],
 [/editorial|fashion/i,S('👗','#111827','#9f1239','#fbcfe8')],
 [/macro/i,S('🔍','#064e3b','#10b981','#d1fae5')],
 [/wide-angle|full body|cowboy shot/i,S('🏞','#0c4a6e','#38bdf8','#e0f2fe')],
 [/photoreal|realistic/i,S('🖼','#1c1917','#78716c','#d6d3d1')],
 [/cinematic/i,S('🎬','#0f172a','#0e7490','#f59e0b')],
 [/minimalist|flat color/i,S('◻','#fafafa','#e5e7eb','#9ca3af')],
 [/watercolor/i,S('🎨','#fde68a','#a7f3d0','#93c5fd')],
 [/3d|octane/i,S('🧊','#312e81','#6366f1','#c7d2fe')],
 [/anime/i,S('🌸','#fbcfe8','#f472b6','#60a5fa')],
 [/serene|calm/i,S('🍃','#ecfeff','#a5f3fc','#67e8f9')],
 [/myster/i,S('🌫','#1e1b4b','#4c1d95','#6b7280')],
 [/joy|happy/i,S('🌞','#fef08a','#fdba74','#fca5a5')],
 [/melanchol/i,S('🌧','#334155','#64748b','#94a3b8')],
 [/slow motion|gentle|subtle/i,S('🐢','#164e63','#0891b2','#a5f3fc')],
 [/dynamic|fast/i,S('⚡','#7c2d12','#ea580c','#fde047')],
 [/smooth|steady/i,S('〰','#1e3a8a','#3b82f6','#bfdbfe')],
];
function hash(t){let h=0;for(const c of String(t))h=(h*31+c.charCodeAt(0))>>>0;return h;}
export function swatchFor(tag){for(const [re,s] of SWATCHES)if(re.test(tag))return s;const h=hash(tag)%360;return {icon:'✦',bg:`linear-gradient(135deg,hsl(${h} 45% 22%),hsl(${(h+40)%360} 55% 45%))`};}
// Pontos kifejezésre keres a saját előzményekben (idézőjelben, így vesszővel együtt is egyben marad).
export function exampleQuery(tag){return '/api/history?'+new URLSearchParams({page:'1',words:'"'+String(tag).replace(/"/g,'')+'"'});}
export function pickExample(items){return (items||[]).find(e=>e&&e.url&&!e.trashed&&e.mode!=='video'&&!/\.(mp4|webm|mov|mkv|m4v)(\?|$)/i.test(e.url))||null;}
