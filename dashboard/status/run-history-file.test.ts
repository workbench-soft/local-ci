import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type HistoryRun, keepDays, mergeRuns } from './run-history-file.ts';

const now = Date.parse('2026-12-07T00:00:00Z');
const cutoff = now - keepDays * 86_400_000;

function run(id: number, createdAt: string, extra: Partial<HistoryRun> = {}): HistoryRun {
  return {
    id,
    attempt: 1,
    repo: 'example',
    workflow: 'Checks',
    branch: 'main',
    event: 'push',
    conclusion: 'success',
    createdAt,
    startedAt: null,
    endedAt: '2026-12-07T00:00:01Z',
    url: 'https://example.com',
    ...extra,
  };
}

test('history keeps stable ties and the inclusive cutoff, excluding invalid dates', () => {
  const edge = run(1, new Date(cutoff).toISOString());
  const first = run(2, '2026-12-06T00:00:00Z');
  const second = run(3, '2026-12-06T01:00:00+01:00');
  const newest = run(4, '2026-12-07T00:00:00Z');
  const expired = run(5, new Date(cutoff - 1).toISOString());
  const invalid = run(6, 'invalid');
  const kept = [edge, first, expired, second, invalid];
  const fresh = [newest];
  assert.deepEqual(mergeRuns(kept, fresh, now), [newest, first, second, edge]);
  assert.deepEqual(kept, [edge, first, expired, second, invalid]);
  assert.deepEqual(fresh, [newest]);
  assert.deepEqual(mergeRuns([], [], now), []);
});

test('history sorts mixed dates like the previous filter and sort', () => {
  const mixed = Array.from({ length: 1000 }, (_, id) =>
    run(id, new Date(now - ((id * 7919) % 1000) * 10_000_000).toISOString()),
  );
  const expected = mixed
    .filter((item) => Date.parse(item.createdAt) >= cutoff)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  assert.deepEqual(mergeRuns(mixed, [], now), expected);
  assert.deepEqual(mergeRuns(expected, [], now), expected);
});

test('history preserves cached jobs only for unchanged attempts', () => {
  const jobs = { kinds: [], failedJob: null, failedStep: null, failedUrl: null, waitMs: 1 };
  const old = run(1, '2026-12-06T00:00:00Z', { jobs });
  const same = run(1, old.createdAt);
  const retry = run(1, old.createdAt, { attempt: 2 });
  const changed = run(1, old.createdAt, { endedAt: '2026-12-07T00:00:02Z' });
  assert.deepEqual(mergeRuns([old], [same], now), [{ ...same, jobs }]);
  assert.deepEqual(mergeRuns([old], [retry], now), [retry]);
  assert.deepEqual(mergeRuns([retry], [same], now), [retry]);
  assert.deepEqual(mergeRuns([old], [changed], now), [changed]);
});
