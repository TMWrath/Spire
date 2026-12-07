import {test} from 'node:test';
import * as assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../server/app';

test('spell check requires opt in and retains added words',async()=>{
 const root=mkdtempSync(path.join(tmpdir(),'spire-spelling-'));const origin='http://127.0.0.1:4186';
 const server=createApp(root,origin).app.listen(4186,'127.0.0.1');await new Promise<void>(r=>server.once('listening',r));
 try{
  const setup=await fetch(origin+'/api/setup',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({username:'owner',password:'disposable-test-password',reliquary:'Test'})});
  const cookie=setup.headers.get('set-cookie')!.split(';')[0], csrf=(await setup.json()).csrf;
  const post=(url:string,body:object)=>fetch(origin+url,{method:'POST',headers:{origin,cookie,'content-type':'application/json','x-csrf-token':csrf},body:JSON.stringify(body)});
  assert.equal((await post('/api/spell-check',{text:'teh'})).status,403);
  await post('/api/ai/settings',{action:'feature',feature:'spellCheck',enabled:true});
  await post('/api/ai/settings',{action:'master',enabled:true});
  assert.equal((await post('/api/spell-dictionary',{word:'Aphelion'})).status,200);
  const checked=await post('/api/spell-check',{text:'teh Aphelion'});assert.equal(checked.status,200);
  const {findings}=await checked.json();assert.ok(findings.some((f:{word:string})=>f.word==='teh'));assert.ok(!findings.some((f:{word:string})=>f.word==='Aphelion'));
 }finally{await new Promise<void>(r=>server.close(()=>r()));rmSync(root,{recursive:true,force:true});}
});
