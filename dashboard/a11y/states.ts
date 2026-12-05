import type { dashboardPage } from './browser';
import { expect } from 'vitest';
import { runRecoveryStates } from './run-recovery';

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
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Local CI');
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
  await page.locator('details.fold[open]').filter({
    has: page.getByText('How it routes', { exact: true }),
  }).waitFor();
  yield { label: 'Cloud routing explanation', page };
  page = await open();
  await page.getByText('Housekeeping', { exact: true }).click();
  await page.getByText(/^Cancellation history:/).click();
  await page.locator('.history').waitFor();
  yield { label: 'Cancellation history', page };

  page = await open();
  await page.getByText('Housekeeping', { exact: true }).click();
  const confirmation = page.waitForEvent('dialog');
  const cleanupClick = page.getByRole('button', { name: 'Clean old APK releases & artifacts', exact: true }).click();
  const dialog = await confirmation;
  expect(dialog.type()).toBe('confirm');
  expect(dialog.message()).toContain('Clean GitHub storage for all apps?');
  await dialog.dismiss();
  await cleanupClick;
  await page.getByRole('button', { name: 'Clean old APK releases & artifacts', exact: true }).waitFor();
  yield { label: 'Housekeeping confirmation cancelled', page };

  page = await open('failed');
  await page.getByText('Housekeeping', { exact: true }).click();
  await page.getByRole('button', { name: 'Clean old APK releases & artifacts', exact: true }).click();
  await page.locator('.storage-cleanup [role="alert"]').waitFor();
  yield { label: 'Housekeeping inventory unavailable', page };

  page = await open('busy', '?tab=trends');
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
  await page.locator('details[open] table').waitFor();
  yield { label: 'Expanded daily data table', page };

  for (const state of ['idle', 'failed', 'down', 'empty'] as const) {
    page = await open(state);
    if (state === 'empty') await page.getByText('Nothing is building on this PC.', { exact: true }).waitFor();
    yield { label: `Status with ${state} services`, page };
  }
  page = await open('empty', '?tab=trends');
  yield { label: 'Trends without run history', page };
}
