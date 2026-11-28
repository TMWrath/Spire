import {test,expect} from './fixtures';

test('file drawers retain their intended top and do not widen the page', async ({page}) => {
 await page.setViewportSize({width:1500,height:900});
 await page.goto('/');
 await page.getByLabel('Username',{exact:true}).fill('owner');
 await page.getByLabel('Password',{exact:true}).fill('correct horse battery staple');
 await page.getByRole('button',{name:/^(Create Reliquary|Sign in)$/}).click();
 await page.getByRole('button',{name:'Add File',exact:true}).first().click();
 await page.getByRole('textbox',{name:'New name'}).press('Enter');
 await page.getByRole('button',{name:'Untitled',exact:true}).first().click();
 const panels=[page.locator('aside.sidebar'),page.locator('aside.context')];
 for(const width of [1500,390,673]) {
  await page.setViewportSize({width,height:900});
  for(const [i,panel] of panels.entries()) {
   const toggle=page.getByRole('button',{name:i?'Toggle context':'Toggle folders',exact:true});
   if(width<980 && await panel.getAttribute('data-drawer-open')!=='true') await toggle.click();
   await expect(panel).toBeVisible();
   const geometry=await panel.evaluate(el=>({top:el.getBoundingClientRect().top,inset:getComputedStyle(el).top,workspace:el.parentElement!.getBoundingClientRect().top}));
   console.log(width,i,geometry);
   expect(geometry.top).toBeCloseTo(width<980?parseFloat(geometry.inset):geometry.workspace,0);
   if(width<980){await toggle.click();await expect(panel).toBeHidden();await expect(panel).toHaveAttribute('inert','');}
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  }
 }
});
