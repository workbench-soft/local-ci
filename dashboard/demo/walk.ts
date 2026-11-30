// Takes a full page picture of each view, in light and dark, at a wide window and a phone width.
// demo/states.ts starts a demo server for each state and calls this, or point DEMO_URL at one.
//   DEMO_URL=http://127.0.0.1:4290/ DEMO_OUT=../shots DEMO_NAME=busy node demo/walk.ts
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const site = process.env.DEMO_URL ?? 'http://127.0.0.1:4290/';
const out = process.env.DEMO_OUT ?? 'walk';
const name = process.env.DEMO_NAME ?? 'busy';
mkdirSync(out, { recursive: true });

const views = [
  { tab: 'status', path: '' },
  { tab: 'trends', path: '?tab=trends' },
];
const sizes = [
  { size: 'wide', width: 1440, height: 900 },
  { size: 'phone', width: 390, height: 844 },
];
const browser = await chromium.launch();
for (const scheme of ['light', 'dark'] as const)
  for (const { size, width, height } of sizes) {
    const page = await browser.newPage({ viewport: { width, height }, colorScheme: scheme, locale: 'en-US' });
    for (const { tab, path } of views) {
      await page.goto(`${site}${path}`, { waitUntil: 'networkidle' });
      await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${out}/${name}-${tab}-${size}-${scheme}.png`, fullPage: true });
    }
    await page.close();
  }
await browser.close();
