import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';

test.use({viewport:{width:390,height:844}});
test('Wiki source reserves Overview and At a glance before other sections',async({page,baseURL})=>{
 const origin=baseURL!;
 const setup=await page.request.post('/api/setup',{headers:{origin},data:{reliquary:'Wiki test',username:'reader',password:'disposable-test-password'}});
 expect(setup.ok()).toBeTruthy();
 const content='## Overview\nOverview words\n\n## First topic\nKeep this.\n\n## At a glance\n<!-- spire-wiki:infobox -->\nName | Sample\n';
 const saved=await page.request.post('/api/mutate',{headers:{origin,'X-CSRF-Token':(await setup.json()).csrf},data:{id:randomUUID(),op:randomUUID(),base:0,path:'Wiki/Fixed.md',content,deleted:false}});
 expect(saved.ok()).toBeTruthy();
 await page.goto('/');
 await expect(page.getByRole('button',{name:'Toggle folders',exact:true})).toBeVisible();
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders',exact:true}).click();
 await page.getByRole('tab',{name:'General',exact:true}).click();
 await page.getByRole('group',{name:'Files sections'}).getByRole('button',{name:'Wiki',exact:true}).click();
 await page.getByRole('button',{name:'Fixed',exact:true}).click();
 await page.getByRole('tab',{name:'Source',exact:true}).click();
 const rows=page.locator('.wiki-widgets > .list-item-stack > section');
 await expect(rows.nth(0)).toHaveAttribute('aria-label','Overview');
 await expect(rows.nth(1)).toHaveAttribute('aria-label','At a glance');
 await expect(rows.nth(0).locator('[data-item-name]')).toHaveCount(0);
 for(const name of ['Overview','At a glance']){
  await expect(page.getByRole('button',{name:`Remove section: ${name}`})).toHaveCount(0);
  await expect(page.getByRole('button',{name:`Drag section ${name}`})).toHaveCount(0);
 }
});
