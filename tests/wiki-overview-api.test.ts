import {test} from 'node:test';
import * as assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../server/app';

test('wiki overview requires independent opt-in and uses the private model without saving',async()=>{
 const root=mkdtempSync(path.join(tmpdir(),'spire-wiki-overview-'));const origin='http://127.0.0.1:4191';
 const server=createApp(root,origin).app.listen(4191,'127.0.0.1');await new Promise<void>(r=>server.once('listening',r));
 const originalFetch=globalThis.fetch;let modelCalls=0;let prompt='';let grammar='';let selection='1';
 globalThis.fetch=async(input,init)=>{if(String(input).startsWith('http://spire-title-engine:8080/tokenize')){const content=JSON.parse(String(init?.body)).content;return new Response(JSON.stringify({tokens:Array.from({length:Math.ceil(Buffer.byteLength(content)/3)},()=>1)}),{status:200});}if(String(input).startsWith('http://spire-title-engine:8080/')){modelCalls++;const p=JSON.parse(String(init?.body)).prompt;if(p.includes('Classify the main subject'))return new Response(JSON.stringify({content:'<think>It is a village.</think>\nPLACE'}),{status:200});prompt=p;grammar=JSON.parse(String(init?.body)).grammar;return new Response(JSON.stringify({content:selection}),{status:200,headers:{'content-type':'application/json'}});}return originalFetch(input,init)};
 try{
  const setup=await fetch(origin+'/api/setup',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({username:'owner',password:'disposable-test-password',reliquary:'Test'})});
  const cookie=setup.headers.get('set-cookie')!.split(';')[0],csrf=(await setup.json()).csrf;
  const post=(url:string,body:object)=>fetch(origin+url,{method:'POST',headers:{origin,cookie,'content-type':'application/json','x-csrf-token':csrf},body:JSON.stringify(body)});
  const initial=await (await fetch(origin+'/api/ai/settings',{headers:{cookie}})).json();assert.equal(initial.features.wikiOverview,false);
  assert.equal((await post('/api/wiki-overview',{title:'Harbor',text:'A coastal city with a lighthouse.'})).status,403);
  assert.equal((await post('/api/ai/settings',{action:'feature',feature:'wikiOverview',enabled:true})).status,200);
  assert.equal((await post('/api/wiki-overview',{title:'Harbor',text:'A coastal city with a lighthouse.'})).status,403);
  await post('/api/ai/settings',{action:'master',enabled:true});writeFileSync(path.join(root,'ai-control','state'),'ready');
  const response=await post('/api/wiki-overview',{title:'Harbor',text:'## Overview\nA coastal city.\n## Details\nA lighthouse guards the harbor.'});assert.equal(response.status,200);assert.equal((await response.json()).overview,'A coastal city.\n\nA lighthouse guards the harbor.');assert.equal(modelCalls,2);assert.match(prompt,/lighthouse/);assert.match(prompt,/place/i);assert.match(grammar,/root/,'selection output must be grammar-constrained');
  selection='1. 2  \n3';const formatted=await post('/api/wiki-overview',{title:'Harbor',text:'## Overview\nA coastal city.\n## Details\nA lighthouse guards the harbor. The museum opened in 2002. Its harbor has blue boats.'});assert.equal(formatted.status,200);assert.equal((await formatted.json()).overview,'A coastal city.\n\nA lighthouse guards the harbor.\n\nThe museum opened in 2002.\n\nIts harbor has blue boats.');selection='1';
  modelCalls=0;const larger='## Overview\nA coastal city.\n## Details\n'+('A coastal city has a lighthouse and a harbor. '.repeat(40))+'The museum opened in 2002.';
  const fast=await post('/api/wiki-overview',{title:'Harbor',text:larger});assert.equal(fast.status,200);assert.equal(modelCalls,2,'a normal longer page should use one classification and one selection call');assert.match(prompt,/museum opened in 2002/);
  const grouped=await post('/api/wiki-overview',{title:'Harbor',text:'## Overview\nA coastal city.\n## Notes\nThe first note is here. The second note is here.\n## Distinctive\nThe lighthouse shines blue.'});assert.equal(grouped.status,200);const groupedText=(await grouped.json()).overview;assert.match(groupedText,/The first note is here/);assert.match(groupedText,/The lighthouse shines blue/);
  await post('/api/ai/settings',{action:'master',enabled:false});assert.equal((await post('/api/wiki-overview',{title:'Harbor',text:'A coastal city with a lighthouse.'})).status,403);
  const settings=await (await fetch(origin+'/api/ai/settings',{headers:{cookie}})).json();assert.equal(settings.features.wikiOverview,true);
  assert.equal((await originalFetch(origin+'/api/wiki-overview',{method:'POST',headers:{origin,'content-type':'application/json'},body:'{}'})).status,401);
 }finally{globalThis.fetch=originalFetch;await new Promise<void>(r=>server.close(()=>r()));rmSync(root,{recursive:true,force:true});}
});
