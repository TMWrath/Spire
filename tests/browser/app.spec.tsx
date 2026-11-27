import {selectDropdown} from './dropdown';
import {test,expect,type Page} from './fixtures';
for(const title of ['Cigar journal','Journal','Checklist'])test(`full template ${title} preserves prose and persists on mobile`,async({page})=>{
 await page.setViewportSize({width:390,height:844});await login(page);await create(page,'Writing/Full template.md','Existing prose');const source=page.getByLabel('Markdown source');await source.press('Control+End');const showTools=page.getByRole('button',{name:'Show editing tools'});if(await showTools.isVisible())await showTools.click();await page.getByRole('button',{name:'Templates',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Templates',exact:true});await expect(dialog.getByRole('tab',{name:'Section templates',exact:true})).toBeVisible();await dialog.getByRole('tab',{name:'Full templates',exact:true}).click();await expect(source).toHaveValue('Existing prose');await dialog.getByRole('button',{name:`Insert ${title.toLowerCase()} template`,exact:true}).click();await expect(dialog).toHaveCount(0);await expect(source).toHaveValue(new RegExp('Existing prose[\\s\\S]*# '+title));if(title==='Checklist')await expect(source).toHaveValue(/- \[ \] First task/);await page.getByRole('button',{name:'Save file',exact:true}).click();await expect(page.locator('footer .network')).toHaveCount(0);const value=await source.inputValue();await page.reload();await expect(page.getByRole('button',{name:'Settings',exact:true})).toBeVisible();if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders',exact:true}).click();await reopenWritingFile(page,'Full template');await page.getByRole('button',{name:'Source',exact:true}).click();await expect(source).toHaveValue(value);
});
test('Details omits the retired mind map while preserving linked files',async({page})=>{
 await login(page);await create(page,'Writing/Slice B.md','Other prose');await create(page,'Writing/Slice C.md','[[Slice A]]');await create(page,'Writing/Unrelated.md','Unrelated prose');await create(page,'Writing/Slice A.md','Current prose [[Slice B]]');if(!await page.locator('.context').isVisible())await page.getByRole('button',{name:'Toggle context',exact:true}).click();const card=page.locator('.note-context-card');await expect(card.getByRole('heading',{name:'Mind map',exact:true})).toHaveCount(0);await expect(card.getByRole('region',{name:'Current file mind map',exact:true})).toHaveCount(0);await expect(card.locator('canvas')).toHaveCount(0);await expect(card.locator('.context-link-list').getByRole('button',{name:'Slice B'})).toBeVisible();await expect(page.getByLabel('Markdown source')).toHaveValue('Current prose [[Slice B]]');
});
const credentials={username:'tester',password:'disposable-test-password',device:'Desktop'};
async function login(page:Page,setup=false){await page.goto('/');await page.getByLabel('Username',{exact:true}).fill(credentials.username);await page.getByLabel('Password',{exact:true}).fill(credentials.password);await expect(page.getByLabel('Device name',{exact:true})).toHaveCount(0);const first=setup||await page.getByRole('button',{name:'Create Reliquary',exact:true}).isVisible();await page.getByRole('button',{name:first?'Create Reliquary':'Sign in',exact:true}).click();await expect(page.getByRole('button',{name:'Settings',exact:true})).toBeVisible();}
test('editor row omits redundant code and attachment controls while Media retains uploads',async({page})=>{
 await login(page);await create(page,'Writing/Toolbar cleanup.md','Original prose');const tools=page.getByRole('button',{name:'Show editing tools'});if(await tools.isVisible())await tools.click();const toolbar=page.getByRole('toolbar',{name:'Editor formatting',exact:true});const heading=toolbar.getByRole('button',{name:'Heading',exact:true});await expect(heading).toHaveText('Headings ▾');await expect(heading.locator('svg')).toHaveCount(1);await expect(toolbar.getByRole('button',{name:'Media',exact:true}).locator('svg')).toHaveCount(1);await expect(toolbar.getByRole('button',{name:'Add tag',exact:true})).toHaveText('Tags');await expect(toolbar.getByRole('button',{name:'Add link',exact:true})).toHaveText('Links');await expect(toolbar.getByRole('button',{name:'Templates',exact:true})).toHaveText('Templates');await expect(toolbar.getByRole('button',{name:'Text style',exact:true}).locator('svg')).toHaveCount(1);await expect(toolbar.getByRole('button',{name:'Highlight',exact:true}).locator('svg')).toHaveCount(1);await expect(toolbar.getByRole('button',{name:'Capitalization',exact:true})).toHaveText('Aa Capitalization ▾');await expect(toolbar.getByRole('button',{name:'Inline code',exact:true})).toHaveCount(0);await expect(toolbar.getByLabel('Upload attachment',{exact:true})).toHaveCount(0);await expect(toolbar.getByRole('button',{name:'Blocks',exact:true})).toBeVisible();await toolbar.getByRole('button',{name:'Media',exact:true}).click();const media=page.getByRole('group',{name:'Media types'});await expect(media.getByLabel('Upload attachment',{exact:true})).toHaveCount(1);await media.getByLabel('Upload attachment',{exact:true}).setInputFiles({name:'toolbar-upload.txt',mimeType:'text/plain',buffer:Buffer.from('Uploaded from Media')});await expect(page.getByLabel('Markdown source')).toHaveValue(/toolbar-upload\.txt/);await page.getByRole('button',{name:'Save file',exact:true}).click();await expect(page.locator('footer .network')).toHaveCount(0);await page.reload();await expect(page.getByRole('button',{name:'Settings',exact:true})).toBeVisible();if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders',exact:true}).click();await reopenWritingFile(page,'Toolbar cleanup');await page.getByRole('button',{name:'Source',exact:true}).click();await expect(page.getByLabel('Markdown source')).toHaveValue(/toolbar-upload\.txt/);
});
test('page sections match rich mode, restore text and round trip editable source',async({page})=>{
 await login(page);await create(page,'Writing/Page layout.md','Body text');await page.getByRole('button',{name:'Editor',exact:true}).click();if(!await page.locator('.context').isVisible())await page.getByRole('button',{name:'Toggle context',exact:true}).click();await page.getByRole('tab',{name:'Page layout',exact:true}).click();await page.getByRole('switch',{name:'Enable header',exact:true}).check();await page.getByRole('switch',{name:'Enable footer',exact:true}).check();await page.getByRole('button',{name:'Header section',exact:true}).click();await page.getByRole('button',{name:'Footer section',exact:true}).click();const header=page.getByRole('textbox',{name:'Header editor',exact:true}),footer=page.getByRole('textbox',{name:'Footer editor',exact:true});await header.fill('My header');await footer.fill('My footer');await footer.press('Control+a');await page.getByRole('button',{name:'Text style',exact:true}).click();await page.getByRole('group',{name:'Text styles'}).getByRole('button',{name:'Bold',exact:true}).click();await expect(footer.locator('strong')).toHaveText('My footer');await expect(page.getByRole('textbox',{name:'Document editor',exact:true})).toContainText('Body text');if(!await page.locator('.context').isVisible())await page.getByRole('button',{name:'Toggle context',exact:true}).click();await page.getByRole('tab',{name:'Page layout',exact:true}).click();await page.getByRole('switch',{name:'Enable header',exact:true}).uncheck();await page.getByRole('switch',{name:'Enable footer',exact:true}).uncheck();await expect(header).toHaveCount(0);await page.getByRole('switch',{name:'Enable header',exact:true}).check();await page.getByRole('switch',{name:'Enable footer',exact:true}).check();await expect(header).toContainText('My header');await expect(footer).toContainText('My footer');await page.getByRole('button',{name:'Source',exact:true}).click();const source=page.getByLabel('Markdown source');let value=await source.inputValue();value=value.replace('<!-- spire:header -->\nMy header','<!-- spire:header -->\n# Changed header');await source.fill(value);await page.getByRole('button',{name:'Editor',exact:true}).click();await page.getByRole('button',{name:'Header section',exact:true}).click();await page.getByRole('button',{name:'Footer section',exact:true}).click();await expect(header.locator('h1')).toHaveText('Changed header');await expect(footer).toContainText('My footer');const body=page.getByRole('textbox',{name:'Document editor',exact:true});await body.click();await page.keyboard.press('Control+End');await page.keyboard.type(' more body');await page.getByRole('button',{name:'Page',exact:true}).click();await page.getByRole('button',{name:'Page break',exact:true}).click();await expect(page.getByRole('group',{name:'Page options'})).toHaveCount(0);await page.getByRole('button',{name:'Source',exact:true}).click();await expect(source).toHaveValue(/break-after: page/);await expect(source).toHaveValue(/more body/);await page.getByRole('button',{name:'Save file',exact:true}).click();await expect(page.locator('footer .network')).toHaveCount(0);await page.reload();await expect(page.getByRole('button',{name:'Settings',exact:true})).toBeVisible();if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders',exact:true}).click();await reopenWritingFile(page,'Page layout');await page.getByRole('button',{name:'Editor',exact:true}).click();await page.getByRole('button',{name:'Header section',exact:true}).click();await page.getByRole('button',{name:'Footer section',exact:true}).click();await expect(header.locator('h1')).toHaveText('Changed header');await expect(footer).toContainText('My footer');await expect(page.locator('.page-body [style*="break-after"]')).toHaveCount(1);await expect(page.locator('.page-section textarea')).toHaveCount(0);
});
test('empty workspace leaves the writing canvas clear',async({page})=>{
 await login(page);
 await expect(page.getByRole('heading',{name:'Shape your Reliquary.'})).toHaveCount(0);
 await expect(page.getByText('Create your first folder and decide what belongs inside.')).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Create your first folder'})).toHaveCount(0);
 await expect(page.getByRole('region',{name:'Reliquary mind map'})).toBeVisible();
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();
 await page.getByRole('button',{name:'Create',exact:true}).click();
 await page.getByRole('dialog',{name:'Create from file'}).getByRole('button',{name:/New folder/}).click();
 await expect(page.getByLabel('New folder path')).toBeVisible();
 await page.getByLabel('New folder path').fill('My Direction');
 await page.getByRole('button',{name:'Create folder',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Shape your Reliquary.'})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Create your first folder'})).toHaveCount(0);
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();
 await page.getByRole('button',{name:'Create',exact:true}).click();
 await page.getByRole('dialog',{name:'Create from file'}).getByRole('button',{name:/New file/}).click();
 const destination=page.getByLabel('Save in folder');
 await destination.click();
 await expect(page.getByRole('listbox',{name:'Save in folder'}).getByRole('option',{name:'Notes',exact:true})).toHaveCount(0);
 await expect(page.getByRole('listbox',{name:'Save in folder'}).locator('[data-value=""]')).toHaveText('Choose a folder…');
 await expect(page.getByRole('listbox',{name:'Save in folder'}).locator('[data-value=""]')).toHaveAttribute('disabled','');
});
test('context-panel toggle is only available while a file is open',async({page})=>{await login(page);await expect(page.getByRole('button',{name:'Toggle context',exact:true})).toHaveCount(0);await create(page,'Context visibility.md','# Open file');await expect(page.getByRole('button',{name:'Toggle context',exact:true})).toBeVisible();if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();await page.getByRole('button',{name:'Create',exact:true}).click();await page.getByRole('dialog',{name:'Create from file'}).getByRole('button',{name:/New folder/}).click();await expect(page.getByRole('button',{name:'Toggle context',exact:true})).toBeVisible();});
test('clicking outside an open folder sidebar closes it',async({page})=>{await login(page);await create(page,'Writing/Outside.md','# Outside');if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();await expect(page.locator('.sidebar')).toBeVisible();await page.locator('.main').click({position:{x:20,y:20}});await expect(page.locator('.sidebar')).toBeHidden();});
test('files drag between folders with animated pickup and drop feedback',async({page})=>{await login(page);await create(page,'Writing/Move me.md','# Moving');if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();await page.getByRole('button',{name:'Create',exact:true}).click();await page.getByRole('dialog',{name:'Create from file'}).getByRole('button',{name:/New folder/}).click();await page.getByLabel('New folder path').fill('Archive');await page.getByRole('button',{name:'Create folder',exact:true}).click();if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();await page.locator('[data-folder="Writing"] > summary').click();const row=page.locator('nav').getByRole('button',{name:'Move me',exact:true});const source=row.locator('.item-drag-handle');const target=page.locator('[data-folder="Archive"] summary');await expect(target).toBeVisible();await source.hover();const a=(await source.boundingBox())!,b=(await target.boundingBox())!;await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.waitForTimeout(600);await page.mouse.move(a.x+a.width/2+12,a.y+a.height/2,{steps:3});await expect(page.locator('.drag-ghost')).toBeVisible();await expect(row).toHaveClass(/drag-source/);await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:8});await expect(page.locator('[data-folder="Archive"]')).toHaveClass(/drop-target/);await expect(target).toHaveCSS('transform',/matrix/);await page.mouse.up();await expect(page.locator('.drag-ghost')).toHaveCount(0);await expect(page.getByLabel('File path')).toHaveValue('Archive/Move me.md');});
test('folders drag safely into other folders and preserve the selected file path',async({page})=>{await login(page);await create(page,'Folder to move/Inside.md','# Inside');if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();await page.getByRole('button',{name:'Create',exact:true}).click();await page.getByRole('dialog',{name:'Create from file'}).getByRole('button',{name:/New folder/}).click();await page.getByLabel('New folder path').fill('Folder destination');await page.getByRole('button',{name:'Create folder',exact:true}).click();if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();const source=page.locator('[data-folder="Folder to move"] > summary .item-drag-handle'),target=page.locator('[data-folder="Folder destination"] > summary');await source.hover();const a=(await source.boundingBox())!,b=(await target.boundingBox())!;await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.waitForTimeout(600);await page.mouse.move(a.x+a.width/2+16,a.y+a.height/2,{steps:3});await expect(page.locator('.drag-ghost')).toBeVisible();await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:8});await expect(page.locator('[data-folder="Folder destination"]')).toHaveClass(/drop-target/);await page.mouse.up();await expect(page.getByLabel('File path')).toHaveValue('Folder destination/Folder to move/Inside.md');});
test('media chooser previews supported formats and inserts syntax at captured caret',async({page})=>{await login(page);await create(page,'Media.md','Before after');const source=page.getByLabel('Markdown source');await source.evaluate((el:HTMLTextAreaElement)=>{el.focus();el.setSelectionRange(7,7);});await page.locator('.media-trigger').click();const choices=page.getByRole('group',{name:'Media types'});await expect(choices.getByRole('button',{name:'Image',exact:true})).toContainText('Markdown');await expect(choices.getByRole('button',{name:'Audio',exact:true})).toContainText('HTML5');await expect(choices.getByRole('button',{name:'Video',exact:true})).toContainText('<video controls src="../Attachments/video.mp4"></video>');await expect(choices.getByRole('button',{name:'PDF link',exact:true})).toContainText('<a href="../Attachments/document.pdf">Open PDF</a>');await choices.getByRole('button',{name:'Audio',exact:true}).click();await expect(source).toHaveValue('Before <audio controls src="../Attachments/audio.mp3"></audio>after');});
test('empty folder deletion skips file handling while populated folders use file wording',async({page})=>{
 await login(page);await create(page,'Writing/Styled.md','# Styled heading');
 await page.getByRole('button',{name:'Toggle context',exact:true}).click();
 await page.getByRole('tab',{name:'CSS'}).click();
 await expect(page.getByText('Writing/Styled.css',{exact:true})).toBeVisible();
 await showSplit(page);await page.getByRole('button',{name:'Toggle context',exact:true}).click();await page.getByRole('tab',{name:'CSS'}).click();await page.getByRole('button',{name:'Create stylesheet'}).click();
 const css=page.getByLabel('File CSS');await css.fill('h1 { color: rgb(255, 0, 0); }');
 await expect(page.locator('.preview h1')).toHaveCSS('color','rgb(255, 0, 0)');
 await page.getByRole('button',{name:'Save CSS'}).click();await savedOnServer(page);
 if(!await page.locator('.context').isVisible())await page.getByRole('button',{name:'Toggle context',exact:true}).click();await page.getByRole('tab',{name:'CSS'}).click();
 await page.getByRole('button',{name:'Edit CSS file'}).click();await css.fill('@import "https://example.com/x.css"');
 await page.getByRole('button',{name:'Save CSS'}).click();await expect(page.getByRole('alert')).toContainText('not allowed');
});
test('Reliquary location can be moved from settings without losing a note',async({page})=>{await login(page);await create(page,'Writing/Keep.md','# Keep');await savedOnServer(page);await page.getByRole('button',{name:'Settings',exact:true}).click();await expect(page.getByRole('tablist',{name:'Settings sections'})).toBeVisible();await expect(page.getByRole('tabpanel',{name:'Storage'})).toBeVisible();await page.getByRole('tab',{name:'Devices'}).click();await expect(page.getByRole('tabpanel',{name:'Devices'})).toBeVisible();await page.getByRole('tab',{name:'Privacy'}).click();await expect(page.getByRole('tabpanel',{name:'Privacy'})).toContainText('stay saved to your account and will be available when you sign back in');await page.getByRole('tab',{name:'Storage'}).click();await expect(page.getByText('reliquaries/My Reliquary',{exact:false})).toBeVisible();await page.getByLabel('New Reliquary directory name').fill('Second Reliquary');page.once('dialog',dialog=>void dialog.accept());await page.getByRole('button',{name:'Move Reliquary'}).click();await expect(page.getByText('reliquaries/Second Reliquary',{exact:false})).toBeVisible();await page.reload();await page.getByRole('button',{name:'Settings',exact:true}).click();await expect(page.getByText('reliquaries/Second Reliquary',{exact:false})).toBeVisible();await page.getByRole('button',{name:'Back to writing'}).click();await openNote(page,'Keep');const sourceButton=page.getByRole('button',{name:'Source',exact:true});if(await sourceButton.getAttribute('aria-pressed')!=='true')await sourceButton.click();await expect(sourceButton).toHaveAttribute('aria-pressed','true');await expect(page.getByLabel('Markdown source')).toHaveValue('# Keep');});
async function reopenWritingFile(page:Page,title:string){
 const folder=page.locator('summary[data-drag-folder=Writing]');
 await expect(folder).toBeVisible();
 if(!await folder.evaluate(el=>el.parentElement?.hasAttribute('open')))await folder.click();
 await page.locator('.tree-file-row').and(page.getByRole('button',{name:title,exact:true})).press('Enter');
}
async function create(page:Page,path:string,content:string){
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();
 const title=path.split('/').at(-1)!.replace(/\.md$/,'');
 const folder=path.includes('/')?path.slice(0,path.lastIndexOf('/')):'General';
 for(const [index] of folder.split('/').entries()){
  const ancestor=folder.split('/').slice(0,index+1).join('/');
  const row=page.locator(`summary[data-drag-folder=${JSON.stringify(ancestor)}]`);
  if(!await row.count()){
   await page.getByRole('button',{name:'Add Folder',exact:true}).click();
   await page.getByLabel('New folder path').fill(ancestor);
   await page.getByRole('button',{name:'Create folder',exact:true}).click();
  }
  await expect(row).toBeVisible();
  if(!await row.evaluate(el=>el.parentElement?.hasAttribute('open')&&el.classList.contains('selected-folder')))await row.click();
 }
 await page.getByRole('button',{name:'Add File',exact:true}).click();
 const rename=page.getByRole('textbox',{name:'New name',exact:true});
 await rename.fill(title);
 await rename.press('Enter');
 await expect(page.getByRole('button',{name:`Rename ${folder}/${title}.md`,exact:true})).toBeVisible();
 await page.locator('.tree-file-row').filter({has:page.getByRole('button',{name:`Rename ${folder}/${title}.md`,exact:true})}).press('Enter');
 await expect(page.getByLabel('File path',{exact:true})).toHaveValue(`${folder}/${title}.md`);
 await page.getByRole('button',{name:'Source',exact:true}).click();
 await page.getByLabel('Markdown source').fill(content);
 await page.getByRole('button',{name:'Save file',exact:true}).click();
 await expect(page.locator('footer')).not.toContainText('Saving locally');
}
async function openNote(page:Page,name:string,exact=true){const source=page.getByRole('button',{name:'Source',exact:true});const recent=page.getByRole('region',{name:'Recent files'}).getByRole('button').filter({hasText:name}).first();if(await recent.count()&&await recent.isVisible()){await recent.click();if(await source.getAttribute('aria-pressed')!=='true')await source.click();return;}const toggle=page.getByRole('button',{name:'Toggle folders'});const note=page.locator('nav .note-link').and(page.getByRole('button',{name,exact}));for(let pass=0;pass<32&&!await note.isVisible();pass++){const visibleClosed=page.locator('nav details:not([open]) > summary:visible').first();if(await visibleClosed.count()){await visibleClosed.click();continue;}await toggle.click();}await note.click();if(await source.getAttribute('aria-pressed')!=='true')await source.click();}
async function showSplit(page:Page){if(await page.locator('.context').isVisible())await page.getByRole('button',{name:'Toggle context',exact:true}).click();await page.getByRole('button',{name:'Split',exact:true}).click();}

