import assert from 'node:assert/strict';
import { test } from 'node:test';
import { replacementRuns } from './superseded.ts';

const run = (id: number, changes: Record<string, unknown> = {}) => ({
  id,
  repo: 'local-ci',
  workflow: 'Checks',
  workflowId: 13,
  branch: 'main',
  event: 'push',
  headRepo: 'workbench-soft/local-ci',
  headSha: `sha-${id}`,
  status: 'in_progress',
  conclusion: null,
  jobs: [],
  pullRequests: [],
  ...changes,
});

test('main LocalCI Checks complete independently even after newer pushes', () => {
  const old = run(1);
  const newRun = run(2);
  assert.deepEqual(replacementRuns([old, newRun]), []);
});

test('superseded PR and release work still cancels to protect CI capacity', () => {
  const oldPr = run(1, { branch: 'feature', event: 'pull_request' });
  const nextPr = run(2, { branch: 'feature', event: 'pull_request' });
  assert.deepEqual(replacementRuns([oldPr, nextPr]), [{ run: oldPr, replacement: nextPr }]);
  const oldRelease = run(1, { workflow: 'Release', workflowId: 14 });
  const newRelease = run(3, { workflow: 'Release', workflowId: 14 });
  assert.deepEqual(replacementRuns([oldRelease, run(2), newRelease]), [{ run: oldRelease, replacement: newRelease }]);
});
