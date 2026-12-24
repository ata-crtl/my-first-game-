import { test, expect, open } from './support';

// The seed has four papers: Maths Paper 4 (4 Nov), Maths Paper 5 (21 Nov), English Language Paper 1 (2 Dec)
// and a Chemistry mock (15 Dec). The clock is set to 23 Dec 2026 so the time filters are predictable.
test.use({ seeded: true });
test.beforeEach(async ({ page }) => { await page.clock.install({ time: new Date('2026-12-23T12:00:00') }); });

const rows = (page: any) => page.locator('table.stack tbody tr');

test.describe('Filter bar', () => {
  test('appears on Overview, Papers, Topics, Redo and Progress, with every pill unset', async ({ page }) => {
    for (const r of ['overview', 'papers', 'topics', 'redo', 'progress']) {
      await open(page, r);
      const bar = page.locator('.fbar');
      await expect(bar, r).toBeVisible();
      for (const k of ['s', 'paper', 'topic', 'why', 'kind', 'when']) await expect(bar.locator(`select[data-filt=${k}]`), `${r} ${k}`).toHaveCount(1);
      await expect(bar.locator('.fp.on')).toHaveCount(0);
      await expect(bar.locator('[data-act=fclearall]')).toHaveCount(0);
    }
  });

  test('subject filter changes the overview, and Clear all puts it back', async ({ page }) => {
    await open(page);
    await expect(page.locator('#view h1')).toHaveText('Circle theorems is costing you the most marks');
    await page.selectOption('select[data-filt=s]', 'chemistry');
    await expect(page.locator('.fp.on select[data-filt=s]')).toHaveValue('chemistry');
    await expect(page.locator('.fcount')).toHaveText('1 of 4 papers');
    await expect(page.locator('.figs .fig').first()).toContainText('1matching papers');
    await expect(page.locator('#view h1')).not.toContainText('Circle theorems');
    await expect(page.locator('.cards .card')).toHaveCount(1);
    await page.click('[data-act=fclearall]');
    await expect(page.locator('#view h1')).toHaveText('Circle theorems is costing you the most marks');
    await expect(page.locator('.fp.on')).toHaveCount(0);
  });

  test('choosing a paper also chooses its subject, and only that paper is listed', async ({ page }) => {
    await open(page, 'papers');
    await expect(rows(page)).toHaveCount(4);
    await page.selectOption('select[data-filt=paper]', 'maths|p5');
    await expect(page.locator('select[data-filt=s]')).toHaveValue('maths');
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText('Paper 5');
    // changing subject drops a paper from another subject
    await page.selectOption('select[data-filt=s]', 'englang');
    await expect(page.locator('select[data-filt=paper]')).toHaveValue('');
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText('English Language');
  });

  test('topic filter: papers that tested it, its questions, and its own progress line', async ({ page }) => {
    await open(page, 'topics');
    await page.selectOption('select[data-filt=topic]', 'maths|Circle theorems');
    await expect(rows(page).first()).toContainText('Circle theorems');
    const qs = page.locator('.section', { hasText: 'The questions' });
    await expect(qs.locator('tbody tr')).toHaveCount(3);
    await expect(qs).toContainText('3 questions on Circle theorems');
    await page.locator('nav.tabs a[href="#papers"]').click();
    await expect(rows(page)).toHaveCount(2);
    await expect(rows(page).first()).toContainText('1 matching question');
    await page.locator('nav.tabs a[href="#progress"]').click();
    await expect(page.locator('.band .lede')).toContainText('Your score on Circle theorems');
    await expect(page.locator('svg[data-chart]')).toHaveCount(1);
    await page.locator('details summary', { hasText: 'Show as a table' }).click();
    // Paper 4: 1/4 + 0/3 = 14%; Paper 5: 2/4 = 50%
    await expect(page.locator('details tbody tr')).toHaveCount(2);
    await expect(page.locator('details tbody tr').nth(0)).toContainText('14%');
    await expect(page.locator('details tbody tr').nth(1)).toContainText('50%');
  });

  test('mistake filter narrows topics and the redo list', async ({ page }) => {
    await open(page, 'redo');
    const before = await page.locator('.redo').count();
    await page.selectOption('select[data-filt=why]', 'knowledge');
    const after = await page.locator('.redo').count();
    expect(after).toBeGreaterThan(0);
    expect(after).toBeLessThanOrEqual(before);
    for (const t of await page.locator('.redo').allTextContents()) expect(t).toContain("Didn't know it");
    await page.locator('nav.tabs a[href="#topics"]').click();
    await expect(page.locator('.section', { hasText: 'The questions' })).toContainText('that lost marks to “Didn\'t know it”');
  });

  test('type and time filters', async ({ page }) => {
    await open(page, 'papers');
    await page.selectOption('select[data-filt=kind]', 'mock');
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText('Chemistry');
    await page.click('[data-act=fclear][data-k=kind]');
    await expect(rows(page)).toHaveCount(4);
    await page.selectOption('select[data-filt=when]', '14');
    await expect(rows(page)).toHaveCount(1);   // only the 15 Dec mock
    await page.selectOption('select[data-filt=when]', '30');
    await expect(rows(page)).toHaveCount(2);   // 2 Dec and 15 Dec
    await page.selectOption('select[data-filt=when]', '91');
    await expect(rows(page)).toHaveCount(4);
  });

  test('nothing matching shows a way out', async ({ page }) => {
    await open(page);
    await page.selectOption('select[data-filt=s]', 'maths');
    await page.selectOption('select[data-filt=when]', '14');
    await expect(page.locator('#view h1')).toHaveText('Nothing matches these filters');
    await page.locator('#view .btn[data-act=fclearall]').click();
    await expect(page.locator('#view h1')).toHaveText('Circle theorems is costing you the most marks');
  });

  test('the filter follows you between pages and is remembered', async ({ page }) => {
    await open(page, 'topics');
    await page.selectOption('select[data-filt=s]', 'maths');
    for (const r of ['overview', 'papers', 'redo', 'progress']) {
      await page.locator(`nav.tabs a[href="#${r}"]`).click();
      await expect(page.locator('select[data-filt=s]'), r).toHaveValue('maths');
    }
    await page.reload(); await open(page, 'papers');
    await expect(page.locator('select[data-filt=s]')).toHaveValue('maths');
    await expect(rows(page)).toHaveCount(2);
  });

  test('a subject card on the overview opens its topics', async ({ page }) => {
    await open(page);
    await page.locator('.cards .card', { hasText: 'English Language' }).click();
    await expect(page).toHaveURL(/#topics$/);
    await expect(page.locator('select[data-filt=s]')).toHaveValue('englang');
    await expect(rows(page).first()).toContainText('P1 Q');
  });
});
