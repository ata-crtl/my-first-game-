import { test, expect, open, go, startPaper, fillQuestion, savePaper } from './support';

test.describe('Topics and why marks were lost', () => {
  test('search finds topics by other names, best match first', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4');
    await page.locator('.qrow .topic').first().click();
    for (const [term, expected] of [['kinematics', 'Kinematics (speed, velocity & acceleration)'], ['suvat', 'Kinematics (speed, velocity & acceleration)'], ['sohcahtoa', 'Trigonometry (SOHCAHTOA)']]) {
      await page.fill('#pq', term);
      await expect(page.locator('#plist button[data-t]').first()).toHaveAttribute('data-t', expected);
    }
    // "Add as a new topic" comes after the matches, so Enter picks a real topic.
    await page.fill('#pq', 'kinematics');
    await expect(page.locator('#plist button.new')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(page.locator('.qrow .topic').first()).toHaveText('Kinematics (speed, velocity & acceleration)');
  });

  test('a topic that isn’t listed can be added, and comes back next time', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4');
    await page.locator('.qrow .topic').first().click();
    await page.fill('#pq', 'Speed–time area under graph');
    await page.keyboard.press('Enter');
    await expect(page.locator('.qrow .topic').first()).toHaveText('Speed–time area under graph');
    await page.click('#addQ');
    await page.locator('.qrow .topic').nth(1).click();
    await expect(page.locator('#plist')).toContainText('Speed–time area under graph');
    await page.locator('#plist button[data-t="Speed–time area under graph"]').first().click();
    await page.locator('.qrow .topic').nth(1).click();
    await page.locator('#plist button[data-t=""]').click();
    await expect(page.locator('.qrow .topic').nth(1)).toHaveText('Choose topic');
    // It's kept as your own topic for future papers too.
    await go(page, 'subjects');
    await expect(page.locator('.card[data-s=maths]')).toContainText('+ 1 of your own');
  });

  test('each subject offers its own specific reasons', async ({ page }) => {
    await open(page);
    for (const [subject, paper, reason] of [['Maths', 'Paper 4', "Didn't show working"], ['Physics', 'Paper 1', 'Units missing or wrong'], ['English Literature', 'Paper 1', 'Missing context (AO3)'], ['Computer Science', 'Paper 1', 'Trace table slip'], ['Business', 'Paper 1', "Didn't apply it to the case study"]]) {
      await startPaper(page, subject, paper);
      if (await page.locator('dialog[open]').count()) await page.locator('dialog [data-r="1"]').click();
      const row = await fillQuestion(page, 0, { got: 1, max: 4 });
      await expect(row.locator('.why b')).toHaveText('Lost 3 – why? (optional)');
      await expect(row.locator('.whysub')).toContainText(subject);
      await expect(row.locator('[data-act=why]', { hasText: reason })).toBeVisible();
      await page.click('[data-act=discard]');
      if (await page.locator('dialog[open]').count()) await page.locator('dialog [data-r="1"]').click();
    }
  });

  test('specific reasons count towards the charts and fill the redo list', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    const row = await fillQuestion(page, 0, { topic: 'Circle theorems', got: 0, max: 5, why: ['m_formula'] });
    await row.locator('[data-act=more]').click();
    await expect(row.locator('[data-f=redo]')).toBeChecked();
    await fillQuestion(page, 1, { topic: 'Fractions', got: 1, max: 3, why: ['m_arith'] });
    await savePaper(page);
    await expect(page.locator('.tall')).toHaveAttribute('aria-label', /Didn't know it 71%, Careless slip 29%/);
    await expect(page.locator('#view')).toContainText('Most common specific mistakes: Forgot the formula (5 marks) · Arithmetic or sign slip (2 marks)');
    await go(page, 'redo');
    await expect(page.locator('.redo')).toHaveCount(1);
  });
});

test.describe('Analysis pages', () => {
  test.use({ seeded: true });

  test('overview ranks what to fix first', async ({ page }) => {
    await open(page);
    await expect(page.locator('#view h1')).toHaveText('Circle theorems is costing you the most marks');
    await expect(page.locator('.figs .fig').first()).toContainText('4papers logged');
    await expect(page.locator('.fixrow').first()).toContainText('Circle theorems');
    await expect(page.locator('.insight').first()).not.toBeEmpty();
  });

  test('topics table lists every tagged topic, worst first, and filters by subject', async ({ page }) => {
    await open(page, 'topics');
    const first = page.locator('table.stack tbody tr').first();
    await expect(first).toContainText('Circle theorems');
    const all = await page.locator('table.stack tbody tr').count();
    await page.locator('#view .chip', { hasText: 'English Language' }).first().click();
    await expect(page.locator('table.stack tbody tr').first()).toContainText('P1 Q');
    expect(await page.locator('table.stack tbody tr').count()).toBeLessThan(all);
  });

  test('redo list: mark done, move back', async ({ page }) => {
    await open(page, 'redo');
    const before = await page.locator('.redo').count();
    expect(before).toBeGreaterThan(0);
    await page.locator('.redo [data-act=redoDone]').first().click();
    await expect(page.locator('#toast')).toContainText('marked as redone');
    await expect(page.locator('.redo [data-act=redoDone]')).toHaveCount(before - 1);
    await page.locator('#view .chip[data-k=redoDone][data-v="1"]').click();
    await page.locator('.redo [data-act=redoBack]').first().click();
    await page.locator('#view .chip[data-k=redoDone][data-v="0"]').click();
    await expect(page.locator('.redo [data-act=redoDone]')).toHaveCount(before);
  });

  test('progress draws the score chart', async ({ page }) => {
    await open(page, 'progress');
    await expect(page.locator('svg[data-chart] circle').first()).toBeVisible();
  });

  test('a paper page shows marks, grade and each question', async ({ page }) => {
    await open(page, 'papers');
    await page.locator('tbody tr').first().click();
    await expect(page.getByText('Question by question')).toBeVisible();
    await expect(page.locator('.figs')).toContainText('marks');
  });

  test('the revision plan is written, saved and can be rewritten', async ({ page }) => {
    await open(page, 'plan');
    await page.click('[data-act=plan]');
    await expect(page.locator('#view')).toContainText('Fix circle theorems and stop careless slips');
    await expect(page.locator('[data-act=plan]')).toHaveText('Write a new plan');
    const prompt = await page.evaluate(() => (window as any).__calls.find((c: any) => /revision plan/.test(c.input)).input);
    expect(prompt).toContain('Circle theorems');
  });
});
