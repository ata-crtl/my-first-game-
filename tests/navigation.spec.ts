import { test, expect, open, go } from './support';

const PAGES: [string, string | RegExp][] = [
  ['overview', /costing you the most marks/], ['focus', /./], ['papers', 'Your papers'], ['topics', /./],
  ['redo', 'Redo list'], ['progress', 'Progress over time'], ['plan', 'Revision plan'], ['subjects', 'Subjects'],
];

test.describe('Every page', () => {
  test.use({ seeded: true });

  for (const [route, heading] of PAGES) {
    test(`${route} opens with its heading and the right tab marked`, async ({ page }) => {
      await open(page, route);
      await expect(page.locator('#view h1').first()).toContainText(heading);
      await expect(page.locator(`#tabs a[href="#${route}"]`)).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('#tabs a[aria-current=page]')).toHaveCount(1);
    });
  }

  test('tabs, back and forward move between pages', async ({ page }) => {
    await open(page);
    await page.locator('#tabs a[href="#papers"]').click();
    await expect(page.locator('#view h1')).toHaveText('Your papers');
    await page.locator('#tabs a[href="#redo"]').click();
    await expect(page.locator('#view h1')).toHaveText('Redo list');
    await page.goBack();
    await expect(page.locator('#view h1')).toHaveText('Your papers');
    await page.goForward();
    await expect(page.locator('#view h1')).toHaveText('Redo list');
  });

  test('an unknown paper link says so instead of breaking', async ({ page }) => {
    await open(page, 'paper-does-not-exist');
    await expect(page.locator('#view h1')).toHaveText('Paper not found');
    await expect(page.getByRole('link', { name: 'Back to papers' })).toBeVisible();
  });

  test('the redo tab shows how many questions are waiting', async ({ page }) => {
    await open(page);
    await expect(page.locator('#tabs a[href="#redo"] .ct')).toHaveText(/^\d+$/);
  });
});

test.describe('Without the Claude runtime', () => {
  test.use({ claude: false });

  test('saves on this device and hides the Claude features', async ({ page }) => {
    await open(page);
    await expect(page.locator('#sync')).toContainText('Saved on this device only');
    await page.locator('header').getByRole('link', { name: 'Log a paper' }).click();
    await page.locator('#ed button.chip', { hasText: 'Maths' }).click();
    await page.locator('[data-act=dpaper]').first().click();
    await expect(page.locator('[data-act=fillQs]')).toBeHidden();
    await expect(page.locator('[data-act=findBounds]')).toBeHidden();
    await go(page, 'plan');
    await expect(page.locator('[data-act=plan]')).toHaveCount(0);
  });
});
