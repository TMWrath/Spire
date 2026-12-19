import {test, expect} from './fixtures';

test('Home morph only runs when returning from another view', async ({page}) => {
  await page.setViewportSize({width:673, height:820});
  await page.goto('/');
  await page.getByLabel('Username',{exact:true}).fill('home-motion');
  await page.getByLabel('Password',{exact:true}).fill(crypto.randomUUID());
  await page.getByRole('button',{name:'Create Reliquary',exact:true}).click();
  const dashboard = page.locator('section.home-dashboard');
  const home = page.locator('.spire-nav-home');
  const mark = home.locator('svg path');
  await expect(dashboard).toBeVisible();
  const start = (await mark.getAttribute('d'))!;
  await home.click();
  expect(await mark.getAttribute('data-playing')).toBeNull();
  for (const reduce of [false, true]) {
    await page.emulateMedia({reducedMotion:reduce ? 'reduce' : 'no-preference'});
    await page.getByRole('button',{name:'Profile',exact:true}).click();
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await expect(dashboard).toHaveCount(0);
    await home.press('Enter');
    await expect(dashboard).toBeVisible();
    if (!reduce) {
      await expect(mark).toHaveAttribute('data-playing','1');
      await expect(mark).not.toHaveAttribute('d',start);
    } else expect(await mark.getAttribute('data-playing')).toBeNull();
    await expect(mark).toHaveAttribute('d',start);
    await expect(mark).not.toHaveAttribute('data-playing','1');
  }
});
