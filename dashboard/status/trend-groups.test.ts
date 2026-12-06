import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HistoryRun } from './run-history-file.ts';
import { groupBy } from './trend-groups.ts';
import { computeTrends } from './trends.ts';

test('groupBy preserves key order, duplicates and input without sharing group arrays', () => {
  const input = ['b', 'a', 'b', 'c', 'a'];
  const grouped = groupBy(input, (value) => value);
  assert.deepEqual(
    [...grouped],
    [
      ['b', ['b', 'b']],
      ['a', ['a', 'a']],
      ['c', ['c']],
    ],
  );
  grouped.get('b')!.push('b');
  assert.deepEqual(input, ['b', 'a', 'b', 'c', 'a']);
  assert.deepEqual([...groupBy([], String)], []);
});

test('groupBy evaluates the key once per item, even in a large group', () => {
  const input = Array.from({ length: 10_000 }, (_, index) => index);
  let calls = 0;
  const groups = groupBy(input, (value) => {
    calls++;
    return String(value % 2);
  });
  assert.equal(calls, input.length);
  assert.deepEqual(
    groups.get('0'),
    input.filter((value) => value % 2 === 0),
  );
  assert.deepEqual(
    groups.get('1'),
    input.filter((value) => value % 2 === 1),
  );
});

test('Trends keeps repeated workflow, machine and failed step counts and newest links', () => {
  const now = Date.parse('2026-12-06T12:00:00');
  const runs: HistoryRun[] = Array.from({ length: 6 }, (_, index) => ({
    id: index,
    attempt: 1,
    repo: 'repo',
    workflow: 'Checks',
    branch: 'main',
    event: 'push',
    conclusion: index % 2 ? 'success' : 'failure',
    createdAt: new Date(now - index * 60_000).toISOString(),
    startedAt: new Date(now - index * 60_000).toISOString(),
    endedAt: new Date(now - index * 60_000 + 1000).toISOString(),
    url: `https://example.com/${index}`,
    jobs: { kinds: ['pc', 'github'], failedJob: 'test', failedStep: 'Run', failedUrl: null, waitMs: 0 },
  }));
  const trends = computeTrends(runs, { now, days: 7 });
  assert.equal(trends.now.runs, 6);
  assert.deepEqual(
    trends.workflows.map(({ runs, failed, lastFailUrl }) => [runs, failed, lastFailUrl]),
    [[6, 3, runs[0].url]],
  );
  assert.deepEqual(
    trends.machines.map(({ kind, runs, failed }) => [kind, runs, failed]),
    [
      ['pc', 6, 3],
      ['github', 6, 3],
    ],
  );
  assert.deepEqual(
    trends.steps.map(({ count, lastUrl }) => [count, lastUrl]),
    [[3, runs[0].url]],
  );
});
