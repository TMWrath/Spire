import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';

test('Review checks an ordinary file and changes only the chosen occurrence',async({page,baseURL})=>{
 await page.setViewportSize({width:1440,height:900});
 const origin=baseURL!,headers={origin};
 const setup=await page.request.post('/api/setup',{headers,data:{reliquary:'Review',username:'owner',password:'disposable-test-password'}});expect(setup.ok()).toBeTruthy();
 const csrf=(await setup.json()).csrf,auth={origin,'X-CSRF-Token':csrf};
 await page.request.post('/api/ai/settings',{headers:auth,data:{action:'feature',feature:'spellCheck',enabled:true}});
 await page.request.post('/api/ai/settings',{headers:auth,data:{action:'master',enabled:true}});
 const id=randomUUID();const content='teh first and teh second';
 expect((await page.request.post('/api/mutate',{headers:auth,data:{id,op:randomUUID(),base:0,path:'Writing/Review proof.md',content,deleted:false}})).ok()).toBeTruthy();
 await page.goto('/');await expect(page.getByRole('button',{name:'Profile',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Open Writing'}).click();
 const file=page.getByRole('button',{name:'Open Writing/Review proof.md'});await expect(file).toBeVisible();await file.click();
 await expect(page.getByRole('tablist',{name:'File context'})).toBeVisible();
 await page.getByRole('tab',{name:'Review',exact:true}).click();
 await page.getByRole('button',{name:'Check spelling',exact:true}).click();
 const issues=page.locator('.spell-finding');await expect(issues).toHaveCount(2);
 await issues.nth(1).getByRole('button',{name:'the',exact:true}).click();
 await page.getByRole('button',{name:'Source',exact:true}).click();await expect(page.getByLabel('Markdown source')).toHaveValue('teh first and the second');
});
