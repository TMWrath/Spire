import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';
for(const width of [390,673,1440]) test('Admin key can be created and revoked at '+width,async({page,playwright,baseURL})=>{
 await page.setViewportSize({width,height:900});
 const setup=await page.request.post('/api/setup',{headers:{origin:baseURL!},data:{reliquary:'Test',username:'owner',password:randomUUID()}});expect(setup.ok()).toBeTruthy();
 await page.goto('/');await page.getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByRole('tab',{name:'Account',exact:true}).click();await page.getByRole('tab',{name:'API keys',exact:true}).click();
 const dismiss=page.locator('.spire-release-notice button').first();if(await dismiss.isVisible())await dismiss.click();
 await page.getByLabel('Key name').fill('Admin fixture');await page.getByRole('button',{name:'Admin',exact:true}).click();await expect(page.getByText('Full Spire access',{exact:true})).toBeVisible();await expect(page.getByText(/Anyone with this key/)).toBeVisible();
 await page.getByRole('button',{name:'Create API key'}).click();const secret=page.locator('.account-api-keys input[readonly]');await expect(secret).toBeVisible();
 const ctx=await playwright.request.newContext({baseURL,extraHTTPHeaders:{authorization:'Bearer '+await secret.inputValue(),origin:baseURL!}});try{expect((await ctx.post('/api/folders',{data:{path:'Admin test'}})).status()).toBe(201);await page.getByRole('button',{name:'Hide key'}).click();await expect(page.getByText(/Admin fixture · Admin · Full Spire access/)).toBeVisible();await page.getByRole('button',{name:'Revoke'}).click();expect((await ctx.get('/api/folders')).status()).toBe(401);}finally{await ctx.dispose();}
});
