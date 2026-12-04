import {test,expect} from './fixtures';
for(const viewport of [{width:390,height:650},{width:1440,height:700}]) test(`home cover and widgets scroll together at ${viewport.width}`,async({page})=>{
 await page.setViewportSize(viewport);await page.addInitScript(()=>localStorage.setItem('spire-home-cover','Attachments/home/11111111-1111-1111-1111-111111111111.png'));
 await page.goto('/');await page.getByLabel('Username',{exact:true}).fill('writer');await page.getByLabel('Password',{exact:true}).fill('disposable-writing-password');await page.getByRole('button',{name:'Create Reliquary',exact:true}).click();
 const cover=page.locator('.main > .home-cover'),dashboard=page.locator('.home-dashboard'),main=page.locator('.main');await expect(cover).toBeVisible();
 await dashboard.evaluate(e=>{const spacer=document.createElement('div');spacer.style.height='800px';e.appendChild(spacer)});const before=await cover.boundingBox();await dashboard.hover();await page.mouse.wheel(0,300);await expect.poll(()=>main.evaluate(e=>e.scrollTop)).toBeGreaterThan(40);const after=await cover.boundingBox();expect(after!.y).toBeLessThan(before!.y-40);expect(await dashboard.evaluate(e=>e.scrollTop)).toBe(0);
});
