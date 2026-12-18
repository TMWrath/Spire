import {randomUUID} from 'node:crypto';
import {expect,type Page} from './fixtures';

export const account={username:'writer',password:'isolated-test-only'};
export async function workspace(page:Page,origin:string){
 const setup=await page.request.post('/api/setup',{headers:{origin},data:{...account,reliquary:'Test'}});
 expect(setup.ok()).toBe(true);
 const {csrf}=await setup.json(),headers={origin,'X-CSRF-Token':csrf};
 const paths=['Journal/Winter.md','Journal/Shopping.md','Wiki/Forest.md'];
 const bodies=['Quiet afternoon','<!-- spire:presentation list -->\n# Shopping\n\n## Groceries\n\n- [ ] Apples\n- [x] Bread\n\n<!-- spire:list-options checklist 0 0 -->\n','## Overview\n\nGreen trees\n\n## Notes\n\nTrail map'];
 const ids=paths.map(()=>randomUUID());
 for(const [i,path] of paths.entries()){
  expect((await page.request.post('/api/mutate',{headers,data:{op:randomUUID(),id:ids[i],base:0,path,content:bodies[i],deleted:false}})).ok()).toBe(true);
 }
 expect((await page.request.post('/api/workspace/fields',{headers,data:{expected:{recentFiles:[]},changes:{recentFiles:ids}}})).ok()).toBe(true);
 return {headers,ids,paths};
}
export const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
export const recent=(page:Page,title:string)=>page.locator('.recent-file-card:not([tabindex="-1"])').filter({hasText:title});
export const source=(page:Page)=>page.getByLabel('Markdown source',{exact:true});
export const rich=(page:Page)=>page.locator('.canvas .ProseMirror').first();
export async function addFile(page:Page,name:string){
 await expect(button(page,'Profile')).toBeVisible();
 if(!await page.locator('.sidebar').isVisible())await button(page,'Toggle folders').click();
 await button(page,'Add File').click();
 await page.getByLabel('New name',{exact:true}).fill(name);await button(page,'Save name').click();
 await page.getByRole('button',{name:`Open Notes/${name}.md`,exact:true}).click();
 await expect(rich(page)).toBeVisible();
 await expect(page.locator('.canvas [role=status]').first()).toHaveText('Synced');
}
export async function openWriting(page:Page){
 await recent(page,'Winter').click();await expect(rich(page)).toBeVisible();
 await expect(page.locator('.canvas [role=status]').first()).toHaveText('Synced');
}
export async function login(page:Page){
 await page.goto('/');await page.getByLabel('Username',{exact:true}).fill(account.username);
 await page.getByLabel('Password',{exact:true}).fill(account.password);await button(page,'Sign in').click();
 await expect(page.locator('.home-dashboard')).toBeVisible();
}