async function selectCellText(cell:import('@playwright/test').Locator,start=0,end?:number){await cell.evaluate((node,{start,end})=>{const range=document.createRange();const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);const text=walker.nextNode()!;range.setStart(text,start);range.setEnd(text,end??text.textContent!.length);const selection=window.getSelection()!;selection.removeAllRanges();selection.addRange(range);node.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));},{start,end});}
test('table editor shares formatting toolbar and applies formatting only to active cell',async({page})=>{
 await login(page);await create(page,'Writing/Cell toolbar.md','Keep this note');
 await page.getByRole('button',{name:'Table',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Create Markdown table'});
 await expect(dialog.getByRole('toolbar',{name:'Editor formatting'})).toBeVisible();
 const cell=dialog.getByLabel('Row 1, column 1',{exact:true});await expect(cell).toHaveAttribute('contenteditable','true');await cell.fill('hello');
 await selectCellText(cell);
 await dialog.getByRole('button',{name:'Bold',exact:true}).click();await expect(cell).toHaveText('hello');await expect(cell.locator('strong')).toHaveText('hello');
 await dialog.getByRole('button',{name:'Heading',exact:true}).click();await expect(dialog.getByRole('button',{name:'Heading 2',exact:true})).toBeVisible();
 await dialog.getByRole('button',{name:'Heading 2',exact:true}).click();await expect(cell).toHaveText('hello');await expect(cell.locator('h2 strong')).toHaveText('hello');
 const other=dialog.getByLabel('Row 1, column 2',{exact:true});await other.fill('second');
 await selectCellText(other);await dialog.getByRole('button',{name:'Italic',exact:true}).click();await expect(other).toHaveText('second');await expect(other.locator('em')).toHaveText('second');
 await expect(cell).toHaveText('hello');await expect(cell.locator('h2 strong')).toHaveText('hello');
 await dialog.getByRole('button',{name:'List',exact:true}).click();await expect(dialog.getByRole('button',{name:'Lowercase letters',exact:true})).toBeVisible();await dialog.getByRole('button',{name:'Lowercase letters',exact:true}).click();await expect(other).toHaveText('second');await expect(other.locator('ol')).toHaveCSS('list-style-type','lower-alpha');
 await dialog.getByRole('button',{name:'Alignment',exact:true}).click();await dialog.getByRole('button',{name:'Align center',exact:true}).click();await expect(other).toHaveText('second');await expect(other.locator('ol')).toHaveCSS('list-style-type','lower-alpha');
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await expect(page.getByLabel('Markdown source')).toHaveValue('Keep this note');
 await page.getByRole('button',{name:'Table',exact:true}).click();const fresh=page.getByRole('dialog',{name:'Create Markdown table'});await fresh.getByLabel('Header 1',{exact:true}).fill('Title');await selectCellText(fresh.getByLabel('Header 1',{exact:true}));await fresh.getByRole('button',{name:'Bold',exact:true}).click();await fresh.getByRole('button',{name:'Insert table',exact:true}).click();await expect(page.getByLabel('Markdown source')).toHaveValue(/\*\*Title\*\*/);
});

test('mobile table formatting bar scrolls without widening the dialog',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();await login(page);await create(page,'Writing/Mobile table toolbar.md','');await page.getByRole('button',{name:'Table',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Create Markdown table'});const toolbar=dialog.getByRole('toolbar',{name:'Editor formatting'});await expect(toolbar).toBeVisible();expect(await toolbar.evaluate(node=>node.scrollWidth>node.clientWidth)).toBe(true);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await dialog.getByLabel('Header 1',{exact:true}).fill('Phone');await selectCellText(dialog.getByLabel('Header 1',{exact:true}));await dialog.getByRole('button',{name:'Bold',exact:true}).click();await expect(dialog.getByLabel('Header 1',{exact:true})).toHaveText('Phone');await expect(dialog.getByLabel('Header 1',{exact:true}).locator('strong')).toHaveText('Phone');await context.close();
});

test('table alignment writes Markdown delimiters and survives reopening',async({page})=>{
 await login(page);await create(page,'Writing/Alignment.md','Before');await page.getByRole('button',{name:'Table',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Create Markdown table'});
 await dialog.getByLabel('Row 1, column 2',{exact:true}).fill('Keep me');await dialog.getByRole('button',{name:'Alignment',exact:true}).click();await dialog.getByRole('button',{name:'Align center',exact:true}).click();await expect(dialog.getByLabel('Row 1, column 2',{exact:true})).toHaveText('Keep me');await dialog.getByRole('button',{name:'Insert table',exact:true}).click();const source=page.getByLabel('Markdown source');await expect(source).toHaveValue(/\| --- \| :---: \| --- \|/);await expect(source).not.toHaveValue(/<div align=/);
 await page.getByRole('button',{name:'Table',exact:true}).click();const edit=page.getByRole('dialog',{name:'Edit Markdown table'});await edit.getByRole('button',{name:'Update table',exact:true}).click();await expect(source).toHaveValue(/\| --- \| :---: \| --- \|/);
});
test('rich table cells save partial formatting, reopen visually, toggle off and undo without touching other cells',async({page})=>{
 await login(page);await create(page,'Writing/Rich cells.md','Before');await page.getByRole('button',{name:'Table',exact:true}).click();
 let dialog=page.getByRole('dialog',{name:'Create Markdown table'});let cell=dialog.getByLabel('Row 1, column 1',{exact:true});
 await cell.fill('one two three');await selectCellText(cell,4,7);await dialog.getByRole('button',{name:'Bold',exact:true}).click();
 await expect(cell).toHaveText('one two three');await expect(cell.locator('strong')).toHaveText('two');
 await dialog.getByLabel('Row 1, column 2',{exact:true}).fill('literal *stars* | pipes');await dialog.getByRole('button',{name:'Insert table',exact:true}).click();
 const source=page.getByLabel('Markdown source');await expect(source).toHaveValue(/one \*\*two\*\* three/);
 await showSplit(page);await expect(page.locator('.preview td strong')).toHaveText('two');await expect(page.locator('.preview td').nth(1)).toHaveText('literal *stars* | pipes');await expect(page.locator('.preview td').nth(1).locator('em')).toHaveCount(0);
 await page.getByRole('button',{name:'Source',exact:true}).click();await source.evaluate((node:HTMLTextAreaElement)=>{node.focus();node.setSelectionRange(node.value.indexOf('one'),node.value.indexOf('one'));});
 await page.getByRole('button',{name:'Table',exact:true}).click();dialog=page.getByRole('dialog',{name:'Edit Markdown table'});cell=dialog.getByLabel('Row 1, column 1',{exact:true});
 await expect(cell).toHaveText('one two three');await expect(cell.locator('strong')).toHaveText('two');await expect(dialog.getByLabel('Row 1, column 2',{exact:true})).toHaveText('literal *stars* | pipes');
 await cell.click();await cell.press('ControlOrMeta+a');await dialog.getByRole('button',{name:'Italic',exact:true}).click();await expect(cell.locator('em')).toHaveText(['one ','two',' three']);await cell.press('ControlOrMeta+z');await expect(cell.locator('em')).toHaveCount(0);await expect(cell.locator('strong')).toHaveText('two');
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await expect(source).toHaveValue(/one \*\*two\*\* three/);
});

test('underline and italic work in both editor rows and table underline reopens visually',async({page})=>{
 await login(page);await create(page,'Writing/Underline.md','main words');const source=page.getByLabel('Markdown source');
 await source.evaluate((el:HTMLTextAreaElement)=>{el.focus();el.setSelectionRange(0,4);});await page.getByRole('button',{name:'Text style',exact:true}).click();await page.getByRole('group',{name:'Text styles'}).getByRole('button',{name:'Underline',exact:true}).click();await expect(source).toHaveValue('<u>main</u> words');
 await source.evaluate((el:HTMLTextAreaElement)=>{el.focus();el.setSelectionRange(el.value.indexOf('words'),el.value.length);});await page.getByRole('button',{name:'Text style',exact:true}).click();await page.getByRole('group',{name:'Text styles'}).getByRole('button',{name:'Italic',exact:true}).click();await expect(source).toHaveValue('<u>main</u> *words*');
 await showSplit(page);await expect(page.locator('.preview u')).toHaveText('main');await expect(page.locator('.preview em')).toHaveText('words');await page.getByRole('button',{name:'Source',exact:true}).click();
 await source.evaluate((el:HTMLTextAreaElement)=>{el.focus();el.setSelectionRange(el.value.length,el.value.length);});await page.getByRole('button',{name:'Table',exact:true}).click();let dialog=page.getByRole('dialog',{name:'Create Markdown table'});let cell=dialog.getByLabel('Row 1, column 1',{exact:true});
 await cell.fill('cell words');await selectCellText(cell,0,4);await dialog.getByRole('button',{name:'Underline',exact:true}).click();await expect(cell.locator('u')).toHaveText('cell');await dialog.getByRole('button',{name:'Italic',exact:true}).click();await expect(cell.locator('em')).toHaveText('cell');await dialog.getByRole('button',{name:'Insert table',exact:true}).click();await expect(source).toHaveValue(/<u>\*cell\*<\/u>|\*<u>cell<\/u>\*/);await expect(source).not.toHaveValue(/\+\+cell\+\+/);
 await source.evaluate((el:HTMLTextAreaElement)=>{el.focus();const offset=el.value.indexOf('cell');el.setSelectionRange(offset,offset);});await page.getByRole('button',{name:'Table',exact:true}).click();dialog=page.getByRole('dialog',{name:'Edit Markdown table'});cell=dialog.getByLabel('Row 1, column 1',{exact:true});await expect(cell).toHaveText('cell words');await expect(cell.locator('u')).toHaveText('cell');await expect(cell.locator('em')).toHaveText('cell');await selectCellText(cell,0,4);await dialog.getByRole('button',{name:'Underline',exact:true}).click();await expect(cell.locator('u')).toHaveCount(0);await expect(cell.locator('em')).toHaveText('cell');await dialog.getByRole('button',{name:'Update table',exact:true}).click();await expect(source).toHaveValue(/\*cell\* words/);
});

test('capitalization previews transform selection or cursor word and preserve rich marks',async({page})=>{
 await login(page);await create(page,'Writing/Caps.md','before hello WORLD after');const source=page.getByLabel('Markdown source');
 await source.evaluate((el:HTMLTextAreaElement)=>{el.focus();el.setSelectionRange(7,18);});await page.getByRole('button',{name:'Capitalization',exact:true}).click();const menu=page.getByRole('group',{name:'Capitalization styles'});await expect(menu).toHaveClass(/heading-options/);await expect(menu.getByRole('button',{name:'Title Case',exact:true})).toContainText('Hello World');await menu.getByRole('button',{name:'Title Case',exact:true}).click();await expect(source).toHaveValue('before Hello World after');
 await source.evaluate((el:HTMLTextAreaElement)=>{el.focus();el.setSelectionRange(9,9);});await page.getByRole('button',{name:'Capitalization',exact:true}).click();await menu.getByRole('button',{name:'UPPERCASE',exact:true}).click();await expect(source).toHaveValue('before HELLO World after');
 await page.getByRole('button',{name:'Capitalization',exact:true}).click();await page.getByRole('button',{name:'Heading',exact:true}).click();await expect(menu).toHaveCount(0);await page.getByRole('group',{name:'Heading styles'}).getByRole('button',{name:'Cancel'}).click();
 await source.evaluate((el:HTMLTextAreaElement)=>{el.focus();el.setSelectionRange(el.value.length,el.value.length);});await page.getByRole('button',{name:'Table',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Create Markdown table'});const cell=dialog.getByLabel('Row 1, column 1',{exact:true});await cell.fill('hello WORLD');await selectCellText(cell,0,5);await dialog.getByRole('button',{name:'Bold',exact:true}).click();await dialog.getByRole('button',{name:'Underline',exact:true}).click();
 await cell.evaluate((el:HTMLElement)=>{el.focus();const r=document.createRange();r.selectNodeContents(el);const s=window.getSelection()!;s.removeAllRanges();s.addRange(r);el.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));});await dialog.getByRole('button',{name:'Capitalization',exact:true}).click();await dialog.getByRole('group',{name:'Capitalization styles'}).getByRole('button',{name:'Title Case',exact:true}).click();await expect(cell).toHaveText('Hello World');await expect(cell.locator('strong')).toHaveText('Hello');await expect(cell.locator('u')).toHaveText('Hello');await expect(dialog.getByLabel('Header 1',{exact:true})).toHaveText('');
 await selectCellText(cell,2,2);await dialog.getByRole('button',{name:'Capitalization',exact:true}).click();await expect(dialog.getByRole('group',{name:'Capitalization styles'}).getByRole('button',{name:'UPPERCASE',exact:true})).toContainText('HELLO');await dialog.getByRole('group',{name:'Capitalization styles'}).getByRole('button',{name:'UPPERCASE',exact:true}).click();await expect(cell).toHaveText('HELLO World');await expect(cell.locator('strong')).toHaveText('HELLO');await cell.press('Control+z');await expect(cell).toHaveText('Hello World');
 await dialog.getByRole('button',{name:'Insert table',exact:true}).click();await expect(source).toHaveValue(/Hello.*World/);
 await source.evaluate((el:HTMLTextAreaElement)=>{el.focus();const at=el.value.indexOf('Hello',el.value.indexOf('|'));el.setSelectionRange(at,at);});await page.getByRole('button',{name:'Table',exact:true}).click();const reopened=page.getByRole('dialog',{name:'Edit Markdown table'});await expect(reopened.getByLabel('Row 1, column 1',{exact:true}).locator('strong')).toHaveText('Hello');await reopened.getByRole('button',{name:'Cancel',exact:true}).click();
});

async function savedOnServer(page:Page){await expect(page.locator('footer .network')).toHaveCount(0);}
test('mobile create menu offers file and persistent empty folder',async({browser})=>{const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();await login(page);await page.getByRole('button',{name:'Toggle folders'}).click();await page.getByRole('button',{name:'Create',exact:true}).click();await expect(page.getByRole('dialog',{name:'Create from file'}).getByRole('button',{name:/New file/})).toBeVisible();await page.getByRole('dialog',{name:'Create from file'}).getByRole('button',{name:/New folder/}).click();await expect(page.getByLabel('New note path')).toHaveCount(0);await expect(page.getByRole('dialog',{name:'Create folder'})).toBeVisible();await expect(page.getByRole('button',{name:'Close create folder'})).toBeVisible();await expect(page.locator('.template-backdrop .file-dialog')).toBeVisible();await page.getByLabel('New folder path').fill(' Writing ');await page.getByRole('button',{name:'Create folder',exact:true}).tap();await expect(page.getByRole('dialog',{name:'Create folder'})).toHaveCount(0);if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();await expect(page.locator('nav').getByText('Writing')).toBeVisible();await page.reload();await page.getByRole('button',{name:'Toggle folders'}).click();await expect(page.locator('nav').getByText('Writing')).toBeVisible();await page.getByRole('button',{name:'Create',exact:true}).click();await page.getByRole('dialog',{name:'Create from file'}).getByRole('button',{name:/New file/}).click();await expect(page.getByRole('dialog',{name:'Create file'})).toBeVisible();await selectDropdown(page.getByLabel('Save in folder'),'Writing');await page.getByLabel('File name').fill('First');await page.getByRole('button',{name:'Create file',exact:true}).tap();await expect(page.getByLabel('File path',{exact:true})).toHaveValue('Writing/First.md');await context.close();});
test('folder creation uses the refreshed session token after the browser cookie changes',async({browser})=>{const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();await login(page);const relogin=await page.evaluate(async credentials=>{const response=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...credentials,device:'Replacement mobile session'})});return response.status;},credentials);expect(relogin).toBe(200);await page.getByRole('button',{name:'Toggle folders'}).click();await page.getByRole('button',{name:'Create',exact:true}).click();await page.getByRole('dialog',{name:'Create from file'}).getByRole('button',{name:/New folder/}).click();const path=`Session refresh ${Date.now()}`;await page.getByLabel('New folder path').fill(path);await page.getByRole('button',{name:'Create folder',exact:true}).tap();await expect(page.getByRole('dialog',{name:'Create folder'})).toHaveCount(0);if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();await expect(page.locator('nav').getByText(path,{exact:true})).toBeVisible();await context.close();});

test('trash opens as its own mobile page instead of rendering inside the sidebar',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();await login(page);
 await page.getByRole('button',{name:'Toggle folders'}).click();
 await page.getByRole('button',{name:'Trash',exact:true}).click();
 await expect(page.locator('.sidebar')).toBeHidden();
 await expect(page.locator('main').getByRole('heading',{name:'Trash',exact:true})).toBeVisible();
 await expect(page.locator('main').getByRole('region',{name:'Deleted files'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await context.close();
});

test('production mobile: responsive folders, source/preview, delete and restore',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();await login(page);await expect(page.locator('.sidebar')).toBeHidden();await page.getByRole('button',{name:'Toggle folders'}).click();await create(page,'Mobile.md','# Mobile writing\nA clear, quiet canvas.');await savedOnServer(page);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await showSplit(page);await expect(page.locator('.preview h1')).toHaveText('Mobile writing');await page.screenshot({path:'artifacts/spire-mobile.png',fullPage:true});page.on('dialog',d=>d.accept());await page.getByRole('button',{name:'Delete file',exact:true}).click();await expect(page.getByText('This file is in trash. Restore it to edit.')).toBeVisible();await page.getByRole('button',{name:'Restore file',exact:true}).click();await expect(page.getByText('This file is in trash. Restore it to edit.')).toHaveCount(0);await context.close();
});
test('settings hides workspace header actions and panels until returning to writing',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();await login(page);await page.getByRole('button',{name:'Toggle folders'}).click();await page.getByRole('button',{name:'Settings',exact:true}).click();for(const name of ['Toggle folders','Toggle context','Sync now','Calendar','Settings'])await expect(page.getByRole('button',{name,exact:true})).toHaveCount(0);await expect(page.locator('.sidebar,.context')).toHaveCount(0);await expect(page.getByRole('button',{name:'Back to writing'})).toBeVisible();await page.getByRole('button',{name:'Back to writing'}).click();await expect(page.getByRole('button',{name:'Toggle folders'})).toBeVisible();await context.close();
});
test('calendar date shows its files and creates a new dated file only on request',async({page})=>{
 await login(page);
 const calendarButton=page.getByRole('button',{name:'Calendar',exact:true});
 await expect(calendarButton).toBeVisible();
 const settingsButton=page.getByRole('button',{name:'Settings',exact:true});
 const calendarBox=await calendarButton.boundingBox(),settingsBox=await settingsButton.boundingBox();
 expect(calendarBox!.x).toBeLessThan(settingsBox!.x);
 await calendarButton.click();
 await expect(page.getByRole('heading',{name:'Calendar',exact:true})).toBeVisible();
 const today=new Date();const iso=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
 const day=page.getByRole('gridcell',{name:new RegExp(`^${iso}`)});
 await expect(day).toBeVisible();
 await day.click();
 const browser=page.getByRole('dialog',{name:`Files for ${iso}`});
 await expect(browser).toBeVisible();
 await expect(browser).toContainText('No files for this day yet.');
 await expect(page.getByLabel('File path',{exact:true})).toHaveCount(0);
 await browser.getByRole('button',{name:'Create file',exact:true}).click();
 const createDialog=page.getByRole('dialog',{name:`Create file for ${iso}`});
 await createDialog.getByLabel('File name',{exact:true}).fill('Morning thoughts');
 await createDialog.getByRole('button',{name:'Create file',exact:true}).click();
 await expect(page.getByLabel('File path',{exact:true})).toHaveValue(`Daily Notes/${iso} - Morning thoughts.md`);
 await expect(page.getByRole('textbox',{name:'Document editor',exact:true})).toContainText('Morning thoughts');
 await page.getByRole('button',{name:'Calendar',exact:true}).click();

 await expect(page.getByRole('gridcell',{name:new RegExp(`^${iso}.*1 file`)})).toBeVisible();
 await page.getByRole('gridcell',{name:new RegExp(`^${iso}.*1 file`)}).click();
 const populated=page.getByRole('dialog',{name:`Files for ${iso}`});
 await expect(populated.getByRole('button',{name:'Morning thoughts',exact:true})).toBeVisible();
 await populated.getByRole('button',{name:'Morning thoughts',exact:true}).click();
 await expect(page.getByLabel('File path',{exact:true})).toHaveValue(`Daily Notes/${iso} - Morning thoughts.md`);
});

test('Markdown toolbar asks for current or manual date and time at the selection',async({page})=>{
 await login(page);await create(page,'Writing/Date and time.md','Date replace | Time replace');
 const source=page.getByLabel('Markdown source');
 const currentDate=await page.evaluate(()=>{const now=new Date();return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;});
 const toolbar=page.getByRole('toolbar',{name:'Editor formatting'});
 await source.evaluate((el:HTMLTextAreaElement)=>{el.focus();el.setSelectionRange(5,12);});
 await toolbar.getByRole('button',{name:'Date & time',exact:true}).click();await page.getByRole('button',{name:'YYYY-MM-DD',exact:true}).click();
 let chooser=page.getByRole('dialog',{name:'Insert date'});await expect(chooser).toBeVisible();await expect(chooser.getByRole('button',{name:'Current',exact:true})).toBeVisible();await expect(chooser.getByRole('button',{name:'Manual',exact:true})).toBeVisible();await chooser.getByRole('button',{name:'Current',exact:true}).click();
 await expect(source).toHaveValue(`Date ${currentDate} | Time replace`);
 await source.evaluate((el:HTMLTextAreaElement,date)=>{const start=el.value.indexOf(date);el.focus();el.setSelectionRange(start,start+date.length);},currentDate);
 await toolbar.getByRole('button',{name:'Date & time',exact:true}).click();await page.getByRole('button',{name:'YYYY-MM-DD',exact:true}).click();chooser=page.getByRole('dialog',{name:'Insert date'});await chooser.getByRole('button',{name:'Manual',exact:true}).click();await expect(chooser.getByLabel('Date',{exact:true})).toHaveAttribute('type','date');await chooser.getByLabel('Date',{exact:true}).fill('2030-12-25');await chooser.getByRole('button',{name:'Insert selected date',exact:true}).click();
 await expect(source).toHaveValue('Date 2030-12-25 | Time replace');
 await source.evaluate((el:HTMLTextAreaElement)=>{const start=el.value.indexOf('replace');el.focus();el.setSelectionRange(start,start+7);});
 await toolbar.getByRole('button',{name:'Date & time',exact:true}).click();await page.getByRole('button',{name:'HH:mm',exact:true}).click();chooser=page.getByRole('dialog',{name:'Insert time'});await chooser.getByRole('button',{name:'Current',exact:true}).click();await expect(source).toHaveValue(/^Date 2030-12-25 \| Time \d{2}:\d{2}$/);
 await source.evaluate((el:HTMLTextAreaElement)=>{const match=el.value.match(/\d{2}:\d{2}$/)!;const start=el.value.length-match[0].length;el.focus();el.setSelectionRange(start,el.value.length);});
 await toolbar.getByRole('button',{name:'Date & time',exact:true}).click();await page.getByRole('button',{name:'HH:mm',exact:true}).click();chooser=page.getByRole('dialog',{name:'Insert time'});await chooser.getByRole('button',{name:'Manual',exact:true}).click();await expect(chooser.getByLabel('Time',{exact:true})).toHaveAttribute('type','time');await chooser.getByLabel('Time',{exact:true}).fill('09:45');await chooser.getByRole('button',{name:'Insert selected time',exact:true}).click();
 await expect(source).toHaveValue('Date 2030-12-25 | Time 09:45');
});
test('star icon persists in portable note content and survives reload',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();await login(page);await create(page,'Important.md','# Keep this');await page.getByRole('button',{name:'Star file'}).click();await expect(page.getByRole('button',{name:'Unstar file'})).toHaveAttribute('aria-pressed','true');await savedOnServer(page);await page.reload();await openNote(page,'Important');await expect(page.getByRole('button',{name:'Unstar file'})).toBeVisible();await page.getByRole('button',{name:'Unstar file'}).click();await savedOnServer(page);await expect(page.getByRole('button',{name:'Star file'})).toHaveAttribute('aria-pressed','false');await context.close();
});
test('mobile editor inserts note links, external links and tags with icon controls',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();await login(page);await create(page,'Links-and-tags.md','Ideas for today');
 const source=page.getByLabel('Markdown source');await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(0,5));
 await page.getByRole('button',{name:'Add link'}).click();await page.getByLabel('Link target').fill('Index.md');await expect(page.getByLabel('Link text')).toHaveValue('Ideas');await page.getByRole('button',{name:'Insert link'}).click();await expect(source).toHaveValue('[[Index.md|Ideas]] for today');
 await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(el.value.length,el.value.length));await page.getByRole('button',{name:'Add tag'}).click();await page.getByLabel('Tag name').fill('writing/ideas');await page.getByRole('button',{name:'Insert tag'}).click();await expect(source).toHaveValue('[[Index.md|Ideas]] for today #writing/ideas');
 await page.getByRole('button',{name:'Add link'}).click();await page.getByLabel('Link target').fill('https://example.com');await page.getByLabel('Link text').fill('Reference');await page.getByRole('button',{name:'Insert link'}).click();await expect(source).toContainText('[Reference](https://example.com)');await savedOnServer(page);
 await page.getByRole('button',{name:'Toggle context'}).click();await expect(page.locator('.tags')).toContainText('#writing/ideas');await page.getByRole('tab',{name:'Revisions',exact:true}).click();await expect(page.getByRole('tabpanel',{name:'Revision history',exact:true})).toBeVisible();await page.getByRole('button',{name:'Toggle context'}).click();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await context.close();
});
test('markdown formatting toolbar is a separate horizontally scrollable row below the editor modes',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();await login(page);await create(page,'Embed target.md','# Details\nEmbedded paragraph. ^part\n\n# Outside\nNot part of section.');await create(page,'Toolbar.md','Ideas for today');
 const modes=page.locator('.editor-tabs');const toolbar=page.getByRole('toolbar',{name:'Editor formatting'});await expect(modes).toBeVisible();await expect(toolbar).toBeVisible();await expect(toolbar).toHaveAttribute('aria-label','Editor formatting'); await expect(toolbar.locator('.toolbar-section-label')).toHaveCount(0); expect(await toolbar.locator(':scope > button').first().getAttribute('aria-label')).toBe('Text style');expect(await toolbar.evaluate(el=>el.previousElementSibling?.classList.contains('editor-tabs'))).toBe(true);
 const source=page.getByLabel('Markdown source');await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(0,5));await page.getByRole('button',{name:'Text style',exact:true}).click();await page.getByRole('group',{name:'Text styles'}).getByRole('button',{name:'Bold',exact:true}).click();await expect(source).toHaveValue('**Ideas** for today');
 await expect(toolbar.getByRole('button',{name:'Bulleted list',exact:true})).toHaveCount(0);await expect(toolbar.getByRole('button',{name:'Numbered list',exact:true})).toHaveCount(0);await expect(toolbar.getByRole('button',{name:'Task list',exact:true})).toHaveCount(0);await source.fill('First\nSecond');await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(0,el.value.length));await page.getByRole('button',{name:'List',exact:true}).click();const listGallery=page.getByRole('group',{name:'List styles'});await expect(listGallery).toBeVisible();expect(await listGallery.evaluate(el=>el.previousElementSibling?.classList.contains('markdown-toolbar'))).toBe(true);expect(await listGallery.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);for(const name of ['Bulleted dash','Bulleted asterisk','Bulleted plus','Numbered dot','Numbered parenthesis','Task list','Lowercase letters','Uppercase letters']){const card=listGallery.getByRole('button',{name,exact:true});await expect(card).toBeVisible();await expect(card.locator('.list-preview-row')).toHaveCount(3);}await expect(listGallery.getByRole('button',{name:'Bulleted dash',exact:true}).locator('.list-preview-marker')).toHaveText(['-','-','-']);await expect(listGallery.getByRole('button',{name:'Numbered dot',exact:true}).locator('.list-preview-marker')).toHaveText(['1.','2.','3.']);await expect(listGallery.getByRole('button',{name:'Lowercase letters',exact:true}).locator('.list-preview-marker')).toHaveText(['a.','b.','c.']);await expect(listGallery.getByRole('button',{name:'Task list',exact:true}).locator('.list-preview-check')).toHaveCount(3);await listGallery.getByRole('button',{name:'Lowercase letters',exact:true}).click();await expect(source).toHaveValue('a. First\nb. Second');await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(0,el.value.length));await page.getByRole('button',{name:'List',exact:true}).click();await listGallery.getByRole('button',{name:'Uppercase letters',exact:true}).click();await expect(source).toHaveValue('A. First\nB. Second');await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(0,el.value.length));await page.getByRole('button',{name:'List',exact:true}).click();await listGallery.getByRole('button',{name:'Numbered parenthesis',exact:true}).click();await expect(source).toHaveValue('1) First\n2) Second');await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(0,el.value.length));await page.getByRole('button',{name:'List',exact:true}).click();await listGallery.getByRole('button',{name:'Task list',exact:true}).click();await expect(source).toHaveValue('- [ ] First\n- [ ] Second');await source.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await source.fill('- testing\n[ ] another\n- [x] done');await expect(source).toHaveValue('- testing\n[ ] another\n- [x] done');await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(0,el.value.length));await page.getByRole('button',{name:'List',exact:true}).click();await listGallery.getByRole('button',{name:'Task list',exact:true}).click();await expect(source).toHaveValue('- [ ] testing\n- [ ] another\n- [x] done');await showSplit(page);const tasks=page.locator('.preview input[type=checkbox]');await expect(tasks).toHaveCount(3);await expect(tasks.nth(0)).toBeVisible();await expect(tasks.nth(0)).not.toBeChecked();await expect(tasks.nth(2)).toBeChecked();expect(await tasks.nth(0).evaluate(el=>getComputedStyle(el.closest('li')!).listStyleType)).toBe('none');await tasks.nth(0).click();await expect(tasks.nth(0)).toBeChecked();await page.getByRole('button',{name:'Source',exact:true}).click();await expect(source).toHaveValue('- [x] testing\n- [ ] another\n- [x] done');await showSplit(page);await tasks.nth(0).click();await expect(tasks.nth(0)).not.toBeChecked();await savedOnServer(page);await page.reload();await openNote(page,'Toolbar');await showSplit(page);await expect(tasks.nth(0)).not.toBeChecked();await expect(tasks.nth(2)).toBeChecked();await page.getByRole('button',{name:'Split',exact:true}).click();await tasks.nth(1).click();await expect(source).toHaveValue('- [ ] testing\n- [x] another\n- [x] done');await savedOnServer(page);await page.getByRole('button',{name:'Source',exact:true}).click();
  expect(await toolbar.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);await create(page,'Second toolbar note.md','Second note');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true); await source.fill('Selected line\nKeep this');await expect(page.locator('.note-toolbar').getByRole('button',{name:'Star file',exact:true})).toBeVisible();await expect(page.locator('.markdown-toolbar').getByRole('button',{name:'Star file',exact:true})).toHaveCount(0);
 for(const level of [1,2,3,4,5,6]){await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(0,3));await page.getByRole('button',{name:'Heading',exact:true}).click();const gallery=page.getByRole('group',{name:'Heading styles'});await expect(gallery).toBeVisible();expect(await gallery.evaluate(el=>el.previousElementSibling?.classList.contains('markdown-toolbar'))).toBe(true);expect(await gallery.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);expect(await gallery.evaluate(el=>new Set([...el.children].map(child=>Math.round(child.getBoundingClientRect().top))).size)).toBe(1);await gallery.getByRole('button',{name:`Heading ${level}`,exact:true}).click();await expect(source).toHaveValue('#'.repeat(level)+' Selected line\nKeep this');await expect(gallery).toHaveCount(0);}
 await page.getByRole('button',{name:'Heading',exact:true}).click();await page.getByRole('button',{name:'Normal text',exact:true}).click();await expect(source).toHaveValue('Selected line\nKeep this');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
 await page.getByRole('button',{name:'Heading',exact:true}).click();await page.getByRole('group',{name:'Heading styles'}).getByRole('button',{name:'Cancel'}).click();await expect(source).toHaveValue('Selected line\nKeep this');await showSplit(page);await expect(page.getByRole('button',{name:'Heading',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Source',exact:true}).click();await source.fill('![[Embed target#Details]]\n\n![[Embed target#^part]]\n\n==Bright==\n\n> [!tip]- Expand me\n> Hidden tip\n\nMath $E=mc^2$.\n\nReference[^one].\n\n[^one]: Source text\n\nA block. ^chosen\n\n[Go to block](#chosen)\n\n```js\nconst x=1;\n```\n\n```mermaid\ngraph TD; A-->B;\n```\n\n<u>underlined</u><script>window.pwned=true</script>');await showSplit(page);const preview=page.locator('.preview:not(.canvas)');await expect(preview.locator('.note-embed')).toHaveCount(2);await expect(preview).not.toContainText('Not part of section.');await expect(preview.locator('mark')).toHaveText('Bright');await expect(preview.locator('.callout')).not.toHaveAttribute('open');await preview.getByText('Expand me').click();await expect(preview.getByText('Hidden tip')).toBeVisible();await expect(preview.locator('.katex')).toBeVisible();await expect(preview.locator('.footnotes')).toContainText('Source text');await expect(preview.locator('#chosen')).toHaveCount(1);await expect(preview.locator('.hljs-keyword')).toHaveText('const');await expect(preview.locator('.mermaid-source svg')).toBeVisible();await expect(preview.locator('u')).toHaveText('underlined');await expect(preview.locator('script')).toHaveCount(0);expect(await page.evaluate(()=>Boolean((window as any).pwned))).toBe(false);
 const markdown=toolbar.getByRole('group',{name:'Text and block controls'});const html=toolbar.getByRole('group',{name:'Alignment and spacing'});const inserts=toolbar.getByRole('group',{name:'Insert tools'});await expect(markdown).toBeVisible();await expect(html).toBeVisible();await expect(inserts).toBeVisible();await expect(toolbar.locator('.toolbar-section-label')).toHaveCount(0);expect(await toolbar.locator('.toolbar-section').evaluateAll(sections=>sections.map(section=>section.getAttribute('aria-label')))).toEqual(['Text and block controls','Alignment and spacing','Insert tools']);expect((await html.boundingBox())!.x).toBeGreaterThan((await markdown.boundingBox())!.x);expect((await inserts.boundingBox())!.x).toBeGreaterThan((await html.boundingBox())!.x);await expect(markdown.getByRole('button',{name:'Templates'})).toHaveCount(0);await expect(inserts.getByRole('button',{name:'Templates'})).toHaveCount(1);await expect(inserts.getByRole('button',{name:'Add link'})).toHaveCount(1);await expect(inserts.getByRole('button',{name:'Add tag'})).toHaveCount(1);await expect(inserts.getByLabel('Upload attachment')).toHaveCount(0);await page.getByRole('button',{name:'Source',exact:true}).click();await expect(html.getByRole('button',{name:'Left align',exact:true})).toHaveCount(0);await expect(html.getByRole('button',{name:'Center align',exact:true})).toHaveCount(0);await expect(html.getByRole('button',{name:'Right align',exact:true})).toHaveCount(0);await expect(html.getByRole('button',{name:'Collapsible section',exact:true})).toHaveCount(0);await source.fill('Centered words');await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(0,el.value.length));await html.getByRole('button',{name:'Alignment',exact:true}).click();const alignmentGallery=page.getByRole('group',{name:'Alignment styles'});await expect(alignmentGallery).toBeVisible();expect(await alignmentGallery.evaluate(el=>el.previousElementSibling?.classList.contains('markdown-toolbar'))).toBe(true);for(const name of ['Align left','Align center','Align right']){const card=alignmentGallery.getByRole('button',{name,exact:true});await expect(card).toBeVisible();await expect(card.locator('.alignment-preview-line')).toHaveCount(3);}await alignmentGallery.getByRole('button',{name:'Align center',exact:true}).click();await expect(source).toHaveValue('<div align="center">\n\nCentered words\n\n</div>');await expect(alignmentGallery).toHaveCount(0);await expect(html.getByRole('button',{name:'Spacer',exact:true})).toBeVisible();const tables='| A |\n| --- |\n| One |\n\n| B |\n| --- |\n| Two |';await source.fill(tables);await source.evaluate((el:HTMLTextAreaElement)=>{const at=el.value.indexOf('\n\n| B');el.setSelectionRange(at,at+2);});await html.getByRole('button',{name:'Spacer',exact:true}).click();await expect(source).toHaveValue('| A |\n| --- |\n| One |\n\n&nbsp;\n\n| B |\n| --- |\n| Two |');await showSplit(page);await expect(page.locator('.preview table')).toHaveCount(2);await expect(page.locator('.preview p')).toContainText([' ']);await context.close();
});
test('table builder inserts and reopens a tracked portable Markdown table',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();await login(page);await create(page,'Tables.md','Intro');const source=page.getByLabel('Markdown source');await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(el.value.length,el.value.length));const markdown=page.getByRole('group',{name:'Text and block controls'});await expect(markdown.getByRole('button',{name:'Table',exact:true})).toBeVisible();await markdown.getByRole('button',{name:'Table',exact:true}).click();const createDialog=page.getByRole('dialog',{name:'Create Markdown table'});await expect(createDialog).toBeVisible();const instruction=createDialog.getByText('Fill in the grid. The first row becomes the table header.');const sizeControls=createDialog.locator('.table-size-controls');const instructionBox=await instruction.boundingBox();const controlsBox=await sizeControls.boundingBox();expect(instructionBox).not.toBeNull();expect(controlsBox).not.toBeNull();expect(controlsBox!.y).toBeGreaterThanOrEqual(instructionBox!.y+instructionBox!.height+8);await createDialog.getByLabel('Header 1').fill('Name');await createDialog.getByLabel('Header 2').fill('Role');await createDialog.getByLabel('Row 1, column 1').fill('Ty');await createDialog.getByLabel('Row 1, column 2').fill('Writer');await createDialog.getByRole('button',{name:'Insert table'}).click();await expect(source).toContainText('<!-- spire:table id=');await expect(source).toContainText('| Name | Role |');await expect(source).toContainText('| Ty | Writer |');const moved='Moved before table.\n\n'+await source.inputValue();await source.fill(moved);const inside=moved.indexOf('| Ty | Writer |');await source.evaluate((el:HTMLTextAreaElement,offset)=>el.setSelectionRange(offset,offset),inside);await markdown.getByRole('button',{name:'Table',exact:true}).click();const editDialog=page.getByRole('dialog',{name:'Edit Markdown table'});await expect(editDialog.getByLabel('Header 1')).toHaveText('Name');await expect(editDialog.getByLabel('Row 1, column 2')).toHaveText('Writer');await editDialog.getByLabel('Row 1, column 2').fill('Author');await editDialog.getByRole('button',{name:'Update table'}).click();await expect(source).toContainText('Moved before table.');await expect(source).toContainText('| Ty | Author |');await showSplit(page);await expect(page.locator('.preview table')).toContainText('Ty');await expect(page.locator('.preview table')).toContainText('Author');await context.close();
});
test('context card mirrors note details with real counts and working note actions',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();await login(page);await create(page,'Ferryman.md','---\ntags: [character, lore]\ndescription: An ancient being who ferries souls.\n---\n# Ferryman\nPassage between worlds.');await savedOnServer(page);await create(page,'The Lantern.md','[[Ferryman]]');await savedOnServer(page);await openNote(page,'Ferryman');await page.getByRole('button',{name:'Toggle context'}).click();const card=page.locator('.note-context-card');await expect(card.getByRole('heading',{name:'Ferryman'})).toBeVisible();await expect(card.locator('.context-cover')).toBeVisible();await expect(card.locator('.context-description')).toContainText('An ancient being');await expect(card.locator('.context-tags')).toContainText('#character');await expect(card.locator('.context-stats')).toContainText('Linked files');await expect(card.locator('.context-stats')).toContainText('Backlinks');await expect(card.locator('.context-linked summary')).toContainText('Linked files (1)');await expect(card.getByRole('button',{name:'The Lantern'})).toBeVisible();await card.getByRole('button',{name:'Add linked file'}).click();await expect(page.getByLabel('Link target')).toBeVisible();await page.getByRole('button',{name:'Toggle context'}).click();await card.getByRole('button',{name:'The Lantern'}).click();await expect(page.getByLabel('File path')).toHaveValue('General/The Lantern.md');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await context.close();
});
test('template selector previews the current note and inserts only after explicit selection',async({page})=>{
 await login(page);await create(page,'Writing/Selector-preview.md','---\ndescription: My own banner.\ntags: [story]\n---\nOriginal prose.');
 await page.getByRole('button',{name:'Templates'}).click();
 const dialog=page.getByRole('dialog',{name:'Templates'});
 await expect(dialog).toBeVisible();
 await expect(dialog).not.toContainText('Preview uses this note’s sidebar details where available.');
 await expect(dialog).not.toContainText('Sample values are preview-only;');
 await expect(dialog).toContainText('My own banner.');
 await expect(dialog).toContainText('#story');
 await expect(dialog).not.toContainText('A short description of this file goes here.');
 await expect(dialog).not.toContainText('#writing');
 const heroPreview=dialog.getByRole('img',{name:'Example header image'});await expect(heroPreview).toBeVisible();
 const heroBox=await heroPreview.boundingBox();expect(heroBox).not.toBeNull();expect(heroBox!.width/heroBox!.height).toBeGreaterThan(2.4);expect(heroBox!.width/heroBox!.height).toBeLessThan(2.7);
 const collapsiblePreview=dialog.getByRole('button',{name:'Collapsible section preview'});await expect(collapsiblePreview).toBeVisible();const collapsibleContent=collapsiblePreview.locator('.collapsible-template-content');await expect(collapsiblePreview.locator('.collapsible-template-chevron')).toHaveCSS('animation-name','collapsible-chevron-demo');await expect(collapsibleContent).toHaveCSS('animation-name','collapsible-content-demo');await expect(collapsibleContent).toHaveText('Section content');const previewHeight=await collapsiblePreview.evaluate(element=>element.getBoundingClientRect().height);await expect.poll(()=>collapsibleContent.evaluate(element=>Number(getComputedStyle(element).opacity))).toBeLessThan(.1);await expect.poll(()=>collapsibleContent.evaluate(element=>Number(getComputedStyle(element).opacity)),{timeout:5000}).toBeGreaterThan(.9);const animatedPreviewHeight=await collapsiblePreview.evaluate(element=>element.getBoundingClientRect().height);expect(Math.abs(animatedPreviewHeight-previewHeight)).toBeLessThan(1);
 await expect(page.getByLabel('Markdown source')).not.toContainText('spire:hero-section:start');
 await dialog.getByRole('button',{name:'Collapsible section preview'}).click();
 await expect(page.getByLabel('Markdown source')).toContainText('<details>\n<summary>Section title</summary>\n\nSection content\n\n</details>');
 await expect(dialog).not.toBeVisible();
 await page.getByRole('button',{name:'Templates'}).click();
 await dialog.getByRole('button',{name:'Close template selector'}).click();
 await expect(dialog).not.toBeVisible();
 await page.getByRole('button',{name:'Templates'}).click();
 await dialog.getByRole('button',{name:'Header & hero preview'}).click();
 await expect(page.getByLabel('Markdown source')).toContainText('> My own banner.');
 await expect(dialog).not.toBeVisible();
});

