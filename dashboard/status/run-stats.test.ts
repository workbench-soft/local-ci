import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HistoryRun } from './run-history-file.ts';
import { recentFailRate, statsKey, workflowStats } from './run-stats.ts';

const now = Date.parse('2026-11-13T12:00:00Z');
const run = (id: number, daysAgo: number, conclusion: string, minutes = 10): HistoryRun => {
  const created = new Date(now - daysAgo * 86_400_000).toISOString();
  return {
    id,
    attempt: 1,
    repo: 'keeppad',
    workflow: 'Release',
    branch: 'main',
    event: 'push',
    conclusion,
    createdAt: created,
    startedAt: created,
    endedAt: new Date(Date.parse(created) + minutes * 60_000).toISOString(),
    url: `https://github.com/acme/keeppad/actions/runs/${id}`,
  };
};

test('workflowStats counts 30 days of one workflow and leaves skipped and older runs out', () => {
  const runs = [
    run(1, 1, 'success', 10),
    run(2, 2, 'success', 20),
    run(3, 3, 'failure'),
    run(4, 4, 'skipped'),
    run(5, 40, 'failure'),
  ];
  const stats = workflowStats(runs, now).get(statsKey('keeppad', 'Release'));
  assert.deepEqual(stats, {
    repo: 'keeppad',
    days: 30,
    runs: 3,
    failed: 1,
    failRate: 1 / 3,
    medianMs: 600_000,
    p90Ms: 1_200_000,
  });
});

test('recentFailRate looks at the last 7 days and skips cancelled runs', () => {
  const runs = [run(1, 1, 'success'), run(2, 2, 'failure'), run(3, 3, 'cancelled'), run(4, 10, 'failure')];
  assert.equal(recentFailRate(runs, now), 0.5);
  assert.equal(recentFailRate([], now), null);
});

test('recentFailRate counts the boundary and ignores malformed dates and non-results', () => {
  const runs = [
    run(1, 7, 'success'),
    run(2, 7, 'timed_out'),
    run(3, 7, 'startup_failure'),
    run(4, 7, 'cancelled'),
    run(5, 7, 'skipped'),
    run(6, 8, 'failure'),
    { ...run(7, 1, 'failure'), createdAt: 'invalid' },
  ];
  assert.equal(recentFailRate(runs, now), 2 / 3);
  assert.equal(recentFailRate([runs[3], runs[4], runs[5], runs[6]], now), null);
  assert.equal(recentFailRate(runs, now, 6), null);
});

test('recentFailRate does not read build times to count outcomes', () => {
  const success = run(1, 1, 'success');
  Object.defineProperty(success, 'startedAt', {
    get() {
      throw new Error('Failure-rate calculation must not read build times');
    },
  });
  assert.equal(recentFailRate([success, run(2, 1, 'failure')], now), 0.5);
});

test('workflowStats preserves nearest ranks, mixed outcomes and empty timing groups', () => {
  const runs = [
    ...[40, 10, 30, 10, 20].map((minutes, i) => run(i + 1, 1, 'success', minutes)),
    { ...run(6, 1, 'success'), startedAt: null },
    run(7, 1, 'timed_out'),
    run(8, 1, 'cancelled'),
    { ...run(9, 1, 'startup_failure'), workflow: 'Checks' },
  ];
  const groups = workflowStats(runs, now);
  const release = groups.get(statsKey('keeppad', 'Release'));
  assert.equal(release?.runs, 8);
  assert.equal(release?.failRate, 1 / 7);
  assert.equal(release?.medianMs, 1_200_000);
  assert.equal(release?.p90Ms, 2_400_000);
  const checks = groups.get(statsKey('keeppad', 'Checks'));
  assert.equal(checks?.failRate, 1);
  assert.equal(checks?.medianMs, null);
  assert.equal(checks?.p90Ms, null);
  assert.deepEqual([...groups.keys()], [statsKey('keeppad', 'Release'), statsKey('keeppad', 'Checks')]);
});
