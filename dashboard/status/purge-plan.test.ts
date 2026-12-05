import assert from 'node:assert/strict';
import test from 'node:test';
import { executePurge, planPurge } from './purge-plan.ts';

test('the confirmed plan cannot expand when selection or source objects change', async () => {
  const runs = [
    { repo: 'one', id: 1 },
    { repo: 'one', id: 1 },
  ];
  const plan = planPurge(runs);
  runs[0].repo = 'another';
  runs.push({ repo: 'new', id: 2 });
  assert.deepEqual(plan, [{ repo: 'one', runId: 1 }]);
  const called: number[] = [];
  const result = await executePurge(
    plan,
    async (batch) => {
      called.push(...batch.map((run) => run.runId));
      return { purged: batch.length, failed: 0, failedIds: [], error: null };
    },
    new AbortController().signal,
    () => {},
  );
  assert.deepEqual(called, [1]);
  assert.equal(result.purged, 1);
});

test('Stop remaining finishes the in-flight batch and sends no more IDs', async () => {
  const abort = new AbortController();
  const plan = planPurge(Array.from({ length: 12 }, (_, id) => ({ repo: 'one', id })));
  const result = await executePurge(
    plan,
    async (batch) => {
      abort.abort();
      return { purged: batch.length, failed: 0, failedIds: [], error: null };
    },
    abort.signal,
    () => {},
  );
  assert.equal(result.purged, 5);
  assert.equal(result.remaining, 7);
});

test('a transport failure reports unknown outcomes and stops dispatching', async () => {
  let calls = 0;
  const plan = planPurge(Array.from({ length: 8 }, (_, id) => ({ repo: 'one', id })));
  const result = await executePurge(
    plan,
    async () => {
      calls++;
      throw new Error('Offline');
    },
    new AbortController().signal,
    () => {},
  );
  assert.equal(calls, 1);
  assert.equal(result.purged, 0);
  assert.equal(result.failed, 0);
  assert.equal(result.uncertain, 5);
  assert.equal(result.remaining, 3);
  assert.match(result.error ?? '', /Refresh and check/);
});

test('a partial failure is counted accurately without automatic destructive retries', async () => {
  const result = await executePurge(
    planPurge([
      { repo: 'one', id: 1 },
      { repo: 'one', id: 2 },
    ]),
    async () => ({ purged: 1, failed: 1, failedIds: [2], error: 'Permission denied' }),
    new AbortController().signal,
    () => {},
  );
  assert.equal(result.purged, 1);
  assert.equal(result.failed, 1);
  assert.equal(result.remaining, 0);
});
