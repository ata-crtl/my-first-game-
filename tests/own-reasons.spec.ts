import { test, expect, open, startPaper, fillQuestion, savePaper } from './support';
import type { Page } from '@playwright/test';

const row = (page: Page, i: number) => page.locator('.qrow').nth(i);
async function addOwn(page: Page, i: number, label: string, everySubject = false) {
  await row(page, i).locator('[data-act=addWhy]').click();
  const input = row(page, i).locator('[data-newwhy]');
  await expect(input).toBeFocused();
  await input.fill(label);
  if (everySubject) await row(page, i).locator('[data-whyall]').check();
  await input.press('Enter');
}

test.describe('Your own reasons for losing marks', () => {
  test('add one under a question: it is ticked, offered on every question, and counted', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    await fillQuestion(page, 0, { got: 1, max: 4 });
    await fillQuestion(page, 1, { got: 0, max: 3 });
    await addOwn(page, 0, 'Forgot to convert units');
    const own = row(page, 0).getByRole('button', { name: 'Forgot to convert units' });
    await expect(own).toHaveAttribute('aria-pressed', 'true');
    await expect(own).toBeFocused();
    await expect(page.locator('#toast')).toContainText('Added “Forgot to convert units”');
    // offered on the other question too, not ticked there
    await expect(row(page, 1).getByRole('button', { name: 'Forgot to convert units' })).toHaveAttribute('aria-pressed', 'false');
    await row(page, 1).getByRole('button', { name: 'Forgot to convert units' }).click();
    await savePaper(page);
    await expect(page.locator('#view .tag.red', { hasText: 'Forgot to convert units' })).toHaveCount(2);
    await expect(page.locator('.legend')).toContainText('Forgot to convert units');
    // its own entry in the Mistake filter
    await page.locator('nav.tabs a[href="#topics"]').click();
    await page.selectOption('select[data-filt=why]', { label: 'Forgot to convert units' });
    await expect(page.locator('.section', { hasText: 'The questions' }).locator('tbody tr')).toHaveCount(2);
  });

  test('it stays with its subject unless you choose every subject', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    await fillQuestion(page, 0, { got: 1, max: 4 });
    await addOwn(page, 0, 'Misused the formula sheet');
    await addOwn(page, 0, 'Panicked', true);
    await savePaper(page);
    await startPaper(page, 'Physics', 'Paper 1');
    await fillQuestion(page, 0, { got: 1, max: 4 });
    await expect(row(page, 0).getByRole('button', { name: 'Careless slip', exact: true })).toBeVisible();
    await expect(row(page, 0).getByRole('button', { name: 'Misused the formula sheet' })).toHaveCount(0);
    await expect(row(page, 0).getByRole('button', { name: 'Panicked' })).toHaveCount(1);
  });

  test('Escape cancels, empty names and copies of built-in reasons are handled', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    await fillQuestion(page, 0, { got: 1, max: 4 });
    await row(page, 0).locator('[data-act=addWhy]').click();
    await row(page, 0).locator('[data-newwhy]').press('Escape');
    await expect(row(page, 0).locator('.whyform')).toHaveCount(0);
    await expect(row(page, 0).locator('[data-act=addWhy]')).toBeFocused();
    await row(page, 0).locator('[data-act=addWhy]').click();
    await row(page, 0).locator('[data-act=saveWhy]').click();
    await expect(page.locator('#toast')).toContainText('Type your reason first');
    await row(page, 0).locator('[data-newwhy]').fill('careless slip');
    await row(page, 0).locator('[data-act=saveWhy]').click();
    await expect(page.locator('#toast')).toContainText('already there');
    await expect(row(page, 0).getByRole('button', { name: 'Careless slip', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(row(page, 0).locator('.whysub', { hasText: 'Your own' })).toHaveCount(0);
  });

  test('rename, move and remove them on the Subjects page', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    await fillQuestion(page, 0, { got: 1, max: 4 });
    await addOwn(page, 0, 'Fogot units');
    await addOwn(page, 0, 'Not used anywhere');
    await row(page, 0).getByRole('button', { name: 'Not used anywhere' }).click(); // untick it
    await savePaper(page);
    await page.locator('nav.tabs a[href="#subjects"]').click();
    const list = page.locator('.ownwhy');
    await expect(list.locator('.owr')).toHaveCount(2);
    const name = list.locator('input[data-rlabel]').first();
    await name.fill('Forgot units'); await name.press('Tab');
    await expect(page.locator('#toast')).toContainText('Renamed');
    await list.locator('select[data-rscope]').first().selectOption('');
    await expect(page.locator('#toast')).toContainText('Offered in every subject');
    // an unused one goes completely; a used one just stops being offered
    await list.getByRole('button', { name: 'Remove Not used anywhere' }).click();
    await expect(page.locator('dialog')).toContainText("won't be offered");
    await page.locator('dialog [data-r="1"]').click();
    await expect(list.locator('.owr')).toHaveCount(1);
    await list.getByRole('button', { name: 'Remove Forgot units' }).click();
    await expect(page.locator('dialog')).toContainText('ticked on 1 question');
    await page.locator('dialog [data-r="1"]').click();
    await expect(page.locator('.ownwhy')).toHaveCount(0);
    // the logged question keeps it
    await page.locator('nav.tabs a[href="#papers"]').click();
    await page.locator('tbody tr').first().click();
    await expect(page.locator('#view .tag.red', { hasText: 'Forgot units' })).toHaveCount(1);
    // and it isn't offered for new questions
    await startPaper(page, 'Physics', 'Paper 1');
    await fillQuestion(page, 0, { got: 1, max: 4 });
    await expect(row(page, 0).getByRole('button', { name: 'Careless slip', exact: true })).toBeVisible();
    await expect(row(page, 0).getByRole('button', { name: 'Forgot units' })).toHaveCount(0);
  });

  test('Claude can choose your own reasons too', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    await fillQuestion(page, 0, { got: 1, max: 4 });
    await addOwn(page, 0, 'Rushed it');
    await page.evaluate(() => { (window as any).__calls = []; });
    await row(page, 0).locator('[data-act=explainQ]').click();
    await expect.poll(() => page.evaluate(() => (window as any).__calls.length)).toBeGreaterThan(0);
    const prompt = await page.evaluate(() => (window as any).__calls[0].input);
    expect(prompt).toMatch(/own_[a-z0-9]+ = Rushed it/);
  });
});
