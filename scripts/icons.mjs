// Draws extension/icons/*.png from assets/icon.svg.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const root = new URL('../', import.meta.url);
const svg = readFileSync(new URL('assets/icon.svg', root), 'utf8');
const source = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
mkdirSync(new URL('extension/icons/', root), { recursive: true });

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const size of [16, 32, 48, 128]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<body style="margin:0"><img src="${source}" width="${size}" height="${size}" style="display:block">`);
    await page.waitForFunction(() => document.images[0].complete);
    writeFileSync(new URL(`extension/icons/icon-${size}.png`, root), await page.screenshot({ omitBackground: true }));
  }
} finally {
  await browser.close();
}
