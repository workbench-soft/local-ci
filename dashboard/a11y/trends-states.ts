import type { dashboardPage } from './browser';
export async function* trendStates(open: ReturnType<typeof dashboardPage>) {
  let page = await open('busy', '?tab=trends');
  yield { label: 'Trends over thirty days', page };
  page = await open('busy', '?tab=trends');
  await page.getByRole('navigation', { name: 'Period' }).getByRole('link', { name: '7 days', exact: true }).click();
  await page.waitForURL(/days=7/);
  await page.getByText(/The last 7 days against the 7 before/).waitFor();
  yield { label: 'Selected trend period', page };
  page = await open('busy', '?tab=trends&days=7');
  await page.getByRole('combobox', { name: 'Repo' }).selectOption('tickalot');
  await page.waitForURL(/repo=tickalot/);
  await page.getByRole('heading', { name: 'Runs a day', exact: true }).waitFor();
  yield { label: 'Repository trends', page };
  page = await open('busy', '?tab=trends&days=7&repo=tickalot');
  await page.getByText('Each day as a table', { exact: true }).click();
  await page.locator('details[open] table').first().waitFor();
  yield { label: 'Expanded daily data table', page };
}
