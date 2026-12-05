import type { dashboardPage } from './browser';
import { expect } from 'vitest';
import { recoveryScreenshot } from './recovery-screenshot';

export async function* runRecoveryStates(open: ReturnType<typeof dashboardPage>) {
  let page = await open();
  const confirm = page.waitForEvent('dialog');
  const click = page.getByRole('button', { name: /^Purge loaded runs/ }).click();
  const dialog = await confirm;
  expect(dialog.message()).toContain('loaded runs');
  expect(dialog.message()).toContain('Older runs and runs loaded later are not included');
  await dialog.dismiss();
  await click;
  yield { label: 'Loaded purge scope cancelled', page };

  page = await open();
  const stopped = page.waitForResponse(
    (response) => response.request().method() === 'POST' && Boolean(response.request().headers()['next-action']),
  );
  const stopConfirm = page.waitForEvent('dialog');
  const stopClick = page
    .getByRole('button', { name: /^Stop / })
    .first()
    .click();
  await (await stopConfirm).accept();
  await stopClick;
  const response = await stopped;
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain('Unexpected GitHub write in the accessibility fixture');
  expect(await page.context().cookies()).not.toEqual(
    expect.arrayContaining([expect.objectContaining({ name: 'machine', value: 'github' })]),
  );
  expect(
    await page
      .getByRole('navigation', { name: 'Show one machine' })
      .getByRole('link', { name: 'All', exact: true })
      .getAttribute('aria-current'),
  ).toBe('page');
  try {
    await page
      .getByRole('button', { name: /^Check stop status/ })
      .first()
      .waitFor();
  } catch (error) {
    throw new Error(
      `Stop recovery was absent. Page after rejected action:\n${await page.locator('body').innerText()}`,
      {
        cause: error,
      },
    );
  }
  const job = page
    .locator('.job')
    .filter({ has: page.getByRole('button', { name: /^Check stop status/ }) })
    .first();
  const details = await job.locator('.job-main').boundingBox();
  const controls = await job.locator('.run-controls').boundingBox();
  expect(details).not.toBeNull();
  expect(controls).not.toBeNull();
  expect(details!.y + details!.height).toBeLessThanOrEqual(controls!.y);
  await recoveryScreenshot(page);
  yield { label: 'Cancellation outcome unconfirmed with recovery', page };

  page = await open('failed');
  await page.getByTitle('Show the time of each job and step').first().click();
  const retry = page.getByRole('button', { name: 'Retry timings', exact: true });
  await retry.waitFor();
  await retry.focus();
  yield { label: 'Timing request failure with keyboard retry', page };
  await retry.press('Enter');
  await page.getByRole('alert').filter({ hasText: 'Could not read the steps' }).waitFor();
  yield { label: 'Timing retry keeps the expanded row', page };
}
