import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';
for(const width of [390,1440])test(`Journal header and unsaved source at ${width}px`,async({page,baseURL})=>{
 await page.setViewportSize({width,height:844});
 const headers={origin:baseURL!},id=randomUUID(),path=`Journal/2026-11-27 11-25-23-${id}.md`;
 const setup=await page.request.post('/api/setup',{headers,data:{reliquary:'Header check',username:'reader',password:'disposable-test-password'}});
 const saved=await page.request.post('/api/mutate',{headers:{...headers,'X-CSRF-Token':(await setup.json()).csrf},data:{id,op:randomUUID(),base:0,path,content:'# 2026-11-27\n\nOriginal text',deleted:false}});expect(saved.ok()).toBeTruthy();
 await page.goto('/');await expect(page.getByRole('button',{name:'Settings',exact:true})).toBeVisible();
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();
 await page.getByRole('button',{name:'Journal',exact:true}).click();await page.locator('#sidebar-journal .note-link').click();
 await expect(page.locator('.wiki-crumb [aria-current]')).toHaveText('2026-11-27');await expect(page.locator('.file-heading h1')).toHaveText('2026-11-27');
 await page.locator('.file-heading').getByRole('button',{name:'Source',exact:true}).click();const source=page.getByLabel('Markdown source',{exact:true});const draft='# Changed heading\n\nUnsaved text';await source.fill(draft);await expect(page.locator('.file-heading h1')).toHaveText('Changed heading');await page.getByRole('button',{name:'Split',exact:true}).click();await expect(source).toHaveValue(draft);await expect(page.getByLabel('File path',{exact:true})).toHaveValue(path);
});
