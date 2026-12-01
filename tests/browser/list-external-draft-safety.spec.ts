import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';
test.use({serviceWorkers:'block'});
for(const change of ['remove-prior','remove-draft','insert-prior','reorder'] as const)test(`external ${change} retains the draft in its original section`,async({page,baseURL})=>{
 const headers={origin:baseURL!};const setup=await page.request.post('/api/setup',{headers,data:{reliquary:'Test',username:'writer',password:'disposable-test-password'}});const csrf=(await setup.json()).csrf;
 const id=randomUUID(),path='Journal/Trial.md',first='## First\n\n- [ ] Apple\n\n',second='## Second\n\n- [ ] Banana\n\n',third='## Third\n\n- [ ] Cherry\n\n',prefix='<!-- spire:presentation list -->\n# Trial\n\n',suffix='<!-- spire:list-options checklist 0 0 -->\n';
 expect((await page.request.post('/api/mutate',{headers:{...headers,'X-CSRF-Token':csrf},data:{id,op:randomUUID(),base:0,path,content:prefix+first+second+third+suffix,deleted:false}})).ok()).toBeTruthy();
 await page.setViewportSize({width:390,height:900});await page.goto('/');if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();if(!await page.locator('#sidebar-journal').isVisible())await page.getByRole('button',{name:'Journal',exact:true}).first().click();await page.locator('#sidebar-journal button[title^="Journal/Trial"]').click();
 const view=page.getByRole('region',{name:'Trial list'});await view.getByRole('tab',{name:'Source'}).click();await view.getByRole('button',{name:'Expand Second',exact:true}).click();const card=view.locator('.list-section-card').nth(1);await card.getByRole('button',{name:'Edit item 1'}).click();await card.getByLabel('List item 1').fill('Unsaved banana');
 expect((await page.request.post('/api/mutate',{headers:{...headers,'X-CSRF-Token':csrf},data:{id,op:randomUUID(),base:1,path,content:prefix+(change==='remove-prior'?second+third:change==='remove-draft'?first+third:change==='insert-prior'?'## New\n\n- [ ] New item\n\n'+first+second+third:first+third+second)+suffix,deleted:false}})).ok()).toBeTruthy();
 const refreshed=page.waitForResponse(r=>r.url().endsWith('/api/snapshot')&&r.request().method()==='GET');
 await page.evaluate(()=>window.dispatchEvent(new Event('spire-directory-listed')));
 await refreshed;
 const edited=view.locator('.list-section-card').filter({hasText:'Second'});
 await expect(edited.getByLabel('List item 1')).toHaveValue('Unsaved banana');
 const response=page.waitForResponse(r=>r.url().includes('/api/mutate')&&r.request().method()==='POST');
 await edited.getByRole('button',{name:'Update list'}).click();
 const result=await response;
 const mergeable=change==='remove-prior'||change==='insert-prior';
 expect(result.status()).toBe(mergeable?200:409);
 const current=await(await page.request.get('/api/workspace/files/'+id+'/content')).json();
 if(mergeable){
  const updated=second.replace('Banana','Unsaved banana');
  expect(current.rev).toBe(3);
  expect(current.content).toBe(prefix+(change==='remove-prior'?updated+third:'## New\n\n- [ ] New item\n\n'+first+updated+third)+suffix);
 }else{
  await expect(edited.getByLabel('List item 1')).toHaveValue('Unsaved banana');
  expect(current.rev).toBe(2);expect(current.content).not.toContain('Unsaved banana');
 }

});
