import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export type DashboardState = 'busy' | 'idle' | 'failed' | 'down' | 'empty' | 'housekeeping' | 'providers';

export function dashboardServer() {
  let child: ChildProcess | undefined;
  let temporaryDirectory: string | undefined;
  let address = '';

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
          GITHUB_CACHE_FILE: join(temporaryDirectory, 'github-cache.json'),
          FINISHED_JOBS_FILE: join(temporaryDirectory, 'finished-jobs.json'),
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
    return address;
  }

  return { startServer, stopServer };
}
