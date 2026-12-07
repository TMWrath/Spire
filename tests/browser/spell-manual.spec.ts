import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';
test('a finding without generated suggestions can still be corrected explicitly',async({page,baseURL})=>{
 await page.setViewportSize({width:1440,height:900});
 const origin=baseURL!;
 const setup=await page.request.post('/api/setup',{headers:{origin},data:{reliquary:'Review',username:'owner',password:'disposable-test-password'}});
 const csrf=(await setup.json()).csrf,headers={origin,'X-CSRF-Token':csrf};
 await page.request.post('/api/ai/settings',{headers,data:{action:'feature',feature:'spellCheck',enabled:true}});
 await page.request.post('/api/ai/settings',{headers,data:{action:'master',enabled:true}});
 const word='abcdefghijklmnopqrstuvwxyzz';
 await page.request.post('/api/mutate',{headers,data:{id:randomUUID(),op:randomUUID(),base:0,path:'Writing/Long word.md',content:`before ${word} after`,deleted:false}});
 await page.goto('/');await page.getByRole('button',{name:'Open Writing'}).click();await page.getByRole('button',{name:'Open Writing/Long word.md'}).click();
 await page.getByRole('tab',{name:'Review',exact:true}).click();await page.getByRole('button',{name:'Check spelling'}).click();
 const finding=page.locator('.spell-finding').filter({hasText:word});await expect(finding).toBeVisible();
 await finding.getByLabel('Replacement').fill('replacement');await finding.getByRole('button',{name:'Replace',exact:true}).click();
 await page.getByRole('button',{name:'Source',exact:true}).click();await expect(page.getByLabel('Markdown source')).toHaveValue('before replacement after');
});
