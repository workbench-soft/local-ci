import type { dashboardPage } from './browser';
import { runRecoveryStates } from './run-recovery';
import { trendStates } from './trends-states';
import { housekeepingStates } from './housekeeping-states';
import { focusBrandByKeyboard } from './keyboard';

type Open = ReturnType<typeof dashboardPage>;

export async function* dashboardStates(open: Open) {
  yield* runRecoveryStates(open);
  let page = await open();
  await page.getByRole('heading', { name: 'My pull requests' }).waitFor();
  await page.getByRole('heading', { name: 'Other runners' }).waitFor();
  await page.getByRole('link', { name: /spotthecam #27/ }).waitFor();
  yield { label: 'My PR pipelines with live runner and ETA', page };
  page = await open();
  await page.getByText('System details', { exact: true }).click();
  yield { label: 'Expanded advanced diagnostics', page };
  page = await open('busy', '?tab=trends');
  await page
    .getByRole('navigation', { name: 'Show one machine' })
    .getByRole('link', { name: 'GitHub', exact: true })
    .click();
  await page.waitForURL(/machine=github/);
  await page.locator('a.machine-chip.github[aria-current="page"]').waitFor();
  yield { label: 'Selected GitHub machine', page };
  page = await open();
  await page.getByText('System details', { exact: true }).click();
  const filters = page.getByRole('group', { name: 'Filter runs' });
  await filters.getByRole('button', { name: /^Failed/ }).click();
  await filters.getByRole('button', { name: /^Failed/ }).waitFor({ state: 'visible' });
  yield { label: 'Failed runs selected', page };
  page = await open();
  await page.getByText('System details', { exact: true }).click();
  await page
    .getByRole('group', { name: 'Filter runs' })
    .getByRole('button', { name: /^Failed/ })
    .click();
  await page.getByRole('searchbox', { name: 'Search runs' }).fill('no-such-run');
  await page.getByText('No run matches.', { exact: true }).waitFor();
  yield { label: 'Search with no results', page };

  page = await open();
  await focusBrandByKeyboard(page);
  yield { label: 'Keyboard navigation focus', page };
  page = await open();
  await page.getByText('System details', { exact: true }).click();
  const retry = page.getByRole('button', { name: /Retry failed/ }).first();
  await retry.hover();
  yield { label: 'Run action hovered', page };
  page = await open();
  await page.getByText('System details', { exact: true }).click();
  await page.getByTitle('Show the time of each job and step').first().click();
  await page.locator('.timing-steps').first().waitFor();
  yield { label: 'Expanded job timings', page };

  page = await open();
  await page.getByText('System details', { exact: true }).click();
  await page.getByText('How it routes', { exact: true }).click();
  await page
    .locator('details.fold[open]')
    .filter({
      has: page.getByText('How it routes', { exact: true }),
    })
    .waitFor();
  yield { label: 'Cloud routing explanation', page };
  page = await open();
  await page.getByText('Housekeeping', { exact: true }).click();
  await page.getByText(/^Cancellation history:/).click();
  await page.locator('.history').waitFor();
  yield { label: 'Cancellation history', page };

  yield* housekeepingStates(open);

  yield* trendStates(open);

  for (const state of ['idle', 'failed', 'down', 'empty'] as const) {
    page = await open(state);
    if (state === 'empty') await page.getByText('Nothing is building on this PC.', { exact: true }).waitFor();
    yield { label: `Status with ${state} services`, page };
  }
  page = await open('empty', '?tab=trends');
  yield { label: 'Trends without run history', page };
}