test('empty note selector shows a clearly marked visual example without inserting demo data',async({page})=>{
 await login(page);await create(page,'Writing/Example-preview.md','Just my own prose.');
 await page.getByRole('button',{name:'Templates'}).click();
 const dialog=page.getByRole('dialog',{name:'Templates'});
 await expect(dialog.getByText('Example preview · empty fields use sample content')).toHaveCount(0);
 await expect(dialog.getByRole('img',{name:'Example header image'})).toBeVisible();
 await expect(dialog).toContainText('A short description of this file goes here.');
 await expect(dialog).toContainText('#writing');
 await expect(dialog).toContainText('#ideas');
 await dialog.getByRole('button',{name:'Header & hero preview'}).click();
 const source=page.getByLabel('Markdown source');
 await expect(source).toContainText('Just my own prose.');
 await expect(source).not.toContainText('A short description of this file goes here.');
 await expect(source).not.toContainText('#writing');
 await expect(source).toContainText('Add a header image in the note sidebar');
 await expect(dialog.getByRole('button',{name:'Insert header and hero'})).toHaveCount(0);
 await page.getByRole('button',{name:'Toggle context'}).click();
 const card=page.locator('.note-context-card');
 await expect(card.getByRole('button',{name:'Edit description'})).toHaveText('Add a description…');
 await card.getByRole('button',{name:'Edit description'}).click();
 await expect(card.getByLabel('File description')).toHaveValue('');
});

