import { test, expect, open, startPaper, fillQuestion, savePaper } from './support';

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test.describe('Attaching the whole paper', () => {
  test('one quiet line, then file tags you can open or remove', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    const wp = page.locator('#wp');
    await expect(wp.locator('.wpdrop')).toContainText('Attach the whole paper');
    await expect(wp.locator('.wpf')).toHaveCount(0);
    await wp.locator('input[data-wp]').setInputFiles([
      { name: 'Maths paper 4.pdf', mimeType: 'application/pdf', buffer: PDF },
      { name: 'page 1.png', mimeType: 'image/png', buffer: PNG },
    ]);
    await expect(wp.locator('.wpf')).toHaveCount(2);
    await expect(wp.locator('.wpdrop')).toHaveCount(0);
    await expect(wp.locator('.wpf').first()).toContainText('Maths paper 4.pdf');
    await expect(wp.locator('.wpf').first()).toContainText('PDF');
    await expect(wp.locator('.wpf').nth(1)).toContainText('Photo');
    await expect(wp.locator('.wpf a').first()).toHaveAttribute('href', /^\/_blob\//);
    await expect(wp.getByText('+ Add more')).toBeVisible();
    await wp.getByRole('button', { name: 'Remove page 1.png' }).click();
    await expect(wp.locator('.wpf')).toHaveCount(1);
    await fillQuestion(page, 0, { got: 1, max: 4 });
    await savePaper(page);
    await expect(page.locator('#view .wplist')).toContainText('The paper');
    await expect(page.locator('#view .wplist a')).toHaveText('Maths paper 4.pdf');
    await expect(page.locator('#view .wplist .x')).toHaveCount(1);
    await page.getByRole('link', { name: 'Edit' }).click();
    await expect(page.locator('#wp .wpf')).toHaveCount(1);
  });

  test('files can be dropped on it, and big or odd files are refused kindly', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Physics', 'Paper 1');
    const drop = (name: string, type: string, bytes: number) => page.evaluate(([n, t, b]) => {
      const dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array(b as number)], n as string, { type: t as string }));
      const z = document.querySelector('#wpdrop')!;
      z.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
      z.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, [name, type, bytes]);
    await drop('scan.pdf', 'application/pdf', 2048);
    await expect(page.locator('#wp .wpf')).toHaveText(/scan\.pdf/);
    await drop('huge.pdf', 'application/pdf', 26 * 1024 * 1024);
    await expect(page.locator('#toast')).toContainText('huge.pdf is over 25 MB');
    await drop('notes.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 100);
    await expect(page.locator('#toast')).toContainText("notes.docx isn't a PDF or a photo");
    await expect(page.locator('#wp .wpf')).toHaveCount(1);
  });

  test('discarding a new paper removes its uploaded files', async ({ page }) => {
    await open(page);
    await page.evaluate(async () => { const a = await (window as any).claude.use('assets'); const del = a.delete; (window as any).__deleted = []; a.delete = async (id: string) => { (window as any).__deleted.push(id); return del(id); }; });
    await startPaper(page, 'Maths', 'Paper 4');
    await page.locator('#wp input[data-wp]').setInputFiles({ name: 'p.pdf', mimeType: 'application/pdf', buffer: PDF });
    await expect(page.locator('#wp .wpf')).toHaveCount(1);
    await fillQuestion(page, 0, { got: 1, max: 2 });
    await page.click('[data-act=discard]');
    await page.locator('dialog [data-r="1"]').click();
    await expect.poll(() => page.evaluate(() => (window as any).__deleted.length)).toBe(1);
  });
});

test.describe('Without file storage', () => {
  test.use({ claude: false });
  test('the attach line doesn’t show', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4');
    await expect(page.locator('#wp .wpdrop')).toHaveCount(0);
  });

});

test.describe('Uploading to a saved paper', () => {
  test('a saved paper has Upload the PDF where Find this paper online was', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 4', '2023');
    await fillQuestion(page, 0, { got: 1, max: 4 });
    await savePaper(page);
    const up = page.locator('#view [data-act=pfilePick]');
    await expect(up).toHaveText('Upload the PDF');
    await expect(page.locator('#view .wplist')).toHaveCount(0);
    const chooser = page.waitForEvent('filechooser');
    await up.click();
    await (await chooser).setFiles([{ name: 'J560-04 June 2023.pdf', mimeType: 'application/pdf', buffer: PDF }, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }]);
    await expect(page.locator('#view .wplist .wpf')).toHaveCount(1);
    await expect(page.locator('#view .wplist')).toContainText('J560-04 June 2023.pdf');
    await expect(up).toHaveText('Add another file');
    // kept with the paper
    await page.locator('nav.tabs a[href="#papers"]').click();
    await page.locator('tbody tr').first().click();
    await expect(page.locator('#view .wplist .wpf')).toHaveCount(1);
    // and in the editor
    await page.getByRole('link', { name: 'Edit paper' }).click();
    await expect(page.locator('#wp .wpf')).toHaveCount(1);
  });

  test('on a saved paper, files can be dropped anywhere and removed after a check', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Physics', 'Paper 1');
    await fillQuestion(page, 0, { got: 2, max: 5 });
    await savePaper(page);
    await page.evaluate(() => {
      const dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array([37, 80, 68, 70])], 'scan.pdf', { type: 'application/pdf' }));
      const h1 = document.querySelector('#view h1')!;
      h1.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
      h1.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    });
    await expect(page.locator('#view .wplist .wpf')).toHaveCount(1);
    await expect(page.locator('#toast')).toContainText('Added to the paper');
    await page.getByRole('button', { name: 'Remove scan.pdf' }).click();
    await page.locator('dialog [data-r="0"]').click();
    await expect(page.locator('#view .wplist .wpf')).toHaveCount(1);
    await page.getByRole('button', { name: 'Remove scan.pdf' }).click();
    await page.locator('dialog [data-r="1"]').click();
    await expect(page.locator('#view .wplist')).toHaveCount(0);
    await expect(page.locator('#view [data-act=pfilePick]')).toHaveText('Upload the PDF');
  });

  test('a file picked while the page redraws is still uploaded', async ({ page }) => {
    await open(page);
    await startPaper(page, 'Maths', 'Paper 5', '2022');
    await fillQuestion(page, 0, { got: 2, max: 4 });
    await savePaper(page);
    const chooser = page.waitForEvent('filechooser');
    await page.locator('#view [data-act=pfilePick]').click();
    const fc = await chooser;
    // a sync redraws the paper page while the file is being chosen
    await page.evaluate(() => { location.hash = 'papers'; });
    await page.goBack();
    await expect(page.locator('#view [data-act=pfilePick]')).toBeVisible();
    await fc.setFiles({ name: 'paper 5.pdf', mimeType: 'application/pdf', buffer: PDF });
    await expect(page.locator('#view .wplist .wpf')).toHaveCount(1);
    await expect(page.locator('#view .wplist')).toContainText('paper 5.pdf');
  });
});
