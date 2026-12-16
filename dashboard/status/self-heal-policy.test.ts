import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkWorkflow,
  classifyFailure,
  recoveryCandidates,
  followupAllowed,
  mergeAfterPreparation,
  verificationRetryAllowed,
  releaseCandidates,
  rebuildMissingReleaseCache,
  retryPlayMediaUpload,
  safeReleaseFailure,
  repairablePath,
  repairBranch,
  verifiedChecks,
} from './self-heal-policy.ts';

const sha = 'a'.repeat(40);
const other = 'b'.repeat(40);

test('recognizes the actual formatter failures before generic lint or infrastructure errors', () => {
  assert.equal(
    classifyFailure('Found 0 warnings and 0 errors.\nFormat issues found in above 3 files.', 'lint', 'failure'),
    'oxfmt',
  );
  assert.equal(classifyFailure('Format issues found in above 1 file.', 'lint', 'failure'), 'oxfmt');
  assert.equal(classifyFailure('Would reformat: src/a.py', 'lint', 'failure'), 'ruff-format');
  assert.equal(
    classifyFailure('ruff check\nFound 1 error.\n1 fixable with the --fix option.', 'lint', 'failure'),
    'ruff-lint',
  );
  assert.equal(classifyFailure('cargo fmt --check\nDiff in /a.rs:1:', 'lint', 'failure'), 'rustfmt');
  assert.equal(classifyFailure('ktlintCheck FAILED', 'lint', 'failure'), 'ktlint');
  assert.equal(classifyFailure('markdownlint\nREADME.md:2 MD013', 'lint', 'failure'), 'markdownlint');
  assert.equal(classifyFailure('oxlint\nFound 2 warnings and 0 errors.', 'lint', 'failure'), 'oxlint');
  assert.equal(classifyFailure('shfmt -d\ndiff -u a b', 'lint', 'failure'), 'shfmt');
});

test('only explicit infrastructure failures are retried; unknown test failures are investigated', () => {
  assert.equal(classifyFailure('Error: ECONNRESET', 'install', 'failure'), 'retry');
  assert.equal(classifyFailure('Expected 1 but received 2', 'test', 'failure'), 'investigate');
  assert.equal(classifyFailure('Tests exceeded timeout', 'test', 'timed_out'), 'investigate');
  assert.equal(classifyFailure('Checks of abcdef0: missing', 'gate', 'failure'), 'missing-checks');
});

test('repair paths cannot change policy, workflow, dependency, or executable configuration', () => {
  for (const path of ['src/a.ts', 'src/a.kt', 'web/style.css', 'tests/test_sound.py', 'docs/parity.md'])
    assert.equal(repairablePath(path), true, path);
  for (const path of [
    '.github/workflows/checks.yml',
    '../a.ts',
    'src\\a.ts',
    'AGENTS.md',
    'package.json',
    'pnpm-lock.yaml',
    'tsconfig.json',
    'src/.env',
    'build.gradle.kts',
  ])
    assert.equal(repairablePath(path), false, path);
  assert.equal(repairablePath('tests/test_sound.py', true), false);
  assert.equal(repairablePath('src/source.ts', true), true);
  assert.equal(repairBranch(sha), 'ci-heal/' + sha);
  assert.throws(() => repairBranch('main'));
});

test('only deterministic repairs can merge before optional branch checks', () => {
  for (const kind of ['oxfmt', 'ruff-format', 'ruff-lint', 'oxlint', 'markdownlint', 'rustfmt', 'ktlint', 'shfmt'] as const)
    assert.equal(mergeAfterPreparation(kind), true, kind);
  assert.equal(mergeAfterPreparation('ai'), false);
});

test('a repair requires every check to pass on exactly its own branch and head', () => {
  const branch = repairBranch(sha);
  const green = { status: 'completed', conclusion: 'success', head_sha: other, head_branch: branch };
  assert.equal(verifiedChecks([green, green], other, branch), true);
  assert.equal(verifiedChecks([], other, branch), false);
  assert.equal(verifiedChecks([green, undefined], other, branch), false);
  assert.equal(verifiedChecks([{ ...green, head_sha: sha }], other, branch), false);
  assert.equal(verifiedChecks([{ ...green, head_branch: 'main' }], other, branch), false);
  assert.equal(verifiedChecks([{ ...green, conclusion: 'skipped' }], other, branch), false);
  assert.equal(verifiedChecks([{ ...green, status: 'in_progress' }], other, branch), false);
});

