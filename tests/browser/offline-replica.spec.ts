import {test,expect,type Page} from './fixtures';
import {randomUUID} from 'node:crypto';
import {build} from 'esbuild';
import {workspace,button,openWriting,recent,rich,source,login} from './realtime-fixture';
import {useApk} from './apk-assets';
import type {Engine} from '../../client/sync';
import type {Snapshot} from '../../client/sync';

test.use({isMobile:true,hasTouch:true,viewport:{width:390,height:900},serviceWorkers:'allow',actionTimeout:7000});
const status=(p:Page)=>p.locator('.canvas [role=status]').first();
const home=async(p:Page)=>expect(p.locator('.home-dashboard')).toBeVisible();
const snapshot=async(p:Page):Promise<Snapshot>=>(await p.request.get('/api/snapshot')).json();
async function start(p:Page,origin:string){
 await useApk(p,origin);await p.goto('/');await home(p);
 if(!process.env.SPIRE_TEST_APK){
  await p.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await expect.poll(()=>p.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 }
}
async function openSource(p:Page){await recent(p,'Winter').click();await button(p,'Source').click();}
async function cold(p:Page,origin:string){
 const context=p.context();await p.close();const next=await context.newPage();await useApk(next,origin);
 await next.goto('/',{waitUntil:'domcontentloaded'});return next;
}
for(const stalled of ['me','replica/session','replica/snapshot'])test(`cached workspace opens during stalled ${stalled}`,async({page,baseURL})=>{
 const origin=baseURL!;await workspace(page,origin);await start(page,origin);
 const context=page.context();await page.close();const next=await context.newPage();await useApk(next,origin);
 let reached=false;let unblock!:()=>void;const gate=new Promise<void>(resolve=>{unblock=resolve;});
 await next.route(url=>url.pathname==='/api/'+stalled,async route=>{reached=true;await gate;await route.abort().catch(()=>{});});
 try{
  await next.goto('/',{waitUntil:'domcontentloaded'});
  await expect(next.locator('.home-dashboard')).toBeVisible({timeout:4500});
  await expect.poll(()=>reached).toBe(true);
  await expect(recent(next,'Winter')).toBeVisible();
 }finally{unblock();}
});

const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');

test('unopened attachment, saved offline restart, local sign out, reauthentication and exact replay',async({page,baseURL})=>{
 const origin=baseURL!,{headers,ids,paths}=await workspace(page,origin);
 const image='Attachments/proof.png';
 expect((await page.request.post('/api/attachments?path='+encodeURIComponent(image),{headers:{...headers,'Content-Type':'application/octet-stream'},data:png})).ok()).toBe(true);
 const content='![proof](../Attachments/proof.png)';
 expect((await page.request.post('/api/mutate',{headers,data:{id:ids[0],base:1,op:randomUUID(),path:paths[0],content}})).ok()).toBe(true);
 await start(page,origin);await page.context().setOffline(true);
 const p=await cold(page,origin);await home(p);await recent(p,'Winter').click();
 const photo=rich(p).locator('img');await expect(photo).toBeVisible();
 await expect.poll(()=>photo.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth)).toBe(1);
 expect(await photo.getAttribute('src')).toMatch(/^blob:/);
 await button(p,'Source').click();await expect(source(p)).toHaveValue(content);
 const changed=content+'\n\nOffline at home';await source(p).fill(changed);await button(p,'Save file').click();
 await expect(status(p)).toHaveText(/1 pending/);
 const restart=await cold(p,origin);await home(restart);await expect(restart.locator('.workspace-counts')).toContainText('1 pending');
 await openSource(restart);await expect(source(restart)).toHaveValue(changed);
 await button(restart,'Profile').click();await button(restart,'Sign out').click();await expect(restart.locator('.auth')).toBeVisible();
 const locked=await cold(restart,origin);await expect(locked.locator('.auth')).toBeVisible();await expect(locked.locator('.home-dashboard')).toHaveCount(0);
 await locked.context().setOffline(false);await expect.poll(async()=> (await locked.request.get('/api/me')).status()).toBe(401);
 await login(locked);await home(locked);await expect(locked.locator('.workspace-counts')).toContainText('0 pending');
 const n=(await snapshot(locked)).notes.find(n=>n.id===ids[0]);expect(n?.content).toBe(changed);expect(n?.rev).toBe(3);
});

