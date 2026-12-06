import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';

for(const width of [390,673,1440])test('Issue and revoke a reader at '+width,async({page,playwright,baseURL})=>{
 await page.setViewportSize({width,height:900});
 const origin=baseURL!, headers={origin};
 const setup=await page.request.post('/api/setup',{headers,data:{reliquary:'Capture',username:'reader',password:randomUUID()}});
 expect(setup.ok()).toBeTruthy();
 const owner={origin,'X-CSRF-Token':(await setup.json()).csrf};
 const id=randomUUID(),path='Attachments/capture.png',query=encodeURIComponent(path);
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jMioAAAAASUVORK5CYII=','base64');
 expect((await page.request.post('/api/attachments?path='+query,{headers:{...owner,'Content-Type':'application/octet-stream'},data:png})).ok()).toBeTruthy();
 expect((await page.request.post('/api/mutate',{headers:owner,data:{id,op:randomUUID(),base:0,path:'Wiki/Capture.md',content:`## Capture\n\n![Fixture](../${path})`,deleted:false}})).ok()).toBeTruthy();
  await page.goto('/');
  await page.getByRole('button',{name:'Profile',exact:true}).click();
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('tab',{name:'Account',exact:true}).click();
  await page.getByRole('tab',{name:'API keys',exact:true}).click();
 const dismiss=page.locator('.spire-release-notice button').first();if(await dismiss.isVisible())await dismiss.click();
 await page.getByLabel('Key name').fill('Fixture reader');await page.getByRole('button',{name:'Browse',exact:true}).click();await page.getByLabel('Wiki',{exact:true}).check();await page.getByLabel('Read extended file metadata').check();await page.getByText('Advanced Options',{exact:true}).click();await page.getByLabel('Requests per minute').fill('30');await page.getByRole('button',{name:'Create API key'}).click();const secret=page.locator('.account-api-keys input[readonly]');await expect(secret).toBeVisible();const ctx=await playwright.request.newContext({baseURL,extraHTTPHeaders:{authorization:'Bearer '+await secret.inputValue()}});try{await page.getByRole('button',{name:'Hide key'}).click();expect((await ctx.get('/api/key/files/'+id)).status()).toBe(200);expect((await ctx.put('/api/key/files/'+id,{data:{base:1,content:'no'}})).status()).toBe(403);await page.reload();if(!await page.getByRole('button',{name:'Revoke'}).isVisible()){
  await page.goto('/');
  await page.getByRole('button',{name:'Profile',exact:true}).click();
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('tab',{name:'Account',exact:true}).click();
  await page.getByRole('tab',{name:'API keys',exact:true}).click();
}const saved=page.locator('.account-api-keys p').filter({hasText:'Fixture reader'});await expect(saved).toContainText('Capabilities: metadata');await expect(saved).toContainText('30 requests/minute');await expect(secret).toHaveCount(0);await page.getByRole('button',{name:'Revoke'}).click();await expect(page.getByRole('button',{name:'Revoke'})).toHaveCount(0);expect((await ctx.get('/api/key/files/'+id)).status()).toBe(401);}finally{await ctx.dispose();}});
