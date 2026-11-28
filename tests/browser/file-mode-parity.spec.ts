import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';
for(const covered of [false,true])test(`List and Journal computed parity, cover=${covered}`,async({page,baseURL})=>{
 const headers={origin:baseURL!};const setup=await page.request.post('/api/setup',{headers,data:{reliquary:'Parity',username:'reader',password:'disposable-test-password'}});const csrf=(await setup.json()).csrf;
 for(const [i,kind] of ['Journal','List'].entries()){
 const id=randomUUID(),path=`Journal/2026-11-2${i} 11-25-23-${id}.md`,content=(covered?'---\nhero: Attachments/art.png\n---\n':'')+(i?'<!-- spire:presentation list -->\n':'')+`# ${kind}\n\n- item`;
 expect((await page.request.post('/api/mutate',{headers:{...headers,'X-CSRF-Token':csrf},data:{id,op:randomUUID(),base:0,path,content,deleted:false}})).ok()).toBeTruthy();}
 await page.route('**/api/attachment?*',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="900" height="300"/>'}));await page.goto('/');
 for(const width of [390,673,1440]){await page.setViewportSize({width,height:900});const results=[];
 for(let i=0;i<2;i++){if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();if(!await page.locator('#sidebar-journal').isVisible())await page.getByRole('button',{name:'Journal',exact:true}).first().click();await page.locator(`#sidebar-journal button[title^="Journal/2026-11-2${i}"]`).click();
 await expect(page.locator(i?'.interactive-list':'.file-editor-controls')).toBeVisible();await expect(page.locator('main > .file-cover')).toHaveCount(covered?1:0);
 results.push(await page.locator('main.main').evaluate(main=>{const cover=main.querySelector(':scope > .file-cover'),ref=cover?.getBoundingClientRect().bottom??main.getBoundingClientRect().top;return {gap:main.querySelector('.wiki-crumb button')!.getBoundingClientRect().top-ref,styles:Array.from(main.querySelectorAll('.presented-list-tabs button')).slice(0,2).map(b=>{const s=getComputedStyle(b);return [s.color,s.backgroundColor,s.border,s.borderRadius,s.padding,s.font,s.minHeight,s.height]})};}));}
 console.log(width,covered,JSON.stringify(results));expect(results[0]).toEqual(results[1]);}
});
