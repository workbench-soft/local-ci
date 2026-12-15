import type { Locator, Page } from 'playwright';
import { describe, expect, it } from 'vitest';
import { dashboardPage } from './browser';

async function expectSaved(page: Page, toggle: Locator, enabled: boolean) {
  const controls = page.locator('.cloud-providers');
  await expect
    .poll(async () => ({
      pressed: await toggle.getAttribute('aria-pressed'),
      alerts: await controls.getByRole('alert').allTextContents(),
      status: await controls.getByRole('status').allTextContents(),
    }))
    .toEqual({
      pressed: String(enabled),
      alerts: [],
      status: ['Saved for the organization. The active router will apply the new routes.'],
    });
}

describe('Blacksmith provider toggle', () => {
  const open = dashboardPage('light', 390);
  it('is accessible', async () => {
    await expect(await open()).toBeAccessible();
  });

  it('is accessible and can be enabled and paused again by keyboard', async () => {
    // Keep write journeys off the busy inventory so fresh policy reads retain budget.
    const page = await open('providers');
    await expect(page).toBeAccessible();
    const toggle = page.getByRole('button', { name: 'Blacksmith', exact: true });
    await expect.poll(() => toggle.getAttribute('aria-pressed')).toBe('false');
    await toggle.focus();
    await toggle.press('Enter');
    await expectSaved(page, toggle, true);
    await expect(page).toBeAccessible();
    await toggle.press('Enter');
    await expectSaved(page, toggle, false);
    await expect(page).toBeAccessible();
    await page.reload();
    await expect.poll(() => toggle.getAttribute('aria-pressed')).toBe('false');
    await expect.poll(() => toggle.isEnabled()).toBe(true);
  });
});

describe('Oracle provider toggle', () => {
  const open = dashboardPage('dark', 390);
  it('is accessible', async () => {
    await expect(await open()).toBeAccessible();
  });

  it('is accessible, pauses independently and persists across reload', async () => {
    // The repeated policy changes have their own small inventory; the limiter stays active.
    const page = await open('providers');
    await expect(page).toBeAccessible();
    const toggle = page.getByRole('button', { name: 'Oracle', exact: true });
    const blacksmith = page.getByRole('button', { name: 'Blacksmith', exact: true });
    await expect.poll(() => toggle.getAttribute('aria-pressed')).toBe('true');
    await toggle.click();
    await expectSaved(page, toggle, false);
    await expect.poll(() => blacksmith.getAttribute('aria-pressed')).toBe('false');
    const box = await toggle.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect(page).toBeAccessible();
    await page.reload();
    await expect.poll(() => toggle.getAttribute('aria-pressed')).toBe('false');
    await expect.poll(() => toggle.isEnabled()).toBe(true);
    await toggle.click();
    await expectSaved(page, toggle, true);
    await expect.poll(() => blacksmith.getAttribute('aria-pressed')).toBe('false');
    await expect(page).toBeAccessible();
  });
});
