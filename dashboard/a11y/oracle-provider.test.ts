import { expect } from 'vitest';
import { openStatus, test } from './browser';
import { expectPressed, openProviders, expectSaved, pauseOracle, provider, reload } from './provider-steps';

test.describe('Oracle on by default', () => {
  test.override({ colorScheme: 'dark', state: 'providers' });
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await openProviders(page);
    await expectPressed(page, 'Oracle', true);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Oracle paused', () => {
  test.override({ colorScheme: 'dark', state: 'providers' });
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await openProviders(page);
    await pauseOracle(page);
  });
  test('leaves Blacksmith paused', async ({ page }) => {
    await expectPressed(page, 'Blacksmith', false);
  });
  test('keeps a touch-sized button', async ({ page }) => {
    const box = await provider(page, 'Oracle').boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Oracle still paused after a reload', () => {
  test.override({ colorScheme: 'dark', state: 'providers' });
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await openProviders(page);
    await pauseOracle(page);
    await reload(page, 'Oracle');
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});

test.describe('Oracle enabled again', () => {
  test.override({ colorScheme: 'dark', state: 'providers' });
  test.beforeEach(async ({ page, address }) => {
    await openStatus(page, address);
    await openProviders(page);
    await pauseOracle(page);
    await reload(page, 'Oracle');
    await provider(page, 'Oracle').click();
    await expectSaved(page, 'Oracle', true);
  });
  test('leaves Blacksmith paused', async ({ page }) => {
    await expectPressed(page, 'Blacksmith', false);
  });
  test('is accessible', async ({ page }) => {
    await expect(page).toBeAccessible();
  });
});
