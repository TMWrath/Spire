import {test,expect} from './fixtures';
import {readFileSync} from 'node:fs';

test('cover and hero heights scale responsively without losing crop behavior',async({page})=>{
 const css=['client/file-cover.css','client/home-cover.css','client/list-view.css','client/visual-groups.css'].map(f=>readFileSync(f,'utf8')).join('\n');
 await page.setContent('<div class="file-cover"><img></div><div class="home-cover"><img></div><div class="project-hero"></div><div class="interactive-list"><div style="container-type:inline-size"><ul><li class="spire-list-card"><img class="list-item-hero"></li></ul></div></div>');
 await page.addStyleTag({content:css});
 for(const width of [390,673,1280]){
  await page.setViewportSize({width,height:900});
  await expect(page.locator('.file-cover img')).toHaveCSS('aspect-ratio','5 / 2');
  await expect(page.locator('.file-cover img')).toHaveCSS('object-fit','cover');
  await expect(page.locator('.project-hero')).toHaveCSS('aspect-ratio','5 / 2');
  await expect(page.locator('.home-cover img')).toHaveCSS('object-fit','cover');
  const size=await page.locator('.spire-list-card').evaluate(el=>el.getBoundingClientRect().height);
  expect(size).toBeGreaterThanOrEqual(128);
 }
});
