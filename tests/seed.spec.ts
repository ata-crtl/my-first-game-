import { test, expect } from '@playwright/test';

// Starting point for the Playwright agents: a fresh tracker with nothing logged.
test.describe('GCSE paper tracker', () => {
  test('seed', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.getByRole('link', { name: 'Log your first paper' })).toBeVisible();
  });
});
