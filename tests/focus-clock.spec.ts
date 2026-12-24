import { test, expect, open } from './support';
import type { Page } from '@playwright/test';

// A short beep as a real WAV file.
function wav(sec = 0.3, rate = 8000) {
  const n = Math.round(sec * rate), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / rate * 2 * Math.PI * 440) * 12000), 44 + i * 2);
  return b;
}
// Counts sounds started: built-in chimes use oscillators, your own sound a buffer source.
const listen = (page: Page) => page.evaluate(() => {
  const w = window as any; w.__osc = 0; w.__src = 0;
  const o = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...a: any[]) { w.__osc++; return o.apply(this, a as any); };
  const s = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a: any[]) { w.__src++; return s.apply(this, a as any); };
});
const counts = (page: Page) => page.evaluate(() => [(window as any).__osc, (window as any).__src]);

test.describe('Focus clock: your own time', () => {
  test('type any length, and the session lasts exactly that', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-23T16:00:00') });
    await open(page, 'focus');
    const len = page.locator('input[data-tdur]');
    await expect(len).toHaveValue('25');
    await len.fill('37'); await len.press('Enter');
    await expect(page.locator('#ftime')).toHaveText('37:00');
    await expect(page.locator('[data-act=tmode][data-m=focus]')).toContainText('37 min');
    await len.fill('0'); await len.press('Enter');
    await expect(page.locator('#toast')).toContainText('1 to 240 minutes');
    await expect(len).toHaveValue('37');
    await page.click('#tgo');
    await expect(len).toBeDisabled();
    await expect(page.locator('[data-act=tadj]').first()).toBeDisabled();
    await page.clock.fastForward('37:05');
    await expect(page.locator('.stats4 .stat b').first()).toHaveText('37');
  });

  test('breaks keep their own lengths, and lengths are remembered', async ({ page }) => {
    await open(page, 'focus');
    await page.click('[data-act=tmode][data-m=short]');
    await page.locator('input[data-tdur]').fill('7'); await page.locator('input[data-tdur]').press('Enter');
    await page.click('[data-act=tmode][data-m=long]');
    await page.locator('input[data-tdur]').fill('20'); await page.locator('input[data-tdur]').press('Enter');
    await page.reload(); await open(page, 'focus');
    await expect(page.locator('[data-act=tmode][data-m=short]')).toContainText('7 min');
    await expect(page.locator('[data-act=tmode][data-m=long]')).toContainText('20 min');
  });
});

test.describe('Focus clock: your own chime', () => {
  test('each built-in chime plays, and None is silent', async ({ page }) => {
    await open(page, 'focus');
    await listen(page);
    for (const v of ['bells', 'soft', 'tower', 'wood']) {
      await page.selectOption('select[data-tchime]', v);
      await page.click('[data-act=tchimeplay]');
    }
    const [osc] = await counts(page);
    expect(osc).toBeGreaterThan(8);
    await page.selectOption('select[data-tchime]', 'none');
    await expect(page.locator('[data-act=tchimeplay]')).toBeDisabled();
    const before = (await counts(page))[0];
    await page.evaluate(() => (window as any).document.querySelector('[data-act=tchimeplay]').removeAttribute('disabled'));
    await page.click('[data-act=tchimeplay]');
    expect((await counts(page))[0]).toBe(before);
  });

  test('your own sound is kept on this device and plays instead', async ({ page }) => {
    await open(page, 'focus');
    await page.locator('input[data-tchimefile]').setInputFiles({ name: 'my bell.wav', mimeType: 'audio/wav', buffer: wav() });
    await expect(page.locator('#toast')).toContainText('Your sound is set');
    await expect(page.locator('select[data-tchime]')).toHaveValue('custom');
    await expect(page.locator('select[data-tchime] option[value=custom]')).toHaveText('Your own: my bell.wav');
    await page.reload(); await open(page, 'focus');
    await expect(page.locator('select[data-tchime]')).toHaveValue('custom');
    await listen(page);
    await page.click('[data-act=tchimeplay]');
    await expect.poll(async () => (await counts(page))[1]).toBe(1);
    await expect(page.locator('[data-act=tchimepick]')).toBeVisible();
  });

  test('files that aren’t sounds are refused', async ({ page }) => {
    await open(page, 'focus');
    await page.locator('input[data-tchimefile]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
    await expect(page.locator('#toast')).toContainText("isn't a sound file");
    await page.locator('input[data-tchimefile]').setInputFiles({ name: 'broken.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('not really audio') });
    await expect(page.locator('#toast')).toContainText("Couldn't play that sound");
    await expect(page.locator('select[data-tchime]')).toHaveValue('bells');
  });
});
