import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HistoryRun } from './run-history-file.ts';
import { indexTrendDays } from './trend-days.ts';
import { computeTrends, dayKey } from './trends.ts';

const now = Date.parse('2026-11-13T12:00:00');
const dayMs = 86_400_000;

function run(id: number, days: number, conclusion = 'success', repo = 'memories'): HistoryRun {
  const createdAt = new Date(now - days * dayMs).toISOString();
  return {
    id,
    attempt: 1,
    repo,
    workflow: 'Checks',
    branch: 'main',
    event: 'push',
    conclusion,
    createdAt,
    startedAt: createdAt,
    endedAt: new Date(Date.parse(createdAt) + 60_000).toISOString(),
    url: `https://github.com/acme/${repo}/actions/runs/${id}`,
  };
}

test('day index matches repeated filtering with duplicate and overlapping keys', () => {
  const runs = [run(1, 0), run(2, 1), run(3, 0), run(4, 3), run(5, 10)];
  const keys = [dayKey(now - dayMs), dayKey(now), dayKey(now), dayKey(now - 2 * dayMs)];
  const beforeKeys = [dayKey(now - 3 * dayMs), dayKey(now - dayMs)];
  const keyOf = (item: HistoryRun) => dayKey(Date.parse(item.createdAt));
  const { inPeriod, earlier, byDay } = indexTrendDays(runs, keys, beforeKeys);
  assert.deepEqual(
    inPeriod,
    runs.filter((item) => keys.includes(keyOf(item))),
  );
  assert.deepEqual(
    earlier,
    runs.filter((item) => beforeKeys.includes(keyOf(item))),
  );
  const actualDays = keys.map((key) => byDay.get(key) ?? []);
  const expectedDays = keys.map((key) => runs.filter((item) => keyOf(item) === key));
  assert.deepEqual(actualDays, expectedDays);
  assert.deepEqual(indexTrendDays(runs, [], []), { inPeriod: [], earlier: [], byDay: new Map() });
});

test('Trends keeps empty days, repo filtering, skipped results and history coverage', () => {
  const runs = [
    run(1, 0),
    run(2, 0, 'failure'),
    run(3, 0, 'cancelled'),
    run(4, 0, 'skipped'),
    run(5, 1, 'failure', 'tickalot'),
    run(6, 8, 'failure'),
    run(7, 20),
  ];
  const options = { now, days: 7, repo: 'memories' };
  const result = computeTrends(runs, options);
  assert.equal(result.now.runs, 3);
  assert.equal(result.now.failRate, 0.5);
  assert.equal(result.before, null);
  const emptyDayCounts = result.days.slice(0, -1).map((day) => day.success + day.failure + day.cancelled);
  assert.deepEqual(emptyDayCounts, [0, 0, 0, 0, 0, 0]);
  const today = result.days.at(-1)!;
  assert.deepEqual([today.success, today.failure, today.cancelled], [1, 1, 1]);
  assert.deepEqual(result.repos, ['memories', 'tickalot']);
  const covered = computeTrends(runs, { ...options, coveredFrom: now - 20 * dayMs });
  assert.deepEqual(covered.before, { runs: 1, failRate: 1, build: null, wait: null });
  assert.equal(computeTrends(runs, { now, days: 0 }).now.runs, 0);
});
