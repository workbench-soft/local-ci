import { expect } from 'vitest';
import { openStatus, openTrends, test } from './browser';

test.describe('Status with nothing to build', () => {
  test.override({ state: 'idle' });
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Status with failed services', () => {
  test.override({ state: 'failed' });
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Status with GitHub down', () => {
  test.override({ state: 'down' });
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Status of an empty organization', () => {
  test.override({ state: 'empty' });
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await page.locator('.board.here').getByText('No active jobs reported', { exact: true }).waitFor();
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Trends without run history', () => {
  test.override({ state: 'empty' });
  test.beforeEach(async ({ page, address }) => {
    await openTrends(page, address);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});
