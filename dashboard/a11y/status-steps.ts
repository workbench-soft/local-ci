import type { Page } from 'playwright';

export async function openDetails(page: Page) {
  await page.getByText('System details', { exact: true }).click();
}

export async function waitForPipelines(page: Page) {
  await page.locator('.board-fold.prs summary').click();
  await page.getByRole('heading', { name: 'My pull requests' }).waitFor();
  await page.getByRole('heading', { name: 'On other machines' }).waitFor();
  await page.getByRole('link', { name: /spotthecam #27/ }).waitFor();
}

export async function filterFailed(page: Page) {
  await openDetails(page);
  const failed = page.getByRole('group', { name: 'Filter runs' }).getByRole('button', { name: /^Failed/ });
  await failed.click();
  await failed.waitFor({ state: 'visible' });
}

export async function searchWithoutResult(page: Page) {
  await filterFailed(page);
  await page.getByRole('searchbox', { name: 'Search runs' }).fill('no-such-run');
  await page.getByText('No run matches.', { exact: true }).waitFor();
}

export async function hoverRetry(page: Page) {
  await openDetails(page);
  await page
    .getByRole('button', { name: /Retry failed/ })
    .first()
    .hover();
}

export async function expandTimings(page: Page) {
  await openDetails(page);
  await page.getByTitle('Show the time of each job and step').first().click();
  await page.locator('.timing-steps').first().waitFor();
}

export async function explainRouting(page: Page) {
  await openDetails(page);
  await page.locator('.board-fold.cloud > summary').click();
  const title = page.getByText('How it routes', { exact: true });
  await title.click();
  await page.locator('.board-fold.cloud details.fold[open]').filter({ has: title }).waitFor();
}

export async function showCancellations(page: Page) {
  await page.getByText('Housekeeping', { exact: true }).click();
  await page.getByText(/^Cancellation history:/).click();
  await page.locator('.history').waitFor();
}
