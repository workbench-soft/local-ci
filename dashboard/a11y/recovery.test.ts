import { expect } from 'vitest';
import { openStatus, test } from './browser';
import { cancelPurge, failTimings, retryTimings, stopRun } from './recovery-steps';

test.describe('Loaded purge scope cancelled', () => {
  test.beforeEach(async ({ page, address, events }) => {
    await openStatus(page, address);
    await cancelPurge(page, events);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Stop outcome unconfirmed with recovery', () => {
  test.override({ answer: 'accept', screenshot: 'run-recovery' });
  test.beforeEach(async ({ page, address, events }) => {
    await openStatus(page, address);
    await stopRun(page, events);
  });
  test('keeps the recovery controls under the job details', async ({ page }) => {
    const job = page
      .locator('.job')
      .filter({ has: page.getByRole('button', { name: /^Check stop status/ }) })
      .first();
    const details = await job.locator('.job-main').boundingBox();
    const controls = await job.locator('.run-controls').boundingBox();
    expect(details).not.toBeNull();
    expect(controls).not.toBeNull();
    expect(details!.y + details!.height).toBeLessThanOrEqual(controls!.y);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Timing request failure with keyboard retry', () => {
  test.override({ state: 'failed' });
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await failTimings(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Timing retry keeps the expanded row', () => {
  test.override({ state: 'failed' });
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await retryTimings(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});
