import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';

test('mobile Wiki sections start closed and can be opened',async({page,baseURL})=>{
 await page.setViewportSize({width:390,height:844});
 const origin=baseURL!;
 const setup=await page.request.post('/api/setup',{headers:{origin},data:{reliquary:'Fold test',username:'reader',password:'disposable-test-password'}});
 expect(setup.ok()).toBeTruthy();
 const saved=await page.request.post('/api/mutate',{headers:{origin,'X-CSRF-Token':(await setup.json()).csrf},data:{id:randomUUID(),op:randomUUID(),base:0,path:'Wiki/Fold study.md',content:'## Topic\nBody text\n\n### Child\nNested text',deleted:false}});
 expect(saved.ok()).toBeTruthy();
 await page.goto('/');
 await expect(page.getByRole('button',{name:'Profile',exact:true})).toBeVisible();
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders',exact:true}).click();
 await page.getByRole('group',{name:'Files sections'}).getByRole('button',{name:'Wiki',exact:true}).click();
 await page.getByRole('button',{name:'Fold study',exact:true}).click();
 const section=page.locator('details.wiki-mobile-section').filter({has:page.locator('summary',{hasText:'Topic'})});
 await expect(section).toHaveCount(1);
 await expect(section).not.toHaveAttribute('open');
 await expect(section.getByText('Nested text')).toBeHidden();
 await section.locator(':scope > summary').click();
 await expect(section).toHaveAttribute('open','');
 await expect(section.getByText('Nested text')).toBeVisible();
 await section.locator(':scope > summary').click();
 await expect(section).not.toHaveAttribute('open');
});
