import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, test } from 'node:test';
import { loadFinishedJobs, saveFinishedJobs } from './finished-jobs-file.ts';
import { finishedRunJobs } from './run-jobs.ts';

process.env.GITHUB_TOKEN = 'test-token';

let calls: string[] = [];
globalThis.fetch = (async (url: string) => {
  calls.push(url);
  const job = {
    id: 7,
    name: 'build',
    status: 'completed',
    conclusion: 'success',
    runner_name: 'FENRIR',
    labels: [],
    started_at: '2026-12-08T09:00:00Z',
    completed_at: '2026-12-08T09:05:00Z',
    html_url: 'https://github.com/workbench-soft/app/actions/runs/41/job/7',
    steps: [],
  };
  return new Response(JSON.stringify({ jobs: [job] }), { status: 200 });
}) as typeof fetch;

const dropStore = () => delete (globalThis as Record<symbol, unknown>)[Symbol.for('local-ci.org-status')];

beforeEach(() => {
  calls = [];
  dropStore();
});

test('jobs saved before a restart load at start, and the page reads no jobs call for them', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'finished-jobs-')), 'finished-jobs.json');
  const before = await finishedRunJobs('workbench-soft/app', 41, 1);
  assert.equal(calls.length, 1);
  await saveFinishedJobs(file);

  dropStore();
  calls = [];
  assert.equal(await loadFinishedJobs(file), 1);
  assert.deepEqual(await finishedRunJobs('workbench-soft/app', 41, 1), before);
  assert.equal(calls.length, 0);
  // A rerun is a new attempt, so its jobs come from GitHub.
  await finishedRunJobs('workbench-soft/app', 41, 2);
  assert.equal(calls.length, 1);
});

test('the cap of 2000 drops the run no load asked for the longest, not one still in use', async () => {
  for (let id = 1; id <= 2000; id++) await finishedRunJobs('workbench-soft/app', id, 1);
  await finishedRunJobs('workbench-soft/app', 1, 1);
  await finishedRunJobs('workbench-soft/app', 2001, 1);
  calls = [];
  await finishedRunJobs('workbench-soft/app', 1, 1);
  assert.equal(calls.length, 0);
  await finishedRunJobs('workbench-soft/app', 2, 1);
  assert.equal(calls.length, 1);
});

test('a missing, broken or foreign file loads nothing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'finished-jobs-'));
  assert.equal(await loadFinishedJobs(join(dir, 'missing.json')), 0);
  const broken = join(dir, 'broken.json');
  await writeFile(broken, '{"runId":');
  assert.equal(await loadFinishedJobs(broken), 0);
  const foreign = join(dir, 'foreign.json');
  await writeFile(foreign, JSON.stringify([{ runId: 1, attempt: 1, jobs: [] }, { runId: 'x' }, null]));
  assert.equal(await loadFinishedJobs(foreign), 0);
});

test('a failed jobs call is not saved, so the next start reads it again', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'finished-jobs-')), 'finished-jobs.json');
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('{}', { status: 500 })) as unknown as typeof fetch;
  try {
    await finishedRunJobs('workbench-soft/app', 42, 1);
  } finally {
    globalThis.fetch = realFetch;
  }
  await saveFinishedJobs(file);
  dropStore();
  assert.equal(await loadFinishedJobs(file), 0);
});
