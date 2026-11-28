import {test,expect} from './fixtures';

for(const touch of [false,true])test.describe(touch?'phone':'desktop',()=>{
 test.use({hasTouch:touch,isMobile:touch,viewport:touch?{width:390,height:844}:{width:1280,height:900}});
 test('sidebar and Recent Files hide scrollbar chrome but accept horizontal input',async({page})=>{
  await page.goto('/');
  await page.getByLabel('Username',{exact:true}).fill('rail-tester');
  await page.getByLabel('Password',{exact:true}).fill('disposable-rail-password');
  await page.getByRole('button',{name:'Create Reliquary',exact:true}).click();
  await expect(page.getByRole('region',{name:'Recent files'})).toBeVisible();
  const {csrf}=await (await page.request.get('/api/me')).json();
  const headers={'X-CSRF-Token':csrf,Origin:new URL(page.url()).origin};
  const ids:string[]=[];
  for(let i=0;i<12;i++){
   const id=crypto.randomUUID();ids.push(id);
   expect((await page.request.post('/api/mutate',{headers,data:{id,op:crypto.randomUUID(),base:0,path:`Rail ${i}.md`,content:'Scroll test',deleted:false}})).ok()).toBe(true);
  }
  expect((await page.request.post('/api/workspace/fields',{headers,data:{expected:{recentFiles:[]},changes:{recentFiles:ids}}})).ok()).toBe(true);
  await page.reload();
  for(const selector of ['.recent-file-carousel','.sidebar .workspace-carousel.sidebar-tabs:visible']){
   if(selector.includes('sidebar')&&!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders',exact:true}).click();
   const rail=page.locator(selector);
   await expect(rail).toBeVisible();
   await expect(rail).toHaveCSS('scrollbar-width','none');
   expect(await rail.evaluate(el=>getComputedStyle(el,'::-webkit-scrollbar').display)).toBe('none');
   await expect.poll(()=>rail.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeGreaterThan(100);
   await rail.scrollIntoViewIfNeeded();const box=(await rail.boundingBox())!;
   const x=box.x+box.width*.6,y=box.y+box.height*.5;
   const offset=()=>rail.evaluate(el=>el.scrollLeft),before=await offset();
   if(touch){
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let dx=12;dx<=96;dx+=12)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-dx,y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
   }else{await page.mouse.move(x,y);await page.mouse.wheel(100,0);}
   await expect.poll(async()=>Math.abs(await offset()-before)).toBeGreaterThan(10);
  }
 });
});
