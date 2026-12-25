import type { Page } from 'playwright';
import { expect } from 'vitest';
import type { PageEvents } from './page-events';
import { openDetails } from './status-steps';

export async function cancelPurge(page: Page, { dialogs }: PageEvents) {
  await openDetails(page);
  await page.getByRole('button', { name: /^Purge loaded runs/ }).click();
  const message = expect.stringMatching(/loaded runs[^]*Older runs and runs loaded later are not included/);
  await expect.poll(() => dialogs).toEqual([{ type: 'confirm', message }]);
}

/** The fixture refuses the write, so the page has to offer a check of the stop. */
export async function stopRun(page: Page, { actions }: PageEvents) {
  await page
    .getByRole('button', { name: /^Stop / })
    .first()
    .click();
  const body = expect.stringContaining('Unexpected GitHub write in the accessibility fixture');
  await expect.poll(() => actions, { timeout: 20_000 }).toContainEqual({ status: 200, body });
  await page.getByRole('heading', { name: 'Building on this PC' }).waitFor();
  await page
    .getByRole('button', { name: /^Check stop status/ })
    .first()
    .waitFor();
}

export async function failTimings(page: Page) {
  await openDetails(page);
  await page.getByTitle('Show the time of each job and step').first().click();
  const retry = page.getByRole('button', { name: 'Retry timings', exact: true });
  await retry.waitFor();
  await retry.focus();
}

export async function retryTimings(page: Page) {
  await failTimings(page);
  await page.getByRole('button', { name: 'Retry timings', exact: true }).press('Enter');
  await page.getByRole('alert').filter({ hasText: 'Could not read the steps' }).waitFor();
}
