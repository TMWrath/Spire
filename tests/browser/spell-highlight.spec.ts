import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';
test('review cards are distinct and reveal the exact repeated occurrence in the editor',async({page,baseURL})=>{
 await page.setViewportSize({width:1440,height:900});const origin=baseURL!;
 const setup=await page.request.post('/api/setup',{headers:{origin},data:{reliquary:'Review',username:'owner',password:'disposable-test-password'}});const csrf=(await setup.json()).csrf,headers={origin,'X-CSRF-Token':csrf};
 await page.request.post('/api/ai/settings',{headers,data:{action:'feature',feature:'spellCheck',enabled:true}});await page.request.post('/api/ai/settings',{headers,data:{action:'master',enabled:true}});
 await page.request.post('/api/mutate',{headers,data:{id:randomUUID(),op:randomUUID(),base:0,path:'Writing/Review highlight.md',content:'teh first and teh second',deleted:false}});
 await page.goto('/');await page.getByRole('button',{name:'Open Writing'}).click();await page.getByRole('button',{name:'Open Writing/Review highlight.md'}).click();
 const context=page.getByRole('tablist',{name:'File context'});await expect(context).toBeVisible();
 await page.getByRole('tab',{name:'Review',exact:true}).click();await page.getByRole('button',{name:'Check spelling'}).click();const cards=page.locator('.spell-finding');await expect(cards).toHaveCount(2);
 const geometry=await cards.evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {top:r.top,bottom:r.bottom,border:parseFloat(s.borderTopWidth),padding:parseFloat(s.paddingTop)}}));
 await cards.nth(1).getByRole('button',{name:'Find teh in editor'}).click();
 await expect.poll(()=>page.evaluate(()=>{const h=(CSS as any).highlights.get('spell-review');if(!h)return null;const r=[...h][0] as Range;return {text:r.toString(),offset:r.startOffset,container:r.startContainer.textContent}})).toEqual({text:'teh',offset:14,container:'teh first and teh second'});
 expect(geometry[0].border).toBeGreaterThan(0);expect(geometry[0].padding).toBeGreaterThan(0);expect(geometry[1].top-geometry[0].bottom).toBeGreaterThan(4);
 await page.setViewportSize({width:673,height:900});if(await page.locator('aside.context').getAttribute('data-drawer-open')!=='true')await page.getByRole('button',{name:'Toggle context',exact:true}).click();await expect(context).toBeVisible();await expect(cards).toHaveCount(2);await expect.poll(async()=>{const r=await cards.first().boundingBox();return r?r.x+r.width:9999;}).toBeLessThanOrEqual(673);const rects=await cards.evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,right:r.right,top:r.top,bottom:r.bottom}}));expect(rects[0].x).toBeGreaterThanOrEqual(0);expect(rects[0].right).toBeLessThanOrEqual(673);expect(rects[1].top-rects[0].bottom).toBeGreaterThan(4);await cards.first().getByRole('button',{name:'Find teh in editor'}).click();await expect(page.locator('aside.context')).toHaveAttribute('data-drawer-open','false');await expect.poll(()=>page.evaluate(()=>{const h=(CSS as any).highlights.get('spell-review');return h?([...h][0] as Range).startOffset:null;})).toBe(0);
});
