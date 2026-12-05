import { mkdir } from 'node:fs/promises';
import type { Page } from 'playwright';

export async function recoveryScreenshot(page: Page) {
  const width = page.viewportSize()?.width ?? 0;
  const theme = await page.evaluate(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  await mkdir('test-results', { recursive: true });
  await page.screenshot({ path: `test-results/run-recovery-${width}-${theme}.png`, fullPage: true });
}
