import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';

for (const width of [390,673]) test(`mobile sidebar reaches bottom over Wiki at ${width}px`,async({page,baseURL})=>{
 await page.setViewportSize({width,height:844});
 const origin=baseURL!;
 const setup=await page.request.post('/api/setup',{headers:{origin},data:{reliquary:'Sidebar test',username:'reader',password:'disposable-test-password'}});
 expect(setup.ok()).toBeTruthy();
 expect((await page.request.post('/api/mutate',{headers:{origin,'X-CSRF-Token':(await setup.json()).csrf},data:{id:randomUUID(),op:randomUUID(),base:0,path:'Wiki/Example.md',content:'## Overview\nExample\n',deleted:false}})).ok()).toBeTruthy();
 await page.goto('/');
 await expect(page.getByRole('button',{name:'Toggle folders',exact:true})).toBeVisible();
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders',exact:true}).click();
 await page.getByRole('tab',{name:'General',exact:true}).click();
 await page.getByRole('group',{name:'Files sections'}).getByRole('button',{name:'Wiki',exact:true}).click();
 await page.getByRole('button',{name:'Example',exact:true}).click();
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders',exact:true}).click();
 const bounds=await page.locator('.sidebar').evaluate(el=>({bottom:el.getBoundingClientRect().bottom,height:window.innerHeight}));
 expect(Math.abs(bounds.height-bounds.bottom)).toBeLessThanOrEqual(1);
});
