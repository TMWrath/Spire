import {randomUUID} from 'node:crypto';
import type {Locator} from '@playwright/test';
import {test,expect} from './fixtures';

const appearance=(button:Locator)=>button.evaluate(el=>{
 const css=getComputedStyle(el);
 return ['font','color','padding','border','border-radius','background','height','min-height','min-width','appearance','outline'].map(key=>css.getPropertyValue(key));
});
for(const width of [390,673,1440])test(`Editor bar styles and actions at ${width}px`,async({page,baseURL})=>{
 await page.setViewportSize({width,height:900});
 const headers={origin:baseURL!}, id=randomUUID(), path=`Journal/2026-11-20 11-25-23-${id}.md`;
 const setup=await page.request.post('/api/setup',{headers,data:{reliquary:'Parity',username:'reader',password:'disposable-test-password'}});
 const {csrf}=await setup.json();
 expect((await page.request.post('/api/mutate',{headers:{...headers,'X-CSRF-Token':csrf},data:{id,op:randomUUID(),base:0,path,content:'# Editor actions',deleted:false}})).ok()).toBeTruthy();
 await page.goto('/');
 await expect(page.locator('.workspace')).toBeVisible();
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();
 if(!await page.locator('#sidebar-journal').isVisible())await page.getByRole('button',{name:'Journal',exact:true}).first().click();
 await page.locator(`#sidebar-journal button[title="${path}"]`).click();
 const bar=page.locator('.file-editor-controls'),button=(name:string)=>bar.getByRole('button',{name,exact:true});
 const editor=button('Editor'),source=button('Source'),split=button('Split'),generate=button('Generate'),tools=button('Show editing tools');
 await page.addStyleTag({content:'.file-editor-controls button { transition: none !important; }'});
 await page.mouse.move(0,0);
 const selected=await appearance(editor),idle=await appearance(source);
 expect(selected).not.toEqual(idle);
 for(const other of [split,generate,tools])expect(await appearance(other)).toEqual(idle);
 await source.hover(); const hovered=await appearance(source);
 for(const other of [split,generate,tools]){await other.hover();expect(await appearance(other)).toEqual(hovered);}
 for(const mode of [source,split,editor]){await mode.click();await page.mouse.move(0,0);await expect(mode).toHaveAttribute('aria-pressed','true');expect(await appearance(mode)).toEqual(selected);}
 await split.focus();await page.keyboard.press('Tab');await expect(generate).toBeFocused();await expect(generate).toHaveCSS('outline-style','solid');
 await page.keyboard.press('Enter');await expect(page.getByRole('region',{name:'Generate file content'})).toBeVisible();await generate.press('Enter');await expect(generate).toHaveAttribute('aria-pressed','false');
 await page.keyboard.press('Tab');await expect(tools).toBeFocused();await tools.press('Space');const opened=button('Hide editing tools');await expect(opened).toHaveAttribute('aria-expanded','true');await opened.press('Space');await expect(tools).toHaveAttribute('aria-expanded','false');
});
