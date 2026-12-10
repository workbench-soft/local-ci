import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WorkflowRun } from './org-status.ts';
import { cancelledByGitHub, replacementRuns } from './superseded.ts';

const run = (id: number, change: Partial<WorkflowRun> = {}): WorkflowRun => ({
  id,
  repo: 'workbench-soft.github.io',
  workflowId: 1,
  workflow: 'Checks',
  branch: 'main',
  event: 'push',
  headSha: `commit-${id}`,
  status: 'in_progress',
  conclusion: null,
  jobs: [],
  title: '',
  createdAt: '',
  startedAt: null,
  updatedAt: '',
  url: '',
  branchUrl: '',
  pullRequests: [],
  ...change,
});
const spatial = { workflowId: 7, workflow: 'Kinetic spatial determinism' };

test('a path-filtered main run survives an unrelated newer main push', () => {
  // 2026-12-10: run 48660099067 died 28 s after push 29c5d0ce, which started only Checks.
  for (const event of ['push', 'workflow_dispatch', 'schedule']) {
    const gate = run(1, { ...spatial, event, headSha: '3879ad7a' });
    const checks = run(2, { headSha: '29c5d0ce' });
    assert.deepEqual(replacementRuns([gate, checks]), []);
  }
});

test('a same-workflow newer main run still supersedes the older one', () => {
  const gate = run(1, { ...spatial, headSha: '3879ad7a' });
  const checks = run(2, { headSha: '29c5d0ce' });
  const newerGate = run(3, { ...spatial, event: 'workflow_dispatch', headSha: '29c5d0ce' });
  assert.deepEqual(replacementRuns([gate, checks, newerGate]), [{ run: gate, replacement: newerGate }]);
  assert.deepEqual(replacementRuns([gate, run(4, { ...spatial, headSha: gate.headSha })]), []);
});

test('a main workflow_run callback is ordered by its commit, not its run id', () => {
  const release = { workflowId: 2, workflow: 'Release', event: 'workflow_run' };
  const oldChecks = run(1, { headSha: 'old' });
  const oldRelease = run(2, { ...release, headSha: 'old' });
  const newChecks = run(3, { headSha: 'new' });
  const newRelease = run(4, { ...release, headSha: 'new' });
  const delayedRelease = run(5, { ...release, headSha: 'old' });
  assert.deepEqual(replacementRuns([oldChecks, oldRelease, newChecks, delayedRelease]), [
    { run: oldChecks, replacement: newChecks },
  ]);
  assert.deepEqual(replacementRuns([oldChecks, oldRelease, newChecks, newRelease, delayedRelease]), [
    { run: oldChecks, replacement: newChecks },
    { run: oldRelease, replacement: newRelease },
    { run: delayedRelease, replacement: newRelease },
  ]);
  // A callback with no push or dispatch of its commit in sight keeps running.
  assert.deepEqual(replacementRuns([run(6, { ...release, headSha: 'lost' }), newChecks, newRelease]), []);
});

test('master counts as a default branch and feature branches keep the cross-workflow sweep', () => {
  const master = (id: number, change: Partial<WorkflowRun> = {}) => run(id, { branch: 'master', ...change });
  assert.deepEqual(replacementRuns([master(1, spatial), master(2)]), []);
  const gate = run(1, { ...spatial, branch: 'feature' });
  const push = run(2, { branch: 'feature' });
  assert.deepEqual(replacementRuns([gate, push]), [{ run: gate, replacement: push }]);
});

test('GitHub cancel evidence on main names only a newer run of the same workflow', () => {
  const cancelled = { status: 'completed', conclusion: 'cancelled', updatedAt: '2026-12-10T22:23:42Z' };
  const gate = run(1, { ...spatial, ...cancelled, headSha: '3879ad7a' });
  const checks = run(2, { headSha: '29c5d0ce', createdAt: '2026-12-10T22:23:14Z' });
  assert.deepEqual(cancelledByGitHub([gate, checks]), []);
  const newerGate = run(3, { ...spatial, headSha: '29c5d0ce', createdAt: '2026-12-10T22:23:20Z' });
  assert.deepEqual(cancelledByGitHub([gate, checks, newerGate]), [{ run: gate, replacement: newerGate }]);
});
