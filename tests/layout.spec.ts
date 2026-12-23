import { test, expect, open, go } from './support';

const ROUTES = ['overview', 'focus', 'log', 'papers', 'topics', 'redo', 'progress', 'plan', 'subjects'];

for (const [name, size] of [['phone', { width: 390, height: 844 }], ['tablet (Tab S10 FE+ upright)', { width: 800, height: 1280 }], ['tablet (Tab S10 FE+ sideways)', { width: 1280, height: 800 }]] as const) {
  test.describe(`On a ${name}`, () => {
    test.use({ seeded: true, viewport: size, hasTouch: true });

    test('no page scrolls sideways', async ({ page }) => {
      await open(page);
      for (const r of ROUTES) {
        await go(page, r);
        const [w, vw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
        expect(w, `${r} is ${w}px wide on a ${vw}px screen`).toBeLessThanOrEqual(vw);
      }
    });
  });
}

test.describe('Interaction', () => {
  test.use({ seeded: true });

  test('page text can’t be selected, but form fields can', async ({ page }) => {
    await open(page, 'subjects');
    expect(await page.locator('#view h1').evaluate(e => getComputedStyle(e).userSelect)).toBe('none');
    expect(await page.locator('#restore').evaluate(e => getComputedStyle(e).userSelect)).toBe('text');
    await page.locator('#view h1').dblclick();
    expect(await page.evaluate(() => String(getSelection()))).toBe('');
  });

  test('the tabs work from the keyboard', async ({ page }) => {
    await open(page);
    await page.locator('#tabs a[href="#papers"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#view h1')).toHaveText('Your papers');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('href'))).toBe('#topics');
  });

  test('animations stop when the device asks for reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 'focus');
    await page.waitForTimeout(800);
    const running = await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && Number(a.effect?.getTiming().iterations) === Infinity).length);
    expect(running).toBe(0);
  });
});