test('template-only note does not turn generated Markdown into its description',async({page})=>{
 await login(page);await create(page,'Writing/Template-only.md','');
 await page.getByRole('button',{name:'Templates'}).click();
 const dialog=page.getByRole('dialog',{name:'Templates'});
 const heroPreview=dialog.locator('.template-example-image');const heroBox=await heroPreview.boundingBox();expect(heroBox).not.toBeNull();expect(heroBox!.width/heroBox!.height).toBeGreaterThan(2.4);expect(heroBox!.width/heroBox!.height).toBeLessThan(2.7);
 await dialog.getByRole('button',{name:'Header & hero preview'}).click();
 await page.getByRole('button',{name:'Toggle context'}).click();
 const card=page.locator('.note-context-card');
 await expect(card.getByRole('button',{name:'Edit description'})).toHaveText('Add a description…');
 await card.getByRole('button',{name:'Edit description'}).click();
 await expect(card.getByLabel('File description')).toHaveValue('');
});

test('header section template inserts portable markdown and follows sidebar description',async({page})=>{
 await login(page);await create(page,'Writing/Template.md','---\nhero: Attachments/heroes/cover.png\ndescription: First banner.\ntags: [story]\n---\nOriginal prose.');
 await page.getByRole('button',{name:'Templates'}).click();await page.getByRole('dialog',{name:'Templates'}).getByRole('button',{name:'Header & hero preview'}).click();
 await expect(page.getByLabel('Markdown source')).toContainText('![Header image](../Attachments/heroes/cover.png)');
 await expect(page.getByLabel('Markdown source')).toContainText('> First banner.');
 await page.getByRole('button',{name:'Toggle context'}).click();await page.getByRole('button',{name:'Edit description'}).click();await page.getByLabel('File description').fill('Updated banner.');await page.getByRole('button',{name:'Save description'}).click();
 await expect(page.getByLabel('Markdown source')).toContainText('> Updated banner.');await expect(page.getByLabel('Markdown source')).toContainText('Original prose.');
});

