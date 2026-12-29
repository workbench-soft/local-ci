import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { priorityWatch, type Driver } from './priority-watch.ts';

const target = { repo: 'app', workflow: '32', id: 1 };
const queued = { id: 1, labels: ['self-hosted', 'local'], active: false };

test('a superseded validation cannot take priority back', async () => {
  const wait = Promise.withResolvers<typeof queued>();
  const starts: number[] = [];
  const store = priorityWatch(
    () => new Promise(() => {}),
    () => {},
  );
  const driver: Driver = {
    releaseRun: async (repo) => (repo === 'app' ? wait.promise : { ...queued, id: 2 }),
    startWorker: async (_repo, _workflow, id) => {
      starts.push(id);
      return 'ready';
    },
  };
  const slow = store.select(target, driver);
  await store.select({ ...target, id: 2, repo: 'next' }, driver);
  wait.resolve(queued);
  assert.equal(await slow, 'staleRun');
  assert.equal(store.current()?.id, 2);
  assert.deepEqual(starts, [2]);
});

test('a job taken before validation needs no extra runner', async () => {
  const store = priorityWatch(
    async () => {},
    () => {},
  );
  const driver: Driver = {
    releaseRun: async () => ({ id: 1, active: true }),
    startWorker: async () => assert.fail('the job was already assigned'),
  };
  assert.equal(await store.select(target, driver), 'unsupported');
  assert.equal(store.current(), null);
});

test('withdraw during startup leaves the job alone and stops all follow-up polling', async () => {
  const started = Promise.withResolvers<'ready'>();
  let polls = 0;
  const store = priorityWatch(
    async () => {},
    () => {},
  );
  const driver: Driver = {
    releaseRun: async () => (++polls === 1 ? queued : undefined),
    startWorker: () => started.promise,
  };
  assert.equal(await store.select(target, driver), 'preparing');
  assert.equal(store.withdraw(target.repo, target.id), 'withdrawn');
  started.resolve('ready');
  await tick();
  assert.equal(store.current(), null);
  assert.equal(polls, 1);
});
