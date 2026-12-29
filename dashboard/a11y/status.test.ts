import { expect } from 'vitest';
import { openStatus, test } from './browser';
import { focusBrandByKeyboard } from './keyboard';
import { hoverRetry, openDetails } from './status-steps';

test.describe('Status with builds running', () => {
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
  });
  test('keeps build placement visible without a separate pull request list', async ({ page }) => {
    expect(await page.locator('.board.here, .board.away').count()).toBe(2);
    expect(await page.getByText('My pull requests', { exact: true }).count()).toBe(0);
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
