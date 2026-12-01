import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';
test.use({serviceWorkers:'block'});
test(`list edits survive a save in flight and a subsequent save`,async({page,baseURL})=>{
  const headers={origin:baseURL!};const setup=await page.request.post('/api/setup',{headers,data:{reliquary:'Test',username:'writer',password:'disposable-test-password'}});const csrf=(await setup.json()).csrf,id=randomUUID();
  const content='<!-- spire:presentation list -->\n# Trial\n\n## First\n\n- [ ] Original\n\n<!-- spire:list-options checklist 0 0 -->\n';
  expect((await page.request.post('/api/mutate',{headers:{...headers,'X-CSRF-Token':csrf},data:{id,op:randomUUID(),base:0,path:'Journal/Trial.md',content,deleted:false}})).ok()).toBeTruthy();
  await page.setViewportSize({width:390,height:900});await page.goto('/');if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();if(!await page.locator('#sidebar-journal').isVisible())await page.getByRole('button',{name:'Journal',exact:true}).first().click();await page.locator('#sidebar-journal button[title^="Journal/Trial"]').click();
  let entered!:()=>void,release!:()=>void;const wait=new Promise<void>(r=>entered=r),gate=new Promise<void>(r=>release=r);const bases:number[]=[];
  await page.route('**/api/mutate',async route=>{const body=route.request().postDataJSON();if(body.id===id){bases.push(body.base);if(bases.length===1){entered();await gate;}}await route.continue();});
   const view=page.getByRole('region',{name:'Trial list'});await view.getByRole('tab',{name:'Source'}).click();await view.getByRole('button',{name:'Expand First',exact:true}).click();await view.getByRole('button',{name:'Edit item 1'}).click();const editor=view.getByLabel('List item 1');await editor.fill('First edit');await view.getByRole('button',{name:'Update list'}).click();await expect.poll(()=>bases.length,{message:'first save request must be intercepted'}).toBe(1);await editor.fill('Second edit');release();await expect(view.getByRole('button',{name:'Update list'})).toBeEnabled();await view.getByRole('button',{name:'Update list'}).click();
  await expect.poll(async()=>{const note=await(await page.request.get('/api/workspace/files/'+id+'/content')).json();return note.content;}).toContain('Second edit');expect(bases).toEqual([1,2]);
 });
