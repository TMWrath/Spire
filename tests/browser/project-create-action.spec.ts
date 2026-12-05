import {test,expect} from './fixtures';

test('Projects puts Add Project above search instead of in the sidebar footer',async({page})=>{
 await page.setViewportSize({width:390,height:900});
 await page.goto('/');
 await page.getByLabel('Username',{exact:true}).fill('owner');
 await page.getByLabel('Password',{exact:true}).fill('correct horse battery staple');
 const setup=await page.getByRole('button',{name:'Create Reliquary',exact:true}).isVisible();
 await page.getByRole('button',{name:setup?'Create Reliquary':'Sign in',exact:true}).click();
 await expect(page.getByRole('button',{name:'Profile',exact:true})).toBeVisible();await expect(page.locator('main')).toBeVisible();
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders',exact:true}).click();
 await page.getByRole('tab',{name:'Projects',exact:true}).click();
 const sidebar=page.locator('.sidebar');
 const action=sidebar.getByRole('button',{name:'Add Project',exact:true});
 await expect(action).toBeVisible();
 await expect(sidebar.locator('.sidebar-bottom').getByRole('button',{name:'Create',exact:true})).toHaveCount(0);
 const search=sidebar.getByRole('searchbox',{name:'Search projects'});
 for(const width of [390,673,1280]){
  await page.setViewportSize({width,height:900});
  if(!await sidebar.isVisible())await page.getByRole('button',{name:'Toggle folders',exact:true}).click();
  const a=await action.boundingBox(), s=await search.boundingBox();
  expect(a).not.toBeNull();expect(s).not.toBeNull();expect(a!.y+a!.height).toBeLessThanOrEqual(s!.y+1);
 }
 await action.click();
 const projects=page.getByRole('region',{name:'Projects',exact:true});
 await projects.getByLabel('Project name').fill('Action test');
 await projects.getByRole('button',{name:'Create',exact:true}).click();
 await expect(page.getByRole('region',{name:'Project Action test',exact:true})).toBeVisible();
});
