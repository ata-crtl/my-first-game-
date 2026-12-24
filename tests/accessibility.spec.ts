import { test, expect, open, go, startPaper, fillQuestion } from './support';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

// Automated WCAG 2.2 A/AA checks (axe-core) on every page, the paper form and its dialogs.
const scan = async (page: Page, where: string) => {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(r.violations.map(v => `${where}: ${v.id} – ${v.help} (${v.nodes.map(n => n.target.join(' ')).slice(0, 3).join(', ')})`)).toEqual([]);
};

test.describe('Accessibility', () => {
  test.use({ seeded: true });

  for (const route of ['overview', 'focus', 'papers', 'topics', 'redo', 'progress', 'plan', 'subjects']) {
    test(`${route} page`, async ({ page }) => {
      await open(page, route);
      await page.waitForTimeout(400);
      await scan(page, route);
    });
  }

  test('a paper, the paper form and its dialogs', async ({ page }) => {
    await open(page, 'papers');
    await page.locator('tbody tr').first().click();
    await expect(page.getByText('Question by question')).toBeVisible();
    await scan(page, 'paper');
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    await fillQuestion(page, 0, { got: 1, max: 4 });
    await page.locator('#wp input[data-wp]').setInputFiles({ name: 'paper.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 x') });
    await expect(page.locator('#wp .wpf')).toHaveCount(1);
    await scan(page, 'paper form');
    await page.locator('.qrow .topic').first().click();
    await scan(page, 'topic picker');
    await page.keyboard.press('Escape');
    await page.click('[data-act=newSubj][data-ctx=ed]');
    await page.locator('dialog [data-r="1"]').click();
    await expect(page.locator('#ns-name')).toBeVisible();
    await scan(page, 'subject form');
  });
});
