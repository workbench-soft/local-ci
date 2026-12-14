import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { writeEnvironment } from '../../runner/enroll/environment.ts';
import { machineFor } from '../../runner/enroll/machine.ts';

const runner = new URL('../../runner/', import.meta.url);

test('both Windows installers select the shell cleanup entry point', async () => {
  const owner = readFileSync(new URL('install.ps1', runner), 'utf8');
  assert.match(owner, /\$cleanHook = .*clean-work-windows\.sh/);
  assert.match(owner, /Copy-Item .*clean-work\.ps1.*clean-work-windows\.sh/);
  const root = mkdtempSync(join(tmpdir(), 'runner environment '));
  try {
    const machine = {
      ...machineFor('win32', 'x64', root, 'full'),
      root,
      work: join(root, '_work'),
    };
    await writeEnvironment(machine, {
      NODE_ENV: 'test',
      PATH: '/bin',
      MISE_DATA_DIR: '/mise',
      ANDROID_HOME: '/android',
    });
    const hook = join(root, 'clean-work-windows.sh');
    const variables = readFileSync(join(root, '.env'), 'utf8').split('\n');
    assert.ok(variables.includes(`ACTIONS_RUNNER_HOOK_JOB_STARTED=${hook}`));
    for (const name of ['clean-work-windows.sh', 'clean-work.ps1']) {
      const actual = readFileSync(join(root, name), 'utf8');
      assert.equal(actual, readFileSync(new URL(name, runner), 'utf8'));
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test(
  'Windows hook runs a local script under Restricted and propagates its exit code',
  { skip: process.platform !== 'win32' },
  () => {
    const root = mkdtempSync(join(tmpdir(), 'runner hook '));
    try {
      const wrapper = join(root, 'clean-work-windows.sh');
      copyFileSync(new URL('clean-work-windows.sh', runner), wrapper);
      writeFileSync(join(root, 'clean-work.ps1'), "Write-Output 'cleanup ran'\nexit 17\n");
      // A failing priority step on a heavy runner leaves the cleanup and its exit code alone.
      writeFileSync(join(root, 'job-priority.ps1'), "Write-Output 'priority ran'\nexit 3\n");
      const result = spawnSync('bash', ['-e', wrapper.replaceAll('\\', '/')], {
        encoding: 'utf8',
        env: { ...process.env, PSExecutionPolicyPreference: 'Restricted', RUNNER_HEAVY: '1' },
      });
      assert.equal(result.error, undefined);
      assert.equal(result.status, 17, result.stderr);
      assert.match(result.stdout, /priority ran[\s\S]*cleanup ran/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);
