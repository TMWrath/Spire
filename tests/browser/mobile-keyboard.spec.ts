import {test,expect} from '@playwright/test';

for (const [width,height,visible] of [[390,844,490],[673,850,500],[844,390,200]]) {
  test.describe(`${width}x${height}`,()=>{
    test.use({viewport:{width,height},isMobile:true,hasTouch:true});
    test('keyboard reveals the focused dialog field and resets without losing text',async({page})=>{
      await page.addInitScript(()=>{
        const viewport=window.visualViewport!;
        Object.defineProperty(viewport,'height',{get:()=>Number(document.documentElement.dataset.simulatedHeight ?? innerHeight)});
      });
      await page.goto('/');
      await page.evaluate(()=>{
        const host=document.createElement('div');
        host.className='template-backdrop';
        host.innerHTML='<section class="file-dialog"><div style="height:260px"></div><textarea aria-label="Keyboard fixture"></textarea></section>';
        document.body.append(host);
        host.querySelector('textarea')!.focus({preventScroll:true});
      });
      const field=page.getByRole('textbox',{name:'Keyboard fixture'});
      const viewport=async(size:number)=>page.evaluate(h=>{
        document.documentElement.dataset.simulatedHeight=String(h);
        visualViewport!.dispatchEvent(new Event('resize'));
      },size);
      await viewport(visible);
      await expect(page.locator('html')).toHaveAttribute('data-keyboard-open','');
      await expect.poll(async()=> (await field.boundingBox())!.y+(await field.boundingBox())!.height).toBeLessThanOrEqual(visible);
      await page.keyboard.type('Still visible');
      await viewport(height);
      await expect(page.locator('html')).not.toHaveAttribute('data-keyboard-open','');
      await expect(field).toHaveValue('Still visible');
      expect(await page.evaluate(()=>scrollY)).toBe(0);
    });
    test('reacts when Chromium resizes both viewports',async({page})=>{
      await page.goto('/');
      await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content',/interactive-widget=resizes-content/);
      await page.evaluate(()=>{
        const input=document.createElement('input');
        input.setAttribute('aria-label','Resize fixture');
        document.body.append(input);
        input.focus({preventScroll:true});
      });
      await page.setViewportSize({width,height:visible});
      await expect(page.locator('html')).toHaveAttribute('data-keyboard-open','');
      await page.keyboard.type('Draft');
      await page.setViewportSize({width,height});
      await expect(page.locator('html')).not.toHaveAttribute('data-keyboard-open','');
      await expect(page.getByRole('textbox',{name:'Resize fixture'})).toHaveValue('Draft');
    });
    test('keeps the caret visible inside a long rich-text editor',async({page})=>{
      await page.goto('/');
      await page.evaluate(size=>{
        const host=document.createElement('div');
        host.className='app';
        host.style.cssText='position:fixed;top:0;left:0;right:0;z-index:1000';
        host.innerHTML='<div class="canvas"><div contenteditable="true" style="width:100%"><div style="height:950px"></div><p>Last line</p></div></div>';
        document.body.append(host);
        host.querySelector<HTMLElement>('[contenteditable]')!.focus({preventScroll:true});
        const text=host.querySelector('p')!.firstChild!;
        getSelection()!.collapse(text,text.textContent!.length);
        Object.defineProperty(visualViewport!,'height',{value:size});
        visualViewport!.dispatchEvent(new Event('resize'));
      },visible);
      await expect.poll(()=>page.evaluate(()=>getSelection()!.getRangeAt(0).getBoundingClientRect().bottom)).toBeLessThanOrEqual(visible);
      await page.keyboard.type(' edited');
      await expect(page.locator('[contenteditable] p')).toHaveText('Last line edited');
    });
  });
}

test('short keyboard viewport leaves room for the focused editor under its controls',async({page})=>{
  await page.setViewportSize({width:460,height:800});
  await page.goto('/');
  await page.evaluate(()=>{
    const host=document.createElement('div');
    host.className='app';
    host.style.cssText='position:fixed;inset:0 0 auto;z-index:1000';
    host.innerHTML='<main class="main" style="height:100%;display:flex;flex-direction:column;overflow:auto"><div style="flex:0 0 310px"></div><div class="canvas editor" style="flex:1"><div contenteditable="true"><p>Test note</p></div></div></main>';
    document.body.append(host);
    const field=host.querySelector<HTMLElement>('[contenteditable]')!;
    field.focus({preventScroll:true});
    getSelection()!.collapse(field.querySelector('p')!.firstChild!,4);
    Object.defineProperty(visualViewport!,'height',{value:322});
    visualViewport!.dispatchEvent(new Event('resize'));
  });
  await expect(page.locator('html')).toHaveAttribute('data-keyboard-open','');
  await expect.poll(async()=> (await page.locator('.canvas.editor').boundingBox())!.height).toBeGreaterThanOrEqual(150);
  await expect.poll(()=>page.evaluate(()=>getSelection()!.getRangeAt(0).getBoundingClientRect().bottom)).toBeLessThanOrEqual(322);
});

test('desktop editor keeps focus and fits above a reported onscreen keyboard',async({page})=>{
  await page.addInitScript(()=>{
    const keyboard=Object.assign(new EventTarget(),{boundingRect:new DOMRect()});
    Object.defineProperty(navigator,'virtualKeyboard',{value:keyboard});
  });
  await page.goto('/');
  await page.evaluate(()=>{
    const host=document.createElement('div');
    host.className='app';
    host.style.cssText='position:fixed;inset:0;bottom:auto;z-index:1000';
    host.innerHTML='<div class="canvas"><textarea aria-label="Desktop source fixture"></textarea></div>';
    document.body.append(host);
    host.querySelector('textarea')!.focus({preventScroll:true});
  });
  const field=page.getByRole('textbox',{name:'Desktop source fixture'});
  await field.fill('Draft');
  await expect(page.locator('html')).not.toHaveAttribute('data-keyboard-open','');
  const keyboard=async(open:boolean)=>page.evaluate(open=>{
    const kb=(navigator as Navigator&{virtualKeyboard:EventTarget&{boundingRect:DOMRect}}).virtualKeyboard;
    kb.boundingRect=open?new DOMRect(0,350,innerWidth,innerHeight-350):new DOMRect();
    kb.dispatchEvent(new Event('geometrychange'));
  },open);
  await keyboard(true);
  await expect.poll(async()=>{const box=(await field.boundingBox())!;return box.y+box.height;},{timeout:2500}).toBeLessThanOrEqual(350);
  await expect(field).toBeFocused();
  await page.keyboard.type(' intact');
  await keyboard(false);
  await expect(page.locator('html')).not.toHaveAttribute('data-keyboard-open','');
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('Draft intact');
});
