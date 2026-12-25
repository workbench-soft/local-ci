import type { Page } from 'playwright';

export async function selectMachine(page: Page) {
  const machines = page.getByRole('navigation', { name: 'Show one machine' });
  await machines.getByRole('link', { name: 'GitHub', exact: true }).click();
  await page.waitForURL(/machine=github/);
  await page.locator('a.machine-chip.github[aria-current="page"]').waitFor();
}

export async function selectWeek(page: Page) {
  await page.getByRole('navigation', { name: 'Period' }).getByRole('link', { name: '7 days', exact: true }).click();
  await page.waitForURL(/days=7/);
  await page.getByText(/The last 7 days against the 7 before/).waitFor();
}

export async function selectRepository(page: Page) {
  await page.getByRole('combobox', { name: 'Repo' }).selectOption('tickalot');
  await page.waitForURL(/repo=tickalot/);
  await page.getByRole('heading', { name: 'Runs a day', exact: true }).waitFor();
}

export async function expandDailyTable(page: Page) {
  await page.getByText('Each day as a table', { exact: true }).click();
  await page.locator('details[open] table').first().waitFor();
}
