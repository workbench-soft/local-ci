import type { Page } from 'playwright';
import { expect } from 'vitest';

type Name = 'Blacksmith' | 'Oracle';

export const provider = (page: Page, name: Name) => page.getByRole('button', { name, exact: true });

export async function openProviders(page: Page) {
  const fold = page.locator('.board-fold.cloud');
  if (!(await fold.evaluate((e) => e.hasAttribute('open')))) await fold.locator(':scope > summary').click();
}

export async function expectPressed(page: Page, name: Name, pressed: boolean) {
  await expect.poll(() => provider(page, name).getAttribute('aria-pressed')).toBe(String(pressed));
}

async function savedState(page: Page, name: Name) {
  const controls = page.locator('.cloud-providers');
  return {
    pressed: await provider(page, name).getAttribute('aria-pressed'),
    alerts: await controls.getByRole('alert').allTextContents(),
    status: await controls.getByRole('status').allTextContents(),
  };
}

export async function expectSaved(page: Page, name: Name, enabled: boolean) {
  const status = ['Saved for the organization. The active router will apply the new routes.'];
  const saved = { pressed: String(enabled), alerts: [], status };
  await expect.poll(() => savedState(page, name)).toEqual(saved);
}

export async function enableByKeyboard(page: Page) {
  await expectPressed(page, 'Blacksmith', false);
  await provider(page, 'Blacksmith').focus();
  await provider(page, 'Blacksmith').press('Enter');
  await expectSaved(page, 'Blacksmith', true);
}

export async function pauseByKeyboard(page: Page) {
  await enableByKeyboard(page);
  await provider(page, 'Blacksmith').press('Enter');
  await expectSaved(page, 'Blacksmith', false);
}

export async function pauseOracle(page: Page) {
  await expectPressed(page, 'Oracle', true);
  await provider(page, 'Oracle').click();
  await expectSaved(page, 'Oracle', false);
}

export async function reload(page: Page, name: Name) {
  await page.reload();
  await openProviders(page);
  await expectPressed(page, name, false);
  await expect.poll(() => provider(page, name).isEnabled()).toBe(true);
}
