import { expect } from 'vitest';
import { openTrends, test } from './browser';
import { expandDailyTable, selectMachine, selectRepository, selectWeek } from './trends-steps';

test.describe('Trends over thirty days', () => {
  test.beforeEach(async ({ page, address }) => {
    await openTrends(page, address);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Trends of one machine', () => {
  test.beforeEach(async ({ page, address }) => {
    await openTrends(page, address);
    await selectMachine(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Trends over seven days', () => {
  test.beforeEach(async ({ page, address }) => {
    await openTrends(page, address);
    await selectWeek(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Trends of one repository', () => {
  test.beforeEach(async ({ page, address }) => {
    await openTrends(page, address, '&days=7');
    await selectRepository(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Trends as a daily table', () => {
  test.beforeEach(async ({ page, address }) => {
    await openTrends(page, address, '&days=7&repo=tickalot');
    await expandDailyTable(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});