test('offline overlap: defer, resume, stale recheck, custom resolution, history and open editor converge',async({page,baseURL,browser})=>{
 const origin=baseURL!,{ids,paths}=await workspace(page,origin);await start(page,origin);
 const peer=await browser.newPage({baseURL:origin,viewport:{width:673,height:900}});
 try{
  await login(peer);await openWriting(peer);await button(peer,'Source').click();
  await openWriting(page);await button(page,'Source').click();await page.context().setOffline(true);
  await source(page).fill('Local winter');await button(page,'Save file').click();await expect(status(page)).toHaveText(/1 pending/);
  await source(peer).fill('Server winter');await button(peer,'Save file').click();
  await expect.poll(async()=>(await snapshot(peer)).notes.find(n=>n.id===ids[0])?.content).toBe('Server winter');
  await page.context().setOffline(false);await expect(status(page)).toContainText('Review conflict');
  await expect(page.getByRole('dialog')).toHaveCount(0);await button(page,'Toggle context').click();
  const tab=page.getByRole('tab',{name:'Conflicts (1)',exact:true}).first();await tab.press('Enter');
  const review=page.locator('.merge-review');await expect(review).toContainText('Local winter');await expect(review).toContainText('Server winter');
  await review.locator('summary').filter({hasText:'Base'}).click();await expect(review).toContainText('Quiet afternoon');
  await button(page,'Edit section').click();await page.getByLabel('Merged section 1').fill('A compromise');
  const preview=page.getByLabel('Final preview');await expect(preview).toHaveValue('A compromise');await preview.fill('Draft resolution');
  await button(page,'Review later').click();await expect(review).toHaveCount(0);await button(page,'Resume review').click();await expect(preview).toHaveValue('Draft resolution');
  await expect.poll(()=>review.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  const update=await peer.evaluate(async({id,path})=>{
   const me=await (await fetch('/api/me')).json();return (await fetch('/api/mutate',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':me.csrf},body:JSON.stringify({op:crypto.randomUUID(),id,path,base:2,content:'Server now newer'})})).status;
  },{id:ids[0],path:paths[0]});expect(update).toBe(200);
  await expect(button(page,'Review revision 3')).toBeVisible();await expect(button(page,'Keep both sections')).toBeDisabled();
  await button(page,'Review revision 3').click();await expect(review).toContainText('Server now newer');await button(page,'Keep both sections').click();
  await expect(preview).toHaveValue('Local winter\nServer now newer');await preview.fill('Final checked version');await button(page,'Save resolved sections').click();
  await expect(tab).toHaveCount(0);await button(page,'Toggle context').click();await expect(source(page)).toHaveValue('Final checked version');
  await expect(source(peer)).toHaveValue('Final checked version');await expect(status(page)).toHaveText('Synced');
  const result=await snapshot(peer);expect(result.conflicts).toHaveLength(0);const n=result.notes.find(n=>n.id===ids[0])!;
  expect(n.history.some(h=>h.content==='Server now newer')).toBe(true);expect(n.mergeParents?.some(p=>p.revision.content==='Local winter')).toBe(true);
 }finally{await peer.close();}
});

test('open rich editor refreshes on auto-merge after a disconnected save without touching Focus',async({page,baseURL})=>{
 const origin=baseURL!,{ids,paths,headers}=await workspace(page,origin);
 const write=async(content:string,base:number)=>expect((await page.request.post('/api/mutate',{headers,data:{id:ids[0],path:paths[0],base,content,op:randomUUID()}})).ok()).toBe(true);
 await write('# First\n\nOne\n\n# Last\n\nTwo',1);await start(page,origin);await openWriting(page);
 await page.context().setOffline(true);await button(page,'Source').click();await source(page).fill('# First\n\nLocal\n\n# Last\n\nTwo');await button(page,'Save file').click();
 await expect(status(page)).toHaveText(/1 pending/);await button(page,'Editor').click();await expect(rich(page)).toContainText('Local');
 await write('# First\n\nOne\n\n# Last\n\nRemote',2);await page.context().setOffline(false);
 await expect(status(page)).toHaveText('Synced');await expect(rich(page)).toContainText('Remote');await expect(rich(page)).toContainText('Local');
 expect((await snapshot(page)).conflicts).toHaveLength(0);
});

// Exercise the production Engine in an otherwise empty loopback page. No test
// bridge in the shipped client, no fake IndexedDB, responses or transport.
declare global {interface Window {offlineTestEngine:Engine;readAttachment:(path:string)=>Promise<Blob>}}
async function harness(page:Page){
 const script=await build({stdin:{contents:`import {engine} from './client/sync';import {attachmentBytes} from './client/attachment-urls';window.readAttachment=attachmentBytes;window.offlineTestEngine=engine;`,resolveDir:process.cwd()},platform:'browser',format:'iife',bundle:true,write:false,define:{'import.meta.env.VITE_SPIRE_DEMO':'undefined'}});
 // Load as a real same-origin script. DevTools eval runs feature detection
 // outside CSP but its lazy schema compilation inside CSP.
 await page.route('**/__test/engine.js',route=>route.fulfill({contentType:'text/javascript',body:script.outputFiles[0].text}));
 await page.goto('/api/health');await page.addScriptTag({url:'/__test/engine.js'});
 await page.evaluate(()=>window.offlineTestEngine.init());
}
test('atomic CRUD journal: offline folder and file chain, upload, lost acknowledgement and replay',async({page,baseURL})=>{
 await workspace(page,baseURL!);await harness(page);await page.context().setOffline(true);
 const summary=await page.evaluate(async()=>{
  const e=window.offlineTestEngine;
  const folder=(body:object,url='/folders')=>e.request(url,{method:'POST',body:JSON.stringify(body)});
  await folder({path:'First'});await folder({path:'Destination'});
  const first=await e.save({id:crypto.randomUUID(),path:'First/One.md',content:'alpha',rev:0,time:'',deleted:false,history:[]});
  const renamed=await e.save({...first,path:'First/Two.md',content:'bravo'});
  await e.save({...renamed,path:'Destination/Two.md'});
  await e.request('/attachments?path=First%2Ftest.bin',{method:'POST',body:new Blob(['real durable bytes'])});
  await folder({path:'First',name:'Renamed'},'/folders/rename');await folder({path:'Renamed',destination:'Destination'},'/folders/move');
  const trash=await e.save({id:crypto.randomUUID(),path:'Destination/Later.md',content:'recoverable',rev:0,time:'',deleted:false,history:[]});await e.save({...trash,deleted:true});
  await folder({path:'Throwaway'});await folder({path:'Throwaway',mode:'trash'});
  const url=e.attachmentURL('Destination/Renamed/test.bin');
  if(!url.startsWith('blob:'))throw Error('Missing local attachment URL');
  return {pending:e.pending,media:await (await window.readAttachment('Destination/Renamed/test.bin')).text(),path:e.cache.snapshot.notes.find(n=>n.id===first.id)?.path};
 });
 expect(summary).toEqual({pending:12,media:'real durable bytes',path:'Destination/Two.md'});
 let dropped=false;await page.route('**/api/replica/folder',async route=>{
  if(dropped)return route.continue();const reply=await route.fetch();expect(reply.ok()).toBe(true);dropped=true;await route.abort('failed');
 });
 await page.context().setOffline(false);await expect.poll(()=>dropped).toBe(true);
 await page.evaluate(()=>window.dispatchEvent(new Event('spire-resume')));
 await expect.poll(()=>page.evaluate(()=>window.offlineTestEngine.cache.outbox.map(o=>[o.path,o.problem]))).toEqual([]);
 const s=await snapshot(page);expect(s.folders).toContain('Destination/Renamed');expect(s.folders).not.toContain('Throwaway');
 expect(s.notes.find(n=>n.path==='Destination/Two.md')).toMatchObject({content:'bravo',rev:3});expect(s.notes.find(n=>n.path==='Destination/Later.md')?.deleted).toBe(true);
 expect((await page.request.get('/api/attachment?path=Destination%2FRenamed%2Ftest.bin')).ok()).toBe(true);
 expect(s.conflicts).toHaveLength(0);
});

test('scope and permission failures never expose a cached owner or submit a pending save',async({page,baseURL,request})=>{
 const origin=baseURL!;await workspace(page,origin);await start(page,origin);
 expect((await request.get('/api/replica/snapshot')).status()).toBe(401);
 expect((await page.request.get('/api/replica/snapshot',{headers:{'X-Spire-Scope':'different:owner'}})).status()).toBe(403);
 await page.context().setOffline(true);await openSource(page);await source(page).fill('Retain this pending change');await button(page,'Save file').click();await expect(status(page)).toHaveText(/1 pending/);
 await page.context().clearCookies({name:'spire_session'});await page.context().setOffline(false);await expect(page.locator('.auth')).toBeVisible();
 await page.context().setOffline(true);const locked=await cold(page,origin);await expect(locked.locator('.auth')).toBeVisible();await expect(locked.locator('.home-dashboard')).toHaveCount(0);
});

test('delete versus edit stays reachable from Files after restart and unrelated saves finish',async({page,baseURL})=>{
 const origin=baseURL!,{ids,paths,headers}=await workspace(page,origin);await harness(page);
 await page.context().setOffline(true);
 await page.evaluate(async id=>{
  const e=window.offlineTestEngine,note=e.cache.snapshot.notes.find(n=>n.id===id)!;
  await e.save({...note,content:'Device manuscript'});
  await e.save({id:crypto.randomUUID(),path:'Notes/Separate.md',rev:0,content:'independent',deleted:false,history:[],time:''});
 },ids[0]);
 const response=await page.request.post('/api/mutate',{headers,data:{id:ids[0],path:paths[0],base:1,op:randomUUID(),content:'Quiet afternoon',deleted:true}});
 expect(response.ok()).toBe(true);await page.context().setOffline(false);
 await expect.poll(()=>page.evaluate(()=>window.offlineTestEngine.cache.outbox.length)).toBe(0);
 const remote=await snapshot(page);expect(remote.conflicts).toHaveLength(1);
 expect(remote.notes.find(n=>n.path==='Notes/Separate.md')?.content).toBe('independent');
 await start(page,origin);await expect(page.locator('.workspace-counts')).toContainText('1 pending');
 await button(page,'Toggle folders').click();await page.locator('.pending-review-links button').filter({hasText:'Winter.md (Trash)'}).click();
 const review=page.locator('.conflict-context-section');await expect(review).toContainText('The server moved this file to Trash');
 await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.getByLabel('Final preview')).toHaveValue('Device manuscript');
 await button(page,'Save resolved sections').click();await expect(review).toHaveCount(0);
 const result=await snapshot(page);expect(result.conflicts).toHaveLength(0);
 const note=result.notes.find(n=>n.id===ids[0])!;expect(note.deleted).toBe(false);expect(note.content).toBe('Device manuscript');
 expect(note.history.some(r=>r.deleted)).toBe(true);
});

test('expired offline grant cannot unlock a checkpoint or disclose the previous owner',async({page,baseURL})=>{
 const origin=baseURL!;await workspace(page,origin);await start(page,origin);
 await page.evaluate(async()=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{const request=indexedDB.open('spire-replica-v1');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
  const tx=db.transaction('grants','readwrite'),request=tx.objectStore('grants').openCursor();
  request.onsuccess=()=>{const c=request.result;if(!c)return;c.update({...c.value,expires:Date.now()-1000});c.continue();};
  await new Promise<void>((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});db.close();
 });
 await page.context().setOffline(true);const p=await cold(page,origin);
 await expect(p.locator('.auth')).toBeVisible();await expect(p.locator('.home-dashboard')).toHaveCount(0);
 await expect(p.locator('body')).not.toContainText('Winter');
});

test('an interrupted upload delays its reference but not another file; retries are bounded',async({page,baseURL})=>{
 await workspace(page,baseURL!);await harness(page);await page.context().setOffline(true);
 await page.evaluate(async()=>{
  const e=window.offlineTestEngine;
  await e.request('/attachments?path=Attachments%2Fdelay.bin',{method:'POST',body:new Blob(['retry bytes'])});
  const create=(path:string,content:string)=>e.save({id:crypto.randomUUID(),rev:0,path,content,time:'',deleted:false,history:[]});
  await create('Reference.md','[file](Attachments/delay.bin)');await create('Separate.md','unrelated');
 });
 let failures=0,recover=false;
 await page.route('**/api/replica/upload?*',route=>{if(recover)return route.continue();failures++;return route.abort('failed');});
 await page.context().setOffline(false);
 await expect.poll(async()=> (await snapshot(page)).notes.some(n=>n.path==='Separate.md'),{timeout:6000}).toBe(true);
 expect((await snapshot(page)).notes.some(n=>n.path==='Reference.md')).toBe(false);
 await expect.poll(()=>page.evaluate(()=>window.offlineTestEngine.pending)).toBe(2);
 await page.evaluate(async()=>{for(let i=0;i<5;i++)await window.offlineTestEngine.sync();});
 expect(failures).toBeLessThanOrEqual(3);recover=true;
 await expect.poll(()=>page.evaluate(()=>window.offlineTestEngine.pending)).toBe(0);
 const final=await snapshot(page);expect(final.notes.filter(n=>n.path==='Reference.md')).toHaveLength(1);
 expect((await page.request.get('/api/attachment?path=Attachments%2Fdelay.bin')).ok()).toBe(true);
});

test('a replacement server and owner at the same origin cannot see or replay the prior journal',async({page,baseURL})=>{
 const origin=baseURL!,{ids}=await workspace(page,origin);await harness(page);await page.context().setOffline(true);
 const oldScope=await page.evaluate(async id=>{
  const e=window.offlineTestEngine;await e.save({...e.cache.snapshot.notes.find(n=>n.id===id)!,content:'private prior save'});
  await e.request('/attachments?path=Attachments%2Fprivate.bin',{method:'POST',body:new Blob(['private prior media'])});
  return e.cacheKey;
 },ids[0]);
 const context=page.context();await page.close();await context.setOffline(false);
 const next=await context.newPage();expect((await next.request.post('/__test/reset')).ok()).toBe(true);
 const replacement=await workspace(next,origin);await harness(next);
 const scope=await next.evaluate(()=>window.offlineTestEngine.cacheKey);
 expect(scope).not.toBe(oldScope);expect(replacement.ids).not.toContain(ids[0]);
 const state=await next.evaluate(async()=>{
  const e=window.offlineTestEngine;const db=await new Promise<IDBDatabase>((resolve,reject)=>{
   const req=indexedDB.open('spire-replica-v1');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  const counts=await new Promise<number[]>((resolve,reject)=>{const req=db.transaction('journals').objectStore('journals').getAll();req.onsuccess=()=>resolve(req.result.map(v=>v.queue.length).sort());req.onerror=()=>reject(req.error);});db.close();
  return {counts,pending:e.pending,foreign:JSON.stringify(e.cache.snapshot).includes('private prior'),assets:e.cache.snapshot.attachments.length};
 });
 expect(state).toEqual({counts:[0,2],pending:0,foreign:false,assets:0});
 await start(next,origin);await context.setOffline(true);const locked=await cold(next,origin);await home(locked);
 await openSource(locked);await expect(source(locked)).toHaveValue('Quiet afternoon');await expect(status(locked)).toHaveText(/0 pending/);
});

test('a later device save survives resolving the first conflict and keeps its exact base',async({page,baseURL})=>{
 const origin=baseURL!,{ids,paths,headers}=await workspace(page,origin);await harness(page);
 await page.context().setOffline(true);
 await page.evaluate(async id=>{
  const e=window.offlineTestEngine,first=await e.save({...e.cache.snapshot.notes.find(n=>n.id===id)!,content:'First device save'});
  await e.save({...first,content:'Later device save'});
 },ids[0]);
 expect((await page.request.post('/api/mutate',{headers,data:{id:ids[0],path:paths[0],base:1,op:randomUUID(),content:'Server edit'}})).ok()).toBe(true);
 await page.context().setOffline(false);
 await expect.poll(()=>page.evaluate(()=>window.offlineTestEngine.cache.snapshot.conflicts.length)).toBe(1);
 expect(await page.evaluate(()=>window.offlineTestEngine.pending)).toBe(2);
 await page.evaluate(async()=>{const e=window.offlineTestEngine;await e.resolveConflict(e.cache.snapshot.conflicts[0].id,{expectedServerRevision:2,action:'keep-server'});});
 await expect.poll(()=>page.evaluate(()=>window.offlineTestEngine.cache.outbox.length)).toBe(0);
 const remote=await snapshot(page);expect(remote.conflicts).toHaveLength(1);
 expect(remote.conflicts[0].baseContent).toBe('First device save');expect(remote.conflicts[0].mutation.content).toBe('Later device save');
 expect(remote.notes.find(n=>n.id===ids[0])?.content).toBe('Server edit');
});
