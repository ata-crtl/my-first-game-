import { test, expect, open, go, startPaper, fillQuestion, savePaper, setBounds } from './support';
import type { Page } from '@playwright/test';

const labels = (page: Page) => page.locator('.qrow .qn').evaluateAll(els => els.map(e => (e as HTMLInputElement).value));

const BOUNDS = { 9: 78, 8: 68, 7: 58, 6: 47, 5: 36, 4: 25, 3: 19 };

test.describe('Logging a paper', () => {
  test('question by question, with boundaries, gives the score and grade', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    await fillQuestion(page, 0, { topic: 'Circle theorems', got: 1, max: 4, why: ['knowledge'] });
    await fillQuestion(page, 1, { topic: 'Fractions', got: 3, max: 3 });
    await fillQuestion(page, 2, { topic: 'Histograms', got: 2, max: 5, why: ['misread'] });
    await expect(page.locator('#tsc')).toHaveText('6 / 12');
    await expect(page.locator('#tpc')).toHaveText('50%');
    // Scaled to this paper: 6/12 of 100 marks still needs boundaries on the full 100.
    await setBounds(page, BOUNDS);
    await expect(page.locator('#sumwarn')).toContainText('this paper is out of 100');
    await savePaper(page);
    await expect(page.locator('.figs')).toContainText('6/12');
    await expect(page.locator('#view')).toContainText('Circle theorems');
    await go(page, 'papers');
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await expect(page.locator('tbody tr')).toContainText('Maths');
  });

  test('a full paper gets its 9–1 grade and the marks needed for the next one', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 5', '2022');
    await fillQuestion(page, 0, { topic: 'Fractions', got: 60, max: 100 });
    await setBounds(page, BOUNDS);
    await expect(page.locator('#tgr')).toHaveText('Grade 7');
    await expect(page.locator('#tnx')).toHaveText('8 more marks for an 8');
    await page.locator('.qrow [data-f=got]').first().fill('46');
    await expect(page.locator('#tgr')).toHaveText('Grade 5');
    await expect(page.locator('#tnx')).toHaveText('1 more mark for a 6');
    await savePaper(page);
    await expect(page.locator('.figs .gc')).toHaveText('5');
  });

  test('total-score-only papers', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 6', '2023');
    await page.click('[data-act=lmode][data-m=total]');
    await page.fill('input[data-d=total]', '71');
    await expect(page.locator('input[data-d=outOf]')).toHaveValue('100');
    await savePaper(page);
    await expect(page.getByText('Logged as a total score only')).toBeVisible();
    await expect(page.locator('.figs')).toContainText('71/100');
  });

  test('English papers start from the real question layout', async ({ page }) => {
    await open(page);
    await startPaper(page, 'English Language', 'Paper 1', '2023');
    const rows = page.locator('.qrow');
    await expect(rows).toHaveCount(6);
    const max = await rows.locator('[data-f=max]').evaluateAll(els => els.reduce((a, e) => a + Number((e as HTMLInputElement).value), 0));
    expect(max).toBe(80);
    await expect(rows.first().locator('.topic')).toHaveText('P1 Q1 – Retrieval');
  });

  test('marks over the maximum are flagged', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4');
    const row = await fillQuestion(page, 0, { got: 5, max: 3 });
    await expect(row.locator('[data-f=got]')).toHaveClass(/bad/);
    await row.locator('[data-f=got]').fill('2');
    await expect(row.locator('[data-f=got]')).not.toHaveClass(/bad/);
    await expect(row.locator('.lost')).toHaveText('−1');
  });

  test('you can’t save without a subject, a paper and some marks', async ({ page }) => {
    await open(page);
    await page.locator('header').getByRole('link', { name: 'Log a paper' }).click();
    await expect(page.locator('[data-act=save]')).toBeDisabled();
    await page.locator('#ed button.chip', { hasText: 'Physics' }).click();
    await page.click('[data-act=save]');
    await expect(page.locator('#toast')).toContainText('Pick which paper');
    await page.locator('[data-act=dpaper]').first().click();
    await page.click('[data-act=save]');
    await expect(page.locator('#toast')).toContainText('Add at least one question');
  });

  test('a deleted question can be brought back', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4');
    await fillQuestion(page, 0, { got: 1, max: 2 });
    await fillQuestion(page, 1, { got: 2, max: 2 });
    const row = page.locator('.qrow').nth(1);
    await row.locator('[data-act=more]').click();
    await row.locator('[data-act=delQ]').click();
    await expect(page.locator('.qrow')).toHaveCount(1);
    await page.locator('#toast [data-act=undo]').click();
    await expect(page.locator('.qrow')).toHaveCount(2);
  });

  test('an unfinished paper survives a reload and can be carried on or discarded', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Physics', 'Paper 1');
    await fillQuestion(page, 0, { got: 3, max: 4 });
    await page.waitForTimeout(400);
    await page.reload();
    await open(page);
    await expect(page.locator('.resume')).toContainText('You have an unsaved paper');
    await page.getByRole('link', { name: 'Carry on logging' }).click();
    await expect(page.locator('.qrow [data-f=got]').first()).toHaveValue('3');
    await page.click('[data-act=discard]');
    await page.locator('dialog [data-r="1"]').click();
    await expect(page.locator('.resume')).toHaveCount(0);
  });

  test('a saved paper can be edited and deleted, with undo', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Biology', 'Paper 1', '2023');
    await fillQuestion(page, 0, { got: 2, max: 6 });
    await savePaper(page);
    await page.getByRole('link', { name: 'Edit' }).click();
    await page.locator('.qrow [data-f=got]').first().fill('5');
    await savePaper(page);
    await expect(page.locator('.figs')).toContainText('5/6');
    await page.click('[data-act=delPaper]');
    await page.locator('dialog [data-r="1"]').click();
    await expect(page.locator('#view h1')).toHaveText('Your papers');
    await expect(page.locator('tbody tr')).toHaveCount(0);
    await page.locator('#toast [data-act=undo]').click();
    await expect(page.locator('tbody tr')).toHaveCount(1);
  });
});

