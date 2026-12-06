import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';
for(const list of [true,false])test('Scoped edits render in '+(list?'List':'Journal'),async({page,playwright,baseURL})=>{
 const origin=baseURL!;const setup=await page.request.post('/api/setup',{headers:{origin},data:{username:'owner',password:randomUUID(),reliquary:'Disposable'}});
 const headers={origin,'X-CSRF-Token':(await setup.json()).csrf};
 expect((await page.request.post('/api/mutate',{headers,data:{id:randomUUID(),op:randomUUID(),base:0,path:'Journal/Welcome.md',content:'Welcome',deleted:false}})).ok()).toBeTruthy();
 const key=await page.request.post('/api/account/keys',{headers,data:{name:'Native fixture',role:'edit',folders:['Journal'],rules:[{folder:'Journal',ops:['read','write','create']}]}});expect(key.status()).toBe(201);
 const ctx=await playwright.request.newContext({baseURL,extraHTTPHeaders:{origin,authorization:'Bearer '+(await key.json()).token}});
 try{const path=list?'Journal/Shopping.md':'Journal/2026-12-05.md';const content=list?'<!-- spire:presentation list -->\n# Shopping\n\n## Errands\n\n- [ ] Original item\n\n<!-- spire:list-options checklist 0 0 -->\n':'# Reflection\n\n## Today\n\nOriginal item\n';const updated=content.replace('Original item','Updated entry');
 const made=await ctx.post('/api/key/files',{data:{path,content}});expect(made.status()).toBe(201);const {id,rev}=await made.json();const url='/api/key/files/'+id;expect((await ctx.put(url,{data:{base:rev,content:updated}})).status()).toBe(200);expect((await ctx.put(url,{data:{base:rev,content}})).status()).toBe(409);expect((await (await ctx.get(url)).json().then(n=>n.content))).toBe(updated);
 await page.goto('/');await page.getByRole('button',{name:'Dismiss announcement'}).click();if(!await page.locator('#sidebar-journal').isVisible())await page.getByRole('button',{name:'Journal',exact:true}).first().click();await page.locator('#sidebar-journal').getByTitle(path,{exact:true}).click();const reader=list?page.getByRole('region',{name:'Shopping list'}):page.locator('main');await expect(reader.getByText('Updated entry',{exact:true}).first()).toBeVisible();
 }finally{await ctx.dispose();}
});
