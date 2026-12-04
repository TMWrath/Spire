import {test, expect} from '@playwright/test';
import {readFileSync} from 'node:fs';

test('Wiki image/text sections stack image first on narrow screens and retain desktop ordering', async ({page}) => {
  const css = readFileSync('client/wiki-page.css', 'utf8');
  await page.setViewportSize({width: 390, height: 844});
  await page.setContent(`<style>${css}</style><main class="wiki-page"><div id="text-image" class="wiki-column-pair"><div class="wiki-column-text">Text</div><figure class="wiki-image-figure"><img alt="Image" width="100" height="80"><figcaption>Credit</figcaption></figure></div><div id="image-text" class="wiki-column-pair"><figure class="wiki-image-figure"><img alt="Image" width="100" height="80"><figcaption>Credit</figcaption></figure><div class="wiki-column-text">Text</div></div></main>`);
  for (const id of ['text-image', 'image-text']) {
    const figure = page.locator(`#${id} figure`), text = page.locator(`#${id} .wiki-column-text`);
    const imageBox = (await figure.boundingBox())!, textBox = (await text.boundingBox())!;
    expect(imageBox.y + imageBox.height).toBeLessThanOrEqual(textBox.y);
    await expect(figure.locator('figcaption')).toHaveText('Credit');
  }
  await page.setViewportSize({width: 1440, height: 900});
  for (const id of ['text-image', 'image-text']) {
    const image = (await page.locator(`#${id} figure`).boundingBox())!, text = (await page.locator(`#${id} .wiki-column-text`).boundingBox())!;
    expect(Math.abs(image.y - text.y)).toBeLessThan(2);
    if (id === 'text-image') expect(text.x).toBeLessThan(image.x);
    else expect(image.x).toBeLessThan(text.x);
  }
});
