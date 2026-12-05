import type { Page } from 'playwright';
import { expect } from 'vitest';
export async function focusBrandByKeyboard(page: Page) {
  const brand = page.getByRole('link', { name: 'Local CI', exact: true });
  await brand.waitFor({ state: 'visible' });
  let reachedBrand = false;
  for (let press = 0; press < 12; press++) {
    await page.keyboard.press('Tab');
    if (await brand.evaluate((element) => document.activeElement === element)) {
      reachedBrand = true;
      break;
    }
  }
  expect(reachedBrand, 'Brand must be reachable with keyboard Tab').toBe(true);
}