test('note detail edits title, hero, description and tags persist after reload',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();await login(page);await create(page,'Story.md','---\nstatus: draft\n---\n# Opening\nOriginal prose.');await savedOnServer(page);await page.getByRole('button',{name:'Toggle context'}).click();const card=page.locator('.note-context-card');
 await card.getByRole('button',{name:'Edit file title'}).click();await card.getByRole('textbox',{name:'File title'}).fill('New Story');await card.getByRole('button',{name:'Save',exact:true}).click();await expect(page.getByLabel('File path')).toHaveValue('General/New Story.md');
 await card.getByRole('button',{name:'Edit description'}).click();await card.getByLabel('File description').fill('A story of beginnings.');await card.getByRole('button',{name:'Save description'}).click();await expect(card.getByRole('button',{name:'Edit description'})).toContainText('A story of beginnings.');
 await card.getByRole('button',{name:'Add file tag'}).click();await card.getByLabel('New file tag').fill('fiction');await card.getByRole('button',{name:'Add',exact:true}).click();await expect(card.locator('.context-tags')).toContainText('#fiction');await expect(page.locator('footer')).not.toContainText('Saving locally');
 await card.getByLabel('Set hero image').setInputFiles({name:'hero.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==','base64')});await expect(card.getByRole('img',{name:'File hero'})).toBeVisible();await expect.poll(()=>card.getByRole('img',{name:'File hero'}).evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);await page.reload();await openNote(page,'New Story');await page.getByRole('button',{name:'Toggle context'}).click();await expect(page.locator('.note-context-card')).toContainText('A story of beginnings.');await expect(page.locator('.context-tags')).toContainText('#fiction');await expect(page.locator('.note-context-card').getByRole('img',{name:'File hero'})).toBeVisible();await page.getByRole('button',{name:'Toggle context'}).click();await page.getByRole('button',{name:'Source',exact:true}).click();await expect(page.getByLabel('Markdown source')).toContainText('status: draft');await expect(page.getByLabel('Markdown source')).toContainText('Original prose.');await context.close();
});
test('panels are exclusive and close outside; trash requires a second confirmed delete to purge',async({page})=>{
 await login(page);
 await create(page,'Panels.md','# Panels');
 await page.getByRole('button',{name:'Toggle folders'}).click();
 await expect(page.locator('.sidebar')).toBeVisible();
 await expect(page.locator('.context')).toHaveCount(0);
 await page.getByRole('button',{name:'Toggle context'}).click();
 await expect(page.locator('.sidebar')).toBeHidden();
 await expect(page.locator('.context')).toBeVisible();
 await page.getByRole('button',{name:'Toggle folders'}).click();
 await expect(page.locator('.context')).toHaveCount(0);
 await expect(page.locator('.sidebar')).toBeVisible();
 await page.locator('main').click({position:{x:10,y:10}});
 await expect(page.locator('.sidebar')).toBeHidden();
 await page.getByRole('button',{name:'Toggle folders'}).click();
 await create(page,'Purge.md','# disposable');await savedOnServer(page);
 page.on('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Delete file',exact:true}).click();await savedOnServer(page);
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();
 await page.getByRole('button',{name:'Trash',exact:true}).click();
 await openNote(page,'Purge');
 await page.getByRole('button',{name:'Delete permanently',exact:true}).click();
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();
 await expect(page.locator('nav')).not.toContainText('Purge');
 await expect(page.getByLabel('File path',{exact:true})).toHaveCount(0);
 await expect(page.getByRole('region',{name:'Reliquary mind map'})).toBeVisible();
 await expect.poll(async()=>{const r=await page.request.get('/api/snapshot');return (await r.json()).notes.some((n:{path:string})=>n.path==='General/Purge.md');}).toBe(false);
});
test('Trash groups deleted files by original folder and restores the whole group on mobile',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();await login(page);
 page.on('dialog',dialog=>void dialog.accept());
 const add=async(name:string)=>{if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();await page.getByRole('button',{name:'Add File',exact:true}).click();await page.getByLabel('File name',{exact:true}).fill(name);if(name==='Dictionary'){await selectDropdown(page.getByLabel('Save in folder'),'__new__');await page.getByLabel('New folder path').fill('Cigars');}else await selectDropdown(page.getByLabel('Save in folder'),{label:'Cigars'});await page.getByRole('button',{name:'Create file',exact:true}).click();};
 await add('Dictionary');await page.getByRole('button',{name:'Delete file',exact:true}).click();await expect.poll(async()=>{const snapshot=await (await page.request.get('/api/snapshot')).json();return snapshot.notes.find((note:{path:string})=>note.path==='Cigars/Dictionary.md')?.deleted;}).toBe(true);
 await add('Notes');await page.getByRole('button',{name:'Delete file',exact:true}).click();await expect.poll(async()=>{const snapshot=await (await page.request.get('/api/snapshot')).json();return snapshot.notes.find((note:{path:string})=>note.path==='Cigars/Notes.md')?.deleted;}).toBe(true);
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();await page.getByRole('tab',{name:'Trash',exact:true}).click();
 const folder=page.locator('.trash-folder',{hasText:'Cigars'});await expect(folder).toBeVisible();await expect(folder.locator(':scope > summary')).toContainText('2 deleted items');await expect(page.locator('.trash-folder')).toHaveCount(1);await expect(folder.getByText('Dictionary.md',{exact:true})).toBeVisible();await expect(folder.getByText('Notes.md',{exact:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 const header=folder.locator(':scope > summary');const item=folder.getByText('Dictionary.md',{exact:true});
 expect(await header.evaluate(el=>getComputedStyle(el,'::after').content)).toBe('none');
 await header.getByText('Cigars',{exact:true}).tap();await expect(item).toBeHidden();
 await header.focus();await header.press('Enter');await expect(item).toBeVisible();
 await folder.getByRole('button',{name:'Restore all',exact:true}).click();await expect(page.getByText('Trash is empty',{exact:true})).toBeVisible();
 const snapshot=await (await page.request.get('/api/snapshot')).json();expect(snapshot.notes.filter((note:{path:string;deleted:boolean})=>note.path.startsWith('Cigars/')&&!note.deleted).map((note:{path:string})=>note.path).sort()).toEqual(['Cigars/Dictionary.md','Cigars/Notes.md']);await context.close();
});
test('permanently deleting the open trashed note clears it and removes it from Trash immediately',async({page})=>{
 await login(page);await create(page,'Open purge.md','# disposable');await savedOnServer(page);
 page.on('dialog',dialog=>void dialog.accept());
 await page.getByRole('button',{name:'Delete file',exact:true}).click();
 await expect(page.getByText('This file is in trash. Restore it to edit.')).toBeVisible();
 await page.getByRole('button',{name:'Delete permanently',exact:true}).click();
 await expect(page.getByLabel('File path',{exact:true})).toHaveCount(0);
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();
 await page.getByRole('button',{name:'Trash',exact:true}).click();
 await expect(page.locator('nav')).not.toContainText('Open purge');
});
test('deleting an empty folder asks only for folder confirmation',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();await login(page);
 await page.getByRole('button',{name:'Toggle folders'}).click();await page.getByRole('button',{name:'Create',exact:true}).click();await page.getByRole('dialog',{name:'Create from file'}).getByRole('button',{name:/New folder/}).click();await page.getByLabel('New folder path').fill('Empty folder');await page.getByRole('button',{name:'Create folder',exact:true}).click();await expect(page.locator('nav')).toContainText('Empty folder');
 const folder=page.locator('summary',{hasText:'Empty folder'});await folder.locator('.tree-trash').click();
 const dialog=page.getByRole('dialog',{name:'Delete empty folder'});await expect(dialog).toContainText('This folder is empty.');await expect(dialog.getByRole('button',{name:'Keep files'})).toHaveCount(0);await dialog.getByRole('button',{name:'Delete folder',exact:true}).click();await expect(page.locator('nav')).not.toContainText('Empty folder');await context.close();
});
test('folder trash can reassign its files to automatic Unsorted',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();await login(page);
 await create(page,'Delete me/Reassigned note.md','# keep');await savedOnServer(page);
 if(!await page.locator('.sidebar').isVisible())await page.getByRole('button',{name:'Toggle folders'}).click();
 const folder=page.locator('summary',{hasText:'Delete me'});await folder.locator('.tree-trash').click();
 await expect(page.getByRole('dialog',{name:'Delete folder'})).toBeVisible();
 await page.getByRole('button',{name:'Keep files'}).click();
 await expect(page.getByRole('dialog',{name:'Reassign folder files'})).toContainText('Do you want to move these files to another folder?');
 await page.getByRole('button',{name:'No, keep folder'}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.locator('nav')).toContainText('Delete me');
 await folder.locator('.tree-trash').click();
 await page.getByRole('button',{name:'Keep files'}).click();
 await page.getByRole('button',{name:'Reassign files'}).click();
 await expect(page.getByLabel('Destination folder')).toBeVisible();
 await selectDropdown(page.getByLabel('Destination folder'),'__unsorted__');
 await page.getByRole('button',{name:'Move files and delete folder'}).click();
 await expect(page.locator('nav')).not.toContainText('Delete me');await expect(page.locator('nav')).toContainText('Unsorted');
 await openNote(page,'Reassigned note');await expect(page.getByLabel('File path')).toHaveValue('Unsorted/Reassigned note.md');await context.close();
});

