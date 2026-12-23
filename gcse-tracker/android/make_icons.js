// Renders icon.svg and icon-fg.svg (from make_icons.py) into the Android launcher PNGs with headless Chromium.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const here = __dirname, dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const shot = async (file, size, out) => {
    const svg = fs.readFileSync(path.join(here, file), 'utf8').replace(/width="512" height="512"/, `width="${size}" height="${size}"`);
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await p.screenshot({ path: out, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  };
  for (const [d, k] of Object.entries(dens)) {
    await shot('icon.svg', Math.round(48 * k), path.join(here, `res/mipmap-${d}/ic_launcher.png`));
    await shot('icon-fg.svg', Math.round(108 * k), path.join(here, `res/mipmap-${d}/ic_launcher_fg.png`));
  }
  await shot('icon.svg', 512, path.join(here, 'icon-512.png'));
  await b.close(); console.log('PNGs written');
})();
