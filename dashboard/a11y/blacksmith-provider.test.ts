import { expect } from 'vitest';
import { openStatus, test } from './browser';
import { enableByKeyboard, expectPressed, openProviders, pauseByKeyboard, reload } from './provider-steps';

test.describe('Blacksmith off by default', () => {
  test.override({ state: 'providers' });
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await openProviders(page);
    await expectPressed(page, 'Blacksmith', false);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Blacksmith enabled by keyboard', () => {
  test.override({ state: 'providers' });
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await openProviders(page);
    await enableByKeyboard(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Blacksmith paused again by keyboard', () => {
  test.override({ state: 'providers' });
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await openProviders(page);
    await pauseByKeyboard(page);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Blacksmith after a reload', () => {
  test.override({ state: 'providers' });
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await openProviders(page);
    await pauseByKeyboard(page);
    await reload(page, 'Blacksmith');
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});
