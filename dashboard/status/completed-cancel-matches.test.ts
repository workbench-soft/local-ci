import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WorkflowRun } from './org-status.ts';
import { cancelledByGitHub } from './superseded.ts';

const run = (id: number, change: Partial<WorkflowRun> = {}): WorkflowRun => ({
  id,
  repo: 'app',
  workflowId: 1,
  workflow: 'Checks',
  branch: 'feature',
  event: 'push',
  headRepo: 'workbench-soft/app',
  headSha: `commit-${id}`,
  status: 'in_progress',
  conclusion: null,
  jobs: [],
  title: '',
  createdAt: '2026-12-08T00:04:00Z',
  startedAt: null,
  updatedAt: '',
  url: '',
  branchUrl: '',
  pullRequests: [],
  ...change,
});

const cancelled = () =>
  run(1, { status: 'completed', conclusion: 'cancelled', updatedAt: '2026-12-08T00:05:00Z' });

test('a push after cancellation does not erase an eligible earlier replacement', () => {
  const old = cancelled();
  const first = run(2);
  const later = run(3, { createdAt: '2026-12-08T00:06:00Z' });
  assert.deepEqual(cancelledByGitHub([later, old, first]), [{ run: old, replacement: first }]);
});

test('same-SHA retries and skipped runs cannot hide eligible evidence', () => {
  const old = cancelled();
  const first = run(2);
  const retry = run(3, { headSha: old.headSha });
  const skipped = run(4, { conclusion: 'skipped' });
  assert.deepEqual(cancelledByGitHub([old, retry, skipped, first]), [{ run: old, replacement: first }]);
});

test('use the latest eligible run from the same workflow and source repository', () => {
  const old = cancelled();
  const first = run(2);
  const newest = run(3);
  const otherWorkflow = run(4, { workflowId: 2 });
  const fork = run(5, { headRepo: 'other/app' });
  assert.deepEqual(cancelledByGitHub([old, newest, first, fork, otherWorkflow]), [
    { run: old, replacement: newest },
  ]);
});

test('five-minute window includes its boundaries and excludes invalid or late times', () => {
  const old = cancelled();
  for (const createdAt of ['2026-12-08T00:00:00Z', '2026-12-08T00:05:00Z']) {
    const replacement = run(2, { createdAt });
    assert.deepEqual(cancelledByGitHub([old, replacement]), [{ run: old, replacement }]);
  }
  for (const createdAt of ['2026-12-07T23:59:59Z', '2026-12-08T00:05:01Z', 'invalid']) {
    assert.deepEqual(cancelledByGitHub([old, run(2, { createdAt })]), []);
  }
});
