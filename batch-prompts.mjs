// 2026-11-30 (Claude) · Sorozatgyártás: promptlista (soronként vagy CSV), változó szavak ({piros|kék|zöld}),
// és ezek kibontása sorba állítható tételekké. Tiszta függvények – a felület (batch-ui.mjs) és a szerver is használja.
export const LIMITS={rows:100,images:200,combos:24,prompt:24000};

const GROUP=/\{([^{}]*\|[^{}]*)\}/;
// Véletlen választás minden {a|b|c} csoportból (beágyazott csoportokat belülről kifelé bont ki).
export function expandWildcards(text,{random=Math.random}={}){
 let out=String(text);for(let i=0;i<200&&GROUP.test(out);i++)out=out.replace(GROUP,(_,body)=>{const parts=body.split('|');return parts[Math.min(parts.length-1,Math.floor(random()*parts.length))].trim();});
 return out;
}
// Az összes kombináció (beágyazás nélküli csoportokra), legfeljebb `limit` darab.
export function wildcardCombos(text,limit=LIMITS.combos){
 let list=[String(text)];
 for(let guard=0;guard<50&&list.some(t=>GROUP.test(t));guard++){
  const next=[];for(const t of list){const m=GROUP.exec(t);if(!m){next.push(t);continue;}for(const part of m[1].split('|')){next.push(t.slice(0,m.index)+part.trim()+t.slice(m.index+m[0].length));if(next.length>limit)throw Error('Túl sok kombináció (legfeljebb '+limit+'). Használd a véletlen módot, vagy vegyél ki lehetőségeket.');}}
  list=next;
 }
 return list;
}
export const hasWildcards=text=>GROUP.test(String(text));

function csvRows(text){
 const rows=[];let row=[],cell='',quoted=false;const sep=/;/.test(text.split(/\r?\n/)[0])&&!/,/.test(text.split(/\r?\n/)[0])?';':',';
 for(let i=0;i<text.length;i++){const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=c;continue;}
  if(c==='"')quoted=true;else if(c===sep){row.push(cell);cell='';}else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';}else cell+=c;}
 if(cell!==''||row.length){row.push(cell);rows.push(row);}
 return rows.filter(r=>r.some(v=>v.trim()));
}
// Soronként egy prompt (# kezdetű sor megjegyzés), vagy CSV „prompt” fejléccel (+ opcionális negative, count).
export function parsePromptList(text){
 const src=String(text||'').replace(/^﻿/,'');const first=src.split(/\r?\n/).find(l=>l.trim())||'';
 let rows;
 if(/^\s*"?prompt"?\s*[,;]/i.test(first)||/^\s*"?prompt"?\s*$/i.test(first)&&/[,;]/.test(src)){
  const table=csvRows(src),head=table.shift().map(h=>h.trim().toLowerCase());const pi=head.indexOf('prompt'),ni=head.indexOf('negative'),ci=head.indexOf('count');
  rows=table.map(r=>({prompt:(r[pi]||'').trim(),...(ni>=0&&r[ni]?.trim()?{negative:r[ni].trim()}:{}),...(ci>=0&&r[ci]?.trim()?{count:Number(r[ci])}:{})})).filter(r=>r.prompt);
 }else rows=src.split(/\r?\n/).map(l=>l.trim()).filter(l=>l&&!l.startsWith('#')).map(prompt=>({prompt}));
 if(!rows.length)throw Error('A lista üres. Írj soronként egy promptot, vagy tölts be egy CSV-t „prompt” fejléccel.');
 if(rows.length>LIMITS.rows)throw Error('Legfeljebb '+LIMITS.rows+' prompt lehet egy sorozatban.');
 for(const r of rows){if(r.prompt.length>LIMITS.prompt)throw Error('Egy prompt legfeljebb 24 000 karakter lehet.');if(r.count!==undefined&&!(Number.isInteger(r.count)&&r.count>=1&&r.count<=24))throw Error('A CSV „count” oszlopa 1 és 24 közötti egész szám legyen.');}
 return rows;
}
// A lista kibontása tételekre: a változó szavak véletlen vagy „mind” módban. Az összes kép legfeljebb 200.
export function buildBatch(rows,{mode='random',perPrompt=1,random=Math.random}={}){
 if(!Number.isInteger(perPrompt)||perPrompt<1||perPrompt>24)throw Error('Promptonként 1–24 kép lehet.');
 const items=[];
 for(const r of rows){const count=r.count??perPrompt;
  if(mode==='all'&&hasWildcards(r.prompt)){for(const p of wildcardCombos(r.prompt))items.push({prompt:p,negative:r.negative,count});}
  else if(hasWildcards(r.prompt)){for(let i=0;i<count;i++)items.push({prompt:expandWildcards(r.prompt,{random}),negative:r.negative,count:1});}
  else items.push({prompt:r.prompt,negative:r.negative,count});}
 const total=items.reduce((n,i)=>n+i.count,0);
 if(total>LIMITS.images)throw Error('A sorozat legfeljebb '+LIMITS.images+' képből állhat (most '+total+').');
 return {items,total};
}
// Egy tétel tervvé alakítása a jelenlegi beállítások alapján (a prompt, a negatív és a darabszám cserélődik).
export function planForItem(base,item){
 const plan=structuredClone(base),p=plan.payload||plan;p.prompt=item.prompt;if(item.negative!==undefined)p.negative=item.negative;p.count=item.count;delete p.sceneOrigin;return plan;
}
