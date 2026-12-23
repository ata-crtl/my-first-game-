import { test, expect, open, go, startPaper, fillQuestion } from './support';
import type { Page } from '@playwright/test';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const calls = (page: Page, re: RegExp) => page.evaluate(src => (window as any).__calls.filter((c: any) => new RegExp(src).test(c.input)), re.source);

test.describe('Claude features', () => {
  test('find a question online: links, topic and marks to use', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    const row = page.locator('.qrow').first();
    await row.locator('[data-act=more]').click();
    await row.locator('[data-act=findQ]').click();
    await expect(row.locator('.aiq')).toContainText('Q7 asks for an angle');
    await expect(row.locator('.aiq a[href="https://www.ocr.org.uk/ms.pdf"]')).toHaveText('Mark scheme');
    // Claude's words are shown as text, never as page code.
    await expect(row.locator('.aiq .note')).toHaveText('<b>not html</b>');
    await expect(row.locator('.aiq .note b')).toHaveCount(0);
    await row.locator('[data-use-topic]').click();
    await expect(row.locator('.topic')).toHaveText('Circle theorems');
    await row.locator('[data-use-max]').click();
    await expect(row.locator('[data-f=max]')).toHaveValue('4');
    const [c] = await calls(page, /Find this past exam paper/);
    expect(c.opts.webSearch).toBe(true);
  });

  test('unsafe links and markup from Claude are dropped', async ({ page }) => {
    await open(page);
    await page.evaluate(async () => {
      const s = await (window as any).claude.use('sample');
      s.json = async () => ({ questionPaperUrl: 'javascript:alert(1)', markSchemeUrl: 'http://insecure.example/ms.pdf', question: '<img src=x onerror="window.__xss=1">', topic: 'nope' });
    });
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    const row = page.locator('.qrow').first();
    await row.locator('[data-act=more]').click();
    await row.locator('[data-act=findQ]').click();
    await expect(row.locator('.aiq')).toContainText("couldn't find a direct link");
    await expect(row.locator('.aiq a[href^="javascript"], .aiq a[href^="http:"], .aiq img')).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).__xss)).toBeUndefined();
  });

  test('grade boundaries found by Claude can be filled in', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    await page.click('[data-act=findBounds]');
    await page.click('#usebd');
    await expect(page.locator('[data-b="9"]')).toHaveValue('78');
    await expect(page.locator('[data-b="4"]')).toHaveValue('25');
  });

  test('a photo is uploaded, shown, and read for its topic', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4');
    const row = page.locator('.qrow').first();
    await row.locator('[data-act=more]').click();
    await row.locator('input[data-photo=question]').setInputFiles({ name: 'q.png', mimeType: 'image/png', buffer: PNG });
    await expect(row.locator('.photos img')).toHaveCount(1);
    await row.locator('[data-act=tagPhoto]').click();
    await row.locator('.aiq [data-use-topic]').click();
    await expect(row.locator('.topic')).toHaveText('Circle theorems');
    const [c] = await calls(page, /Which topic from this list/);
    expect(c.opts.images).toHaveLength(1);
  });

  test('“Fill in the questions for me” lists the paper’s questions to check, then uses them', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4');
    await page.click('[data-act=fillQs]');
    await expect(page.locator('#qfill')).toContainText('Choose “Past paper” and its series year first');
    await page.selectOption('select[data-d=year]', '2023');
    await page.click('[data-act=fillQs]');
    await expect(page.locator('#qfill b')).toHaveText('Found 4 question parts, 14 marks (this paper is out of 100).');
    await page.click('#useqs');
    const rows = await page.locator('.qrow').evaluateAll(rs => rs.map(r => [(r.querySelector('.qn') as HTMLInputElement).value, (r.querySelector('[data-f=max]') as HTMLInputElement).value, r.querySelector('.topic')!.textContent]));
    // Made-up topics and impossible marks from Claude are dropped.
    expect(rows).toEqual([['1(a)', '2', 'Ratio'], ['1(b)', '3', 'Kinematics (speed, velocity & acceleration)'], ['2', '4', 'Choose topic'], ['3(a)', '5', 'Circle theorems']]);
  });

  test('“Let Claude work it out” ticks reasons and suggests a fix', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    const row = await fillQuestion(page, 0, { got: 1, max: 4 });
    await row.locator('[data-act=explainQ]').click();
    await expect(row.locator('.aiw')).toContainText('Next time: Write every step');
    await expect(row.locator('.aiw')).toContainText('Without a photo of your answer');
    const ticked = await row.locator('[data-act=why][aria-pressed=true]').evaluateAll(e => e.map(x => (x as HTMLElement).dataset.r));
    expect(ticked.sort()).toEqual(['careless', 'm_working']);
    await row.locator('[data-act=more]').click();
    await expect(row.locator('[data-f=note]')).toHaveValue('Write every step, even when it feels obvious.');
  });

  test('with a photo of your answer, Claude judges it against the mark scheme', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    const row = await fillQuestion(page, 0, { got: 1, max: 4 });
    await row.locator('[data-act=more]').click();
    await row.locator('input[data-photo=answer]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
    await expect(row.locator('.photos img')).toHaveCount(1);
    await row.locator('[data-act=explainQ]').click();
    await expect(row.locator('.aiw')).toContainText('From your answer and the mark scheme.');
  });

  test('Practise writes key points and questions for a weak topic', async ({ page }) => {
    await page.addInitScript({ path: require('path').join(__dirname, 'fixtures', 'seed-papers.js') });
    await open(page);
    await page.getByRole('button', { name: 'Practise it with Claude' }).click();
    await expect(page.locator('#aiout')).toContainText('MARK SCHEME');
    await page.click('#again');
    expect((await calls(page, /expert .* tutor/)).length).toBe(2);
  });

  test('when Claude is unavailable you get a clear message', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    for (const [code, msg] of [['rate_limited', 'usage limit'], ['refused', "couldn't help"], ['unavailable', 'try again']]) {
      await page.evaluate(c => { (window as any).__aiError = c; }, code);
      await page.click('[data-act=findBounds]');
      await expect(page.locator('#bdout')).toContainText(msg);
    }
  });
});
