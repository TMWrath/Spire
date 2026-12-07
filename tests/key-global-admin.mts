import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../server/app.ts';
const origin='http://127.0.0.1:38479', root=mkdtempSync(join(tmpdir(),'spire-admin-test-'));
const {app}=createApp(root,origin);const server=app.listen(38479,'127.0.0.1');await new Promise(r=>server.once('listening',r));
async function call(path:string,method='GET',headers:Record<string,string>={},body?:unknown){return fetch(origin+'/api/'+path,{method,headers:{origin,'content-type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)});}
try{
 const setup=await call('setup','POST',{}, {username:'owner',password:randomUUID(),reliquary:'tests'});assert.equal(setup.status,200);
 const owner={cookie:setup.headers.get('set-cookie')!.split(';')[0],'x-csrf-token':(await setup.json()).csrf};
 const issue=await call('account/keys','POST',owner,{name:'Global admin',role:'edit',style:'admin'});assert.equal(issue.status,201,'owner can create global admin without scope');
 const bearer={authorization:'Bearer '+(await issue.json()).token};
 assert.equal((await call('folders','POST',bearer,{path:'NewProject'})).status,201,'admin can use owner API');
 const id=randomUUID();assert.equal((await call('mutate','POST',bearer,{op:randomUUID(),id,base:0,path:'NewProject/File.md',content:'test',deleted:false})).status,200);
 assert.equal((await call('account/keys','GET',bearer)).status,200,'admin can manage keys');
 const subkey=await call('account/keys','POST',bearer,{name:'Delegated',role:'edit',style:'admin'});assert.equal(subkey.status,201,'admin can issue another admin key');
 assert.equal((await call('key/files/'+id,'GET',bearer)).status,200,'admin can access key file routes');
 assert.equal((await call('key/files/folders','POST',bearer,{path:'NewProject/Nested'})).status,201);
 assert.equal((await call('folders','POST',{...bearer,origin:'https://wrong.example'},{path:'BadOrigin'})).status,403,'origin protection remains');
 assert.equal((await call('account/keys','POST',{cookie:owner.cookie},{name:'No CSRF',role:'edit',style:'admin'})).status,403,'cookie key creation requires CSRF');
 const scoped=await call('account/keys','POST',owner,{name:'Reader',role:'read',all:true});assert.equal(scoped.status,201);
 const reader={authorization:'Bearer '+(await scoped.json()).token};assert.equal((await call('account/keys','GET',reader)).status,401,'scoped key cannot use owner endpoints');
 assert.equal((await call('folders','POST',reader,{path:'Forbidden'})).status,401);
 const saved=await (await call('account/keys','GET',owner)).json();assert.equal(saved[0].style,'admin');
 assert.equal((await call('account/keys/'+saved[0].id,'DELETE',owner)).status,200);
 assert.equal((await call('folders','GET',bearer)).status,401,'revocation takes effect');
 console.log('Global admin lifecycle passed');
}finally{server.close();}