test('date insertion cannot move the caret after the next edit has started',async({page})=>{
 await login(page);await create(page,'Writing/Temporal caret.md','Before replace after');const source=page.getByLabel('Markdown source');
 // Hold selection-restoration frames to exercise the delayed-frame race deterministically.
 await page.evaluate(()=>{const native=window.requestAnimationFrame.bind(window);(window as any).__caretFrames=[];window.requestAnimationFrame=(callback:FrameRequestCallback)=>callback.toString().includes('setSelectionRange')?((window as any).__caretFrames.push(callback),-1):native(callback);});
 await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(7,14));await page.getByRole('button',{name:'Date & time',exact:true}).click();await page.getByRole('button',{name:'YYYY-MM-DD',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Insert date',exact:true});await dialog.getByRole('button',{name:'Manual',exact:true}).click();await dialog.getByLabel('Date',{exact:true}).fill('2030-12-25');await dialog.getByRole('button',{name:'Insert selected date',exact:true}).click();await expect(source).toHaveValue('Before 2030-12-25 after');
 await source.evaluate((el:HTMLTextAreaElement)=>{el.focus();el.select();});
 await page.evaluate(()=>{for(const callback of (window as any).__caretFrames.splice(0))callback(performance.now());});
 await page.keyboard.type('Replacement text');await expect(source).toHaveValue('Replacement text');
});

test('combined temporal gallery inserts formatted manual plain text',async({page})=>{
 await login(page);await create(page,'Writing/Temporal formats.md','Before replace after');const source=page.getByLabel('Markdown source');
 for(const [format,value,expected,kind] of [['MM/DD/YYYY','2030-12-25','12/25/2030','date'],['DD/MM/YYYY','2030-12-25','25/12/2030','date'],['MMM D, YYYY','2030-12-25','Dec 25, 2030','date'],['D MMMM YYYY','2030-12-25','25 December 2030','date'],['HH:mm:ss','21:45:12','21:45:12','time'],['h:mm A','21:45','9:45 PM','time'],['h:mm:ss A','00:05:12','12:05:12 AM','time']]){
 await source.fill('Before replace after');await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(7,14));await page.getByRole('button',{name:'Date & time',exact:true}).click();await expect(source).toHaveValue('Before replace after');await page.getByRole('button',{name:format,exact:true}).click();const dialog=page.getByRole('dialog',{name:`Insert ${kind}`,exact:true});await expect(dialog.getByRole('button',{name:'Current',exact:true})).toBeVisible();await dialog.getByRole('button',{name:'Manual',exact:true}).click();await dialog.getByLabel(kind==='date'?'Date':'Time',{exact:true}).fill(value);await dialog.getByRole('button',{name:`Insert selected ${kind}`,exact:true}).click();await expect(source).toHaveValue(`Before ${expected} after`);
 }
 await page.getByRole('button',{name:'Date & time',exact:true}).click();await page.getByRole('region',{name:'Date and time formats'}).getByRole('button',{name:'Cancel',exact:true}).click();await expect(source).toHaveValue('Before 12:05:12 AM after');
});

