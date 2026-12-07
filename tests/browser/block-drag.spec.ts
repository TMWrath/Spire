import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';

for(const phone of [true,false])test.describe(phone?'phone':'desktop',()=>{
 test.use({viewport:phone?{width:390,height:844}:{width:1440,height:900},hasTouch:phone,isMobile:phone});
 test('Wiki drag commits a parent and its hidden subsection on release',async({page,baseURL})=>{
  const request=page.request,origin=baseURL!;
  const setup=await request.post('/api/setup',{headers:{origin},data:{reliquary:'Image test',username:'reader',password:'disposable-test-password'}});
  expect(setup.ok()).toBeTruthy();
  const image=(alt:string)=>`![${alt}](../Attachments/art.png)`;
  const credit='Photograph: https://example.org/credit';
  const content=`## Inline\n${image('Inline')}\n\n## Gallery\n<!-- spire-wiki:gallery -->\n\n${image('Gallery')}\n${credit}\n\n### Child\nNested content\n\n## Split\n<!-- spire-wiki:text-image -->\n\nSide text\n<!-- spire-image-column -->\n${image('Split')}\n${credit}`;
  const saved=await request.post('/api/mutate',{headers:{origin,'X-CSRF-Token':(await setup.json()).csrf},data:{id:randomUUID(),op:randomUUID(),base:0,path:'Wiki/Image study.md',content,deleted:false}});
  expect(saved.ok()).toBeTruthy();
  await page.route('**/api/attachment?*',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="900" height="300"><rect width="900" height="300" fill="green"/></svg>'}));
  await page.goto('/');
  const toggle=page.getByRole('button',{name:'Toggle folders',exact:true});
  await expect(page.getByRole('tab',{name:'General',exact:true,includeHidden:true}).first()).toBeAttached();if(!await page.locator('.sidebar').isVisible())await toggle.click();const dismiss=page.getByRole('button',{name:'Dismiss announcement'});if(await dismiss.isVisible())await dismiss.click();
  await page.getByRole('tab',{name:'General',exact:true}).click();
  await page.getByRole('group',{name:'Files sections'}).getByRole('button',{name:'Wiki',exact:true}).click();
  await page.getByRole('button',{name:'Image study',exact:true}).click();
  await page.getByRole('tab',{name:'Source',exact:true}).click();
  const stack=page.locator('.wiki-widgets > .list-item-stack'),handles=stack.getByRole('button',{name:/^Drag section/});
  const handle=handles.nth(1),target=handles.nth(2);await target.scrollIntoViewIfNeeded();const a=(await handle.boundingBox())!,b=(await target.locator('xpath=ancestor::section[1]').boundingBox())!;
  const x=a.x+a.width/2,y=a.y+a.height/2,z=b.y+b.height-4;
  const session=await page.context().newCDPSession(page);
  if(phone){await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:z}]});}else{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,z,{steps:8});}
  await expect(handles.nth(1)).toHaveAttribute('aria-label','Drag section Gallery');
  if(phone)await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await page.mouse.up();
  await expect(handles.nth(2)).toHaveAttribute('aria-label','Drag section Gallery');
  await expect.poll(async()=>{const data=await(await request.get('/api/snapshot')).json();return data.notes.find((n:any)=>n.path==='Wiki/Image study.md')?.content;}).toMatch(/## Split[\s\S]*## Gallery[\s\S]*### Child\nNested content/);
  await expect(stack.locator('[aria-label="Gallery"] + section')).toHaveAttribute('aria-label','Child');
 });
});
