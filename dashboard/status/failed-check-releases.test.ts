import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linearFailedCheckReleases } from './failed-check-releases-baseline.ts';
import { failedCheckReleases } from './failed-check-releases.ts';
import type { WorkflowRun } from './org-status.ts';

const run = (id: number, change: Partial<WorkflowRun> = {}): WorkflowRun => ({
  id,
  repo: 'app',
  workflowId: 1,
  workflow: 'Checks',
  branch: 'main',
  event: 'push',
  headSha: 'commit',
  status: 'completed',
  conclusion: 'failure',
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

test('indexed matching agrees with the previous scan for mixed and duplicate identities', () => {
  const failed = run(1);
  const green = run(2, { conclusion: 'success' });
  const retry = run(3, { conclusion: 'timed_out' });
  const release = run(4, { workflow: 'Release', status: 'queued', conclusion: null });
  const blocked = run(5, {
    workflow: 'Release',
    jobs: [{ failedStep: 'Wait for matching checks before publication' } as WorkflowRun['jobs'][number]],
  });
  const mixed = [
    failed,
    green,
    retry,
    release,
    blocked,
    run(6, { ...release, id: 6, branch: 'other' }),
    run(7, { ...release, id: 7, headSha: undefined }),
    run(8, { ...release, id: 8, repo: 'other' }),
    run(9, { ...release, id: 9, headSha: 'other' }),
    run(10, { ...release, id: 10, workflow: 'Other build' }),
  ];
  for (const mode of [false, true]) {
    assert.deepEqual(failedCheckReleases(mixed, mode), linearFailedCheckReleases(mixed, mode));
    assert.deepEqual(
      failedCheckReleases([...mixed].reverse(), mode),
      linearFailedCheckReleases([...mixed].reverse(), mode),
    );
  }
  assert.deepEqual(failedCheckReleases(mixed), [{ run: release, replacement: retry }]);
  assert.deepEqual(failedCheckReleases(mixed, true), [{ run: blocked, replacement: retry }]);
  assert.deepEqual(failedCheckReleases([failed, green, release]), []);
});

test('indexed matching preserves decisions on a large snapshot and reports paired timings', () => {
  const checks = Array.from({ length: 600 }, (_, i) => run(i + 1, { repo: `app-${i % 40}`, headSha: `sha-${i}` }));
  const releases = checks.map((check, i) =>
    run(i + 601, {
      repo: check.repo,
      headSha: check.headSha,
      workflow: 'Release',
      status: 'queued',
      conclusion: null,
    }),
  );
  const runs = [...checks, ...releases];
  const expected = linearFailedCheckReleases(runs);
  assert.equal(expected.length, 600);
  assert.deepEqual(failedCheckReleases(runs), expected);
  const before: number[] = [];
  const after: number[] = [];
  const time = (match: typeof failedCheckReleases) => {
    const start = performance.now();
    const count = match(runs).length;
    const elapsed = performance.now() - start;
    assert.equal(count, 600);
    return elapsed;
  };
  for (let i = 0; i < 5; i++) {
    if (i % 2 === 0) {
      before.push(time(linearFailedCheckReleases));
      after.push(time(failedCheckReleases));
    } else {
      after.push(time(failedCheckReleases));
      before.push(time(linearFailedCheckReleases));
    }
  }
  const median = (samples: number[]) => [...samples].sort((a, b) => a - b)[2]!.toFixed(3);
  console.log(`failed-check-release-index: scan median ${median(before)} ms; indexed median ${median(after)} ms`);
});