test.describe('Logging only the questions you lost marks on', () => {
  test('the score is worked out from the marks lost, or your own total', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    await page.click('[data-act=lmode][data-m=wrong]');
    await expect(page.locator('[data-act=lmode][data-m=wrong]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('input[data-d=outOf]')).toHaveValue('100');
    await fillQuestion(page, 0, { topic: 'Circle theorems', got: 2, max: 5, why: ['knowledge'] });
    await fillQuestion(page, 1, { topic: 'Histograms', got: 1, max: 3 });
    await expect(page.locator('#tsc')).toHaveText('95 / 100');
    await expect(page.locator('#sumwarn')).toBeEmpty();
    await expect(page.locator('input[data-d=total]')).toHaveAttribute('placeholder', /^95 – worked out/);
    await setBounds(page, BOUNDS);
    await expect(page.locator('#tgr')).toHaveText('Grade 9');
    await page.fill('input[data-d=total]', '70');
    await expect(page.locator('#tsc')).toHaveText('70 / 100');
    await expect(page.locator('#tgr')).toHaveText('Grade 8');
    await page.fill('input[data-d=total]', '');
    await expect(page.locator('#tsc')).toHaveText('95 / 100');
    await savePaper(page);
    await expect(page.locator('#view h2', { hasText: 'Questions you lost marks on' })).toBeVisible();
    await expect(page.locator('.figs')).toContainText('95/100');
    // The questions still feed your weak topics and redo list.
    await go(page, 'overview');
    await expect(page.locator('#view h1')).toHaveText('Circle theorems is costing you the most marks');
    await go(page, 'redo');
    await expect(page.locator('.redo')).toHaveCount(1);
  });

  test('your choice is remembered, and English papers start empty in this mode', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4');
    await page.click('[data-act=lmode][data-m=wrong]');
    await page.click('[data-act=discard]');
    await startPaper(page, 'English Language', 'Paper 1');
    await expect(page.locator('[data-act=lmode][data-m=wrong]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.qrow')).toHaveCount(1);
    await page.click('[data-act=save]');
    await expect(page.locator('#toast')).toContainText('Add a question you lost marks on, or type your total');
    await page.fill('input[data-d=total]', '80');
    await savePaper(page);
    await expect(page.locator('.figs')).toContainText('80/80');
    await expect(page.locator('.band .lede')).toHaveText('Full marks – nothing to fix.');
  });
});

