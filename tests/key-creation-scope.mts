import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../server/app.ts';
const origin='http://127.0.0.1:38477',root=mkdtempSync(join(tmpdir(),'spire-create-'));
const {app}=createApp(root,origin);const server=app.listen(38477,'127.0.0.1');await new Promise(r=>server.once('listening',r));
async function call(path:string,method='GET',headers:Record<string,string>={},body?:unknown){return fetch(origin+'/api/'+path,{method,headers:{origin,'content-type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)});}
try{
 const setup=await call('setup','POST',{}, {username:'owner',password:randomUUID(),reliquary:'tests'});const owner={cookie:setup.headers.get('set-cookie')!.split(';')[0],'x-csrf-token':(await setup.json()).csrf};
 for(const path of ['Notes','Notes/Allowed','Notes/AllowedSibling','Projects','Projects/One','Projects/OneMore'])assert.equal((await call('folders','POST',owner,{path})).status,201);
 const base={name:'create scoped',role:'edit',fileOps:['read','create'],capabilities:['folders'],tabRules:[{area:'general',section:'files',ops:['read','create']},{area:'project',project:'One',section:'files',ops:['read','create']}],creation:{files:true,folders:true,roots:['Notes/Allowed','Projects/One']}};
 const issue=await call('account/keys','POST',owner,base);assert.equal(issue.status,201,'scoped creation must be accepted');const bearer={authorization:'Bearer '+(await issue.json()).token};
 assert.equal((await call('key/files/folders','POST',bearer,{path:'Notes/Allowed/Child'})).status,201);
 assert.equal((await call('key/files/folders','POST',bearer,{path:'Notes/AllowedSibling/No'})).status,403);
 assert.equal((await call('key/files/folders','POST',bearer,{path:'Projects/One/Sub'})).status,201);
 assert.equal((await call('key/files/folders','POST',bearer,{path:'Projects/OneMore/No'})).status,403);
 assert.equal((await call('key/files','POST',bearer,{path:'Notes/Allowed/Child/New.md',content:'ok'})).status,201);
 assert.equal((await call('key/files','POST',bearer,{path:'Notes/AllowedSibling/No.md',content:'no'})).status,403);
 assert.equal((await call('key/files','POST',bearer,{path:'Notes/Allowed/Child/List.md',content:'<!-- spire:presentation list -->\n- item'})).status,403);
 const keys=await (await call('account/keys','GET',owner)).json();assert.deepEqual(keys[0].creation,base.creation);
 const denyIssue=await call('account/keys','POST',owner,{...base,name:'folders off',creation:{...base.creation,folders:false}});assert.equal(denyIssue.status,201);const deny={authorization:'Bearer '+(await denyIssue.json()).token};assert.equal((await call('key/files/folders','POST',deny,{path:'Notes/Allowed/No'})).status,403);
 const noCreate=await call('account/keys','POST',owner,{...base,name:'global ceiling',fileOps:['read']});assert.equal(noCreate.status,201);const ceiling={authorization:'Bearer '+(await noCreate.json()).token};assert.equal((await call('key/files/folders','POST',ceiling,{path:'Notes/Allowed/Denied'})).status,403);assert.equal((await call('key/files','POST',ceiling,{path:'Notes/Allowed/Denied.md',content:'no'})).status,403);
 const invalid=await call('account/keys','POST',owner,{...base,name:'invalid root',creation:{...base.creation,roots:['Missing']}});assert.equal(invalid.status,400);
 const filesOff=await call('account/keys','POST',owner,{...base,name:'files off',creation:{...base.creation,files:false}});assert.equal(filesOff.status,201);const noFiles={authorization:'Bearer '+(await filesOff.json()).token};assert.equal((await call('key/files','POST',noFiles,{path:'Notes/Allowed/No.md',content:'no'})).status,403);
 assert.equal((await call('folders/rename','POST',owner,{path:'Projects/One',name:'Renamed'})).status,200);assert.equal((await call('key/files/folders','POST',bearer,{path:'Projects/Renamed/AfterRename'})).status,201);assert.ok((await (await call('account/keys','GET',owner)).json())[0].creation.roots.includes('Projects/Renamed'));assert.equal((await call('folders','POST',owner,{path:'Projects/One'})).status,201);assert.equal((await call('key/files/folders','POST',bearer,{path:'Projects/One/Replacement'})).status,403);
 assert.equal((await call('account/keys/'+keys[0].id,'DELETE',owner)).status,200);assert.equal((await call('key/files/folders','POST',bearer,{path:'Notes/Allowed/Revoked'})).status,401);
 console.log('Scoped creation lifecycle passed');
}finally{server.close();}
