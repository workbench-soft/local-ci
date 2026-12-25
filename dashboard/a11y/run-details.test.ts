import { expect } from 'vitest';
import { openStatus, test } from './browser';
import { expandTimings, explainRouting, filterFailed, searchWithoutResult, showCancellations } from './status-steps';

test.describe('Failed runs selected', () => {
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await filterFailed(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Run search with no results', () => {
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await searchWithoutResult(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Expanded job timings', () => {
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await expandTimings(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Cloud routing explanation', () => {
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await explainRouting(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Cancellation history', () => {
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await showCancellations(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});
