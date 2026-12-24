import { test, expect, open, go, startPaper, fillQuestion, savePaper } from './support';

test.describe('Subjects', () => {
  test('add your own subject while logging, log it, then edit it safely', async ({ page }) => {
    await open(page);
    await page.locator('header').getByRole('link', { name: 'Log a paper' }).click();
    await page.click('[data-act=newSubj][data-ctx=ed]');
    await expect(page.locator('#ns-name')).toBeFocused();
    await page.fill('#ns-name', 'History');
    await page.fill('#ns-board', 'AQA');
    await page.fill('#ns-code', '8145');
    const row = (i: number) => page.locator('#ns-papers .prow').nth(i);
    await row(0).locator('[data-pf=name]').fill('Paper 1 Understanding the modern world');
    await row(0).locator('[data-pf=max]').fill('84');
    await row(0).locator('[data-pf=mins]').fill('120');
    await page.click('#ns-addp');
    await row(1).locator('[data-pf=name]').fill('Paper 2 Shaping the nation');
    await page.fill('#ns-topics', 'Germany 1890–1945\nConflict and tension 1918–1939');
    await page.click('#ns-save');
    await expect(page.locator('#ed button.chip[aria-pressed=true]')).toHaveText('History');
    await expect(page.locator('[data-act=dpaper]')).toHaveCount(2);
    await page.locator('[data-act=dpaper]').first().click();
    await fillQuestion(page, 0, { topic: 'Germany 1890–1945', search: 'Germany', got: 3, max: 8, why: ['g_detail'] });
    await savePaper(page);

    await go(page, 'subjects');
    const card = page.locator('.card[data-s^="c_"]');
    await expect(card.locator('h3')).toHaveText('History');
    await expect(card).toContainText('AQA 8145');
    await card.locator('[data-act=editSubj]').click();
    // The paper you've logged can be renamed but not removed.
    await expect(row(0)).toContainText('logged');
    await expect(row(0).locator('[data-rm]')).toHaveCount(0);
    await row(0).locator('[data-pf=name]').fill('Paper 1: Modern world');
    await row(1).locator('[data-rm]').click();
    await page.click('#ns-save');
    await expect(card.locator('ul')).toHaveText(/Paper 1: Modern world – 84 marks, 120 min/);
    await expect(card.locator('li')).toHaveCount(1);
    await go(page, 'papers');
    await expect(page.locator('tbody tr').first()).toContainText('History');
    await expect(page.locator('tbody tr').first()).toContainText('Paper 1');
  });

  test('duplicate names are refused and your own subjects can be deleted', async ({ page }) => {
    await open(page, 'subjects');
    await page.locator('.band [data-act=newSubj]').click();
    await page.fill('#ns-name', 'physics');
    await page.click('#ns-save');
    await expect(page.locator('#toast')).toContainText('You already have a subject called physics');
    await page.fill('#ns-name', 'Spanish');
    await page.click('#ns-save');
    const card = page.locator('.card[data-s^="c_"]');
    await expect(card.locator('h3')).toHaveText('Spanish');
    await card.locator('[data-act=delSubj]').click();
    await page.locator('dialog [data-r="1"]').click();
    await expect(page.locator('.card[data-s^="c_"]')).toHaveCount(0);
  });

  test('target grades and extra topics are kept; hidden subjects leave the paper form', async ({ page }) => {
    await open(page, 'subjects');
    await page.selectOption('select[data-target=maths]', '8');
    await page.fill('[data-newtopic=maths]', 'Proof by exhaustion');
    await page.locator('[data-act=addTopic][data-s=maths]').click();
    await expect(page.locator('.card[data-s=maths]')).toContainText('+ 1 of your own');
    await page.locator('.card[data-s=business] [data-act=toggleHide]').click();
    await expect(page.locator('.card[data-s=business] .tag')).toHaveText('Hidden');
    await page.locator('header').getByRole('link', { name: 'Log a paper' }).click();
    await expect(page.locator('#ed button.chip', { hasText: 'Business' })).toHaveCount(0);
    await go(page, 'subjects');
    await expect(page.locator('select[data-target=maths]')).toHaveValue('8');
    await page.locator('.card[data-s=business] [data-act=toggleHide]').click();
    await expect(page.locator('.card[data-s=business] .tag')).toHaveCount(0);
  });
});

test.describe('Focus timer and study streak', () => {
  test('a 25-minute session counts, and the header shows the running timer', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-23T16:00:00') });
    await open(page, 'focus');
    await page.selectOption('#tsubj', 'maths');
    await page.fill('#ttopic', 'Circle theorems');
    await page.click('#tgo');
    await page.clock.fastForward('10:00');
    await page.locator('#tabs a[href="#overview"]').click();
    await expect(page.locator('#tchip')).toBeVisible();
    await page.click('#tchip');
    await page.clock.fastForward('15:05');
    await expect(page.locator('.stats4 .stat b').first()).toHaveText('25');
    const sessions = await page.evaluate(() => [...(window as any).__store.entries()].filter(([k]: [string]) => k.includes('/lists/focus/')).flatMap(([, v]: any) => Object.values(v.sessions)));
    expect(sessions).toEqual([expect.objectContaining({ mins: 25, subjectId: 'maths', topic: 'Circle theorems' })]);
  });

  test('a timed paper ends by offering to log it', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-23T16:00:00') });
    await open(page, 'focus');
    await page.click('[data-act=tmode][data-m=paper]');
    await page.selectOption('#tpaper', 'maths|p4');
    await expect(page.locator('#ftime')).toHaveText('1:30:00');
    await page.click('#tgo');
    await page.clock.fastForward('01:30:10');
    await page.getByText('Mark it and log it').click();
    await expect(page.locator('#ed button.chip[aria-pressed=true]:is([data-act=dsubj], [data-act=dpaper])')).toHaveText(['Maths', /Paper 4/]);
  });

  test('the streak grows day by day and resets after a missed day', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-20T18:00:00') });
    await open(page);
    // Visible from day one, so you know it's there.
    await expect(page.locator('#streakb')).toBeVisible();
    await expect(page.locator('#streakb b')).toHaveText('0');
    await expect(page.locator('.streakcard')).toContainText('No study streak yet');
    await expect(page.locator('.streakcard .sdays li')).toHaveCount(7);
    const logOne = async () => {
      await startPaper(page, 'Maths', 'Paper 4');
      await fillQuestion(page, 0, { got: 1, max: 2 });
      await savePaper(page);
    };
    await logOne();
    await expect(page.locator('#streakb')).toContainText('1');
    await page.clock.setSystemTime(new Date('2026-12-21T18:00:00'));
    await go(page, 'papers');
    await expect(page.locator('#streakb')).toHaveClass(/cold/);
    await logOne();
    await go(page, 'overview');
    await expect(page.locator('.streakcard')).toContainText('2 days study streak');
    await expect(page.locator('.streakcard')).toContainText('Done for today');
    await expect(page.locator('.streakcard .sdays li.on')).toHaveCount(2);
    await expect(page.locator('.streakcard .sdays li.today')).toHaveClass(/on/);
    await page.clock.setSystemTime(new Date('2026-12-23T18:00:00'));
    await go(page, 'papers');
    await go(page, 'overview');
    await expect(page.locator('.streakcard')).toContainText('No study streak yet');
    await expect(page.locator('.streakcard')).toContainText('best 2');
    await expect(page.locator('#streakb b')).toHaveText('0');
    await go(page, 'focus');
    await expect(page.locator('.stats4')).toContainText('0day study streak');
  });
});
