import { expect } from 'vitest';
import { openStatus, test } from './browser';
import { cancelCleanup, failCleanup } from './housekeeping-steps';

test.describe('Housekeeping confirmation cancelled', () => {
  test.override({ state: 'housekeeping' });
  test.beforeEach(async ({ page, address, events }) => {
    await openStatus(page, address);
    await cancelCleanup(page, events);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Housekeeping inventory unavailable', () => {
  test.override({ state: 'failed' });
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await failCleanup(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});
