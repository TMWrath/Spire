import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';
for(const covered of [false,true])test(`Numbered and bulleted List geometry, cover=${covered}`,async({page,baseURL})=>{
 const headers={origin:baseURL!};const setup=await page.request.post('/api/setup',{headers,data:{reliquary:'Parity',username:'reader',password:'disposable-test-password'}});const csrf=(await setup.json()).csrf;
 for(const [i,kind] of ['Anime','The Law'].entries()){
 const id=randomUUID(),path=`Journal/${kind}.md`,content=(covered?'---\nhero: Attachments/art.png\n---\n':'')+'<!-- spire:presentation list -->\n'+`# ${kind}\n\n`+(i?'1. Keep The Innocent Innocent':'* Date A Live\n'.repeat(45));
 expect((await page.request.post('/api/mutate',{headers:{...headers,'X-CSRF-Token':csrf},data:{id,op:randomUUID(),base:0,path,content,deleted:false}})).ok()).toBeTruthy();}
 await page.route('**/api/attachment?*',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="900" height="300"/>'}));await page.goto('/');
 for(const width of [390,673,1440]){await page.setViewportSize({width,height:900});const results=[];
 for(let i=0;i<2;i++){if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();if(!await page.locator('#sidebar-journal').isVisible())await page.getByRole('button',{name:'Journal',exact:true}).first().click();await page.locator(`#sidebar-journal button[title^="Journal/${i?'The Law':'Anime'}"]`).click();
 await expect(page.locator('.interactive-list')).toBeVisible();await expect(page.locator('main > .file-cover')).toHaveCount(covered?1:0);
 await expect(page.locator('.interactive-list h1')).toHaveText(i?'The Law':'Anime');
 await expect(page.locator(i?'.list-markers-numbers':'.list-markers-bullets')).toBeVisible();
 results.push(await page.locator('.interactive-list').evaluate(list=>{const rect=(s:string)=>list.querySelector(s)!.getBoundingClientRect();const tabs=rect('[role=tablist]'),form=rect('[aria-label="New list item"]'),title=rect('h1');return {gap:form.top-tabs.bottom,title:title.top-list.getBoundingClientRect().top,tabs:tabs.top-list.getBoundingClientRect().top};}));}
 console.log(width,covered,JSON.stringify(results));expect(results[0]).toEqual(results[1]);}
});
