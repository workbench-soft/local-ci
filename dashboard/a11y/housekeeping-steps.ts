import type { Page } from 'playwright';
import { expect } from 'vitest';
import type { PageEvents } from './page-events';

const clean = 'Clean old APK releases & artifacts';

export async function cancelCleanup(page: Page, { dialogs }: PageEvents) {
  await page.getByText('Housekeeping', { exact: true }).click();
  await page.getByRole('button', { name: clean, exact: true }).click();
  const message = expect.stringContaining('Clean GitHub storage for all apps?');
  await expect.poll(() => dialogs, { timeout: 20_000 }).toEqual([{ type: 'confirm', message }]);
  await page.getByRole('button', { name: clean, exact: true }).waitFor();
}

export async function failCleanup(page: Page) {
  await page.getByText('Housekeeping', { exact: true }).click();
  await page.getByRole('button', { name: clean, exact: true }).click();
  await page.locator('.storage-cleanup [role="alert"]').waitFor();
}
