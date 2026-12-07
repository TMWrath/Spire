import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';

for(const phone of [true,false])test.describe(phone?'phone':'desktop',()=>{
 test.use({viewport:phone?{width:390,height:844}:{width:1440,height:900},hasTouch:phone,isMobile:phone});
 test('Wiki reader enlarges inline, gallery and split images',async({page,baseURL})=>{
  const request=page.request,origin=baseURL!;
  const setup=await request.post('/api/setup',{headers:{origin},data:{reliquary:'Image test',username:'reader',password:'disposable-test-password'}});
  expect(setup.ok()).toBeTruthy();
  const image=(alt:string)=>`![${alt}](../Attachments/art.png)`;
  const credit='Photograph: https://example.org/credit';
  const content=`## Inline\n${image('Inline')}\n\n## Gallery\n<!-- spire-wiki:gallery -->\n\n${image('Gallery')}\n${credit}\n\n### Child\nNested content\n\n## Split\n<!-- spire-wiki:text-image -->\n\nSide text\n<!-- spire-image-column -->\n${image('Split')}\n${credit}\n\n## Music\n\n### Artist\n<!-- spire-wiki:image-text -->\n\nShort introduction.\n<!-- spire-image-column -->\n${image('Portrait')}\nCaption\n\n### Favorite song\nThe music continues here.\n\n## Next topic\n\n### First encounter\n<!-- spire-wiki:text-image -->\n\nA short note.\n<!-- spire-image-column -->\n${image('Right portrait')}\nCaption\n\n### What came next\nThe story continues here.\n\n## End topic\nNew section.`;
  const saved=await request.post('/api/mutate',{headers:{origin,'X-CSRF-Token':(await setup.json()).csrf},data:{id:randomUUID(),op:randomUUID(),base:0,path:'Wiki/Image study.md',content,deleted:false}});
  expect(saved.ok()).toBeTruthy();
  await page.route('**/api/attachment?*',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="400" height="740"><rect width="400" height="740" fill="green"/></svg>'}));
  await page.goto('/');
  const toggle=page.getByRole('button',{name:'Toggle folders',exact:true});
  await expect(page.getByRole('button',{name:'Profile',exact:true})).toBeVisible();
  if(!await page.locator('.sidebar').isVisible())await toggle.click();
  await page.getByRole('group',{name:'Files sections'}).getByRole('button',{name:'Wiki',exact:true}).click();
  await page.getByRole('button',{name:'Image study',exact:true}).click();
  const dismiss=page.getByRole('button',{name:'Dismiss announcement'});if(await dismiss.isVisible())await dismiss.click();
  if(phone){const closed=page.locator('.wiki-grid details:not([open]) > summary:visible');while(await closed.count())await closed.first().click();}
  const portrait=page.locator('.wiki-grid img[alt="Portrait"]');
  await expect.poll(()=>portrait.evaluate((img:HTMLImageElement)=>img.naturalHeight)).toBeGreaterThan(0);
  const figure=(await portrait.locator('xpath=ancestor::figure').boundingBox())!;
  for(const name of ['Artist','Favorite song']){
   const text=await page.getByRole('heading',{name,exact:true}).evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);const {x,y}=r.getBoundingClientRect();return {x,y};});
   expect(text.x).toBeGreaterThanOrEqual(figure.x+figure.width);
   expect(text.y).toBeLessThan(figure.y+figure.height);
  }
  expect((await page.getByRole('heading',{name:'Next topic'}).boundingBox())!.y).toBeGreaterThanOrEqual(figure.y+figure.height);
  const right=page.locator('.wiki-grid img[alt="Right portrait"]');
  await expect.poll(()=>right.evaluate((img:HTMLImageElement)=>img.naturalHeight)).toBeGreaterThan(0);
  const rightFigure=(await right.locator('xpath=ancestor::figure').boundingBox())!;
  for(const name of ['First encounter','What came next']){
   const rect=await page.getByRole('heading',{name,exact:true}).evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);return r.getBoundingClientRect().toJSON();});
   expect(rect.right).toBeLessThanOrEqual(rightFigure.x);
   expect(rect.top).toBeGreaterThanOrEqual(rightFigure.y-1);
   expect(rect.bottom).toBeLessThan(rightFigure.y+rightFigure.height);
  }
  expect((await page.getByRole('heading',{name:'End topic'}).boundingBox())!.y).toBeGreaterThanOrEqual(rightFigure.y+rightFigure.height);
  const dialog=page.getByRole('dialog',{name:'Wiki image viewer'});
  for(const alt of ['Inline','Gallery','Split']){
   const trigger=page.locator(`.wiki-grid img[alt="${alt}"]`);
   await expect(trigger).toBeVisible();await trigger.scrollIntoViewIfNeeded();
   const y=(await trigger.boundingBox())!.y;
   if(alt==='Inline'){if(phone)await trigger.tap();else await trigger.click();}else await trigger.press(alt==='Gallery'?'Enter':'Space');
   await expect(dialog).toBeVisible();await expect(dialog.getByRole('button',{name:'Close image viewer'})).toBeFocused();
   const large=dialog.getByRole('img',{name:alt,exact:true});await expect(large).toHaveAttribute('src',await trigger.evaluate((img:HTMLImageElement)=>img.src));await expect(large).toHaveCSS('object-fit','contain');
   if(alt!=='Inline'){await expect(dialog).toContainText(credit);await expect(dialog.getByRole('link')).toHaveAttribute('href','https://example.org/credit');}
   if(alt==='Inline')await page.keyboard.press('Escape');else if(alt==='Gallery')await dialog.getByRole('button',{name:'Close image viewer'}).click();else await page.mouse.click(1,1);
   await expect(dialog).toHaveCount(0);await expect(trigger).toBeFocused();expect((await trigger.boundingBox())!.y).toBeCloseTo(y,0);
  }
  await page.getByRole('tab',{name:'Source',exact:true}).click();await expect(page.getByRole('button',{name:/Enlarge image/})).toHaveCount(0);await expect(page.getByRole('button',{name:'Add section'})).toBeVisible();
  for(const name of ['Inline','Gallery','Split'])await expect(page.getByRole('button',{name:`Expand ${name}`,exact:true})).toHaveAttribute('aria-expanded','false');
  const block=page.locator('.wiki-editor-block').filter({has:page.getByRole('button',{name:'Expand Gallery',exact:true})});
  await expect(block.locator(':scope > div[hidden]')).toHaveCount(1);
  const child=page.getByRole('region',{name:'Child',exact:true});await expect(child).toBeHidden();expect((await block.boundingBox())!.height).toBeLessThan(85);
  const label=block.getByRole('button',{name:'Open Gallery'}),input=page.getByRole('textbox',{name:'New name'});
  if(phone){await label.dispatchEvent('pointerdown',{pointerType:'touch',button:0});await expect(input).toBeVisible();await input.press('Escape');await label.tap();}
  else {for(const rename of [()=>label.dblclick(),()=>label.click({button:'right'}),()=>label.press('F2')]){await rename();await expect(input).toBeFocused();await input.press('Escape');}await label.click();}
  const close=page.getByRole('button',{name:'Collapse Gallery',exact:true});await expect(close).toHaveAttribute('aria-expanded','true');
  await expect(child).toBeVisible();await close.click();await expect(child).toBeHidden();await expect(block.locator(':scope > div[hidden]')).toHaveCount(1);
 });
});
