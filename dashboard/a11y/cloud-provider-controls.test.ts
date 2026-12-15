import { describe, expect, it } from 'vitest';
import { dashboardPage } from './browser';

describe('Blacksmith provider toggle', () => {
  const open = dashboardPage('light', 390);
  it('is accessible', async () => {
    await expect(await open()).toBeAccessible();
  });

  it('is accessible and can be enabled and paused again by keyboard', async () => {
    const page = await open();
    await expect(page).toBeAccessible();
    const toggle = page.getByRole('button', { name: 'Blacksmith', exact: true });
    await expect.poll(() => toggle.getAttribute('aria-pressed')).toBe('false');
    await toggle.focus();
    await toggle.press('Enter');
    await expect.poll(() => toggle.getAttribute('aria-pressed')).toBe('true');
    await expect(page).toBeAccessible();
    await toggle.press('Enter');
    await expect.poll(() => toggle.getAttribute('aria-pressed')).toBe('false');
    await expect(page).toBeAccessible();
    await page.reload();
    await expect.poll(() => toggle.getAttribute('aria-pressed')).toBe('false');
  });
});

describe('Oracle provider toggle', () => {
  const open = dashboardPage('dark', 390);
  it('is accessible', async () => {
    await expect(await open()).toBeAccessible();
  });

  it('is accessible, pauses independently and persists across reload', async () => {
    const page = await open();
    await expect(page).toBeAccessible();
    const toggle = page.getByRole('button', { name: 'Oracle', exact: true });
    const blacksmith = page.getByRole('button', { name: 'Blacksmith', exact: true });
    await expect.poll(() => toggle.getAttribute('aria-pressed')).toBe('true');
    await toggle.click();
    await expect.poll(() => toggle.getAttribute('aria-pressed')).toBe('false');
    await expect.poll(() => blacksmith.getAttribute('aria-pressed')).toBe('false');
    const box = await toggle.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect(page).toBeAccessible();
    await page.reload();
    await expect.poll(() => toggle.getAttribute('aria-pressed')).toBe('false');
    await toggle.click();
    await expect.poll(() => toggle.getAttribute('aria-pressed')).toBe('true');
    await expect(page).toBeAccessible();
  });
});
