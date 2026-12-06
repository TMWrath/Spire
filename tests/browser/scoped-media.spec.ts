import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';

test('Account media grants control a session-free Wiki capture',async({page,playwright,baseURL},info)=>{
 const origin=baseURL!, headers={origin};
 const setup=await page.request.post('/api/setup',{headers,data:{reliquary:'Capture',username:'reader',password:randomUUID()}});
 expect(setup.ok()).toBeTruthy();
 const owner={origin,'X-CSRF-Token':(await setup.json()).csrf};
 const id=randomUUID(),path='Attachments/capture.png',query=encodeURIComponent(path);
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jMioAAAAASUVORK5CYII=','base64');
 expect((await page.request.post('/api/attachments?path='+query,{headers:{...owner,'Content-Type':'application/octet-stream'},data:png})).ok()).toBeTruthy();
 expect((await page.request.post('/api/mutate',{headers:owner,data:{id,op:randomUUID(),base:0,path:'Wiki/Capture.md',content:`## Capture\n\n![Fixture](../${path})`,deleted:false}})).ok()).toBeTruthy();
 const made=await page.request.post('/api/account/keys',{headers:owner,data:{name:'Screenshot reader',folder:'Wiki',role:'read'}});
 expect(made.status()).toBe(201);
 const key=await playwright.request.newContext({baseURL,extraHTTPHeaders:{Authorization:'Bearer '+(await made.json()).token}});
 try{
  const media='/api/key/files/media/download?path='+query;
  expect((await key.get(media)).status()).toBe(404);
  await page.goto('/');
  await page.getByRole('button',{name:'Profile',exact:true}).click();
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('tab',{name:'Account',exact:true}).click();
  await page.getByRole('tab',{name:'API keys',exact:true}).click();
  await page.getByText('Approved media · 0',{exact:true}).click();
  const paths=page.getByLabel('Exact attachment paths, one per line');
  const save=page.getByRole('button',{name:'Save media access'});
  await paths.fill(path);await save.click();
  await expect(page.getByText('Approved media · 1',{exact:true})).toBeVisible();
  const note=await key.get('/api/key/files/'+id);expect(note.ok()).toBeTruthy();
  const image=await key.get(media);expect(image.ok()).toBeTruthy();
  const markdown=(await note.json()).content as string;
  expect(markdown).toContain(`![Fixture](../${path})`);
  const capture=await page.context().browser()!.newPage({viewport:{width:1440,height:900}});
  try{
   await capture.route('**/*',route=>route.abort());
   await capture.setContent('<main style="max-width:960px;margin:64px auto"><h1></h1><img width="320" alt="Fixture"></main>');
   await capture.locator('h1').evaluate((el,text)=>el.textContent=text,markdown.split('\n')[0].replace(/^## /,''));
   await capture.locator('img').evaluate((el,src)=>{(el as HTMLImageElement).src=src;},'data:image/png;base64,'+(await image.body()).toString('base64'));
   await expect.poll(()=>capture.locator('img').evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBe(1);
   await capture.screenshot({path:info.outputPath('scoped-wiki-capture.png')});
  }finally{await capture.close();}
  await page.getByText('Approved media · 1',{exact:true}).click();
  await paths.fill('');await save.click();
  await expect(page.getByText('Approved media · 0',{exact:true})).toBeVisible();
  expect((await key.get(media)).status()).toBe(404);
 }finally{await key.dispose();}
});