test('Code language chooser inserts tagged blocks and persists on desktop and touch',async({page,browser})=>{
 for(const touch of [false,true]){
 const context=await browser.newContext({hasTouch:touch,viewport:touch?{width:390,height:844}:{width:1280,height:900}});const p=await context.newPage();
 await login(p);await create(p,'Writing/Language '+(touch?'touch':'desktop')+'.md','Before replace after');const source=p.getByLabel('Markdown source');
 for(const language of ['bash','python','typescript','__custom__']){
 await source.fill('Before replace after');await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(7,14));await p.getByRole('button',{name:'Blocks',exact:true}).click();await p.getByRole('button',{name:'Code block',exact:true}).click();
 const dialog=p.getByRole('dialog',{name:'Insert code block',exact:true});await expect(dialog.getByLabel('Block text')).not.toBeFocused();await selectDropdown(dialog.getByLabel('Code language'),language);if(language==='__custom__')await dialog.getByLabel('Language tag').fill('custom-lang');
 await dialog.getByLabel('Block text').fill('print(1)');await dialog.getByRole('button',{name:'Insert',exact:true}).click();await expect(source).toHaveValue('Before \n\n```'+(language==='__custom__'?'custom-lang':language)+'\nprint(1)\n```\n\n after');
 }
 await p.getByRole('button',{name:'Save file',exact:true}).click();await expect(p.locator('.network')).toHaveText('Saved on server');await p.reload();await expect(p.getByRole('button',{name:'Settings',exact:true})).toBeVisible();await openNote(p,'Language '+(touch?'touch':'desktop'));await expect(source).toContainText('```custom-lang');await context.close();
 }
});
test('Blocks gallery previews code and quote, supports cancellation and empty code insertion',async({page})=>{
 await login(page);await create(page,'Writing/Blocks.md','Before replace after');const source=page.getByLabel('Markdown source');
 await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(7,14));
 await page.getByRole('button',{name:'Blocks',exact:true}).click();const gallery=page.getByRole('group',{name:'Block types'});
 await expect(gallery.locator('pre')).toBeVisible();await expect(gallery.locator('blockquote')).toBeVisible();
 await gallery.getByRole('button',{name:'Code block',exact:true}).click();let dialog=page.getByRole('dialog',{name:'Insert code block',exact:true});
 await dialog.getByLabel('Block text').fill('discard me');await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await expect(source).toHaveValue('Before replace after');
 await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(7,14));await page.getByRole('button',{name:'Blocks',exact:true}).click();await gallery.getByRole('button',{name:'Code block',exact:true}).click();
 dialog=page.getByRole('dialog',{name:'Insert code block',exact:true});await expect(dialog.getByLabel('Block text')).toHaveValue('');await expect(dialog.getByRole('button',{name:'Insert',exact:true})).toBeEnabled();await dialog.getByRole('button',{name:'Insert',exact:true}).click();
 await expect(source).toHaveValue('Before \n\n```\n\n```\n\n after');
 await page.getByRole('button',{name:'Save file',exact:true}).click();await expect(page.locator('footer .network')).toHaveCount(0);await page.reload();await openNote(page,'Blocks');await expect(source).toHaveValue('Before \n\n```\n\n```\n\n after');
});
test('Blocks dialog inserts multiline quotes and literal code with rendered round trips',async({page})=>{
 await login(page);await create(page,'Writing/Block text.md','');const source=page.getByLabel('Markdown source');
 await page.getByRole('button',{name:'Blocks',exact:true}).click();await page.getByRole('button',{name:'Quote block',exact:true}).click();let dialog=page.getByRole('dialog',{name:'Insert quote block',exact:true});await dialog.getByLabel('Block text').fill('First line\n\n**Second** line');await dialog.getByRole('button',{name:'Insert',exact:true}).click();
 await expect(source).toHaveValue('> First line\n>\n> **Second** line');await page.getByRole('button',{name:'Editor',exact:true}).click();await expect(page.locator('.tiptap blockquote')).toContainText('First line');await page.getByRole('button',{name:'Source',exact:true}).click();await expect(source).toHaveValue('> First line\n>\n> **Second** line');
 await source.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(el.value.length,el.value.length));await page.getByRole('button',{name:'Blocks',exact:true}).click();await page.getByRole('button',{name:'Code block',exact:true}).click();dialog=page.getByRole('dialog',{name:'Insert code block',exact:true});await dialog.getByLabel('Block text').fill('one\n```\n  two');await dialog.getByRole('button',{name:'Insert',exact:true}).click();await expect(source).toHaveValue('> First line\n>\n> **Second** line\n\n````\none\n```\n  two\n````');
 await page.getByRole('button',{name:'Editor',exact:true}).click();await expect(page.locator('.tiptap pre')).toContainText('one\n```\n  two');
});

