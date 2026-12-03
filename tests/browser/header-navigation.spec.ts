import {test,expect} from './fixtures';
for(const viewport of [{width:390,height:844},{width:1440,height:900}]) test(`logo home and profile settings at ${viewport.width}`,async({page})=>{
 await page.setViewportSize(viewport);await page.goto('/');await page.getByLabel('Username',{exact:true}).fill('writer');await page.getByLabel('Password',{exact:true}).fill('disposable-writing-password');await page.getByRole('button',{name:'Create Reliquary',exact:true}).click();
 const home=page.getByRole('button',{name:'Home',exact:true});await expect(home).toBeVisible();await expect(home.locator('img[alt="Spire"]')).toBeVisible();await expect(page.locator('header > button[aria-label="Settings"]')).toHaveCount(0);
 const header=await page.locator('.app > header').boundingBox(),logo=await home.boundingBox();expect(Math.abs((logo!.x+logo!.width/2)-(header!.x+header!.width/2))).toBeLessThan(2);
 await page.getByRole('button',{name:'Profile',exact:true}).click();const menu=page.getByRole('dialog',{name:'Profile'});await expect(menu.getByRole('button',{name:'Account settings'})).toBeVisible();await menu.getByRole('button',{name:'Settings',exact:true}).click();await expect(page.getByRole('tablist',{name:'Settings sections'})).toBeVisible();await home.click();await expect(page.getByRole('region',{name:'Recent files'})).toBeVisible();
 await page.getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('dialog',{name:'Profile'}).getByRole('button',{name:'Account settings'}).click();await expect(page.getByRole('tabpanel',{name:'Account'})).toBeVisible();
});
