import { describe, expect, it } from 'vitest';
import { dashboardPage } from './browser';
import { dashboardStates } from './states';

describe('Local CI in light mode on desktop', () => {
  const open = dashboardPage('light', 1440);
  it('is accessible', async () => {
    await expect.soft(await open()).toBeAccessible();
    for await (const state of dashboardStates(open)) await expect.soft(state.page, state.label).toBeAccessible();
  });
});

describe('Local CI in dark mode on desktop', () => {
  const open = dashboardPage('dark', 1440);
  it('is accessible', async () => {
    await expect.soft(await open()).toBeAccessible();
    for await (const state of dashboardStates(open)) await expect.soft(state.page, state.label).toBeAccessible();
  });
});

describe('Local CI in light mode on a narrow screen', () => {
  const open = dashboardPage('light', 390);
  it('is accessible', async () => {
    await expect.soft(await open()).toBeAccessible();
    for await (const state of dashboardStates(open)) await expect.soft(state.page, state.label).toBeAccessible();
  });
});

describe('Local CI in dark mode on a narrow screen', () => {
  const open = dashboardPage('dark', 390);
  it('is accessible', async () => {
    await expect.soft(await open()).toBeAccessible();
    for await (const state of dashboardStates(open)) await expect.soft(state.page, state.label).toBeAccessible();
  });
});
