import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../server/app.ts';
import {Store} from '../server/store.ts';
const host='127.0.0.1:38476',origin='http://'+host;
const root=mkdtempSync(join(tmpdir(),'spire-tab-test-'));const {app}=createApp(root,origin);
const server=app.listen(38476,'127.0.0.1');await new Promise(r=>server.once('listening',r));
async function call(path:string,method='GET',headers:Record<string,string>={},body?:unknown){return fetch(origin+'/api/'+path,{method,headers:{origin,'content-type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)});}
try{
 const setup=await call('setup','POST',{}, {username:'owner',password:randomUUID(),reliquary:'tests'});assert.equal(setup.status,200);
 const owner={cookie:setup.headers.get('set-cookie')!.split(';')[0],'x-csrf-token':(await setup.json()).csrf};
 for(const path of ['Projects','Projects/One','Projects/OneMore'])assert.equal((await call('folders','POST',owner,{path})).status,201);
 const list='<!-- spire:presentation list -->\n- [ ] task\n';
 const paths=['Notes/List.md','Notes/Normal.md','Projects/One/Wiki/Page.md','Projects/OneMore/Wiki/Page.md'];const ids=paths.map(()=>randomUUID());
 for(let i=0;i<paths.length;i++)assert.equal((await call('mutate','POST',owner,{op:randomUUID(),id:ids[i],base:0,path:paths[i],content:i===0?list:'original',deleted:false})).status,200);
 const spec={name:'sections',role:'edit',fileOps:['read','write','create','delete'],capabilities:['metadata','folders'],tabRules:[{area:'general',section:'lists',ops:['read','write','create']},{area:'project',project:'One',section:'wiki',ops:['read']}]};
 const issued=await call('account/keys','POST',owner,spec);assert.equal(issued.status,201);const bearer={authorization:'Bearer '+(await issued.json()).token};
 const listing=await (await call('key/files','GET',bearer)).json();assert.deepEqual(listing.map((x:{path:string})=>x.path).sort(),[paths[0],paths[2]].sort());
 assert.equal((await call('key/files/'+ids[1],'GET',bearer)).status,404);
 assert.equal((await call('key/files/'+ids[3],'GET',bearer)).status,404);
 assert.equal((await call('key/files/'+ids[0]+'/metadata','GET',bearer)).status,200);
 assert.equal((await call('key/files/'+ids[0],'PUT',bearer,{base:1,content:'remove marker'})).status,403);
 assert.equal((await call('key/files/'+ids[0],'PUT',bearer,{base:1,content:list+'extra'})).status,200);
 assert.equal((await call('key/files','POST',bearer,{path:'Other/New.md',content:list})).status,201);
 assert.equal((await call('key/files','POST',bearer,{path:'Other/Normal.md',content:'ordinary'})).status,403);
 assert.equal((await call('key/files/folders','POST',bearer,{path:'Other/New'})).status,403);
 const readIssue=await call('account/keys','POST',owner,{...spec,name:'read ceiling',role:'read'});assert.equal(readIssue.status,201);const ro={authorization:'Bearer '+(await readIssue.json()).token};assert.equal((await call('key/files/'+ids[0],'PUT',ro,{base:2,content:list+'try'})).status,404);
 const projectIssue=await call('account/keys','POST',owner,{name:'project',role:'edit',fileOps:['read','write'],tabRules:[{area:'project',project:'One',section:'tasks',ops:['read','write']},{area:'project',project:'One',section:'overview',ops:['read','write']}]});assert.equal(projectIssue.status,201);const projectKey={authorization:'Bearer '+(await projectIssue.json()).token};
 const saved=await (await call('account/keys','GET',owner)).json();assert.equal(saved[0].tabRules.length,2);const projectId=saved[2].tabRules[0].projectId;assert.ok(projectId);assert.equal(new Store(root).state.projectIdentities?.One,projectId);
 const discovery=await (await call('key/files/projects','GET',projectKey)).json();assert.equal(discovery.length,1);assert.equal(discovery[0].id,projectId);
 const route='key/files/projects/'+projectId;assert.equal((await call(route+'/tasks','GET',projectKey)).status,200);assert.equal((await call(route+'/tasks','PUT',projectKey,{revision:0,tasks:[{id:randomUUID(),title:'Scoped task',done:false}],groups:[]})).status,200);assert.equal((await call(route+'/tasks','PUT',projectKey,{revision:0,tasks:[],groups:[]})).status,409);const overview=await (await call(route+'/overview','GET',projectKey)).json();assert.equal((await call(route+'/overview','PUT',projectKey,{...overview,content:'<p>Updated</p>'})).status,200);assert.equal((await call(route+'/overview','PUT',projectKey,overview)).status,409);assert.equal((await (await call(route+'/overview','GET',projectKey)).json()).content,'<p>Updated</p>');assert.equal((await call(route+'/overview','DELETE',projectKey,{revision:1})).status,404);
 assert.equal((await call('folders/rename','POST',owner,{path:'Projects/One',name:'Renamed'})).status,200);assert.equal((await call(route+'/tasks','GET',projectKey)).status,200);assert.equal((await call('key/files/'+ids[2],'GET',bearer)).status,200);assert.equal((await (await call('account/keys','GET',owner)).json())[2].tabRules[0].project,'Renamed');
 assert.equal((await call('folders','DELETE',owner,{path:'Projects/Renamed',mode:'trash'})).status,200);assert.equal((await call(route+'/tasks','GET',projectKey)).status,404);assert.equal((await call('folders','POST',owner,{path:'Projects/Renamed'})).status,201);assert.equal((await call(route+'/tasks','GET',projectKey)).status,404);const freshIssue=await call('account/keys','POST',owner,{name:'replacement',role:'read',tabRules:[{area:'project',project:'Renamed',section:'tasks',ops:['read']}]});assert.equal(freshIssue.status,201);const afterRecreate=await (await call('account/keys','GET',owner)).json();assert.notEqual(afterRecreate[3].tabRules[0].projectId,projectId);assert.equal((await call(route+'/tasks','GET',projectKey)).status,404);

 assert.equal((await call('account/keys/'+saved[0].id,'DELETE',owner)).status,200);
 assert.equal((await call('key/files','GET',bearer)).status,401);
 console.log('Tab scope API lifecycle passed');
}finally{server.close();}
