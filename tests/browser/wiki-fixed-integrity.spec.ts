import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';

for(const [scenario,content] of [
 ['explicit','## Overview\nLead content\n\n## Story\nKeep this story.\n'],
 ['missing','Lead content\n\n## Story\nKeep this story.\n'],
] as const) test(`${scenario} overview: edit a section without rewriting unrelated wiki data`,async({page,baseURL})=>{
 const origin=baseURL!;const setup=await page.request.post('/api/setup',{headers:{origin},data:{reliquary:'Wiki tests',username:'reader',password:'disposable-test-password'}});expect(setup.ok()).toBeTruthy();
 const csrf=(await setup.json()).csrf;const path='Wiki/Integrity.md';
 expect((await page.request.post('/api/mutate',{headers:{origin,'X-CSRF-Token':csrf},data:{id:randomUUID(),op:randomUUID(),base:0,path,content,deleted:false}})).ok()).toBeTruthy();
 await page.goto('/');await expect(page.getByRole('tab',{name:'General',exact:true})).toBeVisible();const dismiss=page.getByRole('button',{name:'Dismiss announcement'});if(await dismiss.isVisible())await dismiss.click();if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders',exact:true}).click();
 await page.getByRole('tab',{name:'General',exact:true}).click();await page.getByRole('group',{name:'Files sections'}).getByRole('button',{name:'Wiki',exact:true}).click();await page.getByRole('button',{name:'Integrity',exact:true}).click();await page.getByRole('tab',{name:'Source',exact:true}).click();
 const rows=page.locator('.wiki-widgets > .list-item-stack > section');await expect(rows.nth(0)).toHaveAttribute('aria-label','Overview');await expect(rows.nth(1)).toHaveAttribute('aria-label','At a glance');
 await expect(rows.filter({has:page.getByRole('button',{name:'Expand Overview'})})).toHaveCount(1);
 await page.getByRole('button',{name:'Expand Story'}).click();await page.getByLabel('Story Markdown').fill('Updated story.\n');
 await page.getByRole('button',{name:'Save page'}).click();
 await expect.poll(async()=>{const s=await (await page.request.get('/api/snapshot')).json();return s.notes.find((n:any)=>n.path===path)?.content}).toContain('## Story\nUpdated story.\n');
 const saved=(await (await page.request.get('/api/snapshot')).json()).notes.find((n:any)=>n.path===path).content;expect(saved).toContain('Lead content');expect(saved).toContain('## At a glance');
 await page.reload();await page.getByRole('group',{name:'Files sections'}).getByRole('button',{name:'Wiki',exact:true}).click();await page.getByRole('button',{name:'Integrity',exact:true}).click();await page.getByRole('tab',{name:'Source',exact:true}).click();await expect(page.getByRole('button',{name:'Expand At a glance'})).toBeVisible();
});
