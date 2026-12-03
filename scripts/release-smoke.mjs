import assert from 'node:assert/strict';
import { once } from 'node:events';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root=process.argv[2];
const { VERSION, createHubServer }=await import(pathToFileURL(join(root,'server.mjs')).href);
const { server }=createHubServer();
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
try{
 const page=await fetch(origin+'/').then(r=>r.text());
 assert.ok(page.includes(VERSION+' GLOBAL'));
 const film=await fetch(origin+'/video-studio?film=1&lang=HU').then(r=>r.text());
 assert.ok(film.includes('/film-workshop-ui.mjs'));
 for(const match of film.matchAll(/<script(?![^>]*type="module")[^>]*>([\s\S]*?)<\/script>/g))new Function(match[1]);
 const module=await fetch(origin+'/film-workshop-ui.mjs');
 assert.equal(module.status,200);
 assert.match(await module.text(),/export async function mountFilmWorkshop/);
 console.log('Windows smoke passed: '+VERSION);
}finally{
 server.closeAllConnections();
 await new Promise(resolve=>server.close(resolve));
}