test('only the newest failing check on main is eligible', () => {
  const now = Date.now();
  const original = {
    id: 1,
    repo: 'sample',
    workflow: 'Checks',
    workflowId: 12,
    branch: 'main',
    headSha: sha,
    event: 'push',
    status: 'completed',
    conclusion: 'failure',
    createdAt: new Date(now - 1000).toISOString(),
  };
  assert.deepEqual(recoveryCandidates([original], now), [original]);
  assert.deepEqual(recoveryCandidates([original, { ...original, id: 2, status: 'queued' }], now), []);
  assert.deepEqual(recoveryCandidates([{ ...original, branch: 'feature' }], now), []);
  assert.deepEqual(recoveryCandidates([{ ...original, conclusion: 'cancelled' }], now), []);
  assert.deepEqual(
    recoveryCandidates([{ ...original, createdAt: new Date(now - 49 * 3600_000).toISOString() }], now),
    [],
  );
  assert.equal(checkWorkflow('Release'), false);
  assert.equal(checkWorkflow('Shuttrix checks'), true);
});

test('release retry requires failure before any irreversible publication', () => {
  const fail = (name: string) => ({ conclusion: 'failure', steps: [{ name, conclusion: 'failure' }] });
  assert.equal(safeReleaseFailure([fail('Check that Checks passed on this commit')]), 'gate');
  assert.equal(safeReleaseFailure([fail('Run actions/checkout')]), 'infrastructure');
  assert.equal(safeReleaseFailure([fail('Send the bundle to Google Play')]), null);
  assert.equal(
    safeReleaseFailure([
      {
        conclusion: 'failure',
        steps: [
          { name: 'Publish release', conclusion: 'success' },
          { name: 'Build', conclusion: 'failure' },
        ],
      },
    ]),
    null,
  );
  assert.deepEqual(releaseCandidates([], Date.now()), []);
});

test('verification follow-up is limited to the recorded base and head and at most three deterministic passes', () => {
  const base = 'a'.repeat(40);
  const head = 'b'.repeat(40);
  const repair = { base, head, kind: 'oxfmt' };
  assert.equal(followupAllowed(repair, base, head, 'ruff-format'), true);
  assert.equal(followupAllowed({ ...repair, passes: 2 }, base, head, 'ktlint'), true);
  assert.equal(followupAllowed({ ...repair, passes: 3 }, base, head, 'oxfmt'), false);
  assert.equal(followupAllowed({ ...repair, kind: 'ai' }, base, head, 'oxfmt'), true);
  assert.equal(followupAllowed({ ...repair, kind: 'ai' }, base, head, 'oxlint'), false);
  assert.equal(followupAllowed(repair, head, head, 'oxfmt'), false);
  assert.equal(followupAllowed(repair, base, base, 'oxfmt'), false);
  assert.equal(followupAllowed(repair, base, head, 'investigate'), false);
  assert.equal(verificationRetryAllowed('failure', 1, 'retry'), true);
  assert.equal(verificationRetryAllowed('failure', 2, 'retry'), false);
  assert.equal(verificationRetryAllowed('cancelled', 1, 'retry'), false);
});

test('deployment recovery recognizes site pipelines but not a different target revision or store scheduler', () => {
  const now = Date.now();
  const run = {
    id: 1,
    repo: 'app',
    workflow: 'Deploy site ' + sha,
    workflowId: 1,
    branch: 'main',
    headSha: sha,
    event: 'workflow_run',
    status: 'completed',
    conclusion: 'failure',
    createdAt: new Date(now).toISOString(),
  };
  assert.deepEqual(releaseCandidates([run], now), [run]);
  assert.deepEqual(releaseCandidates([{ ...run, workflow: 'Deploy' }], now).length, 1);
  assert.deepEqual(releaseCandidates([{ ...run, workflow: 'Deploy site ' + other }], now), []);
  assert.deepEqual(releaseCandidates([{ ...run, workflow: 'Store release' }], now), []);
});

