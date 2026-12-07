import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

// The hook uses GNU df, find and rm; only Linux runs this suite.
const skip = process.platform !== 'linux';
const hook = join(import.meta.dirname, '..', '..', 'runner', 'clean-work.sh');
const tenDaysAgo = new Date(Date.now() - 10 * 24 * 3600 * 1000);

// A runner folder like ~/actions-runner/workbench-soft-2: _work with the current repo, an old one,
// a fresh one and the runner's own folders, and _diag with an old and a new log.
function runnerFolder(t: TestContext) {
  const runner = mkdtempSync(join(tmpdir(), 'clean-work-sh-'));
  t.after(() => rmSync(runner, { recursive: true, force: true }));
  const work = join(runner, '_work');
  for (const name of ['current', 'old', 'fresh', '_actions', '_temp']) mkdirSync(join(work, name), { recursive: true });
  utimesSync(join(work, 'old'), tenDaysAgo, tenDaysAgo);
  mkdirSync(join(runner, '_diag'));
  for (const name of ['Worker_old.log', 'Worker_new.log']) writeFileSync(join(runner, '_diag', name), 'log');
  utimesSync(join(runner, '_diag', 'Worker_old.log'), tenDaysAgo, tenDaysAgo);
  return { runner, work };
}

function runHook(work: string, minFreeGb: number, workspace = join(work, 'current')) {
  const home = join(work, '..');
  const bin = join(home, 'bin');
  mkdirSync(bin, { recursive: true });
  for (const tool of ['pnpm', 'uv']) writeFileSync(join(bin, tool), '#!/bin/sh\nexit 0\n'.replaceAll('\n', '\n'), { mode: 0o755 });
  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH ?? ''}`,
    HOME: home,
    RUNNER_WORKSPACE: workspace,
    RUNNER_CLEAN_MIN_FREE_GB: String(minFreeGb),
  };
  return new Promise<string>((resolve, reject) =>
    execFile('bash', [hook], { env }, (error, out) => (error ? reject(error) : resolve(out))),
  );
}

test('the Linux hook removes repos unused for 3 days and old _diag logs', { skip }, async (t) => {
  const { runner, work } = runnerFolder(t);
  const out = await runHook(work, 0);
  assert.deepEqual(readdirSync(work).sort(), ['_actions', '_temp', 'current', 'fresh']);
  assert.deepEqual(readdirSync(join(runner, '_diag')), ['Worker_new.log']);
  assert.match(out, /GB free on the disk of/);
});

test('the Linux hook keeps only the current repo on a low disk', { skip }, async (t) => {
  const { runner, work } = runnerFolder(t);
  mkdirSync(join(runner, '.cache', 'mise'), { recursive: true });
  await runHook(work, 1_000_000);
  assert.deepEqual(readdirSync(work).sort(), ['_actions', '_temp', 'current']);
  assert.equal(existsSync(join(runner, '.cache', 'mise')), false);
});

test('the Linux hook skips a job with no workspace and does not fail it', { skip }, async (t) => {
  const { work } = runnerFolder(t);
  assert.match(await runHook(work, 0, ''), /skipped/);
  assert.deepEqual(readdirSync(work).sort(), ['_actions', '_temp', 'current', 'fresh', 'old']);
});

test('low disk cleanup leaves another runner workspace alone', { skip }, async (t) => {
  const { runner, work } = runnerFolder(t);
  const other = join(runner, 'other-runner', '_work', 'old');
  mkdirSync(other, { recursive: true });
  utimesSync(other, tenDaysAgo, tenDaysAgo);
  await runHook(work, 1_000_000);
  assert.ok(existsSync(other));
});
