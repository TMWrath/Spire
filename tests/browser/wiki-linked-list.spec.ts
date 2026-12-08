import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';

for(const width of [1280,673,390])test(`wiki list choice at ${width}`,async({page,baseURL})=>{
 await page.setViewportSize({width,height:844});
 const origin=baseURL!;
 const setup=await page.request.post('/api/setup',{headers:{origin},data:{reliquary:'Wiki test',username:'reader',password:'disposable-test-password'}});
 expect(setup.ok()).toBeTruthy();
 const content='## Overview\nOverview words\n\n## First topic\nKeep this.\n\n## At a glance\n<!-- spire-wiki:infobox -->\nName | Sample\n';
 const csrf=(await setup.json()).csrf;
 const id=randomUUID(),path='Lists/Weekend plans.md';
 const saveList=(item:string,base:number)=>page.request.post('/api/mutate',{headers:{origin,'X-CSRF-Token':csrf},data:{id,path,base,op:randomUUID(),content:'<!-- spire:presentation list -->\n- [ ] '+item+'\n',deleted:false}});
 expect((await saveList('Pack boots',0)).ok()).toBeTruthy();
 const saved=await page.request.post('/api/mutate',{headers:{origin,'X-CSRF-Token':csrf},data:{id:randomUUID(),op:randomUUID(),base:0,path:'Wiki/Fixed.md',content,deleted:false}});
 expect(saved.ok()).toBeTruthy();
 await page.goto('/');
 await page.getByRole('button',{name:'Dismiss announcement'}).click();
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders',exact:true}).click();
 await page.getByRole('tab',{name:'General',exact:true}).click();
 await page.getByRole('group',{name:'Files sections'}).getByRole('button',{name:'Wiki',exact:true}).click();
 await page.getByRole('button',{name:'Fixed',exact:true}).click();
 await page.getByRole('tab',{name:'Source',exact:true}).click();
 const add=async()=>{await page.getByRole('button',{name:'Add section',exact:true}).click();await page.getByLabel('Section type').selectOption('list');};
 await add();await page.getByRole('button',{name:'Existing list',exact:true}).click();await page.getByLabel('General lists').selectOption(id);
 await add();await page.getByRole('button',{name:'New list local to wiki'}).click();
 await page.getByRole('button',{name:'Save page',exact:true}).click();await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
 expect((await saveList('Pack compass',1)).ok()).toBeTruthy();await page.reload();await page.getByRole('button',{name:'Fixed Wiki'}).click();
 await page.getByRole('tab',{name:'Wiki',exact:true}).click();const folded=page.locator('details:not([open])').filter({hasText:'Pack compass'});if(await folded.count())await folded.locator(':scope > summary').click();await expect(page.getByText('Pack compass',{exact:true}).first()).toBeVisible();await expect(page.getByText('Pack boots',{exact:true})).toHaveCount(0);
});
