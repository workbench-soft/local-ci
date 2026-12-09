import { chromium, type Browser, type BrowserContext } from 'playwright';
import { afterAll, beforeAll, expect } from 'vitest';

import { dashboardServer, type DashboardState } from './server';

export type { DashboardState } from './server';

export function dashboardPage(colorScheme: 'light' | 'dark', width: number) {
  let browser: Browser;
  let context: BrowserContext | undefined;
  const server = dashboardServer();
  const errors: string[] = [];

  beforeAll(async () => {
    browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
  });

  afterAll(async () => {
    try {
      await context?.close();
    } finally {
      try {
        await browser?.close();
      } finally {
        await server.stopServer();
      }
    }
    expect(errors, 'browser console and page errors').toEqual([]);
  });

  return async (nextState: DashboardState = 'busy', query = '') => {
    await context?.close();
    // Separate synthetic scenarios should not spend one another's rolling API budget.
    const address = await server.startServer(nextState);
    context = await browser.newContext({ colorScheme, reducedMotion: 'reduce', viewport: { width, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto(`${address}/${query}`);
    await page
      .getByRole('heading', { name: query.includes('trends') ? 'Runs a day' : 'Building on this PC', exact: true })
      .waitFor();
    return page;
  };
}
