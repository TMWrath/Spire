import {randomUUID} from 'node:crypto';
import {test,expect} from './fixtures';

test('compact themed section picker leaves room for entry and adds to the chosen section',async({page,baseURL})=>{
 const headers={origin:baseURL!};
 const setup=await page.request.post('/api/setup',{headers,data:{reliquary:'Parity',username:'reader',password:'disposable-test-password'}});const csrf=(await setup.json()).csrf;
 const content='<!-- spire:presentation list -->\n## First\n\n- [ ] One\n\n## A very long section name\n\n- [ ] Two\n';
 expect((await page.request.post('/api/mutate',{headers:{...headers,'X-CSRF-Token':csrf},data:{id:randomUUID(),op:randomUUID(),base:0,path:'Journal/Shopping.md',content,deleted:false}})).ok()).toBeTruthy();
 await page.setViewportSize({width:390,height:900});await page.goto('/');
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();
 if(!await page.locator('#sidebar-journal').isVisible())await page.getByRole('button',{name:'Journal',exact:true}).first().click();
 await page.locator('#sidebar-journal button[title^="Journal/Shopping"]').click();
 const form=page.locator('.list-add-item'),picker=form.getByRole('button',{name:'Section for new item'}),input=form.getByRole('textbox',{name:'New list item'});
 await expect(picker).toHaveAttribute('aria-haspopup','listbox');
 const widths=await form.evaluate(el=>{const p=el.querySelector('.themed-select')!.getBoundingClientRect(),i=el.querySelector('input')!.getBoundingClientRect();return {picker:p.width,input:i.width};});
 expect(widths.input).toBeGreaterThan(widths.picker);
 await expect(form.locator('.list-add-field')).toContainText('A very long section name');
 await picker.click();const menu=page.getByRole('listbox',{name:'Section for new item'});await expect(menu.getByRole('option')).toHaveCount(2);await expect(menu.getByRole('option',{name:'A very long section name',exact:true})).toHaveCount(1);const menuBox=await menu.boundingBox(),pickerBox=await picker.boundingBox();expect(menuBox!.width).toBeGreaterThan(pickerBox!.width);await page.getByRole('option',{name:'First',exact:true}).click();await input.focus();await expect(form.locator('.list-section-picker-wrap')).toHaveAttribute('data-hidden','true');await input.fill('New item');await expect(form.locator('.list-section-picker-wrap')).toHaveAttribute('data-hidden','true');await input.clear();await input.blur();await expect(form.locator('.list-section-picker-wrap')).toHaveAttribute('data-hidden','false');await expect(picker).toBeVisible();await expect(picker).toHaveText('First');await input.fill('New item');await form.getByRole('button',{name:'Add item'}).click();
 await expect(page.locator('.interactive-list section').filter({has:page.getByRole('heading',{name:'First',exact:true})})).toContainText('New item');
});
