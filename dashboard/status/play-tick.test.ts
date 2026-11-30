import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPlayNight } from './play-tick.ts';

test('the night runs from 19:00 to 08:59 in Sydney, in summer time', () => {
  // Sydney is UTC+11 in November.
  assert.equal(isPlayNight(new Date('2026-11-30T07:59:00Z')), false); // 18:59
  assert.equal(isPlayNight(new Date('2026-11-30T08:00:00Z')), true); // 19:00
  assert.equal(isPlayNight(new Date('2026-11-30T13:00:00Z')), true); // 00:00
  assert.equal(isPlayNight(new Date('2026-11-30T21:59:00Z')), true); // 08:59
  assert.equal(isPlayNight(new Date('2026-11-30T22:00:00Z')), false); // 09:00
});

test('the night follows the Sydney clock in winter time', () => {
  // Sydney is UTC+10 in June.
  assert.equal(isPlayNight(new Date('2026-06-15T08:59:00Z')), false); // 18:59
  assert.equal(isPlayNight(new Date('2026-06-15T09:00:00Z')), true); // 19:00
  assert.equal(isPlayNight(new Date('2026-06-15T22:59:00Z')), true); // 08:59
  assert.equal(isPlayNight(new Date('2026-06-15T23:00:00Z')), false); // 09:00
});
