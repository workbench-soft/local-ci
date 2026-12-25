import { expect } from 'vitest';
import { openStatus, test } from './browser';
import { focusBrandByKeyboard } from './keyboard';
import { hoverRetry, openDetails, waitForPipelines } from './status-steps';

test.describe('Status with builds running', () => {
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Pull request pipelines with a live runner and ETA', () => {
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await waitForPipelines(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Expanded system details', () => {
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await openDetails(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Keyboard focus on the brand link', () => {
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await focusBrandByKeyboard(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Hovered run action', () => {
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await hoverRetry(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});
