import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summarizeJobs as jobsSummary } from './run-history-jobs.ts';
import { toHistoryRun as convertRun } from './run-history-runs.ts';
import { summarizeJobs, toHistoryRun } from './run-history.ts';

const created = '2026-12-08T00:00:00Z';
const restarted = '2026-12-08T01:00:00Z';
const local = new Set(['BUILD-PC']);

function job(started_at: string | null, extra: Partial<Parameters<typeof summarizeJobs>[0][number]> = {}) {
  return {
    name: 'build',
    conclusion: 'success',
    runner_name: 'BUILD-PC',
    labels: ['self-hosted'],
    started_at,
    html_url: 'https://example.test/job',
    ...extra,
  };
}

test('a rerun preserves original creation and records its own start and attempt', () => {
  const run = toHistoryRun('local-ci', {
    id: 42,
    name: 'Checks',
    head_branch: 'main',
    event: 'push',
    status: 'completed',
    conclusion: 'success',
    created_at: created,
    run_started_at: restarted,
    run_attempt: 2,
    updated_at: '2026-12-08T01:05:00Z',
    html_url: 'https://example.test/run',
  });
  assert.equal(run.createdAt, created);
  assert.equal(run.startedAt, restarted);
  assert.equal(run.attempt, 2);
  assert.equal(summarizeJobs([job('2026-12-08T01:00:12Z')], run.startedAt, local).waitMs, 12_000);
});

test('runner wait uses the earliest valid start, not the first returned job', () => {
  const jobs = [
    job('2026-12-08T01:00:35Z'),
    job(null, { runner_name: null, conclusion: 'skipped' }),
    job('2026-12-08T01:00:12Z'),
  ];
  assert.equal(summarizeJobs(jobs, restarted, local).waitMs, 12_000);
  assert.deepEqual(summarizeJobs(jobs, restarted, local).kinds, ['pc']);
});

test('absent start evidence leaves wait unknown rather than zero', () => {
  const skipped = job(null, { runner_name: null, conclusion: 'skipped' });
  assert.deepEqual(summarizeJobs([skipped], created, local), {
    kinds: [],
    failedJob: null,
    failedStep: null,
    failedUrl: null,
    waitMs: null,
  });
  assert.equal(summarizeJobs([job(restarted)], null, local).waitMs, null);
});

test('timed out steps retain their failure link and clamp negative wait', () => {
  const timedOut = job(created, {
    conclusion: 'timed_out',
    steps: [
      { name: 'Checkout', conclusion: 'success' },
      { name: 'Tests', conclusion: 'timed_out' },
    ],
  });
  const summary = summarizeJobs([timedOut], restarted, local);
  assert.equal(summary.failedStep, 'Tests');
  assert.equal(summary.failedUrl, timedOut.html_url);
  assert.equal(summary.waitMs, 0);
});

test('history retains its public conversion and summary exports', () => {
  assert.equal(toHistoryRun, convertRun);
  assert.equal(summarizeJobs, jobsSummary);
});
