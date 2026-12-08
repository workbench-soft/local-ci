import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { ApiRun } from './org-api-types.ts';
import { activeRunJobs } from './run-jobs.ts';

process.env.GITHUB_TOKEN = 'test-token';

let calls = 0;
let answer: { status: number; jobs: unknown[] } = { status: 200, jobs: [] };
globalThis.fetch = (async () => {
  calls++;
  return new Response(JSON.stringify({ jobs: answer.jobs }), { status: answer.status });
}) as unknown as typeof fetch;

const queued = (updatedAt: string) => ({ id: 9, status: 'queued', updated_at: updatedAt }) as ApiRun;
const job = { id: 1, name: 'build', status: 'queued', conclusion: null, labels: [], steps: [] };

beforeEach(() => {
  calls = 0;
  answer = { status: 200, jobs: [] };
  delete (globalThis as Record<symbol, unknown>)[Symbol.for('local-ci.org-status')];
});

test('a queued run with no jobs yet is read once while the run is unchanged', async () => {
  await activeRunJobs('workbench-soft/app', queued('t1'));
  await activeRunJobs('workbench-soft/app', queued('t1'));
  assert.equal(calls, 1);
  answer = { status: 200, jobs: [job] };
  assert.equal((await activeRunJobs('workbench-soft/app', queued('t2'))).length, 1);
  await activeRunJobs('workbench-soft/app', queued('t2'));
  assert.equal(calls, 2);
});

test('a building run reads its jobs at most once a minute, a waiting one only when it changes', async () => {
  const running = (updatedAt: string) => ({ id: 9, status: 'in_progress', updated_at: updatedAt }) as ApiRun;
  answer = { status: 200, jobs: [{ ...job, status: 'in_progress' }] };
  await activeRunJobs('workbench-soft/app', running('t1'));
  await activeRunJobs('workbench-soft/app', running('t1'));
  assert.equal(calls, 1);
  const store = (globalThis as Record<symbol, { queuedJobs: Map<number, { at: number }> }>)[
    Symbol.for('local-ci.org-status')
  ];
  store.queuedJobs.get(9)!.at -= 61_000;
  answer = { status: 200, jobs: [{ ...job, status: 'completed' }, job] };
  await activeRunJobs('workbench-soft/app', running('t1'));
  assert.equal(calls, 2);
  store.queuedJobs.get(9)!.at -= 5 * 60_000;
  await activeRunJobs('workbench-soft/app', running('t1'));
  assert.equal(calls, 2);
});

test('a failed call for a queued run reads again on the next load', async () => {
  answer = { status: 500, jobs: [] };
  await activeRunJobs('workbench-soft/app', queued('t1'));
  answer = { status: 200, jobs: [job] };
  assert.equal((await activeRunJobs('workbench-soft/app', queued('t1'))).length, 1);
  assert.equal(calls, 2);
});
