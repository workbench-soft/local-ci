import { mkdir } from 'node:fs/promises';
import type { Page } from 'playwright';
import { inject } from 'vitest';

/** CI keeps the pictures in test-results as layout evidence. */
export async function saveScreenshot(page: Page, name: string) {
  await mkdir('test-results', { recursive: true });
  const path = `test-results/${name}-${inject('width')}-${inject('colorScheme')}.png`;
  await page.screenshot({ path, fullPage: true });
}
