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
 const issue=await call('account/keys','POST',owner,{name:'grid',role:'edit',workspaceGrid:true,tabRules:[{area:'general',section:'wiki',ops:['read','write','create']},{area:'general',section:'files',ops:['read']}]});assert.equal(issue.status,201);const key={authorization:'Bearer '+(await issue.json()).token};
 for(const [route,path,status] of [['folders','Wiki/Child',201],['files','Wiki/Child/Page.md',201],['folders','Notes/Child',403],['files','Notes/File.md',403],['folders','Projects/One/Wiki/Child',403]] as const)assert.equal((await call(route==='files'?'key/files':'key/files/folders','POST',key,route==='files'?{path,content:'page'}:{path})).status,status);
 const li=await call('account/keys','POST',owner,{name:'list',role:'edit',workspaceGrid:true,tabRules:[{area:'general',section:'lists',ops:['create']}]});assert.equal(li.status,201);const lk={authorization:'Bearer '+(await li.json()).token};
 for(const [path,status] of [['@sections/lists/Child',201],['Lists/Unrelated',403],['@sections/audio/Child',403]] as const)assert.equal((await call('key/files/folders','POST',lk,{path})).status,status);
 for(const [content,status] of [['plain',403],['<!-- spire:presentation list -->\n- item',201]] as const)assert.equal((await call('key/files','POST',lk,{path:'@sections/lists/Child/List.md',content})).status,status);
 console.log('Grid creation checks passed');
}finally{server.close();}
