import { test, expect, open, go, startPaper, fillQuestion, savePaper } from './support';

test.describe('Backup and restore', () => {
  test('a backup restores papers, your own subjects, targets and focus time into a fresh tracker', async ({ page, context, browser }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.clock.install({ time: new Date('2026-12-23T16:00:00') });
    await open(page, 'subjects');
    // Your own subject, a target grade, an extra topic …
    await page.locator('.band [data-act=newSubj]').click();
    await page.fill('#ns-name', 'Geography');
    await page.locator('#ns-papers [data-pf=name]').fill('Paper 1 Living with the physical environment');
    await page.locator('#ns-papers [data-pf=max]').fill('88');
    await page.fill('#ns-topics', 'Tectonic hazards');
    await page.click('#ns-save');
    await page.selectOption('select[data-target=maths]', '9');
    await page.fill('[data-newtopic=maths]', 'Proof by exhaustion');
    await page.locator('[data-act=addTopic][data-s=maths]').click();
    // … a paper for it, and a focus session.
    await startPaper(page, 'Geography', 'Paper 1');
    await fillQuestion(page, 0, { topic: 'Tectonic hazards', search: 'Tecton', got: 4, max: 9 });
    await savePaper(page);
    await go(page, 'focus');
    await page.click('#tgo');
    await page.clock.fastForward('25:05');
    await go(page, 'subjects');
    await page.click('[data-act=copyBackup]');
    await expect(page.locator('#toast')).toContainText('Backup copied');
    const backup = await page.evaluate(() => navigator.clipboard.readText());
    expect(JSON.parse(backup).papers).toHaveLength(1);

    // A brand-new tracker (another device, or the self-hosted one).
    const fresh = await (await browser.newContext()).newPage();
    await fresh.addInitScript('window.__deskMode = "none"');
    await fresh.addInitScript({ path: require('path').join(__dirname, 'fixtures', 'claude-mock.js') });
    await open(fresh, 'subjects');
    await fresh.fill('#restore', backup);
    await fresh.click('[data-act=restore]');
    await fresh.locator('dialog [data-r="1"]').click();
    await expect(fresh.locator('#toast')).toContainText('Restored');
    await expect(fresh.locator('.card[data-s^="c_"] h3')).toHaveText('Geography');
    await expect(fresh.locator('select[data-target=maths]')).toHaveValue('9');
    await expect(fresh.locator('.card[data-s=maths]')).toContainText('+ 1 of your own');
    await go(fresh, 'papers');
    await expect(fresh.locator('tbody tr').first()).toContainText('Geography');
    await go(fresh, 'focus');
    await expect(fresh.locator('#view')).toContainText('25');
  });

  test('restoring something that isn’t a backup is refused', async ({ page }) => {
    await open(page, 'subjects');
    await page.fill('#restore', 'hello');
    await page.click('[data-act=restore]');
    await expect(page.locator('#toast')).toContainText("doesn't look like a backup");
    await page.fill('#restore', '{"papers": [{"id": "../../evil", "subjectId": "maths"}]}');
    await page.click('[data-act=restore]');
    await expect(page.locator('#toast')).toContainText('No papers found');
  });
});
