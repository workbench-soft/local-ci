import type { dashboardPage } from './browser';
import { expect } from 'vitest';

export async function* housekeepingStates(open: ReturnType<typeof dashboardPage>) {
  let page = await open('housekeeping');
  await page.getByText('Housekeeping', { exact: true }).click();
  const alert = page.locator('.storage-cleanup [role="alert"]');
  const confirmation = Promise.race([
    page.waitForEvent('dialog'),
    alert.waitFor().then(async () => {
      throw new Error('Cleanup preview failed: ' + (await alert.innerText()));
    }),
  ]);
  const cleanupClick = page.getByRole('button', { name: 'Clean old APK releases & artifacts', exact: true }).click();
  const dialog = await confirmation;
  expect(dialog.type()).toBe('confirm');
  expect(dialog.message()).toContain('Clean GitHub storage for all apps?');
  await dialog.dismiss();
  await cleanupClick;
  await page.getByRole('button', { name: 'Clean old APK releases & artifacts', exact: true }).waitFor();
  yield { label: 'Housekeeping confirmation cancelled', page };

  page = await open('failed');
  await page.getByText('Housekeeping', { exact: true }).click();
  await page.getByRole('button', { name: 'Clean old APK releases & artifacts', exact: true }).click();
  await page.locator('.storage-cleanup [role="alert"]').waitFor();
  yield { label: 'Housekeeping inventory unavailable', page };
}
