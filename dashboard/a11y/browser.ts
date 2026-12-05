import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type Browser, type BrowserContext } from 'playwright';
import { afterAll, beforeAll, expect } from 'vitest';

export type DashboardState = 'busy' | 'idle' | 'failed' | 'down' | 'empty';

export function dashboardPage(colorScheme: 'light' | 'dark', width: number) {
  let browser: Browser;
  let context: BrowserContext | undefined;
  let child: ChildProcess | undefined;
  let temporaryDirectory: string | undefined;
  let state: DashboardState | undefined;
  let address = '';
  const errors: string[] = [];

  beforeAll(async () => {
    browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
  });

  async function stopServer() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exit = once(child, 'exit');
      child.kill();
      const timeout = setTimeout(() => child?.kill('SIGKILL'), 10_000);
      try {
        await exit;
      } finally {
        clearTimeout(timeout);
      }
    }
    child = undefined;
    if (temporaryDirectory) await rm(temporaryDirectory, { recursive: true, force: true });
    temporaryDirectory = undefined;
  }

  async function startServer(nextState: DashboardState) {
    await stopServer();
    temporaryDirectory = await mkdtemp(join(tmpdir(), 'local-ci-a11y-'));
    child = spawn(
      process.execPath,
      [
        '--import',
        pathToFileURL(resolve('a11y/services.ts')).href,
        resolve('node_modules/next/dist/bin/next'),
        'start',
        '-H',
        '127.0.0.1',
        '-p',
        '0',
      ],
      {
        cwd: process.cwd(),
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          NODE_ENV: 'production',
          NEXT_TELEMETRY_DISABLED: '1',
          DEMO_STATE: nextState,
          TEMP: temporaryDirectory,
          TMP: temporaryDirectory,
          TMPDIR: temporaryDirectory,
          CANCEL_SUPERSEDED: 'off',
          CLOUD_ROUTER: 'off',
          CI_SELF_HEAL: 'off',
          CI_HEAL_AI: 'off',
          CI_HEAL_NOTICES: 'off',
          PLAY_TICK: 'off',
        },
      },
    );
    let output = '';
    await new Promise<void>((resolveReady, reject) => {
      const timeout = setTimeout(() => reject(new Error(`Dashboard did not become ready:\n${output}`)), 30_000);
      const onOutput = (chunk: Buffer) => {
        output += chunk.toString();
        const url = output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
        if (url && output.includes('Ready in')) {
          address = url;
          clearTimeout(timeout);
          resolveReady();
        }
      };
      child?.stdout?.on('data', onOutput);
      child?.stderr?.on('data', onOutput);
      child?.once('error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
      child?.once('exit', (code, signal) => {
        clearTimeout(timeout);
        reject(new Error(`Dashboard exited (${code ?? signal}):\n${output}`));
      });
    });
    state = nextState;
  }

  afterAll(async () => {
    try {
      await context?.close();
    } finally {
      try {
        await browser?.close();
      } finally {
        await stopServer();
      }
    }
    expect(errors, 'browser console and page errors').toEqual([]);
  });

  return async (nextState: DashboardState = 'busy', query = '') => {
    await context?.close();
    if (state !== nextState) await startServer(nextState);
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
