import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HistoryRun } from './run-history-file.ts';
import { computeMachineTrends, computeTrends } from './trends.ts';

function run(id: number, day: string): HistoryRun {
  const createdAt = new Date(`${day}T00:05:00`).toISOString();
  return {
    id,
    attempt: 1,
    repo: 'local-ci',
    workflow: 'Checks',
    branch: 'main',
    event: 'push',
    conclusion: 'success',
    createdAt,
    startedAt: createdAt,
    endedAt: createdAt,
    url: `https://example.com/${id}`,
    jobs: { kinds: ['pc'], failedJob: null, failedStep: null, failedUrl: null, waitMs: 0 },
  };
}

test('local calendar periods keep every date across both Sydney clock changes', () => {
  const previousZone = process.env.TZ;
  process.env.TZ = 'Australia/Sydney';
  try {
    const cases = [
      {
        time: '2026-04-05T23:30:00',
        previous: ['2026-03-31', '2026-04-01', '2026-04-02'],
        current: ['2026-04-03', '2026-04-04', '2026-04-05'],
      },
      {
        time: '2026-10-05T00:30:00',
        previous: ['2026-09-30', '2026-10-01', '2026-10-02'],
        current: ['2026-10-03', '2026-10-04', '2026-10-05'],
      },
    ];
    for (const { time, previous, current } of cases) {
      const now = Date.parse(time);
      const history = [...previous, ...current].map((day, i) => run(i + 1, day));
      const coveredFrom = Date.parse(`${previous[0]}T00:00:00`);
      const result = computeTrends(history, { now, days: 3, coveredFrom });
      assert.deepEqual(
        result.days.map((day) => day.key),
        current,
      );
      assert.deepEqual(
        result.days.map((day) => day.success),
        [1, 1, 1],
      );
      assert.equal(result.now.runs, 3);
      assert.equal(result.before?.runs, 3);
      assert.equal(result.machines[0].runs, 3);
      assert.deepEqual(computeMachineTrends(history, now, 3), result.machines);
    }
  } finally {
    if (previousZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousZone;
  }
});