test('missing release cache rebuilds only an original build with no publication attempted', () => {
  const jobs = [
    {
      name: 'build (Play bundle)',
      conclusion: 'success',
      steps: [
        { name: 'Build the signed Play bundle', conclusion: 'success' },
        { name: 'Run actions/cache/save@abc', conclusion: 'success' },
      ],
    },
    {
      name: 'publish',
      conclusion: 'failure',
      steps: [
        { name: 'Run actions/cache/restore@abc', conclusion: 'failure' },
        { name: 'Send the bundle to Google Play', conclusion: 'skipped' },
      ],
    },
  ];
  const log = 'Failed to restore cache entry. Exiting as fail-on-cache-miss is set. Input key: release-123-aab';
  assert.equal(rebuildMissingReleaseCache('workflow_dispatch', jobs, log), true);
  assert.equal(rebuildMissingReleaseCache('workflow_run', jobs, log), false);
  assert.equal(rebuildMissingReleaseCache('workflow_dispatch', jobs, 'cache unavailable'), false);
  assert.equal(
    rebuildMissingReleaseCache('workflow_dispatch', [{ ...jobs[0], conclusion: 'skipped' }, jobs[1]], log),
    false,
  );
  assert.equal(
    rebuildMissingReleaseCache(
      'workflow_dispatch',
      [jobs[0], { ...jobs[1], steps: [...jobs[1].steps, { name: 'Upload to store', conclusion: 'success' }] }],
      log,
    ),
    false,
  );
});

test('a skipped workflow-run does not conceal an earlier failed release', () => {
  const now = Date.now();
  const run = {
    id: 1,
    repo: 'app',
    workflow: 'Release',
    workflowId: 1,
    branch: 'main',
    headSha: sha,
    event: 'workflow_dispatch',
    status: 'completed',
    conclusion: 'failure',
    createdAt: new Date(now - 1000).toISOString(),
  };
  assert.deepEqual(
    releaseCandidates(
      [run, { ...run, id: 2, event: 'workflow_run', conclusion: 'skipped', createdAt: new Date(now).toISOString() }],
      now,
    ),
    [run],
  );
  assert.deepEqual(
    releaseCandidates([run, { ...run, id: 2, conclusion: 'success', createdAt: new Date(now).toISOString() }], now),
    [],
  );
});

test('only a single interrupted Play media upload in an uncommitted edit can retry', () => {
  const jobs = [
    {
      name: 'android (aab)',
      conclusion: 'success',
      steps: [{ name: 'Build the signed bundle', conclusion: 'success' }],
    },
    {
      name: 'publish',
      conclusion: 'failure',
      steps: [
        { name: 'Tag the commit and publish the release', conclusion: 'skipped' },
        { name: 'Send the bundle to Google Play', conclusion: 'failure' },
      ],
    },
  ];
  const log =
    "Validating tracks: 'production'\nUploading dist/app.aab\n##[error]request to https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/com.example.app/edits/123/bundles?uploadType=media failed, reason: socket hang up\n";
  assert.equal(retryPlayMediaUpload('workflow_dispatch', jobs, log), true);
  assert.equal(retryPlayMediaUpload('workflow_run', jobs, log), false);
  assert.equal(
    retryPlayMediaUpload('workflow_dispatch', jobs, log.replace('bundles?uploadType=media', ':commit')),
    false,
  );
  assert.equal(
    retryPlayMediaUpload('workflow_dispatch', jobs, log.replace('socket hang up', 'permission denied')),
    false,
  );
  assert.equal(retryPlayMediaUpload('workflow_dispatch', jobs, log + 'Uploading another.aab\n'), false);
  assert.equal(retryPlayMediaUpload('workflow_dispatch', jobs, log + 'Committing edit\n'), false);
  assert.equal(
    retryPlayMediaUpload(
      'workflow_dispatch',
      [...jobs, { name: 'other', conclusion: 'success', steps: [{ name: 'Upload to store', conclusion: 'success' }] }],
      log,
    ),
    false,
  );
});
