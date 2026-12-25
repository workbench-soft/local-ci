import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, beforeAll, expect, inject, test as base } from 'vitest';

import { recordEvents, type Answer, type PageEvents } from './page-events';
import { saveScreenshot } from './screenshot';
import { dashboardServer, type DashboardState } from './server';

let browser: Browser;

beforeAll(async () => {
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
});

afterAll(async () => {
  await browser?.close();
});

type Fixtures = {
  colorScheme: 'light' | 'dark';
  state: DashboardState;
  answer: Answer;
  /** File name of the picture to keep after the test. */
  screenshot: string;
  address: string;
  events: PageEvents;
  page: Page;
};

/** Each test gets its own server, so one scenario can't spend another's rolling API budget, and a fresh page. */
export const test = base.extend<Fixtures>({
  colorScheme: inject('colorScheme'),
  state: 'busy',
  answer: 'dismiss',
  screenshot: '',
  address: async ({ state }, provide) => {
    const server = dashboardServer();
    try {
      await provide(await server.startServer(state));
    } finally {
      await server.stopServer();
    }
  },
  page: async ({ colorScheme, screenshot }, provide) => {
    const viewport = { width: inject('width'), height: 900 };
    const context = await browser.newContext({ colorScheme, reducedMotion: 'reduce', viewport });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(20_000);
      await provide(page);
      if (screenshot) await saveScreenshot(page, screenshot);
    } finally {
      await context.close();
    }
  },
  events: [
    async ({ page, answer }, provide) => {
      const events = recordEvents(page, answer);
      await provide(events);
      expect(events.errors, 'browser console and page errors').toEqual([]);
    },
    { auto: true },
  ],
});

export async function openStatus(page: Page, address: string) {
  await page.goto(address);
  await page.getByRole('heading', { name: 'Building on this PC', exact: true }).waitFor();
}

export async function openTrends(page: Page, address: string, filters = '') {
  await page.goto(`${address}/?tab=trends${filters}`);
  await page.getByRole('heading', { name: 'Runs a day', exact: true }).waitFor();
}