test('Blocks opens from the visual editor and remains usable on touch without automatic keyboard focus',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});await page.addInitScript(()=>{const native=window.matchMedia.bind(window);window.matchMedia=(query:string)=>query==='(any-pointer: coarse)'?{...native(query),matches:true,addEventListener(){},removeEventListener(){}} as MediaQueryList:native(query);});
 await login(page);await create(page,'Writing/Touch blocks.md','Original text');await page.getByRole('button',{name:'Editor',exact:true}).click();await page.locator('.tiptap').click();
 await page.getByRole('button',{name:'Blocks',exact:true}).click();await page.getByRole('button',{name:'Quote block',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Insert quote block',exact:true});await expect(dialog).toBeVisible();await expect(dialog.getByLabel('Block text')).not.toBeFocused();await dialog.getByLabel('Block text').fill('A touch quote');await dialog.getByRole('button',{name:'Insert',exact:true}).click();const source=page.getByLabel('Markdown source');await expect(source).toContainText('A touch quote');await expect(source).not.toBeFocused();
 await page.getByRole('button',{name:'Blocks',exact:true}).click();await page.getByRole('button',{name:'Code block',exact:true}).click();await page.keyboard.press('Escape');await expect(page.getByRole('dialog',{name:'Insert code block',exact:true})).toHaveCount(0);await expect(source).not.toBeFocused();
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
