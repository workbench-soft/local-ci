import assert from 'node:assert/strict';
import { test } from 'node:test';
import { failedNewest } from './verdict.ts';
import { releaseCandidates } from './self-heal-policy.ts';
import { now, publisher, releaseRun } from './release-evidence-fixtures.ts';
import { toRunJob } from './job-data.ts';
import type { ApiJob } from './org-api-types.ts';

function publishJob(stepName: string) {
  return toRunJob({
    id: 1,
    name: 'publish',
    status: 'completed',
    conclusion: 'success',
    runner_name: 'runner',
    labels: [],
    started_at: null,
    completed_at: null,
    html_url: 'https://github.com/job/1',
    steps: [{ name: stepName, status: 'completed', conclusion: 'success' }],
  } satisfies ApiJob);
}
const published = publishJob('Tag the commit and publish the release');
const ids = <T extends { id: number }>(runs: T[]) => runs.map((run) => run.id);

test('failed push remains actionable through a green no-op wrapper', () => {
  const runs = [publisher(2), releaseRun(1)];
  assert.deepEqual(ids(failedNewest(runs)), [1]);
  assert.deepEqual(ids(releaseCandidates(runs, now)), [1]);
});

test('actual publication for the same revision resolves the failure', () => {
  for (const job of [published, publishJob('Recheck Checks and publish the release')]) {
    const runs = [publisher(2, { jobs: [job] }), releaseRun(1)];
    assert.deepEqual(failedNewest(runs), []);
    assert.deepEqual(releaseCandidates(runs, now), []);
    const otherRevision = [publisher(2, { jobs: [job], headSha: 'b'.repeat(40) }), releaseRun(1)];
    assert.deepEqual(ids(failedNewest(otherRevision)), [1]);
    assert.deepEqual(ids(releaseCandidates(otherRevision, now)), [1]);
  }
});

test('an older revision publisher cannot hide a newer failed commit', () => {
  const runs = [publisher(3, { jobs: [published] }), releaseRun(2, { headSha: 'b'.repeat(40) }), releaseRun(1)];
  assert.deepEqual(ids(failedNewest(runs)), [2]);
  assert.deepEqual(ids(releaseCandidates(runs, now)), [2]);
});

test('publication on another branch, workflow or unknown revision is not recovery', () => {
  for (const changes of [{ branch: 'feature' }, { workflowId: 11 }, { headSha: undefined }]) {
    const runs = [publisher(2, { jobs: [published], ...changes }), releaseRun(1)];
    assert.deepEqual(ids(failedNewest(runs)), [1]);
    assert.deepEqual(ids(releaseCandidates(runs, now)), [1]);
  }
});

test('a new substantive push still replaces the earlier failure', () => {
  assert.deepEqual(
    failedNewest([releaseRun(2, { conclusion: 'success', headSha: 'b'.repeat(40) }), releaseRun(1)]),
    [],
  );
});

test('cancelled callbacks leave the failure visible while respecting an explicit stop for automation', () => {
  for (const headSha of ['a'.repeat(40), undefined]) {
    const runs = [publisher(2, { conclusion: 'cancelled', headSha }), releaseRun(1)];
    assert.deepEqual(ids(failedNewest(runs)), [1]);
    assert.deepEqual(releaseCandidates(runs, now), []);
  }
});

test('an actual retry in progress temporarily replaces the older failure', () => {
  const runs = [publisher(2, { status: 'in_progress', conclusion: null }), releaseRun(1)];
  assert.deepEqual(failedNewest(runs), []);
  assert.deepEqual(releaseCandidates(runs, now), []);
});

test('numeric run id breaks equal timestamp ties independently of input order', () => {
  const success = releaseRun(2, { conclusion: 'success', createdAt: releaseRun(1).createdAt });
  for (const runs of [
    [success, releaseRun(1)],
    [releaseRun(1), success],
  ]) {
    assert.deepEqual(failedNewest(runs), []);
    assert.deepEqual(releaseCandidates(runs, now), []);
  }
  const newer = releaseRun(3, { createdAt: success.createdAt });
  assert.deepEqual(ids(failedNewest([success, newer, releaseRun(1)])), [3]);
});
