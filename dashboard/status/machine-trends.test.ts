import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HistoryRun } from './run-history-file.ts';
import { machineRows } from './trend-rows.ts';
import { computeMachineTrends, computeTrends } from './trends.ts';

const now = Date.parse('2026-11-01T12:00:00');
const dayMs = 86_400_000;

function run(id: number, age: number, extra: Partial<HistoryRun> = {}): HistoryRun {
  const createdAt = new Date(now - age * dayMs).toISOString();
  return {
    id,
    attempt: 1,
    repo: 'memories',
    workflow: 'Checks',
    branch: 'main',
    event: 'push',
    conclusion: 'success',
    createdAt,
    startedAt: createdAt,
    endedAt: new Date(Date.parse(createdAt) + id * 1000).toISOString(),
    url: `https://example.com/${id}`,
    jobs: { kinds: ['pc', 'github'], failedJob: null, failedStep: null, failedUrl: null, waitMs: id * 100 },
    ...extra,
  };
}

test('machine card matches full Trends for local days and mixed outcomes', () => {
  const history = [
    run(1, 0),
    run(2, 1, { conclusion: 'timed_out' }),
    run(3, 2, { conclusion: 'cancelled' }),
    run(4, 3, { conclusion: 'skipped' }),
    run(5, 13),
    run(6, 14),
    run(7, -1),
    run(8, 0, { jobs: undefined }),
    run(9, 0, { createdAt: 'invalid' }),
  ];
  const snapshot = structuredClone(history);
  for (const days of [1, 7, 14, 90])
    assert.deepEqual(computeMachineTrends(history, now, days), computeTrends(history, { now, days }).machines);
  assert.deepEqual(history, snapshot);
});

test('machine card has no rows without counted runs with machines', () => {
  assert.deepEqual(computeMachineTrends([], now, 14), []);
  assert.deepEqual(computeMachineTrends([run(1, 0, { jobs: undefined })], now, 14), []);
});

test('machine rows preserve duplicate kinds, missing timings and stable ties', () => {
  const details = { failedJob: null, failedStep: null, failedUrl: null };
  const history = [
    run(1, 0),
    run(2, 0, {
      conclusion: 'failure',
      jobs: { ...details, kinds: ['github', 'github'], waitMs: null },
    }),
    run(3, 0, {
      startedAt: null,
      jobs: { ...details, kinds: ['pc', 'pc'], waitMs: 300 },
    }),
    run(4, 0, { jobs: undefined }),
    run(5, 0, { jobs: { ...details, kinds: [], waitMs: 500 } }),
  ];
  const snapshot = structuredClone(history);
  assert.deepEqual(machineRows(history), [
    { kind: 'pc', runs: 3, failed: 0, build: 1000, wait: 300 },
    { kind: 'github', runs: 3, failed: 2, build: 1000, wait: 100 },
  ]);
  assert.deepEqual(history, snapshot);
});

test('machine rows tolerate legacy history without machine kinds', () => {
  const legacy = JSON.parse(JSON.stringify({ ...run(1, 0), jobs: { waitMs: 100 } })) as HistoryRun;
  assert.deepEqual(machineRows([legacy]), []);
});
