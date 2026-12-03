import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

// The Oracle runners run on Linux, so the test runs where the CI checks run.
const skip = process.platform === 'win32';
const hook = join(import.meta.dirname, '..', '..', 'runner', 'clean-work.sh');
const tenDaysAgo = new Date(Date.now() - 10 * 24 * 3600 * 1000);

// A runner folder like ~/actions-runner/workbench-soft-2: _work with the current repo, an old one,
// a fresh one and the runner's own folders, and _diag with an old and a new log.
function runnerFolder() {
  const runner = mkdtempSync(join(tmpdir(), 'clean-work-sh-'));
  const work = join(runner, '_work');
  for (const name of ['current', 'old', 'fresh', '_actions', '_temp']) mkdirSync(join(work, name), { recursive: true });
  utimesSync(join(work, 'old'), tenDaysAgo, tenDaysAgo);
  mkdirSync(join(runner, '_diag'));
  for (const name of ['Worker_old.log', 'Worker_new.log']) writeFileSync(join(runner, '_diag', name), 'log');
  utimesSync(join(runner, '_diag', 'Worker_old.log'), tenDaysAgo, tenDaysAgo);
  return { runner, work };
}

function runHook(work: string, minFreeGb: number, workspace = join(work, 'current')) {
  const env = {
    ...process.env,
    HOME: join(work, '..'),
    RUNNER_WORKSPACE: workspace,
    RUNNER_CLEAN_MIN_FREE_GB: String(minFreeGb),
  };
  return new Promise<string>((resolve, reject) =>
    execFile('bash', [hook], { env }, (error, out) => (error ? reject(error) : resolve(out))),
  );
}

test('the Linux hook removes repos unused for 3 days and old _diag logs', { skip }, async () => {
  const { runner, work } = runnerFolder();
  const out = await runHook(work, 0);
  assert.deepEqual(readdirSync(work).sort(), ['_actions', '_temp', 'current', 'fresh']);
  assert.deepEqual(readdirSync(join(runner, '_diag')), ['Worker_new.log']);
  assert.match(out, /GB free on the disk of/);
});

test('the Linux hook keeps only the current repo on a low disk', { skip }, async () => {
  const { runner, work } = runnerFolder();
  mkdirSync(join(runner, '.cache', 'mise'), { recursive: true });
  await runHook(work, 1_000_000);
  assert.deepEqual(readdirSync(work).sort(), ['_actions', '_temp', 'current']);
  assert.equal(existsSync(join(runner, '.cache', 'mise')), false);
});

test('the Linux hook skips a job with no workspace and does not fail it', { skip }, async () => {
  const { work } = runnerFolder();
  assert.match(await runHook(work, 0, ''), /skipped/);
  assert.deepEqual(readdirSync(work).sort(), ['_actions', '_temp', 'current', 'fresh', 'old']);
});
