import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WorkflowRun } from './org-status.ts';
import {
  cancelIsDue,
  cancelledByGitHub,
  failedCheckReleases,
  noteRefusedCancel,
  type RefusedCancels,
  replacementRuns,
} from './superseded.ts';

const run = (id: number, change: Partial<WorkflowRun> = {}): WorkflowRun => ({
  id,
  repo: 'app',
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

test('a newer push or same-repository PR update replaces the same workflow source branch', () => {
  const old = run(1, { branch: 'feature', headRepo: 'workbench-soft/app' });
  const newer = run(10, { branch: 'feature', event: 'pull_request', headRepo: 'workbench-soft/app' });
  const others = [
    run(2, { repo: 'other', branch: 'feature' }),
    run(3, { branch: 'other' }),
    run(4, { workflowId: 2, branch: 'feature', headRepo: 'other-repo/app' }),
    run(5, { branch: 'feature', event: 'pull_request', headRepo: 'fork/app' }),
  ];
  assert.deepEqual(replacementRuns([old, newer, ...others]), [{ run: old, replacement: newer }]);
});

test('off main a newer push stops older Checks and Release from the same branch', () => {
  const oldChecks = run(1, { workflowId: 1, branch: 'feature', headRepo: 'org/app' });
  const oldRelease = run(2, { workflowId: 2, workflow: 'Release', branch: 'feature', headRepo: 'org/app' });
  const newest = run(3, { workflowId: 1, branch: 'feature', headRepo: 'org/app' });
  assert.deepEqual(replacementRuns([oldChecks, oldRelease, newest]), [
    { run: oldChecks, replacement: newest },
    { run: oldRelease, replacement: newest },
  ]);
});

test('off main a late callback of an older SHA cannot supersede the branch head', () => {
  const oldRelease = run(1, { event: 'workflow_run', workflowId: 2, branch: 'feature', headSha: 'old' });
  const currentChecks = run(2, { workflowId: 1, branch: 'feature', headSha: 'new' });
  const delayedRelease = run(3, { event: 'workflow_run', workflowId: 2, branch: 'feature', headSha: 'old' });
  assert.deepEqual(replacementRuns([oldRelease, currentChecks, delayedRelease]), [
    { run: oldRelease, replacement: currentChecks },
    { run: delayedRelease, replacement: currentChecks },
  ]);
});
test('reruns of the same commit and missing commit identities stop no build', () => {
  assert.deepEqual(replacementRuns([run(1), run(2, { headSha: 'commit-1' })]), []);
  assert.deepEqual(replacementRuns([run(1, { headSha: undefined }), run(2)]), []);
});

test('closing a PR without a new commit stops no build', () => {
  assert.deepEqual(replacementRuns([run(1, { event: 'pull_request' })]), []);
});

test('a finished newer build still replaces an older active build on any branch', () => {
  const old = run(1, { branch: 'feature/a' });
  const newer = run(2, { branch: 'feature/a', status: 'completed' });
  assert.deepEqual(replacementRuns([old, newer]), [{ run: old, replacement: newer }]);
});

test('a newer push hard-stops scheduled and workflow_run jobs on the same branch', () => {
  for (const event of ['schedule', 'workflow_run']) {
    const old = run(1, { event, branch: 'feature' });
    const push = run(2, { event: 'push', branch: 'feature' });
    assert.deepEqual(replacementRuns([old, push]), [{ run: old, replacement: push }]);
  }
});

test('a different commit replaces a push build with a manual build', () => {
  const old = run(1, { event: 'push' });
  const replacement = run(2, { event: 'workflow_dispatch' });
  assert.deepEqual(replacementRuns([old, replacement]), [{ run: old, replacement }]);
});

test('a newer push hard-stops a stale manual build on the same branch', () => {
  const bundle = run(1, { event: 'workflow_dispatch' });
  const push = run(2, { event: 'push' });
  assert.deepEqual(replacementRuns([bundle, push]), [{ run: bundle, replacement: push }]);
});

test('fork PRs with the same branch name keep their separate source repository scope', () => {
  const old = run(1, { event: 'pull_request', branch: 'feature', headRepo: 'fork-one/app' });
  const other = run(2, { event: 'pull_request', branch: 'feature', headRepo: 'fork-two/app' });
  assert.deepEqual(replacementRuns([old, other]), []);
});

test('a newer commit hard-stops started and queued release jobs on the same branch', () => {
  const job = (status: string) => ({ status }) as WorkflowRun['jobs'][number];
  const camera = { repo: 'memories', workflow: 'Shuttrix release', branch: 'main' };
  const running = run(1, { ...camera, status: 'queued', jobs: [job('in_progress'), job('queued')] });
  const waiting = run(2, { ...camera, workflowId: 2, status: 'queued', jobs: [job('queued')] });
  const newer = [
    run(10, { ...camera, headSha: 'new-head' }),
    run(11, { ...camera, workflowId: 2, headSha: 'new-head' }),
  ];
  assert.deepEqual(
    replacementRuns([running, waiting, ...newer]).map(({ run }) => run.id),
    [1, 2],
  );
  const other = run(3, { repo: 'memories', workflow: 'Release', jobs: [job('in_progress')] });
  assert.equal(replacementRuns([other, run(12, { repo: 'memories', workflow: 'Release' })]).length, 1);
});

test('failed Checks cancel releases only of the same repo, branch and SHA', () => {
  const checks = run(1, { status: 'completed', conclusion: 'failure' });
  const release = run(2, { workflow: 'Release Android', headSha: checks.headSha });
  const others = [
    run(3, { workflow: 'Release', headSha: 'different' }),
    run(4, { workflow: 'Release', headSha: checks.headSha, repo: 'other' }),
    run(5, { workflow: 'Release', headSha: checks.headSha, branch: 'feature' }),
    run(6, { workflow: 'Unrelated build', headSha: checks.headSha }),
  ];
  assert.deepEqual(failedCheckReleases([checks, release, ...others]), [{ run: release, replacement: checks }]);
});

test('a failed Checks job stops a release before other check jobs finish', () => {
  const checks = run(1, { jobs: [{ conclusion: 'failure' } as WorkflowRun['jobs'][number]] });
  const release = run(2, { workflow: 'Release', headSha: checks.headSha });
  assert.equal(failedCheckReleases([checks, release]).length, 1);
  assert.deepEqual(failedCheckReleases([{ ...checks, jobs: [] }, release]), []);
});

test('monorepo products use their own Checks workflow', () => {
  const mobile = run(1, { repo: 'memories', conclusion: 'failure' });
  const desktop = run(2, { repo: 'memories', workflow: 'Desktop release', headSha: mobile.headSha });
  const camera = run(3, { repo: 'memories', workflow: 'Shuttrix release', headSha: mobile.headSha });
  assert.deepEqual(failedCheckReleases([mobile, desktop, camera]), []);
  const checks = run(4, {
    repo: 'memories',
    workflow: 'Desktop checks',
    headSha: mobile.headSha,
    conclusion: 'failure',
  });
  assert.deepEqual(failedCheckReleases([mobile, checks, desktop, camera]), [{ run: desktop, replacement: checks }]);
});

test('a new check attempt supersedes an earlier failure of the same commit', () => {
  const old = run(1, { conclusion: 'failure' });
  const latest = run(2, { headSha: old.headSha });
  const release = run(3, { workflow: 'Release', headSha: old.headSha });
  assert.deepEqual(failedCheckReleases([old, latest, release]), []);
});

test('a release blocked by its publication guard records the matching failed check without another stop', () => {
  const checks = run(1, { conclusion: 'failure' });
  const release = run(2, {
    workflow: 'Release',
    headSha: checks.headSha,
    status: 'completed',
    conclusion: 'failure',
    jobs: [{ failedStep: 'Wait for matching checks before publication' } as WorkflowRun['jobs'][number]],
  });
  assert.deepEqual(failedCheckReleases([checks, release]), []);
  assert.deepEqual(failedCheckReleases([checks, release], true), [{ run: release, replacement: checks }]);
});

test('a cancel GitHub refuses waits longer before each try, up to 5 minutes', () => {
  const refused: RefusedCancels = new Map();
  assert.equal(cancelIsDue(refused, 7, 0), true);
  noteRefusedCancel(refused, 7, 0);
  assert.equal(cancelIsDue(refused, 7, 10_000), false);
  assert.equal(cancelIsDue(refused, 7, 20_000), true);
  assert.equal(cancelIsDue(refused, 8, 10_000), true);
  noteRefusedCancel(refused, 7, 20_000);
  assert.equal(cancelIsDue(refused, 7, 50_000), false);
  assert.equal(cancelIsDue(refused, 7, 60_000), true);

  // The sweep of 2026-11-09 tried one run every 10 s for 6 h 22 min: 2204 tries.
  let tries = 0;
  const stuck: RefusedCancels = new Map();
  for (let now = 0; now < 22_920_000; now += 10_000) {
    if (!cancelIsDue(stuck, 1, now)) continue;
    tries++;
    noteRefusedCancel(stuck, 1, now);
  }
  assert.equal(tries, 80);
});

test('a run GitHub cancelled is tied to the newer commit that started within 5 minutes before', () => {
  const cancelled = { status: 'completed', conclusion: 'cancelled', updatedAt: '2026-11-11T15:07:24Z' };
  const old = run(1, cancelled);
  const newer = run(10, { createdAt: '2026-11-11T15:07:22Z' });
  assert.deepEqual(cancelledByGitHub([old, newer]), [{ run: old, replacement: newer }]);
  // A run cancelled long after the newer one started, or before it, was stopped by someone else.
  assert.deepEqual(cancelledByGitHub([run(1, { ...cancelled, updatedAt: '2026-11-11T15:20:00Z' }), newer]), []);
  assert.deepEqual(cancelledByGitHub([run(1, { ...cancelled, updatedAt: '2026-11-11T15:00:00Z' }), newer]), []);
  assert.deepEqual(cancelledByGitHub([old, run(10, { createdAt: '2026-11-11T15:07:22Z', headSha: old.headSha })]), []);
  assert.deepEqual(cancelledByGitHub([run(1), newer]), []);
});
