import assert from 'node:assert/strict';
import { test } from 'node:test';
import { percentile, spread } from './trend-metrics.ts';

test('spread returns both nearest ranks without changing the samples', () => {
  const values = [10, 1, 9, 2, 8, 3, 7, 4, 6, 5];
  assert.deepEqual(spread(values), { median: 5, p90: 9 });
  assert.deepEqual(values, [10, 1, 9, 2, 8, 3, 7, 4, 6, 5]);
});

test('spread handles empty, singleton and repeated samples', () => {
  assert.deepEqual(spread([]), { median: null, p90: null });
  assert.deepEqual(spread([0]), { median: 0, p90: 0 });
  assert.deepEqual(spread([5, 0, 5, 0]), { median: 0, p90: 5 });
});

test('spread agrees with separate percentile calls on a large unsorted sample', () => {
  const values = Array.from({ length: 10_000 }, (_, index) => (index * 7919) % 1009);
  assert.deepEqual(spread(values), { median: percentile(values, 0.5), p90: percentile(values, 0.9) });
});

test('single percentile keeps rank clamping and empty behavior', () => {
  assert.equal(percentile([3, 1, 2], -1), 1);
  assert.equal(percentile([3, 1, 2], 2), 3);
  assert.equal(percentile([], 0.5), null);
});
