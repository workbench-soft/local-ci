import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createdSince, jobMinutes, monthOf } from './blacksmith-accounting.ts';

test('the first count of a month reads the whole month', () => {
  assert.equal(createdSince({ month: '2026-11', runs: {} }), '2026-11-01T00:00:00Z');
});

test('a later count reads the runs since the last one, less 12 hours', () => {
  const ledger = { month: '2026-11', runs: {}, checkedAt: '2026-11-26T05:30:12.345Z' };
  assert.equal(createdSince(ledger), '2026-11-25T17:30:12Z');
});

test('the look back stops at the start of the month', () => {
  const ledger = { month: '2026-12', runs: {}, checkedAt: '2026-12-01T03:00:00.000Z' };
  assert.equal(createdSince(ledger), '2026-12-01T00:00:00Z');
});

test('Linux jobs round up each minute and weight by half the vCPU count', () => {
  assert.equal(
    jobMinutes({
      labels: ['blacksmith-4vcpu-ubuntu-2404'],
      started_at: '2026-12-14T00:00:00Z',
      completed_at: '2026-12-14T00:01:01Z',
    }),
    4,
  );
});

test('Windows jobs weight each minute by the full vCPU count', () => {
  assert.equal(
    jobMinutes({
      labels: ['Blacksmith-4vcpu-Windows-2025'],
      started_at: '2026-12-14T00:00:00Z',
      completed_at: '2026-12-14T00:10:00Z',
    }),
    40,
  );
});

test('a finished sub-minute job costs at least one weighted minute', () => {
  assert.equal(
    jobMinutes({
      labels: ['blacksmith-2vcpu-ubuntu-2404'],
      started_at: '2026-12-14T00:00:00Z',
      completed_at: '2026-12-14T00:00:00Z',
    }),
    1,
  );
});

test('other runners and unfinished jobs do not count', () => {
  const started_at = '2026-12-14T00:00:00Z';
  const completed_at = '2026-12-14T00:01:00Z';
  assert.equal(jobMinutes({ labels: ['ubuntu-latest'], started_at, completed_at }), 0);
  assert.equal(jobMinutes({ labels: ['blacksmith-2vcpu-ubuntu-2404'], started_at, completed_at: null }), 0);
  assert.equal(jobMinutes({ labels: ['blacksmith-2vcpu-ubuntu-2404'], started_at: null, completed_at }), 0);
});

test('the ledger month uses UTC rather than the local calendar', () => {
  assert.equal(monthOf(new Date('2026-12-01T00:30:00+01:00')), '2026-11');
});
