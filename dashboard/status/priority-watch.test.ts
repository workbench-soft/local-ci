import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { priorityWatch, type Driver } from './priority-watch.ts';
import { priorityTarget, validTarget } from './priority-target.ts';
import { pc, run } from './verdict-fixtures.ts';
import { board } from './board.ts';
import { liveJobs } from './placement.ts';

const target = { repo: 'app', id: 45, workflow: '81' };
const pending = { id: 45, labels: ['self-hosted', 'heavy'], active: false };
function setup() {
  const calls: number[] = [];
  const wakes: (() => void)[] = [];
  const wait = () => new Promise<void>((done) => wakes.push(done));
  const selection = priorityWatch(wait, () => {});
  const driver: Driver = {
    releaseRun: async () => pending,
    startWorker: async (_repo, _workflow, id) => {
      calls.push(id);
      return 'ready';
    },
  };
  const wake = async () => {
    wakes.shift()?.();
    await tick();
  };
  return { selection, driver, calls, wake };
}

test('select the exact eligible main release and offer one action across its jobs', () => {
  const r = run(45, 'queued', null, 1);
  r.workflow = 'Release';
  r.workflowId = 81;
  r.headRepo = 'workbench-soft/app';
  r.jobs[0].labels = pending.labels;
  r.jobs.push({ ...r.jobs[0], id: 46 });
  r.jobs.unshift({ ...r.jobs[0], id: 44, labels: ['ubuntu-latest'] });
  assert.deepEqual(priorityTarget(r), target);
  const jobs = liveJobs([r], new Set());
  const { rows } = board(jobs, [r], pc());
  assert.equal(rows.filter((j) => j.priority).length, 1);
  assert.equal(rows.find((j) => j.priority)?.key, 'job-45');
  for (const change of [
    { branch: 'next' },
    { event: 'pull_request' },
    { headRepo: 'fork/app' },
    { workflow: 'Checks' },
    { workflow: 'Deploy site' },
    { jobs: [] },
    { jobs: [{ ...r.jobs[1], status: 'waiting' }] },
  ]) {
    assert.equal(priorityTarget({ ...r, ...change }), undefined);
  }
  assert.equal(validTarget('../app', 1), false);
  assert.equal(validTarget('app', -1), false);
  r.jobs.forEach((j) => (j.labels = ['self-hosted', 'macOS']));
  assert.equal(priorityTarget(r), undefined);
});
test('retry resource contention, follow build and publish, stop when replaced', async () => {
  const { driver, selection, wake, calls } = setup();
  const replies = ['memory', 'busy', 'ready', 'ready'] as const;
  driver.startWorker = async (_repo, _workflow, id) => replies[calls.push(id) - 1];
  await selection.select(target, driver);
  assert.equal(selection.current()?.phase, 'memory');
  await wake();
  assert.equal(selection.current()?.phase, 'busySlot');
  await wake();
  assert.equal(selection.current()?.phase, 'listening');
  driver.releaseRun = async () => ({ ...pending, labels: undefined, active: true });
  await wake();
  assert.equal(selection.current()?.phase, 'watching');
  driver.releaseRun = async () => pending;
  await wake();
  driver.releaseRun = async () => ({ ...pending, id: 49 });
  await wake();
  assert.equal(selection.current(), null);
  assert.deepEqual(calls, [45, 45, 45, 45]);
});
test('duplicate and stale selections cannot start a second worker', async () => {
  const { selection, driver, calls, wake } = setup();
  await selection.select(target, driver);
  await selection.select(target, driver);
  assert.equal(await selection.select({ ...target, id: 46 }, driver), 'staleRun');
  assert.equal(selection.withdraw('wrong', 45), 'staleRun');
  assert.equal(selection.withdraw('app', 45), 'withdrawn');
  await wake();
  assert.deepEqual(calls, [45]);
});
test('a worker failure is visible and does not retry forever', async () => {
  const { selection, driver } = setup();
  driver.startWorker = async () => {
    throw Error('no worker');
  };
  await selection.select(target, driver);
  assert.equal(selection.current()?.phase, 'workerError');
});
