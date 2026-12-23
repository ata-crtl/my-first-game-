import { test as base, expect, type Page } from '@playwright/test';
import path from 'path';

export { expect };
const FIX = path.join(__dirname, 'fixtures');

type Options = {
  /** Load the claude.ai runtime stand-in (synced db, Claude, photos). false = "saved on this device" mode. */
  claude: boolean;
  /** Preload four sample papers (needs claude: true). */
  seeded: boolean;
  /** Errors the page logged; checked after every test. */
  pageErrors: string[];
};

export const test = base.extend<Options>({
  claude: [true, { option: true }],
  seeded: [false, { option: true }],
  pageErrors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await use(errors);
    expect(errors, 'errors logged by the page').toEqual([]);
  }, { auto: true }],
  page: async ({ page, claude, seeded }, use) => {
    await page.addInitScript('window.__deskMode = "none"');
    if (claude) await page.addInitScript({ path: path.join(FIX, 'claude-mock.js') });
    if (claude && seeded) await page.addInitScript({ path: path.join(FIX, 'seed-papers.js') });
    await use(page);
  },
});

/** Opens the tracker (optionally at a route) and waits until it has loaded. */
export async function open(page: Page, route = '') {
  await page.goto('/index.html' + (route ? '#' + route : ''));
  await expect(page.locator('#view .loading')).toHaveCount(0);
  if (await page.evaluate(() => !!(window as any).claude)) await expect(page.locator('#sync')).toContainText('Synced');
}

/** Goes to a route and waits for the page transition to settle. */
export async function go(page: Page, route: string) {
  await page.evaluate(r => { location.hash = r; }, route);
  await page.waitForFunction(r => (location.hash.slice(1) || 'overview') === r && !document.querySelector('#view .loading'), route);
  await page.waitForTimeout(350);
}

export type Q = { topic?: string; search?: string; got?: number; max?: number; why?: string[] };

/** Starts logging a paper: picks the subject and paper (and series year for a past paper). */
export async function startPaper(page: Page, subject: string, paper: string, year?: string) {
  await page.locator('header').getByRole('link', { name: 'Log a paper' }).click();
  await page.locator('#ed button.chip', { hasText: subject }).first().click();
  await page.locator('[data-act=dpaper]', { hasText: paper }).first().click();
  if (year) await page.selectOption('select[data-d=year]', year);
}

/** Fills question row i (0-based), adding rows as needed. */
export async function fillQuestion(page: Page, i: number, q: Q) {
  while (await page.locator('.qrow').count() <= i) await page.click('#addQ');
  const row = page.locator('.qrow').nth(i);
  if (q.topic) {
    await row.locator('.topic').click();
    await page.fill('#pq', q.search ?? q.topic.slice(0, 8));
    await page.locator(`#plist button[data-t="${q.topic}"]`).click();
  }
  if (q.got != null) await row.locator('[data-f=got]').fill(String(q.got));
  if (q.max != null) await row.locator('[data-f=max]').fill(String(q.max));
  for (const r of q.why || []) await row.locator(`[data-act=why][data-r="${r}"]`).click();
  return row;
}

export async function savePaper(page: Page) {
  await page.click('[data-act=save]');
  await expect(page.getByText('Question by question').or(page.getByText('Logged as a total score only'))).toBeVisible();
}

/** Grade boundaries for a 100-mark paper. */
export async function setBounds(page: Page, b: Record<string, number>) {
  for (const [g, v] of Object.entries(b)) await page.fill(`[data-b="${g}"]`, String(v));
}