test.describe('Question numbering', () => {
  // The part button sits under its own question; only the latest question's, or the one you're in, shows.
  const part = (page: Page) => page.locator('#qlist .addpart.on button');

  test('OCR style: split into parts, next part, next question, add several', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4');
    await expect(page.locator('#addQ')).toHaveText('+ Question 2');
    await expect(page.locator('.addrow')).not.toContainText('Part');
    await expect(page.getByText('Fill in the questions for me')).toHaveCount(0);
    await expect(part(page)).toHaveText('+ Split 1 into parts (1a, 1b)');
    await part(page).click();
    expect(await labels(page)).toEqual(['1a', '1b']);
    await expect(page.locator('.qrow.part')).toHaveCount(2);
    await expect(part(page)).toHaveText('+ Part 1c');
    // It sits right under question 1's last part.
    expect(await page.locator('#qlist > *').evaluateAll(els => els.map(e => e.className.split(' ')[0]))).toEqual(['qrow', 'qrow', 'addpart']);
    await page.click('#addQ');
    await page.fill('#nq', '3');
    await page.click('[data-act=addMany]');
    expect(await labels(page)).toEqual(['1a', '1b', '2', '3', '4', '5']);
    await expect(part(page)).toHaveCount(1);
    await expect(part(page)).toHaveText('+ Split 5 into parts (5a, 5b)');
  });

  test('parts can be added to an earlier question, in the right place', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4');
    await page.fill('#nq', '4');
    await page.click('[data-act=addMany]');
    expect(await labels(page)).toEqual(['1', '2', '3', '4']);
    await page.locator('.qrow').nth(1).locator('[data-f=got]').focus();
    await expect(page.locator('#qlist .addpart.on')).toHaveCount(2);
    await page.getByRole('button', { name: '+ Split 2 into parts (2a, 2b)' }).click();
    await page.getByRole('button', { name: '+ Part 2c' }).click();
    expect(await labels(page)).toEqual(['1', '2a', '2b', '2c', '3', '4']);
    await expect(page.locator('#addQ')).toHaveText('+ Question 5');
  });

  test('AQA style: 01.1, 01.2 …', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Physics', 'Paper 1');
    expect(await labels(page)).toEqual(['01']);
    await part(page).click();
    await part(page).click();
    expect(await labels(page)).toEqual(['01.1', '01.2', '01.3']);
    await expect(page.locator('#addQ')).toHaveText('+ Question 02.1');
  });

  test('typing your own label updates the buttons', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4');
    await page.locator('.qrow .qn').first().fill('7(c)');
    await expect(part(page)).toHaveText('+ Part 7(d)');
    await expect(page.locator('.qrow').first()).toHaveClass(/part/);
  });
});

test.describe('Changing a saved paper', () => {
  test('tap a question on the paper page to change it there and then', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    await fillQuestion(page, 0, { got: 1, max: 4 });
    await page.click('#addQ');
    await fillQuestion(page, 1, { got: 2, max: 5 });
    await page.click('#addQ');
    await fillQuestion(page, 2, { got: 3, max: 3 });
    await savePaper(page);
    await expect(page.locator('.figs')).toContainText('6/12');
    await expect(page.getByText('Tap a question to change it.')).toBeVisible();
    await page.getByRole('row', { name: 'Change question 2' }).click();
    await expect(page).toHaveURL(/#edit-/);
    await expect(page.locator('#view h1')).toHaveText('Edit paper');
    const got = page.locator('.qrow').nth(1).locator('[data-f=got]');
    await expect(got).toBeFocused();
    await got.fill('4');
    await savePaper(page);
    await expect(page.locator('.figs')).toContainText('8/12');
  });

  test('questions can be opened from the keyboard, and Edit paper is easy to find', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Biology', 'Paper 1', '2023');
    await fillQuestion(page, 0, { got: 2, max: 6 });
    await savePaper(page);
    await expect(page.getByRole('link', { name: 'Edit paper' })).toBeVisible();
    await page.getByRole('row', { name: /^Change question/ }).first().focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#view h1')).toHaveText('Edit paper');
    await expect(page.locator('.qrow').first().locator('[data-f=got]')).toBeFocused();
  });
});

test('a reason chip on another question works first time, even as “+ Part” moves', async ({ page }) => {
  await open(page);
  await startPaper(page, 'Maths', 'Paper 4', '2023');
  await fillQuestion(page, 0, { got: 1, max: 4 });
  await fillQuestion(page, 1, { got: 0, max: 3 });
  await page.locator('.qrow').nth(0).locator('[data-f=got]').focus();
  const chip = page.locator('.qrow').nth(1).getByRole('button', { name: 'Misread question' });
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.qrow').nth(0).getByRole('button', { name: 'Careless slip', exact: true }).click();
  await expect(page.locator('.qrow').nth(0).getByRole('button', { name: 'Careless slip', exact: true })).toHaveAttribute('aria-pressed', 'true');
});
