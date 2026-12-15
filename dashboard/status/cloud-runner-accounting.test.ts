import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blacksmithHeavy, blacksmithLight, githubLinux, githubWindows, localHeavy, localLight } from './cloud-route.ts';
import { blacksmithCpus, kindOfJob, kindsOfRun } from './runner-kind.ts';

test('a job names the machine it built on', () => {
  const local = new Set(['PC', 'PC-2']);
  const of = (runnerName: string | null, labels: string[]) => kindOfJob({ runnerName, labels }, local);
  assert.equal(of('PC-2', localHeavy), 'pc');
  assert.equal(of('oracle-1', ['self-hosted', 'Linux', 'ARM64', 'oracle']), 'oracle');
  assert.equal(of('blacksmith-4vcpu-ubuntu-2404-abc', blacksmithHeavy), 'blacksmith');
  assert.equal(of(null, blacksmithLight), 'blacksmith');
  assert.equal(of('GitHub Actions 12', ['ubuntu-latest']), 'github');
  assert.equal(of(null, ['ubuntu-latest']), 'github');
  assert.equal(of(null, localLight), 'pc');
  assert.equal(of('mac-mini', ['self-hosted', 'macOS']), 'other');
  assert.deepEqual(
    kindsOfRun(
      [
        { runnerName: 'PC', labels: localLight },
        { runnerName: 'PC-2', labels: localLight },
        { runnerName: null, labels: blacksmithHeavy },
      ],
      local,
    ),
    ['pc', 'blacksmith'],
  );
});

test('the vCPU count comes from the Blacksmith label', () => {
  assert.equal(blacksmithCpus(blacksmithHeavy), 4);
  assert.equal(blacksmithCpus(localLight), null);
});

test('a Blacksmith job counts its minutes rounded up, times its vCPUs over 2', async () => {
  const { jobMinutes } = await import('./blacksmith-usage.ts');
  const job = (labels: string[], seconds: number) => ({
    labels,
    started_at: '2026-11-02T10:00:00Z',
    completed_at: new Date(Date.parse('2026-11-02T10:00:00Z') + seconds * 1000).toISOString(),
  });
  assert.equal(jobMinutes(job(blacksmithLight, 61)), 2);
  assert.equal(jobMinutes(job(blacksmithHeavy, 600)), 20);
  assert.equal(jobMinutes(job(localHeavy, 600)), 0);
  assert.equal(jobMinutes(job(['blacksmith-4vcpu-windows-2025'], 600)), 40);
});

test('GitHub minutes count every repo, Windows twice and macOS 10 times', async () => {
  const { quotaMinutes } = await import('./github-usage.ts');
  const item = (sku: string, quantity: number, unitType = 'Minutes') => ({
    product: 'actions',
    unitType,
    sku,
    quantity,
  });
  const items = [
    item('Actions Linux', 1338),
    item('Actions Windows', 256),
    item('Actions macOS 3-core', 8),
    item('Actions storage', 127, 'GigabyteHours'),
  ];
  assert.equal(quotaMinutes(items), 1930);
});

test('running GitHub jobs count their minutes so far, weighted, and PC jobs count none', async () => {
  const { runningMinutes } = await import('./github-usage.ts');
  const now = Date.parse('2026-11-03T07:00:00Z');
  const job = (labels: string[], startedAt: string, status = 'in_progress') => ({ labels, startedAt, status });
  const runs = [
    { jobs: [job(githubLinux, '2026-11-03T06:50:00Z'), job(githubWindows, '2026-11-03T06:55:00Z')] },
    { jobs: [job(localHeavy, '2026-11-03T06:00:00Z'), job(githubLinux, '2026-11-03T06:00:00Z', 'completed')] },
  ] as unknown as Parameters<typeof runningMinutes>[0];
  assert.equal(runningMinutes(runs, now), 10 + 5 * 2);
});
