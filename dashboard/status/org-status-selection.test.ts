import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apiRun, freshModule } from './org-status-fixture.ts';

test('pickRuns keeps the latest 5 runs and every unfinished run past them', async () => {
  const { pickRuns } = await freshModule();
  const statuses = [
    'queued',
    'queued',
    'queued',
    'queued',
    'queued',
    'in_progress',
    'completed',
    'queued',
    'completed',
  ];
  const picked = pickRuns(statuses.map((status, index) => ({ status, index })));
  assert.deepEqual(
    picked.map((run) => run.index),
    [0, 1, 2, 3, 4, 5, 7],
  );
});

test('busy repos retain a release check and the newest replacement past the display limit', async () => {
  const { pickRuns } = await freshModule();
  const unrelated = Array.from({ length: 5 }, (_, i) => ({ ...apiRun(20 - i), workflow_id: 99 }));
  const check = { ...apiRun(8), workflow_id: 1, head_sha: 'release-sha', conclusion: 'failure' };
  const newestBuild = { ...apiRun(7), workflow_id: 2 };
  const olderBuild = { ...apiRun(6), workflow_id: 2, status: 'in_progress' };
  const release = { ...apiRun(5), workflow_id: 3, status: 'in_progress', head_sha: 'release-sha' };
  const selected = pickRuns([...unrelated, check, newestBuild, olderBuild, release]);
  assert.ok(selected.includes(check));
  assert.ok(selected.includes(newestBuild));
});

test('recovery keeps the most recent main validation and real release even behind unrelated PR runs', async () => {
  const { pickRuns } = await freshModule();
  const unrelated = Array.from({ length: 6 }, (_, i) => ({
    ...apiRun(40 - i),
    workflow_id: 99,
    head_branch: 'feature',
  }));
  const skipped = { ...apiRun(30), name: 'Release', workflow_id: 2, event: 'workflow_run', conclusion: 'skipped' };
  const checks = { ...apiRun(29), name: 'Checks', workflow_id: 1, conclusion: 'failure' };
  const release = { ...apiRun(28), name: 'Release', workflow_id: 2, event: 'workflow_dispatch', conclusion: 'failure' };
  const older = { ...apiRun(27), name: 'Checks', workflow_id: 1, conclusion: 'failure' };
  const picked = pickRuns([...unrelated, skipped, checks, release, older]);
  assert.ok(picked.includes(checks));
  assert.ok(picked.includes(release));
  assert.ok(!picked.includes(older));
});
